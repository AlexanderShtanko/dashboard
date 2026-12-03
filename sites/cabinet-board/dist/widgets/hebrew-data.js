// Pure helpers for the Hebrew calendar widget: dates, holidays and the weekly Torah portion.
// Everything is computed locally with the classic arithmetic of the fixed calendar (molad + dehiyyot),
// nothing is requested from the network. No DOM here.
// Days are counted as fixed day numbers ("R.D."): 1 = 1 January of year 1 (proleptic Gregorian), Sunday = 0 mod 7.
// Data format v1: {israel:boolean, city?:string} — portions as read in Israel or in the diaspora; city (an IANA zone
// from PLACES) whose sunset starts the Hebrew day, when the owner picked one.
import {t,tk} from '../core/i18n.js';

const EPOCH = -1373427; // R.D. of 1 Tishrei AM 1
const UNIX_RD = 719163; // R.D. of 1970-01-01
export const SHABBAT = 6;

export const isHebrewCalendar = data => !!data && typeof data === 'object' && typeof data.israel === 'boolean'
  && (data.city === undefined || (typeof data.city === 'string' && data.city.length <= 64));

// ---- Gregorian <-> fixed day -------------------------------------------------------------------
export const rdFromDate = date => UNIX_RD + Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5);
export function rdFromIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const time = new Date(0);time.setUTCFullYear(y, m - 1, d);
  return UNIX_RD + Math.floor(time.getTime() / 864e5);
}
export const dateFromRd = rd => new Date((rd - UNIX_RD) * 864e5); // UTC midnight
export const isoFromRd = rd => dateFromRd(rd).toISOString().slice(0, 10);
export const weekday = rd => ((rd % 7) + 7) % 7;

// ---- Hebrew years ------------------------------------------------------------------------------
export const isLeapYear = year => (7 * year + 1) % 19 < 7;
const monthsElapsed = year => Math.floor((235 * year - 234) / 19);
function elapsedDays(year) {
  const months = monthsElapsed(year);
  const parts = 12084 + 13753 * months;
  const days = 29 * months + Math.floor(parts / 25920);
  return (3 * (days + 1)) % 7 < 3 ? days + 1 : days; // molad on Sun, Wed or Fri moves a day
}
function delay(year) {
  const before = elapsedDays(year - 1), now = elapsedDays(year), after = elapsedDays(year + 1);
  return after - now === 356 ? 2 : now - before === 382 ? 1 : 0;
}
const newYears = new Map();
/** Fixed day of 1 Tishrei of the given year. */
export function newYear(year) {
  if (!newYears.has(year)) newYears.set(year, EPOCH + elapsedDays(year) + delay(year));
  return newYears.get(year);
}
export const yearLength = year => newYear(year + 1) - newYear(year);

/** Months in the order they go inside a year (from Tishrei); Adar I / Adar II only in leap years. */
export function monthsOf(year) {
  const length = yearLength(year), leap = isLeapYear(year);
  const cheshvan = length % 10 === 5 ? 30 : 29, kislev = length % 10 === 3 ? 29 : 30;
  return [
    ['tishrei', 30], ['cheshvan', cheshvan], ['kislev', kislev], ['tevet', 29], ['shevat', 30],
    ...(leap ? [['adar1', 30], ['adar2', 29]] : [['adar', 29]]),
    ['nisan', 30], ['iyar', 29], ['sivan', 30], ['tammuz', 29], ['av', 30], ['elul', 29],
  ].map(([month, days]) => ({month, days}));
}
/** Normalises Adar for the year: plain "adar" means Adar II in a leap year, "adar1/2" mean Adar in a common one. */
function monthKey(year, month) {
  if (isLeapYear(year)) return month === 'adar' ? 'adar2' : month;
  return month === 'adar1' || month === 'adar2' ? 'adar' : month;
}
export function monthLength(year, month) {
  return monthsOf(year).find(item => item.month === monthKey(year, month))?.days ?? 0;
}

