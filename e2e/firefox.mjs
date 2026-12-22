// Selection → bubble in Firefox: content script → background page → hidden frame. Automation can't open extension
// pages in Firefox, so the card is driven on an ordinary page and checked in a screenshot.
// Needs an unsandboxed Firefox. Usage: FIREFOX=/path/to/firefox node e2e/firefox.mjs
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'shots-'));
const server = createServer((_, response) => {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.end('<p id=t style="font-size:20px;margin:40px">Nous partirons demain matin.</p>');
});
await new Promise((done) => server.listen(0, done));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: process.env.FIREFOX, headless: true });
try {
    await browser.installExtension(resolve('dist/firefox-mv3'));
    const page = await browser.newPage();
    await page.goto(`http://localhost:${server.address().port}/`);
    await sleep(1_500);
    const box = await (await page.$('#t')).boundingBox();
    await page.mouse.click(box.x + 40, box.y + box.height / 2, { count: 3 });
    await sleep(1_000);
    await page.screenshot({ path: join(out, 'firefox-icon.png') });
    await page.mouse.click(box.x + 40 + 6 + 15, box.y + box.height / 2 + 10 + 15);
    await sleep(25_000);
    await page.screenshot({ path: join(out, 'firefox-bubble.png') });
    console.log('screenshots in', out);
} finally {
    await browser.close();
    server.close();
}
