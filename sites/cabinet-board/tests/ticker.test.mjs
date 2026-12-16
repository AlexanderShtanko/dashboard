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

import {parseFeed, feedFromJson} from '../dist/widgets/rss-data.js';
test('feed items carry a picture when the feed has one', () => {
  const rss = `<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>T</title>
    <item><title>A</title><link>https://n.test/a</link><media:thumbnail url="https://img.test/a.jpg" width="240"/></item>
    <item><title>B</title><link>https://n.test/b</link><enclosure url="https://n.test/b.mp3" type="audio/mpeg"/><enclosure url="/b.png" type="image/png"/></item>
    <item><title>C</title><link>https://n.test/c</link><description><![CDATA[<p><img src="https://img.test/c.webp"> text</p>]]></description></item>
    <item><title>D</title><link>https://n.test/d</link><description>&lt;img src="javascript:alert(1)"&gt; plain</description></item>
  </channel></rss>`;
  const byTitle = Object.fromEntries(parseFeed(rss, 'https://n.test/rss').items.map(item => [item.title, item.image]));
  assert.equal(byTitle.A, 'https://img.test/a.jpg');
  assert.equal(byTitle.B, 'https://n.test/b.png');
  assert.equal(byTitle.C, 'https://img.test/c.webp');
  assert.equal(byTitle.D, undefined);
  const json = feedFromJson({status:'ok', feed:{title:'J'}, items:[{title:'X', link:'https://n.test/x', thumbnail:'https://img.test/x.jpg'}]}, 'https://n.test/');
  assert.equal(json.items[0].image, 'https://img.test/x.jpg');
});

import {remember, forget, recentFor, readHistory, saveHistory, HISTORY_KEY, MAX_HISTORY} from '../dist/widgets/search-data.js';
test('recent searches: newest first, no repeats, capped, stored only as a plain list', () => {
  let list = [];
  for (const q of ['погода', 'курс евро', '  Погода  ', 'новости']) list = remember(list, q);
  assert.deepEqual(list, ['новости', 'Погода', 'курс евро']);
  for (let i = 0; i < 20; i++) list = remember(list, 'q' + i);
  assert.equal(list.length, MAX_HISTORY);
  assert.deepEqual(forget(['a', 'B'], 'b'), ['a']);
  assert.deepEqual(recentFor(['курс евро', 'курс доллара', 'погода'], 'кур', 3), ['курс евро', 'курс доллара']);
  assert.deepEqual(recentFor(['погода'], 'погода'), []);
  const store = new Map(), storage = {getItem:k => store.get(k) ?? null, setItem:(k, v) => store.set(k, v), removeItem:k => store.delete(k)};
  saveHistory(['a', 'b'], storage);assert.deepEqual(readHistory(storage), ['a', 'b']);
  saveHistory([], storage);assert.equal(store.has(HISTORY_KEY), false);
  store.set(HISTORY_KEY, '{broken');assert.deepEqual(readHistory(storage), []);
});
