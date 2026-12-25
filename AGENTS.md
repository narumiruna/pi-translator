# Repository Guidelines

## Language and Terminology

- Follow ASD-STE100 (Simplified Technical English) for English technical prose when applicable.
  - Use approved vocabulary and sentence structures where practical.
  - Preserve technical accuracy when ASD-STE100 conflicts with established terminology.
- Keep proper nouns and technical terms in English.
- Use terminology consistently throughout the response.

## Technical Documentation

- Make rules specific, actionable, and verifiable.
- Use indented sub-items for rules that depend on a parent rule.
- Put each prose sentence on a separate source line.
- Use Mermaid syntax for diagrams when a diagram improves clarity.
- Prefer concrete explanations and examples over abstract descriptions.
- Do not add diagrams, examples, or sections that provide no useful information.

## Build, Test, and Development Commands

- Do not edit generated artifacts in `dist/`.
- Run `just check` to verify changes.
  - If `just` is unavailable, run `npm run check`.
- [UNREVIEWED] To run one unit test file, use `npm test -- test/api.test.js`.
- For manual production checks, run `npm run build`, then use **Load unpacked** on `dist/chrome`.

## Coding Style & Naming Conventions

- Use plain JavaScript; add dependencies only when required by the requested change.
- Use camelCase names and imperative helper names such as `renderPageTranslationUpdates`.
- Give each source file one main responsibility.
  - Split logic when it can be changed or tested independently.
- Prefer data attributes such as `data-translate-*` for extension-owned DOM markers.

## Testing Guidelines

- [UNREVIEWED] Add or update tests in `test/*.test.js` when changing chunking, storage validation, masking, or merge behavior.
  - Prefer targeted fixture-based cases over broad mocks.
- For UI and injection changes, also run the manual checklist in [docs/TESTING.md](docs/TESTING.md).

## Commit & Pull Request Guidelines

- Use Conventional Commit subjects: `<type>[(<scope>)][!]: <description>`.
- Keep each commit scoped to one change.
- Include the following in pull requests:
  - A brief problem and solution summary.
  - Test evidence from `just check`.
  - Screenshots or a short recording for rendering or UI changes.
  - Notes about permission, API, or domain-behavior changes.

## Security & Configuration Tips

- Never hardcode API keys or commit real credentials.
- Keep API access constrained to the configured base URL origin, and preserve the current behavior of skipping unsupported or risky pages rather than forcing translation.

## Known pitfalls

- Playwright `fill()` on a newly loaded searchable provider can append to the initial label under CPU load.
  - Click the input first, fill the query, and wait for the matching option before pressing Enter; reproduce with Chromium CPU throttling.
- PDF.js 6 requires native `Map.prototype.getOrInsertComputed` and removes `PageViewport.convertToViewportRectangle`; use `convertToViewportPoint` for both box corners and run the packaged PDF regression when upgrading.
- Full `pi-ai` SDK entrypoints retain unused SDK resources and duplicate catalog metadata.
  - Keep `scripts/browser-sdk-rules.mjs` streaming-only and catalog metadata lossless; validate the compiled SDK fixtures before upgrading rather than raising artifact budgets.
- Reference additional HTML entrypoints from `manifest.json` so Extension.js bundles them.
- During in-flight page translation, `chrome.tabs.sendMessage` can fail when the tab reloads, closes, or loses its content script; treat this as normal session teardown instead of logging a hard error.
- Symptom: `just` recipes expand `$$name` to a PID plus literal text.
  - Cause: unlike Make, just recipes pass `$name` directly to the shell.
  - Fix: use `$name` and `$(...)` in recipes.
- Chrome context menu click handlers do not expose page click coordinates, so selection-adjacent UI should anchor to the current DOM selection range instead.
- Symptom: `Cannot create item with duplicate id ...` runtime errors during menu setup.
  - Cause: `chrome.contextMenus.create`/`removeAll` need callback-wrapped sequencing and `runtime.lastError` consumption.
  - Fix: use the existing context menu promise helpers instead of raw `await chrome.contextMenus.*`.
- For fixed overlays that switch from corner anchoring to explicit `top`/`left` positioning, also clear the opposite edges with `right: auto` and `bottom: auto`; otherwise the box can stretch to the viewport edge.
- When a message payload adds new UI state like selection anchors or display mode, verify those fields are forwarded through every render wrapper, not just the background-to-content send.
- Carry selection request IDs through every panel message.
- Reusing a Playwright Chromium persistent profile after a crashed run can leave `Singleton*` lock files behind; clear them before the next `launchPersistentContext` or Chromium may exit immediately.
- Chrome for Testing may store unpacked extension metadata in `Secure Preferences`, making direct host-permission seeding unreliable.
  - For extension e2e, load a temporary copy of the extension manifest with required `host_permissions` instead of editing profile preferences.
- Symptom: X/Twitter post pages show no translatable text or cannot render a note.
  - Cause: tweet bodies may be either `div[data-testid="tweetText"]` or `article[data-tweet-id] div[dir="auto"].whitespace-pre-wrap`, and X may wrap them in an identity CSS transform.
  - Fix: treat tweet text variants as readable direct note targets and allow identity transforms in note insertion checks.
- Symptom: Threads post pages show no inline page translations.
  - Cause: post bodies are `div[lang]` blocks with `span[dir="auto"]`, include a nested native `Translate` button, and may sit inside a `perspective: 1px` scroll region.
  - Fix: treat those language blocks as social text, skip interactive descendants during extraction, and do not treat ancestor perspective alone as unsafe for note insertion.