/** Fixed day of a Hebrew date. A day past the end of a short month rolls into the next month. */
export function fromHebrew(year, month, day) {
  const key = monthKey(year, month);
  let rd = newYear(year);
  for (const item of monthsOf(year)) {
    if (item.month === key) return rd + day - 1;
    rd += item.days;
  }
  throw new Error(t('Неизвестный месяц: {month}', {month}));
}
/** {year, month, day, index} of a fixed day; index is the month's position inside its year. */
export function toHebrew(rd) {
  let year = Math.floor((rd - EPOCH) / 365.2468) + 1;
  while (newYear(year) > rd) year--;
  while (newYear(year + 1) <= rd) year++;
  let start = newYear(year), index = 0;
  for (const item of monthsOf(year)) {
    if (rd < start + item.days) return {year, month:item.month, day:rd - start + 1, index};
    start += item.days;index++;
  }
  throw new Error(t('Дата вне календаря'));
}

// ---- Names -------------------------------------------------------------------------------------
export const MONTHS = {
  tishrei:{ru:tk('Тишрей'), of:tk('тишрея'), he:'תשרי'}, cheshvan:{ru:tk('Хешван'), of:tk('хешвана'), he:'חשון'},
  kislev:{ru:tk('Кислев'), of:tk('кислева'), he:'כסלו'}, tevet:{ru:tk('Тевет'), of:tk('тевета'), he:'טבת'},
  shevat:{ru:tk('Шват'), of:tk('швата'), he:'שבט'}, adar:{ru:tk('Адар'), of:tk('адара'), he:'אדר'},
  adar1:{ru:tk('Адар I'), of:tk('адара I'), he:'אדר א׳'}, adar2:{ru:tk('Адар II'), of:tk('адара II'), he:'אדר ב׳'},
  nisan:{ru:tk('Нисан'), of:tk('нисана'), he:'ניסן'}, iyar:{ru:tk('Ияр'), of:tk('ияра'), he:'אייר'},
  sivan:{ru:tk('Сиван'), of:tk('сивана'), he:'סיון'}, tammuz:{ru:tk('Тамуз'), of:tk('тамуза'), he:'תמוז'},
  av:{ru:tk('Ав'), of:tk('ава'), he:'אב'}, elul:{ru:tk('Элул'), of:tk('элула'), he:'אלול'},
};

