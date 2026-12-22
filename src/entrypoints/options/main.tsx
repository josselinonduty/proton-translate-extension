import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import '../../assets/page.css';
import './options.css';
import { type Settings, loadSettings, saveSettings } from '../../lib/settings';
import { LanguagePicker } from '../../ui/LanguagePicker';
import { Logo } from '../../ui/Logo';

const Options = () => {
    const [settings, setSettings] = useState<Settings>();
    const [shortcut, setShortcut] = useState<string>();

    useEffect(() => {
        void loadSettings().then(setSettings);
        void browser.commands
            .getAll()
            .then((commands) => setShortcut(commands.find((c) => c.name === 'translate-selection')?.shortcut));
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
                <span class="muted">Community extension settings</span>
            </header>
            <section class="surface">
                <h2>Translate selections into</h2>
                <LanguagePicker value={settings.target} onChange={(target) => update({ target })} />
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
            </section>
            <section class="surface padded">
                <h2>Shortcut</h2>
                <p>
                    Translate the selection: <kbd>{shortcut || 'not set'}</kbd>. Change it at{' '}
                    <code>chrome://extensions/shortcuts</code>, or in Firefox under Add-ons › ⚙ › Manage Extension
                    Shortcuts.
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
