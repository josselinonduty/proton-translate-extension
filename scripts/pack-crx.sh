#!/usr/bin/env bash
# Signs the Chromium build as a .crx and writes the update manifest Chrome reads to find it.
# Usage: CRX_KEY=key.pem scripts/pack-crx.sh   (after `pnpm build`)
set -euo pipefail
cd "$(dirname "$0")/.."

: "${CRX_KEY:?set CRX_KEY to the signing key}"
chrome=${CHROME:-google-chrome}
version=$(node -p 'require("./package.json").version')
name=proton-translate-extension-$version.crx
repository=${GITHUB_REPOSITORY:-josselinonduty/proton-translate-extension}

"$chrome" --headless --pack-extension="$PWD/dist/chrome-mv3" --pack-extension-key="$(realpath "$CRX_KEY")" >/dev/null
mv dist/chrome-mv3.crx "dist/$name"

# The ID is the start of the public key's hash, written with the letters a to p.
id=$(openssl pkey -in "$CRX_KEY" -pubout -outform DER | sha256sum | head -c 32 | tr '0-9a-f' 'a-p')
cat > dist/updates.xml <<XML
<?xml version="1.0" encoding="UTF-8"?>
<gupdate xmlns="http://www.google.com/update2/response" protocol="2.0">
  <app appid="$id">
    <updatecheck codebase="https://github.com/$repository/releases/download/v$version/$name" version="$version" />
  </app>
</gupdate>
XML
echo "dist/$name ($id)"
