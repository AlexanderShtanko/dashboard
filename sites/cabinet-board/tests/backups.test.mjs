import test from 'node:test';
import assert from 'node:assert/strict';
import {BACKUP_KEY,HOUR,DAY,parseBackups,pruneBackups,withBackup,storeBackups,backup} from '../dist/core/backups.js';

const board=n=>JSON.stringify({schemaVersion:1,nodes:Array.from({length:n},(_,i)=>({id:'n'+i}))});
const memory=(limit=Infinity)=>{const map=new Map();return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>{if(v.length>limit)throw new Error('full');map.set(k,v);},removeItem:k=>map.delete(k)};};

test('backups: a copy is added, counted and skipped when nothing changed or it is too soon',()=>{
  const now=Date.UTC(2026,11,13,10);
  let list=withBackup([],board(3),{reason:'daily',now});
  assert.equal(list.length,1);assert.equal(list[0].cards,3);assert.equal(list[0].reason,'daily');
  assert.equal(withBackup(list,board(3),{now:now+DAY}),list,'same board is not copied again');
  assert.equal(withBackup(list,board(4),{gap:HOUR,now:now+HOUR/2}),list,'too soon');
  list=withBackup(list,board(4),{gap:HOUR,now:now+HOUR});
  assert.deepEqual(list.map(e=>e.cards),[4,3]);
  assert.equal(withBackup(list,board(5),{reason:'weird',now:now+2*HOUR})[0].reason,'auto');
});
test('backups: recent copies up to six, then one a day for two weeks',()=>{
  const now=Date.UTC(2026,11,13,12);
  const list=[];
  for(let h=0;h<24*20;h+=2)list.push({at:now-h*HOUR,reason:'auto',cards:1,json:'x'+h});
  const kept=pruneBackups(list,now);
  assert.equal(kept.filter(e=>now-e.at<DAY).length,6);
  const older=kept.filter(e=>now-e.at>=DAY);
  const days=new Set(older.map(e=>new Date(e.at).toDateString()));
  assert.equal(days.size,older.length,'one per day');
  assert.ok(older.every(e=>now-e.at<=14*DAY));
  assert.ok(kept.length<=21);
});
test('backups: storage that is full drops the oldest copies; garbage reads as no copies',()=>{
  const now=Date.now();
  const list=[0,1,2].map(i=>({at:now-i*HOUR,reason:'auto',cards:1,json:'y'.repeat(100)+i}));
  const store=memory(260);
  const saved=storeBackups(store,list);
  assert.equal(saved.length,1);
  assert.equal(parseBackups(store.getItem(BACKUP_KEY)).length,1);
  assert.deepEqual(parseBackups('nope'),[]);
  assert.deepEqual(parseBackups('[{"at":1}]'),[]);
});
test('backups: backup() writes through a page storage',()=>{
  const store=memory();
  assert.equal(backup(store,board(2),{reason:'import'}),true);
  assert.equal(backup(store,board(2),{reason:'import'}),false);
  assert.equal(parseBackups(store.getItem(BACKUP_KEY))[0].reason,'import');
});
