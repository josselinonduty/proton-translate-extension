import { useState } from 'preact/hooks';

import { type LanguageCode, LANGUAGES, displayName, searchLanguages } from '../lib/languages';
import { Icon } from './icons';

// The extension's own texts are in English, so the names are too.
export const languageName = (code: LanguageCode) => displayName(code, 'en');

const codes = (Object.keys(LANGUAGES) as LanguageCode[]).sort((a, b) =>
    languageName(a).localeCompare(languageName(b), 'en')
);

interface Props {
    value: LanguageCode;
    onPick: (code: LanguageCode) => void;
    onClose: () => void;
}

/** All the languages, with a search. */
export const LanguageList = ({ value, onPick, onClose }: Props) => {
    const [query, setQuery] = useState('');
    const found = searchLanguages(codes, query, languageName);

    return (
        <div
            class="picker"
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    event.stopPropagation();
                    event.preventDefault();
                    onClose();
                }
            }}
        >
            <div class="picker-search">
                <Icon name="search" />
                <input
                    type="search"
                    aria-label="Search language"
                    placeholder="Search language"
                    // Opened on purpose, to type in it.
                    ref={(input) => input?.focus({ preventScroll: true })}
                    value={query}
                    onInput={(event) => setQuery(event.currentTarget.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && found[0]) {
                            // Focus goes back to the button that opened the list: this key must not press it.
                            event.preventDefault();
                            onPick(found[0]);
                        }
                    }}
                />
            </div>
            <div class="picker-scroll">
                {!found.length && <p role="status">No language found</p>}
                <ul class="picker-list">
                    {found.map((code, index) => (
                        <li key={code}>
                            <button
                                type="button"
                                class="option"
                                data-code={code}
                                data-default={query && index === 0 ? '' : undefined}
                                aria-pressed={code === value}
                                onClick={() => onPick(code)}
                            >
                                <span class="mark">{code === value && <Icon name="check" />}</span>
                                {languageName(code)}
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
};
