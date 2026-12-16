# Element Pro for Windows

Independent customization of Element Desktop 1.12.37, Windows x64. The renderer protects math before Markdown parses headings, lists and tables. Supports dollar and backslash delimiters, local KaTeX and a separate Element Pro profile.

## Build

Use Node.js 24 and npm. Copy app.asar and webapp.asar from the official 1.12.37 Windows x64 resources directory into this checkout. verify.cjs pins both input hashes. Other versions require review of the renderer hook.

    npm ci
    npm run build
    npm test

## Local installation

1. Extract the official Electron 45.6.1 Windows x64 zip to a new user-owned directory. Verify its checksum against the Electron release.
2. Rename electron.exe to Element Pro.exe. Copy app.asar.unpacked and build from the matching Element resources into the new resources directory.
3. Copy both compiled release/*.asar files into the new resources directory. Launch Element Pro.exe there. Sign in separately. Keep the original app and profile intact.

This local build is unsigned and disables official automatic updates. Rebase and rebuild for security releases. Never publish user profiles, credentials or chat samples.

The customization is GPL-3.0-only. See LICENSE. Upstream [Element Desktop](https://github.com/element-hq/element-desktop) and [Element Web](https://github.com/element-hq/element-web) and third-party components retain their own licenses. No upstream app binaries are distributed here.
