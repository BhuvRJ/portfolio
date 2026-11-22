#!/usr/bin/env node
// Checks the "midas" nav shine in a real browser:
//   1. a fresh visit turns the shine on,
//   2. a page opened more than 30 seconds into the visit does not shine,
//   3. a page opened just before the 30 seconds are up shines, then stops.
// Needs Playwright, which this repo does not install. Point NODE_PATH at any
// node_modules that has it, and BROWSER_PATH at a Chromium-based browser:
//   NODE_PATH=~/Desktop/chrome-extension-testing-mcp/node_modules \
//   BROWSER_PATH="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" \
//   node scripts/check-midas-shine.js

const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const PAGE_URL = 'file://' + path.join(ROOT, 'about.html');
const FIRST_VISIT_KEY = 'portfolio-first-visit-at';
const SHINE_CLASS = 'midas-shine-on';
const MIDAS_LINK = '.sidebar nav a.nav-midas';

const failures = [];

function recordFailure(message) {
  failures.push(message);
}

// Opens the page as if the visit had started `visitAgeMs` ago. null means a fresh visit.
async function openPageWithVisitAge(browser, visitAgeMs) {
  const context = await browser.newContext();
  const page = await context.newPage();
  if (visitAgeMs !== null) {
    await page.addInitScript(function seedFirstVisit(seed) {
      const startedAt = Date.now() - seed.ageMs;
      sessionStorage.setItem(seed.key, String(startedAt));
    }, { key: FIRST_VISIT_KEY, ageMs: visitAgeMs });
  }
  await page.goto(PAGE_URL);
  return page;
}

async function isShining(page) {
  const midasLink = page.locator(MIDAS_LINK);
  const className = await midasLink.getAttribute('class');
  return className.split(' ').includes(SHINE_CLASS);
}

async function checkFreshVisitShines(browser) {
  const page = await openPageWithVisitAge(browser, null);
  if (!(await isShining(page))) {
    recordFailure('fresh visit: shine class is missing');
  }
  const animationName = await page.locator(MIDAS_LINK).evaluate(function readAnimationName(link) {
    return getComputedStyle(link).animationName;
  });
  if (animationName !== 'midas-shine') {
    recordFailure('fresh visit: animation is "' + animationName + '", expected "midas-shine"');
  }
  await page.context().close();
}

async function checkLateVisitDoesNotShine(browser) {
  const page = await openPageWithVisitAge(browser, 31000);
  if (await isShining(page)) {
    recordFailure('31 seconds into the visit: shine should be off but is on');
  }
  await page.context().close();
}

async function checkShineStopsAtThirtySeconds(browser) {
  const page = await openPageWithVisitAge(browser, 28500);
  if (!(await isShining(page))) {
    recordFailure('28.5 seconds into the visit: shine should still be on');
  }
  // 1.5 seconds remain, then the running sweep (2.6 seconds at most) finishes.
  await page.waitForTimeout(5000);
  if (await isShining(page)) {
    recordFailure('shine did not stop after the 30 seconds were up');
  }
  await page.context().close();
}

async function runChecks() {
  const launchOptions = {};
  if (process.env.BROWSER_PATH) {
    launchOptions.executablePath = process.env.BROWSER_PATH;
  }
  const browser = await chromium.launch(launchOptions);
  await checkFreshVisitShines(browser);
  await checkLateVisitDoesNotShine(browser);
  await checkShineStopsAtThirtySeconds(browser);
  await browser.close();

  if (failures.length > 0) {
    for (const failure of failures) {
      console.error('FAIL: ' + failure);
    }
    process.exit(1);
  }
  console.log('OK: shine starts on a fresh visit, is off after 30 seconds, and stops on time');
}

runChecks();
