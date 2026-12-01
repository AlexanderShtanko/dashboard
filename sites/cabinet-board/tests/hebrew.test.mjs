import test from 'node:test';
import assert from 'node:assert/strict';
import {rdFromIso, isoFromRd, dateFromRd, toHebrew, fromHebrew, isLeapYear, yearLength, monthsOf, gematria, hebrewDateText, dateText,
  parashaFor, holidaysOf, holidaysOn, shiftMonth, monthDays, isHebrewCalendar} from '../dist/widgets/hebrew-data.js';

const portion = (iso, israel = false) => {const reading = parashaFor(rdFromIso(iso), israel);return reading.festival ?? reading.name;};

test('hebrew: dates match the browser\'s own Hebrew calendar (Intl) for 60 years', () => {
  const format = new Intl.DateTimeFormat('en-u-ca-hebrew', {timeZone:'UTC', year:'numeric', day:'numeric'});
  for (let rd = rdFromIso('1990-01-01'); rd < rdFromIso('2050-01-01'); rd += 3) {
    const parts = Object.fromEntries(format.formatToParts(dateFromRd(rd)).map(part => [part.type, part.value]));
    const date = toHebrew(rd);
    assert.equal(date.day, Number(parts.day), isoFromRd(rd));
    assert.equal(date.year, Number(parts.year), isoFromRd(rd));
    assert.equal(fromHebrew(date.year, date.month, date.day), rd);
  }
});
test('hebrew: known dates, years and month lengths', () => {
  assert.deepEqual(toHebrew(rdFromIso('2026-12-01')), {year:5787, month:'kislev', day:21, index:2});
  assert.equal(isoFromRd(fromHebrew(5787, 'tishrei', 1)), '2026-09-12');
  assert.equal(isoFromRd(fromHebrew(5784, 'nisan', 15)), '2024-04-23');
  assert.equal(isLeapYear(5787), true);assert.equal(isLeapYear(5786), false);
  assert.equal(yearLength(5787), 385);assert.equal(yearLength(5786), 354);
  assert.deepEqual(monthsOf(5787).map(item => item.month).slice(4, 8), ['shevat', 'adar1', 'adar2', 'nisan']);
  assert.equal(toHebrew(rdFromIso('2027-03-23')).month, 'adar2'); // Purim in a leap year
});
test('hebrew: numerals and text', () => {
  assert.equal(gematria(1), 'א׳');assert.equal(gematria(15), 'ט״ו');assert.equal(gematria(16), 'ט״ז');
  assert.equal(gematria(5787), 'תשפ״ז');assert.equal(gematria(30), 'ל׳');
  const date = toHebrew(rdFromIso('2026-12-01'));
  assert.equal(dateText(date), '21 кислева 5787');
  assert.equal(hebrewDateText(date), 'כ״א כסלו תשפ״ז');
});
test('hebrew: weekly portions, including joined ones and festival Shabbats', () => {
  assert.equal(portion('2026-12-01'), 'Вайешев'); // the coming Shabbat
  assert.equal(portion('2026-12-05'), 'Вайешев');
  assert.equal(portion('2026-10-10'), 'Берешит');
  assert.equal(portion('2017-03-25'), 'Вайакгель — Пкудей');assert.equal(portion('2025-03-29'), 'Пкудей');
  assert.equal(portion('2025-05-03'), 'Тазриа — Мецора');
  assert.equal(portion('2025-04-19'), 'Песах');assert.equal(portion('2026-04-04'), 'Холь ха-моэд Песах');
  assert.equal(portion('2025-07-26'), 'Матот — Масэй');
  assert.equal(portion('2025-09-20'), 'Ницавим');
  assert.equal(portion('2026-09-05'), 'Ницавим — Вайелех');
  assert.equal(portion('2026-09-12'), 'Рош ха-Шана');
  assert.equal(portion('2026-09-19'), 'Аазину');
  assert.equal(portion('2024-04-20'), 'Мецора'); // leap year: Metzora before Pesach
  assert.equal(portion('2016-07-02'), 'Шлах');
});
test('hebrew: Israel and the diaspora read differently after an extra festival day', () => {
  // 2019: the 8th day of Pesach fell on Shabbat, so Israel moved a week ahead until Matot/Masei.
  assert.equal(portion('2019-04-27'), 'Песах');
  assert.equal(portion('2019-04-27', true), 'Ахарей Мот');
  assert.equal(portion('2019-05-04'), 'Ахарей Мот');assert.equal(portion('2019-05-04', true), 'Кдошим');
  assert.equal(portion('2019-08-03'), 'Матот — Масэй');assert.equal(portion('2019-08-03', true), 'Масэй');
  // 2026: the 2nd day of Shavuot fell on Shabbat; the diaspora reads Chukat and Balak together.
  assert.equal(portion('2026-06-27'), 'Хукат — Балак');assert.equal(portion('2026-06-27', true), 'Балак');
});
test('hebrew: holidays and fasts', () => {
  const names = iso => holidaysOn(rdFromIso(iso)).map(item => item.name);
  assert.deepEqual(names('2026-12-05'), ['Ханука: 1-я свеча']);
  assert.ok(names('2026-12-10').includes('Рош Ходеш Тевет'));
  assert.deepEqual(names('2027-03-23'), ['Пурим']);
  assert.deepEqual(names('2026-09-21'), ['Йом Кипур']);
  assert.deepEqual(names('2025-08-03'), ['Тиша бе-Ав']); // 9 Av 5785 was Shabbat, the fast moved to Sunday
  assert.deepEqual(names('2024-03-21'), ['Пост Эстер']); // 13 Adar II 5784 was Shabbat: the fast moved back to Thursday
  assert.equal(holidaysOn(rdFromIso('2027-04-29'), true).length, 0);
  assert.ok(holidaysOf(5787).every((item, index, all) => !index || all[index - 1].rd <= item.rd));
});
test('hebrew: month navigation and validation', () => {
  assert.deepEqual(shiftMonth({year:5787, month:'kislev'}, 1), {year:5787, month:'tevet'});
  assert.deepEqual(shiftMonth({year:5787, month:'shevat'}, 1), {year:5787, month:'adar1'});
  assert.deepEqual(shiftMonth({year:5787, month:'elul'}, 1), {year:5788, month:'tishrei'});
  assert.deepEqual(shiftMonth({year:5788, month:'tishrei'}, -1), {year:5787, month:'elul'});
  assert.deepEqual(shiftMonth({year:5787, month:'nisan'}, -1), {year:5787, month:'adar2'});
  assert.equal(monthDays(5787, 'kislev').length, 30);
  assert.equal(isHebrewCalendar({israel:false}), true);assert.equal(isHebrewCalendar({}), false);
});
