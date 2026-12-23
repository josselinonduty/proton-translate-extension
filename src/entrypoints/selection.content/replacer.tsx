/** One replacement at a time in each frame: from the trigger to the last word said about it. */
import { render } from 'preact';
import { browser } from 'wxt/browser';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import type { TranslateEvent, TranslateRequest } from '../../lib/protocol';
import { placeBeside } from '../../lib/replacement';
import { loadSettings } from '../../lib/settings';
import { type Anchor, type Ineligible, type Outcome, type Target, findSelection, focusedAnchor, moveTo, selectWholeField, takeTarget } from './field';
import { type Notice, Pill } from './Pill';
import { loadFont } from './styles';

const PROBLEMS: Record<Ineligible | Exclude<Outcome, 'replaced' | 'same' | 'cancelled'>, string> = {
    'nothing-selected': 'Select the text you want to replace first.',
    'not-editable': 'Only text in an editable field can be replaced.',
    password: 'Passwords are never translated.',
    unsupported: 'This kind of field doesn’t allow replacing text.',
    changed: 'The text changed while it was being translated.',
    left: 'You left the field before the translation was ready.',
    removed: 'The field is no longer on the page.',
    rejected: 'This editor didn’t accept the translation.',
    'too-long': 'The translation is too long for this field.',
};
const UNDO = `${/Mac/.test(navigator.platform) ? '⌘Z' : 'Ctrl+Z'} to undo`;
const SAME = 'Nothing to replace: the translation is the same as your text.';
const MODIFIERS = ['Alt', 'AltGraph', 'Control', 'Meta', 'Shift'];

/** Where to show a notice when there is no field to show it beside. */
const selectionAnchor = (): Anchor => {
    const selection = getSelection();
    const isSelected = selection?.rangeCount && !selection.isCollapsed;
    const rect = isSelected ? selection.getRangeAt(0).getBoundingClientRect() : undefined;
    return rect?.width ? { rect, align: 'left' } : { rect: new DOMRect(innerWidth / 2, 2, 0, 0), align: 'left' };
};

