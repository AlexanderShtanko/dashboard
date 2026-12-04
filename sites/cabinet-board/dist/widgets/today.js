import {el} from '../core/dom.js';
import {t,tk} from '../core/i18n.js';
import {isToday, today, dayKey, monthShort, weekdayLong, fullDate, clockText, weekLine, yearProgress, progressLine} from './calendar-data.js';
import {watchDay} from './calendar.js';

// Today at a glance: a tear-off calendar page with the day, the current time, the full date,
// and (optionally) the week number and how much of the year has passed. Device time only.
// The «Время» widget is about other cities; this one is about the date.

function face(ctx, {screen = false} = {}) {
  const month = el('span', {class:'today-month'}), day = el('strong', {class:'today-day'});
  const time = el('div', {class:'today-time', role:'timer', 'aria-label':t('Текущее время')});
  const weekday = el('div', {class:'today-weekday'}), date = el('div', {class:'today-date muted'});
  const week = el('div', {class:'today-week muted'});
  const bar = el('span', {class:'today-bar-fill'}), share = el('span', {class:'today-share muted'});
  const details = el('div', {class:'today-details'}, week, el('div', {class:'today-progress'}, el('span', {class:'today-bar', 'aria-hidden':'true'}, bar), share));
  const root = el('div', {class:'today' + (screen ? ' today-screen' : '')},
    el('div', {class:'today-top'},
      el('div', {class:'today-page', 'aria-hidden':'true'}, month, day),
      el('div', {class:'today-info'}, time, weekday, date)),
    details);
  let shownDay = '';
  function paintDay() {
    const now = today();
    shownDay = dayKey(now);
    month.textContent = monthShort(now);
    day.textContent = String(now.day);
    weekday.textContent = weekdayLong(now);
    date.textContent = fullDate(now);
    week.textContent = weekLine(now);
  }
  function tick() {
    const data = ctx.latest().data, now = new Date();
    if (dayKey(today(now)) !== shownDay) paintDay();
    const text = clockText(now, data.seconds);
    if (time.textContent !== text) time.textContent = text;
    time.classList.toggle('has-seconds', data.seconds);
    details.hidden = !data.details;
    const part = yearProgress(now), label = progressLine(part);
    if (share.textContent !== label) { share.textContent = label;bar.style.width = (part * 100).toFixed(2) + '%'; }
  }
  paintDay();tick();
  const stop = watchDay(() => { shownDay = '';tick(); });
  return {root, tick, dispose:stop};
}

export const todayWidget = {
  type:'today', version:1, title:tk('Дата и время'),
  description:tk('Сегодняшнее число крупно, текущее время и неделя года.'),
  icon:'today', size:{w:300,h:240}, minSize:{w:220,h:170},
  createData:() => ({seconds:false, details:true}),
  validate:isToday,
  renderCard(ctx) {
    const view = face(ctx);
    const interval = setInterval(view.tick, 1000);
    return {element:el('div', {class:'today-card card-scroll'}, view.root), dispose:() => { clearInterval(interval);view.dispose(); }};
  },
  renderScreen(ctx) {
    const view = face(ctx, {screen:true});
    const option = (field, label) => {
      const box = el('input', {type:'checkbox', class:'task-check', checked:ctx.node.data[field],
        onChange:() => { ctx.update({...ctx.latest().data, [field]:box.checked}, {render:false});view.tick(); }});
      return el('label', {class:'clock-option'}, box, el('span', {}, label));
    };
    const root = el('div', {class:'today-layout'}, view.root,
      el('section', {class:'hebrew-settings'},
        el('h2', {}, t('Настройки')),
        option('seconds', t('Показывать секунды')),
        option('details', t('Неделя и прогресс года'))));
    const interval = setInterval(view.tick, 250);
    return {element:root, dispose:() => { clearInterval(interval);view.dispose(); }};
  },
};
