// Offline support for the web version (PWA). Not used by the Chrome extension.
//
// The published site (build-site.mjs) lists its files below together with a version made from their
// contents. Those files are saved when the worker is installed and are then always answered from the
// device, without waiting for the network: the board opens at once, online or not. A new publication
// changes the version, so the browser installs the new worker in the background, which downloads the
// new files; the open page then reloads itself (or offers to) and shows the new version.
//
// Run straight from dist/ (`npm run dev`) the list is empty: every file comes from the network first,
// and the saved copy is only the fallback when there is no connection.
// The fireplace background's pictures are not in the list: they are saved the first time a board shows them.
// Google and currency requests are never cached.
const BUILD = /*build:start*/{version: 'dev', files: []}/*build:end*/;
const CACHE = 'cabinet-' + BUILD.version;
const SHELL = ['./index.html', './style.css', './app.js', './theme.js', './manifest.webmanifest', './icons/icon-192.png'];
const TIMEOUT = 4000;
const SAVED = new Set(BUILD.files.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  // 'reload' skips the browser's HTTP cache: GitHub Pages lets it keep files for 10 minutes.
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll((BUILD.files.length ? BUILD.files : SHELL).map(url => new Request(url, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.headers.has('range')) return; // Films are asked for in pieces: the browser does that better itself.
  const navigate = request.mode === 'navigate';
  const key = navigate ? './index.html' : request;
  const saved = navigate ? BUILD.files.length > 0 : SAVED.has(url.origin + url.pathname);
  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(key, {ignoreSearch: navigate || saved});
    if (cached && saved) return cached; // A file of this version: no network needed.
    const network = fetch(request.url, {cache: 'no-cache'}).then(response => {
      if (response.ok && response.type === 'basic') cache.put(key, response.clone());
      return response;
    });
    if (!cached) return network;
    // Slow or missing network: show the saved copy and let the download finish in the background.
    event.waitUntil(network.catch(() => {}));
    return Promise.race([
      network.then(response => response.ok ? response : cached, () => cached),
      new Promise(resolve => setTimeout(() => resolve(cached), TIMEOUT)),
    ]);
  }));
});