export const createReplacer = (
    ctx: ContentScriptContext,
    mount: (container: HTMLElement) => void,
    release: () => void
) => {
    const container = document.createElement('div');
    container.className = 'pt-root';
    // Stays while the pill comes and goes, so that what changes in it is announced.
    const status = document.createElement('div');
    status.className = 'hidden-status';
    status.setAttribute('role', 'status');
    const view = document.createElement('div');
    container.append(status, view);

    let notice: Notice | undefined;
    let target: Target | undefined;
    let port: ReturnType<typeof browser.runtime.connect> | undefined;
    let anchor: Anchor | undefined;
    /** A whole field is not left selected: the user did not select it. */
    let isWholeField = false;
    /** Changes with everything that happens, so that what was started before knows it is out of date. */
    let run = 0;
    let timer: number | undefined;

    const place = () => {
        if (!notice) {
            return;
        }
        // Kept from before when the field is gone.
        anchor = target?.anchor() ?? anchor ?? selectionAnchor();
        const { offsetWidth: width, offsetHeight: height } = container;
        const viewport = { width: innerWidth, height: innerHeight };
        const { x, y } = placeBeside(anchor.rect, anchor.align, { width, height }, viewport);
        moveTo(container, x, y);
    };
    new ResizeObserver(place).observe(container);

    let isPlacing = false;
    const follow = () => {
        if (notice && !isPlacing) {
            isPlacing = true;
            ctx.requestAnimationFrame(() => {
                isPlacing = false;
                place();
            });
        }
    };
    ctx.addEventListener(window, 'scroll', follow, { capture: true });
    ctx.addEventListener(window, 'resize', follow);

    const announce = (text: string) => {
        const current = run;
        // A region has to be there before its text changes to be read out.
        ctx.setTimeout(() => current === run && (status.textContent = text), 50);
    };

    const stop = () => {
        run++;
        port?.disconnect();
        port = undefined;
        clearTimeout(timer);
    };

    const remove = () => {
        stop();
        notice = undefined;
        target = undefined;
        anchor = undefined;
        status.textContent = '';
        render(null, view);
        container.remove();
        release();
    };

    const show = (next: Notice, said: string) => {
        notice = next;
        mount(container);
        void loadFont();
        render(<Pill notice={next} onClose={() => dismiss()} onRetry={retry} />, view);
        place();
        status.textContent = '';
        announce(said);
    };

    const dismiss = () => {
        if (notice?.kind !== 'working') {
            return remove();
        }
        stop();
        notice = undefined;
        render(null, view);
        announce('Translation cancelled');
        const current = run;
        timer = ctx.setTimeout(() => current === run && remove(), 1_000);
    };

    const fail = (message: string, canRetry = false) => {
        stop();
        show({ kind: 'error', message, canRetry }, '');
    };

    const succeed = (message: string, said = message) => {
        stop();
        show({ kind: 'done', message }, said);
        timer = ctx.setTimeout(remove, 3_000);
    };

    const apply = async (translation: string) => {
        const current = run;
        const outcome = await target!.replace(translation, () => current !== run);
        if (isWholeField && outcome !== 'replaced') {
            target!.unselect();
        }
        if (current !== run || outcome === 'cancelled') {
            return;
        }
        if (outcome === 'replaced') {
            succeed(`Replaced. ${UNDO}`, `Text replaced. ${UNDO}`);
        } else if (outcome === 'same') {
            succeed(SAME);
        } else {
            fail(PROBLEMS[outcome]);
        }
    };

    const translate = async () => {
        stop();
        const current = run;
        show({ kind: 'working' }, 'Translating');
        const { writeIn } = await loadSettings();
        if (current !== run) {
            return;
        }
        const next = browser.runtime.connect({ name: 'translate' });
        port = next;
        next.onMessage.addListener((event: TranslateEvent) => {
            if (event.type === 'progress') {
                return;
            }
            next.disconnect();
            if (event.type === 'done') {
                void apply(event.translation);
            } else {
                fail(event.message, true);
            }
        });
        next.onDisconnect.addListener(() => port === next && fail('The extension restarted. Try again.', true));
        next.postMessage({ text: target!.text, target: writeIn } satisfies TranslateRequest);
    };

    const retry = () => {
        const problem = target?.stale();
        if (problem) {
            fail(PROBLEMS[problem]);
        } else {
            void translate();
        }
    };

    ctx.addEventListener(
        window,
        'keydown',
        (event) => {
            if (notice?.kind === 'done') {
                if (!MODIFIERS.includes(event.key)) {
                    remove();
                }
            } else if (notice && event.key === 'Escape') {
                // It closes this and nothing of the page's, such as the dialog around the field.
                event.preventDefault();
                event.stopPropagation();
                dismiss();
            }
        },
        { capture: true }
    );
    ctx.addEventListener(window, 'pagehide', remove);

    return {
        /** With the selection, or with all that the focused field holds. */
        start(isWhole = false) {
            if (isWhole) {
                selectWholeField();
            }
            const found = findSelection();
            const next = typeof found === 'string' ? undefined : takeTarget(found);
            const isRepeat = next && next.field === target?.field && String(next.bounds) === String(target.bounds);
            if (isWhole) {
                next?.unselect();
            }
            if (notice?.kind === 'working' && isRepeat) {
                return;
            }
            remove();
            target = next;
            isWholeField = isWhole;
            if (next) {
                void translate();
            } else {
                anchor = focusedAnchor();
                const problem = typeof found === 'string' ? found : 'nothing-selected';
                fail(isWhole && problem === 'nothing-selected' ? 'There’s no text to translate.' : PROBLEMS[problem]);
            }
        },
        /** A click in the page: what is over is put away. */
        pressOutside() {
            if (notice && notice.kind !== 'working') {
                remove();
            }
        },
        remove,
    };
};
