import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { runTranslation } from '../lib/engine';
import { receive } from '../lib/handoff';
import { ENGINE_URL, type Handoff, type Message, PANEL_URL, type TranslateRequest } from '../lib/protocol';
import { SELECTORS, find, waitFor } from '../lib/site-dom';

const send = <T = unknown>(message: Message): Promise<T> => browser.runtime.sendMessage(message);

const runEngine = () => {
    let port: ReturnType<typeof browser.runtime.connect> | undefined;
    let current = 0;
    const connect = () => {
        if (port) {
            return;
        }
        port = browser.runtime.connect({ name: 'engine' });
        port.onDisconnect.addListener(() => {
            port = undefined;
        });
        port.onMessage.addListener((job: TranslateRequest & { jobId: number }) => {
            current = job.jobId;
            void runTranslation(
                job,
                (event) => port?.postMessage({ jobId: job.jobId, event }),
                () => current !== job.jobId
            );
        });
    };
    const extensionOrigin = browser.runtime.getURL('/').replace(/\/$/, '');
    window.addEventListener('message', (event) => {
        if (event.origin === extensionOrigin && event.data?.type === 'wake-engine') {
            connect();
        }
    });
    connect();
};

const runPanel = () => {
    // The sign-in page can't be framed: signing in happens in a tab, and the session then applies here too.
    window.addEventListener(
        'click',
        (event) => {
            if ((event.target as Element).closest?.(SELECTORS.signIn)) {
                event.preventDefault();
                event.stopImmediatePropagation();
                void send({ type: 'sign-in' });
            }
        },
        true
    );
    const handle = async (handoff: Handoff) => {
        if (!(await receive(handoff))) {
            void send({ type: 'handoff-failed', kind: handoff.kind });
        }
    };
    const connect = () => {
        const port = browser.runtime.connect({ name: 'panel' });
        port.onMessage.addListener((handoff: Handoff) => void handle(handoff));
        port.onDisconnect.addListener(() => setTimeout(connect, 1_000));
    };
    connect();
    void send<Handoff | null>({ type: 'take-handoff' }).then((handoff) => handoff && handle(handoff));
};

/** A tab on the site itself: report sign-ins and sign-outs, and start the sign-in the panel asked for. */
const watchTab = async () => {
    const signature = () =>
        Object.keys(localStorage)
            .filter((key) => /^ps-\d+$/.test(key))
            .sort()
            .join(',');
    let reported: string | undefined;
    const report = () => {
        if (signature() !== reported) {
            reported = signature();
            void send({ type: 'session', signature: reported });
        }
    };
    report();
    setInterval(report, 2_000);
    if (await send<boolean>({ type: 'take-sign-in' })) {
        (await waitFor(() => find<HTMLButtonElement>(SELECTORS.signIn), 15_000))?.click();
    }
};

export default defineContentScript({
    matches: ['https://translate.proton.me/*'],
    allFrames: true,
    // Before the site runs, which may change the address.
    runAt: 'document_start',
    main() {
        if (window.top === window) {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', () => void watchTab(), { once: true });
            } else {
                void watchTab();
            }
        } else if (location.hash === new URL(ENGINE_URL).hash) {
            runEngine();
        } else if (location.hash === new URL(PANEL_URL).hash) {
            runPanel();
        }
    },
});
