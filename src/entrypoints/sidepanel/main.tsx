import { render } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import '../../assets/ui.css';
import './sidepanel.css';
import { PANEL_URL } from '../../lib/protocol';

const Panel = () => {
    const [frame, setFrame] = useState<number>();
    const [notice, setNotice] = useState<string>();

    const load = useCallback(async () => {
        setNotice(undefined);
        const ready = await browser.runtime.sendMessage({ type: 'prepare-frame' });
        if (ready) {
            setFrame(Date.now());
        } else {
            setNotice('Proton Translate could not be reached. Check your connection, then reload.');
        }
    }, []);

    useEffect(() => {
        void load();
        void browser.storage.session.get('panelError').then(({ panelError }) => {
            if (typeof panelError === 'string') {
                setNotice(panelError);
                void browser.storage.session.remove('panelError');
            }
        });
        const onMessage = (message: { type?: string; kind?: string }) => {
            if (message.type === 'reload-panel') {
                void load();
            } else if (message.type === 'handoff-failed') {
                setNotice(
                    message.kind === 'text'
                        ? 'The text could not be added. Paste it into the box below.'
                        : 'Images and documents need a Proton account. Sign in, then try again.'
                );
            }
        };
        const onStorage = (changes: Record<string, { newValue?: unknown }>) => {
            if (typeof changes.panelError?.newValue === 'string') {
                setNotice(changes.panelError.newValue);
                void browser.storage.session.remove('panelError');
            }
        };
        browser.runtime.onMessage.addListener(onMessage);
        browser.storage.session.onChanged.addListener(onStorage);
        return () => {
            browser.runtime.onMessage.removeListener(onMessage);
            browser.storage.session.onChanged.removeListener(onStorage);
        };
    }, [load]);

    return (
        <>
            <header class="row">
                <span class="muted grow">Unofficial community extension</span>
                <button type="button" onClick={() => void browser.runtime.sendMessage({ type: 'sign-in' })}>
                    Sign in
                </button>
                <button type="button" title="Reload" aria-label="Reload" onClick={() => void load()}>
                    ↻
                </button>
            </header>
            {notice && (
                <p class="notice" role="alert">
                    {notice}
                </p>
            )}
            {frame !== undefined && (
                <iframe
                    key={frame}
                    src={PANEL_URL}
                    title="Proton Translate"
                    allow="clipboard-write; microphone"
                />
            )}
        </>
    );
};

render(<Panel />, document.getElementById('root')!);
