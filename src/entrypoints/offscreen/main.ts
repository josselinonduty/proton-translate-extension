import { browser } from 'wxt/browser';

import { ENGINE_URL, SITE } from '../../lib/protocol';

const frame = document.createElement('iframe');
frame.src = ENGINE_URL;
frame.style.cssText = 'width:1000px;height:800px';
document.body.append(frame);

browser.runtime.onMessage.addListener((message: { type?: string }) => {
    if (message.type === 'wake-engine') {
        frame.contentWindow?.postMessage({ type: 'wake-engine' }, SITE);
    }
});
