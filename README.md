# Pi Translator

A Manifest V3 Chrome extension that translates web pages through `@earendil-works/pi-ai`. Translations appear inline next to the original text so you can read both side by side.

See the [privacy policy](PRIVACY.md) for how Pi Translator processes translation text, credentials, and settings.

## Features

- Click the extension icon or right-click a page and choose **Translate entire page**
- Select text, right-click, and choose **Translate selected text**; a compact panel shows progress and then the translation
- Translations are injected as sibling blocks — the original text is never removed on ordinary pages
- Visible content translates first; more is queued as you scroll
- Available YouTube captions, including auto-generated tracks, are pretranslated in a playback-rate-aware rolling window and shown in saved bilingual or translation-only mode
- Text-based PDFs open in a PDF.js reader with selectable original pages, synchronized progressive translations, page highlighting, search, copy, encrypted-file support, and explicit complete-document translation
- Large pages are split into batches and translated with bounded parallel requests; oversized blocks are broken down recursively
- Inline code, file paths, URLs, math expressions, and common technical terms are protected by placeholder substitution so they are never mangled
- Select any browser-compatible `pi-ai` provider and text model, search large provider/model catalogs, authenticate with provider-scoped API keys or supported account OAuth, or use a custom OpenAI-compatible endpoint
- Translation appearance is customizable with three presets, safe typography/layout controls, separate light/dark colors, and live contrast feedback
- Individual domains can be disabled from the options page

## Project Structure

| File | Purpose |
|---|---|
| `manifest.json` | Manifest V3 configuration |
| `icons/` | Extension icon source and generated PNG sizes |
| `src/auth/` | Browser provider catalog, API adapters, credential storage, endpoint resolution, and provider OAuth flows |
| `src/background/` | MV3 listener entrypoint, auth port, controller, permissions, injection, and orchestration |
| `src/content.js` | Bundled content entrypoint and lifecycle owner |
| `src/content/` | Extraction, viewport, rendering, selection, styling, and YouTube modules |
| `src/translation/` | API requests, cache, chunking, responses, and protected fragments |
| `src/shared/` | Settings, appearance, messages, frame rules, logging, and sessions |
| `src/options/` | React options application, Radix UI sections, state model, Chrome adapters, previews, and scoped styles |
| `src/pdf/` | PDF.js reader, source validation, text and layout analysis, rendering, and persistent translation cache |
| `extension.config.mjs` | Extension.js development profile and context logging configuration |
| `scripts/verify-build.mjs` | Production manifest, file-reference, content-bundle, and size checks |
| `test/` | Vitest unit tests and compatibility fixtures |
| `e2e/` | Playwright tests that load `dist/chrome` |
| `docs/TESTING.md` | Manual QA checklist |

## Installation

