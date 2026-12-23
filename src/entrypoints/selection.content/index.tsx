import { render } from 'preact';
import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { sendMessage } from '../../lib/extension';
import type { Message } from '../../lib/protocol';
import { loadSettings } from '../../lib/settings';
import { watchSiteButtons } from '../../lib/site-buttons';
import { Mark } from '../../ui/Logo';
import { Card } from './Card';
import { findSelection, focused, holdsFocus, moveTo, parentOf } from './field';
import { createFieldButton } from './field-button';
import { createReplacer } from './replacer';
import { type Anchor, readSelection } from './selection';
import { loadFont, styles } from './styles';

export default defineContentScript({
    matches: ['<all_urls>'],
    excludeMatches: ['https://translate.proton.me/*'],
    allFrames: true,
    // Rich editors often type into a blank frame of their own.
    matchOriginAsFallback: true,
    main(ctx) {
        const host = document.createElement('pt-translate');
        // Closed, so the page can neither read a translation nor press the buttons.
        const shadow = host.attachShadow({ mode: 'closed' });
        const style = document.createElement('style');
        style.textContent = styles;
        const root = document.createElement('div');
        root.className = 'pt-root';
        shadow.append(style);
        let isOpen = false;

        const place = (x: number, y: number, width: number, height: number) => {
            moveTo(
                root,
                Math.max(8, Math.min(x, innerWidth - width - 8)),
                Math.max(8, Math.min(y, innerHeight - height - 8))
            );
        };
        let focusBefore: HTMLElement | undefined;
        let watcher: ResizeObserver | undefined;
        const close = () => {
            const hadFocus = Boolean(shadow.activeElement);
            isOpen = false;
            watcher?.disconnect();
            render(null, root);
            root.remove();
            release();
            if (hadFocus) {
                focusBefore?.focus({ preventScroll: true });
            }
            focusBefore = undefined;
        };
        /** The card and the replacement's pill each have a container: the host is in the page while either is. */
        const mount = (container: HTMLElement = root) => {
            if (!container.isConnected) {
                shadow.append(container);
            }
            // Everything outside a modal dialog is under it and inert: we go in the one being written in.
            let dialog = focused();
            while (dialog && !dialog.matches('dialog:modal')) {
                dialog = parentOf(dialog);
            }
            const parent = dialog ?? document.documentElement;
            // Focus in our own card says nothing of where the page's is.
            if (!host.isConnected || (focused() !== host && host.parentNode !== parent)) {
                parent.append(host);
            }
        };
        const release = () => {
            if (!shadow.querySelector('.pt-root')) {
                host.remove();
            }
        };
        const replacer = createReplacer(ctx, mount, release);
        const translateField = () => {
            close();
            replacer.start(true);
        };
        const fieldButton = createFieldButton(ctx, shadow, mount, release, translateField);
        const openCard = ({ text, x, top, bottom }: Anchor) => {
            close();
            isOpen = true;
            focusBefore = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
            mount();
            void loadFont();
            // Under the selection, or over it when the card only fits there: its height changes as text arrives.
            const fit = () => {
                const { offsetWidth: width, offsetHeight: height } = root;
                const isOver = bottom + 8 + height > innerHeight - 8 && top > innerHeight - bottom;
                place(x, isOver ? top - height - 8 : bottom + 8, width, height);
            };
            render(<Card text={text} onClose={close} />, root);
            watcher = new ResizeObserver(fit);
            watcher.observe(root);
            fit();
        };

        // Keys typed in the card are not the page's: many pages have single-letter shortcuts.
        for (const type of ['keydown', 'keyup', 'keypress'] as const) {
            root.addEventListener(type, (event) => {
                if (event.key === 'Escape') {
                    close();
                }
                event.stopPropagation();
            });
        }

        const isOwn = (event: Event) => event.composedPath().includes(host);

        // Off until the answer is in, so nothing flashes on a site that has its buttons turned off.
        let hasButtons = false;
        const unwatchSite = watchSiteButtons((isOn) => {
            hasButtons = isOn;
            fieldButton.setSiteOn(isOn);
            // The icon goes; a card already open was asked for, and stays.
            if (!isOn && !isOpen) {
                close();
            }
        });

        ctx.addEventListener(document, 'mouseup', (event) => {
            if (!event.isTrusted || isOwn(event) || event.button !== 0) {
                return;
            }
            // After the click has had its effect on the selection.
            ctx.setTimeout(async () => {
                const anchor = readSelection();
                if (isOpen || !anchor || !(await loadSettings()).showIcon || !hasButtons) {
                    return;
                }
                mount();
                place(event.clientX + 6, event.clientY + 10, 36, 36);
                render(
                    <button
                        type="button"
                        class="icon"
                        title="Translate"
                        aria-label="Translate selection"
                        // Keeps the page's selection while pressing it.
                        onMouseDown={(press) => press.preventDefault()}
                        onClick={(press) => press.isTrusted && openCard(anchor)}
                    >
                        <Mark size={24} />
                    </button>,
                    root
                );
            }, 10);
        });
        ctx.addEventListener(document, 'mousedown', (event) => {
            if (!isOwn(event)) {
                close();
                replacer.pressOutside();
            }
        });

        /** Tells the background whether to offer “Replace selection with translation” in the right-click menu. */
        let offered = false;
        const offer = (isForced: boolean) => {
            const available = typeof findSelection() !== 'string';
            if ((isForced || available !== offered) && ctx.isValid) {
                offered = available;
                void sendMessage({ type: 'replace-available', available }).catch(() => {});
            }
        };
        ctx.addEventListener(document, 'selectionchange', () => offer(false));
        ctx.addEventListener(document, 'focusin', () => offer(true));
        // Ahead of the menu, and whatever other frames said last.
        ctx.addEventListener(document, 'mousedown', (event) => event.button === 2 && offer(true), { capture: true });
        ctx.addEventListener(document, 'keydown', (event) => {
            if (event.key === 'Escape') {
                close();
            }
        });

        browser.runtime.onMessage.addListener((message: Message, _sender, respond) => {
            if (message.type === 'replace-selection') {
                // The shortcut reaches every frame.
                if (message.fromMenu || holdsFocus()) {
                    close();
                    replacer.start();
                }
                return;
            }
            if (message.type === 'translate-field') {
                translateField();
                return;
            }
            if (message.type !== 'show-bubble') {
                return;
            }
            const anchor = readSelection();
            const text = message.text ?? anchor?.text;
            // Only the frame that has the selection answers.
            if (!text) {
                return;
            }
            openCard({ text, x: anchor?.x ?? innerWidth / 2 - 200, top: anchor?.top ?? 72, bottom: anchor?.bottom ?? 72 });
            respond(true);
        });
        ctx.onInvalidated(() => {
            close();
            replacer.remove();
            fieldButton.remove();
            unwatchSite();
        });
    },
});
