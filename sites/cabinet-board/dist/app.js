import {registry} from './widgets/index.js';
import {BoardStore,KEY,isSpace} from './core/store.js';
import {CARD_COLORS,BOARD_BACKGROUNDS,BOARD_ORNAMENTS,BOARD_DOODLES,BOARD_LIVE,DEFAULT_BACKGROUND,BACKGROUND_THEME,BACKGROUND_THEME_DARK,cardColor,boardBackground} from './core/colors.js';
import {el,action,symbol} from './core/dom.js';
import {resizeRotated,clamp,normalizeAngle,boundsOf,containsPoint,nearView,fitCamera,parseZoom,snapMove,snapResize,ZOOM_MIN,ZOOM_MAX} from './core/geometry.js';
import {makeSeed} from './seed.js';
import {TEMPLATES,buildTemplate} from './core/templates.js';
import {createWidgetMenu} from './core/widget-menu.js';
import {createHoldGesture} from './core/hold-gesture.js';
import {icon} from './core/icons.js';
import {PIN_KEY,createPinDialog} from './core/pin.js';
import {openStorage} from './core/storage.js';
import {BACKUP_KEY,DAY,HOUR,backup,parseBackups} from './core/backups.js';
import {pageReminders} from './core/reminders.js';
import {PHOTO_KEY,isPhoto,preparePhoto} from './core/photo.js';
import {SYNC_STATUS_KEY} from './core/sync.js';
import {openDialog,openMenu,closeMenu,field,coarsePointer} from './core/ui.js';
import {CAMERA_KEY,createCameraMemory} from './core/camera.js';
import {setupCloud,CLOUD_KEYS} from './core/cloud.js';
import {DRIVE_STATUS_KEY,DRIVE_SETTINGS_KEY} from './core/drive.js';
import {tidy} from './core/tidy.js';
import {searchCards,filterCatalog,matchRanges} from './core/search.js';
import {findCommands,calculate} from './core/commands.js';
import {readQuickDate} from './core/quick-date.js';
import {withDue,localDayKey,MAX_TASKS} from './widgets/tasks-data.js';
import {dueLabel,repeatLabel} from './widgets/tasks.js';
import {normalizeUrl,hostOf,MAX_LINKS} from './widgets/links-data.js';
import {resultsUrl,hasEngineSearch} from './widgets/search-data.js';
import {askReminderPermission} from './core/reminders.js';
import {inExtension} from './core/chrome-sites.js';
import {createSnow} from './core/snow.js';
import {createRain} from './core/rain.js';
import {createAquarium} from './core/aquarium.js';
import {createAurora} from './core/aurora.js';
import {createStars} from './core/stars.js';
import {createFireflies} from './core/fireflies.js';
import {createClouds} from './core/clouds.js';
import {createFireplace} from './core/fireplace.js';
import {createNewYear} from './core/newyear.js';
import {createIdle} from './core/idle.js';
import {t,tk,plural,setLang,getLang,localizeDom,LANGS,browserLang} from './core/i18n.js';
import {ROOT,nestPath,createNesting} from './core/nesting.js';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
localizeDom(); // Records the static page in Russian before anything is drawn; the board's language is applied below.
const storage=await openStorage([KEY,BACKUP_KEY,PHOTO_KEY,PIN_KEY,SYNC_STATUS_KEY,CAMERA_KEY,...CLOUD_KEYS]);
const cameras=createCameraMemory(storage);
const snow=createSnow(); // The live snow background; idle unless the board's background is 'snow'.
const rain=createRain(); // Rain drops on glass; idle unless the background is 'rain'.
const aquarium=createAquarium(); // Fish in a lit tank; idle unless the background is 'aquarium'.
const aurora=createAurora(); // Northern lights over pines; idle unless the background is 'aurora'.
const stars=createStars(); // A twinkling night sky with shooting stars; idle unless the background is 'stars'.
const fireflies=createFireflies(); // Fireflies over a meadow at dusk; idle unless the background is 'fireflies'.
const clouds=createClouds(); // Clouds drifting across the sky; idle unless the background is 'clouds'.
const fireplace=createFireplace(); // A wood fire in a brick hearth; idle unless the background is 'fireplace'.
const newyear=createNewYear(); // A room with a New Year tree, gifts and garlands; idle unless the background is 'newyear'.
// With a live background the cards fade out after 10 s without the mouse moving, and come back on any move.
// Kept on screen while something is in use: a menu or window, a field being typed in, a drag or a card being edited.
const calm=createIdle({onChange:on=>document.documentElement.classList.toggle('ui-idle',on),busy:()=>document.hidden||!!drag||!!pendingMouseDrag||!!editingId||document.body.classList.contains('detail-mode')||!!document.querySelector('dialog[open],#widget-menu:not([hidden])')||!!document.activeElement?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])')});
const rememberCamera=()=>{if(!list&&!board.hidden)cameras.set(currentParent,camera,board.clientWidth,board.clientHeight);};
let cloud=null;
// The first-start window (see buildOnboarding): its mode and the background picked in it.
let onboardingMode=null,onboardingBg=null,onboardingTemplate='start'; // mode: 'first' | 'replace' | null; the template picked on the first start
// The language is saved with the board; it is read before the board is built, so even the first board speaks it.
// A board saved before languages existed is Russian; a brand-new one follows the browser.
const langOf=(raw,saved)=>raw===null||raw===undefined?browserLang():saved??'ru';
setLang((()=>{const raw=storage.getItem(KEY);try{return langOf(raw,JSON.parse(raw||'null')?.lang);}catch{return 'ru';}})());
localizeDom();
const store=new BoardStore(registry,makeSeed(),storage);
store.firstLang=getLang();
// A copy of the board once a day when it is opened (the extension's service worker also keeps one an hour while it changes).
if(!store.readOnly&&store.savedSnapshot)try{backup(storage,store.savedSnapshot,{reason:'daily',gap:DAY});}catch{}
const backupNow=reason=>{try{if(store.savedSnapshot&&!store.readOnly)backup(storage,store.savedSnapshot,{reason});}catch{}}; // Written into the board with its first save, so a new board keeps the language it started in.
storage.onWriteError=message=>{store.error=t('Не сохранено: {message}',{message});saved();};
const board=$('#board'),world=$('#world');
world.addEventListener('animationend',event=>{
  if(!event.target.matches('.widget'))return;
  const classes={materialize:'is-new','edit-enter':'edit-enter','desk-settle':'settling'};
  if(classes[event.animationName])event.target.classList.remove(classes[event.animationName]);
});
let selected=null,hand=false,space=false,drag=null,pendingMouseDrag=null,cardCleanup=[],screenCleanup=null;
// The cards drawn on the board right now: id → {frame, sig, dispose}. A card is rebuilt only when what it
// shows has changed (its signature); a change to one card, or just moving one, leaves the others as they are.
let cards=new Map();
const frameOf=id=>cards.get(id)?.frame;
let list=matchMedia('(max-width:700px)').matches,camera={x:0,y:0,z:1},currentParent=null,route={kind:'board',id:null};
let confirmAction,hasNavigated=false,inspectorVisible=false,statusTimeout;
let editingId=null,seenCards=new Set(),suppressClickUntil=0;
const unlocked=new Set(),externalProtected=new Set();
const pinDialog=createPinDialog(storage,$('#pin-dialog'),lockCards);
const lockedTitle=()=>t('Закрытая карточка');
const dragExclusions='input,textarea,select,label,[contenteditable],[data-no-card-drag],.widget-options,.card-edit-done,.unlock-card';
// On the canvas the whole face of a card closed with a PIN is its handle: drag moves it, a click asks for the PIN.
const canGrab=target=>!target.closest(dragExclusions)||!list&&!!target.closest('.widget.locked-card');
function isProtected(node){return node.pinProtected||externalProtected.has(node.id);}
function lockFor(id){return store.ancestors(id).find(node=>isProtected(node)&&!unlocked.has(node.id));}
function requirePin(title,complete,save=false){
  $('#board-options').close();
  attempt(()=>pinDialog.show(title,save,()=>attempt(complete)));
}
function unlockCard(id){
  requirePin(t('Открыть карточку'),()=>{
    for(const node of store.ancestors(id))if(isProtected(node))unlocked.add(node.id);
    if(board.hidden)navigate();
    else {
      refresh();
      frameOf(id)?.querySelector('[data-drag]')?.focus({preventScroll:true});
    }
  });
}
function lockCards(id){
  pinDialog.cancel();
  if(id)unlocked.delete(id);else unlocked.clear();
  if(drag)endDrag({pointerId:drag.pointer},true);
  for(const dialog of all('dialog[open]'))dialog.close();
  $('#move-destinations').replaceChildren();
  $('#confirm-title').textContent='';$('#confirm-text').textContent='';confirmAction=null;
  stopStatus();
  if(route.kind==='widget'||board.hidden||lockFor(route.id))navigate();
  else{finishEditing();refresh();}
}
function updatePinControls(){
  const canLock=unlocked.size>0;
  $('#pin-lock-all').hidden=!canLock;
  $('#detail-lock').hidden=!canLock;
  $('#pin-settings-label').textContent=attempt(()=>storage.getItem(PIN_KEY))?t('Изменить PIN'):t('Настроить PIN');
}
const hold=createHoldGesture({
  activate:(id,pointer)=>{
    suppressClickUntil=performance.now()+800;
    const frame=frameOf(id);
    if(list){const button=frame?.querySelector('.widget-options');if(button)cardMenu(button,id);return;}
    // A card closed with a PIN can be carried to a new place, but not opened, resized or edited.
    if(!lockFor(id))beginEditing(id,{showInspector:false});
    if(frame)startCardDrag(frame,pointer);
  },
  feedback:(id,active)=>frameOf(id)?.classList.toggle('holding',active),
});
function beginEditing(id,{showInspector=true}={}){
  if(!store.get(id)||lockFor(id))return;
  widgetMenu.close();editingId=selected=id;inspectorVisible=showInspector;highlight();inspect();
  const frame=frameOf(id);
  frame?.classList.remove('edit-enter');void frame?.offsetWidth;frame?.classList.add('edit-enter');
  frame?.querySelector('[data-drag]')?.focus({preventScroll:true});
}
function finishEditing(){hold.cancel();editingId=null;inspectorVisible=false;selected=null;inspect();highlight();}
for(const [id,name] of Object.entries({'quick-search':'search',fit:'fit',tidy:'tidy','add-widget':'plus'}))$('#'+id).querySelector('span').replaceChildren(icon(name));
for(const [id,name] of Object.entries({'board-menu':'menu',duplicate:'duplicate',front:'front',delete:'trash','pan-mode':'move','zoom-out':'minus','zoom-in':'plus'}))$('#'+id).replaceChildren(icon(name));
for(const [id,name] of Object.entries({undo:'undo','pin-settings':'lock','pin-lock-all':'lock','drive-connect':'cloud','drive-signin':'cloud','drive-disconnect':'cloud',export:'download',import:'upload',backups:'history',templates:'template'}))$('#'+id+' .menu-item-icon').replaceChildren(icon(name));
all('[data-close].icon-button').forEach(button=>button.replaceChildren(icon('close')));
const widgetMenu=createWidgetMenu((action,id,value)=>{
  if(!store.get(id)||lockFor(id))return;
  if(action==='color'){attempt(()=>store.setColor(id,cardColor(value)));return;}
  if(action==='pick'){startPicking([id]);return;}
  if(action==='lock'){lockCards(id);return;}
  if(action==='header'){const node=store.get(id);attempt(()=>store.setHeader(id,!headerShown(node),!registry.get(node.type)?.bare));return;}
  if(action==='protect'){
    requirePin(t('Защитить карточку'),()=>{
      if(!store.get(id))return;
      unlocked.delete(id);
      store.setProtection(id,true);
      lockCards(id);
    });
    return;
  }
  if(action==='unprotect'){
    requirePin(t('Снять защиту PIN'),()=>{
      store.setProtection(id,false);
      if(!externalProtected.has(id))unlocked.delete(id);
      updatePinControls();
    });
    return;
  }
  selected=id;inspect();highlight();
  if(action==='open'){openNode(id);return;}
  if(action==='rename'){renameCard(id);return;}
  if(action==='out'){moveOut(id);return;}
  if(action==='settings'){beginEditing(id,{showInspector:!coarsePointer()});return;}
  if(action==='up'||action==='down'){attempt(()=>store.shift(id,action==='up'?-1:1));frameOf(id)?.scrollIntoView({block:'nearest',behavior:'smooth'});return;}
  // On a widget screen the board is hidden: the copy is offered to open, and a deleted widget leads back.
  if(route.kind==='widget'&&action==='duplicate'){const copy=attempt(()=>store.duplicate(id));if(copy)status(t('Копия создана.'),{label:t('Открыть'),run:()=>openNode(copy)});return;}
  if(route.kind==='widget'&&action==='delete'){deleteScreen(id);return;}
  const controls={move:'#move',duplicate:'#duplicate',front:'#front',delete:'#delete'};
  if(controls[action])$(controls[action]).click();
});
function deleteScreen(id){
  const node=store.get(id);if(!node)return;
  const back=backTarget();
  if(!attempt(()=>{store.remove(id);return true;}))return;
  const mark=store.history.at(-1);selected=null;go(back);
  status(t('«{title}» — удалено.',{title:node.title}),{label:t('Отменить'),run:()=>{
    if(store.history.at(-1)!==mark){status(t('После удаления были другие изменения. Отмена по шагам — в меню.'));return;}
    store.undo();openNode(id);
  }});
}
// The widget screen has the same ⋯ menu as its card: name, colour, copy, folder, PIN, delete.
function screenMenu(button){
  const node=store.get(route.id);if(route.kind!=='widget'||!node||lockFor(node.id))return;
  selected=node.id;widgetMenu.show(button,node,{screen:true,outLabel:outLabel(node)});
}
// Takes a card out of its folder: one level up, next to the folder's own card.
function outLabel(node){
  const folder=store.get(node.parentId);if(!folder)return '';
  const up=store.get(folder.parentId);
  return up?t('Вынести в «{title}»',{title:up.title}):t('Вынести на доску');
}
// A card closed with its own PIN may be carried out of an open folder without opening it (carryLocked):
// only its place changes, and its name is not shown. A card inside a closed folder stays put.
const lockedByOther=id=>{const lock=lockFor(id);return !!lock&&lock.id!==id;};
function moveTo(id,dest,position,{carryLocked=false}={}){
  const node=store.get(id),closed=!!lockFor(id);if(!node||(carryLocked?lockedByOther(id):closed))return false;
  if(!attempt(()=>{store.move(id,dest,position);return true;}))return false;
  const mark=store.history.at(-1),target=dest?store.get(dest)?.title:null;
  selected=null;finishEditing();if(!board.hidden)renderBoard();
  const title=closed?lockedTitle():node.title;
  status(target?t('«{title}» — теперь в «{target}».',{title,target}):t('«{title}» — теперь на доске.',{title}),{label:t('Отменить'),run:()=>{
    if(store.history.at(-1)!==mark){status(t('После переноса были другие изменения. Отмена по шагам — в меню.'));return;}
    store.undo();
  }});
  return true;
}
function moveOut(id){
  const node=store.get(id),folder=store.get(node?.parentId);if(!folder||lockedByOther(id))return;
  const l=folder.layout;
  moveTo(id,folder.parentId,{x:l.x+36,y:l.y+l.h/2+node.layout.h/2+28},{carryLocked:true});
}
// A tile dragged off a folder card: it lands where it was dropped, or in the folder it was dropped on.
function dropChild(id,clientX,clientY){
  const node=store.get(id),folder=store.get(node?.parentId);if(!folder||lockedByOther(id))return;
  if(list||board.hidden||folder.parentId!==currentParent){moveOut(id);return;}
  const p=point({clientX,clientY});
  // A closed card is only set down on the board: putting it into another folder needs the PIN, as on the board.
  const target=lockFor(id)?null:store.children(currentParent).filter(n=>n.type==='folder'&&n.id!==folder.id&&!lockFor(n.id)&&store.canMove(id,n.id)&&containsPoint(n.layout,p)).at(-1);
  if(target)moveTo(id,target.id);else moveTo(id,folder.parentId,{x:clamp(p.x,-100000,100000),y:clamp(p.y,-100000,100000)},{carryLocked:true});
}
function renameCard(id){
  const node=store.get(id);if(!node)return;const isBoard=isSpace(node);
  const input=el('input',{value:node.title,maxlength:160,enterkeyhint:'done',autocomplete:'off'});
  openDialog({title:isBoard?t('Название доски'):t('Название карточки'),body:[field(t('Название'),input)],submitLabel:t('Сохранить'),onSubmit:()=>{
    const title=input.value.trim();if(!title)return t('Введи название.');
    attempt(()=>store.update(id,{title}));
    if(route.kind==='widget')heading();
  }});
  input.select();
}
// Saving is silent: a card that saves itself only hides an older message.
const QUIET_SAVE=Symbol('saved');
function stopStatus(){const toast=$('#status');clearTimeout(statusTimeout);toast.classList.remove('visible','has-action');toast.textContent='';}
// A snackbar like in Google apps: a short message and, optionally, one action such as «Отменить».
function status(text,act){
  const toast=$('#status');clearTimeout(statusTimeout);
  if(text===QUIET_SAVE){toast.classList.remove('visible','has-action');return;}
  toast.replaceChildren(el('span',{class:'toast-text'},text));
  toast.classList.toggle('has-action',!!act);
  if(act)toast.append(el('button',{type:'button',class:'toast-action',onClick:()=>{stopStatus();attempt(act.run);}},act.label||t('Отменить')));
  toast.classList.add('visible');
  if(!store.error)statusTimeout=setTimeout(()=>toast.classList.remove('visible','has-action'),act?7000:4500);
}
function attempt(operation){try{return operation();}catch(error){status(error.message);return null;}}
function updateCloudControls(){
  const box=$('#cloud-actions');box.hidden=!cloud?.available;if(box.hidden)return;
  const on=cloud.enabled(),state=cloud.status()?.state;
  $('#drive-connect').hidden=on;$('#drive-disconnect').hidden=!on;$('#drive-signin').hidden=!(on&&state==='signed-out');
}
function syncInfo(){if(cloud?.enabled())return cloud.status();if(storage.kind!=='chrome')return null;try{return JSON.parse(storage.getItem(SYNC_STATUS_KEY)||'null');}catch{return null;}}
let shownSyncProblem='';
function saved(){
  updateCloudControls();if(onboardingMode==='first')paintOnboardingSync();
  const error=store.error,sync=error?null:syncInfo(),problem=['too-big','error','signed-out'].includes(sync?.state);
  $('#save-status').textContent=t(error?'Не сохранено':sync?.state==='synced'?'Сохранено и синхронизировано':sync?.state==='pending'?'Сохранено, синхронизация…':sync?.state==='signed-out'?'Сохранено, нужен вход в Google':problem?'Сохранено только на этом устройстве':'Сохранено в браузере');
  $('#save-status').classList.toggle('error',!!error||problem);
  if(error)status(error);
  else if(problem&&sync.message!==shownSyncProblem){shownSyncProblem=sync.message;status(sync.message);}
  else if(!problem)shownSyncProblem='';
}
function parseRoute(){const parts=location.hash.slice(1).split('/').filter(Boolean);let id;try{id=decodeURIComponent(parts[1]||'');}catch{return {kind:'board',id:null};}return parts[0]==='folder'?{kind:'board',id}:parts[0]==='widget'?{kind:'widget',id}:{kind:'board',id:null};}
// Pages open through `nesting`, so the browser's Back always leads one level up (see core/nesting.js).
function go(parent=null,then){$('#board-options').close();nesting.open(parent?'#/folder/'+encodeURIComponent(parent):ROOT,then);}
function openNode(id){const node=store.get(id);if(!node)return;$('#board-options').close();nesting.open(node.type==='folder'?'#/folder/'+encodeURIComponent(id):'#/widget/'+encodeURIComponent(id));}
function disposeCard(card){for(const dispose of card.dispose)attempt(dispose);card.frame.remove();}
function disposeCards(){for(const card of cards.values())disposeCard(card);cards=new Map();}
function disposeScreen(){const dispose=screenCleanup;screenCleanup=null;if(dispose)attempt(dispose);}
function mount(result,container,screen=false){if(result?.element){container.append(result.element);if(result.dispose){if(screen)screenCleanup=result.dispose;else cardCleanup.push(result.dispose);}}else if(result instanceof Node)container.append(result);}
// update(data,{render:false}) lets a card redraw itself, so typing or ticking a box keeps focus.
let quietUpdate=false,quietId=null;
function ctx(node){return {node,registry,latest:()=>store.get(node.id)||node,
  children:id=>store.children(id).map(child=>lockFor(child.id)?{id:child.id,type:null,title:lockedTitle(),locked:true}:child),
  open:()=>openNode(node.id),openChild:id=>{if(lockFor(id))unlockCard(id);else openNode(id);},moveChildOut:id=>moveOut(id),dropChild,
  update:(data,options={})=>attempt(()=>{quietUpdate=options.render===false;quietId=node.id;try{store.update(node.id,{data});}finally{quietUpdate=false;}if(!store.error&&!options.silent)status(QUIET_SAVE);}),
  feedback:status,
  // The rest of the board, for cards that show what other cards hold (the calendar shows due tasks).
  // Cards closed with a PIN are left out. watchBoard(listener) returns a stop function.
  board:()=>store.state.nodes.filter(entry=>!lockFor(entry.id)),watchBoard:listener=>store.subscribe(listener),
  // Changes what other cards hold (Map id → data) in one undo step, and says so.
  updateCards:(changes,message)=>attempt(()=>{store.updateMany(changes);if(!store.error)status(message,undoAct(store.history.at(-1)));}),
  addTask:text=>{const quick=readQuickDate(text);captureTask(quick.due?quick:{...quick,due:localDayKey()},{show:false});},
  openCard:id=>{if(lockFor(id))unlockCard(id);else openNode(id);}};}
