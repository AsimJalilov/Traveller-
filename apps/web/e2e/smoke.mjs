// Smoke test of the running web app: every main page on phone and desktop, plus the main
// signed-in flows with a throwaway account that is deleted at the end.
//
//   BASE_URL=http://localhost:3000 DEV_AUTH_PASSWORD=... node apps/web/e2e/smoke.mjs
//
// Needs the app running in dev sign-in mode (AUTH_PROVIDER=dev) and the `playwright`
// package with a Chromium browser. Exits 1 if any check fails.
/* global process, console, URL */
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
];
const PRIVATE = [
  '/az/buddy',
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

/** Click a submit button and wait for the form's POST to finish. */
async function submit(page, button) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 15000 }),
    button.click(),
  ]);
  await page.waitForLoadState('networkidle');
}

const browser = await chromium.launch();
try {
  for (const width of [375, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 812 : 900 } });
    const page = await ctx.newPage();
    for (const path of PUBLIC) await visit(page, path, width);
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
    await calc
      .locator('text=/₼/')
      .first()
      .waitFor({ timeout: 15000 })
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

  // Profile: change currency and home airport, then read it back.
  await page.goto(`${BASE}/az/profile`, { waitUntil: 'networkidle' });
  await page.fill('input[name=homeAirport]', 'GYD');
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

  // Save from a weekend card (UI) → the trip page; switches off; /go buttons.
  await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
  const saveBtn = page
    .locator('[role=tabpanel]:not([hidden]) button', { hasText: 'Səfərlərimə əlavə et' })
    .first();
  if (await saveBtn.count()) {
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
      raw: [...document.querySelectorAll('main a[href^="http"]')].filter(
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
    await page.goto(`${BASE}/az/trips`, { waitUntil: 'networkidle' });
    check(
      (await page.locator(`a[href="/az/trips/${savedId}"]`).count()) === 1,
      'the saved weekend trip appears in /az/trips',
    );
    // Saving the same card again links to the saved trip instead of a second copy.
    await page.goto(`${BASE}/az`, { waitUntil: 'networkidle' });
    check(
      (await page
        .locator(`[role=tabpanel]:not([hidden]) a[href="/az/trips/${savedId}"]`)
        .count()) === 1,
      'the saved weekend card shows "Saved" with a link to the trip',
    );
  } else check(false, 'weekend cards have a "Səfərlərimə əlavə et" button');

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
  await otherCtx.close();
  const otherGone = await fetch(`${BASE}/api/v1/me`, {
    method: 'DELETE',
    headers: { ...otherAuth, 'content-type': 'application/json' },
    body: JSON.stringify({ confirm: 'DELETE' }),
  });
  check(otherGone.status === 204, `second test account is deleted (${otherGone.status})`);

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
  const exportUserId = data.profile?.id ?? '';

  // Price alert: create one from the form.
  await page.goto(`${BASE}/az/alerts`, { waitUntil: 'networkidle' });
  const before = await page.locator('a[href*="/az/alerts/"]').count();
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

  // Account deletion removes the throwaway account.
  await page.goto(`${BASE}/az/profile`, { waitUntil: 'networkidle' });
  const confirm = page.locator('input[name=confirm]');
  if (await confirm.count()) {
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
    } else console.log('skip deletion database check (no database access)');
    await new Promise((r) => setTimeout(r, 20));
    const again = await (
      await fetch(`${BASE}/api/v1/auth/dev`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
      })
    ).json();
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
