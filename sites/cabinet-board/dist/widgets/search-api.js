import {cleanQuery, parseSuggestions, suggestUrl, SUGGEST_HOST} from './search-data.js';
import {t} from '../core/i18n.js';

// Suggestions come from Google's public suggest service — the same one Chrome's address bar uses.
// Only the text being typed is sent; nothing is stored. In the extension it is a plain request
// (the manifest allows suggestqueries.google.com); on the web page Google does not allow such requests
// from other sites, so the answer is loaded as a script (JSONP). Without network the card simply shows no hints.

const TIMEOUT = 4000;
const recent = new Map();
let counter = 0;

const inExtension = () => !!globalThis.chrome?.runtime?.id && location.protocol === 'chrome-extension:';

/** Chrome can serve the new JS with the old manifest that does not list the suggest host yet. */
function allowedInExtension() {
  const manifest = globalThis.chrome?.runtime?.getManifest?.();
  const policy = manifest?.content_security_policy?.extension_pages || '';
  return !/connect-src/.test(policy) || policy.includes(new URL(SUGGEST_HOST).host);
}

async function viaFetch(query, signal) {
  const response = await fetch(suggestUrl(query), {credentials:'omit', referrerPolicy:'no-referrer', signal});
  if (!response.ok) throw new Error(t('Подсказки недоступны.'));
  return response.json();
}

function viaScript(query, signal) {
  return new Promise((resolve, reject) => {
    const name = '__cabinetSuggest' + (++counter);
    const script = document.createElement('script');
    let timer;
    // After abort or timeout the script may still arrive: a stub then swallows it instead of "is not a function".
    const finish = (answered = false) => {
      clearTimeout(timer);script.remove();signal?.removeEventListener('abort', abort);
      if (answered) delete globalThis[name];else globalThis[name] = () => delete globalThis[name];
    };
    const abort = () => { finish();reject(new DOMException('Aborted', 'AbortError')); };
    globalThis[name] = answer => { finish(true);resolve(answer); };
    script.onerror = () => { finish(true);reject(new Error(t('Подсказки недоступны.'))); };
    timer = setTimeout(() => { finish();reject(new Error(t('Подсказки не успели загрузиться.'))); }, TIMEOUT);
    signal?.addEventListener('abort', abort, {once:true});
    script.src = suggestUrl(query, {callback:name});
    script.referrerPolicy = 'no-referrer';
    script.async = true;
    document.head.append(script);
  });
}

/** [{text, url?, title?}] for the typed text; [] for an empty query. Throws on network errors and aborts. */
export async function fetchSuggestions(query, {signal} = {}) {
  const text = cleanQuery(query);
  if (!text) return [];
  const key = text.toLowerCase();
  if (recent.has(key)) return recent.get(key);
  let answer;
  if (inExtension()) {
    if (!allowedInExtension()) return [];
    answer = await viaFetch(text, signal ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]) : AbortSignal.timeout(TIMEOUT));
  } else answer = await viaScript(text, signal);
  const list = parseSuggestions(answer, text);
  recent.set(key, list);
  if (recent.size > 60) recent.delete(recent.keys().next().value);
  return list;
}
