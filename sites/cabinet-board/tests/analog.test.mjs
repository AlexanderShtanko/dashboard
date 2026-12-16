import test from 'node:test';
import assert from 'node:assert/strict';
import {isAnalog, handAngles, wallTime, dialNumbers, untilNextSecond} from '../dist/widgets/analog-data.js';
import {registry} from '../dist/widgets/index.js';

test('analog: data is checked', () => {
  assert.ok(isAnalog(registry.get('analog').createData()));
  assert.ok(isAnalog({seconds:false, numbers:'roman', zone:{tz:'Asia/Tokyo', label:'Токио'}}));
  assert.ok(!isAnalog({seconds:true, numbers:'hex', zone:null}));
  assert.ok(!isAnalog({seconds:true, numbers:'none', zone:{tz:'Mars/Olympus', label:'x'}}));
  assert.ok(!isAnalog({seconds:'yes', numbers:'none', zone:null}));
});
test('analog: hands point at the time of the zone', () => {
  const moment = new Date('2026-01-15T03:30:15Z');
  assert.deepEqual(wallTime(moment, 'UTC'), {h:3, m:30, s:15, ms:0});
  const utc = handAngles(moment, 'UTC');
  assert.equal(utc.minute, 30 * 6 + 1.5);
  assert.equal(utc.second, 90);
  assert.ok(Math.abs(utc.hour - (3.5 + 15 / 3600) * 30) < 1e-9);
  // Tokyo is UTC+9: 12:30 → the hour hand is just past 12 (0°), not at 360°.
  assert.ok(handAngles(moment, 'Asia/Tokyo').hour < 16);
  // Kolkata is UTC+5:30: 09:00:15.
  assert.equal(wallTime(moment, 'Asia/Kolkata').h, 9);
  assert.equal(wallTime(moment, 'Asia/Kolkata').m, 0);
});
test('analog: dial numbers and second alignment', () => {
  assert.deepEqual(dialNumbers('none'), []);
  assert.deepEqual(dialNumbers('quarters').map(n => n.text), ['12', '3', '6', '9']);
  assert.equal(dialNumbers('arabic').length, 12);
  assert.equal(dialNumbers('roman')[4].text, 'IV');
  assert.equal(untilNextSecond(new Date('2026-01-15T03:30:15.250Z')), 750);
});
