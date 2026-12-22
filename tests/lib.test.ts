import { describe, expect, it } from 'vitest';

import { allowFramingBy } from '../src/background/csp';
import { fileNameFor } from '../src/background/fetch-file';
import { fromBase64, toBase64 } from '../src/lib/base64';
import { displayName, normalizeLanguage, searchLanguages, withRecent } from '../src/lib/languages';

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
