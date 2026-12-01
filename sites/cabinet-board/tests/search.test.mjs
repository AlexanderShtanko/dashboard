import test from 'node:test';
import assert from 'node:assert/strict';
import {fold,dataTexts,snippet,searchCards,filterCatalog,matchRanges} from '../dist/core/search.js';

const nodes=[
  {id:'f',type:'folder',title:'Работа',parentId:null,data:{description:'Всё по проекту'}},
  {id:'k',type:'kanban',title:'Спринт',parentId:'f',data:{columns:[{id:'c1',title:'В работе',cards:[{id:'t1',text:'Починить ёлку на сайте',color:'blue'}]}]}},
  {id:'n',type:'note',title:'Покупки',parentId:null,data:{body:'Молоко, хлеб\nи сыр'}},
  {id:'l',type:'links',title:'Ярлыки',parentId:null,data:{items:[{id:'x',title:'Почта',url:'https://mail.example.com/'}]}},
  {id:'s',type:'folder',title:'Секрет',parentId:null,data:{description:'молоко'}},
  {id:'s1',type:'note',title:'Молоко тайное',parentId:'s',data:{body:''}},
];

test('fold: case, ё and spaces',()=>{assert.equal(fold('  ЁЛКА  Café '),'елка cafe');});
test('dataTexts skips ids, colours and dates',()=>{
  assert.deepEqual(dataTexts({id:'1',items:[{id:'2',text:'a',color:'red',at:'x'}],when:'2026-12-01',u:'0b6f0a52-8a33-4a8f-9d55-1e2a3b4c5d6e',n:3}),['a']);
});
test('searchCards finds by title and by content, with the folder path',()=>{
  const r=searchCards(nodes,'елку');
  assert.equal(r.length,1);assert.equal(r[0].node.id,'k');assert.deepEqual(r[0].path,['Работа']);assert.match(r[0].text,/ёлку/);
  assert.deepEqual(searchCards(nodes,'почта').map(x=>x.node.id),['l']);
  assert.deepEqual(searchCards(nodes,'mail.example').map(x=>x.node.id),['l']);
});
test('title matches rank above content; every word must match',()=>{
  const r=searchCards(nodes,'работ');assert.deepEqual(r.map(x=>x.node.id),['f','k']);
  assert.equal(r[0].inTitle,true);
  assert.deepEqual(searchCards(nodes,'молоко сыр').map(x=>x.node.id),['n']);
  assert.deepEqual(searchCards(nodes,'молоко хурма'),[]);
  assert.deepEqual(searchCards(nodes,'   '),[]);
});
test('skip hides closed cards',()=>{
  const closed=new Set(['s','s1']);
  assert.deepEqual(searchCards(nodes,'молоко',{skip:n=>closed.has(n.id)}).map(x=>x.node.id),['n']);
});
test('snippet trims around the match',()=>{
  const text='a'.repeat(100)+' слово '+'b'.repeat(100);
  const s=snippet(text,'слово',10);assert.ok(s.startsWith('…')&&s.endsWith('…')&&s.includes('слово'));
});
test('matchRanges maps back to the original text',()=>{
  assert.deepEqual(matchRanges('Ёлка и  Йогурт','елка йог'),[[0,4],[8,11]]);
  assert.deepEqual(matchRanges('ааа','аа'),[[0,2]]);
  assert.deepEqual(matchRanges('текст',''),[]);
});
test('filterCatalog by name and description',()=>{
  const defs=[{type:'note',title:'Заметка',description:'Короткий текст'},{type:'weather',title:'Погода',description:'Прогноз'}];
  assert.deepEqual(filterCatalog(defs,'прогн').map(d=>d.type),['weather']);
  assert.equal(filterCatalog(defs,'').length,2);
});
