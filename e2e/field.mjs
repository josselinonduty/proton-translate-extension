// The field button and whole-field replacement on local pages. The background is swapped for a stand-in that
// "translates" after a second, so this costs no allowance. Build first.
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

import { sleep } from './common.mjs';

const STAND_IN = `
chrome.runtime.onConnect.addListener((port) => port.onMessage.addListener(({ text }) =>
    setTimeout(() => port.postMessage({ type: 'done', translation: 'T:' + text }), 1000)));
`;

const AREA = 'style="display:block;width:300px;height:80px"';
const PAGES = {
    area: `<textarea id=f ${AREA}>Bonjour</textarea>`,
    combobox: `<textarea id=f role=combobox ${AREA}>Bonjour</textarea>`,
    editor: `<div id=f contenteditable ${AREA}><p>Bonjour</p></div>`,
    wrapper: `<div style="overflow:hidden;width:300px"><textarea id=f ${AREA}>Bonjour</textarea></div>`,
    dialog: `<dialog id=d><textarea id=f ${AREA}>Bonjour</textarea><div style="height:60px"></div></dialog>
        <script>d.showModal()</script>`,
    shadow: `<div tabindex=0><div id=s></div></div><script>
        s.attachShadow({ mode: 'open' }).innerHTML = '<textarea id=f ${AREA}>Bonjour</textarea>'</script>`,
    placeholder: `<div id=f contenteditable ${AREA}><p><span data-slate-placeholder contenteditable=false>Write…</span><br></p></div>`,
    // Text of the field's own parent, right under its corner.
    covered: `<div style="width:300px;line-height:16px"><textarea id=f ${AREA}>Bonjour</textarea>
        ${'words under the field '.repeat(12)}</div>`,
    long: `<div id=f contenteditable style="width:300px;height:400px;overflow:auto">${'<p>Bonjour à tous</p>'.repeat(3000)}</div>`,
};

const server = createServer((request, response) => {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.end(`<body style="margin:40px">${PAGES[request.url.slice(1)] ?? ''}`);
});
await new Promise((done) => server.listen(0, done));
const temporary = mkdtempSync(join(tmpdir(), 'field-'));
const extension = join(temporary, 'extension');
cpSync(resolve('dist/chrome-mv3'), extension, { recursive: true });
writeFileSync(join(extension, 'background.js'), STAND_IN);
const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM ?? '/usr/bin/brave-browser',
    headless: true,
    pipe: true,
    userDataDir: join(temporary, 'profile'),
    enableExtensions: [extension],
});

let failed = false;
const check = (name, isTrue, detail = '') => {
    failed ||= !isTrue;
    console.log(isTrue ? 'PASS' : 'FAIL', name, detail);
};

/** Opens a page and focuses its field. */
const open = async (name) => {
    const page = await browser.newPage();
    await page.goto(`http://localhost:${server.address().port}/${name}`);
    await sleep(1_000);
    const field = await page.waitForSelector(name === 'shadow' ? '>>> #f' : '#f');
    await field.focus();
    await sleep(800);
    return { page, field };
};
const read = (field) => field.evaluate((el) => (el.value ?? el.textContent).trim());
/** Where the button is: its shadow root is closed, so it is found as the host that is hit around the field. */
const findButton = async (page, field) => {
    const box = await field.boundingBox();
    return page.evaluate(({ x, y, width, height }) => {
        for (let top = y - 40; top < y + height + 40; top += 7) {
            for (let left = x; left < x + width + 40; left += 7) {
                if (document.elementFromPoint(left, top)?.tagName === 'PT-TRANSLATE') {
                    return { x: left + 7, y: top + 7, isUnder: top >= y + height };
                }
            }
        }
        return null;
    }, box);
};

try {
    for (const name of ['area', 'combobox', 'editor', 'wrapper', 'dialog', 'shadow']) {
        const { page, field } = await open(name);
        const button = await findButton(page, field);
        if (button) {
            await page.mouse.click(button.x, button.y);
            await sleep(2_000);
        }
        const result = await read(field);
        check(name, result === 'T:Bonjour', button ? result : 'no button');
        await page.close();
    }
    for (const name of ['area', 'editor']) {
        const { page, field } = await open(name);
        await field.evaluate((el) => (el.setSelectionRange ? el.setSelectionRange(7, 7) : null));
        const button = await findButton(page, field);
        await page.mouse.click(button.x, button.y);
        await sleep(300);
        await page.keyboard.type('!');
        await sleep(2_000);
        const result = await read(field);
        check(`typing while translating (${name})`, result === 'Bonjour!', result);
        await page.close();
    }
    for (const name of ['placeholder', 'covered']) {
        const { page, field } = await open(name);
        const button = await findButton(page, field);
        check(name, name === 'covered' ? !button?.isUnder : !button, JSON.stringify(button));
        await page.close();
    }
    const { page, field } = await open('long');
    check('long editor has the button', Boolean(await findButton(page, field)));
    const session = await page.createCDPSession();
    await session.send('Performance.enable');
    const busy = async () => (await session.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value;
    const before = await busy();
    await sleep(5_000);
    const share = ((await busy()) - before) / 5;
    check('long editor at rest', share < 0.08, `${(share * 100).toFixed(1)} % of a core`);
} finally {
    await browser.close();
    server.close();
    rmSync(temporary, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
