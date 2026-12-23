/** Codes and English names from Proton Translate's `translationSpec.json` (GPL-3.0). */
export const LANGUAGES = {
    af: 'Afrikaans', am: 'Amharic', ar: 'Arabic', az: 'Azerbaijani', be: 'Belarusian', bg: 'Bulgarian', bn: 'Bangla',
    bs: 'Bosnian', ca: 'Catalan', cs: 'Czech', cy: 'Welsh', da: 'Danish', de: 'German', el: 'Greek', en: 'English',
    'en-GB': 'British English', es: 'Spanish', et: 'Estonian', eu: 'Basque', fa: 'Persian', fi: 'Finnish',
    fr: 'French', ga: 'Irish', gl: 'Galician', gu: 'Gujarati', he: 'Hebrew', hi: 'Hindi', hr: 'Croatian',
    hu: 'Hungarian', hy: 'Armenian', id: 'Indonesian', is: 'Icelandic', it: 'Italian', ja: 'Japanese',
    ka: 'Georgian', kk: 'Kazakh', km: 'Khmer', kn: 'Kannada', ko: 'Korean', lt: 'Lithuanian', lv: 'Latvian',
    mk: 'Macedonian', ml: 'Malayalam', mn: 'Mongolian', mr: 'Marathi', ms: 'Malay', my: 'Burmese', ne: 'Nepali',
    nl: 'Dutch', no: 'Norwegian', pa: 'Punjabi', pl: 'Polish', ps: 'Pashto', pt: 'Portuguese',
    'pt-BR': 'Brazilian Portuguese', ro: 'Romanian', ru: 'Russian', si: 'Sinhala', sk: 'Slovak', sl: 'Slovenian',
    sq: 'Albanian', sr: 'Serbian', sv: 'Swedish', sw: 'Swahili', ta: 'Tamil', te: 'Telugu', th: 'Thai',
    tl: 'Filipino', tr: 'Turkish', uk: 'Ukrainian', ur: 'Urdu', uz: 'Uzbek', vi: 'Vietnamese',
    'zh-Hans': 'Chinese (Simplified)', 'zh-Hant': 'Chinese (Traditional)',
} as const;

export type LanguageCode = keyof typeof LANGUAGES;

export const isLanguageCode = (value: unknown): value is LanguageCode =>
    typeof value === 'string' && Object.hasOwn(LANGUAGES, value);

export const normalizeLanguage = (raw: string): LanguageCode => {
    const [base, ...subtags] = raw.replace(/_/g, '-').split('-');
    if (isLanguageCode(raw)) {
        return raw;
    }
    if (base === 'zh') {
        return subtags.some((tag) => ['hant', 'tw', 'hk', 'mo'].includes(tag.toLowerCase())) ? 'zh-Hant' : 'zh-Hans';
    }
    return isLanguageCode(base) ? base : 'en';
};

/** Named the way the site names it in `locale`, so that its picker can be searched by name. */
export const displayName = (code: LanguageCode, locale: string): string => {
    try {
        const names = new Intl.DisplayNames([locale, 'en'], {
            type: 'language',
            languageDisplay: 'standard',
            style: 'short',
            fallback: 'none',
        });
        return names.of(code) ?? LANGUAGES[code];
    } catch {
        return LANGUAGES[code];
    }
};

/** The language that `label` names, as in “French (detected)”. Unknown for “Auto” and for languages not listed. */
export const languageIn = (label: string, locale: string): LanguageCode | undefined => {
    const lower = label.toLowerCase();
    let found: LanguageCode | undefined;
    let length = 0;
    for (const code of Object.keys(LANGUAGES) as LanguageCode[]) {
        for (const name of [displayName(code, locale), LANGUAGES[code]]) {
            // From the start, as “Low German” is not German. The longest wins: a name can begin another one.
            if (name.length > length && lower.startsWith(name.toLowerCase())) {
                found = code;
                length = name.length;
            }
        }
    }
    return found;
};

/** Whether the text box no longer holds what was translated. */
export const isStale = (result: { status: string; text?: string }, text: string): boolean =>
    result.status === 'done' && result.text?.trim() !== text.trim();

/** The target that reverses a translation. None until it is done, or once the text box no longer holds what was translated. */
export const swapTarget = (
    result: { status: string; text?: string; source?: LanguageCode },
    text: string,
    target: LanguageCode,
): LanguageCode | undefined =>
    result.status === 'done' && !isStale(result, text) && result.source !== target ? result.source : undefined;

/** The tabs of the language bar. A language already there keeps its place, so tabs don't move under the pointer. */
export const withRecent = (recent: LanguageCode[], code: LanguageCode, size = 3): LanguageCode[] =>
    recent.includes(code) ? recent : [code, ...recent].slice(0, size);

/** Names that start with what is typed come first: Enter picks the first. */
export const searchLanguages = (
    codes: LanguageCode[],
    query: string,
    name: (code: LanguageCode) => string
): LanguageCode[] => {
    const typed = query.trim().toLowerCase();
    if (!typed) {
        return codes;
    }
    const found = codes.filter((code) => name(code).toLowerCase().includes(typed));
    const starts = (code: LanguageCode) => name(code).toLowerCase().startsWith(typed);
    return [...found.filter(starts), ...found.filter((code) => !starts(code))];
};