/** Hebrew numerals: 5 → ה׳, 15 → ט״ו, 787 → תשפ״ז (thousands dropped, as in dates). */
export function gematria(number) {
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  let n = number % 1000, text = '';
  for (const [value, letter] of [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק']]) while (n >= value) { text += letter;n -= value; }
  if (n === 15) text += 'טו';
  else if (n === 16) text += 'טז';
  else text += tens[Math.floor(n / 10)] + ones[n % 10];
  return text.length === 1 ? text + '׳' : text.slice(0, -1) + '״' + text.slice(-1);
}

export const dateText = ({year, month, day}) => `${day} ${t(MONTHS[month].of)} ${year}`;
export const hebrewDateText = ({year, month, day}) => `${gematria(day)} ${MONTHS[month].he} ${gematria(year)}`;
export const monthTitle = ({year, month}) => `${t(MONTHS[month].ru)} ${year}`;

// ---- Holidays ----------------------------------------------------------------------------------
/** Holidays of a Hebrew year: [{rd, name, kind}], kind = 'yomtov' | 'holiday' | 'fast' | 'minor' | 'roshchodesh'. */
export function holidaysOf(year, israel = false) {
  const list = [];
  const add = (month, day, name, kind = 'holiday') => list.push({rd:fromHebrew(year, month, day), name, kind});
  const fast = (month, day, name) => {
    let rd = fromHebrew(year, month, day);
    if (weekday(rd) === SHABBAT) rd++; // a fast that falls on Shabbat moves to Sunday
    list.push({rd, name, kind:'fast'});
  };
  add('tishrei', 1, tk('Рош ха-Шана'), 'yomtov');add('tishrei', 2, tk('Рош ха-Шана'), 'yomtov');
  fast('tishrei', 3, tk('Пост Гедальи'));
  add('tishrei', 10, tk('Йом Кипур'), 'yomtov');
  add('tishrei', 15, tk('Суккот'), 'yomtov');
  if (!israel) add('tishrei', 16, tk('Суккот'), 'yomtov');
  for (let day = israel ? 16 : 17; day <= 20; day++) add('tishrei', day, tk('Холь ха-моэд Суккот'));
  add('tishrei', 21, tk('Ошана Раба'));
  if (israel) add('tishrei', 22, tk('Шмини Ацерет и Симхат Тора'), 'yomtov');
  else { add('tishrei', 22, tk('Шмини Ацерет'), 'yomtov');add('tishrei', 23, tk('Симхат Тора'), 'yomtov'); }
  for (let day = 1; day <= 8; day++) list.push({rd:fromHebrew(year, 'kislev', 25) + day - 1, name:`Ханука: ${day}-я свеча` /* hebrewName() translates it */, kind:'holiday'});
  fast('tevet', 10, tk('Пост 10 тевета'));
  add('shevat', 15, tk('Ту би-Шват'), 'minor');
  if (isLeapYear(year)) add('adar1', 14, tk('Пурим Катан'), 'minor');
  { // the Fast of Esther moves back to Thursday, not forward
    let rd = fromHebrew(year, 'adar', 13);
    if (weekday(rd) === SHABBAT) rd -= 2;
    list.push({rd, name:tk('Пост Эстер'), kind:'fast'});
  }
  add('adar', 14, tk('Пурим'));add('adar', 15, tk('Шушан Пурим'), 'minor');
  add('nisan', 15, tk('Песах'), 'yomtov');
  if (!israel) add('nisan', 16, tk('Песах'), 'yomtov');
  for (let day = israel ? 16 : 17; day <= 20; day++) add('nisan', day, tk('Холь ха-моэд Песах'));
  add('nisan', 21, tk('Песах: седьмой день'), 'yomtov');
  if (!israel) add('nisan', 22, tk('Песах: восьмой день'), 'yomtov');
  add('iyar', 18, tk('Лаг ба-Омер'), 'minor');
  add('sivan', 6, tk('Шавуот'), 'yomtov');
  if (!israel) add('sivan', 7, tk('Шавуот'), 'yomtov');
  fast('tammuz', 17, tk('Пост 17 тамуза'));
  fast('av', 9, tk('Тиша бе-Ав'));
  add('av', 15, tk('Ту бе-Ав'), 'minor');
  add('elul', 29, tk('Канун Рош ха-Шана'), 'minor');
  // Rosh Chodesh: the 30th of a full month and the 1st of the next (not for Tishrei).
  const months = monthsOf(year);
  let rd = newYear(year);
  months.forEach((item, index) => {
    if (index) {
      const name = 'Рош Ходеш ' + MONTHS[item.month].ru; // hebrewName() translates it
      if (months[index - 1].days === 30) list.push({rd:rd - 1, name, kind:'roshchodesh'});
      list.push({rd, name, kind:'roshchodesh'});
    }
    rd += item.days;
  });
  return list.sort((a, b) => a.rd - b.rd);
}

/** Holidays on one fixed day. */
export function holidaysOn(rd, israel = false) {
  const {year} = toHebrew(rd);
  return holidaysOf(year, israel).filter(item => item.rd === rd);
}

/** Shabbat (or any day) on which a festival replaces the weekly reading. */
function festival(rd, israel) {
  const {month, day} = toHebrew(rd);
  if (month === 'tishrei') return day <= 2 || day === 10 || (day >= 15 && day <= (israel ? 22 : 23));
  if (month === 'nisan') return day >= 15 && day <= (israel ? 21 : 22);
  if (month === 'sivan') return day === 6 || (!israel && day === 7);
  return false;
}

// ---- Weekly Torah portion ----------------------------------------------------------------------
export const PARASHOT = [
  [tk('Берешит'), 'בראשית'], [tk('Ноах'), 'נח'], [tk('Лех-Леха'), 'לך לך'], [tk('Вайера'), 'וירא'], [tk('Хаей Сара'), 'חיי שרה'],
  [tk('Толдот'), 'תולדות'], [tk('Вайеце'), 'ויצא'], [tk('Вайишлах'), 'וישלח'], [tk('Вайешев'), 'וישב'], [tk('Микец'), 'מקץ'],
  [tk('Вайигаш'), 'ויגש'], [tk('Вайехи'), 'ויחי'], [tk('Шмот'), 'שמות'], [tk('Ваэра'), 'וארא'], [tk('Бо'), 'בא'],
  [tk('Бешалах'), 'בשלח'], [tk('Итро'), 'יתרו'], [tk('Мишпатим'), 'משפטים'], [tk('Трума'), 'תרומה'], [tk('Тецаве'), 'תצוה'],
  [tk('Ки Тиса'), 'כי תשא'], [tk('Вайакгель'), 'ויקהל'], [tk('Пкудей'), 'פקודי'], [tk('Вайикра'), 'ויקרא'], [tk('Цав'), 'צו'],
  [tk('Шмини'), 'שמיני'], [tk('Тазриа'), 'תזריע'], [tk('Мецора'), 'מצורע'], [tk('Ахарей Мот'), 'אחרי מות'], [tk('Кдошим'), 'קדושים'],
  [tk('Эмор'), 'אמור'], [tk('Бегар'), 'בהר'], [tk('Бехукотай'), 'בחוקתי'], [tk('Бемидбар'), 'במדבר'], [tk('Насо'), 'נשא'],
  [tk('Беаалотха'), 'בהעלתך'], [tk('Шлах'), 'שלח'], [tk('Корах'), 'קרח'], [tk('Хукат'), 'חקת'], [tk('Балак'), 'בלק'],
  [tk('Пинхас'), 'פינחס'], [tk('Матот'), 'מטות'], [tk('Масэй'), 'מסעי'], [tk('Дварим'), 'דברים'], [tk('Ваэтханан'), 'ואתחנן'],
  [tk('Экев'), 'עקב'], [tk('Реэ'), 'ראה'], [tk('Шофтим'), 'שופטים'], [tk('Ки Теце'), 'כי תצא'], [tk('Ки Таво'), 'כי תבוא'],
  [tk('Ницавим'), 'נצבים'], [tk('Вайелех'), 'וילך'], [tk('Аазину'), 'האזינו'],
];
const VAYAKHEL = 21, TAZRIA = 26, ACHAREI = 28, BEHAR = 31, CHUKAT = 38, MATOT = 41, NITZAVIM = 50;

/** Gives `parts` (lists of portion numbers) to `slots` (fixed days), joining pairs from `pairs` in that order. */
function fill(out, first, last, slots, pairs) {
  const join = new Set(pairs.slice(0, last - first + 1 - slots.length));
  if (slots.length > last - first + 1 || join.size < last - first + 1 - slots.length) throw new Error(t('Не удалось разложить главы {first}–{last}', {first, last}));
  let index = first;
  for (const rd of slots) {
    const portion = join.has(index) ? [index, index + 1] : [index];
    out.set(rd, portion);index += portion.length;
  }
}

const cycles = new Map();
/**
 * The readings from Bereshit after Simchat Torah of `year` to Haazinu before Sukkot of the next year.
 * Pairs are joined so that the fixed points hold: Tzav before Pesach (Metzora or Acharei Mot in a leap year),
 * Vaetchanan right after Tisha b'Av, Nitzavim before Rosh Hashana. Checked against Hebcal for 1800–2400.
 * Returns a Map of fixed day → array of portion numbers.
 */
function cycle(year, israel) {
  const key = year + (israel ? 'i' : 'd');
  if (cycles.has(key)) return cycles.get(key);
  const leap = isLeapYear(year);
  const from = fromHebrew(year, 'tishrei', israel ? 22 : 23), to = fromHebrew(year + 1, 'tishrei', israel ? 22 : 23);
  const slots = [];
  for (let rd = from + 1; rd < to; rd++) if (weekday(rd) === SHABBAT && !festival(rd, israel)) slots.push(rd);
  const pesach = fromHebrew(year, 'nisan', 15);
  const nachamu = fromHebrew(year, 'av', 10) + ((SHABBAT - weekday(fromHebrew(year, 'av', 10)) + 7) % 7);
  const before = (limit, start = -Infinity) => slots.filter(rd => rd >= start && rd < limit);
  const out = new Map();
  // In a leap year Metzora is read before Pesach, or Acharei Mot when one Shabbat is left over.
  const toPesach = leap ? (before(pesach).length > 28 ? 28 : 27) : 24;
  fill(out, 0, toPesach, before(pesach), leap ? [VAYAKHEL, TAZRIA] : [VAYAKHEL]);
  const afterPesach = leap ? [ACHAREI, BEHAR] : [TAZRIA, ACHAREI, BEHAR];
  // Diaspora: when the second day of Shavuot is Shabbat, Chukat and Balak are read together.
  const shavuotShabbat = !israel && weekday(fromHebrew(year, 'sivan', 7)) === SHABBAT;
  fill(out, toPesach + 1, 44, before(nachamu + 1, pesach), shavuotShabbat ? [MATOT, CHUKAT, ...afterPesach] : [MATOT, ...afterPesach, CHUKAT]);
  fill(out, 45, 52, slots.filter(rd => rd > nachamu), [NITZAVIM]);
  cycles.set(key, out);
  if (cycles.size > 40) cycles.delete(cycles.keys().next().value);
  return out;
}

/**
 * What is read on the Shabbat of the week of `rd` (the same day if it is Shabbat):
 * {rd, portions:[numbers], name, he} for a weekly portion, or {rd, festival:name} when a festival replaces it.
 */
export function parashaFor(rd, israel = false) {
  const shabbat = rd + (SHABBAT - weekday(rd));
  if (festival(shabbat, israel)) {
    const name = holidaysOn(shabbat, israel).find(item => item.kind === 'yomtov' || item.name.startsWith('Холь'))?.name ?? tk('Праздник');
    return {rd:shabbat, festival:name.replace(/:.*$/, '')};
  }
  const {year} = toHebrew(shabbat);
  const portions = cycle(year, israel).get(shabbat) ?? cycle(year - 1, israel).get(shabbat);
  return {rd:shabbat, portions, name:portions.map(index => PARASHOT[index][0]).join(' — '), he:portions.map(index => PARASHOT[index][1]).join('־')};
}

/** Hebrew month grid: the days of the month (fixed day + Hebrew date) and its neighbours for navigation. */
export function monthDays(year, month) {
  const start = fromHebrew(year, month, 1), count = monthLength(year, month);
  return Array.from({length:count}, (_, index) => ({rd:start + index, day:index + 1}));
}
/** The month `offset` months away from {year, month}. */
export function shiftMonth({year, month}, offset) {
  let rd = fromHebrew(year, month, 1);
  for (let i = 0; i < Math.abs(offset); i++) {
    const current = toHebrew(rd);
    rd = offset > 0 ? rd + monthLength(current.year, current.month) : rd - toHebrew(rd - 1).day;
  }
  const next = toHebrew(rd);
  return {year:next.year, month:next.month};
}

// ---- Sunset ------------------------------------------------------------------------------------
// The Hebrew day starts at sunset. Coordinates of the clock widget's cities (by time zone) are enough
// to know when: the owner picks a city, by default the one of the device's time zone.
export const PLACES = {
  'Europe/Kaliningrad':[54.71, 20.51], 'Europe/Moscow':[55.76, 37.62], 'Europe/Samara':[53.2, 50.15], 'Asia/Yekaterinburg':[56.84, 60.6],
  'Asia/Omsk':[54.99, 73.37], 'Asia/Novosibirsk':[55.03, 82.92], 'Asia/Krasnoyarsk':[56.01, 92.85], 'Asia/Irkutsk':[52.29, 104.3],
  'Asia/Yakutsk':[62.03, 129.73], 'Asia/Vladivostok':[43.12, 131.89], 'Asia/Kamchatka':[53.02, 158.65],
  'Europe/Minsk':[53.9, 27.56], 'Europe/Kyiv':[50.45, 30.52], 'Asia/Almaty':[43.24, 76.89], 'Asia/Tashkent':[41.3, 69.24], 'Asia/Tbilisi':[41.72, 44.79],
  'Asia/Yerevan':[40.18, 44.51], 'Asia/Baku':[40.41, 49.87], 'Europe/Istanbul':[41.01, 28.98], 'Asia/Nicosia':[35.17, 33.36], 'Europe/Athens':[37.98, 23.73],
  'Europe/Helsinki':[60.17, 24.94], 'Europe/Warsaw':[52.23, 21.01], 'Europe/Berlin':[52.52, 13.4], 'Europe/Prague':[50.08, 14.44], 'Europe/Vienna':[48.21, 16.37],
  'Europe/Rome':[41.9, 12.5], 'Europe/Paris':[48.86, 2.35], 'Europe/Amsterdam':[52.37, 4.9], 'Europe/Madrid':[40.42, -3.7], 'Europe/Belgrade':[44.79, 20.45],
  'Europe/Lisbon':[38.72, -9.14], 'Europe/London':[51.51, -0.13], 'Asia/Jerusalem':[32.09, 34.78], 'Asia/Dubai':[25.2, 55.27], 'Asia/Kolkata':[28.61, 77.21],
  'Asia/Bangkok':[13.76, 100.5], 'Asia/Singapore':[1.35, 103.82], 'Asia/Hong_Kong':[22.32, 114.17], 'Asia/Shanghai':[39.9, 116.4], 'Asia/Seoul':[37.57, 126.98],
  'Asia/Tokyo':[35.68, 139.69], 'Australia/Sydney':[-33.87, 151.21], 'Pacific/Auckland':[-36.85, 174.76], 'America/Sao_Paulo':[-23.55, -46.63],
  'America/Argentina/Buenos_Aires':[-34.6, -58.38], 'America/New_York':[40.71, -74.01], 'America/Toronto':[43.65, -79.38], 'America/Chicago':[41.88, -87.63],
  'America/Mexico_City':[19.43, -99.13], 'America/Denver':[39.74, -104.99], 'America/Los_Angeles':[34.05, -118.24], 'America/Vancouver':[49.28, -123.12],
  'Pacific/Honolulu':[21.31, -157.86],
};
export const DEFAULT_PLACE = 'Asia/Jerusalem';
/** The city whose sunset is used: the chosen one, else the device's time zone if known, else Jerusalem. */
export function placeOf(data, deviceZone) {
  if (data && PLACES[data.city]) return data.city;
  return PLACES[deviceZone] ? deviceZone : DEFAULT_PLACE;
}

const rad = Math.PI / 180;
/** Moment (ms since 1970, UTC) of sunset on the civil day `rd` at [lat, lon]; null during polar day or night. */
export function sunset(rd, [lat, lon]) {
  const days = rd - 730120 - lon / 360; // days since J2000.0, at local noon
  const anomaly = (357.5291 + 0.98560028 * days) % 360;
  const centre = 1.9148 * Math.sin(anomaly * rad) + 0.02 * Math.sin(2 * anomaly * rad) + 0.0003 * Math.sin(3 * anomaly * rad);
  const longitude = (anomaly + centre + 282.9372) % 360;
  const transit = 2451545 + days + 0.0053 * Math.sin(anomaly * rad) - 0.0069 * Math.sin(2 * longitude * rad);
  const declination = Math.asin(Math.sin(longitude * rad) * Math.sin(23.4397 * rad));
  const cosHour = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(declination)) / (Math.cos(lat * rad) * Math.cos(declination));
  if (cosHour < -1 || cosHour > 1) return null;
  return Math.round((transit + Math.acos(cosHour) / rad / 360 - 2440587.5) * 864e5);
}

/**
 * The Hebrew-calendar day at `now`: the civil day, or the next one once the sun has set.
 * Returns {rd, civil, sunset} — `civil` is the local civil day, `sunset` today's sunset (ms) or null.
 */
export function hebrewDay(now, place) {
  const civil = rdFromDate(now);
  const time = sunset(civil, PLACES[place] ?? PLACES[DEFAULT_PLACE]);
  return {rd:time !== null && now.getTime() >= time ? civil + 1 : civil, civil, sunset:time};
}

/**
 * A holiday or portion name from this module in the interface language. The names above stay in Russian:
 * the rest of the code compares them (Холь ха-моэд, Рош Ходеш…), so they are translated only when shown.
 */
export function hebrewName(name) {
  const candle = /^Ханука: (\d+)-я свеча$/.exec(name);
  if (candle) return t('Ханука: {n}-я свеча', {n: candle[1]});
  const month = /^Рош Ходеш (.+)$/.exec(name);
  if (month) return t('Рош Ходеш {month}', {month: t(month[1])});
  const shabbat = /^Шаббат (.+)$/.exec(name);
  if (shabbat) return t('Шаббат {name}', {name: hebrewName(shabbat[1])});
  return name.split(' — ').map(part => t(part)).join(' — ');
}
