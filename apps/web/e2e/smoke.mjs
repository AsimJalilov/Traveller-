// Smoke test of the running web app: every main page on phone and desktop, plus the main
// signed-in flows with a throwaway account that is deleted at the end.
//
//   BASE_URL=http://localhost:3000 DEV_AUTH_PASSWORD=... node apps/web/e2e/smoke.mjs
//
// Needs the app running in dev sign-in mode (AUTH_PROVIDER=dev) and the `playwright`
// package with a Chromium browser. Exits 1 if any check fails.
/* global process, console, URL, document, getComputedStyle, NodeFilter */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// require() so a global install (NODE_PATH) is found as well as a local one.
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const PASSWORD = process.env.DEV_AUTH_PASSWORD ?? '';
const EMAIL = `smoke-${Date.now()}@travelapp.test`;
const failures = [];
let checks = 0;
const check = (ok, what) => {
  checks += 1;
  if (!ok) failures.push(what);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
// Database checks (stored notes, past trips, deletion) run only when DATABASE_URL points at the
// app's database and `psql` is installed; values are passed as psql variables, never inlined.
// Read from the environment, else from the repo's .env (the test server uses the same file).
/**
 * Dev sign-in through the API. REQUEST_LIMITS.apiDevLogin allows 10 per 10-minute fixed window
 * per IP; the later blocks sign in several throwaway accounts, so on a 429 wait for the next
 * window once instead of failing on timing.
 */
const devLogin = async (email) => {
  const once = () =>
    fetch(`${BASE}/api/v1/auth/dev`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD }),
    });
  let r = await once();
  if (r.status === 429) {
    console.log('note: dev sign-in limit reached, waiting for the next 10-minute window');
    await new Promise((res) => setTimeout(res, 602_000 - (Date.now() % 600_000)));
    r = await once();
  }
  return r.json();
};
const envDb = (() => {
  try {
    const line = readFileSync(new URL('../../../.env', import.meta.url), 'utf8')
      .split('\n')
      .find((l) => l.startsWith('DATABASE_URL='));
    return (
      line
        ?.slice('DATABASE_URL='.length)
        .trim()
        .replace(/^["']|["']$/g, '') ?? ''
    );
  } catch {
    return '';
  }
})();
const DB = (process.env.DATABASE_URL || envDb).replace(/\?.*$/, '');
const sql = (query, vars = {}) =>
  execFileSync(
    'psql',
    [DB, '-X', '-q', '-tA', ...Object.entries(vars).flatMap(([k, v]) => ['-v', `${k}=${v}`])],
    { input: query, encoding: 'utf8' },
  ).trim();
const hasDb = (() => {
  try {
    return !!DB && sql('SELECT 1') === '1';
  } catch {
    return false;
  }
})();
if (!hasDb) console.log('note: DATABASE_URL/psql not available, database checks skipped');

const PUBLIC = [
  '/az',
  '/en',
  '/ru',
  '/tr',
  '/az/country/georgia',
  '/az/search',
  '/az/search?origin=GYD&departDate=2027-03-10&returnDate=2027-03-15&flexDays=0&budget=900&travelers=1&visa=easy',
  '/az/visa',
  '/az/compensation',
  '/az/premium',
  '/az/privacy',
  '/az/sign-in',
  '/az/discount-codes',
  '/az/tips',
];
const PRIVATE = [
  '/az/buddy',
  '/az/discount-codes/mine',
  '/az/tips/mine',
  '/az/alerts',
  '/az/profile',
  '/az/reminders',
  '/az/compensation/claims',
  '/az/bookings',
];

async function visit(page, path, width) {
  const errors = [];
  const onError = (m) => m.type() === 'error' && errors.push(m.text());
  page.on('console', onError);
  const res = await page.goto(BASE + path, { waitUntil: 'networkidle' });
  const status = res?.status() ?? 0;
  const info = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.textContent?.trim() ?? '',
    scroll: document.documentElement.scrollWidth,
    nav:
      !!document.querySelector('#mobile-nav') &&
      getComputedStyle(document.querySelector('#mobile-nav')).display !== 'none',
  }));
  page.off('console', onError);
  const tag = `${path} @${width}`;
  check(status === 200, `${tag} answers 200 (got ${status})`);
  check(info.h1.length > 0, `${tag} has a page heading`);
  check(info.scroll <= width, `${tag} has no sideways scroll (${info.scroll}px)`);
  check(
    errors.length === 0,
    `${tag} has no console errors${errors.length ? `: ${errors[0].slice(0, 120)}` : ''}`,
  );
  const onSignIn = new URL(page.url()).pathname.endsWith('/sign-in');
  if (width < 768 && !onSignIn) check(info.nav, `${tag} shows the phone tab bar`);
  return status;
}

/**
 * "When to buy" on a fresh alert: few checks → "Məlumat azdır"; with earlier checks at twice the
 * price (inserted via psql) → "İndi al" on the card, the detail page and the API alike. The
 * switch is off by default, works on the free plan and has no Premium link.
 */
async function buyAdviceChecks(page, alertId) {
  if (!alertId) return check(false, 'alert id found for the buy advice checks');
  const panelInfo = async () => {
    // The panel streams in after the page (Suspense): wait for it before reading.
    await page
      .locator('[data-testid=buy-advice-panel]')
      .waitFor({ timeout: 10000 })
      .catch(() => {});
    return page.evaluate(() => {
      const panel = document.querySelector('[data-testid=buy-advice-panel]');
      const sw = panel?.querySelector('[role=switch]');
      return {
        panel: !!panel,
        text: panel?.textContent ?? '',
        heading: panel?.querySelector('h2')?.textContent ?? '',
        badge: panel?.querySelector('[data-advice]')?.getAttribute('data-advice') ?? '',
        how: !!panel?.querySelector('details > summary'),
        switchOn: sw?.getAttribute('aria-checked') ?? '',
        switchDisabled: sw ? sw.hasAttribute('disabled') : true,
        premium: !!panel?.querySelector('a[href*="/premium"]'),
        cue: !!panel?.querySelector('details > summary svg[aria-hidden]'),
        aboveTiles: (() => {
          const dl = document.querySelector('main dl');
          if (!panel || !dl) return null;
          return panel.getBoundingClientRect().top < dl.getBoundingClientRect().top;
        })(),
        beforeChart:
          !!panel &&
          !!document.getElementById('history') &&
          !!(panel.compareDocumentPosition(document.getElementById('history')) & 4),
      };
    });
  };
  const p = await panelInfo();
  check(p.panel && p.heading === 'Bilet alma vaxtı', 'alert detail shows the "when to buy" panel');
  check(
    p.badge === 'unknown' &&
      p.text.includes('Məlumat azdır') &&
      /Hələ cəmi \d+ yoxlama var/.test(p.text),
    `a new alert says "Məlumat azdır" with the number of checks (${p.badge})`,
  );
  check(
    p.text.includes('Təxmindir') && p.text.includes('zəmanət deyil'),
    'advice disclaimer is always shown',
  );
  check(
    p.how && p.text.includes('Necə hesablayırıq?'),
    'advice has the "Necə hesablayırıq?" disclosure',
  );
  check(p.beforeChart, 'the advice panel sits above the price chart');
  check(p.cue, '"Necə hesablayırıq?" has an expand cue (chevron)');
  await page.locator('[data-testid=buy-advice-panel] details > summary').click();
  const rotated = await page.evaluate(() => {
    const svg = document.querySelector(
      '[data-testid=buy-advice-panel] details[open] > summary svg',
    );
    if (!svg) return false;
    const cs = getComputedStyle(svg);
    // Tailwind v4 turns with the `rotate` property (older builds use `transform`).
    return (cs.rotate && cs.rotate !== 'none') || cs.transform !== 'none';
  });
  check(rotated, 'the chevron turns when "Necə hesablayırıq?" opens');
  check(
    p.switchOn === 'false' && !p.switchDisabled && !p.premium,
    `"İndi almaq vaxtı olanda xəbər ver" is off by default, enabled, no Premium link (${p.switchOn})`,
  );
  // Turn it on (free plan): saved at once and kept after a reload.
  await Promise.all([
    page
      .waitForResponse((r) => r.request().method() === 'POST', { timeout: 15000 })
      .catch(() => null),
    page.locator('[data-testid=buy-advice-panel] [role=switch]').click(),
  ]);
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' });
  check((await panelInfo()).switchOn === 'true', 'the buy advice switch is saved (free plan)');
  if (!hasDb) return;
  check(
    sql(`SELECT "notifyBuyAdvice" FROM "PriceAlert" WHERE id = :'id'`, { id: alertId }) === 't',
    'notifyBuyAdvice is stored on the alert',
  );
  // Earlier checks at twice today's price: the advice becomes "İndi al" everywhere.
  sql(
    `INSERT INTO "PriceSnapshot" (id, "alertId", "priceCents", currency, provider, "departDate", "capturedAt")
     SELECT 'smk' || md5(random()::text || g), a.id, a."lastPriceCents" * 2, a.currency, 'smoke',
            a."departFrom", now() - (g * 12 + 1) * interval '1 hour'
       FROM "PriceAlert" a, generate_series(1, 6) g
      WHERE a.id = :'id' AND a."lastPriceCents" IS NOT NULL`,
    { id: alertId },
  );
  // A check in another currency (e.g. after a currency switch) is not counted by the rules.
  sql(
    `INSERT INTO "PriceSnapshot" (id, "alertId", "priceCents", currency, provider, "departDate", "capturedAt")
     SELECT 'smkx' || md5(random()::text), a.id, 1, 'EUR', 'smoke', a."departFrom", now() - interval '30 minutes'
       FROM "PriceAlert" a WHERE a.id = :'id'`,
    { id: alertId },
  );
  const usdChecks = sql(
    `SELECT count(*) FROM (SELECT currency, "priceCents" FROM "PriceSnapshot" WHERE "alertId" = :'id'
       AND "capturedAt" > now() - interval '30 days' ORDER BY "capturedAt" DESC LIMIT 30) w
      WHERE currency = (SELECT currency FROM "PriceAlert" WHERE id = :'id') AND "priceCents" IS NOT NULL`,
    { id: alertId },
  );
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
    await visit(page, `/az/alerts/${alertId}`, width);
    const d = await panelInfo();
    check(
      width < 640 ? d.aboveTiles === true : d.aboveTiles === false,
      `@${width} detail: advice panel ${width < 640 ? 'above' : 'below'} the stat tiles`,
    );
    check(
      d.badge === 'buy' && d.text.includes('İndi al') && d.text.includes('aşağıdır'),
      `@${width} detail: "İndi al" with the reason (${d.badge})`,
    );
    check(
      d.badge === 'buy' && d.text.includes(`${usdChecks} yoxlama əsasında`),
      `@${width} detail: a check in another currency is left out (${usdChecks} checks counted)`,
    );
    check(
      /\d+ yoxlama əsasında · son yoxlama/.test(d.text),
      `@${width} detail: footnote with the number of checks`,
    );
    await visit(page, '/az/alerts', width);
    const card = await page.evaluate((id) => {
      const a = document.querySelector(`a[href="/az/alerts/${id}"]`);
      const box = a?.querySelector('[data-testid=deal-advice]');
      return {
        state: box?.querySelector('[data-advice]')?.getAttribute('data-advice') ?? '',
        text: box?.textContent ?? '',
        aria: a?.getAttribute('aria-label') ?? '',
      };
    }, alertId);
    check(
      card.state === 'buy' && card.text.includes('İndi al') && card.text.includes('aşağıdır'),
      `@${width} deal card: badge word + first reason (${card.state})`,
    );
    check(card.aria.includes('İndi al:'), `@${width} deal card aria-label includes the advice`);
  }
  await page.setViewportSize({ width: 375, height: 812 });
}

/** Site header boxes: logo, nav and the right-hand controls side by side, nav not clipped. */
async function headerBoxes(page) {
  return page.evaluate(() => {
    const header =
      document.querySelector('body > header, header.sticky') ?? document.querySelector('header');
    const nav = header?.querySelector('nav');
    const logo = header?.querySelector('a[href]');
    const controls = nav?.nextElementSibling;
    if (!header || !nav || !logo || !controls) return { ok: false, why: 'header parts not found' };
    const box = (el) => el.getBoundingClientRect();
    const [l, n, c] = [box(logo), box(nav), box(controls)];
    const items = [...nav.querySelectorAll('a, button, summary')]
      .map(box)
      .filter((r) => r.width > 0);
    const inside = items.every((r) => r.left >= n.left - 0.5 && r.right <= n.right + 0.5);
    const oneLine = items.every((r) => Math.abs(r.top - (items[0]?.top ?? r.top)) < 2);
    const ok =
      n.width > 0 &&
      l.right <= n.left &&
      n.right <= c.left &&
      inside &&
      oneLine &&
      nav.scrollWidth <= nav.clientWidth + 1;
    return {
      ok,
      why: `logo ${Math.round(l.left)}-${Math.round(l.right)}, nav ${Math.round(n.left)}-${Math.round(n.right)} (${items.length} items${inside ? '' : ', clipped'}${oneLine ? '' : ', wraps'}), controls ${Math.round(c.left)}-${Math.round(c.right)}`,
    };
  });
}

/**
 * Navigation (owner decision 30 Dec 2026): five sections Kəşf et · Viza · Axtarış · Səfərlər ·
 * Qiymətlər in the header (from 768) and the phone tab bar, no "More" menu, the current section
 * marked, Bələdçilər on Kəşf et and in the footer with links that answer 200.
 */
const TAB_HREFS = ['/az', '/az/visa', '/az/search', '/az/trips', '/az/alerts'];
async function navChecks(page, width, signedIn) {
  const tag = `@${width}${signedIn ? ' signed in' : ''}`;
  await page.goto(`${BASE}/az/visa`, { waitUntil: 'networkidle' });
  const nav = await page.evaluate(() => {
    const visible = (el) =>
      !!el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
    const header = document.querySelector('header nav');
    const tabs = document.querySelector('#mobile-nav');
    const hrefs = (root) =>
      root ? [...root.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')) : [];
    const current = (root) => root?.querySelector('a[aria-current]')?.getAttribute('href') ?? null;
    return {
      header: visible(header) ? hrefs(header) : null,
      tabs: visible(tabs) ? hrefs(tabs) : null,
      headerCurrent: current(header),
      tabsCurrent: current(tabs),
      more: [...document.querySelectorAll('header, #mobile-nav')].some((r) =>
        /Daha çox/.test(r.textContent ?? ''),
      ),
      guides: [...document.querySelectorAll('footer a[href]')].map((a) => a.getAttribute('href')),
      account: !!document.querySelector('header button[aria-haspopup=menu]'),
      signIn: !!document.querySelector('header a[href="/az/sign-in"]'),
    };
  });
  const bar = width < 768 ? nav.tabs : nav.header;
  check(
    JSON.stringify(bar) === JSON.stringify(TAB_HREFS),
    `${tag} ${width < 768 ? 'tab bar' : 'header'} has the five sections in order (${JSON.stringify(bar)})`,
  );
  check(
    (width < 768 ? nav.tabsCurrent : nav.headerCurrent) === '/az/visa',
    `${tag} marks Viza as the current section on /az/visa`,
  );
  check(!nav.more, `${tag} has no "Daha çox" menu in the header or tab bar`);
  check(
    signedIn ? nav.account && !nav.signIn : nav.signIn && !nav.account,
    `${tag} shows ${signedIn ? 'the account menu' : 'Daxil ol'}`,
  );
  check(
    [
      '/az/holidays',
      '/az/tips',
      '/az/discount-codes',
      '/az/buddy',
      '/az/compensation',
      '/az/calendar',
    ].every((h) => nav.guides.includes(h)),
    `${tag} footer links every Bələdçilər page (${nav.guides.length} links)`,
  );
  // Bələdçilər hub on Kəşf et: every row answers 200 (signed in: also the Hesabım group).
  await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
  const hub = await page.evaluate(() => ({
    guides: [...document.querySelectorAll('#guides a[href]')].map((a) => a.getAttribute('href')),
    account: [...document.querySelectorAll('#account a[href]')].map((a) => a.getAttribute('href')),
    small: [
      ...document.querySelectorAll('#guides a, #account a, #mobile-nav a, header a, header button'),
    ]
      .filter((el) => el.getClientRects().length > 0)
      .filter((el) => el.getBoundingClientRect().height < 44).length,
  }));
  check(hub.guides.length >= 7, `${tag} Kəşf et shows Bələdçilər (${hub.guides.length} rows)`);
  check(
    signedIn
      ? hub.account.length === 6 && hub.account[0] === '/az/travel-map'
      : hub.account.length === 0,
    `${tag} Hesabım group ${signedIn ? 'lists Səyahət xəritəm + 5 account pages' : 'is hidden signed out'} (${hub.account.length})`,
  );
  check(
    hub.small === 0,
    `${tag} nav and hub targets are at least 44 px tall (${hub.small} smaller)`,
  );
  if (width === 375) {
    for (const href of [...hub.guides, ...hub.account]) {
      const r = await fetch(BASE + href, {
        redirect: 'manual',
        headers: {
          cookie: (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; '),
        },
      });
      check(
        r.status === 200 || (!signedIn && [307, 308].includes(r.status)),
        `${tag} hub link ${href} answers 200${signedIn ? '' : ' or sign-in redirect'} (got ${r.status})`,
      );
    }
  }
  if (signedIn && width >= 768) {
    await page.locator('header button[aria-haspopup=menu]').click();
    const menu = await page.evaluate(() =>
      [...document.querySelectorAll('header [role=menu]:not([hidden]) [role=menuitem]')].map(
        (el) => el.getAttribute('href') ?? el.textContent?.trim(),
      ),
    );
    check(
      menu[0] === '/az/profile' &&
        menu[1] === '/az/premium' &&
        menu.at(-1) === 'Çıxış' &&
        menu.length <= 4,
      `${tag} account menu is Profil, Premium, (Admin), Çıxış (${JSON.stringify(menu)})`,
    );
    await page.keyboard.press('Escape');
    const closed = await page.evaluate(
      () =>
        !!document.querySelector('header [role=menu][hidden]') &&
        document.activeElement?.getAttribute('aria-haspopup') === 'menu',
    );
    check(closed, `${tag} Escape closes the account menu and returns focus to the avatar`);
  }
  for (const w of width >= 768 ? [768, 1024] : []) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(`${BASE}/ru`, { waitUntil: 'networkidle' });
    const hdr = await headerBoxes(page);
    check(hdr.ok, `/ru header on one line @${w}${signedIn ? ' signed in' : ''} (${hdr.why})`);
  }
  if (width >= 768) await page.setViewportSize({ width, height: 900 });
}

/** Insurance + tours sections on a page: disclaimer, market labels, no "recommended", no sideways scroll. */
async function insuranceSection(page, path, width, { labels = true } = {}) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page
    .locator('#insurance:not([aria-busy])')
    // On the country page the offers sit in a closed row (still in the HTML).
    .waitFor({ state: 'attached', timeout: 15000 })
    .catch(() => {});
  const info = await page.evaluate(() => {
    const ins = document.querySelector('#insurance');
    const text = ins?.textContent ?? '';
    return {
      shown: !!ins,
      text,
      tours: !!document.querySelector('#tours'),
      scroll: document.documentElement.scrollWidth,
      go: ins?.querySelectorAll('a[href*="k=insurance"]').length ?? 0,
    };
  });
  const tag = `${path} @${width}`;
  check(info.shown && info.tours, `${tag} shows insurance and tours sections`);
  check(info.scroll <= width, `${tag} insurance page has no sideways scroll (${info.scroll}px)`);
  if (labels) {
    check(
      info.text.includes('Biz sığortaçı deyilik') &&
        info.text.includes('Yerli') &&
        info.text.includes('Beynəlxalq'),
      `${tag} insurance shows the disclaimer and Yerli/Beynəlxalq labels`,
    );
    check(info.go > 0, `${tag} insurance offers link to /go?k=insurance`);
  }
  check(
    !/recommended|tövsiyə olunan|ən yaxşı|ən sərfəli|(?<!не )рекомендуем|önerilen/i.test(info.text),
    `${tag} insurance shows no "recommended" text`,
  );
}

/** Click a submit button and wait for the form's POST to finish. */
/** Type a city into an airport picker and pick the option with this code. */
async function pickAirport(page, selector, query, code) {
  const input = page.locator(selector);
  await input.fill('');
  await input.pressSequentially(query, { delay: 30 });
  const option = page.locator('[role=option]', { hasText: code }).first();
  await option.waitFor({ timeout: 15000 });
  await option.click();
}

/** Airport search by city: API groups + the home page picker (Istanbul lists IST and SAW). */
async function airportSearchChecks(page) {
  const api = async (q, locale = 'az') => {
    const r = await page.request.get(
      `${BASE}/api/v1/airports/search?${new URLSearchParams({ q, locale })}`,
    );
    return r.status() === 200 ? (await r.json()).groups : [];
  };
  const codes = (groups) => groups.flatMap((g) => g.airports.map((a) => a.iata));
  check(codes(await api('Bakı')).includes('GYD'), 'airport search: "Bakı" finds GYD');
  check(codes(await api('Casablanca')).includes('CMN'), 'airport search: "Casablanca" finds CMN');
  const ist = await api('istanbul');
  check(
    ist[0]?.airports.length >= 2 && ['IST', 'SAW'].every((c) => codes(ist).includes(c)),
    'airport search: Istanbul offers IST and SAW to choose from',
  );
  check(
    (await api('Москва', 'ru'))[0]?.city === 'Москва',
    'airport search: city in the UI language',
  );
  const short = await page.request.get(`${BASE}/api/v1/airports/search?q=a`);
  check(short.status() === 400, `airport search: one letter is refused (${short.status()})`);

  await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
  const field = page.getByRole('combobox', { name: 'Haradan' });
  check((await field.inputValue()) === 'Bakı (GYD)', 'home picker shows "Bakı (GYD)"');
  await field.fill('');
  await field.pressSequentially('istanbul', { delay: 30 });
  await page.locator('[role=option]').first().waitFor({ timeout: 15000 });
  const opts = await page.locator('[role=option]').allInnerTexts();
  check(
    opts.some((o) => o.includes('IST')) && opts.some((o) => o.includes('SAW')),
    'home picker lists IST and SAW for "istanbul"',
  );
  await page.locator('[role=option]', { hasText: 'SAW' }).click();
  check(
    (await page.inputValue('input[type=hidden][name=origin]')) === 'SAW',
    'picking SAW puts SAW in the form',
  );
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(sideways <= 0, `home picker causes no sideways scroll (${sideways})`);
}

async function submit(page, button) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 15000 }),
    button.click(),
  ]);
  await page.waitForLoadState('networkidle');
}

const browser = await chromium.launch();

