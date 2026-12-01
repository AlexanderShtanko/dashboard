import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {isHebrewCalendar, rdFromDate, dateFromRd, weekday, toHebrew, monthDays, shiftMonth, monthTitle,
  dateText, hebrewDateText, gematria, holidaysOf, holidaysOn, parashaFor, SHABBAT} from './hebrew-data.js';

// Hebrew calendar: today's Hebrew date and this week's Torah portion on the card,
// a month of the Hebrew calendar with holidays and portions on the screen.
// All dates are computed in the browser, nothing is requested from the network.

const civilLong = new Intl.DateTimeFormat('ru', {weekday:'long', day:'numeric', month:'long', timeZone:'UTC'});
const civilShort = new Intl.DateTimeFormat('ru', {day:'numeric', month:'long', timeZone:'UTC'});
const civilMonth = new Intl.DateTimeFormat('ru', {month:'long', timeZone:'UTC'});
const civilYear = new Intl.DateTimeFormat('ru', {year:'numeric', timeZone:'UTC'});
const today = () => rdFromDate(new Date());
const capitalize = text => text.charAt(0).toLocaleUpperCase('ru') + text.slice(1);
const baseName = name => name.replace(/:.*$/, '');
const inDays = count => {
  if (count === 1) return 'завтра';
  if (count === 2) return 'послезавтра';
  const mod10 = count % 10, mod100 = count % 100;
  return `через ${count} ` + (mod10 === 1 && mod100 !== 11 ? 'день' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'дня' : 'дней');
};

/** Holidays of today and the next one coming (Rosh Chodesh and minor dates are left out of "next"). */
function nextHoliday(rd, israel) {
  const todays = new Set(holidaysOn(rd, israel).map(item => baseName(item.name)));
  const {year} = toHebrew(rd);
  return [...holidaysOf(year, israel), ...holidaysOf(year + 1, israel)]
    .find(item => item.rd > rd && item.kind !== 'roshchodesh' && item.kind !== 'minor' && !todays.has(baseName(item.name)) && !item.name.startsWith('Холь'));
}

function portionBlock(rd, israel, {screen = false} = {}) {
  const reading = parashaFor(rd, israel);
  const when = reading.rd === rd ? 'Сегодня, шаббат' : 'Шаббат, ' + civilShort.format(dateFromRd(reading.rd));
  return el('div', {class:'hebrew-portion'},
    el('span', {class:'hebrew-label'}, screen ? 'Недельная глава' : 'Глава недели'),
    reading.festival
      ? el('strong', {class:'hebrew-portion-name'}, reading.festival)
      : el('strong', {class:'hebrew-portion-name'}, reading.name, el('span', {class:'hebrew-he', lang:'he', dir:'rtl'}, reading.he)),
    el('span', {class:'hebrew-muted'}, reading.festival ? when + ' — праздничное чтение' : when));
}

/** Re-renders when the local day changes (checked every minute and when the tab comes back). */
function watchDay(render) {
  let day = today();
  const check = () => { const now = today();if (now !== day) { day = now;render(); } };
  const interval = setInterval(check, 60000);
  document.addEventListener('visibilitychange', check);
  return () => { clearInterval(interval);document.removeEventListener('visibilitychange', check); };
}

function card(ctx) {
  const element = el('div', {class:'hebrew-card card-scroll'});
  function render() {
    const rd = today(), date = toHebrew(rd), israel = ctx.latest().data.israel;
    const holidays = [...new Set(holidaysOn(rd, israel).map(item => item.name))];
    const next = nextHoliday(rd, israel);
    element.replaceChildren(...[
      el('div', {class:'hebrew-today'},
        el('strong', {class:'hebrew-date'}, dateText(date).replace(/ \d+$/, '')),
        el('span', {class:'hebrew-muted'}, date.year + ' · ', el('span', {lang:'he', dir:'rtl'}, hebrewDateText(date)))),
      holidays.length ? el('div', {class:'hebrew-chips'}, holidays.map(name => el('span', {class:'hebrew-chip'}, name))) : null,
      portionBlock(rd, israel),
      next ? el('p', {class:'hebrew-next hebrew-muted'}, `${baseName(next.name)} — ${inDays(next.rd - rd)}`) : null].filter(Boolean));
  }
  render();
  return {element, dispose:watchDay(render)};
}

