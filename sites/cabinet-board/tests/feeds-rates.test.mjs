import test from 'node:test';
import assert from 'node:assert/strict';
import {registry} from '../dist/widgets/index.js';
import {validateWorkspace} from '../dist/core/store.js';
import {TEMPLATES, buildTemplate} from '../dist/core/templates.js';
import {setLang, getLang, t} from '../dist/core/i18n.js';
import {validateCurrency, defaultCurrencies, dayBefore, changeOf, latestDate, convert, rateDigits, moveQuote} from '../dist/widgets/currency-data.js';
import {validateRss, feedAddress, parseFeed, findFeedLink, mergeFeeds, plainText, age, MAX_FEEDS} from '../dist/widgets/rss-data.js';
import {originOf} from '../dist/widgets/rss-api.js';

test('templates: every one builds a valid board in the chosen language', () => {
  const before = getLang();
  try {
    for (const lang of ['ru', 'en', 'he']) {
      setLang(lang);
      for (const template of TEMPLATES) {
        const board = buildTemplate(template.id, registry, lang);
        const valid = validateWorkspace(structuredClone(board), registry);
        assert.equal(valid.lang, lang);
        assert.equal(valid.nodes.length, board.nodes.length, template.id);
        assert.equal(new Set(board.nodes.map(node => node.id)).size, board.nodes.length);
      }
    }
    setLang('en');
    const home = buildTemplate('home', registry, 'en');
    assert.deepEqual(home.nodes.map(node => node.type), ['search', 'today', 'weather', 'tasks', 'currency', 'rss', 'note']);
    assert.equal(home.nodes.find(node => node.type === 'tasks').data.items[0].text, 'Buy groceries');
    assert.equal(home.nodes.find(node => node.type === 'currency').data.base, 'USD');
    assert.equal(buildTemplate('empty', registry).nodes.length, 0);
    assert.equal(buildTemplate('nope', registry).nodes.length, buildTemplate('start', registry).nodes.length);
  } finally { setLang(before); }
});

test('currency: data, defaults and arithmetic', () => {
  assert.ok(validateCurrency({base:'USD', quotes:['EUR', 'GBP']}));
  assert.ok(!validateCurrency({base:'USD', quotes:['USD']}));
  assert.ok(!validateCurrency({base:'USD', quotes:['EUR', 'EUR']}));
  assert.ok(!validateCurrency({base:'usd', quotes:[]}));
  assert.ok(!validateCurrency({base:'USD', quotes:Array.from({length:13}, (_, i) => 'A' + String.fromCharCode(65 + Math.floor(i / 26)) + String.fromCharCode(65 + i % 26))}));
  for (const lang of ['en', 'ru', 'fr', 'de', 'el', 'he', 'xx']) assert.ok(validateCurrency(defaultCurrencies(lang)), lang);
  assert.equal(defaultCurrencies('ru').base, 'RUB');
  assert.equal(dayBefore('2026-03-01'), '2026-02-28');
  assert.equal(dayBefore('2026-01-01'), '2025-12-31');
  assert.equal(changeOf(110, 100), 0.1);
  assert.equal(changeOf(110, undefined), null);
  assert.equal(latestDate({EUR:{date:'2026-12-11'}, GBP:{date:'2026-12-12'}}, ['EUR', 'GBP', 'JPY']), '2026-12-12');
  assert.equal(latestDate({}, ['EUR']), null);
  // Rates are in base units per unit of each currency: 1 EUR = 1.1 USD, 1 GBP = 1.3 USD.
  const rates = {EUR:{rate:1.1}, GBP:{rate:1.3}};
  assert.equal(convert(10, 'EUR', 'USD', 'USD', rates), 11);
  assert.ok(Math.abs(convert(13, 'GBP', 'EUR', 'USD', rates) - 13 * 1.3 / 1.1) < 1e-9);
  assert.equal(convert(1, 'JPY', 'USD', 'USD', rates), null);
  assert.equal(rateDigits(92.4), 2);
  assert.equal(rateDigits(1.08), 3);
  assert.equal(rateDigits(0.0067), 6);
  assert.deepEqual(moveQuote(['A', 'B', 'C'], 'C', -1), ['A', 'C', 'B']);
  assert.deepEqual(moveQuote(['A', 'B'], 'A', -1), ['A', 'B']);
});

