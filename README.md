# PDF Magic Desktop

Local-first desktop shell for the PDF Magic suite. This development build has a local PDF library alongside an offline preview of its own generated sample.

## Run from source

Use Node.js 24 and npm on a platform supported by Electron:

```sh
npm ci
npm test
npm start
```

Select a library card’s cover to show its metadata in the preview pane. Use **Preview built-in sample** to see an actual page, then **Open in Viewer** for a larger view of that sample. Imported PDFs cannot be opened or rendered without a verified scanner handoff. **Compile** exports Markdown through the explicitly configured local Compiler, as described below. No file associations change.

The sandboxed renderer does not receive local paths or arbitrary PDF bytes. The main process checks the originating window and frame, only serves an explicit local asset allowlist, declines navigation, permissions and downloads, and blocks external requests. It loads pinned Electron and Apache-licensed PDF.js from their npm packages without copying sibling tool source or artwork. See the installed dependencies’ notices if packaging a distribution.

## Local PDF library

Drop PDFs onto **PDF library** or choose **Import PDFs**. Each selected PDF is copied into the app’s private `library-v1` folder under Electron’s `userData`. Originals are not modified. Create and filter categories from the Library. Select a document, then use **Move to category** in the preview pane to organize it. Existing folder labels appear as categories without changing the stored catalog. Category assignments and file labels survive restart and do not change the original filesystem.

The catalog is local, not synced, and persists until the app’s data is cleared. Import accepts up to 8 files at a time (32 MiB each), 256 PDFs totaling 512 MiB, and 64 categories. A PDF extension and `%PDF-` header are not a safety check. Imported copies are **unverified** and cannot be parsed, previewed, or opened in this build. No document paths or bytes are sent back to the renderer. Clearing app data also deletes the app’s copies; originals remain untouched.

### Page thumbnails

The built-in sample card shows a real page 1 PNG rendered offline by the bundled PDF.js. The thumbnail queue is bounded, checks the immutable bytes against the approved SHA-256, renders only page 1, and keeps a small in-memory cache. Imported copies remain unverified and show no page image. PDF Magic Opener’s installed workflow scans and then launches an approved external app; its scan-only API is restricted to trusted Maximum-generated copies, not arbitrary imported PDFs. An external-document integration needs a separately reviewed scan-only result bound to the exact stored bytes, plus a dedicated isolated worker. The app does not reuse any historical scan result or treat a file label as approval.

Next: integrate the [Viewer](https://github.com/PDF-magic/viewer) experience behind a reviewed byte adapter; connect the [Opener](https://github.com/PDF-magic/opener) with local scanning, current signatures, integrity verification and a fail-closed handoff. The existing macOS opener does not establish equivalent Linux or Windows scanner support. No installers or default file handlers are distributed.

## Compile a Markdown document locally

On macOS or Linux, opt in from a trusted terminal. Desktop does not install Python or Compiler, find your repositories, or choose an interpreter for you. Provide an absolute path to a separately installed, trusted Python virtual environment with Compiler’s documented dependencies; verify the binary fingerprint from that environment before enabling it. Use the official [Compiler snapshot](https://github.com/PDF-magic/compiler/tree/ff14571af1f1bd03080d7d89e221aa4b85a35008); any changed tracked file causes export to stop.

Set these environment variables before running `npm start`:

- `PDF_MAGIC_ENABLE_COMPILER=1`
- `PDF_MAGIC_COMPILER_ROOT`: absolute path to the exact Compiler checkout
- `PDF_MAGIC_COMPILER_PYTHON`: absolute path to the separately installed venv’s Python
- `PDF_MAGIC_COMPILER_PYTHON_SHA256`: SHA-256 of the verified Python executable (follow the venv symlink when hashing)

Choose **Compile**, pick a small Markdown file (plain prose and basic formatting only; no links or assets), then pick a new PDF filename. The app exports privately, refuses to overwrite, and does not open the generated PDF. The isolated renderer never receives paths, input, commands, or PDF data from this export. The trusted main process copies and checks the pinned Compiler snapshot before running a fixed CLI in temporary storage. The Python audit guard denies Python socket and subprocess calls for this operation; it is defense in depth, not an OS sandbox or protection from malicious Python dependencies. Only opt in with a trusted runtime and dependencies. No Compiler source/assets are distributed with Desktop. Windows export is currently unavailable.
