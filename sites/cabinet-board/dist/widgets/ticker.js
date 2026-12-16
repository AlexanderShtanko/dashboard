import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk} from '../core/i18n.js';
import {loader, feedsScreen, metaLine} from './rss.js';
import {previewItem, attachPreview} from '../core/news-preview.js';
import {SPEEDS, MAX_TICKER_ITEMS, validateTicker, lapSeconds} from './ticker-data.js';

// A news ticker: headlines of the card's RSS feeds run along one line, like a news channel's crawl.
// Feeds are loaded, cached and edited exactly as in the RSS card. The line stops while the pointer is on it
// (or a headline has keyboard focus), while the board is hidden by the idle mode, and with "reduce motion"
// it does not move at all: then it scrolls by hand. A click on a headline opens it.
// The card starts without its title bar (bare); menu → «Показать заголовок» brings it back.

const SPEED_NAMES = {slow:tk('Медленно'), normal:tk('Обычно'), fast:tk('Быстро')};

function headline(item, copy, source) {
  const inner = [source ? el('span', {class:'ticker-source'}, item.source) : null, el('span', {class:'ticker-title'}, item.title)];
  const attrs = {class:'ticker-item'};
  // The second copy only closes the loop: screen readers and Tab skip it.
  if (copy) Object.assign(attrs, {'aria-hidden':'true', tabindex:-1});
  const row = item.link ? el('a', {...attrs, href:item.link, rel:'noreferrer', draggable:'false'}, ...inner) : el('span', attrs, ...inner);
  return el('li', copy ? {class:'ticker-copy'} : {}, previewItem(row, item, metaLine(item)));
}

export const ticker = {
  type:'ticker', version:1, title:tk('Бегущая строка'), catalogTitle:tk('Бегущая строка новостей'),
  description:tk('Заголовки из RSS-лент бегут по строке, как на новостном канале. Наведите мышь, чтобы остановить.'),
  keywords:['RSS', tk('новости'), tk('лента')],
  icon:'ticker', size:{w:640,h:60}, minSize:{w:240,h:48}, bare:true,
  createData:() => ({feeds:[], speed:'normal'}),
  validate:validateTicker,
  renderCard(ctx) {
    const element = el('div', {class:'ticker-card'});
    if (!ctx.node.data.feeds.length) {
      element.append(el('button', {type:'button', class:'weather-empty ticker-empty', onClick:ctx.open}, icon('ticker'), el('span', {}, t('Добавить ленту'))));
      return {element};
    }
    const track = el('ul', {class:'ticker-track'});
    const line = el('div', {class:'ticker-line', role:'marquee', 'aria-label':t('Бегущая строка')}, track);
    const note = el('p', {class:'muted rss-note ticker-note', role:'status'});
    const blockedButton = el('button', {type:'button', class:'text-button rss-allow', 'data-no-card-drag':true, hidden:true}, t('Разрешить чтение лент'));
    element.append(blockedButton, line, note);
    let shown = '';
    const pace = () => element.style.setProperty('--ticker-lap', lapSeconds(track.scrollWidth, ctx.latest().data.speed) + 's');
    const resize = new ResizeObserver(pace);
    resize.observe(track);
    const data = loader(ctx, ({feeds, items, errors, loading, blocked}) => {
      blockedButton.hidden = !blocked.length;
      blockedButton.onclick = data.unblock;
      const list = items.slice(0, MAX_TICKER_ITEMS);
      const failed = Object.keys(errors).filter(url => feeds.some(feed => feed.url === url));
      line.hidden = !list.length;
      note.textContent = list.length ? '' : loading ? t('Загружаем ленты…') : failed.length ? errors[failed[0]] : blocked.length ? '' : t('В лентах пока пусто.');
      note.hidden = !note.textContent;
      // Rebuild the line only when the headlines change, so a refresh does not make it jump back.
      const source = !!ctx.latest().data.source;
      const key = JSON.stringify([source, list.map(item => [item.link, item.title, item.source])]);
      if (key === shown) return;
      shown = key;
      track.replaceChildren(...list.map(item => headline(item, false, source)), ...list.map(item => headline(item, true, source)));
      pace();
    });
    data.load();
    const detach = attachPreview(line); // details of a headline on hover (the line stops meanwhile)
    return {element, dispose() { data.dispose();resize.disconnect();detach(); }};
  },
  renderScreen(ctx) {
    const chips = el('div', {class:'ticker-speeds', role:'radiogroup', 'aria-label':t('Скорость строки')});
    const paint = () => {
      const current = ctx.latest().data.speed ?? 'normal';
      chips.replaceChildren(...Object.keys(SPEEDS).map(speed => el('button', {type:'button', class:'chip-button', role:'radio',
        'aria-checked':String(speed === current), onClick:() => { ctx.update({...ctx.latest().data, speed}, {render:false});paint(); }}, t(SPEED_NAMES[speed]))));
    };
    paint();
    const sourceBox = el('input', {type:'checkbox', class:'task-check', checked:!!ctx.node.data.source,
      onChange:() => ctx.update({...ctx.latest().data, source:sourceBox.checked}, {render:false})});
    return feedsScreen(ctx, {before:el('section', {class:'ticker-settings'}, el('h2', {}, t('Скорость строки')), chips,
      el('label', {class:'clock-option'}, sourceBox, el('span', {}, t('Показывать название ленты')))) });
  },
};
