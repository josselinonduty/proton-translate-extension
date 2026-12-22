import { useEffect, useRef } from 'preact/hooks';

import { sendMessage } from '../../lib/extension';
import { Icon } from '../../ui/icons';
import { LanguagePicker } from '../../ui/LanguagePicker';
import { Result } from '../../ui/Result';
import { useTarget } from '../../ui/use-target';
import { useTranslation } from '../../ui/use-translation';

export const Card = ({ text, onClose }: { text: string; onClose: () => void }) => {
    const [target, setTarget] = useTarget();
    const { translate, ...result } = useTranslation();
    const card = useRef<HTMLDivElement>(null);
    const isShown = Boolean(target);

    // Focus goes to the card: it is at the end of the page, a long way to Tab to.
    useEffect(() => card.current?.focus({ preventScroll: true }), [isShown]);

    useEffect(() => {
        if (target) {
            translate(text, target);
        }
    }, [text, target, translate]);

    if (!target) {
        return null;
    }

    const openPanel = () => {
        void sendMessage({ type: 'open-panel', handoff: { kind: 'text', text, target } });
        onClose();
    };

    return (
        <div class="card surface" role="dialog" aria-label="Translation" tabIndex={-1} ref={card}>
            <LanguagePicker
                value={target}
                onChange={setTarget}
                end={
                    <>
                        <button type="button" class="icon-button" title="Open in side panel" aria-label="Open in side panel" onClick={openPanel}>
                            <Icon name="panel" />
                        </button>
                        <button type="button" class="icon-button" title="Close" aria-label="Close" onClick={onClose}>
                            <Icon name="close" />
                        </button>
                    </>
                }
            >
                <Result {...result} onRetry={() => translate(text, target)} />
            </LanguagePicker>
        </div>
    );
};
