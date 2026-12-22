import { defineContentScript } from 'wxt/utils/define-content-script';

import { ENGINE_URL } from '../lib/protocol';

/**
 * The hidden frame is never painted, so animation frames never come, and the site writes its translation out with
 * them. There, and only there, they run on a timer instead. In the page's own world, to reach the site's code.
 */
export default defineContentScript({
    matches: ['https://translate.proton.me/*'],
    allFrames: true,
    runAt: 'document_start',
    world: 'MAIN',
    main() {
        if (window.top === window || location.hash !== new URL(ENGINE_URL).hash) {
            return;
        }
        window.requestAnimationFrame = (callback) => window.setTimeout(() => callback(performance.now()), 16);
        window.cancelAnimationFrame = (handle) => window.clearTimeout(handle);
    },
});
