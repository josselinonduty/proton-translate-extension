/** The button offered by the text field that has focus: whether it shows, and where. */
import { render } from 'preact';
import { browser } from 'wxt/browser';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { BUTTON_SIZE, contains, insideSpot, intersect, outsideSpots, overlaps } from '../../lib/button-spot';
import type { Box } from '../../lib/replacement';
import { loadSettings } from '../../lib/settings';
import { Mark } from '../../ui/Logo';
import { contentWalker, editingHost, focused, moveTo, parentOf } from './field';

/** What the button must not cover, beside text. */
const OCCUPIED =
    'a[href],button,input,select,textarea,label,summary,img,video,canvas,svg,iframe,table,[role=button],[role=link],' +
    '[tabindex],[contenteditable]';

/** `Node.contains`, through shadow roots. */
const isAround = (outer: Element, inner: Element) => {
    let element: Element | null = inner;
    while (element && element !== outer) {
        element = parentOf(element);
    }
    return element === outer;
};

const textHits = (node: Node, box: Box) => {
    if (!(node instanceof Text && node.data.trim())) {
        return false;
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()].some((rect) => overlaps(rect, box));
};

/** The textarea or rich text editor being written in, if it has any text. Single-line inputs have no button. */
const writtenField = () => {
    const active = focused();
    if (!document.hasFocus() || !active || active instanceof HTMLInputElement) {
        return undefined;
    }
    const isArea = active instanceof HTMLTextAreaElement;
    const field = isArea ? active : editingHost(active);
    if (!field || (isArea && (active.disabled || active.readOnly))) {
        return undefined;
    }
    // A text area that completes what is typed is a combobox and still a text area.
    const excluded = '[role=searchbox],[aria-multiline=false],[aria-readonly=true]';
    if (field.matches(isArea ? excluded : `${excluded},[role=combobox]`)) {
        return undefined;
    }
    const hasText = isArea ? active.value.trim() : contentWalker(field).nextNode();
    return hasText && field.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? field : undefined;
};

/** Whether nothing of the field's own would be under the button, inside it. */
const isClearInside = (field: HTMLElement, box: Box) => {
    if (field instanceof HTMLTextAreaElement) {
        return parseFloat(getComputedStyle(field).paddingRight) >= BUTTON_SIZE + 4;
    }
    const around = { left: box.left - 4, top: box.top - 4, right: box.right + 4, bottom: box.bottom + 4 };
    // Every few hundred milliseconds in what may be a long document: what is away from the corner is not looked into.
    let isHit = false;
    const walker = document.createTreeWalker(field, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => {
        if (!(node instanceof Element)) {
            isHit ||= textHits(node, around);
            return NodeFilter.FILTER_REJECT;
        }
        const rect = node.getBoundingClientRect();
        // No box of its own, as with `display: contents`, says nothing of its children.
        if ((rect.width || rect.height) && !overlaps(rect, around)) {
            return NodeFilter.FILTER_REJECT;
        }
        isHit ||= node.matches(OCCUPIED);
        return NodeFilter.FILTER_SKIP;
    });
    while (!isHit && walker.nextNode());
    return !isHit;
};

/** Whether nothing of the rest of the page would be under the button. */
const isClearAround = (field: HTMLElement, host: Element, box: Box) => {
    const root = field.getRootNode() as Document | ShadowRoot;
    const { left, top, right, bottom } = box;
    const points = [
        [left + 1, top + 1],
        [right - 1, top + 1],
        [left + 1, bottom - 1],
        [right - 1, bottom - 1],
        [(left + right) / 2, (top + bottom) / 2],
    ] as const;
    return points.every(([x, y]) =>
        root.elementsFromPoint(x, y).every((element) => {
            // The field and what is in it are not in the way.
            if (element === host || field.contains(element)) {
                return true;
            }
            // Nor is what it is in, though that may have text of its own.
            const occupied = isAround(element, field) ? null : element.closest(OCCUPIED);
            return (
                (!occupied || isAround(occupied, field)) && ![...element.childNodes].some((n) => textHits(n, box))
            );
        })
    );
};

