import { browser } from 'wxt/browser';

import { createEngineFrame } from '../../background/engine-host';
import { type Message, SITE } from '../../lib/protocol';

const frame = createEngineFrame();

browser.runtime.onMessage.addListener((message: Message) => {
    if (message.type === 'wake-engine') {
        frame.contentWindow?.postMessage(message, SITE);
    }
});
