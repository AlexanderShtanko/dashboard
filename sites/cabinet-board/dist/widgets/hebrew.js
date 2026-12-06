import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {isHebrewCalendar, rdFromDate, dateFromRd, weekday, toHebrew, monthDays, shiftMonth, monthTitle,
  dateText, hebrewDateText, gematria, holidaysOf, holidaysOn, parashaFor, SHABBAT, PLACES, placeOf, hebrewDay, hebrewName} from './hebrew-data.js';
import {t, tk, plural, formatter, locale, capitalize, getLang} from '../core/i18n.js';
/** The original Hebrew next to a translated name; not needed when the interface is in Hebrew already. */
const heNote = text => text && getLang() !== 'he' ? el('span', {class:'hebrew-he', lang:'he', dir:'rtl'}, text) : null;
import {CITIES, zoneLabel} from './clock-data.js';

// Hebrew calendar: today's Hebrew date and this week's Torah portion on the card,
// a month of the Hebrew calendar with holidays and portions on the screen.
// All dates are computed in the browser, nothing is requested from the network.
// The Hebrew day starts at sunset in the chosen city (by default the device's time zone).

const civilLongF = formatter(lang => new Intl.DateTimeFormat(lang, {weekday:'long', day:'numeric', month:'long', timeZone:'UTC'}));
const civilShortF = formatter(lang => new Intl.DateTimeFormat(lang, {day:'numeric', month:'long', timeZone:'UTC'}));
const civilMonthF = formatter(lang => new Intl.DateTimeFormat(lang, {month:'long', timeZone:'UTC'}));
const civilYearF = formatter(lang => new Intl.DateTimeFormat(lang, {year:'numeric', timeZone:'UTC'}));
const timeFormatF = formatter(lang => new Intl.DateTimeFormat(lang, {hour:'2-digit', minute:'2-digit'}));
const civilLong = {format: date => civilLongF().format(date)}, civilShort = {format: date => civilShortF().format(date)};
const civilMonth = {format: date => civilMonthF().format(date)}, civilYear = {format: date => civilYearF().format(date)};
const timeFormat = {format: date => timeFormatF().format(date)};
const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** The Hebrew day now: {rd, civil, sunset}, rd being the next civil day once the sun has set. */
const currentDay = ctx => hebrewDay(new Date(), placeOf(ctx.latest().data, localZone()));
const cityName = ctx => zoneLabel(placeOf(ctx.latest().data, localZone()));
function sunsetText(ctx, {rd, civil, sunset}) {
  if (sunset === null) return '';
  const time = timeFormat.format(new Date(sunset));
  return rd === civil ? t('Закат в {time} ({city})', {time, city: cityName(ctx)}) : t('После заката в {time}', {time});
}
const baseName = name => name.replace(/:.*$/, '');
const inDays = count => {
  if (count === 1) return t('завтра');
  if (count === 2) return t('послезавтра');
  return t('через {n} {days}', {n: count, days: plural(count, 'день|дня|дней')});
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
  const when = reading.rd === rd ? t('Сегодня, шаббат') : t('Шаббат, {date}', {date: civilShort.format(dateFromRd(reading.rd))});
  return el('div', {class:'hebrew-portion'},
    el('span', {class:'hebrew-label'}, screen ? t('Недельная глава') : t('Глава недели')),
    reading.festival
      ? el('strong', {class:'hebrew-portion-name'}, hebrewName(reading.festival))
      : el('strong', {class:'hebrew-portion-name'}, hebrewName(reading.name), heNote(reading.he)),
    el('span', {class:'hebrew-muted'}, reading.festival ? when + ' — ' + t('праздничное чтение') : when));
}

/** Re-renders when the Hebrew day changes at sunset (checked every 30 s and when the tab comes back). */
function watchDay(ctx, render) {
  let day = currentDay(ctx).rd;
  const check = () => { const now = currentDay(ctx).rd;if (now !== day) { day = now;render(); } };
  const interval = setInterval(check, 30000);
  document.addEventListener('visibilitychange', check);
  return () => { clearInterval(interval);document.removeEventListener('visibilitychange', check); };
}

function card(ctx) {
  const element = el('div', {class:'hebrew-card card-scroll'});
  function render() {
    const now = currentDay(ctx), rd = now.rd, date = toHebrew(rd), israel = ctx.latest().data.israel;
    const holidays = [...new Set(holidaysOn(rd, israel).map(item => item.name))];
    const next = nextHoliday(rd, israel);
    element.replaceChildren(...[
      el('div', {class:'hebrew-today'},
        el('strong', {class:'hebrew-date'}, dateText(date).replace(/ \d+$/, '')),
        el('span', {class:'hebrew-muted'}, date.year + ' · ', el('span', {lang:'he', dir:'rtl'}, hebrewDateText(date))),
        now.sunset !== null ? el('span', {class:'hebrew-muted hebrew-sunset'}, sunsetText(ctx, now)) : null),
      holidays.length ? el('div', {class:'hebrew-chips'}, holidays.map(name => el('span', {class:'hebrew-chip'}, hebrewName(name)))) : null,
      portionBlock(rd, israel),
      next ? el('p', {class:'hebrew-next hebrew-muted'}, `${hebrewName(baseName(next.name))} — ${inDays(next.rd - rd)}`) : null].filter(Boolean));
  }
  render();
  return {element, dispose:watchDay(ctx, render)};
}

