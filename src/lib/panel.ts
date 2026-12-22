import { browser } from 'wxt/browser';

/** Has to be called straight from a click or shortcut: the browser refuses to open a panel later. */
export const showPanel = (windowId: number | undefined): Promise<void> => {
    if ('sidePanel' in browser) {
        return windowId === undefined
            ? Promise.reject(new Error('No window to open the side panel in'))
            : browser.sidePanel.open({ windowId });
    }
    return (browser as unknown as { sidebarAction: { open(): Promise<void> } }).sidebarAction.open();
};
