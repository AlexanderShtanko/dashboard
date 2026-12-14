import test from 'node:test';
import assert from 'node:assert/strict';
import {registry} from '../dist/widgets/index.js';
import {BoardStore} from '../dist/core/store.js';
import {setLang,getLang,retranslate,retranslateNodes} from '../dist/core/i18n.js';
import {makeSeed} from '../dist/seed.js';
import {buildTemplate} from '../dist/core/templates.js';

const memory=()=>{const data=new Map();return {getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};};

test('retranslate changes only exact interface strings', () => {
  assert.equal(retranslate('Заметка', 'ru', 'en'), 'Note');
  assert.equal(retranslate('Note', 'en', 'de'), retranslate('Заметка', 'ru', 'de'));
  assert.equal(retranslate('Моя заметка', 'ru', 'en'), 'Моя заметка');
  assert.equal(retranslate('Note', 'en', 'en'), 'Note');
  assert.equal(retranslate('', 'en', 'ru'), '');
});

test('template texts follow a language switch, own texts stay', () => {
  const previous=getLang();
  try{
    setLang('en');
    const board=buildTemplate('home', registry, 'en');
    const tasks=board.nodes.find(n=>n.type==='tasks');
    tasks.data.items.push({id:'own',text:'Call mum',done:false});
    const note=board.nodes.find(n=>n.type==='note');note.title='Shopping list';
    const store=new BoardStore(registry,makeSeed(),memory());store.import(board);
    store.setLang('ru');
    const after=store.get(tasks.id);
    assert.equal(after.title,'Дела по дому');
    assert.deepEqual(after.data.items.map(i=>i.text),['Купить продукты','Оплатить счета','Call mum']);
    assert.equal(store.get(note.id).title,'Shopping list');
    assert.equal(store.state.lang,'ru');
  }finally{setLang(previous);}
});

test('seed note body and nested texts are retranslated too', () => {
  const previous=getLang();
  try{
    setLang('ru');const nodes=structuredClone(makeSeed().nodes);
    retranslateNodes(nodes,'ru','fr');
    const note=nodes.find(n=>n.id==='note-main');
    assert.notEqual(note.data.body,makeSeed().nodes.find(n=>n.id==='note-main').data.body);
    retranslateNodes(nodes,'fr','ru');
    assert.deepEqual(nodes,makeSeed().nodes);
  }finally{setLang(previous);}
});

test('redo puts back what undo took, a new change forgets it', () => {
  const store=new BoardStore(registry,makeSeed(),memory());
  store.update('note-main',{title:'A'});store.update('note-main',{title:'B'});
  assert.equal(store.undo(),true);assert.equal(store.get('note-main').title,'A');
  assert.equal(store.redo(),true);assert.equal(store.get('note-main').title,'B');
  assert.equal(store.redo(),false);
  store.undo();store.update('note-main',{title:'C'});
  assert.equal(store.redo(),false);assert.equal(store.get('note-main').title,'C');
});

test('extra boards are top-level folders kept off the main board', async () => {
  const {isSpace,validateWorkspace}=await import('../dist/core/store.js');
  const store=new BoardStore(registry,makeSeed(),memory());
  const before=store.children(null).length;
  const space=store.addSpace('  Work  ');
  assert.equal(store.get(space).title,'Work');
  assert.ok(isSpace(store.get(space)));
  assert.equal(store.children(null).length,before);
  assert.deepEqual(store.spaces().map(n=>n.id),[space]);
  const note=store.add('note',space);const inner=store.add('folder',space);const deep=store.add('tasks',inner);
  assert.equal(store.spaceOf(deep),space);assert.equal(store.spaceOf('note-main'),null);
  assert.equal(store.canMove(space,'folder-work'),false);
  store.move(note,null);assert.equal(store.get(note).parentId,null);
  // survives a reload and validation (older builds see an ordinary folder)
  assert.ok(validateWorkspace(JSON.parse(store.export()),registry).nodes.some(n=>n.id===space&&n.data.space===true));
  store.removeTree(space);
  assert.equal(store.get(space),undefined);assert.equal(store.get(deep),undefined);assert.ok(store.get(note));
  store.undo();assert.ok(store.get(deep));
});
