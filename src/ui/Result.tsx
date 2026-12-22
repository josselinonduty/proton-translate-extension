import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { Icon } from './icons';
import { textSize } from './text-size';
import type { Translation } from './use-translation';

interface Props extends Translation {
    onRetry: () => void;
    end?: ComponentChildren;
}

export const Result = ({ status, translation, sourceLabel, error, onRetry, end }: Props) => {
    const [copied, setCopied] = useState(false);
    useEffect(() => setCopied(false), [translation]);
    const isWorking = status === 'working';

    return (
        <>
            {/* Always there, so that what changes in it is announced, and only once a translation is whole. */}
            <div class="hidden-status" role="status">
                {copied ? 'Copied' : isWorking ? 'Translating' : status === 'done' ? translation : ''}
            </div>
            {status === 'error' && (
                <div class="error" role="alert">
                    <span class="error-mark" aria-hidden="true">
                        !
                    </span>
                    <div>
                        <strong>The translation couldn’t be completed</strong>
                        <p>{error}</p>
                        <button type="button" class="button outlined" onClick={onRetry}>
                            Try again
                        </button>
                    </div>
                </div>
            )}
            {(isWorking || status === 'done') && (
                <div class="result">
                    <div class={`output ${textSize(translation.length)}`} dir="auto" aria-busy={isWorking} data-working={isWorking ? '' : undefined}>
                        {translation}
                    </div>
                    <div class="actions">
                        {isWorking ? (
                            <>
                                <span class="spinner" />
                                <span class="muted">Translating…</span>
                            </>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    class="icon-button"
                                    title={copied ? 'Copied' : 'Copy'}
                                    aria-label="Copy translation"
                                    onClick={() => void navigator.clipboard.writeText(translation).then(() => setCopied(true))}
                                >
                                    <Icon name={copied ? 'check' : 'copy'} />
                                </button>
                                <span class="muted">{copied ? 'Copied' : sourceLabel}</span>
                            </>
                        )}
                        <span class="spacer" />
                        {end}
                    </div>
                </div>
            )}
        </>
    );
};
