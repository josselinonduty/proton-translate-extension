import { browser } from 'wxt/browser';

import { sendMessage } from './extension';
import { SITE } from './protocol';
import { loadSettings } from './settings';

export type BrowserName = 'chrome' | 'edge' | 'firefox';

/** The pages each browser keeps extensions out of, as host and path. */
const STORES: Record<BrowserName, string[]> = {
    chrome: ['chromewebstore.google.com/', 'chrome.google.com/webstore'],
    edge: ['microsoftedge.microsoft.com/addons'],
    firefox: ['addons.mozilla.org/'],
};

/** The name a page's buttons are turned off under, or nothing where there can be no buttons. */
export const siteOf = (url: string | undefined, browserName: BrowserName): string | undefined => {
    if (!url || !/^https?:/.test(url)) {
        return;
    }
    const { hostname, pathname } = new URL(url);
    const isClosed =
        hostname === new URL(SITE).hostname || STORES[browserName].some((store) => `${hostname}${pathname}`.startsWith(store));
    return isClosed ? undefined : hostname;
};

/** The site of the tab a message comes from: its frames go by it, not by their own address. */
export const tabSite = (sender: { tab?: { url?: string } }): string | null =>
    sender.tab?.url ? new URL(sender.tab.url).hostname : null;

/**
 * Tells a content script whether to draw its buttons: once at the start, then on every change. The site is the tab's,
 * for all its frames. Returns what stops the watching.
 */
export const watchSiteButtons = (onChange: (isOn: boolean) => void): (() => void) => {
    // A frame can't read the address of the page around it: the background is asked.
    const site =
        window === window.top
            ? Promise.resolve(location.hostname)
            : sendMessage<string | null>({ type: 'tab-site' }).catch(() => null);
    let isStopped = false;
    const report = async () => {
        const host = await site;
        const { disabledSites } = await loadSettings();
        if (!isStopped) {
            onChange(!host || !disabledSites.includes(host));
        }
    };
    const onStorage = (changes: Record<string, unknown>) => {
        if ('disabledSites' in changes) {
            void report();
        }
    };
    browser.storage.local.onChanged.addListener(onStorage);
    void report();
    return () => {
        isStopped = true;
        browser.storage.local.onChanged.removeListener(onStorage);
    };
};
