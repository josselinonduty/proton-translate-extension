// Selection → bubble in Firefox: content script → background page → hidden frame. Automation can't open extension
// pages in Firefox, so the card is driven on an ordinary page and checked in a screenshot.
// Needs an unsandboxed Firefox. Usage: FIREFOX=/path/to/firefox node e2e/firefox.mjs
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

import { out, serveTestPage, translateSelection } from './common.mjs';

const testPage = await serveTestPage();
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: process.env.FIREFOX, headless: true });
try {
    await browser.installExtension(resolve('dist/firefox-mv3'));
    await translateSelection(browser, testPage.url, { prefix: 'firefox-', wait: 25_000 });
    console.log('screenshots in', out);
} finally {
    await browser.close();
    testPage.close();
}
