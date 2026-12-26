import test from 'node:test';
import assert from 'node:assert/strict';
import {tidy,TIDY_GAP,columnWidth} from '../dist/core/tidy.js';

const card=(id,x,y,w=300,h=250,rotation=0)=>({id,layout:{x:x+w/2,y:y+h/2,w,h,rotation},min:{w:220}});
const box=l=>({left:l.x-l.w/2,right:l.x+l.w/2,top:l.y-l.h/2,bottom:l.y+l.h/2});
const apply=(cards,map)=>cards.map(c=>({...c,layout:map.get(c.id)}));
function neat(map){
  const boxes=[...map.values()].map(box);
  for(const l of map.values())assert.equal(l.rotation,0);
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
    const a=boxes[i],b=boxes[j],dx=Math.max(a.left-b.right,b.left-a.right),dy=Math.max(a.top-b.bottom,b.top-a.bottom);
    assert.ok(Math.max(dx,dy)>=TIDY_GAP-.01,`cards ${i} and ${j} are closer than the gap`);
  }
}
test('tidy: no overlaps, no rotation, equal columns, and a second run changes nothing',()=>{
  let seed=7;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let round=0;round<30;round++){
    const cards=Array.from({length:2+Math.floor(rand()*24)},(_,i)=>card('c'+i,rand()*2400-500,rand()*1600,230+rand()*500,180+rand()*260,rand()<.3?rand()*20-10:0));
    const once=tidy(cards);neat(once);assert.equal(once.size,cards.length);
    const again=tidy(apply(cards,once));
    for(const [id,l] of once)assert.deepEqual(again.get(id),l,'stable in round '+round);
    const step=[...once.values()].map(l=>l.w).reduce((a,b)=>Math.min(a,b));
    for(const l of once.values())assert.ok(l.w>=220&&(l.w+TIDY_GAP)%10===0&&step>0);
  }
});
test('tidy: a nearly neat board keeps its arrangement',()=>{
  const cards=[card('a',3,-2),card('b',330,8),card('c',655,1),card('d',-4,275),card('e',322,281)];
  const map=tidy(cards),at=id=>box(map.get(id));
  assert.ok(at('a').left<at('b').left&&at('b').left<at('c').left);
  assert.equal(at('a').top,at('b').top);assert.equal(at('a').left,at('d').left);assert.equal(at('b').left,at('e').left);
  assert.equal(at('d').top-at('a').bottom,TIDY_GAP);
});
test('tidy: a pile spreads out, far-flung cards come together, nothing breaks on one or none',()=>{
  const pile=Array.from({length:9},(_,i)=>card('p'+i,i*8,i*8));neat(tidy(pile));
  const width=l=>Math.max(...l.map(b=>b.right))-Math.min(...l.map(b=>b.left));
  assert.ok(width([...tidy(pile).values()].map(box))>700,'not one long column');
  const far=[card('a',-9000,0),card('b',0,5000),card('c',9000,-400)],set=[...tidy(far).values()].map(box);
  assert.ok(width(set)<1100);
  assert.equal(tidy([]).size,0);
  const one=tidy([card('x',500,300)]).get('x');assert.equal(one.x-one.w/2,500);
  assert.ok(columnWidth([card('x',0,0,1500)])<=320);
});
test('store: a change to several cards is one step of undo',async()=>{
  const {BoardStore}=await import('../dist/core/store.js');const {registry}=await import('../dist/widgets/index.js');const {seed}=await import('../dist/seed.js');
  const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
  const store=new BoardStore(registry,seed,storage);let drawn=0;store.subscribe(()=>drawn++);
  const start=JSON.stringify(store.state),ids=['note-main','focus-main','links-main'];
  const once=(run,check)=>{const steps=store.history.length;drawn=0;run();assert.equal(drawn,1);assert.equal(store.history.length,steps+1);check();assert.equal(memory.get('cabinet-board:workspace:v1'),JSON.stringify(store.state));store.undo();assert.equal(JSON.stringify({...store.state,lang:undefined}),JSON.stringify({...JSON.parse(start),lang:undefined}));};
  once(()=>store.setColors(ids,'blue'),()=>assert.ok(ids.every(id=>store.get(id).color==='blue')));
  once(()=>store.moveMany(ids,'folder-work'),()=>assert.ok(ids.every(id=>store.get(id).parentId==='folder-work')));
  once(()=>store.removeMany([...ids,'folder-personal']),()=>{assert.ok(ids.every(id=>!store.get(id)));assert.equal(store.get('personal-note').parentId,null);});
  let copies;once(()=>{copies=store.duplicateMany(['note-main','folder-work']);},()=>{assert.equal(copies.length,2);assert.equal(store.children(copies[1]).length,2);});
  once(()=>store.arrange(new Map(ids.map(id=>[id,{x:7}]))),()=>assert.ok(ids.every(id=>store.get(id).layout.x===7)));
  // A failure in the middle leaves the board and the history as they were.
  const steps=store.history.length;assert.throws(()=>store.moveMany(['note-main','folder-work'],'folder-work'));
  assert.equal(store.history.length,steps);assert.equal(store.get('note-main').parentId,null);
});
