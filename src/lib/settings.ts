import { browser } from 'wxt/browser';

import { type LanguageCode, isLanguageCode, normalizeLanguage } from './languages';

export interface Settings {
    target: LanguageCode;
    /** What “Replace selection with translation” writes: the language of others, not the reader's own. */
    writeIn: LanguageCode;
    showIcon: boolean;
    showFieldButton: boolean;
    /** The languages offered as tabs. */
    recent: LanguageCode[];
    /** Hostnames where nothing is drawn next to the page's text. */
    disabledSites: string[];
}

export const parseSettings = (stored: Record<string, unknown>, uiLanguage: string): Settings => ({
    target: isLanguageCode(stored.target) ? stored.target : normalizeLanguage(uiLanguage),
    writeIn: isLanguageCode(stored.writeIn) ? stored.writeIn : 'en',
    showIcon: stored.showIcon !== false,
    showFieldButton: stored.showFieldButton !== false,
    recent: Array.isArray(stored.recent)
        ? stored.recent.filter(isLanguageCode).slice(0, 3)
        : [...new Set([normalizeLanguage(uiLanguage), 'en', 'fr', 'es'] as LanguageCode[])].slice(0, 3),
    disabledSites: Array.isArray(stored.disabledSites)
        ? stored.disabledSites.filter((site): site is string => typeof site === 'string')
        : [],
});

export const loadSettings = async (): Promise<Settings> =>
    parseSettings(
        await browser.storage.local.get(['target', 'writeIn', 'showIcon', 'showFieldButton', 'recent', 'disabledSites']),
        navigator.language
    );

export const saveSettings = (settings: Partial<Settings>) => browser.storage.local.set(settings);

/** Reads the list afresh: another of the extension's pages may have changed it. */
export const setSiteButtons = async (site: string, isOn: boolean) => {
    const others = (await loadSettings()).disabledSites.filter((other) => other !== site);
    await saveSettings({ disabledSites: isOn ? others : [...others, site] });
};
