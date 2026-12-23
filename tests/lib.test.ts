import { describe, expect, it } from 'vitest';

import { allowFramingBy } from '../src/background/csp';
import { fileNameFor } from '../src/background/fetch-file';
import { fromBase64, toBase64 } from '../src/lib/base64';
import { displayName, languageIn, normalizeLanguage, searchLanguages, swapTarget, withRecent } from '../src/lib/languages';
import { comparable, placeBeside, splice, toSingleLine, trimmedBounds } from '../src/lib/replacement';
import { BUTTON_SIZE, contains, insideSpot, intersect, outsideSpots, overlaps } from '../src/lib/button-spot';
import { parseSettings } from '../src/lib/settings';

describe('allowFramingBy', () => {
    it('replaces who may frame the page and keeps the rest of the policy', () => {
        const policy = "default-src 'self'; script-src 'self'; frame-ancestors https://mail.proton.me; object-src 'none';";
        expect(allowFramingBy(policy, 'chrome-extension://abc')).toBe(
            "default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors chrome-extension://abc"
        );
    });
});

describe('languages', () => {
    it.each([
        ['fr-FR', 'fr'],
        ['en-GB', 'en-GB'],
        ['pt-BR', 'pt-BR'],
        ['zh-TW', 'zh-Hant'],
        ['zh-CN', 'zh-Hans'],
        ['xx', 'en'],
    ])('reads the browser language %s as %s', (raw, code) => {
        expect(normalizeLanguage(raw)).toBe(code);
    });

    it('names a language in the given locale', () => {
        expect(displayName('de', 'fr')).toBe('allemand');
    });
});

describe('language bar', () => {
    it('adds a new language first and leaves a known one where it is', () => {
        expect(withRecent(['fr', 'en', 'es'], 'de')).toEqual(['de', 'fr', 'en']);
        expect(withRecent(['fr', 'en', 'es'], 'es')).toEqual(['fr', 'en', 'es']);
    });

    it('lists names starting with the search first', () => {
        const name = (code: string) => displayName(code as 'en', 'en');
        expect(searchLanguages(['id', 'en', 'de'], 'en', name)).toEqual(['en', 'id', 'de'].filter((c) => name(c).toLowerCase().includes('en')));
    });
});

describe('files', () => {
    it('keeps a name that has an extension', () => {
        expect(fileNameFor('https://a.test/d/My%20file.pdf?x=1', 'application/pdf')).toBe('My file.pdf');
    });

    it('adds the extension of the type when the address has none', () => {
        expect(fileNameFor('https://a.test/img/42', 'image/png')).toBe('42.png');
        expect(fileNameFor('data:image/png;base64,AA==', 'image/png')).toBe('file.png');
    });

    it('encodes bytes past the size of one chunk', () => {
        const bytes = new Uint8Array(100_000).map((_, index) => index % 251);
        expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
        expect(fromBase64(toBase64(bytes))).toEqual(bytes);
    });
});

describe('settings', () => {
    it('shows the field button unless it was turned off', () => {
        expect(parseSettings({}, 'fr-FR').showFieldButton).toBe(true);
        expect(parseSettings({ showFieldButton: false }, 'fr-FR').showFieldButton).toBe(false);
    });

    it('writes in English unless told otherwise, whatever the browser speaks', () => {
        expect(parseSettings({}, 'fr-FR')).toMatchObject({ target: 'fr', writeIn: 'en' });
        expect(parseSettings({ writeIn: 'xx' }, 'fr-FR').writeIn).toBe('en');
        expect(parseSettings({ writeIn: 'de' }, 'fr-FR').writeIn).toBe('de');
    });
});

