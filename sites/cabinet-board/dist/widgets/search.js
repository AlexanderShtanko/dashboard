import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {cleanQuery, hasEngineSearch, highlightParts, isSearch, resultsUrl, searchTarget, MAX_QUERY, readHistory, saveHistory, remember, forget, recentFor} from './search-data.js';
import {fetchSuggestions} from './search-api.js';
import {t,tk} from '../core/i18n.js';

// A web search box on the card, like the one on Chrome's new tab page.
// In the extension the query goes to Chrome's default search engine (chrome.search, the "search" permission):
// Google, Yandex, Bing, DuckDuckGo — whatever is picked in chrome://settings/search. On the web page there is no
// such API, so it searches Google. Hints come from Google's suggest service either way.
// Hints appear as you type; ↑/↓ walk through them, Enter opens the results, Esc closes the list.
// Ctrl/⌘/Shift + Enter (or a middle click on a hint) opens the results in a new tab.
// Nothing typed here is saved with the board. The last searches stay on this device only (localStorage): an empty
// field shows them on focus, and while typing the matching ones come first. Each has × to forget it.

let uid = 0;

function open(url, background) {
  // The installed web app (phone, desktop window) would lose the board: Google opens next to it instead.
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (background || standalone) window.open(url, '_blank', 'noopener,noreferrer');
  else location.assign(url);
}

/** Runs the query: with Chrome's default engine when the browser lets us, otherwise on Google. */
function runSearch(query, background) {
  saveHistory(remember(readHistory(), query));
  const target = searchTarget(query, {background});
  if (!target.engine) { open(target.url, background);return; }
  const fallback = () => open(resultsUrl(target.text), background);
  try {
    const done = chrome.search.query({text:target.text, disposition:target.disposition});
    if (done && typeof done.catch === 'function') done.catch(fallback);
  } catch { fallback(); }
}

