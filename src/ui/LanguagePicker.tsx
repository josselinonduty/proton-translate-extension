import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { type LanguageCode, withRecent } from '../lib/languages';
import { loadSettings, saveSettings } from '../lib/settings';
import { Icon } from './icons';
import { LanguageList, languageName } from './LanguageList';

interface Props {
    value: LanguageCode;
    onChange: (code: LanguageCode) => void;
    /** What the chosen language is for, as screen readers say it. */
    label?: string;
    /** What the bar ends with, such as a close button. */
    end?: ComponentChildren;
    /** What is under the bar. The list of all languages takes its place while open. */
    children?: ComponentChildren;
}

export const LanguagePicker = ({ value, onChange, label = 'Translate to', end, children }: Props) => {
    const [recent, setRecent] = useState<LanguageCode[]>([value]);
    const [isOpen, setOpen] = useState(false);
    const tabs = useRef<HTMLDivElement>(null);
    const more = useRef<HTMLButtonElement>(null);

    /** Fades the ends of the row that have more beyond them. */
    const fade = () => {
        const row = tabs.current;
        if (row) {
            row.toggleAttribute('data-before', row.scrollLeft > 1);
            row.toggleAttribute('data-after', row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
        }
    };
    useEffect(() => {
        const row = tabs.current;
        const chosen = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (row && chosen) {
            // Not scrollIntoView: in the card it would scroll the page too.
            const [outer, inner] = [row.getBoundingClientRect(), chosen.getBoundingClientRect()];
            row.scrollLeft += Math.max(0, inner.right - outer.right) + Math.min(0, inner.left - outer.left);
        }
        fade();
    }, [value, recent]);

    const closeList = () => {
        setOpen(false);
        more.current?.focus({ preventScroll: true });
    };

    useEffect(() => {
        void loadSettings().then((settings) => setRecent(withRecent(settings.recent, value)));
    }, [value]);

    const pick = (code: LanguageCode) => {
        if (isOpen) {
            closeList();
        }
        const next = withRecent(recent, code);
        setRecent(next);
        void saveSettings({ recent: next });
        if (code !== value) {
            onChange(code);
        }
    };

    return (
        <>
            <div class="languages">
                <div class="tabs" role="group" aria-label={label} ref={tabs} onScroll={fade}>
                    {recent.map((code) => (
                        <button type="button" key={code} class="tab" aria-pressed={code === value} onClick={() => pick(code)}>
                            {languageName(code)}
                        </button>
                    ))}
                </div>
                <button
                    ref={more}
                    type="button"
                    class="icon-button more"
                    aria-label="All languages"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(!isOpen)}
                >
                    <Icon name="chevron" />
                </button>
                <div class="bar-end">{end}</div>
            </div>
            {isOpen ? <LanguageList value={value} onPick={pick} onClose={closeList} /> : children}
        </>
    );
};
