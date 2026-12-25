// Smoke test of the running web app: every main page on phone and desktop, plus the main
// signed-in flows with a throwaway account that is deleted at the end.
//
//   BASE_URL=http://localhost:3000 DEV_AUTH_PASSWORD=... node apps/web/e2e/smoke.mjs
//
// Needs the app running in dev sign-in mode (AUTH_PROVIDER=dev) and the `playwright`
// package with a Chromium browser. Exits 1 if any check fails.
/* global process, console, URL */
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
    const miss = await page.goto(`${BASE}/az/no-such-page`);
    check(miss?.status() === 404, `unknown page answers 404 @${width}`);
    await ctx.close();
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

  // Profile: change currency and home airport, then read it back.
  await page.goto(`${BASE}/az/profile`, { waitUntil: 'networkidle' });
  await page.fill('input[name=homeAirport]', 'GYD');
  await page.selectOption('select[name=currency]', 'EUR');
  await submit(page, page.locator('form:has(input[name=homeAirport]) button[type=submit]'));
  await page.reload({ waitUntil: 'networkidle' });
  check((await page.inputValue('select[name=currency]')) === 'EUR', 'profile saves the currency');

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

  // Mobile API with the same account.
  const token = await (
    await fetch(`${BASE}/api/v1/auth/dev`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    })
  ).json();
  const auth = { authorization: `Bearer ${token.token}` };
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
    await fetch(`${BASE}/api/v1/me`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${again.token}` },
    });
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
