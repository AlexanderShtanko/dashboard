import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk,onLangChange} from '../core/i18n.js';
import {dueTasks, localDayKey} from './tasks-data.js';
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

// Open tasks with a due date (from every tasks card) as dots on their days; the screen lists them.
const dueSignature = list => list.map(({nodeId, task}) => nodeId + task.id + task.due + (task.time || '') + task.text).join('|');

function month(ctx, {screen = false} = {}) {
  let shown = today();
  let due = ctx.board ? dueTasks(ctx.board()) : [], dueSig = dueSignature(due);
  const root = el('div', {class:'mcal' + (screen ? ' mcal-screen' : '')});
  function move(by) { shown = shiftMonth(shown, by);render(); }
  function render(dayChanged) {
    const now = today(), data = ctx.latest().data;
    if (dayChanged) shown = now;
    const current = shown.year === now.year && shown.month === now.month;
    const weeks = monthGrid(shown, data.weekStart, dayKey(now));
    const byDay = new Map();
    for (const entry of due) { if (!byDay.has(entry.task.due)) byDay.set(entry.task.due, []); byDay.get(entry.task.due).push(entry); }
    const names = weekdayNames(data.weekStart);
    const weekendCol = index => (index + data.weekStart) % 7 === 0 || (index + data.weekStart) % 7 === 6;
    const grid = el('div', {class:'mcal-grid' + (data.weekNumbers ? ' has-weeks' : ''), role:'grid', 'aria-label':monthTitle(shown)},
      el('div', {class:'mcal-row mcal-names', role:'row'},
        data.weekNumbers ? el('span', {class:'mcal-week', 'aria-hidden':'true'}) : null,
        names.map((name, index) => el('span', {class:'mcal-name' + (weekendCol(index) ? ' is-weekend' : ''), role:'columnheader'}, name))),
      weeks.map(row => el('div', {class:'mcal-row', role:'row'},
        data.weekNumbers ? el('span', {class:'mcal-week', title:t('Неделя {n}', {n:row.week})}, String(row.week)) : null,
        row.days.map(day => { const tasks = byDay.get(day.key); return el('span', {role:'gridcell',
          class:'mcal-day' + (day.inMonth ? '' : ' is-outside') + (day.weekend ? ' is-weekend' : '') + (day.today ? ' is-today' : '') + (tasks ? ' has-tasks' : ''),
          title:tasks ? tasks.map(({task}) => (task.time ? task.time + ' ' : '') + task.text).join('\n') : null,
          'aria-current':day.today ? 'date' : null}, el('span', {}, String(day.day))); }))));
    const head = el('div', {class:'mcal-head'},
      el('button', {type:'button', class:'mcal-title', disabled:current, title:current ? null : t('К текущему месяцу'),
        onClick:() => { shown = today();render(); }}, monthTitle(shown)),
      el('button', {type:'button', class:'icon-button mcal-nav', 'aria-label':t('Предыдущий месяц'), title:t('Предыдущий месяц'), onClick:() => move(-1)}, icon('chevron-left')),
      el('button', {type:'button', class:'icon-button mcal-nav', 'aria-label':t('Следующий месяц'), title:t('Следующий месяц'), onClick:() => move(1)}, icon('chevron-right')));
    const parts = [head, grid];
    if (screen) parts.push(el('p', {class:'mcal-today muted'}, weekdayLong(now) + ', ' + fullDate(now) + ' · ' + weekLine(now)));
    if (screen && due.length) parts.push(agenda());
    root.replaceChildren(...parts);
  }
  // Overdue tasks and the next ones, by day; a tap opens their tasks card.
  function agenda() {
    const todayKey = localDayKey(), list = due.slice(0, 30), groups = new Map();
    for (const entry of list) { const key = entry.task.due < todayKey ? 'overdue' : entry.task.due; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(entry); }
    const label = key => { if (key === 'overdue') return t('Просрочено'); const [y, m, d] = key.split('-').map(Number); return weekdayLong({year:y, month:m, day:d}) + ', ' + fullDate({year:y, month:m, day:d}); };
    return el('section', {class:'mcal-agenda'}, el('h2', {}, t('Задачи со сроком')),
      [...groups].map(([key, entries]) => el('div', {class:'mcal-agenda-day' + (key === 'overdue' ? ' is-overdue' : '')},
        el('h3', {}, label(key)),
        entries.map(({nodeId, card, task}) => el('button', {type:'button', class:'mcal-agenda-task', onClick:() => ctx.openCard?.(nodeId)},
          el('span', {class:'mcal-agenda-time'}, task.time || (key === 'overdue' ? task.due.slice(5).split('-').reverse().join('.') : '')),
          el('span', {class:'mcal-agenda-text'}, task.text),
          el('span', {class:'mcal-agenda-card'}, card))))));
  }
  render();
  const stopWatch = ctx.watchBoard ? ctx.watchBoard(() => {
    const next = dueTasks(ctx.board()), sig = dueSignature(next);
    if (sig === dueSig) return;
    due = next;dueSig = sig;render();
  }) : () => {};
  root.addEventListener('keydown', event => {
    if (event.target.closest('input,textarea,select')) return;
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault();move(-1); }
    if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault();move(1); }
  });
  const stopDay = watchDay(render);
  return {root, render, dispose:() => { stopDay();stopWatch(); }};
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
