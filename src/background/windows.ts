import { browser } from 'wxt/browser';

/** For where a panel or bubble can't be: one of the extension's pages in a window of its own. */
export const openWindow = (path: '/popup.html' | '/sidepanel.html') =>
    browser.windows.create({ url: browser.runtime.getURL(path), type: 'popup', width: 420, height: 560 });
