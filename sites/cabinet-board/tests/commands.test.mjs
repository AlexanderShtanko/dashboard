import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,findCommands} from '../dist/core/commands.js';
import {readQuickDate} from '../dist/core/quick-date.js';
import {setLang,getLang} from '../dist/core/i18n.js';

test('small sums are worked out, other text is left alone',()=>{
  for(const [text,value] of [['2+2',4],['12,5*8',100],['(3+4)/2',3.5],['2^3^2',512],['-3*-2',6],['15% * 200',30],['1 200 + 300',1500],['0.1+0.2',.3],['10 × 3',30],['=7-9',-2],['2*(3+(4-1))',12]])assert.equal(calculate(text),value,text);
  for(const text of ['','42','-5','hello','2+','1/0','(2+3','2+2 pizzas','25.12','a+b','2**3','constructor+1'])assert.equal(calculate(text),null,text);
});
test('commands are found by the beginnings of words, titles before keywords',()=>{
  const list=[{id:'a',title:'Добавить: Погода'},{id:'b',title:'Тёмная тема',keywords:'ночь'},{id:'c',title:'Фон: Снегопад',keywords:'тёмная зима'},{id:'d',title:'Навести порядок'}];
  const ids=query=>findCommands(list,query).map(command=>command.id);
  assert.deepEqual(ids('погода'),['a']);assert.deepEqual(ids('темн'),['b','c']);assert.deepEqual(ids('доб пог'),['a']);assert.deepEqual(ids('ночь'),['b']);
  assert.deepEqual(ids('рядок'),[]);assert.deepEqual(ids(''),[]);assert.equal(findCommands(list,'н',1).length,1);
});
test('dates typed as words become the due date of a task',()=>{
  const before=getLang(),now=new Date(2026,11,26,14,0); // a Saturday
  const check=(lang,rows)=>{setLang(lang);for(const [input,text,due,time='',repeat=''] of rows)assert.deepEqual(readQuickDate(input,now),{text,due,time,repeat},lang+': '+input);};
  try{
    check('ru',[['Позвонить завтра в 18:00','Позвонить','2026-12-27','18:00'],['сегодня купить хлеб','купить хлеб','2026-12-26'],['Отчёт в пятницу','Отчёт','2027-01-01'],['Отчёт в субботу','Отчёт','2027-01-02'],
      ['Оплатить через 3 дня','Оплатить','2026-12-29'],['Подарки 31.12','Подарки','2026-12-31'],['Врач 15 января 9:30','Врач','2027-01-15','09:30'],['Созвон в 13:00','Созвон','2026-12-27','13:00'],['Созвон 16:15','Созвон','2026-12-26','16:15'],
      ['Билеты через неделю','Билеты','2027-01-02'],['завтра в 9:00 зарядка','зарядка','2026-12-27','09:00'],['Купить завтра подарок маме','Купить завтра подарок маме',''],['Завтра','Завтра',''],['Прочитать 1984','Прочитать 1984',''],['Счёт 25:00','Счёт 25:00',''],['Версия 31.02','Версия 31.02',''],['Среда обитания','Среда обитания','']]);
    check('en',[['Call mom tomorrow at 6:30','Call mom','2026-12-27','06:30'],['Report on Friday','Report','2027-01-01'],['Pay rent in 5 days','Pay rent','2026-12-31'],['Party 31 December','Party','2026-12-31'],['Read Monday','Read','2026-12-28'],['Dentist January 15','Dentist','2027-01-15']]);
    check('fr',[['Appeler demain à 18:00','Appeler','2026-12-27','18:00'],['Rapport vendredi','Rapport','2027-01-01']]);
    check('de',[['Anrufen morgen um 18:00','Anrufen','2026-12-27','18:00'],['Bericht am Freitag','Bericht','2027-01-01']]);
    check('el',[['Τηλέφωνο αύριο στις 18:00','Τηλέφωνο','2026-12-27','18:00']]);
    check('he',[['להתקשר מחר ב-18:00','להתקשר','2026-12-27','18:00']]);
    // Repetition (0.63.0).
    check('ru',[['Зарядка каждый день в 8:00','Зарядка','2026-12-27','08:00','day'],['Стендап по будням 10:00','Стендап','2026-12-28','10:00','mon-fri'],['Бассейн каждую среду','Бассейн','2026-12-30','','week'],['Уборка каждую субботу','Уборка','2026-12-26','','week'],
      ['Оплатить интернет каждый месяц 5 января','Оплатить интернет','2027-01-05','','month'],['Каждый день','Каждый день','','',''],['Привет каждый раз','Привет каждый раз','','','']]);
    check('en',[['Water plants every Monday','Water plants','2026-12-28','','week'],['Report every month','Report','2026-12-26','','month']]);
    check('he',[['אימון כל יום','אימון','2026-12-26','','day'],['ישיבה בימי חול','ישיבה','2026-12-27','','sun-thu']]);
    check('fr',[['Sport chaque lundi','Sport','2026-12-28','','week']]);check('de',[['Sport jeden Montag','Sport','2026-12-28','','week']]);
  }finally{setLang(before);}
});
