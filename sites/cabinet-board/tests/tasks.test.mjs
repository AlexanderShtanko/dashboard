import test from 'node:test';
import assert from 'node:assert/strict';
import {addTask,removeTask,restoreTask,reorderOpen,moveOpen,openTasks,doneTasks,patchTask,withDue,validDue,nextDue,completeTask} from '../dist/widgets/tasks-data.js';

const items=[{id:'a',text:'A',done:false},{id:'b',text:'B',done:true},{id:'c',text:'C',done:false},{id:'d',text:'D',done:false}];

test('new tasks go on top and blank text is ignored',()=>{
  assert.deepEqual(addTask(items,'  New ','n')[0],{id:'n',text:'New',done:false});
  assert.equal(addTask(items,'   ','n'),items);
});

test('a removed task comes back to the same place',()=>{
  const {items:rest,removed,index}=removeTask(items,'c');
  assert.deepEqual(rest.map(i=>i.id),['a','b','d']);
  assert.deepEqual(restoreTask(rest,removed,index).map(i=>i.id),['a','b','c','d']);
  assert.equal(restoreTask(items,removed,index),items,'no duplicate when it is already there');
});

test('reordering open tasks keeps completed ones after them',()=>{
  assert.deepEqual(reorderOpen(items,[2,0,1]).map(i=>i.id),['d','a','c','b']);
  assert.equal(reorderOpen(items,[0,0,1]),items,'invalid order is ignored');
  assert.deepEqual(moveOpen(items,0,1).map(i=>i.id),['c','a','d','b']);
  assert.equal(moveOpen(items,0,-1),items);
});

test('helpers split and patch without touching the format',()=>{
  assert.deepEqual(openTasks(items).map(i=>i.id),['a','c','d']);
  assert.deepEqual(doneTasks(items).map(i=>i.id),['b']);
  assert.deepEqual(patchTask(items,'a',{done:true})[0],{id:'a',text:'A',done:true});
});

test('tasks: a repeating task moves on to its next day',()=>{
  const now=new Date(2026,11,26,12); // a Saturday
  const next=(due,repeat,at=now)=>nextDue(withDue({id:'a',text:'x',done:false},due,'',repeat),at);
  assert.equal(next('2026-12-26','day'),'2026-12-27');
  assert.equal(next('2026-12-01','day'),'2026-12-27','missed days are not piled up');
  assert.equal(next('2026-12-30','day'),'2026-12-31','done ahead of time');
  assert.equal(next('2026-12-25','mon-fri'),'2026-12-28');assert.equal(next('2026-12-24','sun-thu'),'2026-12-27');
  assert.equal(next('2026-12-21','week'),'2026-12-28');assert.equal(next('2026-12-19','week'),'2027-01-02');
  assert.equal(next('2026-12-26','month'),'2027-01-26');assert.equal(next('2020-02-29','year'),'2027-02-28');assert.equal(next('1999-05-05','day'),'2026-12-27');
  // The 31st comes back after a short month.
  let task=withDue({id:'a',text:'x',done:false},'2027-01-31','09:00','month');const days=[];
  for(let i=0;i<4;i++){const {items}=completeTask([task],'a',true,new Date(2027,0,1));task=items[0];days.push(task.due);}
  assert.deepEqual(days,['2027-02-28','2027-03-31','2027-04-30','2027-05-31']);
  assert.equal(task.done,false);assert.equal(task.time,'09:00');assert.ok(validDue(task));
  assert.deepEqual(completeTask([{id:'b',text:'y',done:false}],'b',true).items,[{id:'b',text:'y',done:true}]);
  assert.deepEqual(withDue(task,'',''),{id:'a',text:'x',done:false});
});
