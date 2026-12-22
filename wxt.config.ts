import preact from '@preact/preset-vite';
import { defineConfig } from 'wxt';

export default defineConfig({
    srcDir: 'src',
    // Not the default `.output`: a hidden folder can't be picked in the "Load unpacked" dialog.
    outDir: 'dist',
    manifestVersion: 3,
    vite: () => ({ plugins: [preact()] }),
    manifest: ({ browser }) => ({
        name: 'Community Translate for Proton (unofficial)',
        short_name: 'Translate',
        description: 'Unofficial community extension for Proton Translate. Not affiliated with or endorsed by Proton AG.',
        permissions: [
            'storage',
            'contextMenus',
            'alarms',
            'declarativeNetRequestWithHostAccess',
            ...(browser === 'firefox' ? [] : ['offscreen', 'sidePanel']),
        ],
        // <all_urls> covers the selection icon and reading the image or document you right-click.
        host_permissions: ['<all_urls>'],
        action: { default_title: 'Translate' },
        commands: {
            'translate-selection': {
                suggested_key: { default: 'Alt+Shift+T' },
                description: 'Translate the selected text',
            },
        },
        ...(browser === 'firefox' && {
            browser_specific_settings: {
                gecko: {
                    id: 'translate-for-proton@josselinonduty.github.io',
                    strict_min_version: '140.0',
                    data_collection_permissions: { required: ['websiteContent'] },
                },
            },
        }),
    }),
});
