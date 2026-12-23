/** The text field that has focus: what is selected in it, and how to put something else there. */
import { comparable, splice, toSingleLine, trimmedBounds } from '../../lib/replacement';

/** Why nothing can be replaced here. */
export type Ineligible = 'password' | 'unsupported' | 'not-editable' | 'nothing-selected';
/** Why a translation that has arrived can't go where it was meant to. */
type Stale = 'removed' | 'left' | 'changed';
export type Outcome = Stale | 'replaced' | 'same' | 'too-long' | 'rejected' | 'cancelled';

export interface Anchor {
    rect: DOMRect;
    align: 'left' | 'right';
}

/** A selection to translate, remembered so that it can be found again when the translation arrives. */
export interface Target {
    /** Without the space around it. */
    text: string;
    /** The field and the characters in it: the same ones again is the same replacement. */
    field: HTMLElement;
    bounds: [start: number, end: number];
    stale: () => Stale | undefined;
    anchor: () => Anchor | undefined;
    /** Puts the caret after the text, if it is still what is selected, so that typing does not wipe it. */
    unselect: () => void;
    /** With `document.execCommand`, the one way of writing that the browser's own undo takes back. */
    replace: (translation: string, isCancelled: () => boolean) => Promise<Outcome>;
}

type Control = HTMLInputElement | HTMLTextAreaElement;

const TEXT_TYPES = ['text', 'search', 'url', 'tel'];
const BUTTON_TYPES = ['button', 'checkbox', 'file', 'hidden', 'image', 'radio', 'reset', 'submit'];
/** For an editor with a model of its own to notice a selection that was set for it. Slate waits 100 ms. */
const SELECTION_DELAY = 150;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The focused element, looked for inside shadow roots too. */
export const focused = () => {
    let element = document.activeElement;
    while (element?.shadowRoot?.activeElement) {
        element = element.shadowRoot.activeElement;
    }
    return element;
};

/** The next element out, through slots and shadow roots. */
export const parentOf = (element: Element) =>
    element.assignedSlot ?? element.parentElement ?? (element.getRootNode() as Partial<ShadowRoot>).host ?? null;

/** Moves one of our fixed containers. A transformed dialog around it would otherwise offset it. */
export const moveTo = (container: HTMLElement, x: number, y: number) => {
    container.style.left = `${x}px`;
    container.style.top = `${y}px`;
    const { left, top } = container.getBoundingClientRect();
    if (Math.abs(left - x) > 1 || Math.abs(top - y) > 1) {
        container.style.left = `${2 * x - left}px`;
        container.style.top = `${2 * y - top}px`;
    }
};

/** Whether this frame, and not one inside or beside it, is where the user is typing. */
export const holdsFocus = () =>
    document.hasFocus() && !(focused() instanceof HTMLIFrameElement || focused() instanceof HTMLFrameElement);

const selectionAround = (node: Node) => {
    // Chromium only shows a selection inside a shadow root when the root is asked.
    const root = node.getRootNode() as Node & { getSelection?: () => Selection | null };
    return root.getSelection?.() ?? document.getSelection();
};

const isEditable = (element: Element) =>
    (element instanceof HTMLElement && element.isContentEditable) || document.designMode === 'on';

/** The outermost editable element around a node. */
export const editingHost = (node: Node) => {
    let element = node instanceof Element ? node : node.parentElement;
    if (!element || !isEditable(element)) {
        return undefined;
    }
    while (element.parentElement && isEditable(element.parentElement)) {
        element = element.parentElement;
    }
    return element as HTMLElement;
};

/** Where to say why nothing can be done with the field that has focus, if one does. */
export const focusedAnchor = (): Anchor | undefined => {
    const active = focused();
    const isControl = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
    return active && (isControl || isEditable(active))
        ? { rect: active.getBoundingClientRect(), align: isControl ? 'right' : 'left' }
        : undefined;
};

type Found = { control: Control } | { host: HTMLElement; range: Range };

