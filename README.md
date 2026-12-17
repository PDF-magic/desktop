# PDF Magic Desktop

Local-first desktop shell for the PDF Magic suite. This development build has a local PDF library alongside an offline preview of its own generated sample.

## Run from source

Use Node.js 24 and npm on a platform supported by Electron:

```sh
npm ci
npm test
npm start
```

Select a library card’s cover to show its metadata in the preview pane. Use **Preview built-in sample** to see an actual page, then **Open in Viewer** for a larger view of that sample. Imported PDFs cannot be opened or rendered without a verified scanner handoff. **Compile** reports that the local Compiler adapter is not connected; it does not read files or execute commands. No file associations change.

The sandboxed renderer does not receive local paths or arbitrary PDF bytes. The main process checks the originating window and frame, only serves an explicit local asset allowlist, declines navigation, permissions and downloads, and blocks external requests. It loads pinned Electron and Apache-licensed PDF.js from their npm packages without copying sibling tool source or artwork. See the installed dependencies’ notices if packaging a distribution.

## Local PDF library

Drop PDFs onto **PDF library** or choose **Import PDFs**. Each selected PDF is copied into the app’s private `library-v1` folder under Electron’s `userData`. Originals are not modified. Create and filter categories from the Library. Select a document, then use **Move to category** in the preview pane to organize it. Existing folder labels appear as categories without changing the stored catalog. Category assignments and file labels survive restart and do not change the original filesystem.

The catalog is local, not synced, and persists until the app’s data is cleared. Import accepts up to 8 files at a time (32 MiB each), 256 PDFs totaling 512 MiB, and 64 categories. A PDF extension and `%PDF-` header are not a safety check. Imported copies are **unverified** and cannot be parsed, previewed, or opened in this build. No document paths or bytes are sent back to the renderer. Clearing app data also deletes the app’s copies; originals remain untouched.

Next: integrate the [Viewer](https://github.com/PDF-magic/viewer) experience behind a reviewed byte adapter; connect the local [Compiler](https://github.com/PDF-magic/compiler) with a bounded subprocess/output contract; connect the [Opener](https://github.com/PDF-magic/opener) with local scanning, current signatures, integrity verification and a fail-closed handoff. The existing macOS opener does not establish equivalent Linux or Windows scanner support. No installers or default file handlers are distributed.

### Page thumbnails

The built-in sample card shows a real page 1 PNG rendered offline by the bundled PDF.js. The thumbnail queue is bounded, checks the immutable bytes against the approved SHA-256, renders only page 1, and keeps a small in-memory cache. Imported copies remain unverified and show no page image. PDF Magic Opener’s installed workflow scans and then launches an approved external app; its scan-only API is restricted to trusted Maximum-generated copies, not arbitrary imported PDFs. An external-document integration needs a separately reviewed scan-only result bound to the exact stored bytes, plus a dedicated isolated worker. The app does not reuse any historical scan result or treat a file label as approval.
