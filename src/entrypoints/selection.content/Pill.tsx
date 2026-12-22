import { Icon } from '../../ui/icons';

export type Notice =
    | { kind: 'working' }
    | { kind: 'done'; message: string }
    | { kind: 'error'; message: string; canRetry?: boolean };

interface Props {
    notice: Notice;
    onClose: () => void;
    onRetry: () => void;
}

/** Keeps the focus and the selection in the field while a button is pressed. */
const keepFocus = (event: Event) => event.preventDefault();

const CloseButton = ({ label, onClose }: { label: string; onClose: () => void }) => (
    <button type="button" class="icon-button" title={label} aria-label={label} onMouseDown={keepFocus} onClick={onClose}>
        <Icon name="close" />
    </button>
);

/** What is said beside the field whose selection is being replaced. */
export const Pill = ({ notice, onClose, onRetry }: Props) => {
    if (notice.kind === 'error') {
        return (
            <div class="surface error replace-error" role="alert">
                <span class="error-mark" aria-hidden="true">
                    !
                </span>
                <div>
                    <strong>The text wasn’t replaced</strong>
                    <p>{notice.message}</p>
                    {notice.canRetry && (
                        <button type="button" class="button outlined" onMouseDown={keepFocus} onClick={onRetry}>
                            Try again
                        </button>
                    )}
                </div>
                <CloseButton label="Close" onClose={onClose} />
            </div>
        );
    }
    return (
        <div class="pill">
            {notice.kind === 'working' ? (
                <>
                    <span class="spinner" />
                    <span class="pill-text" aria-hidden="true">
                        Translating…
                    </span>
                    <CloseButton label="Cancel translation" onClose={onClose} />
                </>
            ) : (
                <>
                    <span class="pill-mark">
                        <Icon name="check" />
                    </span>
                    <span class="pill-message" aria-hidden="true">
                        {notice.message}
                    </span>
                </>
            )}
        </div>
    );
};
