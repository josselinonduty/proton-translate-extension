import { browser } from 'wxt/browser';

import { installFrameRule } from './frame-rule';
import { ENGINE_URL } from './protocol';

/**
 * The hidden copy of the site that translates for the popups. Chrome keeps it in an offscreen document, as its
 * background has no DOM; Firefox keeps it in the background page.
 */
const hasOffscreen = () => 'offscreen' in browser;

let creating: Promise<void> | undefined;

const create = async () => {
    await installFrameRule();
    if (hasOffscreen()) {
        if (!(await browser.offscreen.hasDocument())) {
            await browser.offscreen.createDocument({
                url: '/offscreen.html',
                reasons: ['DOM_SCRAPING'],
                justification: 'Translate with Proton Translate, using your own session',
            });
        }
        return;
    }
    if (!document.querySelector(`iframe[src="${ENGINE_URL}"]`)) {
        const frame = document.createElement('iframe');
                frame.src = ENGINE_URL;
        // Off screen, but with a size, so the site lays out as it would in a window.
        frame.style.cssText = 'width:1000px;height:800px';
        document.body.append(frame);
    }
};

export const openEngine = () =>
    (creating ??= create().finally(() => {
        creating = undefined;
    }));

export const closeEngine = async () => {
    if (hasOffscreen()) {
        if (await browser.offscreen.hasDocument()) {
            await browser.offscreen.closeDocument();
        }
        return;
    }
    document.querySelector(`iframe[src="${ENGINE_URL}"]`)?.remove();
};

/** Asks a frame that lost its connection, when the background restarted, to connect again. */
export const wakeEngine = () => browser.runtime.sendMessage({ type: 'wake-engine' }).catch(() => {});