describe('replacement', () => {
    it('leaves the space around the selection out of it', () => {
        expect(trimmedBounds('a  bonjour \n z', 1, 13)).toEqual([3, 10]);
        expect(trimmedBounds('a   b', 1, 4)).toBeUndefined();
    });

    it('puts the translation in place of the selection only', () => {
        expect(splice('one deux three', 4, 8, 'two')).toBe('one two three');
    });

    it('turns line breaks into one space for a single line field', () => {
        expect(toSingleLine('one \n\n two\r\nthree')).toBe('one two three');
    });

    it('compares what an editor shows whatever it did to the spaces', () => {
        expect(comparable('a\u00A0b\n\u200Bc\uFEFF')).toBe(comparable('a b c'));
    });

    const viewport = { width: 800, height: 600 };
    const size = { width: 100, height: 36 };

    it('places a notice under its anchor, on the side asked for', () => {
        const anchor = { top: 100, bottom: 120, left: 200, right: 500 };
        expect(placeBeside(anchor, 'left', size, viewport)).toEqual({ x: 200, y: 126 });
        expect(placeBeside(anchor, 'right', size, viewport)).toEqual({ x: 400, y: 126 });
    });

    it('goes over the anchor when there is no room under it, and stays in the window', () => {
        expect(placeBeside({ top: 560, bottom: 580, left: 790, right: 795 }, 'left', size, viewport)).toEqual({
            x: 692,
            y: 518,
        });
        expect(placeBeside({ top: -200, bottom: -180, left: -50, right: 0 }, 'left', size, viewport)).toEqual({
            x: 8,
            y: 8,
        });
    });
});

describe('field button', () => {
    const field = { left: 100, top: 100, right: 500, bottom: 200 };

    it('sits in the bottom right corner, clear of the scrollbar and the resize grip', () => {
        expect(insideSpot(field, 0, 0)).toMatchObject({ right: 496, bottom: 196 });
        expect(insideSpot(field, 15, 18)).toMatchObject({ right: 481, bottom: 182 });
    });

    it('is otherwise under, beside or over the field, never on it', () => {
        const spots = outsideSpots(field);
        expect(spots.map(({ left, top }) => [left, top])).toEqual([[472, 204], [504, 172], [472, 68]]);
        for (const spot of spots) {
            expect(overlaps(spot, field)).toBe(false);
            expect(spot.right - spot.left).toBe(BUTTON_SIZE);
        }
    });

    it('knows what is visible of a field, and what fits in it', () => {
        const visible = intersect(field, { left: 0, top: 0, right: 300, bottom: 600 });
        expect(visible).toEqual({ left: 100, top: 100, right: 300, bottom: 200 });
        expect(contains(visible, insideSpot(visible, 0, 0))).toBe(true);
        expect(contains(visible, insideSpot(field, 0, 0))).toBe(false);
    });
});

describe('languageIn', () => {
    it.each([
        ['French (detected)', 'en', 'fr'],
        ['British English (detected)', 'en', 'en-GB'],
        ['Chinese (Traditional) (detected)', 'en', 'zh-Hant'],
        [`${displayName('de', 'fr')} (détecté)`, 'fr', 'de'],
        ['Auto', 'en', undefined],
        ['', 'en', undefined],
        ['Klingon (detected)', 'en', undefined],
        ['Low German (detected)', 'en', undefined],
    ])('reads “%s” in %s', (label, locale, code) => {
        expect(languageIn(label, locale)).toBe(code);
    });
});

describe('swapTarget', () => {
    const done = { status: 'done', text: 'Bonjour', source: 'fr' } as const;

    it('is the source of a finished translation, whatever the space around its text', () => {
        expect(swapTarget(done, ' Bonjour\n', 'en')).toBe('fr');
        expect(swapTarget({ ...done, text: 'Bonjour\n' }, 'Bonjour', 'en')).toBe('fr');
    });

    it.each([
        ['while translating', { status: 'working' }, 'Bonjour', 'en'],
        ['with an unknown source', { ...done, source: undefined }, 'Bonjour', 'en'],
        ['when the source is already the target', done, 'Bonjour', 'fr'],
        ['once the text is edited', done, 'Bonjour !', 'en'],
    ] as const)('is none %s', (_, result, text, target) => {
        expect(swapTarget(result, text, target)).toBeUndefined();
    });
});
