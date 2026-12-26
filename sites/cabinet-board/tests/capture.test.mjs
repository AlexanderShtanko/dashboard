import test from 'node:test';
import assert from 'node:assert/strict';
import {capture,openStored,saveTargets,saveToBoard,TARGETS_KEY} from '../dist/core/capture.js';
import {registry} from '../dist/widgets/index.js';
import {BoardStore,KEY} from '../dist/core/store.js';

const node=(id,type,data,extra={})=>({id,type,version:1,title:id,parentId:null,data,layout:{x:0,y:0,w:300,h:240,rotation:0},...extra});
const board=nodes=>new BoardStore(registry,{schemaVersion:1,nodes},{getItem:()=>null,setItem(){}});
const folder=(id,extra)=>node(id,'folder',{description:''},extra);

test('capture: a page joins the shortcuts once',()=>{
  const store=board([folder('f'),node('deep','links',{items:[]},{parentId:'f'}),node('top','links',{items:[]})]);
  assert.deepEqual(capture(store,{kind:'links',title:'  Пример\n сайта ',url:'https://example.com/a'}),{id:'top',card:'top'});
  assert.deepEqual(store.get('top').data.items,[{title:'Пример сайта',url:'https://example.com/a'}]);
  assert.equal(capture(store,{kind:'links',title:'x',url:'https://example.com/a'}).duplicate,true);
  assert.equal(capture(store,{kind:'links',title:'',url:'https://www.b.org/'},'deep').id,'deep');assert.equal(store.get('deep').data.items[0].title,'b.org');
  assert.throws(()=>capture(store,{kind:'links',url:'chrome://settings'}));assert.throws(()=>capture(store,{kind:'links',url:'javascript:alert(1)'}));
});
test('capture: cards closed with a PIN are never offered or changed',()=>{
  const store=board([folder('f',{pinProtected:true}),node('a','tasks',{items:[]},{parentId:'f'}),node('b','tasks',{items:[]},{pinProtected:true})]);
  assert.deepEqual(saveTargets(store,'tasks'),[]);
  const {id}=capture(store,{kind:'tasks',text:'Прочитать завтра',url:'https://example.com/'},'b');
  assert.ok(!['a','b'].includes(id));const [task]=store.get(id).data.items;
  assert.equal(task.text,'Прочитать');assert.ok(task.due);assert.equal(task.url,'https://example.com/');
  assert.ok(store.get(id).layout.y-store.get(id).layout.h/2>=120,'a new card lies under the others');
});
test('capture: selected text becomes a note with a link to its page',()=>{
  const store=board([node('n','note',{body:'раньше\n'})]);
  const made=capture(store,{kind:'note',text:' цитата ',title:'Статья [1]',url:'https://ru.wikipedia.org/wiki/Мир_(значения)'});
  assert.notEqual(made.id,'n');assert.match(store.get(made.id).data.body,/^цитата\n\n\[Статья\s+1\]\(https:\/\/ru\.wikipedia\.org\/wiki\/[^()\s]+%28[^()\s]+%29\)$/);
  capture(store,{kind:'note',text:'ещё'},'n');assert.equal(store.get('n').data.body,'раньше\n\nещё');
  assert.throws(()=>capture(store,{kind:'note',text:'  '}));
});
test('capture: quick saves in a row all reach the stored board, and the choice is remembered',async()=>{
  const memory={[KEY]:JSON.stringify({schemaVersion:1,nodes:[node('l','links',{items:[]}),node('l2','links',{items:[]})]})};
  const local={get:async key=>({[key]:memory[key]}),set:async entries=>{Object.assign(memory,entries);}};
  const save=(n,target)=>saveToBoard({local,registry,what:{kind:'links',title:n,url:'https://'+n+'.example/'},target});
  await Promise.all([save('a','l2'),save('b'),save('c')]);
  const {store}=await openStored(local,registry);
  assert.deepEqual(store.get('l2').data.items.map(item=>item.title),['a','b','c']);assert.deepEqual(memory[TARGETS_KEY],{links:'l2'});
  assert.equal(await saveToBoard({local:{get:async()=>({}),set(){throw new Error();}},registry,what:{kind:'note',text:'x'}}),null);
  await assert.rejects(openStored({get:async key=>({[key]:'{broken'})},registry));
});
