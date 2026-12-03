import {t,tk} from '../core/i18n.js';
// Pure helpers for the scrum board widget (tests/kanban.test.mjs).
// Data format v1: {columns:[{id,title,cards:[{id,text,color?}]}]}; color is a card colour key from core/colors.js. Every helper returns new data and
// returns the same object when nothing changes, so callers can skip a save.
import {cardColor} from '../core/colors.js';
export const MAX_COLUMNS=12;
export const MAX_CARDS=500;
export const MAX_CARD_LENGTH=1000;
export const MAX_COLUMN_TITLE=60;
export const DEFAULT_COLUMNS=[tk('Нужно сделать'),tk('В работе'),tk('Готово')];

export const createBoard=(makeId=()=>crypto.randomUUID())=>({columns:DEFAULT_COLUMNS.map(title=>({id:makeId(),title:t(title),cards:[]}))});
export const cardCount=data=>data.columns.reduce((sum,column)=>sum+column.cards.length,0);
export const findColumn=(data,id)=>data.columns.find(column=>column.id===id)||null;
/** {column, columnIndex, index, card} of a card, or null. */
export function locate(data,cardId){
  for(const [columnIndex,column] of data.columns.entries()){
    const index=column.cards.findIndex(card=>card.id===cardId);
    if(index>=0)return {column,columnIndex,index,card:column.cards[index]};
  }
  return null;
}

const cleanTitle=text=>String(text??'').trim().replace(/\s+/g,' ').slice(0,MAX_COLUMN_TITLE);
const cleanText=text=>String(text??'').trim().slice(0,MAX_CARD_LENGTH);
const withColumn=(data,id,change)=>({...data,columns:data.columns.map(column=>column.id===id?change(column):column)});
const clampIndex=(index,length)=>Math.max(0,Math.min(Number.isInteger(index)?index:length,length));

export function validate(data){
  if(!data||!Array.isArray(data.columns)||data.columns.length>MAX_COLUMNS)return false;
  const ids=new Set();let cards=0;
  for(const column of data.columns){
    if(!column||typeof column.id!=='string'||!column.id||ids.has(column.id))return false;ids.add(column.id);
    if(typeof column.title!=='string'||column.title.length>MAX_COLUMN_TITLE||!Array.isArray(column.cards))return false;
    for(const card of column.cards){
      if(!card||typeof card.id!=='string'||!card.id||ids.has(card.id))return false;ids.add(card.id);
      if(typeof card.text!=='string'||card.text.length>MAX_CARD_LENGTH)return false;
      if('color' in card&&(!card.color||cardColor(card.color)!==card.color))return false;
      cards++;
    }
  }
  return cards<=MAX_CARDS;
}

// Columns

export function addColumn(data,title,id,at=data.columns.length){
  const clean=cleanTitle(title);
  if(!clean||data.columns.length>=MAX_COLUMNS)return data;
  const columns=data.columns.slice();columns.splice(clampIndex(at,columns.length),0,{id,title:clean,cards:[]});
  return {...data,columns};
}

export function renameColumn(data,id,title){
  const clean=cleanTitle(title),column=findColumn(data,id);
  if(!clean||!column||column.title===clean)return data;
  return withColumn(data,id,c=>({...c,title:clean}));
}

/** Removes a column with its cards and remembers where it was, so «Отменить» can put it back. */
export function removeColumn(data,id){
  const index=data.columns.findIndex(column=>column.id===id);
  if(index<0)return {data,removed:null,index:-1};
  return {data:{...data,columns:data.columns.filter(column=>column.id!==id)},removed:data.columns[index],index};
}

export function restoreColumn(data,removed,index){
  if(!removed||findColumn(data,removed.id)||data.columns.length>=MAX_COLUMNS)return data;
  // Cards that were added elsewhere meanwhile must not appear twice, and the total stays within the limit.
  const room=MAX_CARDS-cardCount(data);
  const cards=removed.cards.filter(card=>!locate(data,card.id)).slice(0,Math.max(0,room));
  const columns=data.columns.slice();columns.splice(clampIndex(index,columns.length),0,{...removed,cards});
  return {...data,columns};
}

export function moveColumn(data,id,to){
  const from=data.columns.findIndex(column=>column.id===id);
  if(from<0)return data;
  const target=clampIndex(to,data.columns.length-1);
  if(target===from)return data;
  const columns=data.columns.slice();const [column]=columns.splice(from,1);columns.splice(target,0,column);
  return {...data,columns};
}

// Cards

/** New cards go to the end of the column, or to `at`. */
export function addCard(data,columnId,text,id,at){
  const clean=cleanText(text),column=findColumn(data,columnId);
  if(!clean||!column||cardCount(data)>=MAX_CARDS)return data;
  return withColumn(data,columnId,c=>{const cards=c.cards.slice();cards.splice(clampIndex(at,cards.length),0,{id,text:clean});return {...c,cards};});
}

export function editCard(data,cardId,text){
  const clean=cleanText(text),place=locate(data,cardId);
  if(!clean||!place||place.card.text===clean)return data;
  return withColumn(data,place.column.id,c=>({...c,cards:c.cards.map(card=>card.id===cardId?{...card,text:clean}:card)}));
}

export function removeCard(data,cardId){
  const place=locate(data,cardId);
  if(!place)return {data,removed:null,columnId:null,index:-1};
  return {data:withColumn(data,place.column.id,c=>({...c,cards:c.cards.filter(card=>card.id!==cardId)})),removed:place.card,columnId:place.column.id,index:place.index};
}

/** Puts a removed card back; if its column is gone meanwhile, into the first column. */
export function restoreCard(data,removed,columnId,index){
  if(!removed||locate(data,removed.id)||cardCount(data)>=MAX_CARDS||!data.columns.length)return data;
  const column=findColumn(data,columnId)||data.columns[0];
  return withColumn(data,column.id,c=>{const cards=c.cards.slice();cards.splice(clampIndex(index,cards.length),0,removed);return {...c,cards};});
}

/**
 * Moves a card to column `toColumnId` at position `toIndex`, counted in the target column
 * as it looks without the moved card (what a drop placeholder shows).
 */
export function moveCard(data,cardId,toColumnId,toIndex){
  const place=locate(data,cardId),target=findColumn(data,toColumnId);
  if(!place||!target)return data;
  const without=withColumn(data,place.column.id,c=>({...c,cards:c.cards.filter(card=>card.id!==cardId)}));
  const length=findColumn(without,toColumnId).cards.length,index=clampIndex(toIndex,length);
  if(place.column.id===toColumnId&&index===place.index)return data;
  return withColumn(without,toColumnId,c=>{const cards=c.cards.slice();cards.splice(index,0,place.card);return {...c,cards};});
}

/** Card to the neighbouring column (step -1 or 1), at the end of it. */
export function shiftCard(data,cardId,step){
  const place=locate(data,cardId),next=place&&data.columns[place.columnIndex+step];
  return next?moveCard(data,cardId,next.id,next.cards.length):data;
}

/** Colour of a task card; '' (white) removes it. */
export function colorCard(data,cardId,color){
  const key=cardColor(color),place=locate(data,cardId);
  if(!place||(place.card.color||'')===key)return data;
  return withColumn(data,place.column.id,c=>({...c,cards:c.cards.map(card=>{
    if(card.id!==cardId)return card;
    const {color:_,...rest}=card;return key?{...rest,color:key}:rest;
  })}));
}
