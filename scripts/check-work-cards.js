#!/usr/bin/env node
// Checks the short page (work/index.html): every card in "Selected work" must have
// an entry in the projects-data JSON blob, because clicking a card with no entry
// throws in the detail panel. Also checks that the Midas card is present and that
// both resume copies are the same file.
// Run: node scripts/check-work-cards.js

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WORK_PAGE = path.join(ROOT, 'work', 'index.html');
const RESUME_NAME = 'Bhuvan_Rajanahally_Jayakumar_Resume.pdf';

const failures = [];

function recordFailure(message) {
  failures.push(message);
}

function readProjectsData(html) {
  const blobPattern = /<script type="application\/json" id="projects-data">([\s\S]*?)<\/script>/;
  const blobMatch = html.match(blobPattern);
  if (!blobMatch) {
    recordFailure('projects-data blob not found');
    return {};
  }
  return JSON.parse(blobMatch[1]);
}

function readCardIds(html) {
  const cardPattern = /<div class="card[^"]*" data-project="([^"]+)"/g;
  const cardIds = [];
  let cardMatch = cardPattern.exec(html);
  while (cardMatch) {
    cardIds.push(cardMatch[1]);
    cardMatch = cardPattern.exec(html);
  }
  return cardIds;
}

function checkCardsHaveData(cardIds, projectsData) {
  for (const cardId of cardIds) {
    const entry = projectsData[cardId];
    if (!entry) {
      recordFailure('card "' + cardId + '" has no projects-data entry');
      continue;
    }
    const hasRequiredFields = entry.name && entry.tagline && entry.description && Array.isArray(entry.links);
    if (!hasRequiredFields) {
      recordFailure('projects-data entry "' + cardId + '" is missing name, tagline, description or links');
    }
  }
}

function checkMidasCard(cardIds, projectsData) {
  if (cardIds[0] !== 'midas') {
    recordFailure('Midas is not the first card in Selected work');
  }
  const midasEntry = projectsData.midas;
  if (!midasEntry) {
    return;
  }
  const linkUrls = midasEntry.links.map(function readUrl(link) {
    return link.url;
  });
  if (!linkUrls.includes('https://bhuvanrj.me/portfolio/midas/')) {
    recordFailure('Midas entry does not link to the landing page');
  }
}

function checkResumeCopiesMatch() {
  const longSiteResume = fs.readFileSync(path.join(ROOT, 'assets', RESUME_NAME));
  const shortPageResume = fs.readFileSync(path.join(ROOT, 'work', 'assets', RESUME_NAME));
  if (!longSiteResume.equals(shortPageResume)) {
    recordFailure('assets/ and work/assets/ hold different resume files');
  }
}

function checkNoEmDashes(html) {
  // Site rule: no em dashes anywhere in the copy.
  if (html.includes('—') || html.includes('&mdash;')) {
    recordFailure('work/index.html contains an em dash');
  }
}

const workHtml = fs.readFileSync(WORK_PAGE, 'utf8');
const projectsData = readProjectsData(workHtml);
const cardIds = readCardIds(workHtml);

if (cardIds.length === 0) {
  recordFailure('no cards found in work/index.html');
}
checkCardsHaveData(cardIds, projectsData);
checkMidasCard(cardIds, projectsData);
checkResumeCopiesMatch();
checkNoEmDashes(workHtml);

if (failures.length > 0) {
  for (const failure of failures) {
    console.error('FAIL: ' + failure);
  }
  process.exit(1);
}
console.log('OK: ' + cardIds.length + ' cards, all with data; Midas first; resume copies match');
