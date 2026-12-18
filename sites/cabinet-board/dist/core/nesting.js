// Browser history that follows the board's nesting, not the order of visits.
//
// The tab's history always holds one entry per level of the page shown now: the main board, then
// each board or folder on the way down, then the page itself. So Back (the browser button, the mouse
// side button, Alt+←, a swipe on a phone) always goes one level up, to the folder that holds the page,
// and never to a sibling folder or widget seen before. A jump elsewhere (a board tab, the sidebar,
// search) first goes back to the level the two pages share and then adds the levels below it.
// Each entry keeps its path in history.state.nest, so a reload keeps the stack as it was.

export const ROOT = '#/board';

/** The hashes from the main board down to the page at `hash`: the levels Back walks through. */
export function nestPath(hash, ancestors) {
  const parts = String(hash || '').slice(1).split('/').filter(Boolean);
  if (parts[0] !== 'folder' && parts[0] !== 'widget' || !parts[1]) return [ROOT];
  let id;
  try { id = decodeURIComponent(parts[1]); } catch { return [ROOT]; }
  const chain = ancestors(id);
  if (!chain.length || chain.at(-1).id !== id) return [ROOT];
  const path = [ROOT];
  chain.forEach((node, index) => {
    const self = index === chain.length - 1;
    path.push((self && node.type !== 'folder' ? '#/widget/' : '#/folder/') + encodeURIComponent(node.id));
  });
  return path;
}

/** How many leading levels two paths share. */
export function sharedDepth(a, b) {
  let k = 0;
  while (k < a.length && k < b.length && a[k] === b[k]) k++;
  return k;
}

/**
 * win: {history, location, addEventListener}; pathOf(hash) → nestPath; render() draws the current hash.
 * open(hash, then) shows a page; `then` runs after it is drawn.
 */
export function createNesting({win, pathOf, render}) {
  const {history, location} = win;
  let pending = null; // {hash, then}: a jump waiting for history.go() to land on the level it shares with here
  let here = [ROOT];   // the levels of the entry shown now

  const stack = () => (Array.isArray(history.state?.nest) && history.state.nest.length ? history.state.nest : null);
  function pushBelow(from, target) {
    for (let i = from; i < target.length; i++) history.pushState({nest: target.slice(0, i + 1)}, '', target[i]);
  }
  function show(then) { here = stack() || here; render(); then?.(); }

  /** Make the history match the page shown when the tab opens (a reload keeps what it had). */
  function init() {
    const current = stack();
    if (current && current.at(-1) === location.hash) { here = current; return; }
    if (current) { // Our entry, but its hash is not what it held: keep the levels below in place.
      history.replaceState({nest: current.slice(0, -1).concat(location.hash || ROOT)}, '', location.hash || ROOT);
      here = stack(); return;
    }
    const target = pathOf(location.hash);
    history.replaceState({nest: [ROOT]}, '', ROOT);
    pushBelow(1, target);
    here = stack();
  }

  function open(hash, then) {
    const target = pathOf(hash), current = stack() || here;
    const shared = Math.max(1, sharedDepth(current, target));
    const back = current.length - shared;
    if (back > 0) { pending = {hash, then}; history.go(-back); return; }
    pushBelow(shared, target);
    show(then);
  }

  /** One level up: the same as the browser's Back button. */
  function up() {
    if ((stack() || here).length > 1) history.back();
    else open(ROOT);
  }

  win.addEventListener('popstate', () => {
    if (!stack()) return; // A hash set by hand: 'hashchange' below handles it.
    if (pending) { const {hash, then} = pending; pending = null; open(hash, then); return; }
    show();
  });
  // A hash set by hand (the address bar, an old link) adds an entry we did not make. Count it as one
  // level below the page it was typed on, then go to it the usual way, so Back still leads up.
  win.addEventListener('hashchange', () => {
    if (stack()) return;
    const hash = location.hash || ROOT;
    history.replaceState({nest: here.concat(hash)}, '', hash);
    open(hash);
  });

  return {init, open, up};
}
