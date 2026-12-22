import css from '../../assets/ui.css?inline';
import { fromBase64 } from '../../lib/base64';
import { sendMessage } from '../../lib/extension';
import bubbleCss from './bubble.css?inline';

/** The pages' theme, with what is said of the document said of the shadow root instead. */
export const styles = `${css.replaceAll(':root', ':host').replace(/\bbody\b/g, '.pt-root')}\n${bubbleCss}`;

let font: Promise<void> | undefined;

/** The site's typeface. Under a name of its own: the page may have an Inter too. */
export const loadFont = () =>
    (font ??= sendMessage<string>({ type: 'font' }).then(async (data) => {
        document.fonts.add(await new FontFace('pt-inter', fromBase64(data), { weight: '100 900' }).load());
    })).catch(() => {});
