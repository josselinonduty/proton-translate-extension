export interface Anchor {
    text: string;
    x: number;
    /** Where the selection starts and ends, from the top. */
    top: number;
    bottom: number;
}

export const readSelection = (): Anchor | undefined => {
    const active = document.activeElement;
    let text = '';
    let rect: DOMRect | undefined;
    if (active instanceof HTMLTextAreaElement || (active instanceof HTMLInputElement && active.type !== 'password')) {
        const { selectionStart, selectionEnd, value } = active;
        if (selectionStart !== null && selectionEnd !== null) {
            text = value.slice(selectionStart, selectionEnd);
            rect = active.getBoundingClientRect();
        }
    } else {
        const current = getSelection();
        if (current?.rangeCount) {
            text = current.toString();
            rect = current.getRangeAt(0).getBoundingClientRect();
        }
    }
    text = text.trim();
    return text && rect ? { text, x: rect.left, top: rect.top, bottom: rect.bottom } : undefined;
};
