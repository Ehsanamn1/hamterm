# HamTerm Browser Companion (Preview)

This is an optional Chrome Manifest V3 companion for the HamTerm web app.

## Install locally
1. Download the HamTerm repository.
2. Open chrome://extensions and enable Developer mode.
3. Choose "Load unpacked" and select the browser-extension folder.
4. Copy the extension ID shown by Chrome.
5. In HamTerm → More → Browser Companion, paste that ID and save.
6. Open an HTTPS site you trust, click the extension icon, and grant access to that specific site.

## Capabilities
- Read the active HTTPS page's title, URL, visible text, links and non-sensitive form field labels.
- Send that context to HamTerm for explanation or summarization.
- Accept a proposed form draft from HamTerm and stage it for explicit approval in the extension popup.
- Fill only safe text-like fields after approval.

## Safety boundaries
- Site access is optional and granted per origin.
- Password, file, hidden, submit, checkbox and radio fields are never filled.
- The extension never submits a form, clicks a purchase button, sends an email or confirms a transaction.
- No page data is uploaded automatically; the user must press "Read active page" in HamTerm.
- Form drafts remain pending until the user approves them in the extension popup.
- The extension does not run remote tasks after the browser is closed.

This is an unpacked preview, not a Chrome Web Store release. Review the source before installation.
