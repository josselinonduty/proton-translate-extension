import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import '../../assets/ui.css';
import { LanguageSelect } from '../../lib/LanguageSelect';
import { type Settings, loadSettings, saveSettings } from '../../lib/settings';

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
        <main style="max-width:560px;margin:40px auto;padding:0 16px">
            <h1>Translate settings</h1>
            <p class="row">
                Translate selections into
                <LanguageSelect value={settings.target} onChange={(target) => update({ target })} />
            </p>
            <label class="row">
                <input
                    type="checkbox"
                    checked={settings.showIcon}
                    onChange={(event) => update({ showIcon: event.currentTarget.checked })}
                />
                Show a translate icon next to selected text
            </label>
            <h2>Shortcut</h2>
            <p>
                Translate the selection: <kbd>{shortcut || 'not set'}</kbd>. Change it at{' '}
                <code>chrome://extensions/shortcuts</code>, or in Firefox under Add-ons › ⚙ › Manage Extension
                Shortcuts.
            </p>
            <h2>Privacy</h2>
            <p>
                Text is sent to Proton Translate only when you ask for a translation, with your own session. The
                extension keeps no history. Each translation counts against your Proton plan’s monthly allowance.
            </p>
            <p class="muted">
                Unofficial community project, not affiliated with or endorsed by Proton AG. “Proton” and “Proton
                Translate” are trademarks of Proton AG.
            </p>
        </main>
    );
};

render(<Options />, document.getElementById('root')!);
