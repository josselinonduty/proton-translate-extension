import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';

import type { LanguageCode } from '../lib/languages';
import type { TranslateEvent } from '../lib/protocol';

export interface Translation {
    status: 'idle' | 'working' | 'done' | 'error';
    translation: string;
    sourceLabel?: string;
    error?: string;
}

export const useTranslation = () => {
    const [state, setState] = useState<Translation>({ status: 'idle', translation: '' });
    const port = useRef<ReturnType<typeof browser.runtime.connect>>(undefined);

    const translate = useCallback((text: string, target: LanguageCode) => {
        port.current?.disconnect();
        const next = browser.runtime.connect({ name: 'translate' });
        port.current = next;
        setState({ status: 'working', translation: '' });
        next.onMessage.addListener((event: TranslateEvent) => {
            if (event.type === 'progress') {
                setState({ status: 'working', translation: event.translation });
            } else if (event.type === 'done') {
                setState({ status: 'done', translation: event.translation, sourceLabel: event.sourceLabel });
            } else {
                setState({ status: 'error', translation: '', error: event.message });
            }
        });
        next.onDisconnect.addListener(() =>
            setState((current) =>
                current.status === 'working'
                    ? { status: 'error', translation: '', error: 'The extension restarted. Try again.' }
                    : current
            )
        );
        next.postMessage({ text, target });
    }, []);

    useEffect(() => () => port.current?.disconnect(), []);
    return { ...state, translate };
};
