import { browser } from 'wxt/browser';

import type { Handoff } from '../lib/protocol';
import { fetchFile } from './fetch-file';

const DOCUMENT_PATTERNS = ['pdf', 'docx', 'pptx', 'txt', 'md', 'srt', 'vtt', 'csv'].flatMap((extension) =>
    [extension, extension.toUpperCase()].flatMap((suffix) => [`*://*/*.${suffix}`, `*://*/*.${suffix}?*`])
);

interface Handlers {
    onSelection: (tabId: number, text: string, frameId?: number) => void;
    onFile: (windowId: number | undefined, file: Promise<Handoff>) => void;
    onReplace: (tabId: number, frameId?: number) => void;
    onField: (tabId: number, frameId?: number) => void;
}

/** The content script knows whether the field can take a translation; the menu only knows it is editable. */
export const showReplaceMenu = (visible: boolean) =>
    void Promise.resolve(browser.contextMenus.update('replace', { visible })).catch(() => {});

export const registerMenus = ({ onSelection, onFile, onReplace, onField }: Handlers) => {
    browser.runtime.onInstalled.addListener(() => {
        browser.contextMenus.removeAll(() => {
            const title = (text: string) => `${text} with Proton Translate`;
            browser.contextMenus.create({ id: 'selection', title: 'Translate selection', contexts: ['selection'] });
            browser.contextMenus.create({
                id: 'replace',
                title: 'Replace selection with translation',
                contexts: ['editable'],
                visible: false,
            });
            browser.contextMenus.create({ id: 'field', title: 'Translate whole field', contexts: ['editable'] });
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
                onSelection(tab.id, info.selectionText, info.frameId);
            }
            return;
        }
        if (info.menuItemId === 'replace') {
            if (tab?.id !== undefined) {
                onReplace(tab.id, info.frameId);
            }
            return;
        }
        if (info.menuItemId === 'field') {
            if (tab?.id !== undefined) {
                onField(tab.id, info.frameId);
            }
            return;
        }
        const url =
            info.menuItemId === 'image' ? info.srcUrl : info.menuItemId === 'link' ? info.linkUrl : info.pageUrl;
        if (url) {
            onFile(tab?.windowId, fetchFile(info.menuItemId === 'image' ? 'image' : 'document', url));
        }
    });
};
