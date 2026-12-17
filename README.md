# PDF Magic Desktop

Local-first desktop shell for the PDF Magic suite. This first development build has an offline viewer for its own generated sample, a local PDF library, a selection dialog that refuses to open documents without verified scanning, and a compiler status panel.

## Run from source

Use Node.js 24 and npm on a platform supported by Electron:

```sh
npm ci
npm test
npm start
```

Choose **View built-in sample** to exercise the PDF.js renderer without using a private file. **Choose a PDF** opens the OS selector but does not read, scan, parse, download, or launch the selected file. Until a reviewed scanner handoff is connected, every selection is blocked. This is not a replacement for [PDF Magic Opener](https://github.com/PDF-magic/opener), and no file associations change.

The sandboxed renderer does not receive local paths or arbitrary PDF bytes. The main process checks the originating window and frame, only serves an explicit local asset allowlist, declines navigation, permissions and downloads, and blocks external requests. It loads pinned Electron and Apache-licensed PDF.js from their npm packages without copying sibling tool source or artwork. See the installed dependencies’ notices if packaging a distribution.

## Local PDF library

Drop PDFs onto **PDF library** or choose **Choose PDFs to copy**. Each selected PDF is copied into the app’s private `library-v1` folder under Electron’s `userData`. Originals are not modified. Create named folders and move a copy using its folder selector. Folders and file labels survive an app restart. Folders organize the catalog, not the original filesystem.

The catalog is local, not synced, and persists until the app’s data is cleared. Import accepts up to 8 files at a time (32 MiB each), 256 PDFs totaling 512 MiB, and 64 folders. A PDF extension and `%PDF-` header are not a safety check. Imported copies are **unverified** and cannot be parsed, previewed, or opened in this build. No document paths or bytes are sent back to the renderer. Clearing app data also deletes the app’s copies; originals remain untouched.

Next: integrate the [Viewer](https://github.com/PDF-magic/viewer) experience behind a reviewed byte adapter; connect the local [Compiler](https://github.com/PDF-magic/compiler) with a bounded subprocess/output contract; connect the [Opener](https://github.com/PDF-magic/opener) with local scanning, current signatures, integrity verification and a fail-closed handoff. The existing macOS opener does not establish equivalent Linux or Windows scanner support. No installers or default file handlers are distributed.
