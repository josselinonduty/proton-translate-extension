import { browser, type Browser } from 'wxt/browser';

import { showPanel } from '../lib/panel';
import type { Handoff } from '../lib/protocol';
import { openWindow } from './windows';

/** Keeps track of the open side panels and hands them what to translate. */
export const createPanels = () => {
    /** The latest last. */
    const panels = new Set<Browser.runtime.Port>();

    const deliver = async (handoff: Handoff) => {
        if (panels.size) {
            // One only: each would translate it, and count it.
            [...panels].at(-1)!.postMessage(handoff);
        } else {
            await browser.storage.session.set({ handoff });
        }
    };

    return {
        deliver,
        connect(port: Browser.runtime.Port) {
            panels.add(port);
            port.onDisconnect.addListener(() => panels.delete(port));
        },
        /** Has to be called straight from a click or shortcut, as `showPanel`. */
        open(windowId: number | undefined, handoff?: Handoff | Promise<Handoff>) {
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
        },
    };
};
