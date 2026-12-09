import {cp, rm, copyFile, readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {bundle} from './bundle.mjs';

// The extension is the web app from dist/ plus its own manifest. The PWA service worker is web-only.
// The new-tab page runs from one bundled script (app.bundle.js): loading sixty separate modules was the
// slowest part of opening a tab. The modules stay in the package: the background worker imports them.
const source = new URL('./dist/', import.meta.url);
const extension = new URL('./chrome-extension/', import.meta.url);
const board = new URL('board/', extension);
const ENTRY = '<script type="module" src="./app.js"></script>';

await rm(board, {recursive: true, force: true});
await cp(source, board, {recursive: true, filter: path => !path.endsWith('service-worker.js')});
const {script} = await bundle(fileURLToPath(source));
await writeFile(new URL('app.bundle.js', board), script);
const page = await readFile(new URL('index.html', board), 'utf8');
if (!page.includes(ENTRY)) throw new Error('index.html no longer loads ./app.js the way the build expects.');
await writeFile(new URL('index.html', board), page.replace(ENTRY, '<script type="module" src="./app.bundle.js"></script>'));
await copyFile(new URL('./extension/manifest.json', import.meta.url), new URL('manifest.json', extension));
console.log('Chrome extension is ready in chrome-extension/.');