Open [Pi Translator in the Chrome Web Store](https://chromewebstore.google.com/detail/pi-translator/eaohebjfpecmhfnfchihjdnnlogkgcpe) and select **Add to Chrome**.
Then [configure your translation provider](#configuration).

### Chrome (local build)

1. Open `chrome://extensions/`
2. Enable **Developer mode**
3. Run `npm run build`
4. Click **Load unpacked** and select `dist/chrome`
5. Open the extension's **Details → Extension options** to select and authenticate a provider before use

### Ladybird (experimental)

Use a Ladybird build that supports `--load-extension` and Manifest V3 background scripts.
Ladybird runs the background module in a page, so the Chrome service worker manifest cannot load directly.
Browser compatibility is still unverified.

1. Run `npm ci` and `npm run build:ladybird` from the repository root.
2. Close Ladybird to release the current profile.
3. Run `Ladybird --load-extension "$PWD/dist/ladybird"` with the path to your Ladybird executable.
4. Open the extension options, configure a provider, and test translation on an ordinary web page.

## Configuration

Open **Extension options → Translation** to set the target language, choose a provider and model, and test the connection.
Use the sidebar to switch sections, or use the menu at the top on narrow screens.

**Save changes** applies the draft in all sections.
To restore the last saved settings, choose **Discard → Discard changes**.
This does not undo changes to credentials or permissions.

The options interface uses locally bundled React and Radix Themes, Colors, Icons, and interaction primitives, with native form controls retained where browser semantics are stronger.

| Setting | Description |
|---|---|
| Provider | Any browser-compatible provider registered by `pi-ai`, plus **Custom OpenAI-compatible** |
| Authentication | API-key flow for browser-compatible providers; account OAuth for Anthropic, GitHub Copilot, Kimi For Coding, OpenAI Codex, OpenRouter, Radius, and xAI |
| Model | A searchable text/chat model catalog for the selected provider; custom endpoints accept an exact model ID |
| Thinking Level | Default preserves existing model behavior; choose a supported reasoning level from Off through Max. Custom endpoints expose basic levels through High and must support the selected effort. Higher levels may increase latency and cost. |
| Max concurrent requests | Maximum simultaneous translation requests for the selected provider, from 1 to 10 (default: 5) |
| Custom Base URL | Responses API root for **Custom OpenAI-compatible**, including `/v1` |
| Target Language | Language to translate into (default: `Traditional Chinese (Taiwan)`) |
| System Prompt Template | Stable translation rules; supports `{{targetLanguage}}`, `{{itemCount}}`, and `{{itemKind}}` |
| User Prompt Template | Translation request and source data; must include `{{sourcePayload}}` and also supports the system-template variables |
| Reading Appearance | Calm Reading, Minimal, and High Contrast presets plus font, size, spacing, surface, accent, label, animation, and separate light/dark colors |
| Selection Panel Appearance | Mist Blue, Jade Note, or Warm Paper with independent width, font size, line height, radius, opacity, position, and light/dark colors |
| YouTube Subtitle Display | **Original and translation** keeps each native cue visible with its matching translation; **Translation only** hides that cue after its translation is ready |
| Show “Restore original page” in the context menu | Show the right-click command to remove page translations and stop pending work (on by default) |
| Toggle translation with the toolbar button | Click again to restore the original page, even while translation is in progress (off by default) |
| Disabled Domains | One domain per line; translation is silently skipped on matching hostnames |

In **Translation → Model connection**, lower **Max concurrent requests** if your provider reports rate limits.
The default of five now applies across tabs in this Chrome profile, not separately to each page or PDF.
For example, with a limit of three, a page using two slots leaves one for a PDF on the same provider.
Models from the same provider share the limit, and all **Custom OpenAI-compatible** endpoints share one limit.
Other providers have independent limits.

**Save changes** updates the limit for queued work without cancelling active requests.
**Test Connection** uses the saved limit for the provider being tested.
Selected text and current captions get priority when a slot opens.
Cached results do not use slots.
This setting does not limit requests or tokens per minute.

In **Appearance**, switch between **Page text** and **Selection panel** to edit each style independently.
Choose **Preview** on a narrow screen to jump to the sample.
Reading and subtitle previews use local examples, not provider requests.
If no example matches the target language, the preview uses English without changing your setting.

**Page text** warns if the selected text and background colors fall below WCAG AA contrast.
**Reset appearance** restores Calm Reading and Mist Blue in the draft.
Select **Save changes** to apply changes to the next translation.
Translations already on the page do not change.

Older underline settings are ignored and safely migrate to the Calm Reading appearance. Arbitrary CSS and font names are not accepted.

Page translations appear below the source and follow its text column where the page layout permits.
The saved inline maximum width still applies.

![Compact inline translations shown below their source text](docs/images/compact-inline-translation.png)

In **YouTube subtitles**, the default display mode is **Translation only**.
The selected mode applies when subtitle translation next starts or an active session is restored.

Thinking level preferences are preserved when switching models. If a saved level is unsupported, Settings marks it unavailable and requests use model defaults until a supported level is selected. Changing the level separates both page and PDF translation caches.

The options page also shows authentication and endpoint-permission status, a live prompt preview, and a **Test Connection** button that sends a sample request through the selected `pi-ai` model.

Credentials are stored by provider in `chrome.storage.local` with trusted-extension-context access. They are not synced, rendered back into the options form, or included in diagnostics. Existing `apiKey`/`baseUrl` settings migrate once: the secret moves out of sync storage, the default OpenAI URL maps to OpenAI, and other URLs map to **Custom OpenAI-compatible**. See [Authentication and providers](docs/AUTHENTICATION.md) for provider-specific behavior and browser limitations.

The extension requests access to supported YouTube pages for its in-player subtitle control.
It separately requests optional host access only for the selected model endpoint origin and any origin needed to authenticate or discover that provider.
When opening a remote PDF reader, it also requests only that PDF source origin and keeps the original PDF tab open.
PDF bytes stay in the browser, while extracted text is sent to the configured translation provider.

## Usage

### Translate a page

1. Open any `http://` or `https://` page
2. Click the extension icon, or right-click a blank area and choose **Translate entire page**
3. Translations appear below each original text block as the content enters the viewport
4. Right-click a blank area and choose **Restore original page** to remove the translations and stop page translation without reloading

In **Settings → Advanced**, you can hide the restore command or make the toolbar button alternate between translating and restoring the current page.
Choose **Save changes** to apply these independent preferences.
Restore does not affect selected-text translations, the YouTube subtitle control, or the PDF Reader.

### Translate a PDF

1. Open a text-based HTTP or HTTPS PDF in Chrome
2. Click the extension icon and approve access to that PDF origin if Chrome asks
3. Read the selectable original pages beside progressive translations in the Pi PDF Reader tab
4. Navigate or scroll to prioritize nearby pages, or choose **Translate entire document** after reviewing its character estimate
5. Use **Choose PDF** as a fallback for a local, authenticated, redirected, or encrypted file

![Pi PDF Reader showing original pages beside progressive translations](docs/images/pdf-reader.png)

Scanned image-only documents report that OCR is not supported.
Formula-heavy and uncertain structured regions remain visible in the original PDF instead of being translated as prose.
The reader never modifies the source PDF and does not export a translated PDF.

### Translate YouTube subtitles

1. Open a YouTube video that provides native or auto-generated captions
2. Click the Pi Translator icon inside the video’s bottom control bar; it turns on available captions and starts subtitle translation
3. In Settings, choose **Original and translation** for a bilingual view or **Translation only** to hide each matched native cue after its translation is ready
4. Play the video; the extension keeps about 60 seconds of real-time lead by requesting 60 seconds at 1×, 90 seconds at 1.5×, and 120 seconds at 2×
5. Continue playing, change speed, or seek elsewhere; rate changes resize the rolling window, seeks prioritize the new position, and visible-caption translation remains the fallback when timed captions are unavailable

The first captions after startup can remain native while the initial API batch finishes.
Progressive auto-caption fragments use a translation only when they uniquely match the active timed cue; arbitrary fuzzy matching is never used.
When timed captions are unavailable, each visible caption slot keeps one request active and coalesces further mutations to its latest text.
Consecutive short cues can share a request.
Across tabs, subtitles use at most five requests per provider, or fewer if you set a lower limit.

Clicking the in-player icon opens a diagnostic panel that records sanitized track discovery, prefetch availability, cache paths, fallback coalescing, API progress, and render outcomes.
A temporary “captions not visible” error returns to active automatically when native captions appear.
Use **Copy diagnostics** to share a report; API keys, caption text, prompts, responses, and timed-caption URLs are not included.

The pinned Chrome toolbar icon keeps its original whole-page translation behavior.

Videos without an available YouTube caption track are not transcribed from audio.

### Translate selected text

1. Highlight text on the page
2. Right-click the selection and choose **Translate selected text**
3. The panel shows **Translating…**, then the result without a heading or language label
4. Read the result, use **Show more** for long translations, or dismiss the panel with its close button or `Escape`
5. If an initiated request fails, use **Try again** in the panel; dismissing a pending panel keeps its eventual result hidden

In **Appearance → Selection panel → Panel style**, choose **Mist Blue** (default), **Jade Note**, or **Warm Paper**.
Each style has a light and a dark palette.
When you switch styles, colors and corner radius follow the new style only if they matched the previous defaults.
It keeps the panel position, width, font size, line height, opacity, and bilingual reading settings.

![Mist Blue with a translation icon, Jade Note with a green line, and Warm Paper with a bookmark, in light and dark modes](docs/images/selection-panel-styles.png)

## Development

```bash
npm install       # install exact development dependencies and the Husky hook
npm run dev       # Extension.js development build with labeled context logs
npm run build     # production Chrome artifact in dist/chrome
npm run preview   # preview the production Chrome build
npm run check     # module checks, unit tests, production build, artifact verification
npm run e2e:mock  # production-artifact Playwright smoke suite with a local API
npm run e2e:pdf   # PDF reader Playwright smoke suite with local PDF and API fixtures
npm run pack      # production build plus dist/pi-translator-<version>-chrome.zip
npm run icons     # regenerate extension icon PNGs from icons/icon.svg
```

Extension.js telemetry is disabled by every repository command.
Development uses the isolated persistent profile at `dist/extension-profile-chrome` and labels background, content, options, and page logs.
Use `dist/extension-js/chrome/ready.json` for readiness metadata and filter terminal output by the context label, tab URL, or event name.

The Husky pre-commit hook formats, lints, and organizes imports in staged supported files with Biome.
For manual production testing, load `dist/chrome` from `chrome://extensions/`.
Do not load the repository root because source modules are not the store artifact.

## Releases

Run `npm run changeset` and commit the generated file with each user-visible change.
The release workflow opens a version pull request, then builds a verified Chrome ZIP, pushes a `v<version>` Git tag, and creates a GitHub Release after that pull request is merged.
A separate job submits the new release ZIP to the Chrome Web Store for review and publication after approval.
To submit an existing release without rebuilding it, run **Actions → Release** on `main` with `store_tag` set to its tag.
See the [release procedure](docs/RELEASING.md) for setup, verification, and recovery.

## Notes

- The extension never auto-translates on navigation; it must be triggered manually each time
- `chrome://` and other non-HTTP pages are rejected without making any request
- On dynamic pages, visible content continues to queue as the DOM changes; retrigger translation if needed after significant page updates
