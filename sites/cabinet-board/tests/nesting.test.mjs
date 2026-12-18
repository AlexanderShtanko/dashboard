import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOT,nestPath,sharedDepth,createNesting} from '../dist/core/nesting.js';

// A tab's history: entries with state and hash; go() lands later and fires popstate, like a browser.
function fakeWindow(startHash=''){
  const listeners={popstate:[],hashchange:[]};
  const entries=[{state:null,hash:startHash}];let index=0;
  const fire=type=>listeners[type].slice().forEach(fn=>fn());
  const win={
    listeners,entries,
    get index(){return index;},
    location:{get hash(){return entries[index].hash;}},
    history:{
      get state(){return entries[index].state;},
      get length(){return entries.length;},
      replaceState(state,_,hash){entries[index]={state:structuredClone(state),hash};},
      pushState(state,_,hash){entries.splice(index+1);entries.push({state:structuredClone(state),hash});index++;},
      go(n){queueMicrotask(()=>{const next=index+n;if(next<0||next>=entries.length){win.left=true;return;}index=next;fire('popstate');fire('hashchange');});},
      back(){this.go(-1);},
    },
    addEventListener(type,fn){listeners[type].push(fn);},
    removeEventListener(type,fn){listeners[type]=listeners[type].filter(f=>f!==fn);},
    // The user types a hash in the address bar.
    type(hash){entries.splice(index+1);entries.push({state:null,hash});index++;fire('popstate');fire('hashchange');},
  };
  return win;
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));

// Main board → space S → folder A → folder A1 → widget w; folder B and widget v on the main board.
const nodes={
  S:{id:'S',type:'folder',parentId:null},A:{id:'A',type:'folder',parentId:'S'},A1:{id:'A1',type:'folder',parentId:'A'},
  w:{id:'w',type:'note',parentId:'A1'},B:{id:'B',type:'folder',parentId:null},v:{id:'v',type:'note',parentId:null},
};
const ancestors=id=>{const chain=[];let node=nodes[id];while(node){chain.unshift(node);node=nodes[node.parentId];}return chain;};
const pathOf=hash=>nestPath(hash,ancestors);
function setup(startHash){
  const win=fakeWindow(startHash),shown=[];
  const nesting=createNesting({win,pathOf,render:()=>shown.push(win.location.hash)});
  nesting.init();
  return {win,nesting,shown,hashes:()=>win.entries.slice(0,win.index+1).map(e=>e.hash)};
}

test('nestPath lists every level from the main board down', () => {
  assert.deepEqual(pathOf('#/widget/w'),[ROOT,'#/folder/S','#/folder/A','#/folder/A1','#/widget/w']);
  assert.deepEqual(pathOf('#/folder/B'),[ROOT,'#/folder/B']);
  assert.deepEqual(pathOf('#/board'),[ROOT]);
  assert.deepEqual(pathOf(''),[ROOT]);
  assert.deepEqual(pathOf('#/widget/missing'),[ROOT]);
  assert.deepEqual(pathOf('#/widget/%E0%A4%A'),[ROOT]);
  assert.equal(sharedDepth([ROOT,'a','b'],[ROOT,'a','c']),2);
});

test('opening a page deep inside adds one entry per level', async () => {
  const {nesting,hashes,shown}=setup('');
  nesting.open('#/folder/A');
  assert.deepEqual(hashes(),[ROOT,'#/folder/S','#/folder/A']);
  nesting.open('#/widget/w');
  assert.deepEqual(hashes(),[ROOT,'#/folder/S','#/folder/A','#/folder/A1','#/widget/w']);
  assert.deepEqual(shown,['#/folder/A','#/widget/w']);
});

test('a jump to a sibling replaces the branch, so Back goes up, not to the page seen before', async () => {
  const {win,nesting,hashes,shown}=setup('');
  nesting.open('#/widget/w');
  nesting.open('#/folder/B');await tick();
  assert.deepEqual(hashes(),[ROOT,'#/folder/B']);
  assert.equal(win.entries.length,2,'the old branch is gone from forward history too');
  assert.deepEqual(shown,['#/widget/w','#/folder/B'],'nothing drawn on the way');
  win.history.back();await tick();
  assert.deepEqual(hashes(),[ROOT]);
  assert.equal(shown.at(-1),ROOT);
});

test('going to a parent walks back instead of adding entries', async () => {
  const {win,nesting,hashes}=setup('');
  nesting.open('#/widget/w');
  nesting.open('#/folder/A');await tick();
  assert.deepEqual(hashes(),[ROOT,'#/folder/S','#/folder/A']);
  let done=false;nesting.open(ROOT,()=>{done=true;});await tick();
  assert.deepEqual(hashes(),[ROOT]);assert.ok(done);
  nesting.up();await tick();
  assert.equal(win.left,undefined,'up on the main board stays on the page');
  assert.deepEqual(hashes(),[ROOT]);
});

test('a page opened by its address still has its levels to go back through', async () => {
  const {win,hashes}=setup('#/widget/w');
  assert.deepEqual(hashes(),[ROOT,'#/folder/S','#/folder/A','#/folder/A1','#/widget/w']);
  win.history.back();await tick();
  assert.equal(win.location.hash,'#/folder/A1');
});

test('a reload keeps the history as it was', () => {
  const win=fakeWindow('');
  const first=createNesting({win,pathOf,render(){}});first.init();first.open('#/folder/A');
  const before=JSON.stringify(win.entries);
  createNesting({win,pathOf,render(){}}).init();
  assert.equal(JSON.stringify(win.entries),before);
});

test('a hash typed by hand is put in its place too', async () => {
  const {win,hashes,shown}=setup('');
  win.type('#/folder/B');await tick();
  assert.deepEqual(hashes(),[ROOT,'#/folder/B']);
  win.type('#/widget/w');await tick();
  assert.deepEqual(hashes(),[ROOT,'#/folder/S','#/folder/A','#/folder/A1','#/widget/w']);
  assert.equal(shown.at(-1),'#/widget/w');
  win.history.back();await tick();
  assert.equal(win.location.hash,'#/folder/A1');
});
