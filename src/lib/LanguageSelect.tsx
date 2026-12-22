import { type LanguageCode, LANGUAGES, displayName } from './languages';

// The extension's own texts are in English, so the names are too.
const locale = 'en';
const options = (Object.keys(LANGUAGES) as LanguageCode[])
    .map((code) => ({ code, name: displayName(code, locale) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));

export const LanguageSelect = ({ value, onChange }: { value: LanguageCode; onChange: (code: LanguageCode) => void }) => (
    <select
        aria-label="Translate to"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value as LanguageCode)}
    >
        {options.map(({ code, name }) => (
            <option key={code} value={code}>
                {name}
            </option>
        ))}
    </select>
);
