// Drives the built extension against the real site. Signed out, this uses the visitor allowance: run it sparingly.
// Usage: node e2e/run.mjs [steps…]   steps: popup language selection replace field restart panel (default: all)
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

import { out, serveTestPage, sleep, translateSelection } from './common.mjs';

const all = ['popup', 'language', 'selection', 'replace', 'field', 'restart', 'panel'];
const steps = process.argv.slice(2).length ? process.argv.slice(2) : all;
const profile = mkdtempSync(join(tmpdir(), 'profile-'));
const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM ?? '/usr/bin/brave-browser',
    headless: true,
    pipe: true,
    userDataDir: profile,
    enableExtensions: [resolve('dist/chrome-mv3')],
});
const testPage = await serveTestPage();
let failed = false;
const step = async (name, run) => {
    if (!steps.includes(name)) return;
    const start = Date.now();
    try {
        console.log('PASS', name, await run(), `(${Date.now() - start} ms)`);
    } catch (error) {
        failed = true;
        console.log('FAIL', name, error.message);
    }
};

try {
    const worker = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().endsWith('background.js'));
    const base = `chrome-extension://${new URL(worker.url()).host}`;

    const popup = await browser.newPage();
    await popup.goto(`${base}/popup.html`);
    await popup.waitForSelector('textarea');
    const translate = async (text) => {
        await popup.bringToFront();
        await popup.$eval('textarea', (el, value) => {
            el.value = value;
            el.dispatchEvent(new Event('input', { bubbles: true }));
        }, text);
        await popup.click('button.primary');
        const handle = await popup.waitForFunction(() => {
            const error = document.querySelector('[role=alert]')?.textContent;
            const done = document.querySelector('[aria-label="Copy translation"]');
            return error ? `ERROR ${error}` : done && document.querySelector('.output').textContent;
        }, { timeout: 70_000, polling: 200 });
        const result = await handle.jsonValue();
        await popup.screenshot({ path: join(out, 'popup.png') });
        if (result.startsWith('ERROR')) throw new Error(result);
        return result;
    };

    const choose = async (code) => {
        await popup.click('[aria-label="All languages"]');
        await popup.click(`.option[data-code="${code}"]`);
    };
    await choose('en');
    await step('popup', () => translate('Bonjour à tous.\nLa réunion commence à midi.'));
    await step('language', async () => {
        await choose('de');
        const result = await translate('Où est la gare ?');
        if (!/Bahnhof/i.test(result)) throw new Error(`not German: ${result}`);
        await choose('en');
        return result;
    });
    await step('selection', async () => {
        await translateSelection(browser, testPage.url, { wait: 12_000 });
        return 'see icon.png and bubble.png';
    });
    await step('replace', async () => {
        const page = await browser.newPage();
        await page.goto(testPage.url);
        await sleep(1_500);
        await page.$eval('#f', (el) => {
            el.focus();
            el.select();
        });
        // Automation can't press an extension's shortcut: the command is raised where the browser would raise it.
        // Looked for again: an earlier step may have replaced the worker.
        const found = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().endsWith('background.js'));
        const background = await found.worker();
        await background.evaluate(async () => {
            const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
            chrome.commands.onCommand.dispatch('replace-selection', tab);
        });
        await page.waitForFunction(() => document.querySelector('#f').value !== 'Bonne journée', { timeout: 70_000 });
        const result = await page.$eval('#f', (el) => el.value);
        await page.screenshot({ path: join(out, 'replace.png') });
        await page.keyboard.down('Control');
        await page.keyboard.press('KeyZ');
        await page.keyboard.up('Control');
        const undone = await page.$eval('#f', (el) => el.value);
        if (undone !== 'Bonne journée') throw new Error(`not undone: ${undone}`);
        return result;
    });
    // The button by a text area, then the right-click item on a single-line input, which has no button.
    await step('field', async () => {
        const page = await browser.newPage();
        await page.goto(testPage.url);
        await sleep(1_500);
        const replaced = async (selector, text) => {
            await page.waitForFunction((s, t) => document.querySelector(s).value !== t, { timeout: 70_000 }, selector, text);
            return page.$eval(selector, (el) => el.value);
        };
        await page.focus('#a');
        await sleep(1_000);
        await page.screenshot({ path: join(out, 'field.png') });
        // Under the field, right-aligned: its default padding leaves no room inside.
        const box = await (await page.$('#a')).boundingBox();
        await page.mouse.click(box.x + box.width - 14, box.y + box.height + 18);
        const byButton = await replaced('#a', 'Merci pour votre aide.');
        await page.focus('#f');
        const found = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().endsWith('background.js'));
        const background = await found.worker();
        await background.evaluate(async () => {
            const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
            chrome.contextMenus.onClicked.dispatch({ menuItemId: 'field', frameId: 0 }, tab);
        });
        return `${byButton} / ${await replaced('#f', 'Bonne journée')}`;
    });
    // The background is stopped by the browser when idle; the hidden frame has to find the next one.
    await step('restart', async () => {
        const session = await popup.createCDPSession();
        await session.send('ServiceWorker.enable');
        const text = 'Bonne nuit.';
        await translate(text);
        await session.send('ServiceWorker.stopAllWorkers');
        await sleep(1_000);
        // The same text again: the site remembers it, so it costs nothing.
        return translate(text);
    });
    await step('panel', async () => {
        const page = await browser.newPage();
        await page.setViewport({ width: 420, height: 720 });
        // From an extension page: the background worker may just have been replaced.
        await popup.evaluate(() => chrome.storage.session.set({ handoff: { kind: 'text', text: 'Merci beaucoup.', target: 'es' } }));
        await page.goto(`${base}/sidepanel.html`);
        const frame = await page.waitForFrame((f) => f.url().startsWith('https://translate.proton.me'), { timeout: 30_000 });
        await frame.waitForSelector('.translate-text__output', { timeout: 60_000 });
        await sleep(2_000);
        await page.screenshot({ path: join(out, 'panel.png') });
        return frame.$eval('.translate-text__output', (el) => el.innerText);
    });
    console.log('screenshots in', out);
} finally {
    await browser.close();
    testPage.close();
    rmSync(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
