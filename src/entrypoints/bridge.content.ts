import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { extensionOrigin, sendMessage } from '../lib/extension';
import { ENGINE_URL, type Handoff, PANEL_URL, type TranslateRequest } from '../lib/protocol';
import { runTranslation } from '../site/engine';
import { receive } from '../site/handoff';
import { SELECTORS, find, waitFor } from '../site/site-dom';

const runEngine = () => {
    let port: ReturnType<typeof browser.runtime.connect> | undefined;
    let current = 0;
    let queue: Promise<unknown> = Promise.resolve();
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
            const isStale = () => current !== job.jobId;
            // One at a time: two would work the site's language list at once, and one would close what the other opened.
            queue = queue
                .then(() =>
                    isStale()
                        ? undefined
                        : runTranslation(job, (event) => port?.postMessage({ jobId: job.jobId, event }), isStale)
                )
                .catch(() => {});
        });
    };
    const origin = extensionOrigin();
    window.addEventListener('message', (event) => {
        if (event.origin === origin && event.data?.type === 'wake-engine') {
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
                void sendMessage({ type: 'sign-in' });
            }
        },
        true
    );
    const handle = async (handoff: Handoff) => {
        if (!(await receive(handoff))) {
            void sendMessage({ type: 'handoff-failed', kind: handoff.kind });
        }
    };
    const connect = () => {
        const port = browser.runtime.connect({ name: 'panel' });
        port.onMessage.addListener((handoff: Handoff) => void handle(handoff));
        port.onDisconnect.addListener(() => setTimeout(connect, 1_000));
    };
    connect();
    void sendMessage<Handoff | null>({ type: 'take-handoff' }).then((handoff) => handoff && handle(handoff));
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
            void sendMessage({ type: 'session', signature: reported });
        }
    };
    report();
    setInterval(report, 2_000);
    if (await sendMessage<boolean>({ type: 'take-sign-in' })) {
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
