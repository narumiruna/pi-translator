# pi-translator

## 0.4.0

### Minor Changes

- [#88](https://github.com/narumiruna/pi-translator/pull/88) [`909c76f`](https://github.com/narumiruna/pi-translator/commit/909c76f968b8fbd44c932561e0819328cc8c7392) Thanks [@narumiruna](https://github.com/narumiruna)! - Set the maximum number of simultaneous translation requests for each provider.
  Tabs now share a default limit of five, with priority for selected text and current captions.

### Patch Changes

- [#90](https://github.com/narumiruna/pi-translator/pull/90) [`fbaa8a4`](https://github.com/narumiruna/pi-translator/commit/fbaa8a43574a134e57868e3f2a1827f913c56a46) Thanks [@narumiruna](https://github.com/narumiruna)! - Refresh the model catalog and preserve saved OpenAI GPT-5 and o3 model IDs.
  Changing credentials no longer replaces an unavailable model automatically.
  If your provider no longer accepts a model, choose another one in Settings.
  
  Keep automatic YouTube subtitle recovery requests at least ten seconds apart.

## 0.3.1

### Patch Changes

- [#86](https://github.com/narumiruna/pi-translator/pull/86) [`276c57c`](https://github.com/narumiruna/pi-translator/commit/276c57c0a60da86460cc6d30b6a07eb19891d0be) Thanks [@narumiruna](https://github.com/narumiruna)! - Add the missing Chrome Web Store link to the installation instructions so you can install Pi Translator without Developer mode.

## 0.3.0

### Minor Changes

- [#82](https://github.com/narumiruna/pi-translator/pull/82) [`ca69245`](https://github.com/narumiruna/pi-translator/commit/ca6924536abcf6a703eb8c444219db4f2a8d9fd5) Thanks [@narumiruna](https://github.com/narumiruna)! - Add an experimental Ladybird build with module background scripts.

## 0.2.0

### Minor Changes

- 5e1d69b: Find the target language and connection controls at the top of Translation settings.
  Preview page text, selected text, and YouTube subtitles locally before saving.
  Discard unsaved edits across sections without changing credentials or permissions.
- 361356e: Choose Mist Blue, Jade Note, or Warm Paper for selected-text translations.
  The compact panel shows the translation without a heading or target language label.

## 0.1.7

### Patch Changes

- 9daf164: Translate the headline and body of NVIDIA Newsroom articles instead of selecting a More News sidebar card.

## 0.1.6

### Patch Changes

- 42d7f81: Align page translations with the original text column where the layout permits.
  Keep the saved maximum width and update the alignment when the window resizes.
- e1b8ad1: Skip clipped screen-reader-only headings in page translation so they do not create narrow visible notes.
- 63bc9fc: Fix page translation on sites such as Slop Manifesto by excluding hidden article copies from root selection.
  Keep `display: contents` roots and roots with CSS visibility overrides eligible when their readable descendants are visible.

## 0.1.5

### Patch Changes

- 3cab8f9: Translate native X Article titles and Draft.js body paragraphs that were skipped while semantic blocks translated.

## 0.1.4

### Patch Changes

- bf7305b: Add Changesets versioning and automated Chrome ZIP releases with versioned Git tags on GitHub.