- Symptom: third-party comments such as Disqus stay untranslated.
  - Cause: cross-origin iframe DOM is isolated from the top content script and source IDs collide across frame-local sessions.
  - Fix: request only site-profile-declared frame origins, inject per frame, and route extraction/rendering through frame-aware sessions.
- Symptom: user-sized previews look viewport-safe but are clipped on narrow options pages.
  - Cause: explicit child widths contribute to CSS Grid intrinsic sizing while the outer panel hides overflow.
  - Fix: set `min-width: 0` through the grid chain and express preview width as `min(configured-width, 100%)`; assert child bounds, not only document scroll width.
- Symptom: later Schiit FAQ and guide entries stay untranslated.
  - Cause: Schiit article bodies switch from semantic `p` blocks to direct child `div` blocks.
  - Fix: keep the Schiit article profile rooted at the enclosing `.pad` (so headings remain included) and treat `.body` direct `div` children as explicit prose/direct note targets.
- Keep the normal translation debounce for uncached YouTube captions.
- Symptom: YouTube subtitle startup failures are indistinguishable from unrelated YouTube or uBlock console messages, and rapid caption events remove the root cause from the report.
  - Fix: show a player-local diagnostics panel with pause/copy controls, retain the first notable failure by stage, and include a redacted pipeline diagnosis.
- Symptom: YouTube diagnostics report `trackCount: 0` even though main-world player responses expose a timed track.
  - Cause: isolated-world content code cannot reliably read page-owned player globals.
  - Fix: resolve tracks in the background’s main-world probe and forward only sanitized status.
- Symptom: YouTube reports `timedTrackAvailable: true` but prefetch remains unavailable.
  - Cause: that flag only proves a Web player `baseUrl` field exists; current raw timed-text URLs can return HTTP 200 with an empty body while native requests add runtime proof/client parameters.
  - Fix: observe a bounded set of native timed-text resource URLs before enabling captions, validate the current track in the background, fetch it with YouTube credentials, and retry the advertised URL before visible fallback.
- Symptom: React options E2E changes a field in the DOM but the controlled value does not persist.
  - Cause: direct property assignment can update React's value tracker before the synthetic event runs.
  - Fix: prefer Playwright user actions, or invoke the native prototype setter before dispatching the test event.
- Symptom: importing the complete Radix Themes stylesheet adds unused layout utilities to the options artifact.
  - Fix: import the public `tokens.css` and `components.css` bundles separately when no Radix layout utilities are used, then enforce options and total artifact budgets.
    - [UNREVIEWED] If the build with `tokens.css` exceeds either budget, replace only that import in `src/options/index.jsx` with the public `tokens/colors/<palette>.css` files used by the options page, followed by `tokens/base.css`.
    - [UNREVIEWED] After a palette change, check the imports against the theme and status colors, then run `just check` and `just e2e-options`.
- When debugging the user's Chrome, use the user-selected Chrome DevTools connection.
  - Use `http://host.docker.internal:9222/` only when the user explicitly selects it.
- Symptom: translating a page immediately after `DOMContentLoaded` fails with `Receiving end does not exist`.
  - Cause: Extension.js programmatic injection resolves before its generated `document_idle` wrapper mounts the content listener.
  - Fix: poll the content-script ping after injection until the generated bundle reports ready.
- Symptom: Findy news pages report already-translated offscreen content but render no notes.
  - Cause: generic root scoring can select a related-news `article` card instead of the `.p-single__wrap` news body.
  - Fix: keep the Findy profile rooted at `.p-single__wrap`.
- Symptom: Reddit post pages translate only one long comment thread.
  - Cause: comments are `<details role="article">`, so generic root scoring can select one thread instead of the discussion.
  - Fix: keep the Reddit profile rooted at `main`.
- Symptom: Carmina leather pages translate only the hero heading and place its note over the banner.
  - Cause: the primary description is a `div.html-output`, while the semantic heading prevents fallback extraction.
  - Fix: root the Carmina profile at `#module-special-category-header` and target its `.html-output` directly.
- Keep translation notes inside unconstrained flow sources, including CSS Grid items and items in row flex containers.
  - Heading sibling notes become extra flex items and can reduce Anthology role-page prose to 20 px.
  - For sources with internal flex/grid layout or clipping, use a sibling note under a safe flow or column-flex parent.
  - Hide or skip notes when no safe placement exists.
  - Reconcile note placement after resize.
  - Use `computedStyleMap().get("height")` to distinguish `auto` from fixed height.
    - `getComputedStyle().height` returns used pixels for both.
    - A non-auto/content vertical flex basis can also prevent growth.
- YouTube recovery E2E must select the extension worker by URL, then verify stopped/running events and loss of a worker-global marker; YouTube can register its own worker after it, and Chrome can reuse worker target/version IDs after restart.
  - Synthetic MAIN-world video property overrides are not visible in the content-script isolated world; set native media time/rate instead.

## UI design rules

- Default selection translation panels to compact, tooltip-sized cards.
  - Allow panels to expand for long content.
- Default inline translations to a compact, neutral secondary line with a thin accent and an explicit translation label.
  - Avoid large card backgrounds that dominate the host page.
- Keep inline translation appearance and selection panel appearance independently configurable through presets and validated controls.
  - Do not accept arbitrary CSS.
- Keep extension-owned interface copy in English.
  - Translated content and user-entered target-language values may use other languages.
