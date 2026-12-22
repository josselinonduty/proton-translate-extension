import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import '../../assets/ui.css';
import './popup.css';
import { LanguageSelect } from '../../lib/LanguageSelect';
import type { LanguageCode } from '../../lib/languages';
import { showPanel } from '../../lib/panel';
import { Result } from '../../lib/Result';
import { loadSettings, saveSettings } from '../../lib/settings';
import { useTranslation } from '../../lib/use-translation';

const Popup = () => {
    const [text, setText] = useState('');
    const [target, setTarget] = useState<LanguageCode>();
    const { translate, ...result } = useTranslation();
    const [windowId, setWindowId] = useState<number>();

    useEffect(() => {
        // Known ahead: asking at the time of the click would be too late to open the panel.
        void browser.windows.getCurrent().then((current) => setWindowId(current.id));
        void (async () => {
            const settings = await loadSettings();
            setTarget(settings.target);
            // Opened for a selection made where nothing can be drawn over the page.
            const { popupText } = await browser.storage.session.get('popupText');
            if (typeof popupText === 'string') {
                await browser.storage.session.remove('popupText');
                setText(popupText);
                translate(popupText, settings.target);
            }
        })();
    }, [translate]);

    if (!target) {
        return null;
    }

    const submit = () => text.trim() && translate(text.trim(), target);

    const openPanel = async () => {
        const shown = showPanel(windowId);
        if (text.trim()) {
            await browser.runtime.sendMessage({
                type: 'deliver',
                handoff: { kind: 'text', text: text.trim(), target },
            });
        }
        await shown;
        window.close();
    };

    return (
        <main>
            <textarea
                autoFocus
                aria-label="Text to translate"
                placeholder="Type or paste text"
                value={text}
                onInput={(event) => setText(event.currentTarget.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                        submit();
                    }
                }}
            />
            <div class="row">
                <LanguageSelect
                    value={target}
                    onChange={(code) => {
                        setTarget(code);
                        void saveSettings({ target: code });
                    }}
                />
                <button type="button" class="primary" title="Ctrl+Enter" disabled={!text.trim()} onClick={submit}>
                    Translate
                </button>
            </div>
            <Result {...result} />
            <div class="row footer">
                <button type="button" onClick={() => void openPanel()}>
                    Open side panel
                </button>
                <button type="button" onClick={() => void browser.runtime.openOptionsPage()}>
                    Settings
                </button>
            </div>
            <p class="muted">Unofficial community extension, not affiliated with Proton AG.</p>
        </main>
    );
};

render(<Popup />, document.getElementById('root')!);
