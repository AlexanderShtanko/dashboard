import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BoardStore, validateWorkspace} from '../dist/core/store.js';
import {mergeBoards} from '../dist/core/sync.js';
import {registry} from '../dist/widgets/index.js';
import {seed} from '../dist/seed.js';

test('glass cards are the default; "solid" is saved with the board and undoes', () => {
  const saved = new Map();
  const store = new BoardStore(registry, seed, {getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value)});
  assert.equal('cards' in store.state, false);
  store.setCards('solid');
  assert.equal(JSON.parse([...saved.values()][0]).cards, 'solid');
  store.undo();
  assert.equal('cards' in store.state, false);
  store.setCards('solid'); store.setCards('glass');
  assert.equal('cards' in store.state, false);
  assert.equal('cards' in validateWorkspace({...seed, cards: 'neon'}, registry), false);
  assert.equal(validateWorkspace({...seed, cards: 'solid'}, registry).cards, 'solid');
});

test('the card material follows sync like the theme', () => {
  const base = structuredClone(seed), solid = {...structuredClone(seed), cards: 'solid'};
  assert.equal(mergeBoards(base, structuredClone(seed), solid).cards, 'solid');
  assert.equal('cards' in mergeBoards(solid, solid, structuredClone(seed)), false);
  // A device joining the cloud keeps the choice saved there.
  assert.equal(mergeBoards(null, structuredClone(seed), solid).cards, 'solid');
});

test('glass has a toggle in the menu, a solid fallback and rests during gestures', () => {
  const dist = new URL('../dist/', import.meta.url), read = name => readFileSync(new URL(name, dist), 'utf8');
  const html = read('index.html'), css = read('style.css');
  assert.ok(html.includes('id="cards-switch"') && html.includes('data-cards="glass"') && html.includes('data-cards="solid"'));
  assert.ok(css.includes('html[data-cards=glass]') && css.includes('backdrop-filter:var(--glass-blur)'));
  assert.ok(css.includes('.board:is(.dragging,.zooming)'), 'blur rests while the board moves');
  assert.ok(css.includes('prefers-reduced-transparency:reduce){html[data-cards=glass]'));
  assert.ok(read('theme.js').includes("dataset.cards"), 'first frame painted from the device copy');
});

test('first start: a template is only picked, «Создать» makes the board', () => {
  const dist = new URL('../dist/', import.meta.url), read = name => readFileSync(new URL(name, dist), 'utf8');
  const html = read('index.html'), app = read('app.js');
  assert.ok(html.includes('id="onboarding-create"'));
  assert.ok(app.includes("$('#onboarding-create').onclick=()=>{if(onboardingMode==='first')chooseTemplate(onboardingTemplate);}"));
  assert.ok(app.includes("if(!first){chooseTemplate(template.id);return;}"), 'replace mode still applies on tap');
});

test('first start offers your own photo as the background', () => {
  const dist = new URL('../dist/', import.meta.url), read = name => readFileSync(new URL(name, dist), 'utf8');
  assert.ok(read('index.html').includes('id="onboarding-photo"'));
  const app = read('app.js');
  assert.ok(app.includes("if(onboardingMode==='first'){onboardingBg='photo';"), 'a photo picked on the first start is the new board background');
  assert.ok(app.includes('#onboarding-photo .swatch'));
});

test('a board seen for the first time opens at 100%, «Показать всё» may zoom in', () => {
  const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('if(!saved)requestAnimationFrame(()=>fit(1));'));
  assert.ok(app.includes("$('#fit').onclick=()=>{fit();"));
  assert.ok(!/navigate\(\);fit\(\)/.test(app), 'new boards from templates, backups or files start at most at 100%');
});

test('solid cards are slightly see-through, without blur', () => {
  const css = readFileSync(new URL('../dist/style.css', import.meta.url), 'utf8');
  const rule = css.match(/html\[data-cards=solid\] :is\(\.widget,[^{]*\)\{([^}]*)\}/);
  assert.ok(rule && rule[1].includes('86%,transparent') && !rule[1].includes('backdrop-filter'));
  assert.ok(css.includes('prefers-reduced-transparency:reduce){html[data-cards=solid]'));
});
