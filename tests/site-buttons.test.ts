import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';

import { loadSettings, parseSettings, setSiteButtons } from '../src/lib/settings';
import { siteOf, tabSite, watchSiteButtons } from '../src/lib/site-buttons';

describe('siteOf', () => {
    it('is the exact hostname of a web page', () => {
        expect(siteOf('https://www.example.com:8080/a?b=1', 'chrome')).toBe('www.example.com');
        expect(siteOf('http://localhost:3000/', 'firefox')).toBe('localhost');
    });

    it.each([undefined, 'chrome://extensions', 'file:///tmp/a.html', 'about:blank', 'https://translate.proton.me/'])(
        'finds none in %s',
        (url) => {
            expect(siteOf(url, 'chrome')).toBeUndefined();
        }
    );

    it('knows the stores each browser closes to extensions', () => {
        expect(siteOf('https://chromewebstore.google.com/', 'chrome')).toBeUndefined();
        expect(siteOf('https://chrome.google.com/webstore/x', 'chrome')).toBeUndefined();
        expect(siteOf('https://addons.mozilla.org/en-US/', 'firefox')).toBeUndefined();
        expect(siteOf('https://addons.mozilla.org/en-US/', 'chrome')).toBe('addons.mozilla.org');
        expect(siteOf('https://microsoftedge.microsoft.com/addons/x', 'edge')).toBeUndefined();
        expect(siteOf('https://microsoftedge.microsoft.com/addons/x', 'chrome')).toBe('microsoftedge.microsoft.com');
    });
});

describe('tabSite', () => {
    it('is the hostname of the tab, not of the frame that asks', () => {
        const sender = { url: 'https://frame.test/', tab: { url: 'https://a.test/page' } };
        expect(tabSite(sender)).toBe('a.test');
        expect(tabSite({})).toBeNull();
    });
});

describe('disabled sites', () => {
    beforeEach(() => fakeBrowser.reset());

    it('is empty by default and keeps only strings', () => {
        expect(parseSettings({}, 'en').disabledSites).toEqual([]);
        expect(parseSettings({ disabledSites: ['a.test', 3, null] }, 'en').disabledSites).toEqual(['a.test']);
    });

    it('is saved in local storage, without duplicates', async () => {
        await setSiteButtons('a.test', false);
        await setSiteButtons('b.test', false);
        await setSiteButtons('a.test', false);
        expect(await browser.storage.local.get('disabledSites')).toEqual({ disabledSites: ['b.test', 'a.test'] });
        await setSiteButtons('b.test', true);
        expect((await loadSettings()).disabledSites).toEqual(['a.test']);
    });

    it('tells a page about its own site, at once and on each change, until stopped', async () => {
        const page = { location: { hostname: 'a.test' } } as unknown as Window & typeof globalThis;
        vi.stubGlobal('window', Object.assign(page, { top: page }));
        vi.stubGlobal('location', page.location);
        const seen = vi.fn();
        const stop = watchSiteButtons(seen);
        await vi.waitFor(() => expect(seen).toHaveBeenLastCalledWith(true));
        await setSiteButtons('a.test', false);
        await vi.waitFor(() => expect(seen).toHaveBeenLastCalledWith(false));
        await setSiteButtons('a.test', true);
        await vi.waitFor(() => expect(seen).toHaveBeenLastCalledWith(true));
        stop();
        seen.mockClear();
        await setSiteButtons('a.test', false);
        await new Promise((done) => setTimeout(done, 20));
        expect(seen).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
    });

    it('goes by the site of the tab in a frame, and leaves the buttons on if it can’t be told', async () => {
        const location = { hostname: 'frame.test' };
        vi.stubGlobal('window', { top: {} });
        vi.stubGlobal('location', location);
        await setSiteButtons('a.test', false);
        const send = vi.spyOn(browser.runtime, 'sendMessage');

        send.mockResolvedValueOnce('a.test' as never);
        const inside = vi.fn();
        const stop = watchSiteButtons(inside);
        await vi.waitFor(() => expect(inside).toHaveBeenLastCalledWith(false));
        expect(send).toHaveBeenCalledWith({ type: 'tab-site' });
        stop();

        send.mockRejectedValueOnce(new Error('gone'));
        const unknown = vi.fn();
        const stopUnknown = watchSiteButtons(unknown);
        await vi.waitFor(() => expect(unknown).toHaveBeenLastCalledWith(true));
        stopUnknown();
        vi.unstubAllGlobals();
    });
});
