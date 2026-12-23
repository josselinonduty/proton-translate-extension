import type { LanguageCode } from './languages';

export const SITE = 'https://translate.proton.me';
/**
 * Marks the frames the extension loads, so the bridge knows its job in each. Not `window.name`: the site writes there.
 */
export const ENGINE_URL = `${SITE}/#pt-engine`;
export const PANEL_URL = `${SITE}/#pt-panel`;

export interface TranslateRequest {
    text: string;
    target: LanguageCode;
}

export type TranslateEvent =
    | { type: 'progress'; translation: string }
    | { type: 'done'; translation: string; sourceLabel: string; source?: LanguageCode }
    | { type: 'error'; message: string };

/** What the side panel is asked to translate. */
export type Handoff =
    | { kind: 'text'; text: string; target: LanguageCode }
    | { kind: 'image' | 'document'; name: string; mime: string; data: string };

/** Every one-off message, whichever way it goes. */
export type Message =
    | { type: 'prepare-frame' }
    | { type: 'font' }
    | { type: 'open-panel'; handoff?: Handoff }
    | { type: 'deliver'; handoff: Handoff }
    | { type: 'handoff-failed'; kind: Handoff['kind'] }
    | { type: 'sign-in' }
    | { type: 'take-sign-in' }
    | { type: 'take-handoff' }
    /** Asked by a frame: the hostname of the tab it is in. */
    | { type: 'tab-site' }
    | { type: 'session'; signature: string }
    | { type: 'wake-engine' }
    | { type: 'reload-panel' }
    | { type: 'show-bubble'; text?: string }
    | { type: 'replace-selection'; fromMenu?: boolean }
    | { type: 'translate-field' }
    | { type: 'replace-available'; available: boolean };
