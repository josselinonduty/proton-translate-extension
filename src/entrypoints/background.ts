import { browser, type Browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

import { closeEngine, openEngine, wakeEngine } from '../lib/engine-host';
import { fetchFile } from '../lib/fetch-file';
import { installFrameRule } from '../lib/frame-rule';
import { showPanel } from '../lib/panel';
import { type Handoff, type Message, SITE, type TranslateEvent, type TranslateRequest } from '../lib/protocol';
import { loadSettings } from '../lib/settings';

type Port = Browser.runtime.Port;

const IDLE_ALARM = 'engine-idle';
const DOCUMENT_PATTERNS = ['pdf', 'docx', 'pptx', 'txt', 'md', 'srt', 'vtt', 'csv'].flatMap((extension) =>
    [extension, extension.toUpperCase()].flatMap((suffix) => [`*://*/*.${suffix}`, `*://*/*.${suffix}?*`])
);

export default defineBackground(() => {
    let engine: Port | undefined;
    let engineReady: ((port: Port) => void)[] = [];
    let job: { id: number; client: Port } | undefined;
    let jobs = 0;
    /** The open side panels, the latest last. */
    const panels = new Set<Port>();

    const getEngine = async () => {
        if (engine) {
            return engine;
        }
        const connected = new Promise<Port>((resolve) => engineReady.push(resolve));
        const timeout = new Promise<undefined>((resolve) => setTimeout(resolve, 20_000));
        await openEngine();
        // A frame that is already loaded has to be asked to connect again.
        const wake = setInterval(() => void wakeEngine(), 500);
        const port = await Promise.race([connected, timeout]);
        clearInterval(wake);
        if (!port) {
            await closeEngine();
        }
        return port;
    };

    const fail = (client: Port, code: 'unavailable' | 'superseded', message: string) =>
        client.postMessage({ type: 'error', code, message } satisfies TranslateEvent);

    const translate = async (client: Port, request: TranslateRequest) => {
        if (job && job.client !== client) {
            fail(job.client, 'superseded', 'Another translation was started.');
        }
        const id = ++jobs;
        job = { id, client };
        browser.alarms.create(IDLE_ALARM, { delayInMinutes: 10 });
        try {
            const port = await getEngine();
            if (job.id !== id) {
                return;
            }
            if (!port) {
                return fail(client, 'unavailable', 'Proton Translate did not load.');
            }
            port.postMessage({ ...request, jobId: id });
        } catch (error) {
            fail(client, 'unavailable', error instanceof Error ? error.message : String(error));
        }
    };

    browser.runtime.onConnect.addListener((port) => {
        if (port.name === 'engine' && port.sender?.url?.startsWith(`${SITE}/`)) {
            engine = port;
            engineReady.forEach((resolve) => resolve(port));
            engineReady = [];
            port.onDisconnect.addListener(() => {
                if (engine !== port) {
                    return;
                }
                engine = undefined;
                if (job) {
                    fail(job.client, 'unavailable', 'Proton Translate was reloaded. Try again.');
                    job = undefined;
                }
            });
            port.onMessage.addListener(({ jobId, event }: { jobId: number; event: TranslateEvent }) => {
                if (job?.id !== jobId) {
                    return;
                }
                job.client.postMessage(event);
                if (event.type !== 'progress') {
                    job = undefined;
                }
            });
        } else if (port.name === 'panel' && port.sender?.url?.startsWith(`${SITE}/`)) {
            panels.add(port);
            port.onDisconnect.addListener(() => panels.delete(port));
        } else if (port.name === 'translate') {
            port.onMessage.addListener((request: TranslateRequest) => void translate(port, request));
            port.onDisconnect.addListener(() => {
                if (job?.client === port) {
                    job = undefined;
                }
            });
        }
    });

    browser.alarms.onAlarm.addListener((alarm) => {
        if (alarm.name === IDLE_ALARM && !job) {
            void closeEngine();
        }
    });

    const openWindow = (path: string) =>
        browser.windows.create({ url: browser.runtime.getURL(path as '/popup.html'), type: 'popup', width: 420, height: 560 });

    const deliver = async (handoff: Handoff) => {
        if (panels.size) {
            // One only: each would translate it, and count it.
            [...panels].at(-1)!.postMessage(handoff);
        } else {
            await browser.storage.session.set({ handoff });
        }
    };

    const openPanelWith = (windowId: number | undefined, handoff?: Handoff | Promise<Handoff>) => {
        const shown = showPanel(windowId);
        void (async () => {
            try {
                await shown;
            } catch {
                await openWindow('/sidepanel.html');
            }
            if (handoff) {
                await deliver(await handoff);
            }
        })().catch((error) => browser.storage.session.set({ panelError: String(error.message ?? error) }));
    };

    /** In the page when it can be, in a window of its own where extensions can't draw, as in the PDF viewer. */
    const translateSelection = async (tabId: number, frameId: number | undefined, text?: string) => {
        const shown = await browser.tabs
            .sendMessage(tabId, { type: 'show-bubble', text }, frameId === undefined ? {} : { frameId })
            .catch(() => false);
        if (!shown && text) {
            await browser.storage.session.set({ popupText: text });
            await openWindow('/popup.html');
        }
    };

    browser.runtime.onInstalled.addListener(() => {
        browser.contextMenus.removeAll(() => {
            const title = (text: string) => `${text} with Proton Translate`;
            browser.contextMenus.create({ id: 'selection', title: title('Translate selection'), contexts: ['selection'] });
            browser.contextMenus.create({ id: 'image', title: title('Translate image'), contexts: ['image'] });
            browser.contextMenus.create({
                id: 'link',
                title: title('Translate linked document'),
                contexts: ['link'],
                targetUrlPatterns: DOCUMENT_PATTERNS,
            });
            browser.contextMenus.create({
                id: 'page',
                title: title('Translate this document'),
                contexts: ['page', 'frame'],
                documentUrlPatterns: DOCUMENT_PATTERNS,
            });
        });
    });

    browser.contextMenus.onClicked.addListener((info, tab) => {
        if (info.menuItemId === 'selection') {
            if (tab?.id !== undefined && info.selectionText) {
                void translateSelection(tab.id, info.frameId, info.selectionText);
            }
            return;
        }
        const url =
            info.menuItemId === 'image' ? info.srcUrl : info.menuItemId === 'link' ? info.linkUrl : info.pageUrl;
        if (url) {
            openPanelWith(tab?.windowId, fetchFile(info.menuItemId === 'image' ? 'image' : 'document', url));
        }
    });

    browser.commands.onCommand.addListener((command, tab) => {
        if (command === 'translate-selection' && tab?.id !== undefined) {
            void translateSelection(tab.id, undefined);
        }
    });

    browser.runtime.onMessage.addListener((message: Message, sender, respond) => {
        const reply = (value: Promise<unknown>) => {
            value.then(respond, () => respond(null));
            return true;
        };
        switch (message.type) {
            case 'prepare-frame':
                return reply(installFrameRule().then(() => true));
            case 'open-panel':
                openPanelWith(sender.tab?.windowId, message.handoff);
                return;
            case 'deliver':
                return reply(deliver(message.handoff).then(() => true));
            case 'sign-in':
                return reply(
                    browser.storage.session
                        .set({ signIn: Date.now() })
                        .then(() => browser.tabs.create({ url: `${SITE}/` }))
                        .then(() => true)
                );
            case 'take-sign-in':
                return reply(
                    browser.storage.session.get('signIn').then(async ({ signIn }) => {
                        await browser.storage.session.remove('signIn');
                        return typeof signIn === 'number' && Date.now() - signIn < 30_000;
                    })
                );
            case 'take-handoff':
                return reply(
                    browser.storage.session.get('handoff').then(async ({ handoff }) => {
                        await browser.storage.session.remove('handoff');
                        return handoff ?? null;
                    })
                );
            case 'session':
                // Signed in or out in a tab: the frames are reloaded to follow.
                void browser.storage.local.get('session').then(async ({ session }) => {
                    if (session !== message.signature) {
                        await browser.storage.local.set({ session: message.signature });
                        if (session !== undefined || message.signature) {
                            await closeEngine();
                            await browser.runtime.sendMessage({ type: 'reload-panel' }).catch(() => {});
                        }
                    }
                });
                return;
        }
    });

    // Loaded once here, so the first translation after an install finds its default language.
    void loadSettings();
});
