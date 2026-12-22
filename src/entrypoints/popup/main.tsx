import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import '../../assets/page.css';
import './popup.css';
import { sendMessage } from '../../lib/extension';
import { showPanel } from '../../lib/panel';
import { loadSettings } from '../../lib/settings';
import { Icon } from '../../ui/icons';
import { LanguagePicker } from '../../ui/LanguagePicker';
import { Logo } from '../../ui/Logo';
import { Result } from '../../ui/Result';
import { SiteToggle } from './SiteToggle';
import { textSize } from '../../ui/text-size';
import { useTarget } from '../../ui/use-target';
import { useTranslation } from '../../ui/use-translation';

const Popup = () => {
    const [text, setText] = useState('');
    const [target, setTarget] = useTarget();
    const { translate, ...result } = useTranslation();
    const [windowId, setWindowId] = useState<number>();

    useEffect(() => {
        // Known ahead: asking at the time of the click would be too late to open the panel.
        void browser.windows.getCurrent().then((current) => setWindowId(current.id));
        // Opened for a selection made where nothing can be drawn over the page.
        void (async () => {
            const { popupText } = await browser.storage.session.get('popupText');
            if (typeof popupText === 'string') {
                await browser.storage.session.remove('popupText');
                setText(popupText);
                translate(popupText, (await loadSettings()).target);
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
            await sendMessage({
                type: 'deliver',
                handoff: { kind: 'text', text: text.trim(), target },
            });
        }
        await shown;
        window.close();
    };

    return (
        <main>
            <header>
                <Logo />
                <span class="spacer" />
                <button type="button" class="icon-button" title="Open side panel" aria-label="Open side panel" onClick={() => void openPanel()}>
                    <Icon name="panel" />
                </button>
                <button
                    type="button"
                    class="icon-button"
                    title="Settings"
                    aria-label="Settings"
                    onClick={() => void browser.runtime.openOptionsPage()}
                >
                    <Icon name="settings" />
                </button>
            </header>
            <div class="surface">
                <LanguagePicker
                    value={target}
                    onChange={(code) => {
                        setTarget(code);
                        if (text.trim() && result.status !== 'idle') {
                            translate(text.trim(), code);
                        }
                    }}
                >
                    <textarea
                        autoFocus
                        class={textSize(Math.max(text.length, result.translation.length))}
                        aria-label="Text to translate"
                        placeholder="Type or paste text to translate"
                        value={text}
                        onInput={(event) => setText(event.currentTarget.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                                submit();
                            }
                        }}
                    />
                    <div class="submit">
                        <span class="muted">Ctrl+Enter</span>
                        <button type="button" class="button primary" disabled={!text.trim()} onClick={submit}>
                            Translate
                        </button>
                    </div>
                    <Result {...result} onRetry={submit} />
                </LanguagePicker>
            </div>
            <SiteToggle />
            <p class="muted">Unofficial community extension, not affiliated with Proton AG.</p>
        </main>
    );
};

render(<Popup />, document.getElementById('root')!);