function sidebar(){
  const navigation=$('#navigation');
  const row=(glyph,label,run,cls='')=>el('button',{type:'button',class:'nav-button '+cls,onClick:run},el('span',{class:'menu-item-icon','aria-hidden':'true'},icon(glyph)),el('span',{},label));
  const here=route.kind==='board'?route.id:null;
  // Each board (the main one, then the extra ones) with its folders under it.
  const tree=(parentId,depth)=>store.children(parentId).filter(n=>n.type==='folder'&&!lockFor(n.id)).flatMap(folder=>{
    const button=row('folder',folder.title,()=>go(folder.id),here===folder.id?'active':'');
    button.style.paddingInlineStart=(12+Math.min(depth,6)*14)+'px';
    return [button,...tree(folder.id,depth+1)];
  });
  navigation.replaceChildren(row('board',t('Моя доска'),()=>go(),here===null&&route.kind==='board'?'active':''),...tree(null,1));
  for(const space of store.spaces()){
    if(lockFor(space.id))continue;
    const button=row('board',space.title,()=>go(space.id),here===space.id?'active':'');
    navigation.append(el('div',{class:'space-row'},button,el('button',{type:'button',class:'item-more','aria-label':t('Параметры: {title}',{title:space.title}),title:t('Параметры: {title}',{title:space.title}),onClick:()=>spaceSettings(space.id)},icon('more'))),...tree(space.id,1));
  }
  navigation.append(row('plus',t('Новая доска'),newSpace,'new-folder'),row('plus',t('Новая папка'),()=>addType('folder'),'new-folder'));
  boardTabs();
}
// Extra boards (0.40.0): tabs at the top of a board when there is more than one, Alt+1…9 to switch.
function boardTabs(){
  const tabs=$('#board-tabs'),spaces=store.spaces().filter(space=>!lockFor(space.id));
  const onTop=route.kind==='board'&&(route.id===null||isSpace(store.get(route.id)));
  tabs.hidden=!spaces.length||!onTop||board.hidden;
  if(tabs.hidden){tabs.replaceChildren();return;}
  const boards=[{id:null,title:t('Моя доска')},...spaces];
  tabs.replaceChildren(...boards.map((entry,index)=>{
    const tab=el('button',{type:'button',class:'board-tab','aria-current':entry.id===route.id?'page':null,title:index<9?`${entry.title} (Alt+${index+1})`:entry.title,onClick:()=>{if(entry.id!==route.id)go(entry.id);}},entry.title);
    if(entry.id){tab.addEventListener('dblclick',()=>spaceSettings(entry.id));tab.addEventListener('contextmenu',event=>{event.preventDefault();spaceSettings(entry.id);});}
    return tab;
  }));
  tabs.querySelector('[aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function newSpace(){
  const input=el('input',{value:'',maxlength:160,enterkeyhint:'done',autocomplete:'off',placeholder:t('Например, Работа')});
  openDialog({title:t('Новая доска'),body:[field(t('Название'),input)],submitLabel:t('Создать'),onSubmit:()=>{
    const title=input.value.trim();if(!title)return t('Введи название.');
    const id=attempt(()=>store.addSpace(title));if(id)go(id);
  }});
}
// Settings of an extra board: its name, and deleting it with everything on it (undo in the snackbar).
function spaceSettings(id){
  const space=store.get(id);if(!space)return;
  const input=el('input',{value:space.title,maxlength:160,enterkeyhint:'done',autocomplete:'off'});
  openDialog({title:t('Название доски'),body:[field(t('Название'),input)],submitLabel:t('Сохранить'),onSubmit:()=>{
    const title=input.value.trim();if(!title)return t('Введи название.');
    attempt(()=>store.update(id,{title}));sidebar();heading();
  },remove:{label:t('Удалить доску'),run:()=>{
    const node=store.get(id);if(!node)return;
    const inside=store.state.nodes.filter(n=>n.id!==id&&store.spaceOf(n.id)===id).length;
    confirm(t('Удалить доску «{title}»?',{title:node.title}),inside?t('Вместе с ней удалятся карточки: {n}. Удаление можно отменить.',{n:inside}):t('Доска пустая.'),t('Удалить'),()=>{
      const mark=store.state;attempt(()=>store.removeTree(id));
      if(route.id&&!store.get(route.id))go();else sidebar();
      status(t('«{title}» — удалено.',{title:node.title}),{label:t('Отменить'),run:()=>{if(store.history.at(-1)===mark){store.undo();go(id);}}});
    });
  }}});
}

function heading(){
  const node=route.id?store.get(route.id):null;
  const locked=lockFor(route.id);
  $('#page-title').textContent=locked?lockedTitle():route.kind==='widget'?node?.title||'':'';
  const editable=route.kind==='widget'&&!!node&&!locked;
  $('#detail-options').hidden=!editable;$('#page-title').classList.toggle('renamable',editable);
  if(editable){$('#page-title').title=t('Переименовать');$('#detail-options').setAttribute('aria-label',t('Параметры: {title}',{title:node.title}));$('#detail-content').dataset.color=cardColor(node.color);}else $('#page-title').removeAttribute('title');
  const target=store.get(backTarget()),backLabel=target&&!lockFor(target.id)?target.title:t('Моя доска');
  $('#back').replaceChildren(icon('arrow-left'));$('#back').setAttribute('aria-label',t('Назад: {title}',{title:backLabel}));$('#back').title=t('Назад: {title}',{title:backLabel});
  // Path bar of a folder: an up arrow, then the path with chevrons; the last crumb is the folder itself.
  const crumbs=$('#breadcrumbs');
  const up=el('button',{type:'button',class:'icon-button crumb-back','aria-label':t('Назад'),title:t('Назад'),onClick:()=>go(node?.parentId??null)},icon('arrow-left'));
  // Inside an extra board the path starts at that board.
  const space=node?store.spaceOf(node.id):null,spaceNode=space?store.get(space):null;
  const root=action(spaceNode?spaceNode.title:t('Моя доска'),()=>go(space),'crumb');root.dataset.dest=space||'';
  crumbs.replaceChildren(up,root);
  if(node&&!locked&&route.kind==='board')for(const ancestor of store.ancestors(node.id)){if(ancestor.id===space)continue;
    const crumb=action(ancestor.title,()=>go(ancestor.id),'crumb');if(ancestor.id!==node.id)crumb.dataset.dest=ancestor.id;else crumb.setAttribute('aria-current','page');
    crumbs.append(el('span',{class:'crumb-sep','aria-hidden':'true'},icon('chevron-right')),crumb);
  }
}
// Back from a widget screen leads one level up, to the folder or board that holds it (0.57.0),
// the same as the browser's Back.
function backTarget(){const locked=lockFor(route.id);return (locked||store.get(route.id))?.parentId??null;}
function inspect(){const node=lockFor(selected)?null:store.get(selected);$('#inspector').hidden=!inspectorVisible||!node||board.hidden;$('#item-title').value=node?.title??'';if(!node)return;$('#item-width').value=Math.round(node.layout.w);$('#item-height').value=Math.round(node.layout.h);$('#item-angle').value=Math.round(node.layout.rotation);const min=registry.minSizeOf(node);$('#item-width').min=min.w;$('#item-height').min=min.h;}
function paintCamera(){if(cards.size)sightSoon();world.style.transform=list?'':`translate(${camera.x}px,${camera.y}px) scale(${camera.z})`;world.style.setProperty('--inverse',1/camera.z);board.style.backgroundSize=`${24*camera.z}px ${24*camera.z}px`;board.style.backgroundPosition=`${camera.x}px ${camera.y}px`;if(document.activeElement!==$('#zoom-value'))$('#zoom-value').value=Math.round(camera.z*100)+'%';board.classList.toggle('hand',hand||space);snow.pan(list?0:camera.x,list?0:camera.y);aquarium.pan(list?0:camera.x,list?0:camera.y);stars.pan(list?0:camera.x,list?0:camera.y);fireflies.pan(list?0:camera.x,list?0:camera.y);clouds.pan(list?0:camera.x,list?0:camera.y);}
const SNAP_PX=8;
/**
 * Guide lines with anchor dots showing which edges or centres the card has snapped to (Ctrl held).
 * Called on every pointer move, so lines and dots are kept and only moved: a dot is created (and
 * pops in once) when a new anchor appears, and stays still while the card keeps the same alignment.
 */
function paintGuides(guides){
  let layer=world.querySelector('.snap-guides');
  if(!guides.length){layer?.remove();return;}
  if(!layer){layer=el('div',{class:'snap-guides','aria-hidden':'true'});world.append(layer);}
  const reach=14/camera.z,old=new Map([...layer.children].map(n=>[n.dataset.key,n])),next=[]; // lines run a little past the cards and fade out there
  const take=(key,cls)=>{const node=old.get(key)??el('span',{class:cls,'data-key':key});old.delete(key);next.push(node);return node;};
  for(const g of guides){
    const at=Math.round(g.at*2)/2,line=take(`l${g.axis}${at}`,'snap-guide snap-'+g.axis),from=g.from-reach+'px',size=g.to-g.from+2*reach+'px';
    Object.assign(line.style,g.axis==='x'?{left:g.at+'px',top:from,height:size}:{top:g.at+'px',left:from,width:size});
    (g.marks||[]).slice().sort((p,q)=>p-q).filter((m,i,list)=>!i||m-list[i-1]>10/camera.z).forEach((m,i)=>{
      // Keyed by order on the line, not position: the moved card's own dots slide with it instead of popping anew.
      const dot=take(`d${g.axis}${at}:${i}`,'snap-anchor');
      Object.assign(dot.style,g.axis==='x'?{left:g.at+'px',top:m+'px'}:{left:m+'px',top:g.at+'px'});
    });
  }
  for(const node of old.values())node.remove();
  next.forEach((node,i)=>{if(layer.children[i]!==node)layer.insertBefore(node,layer.children[i]??null);});
}
/** While a card is carried it is only shifted (translate): the page is not laid out again on every pointer move. */
function paintDrag(){if(drag.kind==='move'){const by=`${drag.preview.x-drag.original.x}px ${drag.preview.y-drag.original.y}px`;for(const frame of drag.frames)frame.style.translate=by;}else paintLayout(drag.frame,drag.preview);}
function paintLayout(frame,layout){frame.style.left=layout.x-layout.w/2+'px';frame.style.top=layout.y-layout.h/2+'px';frame.style.width=layout.w+'px';frame.style.height=layout.h+'px';frame.style.transform=`rotate(${layout.rotation}deg)`;}
function cardMenu(button,id,at=null){
  const node=store.get(id);if(!node||lockFor(id))return;
  const siblings=store.children(currentParent),index=siblings.findIndex(item=>item.id===id);
  selected=id;inspect();highlight();
  widgetMenu.show(button,node,{canOpen:node.type==='folder'||!!registry.get(node.type)?.renderScreen,list,first:index===0,last:index===siblings.length-1,outLabel:outLabel(node),at,header:list?null:headerShown(node)});
}
let renderedParent;
// The board's size, read when it changes and not while cards are being drawn: reading it then would lay the page out twice.
let boardSize={w:innerWidth,h:innerHeight};
function measureBoard(){if(!board.hidden)boardSize={w:board.clientWidth,h:board.clientHeight};}
/** Everything a card's face depends on. Its place, size and turn are not part of it: those are only repainted. */
const CARD_CONTROLS='a[href],button,input,textarea,select,label,summary,details,dialog,[contenteditable]:not([contenteditable=false]),[role=button],[role=checkbox],[role=link],[role=menuitem],[role=switch],[role=tab],[role=slider],[tabindex]:not([tabindex="-1"]),.transform-handle';
/** Whether the card shows its title bar: the card's own choice, else the widget's default (bare widgets start without). */
const headerShown=node=>registry.headerShown(node);
function cardSignature(node,locked){
  const inside=node.type==='folder'?store.children(node.id).map(child=>[child.id,child.type,child.title,child.color,!!lockFor(child.id)]):0;
  return JSON.stringify([locked,node.type,node.version,node.title,node.color,node.header,node.data,inside]);
}
function buildCard(node,index,locked,later=false){
  cardCleanup=[];
  let frame,fill=null;
  if(locked){
    // The card keeps its look, but blurred past reading and switched off (inert): no focus, no clicks,
    // no screen reader, no page search. A lock on top opens it with the PIN.
    const def=registry.get(node.type),veil=el('div',{class:'locked-blur','aria-hidden':'true',inert:true},
      el('header',{class:'widget-header'},el('span',{class:'widget-drag'},symbol(def?.icon),el('span',{},node.title))));
    const hidden=el('div',{class:'widget-content'});try{if(def)mount(def.renderCard(ctx(node)),hidden);}catch{}veil.append(hidden);
    frame=el('article',{class:'widget locked-card','data-id':node.id,'data-type':node.type,'data-color':cardColor(node.color),'aria-label':lockedTitle()},veil,
      el('button',{class:'unlock-card',type:'button','aria-label':lockedTitle()+'. '+t('Открыть по PIN'),title:t('Открыть по PIN'),onClick:()=>unlockCard(node.id)},el('span',{class:'lock-badge'},icon('lock'))));
  }else{
    const def=registry.get(node.type);
    frame=el('article',{class:`widget ${selected===node.id?'selected':''} ${seenCards.has(node.id)?'':'is-new'}`, 'data-id':node.id,'data-type':node.type,'data-color':cardColor(node.color),'aria-label':node.title});frame.style.setProperty('--entry-delay',Math.min(index,7)*35+'ms');
    const opensDetails = node.type === 'folder' || Boolean(def?.renderScreen);
    const dragHandle = el('button', {
      class:'widget-drag', 'data-drag':true,
      'aria-label':t(opensDetails ? 'Открыть: {title}' : 'Выбрать: {title}',{title:node.title}),
      title:node.title,
      onClick:()=>{
        if (opensDetails && editingId !== node.id) {openNode(node.id);return;}
        selected=node.id;inspect();highlight();
      },
    }, symbol(def?.icon), el('span',{},node.title));
    const options=el('button',{class:'widget-options',type:'button','aria-label':t('Параметры: {title}',{title:node.title}),'aria-haspopup':'menu','aria-controls':'widget-menu','aria-expanded':'false',onClick:event=>cardMenu(event.currentTarget,node.id)},icon('more'));
    const done=el('button',{class:'card-edit-done',type:'button',hidden:true,'aria-label':t('Закончить редактирование: {title}',{title:node.title}),onClick:finishEditing},icon('check'));
    const header=el('header',{class:'widget-header'},dragHandle,options,done);frame.append(header);
    // A click on the card opens its details; a press and move (4 px with the mouse, a long press on touch) carries it
    // instead. Controls inside the card (links, buttons, fields, checkboxes, anything focusable) keep their own click,
    // and so does a click that ends a text selection or an inner drag (those stop the click themselves).
    if(opensDetails)frame.addEventListener('click',event=>{
      if(event.defaultPrevented||event.button!==0||editingId===node.id||event.target.closest(CARD_CONTROLS))return;
      if(String(getSelection?.()??'').trim()&&frame.contains(getSelection().anchorNode))return;
      openNode(node.id);
    });
    // Any card's menu opens on a right click (not over text fields, and not where the widget has its own menu).
    frame.addEventListener('contextmenu',event=>{
      if(event.defaultPrevented||event.pointerType==='touch'||event.pointerType==='pen'||event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false])'))return;
      event.preventDefault();
      const box=frame.getBoundingClientRect(),keyboard=!event.clientX&&!event.clientY;
      cardMenu(options,node.id,keyboard?{x:box.left+12,y:box.top+12}:{x:event.clientX,y:event.clientY});
    });
    // A card without its title bar (menu → «Скрыть заголовок»; the ticker starts so). While it is being edited
    // (a long press on touch) the ⋯ and ✓ buttons float in its corner. The header stays for keyboard and screen readers.
    if(!headerShown(node))frame.classList.add('bare');
    const content=el('div',{class:'widget-content'});
    const draw=()=>{try{if(def)mount(def.renderCard(ctx(node)),content);else content.append(el('p',{class:'muted'},t('Модуль «{type}» не подключён. Данные сохранены.',{type:node.type})));}catch(error){content.append(el('p',{class:'muted'},t('Не удалось открыть виджет.')+' '+error.message));}};
    // A card beyond the edge of the screen gets its body a moment later (see drawLater); its frame is in place at once.
    if(later)fill=draw;else draw();
    frame.append(content);
    const stem=el('span',{class:'rotation-stem','aria-hidden':'true'});frame.append(stem,el('button',{class:'transform-handle rotate-handle','data-rotate':true,'aria-label':t('Повернуть: {title}',{title:node.title})}));for(const corner of ['nw','ne','se','sw'])frame.append(el('button',{class:'transform-handle resize-handle '+corner,'data-corner':corner,'aria-label':t('Изменить размер: {title}',{title:node.title})}));
  }
  const dispose=cardCleanup;cardCleanup=[];
  return {frame,dispose,fill};
}
// Cards out of sight (0.60.0). Opening a big board draws the cards on the screen first; the ones beyond its edges get
// their bodies in the browser's idle time, or at once when the board is moved towards them. Cards that stay
// out of sight are marked .far, and the browser skips their layout and painting (content-visibility in style.css).
const FAR=400; // screen pixels around the board that count as "in sight"
let idleDraw=0,sightFrame=0;
const whenIdle=globalThis.requestIdleCallback?run=>requestIdleCallback(run,{timeout:1500}):run=>setTimeout(()=>run({timeRemaining:()=>0}),40);
const inSight=(layout,margin=FAR)=>list||nearView(layout,camera,{w:boardSize.w,h:boardSize.h,margin});
function fillCard(card){
  const fill=card.fill;if(!fill)return;
  card.fill=null;cardCleanup=[];fill();card.dispose.push(...cardCleanup);cardCleanup=[];
}
function drawLater(){
  if(idleDraw||![...cards.values()].some(card=>card.fill))return;
  idleDraw=whenIdle(deadline=>{
    idleDraw=0;
    if(drag||pinch){setTimeout(drawLater,300);return;} // Not while something is being moved.
    for(const card of cards.values())if(card.fill){fillCard(card);if(deadline.timeRemaining()<3)break;}
    drawLater();
  });
}
/** Marks the cards that are out of sight and draws the bodies of those that have come into it. */
function sight(){
  cancelAnimationFrame(sightFrame);sightFrame=0;
  for(const [id,card] of cards){
    const node=store.get(id);if(!node)continue;
    const near=inSight(node.layout);
    if(near)fillCard(card);
    if(card.far===near||card.far===undefined){card.far=!near;card.frame.classList.toggle('far',!near);}
  }
}
const sightSoon=()=>{if(!sightFrame)sightFrame=requestAnimationFrame(sight);};
function renderBoard(){
  pendingMouseDrag=null;hold.cancel();widgetMenu.close();const scrolled=list?board.scrollTop:0;const children=store.children(currentParent);
  if(editingId&&!children.some(node=>node.id===editingId)){editingId=null;inspectorVisible=false;}
  board.classList.toggle('list-view',list);$('#canvas-controls').hidden=list;$('#fit').hidden=list||!children.length;$('#tidy').hidden=list||children.length<2;$('#view-canvas').setAttribute('aria-pressed',String(!list));$('#view-list').setAttribute('aria-pressed',String(list));$('#undo').disabled=!store.history.length;$('#count').textContent=cardCount(children.length);$('#board-empty').hidden=!!children.length;
  const next=new Map();let previous=null;
  for(const [index,node] of children.entries()){
    const locked=!!lockFor(node.id),sig=cardSignature(node,locked);
    let card=cards.get(node.id);
    if(!card||card.sig!==sig){
      const fresh=buildCard(node,index,locked,!inSight(node.layout));fresh.sig=sig;
      if(card){card.frame.replaceWith(fresh.frame);disposeCard(card);}
      card=fresh;
    }
    paintLayout(card.frame,node.layout);card.frame.style.zIndex=index;
    // Cards stand in the page in board order (it is the order of the list view and of the Tab key).
    const place=previous?previous.nextSibling:world.firstChild;
    if(card.frame!==place)world.insertBefore(card.frame,place);
    previous=card.frame;next.set(node.id,card);
  }
  for(const [id,card] of cards)if(!next.has(id))disposeCard(card);
  cards=next;sight();drawLater();
  seenCards=new Set(children.map(node=>node.id));highlight();inspect();paintPicked();paintCamera();saved();
  // Redrawing the list must not throw the reader back to the top.
  if(list&&scrolled&&renderedParent===currentParent)board.scrollTop=scrolled;
  renderedParent=currentParent;
}
function highlight(){all('.widget:not(.locked-card)').forEach(frame=>{const editing=frame.dataset.id===editingId;frame.classList.toggle('selected',frame.dataset.id===selected);frame.classList.toggle('editing',editing);frame.querySelector('.card-edit-done').hidden=!editing;});board.classList.toggle('editing-card',!!editingId);}
function renderScreen(){
  const node=store.get(route.id);if(!node){go();return;}
  const content=$('#detail-content');content.replaceChildren();content.dataset.color=lockFor(node.id)?'':cardColor(node.color);
  if(lockFor(node.id)){
    content.append(el('div',{class:'protected-route'},icon('lock'),action(t('Открыть по PIN'),()=>unlockCard(node.id),'button primary')));
    $('#page-title').focus({preventScroll:true});
    return;
  }
  const def=registry.get(node.type);
  try{
    if(def?.renderScreen)mount(def.renderScreen(ctx(node)),content,true);
    else content.append(el('p',{class:'empty-copy'},t('У этого виджета пока нет отдельного экрана.')));
  }catch(error){content.append(el('p',{class:'empty-copy'},t('Не удалось открыть экран: {message}',{message:error.message})));}
  $('.main').scrollTop=0;
  $('#page-title').focus({preventScroll:true});
}
function navigate(){
  pendingMouseDrag=null;hold.cancel();widgetMenu.close();inspectorVisible=false;editingId=null;seenCards.clear();
  const opening=!hasNavigated;
  if(hasNavigated)rememberCamera();hasNavigated=true;
  stopPicking();closeMenu();disposeScreen();disposeCards();$('#detail-content').replaceChildren();world.replaceChildren();route=parseRoute();selected=null;
  const node=route.id?store.get(route.id):null;if(route.id&&!node||route.kind==='board'&&node&&node.type!=='folder'){status(t('Эта папка или виджет больше не существует.'));history.replaceState({nest:(Array.isArray(history.state?.nest)?history.state.nest.slice(0,-1):[]).concat(ROOT)},'',ROOT);route={kind:'board',id:null};}
  const detail=route.kind==='widget'||!!lockFor(route.id);document.body.classList.toggle('detail-mode',detail);$('#breadcrumbs').hidden=detail||!route.id||isSpace(node);$('#board').hidden=detail;$('#detail').hidden=!detail;$('#board-toolbar').hidden=detail;$('#canvas-controls').hidden=detail||list;$('.workspace-dock').hidden=detail;
  heading();sidebar();inspect();updatePinControls();
  if(detail)renderScreen();else{currentParent=route.id;if(opening)seenCards=new Set(store.children(currentParent).map(node=>node.id));restoreCamera();}saved(); // A new tab shows its cards at once; moving between boards keeps the entry motion.
  if(revealAfterNavigate){const id=revealAfterNavigate;revealAfterNavigate=null;if(!detail)requestAnimationFrame(()=>requestAnimationFrame(()=>showCard(id)));}
}
// The board background is part of the saved board: it follows undo, import and sync.
// The theme is saved with the board too, so it follows sync; theme.js keeps a copy on the device
// only to paint the first frame in the right colours before the board is loaded.
function applyBoardTheme(){if(!store.savedSnapshot)return; // Nothing saved yet: the device choice stands.
  const mode=store.state.theme||'auto',theme=window.cabinetTheme;if(theme&&theme.mode!==mode)theme.set(mode);}
