import test from 'node:test';
import assert from 'node:assert/strict';
import {createBoard,validate,cardCount,addColumn,renameColumn,removeColumn,restoreColumn,moveColumn,addCard,editCard,removeCard,restoreCard,moveCard,shiftCard,colorCard,locate,MAX_COLUMNS,MAX_CARD_LENGTH} from '../dist/widgets/kanban-data.js';
import {registry} from '../dist/widgets/index.js';

let n=0;const id=()=>'id'+(++n);
const sample=()=>({columns:[
  {id:'todo',title:'Нужно сделать',cards:[{id:'a',text:'A'},{id:'b',text:'B'},{id:'c',text:'C'}]},
  {id:'doing',title:'В работе',cards:[{id:'d',text:'D'}]},
  {id:'done',title:'Готово',cards:[]},
]});
const ids=data=>data.columns.map(c=>c.id+':'+c.cards.map(card=>card.id).join(''));

test('a new board has three empty columns and is valid',()=>{
  const board=createBoard(id);
  assert.deepEqual(board.columns.map(c=>c.title),['Нужно сделать','В работе','Готово']);
  assert.equal(cardCount(board),0);assert.ok(validate(board));
  assert.ok(registry.get('kanban'),'registered');
  assert.ok(registry.get('kanban').validate(registry.get('kanban').createData()));
});

test('validation rejects duplicate ids, bad shapes and too long text',()=>{
  assert.ok(validate(sample()));
  const dup=sample();dup.columns[1].cards[0].id='a';assert.equal(validate(dup),false);
  const clash=sample();clash.columns[1].id='todo';assert.equal(validate(clash),false);
  const long=sample();long.columns[0].cards[0].text='x'.repeat(MAX_CARD_LENGTH+1);assert.equal(validate(long),false);
  assert.equal(validate({columns:'no'}),false);assert.equal(validate(null),false);
  assert.equal(validate({columns:Array.from({length:MAX_COLUMNS+1},(_,i)=>({id:'c'+i,title:'C',cards:[]}))}),false);
});

test('columns: add, rename, move, delete with undo',()=>{
  let data=addColumn(sample(),'  Проверка  ','review',2);
  assert.deepEqual(data.columns.map(c=>c.id),['todo','doing','review','done']);
  assert.equal(data.columns[2].title,'Проверка');
  assert.equal(addColumn(data,'   ','x'),data,'blank title is ignored');
  data=renameColumn(data,'review','Ревью');assert.equal(data.columns[2].title,'Ревью');
  assert.equal(renameColumn(data,'review','Ревью'),data,'same title changes nothing');
  data=moveColumn(data,'done',0);assert.deepEqual(data.columns.map(c=>c.id),['done','todo','doing','review']);
  const {data:rest,removed,index}=removeColumn(data,'todo');
  assert.deepEqual(rest.columns.map(c=>c.id),['done','doing','review']);
  const back=restoreColumn(rest,removed,index);
  assert.deepEqual(ids(back),ids(data));
  assert.equal(restoreColumn(back,removed,index),back,'no duplicate column');
});

test('restoring a column skips cards that already live elsewhere',()=>{
  const {data:rest,removed,index}=removeColumn(sample(),'todo');
  const meanwhile=addCard(rest,'doing','A again','a');
  const back=restoreColumn(meanwhile,removed,index);
  assert.deepEqual(ids(back),['todo:bc','doing:da','done:']);
  assert.ok(validate(back));
});

test('cards: add to the end, edit, delete with undo',()=>{
  let data=addCard(sample(),'done',' New ','n');
  assert.deepEqual(data.columns[2].cards,[{id:'n',text:'New'}]);
  assert.equal(addCard(data,'missing','X','x'),data);
  data=editCard(data,'n','Renamed');assert.equal(locate(data,'n').card.text,'Renamed');
  assert.equal(editCard(data,'n','   '),data,'blank edit keeps the text');
  const {data:rest,removed,columnId,index}=removeCard(data,'b');
  assert.deepEqual(ids(rest),['todo:ac','doing:d','done:n']);
  assert.deepEqual(ids(restoreCard(rest,removed,columnId,index)),['todo:abc','doing:d','done:n']);
  const {data:noColumn}=removeColumn(rest,'todo');
  assert.deepEqual(ids(restoreCard(noColumn,removed,columnId,index)),['doing:db','done:n'],'falls back to the first column');
});

test('dragging a card to another column and within its column',()=>{
  const data=sample();
  assert.deepEqual(ids(moveCard(data,'b','doing',0)),['todo:ac','doing:bd','done:']);
  assert.deepEqual(ids(moveCard(data,'b','done',5)),['todo:ac','doing:d','done:b'],'index is clamped');
  assert.deepEqual(ids(moveCard(data,'a','todo',2)),['todo:bca','doing:d','done:'],'index counts the list without the moved card');
  assert.deepEqual(ids(moveCard(data,'c','todo',0)),['todo:cab','doing:d','done:']);
  assert.equal(moveCard(data,'b','todo',1),data,'dropping in place changes nothing');
  assert.equal(moveCard(data,'zzz','todo',0),data);
  assert.deepEqual(ids(shiftCard(data,'a',1)),['todo:bc','doing:da','done:']);
  assert.equal(shiftCard(data,'a',-1),data,'no column on the left');
});

test('a task can have a colour from the card palette',()=>{
  const data=sample();
  const yellow=colorCard(data,'b','yellow');
  assert.equal(locate(yellow,'b').card.color,'yellow');assert.ok(validate(yellow));
  assert.equal(colorCard(yellow,'b','yellow'),yellow,'same colour changes nothing');
  assert.equal(colorCard(data,'b','<bad>'),data,'unknown colour means white');
  assert.equal('color' in locate(colorCard(yellow,'b',''),'b').card,false,'white removes the key');
  assert.deepEqual(ids(moveCard(yellow,'b','done',0)),['todo:ac','doing:d','done:b']);
  assert.equal(locate(moveCard(yellow,'b','done',0),'b').card.color,'yellow','colour travels with the task');
  const bad=sample();bad.columns[0].cards[0].color='magenta';assert.equal(validate(bad),false);
  const empty=sample();empty.columns[0].cards[0].color='';assert.equal(validate(empty),false);
});
