import {el} from './dom.js';

// A small card with the details of a news item (picture, headline, feed and time, text) that appears while the
// mouse rests on a headline, or a headline has keyboard focus. One card for the whole page, kept on <body> so the
// board's zoom and the card clipping do not touch it. It never takes clicks: the headline under it stays clickable.

let card = null, timer = 0, shownFor = null, pointerX = null;
const items = new WeakMap(); // headline element → {item, meta}

function node() {
  if (card) return card;
  card = el('div', {class:'news-preview', role:'tooltip', id:'news-preview', hidden:true});
  document.body.append(card);
  const hide = () => hidePreview();
  document.addEventListener('scroll', hide, true);
  document.addEventListener('pointerdown', hide, true);
  window.addEventListener('blur', hide);
  return card;
}

export function hidePreview() {
  clearTimeout(timer);
  if (shownFor) shownFor.removeAttribute('aria-describedby');
  shownFor = null;
  if (card) { card.hidden = true;card.replaceChildren(); }
}

function show(target) {
  const entry = items.get(target);
  if (!entry || !target.isConnected) return;
  const {item, meta} = entry, box = node();
  const picture = item.image ? el('img', {class:'news-preview-image', src:item.image, alt:'', loading:'eager', decoding:'async', referrerpolicy:'no-referrer'}) : null;
  if (picture) picture.addEventListener('error', () => picture.remove(), {once:true});
  box.replaceChildren(...[picture,
    el('strong', {class:'news-preview-title', dir:'auto'}, item.title),
    meta ? el('span', {class:'news-preview-meta'}, meta) : null,
    item.summary ? el('p', {class:'news-preview-text', dir:'auto'}, item.summary) : null].filter(Boolean));
  box.hidden = false;
  shownFor = target;target.setAttribute('aria-describedby', 'news-preview');
  place(target);
  picture?.addEventListener('load', () => { if (shownFor === target) place(target); }, {once:true});
}

function place(target) {
  const rect = target.getBoundingClientRect(), gap = 8, pad = 10;
  const width = card.offsetWidth, height = card.offsetHeight;
  const rtl = document.documentElement.dir === 'rtl';
  // Near the mouse on long headlines (the ticker), else lined up with the headline.
  const x = pointerX ?? (rtl ? rect.right : rect.left);
  let left = pointerX !== null ? x - width / 2 : rtl ? x - width : x;
  left = Math.max(pad, Math.min(left, innerWidth - width - pad));
  const below = rect.bottom + gap + height <= innerHeight - pad;
  const top = below ? rect.bottom + gap : Math.max(pad, rect.top - height - gap);
  card.style.left = left + 'px';card.style.top = top + 'px';
}

/** Marks `element` as a headline of `item`; meta is the "feed · time" line. */
export function previewItem(element, item, meta) {
  items.set(element, {item, meta});
  element.classList.add('has-preview');
  return element;
}

/** Shows the card for marked headlines inside `root`. Returns a function that detaches it. */
export function attachPreview(root, {delay = 450} = {}) {
  const find = target => target?.closest?.('.has-preview');
  const over = event => {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    const target = find(event.target);
    if (!target || target === shownFor) return;
    pointerX = target.getBoundingClientRect().width > 360 ? event.clientX : null;
    if (document.documentElement.classList.contains('ui-idle') || document.querySelector('.board.dragging')) return;
    clearTimeout(timer);
    timer = setTimeout(() => show(target), shownFor ? 80 : delay);
  };
  const out = event => {
    const target = find(event.target);
    if (!target || target.contains(event.relatedTarget)) return;
    clearTimeout(timer);
    if (shownFor === target) hidePreview();
  };
  const focus = event => { const target = find(event.target); if (target?.matches(':focus-visible')) { clearTimeout(timer);pointerX = null;show(target); } };
  const blur = event => { if (find(event.target) === shownFor) hidePreview(); };
  root.addEventListener('pointerover', over);root.addEventListener('pointerout', out);
  root.addEventListener('focusin', focus);root.addEventListener('focusout', blur);
  return () => {
    root.removeEventListener('pointerover', over);root.removeEventListener('pointerout', out);
    root.removeEventListener('focusin', focus);root.removeEventListener('focusout', blur);
    if (shownFor && root.contains(shownFor)) hidePreview();
  };
}
