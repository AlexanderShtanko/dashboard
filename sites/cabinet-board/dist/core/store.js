import {isColorKey} from './colors.js';
import {HEADER_H} from './registry.js';
import {t,isLang,getLang,browserLang,retranslateNodes} from './i18n.js';
const KEY='cabinet-board:workspace:v1';
// Light / dark theme saved with the board, so it follows sync; nothing saved means "as in the system".
export const isThemeMode=value=>value==='light'||value==='dark';
// Card material saved with the board: glass (translucent, blurred) by default, 'solid' when the owner turns it off.
export const isCardStyle=value=>value==='solid';
const clone=value=>structuredClone(value);
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
/** own: the input is a private copy the caller no longer needs, so its nodes are checked in place instead of copied again. */
export function validateWorkspace(input,registry,{own=false}={}){
  if(!object(input)||input.schemaVersion!==1||!Array.isArray(input.nodes)||input.nodes.length>500)throw new Error(t('Не поддерживается формат доски (нужна версия 1, до 500 виджетов).'));
  const nodes=input.nodes.map(node=>{
    if(!object(node)||typeof node.id!=='string'||!node.id||node.id.length>100||typeof node.type!=='string'||typeof node.title!=='string'||node.title.length>160||!Number.isInteger(node.version)||node.version<1||!object(node.data)||!object(node.layout)||!(node.parentId===null||typeof node.parentId==='string'))throw new Error(t('Повреждена запись виджета.'));
    if(node.pinProtected!==undefined&&typeof node.pinProtected!=='boolean')throw new Error(t('Некорректная настройка PIN у виджета.'));
    if(node.color!==undefined&&!isColorKey(node.color))throw new Error(t('Некорректный цвет виджета.'));
    if(node.header!==undefined&&typeof node.header!=='boolean')throw new Error(t('Некорректная настройка заголовка виджета.'));
    for(const key of ['x','y','w','h','rotation'])if(!Number.isFinite(node.layout[key]))throw new Error(t('Некорректное положение виджета.'));
    if(Math.abs(node.layout.x)>100000||Math.abs(node.layout.y)>100000||node.layout.w<1||node.layout.h<1||node.layout.w>1600||node.layout.h>1600)throw new Error(t('Размер или положение виджета вне допустимого диапазона.'));
    return registry.normalize(node,own); // normalize() returns its own copy unless the node is ours already

  });
  const byId=new Map(nodes.map(n=>[n.id,n]));if(byId.size!==nodes.length)throw new Error(t('Повторяющиеся идентификаторы.'));
  for(const node of nodes){const visited=new Set([node.id]);let parent=node.parentId;while(parent!==null){if(visited.has(parent))throw new Error(t('Папки не могут содержать сами себя.'));visited.add(parent);const folder=byId.get(parent);if(!folder||folder.type!=='folder')throw new Error(t('Не найдена родительская папка.'));parent=folder.parentId;}}
  // Board-wide look. An unknown value is dropped, never an error: the board itself is still fine.
  const result={schemaVersion:1,nodes};
  if(isColorKey(input.background))result.background=input.background;
  if(isThemeMode(input.theme))result.theme=input.theme;
  if(isLang(input.lang))result.lang=input.lang;
  if(isCardStyle(input.cards))result.cards=input.cards;
  return result;
}
export const isSpace=node=>node?.type==='folder'&&node.parentId===null&&node.data?.space===true;
export class BoardStore {
  constructor(registry,seed,storage=globalThis.localStorage){
    this.registry=registry;this.storage=storage;this.listeners=new Set();this.history=[];this.future=[];this.error='';this.readOnly=false;
    this.state=validateWorkspace(seed,registry);
    try {
      this.savedSnapshot=storage?.getItem(KEY);
      if(this.savedSnapshot)this.state=validateWorkspace(JSON.parse(this.savedSnapshot),registry);
    }catch(error){this.error=t('Сохранённая доска недоступна: {message}',{message:error.message});this.readOnly=true;}
  }
  subscribe(listener){this.listeners.add(listener);return()=>this.listeners.delete(listener);}
  emit(){this.listeners.forEach(listener=>listener());}
  // Lookups by id go through an index that is rebuilt only when the board itself is replaced
  // (every change puts a new nodes array in place), so drawing a board is not a scan per card.
  #indexOf=null;#byId=null;
  get(id){
    if(this.#indexOf!==this.state.nodes){this.#byId=new Map();for(const node of this.state.nodes)if(!this.#byId.has(node.id))this.#byId.set(node.id,node);this.#indexOf=this.state.nodes;}
    return this.#byId.get(id);
  }
  // Extra boards (0.40.0) are top-level folders marked data.space: they are not cards on the main board but boards of
  // their own, listed next to it. Older versions still see them as ordinary folders, so nothing is lost there.
  children(parentId=null){return this.state.nodes.filter(node=>node.parentId===parentId&&!(parentId===null&&isSpace(node)));}
  spaces(){return this.state.nodes.filter(isSpace);}
  /** The top board a node lives on: a space id, or null for the main board. */
  spaceOf(id){const top=this.ancestors(id)[0];return isSpace(top)?top.id:null;}
  addSpace(title){const id=crypto.randomUUID();this.commit(draft=>draft.nodes.push({id,type:'folder',version:1,title:String(title).trim().slice(0,160)||t('Новая доска'),parentId:null,data:{description:'',space:true},layout:{x:0,y:0,w:300,h:245,rotation:0}}));return id;}
  /** Removes a node with everything inside it (used for a whole board). */
  removeTree(id){const doomed=new Set(this.state.nodes.filter(node=>this.ancestors(node.id).some(n=>n.id===id)).map(node=>node.id));if(!doomed.size)return;this.commit(draft=>{draft.nodes=draft.nodes.filter(node=>!doomed.has(node.id));});}
  // The board as JSON, kept from the last save: a change is compared and saved without serialising the board again.
  #json=null;#jsonOf=null;
  #stateJson(){if(this.#jsonOf!==this.state||this.#json===null){this.#json=JSON.stringify(this.state);this.#jsonOf=this.state;}return this.#json;}
  #forgetJson(){this.#json=null;}
  ancestors(id){const chain=[];let node=this.get(id);while(node){chain.unshift(node);node=this.get(node.parentId);}return chain;}
  canMove(id,parentId){if(!this.get(id)||isSpace(this.get(id)))return false;if(parentId===null)return true;const parent=this.get(parentId);return parent?.type==='folder'&&!this.ancestors(parentId).some(node=>node.id===id);}
  persist(){
    try{
      if(this.readOnly)throw new Error(t('Исходные данные сохранены. Экспортируйте их или импортируйте исправленную копию.'));
      if(this.storage?.getItem&&this.storage.getItem(KEY)!==this.savedSnapshot){
        throw new Error(t('Доска изменилась в другой вкладке. Экспортируйте текущую копию или обновите страницу.'));
      }
      const snapshot=this.#stateJson();
      this.storage?.setItem(KEY,snapshot);
      this.savedSnapshot=snapshot;
      this.error='';
    }catch(error){this.error=t('Не сохранено: {message}',{message:error.message});}
  }
  // A saved state is never changed in place (a change works on a copy), so the previous state itself
  // goes into the undo history: one copy of the board per change instead of several.
  commit(operation){
    let before=this.state;const beforeJson=this.#stateJson(),draft=clone(before);operation(draft);
    const valid=validateWorkspace(draft,this.registry,{own:true});let json=JSON.stringify(valid);
    if(json===beforeJson)return;
    if(!this.savedSnapshot&&valid.lang===undefined&&isLang(this.firstLang)){before={...before,lang:this.firstLang};valid.lang=this.firstLang;json=JSON.stringify(valid);}
    this.history.push(before);if(this.history.length>40)this.history.shift();this.future=[];
    this.state=valid;this.#json=json;this.#jsonOf=valid;this.persist();this.emit();
  }
  add(type,parentId=null,position){const def=this.registry.get(type);if(!def)throw new Error(t('Неизвестный тип виджета'));if(parentId!==null&&this.get(parentId)?.type!=='folder')throw new Error(t('Папка не найдена'));const id=crypto.randomUUID(),count=this.children(parentId).length;this.commit(draft=>draft.nodes.push({id,type,version:def.version,title:t(def.title),parentId,data:def.createData(),layout:{x:position?.x??190+(count%3)*340,y:position?.y??170+Math.floor(count/3)*310,w:def.size.w,h:def.size.h,rotation:0}}));return id;}
  /** A new card that already holds something: a note with its text, a list with its first task. */
  addWith(type,parentId,position,{title,data}){let id;this.#together([0],()=>{id=this.add(type,parentId,position);this.update(id,{...(title?{title}:{}),data});});return id;}
  update(id,patch){this.commit(draft=>{const n=draft.nodes.find(n=>n.id===id);if(!n)return;if(patch.title!==undefined)n.title=String(patch.title).trim().slice(0,160)||t('Без названия');if(patch.data)n.data=clone(patch.data);if(patch.layout)n.layout={...n.layout,...patch.layout};});}
  setProtection(id,enabled){
    const node=this.get(id);
    if(!node||Boolean(node.pinProtected)===enabled)return;
    const setFlag=entry=>{if(enabled)entry.pinProtected=true;else delete entry.pinProtected;};
    const before=node.pinProtected;
    setFlag(node);this.#forgetJson();
    this.persist();
    if(this.error){if(before===undefined)delete node.pinProtected;else node.pinProtected=before;this.#forgetJson();this.emit();throw new Error(this.error);}
    for(const previous of [...this.history,...this.future]){
      const entry=previous.nodes.find(item=>item.id===id);
      if(entry)setFlag(entry);
    }
    this.emit();
  }
  /** Card colour: a key from core/colors.js, or '' for the default. */
  setColor(id,color){this.commit(draft=>{const n=draft.nodes.find(n=>n.id===id);if(!n)return;if(color)n.color=color;else delete n.color;});}
  /** Title bar of a card: true shows it, false hides it; `fallback` is the widget's own default (absent = that). */
  setHeader(id,shown,fallback=true){this.commit(draft=>{const n=draft.nodes.find(n=>n.id===id);if(!n)return;
    const was=n.header??fallback;
    if(shown===fallback)delete n.header;else n.header=shown;
    // The card keeps its content area: it grows by the bar's height when the bar comes back and shrinks when it goes.
    if(shown!==was)n.layout.h=Math.min(1600,Math.max(40,n.layout.h+(shown?HEADER_H:-HEADER_H)));
  });}
  /** Board background: a key from core/colors.js, or '' for the default (grey). */
  setBackground(key){this.commit(draft=>{if(key)draft.background=key;else delete draft.background;});}
  /** Theme: 'light' | 'dark', or anything else for "as in the system". */
  /** Cards: 'solid' turns the glass off; anything else means glass. */
  setCards(style){this.commit(draft=>{if(isCardStyle(style))draft.cards=style;else delete draft.cards;});}
  setTheme(mode){this.commit(draft=>{if(isThemeMode(mode))draft.theme=mode;else delete draft.theme;});}
  /** Interface language: 'en' | 'ru'; anything else means the browser language. */
  setLang(lang){const from=getLang();this.commit(draft=>{if(isLang(lang))draft.lang=lang;else delete draft.lang;retranslateNodes(draft.nodes,from,isLang(lang)?lang:browserLang());});}
  move(id,parentId,position){if(!this.canMove(id,parentId))throw new Error(t('Нельзя переместить папку внутрь самой себя.'));if(this.get(id).parentId===parentId)return;const count=this.children(parentId).length;this.commit(draft=>{const i=draft.nodes.findIndex(n=>n.id===id),n=draft.nodes[i];n.parentId=parentId;n.layout.x=position?.x??190+(count%3)*340;n.layout.y=position?.y??170+Math.floor(count/3)*310;draft.nodes.push(...draft.nodes.splice(i,1));});}
  remove(id){this.commit(draft=>{const n=draft.nodes.find(n=>n.id===id);if(!n)return;draft.nodes.filter(child=>child.parentId===id).forEach((child,i)=>{child.parentId=n.parentId;if(n.pinProtected)child.pinProtected=true;child.layout.x=n.layout.x+35*(i+1);child.layout.y=n.layout.y+35*(i+1);});draft.nodes=draft.nodes.filter(n=>n.id!==id);});}
  duplicate(id){const original=this.get(id);if(!original)return;const descendants=this.state.nodes.filter(node=>this.ancestors(node.id).some(n=>n.id===id));const map=new Map(descendants.map(node=>[node.id,crypto.randomUUID()]));this.commit(draft=>{for(const node of descendants){const n=clone(node);n.id=map.get(node.id);n.parentId=node.id===id?node.parentId:map.get(node.parentId);if(node.id===id){n.title=(n.title+t(' — копия')).slice(0,160);n.layout.x+=35;n.layout.y+=35;}draft.nodes.push(n);}});return map.get(id);}
  // Several cards at once (0.61.0): one change, so one undo takes it back.
  /** layouts: Map id → layout fields to change. */
  arrange(layouts){this.commit(draft=>{for(const n of draft.nodes){const next=layouts.get(n.id);if(next)n.layout={...n.layout,...next};}});}
  setColors(ids,color){const set=new Set(ids);this.commit(draft=>{for(const n of draft.nodes)if(set.has(n.id)){if(color)n.color=color;else delete n.color;}});}
  updateMany(changes){this.#together([...changes.keys()],id=>this.update(id,{data:changes.get(id)}));}
  removeMany(ids){this.#together(ids,id=>this.remove(id));}
  duplicateMany(ids){const copies=[];this.#together(ids,id=>copies.push(this.duplicate(id)));return copies.filter(Boolean);}
  moveMany(ids,parentId){
    const set=ids.filter(id=>this.get(id)&&this.get(id).parentId!==parentId);
    if(set.some(id=>!this.canMove(id,parentId)))throw new Error(t('Нельзя переместить папку внутрь самой себя.'));
    this.#together(set,id=>this.move(id,parentId));
  }
  // Runs single operations as one change: nothing is saved or drawn in between, and the history gets one step.
  #together(ids,run){
    const before=this.state,{history,future,listeners}=this;
    this.history=[...history];this.listeners=new Set();this.persist=()=>{};
    try{for(const id of ids)run(id);}
    catch(error){this.state=before;this.history=history;this.future=future;this.#forgetJson();throw error;}
    finally{this.listeners=listeners;delete this.persist;}
    if(this.state===before){this.history=history;return;}
    this.history=[...history,before].slice(-40);
    this.persist();this.emit();
  }
  front(id){this.commit(draft=>{const i=draft.nodes.findIndex(n=>n.id===id);if(i>=0)draft.nodes.push(...draft.nodes.splice(i,1));});}
  /** Moves a card one step among its siblings: the order in the list view and the stacking on the canvas. */
  shift(id,step){this.commit(draft=>{const node=draft.nodes.find(n=>n.id===id);if(!node)return;const siblings=draft.nodes.filter(n=>n.parentId===node.parentId),other=siblings[siblings.indexOf(node)+Math.sign(step)];if(!other)return;const a=draft.nodes.indexOf(node),b=draft.nodes.indexOf(other);draft.nodes[a]=other;draft.nodes[b]=node;});}
  undo(){if(!this.history.length)return false;this.future.push(this.state);this.state=this.history.pop();this.persist();this.emit();return true;}
  /** Puts back what undo took away; any new change forgets it. */
  redo(){if(!this.future?.length)return false;this.history.push(this.state);this.state=this.future.pop();this.persist();this.emit();return true;}
  import(input){const next=validateWorkspace(input,this.registry);this.history.push(clone(this.state));this.future=[];this.state=next;this.readOnly=false;this.persist();this.emit();}
  /** Takes a board saved by another tab or another computer. Undo history is cleared: it belongs to the old board. */
  adopt(raw){const next=validateWorkspace(JSON.parse(raw),this.registry);this.state=next;this.savedSnapshot=raw;this.readOnly=false;this.history=[];this.future=[];this.error='';this.emit();}
  export(){return JSON.stringify(this.state,null,2);}
}
export {KEY};
