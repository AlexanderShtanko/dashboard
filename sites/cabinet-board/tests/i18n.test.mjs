import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {EN} from '../dist/core/i18n-en.js';
import {t,plural,setLang,getLang,isLang,browserLang,locale} from '../dist/core/i18n.js';

const dist=path.join(path.dirname(new URL(import.meta.url).pathname),'..','dist');
// Strings the code compares or builds from, never shown as they are.
// Every translation key: Cyrillic '…'/"…" literals in the app's JS, and Cyrillic text / title / aria-label / placeholder in index.html.
const SKIP=new Set(['е','ё','Холь','Холь ха-моэд ','Рош Ходеш ','Шаббат ','Русский','Х. ха-моэд ']);
function collectKeys(dist){
  const keys=new Set();
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):e.name.endsWith('.js')&&e.name!=='i18n-en.js'?[path.join(dir,e.name)]:[]);
  for(const f of walk(dist)){
    const src=fs.readFileSync(f,'utf8');let i=0,mode=null;
    while(i<src.length){
      const c=src[i],n=src[i+1];
      if(!mode){
        if(c==='/'&&n==='/'){while(i<src.length&&src[i]!=='\n')i++;continue;}
        if(c==='/'&&n==='*'){i=src.indexOf('*/',i+2)+2;continue;}
        if(c==="'"||c==='"'||c==='`'){mode={q:c,start:i};i++;continue;}
        if(c==='/'){const prev=src.slice(0,i).trimEnd().slice(-1);if('(,=:[!&|?{;'.includes(prev)){let j=i+1,cls=false;while(j<src.length){if(src[j]==='\\'){j+=2;continue;}if(src[j]==='[')cls=true;else if(src[j]===']')cls=false;else if(src[j]==='/'&&!cls)break;else if(src[j]==='\n')break;j++;}i=j+1;continue;}}
        i++;continue;
      }
      if(c==='\\'){i+=2;continue;}
      if(c===mode.q){
        if(mode.q!=='`'){const raw=src.slice(mode.start,i+1);const text=Function('return '+raw)();if(/[А-Яа-яЁё]/.test(text)&&!SKIP.has(text))keys.add(text);}
        mode=null;i++;continue;
      }
      i++;
    }
  }
  const html=fs.readFileSync(path.join(dist,'index.html'),'utf8').replace(/<script[\s\S]*?<\/script>/g,'');
  for(const m of html.matchAll(/(?:title|aria-label|placeholder)="([^"]*)"/g))if(/[А-Яа-яЁё]/.test(m[1]))keys.add(m[1]);
  for(const m of html.replace(/<[^>]*>/g,'\n').split('\n'))if(/[А-Яа-яЁё]/.test(m))keys.add(m.trim());
  return keys;
}

test('i18n: every Russian string of the interface has an English translation',()=>{
  const missing=[...collectKeys(dist)].filter(key=>!Object.hasOwn(EN,key));
  assert.deepEqual(missing,[]);
});
test('i18n: translations keep the placeholders and plural forms of the original',()=>{
  const names=text=>[...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort().join();
  for(const [ru,en] of Object.entries(EN)){
    assert.equal(names(en),names(ru),ru);
    assert.ok(!/[А-Яа-яЁё]/.test(en),'Cyrillic left in: '+en);
    if(ru.includes('|'))assert.equal(en.split('|').length,2,ru);
  }
});
test('i18n: t(), plural() and switching the language',()=>{
  const before=getLang();
  try{
    setLang('ru');
    assert.equal(t('Удалить'),'Удалить');
    assert.equal(t('Выполнено ({n})',{n:3}),'Выполнено (3)');
    assert.deepEqual([1,2,5,11,21,22].map(n=>plural(n,'карточка|карточки|карточек')),['карточка','карточки','карточек','карточек','карточка','карточки']);
    assert.equal(locale(),'ru-RU');
    setLang('en');
    assert.equal(t('Удалить'),'Delete');
    assert.equal(t('Выполнено ({n})',{n:3}),'Completed (3)');
    assert.equal(t('Строка, которой нет в словаре'),'Строка, которой нет в словаре');
    assert.deepEqual([1,2,5].map(n=>plural(n,'карточка|карточки|карточек')),['card','cards','cards']);
    assert.equal(locale(),'en-GB');
    assert.ok(isLang('en')&&isLang('ru')&&!isLang('de'));
    assert.ok(['en','ru'].includes(browserLang()));
  }finally{setLang(before);}
});
