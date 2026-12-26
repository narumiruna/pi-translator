# Chrome Web Store listing — Pi Translator

Last updated: 2026-12-25

## Store listing

[Pi Translator](https://chromewebstore.google.com/detail/pi-translator/eaohebjfpecmhfnfchihjdnnlogkgcpe) is listed in Tools in English.
Its single purpose is to translate content the user selects or opens in Chrome.

**Short description:** Translate web pages with pi-ai providers while keeping the original text visible.

### Detailed description

Pi Translator adds translations below the original text on web pages.
Read articles and documentation in your preferred language without losing the original wording.

Click the toolbar icon to translate a page, or select a passage and choose **Translate selected text** from the context menu.
Read translated text beside the original pages of a PDF with selectable text.
On YouTube, show translated captions alone or with the original captions.

Choose a target language, provider, and model in the extension settings before translating.
Set how many translation requests can run at once across tabs for each provider.
Text you translate goes to that provider.
PDF files and passwords stay in your browser.

## Graphics and assets

Use [the 128 × 128 icon](icons/icon-128.png).
Before submission, check that the dashboard has a current 1280 × 800 or 640 × 400 screenshot of bilingual page translation.
Use sample text and omit credentials and private information.
Check any settings screenshots against the current task sidebar and selection styles.
Refresh the Translation screenshot to show **Max concurrent requests** under **Thinking Level**.

## Permissions justification

| Manifest entry | User-facing purpose |
| --- | --- |
| `activeTab` | Read the current page when the user requests translation. |
| `contextMenus` | Start page or selection translation and restore the original page. |
| `scripting` | Read supported page text, insert translations, and access caption information in the YouTube player. |
| `storage` | Save settings, provider credentials, and translation state. |
| Required hosts and content script: `https://youtube.com/*`, `https://www.youtube.com/*`, `https://m.youtube.com/*` | Show subtitle controls and retrieve available captions when the user starts translation. |
| Optional hosts: `http://*/*`, `https://*/*` | Request access to specific provider endpoints, sign-in services, PDF sources, and supported embedded comments as needed. |

## Privacy and data use

Confirm the dashboard disclosures against the [public privacy policy](https://github.com/narumiruna/pi-translator/blob/main/PRIVACY.md).

- Personally identifiable information and authentication information: local provider credentials and account identifiers authenticate requests to the selected provider.
- Personal communications and website content: the provider receives requested text, which can contain private messages, and translation instructions.
- Web history and user activity: the extension checks the current URL, temporarily stores remote PDF details, and uses YouTube playback information for captions.
  It does not keep a general browsing history.
- Chrome Sync can transfer settings, including provider IDs and custom request limits, through the user's Google account, but not provider credentials.
  PDF translations can remain in a local cache.

Confirm that data is not sold, used for unrelated purposes, or used for creditworthiness or lending decisions.

## Distribution and developer information

Confirm the publisher, contact email, visibility, and regions in the Developer Dashboard before submission.
Use [GitHub Issues](https://github.com/narumiruna/pi-translator/issues) for support.

## Version history and review notes

| Version | Date | Evidence |
| --- | --- | --- |
| Unreleased | 2026-12-25 | Refresh the model catalog and keep saved OpenAI GPT-5 and o3 selections. |
| Unreleased | 2026-12-25 | Add a shared translation request limit for each provider, with no new permissions. |
| 0.3.0 | 2026-12-24 | [GitHub Release](https://github.com/narumiruna/pi-translator/releases/tag/v0.3.0); store submission not confirmed. |
| 0.1.6 | 2026-12-07 | Version and update date shown on the public listing on 2026-12-24. |

Follow the [release procedure](docs/RELEASING.md) and record review outcomes from the Developer Dashboard.
A successful upload alone does not establish publication.