/** Looks without touching. A password field's value is never read. */
export const findSelection = (): Found | Ineligible => {
    const active = focused();
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
        if (active instanceof HTMLInputElement) {
            if (active.type === 'password') {
                return 'password';
            }
            if (!TEXT_TYPES.includes(active.type)) {
                return BUTTON_TYPES.includes(active.type) ? 'not-editable' : 'unsupported';
            }
        }
        if (active.disabled || active.readOnly) {
            return 'not-editable';
        }
        const selected = active.value.slice(active.selectionStart ?? 0, active.selectionEnd ?? 0);
        return selected.trim() ? { control: active } : 'nothing-selected';
    }
    if (!active || !isEditable(active)) {
        return 'not-editable';
    }
    const selection = selectionAround(active);
    if (!selection?.rangeCount) {
        return 'nothing-selected';
    }
    const range = selection.getRangeAt(0);
    const host = editingHost(range.startContainer);
    if (!host || host !== editingHost(range.endContainer) || !(host.contains(active) || active.contains(host))) {
        return 'not-editable';
    }
    return selection.toString().trim() ? { host, range } : 'nothing-selected';
};

/**
 * Announces the replacement as a spelling correction is, which editors with a model of their own (Lexical, Quill,
 * Slate) take over; `execCommand` alone tells them nothing beforehand. Tells whether one did.
 */
const insertInEditor = (host: HTMLElement, text: string) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/plain', text);
    const announced = new InputEvent('beforeinput', {
        inputType: 'insertReplacementText',
        dataTransfer,
        bubbles: true,
        cancelable: true,
        composed: true,
    });
    if (!host.dispatchEvent(announced)) {
        return true;
    }
    document.execCommand('insertText', false, text);
    return false;
};

const controlTarget = (control: Control): Target | undefined => {
    const value = control.value;
    const bounds = trimmedBounds(value, control.selectionStart ?? 0, control.selectionEnd ?? 0);
    if (!bounds) {
        return undefined;
    }
    const [start, end] = bounds;
    control.setSelectionRange(start, end);

    const stale = (): Stale | undefined => {
        if (!control.isConnected) {
            return 'removed';
        }
        if (focused() !== control || !document.hasFocus()) {
            return 'left';
        }
        return control.value === value ? undefined : 'changed';
    };

    const target: Target = {
        field: control,
        bounds,
        text: value.slice(start, end),
        stale,
        unselect() {
            if (control.selectionStart === start && control.selectionEnd === end) {
                control.setSelectionRange(end, end);
            }
        },
        anchor: () =>
            control.isConnected ? { rect: control.getBoundingClientRect(), align: 'right' } : undefined,
        async replace(translation) {
            const lines = translation.replace(/\r\n?/g, '\n');
            const text = control instanceof HTMLInputElement ? toSingleLine(lines) : lines;
            const problem = stale();
            if (problem) {
                return problem;
            }
            if (text === target.text) {
                return 'same';
            }
            const expected = splice(value, start, end, text);
            if (control.maxLength >= 0 && expected.length > control.maxLength) {
                return 'too-long';
            }
            control.setSelectionRange(start, end);
            document.execCommand('insertText', false, text);
            // A page that controls the field may put its own value back.
            await sleep(50);
            if (control.value === expected) {
                return 'replaced';
            }
            if (control.value !== value) {
                document.execCommand('undo');
            }
            return 'rejected';
        },
    };
    return target;
};

const textNodes = (root: Node) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) {
        nodes.push(walker.currentNode as Text);
    }
    return nodes;
};

/** What is in an editor without being written there: placeholders, widgets, and what is never shown. */
const NOT_CONTENT = 'head,style,script,noscript,template,[data-slate-placeholder],[contenteditable=false]';

/** Walks the text written in an editor. */
export const contentWalker = (host: Node) =>
    document.createTreeWalker(host, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => {
        if (node instanceof Element) {
            return node.matches(NOT_CONTENT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        }
        return (node as Text).data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    });

/** Selects all that is written in the focused field, so it can be replaced as a selection is. */
export const selectWholeField = () => {
    const active = focused();
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
        active.select();
        return;
    }
    const host = active && editingHost(active);
    const selection = host && selectionAround(host);
    if (!host || !selection) {
        return;
    }
    const walker = contentWalker(host);
    const first = walker.nextNode() as Text | null;
    let last = first;
    while (walker.nextNode()) {
        last = walker.currentNode as Text;
    }
    if (first && last) {
        selection.setBaseAndExtent(first, 0, last, last.length);
    } else {
        selection.setPosition(host, 0);
    }
};

