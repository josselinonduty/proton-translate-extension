import { useEffect, useState } from 'preact/hooks';

import type { Translation } from './use-translation';

export const Result = ({ status, translation, sourceLabel, error }: Translation) => {
    const [copied, setCopied] = useState(false);
    useEffect(() => setCopied(false), [translation]);

    if (status === 'error') {
        return (
            <p class="error" role="alert">
                {error}
            </p>
        );
    }
    if (status === 'idle') {
        return null;
    }
    return (
        <div class="result">
            <div class="muted">{status === 'working' ? 'Translating…' : sourceLabel}</div>
            <div class="output" dir="auto" aria-live="polite">
                {translation}
            </div>
            <button
                type="button"
                disabled={status !== 'done'}
                onClick={() => void navigator.clipboard.writeText(translation).then(() => setCopied(true))}
            >
                {copied ? 'Copied' : 'Copy'}
            </button>
        </div>
    );
};
