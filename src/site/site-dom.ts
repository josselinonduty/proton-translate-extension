/** Everything the extension knows about the site's markup, in one place: a redesign of the site is fixed here. */
import { type LanguageCode, LANGUAGES, displayName } from '../lib/languages';

export const SELECTORS = {
    input: '.translate-text__input',
    output: '.translate-text__output',
    result: 'section.translate-text__pane[aria-busy]',
    notice: '.translate-notice',
    sourceTabs: '.translate-languages__side--source .translate-languages__tab',
    targetTabs: '.translate-languages__side--target .translate-languages__tab',
    targetPicker: '.translate-languages__side--target .translate-languages__current',
    pickerOption: '.translate-picker button[data-option]',
    pickerName: '.translate-picker__name',
    mode: '.translate-header__mode',
    signIn: '.translate-header__signin',
};

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const waitFor = async <T>(read: () => T | null | undefined | false, timeout: number): Promise<T | undefined> => {
    const end = Date.now() + timeout;
    for (;;) {
        const value = read();
        if (value) {
            return value;
        }
        if (Date.now() > end) {
            return undefined;
        }
        await sleep(100);
    }
};

export const find = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector);

/** React ignores a value that is only assigned: it has to go through the native setter, followed by an event. */
export const setText = (textarea: HTMLTextAreaElement, value: string) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
};

const pressed = (selector: string) => find(`${selector}[aria-pressed="true"]`)?.textContent?.trim() ?? '';

export const sourceLabel = () => pressed(SELECTORS.sourceTabs);

export const detectSource = () => {
    const auto = find<HTMLButtonElement>(SELECTORS.sourceTabs);
    if (auto && auto.getAttribute('aria-pressed') !== 'true') {
        auto.click();
    }
};

export const chooseTarget = async (code: LanguageCode) => {
    const locale = document.documentElement.lang || 'en';
    const names = [displayName(code, locale), LANGUAGES[code]];
    if (names.includes(pressed(SELECTORS.targetTabs))) {
        return true;
    }
    find<HTMLButtonElement>(SELECTORS.targetPicker)?.click();
    const option = await waitFor(
        () =>
            Array.from(document.querySelectorAll<HTMLButtonElement>(SELECTORS.pickerOption)).find((button) =>
                names.includes(button.querySelector(SELECTORS.pickerName)?.textContent?.trim() ?? '')
            ),
        3_000
    );
    option?.click();
    return Boolean(option);
};
