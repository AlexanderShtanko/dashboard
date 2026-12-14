import test from 'node:test';
import assert from 'node:assert/strict';
import {loadFeed, RELAYS} from '../dist/widgets/rss-api.js';
import {feedFromJson, usefulAnswer} from '../dist/widgets/rss-data.js';

const FEED = `<?xml version="1.0"?><rss version="2.0"><channel><title>Hacker News</title><link>https://news.ycombinator.com/</link>
<item><title>Hello</title><link>https://example.com/a</link><pubDate>Sun, 14 Dec 2026 06:00:00 +0000</pubDate></item></channel></rss>`;
const JSON_FEED = {status:'ok', feed:{title:'BBC News', link:'https://www.bbc.co.uk/news'},
  items:[{title:'<![CDATA[Older]]>', link:'https://www.bbc.com/news/1', guid:'g1', pubDate:'2026-12-14 06:00:00', description:'<p>Text &amp; more</p>'},
    {title:'Newer', link:'https://www.bbc.com/news/2', guid:'g2', pubDate:'2026-12-14 07:30:00', description:'Newer'}]};

const answer = (body, {status = 200, type = 'text/xml'} = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), {status, headers:{'content-type':type}});
/** Replaces fetch for one test: route(url) returns a Response, throws, or never settles (until aborted). */
function withFetch(route, run) {
  const original = globalThis.fetch, seen = [];
  const keepAlive = setInterval(() => {}, 50); // AbortSignal.timeout does not keep Node running by itself
  globalThis.fetch = (url, options = {}) => { seen.push(String(url)); return new Promise((resolve, reject) => {
    options.signal?.addEventListener('abort', () => reject(options.signal.reason));
    Promise.resolve().then(() => route(String(url))).then(value => value && resolve(value), reject);
  }); };
  return run(seen).finally(() => { globalThis.fetch = original;clearInterval(keepAlive); });
}
const isRelay = (url, name) => url.startsWith(RELAYS.find(relay => relay.name === name).url(''));

test('rss: a feed the site lets us read is read directly, without relays', () => withFetch(
  url => url === 'https://news.ycombinator.com/rss' ? answer(FEED) : Promise.reject(new TypeError('unexpected')),
  async seen => {
    const {url, feed} = await loadFeed('https://news.ycombinator.com/rss', {force:true});
    assert.equal(url, 'https://news.ycombinator.com/rss');
    assert.equal(feed.title, 'Hacker News');
    assert.equal(feed.items[0].title, 'Hello');
    assert.equal(seen.length, 1);
  }));

test('rss: when the browser refuses a cross-site read, relays are asked and an error page does not count', () => withFetch(
  url => {
    if (url === 'https://feeds.bbci.co.uk/news/rss.xml') throw new TypeError('Failed to fetch'); // CORS
    if (isRelay(url, 'allorigins')) return answer('<html><body>Oops, upstream error</body></html>', {type:'text/html'}); // "200" error page
    if (isRelay(url, 'codetabs')) return answer('Too many requests', {status:429});
    if (isRelay(url, 'rss2json')) return answer(JSON_FEED, {type:'application/json'});
  },
  async seen => {
    const {feed} = await loadFeed('https://feeds.bbci.co.uk/news/rss.xml', {force:true});
    assert.equal(feed.title, 'BBC News');
    assert.deepEqual(feed.items.map(item => item.title), ['Newer', 'Older']);
    assert.equal(seen.length, 1 + RELAYS.length);
  }));

test('rss: a hanging relay does not hold up one that works', () => withFetch(
  url => {
    if (url === 'https://hn.example/rss') throw new TypeError('cors');
    if (isRelay(url, 'allorigins')) return null; // never answers
    if (isRelay(url, 'codetabs')) return answer(FEED);
    return Promise.reject(new TypeError('down'));
  },
  async () => {
    const started = Date.now();
    const {feed} = await loadFeed('https://hn.example/rss', {force:true});
    assert.equal(feed.items[0].title, 'Hello');
    assert.ok(Date.now() - started < 1000);
  }));

test('rss: a site that never answers gives up at the time limit', () => withFetch(
  () => null,
  async () => {
    const started = Date.now();
    await assert.rejects(loadFeed('https://slow.example/rss', {force:true, timeout:300}), error => error.name === 'TimeoutError');
    assert.ok(Date.now() - started < 2000);
  }));

test('rss: the site answering an error is reported, relays would only repeat it', () => withFetch(
  url => url.startsWith('https://example.org/') ? answer('missing', {status:404}) : Promise.reject(new Error('relay called')),
  async seen => {
    await assert.rejects(loadFeed('https://example.org/feed.xml', {force:true}), error => error.code === 'HTTP' && error.status === 404);
    assert.equal(seen.length, 1);
  }));

test('rss: every relay failing ends as a network problem, not as "no feed here"', () => withFetch(
  url => { if (url.startsWith('https://site.example/')) throw new TypeError('cors'); return answer({status:'error', message:'Cannot download'}, {type:'application/json'}); },
  async () => { await assert.rejects(loadFeed('https://site.example/rss', {force:true}), error => error instanceof TypeError); }));

test('rss: rss2json answers and relay answers are checked before use', () => {
  const feed = feedFromJson(JSON_FEED, 'https://feeds.bbci.co.uk/news/rss.xml');
  assert.equal(feed.items[1].summary, 'Text & more');
  assert.equal(feed.items[1].date, Date.UTC(2026, 11, 14, 6));
  assert.throws(() => feedFromJson({status:'error'}), {code:'NOT_FEED'});
  assert.equal(usefulAnswer(FEED, 'https://x.example/'), true);
  assert.equal(usefulAnswer('<html><head><link rel="alternate" type="application/rss+xml" href="/rss"></head></html>', 'https://x.example/'), true);
  assert.equal(usefulAnswer('<html>Error 500</html>', 'https://x.example/'), false);
  assert.equal(usefulAnswer('', 'https://x.example/'), false);
});
