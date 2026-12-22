import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';

import css from '../assets/ui.css?inline';
import { LanguageSelect } from '../lib/LanguageSelect';
import type { LanguageCode } from '../lib/languages';
import { Result } from '../lib/Result';
import { loadSettings, saveSettings } from '../lib/settings';
import { useTranslation } from '../lib/use-translation';

interface Anchor {
    text: string;
    x: number;
    y: number;
}

const bubbleCss = `
${css.replaceAll(':root', ':host').replace(/\bbody\b/g, '.pt-root')}
:host { all: initial; color-scheme: light dark; }
.pt-root { position: fixed; z-index: 2147483647; margin: 0; background: transparent; }
.card { width: min(360px, calc(100vw - 16px)); padding: 12px; background: var(--bg); border: 1px solid var(--border);
    border-radius: 12px; box-shadow: 0 8px 32px rgb(0 0 0 / 0.22); display: flex; flex-direction: column; gap: 8px; }
.icon { width: 30px; height: 30px; padding: 0; border-radius: 50%; background: var(--accent); border-color: var(--accent);
    color: #fff; font-weight: 600; box-shadow: 0 2px 8px rgb(0 0 0 / 0.25); }
p { margin: 0; }
`;

const Card = ({ text, onClose }: { text: string; onClose: () => void }) => {
    const [target, setTarget] = useState<LanguageCode>();
    const { translate, ...result } = useTranslation();

    useEffect(() => {
        void loadSettings().then((settings) => {
            setTarget(settings.target);
            translate(text, settings.target);
        });
    }, [text, translate]);

    return (
        <div class="card" role="dialog" aria-label="Translation">
            <div class="row">
                {target && (
                    <LanguageSelect
                        value={target}
                        onChange={(code) => {
                            setTarget(code);
                            void saveSettings({ target: code });
                            translate(text, code);
                        }}
                    />
                )}
                <span style="flex:1" />
                <button type="button" aria-label="Close" onClick={onClose}>
                    ✕
                </button>
            </div>
            <Result {...result} />
            {target && (
                <button
                    type="button"
                    onClick={() => {
                        void browser.runtime.sendMessage({
                            type: 'open-panel',
                            handoff: { kind: 'text', text, target },
                        });
                        onClose();
                    }}
                >
                    Open in side panel
                </button>
            )}
        </div>
    );
};

export default defineContentScript({
    matches: ['<all_urls>'],
    excludeMatches: ['https://translate.proton.me/*'],
    allFrames: true,
    main(ctx) {
        const host = document.createElement('pt-translate');
        // Closed, so the page can neither read a translation nor press the buttons.
        const shadow = host.attachShadow({ mode: 'closed' });
        const style = document.createElement('style');
        style.textContent = bubbleCss;
        const root = document.createElement('div');
        root.className = 'pt-root';
        shadow.append(style, root);
        let isOpen = false;

        const place = (x: number, y: number, width: number, height: number) => {
            root.style.left = `${Math.max(8, Math.min(x, innerWidth - width - 8))}px`;
            root.style.top = `${Math.max(8, Math.min(y, innerHeight - height - 8))}px`;
        };
        const close = () => {
            isOpen = false;
            render(null, root);
            host.remove();
        };
        const mount = () => {
            if (!host.isConnected) {
                document.documentElement.append(host);
            }
        };
        const openCard = ({ text, x, y }: Anchor) => {
            close();
            isOpen = true;
            mount();
            place(x, y, 360, 260);
            render(<Card text={text} onClose={close} />, root);
        };

        const selection = (): Anchor | undefined => {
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
            return text && rect ? { text, x: rect.left, y: rect.bottom + 8 } : undefined;
        };

        const isOwn = (event: Event) => event.composedPath().includes(host);

        ctx.addEventListener(document, 'mouseup', (event) => {
            if (!event.isTrusted || isOwn(event) || event.button !== 0) {
                return;
            }
            // After the click has had its effect on the selection.
            ctx.setTimeout(async () => {
                const anchor = selection();
                if (isOpen || !anchor || !(await loadSettings()).showIcon) {
                    return;
                }
                mount();
                place(event.clientX + 6, event.clientY + 10, 30, 30);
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
                        文
                    </button>,
                    root
                );
            }, 10);
        });
        ctx.addEventListener(document, 'mousedown', (event) => {
            if (!isOwn(event)) {
                close();
            }
        });
        ctx.addEventListener(document, 'keydown', (event) => {
            if (event.key === 'Escape') {
                close();
            }
        });

        browser.runtime.onMessage.addListener((message: { type?: string; text?: string }, _sender, respond) => {
            if (message.type !== 'show-bubble') {
                return;
            }
            const anchor = selection();
            const text = message.text ?? anchor?.text;
            // Only the frame that has the selection answers.
            if (!text) {
                return;
            }
            openCard({ text, x: anchor?.x ?? innerWidth / 2 - 180, y: anchor?.y ?? 80 });
            respond(true);
        });
        ctx.onInvalidated(close);
    },
});
