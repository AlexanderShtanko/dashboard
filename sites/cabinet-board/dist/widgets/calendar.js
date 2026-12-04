import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk,onLangChange} from '../core/i18n.js';
import {isMonthCalendar, today, dayKey, shiftMonth, monthGrid, weekdayNames, monthTitle, weekdayLong, fullDate, weekLine} from './calendar-data.js';

// A month calendar: the current month with today marked, arrows to leaf through months.
// Leafing is not saved: the card opens on the current month again.

/** Calls `render` when the device's day changes (midnight, waking from sleep) or the language switches. */
export function watchDay(render) {
  let day = dayKey(today());
  const check = () => { const now = dayKey(today());if (now !== day) { day = now;render(true); } };
  const interval = setInterval(check, 30000);
  document.addEventListener('visibilitychange', check);
  const off = onLangChange(() => render(false));
  return () => { clearInterval(interval);document.removeEventListener('visibilitychange', check);off(); };
}

function month(ctx, {screen = false} = {}) {
  let shown = today();
  const root = el('div', {class:'mcal' + (screen ? ' mcal-screen' : '')});
  function move(by) { shown = shiftMonth(shown, by);render(); }
  function render(dayChanged) {
    const now = today(), data = ctx.latest().data;
    if (dayChanged) shown = now;
    const current = shown.year === now.year && shown.month === now.month;
    const weeks = monthGrid(shown, data.weekStart, dayKey(now));
    const names = weekdayNames(data.weekStart);
    const weekendCol = index => (index + data.weekStart) % 7 === 0 || (index + data.weekStart) % 7 === 6;
    const grid = el('div', {class:'mcal-grid' + (data.weekNumbers ? ' has-weeks' : ''), role:'grid', 'aria-label':monthTitle(shown)},
      el('div', {class:'mcal-row mcal-names', role:'row'},
        data.weekNumbers ? el('span', {class:'mcal-week', 'aria-hidden':'true'}) : null,
        names.map((name, index) => el('span', {class:'mcal-name' + (weekendCol(index) ? ' is-weekend' : ''), role:'columnheader'}, name))),
      weeks.map(row => el('div', {class:'mcal-row', role:'row'},
        data.weekNumbers ? el('span', {class:'mcal-week', title:t('Неделя {n}', {n:row.week})}, String(row.week)) : null,
        row.days.map(day => el('span', {role:'gridcell',
          class:'mcal-day' + (day.inMonth ? '' : ' is-outside') + (day.weekend ? ' is-weekend' : '') + (day.today ? ' is-today' : ''),
          'aria-current':day.today ? 'date' : null}, el('span', {}, String(day.day)))))));
    const head = el('div', {class:'mcal-head'},
      el('button', {type:'button', class:'mcal-title', disabled:current, title:current ? null : t('К текущему месяцу'),
        onClick:() => { shown = today();render(); }}, monthTitle(shown)),
      el('button', {type:'button', class:'icon-button mcal-nav', 'aria-label':t('Предыдущий месяц'), title:t('Предыдущий месяц'), onClick:() => move(-1)}, icon('chevron-left')),
      el('button', {type:'button', class:'icon-button mcal-nav', 'aria-label':t('Следующий месяц'), title:t('Следующий месяц'), onClick:() => move(1)}, icon('chevron-right')));
    const parts = [head, grid];
    if (screen) parts.push(el('p', {class:'mcal-today muted'}, weekdayLong(now) + ', ' + fullDate(now) + ' · ' + weekLine(now)));
    root.replaceChildren(...parts);
  }
  render();
  root.addEventListener('keydown', event => {
    if (event.target.closest('input,textarea,select')) return;
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault();move(-1); }
    if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault();move(1); }
  });
  return {root, render, dispose:watchDay(render)};
}

export const calendar = {
  type:'calendar', version:1, title:tk('Календарь'),
  description:tk('Календарь на месяц с сегодняшним днём.'),
  icon:'calendar', size:{w:300,h:290}, minSize:{w:220,h:220},
  createData:() => ({weekStart:1, weekNumbers:false}),
  validate:isMonthCalendar,
  renderCard(ctx) {
    const view = month(ctx);
    return {element:el('div', {class:'mcal-card'}, view.root), dispose:view.dispose};
  },
  renderScreen(ctx) {
    const view = month(ctx, {screen:true});
    const start = el('select', {class:'hebrew-city-select', 'aria-label':t('Первый день недели'),
      onChange:() => { ctx.update({...ctx.latest().data, weekStart:Number(start.value)}, {render:false});view.render(); }},
      el('option', {value:'1'}, t('Понедельник')), el('option', {value:'0'}, t('Воскресенье')));
    start.value = String(ctx.node.data.weekStart);
    const weeks = el('input', {type:'checkbox', class:'task-check', checked:ctx.node.data.weekNumbers,
      onChange:() => { ctx.update({...ctx.latest().data, weekNumbers:weeks.checked}, {render:false});view.render(); }});
    const root = el('div', {class:'mcal-layout'}, view.root,
      el('section', {class:'hebrew-settings'},
        el('h2', {}, t('Настройки')),
        el('label', {class:'hebrew-city'}, el('span', {}, t('Первый день недели')), start),
        el('label', {class:'clock-option'}, weeks, el('span', {}, t('Номера недель')))));
    return {element:root, dispose:view.dispose};
  },
};