function screen(ctx) {
  const root = el('div', {class:'hebrew-layout'});
  let shown = (({year, month}) => ({year, month}))(toHebrew(today()));
  function move(offset) { shown = shiftMonth(shown, offset);render(); }
  function render() {
    const rd = today(), israel = ctx.latest().data.israel, current = toHebrew(rd);
    const days = monthDays(shown.year, shown.month);
    const first = days[0].rd, last = days.at(-1).rd;
    const events = [...holidaysOf(shown.year, israel)].filter(item => item.rd >= first && item.rd <= last);
    const byDay = new Map();
    for (const item of events) byDay.set(item.rd, [...(byDay.get(item.rd) ?? []), item]);

    const firstCivil = dateFromRd(first), lastCivil = dateFromRd(last);
    const sameYear = civilYear.format(firstCivil) === civilYear.format(lastCivil);
    const range = civilMonth.format(firstCivil) === civilMonth.format(lastCivil)
      ? capitalize(civilMonth.format(firstCivil)) + ' ' + civilYear.format(lastCivil)
      : capitalize(civilMonth.format(firstCivil)) + (sameYear ? '' : ' ' + civilYear.format(firstCivil)) + ' — ' + civilMonth.format(lastCivil) + ' ' + civilYear.format(lastCivil);
    const isCurrent = shown.year === current.year && shown.month === current.month;

    const grid = el('div', {class:'hebrew-grid', role:'grid', 'aria-label':'Календарь: ' + monthTitle(shown)});
    for (const label of ['вс','пн','вт','ср','чт','пт','сб'])
      grid.append(el('span', {class:'hebrew-weekday' + (label === 'сб' ? ' is-shabbat' : ''), 'aria-hidden':'true'}, label));
    for (const {rd:day, day:number} of days) {
      const items = byDay.get(day) ?? [];
      const main = items.find(item => item.kind !== 'roshchodesh') ?? items[0];
      const shabbat = weekday(day) === SHABBAT;
      const reading = shabbat ? parashaFor(day, israel) : null;
      const caption = main ? baseName(main.name).replace('Холь ха-моэд ', 'Х. ха-моэд ').replace(/^Рош Ходеш .*/, 'Рош Ходеш') : reading && !reading.festival ? reading.name : '';
      const civil = dateFromRd(day);
      const kind = main?.kind ?? '';
      const title = [civilLong.format(civil), ...items.map(item => item.name), reading && !reading.festival ? 'Глава: ' + reading.name : ''].filter(Boolean).join('\n');
      const cell = el('div', {role:'gridcell', title,
        class:'hebrew-day' + (shabbat ? ' is-shabbat' : '') + (kind ? ' is-' + kind : '') + (day === rd ? ' is-today' : ''),
        'aria-current':day === rd ? 'date' : null, 'aria-label':`${number} ${dateText(toHebrew(day)).split(' ')[1]}, ${title.replaceAll('\n', ', ')}`},
        el('span', {class:'hebrew-day-top'},
          el('strong', {}, String(number)),
          el('small', {class:'hebrew-day-he', lang:'he'}, gematria(number))),
        el('small', {class:'hebrew-day-civil'}, civil.getUTCDate() === 1 || number === 1 ? civilShort.format(civil).replace(/(\S+) (\S{3})\S*/, '$1 $2') : String(civil.getUTCDate())),
        caption ? el('span', {class:'hebrew-day-caption'}, caption) : null);
      if (number === 1) cell.style.gridColumnStart = weekday(day) + 1;
      grid.append(cell);
    }

    // The month's holidays (runs of the same holiday collapsed into one line) and its Shabbat portions.
    const list = [];
    for (const item of events) {
      const name = baseName(item.name), previous = list.at(-1);
      if (previous && previous.name === name && previous.to === item.rd - 1) { previous.to = item.rd;continue; }
      list.push({name, from:item.rd, to:item.rd, kind:item.kind});
    }
    for (const {rd:day} of days) if (weekday(day) === SHABBAT) {
      const reading = parashaFor(day, israel);
      if (!reading.festival) list.push({name:'Шаббат ' + reading.name, from:day, to:day, kind:'shabbat', he:reading.he});
    }
    list.sort((a, b) => a.from - b.from || (a.kind === 'shabbat') - (b.kind === 'shabbat'));
    const span = item => {
      const from = toHebrew(item.from), to = toHebrew(item.to);
      const of = date => dateText(date).replace(/ \d+$/, '');
      if (item.from === item.to) return `${of(from)} · ${civilShort.format(dateFromRd(item.from))}`;
      return `${from.day}${from.month === to.month ? '' : ' ' + of(from).split(' ')[1]} – ${of(to)} · ${civilShort.format(dateFromRd(item.from))} — ${civilShort.format(dateFromRd(item.to))}`;
    };
    const agenda = el('ul', {class:'hebrew-agenda'}, list.map(item => el('li', {class:'is-' + item.kind},
      el('span', {class:'hebrew-agenda-dot', 'aria-hidden':'true'}),
      el('span', {class:'hebrew-agenda-name'}, item.name, item.he ? el('span', {class:'hebrew-he', lang:'he', dir:'rtl'}, item.he) : null),
      el('span', {class:'hebrew-muted'}, span(item)))));

    const israelBox = el('input', {type:'checkbox', class:'task-check', checked:israel,
      onChange:() => { ctx.update({...ctx.latest().data, israel:israelBox.checked}, {render:false});render(); }});
    root.replaceChildren(...[
      el('div', {class:'hebrew-head'},
        el('div', {class:'hebrew-today'},
          el('strong', {class:'hebrew-date'}, dateText(current)),
          el('span', {class:'hebrew-muted'}, capitalize(civilLong.format(dateFromRd(rd))) + ' · ', el('span', {lang:'he', dir:'rtl'}, hebrewDateText(current)))),
        portionBlock(rd, israel, {screen:true})),
      el('section', {class:'hebrew-month'},
        el('div', {class:'hebrew-month-controls'},
          el('button', {type:'button', class:'icon-button', 'aria-label':'Предыдущий месяц', title:'Предыдущий месяц', onClick:() => move(-1)}, icon('chevron-left')),
          el('div', {class:'hebrew-month-label'}, el('strong', {}, monthTitle(shown)), el('span', {class:'hebrew-muted'}, range)),
          el('button', {type:'button', class:'icon-button', 'aria-label':'Следующий месяц', title:'Следующий месяц', onClick:() => move(1)}, icon('chevron-right')),
          el('button', {type:'button', class:'text-button hebrew-now', disabled:isCurrent, onClick:() => { shown = {year:current.year, month:current.month};render(); }}, 'Сегодня')),
        grid,
        list.length ? el('h2', {}, 'В этом месяце') : null,
        agenda),
      el('label', {class:'clock-option'}, israelBox, el('span', {}, 'Главы Торы — как читают в Израиле'),),
      el('p', {class:'hebrew-muted hebrew-note'}, 'Еврейский день начинается накануне вечером, с заходом солнца. Здесь даты сменяются в полночь, как в обычном календаре.')].filter(Boolean));
  }
  render();
  root.addEventListener('keydown', event => {
    if (event.target.closest('input,textarea')) return;
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault();move(-1); }
    if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault();move(1); }
  });
  return {element:root, dispose:watchDay(render)};
}

export const hebrew = {
  type:'hebrew', version:1, title:'Еврейский календарь',
  description:'Сегодняшняя дата по еврейскому календарю и недельная глава Торы, а на отдельном экране — календарь на месяц.',
  icon:'hebrew', size:{w:300,h:260},
  createData:() => ({israel:false}),
  validate:isHebrewCalendar,
  renderCard:card,
  renderScreen:screen,
};
