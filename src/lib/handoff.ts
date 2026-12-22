/** Runs inside the side panel's frame: puts what was right-clicked or selected into the site. */
import type { Handoff } from './protocol';
import { SELECTORS, chooseTarget, find, setText, waitFor } from './site-dom';

const openMode = async (index: number) => {
    const button = await waitFor(() => document.querySelectorAll<HTMLButtonElement>(SELECTORS.mode)[index], 20_000);
    button?.click();
};

const fileInput = (kind: 'image' | 'document') =>
    Array.from(document.querySelectorAll<HTMLInputElement>('input[type="file"]')).find((input) =>
        kind === 'image' ? input.accept.includes('image/') : input.accept.includes('.pdf')
    );

/** Returns false when the site offers no place for it, as for images and documents without an account. */
export const receive = async (handoff: Handoff): Promise<boolean> => {
    if (handoff.kind === 'text') {
        await openMode(0);
        const input = await waitFor(() => find<HTMLTextAreaElement>(SELECTORS.input), 10_000);
        if (!input) {
            return false;
        }
        await chooseTarget(handoff.target);
        setText(input, handoff.text);
        return true;
    }
    await openMode(handoff.kind === 'image' ? 1 : 2);
    const input = await waitFor(() => fileInput(handoff.kind as 'image' | 'document'), 8_000);
    if (!input) {
        return false;
    }
    const bytes = Uint8Array.from(atob(handoff.data), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], handoff.name, { type: handoff.mime }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
};
