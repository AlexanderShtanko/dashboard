import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk,getLang,locale} from '../core/i18n.js';
import {validateRss, feedAddress, mergeFeeds, hostOf, age, MAX_FEEDS} from './rss-data.js';
import {previewItem, attachPreview} from '../core/news-preview.js';
import {cachedFeed, loadFeed, hasAccess, askAccess, inExtension, FRESH_FOR} from './rss-api.js';

// News from RSS / Atom feeds: the newest items of all feeds together. Only the addresses are saved with the board.

const SUGGESTED = {
  common:[['Hacker News', 'https://news.ycombinator.com/rss'], ['BBC News', 'https://feeds.bbci.co.uk/news/rss.xml'], ['The Verge', 'https://www.theverge.com/rss/index.xml']],
  ru:[['Habr', 'https://habr.com/ru/rss/articles/'], ['BBC News Russian', 'https://feeds.bbci.co.uk/russian/rss.xml'], ['N + 1', 'https://nplus1.ru/rss']],
  fr:[['Le Monde', 'https://www.lemonde.fr/rss/une.xml']],
  de:[['tagesschau.de', 'https://www.tagesschau.de/index~rss2.xml']],
  he:[['ynet', 'https://www.ynet.co.il/Integration/StoryRss2.xml']],
  el:[['BBC News', 'https://feeds.bbci.co.uk/news/world/rss.xml']],
};
const suggestions = () => [...(SUGGESTED[getLang()] ?? []), ...SUGGESTED.common].filter(([, url], index, list) => list.findIndex(([, other]) => other === url) === index).slice(0, 5);