function screen(ctx) {
  const root = el('div', {class:'hebrew-layout'});
  let shown = (({year, month}) => ({year, month}))(toHebrew(currentDay(ctx).rd));
  function move(offset) { shown = shiftMonth(shown, offset);render(); }
  function render() {
    const now = currentDay(ctx), rd = now.rd, israel = ctx.latest().data.israel, current = toHebrew(rd);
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

    const grid = el('div', {class:'hebrew-grid', role:'grid', 'aria-label':t('Календарь: {month}', {month: monthTitle(shown)})});
    for (const [index, label] of [tk('вс'), tk('пн'), tk('вт'), tk('ср'), tk('чт'), tk('пт'), tk('сб')].entries())
      grid.append(el('span', {class:'hebrew-weekday' + (index === 6 ? ' is-shabbat' : ''), 'aria-hidden':'true'}, t(label)));
    for (const {rd:day, day:number} of days) {
      const items = byDay.get(day) ?? [];
      const main = items.find(item => item.kind !== 'roshchodesh') ?? items[0];
      const shabbat = weekday(day) === SHABBAT;
      const reading = shabbat ? parashaFor(day, israel) : null;
      const caption = hebrewName(main ? baseName(main.name).replace('Холь ха-моэд ', 'Х. ха-моэд ').replace(/^Рош Ходеш .*/, 'Рош Ходеш') : reading && !reading.festival ? reading.name : '');
      const civil = dateFromRd(day);
      const kind = main?.kind ?? '';
      const title = [civilLong.format(civil), ...items.map(item => hebrewName(item.name)), reading && !reading.festival ? t('Глава: {name}', {name: hebrewName(reading.name)}) : ''].filter(Boolean).join('\n');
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
      el('span', {class:'hebrew-agenda-name'}, hebrewName(item.name), heNote(item.he)),
      el('span', {class:'hebrew-muted'}, span(item)))));

    const israelBox = el('input', {type:'checkbox', class:'task-check', checked:israel,
      onChange:() => { ctx.update({...ctx.latest().data, israel:israelBox.checked}, {render:false});render(); }});
    const device = PLACES[localZone()] ? localZone() : null;
    const city = el('select', {class:'hebrew-city-select', 'aria-label':t('Город для времени заката'),
      onChange:() => {
        const {city:_, ...data} = ctx.latest().data;
        ctx.update(city.value ? {...data, city:city.value} : data, {render:false});render();
      }},
      el('option', {value:''}, device ? t('Как на устройстве: {city}', {city: zoneLabel(device)}) : t('По умолчанию: {city}', {city: zoneLabel(placeOf({}, ''))})),
      [...CITIES].filter(([tz]) => PLACES[tz]).map(([tz, label]) => [tz, t(label)]).sort((a, b) => a[1].localeCompare(b[1], locale()))
        .map(([tz, label]) => el('option', {value:tz}, label)));
    city.value = PLACES[ctx.latest().data.city] ? ctx.latest().data.city : '';
    root.replaceChildren(...[
      el('div', {class:'hebrew-head'},
        el('div', {class:'hebrew-today'},
          el('strong', {class:'hebrew-date'}, dateText(current)),
          el('span', {class:'hebrew-muted'}, capitalize(civilLong.format(dateFromRd(now.civil))) + (rd === now.civil ? '' : ', ' + t('вечер')) + ' · ', el('span', {lang:'he', dir:'rtl'}, hebrewDateText(current))),
          now.sunset !== null ? el('span', {class:'hebrew-muted hebrew-sunset'}, sunsetText(ctx, now)) : null),
        portionBlock(rd, israel, {screen:true})),
      el('section', {class:'hebrew-month'},
        el('div', {class:'hebrew-month-controls'},
          el('button', {type:'button', class:'icon-button', 'aria-label':t('Предыдущий месяц'), title:t('Предыдущий месяц'), onClick:() => move(-1)}, icon('chevron-left')),
          el('div', {class:'hebrew-month-label'}, el('strong', {}, monthTitle(shown)), el('span', {class:'hebrew-muted'}, range)),
          el('button', {type:'button', class:'icon-button', 'aria-label':t('Следующий месяц'), title:t('Следующий месяц'), onClick:() => move(1)}, icon('chevron-right')),
          el('button', {type:'button', class:'text-button hebrew-now', disabled:isCurrent, onClick:() => { shown = {year:current.year, month:current.month};render(); }}, t('Сегодня'))),
        grid,
        list.length ? el('h2', {}, t('В этом месяце')) : null,
        agenda),
      el('section', {class:'hebrew-settings'},
        el('h2', {}, t('Настройки')),
        el('label', {class:'hebrew-city'}, el('span', {}, t('Закат по городу')), city),
        el('label', {class:'clock-option'}, israelBox, el('span', {}, t('Главы Торы — как читают в Израиле')))
        )].filter(Boolean));
  }
  render();
  root.addEventListener('keydown', event => {
    if (event.target.closest('input,textarea')) return;
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault();move(-1); }
    if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault();move(1); }
  });
  return {element:root, dispose:watchDay(ctx, render)};
}

export const hebrew = {
  type:'hebrew', version:1, title:tk('Еврейский календарь'),
  description:tk('Еврейская дата, недельная глава Торы и календарь на месяц.'),
  icon:'hebrew', size:{w:300,h:280},
  createData:() => ({israel:false}),
  validate:isHebrewCalendar,
  renderCard:card,
  renderScreen:screen,
};
