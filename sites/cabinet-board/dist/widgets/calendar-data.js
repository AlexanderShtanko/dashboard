// Pure helpers for the month calendar and the date & time widgets. No DOM here.
// Calendar data v1: {weekStart:1|0 (Monday|Sunday), weekNumbers:boolean}. The month shown is not saved: it opens on today.
// Date & time data v1: {seconds:boolean, details:boolean (week number and year progress)}.
import {t,locale,capitalize} from '../core/i18n.js';

export const isMonthCalendar = data => !!data && (data.weekStart === 0 || data.weekStart === 1) && typeof data.weekNumbers === 'boolean';
export const isToday = data => !!data && typeof data.seconds === 'boolean' && typeof data.details === 'boolean';

const two = value => String(value).padStart(2, '0');
/** 'YYYY-MM-DD' of a day counted in UTC (no DST surprises). */
const key = time => new Date(time).toISOString().slice(0, 10);
const utc = (year, month, day) => Date.UTC(year, month - 1, day);
const DAY = 86400000;

/** The device's own day: {year, month (1–12), day, weekday (0 = Sunday)}. */
export function today(now = new Date()) {
  return {year:now.getFullYear(), month:now.getMonth() + 1, day:now.getDate(), weekday:now.getDay()};
}
export const dayKey = ({year, month, day}) => `${year}-${two(month)}-${two(day)}`;
export const daysInMonth = (year, month) => new Date(utc(year, month + 1, 1) - DAY).getUTCDate();
export const isLeapYear = year => daysInMonth(year, 2) === 29;
/** Moves a {year, month} by whole months. */
export function shiftMonth({year, month}, by) {
  const index = year * 12 + (month - 1) + by;
  return {year:Math.floor(index / 12), month:index - Math.floor(index / 12) * 12 + 1};
}
/** ISO 8601 week number (weeks start on Monday, week 1 holds the first Thursday). */
export function isoWeek({year, month, day}) {
  const time = utc(year, month, day), weekday = (new Date(time).getUTCDay() + 6) % 7;
  const thursday = new Date(time + (3 - weekday) * DAY);
  return Math.floor((thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / DAY / 7) + 1;
}
/** Day of the year, from 1. */
export const dayOfYear = ({year, month, day}) => Math.round((utc(year, month, day) - utc(year, 1, 1)) / DAY) + 1;
export const daysInYear = year => isLeapYear(year) ? 366 : 365;
/** Share of the year that has passed at this moment, 0–1. */
export function yearProgress(now = new Date()) {
  const start = new Date(now.getFullYear(), 0, 1), end = new Date(now.getFullYear() + 1, 0, 1);
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

/**
 * Six rows of seven days covering the month, so the card keeps its height from month to month.
 * Each day: {key, day, inMonth, weekend, today}; each row: {week (ISO number of its Monday's week), days}.
 */
export function monthGrid({year, month}, weekStart = 1, todayKey = '') {
  const first = utc(year, month, 1), lead = (new Date(first).getUTCDay() - weekStart + 7) % 7;
  const start = first - lead * DAY, weeks = [];
  for (let row = 0; row < 6; row++) {
    const days = [];
    for (let col = 0; col < 7; col++) {
      const date = new Date(start + (row * 7 + col) * DAY), id = key(date);
      const weekday = date.getUTCDay();
      days.push({key:id, day:date.getUTCDate(), inMonth:date.getUTCMonth() + 1 === month, weekend:weekday === 0 || weekday === 6, today:id === todayKey});
    }
    const monday = new Date(start + (row * 7 + (weekStart === 0 ? 1 : 0)) * DAY);
    weeks.push({week:isoWeek({year:monday.getUTCFullYear(), month:monday.getUTCMonth() + 1, day:monday.getUTCDate()}), days});
  }
  return weeks;
}

/** Short weekday names in the order of the grid: «Пн Вт …» / «Mon Tue …». */
export function weekdayNames(weekStart = 1, width = 'short') {
  const format = new Intl.DateTimeFormat(locale(), {weekday:width, timeZone:'UTC'});
  // 2023-01-01 was a Sunday.
  return Array.from({length:7}, (_, i) => capitalize(format.format(new Date(utc(2023, 1, 1 + (i + weekStart) % 7)))));
}
/** «Декабрь 2026» / «December 2026». */
export function monthTitle({year, month}) {
  return capitalize(new Intl.DateTimeFormat(locale(), {month:'long', timeZone:'UTC'}).format(new Date(utc(year, month, 1)))) + ' ' + year;
}
/** Short month for the tear-off page: «ДЕК» / «DEC». */
export function monthShort({year, month}) {
  return new Intl.DateTimeFormat(locale(), {month:'short', timeZone:'UTC'}).format(new Date(utc(year, month, 1))).replace('.', '').slice(0, 3).toLocaleUpperCase(locale());
}
/** «Пятница» / «Friday». */
export const weekdayLong = date => capitalize(new Intl.DateTimeFormat(locale(), {weekday:'long', timeZone:'UTC'}).format(new Date(utc(date.year, date.month, date.day))));
/** «4 декабря 2026» / «4 December 2026». */
export function fullDate(date) {
  return new Intl.DateTimeFormat(locale(), {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'}).format(new Date(utc(date.year, date.month, date.day))).replace(/\s?г\.$/, '');
}
/** Device time: «09:05» or «09:05:07». */
export const clockText = (now, seconds = false) => two(now.getHours()) + ':' + two(now.getMinutes()) + (seconds ? ':' + two(now.getSeconds()) : '');
/** «Неделя 49 · день 338 из 365» */
export function weekLine(date) {
  return t('Неделя {week} · день {day} из {total}', {week:isoWeek(date), day:dayOfYear(date), total:daysInYear(date.year)});
}
/** «Прошло 92% года» */
export const progressLine = share => t('Прошло {n}% года', {n:Math.floor(share * 100)});
