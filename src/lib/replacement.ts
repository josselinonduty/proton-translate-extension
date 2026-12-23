/** The arithmetic of replacing a selection with its translation, apart from the DOM so it can be tested. */

/** The selection less the space around it, which then stays where it is. Nothing when it is blank. */
export const trimmedBounds = (text: string, start: number, end: number): [number, number] | undefined => {
    const selected = text.slice(start, end);
    const from = start + selected.length - selected.trimStart().length;
    const to = end - (selected.length - selected.trimEnd().length);
    return from < to ? [from, to] : undefined;
};

export const splice = (text: string, start: number, end: number, insert: string) =>
    text.slice(0, start) + insert + text.slice(end);

export const toSingleLine = (text: string) => text.replace(/\s*[\r\n]+\s*/g, ' ');

/**
 * What an editor is free to change in text it was given: line breaks become elements, spaces become non-breaking
 * ones, and invisible characters mark the caret.
 */
export const comparable = (text: string) => text.replace(/[\s\u200B\uFEFF]+/g, '');

export interface Box {
    top: number;
    bottom: number;
    left: number;
    right: number;
}

interface Size {
    width: number;
    height: number;
}

/** Under the anchor, or over it when there is only room there, and always inside the window. */
export const placeBeside = (anchor: Box, align: 'left' | 'right', size: Size, viewport: Size) => {
    const clamp = (value: number, max: number) => Math.max(8, Math.min(value, max - 8));
    const below = anchor.bottom + 6;
    const above = anchor.top - 6 - size.height;
    const y = below + size.height > viewport.height - 8 && above >= 8 ? above : below;
    return {
        x: clamp(align === 'left' ? anchor.left : anchor.right - size.width, viewport.width - size.width),
        y: clamp(y, viewport.height - size.height),
    };
};
