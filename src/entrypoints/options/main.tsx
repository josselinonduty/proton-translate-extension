import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import '../../assets/page.css';
import './options.css';
import { type Settings, loadSettings, saveSettings } from '../../lib/settings';
import { LanguagePicker } from '../../ui/LanguagePicker';
import { Logo } from '../../ui/Logo';
import { DisabledSites } from './DisabledSites';

const Options = () => {
    const [settings, setSettings] = useState<Settings>();
    const [shortcuts, setShortcuts] = useState<Record<string, string | undefined>>({});

    useEffect(() => {
        void loadSettings().then(setSettings);
        void browser.commands
            .getAll()
            .then((commands) => setShortcuts(Object.fromEntries(commands.map((c) => [c.name, c.shortcut]))));
    }, []);

    if (!settings) {
        return null;
    }
    const update = (change: Partial<Settings>) => {
        setSettings({ ...settings, ...change });
        void saveSettings(change);
    };

    return (
        <main>
            <header>
                <Logo height={28} />
                <span class="muted">Extension settings</span>
            </header>
            <section class="surface">
                <h2>Translate selections into</h2>
                <LanguagePicker value={settings.target} onChange={(target) => update({ target })} />
            </section>
            <section class="surface">
                <h2>Write in</h2>
                <p class="muted hint">The language “Replace selection with translation” turns your text into.</p>
                <LanguagePicker label="Write in" value={settings.writeIn} onChange={(writeIn) => update({ writeIn })} />
            </section>
            <section class="surface padded">
                <label>
                    <input
                        type="checkbox"
                        checked={settings.showIcon}
                        onChange={(event) => update({ showIcon: event.currentTarget.checked })}
                    />
                    Show a translate icon next to selected text
                </label>
                <label>
                    <input
                        type="checkbox"
                        checked={settings.showFieldButton}
                        onChange={(event) => update({ showFieldButton: event.currentTarget.checked })}
                    />
                    Show a translate button in text fields
                </label>
            </section>
            <DisabledSites />
            <section class="surface padded">
                <h2>Shortcuts</h2>
                <p>
                    Translate the selection: <kbd>{shortcuts['translate-selection'] || 'not set'}</kbd>
                </p>
                <p>
                    Replace it with its translation: <kbd>{shortcuts['replace-selection'] || 'not set'}</kbd>
                </p>
                <p>
                    Change them at <code>chrome://extensions/shortcuts</code>, or in Firefox under Add-ons › ⚙ › Manage
                    Extension Shortcuts.
                </p>
            </section>
            <section class="surface padded">
                <h2>Privacy</h2>
                <p>
                    Text is sent to Proton Translate only when you ask for a translation, with your own session. The
                    extension keeps no history. Each translation counts against your Proton plan’s monthly allowance.
                </p>
            </section>
            <p class="muted">
                Unofficial community project, not affiliated with or endorsed by Proton AG. The names, logo and icon of
                Proton Translate belong to Proton AG.
            </p>
        </main>
    );
};

render(<Options />, document.getElementById('root')!);
