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
    // Some such pages, like local files, do have buttons: an unticked box would be wrong there.
    if (!site) {
        return (
            <section class="surface site">
                <p class="muted">Buttons can’t be turned off for this page.</p>
            </section>
        );
    }

    return (
        <section class="surface site">
            <label>
                <input
                    type="checkbox"
                    checked={isOn}
                    aria-describedby={isOn ? undefined : 'site-hint'}
                    onChange={(event) => {
                        const { checked } = event.currentTarget;
                        setState({ site, isOn: checked });
                        void setSiteButtons(site, checked);
                    }}
                />
                <span>Show buttons on {site}</span>
            </label>
            {!isOn && (
                <p id="site-hint" class="muted">
                    Right-click items and keyboard shortcuts still work here.
                </p>
            )}
        </section>
    );
};