// Dark mode (prefers-color-scheme): every visible text node against its effective background
// must reach WCAG AA (4.5:1, large text 3:1). Hand-picked dark tokens, no automatic inversion.
const textContrastScan = () => {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) {
      const k = c.match(/color\(srgb ([^)]+)\)/);
      if (!k) return null;
      const p = k[1]
        .split(/[\s/]+/)
        .filter(Boolean)
        .map(Number);
      return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1];
    }
    const p = m[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return [p[0], p[1], p[2], p[3] ?? 1];
  };
  const lum = ([r, g, b]) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const blend = (top, bottom) => {
    const a = top[3];
    return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1);
  };
  const bgOf = (el) => {
    const stack = [];
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none' && !s.backgroundImage.startsWith('linear-gradient'))
        return null;
      const c = parse(s.backgroundColor);
      if (c && c[3] > 0) {
        stack.push(c);
        if (c[3] >= 1) break;
      }
    }
    let out = [255, 255, 255, 1];
    const root = parse(getComputedStyle(document.body).backgroundColor);
    if (root && root[3] >= 1) out = root;
    for (let i = stack.length - 1; i >= 0; i--) out = blend(stack[i], out);
    return out;
  };
  const bad = [];
  let n = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.textContent.trim()) continue;
    const el = node.parentElement;
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest('svg, [aria-hidden=true], .sr-only, nextjs-portal, script, style, noscript'))
      continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden') continue;
    let op = 1;
    for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
    if (op < 0.9 || el.closest(':disabled, [aria-disabled=true]')) continue;
    const fg = parse(s.color);
    const bg = bgOf(el);
    if (!fg || !bg) continue;
    const f = blend(fg, bg);
    const L1 = lum(f),
      L2 = lum(bg);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(s.fontSize);
    const bold = Number(s.fontWeight) >= 700;
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    n++;
    if (ratio < need)
      bad.push(
        `${node.textContent.trim().slice(0, 30)} ${ratio.toFixed(2)} (${s.color} on ${bg.slice(0, 3).map(Math.round).join(',')})`,
      );
  }
  return { checked: n, bad: bad.slice(0, 15), badCount: bad.length };
};
async function darkContrastChecks() {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  for (const path of [
    '/az',
    '/az/country/georgia',
    '/az/visa/germany',
    '/az/calendar?to=GE',
    '/az/best-time?to=GE',
    '/az/holidays',
    '/az/tips',
    '/az/discount-codes',
    '/az/sign-in',
    '/az/privacy',
  ]) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    const r = await page.evaluate(textContrastScan);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check(
      r.checked > 5 && r.badCount === 0 && bg !== 'rgb(255, 255, 255)',
      `dark mode ${path}: ${r.checked} texts reach AA on a dark page (${r.badCount} below${r.bad.length ? ': ' + r.bad.slice(0, 3).join('; ') : ''})`,
    );
  }
  await ctx.close();
}
try {
  await darkContrastChecks();
  for (const width of [375, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 812 : 900 } });
    const page = await ctx.newPage();
    for (const path of PUBLIC) await visit(page, path, width);
    await navChecks(page, width, false);
    // Weekend trips, signed out: only the one-line sign-in card, no trips or prices.
    await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
    const guest = await page.evaluate(() => ({
      teaser: !!document.querySelector('a[href*="sign-in"][href*="weekend"]'),
      section: !!document.querySelector('#weekend-title, [role=tablist]'),
      partner: document.querySelectorAll('a[href*="/go?"]').length,
      // Prices outside the search form (its budget field shows the currency sign).
      money: (() => {
        const main = document.querySelector('main')?.cloneNode(true);
        main?.querySelectorAll('form').forEach((f) => f.remove());
        return /[₼€$]|\bAZN\b/.test(main?.textContent ?? '');
      })(),
    }));
    check(guest.teaser, `signed-out /az shows the weekend sign-in card @${width}`);
    check(
      !guest.section && guest.partner === 0 && !guest.money,
      `signed-out /az shows no weekend trips or prices @${width}`,
    );
    // Səfərlərim, signed out: list, form and trip pages go to sign-in with a return URL.
    for (const path of ['/az/trips', '/az/trips/new', '/az/trips/no-such-trip']) {
      await page.goto(BASE + path, { waitUntil: 'networkidle' });
      const u = new URL(page.url());
      check(
        u.pathname === '/az/sign-in' && (u.searchParams.get('next') ?? '').startsWith('/az/trips'),
        `signed-out ${path} redirects to sign-in @${width} (${u.pathname}${u.search})`,
      );
    }
    const miss = await page.goto(`${BASE}/az/no-such-page`);
    check(miss?.status() === 404, `unknown page answers 404 @${width}`);
    // Budget calculator on a guide country: card, "Təxmini" badge, a total, no sideways scroll.
    await page.goto(`${BASE}/az/country/georgia`, { waitUntil: 'networkidle' });
    const calc = page.locator('section[aria-labelledby="calculator-title"]');
    // The calculator is a closed summary row; its total streams into the HTML.
    await calc
      .locator('text=/₼/')
      .first()
      .waitFor({ state: 'attached', timeout: 15000 })
      .catch(() => {});
    const cal = await page.evaluate(() => {
      const el = document.querySelector('section[aria-labelledby="calculator-title"]');
      return {
        shown: !!el,
        text: el?.textContent ?? '',
        scroll: document.documentElement.scrollWidth,
      };
    });
    check(cal.shown, `/az/country/georgia shows the budget calculator @${width}`);
    check(cal.text.includes('Təxmini'), `calculator shows the "Təxmini" label @${width}`);
    check(/₼/.test(cal.text), `calculator shows a total in AZN @${width}`);
    check(
      cal.scroll <= width,
      `calculator page has no sideways scroll @${width} (${cal.scroll}px)`,
    );
    if (width === 375) {
      // Not visa-free (India e-visa, UK visa required): visa warning on the card.
      for (const slug of ['india', 'united-kingdom']) {
        await page.goto(`${BASE}/az/country/${slug}`, { waitUntil: 'networkidle' });
        const card = (await calc.count()) ? await calc.textContent() : '';
        check(
          card.includes('Bu ölkəyə vizasız getmək olmur') &&
            card.includes('Viza rüsumu daxil deyil'),
          `/az/country/${slug} calculator shows the visa warning`,
        );
        check(!/(^|\D)0 ₼/.test(card), `/az/country/${slug} calculator never shows a 0 ₼ total`);
      }
    }
    // Insurance comparison + tours, signed out (Germany: visa required; Georgia: visa-free).
    await insuranceSection(page, '/az/country/germany', width);
    await insuranceSection(page, '/az/country/georgia', width);
    if (width === 375)
      for (const l of ['en', 'ru', 'tr'])
        await insuranceSection(page, `/${l}/country/germany`, width, { labels: false });
    // Fare calendar, signed out: only the one-line sign-in card (return URL), no grid or prices.
    await page.goto(`${BASE}/az/calendar?to=TBS`, { waitUntil: 'networkidle' });
    const calGuest = await page.evaluate(() => {
      const main = document.querySelector('main');
      const link = main?.querySelector('a[href*="/sign-in?"]')?.getAttribute('href') ?? '';
      return {
        next: new URL(link || '/x', location.href).searchParams.get('next') ?? '',
        grid: !!main?.querySelector('[role=grid], [data-farecal]'),
        money: /[₼€$]|\bAZN\b|\d+\s?(₼|AZN|€)/.test(main?.textContent ?? ''),
        prompt: (main?.textContent ?? '').includes('Ucuz tarixləri görmək üçün daxil olun'),
        partner: document.querySelectorAll('a[href*="/go?"]').length,
      };
    });
    check(
      calGuest.prompt &&
        calGuest.next.startsWith('/az/calendar?') &&
        calGuest.next.includes('to=TBS'),
      `signed-out /az/calendar shows the sign-in card returning to the calendar @${width} (${calGuest.next})`,
    );
    check(
      !calGuest.grid && !calGuest.money && calGuest.partner === 0,
      `signed-out /az/calendar shows no grid, prices or partner links @${width}`,
    );
    if (width === 1440) {
      // Header nav spacing: in Russian (longest labels) logo, nav and controls never overlap.
      await page.goto(`${BASE}/ru`, { waitUntil: 'networkidle' });
      const hdr = await headerBoxes(page);
      check(hdr.ok, `/ru header has no overlap @1440 signed out (${hdr.why})`);
    }
    await ctx.close();
  }

  // Estimate API (guest): style factors, hotel tiers, validation, visa field, 404.
  const isoDay = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
  const estimate = (slug, q) =>
    fetch(`${BASE}/api/v1/countries/${slug}/estimate?${new URLSearchParams(q)}`);
  const q = { days: '5', travelers: '1', startDate: isoDay(30) };
  const [cheap, comfy] = await Promise.all(
    ['budget', 'comfort'].map(async (style) => {
      const r = await estimate('georgia', { ...q, style });
      return r.status === 200 ? r.json() : { status: r.status };
    }),
  );
  check(
    cheap.dailyCents > 0 && comfy.dailyCents === cheap.dailyCents * 3,
    `georgia comfort daily is 3× budget (${cheap.dailyCents} → ${comfy.dailyCents})`,
  );
  check(
    (comfy.hotel?.stars ?? 0) >= 4 && (comfy.hotel?.stars ?? 0) > (cheap.hotel?.stars ?? 0),
    `georgia comfort hotel is a higher tier (${cheap.hotel?.stars}★ → ${comfy.hotel?.stars}★)`,
  );
  const past = await estimate('georgia', { ...q, style: 'budget', startDate: isoDay(-1) });
  check(past.status === 400, `estimate with a past start date answers 400 (got ${past.status})`);
  for (const slug of ['india', 'united-kingdom']) {
    const r = await estimate(slug, { ...q, style: 'budget' });
    const body = r.status === 200 ? await r.json() : {};
    check(
      r.status === 200 && body.visa?.visaFree === false && typeof body.visa?.type === 'string',
      `${slug} estimate answers 200 with a visa field (${r.status}, ${body.visa?.type})`,
    );
    check(
      body.dailyCents === null && body.display?.daily === null,
      `${slug} estimate has no daily line`,
    );
    check(
      body.display && !/(^|\D)0[,.]?0*\s?₼/.test(body.display.total.replace(/\s/g, ' ')),
      `${slug} estimate total is not shown as 0 (${body.display?.total})`,
    );
  }
  const unknown = await estimate('no-such-country', { ...q, style: 'budget' });
  check(unknown.status === 404, `estimate for an unknown slug answers 404 (got ${unknown.status})`);

  // Insurance and tours API (guest): required fields per offer, filters, drafts hidden.
  {
    const r = await fetch(`${BASE}/api/v1/countries/germany/insurance?locale=az`);
    const body = r.status === 200 ? await r.json() : {};
    const items = body.items ?? [];
    check(
      r.status === 200 && body.status === 'ok' && items.length > 0,
      `insurance API answers with offers (${r.status}, ${items.length})`,
    );
    const fields = [
      'insurerName',
      'market',
      'planName',
      'coverAmount',
      'coverCurrency',
      'schengenValid',
      'deductible',
      'priceCents',
      'currency',
      'termsUrl',
      'href',
    ];
    check(
      items.every(
        (i) =>
          fields.every((f) => f in i) &&
          ['local', 'international'].includes(i.market) &&
          i.href.includes('k=insurance') &&
          typeof i.display?.price === 'string',
      ),
      'insurance API offers have insurer, market, cover, Schengen, deductible, price, terms and link',
    );
    check(
      new Set(items.map((i) => i.market)).size === 2,
      'insurance API mixes local and international offers',
    );
    check(
      items.every((i) => !Object.keys(i).some((k) => /recommend|best|rank/i.test(k))),
      'insurance API has no recommendation field',
    );
    const filtered = await (
      await fetch(`${BASE}/api/v1/countries/germany/insurance?schengenOnly=1&sort=cover`)
    ).json();
    check(
      filtered.items.length > 0 && filtered.items.every((i) => i.schengenValid === true),
      'insurance API Schengen filter keeps only Schengen-valid offers',
    );
    const curr = new Set((body.coverOptions ?? []).map((c) => c.currency));
    check(curr.size <= 1, `insurance cover chips use one currency (${[...curr].join(',')})`);
    const tours = await fetch(`${BASE}/api/v1/countries/georgia/tours?locale=az`);
    const tb = tours.status === 200 ? await tours.json() : {};
    check(
      (tb.items ?? []).length > 0 &&
        tb.items.length <= 3 &&
        tb.items.every((x) => x.href.includes('k=tour')),
      `tours API answers with ≤ 3 tours (${tours.status}, ${tb.items?.length})`,
    );
    if (hasDb) {
      // A draft requirement (not verified by an admin) is never shown to users.
      const had = sql(`SELECT count(*) FROM "InsuranceRequirement" WHERE "destinationCode" = 'US'`);
      if (had === '0')
        sql(
          `INSERT INTO "InsuranceRequirement" (id, "destinationCode", "minMedicalCover", "coverCurrency", text, "sourceUrl", "lastVerifiedAt", "verifiedBy", "updatedAt")
           VALUES ('smoke-draft', 'US', 50000, 'USD', '{"az":"Smoke {amount}"}', 'https://travel.state.gov', now(), 'seed-draft', now())`,
        );
      const us = await (
        await fetch(`${BASE}/api/v1/countries/united-states/insurance?locale=az`)
      ).json();
      const draft = sql(
        `SELECT "verifiedBy" FROM "InsuranceRequirement" WHERE "destinationCode" = 'US'`,
      );
      if (draft === 'seed-draft')
        check(us.requirement === null, 'a draft insurance requirement is hidden from users');
      if (had === '0') sql(`DELETE FROM "InsuranceRequirement" WHERE id = 'smoke-draft'`);
    }
  }

  // Signed-in flows with a fresh account.
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/az/sign-in?next=%2Faz%2Fprofile`, { waitUntil: 'networkidle' });
  await page.fill('input[type=email]', EMAIL);
  if (await page.locator('input[name=password]').count())
    await page.fill('input[name=password]', PASSWORD);
  await page.locator('form:has(input[type=email]) button[type=submit]').first().click();
  await page.waitForURL((u) => !u.pathname.includes('sign-in'), { timeout: 15000 }).catch(() => {});
  check(!page.url().includes('sign-in'), 'test sign-in works');

  for (const path of PRIVATE) await visit(page, path, 375);
  await navChecks(page, 375, true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await navChecks(page, 1440, true);
  await page.setViewportSize({ width: 375, height: 812 });

  await airportSearchChecks(page);

  // Profile: change currency and home airport, then read it back.
  await page.goto(`${BASE}/az/profile`, { waitUntil: 'networkidle' });
  // Home airport by city name: "Bakı" → pick GYD from the list.
  await pickAirport(page, '#homeAirport', 'Bakı', 'GYD');
  check(
    (await page.inputValue('input[type=hidden][name=homeAirport]')) === 'GYD',
    'typing "Bakı" and picking sets the home airport to GYD',
  );
  await page.selectOption('select[name=currency]', 'EUR');
  await submit(page, page.locator('form:has(input[name=homeAirport]) button[type=submit]'));
  await page.reload({ waitUntil: 'networkidle' });
  check((await page.inputValue('select[name=currency]')) === 'EUR', 'profile saves the currency');

  // Weekend trips, signed in (home airport GYD, EUR from the step above).
  await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
  await page
    .locator('#weekend-title')
    .waitFor({ timeout: 20000 })
    .catch(() => {});
  const wk = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const tabs = [...document.querySelectorAll('[role=tab]')];
    const panel = document.querySelector('[role=tabpanel]:not([hidden])');
    const see = panel?.querySelector('a[href*="/search?"]')?.getAttribute('href') ?? '';
    return {
      title: document.querySelector('#weekend-title')?.textContent ?? '',
      subtitle: document.querySelector('#weekend-title')?.nextElementSibling?.textContent ?? '',
      scroll: document.documentElement.scrollWidth,
      tabs: tabs.length,
      tabsVisible: tabs.every((el) => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= vw && r.height >= 44 && el.scrollWidth <= el.clientWidth;
      }),
      cards: panel?.querySelectorAll('a[href*="k=flight"]').length ?? 0,
      hotel: panel?.querySelectorAll('a[href*="k=hotel"]').length ?? 0,
      euro: (panel?.textContent ?? '').includes('€'),
      see,
    };
  });
  check(wk.title.includes('Həftə sonu səfərləri'), 'signed-in /az shows the weekend section');
  check(wk.subtitle.includes('GYD'), 'weekend section says it starts from GYD');
  check(wk.scroll <= 375, `weekend section has no sideways scroll @375 (${wk.scroll}px)`);
  check(wk.tabs === 4 && wk.tabsVisible, `4 weekend chips fully visible @375 (${wk.tabs})`);
  check(wk.cards >= 1 && wk.cards <= 3, `first weekend shows 1-3 trips (${wk.cards})`);
  check(wk.hotel === wk.cards, 'every trip has a hotel partner link');
  check(wk.euro, 'weekend totals are in the profile currency (EUR)');
  const seeQ = new URL(wk.see || '/x', BASE).searchParams;
  check(
    !!seeQ.get('departDate') && !!seeQ.get('returnDate') && seeQ.get('flexDays') === '0',
    `"See more" opens search with the weekend dates (${wk.see})`,
  );

  // Weekend trips API: bearer auth, 4 Fri→Sun weekends, ≤ 3 strictly visa-free trips each.
  const noAuth = await fetch(`${BASE}/api/v1/weekend-trips`);
  check(
    noAuth.status === 401,
    `/api/v1/weekend-trips without token answers 401 (got ${noAuth.status})`,
  );
  const wkToken = await (
    await fetch(`${BASE}/api/v1/auth/dev`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    })
  ).json();
  const wkAuth = { authorization: `Bearer ${wkToken.token}` };
  const wkRes = await fetch(`${BASE}/api/v1/weekend-trips`, { headers: wkAuth });
  check(wkRes.status === 200, `/api/v1/weekend-trips with token answers 200 (got ${wkRes.status})`);
  const wkData = wkRes.status === 200 ? await wkRes.json() : { weekends: [] };
  const weekends = wkData.weekends ?? [];
  const day = (s) => new Date(`${s}T00:00:00Z`);
  const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  check(weekends.length === 4, `API returns 4 weekends (${weekends.length})`);
  check(
    weekends.every(
      (w, i) =>
        day(w.departDate).getUTCDay() === 5 &&
        (day(w.returnDate) - day(w.departDate)) / 864e5 === 2 &&
        (i === 0
          ? day(w.departDate) > today && (day(w.departDate) - today) / 864e5 <= 7
          : (day(w.departDate) - day(weekends[i - 1].departDate)) / 864e5 === 7),
    ),
    `weekends are the next 4 Fri→Sun (${weekends.map((w) => w.departDate).join(', ')})`,
  );
  const opts = weekends.flatMap((w) => w.options);
  check(
    weekends.every(
      (w) =>
        w.options.length <= 3 &&
        w.options.every((o, i, a) => i === 0 || a[i - 1].totalCents <= o.totalCents),
    ),
    `each weekend has ≤ 3 trips sorted by total (${weekends.map((w) => w.options.length).join('/')})`,
  );
  check(opts.length > 0, `API returns weekend trips (${opts.length})`);
  const rules = await (await fetch(`${BASE}/api/v1/destinations?passport=AZ`)).json();
  const typeOf = new Map((rules.items ?? []).map((d) => [d.code, d.type]));
  const notFree = opts.filter(
    (o) => o.visaType !== 'visa_free' || typeOf.get(o.destinationCode) !== 'visa_free',
  );
  check(
    notFree.length === 0,
    `all weekend destinations are strictly visa-free${notFree.length ? `: ${notFree.map((o) => `${o.destinationCode}=${typeOf.get(o.destinationCode)}`).join(', ')}` : ''}`,
  );
  check(
    weekends.every((w) =>
      w.options.every((o) => o.departDate === w.departDate && o.returnDate === w.returnDate),
    ),
    'every trip uses its weekend dates',
  );
  check(
    wkData.currency === 'EUR' && wkData.origin === 'GYD',
    `API uses profile currency and origin (${wkData.currency}, ${wkData.origin})`,
  );
  if (opts[0]) {
    const go = new URL(opts[0].flightUrl);
    const goRes = await fetch(BASE + go.pathname + go.search, { redirect: 'manual' });
    check(
      go.searchParams.get('k') === 'flight' && goRes.status >= 300 && goRes.status < 400,
      `weekend flight link redirects via /go (got ${goRes.status})`,
    );
  }

  // ---------- Səfərlərim ----------
  const tripIds = [];
  const tripsNoAuth = await fetch(`${BASE}/api/v1/trips`);
  check(
    tripsNoAuth.status === 401,
    `/api/v1/trips without token answers 401 (${tripsNoAuth.status})`,
  );
  const noAuthOne = await fetch(`${BASE}/api/v1/trips/x`, { method: 'DELETE' });
  check(noAuthOne.status === 401, `DELETE /api/v1/trips/:id without token answers 401`);
  const noAuthPatch = await fetch(`${BASE}/api/v1/trips/x`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ remindBuyAdvice: true }),
  });
  check(noAuthPatch.status === 401, `PATCH /api/v1/trips/:id without token answers 401`);

  // Save from a weekend card (UI) → the trip page; switches off; /go buttons.
  await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
  // "Save trip" sits in the card's "…" menu (one primary action per card): open it first.
  const saveBtn = page
    .locator('[role=tabpanel]:not([hidden]) button[role=menuitem]', {
      hasText: 'Səfərlərimə əlavə et',
    })
    .first();
  if (await saveBtn.count()) {
    await saveBtn
      .locator('xpath=ancestor::*[.//button[@aria-haspopup="menu"]][1]')
      .locator('button[aria-haspopup="menu"]')
      .first()
      .click();
    await saveBtn.click();
    await page.waitForURL(/\/az\/trips\/[^/]+$/, { timeout: 20000 }).catch(() => {});
    await page.waitForLoadState('networkidle');
    const tp = new URL(page.url()).pathname;
    const savedId = /\/az\/trips\/([^/]+)$/.exec(tp)?.[1] ?? '';
    check(!!savedId, `"Save trip" on a weekend card opens the trip page (${tp})`);
    if (savedId) tripIds.push(savedId);
    const tpInfo = await page.evaluate(() => ({
      h1: document.querySelector('h1')?.textContent ?? '',
      text: document.querySelector('main')?.textContent ?? '',
      go: document.querySelectorAll('main a[href*="/go?"]').length,
      // Policy terms and official sources are information links, not partner links.
      raw: [...document.querySelectorAll('main a[href^="http"]:not([data-info-link])')].filter(
        (a) => !a.href.startsWith(location.origin),
      ).length,
      switches: [...document.querySelectorAll('main [role=switch]')].map((s) => ({
        label: s.getAttribute('aria-labelledby') ? '' : (s.textContent ?? ''),
        on: s.getAttribute('aria-checked') === 'true',
      })),
    }));
    check(tpInfo.h1.trim().length > 0, `trip page shows the destination (${tpInfo.h1.trim()})`);
    check(/\d+ gün qalıb/.test(tpInfo.text), 'trip page shows the countdown');
    check(tpInfo.go >= 1, `trip page partner buttons go via /go (${tpInfo.go})`);
    check(tpInfo.raw === 0, `trip page has no direct partner links (${tpInfo.raw})`);
    check(tpInfo.text.includes('Bilet alınıb'), 'trip page shows the "Bilet alınıb" switch');
    // Flight bought / hotel booked start off (the first two switches on the page).
    check(
      tpInfo.switches.length >= 2 && !tpInfo.switches[0].on && !tpInfo.switches[1].on,
      `flight / hotel switches start off (${tpInfo.switches.length} switches)`,
    );
    // Hazırlıq: five rows (flight, flight status, hotel, visa documents, passport) and one
    // filled button.
    const prep = await page.evaluate(() => ({
      rows: document.querySelectorAll('#prep > ul > li').length,
      filled: [...document.querySelectorAll('main a, main button')].filter(
        (el) =>
          el.getBoundingClientRect().width > 0 &&
          getComputedStyle(el).backgroundColor === 'rgb(8, 102, 212)',
      ).length,
    }));
    check(prep.rows === 5, `trip page "Hazırlıq" has 5 rows (${prep.rows})`);
    check(prep.filled <= 1, `trip page has at most one filled button (${prep.filled})`);
    await page.goto(`${BASE}/az/trips`, { waitUntil: 'networkidle' });
    check(
      (await page.locator(`a[href="/az/trips/${savedId}"]`).count()) === 1,
      'the saved weekend trip appears in /az/trips',
    );
    // Saving the same card again links to the saved trip instead of a second copy.
    await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
    // The weekend section shares the 30/min search limit with the searches above.
    if ((await page.locator('#weekend').textContent())?.includes('Çox sorğu')) {
      console.log('note: search limit reached, waiting for the next minute');
      await new Promise((res) => setTimeout(res, 61_000 - (Date.now() % 60_000)));
      await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
    }
    // The weekend section streams in (Suspense); wait for the saved link before counting.
    // It sits in the card's closed "…" menu, so wait for it in the DOM, not on screen.
    await page
      .locator(`[role=tabpanel]:not([hidden]) a[href="/az/trips/${savedId}"]`)
      .first()
      .waitFor({ state: 'attached', timeout: 30000 })
      .catch(() => {});
    const savedLinks = await page
      .locator(`[role=tabpanel]:not([hidden]) a[href="/az/trips/${savedId}"]`)
      .count();
    check(
      savedLinks === 1,
      `the saved weekend card shows "Saved" with a link to the trip (${savedLinks})`,
    );
  } else check(false, 'weekend cards have a "Səfərlərimə əlavə et" menu item');

  // API: create, list, get, patch, notes, limit, delete.
  const tripsApi = (path = '', init = {}) =>
    fetch(`${BASE}/api/v1/trips${path}`, {
      ...init,
      headers: { ...wkAuth, 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
  const NOTE = `smoke secret note ${Date.now()}`;
  const tripBody = (start, nights = 3, over = {}) => ({
    destinationCode: 'GE',
    startDate: isoDay(start),
    endDate: isoDay(start + nights),
    travelers: 2,
    style: 'standard',
    notes: NOTE,
    ...over,
  });
  const created = await tripsApi('', { method: 'POST', body: JSON.stringify(tripBody(60)) });
  const tripA = created.status === 201 ? await created.json() : {};
  check(
    created.status === 201 && !!tripA.id,
    `POST /api/v1/trips creates a trip (${created.status})`,
  );
  if (tripA.id) tripIds.push(tripA.id);
  const list = await tripsApi();
  const listed = list.status === 200 ? await list.json() : {};
  check(
    (listed.upcoming ?? []).some((x) => x.id === tripA.id) && listed.usage?.limit === 3,
    `GET /api/v1/trips lists it with the free limit (used ${listed.usage?.used} / ${listed.usage?.limit})`,
  );
  check(!JSON.stringify(listed).includes(NOTE), 'the trip list never contains the notes (private)');
  const one = await tripsApi(`/${tripA.id}`);
  const detail = one.status === 200 ? await one.json() : {};
  check(
    one.status === 200 && detail.notes === NOTE && detail.countdown?.kind === 'upcoming',
    `GET /api/v1/trips/:id returns the trip with notes and countdown (${one.status})`,
  );
  check(
    detail.visa?.visaFree === true && detail.travelers === 2,
    `trip detail has visa and travellers (${detail.visa?.type}, ${detail.travelers})`,
  );
  const patched = await tripsApi(`/${tripA.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ flightBought: true, priceEveryDays: 4 }),
  });
  const pj = patched.status === 200 ? await patched.json() : {};
  check(
    pj.flightBought === true && pj.priceEveryDays === 4,
    `PATCH "flight bought" is saved (${patched.status})`,
  );
  if (hasDb && tripA.id)
    check(
      sql(`SELECT active FROM "PriceAlert" WHERE "tripId" = :'id'`, { id: tripA.id }) === 'f',
      'flight bought pauses the hidden price watch at once',
    );
  const badNotes = await tripsApi(`/${tripA.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ notes: 'x'.repeat(1001) }),
  });
  check(badNotes.status === 400, `PATCH notes over 1000 chars answers 400 (${badNotes.status})`);
  const badCreate = await tripsApi('', {
    method: 'POST',
    body: JSON.stringify(tripBody(70, 3, { notes: 'x'.repeat(1001) })),
  });
  check(badCreate.status === 400, `POST notes over 1000 chars answers 400 (${badCreate.status})`);
  const okNotes = await tripsApi(`/${tripA.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ notes: 'x'.repeat(1000) }),
  });
  check(okNotes.status === 200, `notes of exactly 1000 chars are saved (${okNotes.status})`);
  await tripsApi(`/${tripA.id}`, { method: 'PATCH', body: JSON.stringify({ notes: NOTE }) });
  const pastStart = await tripsApi('', {
    method: 'POST',
    body: JSON.stringify(tripBody(-5)),
  });
  check(pastStart.status === 400, `a trip starting in the past is refused (${pastStart.status})`);
  const badHost = await tripsApi('', {
    method: 'POST',
    body: JSON.stringify(tripBody(80, 3, { flightUrl: 'https://evil.example.com/x' })),
  });
  check(
    badHost.status === 400,
    `a partner URL outside AFFILIATE_HOSTS is refused (${badHost.status})`,
  );
  if (hasDb && tripA.id) {
    const stored = sql(`SELECT coalesce(notes, '') FROM "Trip" WHERE id = :'id'`, { id: tripA.id });
    check(
      stored.length > 0 && !stored.includes(NOTE) && !stored.includes('smoke secret'),
      'trip notes are not stored as plain text',
    );
  }

  // Free plan: 3 upcoming trips (weekend + A + B); the 4th is refused; past trips don't count.
  const createdB = await tripsApi('', { method: 'POST', body: JSON.stringify(tripBody(90)) });
  const tripB = createdB.status === 201 ? await createdB.json() : {};
  if (tripB.id) tripIds.push(tripB.id);

  // "When to buy" on trips: no advice once the flight is bought; panel + switch (off by
  // default, free) while it is not; the switch is copied to the hidden price watch.
  if (tripA.id && tripB.id) {
    const ga = await tripsApi(`/${tripA.id}`);
    const ja = ga.status === 200 ? await ga.json() : {};
    check(ja.buyAdvice === null, `trip with the flight bought has no buy advice (${ga.status})`);
    const gb = await tripsApi(`/${tripB.id}`);
    const jb = gb.status === 200 ? await gb.json() : {};
    check(
      gb.status === 200 &&
        jb.remindBuyAdvice === false &&
        jb.priceWatchOn === true &&
        ['buy', 'wait', 'normal', 'unknown'].includes(jb.buyAdvice?.state),
      `trip detail API has buyAdvice (${jb.buyAdvice?.state}), switch off by default`,
    );
    const pb = await tripsApi(`/${tripB.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ remindBuyAdvice: true }),
    });
    const pbj = pb.status === 200 ? await pb.json() : {};
    check(
      pb.status === 200 && pbj.remindBuyAdvice === true,
      `PATCH trip remindBuyAdvice (free plan) answers 200 (${pb.status})`,
    );
    if (hasDb)
      check(
        sql(`SELECT "notifyBuyAdvice" FROM "PriceAlert" WHERE "tripId" = :'id'`, {
          id: tripB.id,
        }) === 't',
        'the trip switch is copied to the hidden price watch',
      );
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await visit(page, `/az/trips/${tripB.id}`, width);
      const tb = await page.evaluate(() => {
        const panel = document.querySelector('[data-testid=buy-advice-panel]');
        const sw = [...document.querySelectorAll('main [role=switch]')].find((x) =>
          (
            document.getElementById(x.getAttribute('aria-labelledby') ?? '')?.textContent ?? ''
          ).includes('İndi almaq vaxtı olanda xəbər ver'),
        );
        return {
          panel: !!panel,
          text: panel?.textContent ?? '',
          on: sw?.getAttribute('aria-checked') === 'true',
          premium: !!panel?.querySelector('a[href*="/premium"]'),
        };
      });
      check(
        tb.panel && tb.text.includes('Bilet alma vaxtı') && tb.text.includes('zəmanət deyil'),
        `/az/trips/:id @${width} shows the "when to buy" panel with the disclaimer`,
      );
      check(tb.on && !tb.premium, `trip "when to buy" switch is on, no Premium link @${width}`);
      await visit(page, `/az/trips/${tripA.id}`, width);
      check(
        (await page.locator('[data-testid=buy-advice-panel]').count()) === 0,
        `trip with the flight bought shows no advice panel @${width}`,
      );
    }
    await page.setViewportSize({ width: 375, height: 812 });
  }
  const fourth = await tripsApi('', { method: 'POST', body: JSON.stringify(tripBody(100)) });
  const fourthBody = await fourth.json().catch(() => ({}));
  check(
    createdB.status === 201 && fourth.status === 403 && fourthBody.error === 'trip_limit',
    `the 4th upcoming trip is refused with 403 trip_limit (${createdB.status}, ${fourth.status} ${fourthBody.error})`,
  );
  if (hasDb && tripA.id) {
    const userId = sql(`SELECT "userId" FROM "Trip" WHERE id = :'id'`, { id: tripA.id });
    const pastId = `smoke-past-${Date.now()}`;
    sql(
      `INSERT INTO "Trip" (id, "userId", "destinationCode", "originAirport", "startDate", "endDate", "updatedAt")
       VALUES (:'id', :'user', 'TR', 'GYD', :'start', :'end', now())`,
      { id: pastId, user: userId, start: isoDay(-20), end: isoDay(-17) },
    );
    tripIds.push(pastId);
    const del = await tripsApi(`/${tripB.id}`, { method: 'DELETE' });
    const again = await tripsApi('', { method: 'POST', body: JSON.stringify(tripBody(100)) });
    const tripC = again.status === 201 ? await again.json() : {};
    if (tripC.id) tripIds.push(tripC.id);
    check(
      del.status === 204 && again.status === 201,
      `with 2 upcoming + 1 past trip a new one is allowed (${del.status}, ${again.status})`,
    );
    const l2 = await (await tripsApi()).json();
    check(
      l2.upcoming?.length === 3 && l2.past?.some((x) => x.id === pastId) && l2.usage?.used === 3,
      `past trips stay listed and are not counted (${l2.upcoming?.length} upcoming, ${l2.past?.length} past)`,
    );
    const gone = await tripsApi(`/${tripB.id}`);
    check(gone.status === 404, `a deleted trip answers 404 (${gone.status})`);
    if (tripB.id)
      check(
        sql(`SELECT count(*) FROM "PriceAlert" WHERE "tripId" = :'id'`, { id: tripB.id }) === '0',
        'deleting a trip removes its price watch',
      );
  } else console.log('skip past-trip and limit checks (no database access)');

  // Another account cannot see or change the trip (404, not 403).
  const otherEmail = `smoke-other-${Date.now()}@travelapp.test`;
  const otherTok = await (
    await fetch(`${BASE}/api/v1/auth/dev`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: otherEmail, password: PASSWORD }),
    })
  ).json();
  const otherAuth = { authorization: `Bearer ${otherTok.token}` };
  const peek = await fetch(`${BASE}/api/v1/trips/${tripA.id}`, { headers: otherAuth });
  const poke = await fetch(`${BASE}/api/v1/trips/${tripA.id}`, {
    method: 'DELETE',
    headers: otherAuth,
  });
  check(
    peek.status === 404 && poke.status === 404,
    `another user's trip answers 404 in the API (${peek.status}, ${poke.status})`,
  );
  const otherCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const otherPage = await otherCtx.newPage();
  await otherPage.goto(`${BASE}/az/sign-in?next=%2Faz%2Ftrips`, { waitUntil: 'networkidle' });
  await otherPage.fill('input[type=email]', otherEmail);
  if (await otherPage.locator('input[name=password]').count())
    await otherPage.fill('input[name=password]', PASSWORD);
  await otherPage.locator('form:has(input[type=email]) button[type=submit]').first().click();
  await otherPage
    .waitForURL((u) => !u.pathname.includes('sign-in'), { timeout: 15000 })
    .catch(() => {});
  const peekWeb = await otherPage.goto(`${BASE}/az/trips/${tripA.id}`);
  check(peekWeb?.status() === 404, `another user's trip page answers 404 (${peekWeb?.status()})`);
  // The empty state for a user without trips.
  await otherPage.goto(`${BASE}/az/trips`, { waitUntil: 'networkidle' });
  const empty = (await otherPage.locator('main').textContent()) ?? '';
  check(
    empty.includes('Hələ səfəriniz yoxdur') &&
      (await otherPage.locator('main a[href="/az/search"]').count()) > 0,
    'empty /az/trips shows "Hələ səfəriniz yoxdur" with a search link',
  );

  // ---------- Trip expenses ("Kim kimə borcludur"): two users in one trip ----------
  if (tripA.id) {
    const ledgerApi = (auth, path = '', init = {}) =>
      fetch(`${BASE}/api/v1/ledgers${path}`, {
        ...init,
        headers: { ...auth, 'content-type': 'application/json', ...(init.headers ?? {}) },
      });
    const expPath = `/az/trips/${tripA.id}/expenses`;
    // Before a ledger exists: the outsider gets 404, signed-out 401.
    const noLedger = await ledgerApi(otherAuth, `?tripId=${tripA.id}`);
    check(
      noLedger.status === 404,
      `outsider: GET /api/v1/ledgers?tripId answers 404 (${noLedger.status})`,
    );
    check(
      (await fetch(`${BASE}/api/v1/ledgers?tripId=${tripA.id}`)).status === 401,
      'ledgers without token answer 401',
    );

    // Owner starts the split on the web (AZN).
    await page.goto(BASE + expPath, { waitUntil: 'networkidle' });
    const startBtn = page.locator('main form button[type=submit]', { hasText: 'Başla' });
    check((await startBtn.count()) === 1, 'trip owner sees "Xərcləri bölməyə başla"');
    const ownerName = page.locator('main input[name=displayName]');
    check(
      (await ownerName.count()) === 1 && (await ownerName.getAttribute('required')) !== null,
      'the start form asks for "Adınız" (required)',
    );
    if (await startBtn.count()) {
      if (!(await ownerName.inputValue().catch(() => ''))) await ownerName.fill('Nigar');
      await page.selectOption('main select[name=currency]', 'AZN');
      await submit(page, startBtn);
    }
    // The server action redirects to the ledger with a client-side navigation.
    await page
      .locator('#who-owes')
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const ownerText = (await page.locator('main').textContent()) ?? '';
    check(ownerText.includes('Kim kimə borcludur'), 'ledger page shows "Kim kimə borcludur"');
    check(
      ownerText.includes('Tətbiq pul köçürmür'),
      'ledger page says the app does not move money',
    );
    const first = await (await ledgerApi(wkAuth, `?tripId=${tripA.id}`)).json();
    const ledgerId = first.ledger?.id ?? '';
    check(
      !!ledgerId && first.ledger.role === 'owner',
      `owner gets the ledger in the API (${first.ledger?.role})`,
    );

    // Not a member yet: 404 on web and API, writes refused.
    check(
      (await ledgerApi(otherAuth, `/${ledgerId}`)).status === 404,
      'outsider: GET /api/v1/ledgers/:id answers 404',
    );
    const outsiderWrite = await ledgerApi(otherAuth, `/${ledgerId}/expenses`, {
      method: 'POST',
      body: JSON.stringify({ amount: '1', currency: 'AZN' }),
    });
    check(outsiderWrite.status === 404, `outsider cannot add an expense (${outsiderWrite.status})`);
    const outsiderInvite = await ledgerApi(otherAuth, `/${ledgerId}/invites`, {
      method: 'POST',
      body: JSON.stringify({ ttlDays: 7, maxUses: 5 }),
    });
    check(
      outsiderInvite.status === 404,
      `outsider cannot create an invite (${outsiderInvite.status})`,
    );
    const outsiderWeb = await otherPage.goto(BASE + expPath);
    check(
      outsiderWeb?.status() === 404,
      `outsider: ledger page answers 404 (${outsiderWeb?.status()})`,
    );

    // Owner creates an invite (7 days, 5 uses) on the web: link + code shown once.
    await page.goto(BASE + expPath, { waitUntil: 'networkidle' });
    await page.locator('main button', { hasText: 'Dəvət et' }).first().click();
    await page.locator('dialog[open] button', { hasText: 'Dəvət yarat' }).click();
    await page
      .locator('[data-testid=invite-url]')
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const inviteUrl = (
      (await page
        .locator('[data-testid=invite-url]')
        .textContent()
        .catch(() => '')) ?? ''
    ).trim();
    const inviteCode = (
      (await page
        .locator('[data-testid=invite-code]')
        .textContent()
        .catch(() => '')) ?? ''
    ).trim();
    check(
      /\/az\/expenses\/join\/[A-Za-z0-9_-]{43}$/.test(inviteUrl),
      `invite link is shown (${inviteUrl.slice(0, 40)}…)`,
    );
    check(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(inviteCode), `invite code is shown (${inviteCode})`);
    const invitePath = inviteUrl ? new URL(inviteUrl).pathname : '/az/expenses/join/x';
    check(
      !!inviteUrl && !new URL(inviteUrl).host.includes('evil'),
      `invite link uses the site URL or this server (${inviteUrl ? new URL(inviteUrl).origin : '-'})`,
    );
    // A Host header never reaches the link (production uses the configured site URL; a local
    // server only loopback hosts).
    {
      const spoof = await ledgerApi(wkAuth, `/${ledgerId}/invites`, {
        method: 'POST',
        headers: {
          ...wkAuth,
          'content-type': 'application/json',
          'x-forwarded-host': 'evil.example',
        },
        body: JSON.stringify({ ttlDays: 1, maxUses: 1 }),
      });
      const sj = await spoof.json().catch(() => ({}));
      check(
        spoof.status === 201 && !String(sj.url ?? sj.invite?.url ?? '').includes('evil.example'),
        `a spoofed Host header does not change the invite link (${spoof.status})`,
      );
      // Revoke: the link stops working at once (same 410 as any invalid invite).
      const invId = sj.invite?.id ?? sj.id ?? '';
      const rv = await ledgerApi(wkAuth, `/${ledgerId}/invites/${invId}`, { method: 'DELETE' });
      check(rv.ok, `the owner revokes an invite (${rv.status})`);
      const revoked = await fetch(`${BASE}/api/v1/expense-invites/preview`, {
        method: 'POST',
        headers: { ...otherAuth, 'content-type': 'application/json' },
        body: JSON.stringify({ token: sj.token ?? sj.invite?.token ?? '' }),
      });
      check(revoked.status === 410, `a revoked invite answers 410 (${revoked.status})`);
    }
    if (hasDb)
      check(
        sql(
          `SELECT count(*) FROM "ExpenseInvite" WHERE "ledgerId" = :'l' AND "maxUses" = 5 AND "tokenHash" <> :'t'`,
          {
            l: ledgerId,
            t: invitePath.split('/').pop() ?? '',
          },
        ) === '1',
        'invite is stored as a hash only (7 days, 5 uses)',
      );
    await page.keyboard.press('Escape');

    // Signed out: only the sign-in prompt, no trip, owner or members.
    const anonCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const anon = await anonCtx.newPage();
    await anon.goto(BASE + invitePath, { waitUntil: 'networkidle' });
    const anonText = (await anon.locator('main').textContent()) ?? '';
    check(
      anonText.includes('Xərc siyahısına qoşulmaq üçün daxil olun') &&
        !anonText.includes('Gürcüstan') &&
        !anonText.includes('üzv'),
      'signed-out invite link shows only the sign-in prompt',
    );
    await anonCtx.close();
    const badPreview = await fetch(`${BASE}/api/v1/expense-invites/preview`, {
      method: 'POST',
      headers: { ...otherAuth, 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'ZZZZ-ZZZZ' }),
    });
    check(badPreview.status === 410, `a wrong invite code answers 410 (${badPreview.status})`);

    // The second user opens the link, sees the preview and joins with a display name.
    await otherPage.goto(BASE + invitePath, { waitUntil: 'networkidle' });
    const joinText = (await otherPage.locator('main').textContent()) ?? '';
    check(
      joinText.includes('sizi xərc siyahısına dəvət edir') && joinText.includes('Gürcüstan'),
      'invite preview shows the owner and the trip',
    );
    check(
      joinText.includes('E-poçt və telefon nömrəniz görünmür'),
      'invite preview says e-mail and phone stay hidden',
    );
    const nameInput = otherPage.locator('[data-testid=join-card] input');
    if (await nameInput.count()) await nameInput.fill('Aysel');
    await otherPage.locator('[data-testid=join-card] button[type=submit]').click();
    await otherPage.waitForURL((u) => u.pathname === expPath, { timeout: 20000 }).catch(() => {});
    await otherPage.waitForLoadState('networkidle');
    check(
      new URL(otherPage.url()).pathname === expPath,
      `joining opens the ledger (${new URL(otherPage.url()).pathname})`,
    );

    // Owner adds a 50 GEL expense on the web (converted at the stored rate), with a note.
    await page.goto(BASE + expPath, { waitUntil: 'networkidle' });
    await page.locator('main button', { hasText: 'Xərc əlavə et' }).first().click();
    const dlg = page.locator('dialog[open]');
    await dlg.locator('input[inputmode=decimal]').first().fill('50');
    await dlg.locator('select').first().selectOption('GEL');
    await dlg.locator('input[placeholder]').last().fill('Xinkali smoke');
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 15000 }),
      dlg.locator('button[type=submit]').click(),
    ]);
    await page.waitForLoadState('networkidle');
    await page
      .locator('[data-testid=expenses] li')
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    check(
      (await page.locator('[data-testid=expenses] li').count()) === 1,
      'the expense appears in the list',
    );
    if (hasDb) {
      const desc = sql(`SELECT description FROM "Expense" WHERE "ledgerId" = :'l' LIMIT 1`, {
        l: ledgerId,
      });
      check(
        desc.startsWith('v1.') && !desc.includes('Xinkali'),
        'the expense note is stored encrypted',
      );
      const rate = sql(
        `SELECT "rateSource" || ' ' || "rateMicros" FROM "Expense" WHERE "ledgerId" = :'l' LIMIT 1`,
        { l: ledgerId },
      );
      check(
        /^\S+ \d+$/.test(rate) && !rate.endsWith(' 1000000'),
        `the GEL expense stores its rate and source (${rate})`,
      );
    }
    await page.locator('[data-testid=expenses] li button').first().click();
    const rateLine =
      (await page
        .locator('[data-testid=rate-line]')
        .textContent()
        .catch(() => '')) ?? '';
    check(
      /^1 GEL = \d+,\d{4} AZN · .+, \d\d\.\d\d\.\d{4}$/.test(rateLine.trim()),
      `expense detail shows the rate, source and date (${rateLine.trim()})`,
    );
    await page.keyboard.press('Escape');

    // The member adds 20 AZN through the API, split between both.
    {
      const v = (await (await ledgerApi(otherAuth, `/${ledgerId}`)).json()).ledger;
      const mine = v?.me?.participantId;
      const all = (v?.participants ?? []).map((p) => p.id);
      const add = await ledgerApi(otherAuth, `/${ledgerId}/expenses`, {
        method: 'POST',
        body: JSON.stringify({
          payerId: mine,
          amount: '20',
          currency: 'AZN',
          category: 'transport',
          spentOn: new Date().toISOString().slice(0, 10),
          splitMode: 'equal',
          participantIds: all,
        }),
      });
      check(add.status === 201, `the member adds an expense via the API (${add.status})`);
    }

    // Both see the same balances and the same "who owes whom", on the web and in the API.
    const ownerJson = await (await ledgerApi(wkAuth, `/${ledgerId}`)).text();
    const memberJson = await (await ledgerApi(otherAuth, `/${ledgerId}`)).text();
    const o = JSON.parse(ownerJson).ledger;
    const m = JSON.parse(memberJson).ledger;
    const cents = (l) => (l?.balances ?? []).map((b) => b.balanceCents).join(',');
    const tr = (l) =>
      (l?.transfers ?? []).map((x) => `${x.fromId}>${x.toId}:${x.amountCents}`).join(',');
    check(
      cents(o) === cents(m) && cents(o) !== '',
      `owner and member see the same balances (${cents(o)})`,
    );
    check(
      tr(o) === tr(m) && (o?.transfers ?? []).length === 1,
      `owner and member see the same transfer (${tr(o)})`,
    );
    check(
      !ownerJson.includes('@travelapp.test') &&
        !memberJson.includes('@travelapp.test') &&
        (!hasDb ||
          !memberJson.includes(
            sql(`SELECT id FROM "User" WHERE email = :'e'`, { e: otherEmail }) || 'no-id',
          )),
      'ledger JSON has no e-mails or user ids',
    );

    // ---------- Offline trip pack (mobile): GET /api/v1/trips/:id/offline-pack ----------
    {
      const packUrl = (id) => `${BASE}/api/v1/trips/${id}/offline-pack?locale=az`;
      const anonCtxPage = async (url) => {
        const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
        const pg = await ctx.newPage();
        await pg.goto(url, { waitUntil: 'networkidle' });
        const text = (await pg.locator('main').textContent()) ?? '';
        if (process.env.SMOKE_SHOTS)
          await pg.screenshot({ path: `${process.env.SMOKE_SHOTS}/offline-az-375.png` });
        await ctx.close();
        return text;
      };
      const noTok = await fetch(packUrl(tripA.id));
      check(noTok.status === 401, `offline pack without token answers 401 (${noTok.status})`);
      const outsider = await fetch(packUrl(tripA.id), { headers: otherAuth });
      check(
        outsider.status === 404,
        `offline pack: a ledger member who does not own the trip gets 404 (${outsider.status})`,
      );
      const missing = await fetch(packUrl('no-such-trip'), { headers: wkAuth });
      check(
        missing.status === 404,
        `offline pack of a missing trip answers 404 (${missing.status})`,
      );
      const res = await fetch(packUrl(tripA.id), { headers: wkAuth });
      const raw = await res.text();
      const pack = JSON.parse(raw || '{}');
      check(
        res.status === 200 && (res.headers.get('cache-control') ?? '').includes('no-store'),
        `owner gets the offline pack with Cache-Control: no-store (${res.status})`,
      );
      // Exactly the fields of the spec, at every level.
      const ALLOWED = {
        '': [
          'version',
          'tripId',
          'userKey',
          'generatedAt',
          'locale',
          'trip',
          'flightHotel',
          'visa',
          'links',
          'country',
          'budget',
          'expenses',
          'notes',
        ],
        trip: [
          'destinationCode',
          'name',
          'flag',
          'originAirport',
          'startDate',
          'endDate',
          'nights',
          'days',
          'travelers',
          'display',
        ],
        'trip.display': ['range', 'nights', 'travelers'],
        flightHotel: [
          'savedFlightText',
          'savedHotelText',
          'flightBought',
          'hotelBooked',
          'flightUrl',
          'hotelUrl',
        ],
        visa: ['type', 'visaFree', 'maxStayDays', 'maxStayText', 'notes', 'altEntry', 'checklist'],
        'visa.altEntry': ['visas', 'maxStayText', 'conditions'],
        'visa.checklist': ['items', 'progress'],
        'visa.checklist.items[]': ['id', 'label', 'description', 'required', 'checked'],
        'visa.checklist.progress': ['done', 'total', 'requiredDone', 'requiredTotal', 'ready'],
        'links[]': ['kind', 'url', 'provider'],
        country: ['currency', 'currencyName', 'rate', 'plugType', 'language', 'tips'],
        'country.rate': ['from', 'to', 'micros', 'value', 'date', 'source'],
        budget: ['totalCents', 'currency', 'total'],
        expenses: [
          'currency',
          'totalCents',
          'total',
          'count',
          'summary',
          'me',
          'transfers',
          'balances',
        ],
        'expenses.me': ['balanceCents', 'balance', 'direction'],
        'expenses.transfers[]': ['from', 'to', 'amountCents', 'amount'],
        'expenses.balances[]': ['name', 'isMe', 'balanceCents', 'balance', 'direction', 'word'],
      };
      const extra = [];
      const walk = (v, path) => {
        if (Array.isArray(v)) return v.forEach((x) => walk(x, `${path}[]`));
        if (!v || typeof v !== 'object') return;
        const allowed = ALLOWED[path];
        if (!allowed) return extra.push(path || '(root)');
        for (const [k, x] of Object.entries(v)) {
          if (!allowed.includes(k)) extra.push(`${path ? path + '.' : ''}${k}`);
          else walk(x, path ? `${path}.${k}` : k);
        }
      };
      walk(pack, '');
      check(
        extra.length === 0,
        `offline pack has no fields beyond the spec (${extra.join(', ') || 'none'})`,
      );
      check(
        pack.version === 1 &&
          pack.tripId === tripA.id &&
          /^[0-9a-f]{64}$/.test(pack.userKey ?? '') &&
          pack.notes === NOTE &&
          typeof pack.trip?.startDate === 'string',
        'offline pack: version 1, trip dates, decrypted notes, hashed user key',
      );
      check(
        !/lastVerifiedAt|"stale"|freshness|esim|insurance|tours|buyAdvice/i.test(raw),
        'offline pack has no verification dates, offers or buy advice',
      );
      check(
        !!pack.expenses &&
          pack.expenses.count >= 1 &&
          pack.expenses.balances.length >= 2 &&
          !raw.includes('Xinkali') &&
          !raw.includes('@travelapp.test') &&
          (!hasDb ||
            !raw.includes(
              sql(`SELECT id FROM "User" WHERE email = :'e'`, { e: otherEmail }) || 'no-id',
            )),
        `offline pack expenses: balances by name only, no descriptions, e-mails or ids (${pack.expenses?.count})`,
      );
      const me = await (await fetch(`${BASE}/api/v1/me`, { headers: wkAuth })).json();
      check(me.offlineKey === pack.userKey, 'GET /api/v1/me offlineKey matches the pack user key');
      // Web stays online-only: the service worker keeps only the offline pages, which point to the app.
      const sw = await (await fetch(`${BASE}/sw.js`)).text();
      check(
        sw.includes('`/${l}/offline`') && !/trips|offline-pack/.test(sw),
        'sw.js caches only the /{locale}/offline pages (no trip pages)',
      );
      const off = await anonCtxPage(`${BASE}/az/offline`);
      check(
        off.includes('mobil tətbiqdə') && off.includes('Oflayn saxla'),
        '/az/offline points to "Oflayn saxla" in the mobile app',
      );
    }

    // ---------- Passport validity (Pasport müddəti) ----------
    {
      const meApi = (init = {}) =>
        fetch(`${BASE}/api/v1/me`, {
          ...init,
          headers: { ...wkAuth, 'content-type': 'application/json', ...(init.headers ?? {}) },
        });
      const noTok = await fetch(`${BASE}/api/v1/passport-check`);
      // Signed out: sign-in prompt on Pasportum; a draft-only country says "check the official site".
      const anonPp = await (await fetch(`${BASE}/az/passport`)).text();
      check(
        anonPp.includes('/az/sign-in') && anonPp.includes('noindex'),
        'signed-out /az/passport shows the sign-in prompt (noindex)',
      );
      const anonFr = await (await fetch(`${BASE}/az/country/france`)).text();
      check(
        anonFr.includes('Pasport tələbi') && anonFr.includes('Rəsmi saytda yoxlayın'),
        'a country with only a draft rule says "Rəsmi saytda yoxlayın", never OK',
      );
      check(
        noTok.status === 401,
        `/api/v1/passport-check without token answers 401 (${noTok.status})`,
      );
      const bad = await meApi({
        method: 'PATCH',
        body: JSON.stringify({ passportExpiresOn: '2027-02-30' }),
      });
      const badJson = await bad.json().catch(() => ({}));
      check(
        bad.status === 400 && (badJson.fields ?? []).includes('passportExpiresOn'),
        `PATCH /api/v1/me rejects an impossible expiry date (${bad.status})`,
      );
      // Verify one draft rule (AZ → DE) for this run only; restored below.
      const prev = hasDb
        ? sql(
            `SELECT "verifiedBy" || '|' || to_char("lastVerifiedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS') FROM "PassportValidityRule" WHERE "passportCountryCode" = 'AZ' AND "destinationCode" = 'DE'`,
          )
        : '';
      if (prev) {
        try {
          sql(
            `UPDATE "PassportValidityRule" SET "verifiedBy" = 'smoke-test', "lastVerifiedAt" = now() WHERE "passportCountryCode" = 'AZ' AND "destinationCode" = 'DE'`,
          );
          // Expires the day after the Georgia trip starts: blocked for Schengen (+3 months), and the
          // Georgia trip (no rule) still says the passport ends during the trip.
          const expiry = isoDay(61);
          const set = await meApi({
            method: 'PATCH',
            body: JSON.stringify({ passportExpiresOn: expiry }),
          });
          const setMe = await set.json().catch(() => ({}));
          check(
            set.status === 200 &&
              setMe.passport?.expiresOn === expiry &&
              setMe.passport?.remindExpiry === true,
            `PATCH /api/v1/me saves the passport expiry date (${set.status})`,
          );
          const stored = sql(
            `SELECT p."expiresOn" FROM "Passport" p JOIN "User" u ON u.id = p."userId" WHERE u.email = :'e'`,
            { e: EMAIL },
          );
          check(
            stored.startsWith('v1.') && !stored.includes(expiry),
            'the expiry date is stored encrypted',
          );
          const plain = await meApi({
            method: 'PATCH',
            body: JSON.stringify({ displayName: 'Smoke' }),
          });
          check(
            (await plain.json().catch(() => ({}))).passport?.expiresOn === expiry,
            'a profile save without the date keeps it (passport row updated in place)',
          );
          const pc = await fetch(`${BASE}/api/v1/passport-check?locale=az`, { headers: wkAuth });
          const pcText = await pc.text();
          const pcJson = JSON.parse(pcText || '{}');
          check(
            pc.status === 200 && (pcJson.blocked ?? []).some((b) => b.code === 'DE'),
            `/api/v1/passport-check lists Germany as blocked (${pc.status})`,
          );
          check(
            !(pcJson.blocked ?? []).some((b) => b.code === 'FR'),
            'unverified draft rules (France) are not shown',
          );
          const ctry = await (
            await fetch(`${BASE}/api/v1/countries/germany?passport=AZ&locale=az`, {
              headers: wkAuth,
            })
          ).text();
          check(
            /"passportRule":\{/.test(ctry) && /"passportCheck":\{"status":"blocked"/.test(ctry),
            'GET /api/v1/countries/germany has the passport rule and a blocked check',
          );
          check(
            !/verifiedBy|lastVerifiedAt|reviewNote/.test(
              pcText +
                JSON.stringify([
                  JSON.parse(ctry || '{}').passportRule,
                  JSON.parse(ctry || '{}').passportCheck,
                ]),
            ),
            'passport JSON has no verification data or review notes',
          );
          if (tripA.id) {
            const one = await (await tripsApi(`/${tripA.id}?locale=az`)).json().catch(() => ({}));
            check(
              one.passportCheck?.status === 'ends_during_trip',
              `trip to Georgia (no rule) says the passport ends during the trip (${one.passportCheck?.status})`,
            );
          }
          await page.goto(`${BASE}/az/passport`, { waitUntil: 'networkidle' });
          const pp = await page.evaluate(() => ({
            h1: document.querySelector('h1')?.textContent ?? '',
            text: document.body.innerText,
            scroll: document.documentElement.scrollWidth,
          }));
          check(
            pp.h1.includes('Pasportum') && pp.text.includes('Almaniya'),
            '/az/passport lists Germany',
          );
          check(pp.scroll <= 375, `/az/passport has no sideways scroll @375 (${pp.scroll}px)`);
          await page.goto(`${BASE}/az/country/germany`, { waitUntil: 'networkidle' });
          const cp = await page.evaluate(() => document.body.innerText);
          check(
            cp.includes('Pasport tələbi') && cp.includes('artıq gedə bilməzsiniz'),
            '/az/country/germany shows the blocked passport block',
          );
          if (tripA.id) {
            await page.goto(`${BASE}/az/trips/${tripA.id}`, { waitUntil: 'networkidle' });
            check(
              (await page.evaluate(() => document.body.innerText)).includes('səfər bitmədən'),
              'trip page shows the passport card',
            );
          }
          await page.goto(`${BASE}/az/profile`, { waitUntil: 'networkidle' });
          check(
            (await page.inputValue('#passportExpiresOn').catch(() => '')) === expiry,
            'profile shows the saved expiry date',
          );
          await submit(page, page.locator('form:has(input[name=homeAirport]) button[type=submit]'));
          const after = await (await meApi()).json().catch(() => ({}));
          check(
            after.passport?.expiresOn === expiry,
            'saving the web profile keeps the expiry date',
          );
          const cleared = await meApi({
            method: 'PATCH',
            body: JSON.stringify({ passportExpiresOn: null }),
          });
          check(
            (await cleared.json().catch(() => ({}))).passport?.expiresOn === null,
            'PATCH /api/v1/me with null clears the expiry date',
          );
          // Keep a date for the export check below.
          await meApi({ method: 'PATCH', body: JSON.stringify({ passportExpiresOn: expiry }) });
          globalThis.__smokePassportExpiry = expiry;
        } finally {
          const [by, at] = prev.split('|');
          sql(
            `UPDATE "PassportValidityRule" SET "verifiedBy" = :'by', "lastVerifiedAt" = :'at'::timestamp WHERE "passportCountryCode" = 'AZ' AND "destinationCode" = 'DE'`,
            { by, at },
          );
        }
      } else console.log('skip passport validity checks (no database or no AZ→DE draft rule)');
    }
    await page.goto(BASE + expPath, { waitUntil: 'networkidle' });
    await otherPage.goto(BASE + expPath, { waitUntil: 'networkidle' });
    const amt = async (pg) =>
      (
        (await pg
          .locator('[data-testid=transfer-amount]')
          .first()
          .textContent()
          .catch(() => '')) ?? ''
      ).trim();
    const [oa, ma] = [await amt(page), await amt(otherPage)];
    check(!!oa && oa === ma, `web pages show the same amount to both (${oa} / ${ma})`);
    // Phone: stacked balance rows with the word, not only colour.
    {
      await page.setViewportSize({ width: 375, height: 812 });
      const rows = page.locator('[data-testid=balances-phone]');
      const txt = (await rows.textContent().catch(() => '')) ?? '';
      check(
        (await rows.isVisible().catch(() => false)) &&
          txt.includes('alacaq') &&
          txt.includes('borclu'),
        'phone balances: stacked rows with "alacaq" / "borclu"',
      );
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      check(!sideways, 'ledger page has no sideways scroll at 375 px');
      await page.setViewportSize({ width: 1440, height: 900 });
      const cols = await page.evaluate(() => {
        const a = document.querySelector('#who-owes')?.getBoundingClientRect();
        const b = document.querySelector('#expense-list')?.getBoundingClientRect();
        return a && b ? b.left - a.left : 0;
      });
      check(
        cols > 300,
        `two columns at 1440 px (expense list ${Math.round(cols)} px to the right)`,
      );
      await page.setViewportSize({ width: 375, height: 812 });
    }
    const leaveEarly = await ledgerApi(otherAuth, `/${ledgerId}/leave`, { method: 'POST' });
    check(
      leaveEarly.status === 409,
      `a member with a nonzero balance cannot leave (${leaveEarly.status})`,
    );

    // Settle: the debtor taps "Ödədim" → pending; the receiver confirms "Aldım" → all settled.
    const x = o?.transfers?.[0];
    const debtorPage = x?.fromId === m?.me?.participantId ? otherPage : page;
    const receiverPage = debtorPage === page ? otherPage : page;
    const paid = debtorPage.locator('[data-testid=transfers] button', { hasText: 'Ödədim' });
    check((await paid.count()) === 1, 'the debtor sees "Ödədim"');
    if (await paid.count()) {
      await Promise.all([
        debtorPage.waitForResponse((r) => r.request().method() === 'POST', { timeout: 15000 }),
        paid.click(),
      ]);
      await debtorPage.waitForLoadState('networkidle');
    }
    await debtorPage
      .locator('[data-testid=pending]')
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    check(
      (
        await debtorPage
          .locator('[data-testid=pending]')
          .textContent()
          .catch(() => '')
      )?.includes('Təsdiq gözləyir') ?? false,
      'the payment waits for confirmation',
    );
    check(
      (await debtorPage
        .locator('[data-testid=transfers] button', { hasText: 'Ödədim' })
        .count()) === 0,
      'while pending, the transfer row shows the pending state instead of "Ödədim"',
    );
    await receiverPage.goto(BASE + expPath, { waitUntil: 'networkidle' });
    const got = receiverPage.locator('[data-testid=pending] button', { hasText: 'Aldım' });
    check((await got.count()) === 1, 'the receiver sees "Aldım"');
    if (await got.count()) {
      await Promise.all([
        receiverPage.waitForResponse((r) => r.request().method() === 'POST', { timeout: 15000 }),
        got.click(),
      ]);
      await receiverPage.waitForLoadState('networkidle');
    }
    await receiverPage
      .locator('[data-testid=all-settled]')
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    check(
      (await receiverPage.locator('[data-testid=all-settled]').count()) === 1,
      'after confirming, "Hamı hesablaşıb" is shown',
    );
    const after = (await (await ledgerApi(otherAuth, `/${ledgerId}`)).json()).ledger;
    const afterOwner = (await (await ledgerApi(wkAuth, `/${ledgerId}`)).json()).ledger;
    check(
      after?.allSettled === true && afterOwner?.allSettled === true,
      'both see everyone settled in the API',
    );
    check(
      (after?.balances ?? []).every((b) => b.balanceCents === 0),
      'all balances are 0 after the settle-up',
    );

    // A member cannot delete the owner's expense (403); shared list on /trips.
    const ownerExpense = (afterOwner?.expenses ?? []).find((e) => e.currency === 'GEL');
    const del = await ledgerApi(otherAuth, `/${ledgerId}/expenses/${ownerExpense?.id ?? 'x'}`, {
      method: 'DELETE',
    });
    check(del.status === 403, `a member cannot delete the owner's expense (${del.status})`);
    await otherPage.goto(`${BASE}/az/trips`, { waitUntil: 'networkidle' });
    check(
      (await otherPage.locator('[data-testid=shared-ledgers] li').count()) === 1,
      'the member sees the ledger under "Paylaşılan xərclər"',
    );
    // Ledger + join pages on phone and desktop.
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await visit(page, expPath, width);
      await visit(page, '/az/expenses/join', width);
    }
    await page.setViewportSize({ width: 375, height: 812 });
    for (const l of ['en', 'ru', 'tr']) {
      const r = await page.goto(`${BASE}/${l}/trips/${tripA.id}/expenses`, {
        waitUntil: 'networkidle',
      });
      check(r?.status() === 200, `/${l} ledger page answers 200`);
    }
    // Members list: the owner adds and removes a plain name; a member cannot remove anyone.
    {
      const add = await ledgerApi(wkAuth, `/${ledgerId}/participants`, {
        method: 'POST',
        headers: { ...wkAuth, 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Leyla' }),
      });
      const lj = (await add.json().catch(() => ({}))).ledger;
      const leyla = (lj?.participants ?? []).find((p) => p.name === 'Leyla');
      check(add.status === 201 && !!leyla, `the owner adds a plain-name friend (${add.status})`);
      const memberRm = await ledgerApi(otherAuth, `/${ledgerId}/participants/${leyla?.id ?? 'x'}`, {
        method: 'DELETE',
      });
      check(memberRm.status === 403, `a member cannot remove anyone (${memberRm.status})`);
      const ownerRm = await ledgerApi(wkAuth, `/${ledgerId}/participants/${leyla?.id ?? 'x'}`, {
        method: 'DELETE',
      });
      check(ownerRm.ok, `the owner removes a member with a 0 balance (${ownerRm.status})`);
    }
    // Buddy plan path: an accepted member sees "Xərclərə qoşul"; a pending requester gets 404.
    if (hasDb) {
      const planId = `smokeplan${Date.now()}`;
      sql(
        `INSERT INTO "TripPlan" (id, "ownerId", "destinationCode", "startDate", "endDate", spots, description, "updatedAt")
         SELECT :'p', id, 'GE', current_date + 20, current_date + 25, 2, 'smoke plan', now() FROM "User" WHERE email = :'e'`,
        { p: planId, e: EMAIL },
      );
      sql(
        `INSERT INTO "JoinRequest" (id, "planId", "requesterId", message, status, "updatedAt")
         SELECT :'j', :'p', id, 'hi', 'accepted', now() FROM "User" WHERE email = :'e'`,
        { j: `${planId}j`, p: planId, e: otherEmail },
      );
      const st = await ledgerApi(wkAuth, '', {
        method: 'POST',
        headers: { ...wkAuth, 'content-type': 'application/json' },
        body: JSON.stringify({ planId, currency: 'TRY', displayName: 'Nigar' }),
      });
      check(st.status === 201, `the plan owner starts a plan ledger (${st.status})`);
      const planPath = `/az/buddy/plans/${planId}/expenses`;
      await otherPage.goto(BASE + planPath, { waitUntil: 'networkidle' });
      const joinBtn = otherPage.locator('main form button[type=submit]', {
        hasText: 'Xərclərə qoşul',
      });
      check((await joinBtn.count()) === 1, 'an accepted plan member sees "Xərclərə qoşul"');
      if (await joinBtn.count()) await submit(otherPage, joinBtn);
      await otherPage
        .locator('#who-owes')
        .waitFor({ timeout: 15000 })
        .catch(() => {});
      check(
        (await otherPage.locator('#who-owes').count()) === 1,
        'joining the plan ledger opens "Kim kimə borcludur"',
      );
      sql(`UPDATE "JoinRequest" SET status = 'pending' WHERE id = :'j'`, { j: `${planId}j` });
      const rp = await ledgerApi(otherAuth, `?planId=${planId}`);
      const rpj = await rp.json().catch(() => ({}));
      // Spec: a member who leaves the plan keeps read-only access so debts stay visible.
      check(
        rp.status === 200 && rpj.ledger?.writable === false,
        `a member who left the plan keeps read-only access (${rp.status}, writable ${rpj.ledger?.writable})`,
      );
      const roAdd = await ledgerApi(otherAuth, `/${rpj.ledger?.id ?? 'x'}/expenses`, {
        method: 'POST',
        headers: { ...otherAuth, 'content-type': 'application/json' },
        body: JSON.stringify({
          amount: '5',
          currency: 'TRY',
          spentOn: new Date().toISOString().slice(0, 10),
        }),
      });
      check(roAdd.status === 403, `a read-only member cannot add an expense (${roAdd.status})`);
      sql(`DELETE FROM "TripPlan" WHERE id = :'p'`, { p: planId });
    }
    // Deleting the member keeps their history as "Silinmiş istifadəçi" (checked after deletion below).
    globalThis.__smokeLedgerId = ledgerId;
  } else check(false, 'trip expenses: needs a trip');
  await otherCtx.close();
  const otherGone = await fetch(`${BASE}/api/v1/me`, {
    method: 'DELETE',
    headers: { ...otherAuth, 'content-type': 'application/json' },
    body: JSON.stringify({ confirm: 'DELETE' }),
  });
  check(otherGone.status === 204, `second test account is deleted (${otherGone.status})`);
  if (hasDb && globalThis.__smokeLedgerId) {
    const shown = await (
      await fetch(`${BASE}/api/v1/ledgers/${globalThis.__smokeLedgerId}`, { headers: wkAuth })
    ).json();
    check(
      (shown.ledger?.participants ?? []).some((p) => p.name === 'Silinmiş istifadəçi'),
      'a deleted member is shown as "Silinmiş istifadəçi"',
    );
    check(
      sql(
        `SELECT count(*) FROM "Expense" WHERE "ledgerId" = :'l' AND "createdById" IS NOT NULL AND "currency" = 'AZN'`,
        {
          l: globalThis.__smokeLedgerId,
        },
      ) === '0',
      "the deleted member's expenses keep no link to their account",
    );
  }

  // List and trip page on phone and desktop: no sideways scroll, no console errors.
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
    await visit(page, '/az/trips', width);
    if (tripA.id) await visit(page, `/az/trips/${tripA.id}`, width);
    await visit(page, '/az/trips/new', width);
  }
  await page.setViewportSize({ width: 375, height: 812 });

  // Data export: the trip with decrypted notes, switches and reminder log.
  const exp = await page.request.get(`${BASE}/api/me/export?l=az`);
  const data = exp.status() === 200 ? await exp.json() : {};
  const expTrip = (data.trips ?? []).find((x) => x.id === tripA.id);
  check(
    !!expTrip && expTrip.notes === NOTE && expTrip.flightBought === true,
    `data export has the trip with decrypted notes and switches (${exp.status()})`,
  );
  check(
    !!expTrip && Array.isArray(expTrip.reminderLog) && 'priceWatch' in expTrip,
    'data export has the trip reminder log and price watch',
  );
  if (globalThis.__smokePassportExpiry)
    check(
      (data.passports ?? []).some((x) => x.expiresOn === globalThis.__smokePassportExpiry),
      'data export has the decrypted passport expiry date',
    );
  const exportUserId = data.profile?.id ?? '';

  // Price alert: create one from the form.
  await page.goto(`${BASE}/az/alerts`, { waitUntil: 'networkidle' });
  const before = await page.locator('a[href*="/az/alerts/"]').count();
  // The form sits in a sheet behind the page's one primary action "Yeni xəbərdarlıq".
  await page.locator('main button[aria-haspopup=dialog]', { hasText: 'Yeni xəbərdarlıq' }).click();
  await page.selectOption('select[name=destination]', { index: 1 });
  await page.fill('input[name=maxPrice]', '300');
  await submit(page, page.locator('form:has(select[name=destination]) button[type=submit]'));
  await page.goto(`${BASE}/az/alerts`, { waitUntil: 'networkidle' });
  const after = await page.locator('a[href*="/az/alerts/"]').count();
  check(after === before + 1, `price alert is created (${before} -> ${after})`);
  if (after > 0) {
    await page.locator('a[href*="/az/alerts/"]').first().click();
    await page.waitForURL(/\/az\/alerts\/[^/]+$/, { timeout: 15000 }).catch(() => {});
    check(/\/az\/alerts\/[^/]+$/.test(new URL(page.url()).pathname), 'alert detail page opens');
    const alertId = /\/az\/alerts\/([^/?]+)/.exec(new URL(page.url()).pathname)?.[1] ?? '';
    await buyAdviceChecks(page, alertId);
    if (alertId) {
      const one = await fetch(`${BASE}/api/v1/alerts/${alertId}?locale=az`, { headers: wkAuth });
      const oj = one.status === 200 ? await one.json() : {};
      const all = await fetch(`${BASE}/api/v1/alerts?locale=az`, { headers: wkAuth });
      const aj = all.status === 200 ? await all.json() : {};
      const listed = (aj.items ?? []).find((x) => x.id === alertId);
      check(
        !!oj.buyAdvice && oj.buyAdvice.state === listed?.buyAdvice?.state,
        `GET /api/v1/alerts/:id and the list give the same advice (${oj.buyAdvice?.state})`,
      );
      if (hasDb) check(oj.buyAdvice?.state === 'buy', 'API advice matches the web card ("buy")');
      check(
        Array.isArray(oj.buyAdvice?.reasons) &&
          oj.buyAdvice.reasons.length >= 1 &&
          oj.buyAdvice.reasons.length <= 3 &&
          typeof oj.buyAdvice.points === 'number' &&
          typeof oj.buyAdvice.display?.disclaimer === 'string',
        'API buyAdvice has 1–3 reason codes, points and the disclaimer',
      );
      const off = await fetch(`${BASE}/api/v1/alerts/${alertId}`, {
        method: 'PATCH',
        headers: { ...wkAuth, 'content-type': 'application/json' },
        body: JSON.stringify({ notifyBuyAdvice: false }),
      });
      const offj = off.status === 200 ? await off.json() : {};
      check(
        off.status === 200 && offj.notifyBuyAdvice === false,
        `PATCH notifyBuyAdvice (free plan) answers 200 (${off.status})`,
      );
      check(
        typeof offj.hasChannel === 'boolean',
        'alert detail API says whether a channel is connected',
      );
      for (const method of ['GET', 'PATCH']) {
        const r = await fetch(`${BASE}/api/v1/alerts/${alertId}`, {
          method,
          headers: { 'content-type': 'application/json' },
          body: method === 'PATCH' ? JSON.stringify({ notifyBuyAdvice: true }) : undefined,
        });
        check(
          r.status === 401,
          `${method} /api/v1/alerts/:id without token answers 401 (${r.status})`,
        );
      }
      // Paused: the last advice stays with "Dayandırılıb" and the switch cannot be used.
      const pause = await fetch(`${BASE}/api/v1/alerts/${alertId}`, {
        method: 'PATCH',
        headers: { ...wkAuth, 'content-type': 'application/json' },
        body: JSON.stringify({ active: false }),
      });
      check(pause.status === 200, `pausing the alert answers 200 (${pause.status})`);
      await page.goto(`${BASE}/az/alerts/${alertId}`, { waitUntil: 'networkidle' });
      await page
        .locator('[data-testid=buy-advice-panel]')
        .waitFor({ timeout: 10000 })
        .catch(() => {});
      const paused = await page.evaluate(() => {
        const panel = document.querySelector('[data-testid=buy-advice-panel]');
        const sw = panel?.querySelector('[role=switch]');
        return { text: panel?.textContent ?? '', disabled: !!sw && sw.hasAttribute('disabled') };
      });
      check(
        paused.text.includes('Dayandırılıb') && paused.disabled,
        'paused alert: advice marked "Dayandırılıb", switch disabled',
      );
      await fetch(`${BASE}/api/v1/alerts/${alertId}`, {
        method: 'PATCH',
        headers: { ...wkAuth, 'content-type': 'application/json' },
        body: JSON.stringify({ active: true }),
      });
    }
  }

  // Visa checklist: tick the first item and see it kept after a reload.
  await page.goto(`${BASE}/az/visa`, { waitUntil: 'networkidle' });
  const firstList = page.locator('a[href*="/az/visa/"]').first();
  if (await firstList.count()) {
    await firstList.click();
    await page.waitForURL(/\/az\/visa\/[^/]+$/, { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState('networkidle');
    const box = page.locator('input[type=checkbox]').first();
    if (await box.count()) {
      const was = await box.isChecked();
      await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 15000 }),
        // The box itself is visually hidden; people tap the card around it.
        page.locator('label:has(input[type=checkbox])').first().click(),
      ]);
      await page.reload({ waitUntil: 'networkidle' });
      check(
        (await page.locator('input[type=checkbox]').first().isChecked()) !== was,
        'checklist tick is saved',
      );
    } else check(false, 'checklist has items to tick');
  } else check(false, 'visa page lists checklists');

  // ---------- Fare calendar ("Ucuz tarixlər") ----------
  const calApi = (q, headers = wkAuth) =>
    fetch(`${BASE}/api/v1/fare-calendar?${new URLSearchParams(q)}`, { headers });
  const calNoAuth = await calApi({ destination: 'TBS' }, {});
  check(
    calNoAuth.status === 401,
    `/api/v1/fare-calendar without token answers 401 (${calNoAuth.status})`,
  );
  // Default month: this month, or the next one when fewer than 10 bookable days are left
  // (from 22 Dec on in December). Worked out from today's UTC date so it is never flaky;
  // a request that straddles midnight UTC may see either day.
  const ym = (d) => d.toISOString().slice(0, 7);
  const defaultMonth = (now) => {
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const left = new Date(Date.UTC(y, m + 1, 0)).getUTCDate() - now.getUTCDate() + 1;
    return left < 10 ? ym(new Date(Date.UTC(y, m + 1, 1))) : ym(now);
  };
  const t0 = new Date();
  const calRes = await calApi({ origin: 'GYD', destination: 'TBS', nights: '7' });
  const t1 = new Date();
  const calData = calRes.status === 200 ? await calRes.json() : { weeks: [] };
  check(calRes.status === 200, `/api/v1/fare-calendar GYD→TBS answers 200 (${calRes.status})`);
  check(
    [defaultMonth(t0), defaultMonth(t1)].includes(calData.month),
    `calendar opens on the expected default month (${calData.month}, expected ${defaultMonth(t1)})`,
  );
  if (t1.getUTCMonth() === 11 && t1.getUTCDate() >= 25)
    check(
      calData.month === `${t1.getUTCFullYear() + 1}-01`,
      `on ${t1.toISOString().slice(0, 10)} the calendar opens on January (${calData.month})`,
    );
  // Grid shape, cheapest marker, prices ≥ the cheapest, past days without a price.
  const calCheck = (d, tag) => {
    const weeks = d.weeks ?? [];
    const cells = weeks.flat().filter((c) => c.inMonth);
    const priced = cells.filter((c) => c.fare);
    const cheapest = cells.filter((c) => c.cheapest);
    check(
      weeks.length >= 4 &&
        weeks.length <= 6 &&
        weeks.every((w) => w.length === 7) &&
        new Date(`${weeks[0][0].date}T00:00:00Z`).getUTCDay() === 1,
      `${tag}: Monday-first weeks of 7 days (${weeks.length})`,
    );
    check(
      priced.length > 0 &&
        cheapest.length >= 1 &&
        cheapest.every((c) => c.fare?.priceCents === d.cheapestCents),
      `${tag}: has a cheapest-day marker at the lowest price (${cheapest.length} day(s), ${d.cheapestCents})`,
    );
    check(
      priced.every((c) => c.fare.priceCents >= d.cheapestCents && c.fare.priceText),
      `${tag}: every priced day is ≥ the cheapest and has a price text (${priced.length} priced)`,
    );
    const past = cells.filter((c) => c.past);
    check(
      past.every((c) => c.fare === null && c.band === null && !c.cheapest),
      `${tag}: past days carry no price (${past.length} past)`,
    );
    return past.length;
  };
  calCheck(calData, `default month ${calData.month}`);
  // The current month has past days unless today is the 1st.
  const thisMonth = ym(t1);
  const curRes = await calApi({ origin: 'GYD', destination: 'GE', month: thisMonth, nights: '7' });
  if (curRes.status === 200) {
    const pastDays = calCheck(await curRes.json(), `current month ${thisMonth}`);
    check(
      t1.getUTCDate() === 1 || pastDays >= t1.getUTCDate() - 2,
      `current month marks the days before today as past (${pastDays})`,
    );
  } else check(false, `/api/v1/fare-calendar for ${thisMonth} answers 200 (${curRes.status})`);
  // Invalid params: 400 naming the field.
  for (const [q, field] of [
    [{ origin: 'G1', destination: 'TBS' }, 'origin'],
    [{ destination: 'ZZZ' }, 'destination'],
    [{ destination: 'TBS', month: '2020-01' }, 'month'],
    [{ destination: 'TBS', nights: '4' }, 'nights'],
  ]) {
    const r = await calApi(q);
    const body = r.status === 400 ? await r.json() : {};
    check(
      r.status === 400 && Array.isArray(body.fields) && body.fields.includes(field),
      `fare calendar with a bad ${field} answers 400 with fields (${r.status} ${JSON.stringify(body.fields)})`,
    );
  }

  // Web page, signed in, phone and desktop.
  const calPath = '/az/calendar?to=TBS';
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
    await visit(page, calPath, width);
    await page
      .locator('[data-farecal]')
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const g = await page.evaluate(() => {
      const grid = document.querySelector('[role=grid]');
      const cells = [...(grid?.querySelectorAll('[data-farecal]') ?? [])];
      const legend = document.querySelector('main')?.textContent ?? '';
      return {
        grid: !!grid,
        cells: cells.length,
        stops: [...(grid?.querySelectorAll('*') ?? [])].filter((el) => el.tabIndex >= 0).length,
        cheapest: cells.filter((c) => /ən ucuz$/.test(c.getAttribute('aria-label') ?? '')).length,
        legend: ['Ən ucuz', 'Ucuz', 'Orta', 'Baha'].every((w) => legend.includes(w)),
        subtitle: legend.includes('GYD') && legend.includes('7 gecə'),
        scroll: document.documentElement.scrollWidth,
      };
    });
    check(g.grid && g.cells >= 28, `${calPath} @${width} shows the month grid (${g.cells} days)`);
    check(
      g.cheapest >= 1 && g.legend,
      `${calPath} @${width} shows the "Ən ucuz" marker and legend`,
    );
    check(g.subtitle, `${calPath} @${width} says GYD and 7 nights`);
    check(g.stops === 1, `${calPath} @${width} grid has exactly one Tab stop (${g.stops})`);
    // Keyboard: Tab enters on that cell, a second Tab leaves the grid.
    const stop = page.locator('[role=grid] [tabindex="0"]').first();
    if (await stop.count()) {
      await stop.focus();
      await page.keyboard.press('ArrowRight');
      const moved = await page.evaluate(() => document.activeElement?.getAttribute('data-farecal'));
      await page.keyboard.press('Tab');
      const out = await page.evaluate(() => !document.activeElement?.closest('[role=grid]'));
      check(!!moved && out, `${calPath} @${width} arrows move inside the grid and Tab leaves it`);
    }
    // Click the cheapest day: phone sheet / desktop side panel with "create alert".
    const day = page.locator('[data-farecal][aria-label$="ən ucuz"]').first();
    if (await day.count()) {
      const date = await day.getAttribute('data-farecal');
      await day.click();
      const panel = page.locator(width < 1024 ? 'dialog[open]' : 'aside');
      const alertLink = panel.locator('a', { hasText: 'Bu tarix üçün qiymət izləməsi yarat' });
      await alertLink.waitFor({ timeout: 5000 }).catch(() => {});
      check(
        (await alertLink.count()) === 1,
        `${calPath} @${width} clicking a day opens the panel with "create alert"`,
      );
      if (width === 375 && (await alertLink.count())) {
        await alertLink.click();
        await page.waitForURL(/\/az\/alerts/, { timeout: 15000 }).catch(() => {});
        await page.waitForLoadState('networkidle');
        const form = await page.evaluate(() => ({
          origin: document.querySelector('input[name=origin]')?.value,
          destination: document.querySelector('select[name=destination]')?.value,
          departFrom: document.querySelector('input[name=departFrom]')?.value,
          departTo: document.querySelector('input[name=departTo]')?.value,
          nights: document.querySelector('select[name=nights]')?.value,
          maxPrice: Number(document.querySelector('input[name=maxPrice]')?.value),
        }));
        check(
          form.origin === 'GYD' &&
            form.destination === 'GE' &&
            form.departFrom === date &&
            form.departTo === date &&
            form.nights === '7' &&
            form.maxPrice > 0,
          `"create alert" opens the prefilled alert form (${JSON.stringify(form)}, day ${date})`,
        );
      }
    } else check(false, `${calPath} @${width} has a cheapest day to click`);
  }
  // Header in Russian, signed in (account menu instead of sign-in): no overlap.
  await page.goto(`${BASE}/ru`, { waitUntil: 'networkidle' });
  const hdrIn = await headerBoxes(page);
  check(hdrIn.ok, `/ru header has no overlap @1440 signed in (${hdrIn.why})`);
  await page.setViewportSize({ width: 375, height: 812 });

  // Mobile API with the same account (token from the weekend trips step; dev sign-in is
  // limited to 10 per 10 minutes per IP).
  const auth = wkAuth;
  for (const path of [
    '/api/v1/config',
    '/api/v1/destinations',
    '/api/v1/me',
    '/api/v1/alerts',
    '/api/v1/visa',
    '/api/v1/reminders',
  ]) {
    const r = await fetch(BASE + path, { headers: auth });
    check(r.status === 200, `${path} answers 200 (got ${r.status})`);
  }
  const me = await (await fetch(`${BASE}/api/v1/me`, { headers: auth })).json();
  check(JSON.stringify(me).includes('EUR'), 'API sees the saved currency');

  // Trip page insurance in all 4 languages at 375 (last: each page load runs the inline
  // calculator, which shares the search request limit with the fare calendar above).
  if (tripA.id) {
    await page.setViewportSize({ width: 375, height: 812 });
    for (const l of ['az', 'en', 'ru', 'tr'])
      await insuranceSection(page, `/${l}/trips/${tripA.id}`, 375, { labels: l === 'az' });
  }

  // ---------- Visa application guide ----------
  {
    const DRAFT = /DRAFT|verify:/;
    // Unpublished destinations (seeded drafts): no draft text on the page or in the API.
    for (const slug of ['germany', 'italy', 'united-states', 'united-kingdom']) {
      const html = await (await fetch(`${BASE}/az/visa/${slug}`)).text();
      check(!DRAFT.test(html), `/az/visa/${slug} shows no draft guide text`);
      const api = await fetch(`${BASE}/api/v1/visa/${slug}/guide?kind=tourist&locale=en`);
      const body = await api.text();
      check(api.status === 200 && !DRAFT.test(body), `guide API for ${slug} returns no drafts`);
      const parsed = JSON.parse(body);
      check(
        parsed.guide === null && parsed.form === null,
        `guide API for unpublished ${slug} returns guide: null (preparing ${parsed.preparing})`,
      );
      const form = await fetch(`${BASE}/az/visa/${slug}/form`);
      check(form.status === 404, `/az/visa/${slug}/form answers 404 while unpublished`);
    }
    const badKind = await fetch(`${BASE}/api/v1/visa/germany/guide?kind=student`);
    check(badKind.status === 400, `guide API refuses an unknown visa kind (${badKind.status})`);

    // The fictional dev sample (GUIDE_DEV_SAMPLE=1 seed + GUIDE_SHOW_ILLUSTRATIVE=1 server).
    const fr = await fetch(`${BASE}/az/visa/france/form`);
    if (fr.status === 200) {
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
        await visit(page, '/az/visa/france', width);
        await visit(page, '/az/visa/france/form', width);
        await page.locator('button', { hasText: 'Bütün sahələri aç' }).first().click();
        const f = await page.evaluate(() => ({
          samples: [...document.querySelectorAll('main p')].filter(
            (p) => p.textContent?.trim() === 'NÜMUNƏ — uydurma şəxs',
          ).length,
          copy: [...document.querySelectorAll('main button, main a')].some((b) =>
            /kopyala|copy|köçür/i.test(b.textContent ?? ''),
          ),
          disclaimer: (document.querySelector('main')?.textContent ?? '').includes(
            'hüquqi məsləhət deyil',
          ),
          illustrative: (document.querySelector('main')?.textContent ?? '').includes(
            'uydurma nümunə',
          ),
          scroll: document.documentElement.scrollWidth,
        }));
        check(f.samples > 0, `France form shows NÜMUNƏ sample blocks @${width} (${f.samples})`);
        check(!f.copy, `France form has no copy button @${width}`);
        check(
          f.disclaimer && f.illustrative,
          `France form shows the disclaimer and sample label @${width}`,
        );
        check(f.scroll <= width, `France form has no sideways scroll @${width} (${f.scroll}px)`);
      }
      await page.setViewportSize({ width: 375, height: 812 });
      const search = page.locator('input[type=search]');
      await search.fill('Surname');
      const shown = await page.locator('main button[aria-expanded]').count();
      check(shown === 1, `form field search narrows the list (${shown} field)`);
    } else
      console.log(
        `skip illustrative form checks (France form answered ${fr.status}; seed with GUIDE_DEV_SAMPLE=1)`,
      );
    await visit(page, '/az/visa/germany', 375);

    // Admin guide pages need an admin.
    for (const path of [
      '/az/admin/visa-guides',
      '/az/admin/visa-forms',
      '/az/admin/guide-sources',
      '/az/admin/passport-rules',
    ]) {
      const guestAdmin = await fetch(BASE + path, { redirect: 'manual' });
      check(guestAdmin.status !== 200, `${path} is closed to guests (${guestAdmin.status})`);
      const userAdmin = await page.request.get(BASE + path, { maxRedirects: 0 });
      check(
        userAdmin.status() !== 200,
        `${path} is closed to a normal user (${userAdmin.status()})`,
      );
    }

    // ---------- Airport guide: admin publishes a test airport → API, page, trip card, pack v2 ----------
    for (const path of ['/az/admin/airports', '/az/admin/airports/new']) {
      const g = await fetch(BASE + path, { redirect: 'manual' });
      check(g.status !== 200, `${path} is closed to guests (${g.status})`);
      const u = await page.request.get(BASE + path, { maxRedirects: 0 });
      check(u.status() !== 200, `${path} is closed to a normal user (${u.status()})`);
    }
    {
      const draft = await fetch(`${BASE}/api/v1/airports/NAJ?locale=az`);
      check(
        draft.status === 404,
        `a seeded draft airport answers 404 in the API (${draft.status})`,
      );
      const draftPage = await fetch(`${BASE}/az/airport/naj`);
      check(draftPage.status === 404, `a draft airport page answers 404 (${draftPage.status})`);
      const list = await (await fetch(`${BASE}/api/v1/airports?locale=az`)).json();
      check(
        Array.isArray(list.airports) && !list.airports.some((a) => a.code === 'NAJ'),
        'the airport picker lists no drafts',
      );
      // The owner's Europe list (e.g. MAD, AMS) is seeded as hidden drafts too.
      const europe = sql(
        `SELECT count(*) FROM "Airport" WHERE "adminNote" LIKE 'Europe list%' AND published IS NULL`,
      );
      check(Number(europe) >= 80, `the Europe list is seeded as hidden drafts (${europe})`);
      const mad = await fetch(`${BASE}/api/v1/airports/MAD?locale=en`);
      check(mad.status === 404, `a Europe-list draft answers 404 in the API (${mad.status})`);
      const madPage = await fetch(`${BASE}/en/airport/mad`);
      check(madPage.status === 404, `a Europe-list draft page answers 404 (${madPage.status})`);
      check(
        !list.airports.some((a) => ['MAD', 'AMS', 'LGW'].includes(a.code)),
        'the airport picker lists no Europe-list drafts',
      );
    }
    if (hasDb) {
      const CODE = 'QQS';
      sql(`DELETE FROM "Airport" WHERE code = :'c'`, { c: CODE });
      // The main smoke account is made an admin for this block only (dev sign-in is rate limited).
      sql(`UPDATE "User" SET role = 'ADMIN' WHERE email = :'e'`, { e: EMAIL });
      try {
        const ap = page;
        await ap.setViewportSize({ width: 1440, height: 900 });
        const listRes = await ap.goto(`${BASE}/az/admin/airports`);
        check(
          listRes?.status() === 200,
          `admin airport list opens for an admin (${listRes?.status()})`,
        );
        const rows = await ap.locator('[data-testid=airport-row]').count();
        check(rows >= 43, `admin airport list shows the seeded airports (${rows})`);
        const najRoute = await ap
          .locator('[data-testid=airport-row][data-code=NAJ]')
          .textContent()
          .catch(() => '');
        check(/Marşrut/i.test(najRoute ?? ''), 'NAJ shows the AZAL route-check pill');
        await ap.locator('input[type=search]').fill('Naxçıvan');
        const found = await ap.locator('[data-testid=airport-row]').count();
        check(found >= 1 && found < rows, `admin search narrows the list (${found})`);

        await ap.goto(`${BASE}/az/admin/airports/new`);
        const fill = (name, value) => ap.locator(`[name="${name}"]`).fill(value);
        await fill('code', CODE);
        await fill('cityCode', CODE);
        await fill('countryCode', 'TM');
        await fill('timeZone', 'Asia/Ashgabat');
        await fill('sourceUrl', 'https://www.gov.uk/smoke-airport-guide');
        for (const l of ['az', 'en', 'ru', 'tr']) {
          await fill(`name.${l}`, `Smoke Hava Limanı ${l}`);
          await fill(`city.${l}`, `Smoke şəhər ${l}`);
        }
        await Promise.all([
          ap.waitForURL(/toast=created/),
          ap.locator('button[name=intent][value=draft]').click(),
        ]);
        check(/\/admin\/airports\/QQS/.test(ap.url()), 'admin creates an airport draft');
        const before = await fetch(`${BASE}/api/v1/airports/${CODE}`);
        check(
          before.status === 404,
          `a new airport stays hidden until published (${before.status})`,
        );
        await Promise.all([
          ap.waitForURL(/toast=published/),
          ap.locator('button[name=intent][value=publish]').click(),
        ]);
        check(true, 'admin publishes the airport');
      } catch (e) {
        check(false, `admin airport flow: ${e.message}`);
      } finally {
        sql(`UPDATE "User" SET role = 'USER' WHERE email = :'e'`, { e: EMAIL });
      }

      const pub = await fetch(`${BASE}/api/v1/airports/${CODE}?locale=az`);
      const pubJson = await pub.json();
      check(
        pub.status === 200 && pubJson.code === CODE,
        `published airport API answers (${pub.status})`,
      );
      check(
        pubJson.transit?.kind === 'unknown',
        'no verified transit rule → "check the official site"',
      );
      check(
        !/lastVerifiedAt|verifiedBy|adminNote|reviewNote|routeCheck/.test(JSON.stringify(pubJson)),
        'airport API carries no verification or admin fields',
      );
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const r = await page.goto(`${BASE}/az/airport/${CODE.toLowerCase()}`);
        const info = await page.evaluate(() => ({
          h1: document.querySelector('h1')?.textContent ?? '',
          scroll: document.documentElement.scrollWidth,
          crumbs: [...document.querySelectorAll('script[type="application/ld+json"]')].some((s) =>
            (s.textContent ?? '').includes('BreadcrumbList'),
          ),
          transit: !!document.querySelector('[data-testid=transit-line]'),
          hreflang: document.querySelectorAll('link[rel=alternate][hreflang]').length,
          maps: [...document.querySelectorAll('a[data-testid=airport-maps-link]')].map((a) => ({
            href: a.getAttribute('href') ?? '',
            target: a.getAttribute('target'),
            rel: a.getAttribute('rel') ?? '',
            text: a.textContent ?? '',
          })),
        }));
        check(r?.status() === 200 && info.h1.includes(CODE), `/az/airport/qqs opens @${width}`);
        check(
          info.scroll <= width,
          `/az/airport/qqs has no sideways scroll @${width} (${info.scroll}px)`,
        );
        check(
          info.crumbs && info.transit,
          `/az/airport/qqs has breadcrumbs JSON-LD and a transit line @${width}`,
        );
        check(
          info.hreflang >= 4,
          `/az/airport/qqs has hreflang links @${width} (${info.hreflang})`,
        );
        const maps = info.maps[0];
        let mapsUrl = null;
        try {
          mapsUrl = maps ? new URL(maps.href) : null;
        } catch {
          mapsUrl = null;
        }
        check(
          info.maps.length === 1 &&
            mapsUrl?.origin === 'https://www.google.com' &&
            mapsUrl.pathname === '/maps/dir/' &&
            mapsUrl.searchParams.get('api') === '1' &&
            (mapsUrl.searchParams.get('origin') ?? '').includes(CODE) &&
            (mapsUrl.searchParams.get('destination') ?? '').includes('Smoke şəhər az') &&
            mapsUrl.searchParams.get('travelmode') === 'transit' &&
            !mapsUrl.searchParams.has('key'),
          `/az/airport/qqs has a Google Maps directions link to the city centre @${width}`,
        );
        check(
          maps?.target === '_blank' &&
            maps.rel.includes('noopener') &&
            maps.text.includes('Google Maps-də yol göstər'),
          `the Google Maps link opens in a new tab with its az label @${width}`,
        );
      }
      // Free Google Maps Embed map: click to load (the test server sets a placeholder key).
      // Google is never contacted from the smoke test: embed requests are answered locally.
      {
        const embedRequests = [];
        await page.route('https://www.google.com/maps/embed/**', (route) => {
          embedRequests.push(route.request().url());
          return route.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' });
        });
        for (const width of [375, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          embedRequests.length = 0;
          await page.goto(`${BASE}/az/airport/${CODE.toLowerCase()}`);
          const before = await page.evaluate(() => {
            const fig = document.querySelector('[data-testid=airport-map]');
            const box = fig?.firstElementChild?.getBoundingClientRect();
            return {
              state: fig?.getAttribute('data-state') ?? '',
              text: fig?.textContent ?? '',
              iframes: document.querySelectorAll('iframe').length,
              h: box?.height ?? 0,
              w: box?.width ?? 0,
              scroll: document.documentElement.scrollWidth,
            };
          });
          check(
            before.state === 'placeholder' &&
              before.text.includes('Xəritəni göstər') &&
              before.iframes === 0 &&
              embedRequests.length === 0 &&
              before.h > 100 &&
              before.scroll <= width,
            `/az/airport/qqs shows the map placeholder, no Google request before the tap @${width}`,
          );
          await page.locator('[data-testid=airport-map-show]').click();
          await page.waitForSelector('[data-testid=airport-map-frame]', { timeout: 5_000 });
          const after = await page.evaluate(() => {
            const fig = document.querySelector('[data-testid=airport-map]');
            const f = document.querySelector('[data-testid=airport-map-frame]');
            const box = fig?.firstElementChild?.getBoundingClientRect();
            return {
              src: f?.getAttribute('src') ?? '',
              title: f?.getAttribute('title') ?? '',
              loading: f?.getAttribute('loading') ?? '',
              h: box?.height ?? 0,
              focused: document.activeElement === f,
            };
          });
          let src = null;
          try {
            src = new URL(after.src);
          } catch {
            src = null;
          }
          check(
            src?.origin === 'https://www.google.com' &&
              src.pathname === '/maps/embed/v1/directions' &&
              src.searchParams.get('key') === 'local-test-embed-key' &&
              src.searchParams.get('mode') === 'transit' &&
              src.searchParams.get('language') === 'az' &&
              (src.searchParams.get('origin') ?? '').includes(CODE) &&
              (src.searchParams.get('destination') ?? '').includes('Smoke şəhər az'),
            `the map iframe appears only after the tap with the embed directions URL @${width}`,
          );
          check(
            after.title.includes('Google Maps') &&
              after.loading === 'lazy' &&
              after.focused &&
              Math.abs(after.h - before.h) < 1,
            `the map iframe has a title, lazy loading, focus and no layout shift @${width}`,
          );
        }
        await page.unroute('https://www.google.com/maps/embed/**');
      }
      const sm = await (await fetch(`${BASE}/sitemap.xml`)).text();
      check(sm.includes('/az/airport/qqs'), 'the sitemap lists the published airport');

      // Live routes (Google Routes API; the test server uses the mock without a key). Start in a
      // fresh per-IP minute window so the rest of the airport block stays under REQUEST_LIMITS.api.
      await new Promise((r) => setTimeout(r, 60_500 - (Date.now() % 60_000)));
      const live = await fetch(`${BASE}/api/v1/airports/${CODE}/routes?locale=az`);
      const liveJson = await live.json();
      check(
        live.status === 200 &&
          liveJson.status === 'ok' &&
          liveJson.source === 'mock' &&
          liveJson.attribution === 'Google Maps' &&
          Array.isArray(liveJson.options) &&
          liveJson.options.length >= 1 &&
          liveJson.options.length <= 3 &&
          liveJson.drive?.durationMin > 0,
        `live routes API answers ≤ 3 options + drive time (${live.status} ${liveJson.status})`,
      );
      check(
        live.headers.get('cache-control')?.includes('no-store') &&
          !/key=|AIza/.test(JSON.stringify(liveJson)),
        'live routes API is no-store and carries no API key',
      );
      const liveDraft = await fetch(`${BASE}/api/v1/airports/NAJ/routes?locale=az`);
      check(
        liveDraft.status === 404,
        `live routes for a draft airport answer 404 (${liveDraft.status})`,
      );
      await page.setViewportSize({ width: 375, height: 900 });
      await page.goto(`${BASE}/az/airport/${CODE.toLowerCase()}`);
      try {
        await page.waitForSelector('[data-testid=live-routes][data-state=ok]', { timeout: 10_000 });
        const liveInfo = await page.evaluate(() => {
          const box = document.querySelector('[data-testid=live-routes]');
          return {
            text: box?.textContent ?? '',
            options: box?.querySelectorAll('[data-testid=live-route-option]').length ?? 0,
            scroll: document.documentElement.scrollWidth,
          };
        });
        check(
          liveInfo.options >= 1 &&
            liveInfo.text.includes('Canlı marşrutlar (Google)') &&
            liveInfo.text.includes('Google Maps') &&
            liveInfo.text.includes('Test məlumatı') &&
            liveInfo.scroll <= 375,
          `/az/airport/qqs shows the live routes block with attribution (${liveInfo.options})`,
        );
      } catch (e) {
        check(false, `/az/airport/qqs live routes block: ${e.message}`);
      }

      // An upcoming trip of the main smoke account gets QQS as its change airport (the free
      // plan is already at 3 upcoming trips, so no new trip is made).
      const tAuth = { ...auth, 'content-type': 'application/json' };
      const upcoming = (
        await (await fetch(`${BASE}/api/v1/trips?locale=az`, { headers: auth })).json()
      ).upcoming?.[0];
      const made = upcoming
        ? await fetch(`${BASE}/api/v1/trips/${upcoming.id}?locale=az`, {
            method: 'PATCH',
            headers: tAuth,
            body: JSON.stringify({ transitAirports: [CODE] }),
          })
        : null;
      const madeJson = made ? await made.json() : {};
      check(
        made?.status === 200 && madeJson.transitAirports?.[0] === CODE,
        `a trip saves a change airport (${made?.status})`,
      );
      if (madeJson.id) {
        const tid = madeJson.id;
        const bad = await fetch(`${BASE}/api/v1/trips/${tid}?locale=az`, {
          method: 'PATCH',
          headers: tAuth,
          body: JSON.stringify({ transitAirports: ['GYD'] }),
        });
        const badJson = await bad.json();
        check(
          bad.status === 400 && badJson.fields?.[0] === 'transitAirports' && !!badJson.message,
          `the departure airport is refused as a change (${bad.status})`,
        );
        const detail = await (
          await fetch(`${BASE}/api/v1/trips/${tid}?locale=az`, { headers: auth })
        ).json();
        check(
          detail.airports?.some((a) => a.code === CODE && a.role === 'transit'),
          'trip API returns the change airport card',
        );
        const v2 = await (
          await fetch(`${BASE}/api/v1/trips/${tid}/offline-pack?locale=az&version=2`, {
            headers: auth,
          })
        ).json();
        check(
          v2.version === 2 &&
            v2.airports?.some((a) => a.code === CODE) &&
            v2.airportsOmitted === false,
          'offline pack v2 carries the airport card',
        );
        const v1 = await (
          await fetch(`${BASE}/api/v1/trips/${tid}/offline-pack?locale=az`, { headers: auth })
        ).json();
        check(v1.version === 1 && !('airports' in v1), 'offline pack v1 is unchanged');
        for (const width of [375, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(`${BASE}/az/trips/${tid}`);
          const card = await page.evaluate((c) => {
            const el = document.querySelector(`[data-testid=airport-card][data-code=${c}]`);
            const maps = el?.querySelector('a[data-testid=airport-maps-link]');
            return {
              shown: !!el,
              role: el?.getAttribute('data-role') ?? '',
              scroll: document.documentElement.scrollWidth,
              maps: maps?.getAttribute('href') ?? '',
              mapsTarget: maps?.getAttribute('target') ?? '',
              mapState: el?.querySelector('[data-testid=airport-map]')?.getAttribute('data-state'),
              iframes: el?.querySelectorAll('iframe').length ?? 0,
            };
          }, CODE);
          check(
            card.mapState === 'placeholder' && card.iframes === 0,
            `trip airport card shows the click-to-load map placeholder @${width}`,
          );
          check(
            card.maps.startsWith('https://www.google.com/maps/dir/?api=1&') &&
              card.maps.includes('travelmode=transit') &&
              card.mapsTarget === '_blank',
            `trip airport card has the Google Maps directions link @${width}`,
          );
          check(
            card.shown && card.role === 'transit',
            `trip page shows the change airport card @${width}`,
          );
          check(card.scroll <= width, `trip page with airports has no sideways scroll @${width}`);
        }
        try {
          await page.setViewportSize({ width: 375, height: 900 });
          await page.goto(`${BASE}/az/trips/${tid}`);
          // Airports sit in a closed "Səfər üçün" row on the trip page: open it first.
          await page.locator('[data-testid=trip-airports] summary').click();
          const cardSel = `[data-testid=airport-card][data-code=${CODE}]`;
          const idle = page.locator(`${cardSel} [data-testid=live-routes][data-state=idle] button`);
          check((await idle.count()) === 1, 'trip airport card offers live routes on demand');
          await idle.click();
          await page.waitForSelector(`${cardSel} [data-testid=live-routes][data-state=ok]`, {
            timeout: 10_000,
          });
          const n = await page.locator(`${cardSel} [data-testid=live-route-option]`).count();
          check(n >= 1 && n <= 3, `trip airport card loads live routes after the tap (${n})`);
        } catch (e) {
          check(false, `trip card live routes: ${e.message}`);
        }
        await fetch(`${BASE}/api/v1/trips/${tid}`, {
          method: 'PATCH',
          headers: tAuth,
          body: JSON.stringify({ transitAirports: [] }),
        });
      }
      sql(`DELETE FROM "Airport" WHERE code = :'c'`, { c: CODE });
      const gone = await fetch(`${BASE}/api/v1/airports/${CODE}`);
      check(gone.status === 404, 'the smoke airport is removed');
    } else console.log('skip airport admin flow (no database access)');
    // The airport block uses many API calls; start the next part in a fresh per-IP minute
    // window (REQUEST_LIMITS.api: 120 per 60 s, fixed window).
    await new Promise((r) => setTimeout(r, 60_500 - (Date.now() % 60_000)));

    // Tracker API with its own throwaway account.
    const vEmail = `smoke-visa-${Date.now()}@travelapp.test`;
    const vTok = (
      await (
        await fetch(`${BASE}/api/v1/auth/dev`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: vEmail, password: PASSWORD }),
        })
      ).json()
    ).token;
    const vAuth = { authorization: `Bearer ${vTok}`, 'content-type': 'application/json' };
    const apps = (path = '', init = {}) =>
      fetch(`${BASE}/api/v1/visa-applications${path}`, { headers: vAuth, ...init });
    check(
      (await fetch(`${BASE}/api/v1/visa-applications`)).status === 401,
      'tracker API needs a token',
    );
    const created = await apps('', {
      method: 'POST',
      body: JSON.stringify({ destinationCode: 'FR' }),
    });
    const app = await created.json();
    check(
      created.status === 201 && app.position?.next === 'documents',
      `tracker creates an application (${created.status})`,
    );
    const patched = await apps(`/${app.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        documentsReady: true,
        appointmentBooked: true,
        appointmentDate: '2027-04-02',
      }),
    });
    const pj = await patched.json();
    check(
      patched.status === 200 &&
        pj.appointmentDate === '2027-04-02' &&
        pj.position.next === 'applied',
      `tracker PATCH stores steps and the date only (${patched.status})`,
    );
    const extra = await apps(`/${app.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ reference: 'X1' }),
    });
    check(extra.status === 400, `tracker refuses extra fields (${extra.status})`);
    for (const c of ['AT', 'BE', 'BG', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI'])
      await apps('', { method: 'POST', body: JSON.stringify({ destinationCode: c }) });
    const eleventh = await apps('', {
      method: 'POST',
      body: JSON.stringify({ destinationCode: 'GR' }),
    });
    check(eleventh.status === 403, `the 11th active application is refused (${eleventh.status})`);
    const vCtx = await browser.newContext();
    await vCtx.addCookies([{ name: 'dev_session', value: vTok, url: BASE }]);
    const vExp = await vCtx.request.get(`${BASE}/api/me/export?l=az`);
    const vData = vExp.ok() ? await vExp.json() : {};
    check(
      Array.isArray(vData.visaApplications) &&
        vData.visaApplications.some((a) => a.appointmentDate === '2027-04-02'),
      `data export includes visa applications (${vData.visaApplications?.length ?? 0})`,
    );
    await vCtx.close();
    const del = await apps(`/${app.id}`, { method: 'DELETE' });
    check(del.status === 204, `tracker DELETE removes the application (${del.status})`);
    const vMe = await (await fetch(`${BASE}/api/v1/me`, { headers: vAuth })).json();
    const vGone = await fetch(`${BASE}/api/v1/me`, {
      method: 'DELETE',
      headers: vAuth,
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    check(vGone.status === 204, `tracker test account is deleted (${vGone.status})`);
    if (hasDb && vMe.id) {
      const left = sql(`SELECT count(*) FROM "VisaApplication" WHERE "userId" = :'u'`, {
        u: vMe.id,
      });
      check(left === '0', `account deletion removes visa applications (${left} left)`);
    }
  }

  // ---------- Endirim kodları: A posts 4 codes, admin approves, B reveals + feedback, B claims
  // (C is too late), a link in the conditions is refused, 3 reports hide a code ----------
  // Fresh per-IP minute window (REQUEST_LIMITS.api 120/60 s); three dev sign-ins (10 / 10 min).
  await new Promise((r) => setTimeout(r, 60_500 - (Date.now() % 60_000)));
  {
    const dcList = await fetch(`${BASE}/api/v1/discount-codes`);
    check(dcList.status === 200, `discount codes API works signed out (${dcList.status})`);
    const signIn = async (who) => {
      const em = `smoke-dc-${who}-${Date.now()}@travelapp.test`;
      const tok = (
        await (
          await fetch(`${BASE}/api/v1/auth/dev`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email: em, password: PASSWORD }),
          })
        ).json()
      ).token;
      const h = { authorization: `Bearer ${tok}`, 'content-type': 'application/json' };
      const me = await (await fetch(`${BASE}/api/v1/me`, { headers: h })).json();
      return { em, tok, h, id: me.id };
    };
    const [A, B, C] = [await signIn('a'), await signIn('b'), await signIn('c')];
    const dc = (u, path = '', init = {}) =>
      fetch(`${BASE}/api/v1/discount-codes${path}`, { headers: u?.h ?? {}, ...init });
    const day = (n) =>
      new Date(Date.now() + 4 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
    const tag = Date.now().toString(36).toUpperCase();
    const codeBody = (
      category,
      brand,
      code,
      kind = 'public',
      conditions = 'Yalnız ilk sifariş üçün keçərlidir',
    ) => ({
      category,
      brand,
      code,
      validUntil: day(30),
      percent: 15,
      conditions,
      kind,
      declarations: ['transferable', 'notPaid', 'free'],
      acceptTerms: true,
    });
    const noPhone = await dc(A, '', {
      method: 'POST',
      body: JSON.stringify(codeBody('hotel', 'Booking', `BK${tag}`)),
    });
    check(noPhone.status === 403, `posting needs a verified phone (${noPhone.status})`);
    if (hasDb && A.id && B.id && C.id) {
      for (const u of [A, B, C])
        sql(
          `INSERT INTO "VerifiedPhone" ("userId", phone, "phoneHash") VALUES (:'u', 'smoke', :'h')`,
          { u: u.id, h: `smoke-dc-${u.id}` },
        );
      const posts = [
        codeBody('hotel', 'Booking', `BK${tag}`),
        codeBody('airline', 'AZAL', `AZ${tag}`),
        codeBody('tour', 'Turlar MMC', `TR${tag}`, 'single_use'),
        codeBody('train', 'ADY', `AD${tag}`),
      ];
      const made = [];
      for (const p of posts) {
        const r = await dc(A, '', { method: 'POST', body: JSON.stringify(p) });
        made.push({ status: r.status, ...(await r.json()) });
      }
      check(
        made.every((m) => m.id),
        `user A posts 4 codes (${made.map((m) => (m.id ? 'ok' : JSON.stringify(m))).join(', ')})`,
      );
      const states = made.map((m) =>
        sql(`SELECT status FROM "DiscountCode" WHERE id = :'i'`, { i: m.id ?? 'none' }),
      );
      check(
        states.join(',') === 'pending,pending,pending,published',
        `the first 3 codes wait for an admin, the 4th publishes (${states.join(',')})`,
      );
      check(
        !sql(`SELECT code FROM "DiscountCode" WHERE id = :'i'`, {
          i: made[0]?.id ?? 'none',
        }).includes(`BK${tag}`),
        'the code column holds ciphertext',
      );
      const linky = await dc(A, '', {
        method: 'POST',
        body: JSON.stringify(
          codeBody(
            'bus',
            'Pasha Bus',
            `PB${tag}`,
            'public',
            'Ətraflı: booking nöqtə com səhifəsində',
          ),
        ),
      });
      const linkyJson = await linky.json();
      check(
        linky.status === 400 && linkyJson.errors?.conditions === 'noLinks',
        `"booking nöqtə com" in the conditions is refused (${linky.status} ${linkyJson.error})`,
      );
      const dup = await dc(A, '', {
        method: 'POST',
        body: JSON.stringify(codeBody('train', 'ADY', `AD${tag}`)),
      });
      const dupJson = await dup.json();
      check(
        dup.status === 409 && dupJson.id === made[3]?.id,
        `a duplicate code returns 409 with its id (${dup.status})`,
      );
      const pendingDetail = await dc(B, `/${made[0]?.id}`);
      check(
        pendingDetail.status === 404,
        `a pending code is 404 for others (${pendingDetail.status})`,
      );

      // The main smoke account approves the 3 pending codes in the admin panel.
      const nonAdmin = await page.goto(`${BASE}/az/admin/discount-codes`);
      check(
        nonAdmin?.status() === 404,
        `non-admins get 404 on the admin queue (${nonAdmin?.status()})`,
      );
      sql(`UPDATE "User" SET role = 'ADMIN' WHERE email = :'e'`, { e: EMAIL });
      try {
        await page.setViewportSize({ width: 1440, height: 900 });
        for (const m of made.slice(0, 3)) {
          await page.goto(`${BASE}/az/admin/discount-codes`, { waitUntil: 'networkidle' });
          const row = page.locator(`li[data-code-id="${m.id}"]`);
          const masked = await row.innerText();
          check(!masked.includes(tag), 'the admin queue masks the code');
          await submit(page, row.locator('button', { hasText: 'Təsdiqlə' }));
        }
        const after = made
          .slice(0, 3)
          .map((m) => sql(`SELECT status FROM "DiscountCode" WHERE id = :'i'`, { i: m.id }));
        check(
          after.every((s) => s === 'published'),
          `admin approves the pending codes (${after.join(',')})`,
        );
      } catch (e) {
        check(false, `admin approve: ${e.message}`);
      } finally {
        sql(`UPDATE "User" SET role = 'USER' WHERE email = :'e'`, { e: EMAIL });
        await page.setViewportSize({ width: 375, height: 812 });
      }

      const pub = await (await dc(null, '?category=hotel')).json();
      check(
        pub.items?.some((i) => i.id === made[0]?.id) && !JSON.stringify(pub).includes(`BK${tag}`),
        'the signed-out list shows the approved code without the code text',
      );
      check(
        (await dc(null, `/${made[0]?.id}/reveal`, { method: 'POST' })).status === 401,
        'reveal needs sign-in',
      );
      const early = await dc(B, `/${made[0]?.id}/feedback`, {
        method: 'PUT',
        body: JSON.stringify({ result: 'worked' }),
      });
      check(early.status === 403, `feedback before a reveal is refused (${early.status})`);
      const rv = await (await dc(B, `/${made[0]?.id}/reveal`, { method: 'POST' })).json();
      check(rv.code === `BK${tag}`, 'user B reveals the Booking code');
      const fb = await dc(B, `/${made[0]?.id}/feedback`, {
        method: 'PUT',
        body: JSON.stringify({ result: 'worked' }),
      });
      check(fb.status === 200, `user B answers "İşlədi" (${fb.status})`);
      const mineA = await (await dc(A, '/mine')).json();
      const seen = mineA.items?.find((i) => i.id === made[0]?.id);
      check(
        seen?.worked === 1 && seen?.reveals === 1,
        `user A sees 1 worked and 1 reveal (${seen?.worked}/${seen?.reveals})`,
      );

      const [claimB, claimC] = [
        await dc(B, `/${made[2]?.id}/claim`, { method: 'POST' }),
        await dc(C, `/${made[2]?.id}/claim`, { method: 'POST' }),
      ];
      const claimCJson = await claimC.json();
      check(
        claimB.status === 200 && (await claimB.json()).code === `TR${tag}`,
        `user B claims the single-use code (${claimB.status})`,
      );
      check(
        claimC.status === 409 && claimCJson.error === 'already_claimed',
        `user C gets already_claimed (${claimC.status} ${claimCJson.error})`,
      );
      const tourList = await (await dc(null, '?category=tour')).json();
      check(!tourList.items?.some((i) => i.id === made[2]?.id), 'the claimed code leaves the list');

      // Web: the list at 375 / 1440 (disclaimer, order of fields, no sideways scroll) and a reveal.
      const dcCtx = await browser.newContext();
      await dcCtx.addCookies([{ name: 'dev_session', value: C.tok, url: BASE }]);
      const wp = await dcCtx.newPage();
      for (const width of [375, 1440]) {
        await wp.setViewportSize({ width, height: 900 });
        const res = await wp.goto(`${BASE}/az/discount-codes?category=airline`, {
          waitUntil: 'networkidle',
        });
        const info = await wp.evaluate(() => ({
          scroll: document.documentElement.scrollWidth - window.innerWidth,
          robots: document.querySelector('meta[name=robots]')?.getAttribute('content') ?? '',
          text: document.querySelector('main')?.innerText ?? '',
          cards: document.querySelectorAll('[data-testid=dc-card]').length,
          outbound: [...document.querySelectorAll('main a[href^="http"]')].length,
        }));
        check(
          res?.status() === 200 && info.scroll <= 1 && info.cards >= 1 && info.outbound === 0,
          `discount codes list @${width}: no sideways scroll, cards, no outbound links (${info.scroll}px, ${info.cards}, ${info.outbound})`,
        );
        check(info.robots.includes('noindex'), `discount codes list is noindex @${width}`);
        check(info.text.includes('freevisly kodlarda'), `the disclaimer is shown @${width}`);
      }
      const card = wp.locator(`[data-code-id="${made[1]?.id}"]`);
      await card.locator('button', { hasText: 'Kodu göstər' }).click();
      await card
        .locator('text=' + `AZ${tag}`)
        .waitFor({ timeout: 10_000 })
        .catch(() => undefined);
      check((await card.innerText()).includes(`AZ${tag}`), 'the web card reveals the AZAL code');
      check(
        (await card.locator('button', { hasText: 'Kopyala' }).count()) === 1,
        'the revealed code has a copy button',
      );
      await dcCtx.close();
      const sm = await (await fetch(`${BASE}/sitemap.xml`)).text();
      check(!sm.includes('discount-codes'), 'discount codes are not in the sitemap');

      // Three reporters hide the train code automatically.
      for (const u of [B, C, { h: auth }]) {
        await dc(u, `/${made[3]?.id}/report`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'scam' }),
        });
      }
      const hiddenState = sql(
        `SELECT status || ':' || coalesce("statusReason", '') FROM "DiscountCode" WHERE id = :'i'`,
        { i: made[3]?.id },
      );
      check(
        hiddenState === 'hidden:auto',
        `3 reports hide the code automatically (${hiddenState})`,
      );
      check(
        (await dc(B, `/${made[3]?.id}`)).status === 404,
        'the auto-hidden code is 404 for others',
      );

      // Export, then deletion of the three accounts.
      const aCtx = await browser.newContext();
      await aCtx.addCookies([{ name: 'dev_session', value: A.tok, url: BASE }]);
      const aExp = await aCtx.request.get(`${BASE}/api/me/export?l=az`);
      const aData = aExp.ok() ? await aExp.json() : {};
      check(
        JSON.stringify(aData.discountCodes ?? {}).includes(`BK${tag}`),
        "the data export contains the poster's codes (decrypted)",
      );
      await aCtx.close();
      for (const u of [A, B, C])
        await fetch(`${BASE}/api/v1/me`, {
          method: 'DELETE',
          headers: u.h,
          body: JSON.stringify({ confirm: 'DELETE' }),
        });
      const leftDc = sql(
        `SELECT (SELECT count(*) FROM "DiscountCode" WHERE "ownerId" IN (:'a', :'b', :'c'))
              + (SELECT count(*) FROM "DiscountCodeReveal" WHERE "userId" IN (:'a', :'b', :'c'))
              + (SELECT count(*) FROM "DiscountCodeReport" WHERE "reporterId" IN (:'a', :'b', :'c'))`,
        { a: A.id, b: B.id, c: C.id },
      );
      check(
        leftDc === '0',
        `account deletion removes discount codes, reveals and reports (${leftDc} left)`,
      );
    } else console.log('skip discount code flow (no database access)');
  }

  // ---------- Səyyah məsləhətləri: A (phone + name) publishes 3 France tips at once, short /
  // linky / off-topic tips are refused (keyword check, no key), signed-out read + "navigo"
  // search, B votes, 3 reports hide a tip → admin Gizlədilib, export + deletion ----------
  // Fresh per-IP minute window (REQUEST_LIMITS.api 120/60 s); three dev sign-ins (10 / 10 min).
  await new Promise((r) => setTimeout(r, 60_500 - (Date.now() % 60_000)));
  {
    const TIP_TRANSPORT = `Parisə ilk dəfə gedənlər üçün metro haqqında bir neçə praktik məsləhət yazıram. Hava limanından şəhərə RER B qatarı ilə gəlmək ən sadə yoldur, bilet təxminən on bir avro idi. Taksi isə sabit qiymətlə əlli avrodan çox çıxır, ona görə gecə gəlməsəniz qatar daha sərfəlidir. Şəhərin içində Navigo Easy kartı alın, tək kağız bilet həm baha, həm də tez itir. Kartı istənilən metro stansiyasında kassadan almaq olar, iki avro dəyərindədir. Sonra on bilet paketi yükləyin, hər səfər bir az ucuz başa gəlir. Muzeylərə gedəcəksinizsə, ayın ilk bazar günü bəzi muzeylər pulsuzdur, amma növbə çox uzun olur. Luvr üçün bileti əvvəlcədən onlayn bron edin, kassada saatlarla gözləmək olar. Restoranlarda su pulsuzdur, ofisiantdan sadəcə kran suyu istəyin. Kafelərdə barda dayanıb qəhvə içmək masada oturmaqdan ucuzdur. Kartla ödəmək hər yerdə mümkündür, nağd pul çox lazım olmur. Çantanızı metroda qarşınızda saxlayın, xüsusən turist xətlərində cib oğruları çoxdur. Axşam Sena sahilində gəzmək pulsuzdur və şəhərin ən gözəl mənzərəsini görürsünüz. Gare du Nord stansiyası ətrafında gecə gec saatlarda ehtiyatlı olun. Mehmanxananı mərkəzdə yox, metro xəttinə yaxın rayonda seçsəniz qiymət xeyli aşağı olur. Yerli bazarlardan meyvə və pendir alıb parkda yemək həm ucuz, həm də xoşdur.`;
    const TIP_SCAMS = `Parisdə turistləri aldatmağın bir neçə məşhur üsulu var və onları bilsəniz pulunuzu qoruyarsınız. Eyfel qülləsinin yanında bəzi adamlar yerdən qızıl üzük tapmış kimi edir və onu sizə satmağa çalışır. Üzük saxtadır, sadəcə dayanmadan yolunuza davam edin. Montmartre pilləkənlərində qolunuza rəngli ip bağlayıb sonra on avro istəyirlər, əlinizi uzatmayın. Luvr muzeyinin qarşısında imza toplayan qızlar var, kağıza baxanda cib oğrusu yoldaşı çantanızı açır. Metroda qapı bağlanmazdan əvvəl telefonu əlinizdən qapıb qaçırlar, telefonu qapıya yaxın tutmayın. Şəhər mərkəzində kart oyunu oynayanların ətrafına toplaşmayın, oyunçuların hamısı bir dəstədir. Hava limanında rəsmi olmayan taksi sürücüləri sizə yaxınlaşıb ucuz qiymət deyir, sonra yolda iki qat pul tələb edir. Yalnız rəsmi taksi növbəsindən istifadə edin və qiyməti əvvəlcədən soruşun. Restoranlarda menyuda qiymət yazılmayıbsa, sifariş verməzdən əvvəl qiyməti öyrənin. Bankomatdan pul çıxaranda arxanızda dayanan adama diqqət edin və klaviaturanı əlinizlə örtün. Küçədə xəritə göstərib yol soruşan və eyni zamanda yaxın dayanan qruplardan uzaq durun. Mehmanxanada pasportunuzu seyfdə saxlayın, yanınızda surətini gəzdirin. Gecə qatarla şəhərə qayıdanda boş vaqonlara minməyin. Bu sadə qaydalarla Paris səfəriniz rahat və təhlükəsiz keçəcək.`;
    const TIP_VISA = `Fransaya Azərbaycan pasportu ilə getmək üçün Şengen vizası lazımdır və mənim təcrübəmdən bir neçə məsləhət yazıram. Sənədləri səfərdən ən azı bir ay əvvəl hazırlamağa başlayın, çünki növbə tez dolur. Mehmanxana bronunu və qayıdış biletini çap edib qovluğa qoyun, sərhəddə soruşa bilərlər. Hava limanında pasport nəzarətində məndən səfərin məqsədini və neçə gün qalacağımı soruşdular. Səfər sığortasının surətini də yanımda saxlayırdım, onu da göstərməli oldum. Bank hesabından son üç ayın çıxarışı vizanın verilməsində kömək edir. Vizanın tarixlərini diqqətlə yoxlayın, bir gün artıq qalmaq sonrakı səfərlərə problem yaradır. Paris aeroportunda sərhəd keçidi uzun çəkə bilər, ona görə qatara və ya avtobusa vaxt saxlayın. Mən Şarl de Qoll hava limanına gəldim və növbədə qırx dəqiqə gözlədim. Qayıdarkən də pasportda çıxış möhürünün vurulduğunu yoxlayın. Rəsmi qaydalar dəyişə bilər, ona görə səfərdən əvvəl konsulluğun saytına baxın, mənim yazdığım yalnız şəxsi təcrübədir. Sərhəddə nağd pulun miqdarını da soruşa bilərlər, kartınızın limitini bilin. Ümumilikdə proses çətin deyil, sadəcə hər sənədi əvvəlcədən hazır saxlamaq lazımdır və sakit davranmaq kifayətdir.`;
    const TIP_RECIPE = `Evdə dadlı plov bişirmək üçün əvvəlcə düyünü yaxşıca yuyun və iki saat duzlu suda isladın. Sonra böyük qazanda suyu qaynadın və düyünü içinə tökün. On dəqiqə qaynadıqdan sonra düyünü süzgəcə çəkin və soyuq su ilə yaxalayın. Qazanın dibinə kərə yağı əridin və nazik lavaş yayın. Lavaşın üstünə düyünü qat qat yığın, hər qatın arasına bir az zəfəran suyu əlavə edin. Qapağı dəsmalla bükün ki, buxar çölə çıxmasın. Zəif odda qırx dəqiqə dəmə qoyun. Bu vaxt ərzində qovurmanı hazırlayın: əti xırda doğrayın və soğanla birlikdə qovurun. Ət yumşalandan sonra şabalıd, alça qurusu və kişmiş əlavə edin. Bir az şəkər səpin ki, dadı balanslı olsun. Duz və istiotu sonda qatın. Qazmağı ehtiyatla çıxarın və hissələrə bölün. Plovu boşqaba çəkərkən zəfəranlı düyünü üstə qoyun. Qonaqlar gələndə süfrəyə göyərti, turşu və ayran da qoyun. Uşaqlar adətən qazmağı daha çox sevir, ona görə onu çox bişirin. Qalan plovu ertəsi gün tavada qızdırmaq olar, amma bir az su əlavə edin. Kərə yağını əsirgəməyin, plovun dadı ondan asılıdır. Yeni bişirənlər üçün ən vacib məsləhət səbrli olmaqdır, tələsən plov yaxşı alınmır. Ailə ilə birlikdə bişirmək həm də xoş vaxt keçirməkdir.`;
    const signIn = async (who) => {
      const em = `smoke-tip-${who}-${Date.now()}@travelapp.test`;
      const tok = (await devLogin(em)).token;
      const h = { authorization: `Bearer ${tok}`, 'content-type': 'application/json' };
      const me = await (await fetch(`${BASE}/api/v1/me`, { headers: h })).json();
      return { em, tok, h, id: me.id };
    };
    const tp = (u, path = '', init = {}) =>
      fetch(`${BASE}/api/v1/tips${path}`, { headers: u?.h ?? {}, ...init });
    const guestList = await tp(null, '?country=FR');
    check(guestList.status === 200, `tips API works signed out (${guestList.status})`);
    const guestPost = await tp(null, '', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    check(guestPost.status === 401, `posting a tip needs sign-in (${guestPost.status})`);
    const [A, B, C] = [await signIn('a'), await signIn('b'), await signIn('c')];
    const tag = Date.now().toString(36);
    const visit = (() => {
      const d = new Date(Date.now() + 4 * 3_600_000);
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() - 2);
      return d.toISOString().slice(0, 7);
    })();
    const tipBody = (category, title, body, over = {}) => ({
      countryCode: 'FR',
      city: 'Paris',
      category,
      title,
      body,
      visitedMonth: visit,
      language: 'az',
      declarations: ['ownExperience', 'noPersonalData'],
      acceptTerms: true,
      ...over,
    });
    const post = async (u, b) => {
      const r = await tp(u, '', { method: 'POST', body: JSON.stringify(b) });
      return { status: r.status, ...(await r.json().catch(() => ({}))) };
    };
    const noPhone = await post(A, tipBody('transport', `Paris metrosu ${tag}`, TIP_TRANSPORT));
    check(
      noPhone.status === 403 && noPhone.error === 'phone_required',
      `a tip needs a verified phone (${noPhone.status} ${noPhone.error})`,
    );
    if (hasDb && A.id && B.id && C.id) {
      for (const u of [A, B, C])
        sql(
          `INSERT INTO "VerifiedPhone" ("userId", phone, "phoneHash") VALUES (:'u', 'smoke', :'h')`,
          { u: u.id, h: `smoke-tip-${u.id}` },
        );
      const noName = await post(A, tipBody('transport', `Paris metrosu ${tag}`, TIP_TRANSPORT));
      check(
        noName.status === 403 && noName.error === 'name_required',
        `a tip needs a display name (${noName.status} ${noName.error})`,
      );
      sql(`UPDATE "User" SET "displayName" = :'n' WHERE id = :'u'`, {
        n: `Səyyah ${tag}`,
        u: A.id,
      });
      const made = [
        await post(A, tipBody('transport', `Paris metrosu ${tag}`, TIP_TRANSPORT)),
        await post(A, tipBody('scams', `Paris fırıldaqları ${tag}`, TIP_SCAMS)),
        await post(A, tipBody('visa_border', `Fransa sərhədi ${tag}`, TIP_VISA, { city: '' })),
      ];
      check(
        made.every((m) => m.status === 201 && m.tip?.id),
        `user A publishes 3 France tips at once (${made.map((m) => (m.tip?.id ? 'ok' : `${m.status} ${JSON.stringify(m.errors ?? m.error)}`)).join(', ')})`,
      );
      const ids = made.map((m) => m.tip?.id ?? 'none');
      const states = ids.map((i) => sql(`SELECT status FROM "TravelTip" WHERE id = :'i'`, { i }));
      check(
        states.every((st) => st === 'published'),
        `no tip waits for an admin (${states.join(',')})`,
      );
      const words149 = TIP_TRANSPORT.split(/\s+/).slice(0, 149).join(' ');
      const short = await post(A, tipBody('transport', `Qısa məsləhət ${tag}`, words149));
      check(
        short.status === 422 && short.errors?.some((e) => e.code === 'bodyTooShort'),
        `a 149-word tip is refused with bodyTooShort (${short.status} ${JSON.stringify(short.errors)})`,
      );
      const linky = await post(
        A,
        tipBody(
          'transport',
          `Faydalı sayt ${tag}`,
          `${TIP_TRANSPORT} Ətraflı site nöqtə com səhifəsində.`,
        ),
      );
      check(
        linky.status === 422 && linky.errors?.some((e) => e.code === 'noLinks'),
        `"site nöqtə com" in a tip is refused with noLinks (${linky.status} ${JSON.stringify(linky.errors)})`,
      );
      const recipe = await post(
        A,
        tipBody('food', `Plov resepti ${tag}`, TIP_RECIPE, { city: '' }),
      );
      check(
        recipe.status === 422 &&
          recipe.errors?.some((e) => e.code === 'off_topic' && e.reason === 'not_travel'),
        `an off-topic recipe is refused with not_travel (${recipe.status} ${JSON.stringify(recipe.errors)})`,
      );
      const saved = sql(`SELECT count(*) FROM "TravelTip" WHERE "authorId" = :'u'`, { u: A.id });
      check(saved === '3', `refused tips are not saved (${saved} tips for A)`);

      // Signed out: the country block, the tips page and the "navigo" search.
      const found = await (await tp(null, '?country=FR&q=navigo')).json();
      check(
        found.items?.some((i) => i.id === ids[0]) && !found.items?.some((i) => i.id === ids[1]),
        `signed-out search "navigo" finds the transport tip only (${found.items?.length})`,
      );
      check(
        (found.items?.find((i) => i.id === ids[0])?.highlights?.excerpt?.length ?? 0) > 0,
        'the search result marks the matched word',
      );
      const tipCtx = await browser.newContext();
      const gp = await tipCtx.newPage();
      for (const width of [375, 1440]) {
        await gp.setViewportSize({ width, height: 900 });
        const res = await gp.goto(`${BASE}/az/country/france`, { waitUntil: 'networkidle' });
        const info = await gp.evaluate(() => ({
          scroll: document.documentElement.scrollWidth - window.innerWidth,
          text: document.querySelector('main')?.innerText ?? '',
          cards: document.querySelectorAll('[data-tip-id]').length,
        }));
        check(
          res?.status() === 200 &&
            info.scroll <= 1 &&
            info.cards >= 1 &&
            info.text.includes('Səyyah məsləhətləri'),
          `signed-out country page shows the tips block @${width} (${info.scroll}px, ${info.cards} cards)`,
        );
        const sres = await gp.goto(`${BASE}/az/country/france/tips?q=navigo`, {
          waitUntil: 'networkidle',
        });
        const sinfo = await gp.evaluate(() => ({
          scroll: document.documentElement.scrollWidth - window.innerWidth,
          marks: document.querySelectorAll('main mark').length,
          robots: document.querySelector('meta[name=robots]')?.getAttribute('content') ?? '',
          outbound: [...document.querySelectorAll('main a[href^="http"]')].length,
        }));
        check(
          sres?.status() === 200 && sinfo.scroll <= 1 && sinfo.marks >= 1 && sinfo.outbound === 0,
          `tips search page @${width}: marks, no sideways scroll, no outbound links (${sinfo.scroll}px, ${sinfo.marks}, ${sinfo.outbound})`,
        );
        check(sinfo.robots.includes('noindex'), `a ?q= tips page is noindex @${width}`);
      }
      const dres = await gp.goto(`${BASE}/az/tips/${ids[0]}`, { waitUntil: 'networkidle' });
      const dtext = (await gp.locator('main').innerText()).replace(/\s+/g, ' ');
      check(
        dres?.status() === 200 &&
          dtext.includes(`Səyyah ${tag}`) &&
          dtext.includes('Telefon təsdiqlənib'),
        `a signed-out visitor reads the tip with the author name and badge (${dres?.status()})`,
      );
      check(!dtext.includes(A.em), 'the tip page shows no e-mail');
      await gp.goto(`${BASE}/az/tips/${ids[2]}`, { waitUntil: 'networkidle' });
      check(
        (await gp.locator('main').innerText()).includes('Rəsmi məlumat'),
        'the visa_border tip shows the official visa rule box',
      );
      await tipCtx.close();

      // B marks the transport tip "Faydalı"; A sees the count; own vote is refused.
      const vote = await tp(B, `/${ids[0]}/vote`, { method: 'PUT' });
      check(vote.status === 200, `user B marks a tip Faydalı (${vote.status})`);
      const own = await tp(A, `/${ids[0]}/vote`, { method: 'PUT' });
      check(own.status === 403, `the author cannot vote on their own tip (${own.status})`);
      const mine = await (await tp(A, '/mine')).json();
      const seen = mine.items?.find((i) => i.id === ids[0]);
      check(seen?.helpfulCount === 1, `user A sees 1 helpful vote (${seen?.helpfulCount})`);

      // Three reporters hide the scams tip automatically; it shows in Admin → Gizlədilib.
      const rep = (u) =>
        tp(u, `/${ids[1]}/report`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'wrong_info' }),
        });
      const r1 = await rep(B);
      const again = await rep(B);
      check(
        r1.status === 201 && again.status === 409,
        `a second report by the same member is refused (${r1.status} ${again.status})`,
      );
      await rep(C);
      await rep({ h: { ...auth, 'content-type': 'application/json' } });
      const hidden = sql(
        `SELECT status || ':' || coalesce("statusReason", '') FROM "TravelTip" WHERE id = :'i'`,
        { i: ids[1] },
      );
      check(hidden === 'hidden:auto', `3 reports hide the tip automatically (${hidden})`);
      check((await tp(B, `/${ids[1]}`)).status === 404, 'the hidden tip is 404 for others');
      check((await tp(A, `/${ids[1]}`)).status === 200, 'the author still opens the hidden tip');
      const nonAdmin = await page.goto(`${BASE}/az/admin/tips`);
      check(
        nonAdmin?.status() === 404,
        `non-admins get 404 on /admin/tips (${nonAdmin?.status()})`,
      );
      sql(`UPDATE "User" SET role = 'ADMIN' WHERE email = :'e'`, { e: EMAIL });
      try {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`${BASE}/az/admin/tips?queue=hidden`, { waitUntil: 'networkidle' });
        check(
          (await page.locator(`[data-tip-id="${ids[1]}"]`).count()) === 1,
          'the auto-hidden tip is in the admin Gizlədilib queue',
        );
      } catch (e) {
        check(false, `admin tips queue: ${e.message}`);
      } finally {
        sql(`UPDATE "User" SET role = 'USER' WHERE email = :'e'`, { e: EMAIL });
        await page.setViewportSize({ width: 375, height: 812 });
      }

      // Export, then deletion of the three accounts.
      const aCtx = await browser.newContext();
      await aCtx.addCookies([{ name: 'dev_session', value: A.tok, url: BASE }]);
      const aExp = await aCtx.request.get(`${BASE}/api/me/export?l=az`);
      const aData = aExp.ok() ? await aExp.json() : {};
      check(
        (aData.travelTips?.tips?.length ?? 0) === 3,
        `the data export contains the author's tips (${aData.travelTips?.tips?.length})`,
      );
      await aCtx.close();
      for (const u of [A, B, C])
        await fetch(`${BASE}/api/v1/me`, {
          method: 'DELETE',
          headers: u.h,
          body: JSON.stringify({ confirm: 'DELETE' }),
        });
      const leftTips = sql(
        `SELECT (SELECT count(*) FROM "TravelTip" WHERE "authorId" IN (:'a', :'b', :'c'))
              + (SELECT count(*) FROM "TravelTipVote" WHERE "userId" IN (:'a', :'b', :'c'))
              + (SELECT count(*) FROM "TravelTipReport" WHERE "reporterId" IN (:'a', :'b', :'c'))`,
        { a: A.id, b: B.id, c: C.id },
      );
      check(
        leftTips === '0',
        `account deletion removes tips, votes and reports (${leftTips} left)`,
      );
    } else console.log('skip travel tips flow (no database access)');
  }

  // ---------- "Ən ucuz vaxt": outlook API, AI explanation (mock), one question, page 375/1440 ----------
  {
    // Shares the search request limit (30 / 60 s per IP): on a 429 wait for the window once.
    const btFetch = async (path, init = {}) => {
      let r = await fetch(`${BASE}${path}`, init);
      if (r.status === 429 && !(await r.clone().text()).includes('"limit')) {
        await new Promise((res) => setTimeout(res, 61_000));
        r = await fetch(`${BASE}${path}`, init);
      }
      return r;
    };
    const btQ = 'to=TBS&from=GYD&nights=7&travellers=1&style=budget&locale=az';
    const guest = await btFetch(`/api/v1/best-time?${btQ}`);
    check(guest.status === 401, `/api/v1/best-time without token answers 401 (${guest.status})`);
    const bad = await btFetch(`/api/v1/best-time?to=ZZ9&locale=az`, { headers: wkAuth });
    check(
      bad.status === 400,
      `/api/v1/best-time with a bad destination answers 400 (${bad.status})`,
    );
    const btRes = await btFetch(`/api/v1/best-time?${btQ}`, { headers: wkAuth });
    const bt = btRes.status === 200 ? await btRes.json() : { months: [], view: { seasons: [] } };
    check(
      btRes.status === 200 && bt.months.length === 12 && bt.view.seasons.length === 4,
      `/api/v1/best-time answers 12 months and 4 seasons (${btRes.status}, ${bt.months.length})`,
    );
    const ranks = bt.months.map((m) => m.rank).filter((r) => r !== null);
    check(
      ranks.length > 0 && new Set(ranks).size === ranks.length && Math.min(...ranks) === 1,
      `months are ranked 1..n without repeats (${ranks.join(',')})`,
    );
    check(
      bt.isMock === true && typeof bt.view.headline?.title === 'string',
      'mock prices are flagged (isMock) and the headline is formatted',
    );
    const ex = await btFetch(`/api/v1/best-time/explain?${btQ}`, { headers: wkAuth });
    const exData = ex.status === 200 ? await ex.json() : {};
    check(
      ex.status === 200 && typeof exData.text === 'string' && exData.text.length > 20,
      `/api/v1/best-time/explain answers a paragraph (${ex.status})`,
    );
    const ask = await btFetch(`/api/v1/best-time/ask?locale=az`, {
      method: 'POST',
      headers: { ...wkAuth, 'content-type': 'application/json' },
      body: JSON.stringify({
        to: 'TBS',
        from: 'GYD',
        nights: 7,
        travellers: 1,
        style: 'budget',
        question: 'Hansı fəsil daha sərfəlidir?',
        history: [],
      }),
    });
    const askData = ask.status === 200 ? await ask.json() : {};
    check(
      ask.status === 200 &&
        askData.status === 'answered' &&
        askData.remaining === bt.advisor.left - 1,
      `one suggested question is answered and counted (${ask.status} ${askData.status} left ${askData.remaining})`,
    );
    const short = await btFetch(`/api/v1/best-time/ask?locale=az`, {
      method: 'POST',
      headers: { ...wkAuth, 'content-type': 'application/json' },
      body: JSON.stringify({ to: 'TBS', question: 'a' }),
    });
    check(short.status === 400, `a 1-character question answers 400 (${short.status})`);
    const btExp = await page.request.get(`${BASE}/api/me/export?l=az`);
    const btExpData = btExp.ok() ? await btExp.json() : {};
    check(
      Array.isArray(btExpData.bestTimeQuestions) &&
        btExpData.bestTimeQuestions.length >= 1 &&
        !JSON.stringify(btExpData.bestTimeQuestions).includes('sərfəlidir'),
      'the data export lists the question usage rows without the question text',
    );

    // Web page, signed in: headline, months, AI panel, no sideways scroll.
    const btPath = `/az/best-time?to=TBS&from=GYD&nights=7&travellers=1&style=budget`;
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await page.goto(`${BASE}${btPath}`, { waitUntil: 'networkidle' });
      const info = await page.evaluate(() => {
        const main = document.querySelector('main');
        const text = main?.textContent ?? '';
        return {
          h1: document.querySelector('h1')?.textContent ?? '',
          months: main?.querySelectorAll('[id^="bt-month-"]').length ?? 0,
          panel: text.includes('AI izahı') || text.includes('Claude'),
          demo: text.includes('Test qiymətləri'),
          robots: document.querySelector('meta[name=robots]')?.getAttribute('content') ?? '',
          scroll: document.documentElement.scrollWidth,
        };
      });
      check(
        info.h1.includes('Gürcüstan') && info.months === 12,
        `${btPath} @${width} shows the title and 12 months (${info.months})`,
      );
      check(
        info.panel && info.demo,
        `${btPath} @${width} shows the AI panel and "Test qiymətləri"`,
      );
      check(/noindex/.test(info.robots), `${btPath} is noindex (${info.robots})`);
      check(info.scroll <= width, `${btPath} @${width} has no sideways scroll (${info.scroll}px)`);
    }
    // Table view keeps the same months.
    await page.goto(`${BASE}${btPath}&view=table`, { waitUntil: 'networkidle' });
    check(
      (await page.locator('[id^="bt-card-"], table [id^="bt-month-"]').count()) >= 12,
      'table view (?view=table) lists the months',
    );
    // Entry links: country page and fare calendar.
    await page.goto(`${BASE}/az/country/georgia`, { waitUntil: 'networkidle' });
    check(
      (await page.locator('a[href*="/az/best-time?to=TBS"]').count()) > 0,
      'country page links to "Ən ucuz vaxt"',
    );
    // Signed out: the sign-in card with a return URL, no prices.
    const gctx = await browser.newContext();
    const gpage = await gctx.newPage();
    await gpage.goto(`${BASE}${btPath}`, { waitUntil: 'networkidle' });
    const g = await gpage.evaluate(() => {
      const main = document.querySelector('main');
      const link = main?.querySelector('a[href*="/sign-in?"]')?.getAttribute('href') ?? '';
      return {
        next: new URL(link || '/x', location.href).searchParams.get('next') ?? '',
        money: /\d\s?₼/.test(main?.textContent ?? ''),
      };
    });
    check(
      g.next.startsWith('/az/best-time?') && g.next.includes('to=TBS') && !g.money,
      `signed-out /az/best-time shows the sign-in card returning to it, no prices (${g.next})`,
    );
    await gctx.close();
    if (hasDb)
      check(
        Number(
          sql(
            `SELECT count(*) FROM "AdvisorQuestion" WHERE "userId" = :'u' AND kind = 'question'`,
            {
              u: exportUserId,
            },
          ),
        ) >= 1,
        'the counted question is stored as a usage row (no question text)',
      );
  }

  // ---------- Bayram təqvimi: drafts hidden, admin publishes two test periods, guest sees dates
  // only, signed-in deals with visa chips, API 401 / 200 / 409 / 404 / 400, reminder toggle ----------
  // Fresh per-IP minute window (search limit 30 / 60 s is shared by the holiday pages and API).
  await new Promise((r) => setTimeout(r, 60_500 - (Date.now() % 60_000)));
  {
    const DRAFT = 'holiday-2027-novruz';
    const draftApi = await fetch(`${BASE}/api/v1/holidays/${DRAFT}`);
    check(
      draftApi.status === 404,
      `a 2027 draft period answers 404 in the API (${draftApi.status})`,
    );
    const draftPage = await fetch(`${BASE}/az/holidays/${DRAFT}`);
    check(draftPage.status === 404, `a draft holiday page answers 404 (${draftPage.status})`);
    const pubList = await (await fetch(`${BASE}/api/v1/holidays?year=2027`)).json();
    check(
      Array.isArray(pubList.periods) &&
        !pubList.periods.some((p) => p.id.startsWith('holiday-2027')),
      'GET /api/v1/holidays lists no drafts',
    );
    if (hasDb) {
      const drafts = sql(
        `SELECT count(*) FROM "HolidayPeriod" WHERE id LIKE 'holiday-2027-%' AND status = 'draft' AND "verifiedBy" = 'draft-agent'`,
      );
      check(
        Number(drafts) === 10,
        `the 2027 periods are seeded as hidden agent drafts (${drafts})`,
      );
    }
    const g = await fetch(`${BASE}/az/admin/holidays`, { redirect: 'manual' });
    check(g.status !== 200, `/az/admin/holidays is closed to guests (${g.status})`);

    const isoDay = (d) => d.toISOString().slice(0, 10);
    const thu = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    thu.setUTCDate(thu.getUTCDate() + 30);
    while (thu.getUTCDay() !== 4) thu.setUTCDate(thu.getUTCDate() + 1);
    const fri = new Date(thu.getTime() + 86_400_000);
    const sun = new Date(thu.getTime() + 3 * 86_400_000);
    const wed = new Date(thu.getTime() + 20 * 86_400_000);
    const made = [];
    if (hasDb) {
      sql(`DELETE FROM "HolidayPeriod" WHERE "nameEn" LIKE 'Smoke holiday%'`);
      sql(`UPDATE "User" SET role = 'ADMIN' WHERE email = :'e'`, { e: EMAIL });
      try {
        await page.setViewportSize({ width: 1440, height: 900 });
        const adminList = await page.goto(`${BASE}/az/admin/holidays`);
        check(adminList?.status() === 200, `admin holiday list opens (${adminList?.status()})`);
        check(
          (await page.getByText('Agent qaralaması').count()) >= 10,
          'admin list marks the 2027 agent drafts',
        );
        await page.goto(`${BASE}/az/admin/holidays/${DRAFT}`);
        check(
          await page.getByText('Dərc etmək üçün əvvəlcə bunları düzəldin').isVisible(),
          'a draft whose source host is not allowlisted cannot be published',
        );
        const create = async (dates, label) => {
          await page.goto(`${BASE}/az/admin/holidays/new`);
          await page.locator('select[name=kind]').selectOption('other');
          await page.locator('input[name=year]').fill(dates[0].slice(0, 4));
          const tabs = page.locator('[role=tab]');
          const names = {
            az: `Smoke bayramı ${label}`,
            en: `Smoke holiday ${label}`,
            ru: `Смоук ${label}`,
            tr: `Smoke bayramı ${label}`,
          };
          for (const [i, l] of ['az', 'en', 'ru', 'tr'].entries()) {
            await tabs.nth(i).click();
            await page.locator(`input[name=name${l[0].toUpperCase()}${l[1]}]`).fill(names[l]);
          }
          const firstList = page.locator('fieldset').filter({ hasText: 'Bayram günləri' }).first();
          for (const [i, d] of dates.entries()) {
            if (i > 0) await firstList.getByRole('button', { name: 'Tarix əlavə et' }).click();
            await firstList.locator('input[type=date]').nth(i).fill(d);
          }
          await page
            .locator('textarea[name=sourceUrls]')
            .fill('https://www.gov.uk/smoke-holiday-source');
          await page.getByRole('button', { name: 'Yadda saxla' }).click();
          await page.waitForURL(/\/admin\/holidays\/[^/?]+\?toast=saved/, { timeout: 15_000 });
          const id = new URL(page.url()).pathname.split('/').pop();
          page.once('dialog', (d) => void d.accept());
          await page.getByRole('button', { name: 'Təsdiqlə və dərc et' }).click();
          await page.waitForURL(/toast=published/, { timeout: 15_000 });
          return id;
        };
        made.push(await create([isoDay(thu), isoDay(fri)], 'A'));
        made.push(await create([isoDay(wed)], 'B'));
        const row = sql(
          `SELECT status || ',' || "restStart"::text || ',' || "restEnd"::text || ',' || ("verifiedById" IS NOT NULL)::text || ',' || ("verifiedAt" IS NOT NULL)::text FROM "HolidayPeriod" WHERE id = :'i'`,
          { i: made[0] },
        );
        check(
          row === `published,${isoDay(thu)},${isoDay(sun)},true,true`,
          `admin publishes a period: computed Thu→Sun span, verifier and date stored (${row})`,
        );
      } finally {
        sql(`UPDATE "User" SET role = 'USER' WHERE email = :'e'`, { e: EMAIL });
      }
    }
    const [longId, shortId] = made;
    if (longId && shortId) {
      // Guest: dates and day strips, the sign-in line, no prices or trip cards.
      const guest = await browser.newContext();
      const gp = await guest.newPage();
      for (const w of [375, 1440]) {
        await gp.setViewportSize({ width: w, height: 900 });
        await visit(gp, '/az/holidays', w);
        check(
          (await gp.getByText('Smoke bayramı A').count()) > 0 &&
            (await gp.locator('ol[aria-label^="İstirahət günləri"]').count()) >= 2,
          `guest sees the published names and day strips @${w}`,
        );
        check(
          (await gp.locator('article').count()) === 0 &&
            (await gp.getByText('Qiymətləri görmək üçün daxil olun').count()) > 0,
          `guest sees no trip cards, only the sign-in line @${w}`,
        );
        await gp.screenshot({
          path: `/tmp/claude-0/s/000358107493/scratchpad/hol-guest-${w}.png`,
          fullPage: true,
        });
      }
      check(
        (
          await gp
            .locator(`ol[aria-label^="İstirahət günləri"] li`)
            .first()
            .getAttribute('aria-label')
        )?.includes('bayram') ?? false,
        'each strip day reads its date, weekday and type',
      );
      const guestDetail = await gp.goto(`${BASE}/az/holidays/${longId}`);
      check(
        guestDetail?.status() === 200,
        `published holiday page opens for guests (${guestDetail?.status()})`,
      );
      await guest.close();

      const api = await (await fetch(`${BASE}/api/v1/holidays`)).json();
      const one = (api.periods ?? []).find((p) => p.id === longId);
      check(
        !!one &&
          one.restStart === isoDay(thu) &&
          one.restEnd === isoDay(sun) &&
          one.days.length === 4,
        'GET /api/v1/holidays lists the published period with its 4 typed days',
      );
      check(
        !JSON.stringify(api).includes('verified'),
        'the public holiday API has no verification fields',
      );
      const noTok = await fetch(`${BASE}/api/v1/holidays/${longId}/trips`);
      check(noTok.status === 401, `holiday trips without a token answer 401 (${noTok.status})`);
      const bad = await fetch(`${BASE}/api/v1/holidays/${longId}/trips?visa=bogus`, {
        headers: auth,
      });
      check(bad.status === 400, `an unknown visa filter answers 400 (${bad.status})`);
      const short = await fetch(`${BASE}/api/v1/holidays/${shortId}/trips`, { headers: auth });
      check(short.status === 409, `a 1-day span answers 409 not_eligible (${short.status})`);
      const draftTrips = await fetch(`${BASE}/api/v1/holidays/${DRAFT}/trips`, { headers: auth });
      check(draftTrips.status === 404, `trips of a draft answer 404 (${draftTrips.status})`);
      const allRes = await fetch(`${BASE}/api/v1/holidays/${longId}/trips?locale=az`, {
        headers: auth,
      });
      check(allRes.status === 200, `holiday trips with a token answer 200 (${allRes.status})`);
      const all = allRes.status === 200 ? await allRes.json() : { trips: [], counts: {} };
      check(
        all.trips.length > 0 &&
          all.trips.length <= 6 &&
          all.trips.every((t) => t.departDate === isoDay(thu) && t.returnDate === isoDay(sun)),
        `"all" gives up to 6 trips departing on the first rest day and returning on the last (${all.trips.length})`,
      );
      check(
        all.origin === 'GYD' && all.currency === 'EUR',
        `deals use the home airport and EUR (${all.origin}, ${all.currency})`,
      );
      const okFirst = all.trips.filter((t) => t.lead?.ok !== false);
      check(
        okFirst.every((t, i) => i === 0 || okFirst[i - 1].totalCents <= t.totalCents),
        'deals are sorted by total (lead-time misses last)',
      );
      const free = await (
        await fetch(`${BASE}/api/v1/holidays/${longId}/trips?visa=free`, { headers: auth })
      ).json();
      check(
        free.trips.length <= 3 && free.trips.every((t) => t.visa.type === 'visa_free'),
        `"free" gives only visa-free trips, up to 3 (${free.trips.length})`,
      );
      const req = await (
        await fetch(`${BASE}/api/v1/holidays/${longId}/trips?visa=required`, { headers: auth })
      ).json();
      check(
        req.trips.every(
          (t) => t.visa.type === 'visa_required' && t.lead && typeof t.lead.daysLeft === 'number',
        ),
        `"required" gives only visa-required trips with a lead-time check (${req.trips.length})`,
      );
      check(
        free.counts.free === all.counts.free && req.counts.required === all.counts.required,
        'every chip is served from the same cached search (same counts)',
      );

      // Signed in, web: chips, cards with the visa note, ?visa= in the URL, the back button.
      for (const w of [375, 1440]) {
        await page.setViewportSize({ width: w, height: 900 });
        await visit(page, `/az/holidays/${longId}`, w);
        await page.screenshot({
          path: `/tmp/claude-0/s/000358107493/scratchpad/hol-detail-${w}.png`,
          fullPage: true,
        });
      }
      const radios = page.locator('[role=radiogroup] [role=radio]');
      check(
        (await radios.count()) === 4,
        `the detail page has 4 visa chips (${await radios.count()})`,
      );
      check(
        (await radios.first().getAttribute('aria-checked')) === 'true',
        '"Hamısı" is selected by default',
      );
      check(
        (await page.getByText('Nümunə qiymətlər').count()) > 0,
        'mock providers show the sample prices notice',
      );
      await radios.nth(1).click();
      check(
        /[?&]visa=free/.test(page.url()),
        `choosing "Vizasız" puts ?visa=free in the URL (${page.url()})`,
      );
      const visibleBadges = await page
        .locator(`[id="deals-${longId}-free"] article`)
        .evaluateAll((els) => els.map((e) => e.textContent ?? ''));
      check(
        visibleBadges.every((t) => t.includes('Vizasız')),
        `the Vizasız chip shows only visa-free cards (${visibleBadges.length})`,
      );
      await page.goBack();
      await page.waitForTimeout(300);
      check(
        (await radios.first().getAttribute('aria-checked')) === 'true',
        'the back button returns to "Hamısı"',
      );
      if (req.trips.length > 0) {
        await radios.nth(3).click();
        const note = page.locator(`[id="deals-${longId}-required"] [role=note]`).first();
        check(
          (await note.textContent())?.includes('Viza bir neçə həftə çəkə bilər') ?? false,
          'a visa-required card has the strong warning note',
        );
      }
      const more = await page
        .locator(`[id="deals-${longId}-all"] a`, { hasText: 'Daha çox axtar' })
        .first()
        .getAttribute('href');
      check(
        !!more && more.includes(`departDate=${isoDay(thu)}`) && more.includes('flexDays=0'),
        `"Daha çox axtar" opens the search with the span dates and flexDays=0 (${more})`,
      );
      const save = page.locator(`[id="deals-${longId}-all"] article`).first();
      check(
        (await save.getByText('Qiyməti izlə').count()) === 1,
        'a holiday deal card has the price alert link',
      );

      // List page, signed in: featured period with chips; the reminder switch saves and stays.
      await page.goto(`${BASE}/az/holidays`, { waitUntil: 'networkidle' });
      const sw = page.locator('[role=switch]').first();
      check(
        (await sw.getAttribute('aria-checked')) === 'false',
        'holiday reminders are off by default',
      );
      await sw.click();
      await page.getByText('Yadda saxlanıldı').first().waitFor({ timeout: 10_000 });
      await page.reload({ waitUntil: 'networkidle' });
      check(
        (await page.locator('[role=switch]').first().getAttribute('aria-checked')) === 'true',
        'the reminder switch is kept after a reload',
      );
      check(
        (await page.getByRole('checkbox', { name: 'Novruz' }).count()) === 1,
        'kind chips appear when reminders are on',
      );
      const rem = await (await fetch(`${BASE}/api/v1/holiday-reminders`, { headers: auth })).json();
      check(
        rem.enabled === true && Array.isArray(rem.kinds),
        'GET /api/v1/holiday-reminders reads the switch',
      );
      const badKind = await fetch(`${BASE}/api/v1/holiday-reminders`, {
        method: 'PATCH',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ kinds: ['bogus'] }),
      });
      check(badKind.status === 400, `an unknown holiday kind answers 400 (${badKind.status})`);
      const setKinds = await (
        await fetch(`${BASE}/api/v1/holiday-reminders`, {
          method: 'PATCH',
          headers: { ...auth, 'content-type': 'application/json' },
          body: JSON.stringify({ kinds: ['novruz', 'ramazan'] }),
        })
      ).json();
      check(
        setKinds.enabled === true && setKinds.kinds.join() === 'novruz,ramazan',
        'PATCH /api/v1/holiday-reminders saves the kinds',
      );
      const exp = await page.request.get(`${BASE}/api/me/export?l=az`);
      const expData = exp.ok() ? await exp.json() : {};
      check(
        expData.holidayReminders?.enabled === true,
        'the data export has the holiday reminder setting',
      );

      // Home card and the fare calendar marker.
      await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
      check(
        (await page.locator(`a[href="/az/holidays/${longId}"]`).count()) > 0,
        'the home page shows the next-holiday card',
      );
      const cal = await (
        await fetch(
          `${BASE}/api/v1/fare-calendar?destination=TBS&month=${isoDay(thu).slice(0, 7)}&locale=az`,
          { headers: auth },
        )
      ).json();
      const marked = (cal.weeks ?? []).flat().filter((c) => c.inMonth && c.holiday?.id === longId);
      const inMonth = [0, 1, 2, 3].filter(
        (n) =>
          isoDay(new Date(thu.getTime() + n * 86_400_000)).slice(0, 7) === isoDay(thu).slice(0, 7),
      ).length;
      check(
        new Set(marked.map((c) => c.date)).size === inMonth,
        `the fare calendar marks the rest days of that month (${marked.length}/${inMonth})`,
      );
      // Last in the block: the shared search limit (30 / 60 s per IP) answers 429.
      let limited = 0;
      for (let i = 0; i < 31 && !limited; i++) {
        const r = await fetch(`${BASE}/api/v1/holidays/${longId}/trips`, { headers: auth });
        if (r.status === 429) limited = i + 1;
      }
      check(
        limited > 0 && limited <= 31,
        `holiday trips answer 429 within 31 calls (at ${limited})`,
      );
      globalThis.__smokeHolidayIds = made;
    }
  }

  // ---------- Səyahət xəritəm: mark, days, stats, page 375/1440, card PNGs, public link ----------
  {
    const mapAuth = { ...wkAuth, 'content-type': 'application/json' };
    const cfg = await (await fetch(`${BASE}/api/v1/config`)).json();
    check(cfg.travelMapEnabled === true, 'config reports travelMapEnabled');
    const guest = await fetch(`${BASE}/api/v1/travel-map`);
    check(guest.status === 401, `/api/v1/travel-map without token answers 401 (${guest.status})`);
    const me = await (await fetch(`${BASE}/api/v1/me`, { headers: wkAuth })).json();
    const home = me.passportCountryCode ?? 'AZ';
    const homeRes = await fetch(`${BASE}/api/v1/travel-map/countries`, {
      method: 'PUT',
      headers: mapAuth,
      body: JSON.stringify({ add: [{ code: home }] }),
    });
    check(
      homeRes.status === 400 && (await homeRes.json()).error === 'home_country',
      `the passport country cannot be marked (${homeRes.status})`,
    );
    const marked = ['GE', 'TR', 'AE', 'FR'].filter((c) => c !== home);
    const put = await fetch(`${BASE}/api/v1/travel-map/countries`, {
      method: 'PUT',
      headers: mapAuth,
      body: JSON.stringify({ add: marked.map((code, i) => ({ code, days: i === 0 ? 6 : null })) }),
    });
    check(put.status === 200, `picker batch saves ${marked.length} countries (${put.status})`);
    const days = await fetch(`${BASE}/api/v1/travel-map/countries/TR`, {
      method: 'PATCH',
      headers: mapAuth,
      body: JSON.stringify({ days: 4 }),
    });
    check(days.status === 200, `days are saved for one country (${days.status})`);
    const bad = await fetch(`${BASE}/api/v1/travel-map/countries/TR`, {
      method: 'PATCH',
      headers: mapAuth,
      body: JSON.stringify({ days: 0 }),
    });
    check(bad.status === 400, `0 days is refused (${bad.status})`);
    const map = await (
      await fetch(`${BASE}/api/v1/travel-map?locale=az`, { headers: wkAuth })
    ).json();
    check(
      map.stats?.countries === marked.length && map.stats?.days === 10,
      `stats count ${marked.length} countries and 10 days (${map.stats?.countries}, ${map.stats?.days})`,
    );
    check(
      !map.stats?.visaFree || map.stats.visaFree.seen >= 2,
      `visa-free headline counts visa_free countries only (${JSON.stringify(map.stats?.visaFree)})`,
    );
    check(
      map.settings?.visibility === 'private' && map.settings.publicUrl === null,
      'private by default, no link',
    );
    if (hasDb && exportUserId) {
      const plain = sql(
        `SELECT count(*) FROM "VisitedCountry" WHERE "userId" = :'u' AND ("countryCode" NOT LIKE 'v1.%' OR "countryCode" IN ('GE','TR','AE','FR'))`,
        { u: exportUserId },
      );
      check(plain === '0', `visited countries are stored encrypted (${plain} plain rows)`);
    }

    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await visit(page, '/az/travel-map', width);
      const info = await page.evaluate(() => ({
        rows: document.querySelectorAll('[aria-labelledby="tm-mine"] li').length,
        svg: !!document.querySelector('svg[aria-hidden] path'),
        robots: document.querySelector('meta[name=robots]')?.getAttribute('content') ?? '',
      }));
      check(
        info.rows === marked.length,
        `/az/travel-map @${width} lists ${marked.length} countries (${info.rows})`,
      );
      check(info.svg, `/az/travel-map @${width} draws the world map`);
      check(info.robots.includes('noindex'), `/az/travel-map @${width} is noindex`);
    }
    // Card PNGs (story 1080×1920, square 1080×1080), never cached.
    const size = (buf) => {
      const v = new DataView(buf);
      return `${v.getUint32(16)}x${v.getUint32(20)}`;
    };
    for (const [format, want] of [
      ['story', '1080x1920'],
      ['square', '1080x1080'],
    ]) {
      const r = await fetch(`${BASE}/api/v1/travel-map/card.png?format=${format}&locale=az`, {
        headers: wkAuth,
      });
      const buf = r.status === 200 ? await r.arrayBuffer() : new ArrayBuffer(24);
      check(
        r.status === 200 && r.headers.get('content-type') === 'image/png' && size(buf) === want,
        `${format} card is a ${want} PNG (${r.status}, ${size(buf)})`,
      );
      check(
        (r.headers.get('cache-control') ?? '').includes('no-store'),
        `${format} card is not cached`,
      );
      if (process.env.SMOKE_SHOTS) {
        const { writeFileSync, mkdirSync } = await import('node:fs');
        mkdirSync(process.env.SMOKE_SHOTS, { recursive: true });
        writeFileSync(`${process.env.SMOKE_SHOTS}/card-${format}.png`, Buffer.from(buf));
      }
    }
    // Public link: on → page 200 noindex + OG card; new link → old 404; private → 404 the same.
    const pub = await (
      await fetch(`${BASE}/api/v1/travel-map/settings?locale=az`, {
        method: 'PATCH',
        headers: mapAuth,
        body: JSON.stringify({ visibility: 'public', options: { names: true } }),
      })
    ).json();
    const pubPath = pub.publicUrl ? new URL(pub.publicUrl).pathname : '';
    check(
      /^\/az\/map\/[A-Za-z0-9_-]{22}$/.test(pubPath),
      `public link has a random id (${pubPath})`,
    );
    const pubRes = await fetch(`${BASE}${pubPath}`);
    const pubHtml = pubRes.status === 200 ? await pubRes.text() : '';
    check(pubRes.status === 200, `public map page answers 200 (${pubRes.status})`);
    check(
      /<meta name="robots" content="noindex, nofollow"/.test(pubHtml),
      'public map page is noindex, nofollow',
    );
    check(
      pubRes.headers.get('referrer-policy') === 'no-referrer',
      'public map page sends no referrer',
    );
    check(pubHtml.includes('/brand/logo.svg'), 'public map page shows the platform logo');
    check(!pubHtml.includes(me.email ?? '@@'), 'public map page has no e-mail address');
    const og = /property="og:image" content="([^"]+)"/.exec(pubHtml)?.[1] ?? '';
    const ogRes = og ? await fetch(og.replace(/^https?:\/\/[^/]+/, BASE)) : null;
    check(ogRes?.status === 200, `public map OG card answers 200 (${ogRes?.status})`);
    await page.setViewportSize({ width: 375, height: 812 });
    await visit(page, pubPath, 375);
    const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
    check(
      !sitemap.includes('/map/') && !sitemap.includes('/travel-map'),
      'maps are not in the sitemap',
    );
    const renewed = await (
      await fetch(`${BASE}/api/v1/travel-map/settings/new-link?locale=az`, {
        method: 'POST',
        headers: wkAuth,
      })
    ).json();
    const old = await fetch(`${BASE}${pubPath}`);
    check(old.status === 404, `the replaced link answers 404 (${old.status})`);
    await fetch(`${BASE}/api/v1/travel-map/settings`, {
      method: 'PATCH',
      headers: mapAuth,
      body: JSON.stringify({ visibility: 'private' }),
    });
    const priv = await fetch(`${BASE}${new URL(renewed.publicUrl ?? `${BASE}/x`).pathname}`);
    check(priv.status === 404, `a private map's link answers 404 (${priv.status})`);
    // Kəşf et "Hesabım" row with the count.
    await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
    const row = await page
      .locator('a[href="/az/travel-map"]')
      .first()
      .textContent()
      .catch(() => '');
    check(
      (row ?? '').includes(String(marked.length)),
      `Hesabım row shows the country count (${row})`,
    );
  }

  // ---------- Canlı uçuş bildirişləri: flights API, trip page row, Duffel webhook signature ----------
  {
    const cfg = await (await fetch(`${BASE}/api/v1/config`)).json();
    check(cfg.flightAlertsEnabled === true, 'config reports flightAlertsEnabled');
    const anon = await fetch(`${BASE}/api/v1/trips/x/flights`);
    check(
      anon.status === 401,
      `/api/v1/trips/:id/flights without token answers 401 (${anon.status})`,
    );
    const flEmail = `flight-smoke-${Date.now()}@travelapp.test`;
    const flTok = (await devLogin(flEmail)).token;
    const fh = { authorization: `Bearer ${flTok}`, 'content-type': 'application/json' };
    const day = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
    const tripRes = await fetch(`${BASE}/api/v1/trips`, {
      method: 'POST',
      headers: fh,
      body: JSON.stringify({
        destinationCode: 'TR',
        startDate: day(2),
        endDate: day(6),
        travelers: 1,
        style: 'standard',
      }),
    });
    const flTrip = tripRes.status === 201 ? await tripRes.json() : {};
    check(!!flTrip.id, `flight test trip is created (${tripRes.status})`);
    const flUrl = `${BASE}/api/v1/trips/${flTrip.id}/flights?locale=az`;
    const nf = await fetch(`${BASE}/api/v1/trips/nope/flights`, { headers: fh });
    check(nf.status === 404, `flights of an unknown trip answer 404 (${nf.status})`);
    const bad = await fetch(flUrl, {
      method: 'POST',
      headers: fh,
      body: JSON.stringify({ flightNumber: '12', date: day(30) }),
    });
    const badBody = await bad.json().catch(() => ({}));
    check(
      bad.status === 400 &&
        badBody.errors?.flightNumber === 'flight_invalid' &&
        badBody.errors?.date === 'date_invalid',
      `a bad flight number and a date outside the trip are refused (${bad.status})`,
    );
    const add = await fetch(flUrl, {
      method: 'POST',
      headers: fh,
      body: JSON.stringify({ flightNumber: 'zz 2', date: day(2), delayThreshold: 15 }),
    });
    const added = add.status === 201 ? (await add.json()).flight : {};
    check(
      add.status === 201 && added.number === 'ZZ 2' && added.state === 'pending',
      `POST adds ZZ 2 as "Gözlənilir" (${add.status}, ${added.number}, ${added.state})`,
    );
    const dup = await fetch(flUrl, {
      method: 'POST',
      headers: fh,
      body: JSON.stringify({ flightNumber: 'ZZ2', date: day(2) }),
    });
    check(dup.status === 409, `the same flight twice answers 409 (${dup.status})`);
    const list = await (await fetch(flUrl, { headers: fh })).json();
    check(
      list.count === 1 && list.limit === 6 && list.headline === 'ZZ 2 · Gözlənilir',
      `GET lists 1 flight of 6 with the row headline (${list.count}, ${list.headline})`,
    );
    const detail = await (
      await fetch(`${BASE}/api/v1/trips/${flTrip.id}?locale=az`, { headers: fh })
    ).json();
    check(
      detail.flightAlerts?.enabled === true && detail.flightAlerts.count === 1,
      `trip detail carries the "Uçuş statusu" summary (${JSON.stringify(detail.flightAlerts)})`,
    );
    const thr = await fetch(`${BASE}/api/v1/flights/${added.id}?locale=az`, {
      method: 'PATCH',
      headers: fh,
      body: JSON.stringify({ delayThreshold: 30 }),
    });
    check(thr.status === 200, `delay threshold can be set to 30 (${thr.status})`);
    const thrBad = await fetch(`${BASE}/api/v1/flights/${added.id}`, {
      method: 'PATCH',
      headers: fh,
      body: JSON.stringify({ delayThreshold: 5 }),
    });
    check(thrBad.status === 400, `delay threshold 5 is refused (${thrBad.status})`);
    if (hasDb) {
      const plain = sql(
        `SELECT count(*) FROM "TrackedFlight" WHERE id = :'f' AND ("flightNumber" NOT LIKE 'v1.%' OR "flightDate" NOT LIKE 'v1.%')`,
        { f: added.id },
      );
      check(plain === '0', `flight number and date are stored encrypted (${plain} plain rows)`);
    }

    // Web: the row on the trip page at 375 and 1440, add a second flight through the form.
    const flCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const fp = await flCtx.newPage();
    await fp.goto(`${BASE}/az/sign-in?next=%2Faz%2Ftrips`, { waitUntil: 'networkidle' });
    await fp.fill('input[type=email]', flEmail);
    if (await fp.locator('input[name=password]').count())
      await fp.fill('input[name=password]', PASSWORD);
    await fp.locator('form:has(input[type=email]) button[type=submit]').first().click();
    await fp.waitForURL((u) => !u.pathname.includes('sign-in'), { timeout: 15000 }).catch(() => {});
    for (const width of [375, 1440]) {
      await fp.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      await fp.goto(`${BASE}/az/trips/${flTrip.id}#flight-status`, { waitUntil: 'networkidle' });
      const info = await fp.evaluate(() => ({
        row: !!document.getElementById('flight-status'),
        value: document.querySelector('[data-testid=flight-row-value]')?.textContent ?? '',
        cards: document.querySelectorAll('[data-testid=flight-card]').length,
        scroll: document.documentElement.scrollWidth,
      }));
      check(
        info.row && info.value === 'ZZ 2 · Gözlənilir' && info.cards === 1,
        `/az/trips/:id @${width} shows "Uçuş statusu" with one card (${info.value}, ${info.cards})`,
      );
      check(
        info.scroll <= width,
        `/az/trips/:id @${width} no sideways scroll with flights (${info.scroll})`,
      );
    }
    await fp.setViewportSize({ width: 375, height: 812 });
    await fp.goto(`${BASE}/az/trips/${flTrip.id}#flight-status`, { waitUntil: 'networkidle' });
    const summary = fp
      .locator('#flight-status summary, #flight-status button[aria-expanded]')
      .first();
    if (
      (await fp
        .locator('[data-testid=flight-add-open]')
        .isVisible()
        .catch(() => false)) === false
    )
      await summary.click().catch(() => {});
    await fp.locator('[data-testid=flight-add-open]').click();
    await fp.fill('[data-testid=flight-add-form] input[name=flightNumber]', 'ZZ5');
    await fp.locator('[data-testid=flight-add-form] button[type=submit]').click();
    await fp
      .waitForFunction(
        () => document.querySelectorAll('[data-testid=flight-card]').length === 2,
        null,
        {
          timeout: 15000,
        },
      )
      .catch(() => {});
    const cards = await fp.locator('[data-testid=flight-card]').count();
    check(cards === 2, `the web form adds a second flight (${cards} cards)`);
    await flCtx.close();

    // Duffel webhook: unsigned → 401, signed but unknown order → 204.
    const { createHmac } = await import('node:crypto');
    const secret = process.env.DUFFEL_WEBHOOK_SECRET || 'local-test-duffel-webhook';
    const hook = JSON.stringify({
      data: {
        id: `wev_smoke_${Date.now()}`,
        type: 'order.airline_initiated_change_detected',
        object: { id: 'aic_smoke', order_id: 'ord_smoke_unknown' },
      },
    });
    const ts = Math.floor(Date.now() / 1000);
    const sig = `t=${ts},v1=${createHmac('sha256', secret).update(`${ts}.${hook}`).digest('hex')}`;
    const unsigned = await fetch(`${BASE}/api/webhooks/duffel`, { method: 'POST', body: hook });
    check(
      unsigned.status === 401,
      `Duffel webhook without signature answers 401 (${unsigned.status})`,
    );
    const wrong = await fetch(`${BASE}/api/webhooks/duffel`, {
      method: 'POST',
      headers: { 'x-duffel-signature': `t=${ts},v1=${'0'.repeat(64)}` },
      body: hook,
    });
    check(
      wrong.status === 401,
      `Duffel webhook with a wrong signature answers 401 (${wrong.status})`,
    );
    const signed = await fetch(`${BASE}/api/webhooks/duffel`, {
      method: 'POST',
      headers: { 'x-duffel-signature': sig },
      body: hook,
    });
    check(
      signed.status === 204,
      `signed webhook for an unknown order answers 204 (${signed.status})`,
    );

    const del = await fetch(`${BASE}/api/v1/flights/${added.id}`, {
      method: 'DELETE',
      headers: fh,
    });
    check(del.status === 204, `DELETE stops tracking a flight (${del.status})`);
    const gone = await fetch(`${BASE}/api/v1/me`, {
      method: 'DELETE',
      headers: fh,
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    check(gone.status === 204, `flight test account is deleted (${gone.status})`);
    if (hasDb) {
      const left = sql(`SELECT count(*) FROM "TrackedFlight" WHERE "tripId" = :'t' OR id = :'f'`, {
        t: flTrip.id,
        f: added.id,
      });
      check(left === '0', `account deletion removes tracked flights (${left})`);
    }
  }

  // ---------- Gün-gün plan: API (owner + companion), web page 375 / 1440, offline pack v3 ----------
  {
    const anon = await fetch(`${BASE}/api/v1/trips/x/plan`);
    check(anon.status === 401, `/api/v1/trips/:id/plan without token answers 401 (${anon.status})`);
    const stamp = Date.now();
    const oEmail = `dayplan-smoke-o-${stamp}@travelapp.test`;
    const mEmail = `dayplan-smoke-m-${stamp}@travelapp.test`;
    const oh = {
      authorization: `Bearer ${(await devLogin(oEmail)).token}`,
      'content-type': 'application/json',
    };
    const mh = {
      authorization: `Bearer ${(await devLogin(mEmail)).token}`,
      'content-type': 'application/json',
    };
    const day = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
    const tripRes = await fetch(`${BASE}/api/v1/trips`, {
      method: 'POST',
      headers: oh,
      body: JSON.stringify({
        destinationCode: 'GE',
        startDate: day(3),
        endDate: day(6),
        travelers: 2,
        style: 'budget',
      }),
    });
    const trip = tripRes.status === 201 ? await tripRes.json() : {};
    check(!!trip.id, `day-plan test trip is created (${tripRes.status})`);
    const planUrl = `${BASE}/api/v1/trips/${trip.id}/plan`;
    const getPlan = async (h) => fetch(`${planUrl}?locale=az`, { headers: h });
    const empty = await (await getPlan(oh)).json();
    check(
      empty.days?.length === 4 &&
        empty.days[0].title === 'Gün 1' &&
        empty.days[0].date === day(3) &&
        empty.days.every((d) => d.items.length === 0),
      `GET plan derives 4 empty days from the dates (${empty.days?.length})`,
    );
    const outsider = await getPlan(mh);
    check(outsider.status === 404, `a non-member gets 404 for the plan (${outsider.status})`);
    const addItem = (h, body) =>
      fetch(`${planUrl}/items?locale=az`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify(body),
      });
    const bad = await addItem(oh, { title: '', startTime: '25:00', day: 9 });
    const badBody = await bad.json();
    check(
      bad.status === 400 &&
        badBody.errors?.title === 'required' &&
        badBody.errors?.startTime === 'time_invalid' &&
        badBody.errors?.day === 'day_invalid',
      `invalid plan items are refused with field errors (${bad.status})`,
    );
    const a1 = await addItem(oh, {
      title: 'Narikala',
      startTime: '10:00',
      endTime: '12:00',
      category: 'sight',
      place: 'Narikala Fortress, Tbilisi',
      note: 'Kanat yolu ilə',
      day: 1,
    });
    const item1 = a1.status === 201 ? (await a1.json()).item : {};
    check(
      item1.mapsUrl ===
        'https://www.google.com/maps/search/?api=1&query=Narikala%20Fortress%2C%20Tbilisi',
      `an item gets a Google Maps search link (${a1.status})`,
    );
    const a2 = await addItem(oh, {
      title: 'Səhər yeməyi',
      startTime: '08:30',
      category: 'food',
      day: 1,
    });
    const item2 = a2.status === 201 ? (await a2.json()).item : {};
    const p1 = await (await getPlan(oh)).json();
    check(
      p1.days[0].items.map((i) => i.title).join('|') === 'Səhər yeməyi|Narikala' &&
        /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=/.test(p1.days[0].routeUrl ?? ''),
      `day 1 is time-ordered with a route link (${p1.days[0].items.map((i) => i.title).join(', ')})`,
    );
    const mv = await fetch(`${planUrl}/items/${item2.id}/move`, {
      method: 'POST',
      headers: oh,
      body: JSON.stringify({ day: 3 }),
    });
    const p2 = await (await getPlan(oh)).json();
    check(
      mv.status === 200 && p2.days[2].items[0]?.id === item2.id,
      `an item moves to another day (${mv.status})`,
    );
    if (hasDb) {
      const plain = sql(
        `SELECT count(*) FROM "TripPlanItem" WHERE id = :'i' AND (title LIKE '%Narikala%' OR place LIKE '%Tbilisi%' OR note LIKE '%Kanat%')`,
        { i: item1.id },
      );
      check(plain === '0', `plan title, place and note are stored encrypted (${plain} plain rows)`);
    }

    // Companion: joins the trip's shared expense list by invite, then edits the plan.
    const ledgerRes = await fetch(`${BASE}/api/v1/ledgers`, {
      method: 'POST',
      headers: oh,
      body: JSON.stringify({ tripId: trip.id, currency: 'AZN', displayName: 'Nigar' }),
    });
    const ledgerId = (await ledgerRes.json()).ledger?.id ?? '';
    const invRes = await fetch(`${BASE}/api/v1/ledgers/${ledgerId}/invites`, {
      method: 'POST',
      headers: oh,
      body: JSON.stringify({ ttlDays: 1, maxUses: 1 }),
    });
    const invite = (await invRes.json()).invite ?? {};
    const acc = await fetch(`${BASE}/api/v1/expense-invites/accept`, {
      method: 'POST',
      headers: mh,
      body: JSON.stringify({ token: invite.token, displayName: 'Aysel' }),
    });
    check(acc.status === 201, `the companion joins the trip's expense list (${acc.status})`);
    const mp = await getPlan(mh);
    const mpj = mp.status === 200 ? await mp.json() : {};
    check(
      mpj.access === 'member' && mpj.canEdit === true,
      `the companion can open and edit the plan (${mp.status})`,
    );
    const a3 = await addItem(mh, { title: 'Fabrika', category: 'food', day: 2 });
    check(a3.status === 201, `the companion adds an item (${a3.status})`);
    const p3 = await (await getPlan(oh)).json();
    check(
      p3.days[1].items[0]?.editedBy === 'Dəyişdi: Aysel',
      `the owner sees who edited (${p3.days[1].items[0]?.editedBy})`,
    );
    const det = await (
      await fetch(`${BASE}/api/v1/trips/${trip.id}?locale=az`, { headers: oh })
    ).json();
    check(
      det.plan?.count === 3 && det.plan.text === '3 yer · 4 gün',
      `trip detail carries the plan row (${JSON.stringify(det.plan)})`,
    );

    // Offline pack v3 carries the plan; v2 does not.
    const pack3 = await (
      await fetch(`${BASE}/api/v1/trips/${trip.id}/offline-pack?locale=az&version=3`, {
        headers: oh,
      })
    ).json();
    const pack2 = await (
      await fetch(`${BASE}/api/v1/trips/${trip.id}/offline-pack?locale=az&version=2`, {
        headers: oh,
      })
    ).json();
    check(
      pack3.version === 3 &&
        pack3.plan?.days?.length === 4 &&
        pack3.plan.days[0].items[0]?.title === 'Narikala' &&
        !('plan' in pack2),
      `offline pack v3 has the plan, v2 has none (${pack3.version}, ${pack3.plan?.days?.length})`,
    );

    // Shorter trip: days 3–4 go to Plansız, nothing is deleted.
    const short = await fetch(`${BASE}/api/v1/trips/${trip.id}`, {
      method: 'PATCH',
      headers: oh,
      body: JSON.stringify({
        destinationCode: 'GE',
        originAirport: det.originAirport ?? 'GYD',
        startDate: day(3),
        endDate: day(4),
        travelers: 2,
        style: 'budget',
      }),
    });
    const p4 = await (await getPlan(oh)).json();
    check(
      short.status === 200 &&
        p4.days.length === 2 &&
        p4.unplanned.map((i) => i.title).includes('Səhər yeməyi') &&
        p4.count === 3,
      `a shorter trip moves lost days to Plansız (${short.status}, ${p4.days.length}, ${p4.unplanned.length})`,
    );

    // Web: the plan page at 375 / 1440 and the trip page row; add through the sheet.
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const wp = await ctx.newPage();
    await wp.goto(`${BASE}/az/sign-in?next=%2Faz%2Ftrips`, { waitUntil: 'networkidle' });
    await wp.fill('input[type=email]', oEmail);
    if (await wp.locator('input[name=password]').count())
      await wp.fill('input[name=password]', PASSWORD);
    await wp.locator('form:has(input[type=email]) button[type=submit]').first().click();
    await wp.waitForURL((u) => !u.pathname.includes('sign-in'), { timeout: 15000 }).catch(() => {});
    await wp.goto(`${BASE}/az/trips/${trip.id}`, { waitUntil: 'networkidle' });
    const row = await wp.locator(`a[href="/az/trips/${trip.id}/plan"]`).first().textContent();
    check(
      (row ?? '').includes('Gün-gün plan') && (row ?? '').includes('3 yer'),
      `trip page has the "Gün-gün plan" row (${(row ?? '').trim()})`,
    );
    for (const width of [375, 1440]) {
      await wp.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      const res = await wp.goto(`${BASE}/az/trips/${trip.id}/plan`, { waitUntil: 'networkidle' });
      const info = await wp.evaluate(() => ({
        days: document.querySelectorAll('[data-testid=plan-day]').length,
        items: document.querySelectorAll('[data-testid=plan-item]').length,
        unplanned: !!document.querySelector('[data-testid=plan-unplanned]'),
        scroll: document.documentElement.scrollWidth,
        small: [...document.querySelectorAll('main a, main button')]
          .filter((e) => e.getBoundingClientRect().width > 0)
          .filter((e) => e.getBoundingClientRect().height < 43.5).length,
      }));
      check(
        res?.status() === 200 && info.days === 2 && info.items === 3 && info.unplanned,
        `/az/trips/:id/plan @${width} shows 2 days, 3 items and Plansız (${info.days}, ${info.items})`,
      );
      check(
        info.scroll <= width,
        `/az/trips/:id/plan @${width} no sideways scroll (${info.scroll})`,
      );
      check(
        info.small === 0,
        `/az/trips/:id/plan @${width} every control is ≥ 44 px (${info.small})`,
      );
    }
    await wp.setViewportSize({ width: 375, height: 812 });
    await wp.goto(`${BASE}/az/trips/${trip.id}/plan`, { waitUntil: 'networkidle' });
    await wp.locator('#day-1 [data-testid=plan-add]').click();
    await wp.locator('[data-testid=plan-form] input[name=title]').fill('Rustaveli');
    await wp.locator('[data-testid=plan-form] input[name=startTime]').fill('09:00');
    await wp.locator('[data-testid=plan-form] button[type=submit]').click();
    await wp
      .waitForFunction(
        () => document.querySelectorAll('#day-1 [data-testid=plan-item]').length === 2,
        null,
        { timeout: 15000 },
      )
      .catch(() => {});
    const firstTitle = await wp
      .locator('#day-1 [data-testid=plan-item] p')
      .first()
      .textContent()
      .catch(() => '');
    check(firstTitle === 'Rustaveli', `the web sheet adds an item in time order (${firstTitle})`);
    // Move via the "…" menu → "Başqa günə köçür" → Gün 2.
    await wp
      .locator('#day-1 [data-testid=plan-item]')
      .first()
      .locator('button[aria-haspopup=menu]')
      .click();
    await wp.locator('[role=menuitem]', { hasText: 'Başqa günə köçür' }).first().click();
    await wp.locator('[data-testid=plan-move-list] button', { hasText: 'Gün 2' }).click();
    await wp
      .waitForFunction(
        () => document.querySelectorAll('#day-2 [data-testid=plan-item]').length === 2,
        null,
        { timeout: 15000 },
      )
      .catch(() => {});
    check(
      (await wp.locator('#day-2 [data-testid=plan-item]').count()) === 2,
      'the web move sheet moves an item to another day',
    );
    const outsiderPage = await ctx.newPage();
    await outsiderPage.context().clearCookies();
    const anonPage = await outsiderPage.goto(`${BASE}/az/trips/${trip.id}/plan`);
    check(
      (anonPage?.url() ?? '').includes('/sign-in'),
      `signed-out plan page goes to sign-in (${anonPage?.url()})`,
    );
    await ctx.close();

    for (const h of [mh, oh]) {
      const gone = await fetch(`${BASE}/api/v1/me`, {
        method: 'DELETE',
        headers: h,
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      check(gone.status === 204, `day-plan test account is deleted (${gone.status})`);
    }
    if (hasDb) {
      const left = sql(`SELECT count(*) FROM "TripPlanItem" WHERE "tripId" = :'t'`, { t: trip.id });
      check(left === '0', `account deletion removes the trip plan (${left})`);
    }
  }

  // ---------- Tranzit viza yoxlaması: checker page + API (published test rules for passport ZW,
  // drafts never decide), trip row, Duffel acknowledgement re-check, limit ----------
  {
    const cfg = await (await fetch(`${BASE}/api/v1/config`)).json();
    check(cfg.transitCheckEnabled === true, 'config reports transitCheckEnabled');
    for (const w of [375, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      const res = await page.goto(`${BASE}/az/transit?from=GYD&to=JFK&via=LHR`, {
        waitUntil: 'networkidle',
      });
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
      const via = await page
        .locator('[data-testid="transit-via"] input[type=hidden]')
        .first()
        .inputValue()
        .catch(() => '');
      check(
        res?.status() === 200 && scroll <= w && via === 'LHR',
        `/az/transit answers 200, prefilled LHR, no sideways scroll @${w} (${res?.status()}, ${scroll}px, ${via})`,
      );
    }
    const tc = (body, locale = 'az') =>
      fetch(`${BASE}/api/v1/transit-check?locale=${locale}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const q = (via, extra = {}) => ({
      passport: 'ZW',
      from: 'GYD',
      to: 'JFK',
      via: [{ airport: via, layover: 'lt6', leaves: false }],
      heldVisas: [],
      heldResidence: [],
      travelDate: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10),
      ...extra,
    });
    // Every unknown first: with no published rule nothing is green.
    const before = await (await tc(q('IST'))).json();
    check(
      before.verdict === 'unknown' && before.verdictText === 'Məlumat yoxdur, rəsmi saytı yoxlayın',
      `no published rule → "Məlumat yoxdur, rəsmi saytı yoxlayın" (${before.verdict})`,
    );
    const bad = await tc({ passport: 'ZW', from: 'XXX', to: 'JFK', via: [] });
    const badBody = await bad.json().catch(() => ({}));
    check(
      bad.status === 400 && badBody.errors?.from === 'from',
      `bad checker input answers 400 with field codes (${bad.status})`,
    );
    let trEmail = '';
    let trTok = '';
    if (hasDb) {
      const mkRule = (country, type, by) =>
        sql(
          `INSERT INTO "TransitRule" (id, "passportCountryCode", "placeKind", "countryCode", scenario, type, "sourceUrl", "lastVerifiedAt", "verifiedBy", "updatedAt")
           VALUES ('smoke-transit-' || :'c', 'ZW', 'country', :'c', 'airside', :'t'::"TransitRuleType", 'https://www.gov.uk/transit-visa', now(), :'by', now())`,
          { c: country, t: type, by },
        );
      sql(`DELETE FROM "TransitRule" WHERE "passportCountryCode" = 'ZW'`);
      mkRule('GB', 'airside_visa_required', 'smoke-test');
      mkRule('TR', 'airside_ok', 'smoke-test');
      mkRule('QA', 'airside_ok', 'draft:smoke');
      sql(
        `INSERT INTO "TransitRule" (id, "passportCountryCode", "placeKind", "areaCode", scenario, type, "sourceUrl", "lastVerifiedAt", "verifiedBy", "updatedAt")
         VALUES ('smoke-transit-schengen', 'ZW', 'area', 'SCHENGEN', 'airside', 'airside_visa_required', 'https://home-affairs.ec.europa.eu/document/download/7337515c-60a1-4510-b639-80de714f543e_en', now(), 'smoke-test', now())`,
      );
      try {
        // Rules are cached for 10 minutes per passport in Redis; ZW had no cache entry beyond the
        // "before" call above, so clear it.
        execFileSync('redis-cli', ['DEL', 'travelapp:transit:rules:ZW'], { encoding: 'utf8' });
      } catch {
        console.log('note: redis-cli not available; transit rule cache not cleared');
      }
      const need = await (await tc(q('LHR'))).json();
      check(
        need.verdict === 'visa_required' &&
          need.needsAck === true &&
          need.rows?.[0]?.sourceUrl === 'https://www.gov.uk/transit-visa',
        `published "airside visa required" at LHR → visa needed with its source (${need.verdict})`,
      );
      const ok = await (await tc(q('IST'), 'en')).json();
      check(ok.verdict === 'ok', `published "airside ok" at IST → ok (${ok.verdict})`);
      const draft = await (await tc(q('DOH'))).json();
      check(draft.verdict === 'unknown', `a hidden draft at DOH stays unknown (${draft.verdict})`);
      const leaves = await (
        await tc(q('IST', { via: [{ airport: 'IST', layover: 'lt6', leaves: true }] }))
      ).json();
      check(
        leaves.verdict === 'unknown',
        `leaving the airport needs a landside rule: unknown (${leaves.verdict})`,
      );
      // Checker page renders the results (signed out, nothing stored).
      try {
        await page.setViewportSize({ width: 375, height: 900 });
        await page.goto(`${BASE}/az/transit?passport=ZW&from=GYD&to=JFK&via=LHR`, {
          waitUntil: 'networkidle',
        });
        await page
          .locator('[data-testid="held-none"]')
          .click()
          .catch(() => undefined);
        await page.locator('[data-testid="transit-submit"]').click();
        await page
          .locator('[data-testid="transit-row"]')
          .first()
          .waitFor({ timeout: 10_000 })
          .catch(() => undefined);
        const rowVerdict = await page
          .locator('[data-testid="transit-row"]')
          .first()
          .getAttribute('data-verdict')
          .catch(() => null);
        check(
          rowVerdict === 'visa_required',
          `checker page shows the LHR row as visa needed (${rowVerdict})`,
        );
      } catch (e) {
        check(false, `checker page flow: ${e.message.split('\n')[0]}`);
      }

      // Signed-in traveller with a ZW passport: trip row + Duffel acknowledgement.
      trEmail = `transit-smoke-${Date.now()}@travelapp.test`;
      trTok = (await devLogin(trEmail)).token;
      // The account row (with an AZ passport) is made on first use; then switch it to ZW.
      await fetch(`${BASE}/api/v1/me`, { headers: { authorization: `Bearer ${trTok}` } });
      sql(
        `UPDATE "Passport" SET "countryCode" = 'ZW' WHERE "userId" = (SELECT id FROM "User" WHERE email = :'e')`,
        { e: trEmail },
      );
      sql(
        `INSERT INTO "Passport" (id, "userId", "countryCode", "isPrimary") SELECT 'smoke-transit-pp', id, 'ZW', true FROM "User" u WHERE email = :'e' AND NOT EXISTS (SELECT 1 FROM "Passport" p WHERE p."userId" = u.id)`,
        { e: trEmail },
      );
      const th = { authorization: `Bearer ${trTok}`, 'content-type': 'application/json' };
      const day = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
      const tripRes = await fetch(`${BASE}/api/v1/trips`, {
        method: 'POST',
        headers: th,
        body: JSON.stringify({ destinationCode: 'US', startDate: day(40), endDate: day(45) }),
      });
      const trTrip = tripRes.status === 201 ? await tripRes.json() : {};
      sql(
        `UPDATE "Trip" SET "transitAirports" = '{LHR}', "arrivalAirport" = 'JFK' WHERE id = :'id'`,
        {
          id: trTrip.id ?? '',
        },
      );
      const tt = await (
        await fetch(`${BASE}/api/v1/trips/${trTrip.id}/transit?locale=az`, { headers: th })
      ).json();
      check(
        tt.hasConnections === true && tt.held === null && tt.rows?.[0]?.airport === 'LHR',
        `trip transit API lists the LHR connection, held visas not asked yet (${tt.verdict})`,
      );
      const held = await fetch(`${BASE}/api/v1/trips/${trTrip.id}`, {
        method: 'PATCH',
        headers: th,
        body: JSON.stringify({ transitHeldVisas: { visas: [], residence: [], none: true } }),
      });
      const stored = sql(`SELECT "transitHeldVisas" FROM "Trip" WHERE id = :'id'`, {
        id: trTrip.id ?? '',
      });
      check(
        held.status === 200 && stored.length > 20 && !stored.includes('none'),
        `held visas saved encrypted on the trip (${held.status})`,
      );
      const dPage = await browser.newContext({ viewport: { width: 375, height: 900 } });
      try {
        await dPage.addCookies([{ name: 'dev_session', value: trTok, url: BASE }]);
        const bp = await dPage.newPage();
        await bp.goto(`${BASE}/az/trips/${trTrip.id}`, { waitUntil: 'networkidle' });
        check(
          (await bp.locator('#transit').count()) === 1,
          'trip page has the Tranzit row in Hazırlıq',
        );
        await bp.goto(
          `${BASE}/az/book?origin=GYD&destination=JFK&depart=${day(40)}&return=${day(45)}&adults=1`,
          { waitUntil: 'networkidle' },
        );
        const hrefs = await bp.$$eval('a[href*="/book/"]', (as) =>
          as.map((a) => a.getAttribute('href')),
        );
        let ackFound = false;
        for (const h of hrefs.slice(0, 6)) {
          await bp.goto(`${BASE}${h}`, { waitUntil: 'networkidle' });
          if (await bp.locator('[data-testid="transit-ack"]').count()) {
            ackFound = true;
            break;
          }
        }
        check(
          ackFound,
          'a Duffel offer via FRA (Schengen ATV rule) shows the transit acknowledgement box',
        );
        if (ackFound) {
          await bp.selectOption('select[name="p0.title"]', 'mr').catch(() => undefined);
          await bp.selectOption('select[name="p0.gender"]', { index: 1 }).catch(() => undefined);
          await bp.fill('input[name="p0.givenName"]', 'Test');
          await bp.fill('input[name="p0.familyName"]', 'Transit');
          await bp.fill('input[name="p0.bornOn"]', '1990-01-01');
          await bp.fill('input[name="email"]', trEmail);
          await bp.fill('input[name="phone"]', '+994501234567');
          await bp.check('input[name="consent"]');
          // Remove the browser's required check so the server-side re-check is what answers.
          await bp.evaluate(() =>
            document.querySelector('input[name="transitAck"]')?.removeAttribute('required'),
          );
          await bp.getByRole('button', { name: /Bronu təsdiqlə/ }).click();
          await bp
            .locator('#transit-ack-error')
            .waitFor({ timeout: 10_000 })
            .catch(() => undefined);
          check(
            (await bp.locator('#transit-ack-error').count()) === 1,
            'server refuses payment without the transit tick (transit_ack_required)',
          );
          check(
            sql(
              `SELECT count(*) FROM "Booking" WHERE "userId" = (SELECT id FROM "User" WHERE email = :'e')`,
              {
                e: trEmail,
              },
            ) === '0',
            'no booking is created without the tick',
          );
        }
      } catch (e) {
        check(false, `trip / booking transit flow: ${e.message.split('\n')[0]}`);
      }
      await dPage.close();
    }
    // The app-wide API limit (120 / min per IP) is shared with everything above: start the
    // deletion and the guest-limit check in a fresh minute so only the checker's limit answers 429.
    await new Promise((res) => setTimeout(res, 61_000 - (Date.now() % 60_000)));
    if (hasDb) sql(`DELETE FROM "TransitRule" WHERE "passportCountryCode" = 'ZW'`);
    if (trTok) {
      const gone = await fetch(`${BASE}/api/v1/me`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${trTok}` },
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      check(gone.status === 204, `transit test account is deleted (${gone.status})`);
    }
    // Guest limit: 30 checks per 10 minutes per IP → 429 (last, so earlier checks are not hit).
    let limited = 0;
    for (let i = 0; i < 32 && !limited; i++) {
      const r = await tc(q('IST'));
      if (r.status === 429) limited = i;
    }
    check(limited > 0, `guest checker is rate limited (429 after ${limited} calls)`);
  }

  // ---------- Admin panel on phones: every admin page fits 375 / 768 / 1440 px ----------
  if (hasDb) {
    const first = (q) => {
      try {
        return sql(q).split('\n')[0] ?? '';
      } catch {
        return '';
      }
    };
    const detail = (base, q) => {
      const id = first(q);
      return id ? [`${base}/${encodeURIComponent(id)}`] : [];
    };
    const adminPages = [
      '',
      '/visa-rules',
      '/visa-rules/new',
      ...detail('/visa-rules', 'SELECT id FROM "VisaRule" LIMIT 1'),
      '/visa-review',
      '/guides',
      '/guides/new',
      ...detail('/guides', 'SELECT "countryCode" FROM "CountryGuide" LIMIT 1'),
      '/checklists',
      '/checklists/new',
      ...detail('/checklists', 'SELECT id FROM "VisaChecklist" LIMIT 1'),
      '/visa-guides',
      ...detail('/visa-guides', 'SELECT id FROM "VisaGuide" LIMIT 1'),
      '/visa-forms',
      ...detail('/visa-forms', 'SELECT id FROM "VisaFormGuide" LIMIT 1'),
      '/airports',
      '/airports/new',
      ...detail('/airports', `SELECT code FROM "Airport" ORDER BY code = 'GYD' DESC LIMIT 1`),
      '/guide-sources',
      '/insurance',
      '/insurance/new',
      ...detail('/insurance', 'SELECT "destinationCode" FROM "InsuranceRequirement" LIMIT 1'),
      '/passport-rules',
      '/passport-rules/new',
      '/transit-rules',
      '/transit-rules?tab=gaps',
      '/transit-rules/new',
      ...detail(
        '/transit-rules',
        `SELECT id FROM "TransitRule" ORDER BY "passportCountryCode" = 'AZ' DESC LIMIT 1`,
      ),
      ...detail('/passport-rules', 'SELECT id FROM "PassportValidityRule" LIMIT 1'),
      '/holidays',
      '/holidays/new',
      ...detail('/holidays', 'SELECT id FROM "HolidayPeriod" LIMIT 1'),
      '/claims',
      ...detail('/claims', 'SELECT id FROM "Claim" LIMIT 1'),
      '/airlines',
      '/airlines/new',
      ...detail('/airlines', 'SELECT carrier FROM "AirlineContact" LIMIT 1'),
      '/reports',
      ...detail('/reports', 'SELECT id FROM "MemberReport" LIMIT 1'),
      '/discount-codes',
      '/tips',
    ];
    sql(`UPDATE "User" SET role = 'ADMIN' WHERE email = :'e'`, { e: EMAIL });
    try {
      for (const w of [375, 768, 1440]) {
        await page.setViewportSize({ width: w, height: 900 });
        const wide = [];
        for (const p of adminPages) {
          const res = await page.goto(`${BASE}/az/admin${p}`, { waitUntil: 'networkidle' });
          const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
          if (res?.status() !== 200 || scroll > w)
            wide.push(`${p || '/'} ${res?.status()} ${scroll}px`);
        }
        check(
          wide.length === 0,
          `all ${adminPages.length} admin pages answer 200 with no sideways scroll @${w}${wide.length ? `: ${wide.join(', ')}` : ''}`,
        );
      }
      // Phone nav: one "Bölmələr" button opens the section list, marks the current page and
      // closes again after navigating.
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`${BASE}/az/admin/visa-rules`, { waitUntil: 'networkidle' });
      const toggle = page.locator('aside button[aria-expanded]');
      const navLinks = page.locator('aside nav a');
      check(
        (await toggle.count()) === 1 &&
          (await toggle.getAttribute('aria-expanded')) === 'false' &&
          !(await navLinks.first().isVisible()),
        'admin phone nav starts closed behind one Bölmələr button',
      );
      const toggleBox = await toggle.boundingBox();
      check(
        (toggleBox?.height ?? 0) >= 44,
        `the Bölmələr button is 44 px tall (${toggleBox?.height})`,
      );
      await toggle.click();
      const opened = await page.evaluate(() => {
        const links = [...document.querySelectorAll('aside nav a')];
        return {
          expanded: document
            .querySelector('aside button[aria-expanded]')
            ?.getAttribute('aria-expanded'),
          visible: links.filter((a) => a.getBoundingClientRect().height > 0).length,
          small: links.filter((a) => a.getBoundingClientRect().height < 44).length,
          current: document.querySelector('aside nav a[aria-current=page]')?.getAttribute('href'),
          scroll: document.documentElement.scrollWidth,
        };
      });
      check(
        opened.expanded === 'true' && opened.visible >= 17 && opened.small === 0,
        `the open admin menu lists every section at 44 px (${opened.visible}, ${opened.small} small)`,
      );
      check(
        opened.current === '/az/admin/visa-rules',
        `the menu marks the current section (${opened.current})`,
      );
      check(opened.scroll <= 375, `the open admin menu fits the phone (${opened.scroll}px)`);
      await page.locator('aside nav a[href="/az/admin/reports"]').click();
      await page.waitForURL(/\/admin\/reports/);
      check(
        (await toggle.getAttribute('aria-expanded')) === 'false',
        'the admin menu closes after navigating',
      );
      // Phone touch targets: buttons, button-like links and fields are at least 44 px tall.
      const small = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            'main a, main button, main select, main input:not([type=hidden])',
          ),
        ]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            const inline = getComputedStyle(e).display === 'inline';
            return (
              r.height > 0 &&
              r.height < 44 &&
              !inline &&
              e.type !== 'checkbox' &&
              e.type !== 'radio'
            );
          })
          .map((e) => (e.textContent ?? '').trim().slice(0, 20)),
      );
      check(
        small.length === 0,
        `admin reports controls are 44 px on a phone (${small.join(', ')})`,
      );
      // Visa rules: stacked cards with 44 px row actions on a phone.
      await page.goto(`${BASE}/az/admin/visa-rules`, { waitUntil: 'networkidle' });
      const card = await page.evaluate(() => {
        const row = document.querySelector('main tbody tr');
        const acts = [...(row?.querySelectorAll('a, button') ?? [])];
        return {
          rowWidth: Math.round(row?.getBoundingClientRect().width ?? 0),
          actions: acts.length,
          actionsFit: acts.every((a) => {
            const r = a.getBoundingClientRect();
            return r.height >= 44 && r.right <= window.innerWidth;
          }),
        };
      });
      check(
        card.rowWidth > 0 && card.rowWidth <= 375 && card.actions >= 4 && card.actionsFit,
        `visa rules show as cards with 44 px actions on a phone (${JSON.stringify(card)})`,
      );
    } catch (e) {
      check(false, `admin mobile checks: ${e.message}`);
    } finally {
      sql(`UPDATE "User" SET role = 'USER' WHERE email = :'e'`, { e: EMAIL });
    }
  } else console.log('skip admin mobile checks (no database access)');

  // Account deletion removes the throwaway account.
  await page.goto(`${BASE}/az/profile`, { waitUntil: 'networkidle' });
  const confirm = page.locator('input[name=confirm]');
  if (await confirm.count()) {
    // "Hesabı sil" is a closed destructive row at the end of the profile: open it first.
    await page.locator('#delete-account summary').click();
    await confirm.fill('DELETE');
    await submit(page, page.locator('form:has(input[name=confirm]) button[type=submit]'));
    const gone = await fetch(`${BASE}/api/v1/me`, { headers: auth });
    check(gone.status === 401, `deleted account is signed out (got ${gone.status})`);
    if (hasDb && exportUserId) {
      const left = sql(
        `SELECT (SELECT count(*) FROM "Trip" WHERE "userId" = :'u' OR id = ANY(string_to_array(:'ids', ',')))
              + (SELECT count(*) FROM "PriceAlert" WHERE "tripId" = ANY(string_to_array(:'ids', ',')))
              + (SELECT count(*) FROM "TripReminderLog" WHERE "tripId" = ANY(string_to_array(:'ids', ',')))`,
        { u: exportUserId, ids: tripIds.join(',') || 'none' },
      );
      check(left === '0', `account deletion removes trips, price watches and logs (${left} left)`);
      check(
        sql(
          `SELECT count(*) FROM "Passport" p LEFT JOIN "PassportReminderLog" l ON l."passportId" = p.id WHERE p."userId" = :'u'`,
          { u: exportUserId },
        ) === '0',
        'account deletion removes the passport row with its expiry date',
      );
      if (globalThis.__smokeLedgerId)
        check(
          sql(`SELECT count(*) FROM "ExpenseLedger" WHERE id = :'l'`, {
            l: globalThis.__smokeLedgerId,
          }) === '0',
          "deleting the owner's account removes their expense ledger",
        );
      check(
        sql(
          `SELECT (SELECT count(*) FROM "HolidayReminderPref" WHERE "userId" = :'u') + (SELECT count(*) FROM "HolidayReminderLog" WHERE "userId" = :'u')`,
          { u: exportUserId },
        ) === '0',
        'account deletion removes the holiday reminder setting and log',
      );
      check(
        sql(`SELECT count(*) FROM "AdvisorQuestion" WHERE "userId" = :'u'`, { u: exportUserId }) ===
          '0',
        'account deletion removes the "Ən ucuz vaxt" usage rows',
      );
      check(
        sql(
          `SELECT (SELECT count(*) FROM "VisitedCountry" WHERE "userId" = :'u') + (SELECT count(*) FROM "TravelMapSettings" WHERE "userId" = :'u')`,
          { u: exportUserId },
        ) === '0',
        'account deletion removes the travel map (countries and settings)',
      );
      if (globalThis.__smokeHolidayIds?.length)
        sql(`DELETE FROM "HolidayPeriod" WHERE "nameEn" LIKE 'Smoke holiday%'`);
    } else console.log('skip deletion database check (no database access)');
    await new Promise((r) => setTimeout(r, 20));
    const again = await devLogin(EMAIL);
    const fresh = await fetch(`${BASE}/api/v1/me`, {
      headers: { authorization: `Bearer ${again.token}` },
    });
    const freshMe = await fresh.json();
    check(
      fresh.status === 200 && !JSON.stringify(freshMe).includes('EUR'),
      'signing in again gives a fresh account',
    );
    const removed = await fetch(`${BASE}/api/v1/me`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${again.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    check(removed.status === 204, `API deletes the second account (got ${removed.status})`);
  } else check(false, 'profile has the account deletion form');
  await ctx.close();
} finally {
  await browser.close();
}

console.log(`\n${checks - failures.length}/${checks} checks passed`);
if (failures.length) {
  console.log('Failed:\n- ' + failures.join('\n- '));
  process.exit(1);
}
