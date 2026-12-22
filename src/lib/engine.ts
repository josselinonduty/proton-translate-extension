/** Runs inside the hidden frame: types the text into the site and reads the translation back. */
import type { TranslateEvent, TranslateRequest } from './protocol';
import { SELECTORS, chooseTarget, detectSource, find, setText, sleep, sourceLabel, waitFor } from './site-dom';

/** How long the output has to stay the same, with nothing in progress, to be the whole translation. */
const SETTLED = 900;
const TIMEOUT = 60_000;

export const runTranslation = async (
    { text, target }: TranslateRequest,
    emit: (event: TranslateEvent) => void,
    isStale: () => boolean
) => {
    const input = await waitFor(() => find<HTMLTextAreaElement>(SELECTORS.input), 20_000);
    if (!input) {
        return emit({ type: 'error', code: 'unavailable', message: 'Proton Translate did not load.' });
    }
    // Emptied first, so the previous translation can't be read as this one's.
    setText(input, '');
    await waitFor(() => !find(SELECTORS.output), 3_000);
    detectSource();
    if (!(await chooseTarget(target))) {
        return emit({ type: 'error', code: 'unavailable', message: 'That language could not be selected.' });
    }
    if (isStale()) {
        return;
    }
    setText(input, text);

    const end = Date.now() + TIMEOUT;
    let last = '';
    let since = Date.now();
    while (Date.now() < end && !isStale()) {
        await sleep(150);
        const notice = find(`${SELECTORS.result} ${SELECTORS.notice}`);
        if (notice) {
            const isProblem = notice.getAttribute('role') === 'alert';
            const message = notice.innerText.replace(/\s*\n\s*/g, ' ').trim();
            return emit({ type: 'error', code: isProblem ? 'site' : 'limit', message });
        }
        const translation = find(SELECTORS.output)?.innerText.trim() ?? '';
        const busy = find(SELECTORS.result)?.getAttribute('aria-busy') === 'true';
        if (translation !== last) {
            last = translation;
            since = Date.now();
            emit({ type: 'progress', translation });
        } else if (translation && !busy && Date.now() - since >= SETTLED) {
            return emit({ type: 'done', translation, sourceLabel: sourceLabel() });
        }
    }
    if (!isStale()) {
        emit({ type: 'error', code: 'timeout', message: 'Proton Translate took too long to answer.' });
    }
};
