import { render } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import '../../assets/page.css';
import './sidepanel.css';
import { sendMessage } from '../../lib/extension';
import { type Message, PANEL_URL } from '../../lib/protocol';
import { Icon } from '../../ui/icons';

const Panel = () => {
    const [frame, setFrame] = useState<number>();
    const [notice, setNotice] = useState<string>();

    const load = useCallback(async () => {
        setNotice(undefined);
        const ready = await sendMessage({ type: 'prepare-frame' });
        if (ready) {
            setFrame(Date.now());
        } else {
            setNotice('Proton Translate could not be reached. Check your connection, then reload.');
        }
    }, []);

    useEffect(() => {
        void load();
        /** Left by the background for whichever panel is, or gets, opened. */
        const showError = (error: unknown) => {
            if (typeof error === 'string') {
                setNotice(error);
                void browser.storage.session.remove('panelError');
            }
        };
        void browser.storage.session.get('panelError').then(({ panelError }) => showError(panelError));
        const onMessage = (message: Message) => {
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
        const onStorage = (changes: Record<string, { newValue?: unknown }>) => showError(changes.panelError?.newValue);
        browser.runtime.onMessage.addListener(onMessage);
        browser.storage.session.onChanged.addListener(onStorage);
        return () => {
            browser.runtime.onMessage.removeListener(onMessage);
            browser.storage.session.onChanged.removeListener(onStorage);
        };
    }, [load]);

    return (
        <>
            {notice && (
                <div class="notice" role="alert">
                    <span>{notice}</span>
                    <button type="button" class="icon-button" title="Reload" aria-label="Reload" onClick={() => void load()}>
                        <Icon name="reload" />
                    </button>
                </div>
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
