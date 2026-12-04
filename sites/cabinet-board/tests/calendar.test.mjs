import test from 'node:test';
import assert from 'node:assert/strict';
import {isMonthCalendar, isToday, monthGrid, shiftMonth, isoWeek, dayOfYear, daysInYear, daysInMonth, yearProgress, weekdayNames, monthTitle, monthShort, fullDate, weekdayLong, clockText, weekLine, progressLine} from '../dist/widgets/calendar-data.js';
import {setLang,getLang} from '../dist/core/i18n.js';

test('calendar: data is validated', () => {
  assert.ok(isMonthCalendar({weekStart:1, weekNumbers:false}));
  assert.ok(isMonthCalendar({weekStart:0, weekNumbers:true}));
  assert.equal(isMonthCalendar({weekStart:2, weekNumbers:false}), false);
  assert.equal(isMonthCalendar({weekStart:1}), false);
  assert.ok(isToday({seconds:false, details:true}));
  assert.equal(isToday({seconds:false}), false);
});
test('calendar: months are shifted across years', () => {
  assert.deepEqual(shiftMonth({year:2026, month:12}, 1), {year:2027, month:1});
  assert.deepEqual(shiftMonth({year:2026, month:1}, -1), {year:2025, month:12});
  assert.deepEqual(shiftMonth({year:2026, month:5}, -17), {year:2024, month:12});
  assert.equal(daysInMonth(2024, 2), 29);assert.equal(daysInMonth(2026, 2), 28);assert.equal(daysInMonth(2026, 12), 31);
});
test('calendar: the month grid has six weeks and starts on the chosen day', () => {
  // December 2026 starts on a Tuesday.
  const monday = monthGrid({year:2026, month:12}, 1, '2026-12-04');
  assert.equal(monday.length, 6);assert.ok(monday.every(row => row.days.length === 7));
  assert.equal(monday[0].days[0].key, '2026-11-30');assert.equal(monday[0].days[0].inMonth, false);
  assert.equal(monday[0].days[1].key, '2026-12-01');assert.equal(monday[0].days[1].inMonth, true);
  assert.equal(monday[0].week, 49);
  const today = monday.flatMap(row => row.days).filter(day => day.today);
  assert.deepEqual(today.map(day => day.key), ['2026-12-04']);
  assert.equal(monday[0].days[5].weekend, true);assert.equal(monday[0].days[4].weekend, false);
  const sunday = monthGrid({year:2026, month:12}, 0);
  assert.equal(sunday[0].days[0].key, '2026-11-29');assert.equal(sunday[0].days[0].weekend, true);
  assert.equal(sunday[0].week, 49);
  // A month starting on the first column still gets its own first row (February 2027 starts on a Monday).
  assert.equal(monthGrid({year:2027, month:2}, 1)[0].days[0].key, '2027-02-01');
  assert.equal(monthGrid({year:2027, month:2}, 1)[5].days[6].key, '2027-03-14');
});
test('calendar: ISO weeks and days of the year', () => {
  assert.equal(isoWeek({year:2026, month:1, day:1}), 1);
  assert.equal(isoWeek({year:2027, month:1, day:1}), 53);
  assert.equal(isoWeek({year:2024, month:12, day:30}), 1);
  assert.equal(isoWeek({year:2026, month:12, day:4}), 49);
  assert.equal(dayOfYear({year:2026, month:12, day:4}), 338);
  assert.equal(dayOfYear({year:2024, month:12, day:31}), 366);
  assert.equal(daysInYear(2024), 366);assert.equal(daysInYear(2026), 365);
  assert.equal(yearProgress(new Date(2026, 0, 1)), 0);
  const middle = yearProgress(new Date(2026, 6, 2, 12));
  assert.ok(middle > .49 && middle < .51);
});
test('calendar: names and lines in both languages', () => {
  const before = getLang();
  try {
    setLang('ru');
    assert.deepEqual(weekdayNames(1), ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']);
    assert.equal(weekdayNames(0)[0], 'Вс');
    assert.equal(monthTitle({year:2026, month:12}), 'Декабрь 2026');
    assert.equal(monthShort({year:2026, month:12}), 'ДЕК');
    assert.equal(fullDate({year:2026, month:12, day:4}), '4 декабря 2026');
    assert.equal(weekdayLong({year:2026, month:12, day:4}), 'Пятница');
    assert.equal(weekLine({year:2026, month:12, day:4}), 'Неделя 49 · день 338 из 365');
    assert.equal(progressLine(.926), 'Прошло 92% года');
    setLang('en');
    assert.deepEqual(weekdayNames(1).slice(0, 2), ['Mon', 'Tue']);
    assert.equal(monthTitle({year:2026, month:12}), 'December 2026');
    assert.equal(monthShort({year:2026, month:9}), 'SEP');
    assert.equal(fullDate({year:2026, month:12, day:4}), '4 December 2026');
    assert.equal(weekLine({year:2026, month:12, day:4}), 'Week 49 · day 338 of 365');
  } finally { setLang(before); }
  assert.equal(clockText(new Date(2026, 0, 1, 9, 5, 7)), '09:05');
  assert.equal(clockText(new Date(2026, 0, 1, 9, 5, 7), true), '09:05:07');
});
