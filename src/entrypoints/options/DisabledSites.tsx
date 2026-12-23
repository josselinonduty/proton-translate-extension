import { useEffect, useRef, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import { loadSettings, setSiteButtons } from '../../lib/settings';

/** The sites whose buttons were turned off in the popup, each of which can be given them back. */
export const DisabledSites = () => {
    const [sites, setSites] = useState<string[]>();
    const [status, setStatus] = useState('');
    const section = useRef<HTMLElement>(null);
    /** The row to focus once the removed one is gone. */
    const focusNext = useRef<number>(undefined);

    useEffect(() => {
        const load = () => void loadSettings().then(({ disabledSites }) => setSites(disabledSites.toSorted()));
        const onChange = (changes: Record<string, unknown>) => 'disabledSites' in changes && load();
        browser.storage.local.onChanged.addListener(onChange);
        load();
        return () => browser.storage.local.onChanged.removeListener(onChange);
    }, []);

    useEffect(() => {
        const index = focusNext.current;
        if (index === undefined || !section.current) {
            return;
        }
        focusNext.current = undefined;
        const buttons = section.current.querySelectorAll('button');
        (buttons[Math.min(index, buttons.length - 1)] ?? section.current.querySelector('h2'))?.focus();
    }, [sites]);

    if (!sites) {
        return null;
    }
    const remove = async (site: string, index: number) => {
        focusNext.current = index;
        await setSiteButtons(site, true);
        setStatus(`Buttons are on again for ${site}.`);
    };

    return (
        <section class="surface padded" ref={section}>
            <h2 tabIndex={-1}>Sites with buttons turned off</h2>
            {sites.length === 0 ? (
                <p class="muted">None. To turn buttons off for a site, open the toolbar popup while you’re on it.</p>
            ) : (
                <>
                    <p class="muted">Right-click items and keyboard shortcuts still work on these sites.</p>
                    <ul class="sites">
                        {sites.map((site, index) => (
                            <li key={site}>
                                <span>{site}</span>
                                <button
                                    type="button"
                                    class="button outlined"
                                    aria-label={`Remove ${site}`}
                                    onClick={() => void remove(site, index)}
                                >
                                    Remove
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            <p class="hidden-status" role="status">
                {status}
            </p>
        </section>
    );
};
