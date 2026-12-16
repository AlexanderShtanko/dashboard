import {t} from '../core/i18n.js';
import {parseFeed, findFeedLink, usefulAnswer, feedFromJson, MAX_ITEMS} from './rss-data.js';

// Feeds are read straight from their sites. In the extension that needs access to the feed's site, asked for
// on a tap (optional host permissions), so an update shows no new warning. On the web most sites do not allow
// other pages to read them (CORS): Hacker News and BBC News among them. A feed that cannot be read directly is
// then asked of several public relays at once; the first one that brings a real feed wins. Relays often answer
// "200" with an error page, so an answer counts only when it reads as a feed. rss2json gives JSON, not XML.
const cacheKey = 'cabinet-board:rss:v1';
const maxCached = 24;
export const FRESH_FOR = 20 * 60 * 1000;
const DIRECT_WAIT = {web:8000, extension:20000}, RELAY_WAIT = 15000;
export const RELAYS = [
  {name:'allorigins', url:url => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url)},
  {name:'codetabs', url:url => 'https://api.codetabs.com/v1/proxy/?quest=' + encodeURIComponent(url)},
  {name:'rss2json', url:url => 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(url), json:true},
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

const ACCEPT = 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8, */*;q=0.5';
const httpError = status => Object.assign(new Error(t('Сайт ответил ошибкой {code}.', {code:status})), {code:'HTTP', status});
/** One request with its own time limit, also stopped by the outer signal (the whole load gave up). */
async function request(url, outer, wait, options = {}) {
  const signal = AbortSignal.any([outer, AbortSignal.timeout(wait)].filter(Boolean));
  const response = await fetch(url, {credentials:'omit', referrerPolicy:'no-referrer', signal, ...options});
  if (!response.ok) throw httpError(response.status);
  return response;
}
/** What a text is: {feed} or {page} (a web page that names its feed). Throws NOT_FEED otherwise. */
function read(text, url) {
  try { return {feed:parseFeed(text, url)}; }
  catch (problem) {
    if (problem?.code === 'NOT_FEED' && findFeedLink(text, url)) return {page:text};
    throw Object.assign(new Error(t('По этому адресу нет RSS-ленты.')), {code:'NOT_FEED'});
  }
}
async function throughRelay(relay, url, outer) {
  const response = await request(relay.url(url), outer, RELAY_WAIT);
  if (relay.json) return {feed:feedFromJson(await response.json(), url)};
  const text = await response.text();
  if (!usefulAnswer(text, url)) throw new Error(relay.name + ': no feed');
  return read(text, url);
}
/** Asks every relay at once; the first real answer wins and the others are stopped. */
async function throughRelays(url, outer) {
  const stop = new AbortController();
  const signal = outer ? AbortSignal.any([outer, stop.signal]) : stop.signal;
  try { return await Promise.any(RELAYS.map(relay => throughRelay(relay, url, signal))); }
  catch { if (outer?.aborted) throw outer.reason; throw new TypeError('network'); }
  finally { stop.abort(); }
}
const offline = problem => problem instanceof TypeError || problem?.name === 'TimeoutError';

/** Downloads and reads one address: {feed} or {page}. */
async function fetchFeed(url, outer) {
  const extension = inExtension();
  if (extension && !await hasAccess([url])) throw Object.assign(accessError(), {url});
  try {
    const response = await request(url, outer, extension ? DIRECT_WAIT.extension : DIRECT_WAIT.web, {headers:{Accept:ACCEPT}});
    return read(await response.text(), url);
  } catch (problem) {
    if (outer?.aborted) throw problem;
    // The site said no (404, 500…) or answered something that is not a feed: a relay would only repeat it.
    // A refused cross-site read on the web, or no answer in time, is worth another way round.
    if (!offline(problem)) throw problem;
  }
  return throughRelays(url, outer);
}

/**
 * Loads a feed. When the address is a web page, follows the feed it points to.
 * Resolves {url, feed}: url is the feed's own address (it may differ from the one typed).
 */
export function loadFeed(url, {force = false, timeout = 45000} = {}) {
  const cached = cachedFeed(url);
  if (cached?.fresh && !force) return Promise.resolve({url, feed:cached.feed});
  if (reloadNeeded()) return Promise.reject(Object.assign(new Error(t('Обновите расширение на chrome://extensions, чтобы ленты заработали.')), {code:'EXTENSION_RELOAD_REQUIRED'}));
  if (!pending.has(url)) {
    pending.set(url, (async () => {
      const signal = AbortSignal.timeout(timeout);
      let address = url, found = await fetchFeed(address, signal);
      if (found.page) {
        address = findFeedLink(found.page, address);
        found = await fetchFeed(address, signal);
        if (!found.feed) throw new Error(t('По этому адресу нет RSS-ленты.'));
      }
      saveFeed(address, found.feed);
      return {url:address, feed:found.feed};
    })().finally(() => pending.delete(url)));
  }
  return pending.get(url);
}