const RSS = `<?xml version="1.0"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Example &amp; Co</title><link>https://example.com/</link><atom:link href="https://example.com/feed" rel="self"/>
<image><title>logo</title><link>https://example.com/img</link></image>
<item><title><![CDATA[Old <b>news</b>]]></title><link>https://example.com/1</link><pubDate>Mon, 07 Dec 2026 10:00:00 GMT</pubDate>
<description>&lt;p&gt;First &amp;amp; foremost&lt;/p&gt;</description></item>
<item><title>Fresh one</title><guid>https://example.com/2</guid><pubDate>Fri, 11 Dec 2026 09:30:00 +0000</pubDate></item>
<item><title>Relative</title><link>/3</link></item>
</channel></rss>`;
const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><title type="text">Atom blog</title><link rel="self" href="https://blog.test/atom.xml"/><link href="https://blog.test/"/>
<entry><title>Post A</title><link rel="alternate" href="https://blog.test/a"/><id>tag:a</id><updated>2026-12-10T08:00:00Z</updated><summary>Short</summary></entry>
<entry><title>Post B</title><link href="b.html"/><id>tag:b</id><published>2026-12-12T08:00:00Z</published><content type="html">&lt;p&gt;Body&lt;/p&gt;</content></entry></feed>`;

test('rss: reads RSS 2.0 and Atom, newest first', () => {
  const feed = parseFeed(RSS, 'https://example.com/feed');
  assert.equal(feed.title, 'Example & Co');
  assert.equal(feed.link, 'https://example.com/');
  assert.deepEqual(feed.items.map(item => item.title), ['Fresh one', 'Old news', 'Relative']);
  assert.equal(feed.items[0].link, 'https://example.com/2');
  assert.equal(feed.items[1].summary, 'First & foremost');
  assert.equal(feed.items[2].link, 'https://example.com/3');
  assert.equal(feed.items[2].date, null);
  const atom = parseFeed(ATOM, 'https://blog.test/atom.xml');
  assert.equal(atom.title, 'Atom blog');
  assert.equal(atom.link, 'https://blog.test/');
  assert.deepEqual(atom.items.map(item => [item.title, item.link, item.summary]), [['Post B', 'https://blog.test/b.html', 'Body'], ['Post A', 'https://blog.test/a', 'Short']]);
  assert.throws(() => parseFeed('<html><body>hi</body></html>', 'https://x.test/'), error => error.code === 'NOT_FEED');
  assert.equal(findFeedLink('<head><link rel="alternate" type="application/rss+xml" title="RSS" href="/rss.xml"></head>', 'https://site.test/blog/'), 'https://site.test/rss.xml');
  assert.equal(findFeedLink('<link rel="stylesheet" href="a.css">', 'https://site.test/'), null);
  assert.equal(plainText('a &#8212; b &#x41; &nbsp;c'), 'a — b A c');
  // javascript: links never get through.
  assert.equal(parseFeed('<rss><channel><item><title>x</title><link>javascript:alert(1)</link></item></channel></rss>', 'https://e.test/').items[0].link, null);
});

test('rss: board data, addresses, merging and age', () => {
  assert.ok(validateRss({feeds:[]}));
  assert.ok(validateRss({feeds:[{url:'https://example.com/feed', title:'Ex'}]}));
  assert.ok(!validateRss({feeds:[{url:'javascript:alert(1)', title:''}]}));
  assert.ok(!validateRss({feeds:[{url:'https://a.test/', title:''}, {url:'https://a.test/', title:''}]}));
  assert.ok(!validateRss({feeds:Array.from({length:MAX_FEEDS + 1}, (_, i) => ({url:`https://a${i}.test/`, title:''}))}));
  assert.equal(feedAddress('habr.com/ru/rss/articles/'), 'https://habr.com/ru/rss/articles/');
  assert.equal(feedAddress('http://example.com/feed'), 'http://example.com/feed');
  assert.equal(feedAddress('not an address'), null);
  assert.equal(feedAddress('localhost'), null);
  assert.equal(feedAddress('ftp://example.com/x'), null);
  assert.equal(originOf('https://www.example.com:8443/a/b?c'), 'https://www.example.com/*');
  const merged = mergeFeeds([{url:'u1', title:'One'}, {url:'u2', title:''}], {u1:{items:[{id:'a', title:'A', date:1}]}, u2:{items:[{id:'b', title:'B', date:2}]}});
  assert.deepEqual(merged.map(item => [item.title, item.source]), [['B', 'u2'], ['A', 'One']]);
  const format = (value, unit) => value + unit;
  const now = Date.UTC(2026, 11, 13, 12);
  assert.equal(age(now - 30e3, now, format), '0minute');
  assert.equal(age(now - 5 * 60e3, now, format), '-5minute');
  assert.equal(age(now - 3 * 3600e3, now, format), '-3hour');
  assert.equal(age(now - 50 * 3600e3, now, format), '-2day');
  assert.equal(age(null, now, format), '');
});

test('widgets: currency and rss are registered with valid empty data', () => {
  for (const type of ['currency', 'rss']) {
    const def = registry.get(type);
    assert.ok(def, type);
    assert.ok(def.validate(def.createData()), type);
    assert.ok(t(def.title));
  }
});