function searchBox(ctx) {
  const id = 'gsearch-' + ctx.node.id.replace(/[^\w-]/g, '') + '-' + (++uid);
  const prompt = hasEngineSearch() ? t('Искать в интернете') : t('Искать в Google');
  const input = el('input', {type:'search', class:'gsearch-input', maxlength:MAX_QUERY, placeholder:prompt,
    'aria-label':prompt, autocomplete:'off', autocapitalize:'off', spellcheck:'false', enterkeyhint:'search',
    role:'combobox', 'aria-autocomplete':'list', 'aria-expanded':'false', 'aria-controls':id});
  const clear = el('button', {type:'button', class:'gsearch-clear', 'aria-label':t('Очистить'), title:t('Очистить'), hidden:true,
    onClick:() => { input.value = '';typed = '';close();clear.hidden = true;input.focus(); }}, icon('close'));
  const go = el('button', {type:'submit', class:'gsearch-go', 'aria-label':t('Найти'), title:t('Найти')}, icon('search'));
  const form = el('form', {class:'gsearch-box', role:'search', 'data-no-card-drag':'', onSubmit:event => {
    event.preventDefault();
    submit(false);
  }}, el('span', {class:'gsearch-glyph', 'aria-hidden':'true'}, icon('search')), input, clear, go);
  const list = el('ul', {class:'gsearch-suggest', id, role:'listbox', 'aria-label':t('Подсказки поиска'), hidden:true});

  let typed = '', items = [], active = -1, request = null, debounce, shownFor = null, disposed = false;

  function place() {
    if (list.hidden) return;
    const box = form.getBoundingClientRect(), pad = 8, gap = 6;
    const below = innerHeight - box.bottom - gap - pad, above = box.top - gap - pad;
    const up = below < 180 && above > below;
    list.style.left = Math.max(pad, Math.min(box.left, innerWidth - Math.max(box.width, 260) - pad)) + 'px';
    list.style.width = Math.min(Math.max(box.width, 260), innerWidth - 2 * pad) + 'px';
    list.style.maxHeight = Math.max(120, up ? above : below) + 'px';
    list.style.top = up ? '' : box.bottom + gap + 'px';
    list.style.bottom = up ? innerHeight - box.top + gap + 'px' : '';
    list.classList.toggle('above', up);
  }
  function close() {
    request?.abort();request = null;clearTimeout(debounce);
    items = [];active = -1;shownFor = null;
    list.hidden = true;list.replaceChildren();
    input.setAttribute('aria-expanded', 'false');input.removeAttribute('aria-activedescendant');
    form.classList.remove('suggesting');
  }
  function highlight(index, {fill = true} = {}) {
    active = index;
    [...list.children].forEach((option, n) => option.setAttribute('aria-selected', String(n === index)));
    if (index >= 0) {
      const option = list.children[index];
      input.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({block:'nearest'});
      if (fill) input.value = items[index].url ? items[index].url : items[index].text;
    } else {
      input.removeAttribute('aria-activedescendant');
      if (fill) input.value = typed;
    }
  }
  function show(suggestions) {
    items = suggestions;active = -1;shownFor = typed;
    list.replaceChildren(...items.map((item, index) => el('li', {id:id + '-' + index, role:'option', class:'gsearch-option' + (item.url ? ' site' : ''), 'aria-selected':'false',
      onPointerdown:event => event.preventDefault(), // keep focus in the field
      onPointermove:() => { if (active !== index) highlight(index, {fill:false}); },
      onClick:event => choose(index, event.ctrlKey || event.metaKey || event.shiftKey),
      onAuxclick:event => { if (event.button === 1) { event.preventDefault();choose(index, true); } }},
      el('span', {class:'gsearch-option-icon', 'aria-hidden':'true'}, icon(item.url ? 'links' : item.recent ? 'history' : 'search')),
      el('span', {class:'gsearch-option-text'}, ...(item.url ? [el('span', {}, item.text), item.title ? el('small', {}, ' — ' + item.title) : null]
        : highlightParts(item.text, typed).map(part => part.typed ? part.text : el('b', {}, part.text)))),
      item.recent ? el('button', {type:'button', class:'gsearch-forget', tabindex:-1, 'aria-label':t('Удалить из истории: {text}', {text:item.text}), title:t('Удалить из истории'),
        onPointerdown:event => event.preventDefault(),
        onClick:event => { event.stopPropagation();saveHistory(forget(readHistory(), item.text));showRecent(); }}, icon('close')) : null)));
    // Under the recent searches of an empty field: one button to forget them all.
    if (items.some(item => item.recent) && !cleanQuery(typed)) list.append(el('li', {role:'presentation', class:'gsearch-history-foot'},
      el('button', {type:'button', class:'text-button', tabindex:-1, onPointerdown:event => event.preventDefault(),
        onClick:() => { saveHistory([]);close(); }}, t('Очистить историю'))));
    const visible = items.length > 0 && document.activeElement === input;
    list.hidden = !visible;
    form.classList.toggle('suggesting', visible);
    input.setAttribute('aria-expanded', String(visible));
    input.removeAttribute('aria-activedescendant');
    if (visible) {
      if (!list.isConnected) document.body.append(list);
      place();
    }
  }
  /** Recent searches only: an empty field, or the list refreshed after one was forgotten. */
  function showRecent() {
    const recent = recentFor(readHistory(), typed, cleanQuery(typed) ? 3 : undefined).map(text => ({text, recent:true}));
    if (cleanQuery(typed)) { suggest();return; }
    if (recent.length) show(recent);else close();
  }
  async function suggest() {
    request?.abort();
    const query = cleanQuery(typed);
    if (!query) { showRecent();return; }
    const controller = request = new AbortController();
    try {
      const suggestions = await fetchSuggestions(query, {signal:controller.signal});
      if (!disposed && request === controller && cleanQuery(typed) === query) show(withRecent(suggestions));
    } catch {
      // No network or Google said no: searching still works, just without hints (recent searches still help).
      if (!disposed && request === controller) { const recent = withRecent([]);if (recent.length) show(recent);else close(); }
    }
  }
  /** Up to 3 recent searches that start with the typed text, then the suggestions without them. */
  function withRecent(suggestions) {
    const recent = recentFor(readHistory(), typed, 3);
    const known = new Set(recent.map(text => text.toLocaleLowerCase()));
    return [...recent.map(text => ({text, recent:true})), ...suggestions.filter(item => item.url || !known.has(item.text.toLocaleLowerCase()))];
  }
  function choose(index, background = false) {
    const item = items[index];
    if (!item) return;
    close();
    if (item.url) { input.value = typed;open(item.url, background);return; }
    input.value = item.text;typed = item.text;clear.hidden = false;
    runSearch(item.text, background);
  }
  function submit(background) {
    if (active >= 0) { choose(active, !!background);return; }
    const query = cleanQuery(input.value);
    if (!query) { input.focus();return; }
    close();
    runSearch(query, !!background);
  }

  input.addEventListener('input', () => {
    typed = input.value;clear.hidden = !typed;active = -1;
    clearTimeout(debounce);
    if (!cleanQuery(typed)) { showRecent();return; }
    debounce = setTimeout(suggest, 120);
  });
  input.addEventListener('focus', () => { if (shownFor === null) { typed = input.value;if (cleanQuery(typed)) suggest();else showRecent(); } });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) close(); }, 0));
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const open = !list.hidden && items.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();event.stopPropagation();
      if (!open) { typed = input.value;if (cleanQuery(typed)) suggest();else showRecent();return; }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      // -1 is the typed text itself, as in Chrome: going past the ends returns to it.
      let next = active + step;
      if (next >= items.length) next = -1;else if (next < -1) next = items.length - 1;
      highlight(next);
    } else if (event.key === 'Delete' && event.shiftKey && open && items[active]?.recent) {
      // Shift+Delete forgets the highlighted recent search, as in Chrome's address bar.
      event.preventDefault();event.stopPropagation();
      saveHistory(forget(readHistory(), items[active].text));input.value = typed;showRecent();
    } else if (event.key === 'Escape') {
      event.preventDefault();event.stopPropagation();
      if (open) { input.value = typed;close(); } else if (input.value) { input.value = typed = '';clear.hidden = true; } else input.blur();
    } else if (event.key === 'Enter') {
      event.preventDefault();event.stopPropagation();
      submit(event.ctrlKey || event.metaKey || event.shiftKey);
    } else if (event.key === 'Tab' && open && active >= 0 && !event.shiftKey) {
      // Tab takes the highlighted hint into the field to keep typing, like the address bar.
      event.preventDefault();
      typed = input.value;close();suggest();
    }
  });
  // The board moves under a fixed list: follow it, or close when it is out of sight.
  const follow = () => { if (!list.hidden) { if (!form.isConnected) close();else place(); } };
  const outside = event => { if (!list.hidden && !form.contains(event.target) && !list.contains(event.target)) close(); };
  addEventListener('resize', follow);
  document.addEventListener('scroll', follow, true);
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('wheel', follow, {capture:true, passive:true});
  const observer = new MutationObserver(follow);
  const world = document.getElementById('world');
  if (world) observer.observe(world, {attributes:true, attributeFilter:['style']});

  return {element:form, input, dispose() {
    disposed = true;close();list.remove();clearTimeout(debounce);observer.disconnect();
    removeEventListener('resize', follow);
    document.removeEventListener('scroll', follow, true);
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('wheel', follow, {capture:true});
  }};
}

export const search = {
  type:'search', version:1, title:tk('Поиск в интернете'),
  description:tk('Строка поиска с подсказками, как на новой вкладке Chrome. В расширении ищет поисковиком, выбранным в Chrome по умолчанию, на сайте — в Google.'),
  keywords:['Google', tk('поисковик'), tk('Яндекс'), 'Bing', 'DuckDuckGo'],
  icon:'search', size:{w:420,h:150}, minSize:{w:260,h:130},
  createData:() => ({}),
  validate:isSearch,
  renderCard(ctx) {
    const box = searchBox(ctx);
    return {element:el('div', {class:'gsearch-card'}, box.element), dispose:box.dispose};
  },
};
