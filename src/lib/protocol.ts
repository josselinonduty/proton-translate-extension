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

export type ErrorCode = 'limit' | 'site' | 'unavailable' | 'timeout' | 'superseded';

export type TranslateEvent =
    | { type: 'progress'; translation: string }
    | { type: 'done'; translation: string; sourceLabel: string }
    | { type: 'error'; code: ErrorCode; message: string };

/** What the side panel is asked to translate. */
export type Handoff =
    | { kind: 'text'; text: string; target: LanguageCode }
    | { kind: 'image' | 'document'; name: string; mime: string; data: string };

export type Message =
    | { type: 'prepare-frame' }
    | { type: 'open-panel'; handoff?: Handoff }
    | { type: 'deliver'; handoff: Handoff }
    | { type: 'handoff-failed'; kind: Handoff['kind'] }
    | { type: 'sign-in' }
    | { type: 'take-sign-in' }
    | { type: 'take-handoff' }
    | { type: 'session'; signature: string };
