import { browser } from 'wxt/browser';

import { type LanguageCode, isLanguageCode, normalizeLanguage } from './languages';

export interface Settings {
    target: LanguageCode;
    showIcon: boolean;
    /** The languages offered as tabs. */
    recent: LanguageCode[];
}

export const parseSettings = (stored: Record<string, unknown>, uiLanguage: string): Settings => ({
    target: isLanguageCode(stored.target) ? stored.target : normalizeLanguage(uiLanguage),
    showIcon: stored.showIcon !== false,
    recent: Array.isArray(stored.recent)
        ? stored.recent.filter(isLanguageCode).slice(0, 3)
        : [...new Set([normalizeLanguage(uiLanguage), 'en', 'fr', 'es'] as LanguageCode[])].slice(0, 3),
});

export const loadSettings = async (): Promise<Settings> =>
    parseSettings(await browser.storage.local.get(['target', 'showIcon', 'recent']), navigator.language);

export const saveSettings = (settings: Partial<Settings>) => browser.storage.local.set(settings);
