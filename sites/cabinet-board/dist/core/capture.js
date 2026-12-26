// Saving to the board from any page (0.65.0): the button of the extension (save.js) and the context menu (background.js).
// Works on the board as it is stored, without an open board page; an open one takes the change in by itself.
import {BoardStore,KEY} from './store.js';
import {t} from './i18n.js';
import {safeUrl} from './dom.js';
import {readQuickDate} from './quick-date.js';
import {withDue,MAX_TASKS,MAX_TASK_LENGTH} from '../widgets/tasks-data.js';
import {hostOf,MAX_LINKS} from '../widgets/links-data.js';

export const TARGETS_KEY='cabinet-board:save-targets:v1'; // {links|tasks|note: id of the card chosen last}
const MAX_NOTE=100000;
const ROOM={links:node=>node.data.items.length<MAX_LINKS,tasks:node=>node.data.items.length<MAX_TASKS,note:()=>true};

/** Cards that can take something of this kind: those of the main board first, nothing closed with a PIN. */
export function saveTargets(store,kind){
  const open=store.state.nodes.filter(node=>node.type===kind&&ROOM[kind](node)&&!store.ancestors(node.id).some(entry=>entry.pinProtected));
  return [...open.filter(node=>node.parentId===null),...open.filter(node=>node.parentId!==null)];
}
/** Under everything else on the main board, at its left edge. */
function freeSpot(store,def){
  const layouts=store.children(null).map(node=>node.layout);
  if(!layouts.length)return undefined;
  return {x:Math.min(...layouts.map(l=>l.x-l.w/2))+def.size.w/2,y:Math.max(...layouts.map(l=>l.y+l.h/2))+20+def.size.h/2};
}
/**
 * Puts a page or a text on the board. what: {kind:'links'|'tasks'|'note', title, url, text}; target: a card id, 'new', or
 * nothing for the first suitable card (a note always starts a new one). Returns {id, card, duplicate?}.
 */
export function capture(store,{kind,title='',url='',text=''},target,id=()=>crypto.randomUUID()){
  const address=/^https?:/i.test(url)?safeUrl(url):null,name=String(title).replace(/\s+/g,' ').trim();
  const cards=saveTargets(store,kind),card=target==='new'?null:cards.find(node=>node.id===target)??(kind==='note'?null:cards[0]??null);
  let data;
  if(kind==='links'){
    if(!address)throw new Error(t('Эту страницу нельзя сохранить ссылкой.'));
    if(card?.data.items.some(item=>item.url===address))return {id:card.id,card:card.title,duplicate:true};
    data={items:[...card?.data.items??[],{title:(name||hostOf(address)).slice(0,200),url:address}]};
  }else if(kind==='tasks'){
    const quick=readQuickDate(text||name);if(!quick.text)throw new Error(t('Введите текст.'));
    const task=withDue({id:id(),text:quick.text.slice(0,MAX_TASK_LENGTH),done:false,...(address?{url:address}:{})},quick.due,quick.time,quick.repeat);
    data={items:[task,...card?.data.items??[]]};
  }else{
    const link=address?'['+(name||hostOf(address)).replace(/[[\]\n]/g,' ').trim()+']('+address.replaceAll('(','%28').replaceAll(')','%29')+')':'';
    const body=[card?.data.body.trimEnd(),String(text).trim(),link].filter(Boolean).join('\n\n');
    if(!body)throw new Error(t('Введите текст.'));
    if(body.length>MAX_NOTE)throw new Error(t('В этой заметке больше нет места.'));
    data={body};
  }
  if(card){store.update(card.id,{data:{...card.data,...data}});return {id:card.id,card:store.get(card.id).title};}
  const made=store.addWith(kind,null,freeSpot(store,store.registry.get(kind)),{data});
  return {id:made,card:store.get(made).title};
}

/** The stored board as a store of its own, or null when there is none yet. `save` writes it back. */
export async function openStored(local,registry){
  const {[KEY]:raw}=await local.get(KEY);if(!raw)return null;
  let value=raw;
  const store=new BoardStore(registry,{schemaVersion:1,nodes:[]},{getItem:()=>value,setItem:(key,next)=>{value=next;}});
  if(store.readOnly)throw new Error(store.error);
  return {store,async save(){
    if(store.error)throw new Error(store.error);
    if(value!==raw)await local.set({[KEY]:value});
  }};
}
export async function readTargets(local){try{const {[TARGETS_KEY]:raw}=await local.get(TARGETS_KEY);return raw&&typeof raw==='object'?raw:{};}catch{return {};}}

// One change at a time: two quick saves must not both start from the same board.
let queue=Promise.resolve();
export function saveToBoard({local,registry,what,target}){
  const run=queue.then(async()=>{
    const board=await openStored(local,registry);if(!board)return null;
    const chosen=target??(await readTargets(local))[what.kind];
    const result=capture(board.store,what,chosen);
    await board.save();
    if(target)await local.set({[TARGETS_KEY]:{...await readTargets(local),[what.kind]:target==='new'&&what.kind!=='note'?result.id:target}});
    return result;
  });
  queue=run.catch(()=>{});
  return run;
}
