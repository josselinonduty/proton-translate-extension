# Community Translate for Proton

> **Unofficial community project.** Not affiliated with, endorsed by or supported by Proton AG. “Proton” and
> “Proton Translate” are trademarks of Proton AG. Proton may ask at any time for this project to be taken down, or for
> its ownership to be transferred to them: open an issue and it will be done.

A browser extension (Chromium and Firefox) around [Proton Translate](https://translate.proton.me).

## Features

- Side panel with the full Proton Translate site, including sign-in
- Icon next to selected text, opening the translation in place
- Right-click: translate a selection, an image or a linked PDF / document
- `Alt+Shift+T` translates the selection
- Toolbar popup for typed or pasted text
- Settings: target language, selection icon
- No history

## Install

Download the zip for your browser from the latest GitHub release.

- **Chromium** (Chrome, Brave, Edge): unzip, open `chrome://extensions`, enable *Developer mode*, *Load unpacked*.
- **Firefox**: install the signed `.xpi` if the release has one. Otherwise open `about:debugging`, *This Firefox*,
  *Load Temporary Add-on* (removed when Firefox closes).

## Limits

Translations use your own Proton session and count against its allowance. Signed out, that is small. Images and
documents need an account.

## How it works

The extension loads the real site in frames of its own: the side panel, and a hidden one that the popups type into and
read from. Encryption and sign-in are the site's. To frame it, the extension rewrites the `frame-ancestors` part of the
site's Content-Security-Policy, for its own frames only.

This depends on the site's markup. If Proton redesigns it, fix `src/lib/site-dom.ts`.

## Development

```sh
pnpm install
pnpm dev            # or dev:firefox
pnpm check && pnpm test
pnpm build && pnpm e2e   # drives the real site with Brave; uses your visitor allowance
pnpm zip && pnpm zip:firefox
```

Builds land in `dist/`: load `dist/chrome-mv3` or `dist/firefox-mv3` to try them.

To release, set the version in `package.json`, then push the matching tag (`v1.2.3`).

## Licence

GPL-3.0-or-later. Language list from Proton's [WebClients](https://github.com/ProtonMail/WebClients) (GPL-3.0).
