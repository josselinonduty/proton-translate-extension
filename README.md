# Proton Translate Extension

> **Unofficial community project.** Not affiliated with, endorsed by or supported by Proton AG. “Proton” and
> “Proton Translate” are trademarks of Proton AG. Proton may ask at any time for this project to be taken down, or for
> its ownership to be transferred to them: open an issue and it will be done.

A browser extension (Chromium and Firefox) around [Proton Translate](https://translate.proton.me).

## Features

- Side panel with the full Proton Translate site, including sign-in
- Icon next to selected text, opening the translation in place
- Right-click: translate a selection, an image or a linked PDF / document
- `Alt+Shift+T` translates the selection
- `Alt+Shift+R`, or right-click *Replace selection with translation*, replaces the selected text of a field with its
  translation into your *Write in* language (English by default); `Ctrl+Z` brings the original back
- A button by the focused text area or rich text editor, or right-click *Translate whole field* on any field, replaces
  all of its text with the translation into your *Write in* language; formatting is not kept, `Ctrl+Z` brings it back
- Toolbar popup for typed or pasted text, with one click to swap the two texts and their languages
- Buttons on the page can be turned off for a site, from the toolbar popup; right-click and shortcuts still work there
- Settings: target language, *Write in* language, selection icon, field button, sites with buttons turned off
- No history

## Install

### Chrome on Linux, with updates

```sh
sudo mkdir -p /usr/share/google-chrome/extensions
echo '{"external_update_url":"https://github.com/josselinonduty/proton-translate-extension/releases/latest/download/updates.xml"}' | sudo tee /usr/share/google-chrome/extensions/lkmoliflafhjcngojpaccmoihndjgjfl.json
```

Then restart Chrome. To uninstall, delete that file.

### Other browsers and systems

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

This depends on the site's markup. If Proton redesigns it, fix `src/site/site-dom.ts`.

## Layout

| Folder | What is there |
| --- | --- |
| `src/entrypoints` | The extension's scripts and pages |
| `src/background` | Used by the background: the hidden frame, translations, side panels, menus |
| `src/site` | Runs inside the site's own frames and reads or drives its markup |
| `src/ui` | Components and hooks shared by the popup, bubble, panel and settings |
| `src/lib` | Shared by all of the above: messages, settings, languages |

## Development

```sh
pnpm install
pnpm dev            # or dev:firefox
pnpm check && pnpm test && pnpm knip
pnpm build && pnpm e2e   # drives the real site with Brave; uses your visitor allowance
pnpm build && pnpm e2e:field   # the field button on local pages, with a stand-in translation
pnpm zip && pnpm zip:firefox
```

Builds land in `dist/`: load `dist/chrome-mv3` or `dist/firefox-mv3` to try them.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org): `feat:` and `fix:` decide the next
version. On `main`, [release-please](https://github.com/googleapis/release-please) keeps a release pull request open
with that version and its changelog; merging it publishes the release. The release signs the `.crx` with the
`CRX_PRIVATE_KEY` secret: the key decides the extension's ID, so keep a copy of it.

## Licence and assets

GPL-3.0-or-later. The language list, the icons, and the logo come from
[ProtonMail/WebClients](https://github.com/ProtonMail/WebClients). Its code is GPL-3.0, but that licence does not cover
the Proton Translate logo and name: they are Proton AG's trademarks, and Proton's terms require written permission to
use them, and this project has not been given it.

The Inter typeface is under the SIL Open Font License.
