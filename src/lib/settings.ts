import { browser } from 'wxt/browser';

import { type LanguageCode, isLanguageCode, normalizeLanguage } from './languages';

export interface Settings {
    target: LanguageCode;
    showIcon: boolean;
}

export const parseSettings = (stored: Record<string, unknown>, uiLanguage: string): Settings => ({
    target: isLanguageCode(stored.target) ? stored.target : normalizeLanguage(uiLanguage),
    showIcon: stored.showIcon !== false,
});

export const loadSettings = async (): Promise<Settings> =>
    parseSettings(await browser.storage.local.get(['target', 'showIcon']), navigator.language);

export const saveSettings = (settings: Partial<Settings>) => browser.storage.local.set(settings);