// Glass cards (translucent, blurred) are the default; 'solid' in the board turns them off and follows sync.
// theme.js paints the first frame from a copy kept on this device.
function applyCards(){
  const style=store.state.cards==='solid'?'solid':'glass';document.documentElement.dataset.cards=style;
  try{if(style==='solid')localStorage.setItem('cabinet-board:cards','solid');else localStorage.removeItem('cabinet-board:cards');}catch{}
  all('#cards-switch button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.cards===style)));
}
let paintedPhoto=null;
function paintBackground(){
  applyBoardTheme();
  // While the first-start window is open, the background picked there is shown as a preview.
  const key=boardBackground(onboardingMode==='first'&&onboardingBg?onboardingBg:store.state.background);
  // Your own photo lives on this device only: without it here, the default background is shown.
  const photo=key==='photo'?storage.getItem(PHOTO_KEY):null,shown=key==='photo'&&!isPhoto(photo)?DEFAULT_BACKGROUND:key;
  if(key==='photo'&&isPhoto(photo)&&paintedPhoto!==photo){document.documentElement.style.setProperty('--photo',`url("${photo}")`);paintedPhoto=photo;}
  if(key!=='photo'&&paintedPhoto){document.documentElement.style.removeProperty('--photo');paintedPhoto=null;}
  document.documentElement.dataset.bg=shown;snow.set(key==='snow');rain.set(key==='rain');aquarium.set(key==='aquarium');aurora.set(key==='aurora');stars.set(key==='stars');fireflies.set(key==='fireflies');clouds.set(key==='clouds');fireplace.set(key==='fireplace');newyear.set(key==='newyear');calm.set(BOARD_LIVE.some(([k])=>k===shown));
  const theme=window.cabinetTheme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',(theme?.theme==='dark'?BACKGROUND_THEME_DARK:BACKGROUND_THEME)[shown]);
  all('#theme-switch button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.themeMode===(theme?.mode||'auto'))));
  applyCards();
  all('#bg-swatches .swatch,#bg-ornaments .swatch,#bg-doodles .swatch,#bg-live .swatch,#bg-photo .swatch').forEach(button=>{const on=button.dataset.bg===key;button.setAttribute('aria-pressed',String(on));button.replaceChildren(...(on?[icon('check')]:[]));});
}
// Menu → View → Board background: one row at a time, by kind. The menu opens on the kind now on the board.
const bgKind=key=>key==='photo'?'photo':BOARD_LIVE.some(([k])=>k===key)?'live':BOARD_ORNAMENTS.some(([k])=>k===key)?'ornaments':BOARD_DOODLES.some(([k])=>k===key)?'doodles':'plain';
function showBgTab(tab){$('#bg-picker').dataset.tab=tab;all('#bg-tabs button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.tab===tab)));}
all('#bg-tabs button').forEach(button=>button.onclick=()=>showBgTab(button.dataset.tab));
// Interface language: saved with the board like the theme, so it follows sync. Names stay in their own language.
$('#lang-switch').replaceChildren(...LANGS.map(([key,label])=>el('button',{type:'button','data-lang':key,lang:key,'aria-pressed':String(key===getLang()),onClick:()=>attempt(()=>store.setLang(key))},label)));
function paintLang(){try{localStorage.setItem('cabinet-board:lang',getLang());}catch{}all('#lang-switch button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.lang===getLang())));paintShortcuts();}
// Keyboard shortcuts are named only in the tooltips of their buttons.
const mod=/Mac|iPhone|iPad/.test(navigator.platform||'')?'⌘':'Ctrl+';
function paintShortcuts(){for(const [id,label,keys,aria] of [['add-widget','Добавить','N','N'],['fit','Показать всё','F','F'],['quick-search','Найти',mod+'K','Control+K /'],['undo','Отменить последнее изменение',mod+'Z','Control+Z']]){const button=$('#'+id);if(!button)continue;button.title=`${t(label)} (${keys})`;button.setAttribute('aria-keyshortcuts',aria);}}
paintShortcuts();
/** Switches the page to the board's language. True when it changed: then everything drawn is drawn again. */
function applyLang(){
  const changed=setLang(langOf(store.savedSnapshot,store.state.lang));paintLang();if(!changed)return false;
  relocalize();
  return true;
}
function relocalize(){localizeDom();buildSwatches();buildCatalog();updateFullscreen();updatePinControls();if($('#onboarding').open)buildOnboarding();}
const bgSwatch=([key,label])=>el('button',{type:'button',class:'swatch','data-bg':key,title:t(label),'aria-label':t('Фон: {name}',{name:t(label)}),'aria-pressed':'false',onClick:()=>attempt(()=>store.setBackground(key))});
function buildSwatches(){
$('#bg-swatches').replaceChildren(...BOARD_BACKGROUNDS.map(bgSwatch));
$('#bg-ornaments').replaceChildren(...BOARD_ORNAMENTS.map(bgSwatch));
$('#bg-doodles').replaceChildren(...BOARD_DOODLES.map(bgSwatch));
$('#bg-live').replaceChildren(...BOARD_LIVE.map(bgSwatch));
buildPhotoRow();
}
// Menu → View → Your own photo: choose a picture (kept on this device), replace it or take it away.
function buildPhotoRow(){
  const photo=storage.getItem(PHOTO_KEY),has=isPhoto(photo);
  const pick=()=>$('#photo-file').click();
  const parts=[];
  if(has){
    const swatch=bgSwatch(['photo','Своё фото']);swatch.classList.add('photo-swatch');swatch.style.backgroundImage=`url("${photo}")`;
    parts.push(swatch,el('button',{type:'button',class:'text-button',onClick:pick},t('Заменить')),
      el('button',{type:'button',class:'text-button',onClick:()=>{
        try{storage.removeItem(PHOTO_KEY);}catch{}
        if(store.state.background==='photo')attempt(()=>store.setBackground(''));
        buildPhotoRow();paintBackground();
      }},t('Убрать')));
  }else parts.push(el('button',{type:'button',class:'button photo-pick',onClick:pick},t('Выбрать фото…')));
  $('#bg-photo').replaceChildren(...parts);
}
$('#photo-file').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  let url;
  try{url=await preparePhoto(file);}catch(error){status(error.message==='size'?t('Фото слишком большое.'):t('Не удалось открыть это изображение.'));return;}
  try{storage.setItem(PHOTO_KEY,url);}catch{status(t('Не хватило места в браузере для этого фото.'));return;}
  buildPhotoRow();
  // On the first start the board does not exist yet: the photo becomes the background picked in that window.
  if(onboardingMode==='first'){onboardingBg='photo';try{sessionStorage.setItem(ONBOARDING_BG_KEY,'photo');}catch{}buildOnboarding();paintBackground();return;}
  if(store.state.background==='photo')paintBackground();else attempt(()=>store.setBackground('photo'));
  status(t('Фото стоит на фоне. Оно хранится только на этом устройстве.'));
};
buildSwatches();
all('#theme-switch button').forEach(button=>{button.onclick=()=>attempt(()=>store.setTheme(button.dataset.themeMode));});
all('#cards-switch button').forEach(button=>{button.onclick=()=>attempt(()=>store.setCards(button.dataset.cards));});
// Boards saved before 0.20.2 kept the theme only on the device: move that choice into the board once.
if(store.state.theme===undefined&&store.savedSnapshot&&!store.readOnly&&['light','dark'].includes(window.cabinetTheme?.mode)){store.setTheme(window.cabinetTheme.mode);store.history.pop();}
window.addEventListener('cabinet-theme',paintBackground);
paintBackground();
function refresh(){
  if(applyLang()){paintBackground();navigate();return;}
  paintBackground();
  sidebar();heading();updatePinControls();$('#undo').disabled=!store.history.length;
  if(!board.hidden&&!lockFor(route.id)){
    if(!quietUpdate)renderBoard();
    else{ // The card has redrawn itself: remember what it shows now, so the next change elsewhere leaves it alone.
      const card=cards.get(quietId),node=store.get(quietId);if(card&&node)card.sig=cardSignature(node,!!lockFor(node.id));
    }
  }
  saved();
}
store.subscribe(refresh);
const nesting=createNesting({win:window,pathOf:hash=>nestPath(hash,id=>store.ancestors(id)),render:navigate});
function restoreCamera(){
  measureBoard();
  const saved=list?null:cameras.get(currentParent,board.clientWidth,board.clientHeight);
  // A board or folder seen for the first time opens at 100% around its cards; zoomed out only when they do not fit.
  camera=saved||{x:0,y:0,z:1};renderBoard();if(!saved)requestAnimationFrame(()=>fit(1));
}
function cardCount(count){return count+' '+plural(count,'карточка|карточки|карточек');}
/** «Показать всё»: every card on screen, zoomed in up to 200%. max=1 is the first view of a board: never above 100%. */
function fit(max=ZOOM_MAX){
  if(list||board.hidden)return;
  const w=board.clientWidth,h=board.clientHeight,phone=w<700;
  // The dock (shelf) sits at the bottom centre on the board, breadcrumbs at the top: keep cards clear of them.
  camera=fitCamera(boundsOf(store.children(currentParent)),{w,h,...viewInsets(),pad:phone?12:24,max});
  paintCamera();rememberCamera();
}
function zoom(factor,x,y){zoomTo(camera.z*factor,x,y);}
function zoomTo(target,x=board.clientWidth/2,y=board.clientHeight/2){const z=clamp(target,ZOOM_MIN,ZOOM_MAX),wx=(x-camera.x)/camera.z,wy=(y-camera.y)/camera.z;camera={z,x:x-wx*z,y:y-wy*z};paintCamera();rememberCamera();}
function point(event){const r=board.getBoundingClientRect();return {x:(event.clientX-r.left-camera.x)/camera.z,y:(event.clientY-r.top-camera.y)/camera.z};}
let addSpot=null; // where the field's menu was opened: the next card added goes there
function addType(type,spot=addSpot){addSpot=null;$('#board-options').close();const onScreen=route.kind==='widget',parent=onScreen?(store.get(route.id)?.parentId??null):currentParent;const pos=list||onScreen?undefined:spot??{x:(board.clientWidth/2-camera.x)/camera.z,y:(board.clientHeight/2-camera.y)/camera.z};const id=attempt(()=>store.add(type,parent,pos));if(!id)return;selected=id;$('#catalog').close();if(onScreen)go(parent);else renderBoard();if(list)requestAnimationFrame(()=>frameOf(id)?.scrollIntoView({block:'center',behavior:'smooth'}));}
let catalogItems;
// The catalog in groups; a widget not named here goes to the last group.
const CATALOG_GROUPS=[[tk('Дела и заметки'),['tasks','day','note','kanban','daily','focus']],[tk('Время и даты'),['today','calendar','countdown','clock','analog','hebrew']],[tk('Информация'),['search','weather','currency','rss','ticker','savings']],[tk('Сайты и папки'),['links','sites','bookmarks','folder']]];
let catalogHeads=[];
function buildCatalog(){
  const defs=registry.list(),groupOf=def=>{const i=CATALOG_GROUPS.findIndex(([,types])=>types.includes(def.type));return i<0?CATALOG_GROUPS.length-1:i;};
  catalogItems=new Map(defs.map(def=>[def,
    el('button',{class:'catalog-item','data-type':def.type,onClick:()=>addType(def.type)},
      symbol(def.icon),el('strong',{},t(def.catalogTitle||def.title)),el('p',{},t(def.description)))]));
  catalogHeads=[];const parts=[];
  CATALOG_GROUPS.forEach(([title,types],index)=>{
    const members=defs.filter(def=>groupOf(def)===index).sort((a,b)=>(types.indexOf(a.type)+1||99)-(types.indexOf(b.type)+1||99));
    if(!members.length)return;
    const head=el('h3',{class:'catalog-group'},t(title));catalogHeads.push([head,members]);
    parts.push(head,...members.map(def=>catalogItems.get(def)));
  });
  catalogItems=new Map(catalogHeads.flatMap(([,members])=>members).map(def=>[def,catalogItems.get(def)]));
  $('#catalog-grid').replaceChildren(...parts);
}
buildCatalog();
all('.search-box-icon').forEach(span=>span.replaceChildren(icon('search')));
// Catalog filter: narrows the widget list as you type; Enter adds the first one left.
function filterCatalogView(){const shown=new Set(filterCatalog([...catalogItems.keys()],$('#catalog-filter').value));for(const [def,item] of catalogItems)item.hidden=!shown.has(def);for(const [head,members] of catalogHeads)head.hidden=!members.some(def=>shown.has(def));$('#catalog-empty').hidden=shown.size>0;return shown;}
$('#catalog-filter').oninput=filterCatalogView;
$('#catalog-filter').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();const first=[...filterCatalogView()][0];if(first)addType(first.type);}};
function openCatalog(){$('#catalog-filter').value='';filterCatalogView();$('#catalog').showModal();if(coarsePointer())$('#catalog-filter').blur();else $('#catalog-filter').focus();}
$('#add-widget').onclick=$('#empty-add').onclick=openCatalog;

// ───────── Search over the cards ─────────
// Looks through every board and folder by title and by what the cards hold. Cards closed with a PIN
// (and everything inside them) are left out. Choosing a result takes you to its board and shows the card.
let searchFound=[],searchActive=0,revealAfterNavigate=null;
function marked(text,query){
  const out=[];let at=0;
  for(const [start,end] of matchRanges(text,query)){if(start>at)out.push(text.slice(at,start));out.push(el('mark',{},text.slice(start,end)));at=end;}
  if(at<text.length)out.push(text.slice(at));
  return out;
}
// Besides cards the line knows commands (0.62.0): add a widget, change the look, go somewhere; and it writes things
// down: the typed text becomes a task (with its date, if one is named), a note, a shortcut or a web search.
const cardOption=query=>({node,path,text})=>({icon:node.type==='folder'?'folder':registry.get(node.type)?.icon,title:marked(node.title,query),
  text:text?marked(text,query):null,path:[t('Моя доска'),...path].join(' › '),run:()=>revealCard(node.id)});
const closing=run=>()=>{$('#search-dialog').close();$('#search-input').value='';run();};
function commands(){
  const onBoard=route.kind==='board'&&!board.hidden,many=onBoard&&!list&&store.children(currentParent).length>1,mode=store.state.theme||'auto';
  const look=(keywords,icon,title,run)=>({icon,title,keywords,run:closing(()=>attempt(run))});
  return [
    many?look(t('выровнять сетка упорядочить'),'tidy',t('Навести порядок'),()=>tidyBoard()):null,
    ...registry.list().map(def=>look(t('виджет карточка')+' '+t(def.description),def.icon,t('Добавить: {name}',{name:t(def.catalogTitle||def.title)}),()=>addType(def.type))),
    look('','board',t('Моя доска'),()=>go()),
    look('','plus',t('Новая доска'),newSpace),
    mode==='dark'?null:look(t('ночь оформление'),'moon',t('Тёмная тема'),()=>store.setTheme('dark')),
    mode==='light'?null:look(t('день оформление'),'sun',t('Светлая тема'),()=>store.setTheme('light')),
    mode==='auto'?null:look(t('оформление'),'sliders',t('Тема как в системе'),()=>store.setTheme('')),
    store.state.cards==='solid'?look(t('оформление'),'template',t('Стеклянные карточки'),()=>store.setCards('glass')):look(t('оформление'),'template',t('Непрозрачные карточки'),()=>store.setCards('solid')),
    ...[...BOARD_LIVE,...BOARD_BACKGROUNDS,...BOARD_ORNAMENTS,...BOARD_DOODLES].map(([key,label])=>look(BOARD_LIVE.some(([k])=>k===key)?t('живой обои'):t('обои'),'image',t('Фон: {name}',{name:t(label)}),()=>store.setBackground(key))),
    onBoard&&!list?look('','fit',t('Показать всё'),()=>fit()):null,
    onBoard?look('','select',t('Выбрать все карточки'),pickAll):null,
    onBoard?look(t('вид'),list?'board':'tasks',list?t('Показать доской'):t('Показать списком'),()=>$(list?'#view-canvas':'#view-list').click()):null,
    $('#fullscreen').hidden?null:look('','expand',t('На весь экран'),()=>$('#fullscreen').click()),
    unlocked.size?look('PIN','lock',t('Заблокировать карточки'),()=>lockCards()):null,
    look(t('копия экспорт файл'),'download',t('Сохранить копию в файл'),()=>$('#export').click()),
    look(t('копия восстановить'),'history',t('Резервные копии'),()=>$('#backups').click()),
    look('','template',t('Шаблоны досок'),()=>$('#templates').click()),
    look(t('настройки'),'menu',t('Меню'),openBoardMenu),
    look(t('клавиатура помощь'),'keyboard',t('Горячие клавиши'),showKeys),
  ].filter(Boolean);
}
/** Where a new task goes: the tasks card of this board, else any open one, else a card made for it. */
function tasksCard(){
  const open=store.state.nodes.filter(node=>node.type==='tasks'&&!lockFor(node.id)&&node.data.items.length<MAX_TASKS);
  return open.find(node=>node.parentId===currentParent)??open[0]??null;
}
const linksCard=()=>store.state.nodes.find(node=>node.type==='links'&&node.parentId===currentParent&&!lockFor(node.id)&&node.data.items.length<MAX_LINKS)??null;
const fieldSpot=()=>list||board.hidden?undefined:{x:(board.clientWidth/2-camera.x)/camera.z,y:(board.clientHeight/2-camera.y)/camera.z};
const homeOf=()=>route.kind==='widget'?store.get(route.id)?.parentId??null:currentParent;
/** What was written down is shown for a moment, with a way to take it back. */
function captured(id,text,{show=true}={}){
  const mark=store.history.at(-1);
  if(show&&route.kind==='board'&&store.get(id)?.parentId===currentParent)requestAnimationFrame(()=>showCard(id,{stay:true}));
  status(text,undoAct(mark));return more=>status(text.replace(/\.?$/,'. ')+more,undoAct(mark));
}
function captureTask(quick,options){
  let card=tasksCard();const item=withDue({id:crypto.randomUUID(),text:quick.text,done:false},quick.due,quick.time,quick.repeat);
  const allowed=quick.time?askReminderPermission():null;
  const id=attempt(()=>card?(store.update(card.id,{data:{...card.data,items:[item,...card.data.items]}}),card.id):store.addWith('tasks',homeOf(),fieldSpot(),{data:{items:[item]}}));
  if(!id)return;
  const tell=captured(id,item.due?t('Задача добавлена: {due}',{due:dueLabel(item)}):t('Задача добавлена.'),options);
  allowed?.then(granted=>{if(!granted)tell(t('Браузер не разрешил уведомления: напоминание не появится.'));});
}
function captureNote(text,spot=fieldSpot()){const id=attempt(()=>store.addWith('note',homeOf(),spot,{data:{body:text.slice(0,100000)}}));if(id)captured(id,t('Заметка создана.'));}
function captureLink(url,title='',spot=fieldSpot()){
  const card=linksCard(),item={title:(title||hostOf(url)||url).slice(0,200),url};
  if(card?.data.items.some(entry=>entry.url===url)){showCard(card.id,{stay:true});status(t('Эта ссылка уже есть на доске.'));return;}
  const id=attempt(()=>card?(store.update(card.id,{data:{...card.data,items:[...card.data.items,item]}}),card.id):store.addWith('links',homeOf(),spot,{data:{items:[item]}}));
  if(id)captured(id,t('Ссылка сохранена: {title}.',{title:item.title}));
}
function captureOptions(text){
  const quick=readQuickDate(text),card=tasksCard(),url=normalizeUrl(text),sum=calculate(text),options=[];
  if(sum!==null){const shown=new Intl.NumberFormat(document.documentElement.lang||undefined,{maximumFractionDigits:10}).format(sum);
    options.push({first:true,icon:'calculator',title:['= '+shown],path:t('Enter — скопировать'),run:closing(()=>navigator.clipboard?.writeText(String(sum)).then(()=>status(t('Скопировано: {text}',{text:shown})),()=>{}))});}
  if(url)options.push({icon:'open',title:[t('Открыть {site}',{site:hostOf(url)})],path:url,run:closing(()=>location.assign(url))},{icon:'links',title:[t('Сохранить ссылку')],path:url,run:closing(()=>captureLink(url))});
  else options.push(
    {icon:'tasks',title:[t('Добавить задачу')],text:[quick.text],path:[quick.due?dueLabel({due:quick.due,time:quick.time||undefined}):'',repeatLabel(quick.repeat),card?card.title:t('Новая карточка')].filter(Boolean).join(' · '),run:closing(()=>captureTask(quick))},
    {icon:'note',title:[t('Создать заметку')],text:[text],run:closing(()=>captureNote(text))});
  options.push({icon:'search',title:[hasEngineSearch()?t('Искать в интернете'):t('Искать в Google')],text:[text],run:closing(()=>{
    if(hasEngineSearch())chrome.search.query({text,disposition:'CURRENT_TAB'});else location.assign(resultsUrl(text));})});
  return options;
}
function searchOption(option,index){
  return el('div',{class:'search-result',role:'option',id:'search-option-'+index,'aria-selected':String(index===searchActive),
    onPointerdown:event=>event.preventDefault(),onClick:option.run},
    symbol(option.icon),
    el('span',{class:'search-result-text'},
      el('strong',{class:'search-result-title'},...option.title),
      option.text?el('span',{class:'search-result-snippet'},...option.text):null,
      option.path?el('span',{class:'search-result-path'},option.path):null));
}
function paintSearchActive(){
  const input=$('#search-input');
  all('#search-results .search-result').forEach((option,index)=>option.setAttribute('aria-selected',String(index===searchActive)));
  const active=$('#search-option-'+searchActive);
  if(active){input.setAttribute('aria-activedescendant',active.id);active.scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');
}
const SEARCH_CARDS=6;let searchAll=false;
function runSearch(){
  const input=$('#search-input'),query=input.value.trim(),groups=[];
  if(query){
    const found=searchCards(store.state.nodes,query,{skip:node=>!!lockFor(node.id),limit:60}),shown=searchAll?found:found.slice(0,SEARCH_CARDS),rows=shown.map(cardOption(query));
    if(found.length>shown.length)rows.push({icon:'chevron-down',title:[t('Показать ещё {n}',{n:found.length-shown.length})],run:()=>{searchAll=true;const at=searchActive;runSearch();searchActive=at;paintSearchActive();}});
    const known=findCommands(commands(),query).map(command=>({...command,title:marked(command.title,query)})),write=captureOptions(query);
    groups.push(['',write.filter(option=>option.first)],[t('Карточки'),rows],[t('Команды'),known],[t('Быстрая запись'),write.filter(option=>!option.first)]);
  }else{
    const all=commands(),pick=[t('Навести порядок'),t('Добавить: {name}',{name:t('Заметка')}),t('Добавить: {name}',{name:t('Задачи')}),t('Тёмная тема'),t('Светлая тема'),t('Меню'),t('Горячие клавиши')];
    groups.push([t('Команды'),pick.map(title=>all.find(command=>command.title===title)).filter(Boolean).slice(0,6).map(command=>({...command,title:[command.title]}))]);
  }
  searchFound=[];searchActive=0;
  $('#search-results').replaceChildren(...groups.filter(([,options])=>options.length).flatMap(([title,options])=>[
    title?el('div',{class:'search-group',role:'presentation'},title):null,
    ...options.map(option=>{searchFound.push(option);return searchOption(option,searchFound.length-1);})]).filter(Boolean));
  input.setAttribute('aria-expanded',String(searchFound.length>0));
  $('#search-note').textContent='';$('#search-note').hidden=true;
  paintSearchActive();
}
/** The keys and mouse gestures of the board, in one small window. */
function showKeys(){
  const rows=[[mod+'K, /',t('Найти, выполнить команду, записать мысль')],['N',t('Добавить карточку')],['F',t('Показать всё')],[mod+'Z, '+mod+'Shift+Z',t('Отменить и вернуть')],[mod+'V',t('Вставить на доску текст или ссылку')],
    ['Shift+'+t('клик'),t('Выбрать несколько карточек')],['Shift+'+t('мышь'),t('Обвести карточки рамкой')],[mod+'A',t('Выбрать все карточки')],['Delete',t('Удалить выбранные')],
    [t('Пробел')+'+'+t('мышь'),t('Двигать поле')],[mod+t('колесо'),t('Менять масштаб')],['Ctrl',t('Прилипание к соседним карточкам при перемещении')],['Alt+1…9',t('Перейти на другую доску')],['Esc',t('Закрыть, снять выделение, назад')]];
  if(inExtension())rows.push(['Alt+Shift+S',t('Сохранить открытую страницу на доску')]);
  openDialog({title:t('Горячие клавиши'),submitLabel:null,className:'keys-dialog',body:[el('dl',{class:'keys-list'},rows.map(([keys,label])=>el('div',{},el('dt',{},...keys.split(', ').flatMap((combo,i)=>[i?' ':null,el('kbd',{},combo)])),el('dd',{},label))))]});
}
function openSearch(){
  if(document.querySelector('dialog[open]:not(#search-dialog)'))return;
  const dialog=$('#search-dialog'),input=$('#search-input');
  if(!dialog.open)dialog.showModal();
  searchAll=false;runSearch();input.focus();input.select();
}
$('#quick-search').onclick=()=>{$('#board-options').close();openSearch();};
$('#search-input').oninput=()=>{searchAll=false;runSearch();};
$('#search-input').onkeydown=event=>{
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){if(!searchFound.length)return;event.preventDefault();searchActive=(searchActive+(event.key==='ArrowDown'?1:-1)+searchFound.length)%searchFound.length;paintSearchActive();}
  else if(event.key==='Enter'){event.preventDefault();searchFound[searchActive]?.run();}
};
/** Brings the board that holds the card on screen, centres the card on it and lights it up for a moment. */
function revealCard(id){
  const node=store.get(id);if(!node||lockFor(id))return;
  $('#search-dialog').close();$('#search-input').value='';
  const parent=node.parentId??null;
  if(route.kind==='board'&&currentParent===parent&&!board.hidden){showCard(id);return;}
  revealAfterNavigate=id;go(parent);
}
function seenWhole(frame){
  const a=board.getBoundingClientRect(),b=frame.getBoundingClientRect(),inset=viewInsets();
  return camera.z>=.5&&b.left>=a.left&&b.right<=a.right&&b.top>=a.top+inset.top&&b.bottom<=a.bottom-inset.bottom;
}
function viewInsets(){
  const area=board.getBoundingClientRect(),h=board.clientHeight,dock=$('.workspace-dock').getBoundingClientRect(),low=dock.top>area.top+h/2;
  const top=['#breadcrumbs','#board-tabs'].map(id=>$(id)).find(item=>!item.hidden),crumbs=top?top.getBoundingClientRect().bottom-area.top:0;
  return {top:Math.min(Math.max(low?0:dock.bottom-area.top,crumbs,0),h/3),bottom:low?Math.min(Math.max(area.bottom-dock.top,0),h/3):0};
}
/** With `stay`, the camera keeps still when the card can already be seen whole. */
function showCard(id,{stay=false}={}){
  const node=store.get(id);if(!node)return;
  selected=id;inspect();highlight();
  const frame=frameOf(id);if(!frame)return;
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  if(list)frame.scrollIntoView({block:'center',behavior:calm?'auto':'smooth'});
  else if(!(stay&&seenWhole(frame))){
    // Show the card whole: at 100–125 %, or smaller when it does not fit.
    const w=board.clientWidth,h=board.clientHeight,phone=w<700;
    const target=fitCamera(boundsOf([node]),{w,h,...viewInsets(),pad:phone?16:48,max:Math.max(Math.min(camera.z,1.25),1)});
    if(!calm){world.classList.add('camera-glide');clearTimeout(showCard.timer);showCard.timer=setTimeout(()=>world.classList.remove('camera-glide'),450);}
    camera=target;paintCamera();rememberCamera();
  }
  frame.querySelector('.search-flash')?.remove();
  const flash=el('span',{class:'search-flash','aria-hidden':'true'});
  flash.addEventListener('animationend',()=>flash.remove());frame.append(flash);
}
// ───────── Several cards at once (0.61.0) ─────────
// Shift+click, Shift+drag over the field, Ctrl+A or «Выбрать несколько» in a card's menu pick cards; the bar at the bottom
// acts on all of them, and dragging one carries the group. Cards closed with a PIN cannot be picked.
let picked=new Set(),picking=false; // picking: chosen from the menu, so a plain tap picks too
const pickable=id=>!!store.get(id)&&store.get(id).parentId===currentParent&&!lockFor(id);
function togglePicked(id){if(!pickable(id))return;if(!picked.delete(id))picked.add(id);if(!picked.size)picking=false;paintPicked();}
function startPicking(ids){finishEditing();picking=true;picked=new Set(ids.filter(pickable));paintPicked();}
function stopPicking(){if(!picked.size&&!picking)return;picking=false;picked=new Set();paintPicked();}
function pickAll(){finishEditing();picked=new Set(store.children(currentParent).map(node=>node.id).filter(pickable));picking=coarsePointer();paintPicked();}
const shifted=(ids,dx,dy)=>new Map(ids.map(id=>{const l=store.get(id).layout;return [id,{x:clamp(l.x+dx,-100000,100000),y:clamp(l.y+dy,-100000,100000)}];}));
function movePicked(ids,dest){
  const target=dest?store.get(dest)?.title:t('Моя доска');
  if(!attempt(()=>{store.moveMany(ids,dest);return true;}))return;
  const mark=store.history.at(-1);stopPicking();
  status(t('Перемещено: {cards} → {title}',{cards:cardCount(ids.length),title:target}),undoAct(mark));
}
/** «Отменить» in the snackbar, while the change it names is still the last one. */
const undoAct=mark=>({label:t('Отменить'),run:()=>{if(store.history.at(-1)!==mark){status(t('После этого были другие изменения. Отмена по шагам — в меню.'));return;}store.undo();}});
function paintPicked(){
  for(const id of picked)if(!pickable(id))picked.delete(id);
  for(const [id,card] of cards)card.frame.classList.toggle('picked',picked.has(id));
  const bar=$('#selection-bar'),on=(picked.size>0||picking)&&!board.hidden;
  document.body.classList.toggle('picking',on);board.classList.toggle('picking',picking);
  if(!on){bar.hidden=true;bar.replaceChildren();return;}
  const n=picked.size,ids=[...picked];
  const tool=(glyph,label,run,{danger=false,least=1}={})=>{const button=el('button',{type:'button',class:'icon-button'+(danger?' danger':''),'aria-label':label,title:label,disabled:n<least},icon(glyph));button.onclick=()=>run(button);return button;};
  const focused=bar.contains(document.activeElement)?[...bar.children].indexOf(document.activeElement):-1;
  bar.replaceChildren(
    tool('close',t('Снять выделение'),stopPicking,{least:0}),
    el('span',{class:'selection-count',role:'status'},n?cardCount(n):t('Выберите карточки')),
    tool('palette',t('Цвет карточек'),button=>openMenu(button,{title:t('Цвет карточек'),items:[],colors:{label:t('Цвет карточек'),current:null,pick:color=>attempt(()=>store.setColors(ids,color))}})),
    ...(list?[]:[tool('tidy',t('Навести порядок'),()=>tidyBoard(ids),{least:2})]),
    tool('folder',t('Переместить в папку…'),()=>chooseFolder(ids)),
    tool('duplicate',t('Дублировать'),()=>{const copies=attempt(()=>store.duplicateMany(ids));if(copies){picked=new Set(copies);paintPicked();}}),
    tool('trash',t('Удалить'),()=>{
      if(!attempt(()=>{store.removeMany(ids);return true;}))return;
      const mark=store.history.at(-1);stopPicking();status(t('Удалено: {cards}.',{cards:cardCount(n)}),undoAct(mark));
    },{danger:true}));
  bar.hidden=false;if(focused>=0)bar.children[focused]?.focus({preventScroll:true});
}
function marquee(event){
  const p=point(event),from=drag.from,left=Math.min(p.x,from.x),right=Math.max(p.x,from.x),top=Math.min(p.y,from.y),bottom=Math.max(p.y,from.y);
  if(!drag.box){drag.box=el('div',{class:'marquee','aria-hidden':'true'});world.append(drag.box);}
  Object.assign(drag.box.style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'});
  picked=new Set([...drag.base,...store.children(currentParent).filter(node=>{const b=boundsOf([node]);return b.left<right&&b.right>left&&b.top<bottom&&b.bottom>top;}).map(node=>node.id).filter(pickable)]);
  for(const [id,card] of cards)card.frame.classList.toggle('picked',picked.has(id));
}
/** «Навести порядок»: even columns, equal gaps (core/tidy.js). The cards glide to their new places. */
function tidyBoard(ids=null){
  if(list||board.hidden)return;
  const nodes=store.children(currentParent).filter(node=>!ids||ids.includes(node.id));if(nodes.length<2)return;
  finishEditing();
  const layouts=tidy(nodes.map(node=>({id:node.id,layout:node.layout,min:registry.minSizeOf(node)})),{aspect:ids?1.4:boardSize.w/Math.max(1,boardSize.h)});
  const before=store.state;
  glide(world);attempt(()=>store.arrange(layouts));
  if(store.state===before){status(t('Здесь уже порядок.'));return;}
  if(!ids){world.classList.add('camera-glide');clearTimeout(showCard.timer);showCard.timer=setTimeout(()=>world.classList.remove('camera-glide'),450);fit(1);}
  const mark=store.history.at(-1);
  status(t('Карточки выровнены.'),{label:t('Отменить'),run:()=>{glide(world);undoAct(mark).run();}});
}
function glide(node){if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;node.classList.add('tidying');clearTimeout(glide.timer);glide.timer=setTimeout(()=>node.classList.remove('tidying'),520);}
// The dock rests as a small pill: a mouse opens it by hovering (CSS), a finger or pen by a first tap that only opens it.
{const dock=$('.workspace-dock');let swallow=false;
  const open=()=>dock.classList.add('open'),shut=()=>dock.classList.remove('open');
  dock.addEventListener('pointerdown',event=>{swallow=event.pointerType!=='mouse'&&!dock.classList.contains('open');if(swallow)open();},true);
  dock.addEventListener('click',event=>{if(swallow){swallow=false;event.preventDefault();event.stopPropagation();return;}setTimeout(shut,0);},true);
  $('.dock-hotspot').addEventListener('pointerdown',event=>{if(event.pointerType!=='mouse')open();});
  document.addEventListener('pointerdown',event=>{if(!dock.contains(event.target)&&!event.target.closest?.('.dock-hotspot'))shut();},true);
  document.addEventListener('keydown',event=>{if(event.key==='Escape')shut();});
}
$('#catalog').addEventListener('close',()=>{addSpot=null;});
$('#board-menu').onclick=openBoardMenu;
function openBoardMenu(){showBgTab(bgKind(boardBackground(store.state.background)));$('#board-options').showModal();}
$('#pin-settings').onclick=()=>requirePin(t('Изменить PIN'),()=>status(t('PIN сохранён.')),true);
$('#pin-lock-all').onclick=$('#detail-lock').onclick=()=>lockCards();
$('#detail-lock').replaceChildren(icon('lock'));
function updateFullscreen(){const active=!!document.fullscreenElement,button=$('#fullscreen');button.setAttribute('aria-pressed',String(active));button.title=active?t('Выйти из полноэкранного режима (Esc)'):'';button.querySelector('.quick-action-icon').replaceChildren(icon(active?'collapse':'expand'));button.querySelector('.quick-action-label').textContent=active?t('Обычный экран'):t('На весь экран');}
$('#fullscreen').hidden=!document.documentElement.requestFullscreen||coarsePointer()||matchMedia('(display-mode: standalone)').matches;
$('#fullscreen').onclick=async()=>{$('#board-options').close();try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else status(t('Полноэкранный режим недоступен в этом браузере. На компьютере можно использовать F11.'));}catch{status(t('Браузер не разрешил полноэкранный режим. Открой доску в отдельном браузере или используй F11.'));}updateFullscreen();};
document.addEventListener('fullscreenchange',updateFullscreen);updateFullscreen();
let lastBoardSize;
new ResizeObserver(()=>{measureBoard();sightSoon();if(board.hidden||list){lastBoardSize=null;return;}const next={w:board.clientWidth,h:board.clientHeight};if(lastBoardSize){camera.x+=(next.w-lastBoardSize.w)/2;camera.y+=(next.h-lastBoardSize.h)/2;paintCamera();}lastBoardSize=next;}).observe(board);
all('[data-close]').forEach(button=>button.onclick=()=>button.closest('dialog').close());
all('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}}));
$('#view-canvas').onclick=()=>{list=false;$('#board-options').close();restoreCamera();};$('#view-list').onclick=()=>{list=true;$('#board-options').close();renderBoard();};
$('#zoom-in').onclick=()=>zoom(1.2);
// The zoom value can be typed: 150, 150% or 1.5x. Enter applies it, Esc puts the current value back.
{const field=$('#zoom-value'),show=()=>{field.value=Math.round(camera.z*100)+'%';},apply=()=>{const z=parseZoom(field.value);if(z===null){show();status(t('Масштаб — число от {min} до {max} %.',{min:ZOOM_MIN*100,max:ZOOM_MAX*100}));return;}zoomTo(z);show();};
field.onfocus=()=>{field.value=String(Math.round(camera.z*100));field.select();};
field.onchange=apply;field.onblur=show;
field.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();apply();field.select();}else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();show();field.blur();}else if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.preventDefault();zoomTo((Math.round(camera.z*100)+(event.key==='ArrowUp'?10:-10))/100);field.value=String(Math.round(camera.z*100));field.select();}};}$('#zoom-out').onclick=()=>zoom(1/1.2);$('#fit').onclick=()=>{fit();$('#board-options').close();};$('#tidy').onclick=()=>{$('#board-options').close();tidyBoard();};$('#pan-mode').hidden=coarsePointer();$('#pan-mode').onclick=()=>{hand=!hand;$('#pan-mode').setAttribute('aria-pressed',String(hand));$('#board-options').close();paintCamera();};
$('#undo').onclick=()=>{attempt(()=>store.undo());if(selected&&!store.get(selected)){selected=null;inspect();}$('#board-options').close();status(t('Последнее изменение отменено.'));};
$('#close-inspector').onclick=finishEditing;
$('#item-title').onchange=e=>attempt(()=>store.update(selected,{title:e.target.value}));
for(const [id,key] of [['item-width','w'],['item-height','h'],['item-angle','rotation']])$('#'+id).onchange=e=>{const node=store.get(selected),value=e.target.valueAsNumber;if(!node||!Number.isFinite(value)){inspect();return;}const min=registry.minSizeOf(node);attempt(()=>store.update(selected,{layout:{[key]:key==='rotation'?normalizeAngle(value):clamp(value,min[key],1600)}}));};
$('#duplicate').onclick=()=>{selected=attempt(()=>store.duplicate(selected));renderBoard();};$('#front').onclick=()=>attempt(()=>store.front(selected));
function confirm(title,text,label,operation){$('#confirm-title').textContent=title;$('#confirm-text').textContent=text;$('#confirm-action').textContent=label;confirmAction=operation;$('#confirm-dialog').showModal();}
$('#confirm-action').onclick=()=>{const operation=confirmAction;$('#confirm-dialog').close();attempt(operation);};
// Like every other delete in the app: at once, with «Отменить» in the snackbar.
$('#delete').onclick=()=>{
  const node=store.get(selected);if(!node)return;
  const inside=node.type==='folder'&&store.children(node.id).length;
  if(!attempt(()=>{store.remove(node.id);return true;}))return;
  const mark=store.history.at(-1);selected=null;finishEditing();renderBoard();
  status(t(inside?'«{title}» — удалено. Карточки из папки остались на доске.':'«{title}» — удалено.',{title:node.title}),{label:t('Отменить'),run:()=>{
    if(store.history.at(-1)!==mark){status(t('После удаления были другие изменения. Отмена по шагам — в меню.'));return;}
    store.undo();
  }});
};
$('#move').onclick=()=>{if(store.get(selected))chooseFolder([selected]);};
function chooseFolder(ids){
  const holder=$('#move-destinations'),here=store.get(ids[0])?.parentId;
  const destinations=[{id:null,title:t('Моя доска')},...store.state.nodes.filter(n=>n.type==='folder'&&!lockFor(n.id)&&ids.every(id=>store.canMove(id,n.id)))];
  holder.replaceChildren(...destinations.map(dest=>{
    const button=action(dest.id?store.ancestors(dest.id).map(n=>n.title).join(' / '):dest.title,()=>{
      $('#move-dialog').close();
      if(ids.length>1){movePicked(ids,dest.id);return;}
      attempt(()=>store.move(ids[0],dest.id));selected=null;renderBoard();status(t('Карточка перемещена: {title}.',{title:dest.title}));
    },'destination');
    button.disabled=dest.id===here;return button;
  }));
  $('#move-dialog').showModal();
}
$('#back').onclick=()=>go(backTarget());
$('#detail-options').replaceChildren(icon('more'));
$('#detail-options').onclick=event=>screenMenu(event.currentTarget);
$('#page-title').onclick=()=>{if(route.kind==='widget'&&store.get(route.id)&&!lockFor(route.id))renameCard(route.id);};
function exportBoard(){
  let content=store.export();if(store.readOnly){try{content=storage.getItem(KEY)||content;}catch{}}
  const url=URL.createObjectURL(new Blob([content],{type:'application/json'})),a=el('a',{href:url,download:'cabinet-board-'+new Date().toISOString().slice(0,10)+'.json'});
  a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);status(t('Копия доски экспортирована.'));
}
$('#export').onclick=()=>attempt(()=>{
  if(storage.getItem(PIN_KEY)||store.state.nodes.some(isProtected))requirePin(t('Подтвердить экспорт'),exportBoard);
  else exportBoard();
});
// Menu → Data → Backups: the copies kept on this device, newest first; one tap puts a copy back (and that can be undone).
const backupDate=at=>new Intl.DateTimeFormat(document.documentElement.lang||undefined,{weekday:'short',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).format(new Date(at));
const BACKUP_LABELS={daily:'при открытии',auto:'автоматически',sync:'перед изменением с другого устройства',import:'перед загрузкой из файла',restore:'перед восстановлением',template:'перед сменой шаблона'};
function showBackups(){
  const holder=$('#backup-list'),list=parseBackups(storage.getItem(BACKUP_KEY));
  holder.replaceChildren(...(list.length?list.map(entry=>{
    const button=el('button',{type:'button',class:'destination backup-entry',onClick:()=>restoreBackup(entry)},
      el('span',{class:'backup-when'},backupDate(entry.at)),
      el('span',{class:'backup-meta'},cardCount(entry.cards||0)+' · '+t(BACKUP_LABELS[entry.reason]||BACKUP_LABELS.auto)));
    button.disabled=entry.json===store.savedSnapshot;if(button.disabled)button.title=t('Такая же, как сейчас');
    return button;
  }):[el('p',{class:'backups-empty'},t('Копий пока нет. Первая появится после изменений на доске.'))]));
  $('#board-options').close();$('#backups-dialog').showModal();
}
function restoreBackup(entry){
  let data;try{data=JSON.parse(entry.json);}catch{status(t('Копия повреждена.'));return;}
  confirm(t('Восстановить копию?'),t('Доска станет такой, как {date}. Текущую доску сохраню отдельной копией.',{date:backupDate(entry.at)}),t('Восстановить'),()=>{
    if(!attempt(()=>{backupNow('restore');disposeScreen();unlocked.clear();store.import(data);return true;}))return;
    $('#backups-dialog').close();selected=null;go(null,()=>fit(1));
    const mark=store.history.at(-1);
    status(t('Копия восстановлена.'),{label:t('Отменить'),run:()=>{if(store.history.at(-1)===mark){store.undo();navigate();}}});
  });
}
$('#backups').onclick=()=>{if(storage.getItem(PIN_KEY)||store.state.nodes.some(isProtected))requirePin(t('Резервные копии'),showBackups);else showBackups();};
$('#import').onclick=()=>$('#import-file').click();$('#import-file').onchange=async event=>{const file=event.target.files[0];event.target.value='';if(!file)return;if(file.size>5*1024*1024){status(t('Файл слишком большой. Максимум — 5 МБ.'));return;}try{const data=JSON.parse(await file.text());confirm(t('Заменить текущую доску?'),t('Текущая доска будет заменена. Замену можно отменить в этой вкладке.'),t('Импортировать'),()=>{backupNow('import');disposeScreen();unlocked.clear();store.import(data);selected=null;go(null,()=>fit(1));status(t('Доска импортирована.'));});}catch(error){status(t('Не удалось прочитать файл: {message}',{message:error.message}));}};
// Two fingers on the board: pinch to zoom and move the field at the same time.
const touches=new Map();let pinch=null;
function pinchFrame(){const [a,b]=[touches.get(pinch.a),touches.get(pinch.b)],r=board.getBoundingClientRect();return {d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top};}
function endPinch(){if(!pinch)return;pinch=null;board.classList.remove('panning','dragging');suppressClickUntil=performance.now()+400;rememberCamera();}
board.addEventListener('pointerdown',event=>{
  if(event.pointerType!=='touch')return;
  touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(list||pinch||touches.size!==2||drag)return;
  pendingMouseDrag=null;hold.cancel();widgetMenu.close();
  const [a,b]=[...touches.keys()];pinch={a,b};pinch.start=pinchFrame();pinch.camera={...camera};
  board.classList.add('panning','dragging');event.preventDefault();
},true);
function releaseTouch(event){if(!touches.delete(event.pointerId))return;if(pinch&&(event.pointerId===pinch.a||event.pointerId===pinch.b))endPinch();}
document.addEventListener('pointerup',releaseTouch,true);document.addEventListener('pointercancel',releaseTouch,true);
board.addEventListener('pointerdown',event=>{
  if(!event.isPrimary){hold.cancel();return;}
  suppressClickUntil=0;
  const frame=event.target.closest('.widget');
  if(!frame){if(editingId)finishEditing();return;}
  if(editingId&&editingId!==frame.dataset.id)finishEditing();
  if(event.button!==0||event.pointerType==='mouse'||hand||space||editingId===frame.dataset.id||(list&&lockFor(frame.dataset.id))||!canGrab(event.target)||event.target.closest('.transform-handle'))return;
  hold.start(event.pointerId,event.clientX,event.clientY,frame.dataset.id);
},true);
document.addEventListener('pointerdown',event=>{if(!event.isPrimary){pendingMouseDrag=null;hold.cancel();if(drag)endDrag({pointerId:drag.pointer},drag.kind!=='pan');}},true);
document.addEventListener('pointerup',event=>{
  if(pendingMouseDrag?.pointerId===event.pointerId)pendingMouseDrag=null;
  if(hold.end(event.pointerId))suppressClickUntil=performance.now()+600;
},true);
document.addEventListener('pointercancel',event=>{
  if(pendingMouseDrag?.pointerId===event.pointerId)pendingMouseDrag=null;
  hold.cancel();
},true);
// Shift+click picks a card; while cards are being picked on a touch screen, any tap on a card does.
board.addEventListener('click',event=>{
  const frame=event.target.closest('.widget');
  if(!frame||performance.now()<suppressClickUntil||!(picking||event.shiftKey&&!event.target.closest('a[href],input,textarea,select')))return;
  event.preventDefault();event.stopImmediatePropagation();togglePicked(frame.dataset.id);
},true);
board.addEventListener('click',event=>{if(performance.now()<suppressClickUntil){suppressClickUntil=0;event.preventDefault();event.stopImmediatePropagation();}},true);
board.addEventListener('contextmenu',event=>{
  const frame=event.target.closest('.widget');
  if(!frame){if(!event.target.closest('button')){event.preventDefault();if(event.pointerType!=='touch')boardMenu(event);}return;}
  if(!event.target.closest('input,textarea'))event.preventDefault();
});
/** The field's own menu: a right click where there is no card. */
function boardMenu(event){
  const at={x:event.clientX,y:event.clientY},spot=list?null:point(event),count=store.children(currentParent).length;
  openMenu(board,{at,title:t('Доска'),items:[
    {label:t('Добавить карточку'),icon:'plus',run:()=>{addSpot=spot;openCatalog();}},
    {label:t('Новая заметка'),icon:'note',run:()=>addType('note',spot)},
    count>1&&!list?{label:t('Навести порядок'),icon:'tidy',run:()=>tidyBoard()}:null,
    count?{label:t('Выбрать все карточки'),icon:'select',run:()=>pickAll()}:null,
    count&&!list?{label:t('Показать всё'),icon:'fit',run:()=>fit()}:null,
    {label:t('Фон доски'),icon:'image',run:()=>{openBoardMenu();$('#bg-picker').scrollIntoView({block:'center'});}},
  ]});
}
board.addEventListener('dragstart',event=>{if(event.target.closest('.widget'))event.preventDefault();});
board.addEventListener('scroll',()=>hold.cancel(),true);
function startCardDrag(frame,event,handle=null){
  const node=store.get(frame.dataset.id),locked=!!lockFor(frame.dataset.id);if(!node||drag||locked&&handle)return;
  const p=point(event);if(!locked)selected=node.id;
  drag={pointer:event.pointerId,startX:event.clientX,startY:event.clientY,p,kind:handle?(handle.dataset.rotate!==undefined?'rotate':'resize'):'move',id:node.id,frame,locked,original:{...node.layout},preview:{...node.layout}};
  // A picked card carries the whole group with it.
  drag.group=drag.kind==='move'&&picked.size>1&&picked.has(node.id)?[...picked].filter(id=>store.get(id)):[node.id];
  drag.frames=drag.group.map(frameOf).filter(Boolean);
  if(drag.kind==='resize'){drag.sx=handle.dataset.corner.includes('e')?1:-1;drag.sy=handle.dataset.corner.includes('s')?1:-1;}
  if(drag.kind==='rotate')drag.startAngle=Math.atan2(p.y-node.layout.y,p.x-node.layout.x)*180/Math.PI;
  try{board.setPointerCapture(event.pointerId);}catch{drag=null;return;}
  for(const item of drag.frames)item.classList.add('dragging-card');board.classList.add('dragging');document.body.classList.toggle('carrying-card',drag.kind==='move'&&!!currentParent);
  (handle||frame.querySelector('[data-drag]'))?.focus({preventScroll:true});highlight();$('#inspector').hidden=true;
  return true;
}
board.addEventListener('pointerdown',event=>{
  if(list||drag||!event.isPrimary||event.button>1||!canGrab(event.target)||event.target.closest('.board-empty'))return;
  const frame=event.target.closest('.widget'),handle=event.target.closest('.transform-handle');
  if(!frame&&event.shiftKey&&event.pointerType==='mouse'&&event.button===0){
    // Shift and drag over the empty field: a frame that picks the cards it touches.
    board.setPointerCapture(event.pointerId);
    drag={pointer:event.pointerId,startX:event.clientX,startY:event.clientY,kind:'marquee',base:new Set(picked),from:point(event)};
    event.preventDefault();return;
  }
  if(!frame||hand||space||event.button===1){
    board.setPointerCapture(event.pointerId);
    drag={pointer:event.pointerId,startX:event.clientX,startY:event.clientY,kind:'pan',camera:{...camera}};
    board.classList.add('panning','dragging');$('#pan-mode').focus({preventScroll:true});
  }else if(event.pointerType==='mouse'&&!handle){
    // Leave the original click alone until the pointer actually moves.
    pendingMouseDrag={frame,pointerId:event.pointerId,clientX:event.clientX,clientY:event.clientY};
    return;
  }else if((!handle&&editingId!==frame.dataset.id)||!startCardDrag(frame,event,handle))return;
  hold.cancel();event.preventDefault();
});
document.addEventListener('pointermove',event=>{
  const touch=touches.get(event.pointerId);
  if(touch){touch.x=event.clientX;touch.y=event.clientY;}
  if(pinch){
    if(event.pointerId!==pinch.a&&event.pointerId!==pinch.b)return;
    const now=pinchFrame(),from=pinch.start,c=pinch.camera,z=clamp(c.z*now.d/from.d,ZOOM_MIN,ZOOM_MAX);
    camera={z,x:now.x-(from.x-c.x)/c.z*z,y:now.y-(from.y-c.y)/c.z*z};paintCamera();return;
  }
  hold.move(event.pointerId,event.clientX,event.clientY);
  const pending=pendingMouseDrag;
  if(pending?.pointerId===event.pointerId){
    if(!(event.buttons&1)||!pending.frame.isConnected){pendingMouseDrag=null;return;}
    if(Math.hypot(event.clientX-pending.clientX,event.clientY-pending.clientY)<4)return;
    pendingMouseDrag=null;
    if(!startCardDrag(pending.frame,pending))return;
  }
  if(!drag||drag.pointer!==event.pointerId)return;
  if(drag.kind==='pan'){camera.x=drag.camera.x+event.clientX-drag.startX;camera.y=drag.camera.y+event.clientY-drag.startY;paintCamera();return;}
  if(drag.kind==='marquee'){marquee(event);return;}
  if(dragCard(event))dropTargets(event);
},{passive:true});
/** Anchors (snapping to other cards' edges and centres) work only while Ctrl (⌘ on a Mac) is held. */
const snapping=event=>event.ctrlKey||event.metaKey;
/** Places the card being moved, resized or turned under the pointer; false when the card is gone. */
function dragCard(event){
  const p=point(event),l=drag.original,node=store.get(drag.id);if(!node)return false;
  drag.last={clientX:event.clientX,clientY:event.clientY,shiftKey:event.shiftKey};
  const others=()=>store.children(currentParent).filter(n=>!drag.group.includes(n.id)).map(n=>n.layout);
  let guides=[];
  if(drag.kind==='move'){
    drag.preview={...l,x:clamp(l.x+p.x-drag.p.x,-100000,100000),y:clamp(l.y+p.y-drag.p.y,-100000,100000)};
    if(snapping(event)){const snap=snapMove(drag.preview,others(),SNAP_PX/camera.z);drag.preview=snap.layout;guides=snap.guides;}
  }
  if(drag.kind==='resize'){
    const min=registry.minSizeOf(node);
    drag.preview=resizeRotated(l,p,drag.sx,drag.sy,min,event.shiftKey);
    if(snapping(event)){const snap=snapResize(drag.preview,others(),SNAP_PX/camera.z,drag.sx,drag.sy,min,event.shiftKey);drag.preview=snap.layout;guides=snap.guides;}
  }
  if(drag.kind==='rotate'){let a=l.rotation+Math.atan2(p.y-l.y,p.x-l.x)*180/Math.PI-drag.startAngle;if(event.shiftKey)a=Math.round(a/15)*15;drag.preview={...l,rotation:normalizeAngle(a)};}
  paintGuides(guides);
  board.classList.toggle('snapping',drag.kind!=='rotate'&&snapping(event));
  return true;
}
/** Pressing or letting go of Ctrl mid-drag turns the anchors on or off without waiting for the pointer to move. */
function resnap(event){
  if(event.key!=='Control'&&event.key!=='Meta'||!drag||!drag.last||!['move','resize'].includes(drag.kind))return;
  const ctrl=event.type==='keydown'||(event.key==='Control'?event.metaKey:event.ctrlKey);
  dragCard({...drag.last,ctrlKey:ctrl,metaKey:false});paintDrag();
}
document.addEventListener('keydown',resnap);document.addEventListener('keyup',resnap);
function dropTargets(event){
  const p=point(event);
  paintDrag();if(drag.marked){drag.marked.classList.remove('drop-target');drag.marked=null;}drag.target=null;drag.crumb=undefined;
  if(drag.kind==='move'&&!drag.locked&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)>8){const target=store.children(currentParent).filter(n=>n.type==='folder'&&!lockFor(n.id)&&!drag.group.includes(n.id)&&drag.group.every(id=>store.canMove(id,n.id))&&containsPoint(n.layout,p)).at(-1);if(target){drag.target=target.id;drag.marked=frameOf(target.id)||null;drag.marked?.classList.add('drop-target');}
    // Inside a folder the path at the top takes cards too: drop one on «Моя доска» to carry it out.
    const crumb=currentParent?all('#breadcrumbs .crumb[data-dest]').find(button=>{const r=button.getBoundingClientRect();return event.clientX>=r.left-8&&event.clientX<=r.right+8&&event.clientY>=r.top-8&&event.clientY<=r.bottom+8;}):null;
    if(crumb&&drag.group.every(id=>store.canMove(id,crumb.dataset.dest||null))){drag.marked?.classList.remove('drop-target');drag.target=null;drag.crumb=crumb.dataset.dest||null;crumb.classList.add('drop-target');drag.marked=crumb;}}
}
function endDrag(event,cancel=false){
  if(!drag||drag.pointer!==event.pointerId)return;const d=drag;drag=null;
  paintGuides([]);
  hold.cancel();board.classList.remove('panning','dragging','snapping');document.body.classList.remove('carrying-card');for(const frame of d.frames??[]){frame.classList.remove('dragging-card');frame.style.translate='';}d.marked?.classList.remove('drop-target');
  if(board.hasPointerCapture(event.pointerId))board.releasePointerCapture(event.pointerId);
  if(d.kind==='marquee'){d.box?.remove();if(cancel){picked=d.base;}paintPicked();return;}
  if(d.kind==='pan'){if(!cancel&&picked.size&&Math.hypot(camera.x-d.camera.x,camera.y-d.camera.y)<4)stopPicking();if(cancel)camera=d.camera;paintCamera();rememberCamera();return;}
  const changed=Object.keys(d.original).some(key=>d.original[key]!==d.preview[key]);
  suppressClickUntil=performance.now()+600;
  if(!cancel&&changed&&d.group.length>1){
    all('.drop-target').forEach(frame=>frame.classList.remove('drop-target'));
    if(d.crumb!==undefined)movePicked(d.group,d.crumb);
    else if(d.target)movePicked(d.group,d.target);
    else{const dx=d.preview.x-d.original.x,dy=d.preview.y-d.original.y;attempt(()=>store.arrange(shifted(d.group,dx,dy)));}
    return;
  }
  if(!cancel&&changed&&d.crumb!==undefined){
    all('.drop-target').forEach(frame=>frame.classList.remove('drop-target'));
    const folder=store.get(currentParent),near=folder&&folder.parentId===d.crumb?{x:folder.layout.x+36,y:folder.layout.y+folder.layout.h/2+d.original.h/2+28}:undefined;
    moveTo(d.id,d.crumb,near);
  }else if(!cancel&&changed){
    if(d.target){
      const moved=attempt(()=>{store.move(d.id,d.target);return true;});
      if(moved){selected=null;status(t('Карточка перемещена в папку.'));}
    }else attempt(()=>store.update(d.id,{layout:d.preview}));
  }
  // A saved layout re-renders through the store subscription. A cancelled or
  // stationary hold keeps its existing card so the lift can unwind in place.
  if(d.frame.isConnected){
    paintLayout(d.frame,store.get(d.id)?.layout??d.original);
    if(!cancel&&changed)d.frame.classList.add('settling');
    all('.drop-target').forEach(frame=>frame.classList.remove('drop-target'));
  }else{
    const frame=frameOf(d.id);
    frame?.classList.add('settling');
    frame?.querySelector('[data-drag]')?.focus({preventScroll:true});
  }
  inspect();
}
board.addEventListener('pointerup',event=>endDrag(event));board.addEventListener('pointercancel',event=>endDrag(event,true));board.addEventListener('lostpointercapture',event=>endDrag(event,true));
// Paste or drop on the field (0.62.0): an address joins the shortcuts, any other text becomes a note.
function takeText(text,title,spot){
  const clean=String(text??'').trim();if(!clean)return false;
  const url=/^https?:\/\/\S+$/i.test(clean)?normalizeUrl(clean):null;
  if(url)captureLink(url,title,spot);else captureNote(clean,spot);
  return true;
}
document.addEventListener('paste',event=>{
  if(route.kind!=='board'||board.hidden||document.querySelector('dialog[open]')||event.target.closest?.('input,textarea,select,[contenteditable]'))return;
  if(takeText(event.clipboardData?.getData('text/plain'),'',undefined))event.preventDefault();
});
const carriesText=event=>!event.target.closest?.('input,textarea')&&[...event.dataTransfer?.types??[]].some(type=>type==='text/uri-list'||type==='text/plain');
board.addEventListener('dragover',event=>{if(carriesText(event)){event.preventDefault();event.dataTransfer.dropEffect='copy';}});
board.addEventListener('drop',event=>{
  if(!carriesText(event))return;event.preventDefault();
  const data=event.dataTransfer,link=data.getData('text/uri-list').split('\n').find(line=>line&&!line.startsWith('#'))?.trim();
  const name=link?/<a\b[^>]*>([^<]{1,200})/i.exec(data.getData('text/html')||'')?.[1]?.trim()??'':'';
  takeText(link||data.getData('text/plain'),name&&!/^https?:/i.test(name)?name:'',list?undefined:point(event));
});
// While the wheel zooms, .zooming lets glass cards drop their blur (style.css): re-blurring every card each frame is costly.
let zoomRest=0;
board.addEventListener('wheel',event=>{if(list||drag||!event.ctrlKey&&!event.metaKey)return;event.preventDefault();board.classList.add('zooming');clearTimeout(zoomRest);zoomRest=setTimeout(()=>board.classList.remove('zooming'),200);const r=board.getBoundingClientRect();zoom(Math.exp(-event.deltaY*.006),event.clientX-r.left,event.clientY-r.top);},{passive:false});
document.addEventListener('keydown',event=>{
  // Ctrl+K (⌘K) anywhere, or "/" outside a text field: find a card.
  if((event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&event.code==='KeyK'||event.key==='/'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.target.closest('input,textarea,select,[contenteditable]')&&!document.querySelector('dialog[open]')){
    if(!document.querySelector('dialog[open]:not(#search-dialog)')){event.preventDefault();openSearch();return;}
  }
  if(event.key==='Escape'&&!document.querySelector('dialog[open]')){pendingMouseDrag=null;hold.cancel();if(editingId){event.preventDefault();if(drag)endDrag({pointerId:drag.pointer},true);finishEditing();return;}}
  if(event.target.matches('input,textarea,select')||document.querySelector('dialog[open]'))return;
  if(event.code==='Space'&&route.kind==='board'&&!list&&!event.target.closest('button,a')){event.preventDefault();space=true;paintCamera();}
  if(event.key==='Escape'&&route.kind==='widget'){event.preventDefault();$('#back').click();return;}
  if(event.key==='Escape'){if(drag)endDrag({pointerId:drag.pointer},true);stopPicking();selected=null;hand=false;space=false;$('#pan-mode').setAttribute('aria-pressed','false');inspect();highlight();paintCamera();}
  // Ctrl+Z undoes, Ctrl+Shift+Z or Ctrl+Y puts it back. Keys by code, so they work in any keyboard layout.
  if((event.ctrlKey||event.metaKey)&&!event.altKey&&route.kind==='board'&&(event.code==='KeyZ'||event.code==='KeyY')){event.preventDefault();const back=event.code==='KeyY'||event.shiftKey;attempt(()=>{if(back?store.redo():store.undo())status(t(back?'Изменение возвращено.':'Последнее изменение отменено.'));});return;}
  if(event.altKey&&!event.ctrlKey&&!event.metaKey&&/^Digit[1-9]$/.test(event.code)){const boards=[null,...store.spaces().filter(space=>!lockFor(space.id)).map(space=>space.id)],target=boards[Number(event.code.slice(5))-1];if(target!==undefined&&boards.length>1){event.preventDefault();go(target);return;}}
  if((event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&event.code==='KeyA'&&route.kind==='board'){event.preventDefault();pickAll();return;}
  if(picked.size&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.target.closest('#selection-bar,.widget-menu')){
    if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();$('#selection-bar .danger').click();return;}
    if(!list&&event.key.startsWith('Arrow')){event.preventDefault();const step=event.shiftKey?1:10,by={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];attempt(()=>store.arrange(shifted([...picked],...by)));return;}
  }
  // N adds a widget, F shows the whole board (the buttons name these keys in their tooltips).
  if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey&&route.kind==='board'&&!event.target.closest('[contenteditable]')){
    if(event.code==='KeyN'){event.preventDefault();$('#add-widget').click();return;}
    if(event.code==='KeyF'&&!list&&store.children(currentParent).length){event.preventDefault();fit();return;}
  }
  const frame=event.target.closest('.widget');if(list||!frame||editingId!==frame.dataset.id||!event.key.startsWith('Arrow'))return;event.preventDefault();const node=store.get(frame.dataset.id),step=event.shiftKey?10:1,dx=event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0,dy=event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0;selected=node.id;const cls=event.target.className;const patch=event.target.dataset.rotate!==undefined?{rotation:normalizeAngle(node.layout.rotation+(dx||-dy))}:event.target.dataset.corner?{w:clamp(node.layout.w+dx,registry.minSizeOf(node).w,1600),h:clamp(node.layout.h+dy,registry.minSizeOf(node).h,1600)}:{x:node.layout.x+dx,y:node.layout.y+dy};attempt(()=>store.update(node.id,{layout:patch}));const matching=frameOf(node.id);matching?.querySelector(cls.includes('rotate-handle')?'.rotate-handle':cls.includes('resize-handle')?'.resize-handle':'[data-drag]')?.focus({preventScroll:true});
});
document.addEventListener('keyup',event=>{if(event.code==='Space'){space=false;paintCamera();}});window.addEventListener('blur',()=>{touches.clear();endPinch();pendingMouseDrag=null;hold.cancel();space=false;if(drag)endDrag({pointerId:drag.pointer},true);paintCamera();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pendingMouseDrag=null;hold.cancel();}});
function protectedIds(raw){
  let nodes;
  try{nodes=JSON.parse(raw)?.nodes;}catch{return [];}
  if(!Array.isArray(nodes))return [];
  const byId=new Map(nodes.filter(node=>node&&typeof node.id==='string').map(node=>[node.id,node]));
  return [...byId.values()].filter(node=>{
    const visited=new Set();
    for(let entry=node;entry&&!visited.has(entry.id);entry=byId.get(entry.parentId)){
      if(entry.pinProtected===true)return true;
      visited.add(entry.id);
    }
    return false;
  }).map(node=>node.id).sort();
}
let adoptTimer;
function adoptExternal(){
  clearTimeout(adoptTimer);
  if(drag||pendingMouseDrag){adoptTimer=setTimeout(adoptExternal,400);return;}
  try{
    const raw=storage.getItem(KEY);
    if(raw===null||raw===store.savedSnapshot)return;
    if(storage.kind!=='chrome')try{backup(storage,store.savedSnapshot,{reason:'sync',gap:HOUR});}catch{}
    store.adopt(raw);
    if(onboardingMode==='first'){onboardingMode=null;onboardingBg=null;try{sessionStorage.removeItem(ONBOARDING_BG_KEY);sessionStorage.removeItem(ONBOARDING_TPL_KEY);}catch{}$('#onboarding').close();paintBackground();}
    if(route.id&&!store.get(route.id))navigate();
    status(t('Доска обновлена.'));
  }catch(error){status(t('Не удалось загрузить изменения: {message} Обнови страницу.',{message:error.message}));}
}
storage.onExternalChange(event=>{
  if(event.key===SYNC_STATUS_KEY||event.key===DRIVE_STATUS_KEY||event.key===DRIVE_SETTINGS_KEY){saved();return;}
  if(event.key===PHOTO_KEY){buildPhotoRow();paintBackground();return;}
  if(event.key===PIN_KEY||event.key===null){lockCards();return;}
  if(event.key!==KEY)return;
  const next=protectedIds(event.newValue);
  if(JSON.stringify(next)!==JSON.stringify(protectedIds(event.oldValue))){
    for(const id of next)externalProtected.add(id);
    lockCards();
  }
  adoptExternal();
});

