# Pi Translator Privacy Policy

Last updated: December 25, 2026

Pi Translator translates web pages, selected text, text-based PDFs, and YouTube captions into the language you choose.

## Translation data

When you request a translation, Pi Translator sends the text to your configured translation provider, along with your target language, model choice, and translation instructions.
The extension does not route these requests through a server we operate.
The text you choose to translate can contain personal information or private messages, such as text selected from webmail or a chat.
A connection test sends a sample translation request, not text from your current tab.
Your provider, including a custom endpoint you configure, handles the requests and results under its own privacy and retention terms.
Use an HTTPS endpoint for remote providers because HTTP does not encrypt the request.

Pi Translator reads the current page URL to decide whether and how to run the action you requested.
For a remote PDF, the extension temporarily stores the file URL and title so the reader can open the document.
It downloads the file from its source and can use your existing browser session with that site.
It processes PDF files and passwords in your browser and sends only extracted text, not the PDF file or password, to your translation provider.

When you start YouTube subtitle translation, the extension reads the current video's caption requests and playback position and speed so it can fetch captions and translate upcoming lines.
It can use your existing YouTube session to fetch the caption track from YouTube.
It sends caption text to your translation provider, not YouTube cookies or caption request URLs.
The extension does not keep a general record of the pages you visit or the videos you watch.

## Authentication and storage

Pi Translator stores provider API keys and account sign-in credentials in local extension storage.
If you sign in with OpenAI Codex, the extension also stores the ChatGPT account ID from the sign-in token.
The extension uses these credentials and account identifiers to authenticate with the selected provider.
It does not sync them through Chrome Sync.

The extension saves settings such as your target language, provider, model, custom endpoint, translation prompts, appearance, and disabled sites in Chrome storage.
If you change the maximum number of simultaneous requests, the extension saves the provider ID and its non-default limit with these settings.
If Chrome Sync is active, Chrome can sync these settings through your Google account.
See the [Google Privacy Policy](https://policies.google.com/privacy) for information about Chrome Sync and YouTube.

Recent translations can stay in memory to avoid repeat requests.
PDF translations can remain in a local cache so you can reuse them later.
Choose **Clear PDF cache** in the PDF reader to delete that cache.
Choose **Remove credential** in extension settings to remove saved credentials for the selected provider from this browser.
These actions do not delete any copies or revoke any credentials held by a provider.
Use the provider's own controls to manage those.

## Sharing and limited use

Pi Translator uses or transfers data only as needed to provide and support its translation features, as described above.
It does not sell user data, use it for advertising, or use it to determine creditworthiness or for lending.
Its use of information received from Chrome APIs follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use).

## Changes and contact

Updates to this policy will appear on this page with a revised date.
For privacy questions, contact the maintainers through the project's [GitHub issues](https://github.com/narumiruna/pi-translator/issues).
Do not post private text, credentials, or sign-in codes in a public issue.