/** A place in the DOM as a count of characters of `root.textContent`. */
const offsetOf = (root: Node, node: Node, offset: number) => {
    const before = document.createRange();
    before.selectNodeContents(root);
    before.setEnd(node, offset);
    return before.toString().length;
};

/**
 * The reverse, from the characters themselves: an editor may have redrawn its nodes since the offsets were taken.
 */
const rangeAt = (root: Node, start: number, end: number) => {
    const range = document.createRange();
    let passed = 0;
    let isStarted = false;
    for (const node of textNodes(root)) {
        const next = passed + node.length;
        if (!isStarted && start < next) {
            range.setStart(node, start - passed);
            isStarted = true;
        }
        if (isStarted && end <= next) {
            range.setEnd(node, end - passed);
            return range;
        }
        passed = next;
    }
    return undefined;
};

const editableTarget = (host: HTMLElement, selected: Range): Target | undefined => {
    const full = host.textContent ?? '';
    const bounds = trimmedBounds(
        full,
        offsetOf(host, selected.startContainer, selected.startOffset),
        offsetOf(host, selected.endContainer, selected.endOffset)
    );
    const range = bounds && rangeAt(host, ...bounds);
    const selection = selectionAround(host);
    if (!bounds || !range || !selection) {
        return undefined;
    }
    const [start, end] = bounds;
    const select = (wanted: Range) =>
        selection.setBaseAndExtent(wanted.startContainer, wanted.startOffset, wanted.endContainer, wanted.endOffset);
    select(range);
    // Read from the selection rather than the range, which leaves out the breaks between paragraphs.
    const text = selection.toString().trim();

    const stale = (): Stale | undefined => {
        if (!host.isConnected) {
            return 'removed';
        }
        const active = focused();
        if (!active || !(host.contains(active) || active.contains(host)) || !document.hasFocus()) {
            return 'left';
        }
        return host.textContent === full ? undefined : 'changed';
    };

    const isSelected = () => {
        if (!selection.rangeCount) {
            return false;
        }
        const current = selection.getRangeAt(0);
        return (
            host.contains(current.startContainer) &&
            host.contains(current.endContainer) &&
            offsetOf(host, current.startContainer, current.startOffset) === start &&
            offsetOf(host, current.endContainer, current.endOffset) === end
        );
    };

    const target: Target = {
        field: host,
        bounds,
        text,
        stale,
        unselect() {
            if (isSelected()) {
                selection.collapseToEnd();
            }
        },
        anchor: () => {
            const rect = host.isConnected ? rangeAt(host, start, end)?.getBoundingClientRect() : undefined;
            return rect && { rect, align: 'left' };
        },
        async replace(translation, isCancelled) {
            const replacement = translation.replace(/\r\n?/g, '\n');
            let problem = stale();
            if (!problem && replacement === text.replace(/\u00A0/g, ' ')) {
                return 'same';
            }
            if (!problem && !isSelected()) {
                const wanted = rangeAt(host, start, end);
                if (!wanted) {
                    return 'changed';
                }
                select(wanted);
                await sleep(SELECTION_DELAY);
                problem = stale();
            }
            if (problem) {
                return problem;
            }
            if (isCancelled()) {
                return 'cancelled';
            }
            const expected = comparable(splice(full, start, end, replacement));
            const isTakenOver = insertInEditor(host, replacement);
            // Editors with a model of their own redraw a little later.
            for (let waited = 0; waited < 10; waited++) {
                await sleep(50);
                if (comparable(host.textContent ?? '') === expected) {
                    return 'replaced';
                }
            }
            if (host.textContent !== full && !isTakenOver) {
                document.execCommand('undo');
            }
            return 'rejected';
        },
    };
    return target;
};

export const takeTarget = (found: Found): Target | undefined =>
    'control' in found ? controlTarget(found.control) : editableTarget(found.host, found.range);
