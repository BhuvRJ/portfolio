#!/usr/bin/env node
// Checks the video at the top of midas.html in a real browser, under both autoplay rules:
//   1. where the browser allows sound on arrival, it plays with sound,
//   2. where the browser blocks sound, it plays muted, shows the hint, and the first
//      click on the page turns the sound on and hides the hint.
// Also checks the video sits above the TestFlight link.
// Needs Playwright and a browser that can play H.264 (Chrome or Brave, not bare Chromium):
//   NODE_PATH=~/Desktop/chrome-extension-testing-mcp/node_modules \
//   BROWSER_PATH="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" \
//   node scripts/check-midas-video.js

const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const CONTENT_TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mp4': 'video/mp4', '.jpg': 'image/jpeg' };

const SUBTITLED_VIDEO_WIDTH = 720;

const failures = [];

function recordFailure(message) {
  failures.push(message);
}

// A tiny static server. Autoplay rules differ on file:// pages, so the check uses http.
function serveFile(request, response) {
  const requestPath = decodeURIComponent(request.url.split('?')[0]);
  const filePath = path.join(ROOT, requestPath);
  if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    response.writeHead(404);
    response.end();
    return;
  }
  const contentType = CONTENT_TYPES[path.extname(filePath)] || 'application/octet-stream';
  response.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(response);
}

function startServer() {
  return new Promise(function waitForListening(resolve) {
    const server = http.createServer(serveFile);
    server.listen(0, '127.0.0.1', function onListening() {
      resolve(server);
    });
  });
}

function readVideoState(page) {
  return page.evaluate(function collectState() {
    const heroVideo = document.getElementById('midas-hero-video');
    const soundHint = document.getElementById('midas-sound-hint');
    return {
      paused: heroVideo.paused,
      muted: heroVideo.muted,
      currentTime: heroVideo.currentTime,
      videoWidth: heroVideo.videoWidth,
      hintHidden: soundHint.hidden
    };
  });
}

async function openMidasPage(autoplayPolicy, pageUrl) {
  const launchOptions = { args: ['--autoplay-policy=' + autoplayPolicy] };
  if (process.env.BROWSER_PATH) {
    launchOptions.executablePath = process.env.BROWSER_PATH;
  }
  const browser = await chromium.launch(launchOptions);
  const page = await browser.newPage();
  await page.goto(pageUrl);
  // Give the video time to load and advance.
  await page.waitForTimeout(2500);
  return { browser: browser, page: page };
}

async function checkPlaysWithSoundWhenAllowed(pageUrl) {
  const session = await openMidasPage('no-user-gesture-required', pageUrl);
  const state = await readVideoState(session.page);
  if (state.paused || state.currentTime === 0) {
    recordFailure('sound allowed: video is not playing');
  }
  if (state.muted) {
    recordFailure('sound allowed: video is muted');
  }
  // The subtitled cut is 720 wide. The older cut without subtitles was 540 wide.
  if (state.videoWidth !== SUBTITLED_VIDEO_WIDTH) {
    recordFailure('video is ' + state.videoWidth + ' wide, expected the subtitled cut at ' + SUBTITLED_VIDEO_WIDTH);
  }
  if (!state.hintHidden) {
    recordFailure('sound allowed: the sound hint is showing');
  }
  await session.browser.close();
}

async function checkFallsBackToMutedThenUnmutes(pageUrl) {
  const session = await openMidasPage('document-user-activation-required', pageUrl);
  const beforeClick = await readVideoState(session.page);
  if (beforeClick.paused || beforeClick.currentTime === 0) {
    recordFailure('sound blocked: video is not playing muted');
  }
  if (!beforeClick.muted) {
    recordFailure('sound blocked: video should be muted before any interaction');
  }
  if (beforeClick.hintHidden) {
    recordFailure('sound blocked: the sound hint is not showing');
  }

  await session.page.locator('.midas-title').click();
  const afterClick = await readVideoState(session.page);
  if (afterClick.muted) {
    recordFailure('sound blocked: video is still muted after a click on the page');
  }
  if (afterClick.paused) {
    recordFailure('sound blocked: video stopped when the sound was turned on');
  }
  if (!afterClick.hintHidden) {
    recordFailure('sound blocked: the sound hint is still showing after a click');
  }
  await session.browser.close();
}

function checkVideoIsAboveTestFlightLink() {
  const html = fs.readFileSync(path.join(ROOT, 'midas.html'), 'utf8');
  const videoPosition = html.indexOf('id="midas-hero-video"');
  const linkPosition = html.indexOf('Get Midas on TestFlight');
  const updatesPosition = html.indexOf('class="midas-updates"');
  if (videoPosition === -1 || linkPosition === -1) {
    recordFailure('midas.html is missing the hero video or the TestFlight link');
    return;
  }
  if (!(videoPosition < linkPosition && linkPosition < updatesPosition)) {
    recordFailure('order should be: hero video, TestFlight link, updates');
  }
}

async function runChecks() {
  const server = await startServer();
  const pageUrl = 'http://127.0.0.1:' + server.address().port + '/midas.html';
  checkVideoIsAboveTestFlightLink();
  await checkPlaysWithSoundWhenAllowed(pageUrl);
  await checkFallsBackToMutedThenUnmutes(pageUrl);
  server.close();

  if (failures.length > 0) {
    for (const failure of failures) {
      console.error('FAIL: ' + failure);
    }
    process.exit(1);
  }
  console.log('OK: video is above the TestFlight link, plays with sound when allowed, and falls back to muted until the first click');
}

runChecks();