/** Inside the field when that covers nothing, else next to it, else nowhere. */
const freeSpot = (field: HTMLElement, host: Element) => {
    const root = document.documentElement;
    const viewport: Box = {
        left: 0,
        top: 0,
        right: Math.min(innerWidth, root.clientWidth),
        bottom: Math.min(innerHeight, root.clientHeight || innerHeight),
    };
    let clip = viewport;
    for (let element: Element | null = field; element; element = parentOf(element)) {
        const isClipping = element !== field && element !== document.body && element !== root;
        if (isClipping && getComputedStyle(element).overflow !== 'visible') {
            clip = intersect(clip, element.getBoundingClientRect());
        }
    }
    // An editor that is the whole frame is as large as the frame, however little is written in it.
    const isPage = field === document.body || field === root;
    const visible = isPage ? clip : intersect(clip, field.getBoundingClientRect());
    if (visible.right - visible.left < 80 || visible.bottom - visible.top < 24) {
        return undefined;
    }
    const style = getComputedStyle(field);
    const borders = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
    const scrollbar = isPage ? 0 : Math.max(0, field.offsetWidth - field.clientWidth - borders);
    const inside = insideSpot(visible, scrollbar, style.resize === 'none' ? 0 : 18);
    if (contains(visible, inside) && isClearInside(field, inside) && isClearAround(field, host, inside)) {
        return inside;
    }
    // The button is fixed: what clips the field does not clip it.
    return outsideSpots(visible).find((box) => contains(viewport, box) && isClearAround(field, host, box));
};

export const createFieldButton = (
    ctx: ContentScriptContext,
    shadow: ShadowRoot,
    mount: (container: HTMLElement) => void,
    release: () => void,
    press: () => void
) => {
    const container = document.createElement('div');
    container.className = 'pt-root';
    let isEnabled = false;
    // Off until the site is known to have its buttons.
    let isSiteOn = false;
    let field: HTMLElement | undefined;
    let observed: HTMLElement | undefined;
    let isScheduled = false;

    /** Everything that decides whether the button shows is here. */
    const spot = () => {
        // One thing of ours at a time: not beside the selection's icon, the card or the replacement's pill.
        const isBusy = [...shadow.querySelectorAll('.pt-root')].some((other) => other !== container);
        field = isEnabled && isSiteOn && !isBusy ? writtenField() : undefined;
        return field && freeSpot(field, shadow.host);
    };

    const remove = () => {
        if (container.isConnected) {
            render(null, container);
            container.remove();
            release();
        }
    };

    const update = () => {
        // Focus that is on the button has not left the field for good.
        if (!ctx.isValid || (shadow.activeElement && container.contains(shadow.activeElement))) {
            return;
        }
        const box = spot();
        if (field !== observed) {
            observer.disconnect();
            observed = field;
            if (field) {
                observer.observe(field);
            }
        }
        if (!box) {
            return remove();
        }
        if (!container.isConnected) {
            mount(container);
            render(
                <button
                    type="button"
                    class="icon field-button"
                    title="Translate whole field"
                    aria-label="Translate whole field"
                    tabIndex={-1}
                    onClick={(event) => {
                        if (event.isTrusted) {
                            field?.focus({ preventScroll: true });
                            press();
                            update();
                        }
                    }}
                >
                    <Mark size={18} />
                </button>,
                container
            );
        }
        moveTo(container, box.left, box.top);
    };

    const schedule = () => {
        if (!isScheduled) {
            isScheduled = true;
            ctx.requestAnimationFrame(() => {
                isScheduled = false;
                update();
            });
        }
    };
    const observer = new ResizeObserver(schedule);

    // The press is not the page's, and leaves focus and caret in the field.
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'] as const) {
        container.addEventListener(type, (event) => {
            if (type === 'pointerdown' || type === 'mousedown') {
                event.preventDefault();
            }
            event.stopPropagation();
        });
    }
    for (const type of ['focusin', 'input', 'scroll'] as const) {
        ctx.addEventListener(document, type, schedule, { capture: true });
    }
    ctx.addEventListener(window, 'resize', schedule);
    // Once focus has arrived wherever it is going.
    ctx.addEventListener(document, 'focusout', () => ctx.setTimeout(update, 0), { capture: true });
    // Sites empty and move fields without an event to say so.
    ctx.setInterval(update, 300);

    const setEnabled = (value: boolean) => {
        isEnabled = value;
        schedule();
    };
    void loadSettings().then((settings) => setEnabled(settings.showFieldButton));
    browser.storage.local.onChanged.addListener((changes) => {
        if (changes.showFieldButton) {
            setEnabled(changes.showFieldButton.newValue !== false);
        }
    });

    return {
        setSiteOn(value: boolean) {
            isSiteOn = value;
            // At once: a page in the background draws no frames to wait for.
            update();
        },
        remove() {
            isEnabled = false;
            observer.disconnect();
            remove();
        },
    };
};
