// Pure helpers of the web search card: where a query goes, addresses and parsing of the suggestion answer. No DOM, no network.

export const SUGGEST_HOST = 'https://suggestqueries.google.com';
export const MAX_QUERY = 200;
export const MAX_SUGGESTIONS = 8;

/** Data format v1: {} — the card keeps nothing; typed text and suggestions never reach storage or sync. */
export const isSearch = data => !!data && typeof data === 'object' && !Array.isArray(data);

export const cleanQuery = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY);

/** The two-letter interface language for Google: ru for Russian browsers, otherwise the browser's own. */
export function language(locale = globalThis.navigator?.language) {
  const code = String(locale || 'ru').toLowerCase().split(/[-_]/)[0];
  return /^[a-z]{2,3}$/.test(code) ? code : 'ru';
}

/** Results page on google.com for a query (the page language stays the one of the Google account). */
export function resultsUrl(query) {
  const url = new URL('https://www.google.com/search');
  url.search = new URLSearchParams({q:cleanQuery(query)});
  return url.href;
}

/** The browser can search with its default engine: the extension with the "search" permission (chrome.search). */
export const hasEngineSearch = (chromeApi = globalThis.chrome) => typeof chromeApi?.search?.query === 'function';

/**
 * Where a query goes. In the extension: Chrome's default search engine, the one picked in chrome://settings/search
 * ({engine:true, text, disposition}). Elsewhere — the web page, the phone app, an older manifest without the
 * permission — Google results ({engine:false, url}). background: open in a new tab.
 */
export function searchTarget(query, {background = false, engine = hasEngineSearch()} = {}) {
  const text = cleanQuery(query);
  return engine ? {engine:true, text, disposition:background ? 'NEW_TAB' : 'CURRENT_TAB'} : {engine:false, url:resultsUrl(text)};
}

/** The suggest endpoint. With callback it answers as JSONP (the web version), without it plain JSON (the extension). */
export function suggestUrl(query, {callback, locale} = {}) {
  const url = new URL('/complete/search', SUGGEST_HOST);
  const params = {client:'chrome', hl:language(locale), ie:'utf-8', oe:'utf-8', q:cleanQuery(query)};
  if (callback) params.callback = callback;
  url.search = new URLSearchParams(params);
  return url.href;
}

/** Only ordinary web addresses may be opened from a suggestion. */
export function safeUrl(text) {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch { return null; }
}

/**
 * Google answers ["query", ["s1", "s2"…], [descriptions], [], {"google:suggesttype": ["QUERY", "NAVIGATION"…]}].
 * Returns [{text, url?}]: url is set for a suggested site, which then opens directly.
 * Anything unexpected gives an empty list, so a changed answer only switches suggestions off.
 */
export function parseSuggestions(answer, typed = '') {
  if (!Array.isArray(answer) || !Array.isArray(answer[1])) return [];
  const types = Array.isArray(answer[4]?.['google:suggesttype']) ? answer[4]['google:suggesttype'] : [];
  const descriptions = Array.isArray(answer[2]) ? answer[2] : [];
  const seen = new Set([cleanQuery(typed).toLowerCase()]);
  const result = [];
  answer[1].forEach((raw, index) => {
    if (typeof raw !== 'string' || result.length >= MAX_SUGGESTIONS) return;
    const text = cleanQuery(raw);
    if (!text || seen.has(text.toLowerCase())) return;
    seen.add(text.toLowerCase());
    if (types[index] === 'NAVIGATION') {
      const url = safeUrl(text);
      if (!url) return;
      const title = typeof descriptions[index] === 'string' ? cleanQuery(descriptions[index]) : '';
      result.push({text:text.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''), url, title});
    } else result.push({text});
  });
  return result;
}

/** Bold the part the person did not type, like Chrome does: [{text, typed:boolean}]. */
export function highlightParts(suggestion, typed) {
  const query = cleanQuery(typed).toLowerCase();
  if (query && suggestion.toLowerCase().startsWith(query))
    return [{text:suggestion.slice(0, query.length), typed:true}, {text:suggestion.slice(query.length), typed:false}].filter(part => part.text);
  return [{text:suggestion, typed:false}];
}

// Recent searches: kept on this device only (localStorage), never in the board, so they are not synced.
export const HISTORY_KEY = 'cabinet-board:search-history:v1';
export const MAX_HISTORY = 8;
/** The saved list, newest first; anything broken reads as empty. */
export function readHistory(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(item => typeof item === 'string' && cleanQuery(item)).map(cleanQuery).slice(0, MAX_HISTORY) : [];
  } catch { return []; }
}
const same = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
/** The list with `query` on top (an earlier copy, in any letter case, moves up), at most MAX_HISTORY. */
export function remember(list, query) {
  const text = cleanQuery(query);
  if (!text) return list.slice(0, MAX_HISTORY);
  return [text, ...list.filter(item => !same(item, text))].slice(0, MAX_HISTORY);
}
export const forget = (list, query) => list.filter(item => !same(item, query));
/** Recent searches that start with what is typed (all of them for an empty field); at most `limit`. */
export function recentFor(list, typed, limit = MAX_HISTORY) {
  const text = cleanQuery(typed).toLocaleLowerCase();
  return list.filter(item => !text || (item.toLocaleLowerCase().startsWith(text) && item.toLocaleLowerCase() !== text)).slice(0, limit);
}
export function saveHistory(list, storage = globalThis.localStorage) {
  try { if (list.length) storage?.setItem(HISTORY_KEY, JSON.stringify(list));else storage?.removeItem(HISTORY_KEY); } catch {}
}
