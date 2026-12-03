// Pure helpers for the clock widget: time zones, labels and formatting. No DOM here.
// Data format v1: {seconds:boolean, zones:[{tz,label}]}. The big clock is always the device's own time.
import {t,tk,locale,capitalize} from '../core/i18n.js';
export const MAX_ZONES = 6;

/** Cities offered when adding a clock. Any other valid IANA zone ("Asia/Almaty") is accepted too. */
export const CITIES = [
  ['Europe/Kaliningrad',tk('Калининград')],['Europe/Moscow',tk('Москва')],['Europe/Samara',tk('Самара')],['Asia/Yekaterinburg',tk('Екатеринбург')],
  ['Asia/Omsk',tk('Омск')],['Asia/Novosibirsk',tk('Новосибирск')],['Asia/Krasnoyarsk',tk('Красноярск')],['Asia/Irkutsk',tk('Иркутск')],
  ['Asia/Yakutsk',tk('Якутск')],['Asia/Vladivostok',tk('Владивосток')],['Asia/Kamchatka',tk('Петропавловск-Камчатский')],
  ['Europe/Minsk',tk('Минск')],['Europe/Kyiv',tk('Киев')],['Asia/Almaty',tk('Алматы')],['Asia/Tashkent',tk('Ташкент')],['Asia/Tbilisi',tk('Тбилиси')],
  ['Asia/Yerevan',tk('Ереван')],['Asia/Baku',tk('Баку')],['Europe/Istanbul',tk('Стамбул')],['Asia/Nicosia',tk('Никосия')],['Europe/Athens',tk('Афины')],
  ['Europe/Helsinki',tk('Хельсинки')],['Europe/Warsaw',tk('Варшава')],['Europe/Berlin',tk('Берлин')],['Europe/Prague',tk('Прага')],['Europe/Vienna',tk('Вена')],
  ['Europe/Rome',tk('Рим')],['Europe/Paris',tk('Париж')],['Europe/Amsterdam',tk('Амстердам')],['Europe/Madrid',tk('Мадрид')],['Europe/Belgrade',tk('Белград')],
  ['Europe/Lisbon',tk('Лиссабон')],['Europe/London',tk('Лондон')],['Asia/Jerusalem',tk('Тель-Авив')],['Asia/Dubai',tk('Дубай')],['Asia/Kolkata',tk('Дели')],
  ['Asia/Bangkok',tk('Бангкок')],['Asia/Singapore',tk('Сингапур')],['Asia/Hong_Kong',tk('Гонконг')],['Asia/Shanghai',tk('Пекин')],['Asia/Seoul',tk('Сеул')],
  ['Asia/Tokyo',tk('Токио')],['Australia/Sydney',tk('Сидней')],['Pacific/Auckland',tk('Окленд')],['America/Sao_Paulo',tk('Сан-Паулу')],
  ['America/Argentina/Buenos_Aires',tk('Буэнос-Айрес')],['America/New_York',tk('Нью-Йорк')],['America/Toronto',tk('Торонто')],['America/Chicago',tk('Чикаго')],
  ['America/Mexico_City',tk('Мехико')],['America/Denver',tk('Денвер')],['America/Los_Angeles',tk('Лос-Анджелес')],['America/Vancouver',tk('Ванкувер')],
  ['Pacific/Honolulu',tk('Гонолулу')],['UTC','UTC'],
];

export function isTimeZone(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat('en', {timeZone:tz}); return true; } catch { return false; }
}
export const isZone = zone => !!zone && typeof zone === 'object' && isTimeZone(zone.tz) && typeof zone.label === 'string' && zone.label.length >= 1 && zone.label.length <= 40;
export const isClock = data => !!data && typeof data.seconds === 'boolean' && Array.isArray(data.zones) && data.zones.length <= MAX_ZONES && data.zones.every(isZone);

const clean = text => String(text ?? '').trim().toLowerCase().replaceAll('ё', 'е');
/** Label of a zone: the city from the list, otherwise the last part of the IANA name. */
export function zoneLabel(tz) {
  const city = CITIES.find(([zone]) => zone === tz)?.[1];
  return city ? t(city) : tz.split('/').pop().replaceAll('_', ' ');
}
/** The name of a saved city in the current language; a name the owner typed stays as it is. */
export function cityName(zone) {
  return CITIES.some(([tz, label]) => tz === zone.tz && label === zone.label) ? t(zone.label) : zone.label;
}
/** Turns what the owner typed ("Токио", "токи", "Asia/Tokyo") into {tz,label}, or null. */
export function findZone(query) {
  const text = clean(query);
  if (!text) return null;
  const names = ([, label]) => [clean(label), clean(t(label))];
  const city = CITIES.find(item => names(item).includes(text)) ?? CITIES.find(item => names(item).some(name => name.startsWith(text)))
    ?? CITIES.find(([tz]) => clean(tz) === text);
  if (city) return {tz:city[0], label:city[1]};
  const typed = String(query).trim();
  return typed.includes('/') && isTimeZone(typed) ? {tz:typed, label:zoneLabel(typed)} : null;
}
export function addZone(data, zone) {
  if (!isZone(zone)) throw new Error(t('Не нашли такой город. Выберите его из списка.'));
  if (data.zones.some(item => item.tz === zone.tz)) throw new Error(t('Этот город уже есть на карточке.'));
  if (data.zones.length >= MAX_ZONES) throw new Error(t('На карточке помещается до {n} городов.', {n: MAX_ZONES}));
  return {...data, zones:[...data.zones, {tz:zone.tz, label:zone.label}]};
}
export const removeZone = (data, tz) => ({...data, zones:data.zones.filter(zone => zone.tz !== tz)});

function parts(date, tz) {
  const format = new Intl.DateTimeFormat('en-GB', {timeZone:tz, hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit'});
  return Object.fromEntries(format.formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
}
/** Wall-clock time in a zone ("09:05" or "09:05:07"). Without tz: the device's own time. */
export function timeText(date, tz, seconds = false) {
  const p = parts(date, tz);
  const two = value => String(value).padStart(2, '0');
  return two(p.hour) + ':' + two(p.minute) + (seconds ? ':' + two(p.second) : '');
}
export function dateText(date, tz) {
  return capitalize(new Intl.DateTimeFormat(locale(), {timeZone:tz, weekday:'long', day:'numeric', month:'long'}).format(date));
}
/** Minutes a zone is ahead of UTC at this moment. */
export function offsetMinutes(date, tz) {
  const p = parts(date, tz);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}
/** How a zone differs from the device's time: "+2 ч", "−5:30", "то же время", with "завтра"/"вчера" when the date differs. */
export function differenceText(date, tz, localTz) {
  const diff = offsetMinutes(date, tz) - offsetMinutes(date, localTz);
  const a = parts(date, tz), b = parts(date, localTz);
  const days = Math.round((Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day)) / 86400000);
  const day = days > 0 ? t('завтра') : days < 0 ? t('вчера') : '';
  if (!diff) return t('то же время');
  const abs = Math.abs(diff), hours = Math.floor(abs / 60), minutes = abs % 60;
  const amount = (diff > 0 ? '+' : '−') + (minutes ? `${hours}:${String(minutes).padStart(2, '0')}` : t('{n} ч', {n: hours}));
  return day ? `${amount}, ${day}` : amount;
}
