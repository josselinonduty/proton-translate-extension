import { browser } from 'wxt/browser';

import { extensionOrigin } from '../lib/extension';
import { SITE } from '../lib/protocol';
import { allowFramingBy } from './csp';

const RULE_ID = 1;

/**
 * Lets this extension, and nothing else, frame the site: the rule only applies to frames that the extension itself
 * loads, and keeps the rest of the site's Content-Security-Policy as the server sends it today.
 */
export const installFrameRule = async () => {
    const origin = extensionOrigin();
    const response = await fetch(`${SITE}/`, { cache: 'no-store' });
    const policy = response.headers.get('content-security-policy');
    if (!response.ok || !policy) {
        throw new Error(`Proton Translate could not be reached (${response.status})`);
    }
    await browser.declarativeNetRequest.updateSessionRules({
        removeRuleIds: [RULE_ID],
        addRules: [
            {
                id: RULE_ID,
                condition: {
                    requestDomains: [new URL(SITE).hostname],
                    initiatorDomains: [new URL(origin).hostname],
                    resourceTypes: ['sub_frame'],
                },
                action: {
                    type: 'modifyHeaders',
                    responseHeaders: [
                        { header: 'content-security-policy', operation: 'set', value: allowFramingBy(policy, origin) },
                    ],
                },
            },
        ],
    });
};
