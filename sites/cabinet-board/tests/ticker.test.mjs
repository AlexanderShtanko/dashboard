import test from 'node:test';
import assert from 'node:assert/strict';
import {validateTicker, lapSeconds, SPEEDS} from '../dist/widgets/ticker-data.js';

test('ticker data: feeds like the RSS card plus a known speed', () => {
  assert.ok(validateTicker({feeds:[]}));
  assert.ok(validateTicker({feeds:[{url:'https://example.com/rss', title:'Example'}], speed:'fast'}));
  assert.ok(!validateTicker({feeds:[], speed:'warp'}));
  assert.ok(!validateTicker({feeds:[{url:'javascript:alert(1)', title:''}]}));
  assert.ok(!validateTicker(null));
});

test('ticker lap: half the track at the chosen speed, never under 8 s', () => {
  assert.equal(lapSeconds(2 * SPEEDS.normal * 30, 'normal'), 30);
  assert.equal(lapSeconds(2 * SPEEDS.slow * 30, 'slow'), 30);
  assert.ok(lapSeconds(6000, 'fast') < lapSeconds(6000, 'slow'));
  assert.equal(lapSeconds(100, 'normal'), 8);
  assert.equal(lapSeconds(0), 8);
  assert.equal(lapSeconds(2400, 'unknown'), lapSeconds(2400, 'normal'));
});

test('ticker data: source name on the line is an optional boolean', () => {
  assert.ok(validateTicker({feeds:[], source:true}));
  assert.ok(validateTicker({feeds:[], source:false}));
  assert.ok(!validateTicker({feeds:[], source:'yes'}));
});
