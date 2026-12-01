// Pure helpers for the Hebrew calendar widget: dates, holidays and the weekly Torah portion.
// Everything is computed locally with the classic arithmetic of the fixed calendar (molad + dehiyyot),
// nothing is requested from the network. No DOM here.
// Days are counted as fixed day numbers ("R.D."): 1 = 1 January of year 1 (proleptic Gregorian), Sunday = 0 mod 7.
// Data format v1: {israel:boolean} — read the portions as in Israel or as in the diaspora.

const EPOCH = -1373427; // R.D. of 1 Tishrei AM 1
const UNIX_RD = 719163; // R.D. of 1970-01-01
export const SHABBAT = 6;

export const isHebrewCalendar = data => !!data && typeof data === 'object' && typeof data.israel === 'boolean';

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
  throw new Error('Неизвестный месяц: ' + month);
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
  throw new Error('Дата вне календаря');
}

// ---- Names -------------------------------------------------------------------------------------
export const MONTHS = {
  tishrei:{ru:'Тишрей', of:'тишрея', he:'תשרי'}, cheshvan:{ru:'Хешван', of:'хешвана', he:'חשון'},
  kislev:{ru:'Кислев', of:'кислева', he:'כסלו'}, tevet:{ru:'Тевет', of:'тевета', he:'טבת'},
  shevat:{ru:'Шват', of:'швата', he:'שבט'}, adar:{ru:'Адар', of:'адара', he:'אדר'},
  adar1:{ru:'Адар I', of:'адара I', he:'אדר א׳'}, adar2:{ru:'Адар II', of:'адара II', he:'אדר ב׳'},
  nisan:{ru:'Нисан', of:'нисана', he:'ניסן'}, iyar:{ru:'Ияр', of:'ияра', he:'אייר'},
  sivan:{ru:'Сиван', of:'сивана', he:'סיון'}, tammuz:{ru:'Тамуз', of:'тамуза', he:'תמוז'},
  av:{ru:'Ав', of:'ава', he:'אב'}, elul:{ru:'Элул', of:'элула', he:'אלול'},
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

export const dateText = ({year, month, day}) => `${day} ${MONTHS[month].of} ${year}`;
export const hebrewDateText = ({year, month, day}) => `${gematria(day)} ${MONTHS[month].he} ${gematria(year)}`;
export const monthTitle = ({year, month}) => `${MONTHS[month].ru} ${year}`;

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
  add('tishrei', 1, 'Рош ха-Шана', 'yomtov');add('tishrei', 2, 'Рош ха-Шана', 'yomtov');
  fast('tishrei', 3, 'Пост Гедальи');
  add('tishrei', 10, 'Йом Кипур', 'yomtov');
  add('tishrei', 15, 'Суккот', 'yomtov');
  if (!israel) add('tishrei', 16, 'Суккот', 'yomtov');
  for (let day = israel ? 16 : 17; day <= 20; day++) add('tishrei', day, 'Холь ха-моэд Суккот');
  add('tishrei', 21, 'Ошана Раба');
  if (israel) add('tishrei', 22, 'Шмини Ацерет и Симхат Тора', 'yomtov');
  else { add('tishrei', 22, 'Шмини Ацерет', 'yomtov');add('tishrei', 23, 'Симхат Тора', 'yomtov'); }
  for (let day = 1; day <= 8; day++) list.push({rd:fromHebrew(year, 'kislev', 25) + day - 1, name:`Ханука: ${day}-я свеча`, kind:'holiday'});
  fast('tevet', 10, 'Пост 10 тевета');
  add('shevat', 15, 'Ту би-Шват', 'minor');
  if (isLeapYear(year)) add('adar1', 14, 'Пурим Катан', 'minor');
  { // the Fast of Esther moves back to Thursday, not forward
    let rd = fromHebrew(year, 'adar', 13);
    if (weekday(rd) === SHABBAT) rd -= 2;
    list.push({rd, name:'Пост Эстер', kind:'fast'});
  }
  add('adar', 14, 'Пурим');add('adar', 15, 'Шушан Пурим', 'minor');
  add('nisan', 15, 'Песах', 'yomtov');
  if (!israel) add('nisan', 16, 'Песах', 'yomtov');
  for (let day = israel ? 16 : 17; day <= 20; day++) add('nisan', day, 'Холь ха-моэд Песах');
  add('nisan', 21, 'Песах: седьмой день', 'yomtov');
  if (!israel) add('nisan', 22, 'Песах: восьмой день', 'yomtov');
  add('iyar', 18, 'Лаг ба-Омер', 'minor');
  add('sivan', 6, 'Шавуот', 'yomtov');
  if (!israel) add('sivan', 7, 'Шавуот', 'yomtov');
  fast('tammuz', 17, 'Пост 17 тамуза');
  fast('av', 9, 'Тиша бе-Ав');
  add('av', 15, 'Ту бе-Ав', 'minor');
  add('elul', 29, 'Канун Рош ха-Шана', 'minor');
  // Rosh Chodesh: the 30th of a full month and the 1st of the next (not for Tishrei).
  const months = monthsOf(year);
  let rd = newYear(year);
  months.forEach((item, index) => {
    if (index) {
      const name = 'Рош Ходеш ' + MONTHS[item.month].ru;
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
  ['Берешит', 'בראשית'], ['Ноах', 'נח'], ['Лех-Леха', 'לך לך'], ['Вайера', 'וירא'], ['Хаей Сара', 'חיי שרה'],
  ['Толдот', 'תולדות'], ['Вайеце', 'ויצא'], ['Вайишлах', 'וישלח'], ['Вайешев', 'וישב'], ['Микец', 'מקץ'],
  ['Вайигаш', 'ויגש'], ['Вайехи', 'ויחי'], ['Шмот', 'שמות'], ['Ваэра', 'וארא'], ['Бо', 'בא'],
  ['Бешалах', 'בשלח'], ['Итро', 'יתרו'], ['Мишпатим', 'משפטים'], ['Трума', 'תרומה'], ['Тецаве', 'תצוה'],
  ['Ки Тиса', 'כי תשא'], ['Вайакгель', 'ויקהל'], ['Пкудей', 'פקודי'], ['Вайикра', 'ויקרא'], ['Цав', 'צו'],
  ['Шмини', 'שמיני'], ['Тазриа', 'תזריע'], ['Мецора', 'מצורע'], ['Ахарей Мот', 'אחרי מות'], ['Кдошим', 'קדושים'],
  ['Эмор', 'אמור'], ['Бегар', 'בהר'], ['Бехукотай', 'בחוקתי'], ['Бемидбар', 'במדבר'], ['Насо', 'נשא'],
  ['Беаалотха', 'בהעלתך'], ['Шлах', 'שלח'], ['Корах', 'קרח'], ['Хукат', 'חקת'], ['Балак', 'בלק'],
  ['Пинхас', 'פינחס'], ['Матот', 'מטות'], ['Масэй', 'מסעי'], ['Дварим', 'דברים'], ['Ваэтханан', 'ואתחנן'],
  ['Экев', 'עקב'], ['Реэ', 'ראה'], ['Шофтим', 'שופטים'], ['Ки Теце', 'כי תצא'], ['Ки Таво', 'כי תבוא'],
  ['Ницавим', 'נצבים'], ['Вайелех', 'וילך'], ['Аазину', 'האזינו'],
];
const VAYAKHEL = 21, TAZRIA = 26, ACHAREI = 28, BEHAR = 31, CHUKAT = 38, MATOT = 41, NITZAVIM = 50;

/** Gives `parts` (lists of portion numbers) to `slots` (fixed days), joining pairs from `pairs` in that order. */
function fill(out, first, last, slots, pairs) {
  const join = new Set(pairs.slice(0, last - first + 1 - slots.length));
  if (slots.length > last - first + 1 || join.size < last - first + 1 - slots.length) throw new Error(`Не удалось разложить главы ${first}–${last}`);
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
    const name = holidaysOn(shabbat, israel).find(item => item.kind === 'yomtov' || item.name.startsWith('Холь'))?.name ?? 'Праздник';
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