// First start: a choice of ready-made boards (core/templates.js), and the language to start in. It shows only when this
// device has no board saved yet, and closes by itself if a board arrives from another device meanwhile. Closing it
// keeps the starter board. Menu → Data → Board templates opens the same choice later, to replace the board.
function buildOnboarding(){
  const first=onboardingMode==='first';
  $('#onboarding-start').hidden=!first;$('#onboarding-board-label').hidden=!first;$('#onboarding-actions').hidden=!first;
  const langs=$('#onboarding-langs');
  langs.replaceChildren(...LANGS.map(([key,label])=>el('button',{type:'button',lang:key,'aria-pressed':String(key===getLang()),onClick:()=>{
    if(setLang(key)){store.firstLang=key;paintLang();relocalize();}
  }},label)));
  const pickBg=([key,label])=>el('button',{type:'button',class:'swatch','data-bg':key,title:t(label),'aria-label':t('Фон: {name}',{name:t(label)}),'aria-pressed':String(key===(onboardingBg||DEFAULT_BACKGROUND)),onClick:()=>{
    onboardingBg=key;try{sessionStorage.setItem(ONBOARDING_BG_KEY,key);}catch{}paintBackground();paintOnboardingBg();
  }});
  $('#onboarding-bg').replaceChildren(...BOARD_BACKGROUNDS.map(pickBg));
  $('#onboarding-live').replaceChildren(...BOARD_LIVE.map(pickBg));
  buildOnboardingPhoto(pickBg);
  paintOnboardingBg();paintOnboardingSync();
  // First start: a template is only picked here (everything above can still change); «Создать» makes the board.
  // Menu → Board templates: a tap replaces the board at once (after a confirmation).
  $('#onboarding-grid').replaceChildren(...TEMPLATES.map(template=>el('button',{type:'button',class:'catalog-item onboarding-item','data-template':template.id,...(first?{'aria-pressed':String(template.id===onboardingTemplate)}:{}),
    onClick:()=>{if(!first){chooseTemplate(template.id);return;}onboardingTemplate=template.id;try{sessionStorage.setItem(ONBOARDING_TPL_KEY,template.id);}catch{}paintOnboardingTemplate();}},
    symbol(template.icon),el('strong',{},t(template.title)),el('p',{},t(template.description)))));
}
const ONBOARDING_TPL_KEY='cabinet-board:onboarding-template';
function paintOnboardingTemplate(){all('#onboarding-grid .onboarding-item').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.template===onboardingTemplate)));}
$('#onboarding-create').onclick=()=>{if(onboardingMode==='first')chooseTemplate(onboardingTemplate);};
// First start: your own photo as the background, next to the colours and live backgrounds (kept on this device).
function buildOnboardingPhoto(pickBg){
  const photo=storage.getItem(PHOTO_KEY),pick=()=>$('#photo-file').click();
  if(!isPhoto(photo)){$('#onboarding-photo').replaceChildren(el('button',{type:'button',class:'button photo-pick',onClick:pick},t('Выбрать фото…')));return;}
  const swatch=pickBg(['photo','Своё фото']);swatch.classList.add('photo-swatch');swatch.style.backgroundImage=`url("${photo}")`;
  $('#onboarding-photo').replaceChildren(swatch,el('button',{type:'button',class:'text-button',onClick:pick},t('Заменить')));
}
const ONBOARDING_BG_KEY='cabinet-board:onboarding-bg'; // survives the trip to Google's sign-in page and back
function paintOnboardingBg(){all('#onboarding-bg .swatch,#onboarding-live .swatch,#onboarding-photo .swatch').forEach(button=>{const on=button.dataset.bg===(onboardingBg||DEFAULT_BACKGROUND);button.setAttribute('aria-pressed',String(on));button.replaceChildren(...(on?[icon('check')]:[]));});}
// Sync on the first start: Chrome keeps the board in step between computers by itself (extension); Google Drive adds
// phones and other browsers. A board already in the cloud arrives through the usual sync and closes this window.
function paintOnboardingSync(){
  const box=$('#onboarding-sync');if(!box)return;
  const chromeSync=storage.kind==='chrome',drive=!!cloud?.available,on=drive&&cloud.enabled(),state=on?cloud.status()?.state:null;
  box.hidden=!chromeSync&&!drive;
  $('#onboarding-drive').hidden=!drive||on;
  $('#onboarding-sync-text').textContent=on?(state==='synced'?t('Google Диск подключён. В нём пока нет доски: выберите её ниже.'):state==='signed-out'||state==='error'?(cloud.status()?.message||t('Вход в Google не выполнен.')):t('Синхронизирую с Google Диском…'))
    :chromeSync?t('Chrome сам синхронизирует доску между вашими компьютерами. Google Диск добавит телефон и другие браузеры.'):'';
}
$('#onboarding-drive').onclick=()=>{
  const button=$('#onboarding-drive');button.disabled=true;
  cloud.connect().then(()=>{saved();paintOnboardingSync();}).catch(error=>{$('#onboarding-sync-text').textContent=error.message;}).finally(()=>{button.disabled=false;});
};
function openTemplates(mode){
  onboardingMode=mode;
  if(mode==='first')try{onboardingBg=sessionStorage.getItem(ONBOARDING_BG_KEY)||null;onboardingTemplate=sessionStorage.getItem(ONBOARDING_TPL_KEY)||'start';}catch{}
  buildOnboarding();if(mode==='first')paintBackground();
  $('#board-options').close();$('#onboarding').showModal();
  (mode==='first'?$('#onboarding-create'):$('#onboarding .onboarding-item'))?.focus();
}
function chooseTemplate(id){
  const mode=onboardingMode,background=mode==='first'?onboardingBg:null;onboardingMode=null;onboardingBg=null;$('#onboarding').close();
  try{sessionStorage.removeItem(ONBOARDING_BG_KEY);sessionStorage.removeItem(ONBOARDING_TPL_KEY);}catch{}
  const apply=()=>{
    const board=buildTemplate(id,registry,getLang());
    if(background)board.background=background;else if(mode==='replace'&&store.state.background)board.background=store.state.background;
    if(mode==='replace'&&store.state.theme)board.theme=store.state.theme;
    if(mode==='replace'&&store.state.cards)board.cards=store.state.cards;
    if(!attempt(()=>{if(mode==='replace')backupNow('template');disposeScreen();unlocked.clear();store.import(board);return true;}))return;
    selected=null;go(null,()=>fit(1));
    if(mode!=='replace')return;
    const mark=store.history.at(-1);
    status(t('Доска заменена шаблоном.'),{label:t('Отменить'),run:()=>{if(store.history.at(-1)===mark){store.undo();navigate();}}});
  };
  if(mode==='replace')confirm(t('Заменить текущую доску?'),t('Текущую доску сохраню резервной копией.'),t('Заменить'),apply);else apply();
}
$('#onboarding').addEventListener('close',()=>{if(onboardingMode==='first')chooseTemplate(onboardingTemplate);else onboardingMode=null;});
$('#templates').onclick=()=>{if(storage.getItem(PIN_KEY)||store.state.nodes.some(isProtected))requirePin(t('Шаблоны досок'),()=>openTemplates('replace'));else openTemplates('replace');};
window.addEventListener('beforeunload',()=>{if(screenCleanup)screenCleanup();});
window.addEventListener('pagehide',()=>cameras.flush());
document.addEventListener('visibilitychange',()=>{if(document.hidden)cameras.flush();});
cloud=setupCloud({storage,store,onLocalChange:key=>{if(key===KEY)adoptExternal();else if(key===PIN_KEY)lockCards();else if(key===DRIVE_STATUS_KEY||key===DRIVE_SETTINGS_KEY)saved();}});
$('#drive-connect').onclick=$('#drive-signin').onclick=()=>cloud.connect().then(()=>{saved();status(t('Google Диск подключён. Синхронизирую…'));}).catch(error=>status(error.message));
$('#drive-disconnect').onclick=()=>cloud.disconnect().then(()=>{saved();status(t('Google Диск отключён. Доска остаётся на этом устройстве.'));});
const cloudNotice=await cloud.start();
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
  navigator.serviceWorker.register('./service-worker.js').catch(()=>{});
  // The published site is answered from the device, so a new publication arrives in the background while
  // this page is open. Once it is in place: an untouched page simply reloads, a page in use offers to.
  const build=document.documentElement.dataset.build;let touched=false;
  for(const type of ['pointerdown','keydown'])addEventListener(type,()=>{touched=true;},{capture:true,once:true,passive:true});
  if(build&&navigator.serviceWorker.controller)navigator.serviceWorker.addEventListener('controllerchange',async()=>{
    try{
      const next=/<html data-build="([^"]+)"/.exec(await (await fetch('./index.html')).text())?.[1];
      if(!next||next===build)return;
      if(!touched)location.reload();else status(t('Доступна новая версия.'),{label:t('Обновить'),run:()=>location.reload()});
    }catch{/* Offline or mid-update: the next launch shows the new version anyway. */}
  });
}
nesting.init();navigate();
if(!store.savedSnapshot&&!store.readOnly&&route.kind!=='widget')openTemplates('first');
if(cloudNotice)status(cloudNotice);
// Task reminders in the web version, while the page is open (the extension rings them from its service worker).
if(storage.kind!=='chrome'){const replan=pageReminders(()=>store.state.nodes,id=>{if(store.get(id))openNode(id);});store.subscribe(replan);addEventListener('focus',replan);}
