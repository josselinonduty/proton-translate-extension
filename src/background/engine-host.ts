import { browser } from 'wxt/browser';

import { sendMessage } from '../lib/extension';
import { ENGINE_URL } from '../lib/protocol';
import { installFrameRule } from './frame-rule';

/**
 * The hidden copy of the site that translates for the popups. Chrome keeps it in an offscreen document, as its
 * background has no DOM; Firefox keeps it in the background page.
 */
const hasOffscreen = () => 'offscreen' in browser;
const findFrame = () => document.querySelector(`iframe[src="${ENGINE_URL}"]`);

export const createEngineFrame = () => {
    const frame = document.createElement('iframe');
    frame.src = ENGINE_URL;
    // Off screen, but with a size, so the site lays out as it would in a window.
    frame.style.cssText = 'width:1000px;height:800px';
    document.body.append(frame);
    return frame;
};

let creating: Promise<void> | undefined;

const create = async () => {
    await installFrameRule();
    if (!hasOffscreen()) {
        if (!findFrame()) {
            createEngineFrame();
        }
    } else if (!(await browser.offscreen.hasDocument())) {
        await browser.offscreen.createDocument({
            url: '/offscreen.html',
            reasons: ['DOM_SCRAPING'],
            justification: 'Translate with Proton Translate, using your own session',
        });
    }
};

export const openEngine = () =>
    (creating ??= create().finally(() => {
        creating = undefined;
    }));

export const closeEngine = async () => {
    if (!hasOffscreen()) {
        findFrame()?.remove();
    } else if (await browser.offscreen.hasDocument()) {
        await browser.offscreen.closeDocument();
    }
};

/** Asks a frame that lost its connection, when the background restarted, to connect again. */
export const wakeEngine = () => sendMessage({ type: 'wake-engine' }).catch(() => {});
