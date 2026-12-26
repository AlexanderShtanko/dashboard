import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNote,inline,toggleCheck,continueList,toggleLines,toggleBold} from '../dist/widgets/note-data.js';

const apply=(body,change)=>body.slice(0,change.from)+change.insert+body.slice(change.to);

test('note: lines are read as headings, lists, numbers and boxes',()=>{
  const body='# План\n- палатка\n  - колышки\n1. выехать\n[ ] забронировать\n- [x] карта\n\nПросто -текст # тут';
  const lines=parseNote(body);
  assert.deepEqual(lines.map(l=>[l.kind,l.indent]),[['heading',0],['item',0],['item',1],['number',0],['check',0],['check',0],['blank',0],['text',0]]);
  assert.deepEqual(lines.filter(l=>l.kind==='check').map(l=>l.done),[false,true]);
  for(const line of lines)for(const piece of line.pieces)assert.equal(body.slice(piece.at,piece.at+piece.text.length),piece.text);
  assert.equal(parseNote('#тег')[0].kind,'text');assert.equal(parseNote('-5 градусов')[0].kind,'text');assert.equal(parseNote('2026. год')[0].kind,'text');
});
test('note: bold and addresses',()=>{
  assert.deepEqual(inline('Это **важно**, да'),[{text:'Это ',at:0},{text:'важно',at:6,bold:true},{text:', да',at:13}]);
  assert.deepEqual(inline('см. https://ya.ru/a?b=1.').map(p=>[p.text,p.url]),[['см. ',undefined],['ya.ru/a?b=1','https://ya.ru/a?b=1'],['.',undefined]]);
  assert.equal(inline('(https://ru.wikipedia.org/wiki/Мир_(значения))')[1].url,'https://ru.wikipedia.org/wiki/Мир_(значения)');
  assert.deepEqual(inline('[сайт](https://a.b/c) и www.x.org').map(p=>p.url),['https://a.b/c',undefined,'https://www.x.org']);
  assert.deepEqual(inline('2 ** 3 ** 4').map(p=>p.bold),[undefined]);
  assert.equal(inline('[x](javascript:alert)').some(p=>p.url),false);
});
test('note: ticking a box changes only its line',()=>{
  const body='[ ] раз\nтекст\n- [x] два';
  assert.equal(toggleCheck(body,0,true),'[x] раз\nтекст\n- [x] два');
  assert.equal(toggleCheck(body,2,false),'[ ] раз\nтекст\n- [ ] два');
  assert.equal(toggleCheck(body,1,true),body);
});
test('note: Enter continues a list and ends it on an empty point',()=>{
  const next=(body,caret=body.length)=>{const c=continueList(body,caret);return c&&apply(body,c);};
  assert.equal(next('- раз'),'- раз\n- ');
  assert.equal(next('  9. раз'),'  9. раз\n  10. ');
  assert.equal(next('[x] раз'),'[x] раз\n[ ] ');
  assert.equal(next('- раз\n- '),'- раз\n');
  assert.equal(next('- раз\n-'),null);
  assert.equal(next('текст'),null);assert.equal(next('- раз',0),null);
});
test('note: the buttons turn lines and words there and back',()=>{
  const list=apply('раз\n\nдва',toggleLines('раз\n\nдва',0,8,'item'));assert.equal(list,'- раз\n\n- два');
  assert.equal(apply(list,toggleLines(list,0,list.length,'check')),'[ ] раз\n\n[ ] два');
  assert.equal(apply(list,toggleLines(list,0,list.length,'item')),'раз\n\nдва');
  assert.equal(apply('',toggleLines('',0,0,'check')),'[ ] ');
  const bold=toggleBold('это важно',4,9);assert.equal(apply('это важно',bold),'это **важно**');
  assert.equal(apply('это **важно**',toggleBold('это **важно**',...bold.select)),'это важно');
});
