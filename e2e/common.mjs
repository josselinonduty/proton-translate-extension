import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'shots-'));
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** An ordinary web page with a sentence to select and a field to write in. */
export const serveTestPage = async () => {
    const server = createServer((_, response) => {
        response.setHeader('content-type', 'text/html; charset=utf-8');
        response.end('<p id=t style="font-size:20px;margin:40px">Nous partirons demain matin.</p>'
            + '<input id=f value="Bonne journée" style="margin:0 40px">'
            + '<textarea id=a style="display:block;margin:40px;width:300px;height:80px">Merci pour votre aide.</textarea>');
    });
    await new Promise((done) => server.listen(0, done));
    return { url: `http://localhost:${server.address().port}/`, close: () => server.close() };
};

/**
 * Selects the sentence and presses the icon. The icon and the card live in a closed shadow root: they are reached
 * by position, as a person would, and checked in screenshots.
 */
export const translateSelection = async (browser, url, { prefix = '', wait }) => {
    const page = await browser.newPage();
    await page.goto(url);
    await sleep(1_500);
    const box = await (await page.$('#t')).boundingBox();
    await page.mouse.click(box.x + 40, box.y + box.height / 2, { count: 3 });
    await sleep(1_000);
    await page.screenshot({ path: join(out, `${prefix}icon.png`) });
    await page.mouse.click(box.x + 40 + 6 + 18, box.y + box.height / 2 + 10 + 18);
    await sleep(wait);
    await page.screenshot({ path: join(out, `${prefix}bubble.png`) });
};
