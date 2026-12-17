# PDF Magic Desktop

Local-first desktop shell for the PDF Magic suite. This first development build has an offline viewer for its own generated sample, a local selection dialog that refuses to open documents without verified scanning, and a compiler status panel.

## Run from source

Use Node.js 24 and npm on a platform supported by Electron:

```sh
npm ci
npm test
npm start
```

Choose **View built-in sample** to exercise the PDF.js renderer without using a private file. **Choose a PDF** opens the OS selector but does not read, scan, parse, download, or launch the selected file. Until a reviewed scanner handoff is connected, every selection is blocked. This is not a replacement for [PDF Magic Opener](https://github.com/PDF-magic/opener), and no file associations change.

The sandboxed renderer does not receive local paths or arbitrary bytes; its preload exposes only the sample and chooser actions. The main process checks the originating window and frame, only serves an explicit local asset allowlist, declines navigation, permissions and downloads, and blocks external requests. It loads pinned Electron and Apache-licensed PDF.js from their npm packages without copying sibling tool source or artwork. See the installed dependencies’ notices if packaging a distribution.

Next: integrate the [Viewer](https://github.com/PDF-magic/viewer) experience behind a reviewed byte adapter; connect the local [Compiler](https://github.com/PDF-magic/compiler) with a bounded subprocess/output contract; connect the [Opener](https://github.com/PDF-magic/opener) with local scanning, current signatures, integrity verification and a fail-closed handoff. The existing macOS opener does not establish equivalent Linux or Windows scanner support. No installers or default file handlers are distributed.
