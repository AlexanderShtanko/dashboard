import {t} from '../core/i18n.js';
import {parseFeed, findFeedLink, MAX_ITEMS} from './rss-data.js';

// Feeds are read straight from their sites. In the extension that needs access to the feed's site, asked for
// on a tap (optional host permissions), so an update shows no new warning. On the web most sites do not allow
// other pages to read them (CORS), so a feed that refuses is read through a public relay instead.
const cacheKey = 'cabinet-board:rss:v1';
const maxCached = 24;
export const FRESH_FOR = 20 * 60 * 1000;
const RELAYS = [
  url => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url),
  url => 'https://api.codetabs.com/v1/proxy/?quest=' + encodeURIComponent(url),
];
const pending = new Map();

const chromeApi = () => globalThis.chrome;
export const inExtension = () => globalThis.location?.protocol === 'chrome-extension:' && !!chromeApi()?.runtime?.id;
/** The host permission pattern for a feed's site: "https://example.com/*". */
export const originOf = url => { const u = new URL(url); return u.protocol + '//' + u.hostname + '/*'; };

export async function hasAccess(urls) {
  if (!inExtension()) return true;
  if (!urls.length) return true;
  try { return await chromeApi().permissions.contains({origins:[...new Set(urls.map(originOf))]}); } catch { return false; }
}
/** Must be called straight from a click: Chrome asks only on a user gesture. Resolves true when allowed. */
export function askAccess(urls) {
  if (!inExtension() || !urls.length) return Promise.resolve(true);
  try { return chromeApi().permissions.request({origins:[...new Set(urls.map(originOf))]}).catch(() => false); } catch { return Promise.resolve(false); }
}

function readCache() {
  try { const stored = JSON.parse(localStorage.getItem(cacheKey) ?? '{}'); return stored && typeof stored === 'object' ? stored : {}; }
  catch { return {}; }
}
/** The last copy of a feed on this device: {feed, savedAt, fresh} or null. */
export function cachedFeed(url) {
  const entry = readCache()[url];
  if (!Number.isFinite(entry?.savedAt) || !Array.isArray(entry.feed?.items)) return null;
  return {feed:entry.feed, savedAt:entry.savedAt, fresh:Date.now() - entry.savedAt < FRESH_FOR};
}
function saveFeed(url, feed) {
  try {
    const entries = Object.entries({...readCache(), [url]:{feed:{...feed, items:feed.items.slice(0, MAX_ITEMS)}, savedAt:Date.now()}});
    entries.sort(([, a], [, b]) => (b?.savedAt || 0) - (a?.savedAt || 0));
    localStorage.setItem(cacheKey, JSON.stringify(Object.fromEntries(entries.slice(0, maxCached))));
  } catch { /* Quota or unavailable storage: the feed is simply not cached. */ }
}
/** Chrome can run the new JS with the old manifest, whose rules do not let the page read feeds yet. */
function reloadNeeded() {
  const policy = chromeApi()?.runtime?.getManifest?.()?.content_security_policy?.extension_pages;
  return !!policy && /connect-src/.test(policy) && !/connect-src[^;]*\shttps:(\s|;|$)/.test(policy);
}
export const accessError = () => Object.assign(new Error(t('Нужно разрешение читать этот сайт.')), {code:'NEEDS_ACCESS'});

async function download(url, signal) {
  const options = {credentials:'omit', referrerPolicy:'no-referrer', signal, headers:{Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8, */*;q=0.5'}};
  if (inExtension()) {
    if (!await hasAccess([url])) throw Object.assign(accessError(), {url});
    const response = await fetch(url, options);
    if (!response.ok) throw new Error(t('Сайт ответил ошибкой {code}.', {code:response.status}));
    return response.text();
  }
  try {
    const response = await fetch(url, options);
    if (response.ok) return await response.text();
    if (response.status !== 0) throw Object.assign(new Error(t('Сайт ответил ошибкой {code}.', {code:response.status})), {code:'HTTP'});
  } catch (problem) {
    if (problem?.code === 'HTTP' || problem?.name === 'AbortError') throw problem;
    // A TypeError here is the browser refusing a cross-site read: try the relays.
  }
  let last = null;
  for (const relay of RELAYS) {
    try {
      const response = await fetch(relay(url), {credentials:'omit', referrerPolicy:'no-referrer', signal});
      if (response.ok) return await response.text();
      last = new Error(t('Сайт ответил ошибкой {code}.', {code:response.status}));
    } catch (problem) {
      if (problem?.name === 'AbortError') throw problem;
      last = problem;
    }
  }
  throw last ?? new TypeError('network');
}

/**
 * Loads a feed. When the address is a web page, follows the feed it points to.
 * Resolves {url, feed}: url is the feed's own address (it may differ from the one typed).
 */
export function loadFeed(url, {force = false, timeout = 12000} = {}) {
  const cached = cachedFeed(url);
  if (cached?.fresh && !force) return Promise.resolve({url, feed:cached.feed});
  if (reloadNeeded()) return Promise.reject(Object.assign(new Error(t('Обновите расширение на chrome://extensions, чтобы ленты заработали.')), {code:'EXTENSION_RELOAD_REQUIRED'}));
  if (!pending.has(url)) {
    pending.set(url, (async () => {
      const signal = AbortSignal.timeout(timeout);
      let address = url, text = await download(address, signal), feed;
      try { feed = parseFeed(text, address); }
      catch (problem) {
        const found = problem?.code === 'NOT_FEED' ? findFeedLink(text, address) : null;
        if (!found) throw new Error(t('По этому адресу нет RSS-ленты.'));
        address = found;
        text = await download(address, signal);
        try { feed = parseFeed(text, address); } catch { throw new Error(t('По этому адресу нет RSS-ленты.')); }
      }
      saveFeed(address, feed);
      return {url:address, feed};
    })().finally(() => pending.delete(url)));
  }
  return pending.get(url);
}
