import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk} from '../core/i18n.js';
import {CITIES, findZone, cityName, dateText, timeText, zoneLabel} from './clock-data.js';
import {isAnalog, handAngles, dialNumbers, untilNextSecond, NUMBER_STYLES} from './analog-data.js';

// An analog clock: a round dial with hour, minute and (optionally) second hands.
// The device's own time, or the time of one chosen city. Everything is computed in the browser.
// The card starts without its title bar (bare); the dial fills the card and stays round.

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}
const STYLE_NAMES = {none:tk('Без цифр'), quarters:tk('12, 3, 6, 9'), arabic:tk('Все цифры'), roman:tk('Римские')};
const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The dial (viewBox 200×200, centre 100,100); `tick()` turns the hands, `paint()` redraws the numbers. */
function dial(ctx) {
  const root = svg('svg', {viewBox:'0 0 200 200', class:'analog-dial', role:'img'});
  const ticks = svg('g', {class:'analog-ticks'});
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0;
    ticks.append(svg('line', {x1:100, y1:major ? 12 : 11, x2:100, y2:major ? 24 : 17, class:major ? 'analog-tick major' : 'analog-tick', transform:`rotate(${i * 6} 100 100)`}));
  }
  const numbers = svg('g', {class:'analog-numbers'});
  const hand = (name, back, tip, width) => svg('line', {class:'analog-hand ' + name, x1:100, y1:100 + back, x2:100, y2:tip, 'stroke-width':width});
  const hour = hand('hour', 12, 52, 7), minute = hand('minute', 14, 26, 4.5), second = svg('g', {class:'analog-second'});
  second.append(hand('second', 26, 20, 1.6), svg('circle', {cx:100, cy:100, r:4.5, class:'analog-pin-second'}));
  root.append(svg('circle', {cx:100, cy:100, r:96, class:'analog-face'}), ticks, numbers, hour, minute, second,
    svg('circle', {cx:100, cy:100, r:5.5, class:'analog-pin'}));
  let shownNumbers = null;
  function paint() {
    const style = ctx.latest().data.numbers;
    if (style === shownNumbers) return;
    shownNumbers = style;
    numbers.replaceChildren(...dialNumbers(style).map(({hour: h, text}) => {
      const angle = h * Math.PI / 6, radius = style === 'roman' ? 60 : 61;
      const label = svg('text', {x:(100 + radius * Math.sin(angle)).toFixed(2), y:(100 - radius * Math.cos(angle)).toFixed(2),
        class:'analog-number' + (style === 'roman' ? ' roman' : ''), 'text-anchor':'middle', 'dominant-baseline':'central'});
      label.textContent = text;
      return label;
    }));
  }
  function tick(now = new Date()) {
    const data = ctx.latest().data, angles = handAngles(now, data.zone?.tz);
    paint();
    hour.setAttribute('transform', `rotate(${angles.hour.toFixed(2)} 100 100)`);
    minute.setAttribute('transform', `rotate(${angles.minute.toFixed(2)} 100 100)`);
    second.setAttribute('transform', `rotate(${angles.second} 100 100)`);
    second.style.display = data.seconds ? '' : 'none';
    const label = t('Время: {time}', {time:timeText(now, data.zone?.tz || localZone())});
    if (root.getAttribute('aria-label') !== label) root.setAttribute('aria-label', label);
  }
  tick();
  return {root, tick};
}

/** Calls fn on every whole second (or every minute without the second hand) until stopped. */
function everySecond(fn) {
  let timer = 0;
  const run = () => { const now = new Date();fn(now);timer = setTimeout(run, untilNextSecond(now) + 5); };
  timer = setTimeout(run, untilNextSecond(new Date()) + 5);
  return () => clearTimeout(timer);
}

export const analog = {
  type:'analog', version:1, title:tk('Часы со стрелками'),
  description:tk('Круглый циферблат со стрелками: время этого устройства или другого города.'),
  icon:'analog', size:{w:220,h:220}, minSize:{w:120,h:120}, bare:true,
  createData:() => ({seconds:true, numbers:'quarters', zone:null}),
  validate:isAnalog,
  renderCard(ctx) {
    const face = dial(ctx);
    const city = el('div', {class:'analog-city'});
    const paintCity = () => {
      const zone = ctx.latest().data.zone, text = zone ? cityName(zone) : '';
      if (city.textContent !== text) city.textContent = text;
      city.hidden = !text;
    };
    paintCity();
    const stop = everySecond(now => { face.tick(now);paintCity(); });
    return {element:el('div', {class:'analog-card'}, face.root, city), dispose:stop};
  },
  renderScreen(ctx) {
    const face = dial(ctx);
    const time = el('div', {class:'analog-screen-time', role:'timer'}), date = el('div', {class:'muted analog-screen-date'});
    const refresh = (now = new Date()) => {
      const data = ctx.latest().data, tz = data.zone?.tz || localZone();
      face.tick(now);
      const text = timeText(now, tz, data.seconds);
      if (time.textContent !== text) time.textContent = text;
      const day = dateText(now, tz) + ' · ' + (data.zone ? cityName(data.zone) : zoneLabel(tz));
      if (date.textContent !== day) date.textContent = day;
    };
    const save = patch => { ctx.update({...ctx.latest().data, ...patch}, {render:false});paint();refresh(); };

    const seconds = el('input', {type:'checkbox', class:'task-check', checked:ctx.node.data.seconds, onChange:() => save({seconds:seconds.checked})});
    const chips = el('div', {class:'analog-styles', role:'radiogroup', 'aria-label':t('Цифры на циферблате')});

    const listId = 'analog-cities-' + ctx.node.id;
    const place = el('div', {class:'analog-place'});
    const input = el('input', {type:'text', list:listId, maxlength:64, placeholder:t('Город'), 'aria-label':t('Город или часовой пояс'), autocomplete:'off'});
    const error = el('p', {class:'form-error', role:'alert', hidden:true});
    const form = el('form', {class:'clock-add', onSubmit:event => {
      event.preventDefault();error.hidden = true;
      const zone = findZone(input.value);
      if (!zone) { error.textContent = t('Не нашли такой город. Выберите его из списка.');error.hidden = false;return; }
      input.value = '';save({zone});
    }}, input, el('datalist', {id:listId}, CITIES.map(([, label]) => el('option', {value:t(label)}))),
    el('button', {type:'submit', class:'button'}, t('Показать')));

    function paint() {
      const data = ctx.latest().data;
      chips.replaceChildren(...NUMBER_STYLES.map(style => el('button', {type:'button', class:'chip-button', role:'radio',
        'aria-checked':String(style === data.numbers), onClick:() => save({numbers:style})}, t(STYLE_NAMES[style]))));
      place.replaceChildren(...[el('span', {class:'analog-place-name'}, data.zone ? cityName(data.zone) : t('Время этого устройства')),
        data.zone ? el('button', {type:'button', class:'icon-button', 'aria-label':t('Вернуть время этого устройства'), title:t('Вернуть время этого устройства'),
          onClick:() => save({zone:null})}, icon('close')) : null].filter(Boolean));
    }
    paint();refresh();
    const stop = everySecond(refresh);
    const root = el('div', {class:'analog-layout'},
      el('div', {class:'analog-screen-face'}, face.root, time, date),
      el('section', {class:'hebrew-settings'},
        el('h2', {}, t('Город')), place, form, error,
        el('h2', {}, t('Цифры на циферблате')), chips,
        el('label', {class:'clock-option'}, seconds, el('span', {}, t('Секундная стрелка')))));
    return {element:root, dispose:stop};
  },
};
