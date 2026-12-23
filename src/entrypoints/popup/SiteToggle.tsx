import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import { loadSettings, setSiteButtons } from '../../lib/settings';
import { type BrowserName, siteOf } from '../../lib/site-buttons';

const browserName: BrowserName = import.meta.env.FIREFOX ? 'firefox' : navigator.userAgent.includes('Edg/') ? 'edge' : 'chrome';

/** Turns the on-page buttons off and on for the site of the current tab. */
export const SiteToggle = () => {
    const [state, setState] = useState<{ site?: string; isOn: boolean }>();

    useEffect(() => {
        void (async () => {
            // The address is readable thanks to the access to all sites: no `tabs` permission is needed.
            const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
            const site = siteOf(tab?.url, browserName);
            const { disabledSites } = await loadSettings();
            setState({ site, isOn: site !== undefined && !disabledSites.includes(site) });
        })();
    }, []);

    if (!state) {
        return null;
    }
    const { site, isOn } = state;
    // Some such pages, like local files, do have buttons: a switch shown off would be wrong there.
    if (!site) {
        return (
            <section class="surface site">
                <p class="muted">Buttons can’t be turned off for this page.</p>
            </section>
        );
    }

    return (
        <section class="surface site">
            <div>
                <p>
                    Proton Translate is {isOn ? 'enabled' : 'disabled'} on {site}
                </p>
                {!isOn && (
                    <p id="site-hint" class="muted">
                        Right-click items and keyboard shortcuts still work here.
                    </p>
                )}
            </div>
            <button
                type="button"
                role="switch"
                class="power"
                aria-checked={isOn}
                aria-label={`Enable Proton Translate on ${site}`}
                aria-describedby={isOn ? undefined : 'site-hint'}
                title={isOn ? 'Turn off' : 'Turn on'}
                onClick={() => {
                    setState({ site, isOn: !isOn });
                    void setSiteButtons(site, !isOn);
                }}
            >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                    <path d="M12 3v8M7 6.2a8 8 0 1 0 10 0" />
                </svg>
            </button>
        </section>
    );
};
