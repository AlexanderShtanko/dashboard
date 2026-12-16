import {safeUrl} from '../core/dom.js';

// RSS / Atom feeds without a DOM: a small tolerant reader that works in the page, in tests and anywhere
// else. Only the feed addresses (and their names) are saved with the board; the items stay in a cache.
export const MAX_FEEDS = 12;
export const MAX_ITEMS = 40;

export function validateRss(data) {
  return !!data && typeof data === 'object' && Array.isArray(data.feeds) && data.feeds.length <= MAX_FEEDS &&
    data.feeds.every(feed => feed && typeof feed === 'object' && typeof feed.url === 'string' && safeUrl(feed.url) === feed.url &&
      typeof feed.title === 'string' && feed.title.length <= 160) &&
    new Set(data.feeds.map(feed => feed.url)).size === data.feeds.length;
}

/** What people type ("habr.com/ru/rss", "https://…") as a clean http(s) address, or null. */
export function feedAddress(text) {
  let value = String(text ?? '').trim();
  if (!value || /\s/.test(value)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = 'https://' + value.replace(/^\/+/, '');
  const url = safeUrl(value);
  return url && /\./.test(new URL(url).hostname) ? url : null;
}

const NAMED = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', mdash:'—', ndash:'–', hellip:'…', laquo:'«', raquo:'»', rsquo:'’', lsquo:'‘', rdquo:'”', ldquo:'“', copy:'©', reg:'®', trade:'™', euro:'€', bull:'•', middot:'·'};
export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name) => {
    if (name[0] === '#') {
      const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      try { return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : match; } catch { return match; }
    }
    return NAMED[name.toLowerCase()] ?? match;
  });
}
const cdata = text => text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) => inner.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
/** Plain text of a bit of XML or (escaped) HTML: tags dropped, entities decoded, spaces collapsed. */
export function plainText(raw) {
  let text = decodeEntities(cdata(raw ?? '').replace(/<[^>]*>/g, ' '));
  // Descriptions often carry escaped HTML (&lt;p&gt;…), which becomes tags only after the first decode.
  if (/<[a-z/!][^>]*>/i.test(text)) text = decodeEntities(text.replace(/<[^>]*>/g, ' '));
  return text.replace(/\s+/g, ' ').trim();
}
const escapeName = name => name.replace(/[:.]/g, m => '\\' + m);
/** Inner XML of the first <name> child, or null. */
function tag(xml, ...names) {
  for (const name of names) {
    const match = new RegExp('<' + escapeName(name) + '(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</' + escapeName(name) + '\\s*>)', 'i').exec(xml);
    if (match) return match[1] ?? '';
  }
  return null;
}
function attr(tagText, name) {
  const match = new RegExp('\\s' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i').exec(tagText);
  return match ? decodeEntities(match[2] ?? match[3] ?? '') : null;
}
function absolute(href, base) {
  if (!href || !href.trim()) return null;
  try { return safeUrl(new URL(href.trim(), base).href); } catch { return null; }
}
const HREF = /href=/i, REL = /rel=/i, ALTERNATE = /rel\s*=\s*["']alternate["']/i;
function atomLink(xml, base) {
  const links = [...xml.matchAll(/<link\b[^>]*>/gi)].map(match => match[0]);
  const hasHref = link => HREF.test(link), alternate = link => !REL.test(link) || ALTERNATE.test(link);
  const chosen = links.find(link => hasHref(link) && alternate(link)) ?? links.find(hasHref);
  return chosen ? absolute(attr(chosen, 'href') ?? '', base) : null;
}
function parseDate(text) {
  const value = plainText(text ?? '');
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}
function stripBlocks(xml, name) { return xml.replace(new RegExp('<' + name + '\\b[\\s\\S]*?</' + name + '\\s*>', 'gi'), ''); }

/** The item's picture: media:thumbnail / media:content / an image enclosure, else the first <img> of its text. */
export function itemImage(block, base) {
  for (const match of block.matchAll(/<(media:thumbnail|media:content|enclosure|itunes:image)\b[^>]*>/gi)) {
    const element = match[0], name = match[1].toLowerCase();
    const type = attr(element, 'type') ?? '', medium = attr(element, 'medium') ?? '';
    if (name === 'enclosure' && !/^image\//i.test(type)) continue;
    if (name === 'media:content' && !(medium === 'image' || /^image\//i.test(type) || (!type && !medium))) continue;
    const url = absolute(attr(element, 'url') ?? attr(element, 'href') ?? '', base);
    if (url) return url;
  }
  const text = decodeEntities(cdata(tag(block, 'content:encoded', 'content', 'description', 'summary') ?? ''));
  const img = /<img\b[^>]*>/i.exec(text);
  return img ? absolute(attr(img[0], 'src') ?? '', base) : null;
}

/**
 * Reads RSS 2.0, RSS 1.0 (RDF) and Atom. Returns {title, link, items:[{id,title,link,date,summary,image}]}, newest first;
 * throws when the text is not a feed.
 */
export function parseFeed(text, base) {
  const xml = String(text ?? '').replace(/<!--[\s\S]*?-->/g, '');
  const atom = /<feed\b/i.test(xml) && !/<rss\b|<rdf:RDF\b/i.test(xml);
  if (!atom && !/<rss\b|<rdf:RDF\b|<channel\b/i.test(xml)) throw Object.assign(new Error('not a feed'), {code:'NOT_FEED'});
  const blockName = atom ? 'entry' : 'item';
  const blocks = [...xml.matchAll(new RegExp('<' + blockName + '\\b[^>]*>([\\s\\S]*?)</' + blockName + '\\s*>', 'gi'))].map(match => match[1]);
  const head = stripBlocks(xml, blockName);
  const channel = atom ? head : tag(head, 'channel') ?? head;
  const title = plainText(tag(stripBlocks(channel, 'image'), 'title') ?? '').slice(0, 160);
  const link = atom ? atomLink(channel, base) : absolute(plainText(tag(stripBlocks(channel, 'image'), 'link') ?? ''), base) ?? null;
  const items = [];
  for (const block of blocks) {
    const itemTitle = plainText(tag(block, 'title') ?? '').slice(0, 300);
    let itemLink = atom ? atomLink(block, base) : absolute(plainText(tag(block, 'link') ?? ''), base);
    if (!atom && !itemLink) {
      const guid = /<guid\b([^>]*)>([\s\S]*?)<\/guid>/i.exec(block);
      if (guid && !/isPermaLink\s*=\s*["']false/i.test(guid[1])) itemLink = absolute(plainText(guid[2]), base);
    }
    const summary = plainText(tag(block, 'description', 'summary', 'content', 'content:encoded') ?? '').slice(0, 400);
    if (!itemTitle && !summary) continue;
    const date = parseDate(tag(block, 'pubDate', 'published', 'updated', 'dc:date'));
    const id = plainText(tag(block, 'guid', 'id') ?? '') || itemLink || itemTitle;
    const image = itemImage(block, itemLink || base);
    items.push({id:id.slice(0, 300), title:itemTitle || summary.slice(0, 120), link:itemLink, date, summary:summary === itemTitle ? '' : summary, ...(image ? {image} : {})});
  }
  items.sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
  return {title, link, items:items.slice(0, MAX_ITEMS)};
}

/** The feed a web page points to (<link rel="alternate" type="application/rss+xml">), or null. */
export function findFeedLink(html, base) {
  for (const match of String(html ?? '').matchAll(/<link\b[^>]*>/gi)) {
    const link = match[0];
    if (/rel\s*=\s*["']?alternate/i.test(link) && /type\s*=\s*["']?application\/(rss|atom|rdf)\+xml/i.test(link)) {
      const href = attr(link, 'href');
      if (href) return absolute(href, base);
    }
  }
  return null;
}

/** Items of all feeds together, newest first, each with the name of its feed. */
export function mergeFeeds(feeds, loaded, limit = MAX_ITEMS) {
  const all = [];
  for (const feed of feeds) {
    const items = loaded[feed.url]?.items ?? [];
    for (const item of items) all.push({...item, source:feed.title || hostOf(feed.url), feed:feed.url});
  }
  all.sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
  return all.slice(0, limit);
}
export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}
/** "5 min", "3 h", "2 d" style age, through Intl in the current language. */
export function age(date, now, format) {
  if (!Number.isFinite(date)) return '';
  const minutes = Math.floor((now - date) / 60000);
  if (minutes < 1) return format(0, 'minute');
  if (minutes < 60) return format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 24) return format(-hours, 'hour');
  return format(-Math.round(hours / 24), 'day');
}

/** True when a relay's answer is worth reading: a feed, or a page that names one. Relays answer 200 even on errors. */
export function usefulAnswer(text, base) {
  const value = String(text ?? '');
  if (!/</.test(value)) return false;
  try { parseFeed(value, base); return true; } catch { return !!findFeedLink(value, base); }
}

/**
 * A feed from rss2json's JSON ({status, feed:{title,link}, items:[{title,link,guid,pubDate,description}]}) in the
 * shape parseFeed returns. Its dates read "2026-12-14 06:00:00", in UTC. Throws when the answer is not a feed.
 */
export function feedFromJson(json, base) {
  if (json?.status !== 'ok' || !Array.isArray(json.items)) throw Object.assign(new Error('not a feed'), {code:'NOT_FEED'});
  const text = value => typeof value === 'string' ? plainText(value) : '';
  const link = value => typeof value === 'string' ? absolute(value, base) : null;
  const items = [];
  for (const entry of json.items) {
    if (!entry || typeof entry !== 'object') continue;
    const title = text(entry.title).slice(0, 300), summary = text(entry.description || entry.content).slice(0, 400);
    if (!title && !summary) continue;
    const itemLink = link(entry.link);
    const raw = typeof entry.pubDate === 'string' ? entry.pubDate.trim() : '';
    const time = /^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(raw) ? Date.parse(raw.replace(' ', 'T') + 'Z') : Date.parse(raw);
    const id = text(entry.guid) || itemLink || title;
    const image = link(entry.thumbnail) || (typeof entry.enclosure?.type === 'string' && /^image\//i.test(entry.enclosure.type) ? link(entry.enclosure.link) : null);
    items.push({id:id.slice(0, 300), title:title || summary.slice(0, 120), link:itemLink, date:Number.isFinite(time) ? time : null, summary:summary === title ? '' : summary, ...(image ? {image} : {})});
  }
  items.sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
  return {title:text(json.feed?.title).slice(0, 160), link:link(json.feed?.link), items:items.slice(0, MAX_ITEMS)};
}