const fill = (node, ...children) => node.replaceChildren(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
export const failure = problem => problem?.code === 'EXTENSION_RELOAD_REQUIRED' || problem?.code === 'NEEDS_ACCESS' ? problem.message
  : problem?.name === 'TimeoutError' || problem instanceof TypeError ? t('Лента не открылась: нет связи или сайт не пускает.') : problem?.message || t('Не удалось загрузить ленту.');

let relative = null, relativeLang = null;
export function when(date) {
  if (relativeLang !== getLang()) { relativeLang = getLang(); relative = new Intl.RelativeTimeFormat(locale(), {numeric:'auto', style:'short'}); }
  return age(date, Date.now(), (value, unit) => relative.format(value, unit));
}

/** Loads every feed of the card, keeps them fresh while visible. paint({items, errors, loading, blocked}). */
export function loader(ctx, paint) {
  let disposed = false, running = 0;
  const loaded = {}, errors = {};
  let blocked = [];
  const draw = () => {
    if (disposed) return;
    const feeds = ctx.latest().data.feeds;
    paint({feeds, items:mergeFeeds(feeds, loaded), errors:{...errors}, loading:running > 0, blocked});
  };
  async function load(force = false) {
    const feeds = ctx.latest().data.feeds;
    for (const feed of feeds) { const cached = cachedFeed(feed.url); if (cached) loaded[feed.url] = cached.feed; }
    const stale = feeds.filter(feed => force || !cachedFeed(feed.url)?.fresh);
    blocked = [];
    if (inExtension()) for (const feed of stale) if (!await hasAccess([feed.url])) blocked.push(feed.url);
    const todo = stale.filter(feed => !blocked.includes(feed.url));
    running += todo.length;
    draw();
    await Promise.all(todo.map(async feed => {
      try { loaded[feed.url] = (await loadFeed(feed.url, {force})).feed; delete errors[feed.url]; }
      catch (problem) { errors[feed.url] = failure(problem); }
      finally { running--; draw(); }
    }));
    if (!todo.length) draw();
  }
  const interval = setInterval(() => { if (document.visibilityState === 'visible') load(); }, FRESH_FOR);
  const visible = () => { if (document.visibilityState === 'visible') load(); };
  document.addEventListener('visibilitychange', visible);
  return {load, unblock:() => { const urls = blocked; askAccess(urls).then(ok => { if (ok) load(true); }); },
    dispose() { disposed = true;clearInterval(interval);document.removeEventListener('visibilitychange', visible); }};
}

/** "Feed · 5 min ago" under a headline. */
export const metaLine = item => [item.source, when(item.date)].filter(Boolean).join(' · ');

function itemRow(item, {summary = false} = {}) {
  const inner = [el('span', {class:'rss-title'}, item.title),
    summary && item.summary ? el('span', {class:'rss-summary muted'}, item.summary) : null,
    el('span', {class:'rss-meta muted'}, [item.source, when(item.date)].filter(Boolean).join(' · '))];
  const row = item.link ? el('a', {class:'rss-item', href:item.link, rel:'noreferrer', draggable:'false', 'data-no-card-drag':true}, ...inner)
    : el('div', {class:'rss-item'}, ...inner);
  // On the card a headline shows its details (picture, full text) on hover; the screen already lists them.
  if (!summary) previewItem(row, item, metaLine(item));
  return el('li', {}, row);
}

export const rss = {
  type:'rss', version:1, title:tk('Новости'), catalogTitle:tk('RSS-лента'),
  description:tk('Свежие записи ваших сайтов и блогов из RSS-лент.'),
  icon:'rss', size:{w:320,h:330}, minSize:{w:240,h:190},
  createData:() => ({feeds:[]}),
  validate:validateRss,
  renderCard(ctx) {
    const element = el('div', {class:'rss-card'});
    if (!ctx.node.data.feeds.length) {
      element.append(el('button', {type:'button', class:'weather-empty', onClick:ctx.open}, icon('rss'), el('span', {}, t('Добавить ленту'))));
      return {element};
    }
    const data = loader(ctx, ({feeds, items, errors, loading, blocked}) => {
      const failed = Object.keys(errors).filter(url => feeds.some(feed => feed.url === url));
      fill(element, 
        blocked.length ? el('button', {type:'button', class:'text-button rss-allow', 'data-no-card-drag':true, onClick:data.unblock}, t('Разрешить чтение лент')) : null,
        items.length ? el('ul', {class:'rss-list card-scroll'}, items.slice(0, 20).map(item => itemRow(item)))
          : el('p', {class:'muted rss-note', role:'status'}, loading ? t('Загружаем ленты…') : failed.length ? errors[failed[0]] : blocked.length ? '' : t('В лентах пока пусто.')),
        items.length && failed.length ? el('p', {class:'muted rss-note', role:'status'}, t('Не обновилось: {error}', {error:errors[failed[0]]})) : null);
    });
    data.load();
    const detach = attachPreview(element);
    return {element, dispose() { data.dispose();detach(); }};
  },
  renderScreen:ctx => feedsScreen(ctx),
};

/** The screen that edits a card's feeds and lists their latest items; `before` goes above the address field. Shared with the ticker. */
export function feedsScreen(ctx, {before = null} = {}) {
    const root = el('div', {class:'rss-layout'});
    const input = el('input', {type:'url', inputmode:'url', maxlength:500, placeholder:t('Адрес ленты или сайта'), 'aria-label':t('Адрес ленты или сайта'), autocomplete:'off', spellcheck:'false', enterkeyhint:'go'});
    const formStatus = el('p', {class:'muted rss-form-status', role:'status'});
    const feedsBox = el('section', {class:'rss-feeds'}), itemsBox = el('section', {class:'rss-items'});
    let adding = false;
    async function add(text) {
      const feeds = ctx.latest().data.feeds;
      const url = feedAddress(text);
      if (!url) { formStatus.textContent = t('Это не похоже на адрес.');return; }
      if (feeds.length >= MAX_FEEDS) { formStatus.textContent = t('Лент может быть не больше {n}.', {n:MAX_FEEDS});return; }
      if (feeds.some(feed => feed.url === url)) { formStatus.textContent = t('Эта лента уже есть.');return; }
      if (adding) return;
      adding = true;
      const allowed = askAccess([url]); // first, while the click still counts as a user gesture
      formStatus.textContent = t('Проверяем ленту…');
      try {
        if (!await allowed) { formStatus.textContent = t('Без разрешения ленту не прочитать.');return; }
        const {url:address, feed} = await loadFeed(url, {force:true});
        const now = ctx.latest().data.feeds;
        if (now.some(entry => entry.url === address)) { formStatus.textContent = t('Эта лента уже есть.');return; }
        ctx.update({...ctx.latest().data, feeds:[...now, {url:address, title:(feed.title || hostOf(address)).slice(0, 160)}]}, {render:false});
        input.value = '';formStatus.textContent = '';
        paintFeeds();data.load();
      } catch (problem) {
        formStatus.textContent = problem?.code === 'NEEDS_ACCESS' ? t('Лента ведёт на другой сайт. Добавьте её адрес: {url}', {url:problem.url ?? url}) : failure(problem);
      } finally { adding = false; }
    }
    function remove(url) {
      const data0 = ctx.latest().data;
      ctx.update({...data0, feeds:data0.feeds.filter(feed => feed.url !== url)}, {render:false});
      paintFeeds();data.load();
    }
    function paintFeeds() {
      const feeds = ctx.latest().data.feeds;
      const have = new Set(feeds.map(feed => feed.url));
      const ideas = suggestions().filter(([, url]) => !have.has(url));
      fill(feedsBox, 
        el('h2', {}, t('Ленты')),
        feeds.length ? el('ul', {class:'rss-feed-list'}, feeds.map(feed => el('li', {class:'rss-feed'},
          icon('rss'), el('span', {class:'rss-feed-name'}, el('strong', {}, feed.title || hostOf(feed.url)), el('small', {class:'muted'}, hostOf(feed.url))),
          el('button', {type:'button', class:'icon-button', 'aria-label':t('Убрать {code}', {code:feed.title || hostOf(feed.url)}), title:t('Убрать'), onClick:() => remove(feed.url)}, icon('close'))))) : null,
        ideas.length ? el('div', {class:'rss-ideas'}, el('span', {class:'muted'}, t('Можно начать с:')),
          ideas.map(([name, url]) => el('button', {type:'button', class:'chip-button', onClick:() => add(url)}, '+ ' + name))) : null);
    }
    const data = loader(ctx, ({feeds, items, errors, loading, blocked}) => {
      const failed = feeds.filter(feed => errors[feed.url]);
      fill(itemsBox, 
        el('div', {class:'rss-items-head'}, el('h2', {}, t('Свежее')),
          el('button', {type:'button', class:'text-button', onClick:() => data.load(true)}, loading ? t('Обновляем…') : t('Обновить'))),
        blocked.length ? el('button', {type:'button', class:'button', onClick:data.unblock}, t('Разрешить чтение лент')) : null,
        ...failed.map(feed => el('p', {class:'form-error'}, (feed.title || hostOf(feed.url)) + ': ' + errors[feed.url])),
        items.length ? el('ul', {class:'rss-list rss-list-screen'}, items.map(item => itemRow(item, {summary:true})))
          : el('p', {class:'muted'}, feeds.length ? loading ? t('Загружаем ленты…') : t('В лентах пока пусто.') : ''));
    });
    const form = el('form', {class:'weather-search rss-add', onSubmit:event => { event.preventDefault();add(input.value); }},
      icon('rss'), input, el('button', {type:'submit', class:'button primary'}, t('Добавить')));
    root.append(...[before].flat().filter(Boolean), form, formStatus, feedsBox, itemsBox,
      inExtension() ? null : el('p', {class:'muted weather-credit'}, t('Сайты, которые не дают читать ленту с другой страницы, открываются через публичный посредник.')));
    paintFeeds();
    data.load();
    return {element:root, dispose:data.dispose};
}
