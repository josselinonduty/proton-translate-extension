import { useCallback, useEffect, useState } from 'preact/hooks';

import type { LanguageCode } from '../lib/languages';
import { loadSettings, saveSettings } from '../lib/settings';

/** The language to translate into: unknown until read, and remembered when changed. */
export const useTarget = () => {
    const [target, setTarget] = useState<LanguageCode>();
    useEffect(() => void loadSettings().then((settings) => setTarget(settings.target)), []);
    const change = useCallback((code: LanguageCode) => {
        setTarget(code);
        void saveSettings({ target: code });
    }, []);
    return [target, change] as const;
};
