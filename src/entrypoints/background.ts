import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

import { closeEngine } from '../background/engine-host';
import { installFrameRule } from '../background/frame-rule';
import { registerMenus, showReplaceMenu } from '../background/menus';
import { createPanels } from '../background/panels';
import { createTranslator } from '../background/translator';
import { openWindow } from '../background/windows';
import { toBase64 } from '../lib/base64';
import { sendMessage } from '../lib/extension';
import { type Message, SITE } from '../lib/protocol';
import { loadSettings } from '../lib/settings';
import { tabSite } from '../lib/site-buttons';

export default defineBackground(() => {
    const translator = createTranslator();
    const panels = createPanels();

    browser.runtime.onConnect.addListener((port) => {
        const isFromSite = port.sender?.url?.startsWith(`${SITE}/`);
        if (port.name === 'engine' && isFromSite) {
            translator.connectEngine(port);
        } else if (port.name === 'panel' && isFromSite) {
            panels.connect(port);
        } else if (port.name === 'translate') {
            translator.connectClient(port);
        }
    });

    /** In the page when it can be, in a window of its own where extensions can't draw, as in the PDF viewer. */
    const translateSelection = async (tabId: number, text?: string, frameId?: number) => {
        const message: Message = { type: 'show-bubble', text };
        const shown = await browser.tabs
            .sendMessage(tabId, message, frameId === undefined ? {} : { frameId })
            .catch(() => false);
        if (!shown && text) {
            await browser.storage.session.set({ popupText: text });
            await openWindow('/popup.html');
        }
    };

    /** In one frame when the menu said which; otherwise in all, and the one with focus acts. */
    const replaceSelection = (tabId: number, frameId?: number) => {
        const message: Message = { type: 'replace-selection', fromMenu: frameId !== undefined };
        // Where content scripts can't run, there is no field to write into: nothing happens.
        void browser.tabs.sendMessage(tabId, message, frameId === undefined ? {} : { frameId }).catch(() => {});
    };

    const translateField = (tabId: number, frameId?: number) => {
        const message: Message = { type: 'translate-field' };
        void browser.tabs.sendMessage(tabId, message, { frameId: frameId ?? 0 }).catch(() => {});
    };

    registerMenus({
        onReplace: replaceSelection,
        onField: translateField,
        onSelection: (tabId, text, frameId) => void translateSelection(tabId, text, frameId),
        onFile: panels.open,
    });

    browser.commands.onCommand.addListener((command, tab) => {
        if (tab?.id === undefined) {
            return;
        }
        if (command === 'translate-selection') {
            void translateSelection(tab.id);
        } else if (command === 'replace-selection') {
            replaceSelection(tab.id);
        }
    });

    /** Signed in or out in a tab: the frames are reloaded to follow. */
    const followSession = async (signature: string) => {
        const { session } = await browser.storage.local.get('session');
        if (session === signature) {
            return;
        }
        await browser.storage.local.set({ session: signature });
        // Nothing to reload when a first visit finds nobody signed in.
        if (session !== undefined || signature) {
            await closeEngine();
            await sendMessage({ type: 'reload-panel' }).catch(() => {});
        }
    };

    /** A value kept for one reader. */
    const take = async (key: string) => {
        const { [key]: value } = await browser.storage.session.get(key);
        await browser.storage.session.remove(key);
        return value;
    };

    const answer = (message: Message): Promise<unknown> | undefined => {
        switch (message.type) {
            case 'prepare-frame':
                return installFrameRule().then(() => true);
            case 'font':
                // For the bubble: the page can't be given the file, so its bytes are sent.
                return fetch(browser.runtime.getURL('/fonts/InterVariable.woff2' as '/popup.html'))
                    .then((response) => response.arrayBuffer())
                    .then((bytes) => toBase64(new Uint8Array(bytes)));
            case 'deliver':
                return panels.deliver(message.handoff).then(() => true);
            case 'sign-in':
                return browser.storage.session
                    .set({ signIn: Date.now() })
                    .then(() => browser.tabs.create({ url: `${SITE}/` }))
                    .then(() => true);
            case 'take-sign-in':
                return take('signIn').then((asked) => typeof asked === 'number' && Date.now() - asked < 30_000);
            case 'take-handoff':
                return take('handoff').then((handoff) => handoff ?? null);
        }
    };

    browser.runtime.onMessage.addListener((message: Message, sender, respond) => {
        // Called here rather than in `answer`: a panel can only be opened while the click is being handled.
        if (message.type === 'open-panel') {
            panels.open(sender.tab?.windowId, message.handoff);
        } else if (message.type === 'replace-available') {
            showReplaceMenu(message.available);
        } else if (message.type === 'tab-site') {
            respond(tabSite(sender));
        } else if (message.type === 'session') {
            void followSession(message.signature);
        } else {
            const value = answer(message);
            if (value) {
                value.then(respond, () => respond(null));
                return true;
            }
        }
    });

    // Loaded once here, so the first translation after an install finds its default language.
    void loadSettings();
});
