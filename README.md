# Cabinet

Cabinet is a personal board that replaces the Chrome new tab page. You place widgets anywhere on an endless canvas, resize and rotate them, and group them into folders that open as boards of their own.

It is plain JavaScript (ES modules) with no build step and no runtime dependencies. The same code runs as a Chrome extension, as a local website, and as an installable web app (PWA).

**Widgets:** Google search, notes, tasks, scrum board, shortcuts (site tiles), folders, focus timer, daily habits, savings with currency rates, clock with world cities, weather, and a Hebrew calendar.

**Other features:** English and Russian interface, light and dark themes, card colors and backgrounds, search across all cards (Ctrl + K), PIN protection for single cards, board export and import as JSON, and sync between computers through Chrome sync and Google Drive.

![Cabinet board in the light theme with a patterned background: Google search, clock, tasks, scrum board, note, daily habits, savings and a folder](docs/screenshots/board-light.jpg)

![The same board in the dark theme with the "Space" background](docs/screenshots/board-dark.jpg)

> The detailed developer notes in [`sites/cabinet-board/README.md`](sites/cabinet-board/README.md) are in Russian. This file covers everything you need to run the project yourself.

## Contents

- [Requirements](#requirements)
- [Project layout](#project-layout)
- [Run it locally](#run-it-locally)
- [Install the Chrome extension](#install-the-chrome-extension)
- [Set up Google Drive sync (optional)](#set-up-google-drive-sync-optional)
- [Run the tests](#run-the-tests)
- [Publish the web version (optional)](#publish-the-web-version-optional)
- [Add your own widget](#add-your-own-widget)
- [Where data is stored](#where-data-is-stored)

## Requirements

- [Node.js](https://nodejs.org/) 22 or newer. It runs the local server, the build scripts and the tests. There is nothing to `npm install`.
- Desktop Google Chrome (or another Chromium browser) for the extension.

## Project layout

All of the app lives in `sites/cabinet-board`:

| Path | What it is |
| --- | --- |
| `dist/` | **The source code.** Edit files here. It is also the web version as it is published. |
| `dist/widgets/` | One module per widget type, registered in `dist/widgets/index.js`. |
| `dist/core/` | Storage, sync, Google sign-in, Drive, i18n, geometry and other shared code. |
| `dist/config.js` | Your Google OAuth Client ID (see [below](#set-up-google-drive-sync-optional)). |
| `extension/manifest.json` | The Chrome extension manifest (Manifest V3). |
| `chrome-extension/` | The built extension. Generated, not committed. |
| `tests/` | Node tests (`node --test`). |
| `dev.mjs` | A tiny static server for `dist/` at `http://127.0.0.1:4173`. |
| `build-extension.mjs` | Copies `dist/` and the manifest into `chrome-extension/`. |
| `create-preview.mjs` | Builds a single-file `cabinet-preview.html`. |

## Run it locally

```sh
git clone https://github.com/AlexanderShtanko/dashboard.git
cd dashboard/sites/cabinet-board
npm run dev
```

Open http://127.0.0.1:4173. Keep the terminal open while you use it and press Ctrl + C to stop the server.

On Windows you can instead double-click `start-cabinet.bat`. It checks that Node.js is installed, starts the server and opens the board in your browser.

Open the board over HTTP, not by double-clicking `dist/index.html`: ES modules do not load from `file://` addresses. If you want a single file that does open from disk, run `npm run preview:build` and open the generated `cabinet-preview.html`.

The local website keeps its data in the browser's `localStorage`, separately from the extension. To move a board between them, use **Menu → Save a copy to a file** in one and **Menu → Load a board from a file** in the other.

## Install the Chrome extension

1. Build the extension folder:

   ```sh
   cd sites/cabinet-board
   npm run extension:build
   ```

   This creates `sites/cabinet-board/chrome-extension/` with `manifest.json` and the app in `board/`.

2. Open `chrome://extensions/` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `chrome-extension` folder (the one that contains `manifest.json`).
4. Open a new tab (Ctrl + T). You should see Cabinet.

To make Chrome show the board when it starts, open `chrome://settings/onStartup` and choose **Open the New Tab page**. Chrome allows only one new tab page, so turn off any other extension that replaces it.

**Updating:** after you change code in `dist/` or pull new changes, run `npm run extension:build` again and click the reload button on the Cabinet card in `chrome://extensions/`. Your board is kept. Export it before you remove the extension, because removing it deletes its data.

### About the extension ID

`extension/manifest.json` contains a fixed `key`. It gives the unpacked extension the same ID (`clodoojibbnlmboeoabhfpaiflafdahh`) on every computer and from any folder, which Chrome sync needs to connect the copies of the extension on your computers.

You can keep it as it is. If you would rather have your own ID, delete the `key` line (Chrome then derives the ID from the folder path) or [generate your own key](https://developer.chrome.com/docs/extensions/reference/manifest/key). Either way, find the ID on the extension's card in `chrome://extensions/`; you need it for Google sign-in below.

## Set up Google Drive sync (optional)

Without this step everything works except Google Drive sync (its menu buttons stay hidden while the Client ID is empty). Chrome sync between your computers works without any setup, as long as you are signed in to Chrome with sync for extensions turned on.

Drive sync keeps the board in one file, `cabinet-board.json`, in the app's hidden folder on your Drive (`appDataFolder`). The app asks only for the `drive.appdata` scope, so it cannot see any of your other files. Sign-in uses the OAuth token flow directly from the browser: no server and no third-party scripts.

You need your own OAuth Client ID from Google Cloud:

1. Open the [Google Cloud console](https://console.cloud.google.com/) and create a project (or pick one).
2. Go to **APIs & Services → Library**, find **Google Drive API** and click **Enable**.
3. Go to **APIs & Services → OAuth consent screen** (called **Google Auth Platform** in newer consoles) and set it up:
   - User type: **External**.
   - Fill in the app name and your email.
   - Under **Data access** (scopes), add `https://www.googleapis.com/auth/drive.appdata`.
   - While the app is in **Testing**, add every Google account that will sign in under **Test users**.
4. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**. (Not "Chrome extension": the extension signs in through `chrome.identity.launchWebAuthFlow`, which needs a web client.)
   - Under **Authorized redirect URIs**, add each address you will sign in from, with the trailing slash:
     - Extension: `https://<your-extension-id>.chromiumapp.org/` (with the default key: `https://clodoojibbnlmboeoabhfpaiflafdahh.chromiumapp.org/`)
     - Local server: `http://127.0.0.1:4173/`
     - Your hosted web version, if any, for example `https://<user>.github.io/dashboard/`
   - Click **Create** and copy the **Client ID**. You do not need the client secret; the app never uses it.
5. Put your Client ID into `sites/cabinet-board/dist/config.js`:

   ```js
   export const GOOGLE_CLIENT_ID = 'YOUR_CLIENT_ID.apps.googleusercontent.com';
   ```

   The file in this repository holds the maintainer's Client ID. Replace it with yours: theirs only accepts the maintainer's own test users and addresses. Set it to an empty string `''` to hide the Google Drive buttons completely.

6. Rebuild and reload the extension (`npm run extension:build`, then reload in `chrome://extensions/`), or just refresh the local site.
7. On the board, open **Menu → Connect Google Drive** and sign in.

A Client ID is not a secret: it is visible in the page code of every app that uses one. Never commit a client secret, a private key (`.pem`) or an access token.

If sign-in fails with `redirect_uri_mismatch`, the address you signed in from is missing from **Authorized redirect URIs**. Google's error page shows the exact address it received; add that one. Changes can take a few minutes to apply.

## Run the tests

```sh
cd sites/cabinet-board
npm test
```

This runs `node --test tests/*.test.mjs`. The tests cover the store, migrations, import validation, storage, sync and merging, Drive, Google sign-in, i18n and the widgets' logic. Network APIs are mocked, so the tests run offline.

`tests/i18n.test.mjs` fails when a Russian interface string has no English translation in `dist/core/i18n-en.js`, so add translations along with new strings.

## Publish the web version (optional)

The web version is just the static `dist/` folder, so any HTTPS static host works. On phones it can be installed to the home screen (PWA) and works offline.

This repository publishes to GitHub Pages with `.github/workflows/pages.yml`: every push to `main` that touches `sites/cabinet-board/` runs the tests and deploys `dist/`. In a fork, enable it under **Settings → Pages → Source: GitHub Actions**. Then add your Pages address to the OAuth client's redirect URIs if you use Drive sync.

## Add your own widget

Create `dist/widgets/my-widget.js` and register it in `dist/widgets/index.js`. The board, the widget catalog and the routes pick it up from the registry; `app.js` does not change.

```js
import {el} from '../core/dom.js';
import {tk, t} from '../core/i18n.js';

export const myWidget = {
  type: 'my-widget',              // stable unique ASCII id
  version: 1,                     // version of this widget's data schema
  title: tk('Мой виджет'),        // interface strings are Russian keys, translated in core/i18n-en.js
  description: tk('Описание для каталога'),
  icon: 'note',
  tone: 'paper',
  size: {w: 300, h: 240},
  minSize: {w: 220, h: 170},
  createData: () => ({text: ''}),
  validate: data => typeof data.text === 'string',
  renderCard(ctx) {
    return el('button', {onClick: ctx.open}, ctx.node.data.text || t('Открыть'));
  },
  renderScreen(ctx) {             // optional full-screen view
    return el('p', {}, ctx.node.data.text);
  }
};
```

The context `ctx` gives you `node` (a snapshot of this widget), `latest()` (its current record), `update(data)` (save new data), `open()` (open its screen), `children(parentId)`, `registry` and `feedback(text)`. A renderer returns a DOM element, or `{element, dispose}` when it needs to stop timers or save pending input before it is removed.

When you change a widget's data shape, increase `version` and add `migrations: {1: old => newData}`. Boards with unknown widget types keep their data and show a placeholder.

## Where data is stored

- **Extension:** `chrome.storage.local` of the current Chrome profile. A background service worker replicates it to `chrome.storage.sync` (gzip-compressed chunks, up to about 45 KB compressed) and, if you signed in, to Google Drive. The local copy stays the main one and works offline. Edits from two computers are merged per widget.
- **Local site and web version:** `localStorage` of that address.
- **PIN:** stored only as a salted PBKDF2 hash. PIN protection hides cards in the interface; it does not encrypt the stored data or exports.
- Nothing is sent to any server other than Google (Drive, search suggestions) and the public APIs that widgets call: [Frankfurter](https://frankfurter.dev/) for currency rates and [Open-Meteo](https://open-meteo.com/) for weather.
