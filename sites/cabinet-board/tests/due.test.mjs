import test from 'node:test';
import assert from 'node:assert/strict';
import {validDue,withDue,dueAt,dueState,dueTasks,upcomingReminders,parseReminder,localDayKey} from '../dist/widgets/tasks-data.js';
import {cleanSites,flattenClosed} from '../dist/core/chrome-sites.js';
import {isLocked} from '../dist/core/reminders.js';

test('due: fields are optional and checked',()=>{
  assert.ok(validDue({id:'a',text:'x',done:false}));
  assert.ok(validDue({due:'2026-12-20'}));
  assert.ok(validDue({due:'2026-12-20',time:'09:30'}));
  assert.ok(!validDue({due:'2026-13-01'}));
  assert.ok(!validDue({time:'09:30'}),'a time needs a date');
  assert.ok(!validDue({due:'2026-12-20',time:'24:00'}));
  assert.deepEqual(withDue({id:'a',due:'2026-01-01',time:'10:00'},'',''),{id:'a'});
  assert.deepEqual(withDue({id:'a'},'2026-12-20',''),{id:'a',due:'2026-12-20'});
  assert.deepEqual(withDue({id:'a'},'2026-12-20','08:15'),{id:'a',due:'2026-12-20',time:'08:15'});
});
test('due: state relative to today, in local time',()=>{
  const now=new Date(2026,11,13,12,0);
  assert.equal(localDayKey(now),'2026-12-13');
  assert.equal(dueState({due:'2026-12-12'},now),'overdue');
  assert.equal(dueState({due:'2026-12-12',done:true},now),'later');
  assert.equal(dueState({due:'2026-12-13'},now),'today');
  assert.equal(dueState({due:'2026-12-13',time:'11:00'},now),'overdue');
  assert.equal(dueState({due:'2026-12-14'},now),'tomorrow');
  assert.equal(dueState({due:'2027-01-14'},now),'later');
  assert.equal(dueState({},now),null);
  assert.equal(dueAt({due:'2026-12-13',time:'11:00'}),new Date(2026,11,13,11,0).getTime());
  assert.equal(dueAt({due:'2026-12-13'}),null);
});
test('due: tasks across cards and reminders ahead',()=>{
  const nodes=[
    {id:'t1',type:'tasks',title:'Work',data:{items:[{id:'a',text:'A',done:false,due:'2026-12-15',time:'10:00'},{id:'b',text:'B',done:true,due:'2026-12-14',time:'09:00'},{id:'c',text:'C',done:false,due:'2026-12-14'}]}},
    {id:'n',type:'note',title:'N',data:{body:''}},
    {id:'t2',type:'tasks',title:'Home',data:{items:[{id:'d',text:'D',done:false,due:'2026-12-01',time:'08:00'}]}}];
  assert.deepEqual(dueTasks(nodes).map(e=>e.task.id),['d','c','a']);
  const now=new Date(2026,11,13).getTime();
  const r=upcomingReminders(nodes,{now});
  assert.equal(r.length,1);
  assert.equal(r[0].text,'A');assert.equal(r[0].card,'Work');
  assert.deepEqual(parseReminder(r[0].name),{nodeId:'t1',taskId:'a',when:new Date(2026,11,15,10).getTime()});
  assert.equal(parseReminder('drive-poll'),null);
  assert.ok(isLocked([{id:'f',pinProtected:true,parentId:null},{id:'t1',parentId:'f'}],'t1'));
  assert.ok(!isLocked([{id:'t1',parentId:null}],'t1'));
});
test('sites: only web pages, no duplicates; closed windows give their tabs',()=>{
  assert.deepEqual(cleanSites([{url:'https://a.com/',title:' A '},{url:'chrome://settings'},{url:'https://a.com/'},{url:'http://b.org/x',title:''}]),
    [{title:'A',url:'https://a.com/'},{title:'',url:'http://b.org/x'}]);
  const list=flattenClosed([{lastModified:100,tab:{url:'https://a.com/',title:'A',sessionId:'1'}},{lastModified:90,window:{sessionId:'w',tabs:[{url:'https://b.com/',title:'B',sessionId:'2'},{url:'chrome-extension://x/board/index.html'}]}}]);
  assert.deepEqual(list.map(e=>[e.url,e.sessionId,e.closedAt]),[['https://a.com/','1',100000],['https://b.com/','2',90000]]);
});
