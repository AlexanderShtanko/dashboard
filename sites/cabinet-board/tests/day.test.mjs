import test from 'node:test';
import assert from 'node:assert/strict';
import {daySections} from '../dist/widgets/day-data.js';
import {countdown,targetOf,isCountdown} from '../dist/widgets/countdown-data.js';
import {folderOf,followPath,pathOf,flatFolders} from '../dist/core/chrome-bookmarks.js';
import {registry} from '../dist/widgets/index.js';

const now=new Date(2026,11,26,14);
test('my day: tasks by when they are due',()=>{
  const list=['2026-12-20','2026-12-26','2026-12-27','2026-12-29','2027-01-05'].map(due=>({nodeId:'n',card:'c',task:{id:due,due,text:'x'}}));
  const sections=ahead=>daySections(list,{ahead,now}).map(([key,entries])=>key+':'+entries.length).join(' ');
  assert.equal(sections(1),'overdue:1 today:1 tomorrow:1');assert.equal(sections(7),'overdue:1 today:1 tomorrow:1 week:1');
  assert.deepEqual(daySections([],{now}),[]);
});
test('countdown: the nearest day first, then the past ones',()=>{
  const events=[{id:'a',title:'Отпуск',date:'2027-07-01'},{id:'b',title:'Новый год',date:'2026-01-01',yearly:true},{id:'c',title:'Экзамен',date:'2026-12-20'},{id:'d',title:'Рождение',date:'2000-12-26',yearly:true},{id:'e',title:'Старт',date:'2026-10-01'}];
  assert.ok(isCountdown({events}));
  assert.deepEqual(countdown(events,now).map(({event,days,years})=>[event.id,days,years]),[['d',0,26],['b',6,1],['a',187,0],['c',-6,0],['e',-86,0]]);
  assert.equal(targetOf({date:'2024-02-29',yearly:true},now),'2027-02-28');assert.equal(targetOf({date:'2024-02-29',yearly:true},new Date(2027,5,1)),'2028-02-29');
  assert.equal(isCountdown({events:[{id:'x',title:'',date:'2026-02-30'}]}),false);
  assert.ok(isCountdown(registry.get('countdown').createData()));
});
test('bookmarks: the chosen folder is found by its path',()=>{
  const tree=[{id:'1',title:'Панель',children:[{id:'7',title:'Работа',children:[{id:'8',title:'Почта',url:'https://mail.example/'},{id:'9',title:'Скрипт',url:'javascript:alert(1)'},{id:'10',title:'Архив',children:[]}]},{id:'11',title:'Сайт',url:'https://a.example/'}]},{id:'2',title:'Другие',children:[]}].map(folderOf);
  const chain=followPath(tree,['1','Работа']);
  assert.deepEqual(pathOf(chain),['1','Работа']);assert.deepEqual(chain.at(-1).sites.map(site=>site.url),['https://mail.example/']);
  assert.deepEqual(pathOf(followPath(tree,['1','Нет такой','x'])),['1']);assert.deepEqual(followPath(tree,['5']),[]);
  assert.deepEqual(flatFolders(tree).map(({path,depth})=>path.join('/')+':'+depth),['1:0','1/Работа:1','1/Работа/Архив:2','2:0']);
});
