import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {addRow,moreButton,openMenu,closeMenu,coarsePointer,reducedMotion} from '../core/ui.js';
import {MAX_COLUMNS,MAX_CARDS,MAX_CARD_LENGTH,MAX_COLUMN_TITLE,createBoard,validate,cardCount,findColumn,locate,
  addColumn,renameColumn,removeColumn,restoreColumn,moveColumn,addCard,editCard,removeCard,restoreCard,moveCard,shiftCard,colorCard} from './kanban-data.js';

// Scrum board: columns of task cards. Add and edit right on the board, drag a task to another
// column or place (mouse: just drag; touch: hold, then drag), drag a column by its title.
// ⋯, right click, or a hold without moving open the menus, which can do the same without dragging.

const HOLD_MS=320,TOUCH_SLOP=8,MOUSE_SLOP=5,EDGE=44;

function plural(count,[one,few,many]){
  const mod10=count%10,mod100=count%100;
  return mod10===1&&mod100!==11?one:mod10>=2&&mod10<=4&&(mod100<12||mod100>14)?few:many;
}
const tasksLabel=count=>`${count} ${plural(count,['задача','задачи','задач'])}`;

/**
 * Pointer dragging of cards and columns inside `root`.
 * handlers: onDropCard(id,columnId,index), onDropColumn(id,index), onCancel(), onMenu(node) for a touch hold without moving.
 */
function dragController(root,handlers){
  let press=null,drag=null,frame=0,suppressUntil=0;

  function listen(on){
    const method=on?'addEventListener':'removeEventListener';
    document[method]('pointermove',move,true);document[method]('pointerup',up,true);
    document[method]('pointercancel',cancel,true);document[method]('keydown',key,true);
    document[method]('touchmove',blockScroll,{capture:true,passive:false});
  }
  // Once a task is lifted the finger carries it: the page must not scroll under it.
  function blockScroll(event){if(drag)event.preventDefault();}

  function down(event){
    if(press||drag||!event.isPrimary||event.button!==0)return;
    if(event.target.closest('input,textarea,select,.item-more,.add-row,.kanban-add-column,[data-no-drag]'))return;
    const card=event.target.closest('.kanban-card'),head=!card&&event.target.closest('.kanban-column-head');
    const node=card||head?.closest('.kanban-column');
    if(!node||!root.contains(node))return;
    press={kind:card?'card':'column',node,pointerId:event.pointerId,touch:event.pointerType==='touch',x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,timer:0};
    if(press.touch)press.timer=setTimeout(()=>{if(press)lift();},HOLD_MS);
    listen(true);
  }

  function move(event){
    if(event.pointerId!==(drag||press)?.pointerId)return;
    if(press&&!drag){
      press.lastX=event.clientX;press.lastY=event.clientY;
      const distance=Math.hypot(event.clientX-press.x,event.clientY-press.y);
      if(press.touch){if(distance>TOUCH_SLOP)stop();return;} // a swipe: let the list scroll
      if(distance<MOUSE_SLOP)return;
      lift();
    }
    if(!drag)return;
    event.preventDefault();
    drag.x=event.clientX;drag.y=event.clientY;
    if(Math.hypot(drag.x-drag.startX,drag.y-drag.startY)>6)drag.moved=true;
    place();
  }

  function lift(){
    const {kind,node,pointerId,touch,lastX:x,lastY:y}=press;
    clearTimeout(press.timer);press=null;
    if(!node.isConnected){stop();return;}
    closeMenu();document.activeElement?.blur?.();
    if(touch)navigator.vibrate?.(12);
    const rect=node.getBoundingClientRect(),scale=rect.width/(node.offsetWidth||rect.width)||1;
    const ghost=node.cloneNode(true);
    ghost.classList.add('kanban-ghost');ghost.removeAttribute('id');ghost.setAttribute('aria-hidden','true');
    ghost.dataset.color=node.closest('[data-color]')?.dataset.color||'';
    Object.assign(ghost.style,{width:node.offsetWidth+'px',left:'0px',top:'0px',transformOrigin:'0 0'});
    if(kind==='column')ghost.style.height=Math.min(node.offsetHeight,innerHeight*.7)+'px';
    document.body.append(ghost);
    drag={kind,node,pointerId,touch,ghost,scale,dx:(x-rect.left)/scale,dy:(y-rect.top)/scale,x,y,startX:x,startY:y,moved:false};
    node.classList.add('is-placeholder');root.classList.add('kanban-dragging');
    paintGhost();frame=requestAnimationFrame(autoScroll);
  }

  function paintGhost(){
    const {ghost,x,y,dx,dy,scale}=drag;
    ghost.style.transform=`translate(${x-dx*scale}px,${y-dy*scale}px) scale(${scale}) rotate(${drag.kind==='card'?2:1}deg)`;
  }

  // Moves the placeholder (the lifted element itself, dimmed) to where the pointer points.
  function place(){
    paintGhost();
    const under=document.elementFromPoint(drag.x,drag.y);
    if(drag.kind==='card'){
      let column=under?.closest('.kanban-column');
      if(!column||!root.contains(column))column=nearest(root.querySelectorAll('.kanban-column'),drag.x,'x');
      const list=column?.querySelector('.kanban-cards');if(!list)return;
      const before=[...list.querySelectorAll(':scope>.kanban-card')].find(card=>card!==drag.node&&midpoint(card,'y')>drag.y)||null;
      if(drag.node.parentNode!==list||drag.node.nextElementSibling!==before)animate(list.parentNode.parentNode,()=>list.insertBefore(drag.node,before));
      root.querySelectorAll('.kanban-column.is-target').forEach(c=>c!==column&&c.classList.remove('is-target'));
      column.classList.add('is-target');
    }else{
      const strip=drag.node.parentNode;
      const before=[...strip.querySelectorAll(':scope>.kanban-column')].find(column=>column!==drag.node&&midpoint(column,'x')>drag.x)||strip.querySelector(':scope>.kanban-add-column');
      if(drag.node.nextElementSibling!==before)animate(strip,()=>strip.insertBefore(drag.node,before));
    }
  }
  const midpoint=(node,axis)=>{const r=node.getBoundingClientRect();return axis==='x'?r.left+r.width/2:r.top+r.height/2;};
  function nearest(nodes,x){let best=null,gap=Infinity;for(const node of nodes){const r=node.getBoundingClientRect(),d=x<r.left?r.left-x:x>r.right?x-r.right:0;if(d<gap){gap=d;best=node;}}return best;}

  // Neighbours slide into their new places instead of jumping.
  function animate(scope,change){
    if(reducedMotion()){change();return;}
    const items=[...scope.querySelectorAll('.kanban-card,.kanban-column')].filter(item=>item!==drag.node);
    const before=new Map(items.map(item=>[item,item.getBoundingClientRect()]));
    change();
    for(const item of items){
      const a=before.get(item),b=item.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;
      if(dx||dy)item.animate?.([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:160,easing:'cubic-bezier(.2,.7,.3,1)'});
    }
  }

  // Near an edge the strip of columns, a column's list or the page scrolls by itself.
  function autoScroll(){
    if(!drag)return;
    let scrolled=false;
    const step=(distance)=>Math.ceil((EDGE-distance)/EDGE*9);
    const under=document.elementFromPoint(drag.x,drag.y);
    for(let node=under;node&&node!==document.documentElement;node=node.parentElement){
      const style=getComputedStyle(node),r=node.getBoundingClientRect();
      if(/(auto|scroll)/.test(style.overflowX)&&node.scrollWidth>node.clientWidth){
        if(drag.x<r.left+EDGE&&node.scrollLeft>0){node.scrollLeft-=step(drag.x-r.left);scrolled=true;}
        else if(drag.x>r.right-EDGE&&node.scrollLeft<node.scrollWidth-node.clientWidth){node.scrollLeft+=step(r.right-drag.x);scrolled=true;}
      }
      if(/(auto|scroll)/.test(style.overflowY)&&node.scrollHeight>node.clientHeight){
        const top=Math.max(r.top,0),bottom=Math.min(r.bottom,innerHeight);
        if(drag.y<top+EDGE&&node.scrollTop>0){node.scrollTop-=step(drag.y-top);scrolled=true;}
        else if(drag.y>bottom-EDGE&&node.scrollTop<node.scrollHeight-node.clientHeight){node.scrollTop+=step(bottom-drag.y);scrolled=true;}
      }
    }
    if(scrolled)place();
    frame=requestAnimationFrame(autoScroll);
  }

  function up(event){
    if(event.pointerId!==(drag||press)?.pointerId)return;
    if(!drag){stop();return;}
    const {kind,node,touch,moved}=drag;
    stop();suppressUntil=performance.now()+400;
    if(touch&&!moved){handlers.onCancel();handlers.onMenu(node);return;}
    if(kind==='card'){
      const list=node.parentNode,index=[...list.querySelectorAll(':scope>.kanban-card')].indexOf(node);
      handlers.onDropCard(node.dataset.card,list.dataset.column,index);
    }else handlers.onDropColumn(node.dataset.column,[...node.parentNode.querySelectorAll(':scope>.kanban-column')].indexOf(node));
  }
  function cancel(event){if(event.pointerId!==(drag||press)?.pointerId)return;const was=!!drag;stop();if(was)handlers.onCancel();}
  function key(event){
    if(event.key!=='Escape'||!drag)return;
    event.preventDefault();event.stopPropagation();stop();suppressUntil=performance.now()+400;handlers.onCancel();
  }
  function stop(){
    if(press){clearTimeout(press.timer);press=null;}
    if(drag){drag.ghost.remove();drag.node.classList.remove('is-placeholder');root.classList.remove('kanban-dragging');root.querySelectorAll('.is-target').forEach(c=>c.classList.remove('is-target'));drag=null;}
    cancelAnimationFrame(frame);listen(false);
  }

  root.addEventListener('pointerdown',down);
  root.addEventListener('click',event=>{if(performance.now()<suppressUntil){event.preventDefault();event.stopPropagation();}},true);
  // A hold on touch must not select text or open the system menu.
  root.addEventListener('contextmenu',event=>{if((press?.touch||drag?.touch))event.preventDefault();});
  return {dispose:stop,busy:()=>!!(press||drag)};
}

function boardView(ctx,{screen=false}={}){
  const root=el('div',{class:'kanban'+(screen?' kanban-screen':''),'data-no-card-drag':true});
  const data=()=>ctx.latest().data;
  let editing=null; // {kind:'card'|'column', id}
  let adding=null;  // column id whose "add task" row is open, or 'column' for a new column
  const adders=new Map();

  function save(next,{message,undo}={}){
    if(next===data())return false;
    ctx.update(next,{render:false,silent:true});
    render();
    if(message)ctx.feedback?.(message,undo?{label:'Отменить',run:undo}:undefined);
    return true;
  }
  const full=()=>{ctx.feedback?.(`На доске может быть до ${MAX_CARDS} задач.`);};

  // Cards
  function removeTask(id){
    const result=removeCard(data(),id);
    save(result.data,{message:'Задача удалена.',undo:()=>save(restoreCard(data(),result.removed,result.columnId,result.index))});
  }
  function moveTo(id,columnId,index){
    const before=locate(data(),id)?.column.id,next=moveCard(data(),id,columnId,index);
    if(!save(next)){render();return;}
    if(before!==columnId)announce(`Задача перенесена в «${findColumn(data(),columnId)?.title}».`);
  }
  function shift(id,step){
    const next=shiftCard(data(),id,step);
    if(save(next)){const column=locate(data(),id)?.column;announce(`Задача перенесена в «${column?.title}».`);focusCard(id);}
  }
  function nudge(id,step){
    const place=locate(data(),id);if(!place)return;
    if(save(moveCard(data(),id,place.column.id,place.index+step)))focusCard(id);
  }
  function cardMenu(id){
    const place=locate(data(),id);if(!place)return {items:[]};
    const {columnIndex,index,column}=place,columns=data().columns,prev=columns[columnIndex-1],next=columns[columnIndex+1];
    return {title:place.card.text.slice(0,80),colors:{label:'Цвет задачи',current:place.card.color,pick:key=>{save(colorCard(data(),id,key));focusCard(id);}},items:[
      {label:'Изменить',icon:'edit',run:()=>startEdit('card',id)},
      prev?{label:`В «${prev.title}»`,icon:'chevron-left',run:()=>shift(id,-1)}:null,
      next?{label:`В «${next.title}»`,icon:'chevron-right',run:()=>shift(id,1)}:null,
      index>0?{label:'Выше',icon:'arrow-up',run:()=>nudge(id,-1)}:null,
      index<column.cards.length-1?{label:'Ниже',icon:'arrow-down',run:()=>nudge(id,1)}:null,
      {label:'Удалить',icon:'trash',danger:true,run:()=>removeTask(id)},
    ]};
  }

  // Columns
  function newColumn(title,at){
    if(data().columns.length>=MAX_COLUMNS){ctx.feedback?.(`На доске может быть до ${MAX_COLUMNS} столбцов.`);return null;}
    const id=crypto.randomUUID();
    return save(addColumn(data(),title,id,at))?id:null;
  }
  function deleteColumn(id){
    const result=removeColumn(data(),id),count=result.removed?.cards.length||0;
    save(result.data,{message:count?`Столбец и ${tasksLabel(count)} удалены.`:'Столбец удалён.',undo:()=>save(restoreColumn(data(),result.removed,result.index))});
  }
  function columnMenu(id){
    const columns=data().columns,index=columns.findIndex(c=>c.id===id),column=columns[index];if(!column)return {items:[]};
    return {title:column.title,items:[
      {label:'Добавить задачу',icon:'plus',run:()=>openAdder(id)},
      {label:'Переименовать',icon:'edit',run:()=>startEdit('column',id)},
      index>0?{label:'Сдвинуть влево',icon:'chevron-left',run:()=>{save(moveColumn(data(),id,index-1));focusColumn(id);}}:null,
      index<columns.length-1?{label:'Сдвинуть вправо',icon:'chevron-right',run:()=>{save(moveColumn(data(),id,index+1));focusColumn(id);}}:null,
      columns.length<MAX_COLUMNS?{label:'Новый столбец справа',icon:'board',run:()=>{const created=newColumn('Новый столбец',index+1);if(created)startEdit('column',created);}}:null,
      {label:column.cards.length?`Удалить столбец и ${tasksLabel(column.cards.length)}`:'Удалить столбец',icon:'trash',danger:true,run:()=>deleteColumn(id)},
    ]};
  }

  function startEdit(kind,id){editing={kind,id};adding=null;render();}
  function openAdder(id){adding=id;editing=null;render();adders.get(id)?.show();}
  function focusCard(id){root.querySelector(`.kanban-card[data-card="${CSS.escape(id)}"] .kanban-card-text`)?.focus({preventScroll:false});}
  function focusColumn(id){root.querySelector(`.kanban-column[data-column="${CSS.escape(id)}"] .kanban-column-title`)?.focus({preventScroll:false});}
  const live=el('p',{class:'visually-hidden','aria-live':'polite'});
  function announce(text){live.textContent=text;}

  // Inline editors: Enter saves, Shift+Enter is a new line in a task, Esc cancels, leaving saves.
  function editor({value,multiline,maxlength,label,onCommit}){
    const input=el(multiline?'textarea':'input',{class:multiline?'kanban-card-input':'kanban-title-input',maxlength,'aria-label':label,rows:multiline?1:undefined,enterkeyhint:'done'});
    input.value=value;
    let finished=false;
    const finish=commit=>{if(finished)return;finished=true;editing=null;onCommit(commit?input.value:null);};
    const fit=()=>{if(multiline){input.style.height='auto';input.style.height=input.scrollHeight+'px';}};
    input.addEventListener('input',fit);
    input.addEventListener('keydown',event=>{
      if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();finish(true);}
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finish(false);}
    });
    input.addEventListener('blur',()=>finish(true));
    queueMicrotask(()=>{fit();input.focus({preventScroll:true});input.setSelectionRange(input.value.length,input.value.length);});
    return input;
  }

  function cardItem(card){
    const li=el('li',{class:'kanban-card','data-card':card.id,'data-color':card.color||null});
    if(editing?.kind==='card'&&editing.id===card.id){
      li.classList.add('is-editing');
      li.append(editor({value:card.text,multiline:true,maxlength:MAX_CARD_LENGTH,label:'Текст задачи',onCommit:text=>{
        if(text===null){render();return;}
        if(!text.trim()){removeTask(card.id);return;}
        if(!save(editCard(data(),card.id,text)))render();
        focusCard(card.id);
      }}));
      return li;
    }
    const text=el('button',{type:'button',class:'kanban-card-text',title:coarsePointer()?'':'Нажмите, чтобы изменить. Перетащите, чтобы перенести.',
      onClick:()=>startEdit('card',card.id),
      onKeydown:event=>{
        if(!event.altKey)return;
        const step={ArrowLeft:['x',-1],ArrowRight:['x',1],ArrowUp:['y',-1],ArrowDown:['y',1]}[event.key];
        if(!step)return;
        event.preventDefault();
        if(step[0]==='x')shift(card.id,step[1]);else nudge(card.id,step[1]);
      }},card.text);
    const more=moreButton('Действия с задачей',()=>cardMenu(card.id));
    li.addEventListener('contextmenu',event=>{if(event.target.closest('textarea,input'))return;event.preventDefault();event.stopPropagation();openMenu(more,cardMenu(card.id));});
    li.append(text,more);
    return li;
  }

  function columnItem(column){
    const count=el('span',{class:'kanban-count','aria-label':tasksLabel(column.cards.length)},String(column.cards.length));
    let title;
    if(editing?.kind==='column'&&editing.id===column.id){
      title=editor({value:column.title,multiline:false,maxlength:MAX_COLUMN_TITLE,label:'Название столбца',onCommit:text=>{
        if(text===null||!save(renameColumn(data(),column.id,text)))render();
        focusColumn(column.id);
      }});
    }else{
      title=el('button',{type:'button',class:'kanban-column-title',title:coarsePointer()?'':'Нажмите, чтобы переименовать. Перетащите, чтобы поменять порядок.',
        onClick:()=>startEdit('column',column.id)},column.title);
    }
    const more=moreButton('Действия со столбцом «'+column.title+'»',()=>columnMenu(column.id));
    const head=el('div',{class:'kanban-column-head'},title,count,more);
    head.addEventListener('contextmenu',event=>{if(event.target.closest('input'))return;event.preventDefault();event.stopPropagation();openMenu(more,columnMenu(column.id));});
    const list=el('ul',{class:'kanban-cards','data-column':column.id,'aria-label':'Задачи: '+column.title},column.cards.map(cardItem));
    const adder=addRow({label:'Добавить задачу',placeholder:'Новая задача',maxlength:MAX_CARD_LENGTH,className:'kanban-add',onAdd:text=>{
      if(cardCount(data())>=MAX_CARDS){full();return;}
      adding=coarsePointer()?null:column.id;
      save(addCard(data(),column.id,text,crypto.randomUUID()));
      const fresh=root.querySelector(`.kanban-cards[data-column="${CSS.escape(column.id)}"]`);
      if(fresh)fresh.scrollTop=fresh.scrollHeight;
    }});
    adders.set(column.id,adder);
    const body=el('div',{class:'kanban-column-body'},list,
      column.cards.length?null:el('p',{class:'kanban-empty'},'Перетащите сюда задачу'));
    return el('section',{class:'kanban-column','data-column':column.id,'aria-label':column.title},head,body,adder.element);
  }

  function render(){
    if(drag.busy())return;
    const strip0=root.querySelector('.kanban-columns');
    const scrollLeft=strip0?.scrollLeft||0,scrolls=new Map([...root.querySelectorAll('.kanban-cards')].map(list=>[list.dataset.column,list.scrollTop]));
    const focused=document.activeElement,keepAdd=adding&&adders.get(adding)?.isOpen()&&root.contains(focused);
    adders.clear();
    const {columns}=data();
    const addColumnRow=addRow({label:'Добавить столбец',placeholder:'Название столбца',maxlength:MAX_COLUMN_TITLE,className:'kanban-add-column-row',onAdd:title=>{
      adding=null;if(newColumn(title))requestAnimationFrame(()=>{const strip=root.querySelector('.kanban-columns');if(strip)strip.scrollLeft=strip.scrollWidth;});
    }});
    const addTile=el('div',{class:'kanban-add-column'},addColumnRow.element);
    if(columns.length>=MAX_COLUMNS)addTile.hidden=true;
    adders.set('column',addColumnRow);
    const strip=el('div',{class:'kanban-columns card-scroll-part'},columns.map(columnItem),addTile);
    root.replaceChildren(strip,live);
    strip.scrollLeft=scrollLeft;
    for(const list of root.querySelectorAll('.kanban-cards'))list.scrollTop=scrolls.get(list.dataset.column)||0;
    if(keepAdd)adders.get(adding)?.show();
  }

  const drag=dragController(root,{
    onDropCard:(id,columnId,index)=>moveTo(id,columnId,index),
    onDropColumn:(id,index)=>{if(!save(moveColumn(data(),id,index)))render();},
    onCancel:()=>render(),
    onMenu:node=>{
      const id=node.dataset.card??node.dataset.column,kind=node.dataset.card?'card':'column';
      const anchor=root.querySelector(kind==='card'?`.kanban-card[data-card="${CSS.escape(id)}"] .item-more`:`.kanban-column[data-column="${CSS.escape(id)}"] .kanban-column-head .item-more`);
      if(anchor)openMenu(anchor,kind==='card'?cardMenu(id):columnMenu(id));
    },
  });
  render();
  return {element:root,dispose:drag.dispose};
}

export const kanban={type:'kanban',version:1,title:'Скрам-доска',description:'Столбцы с задачами: добавляйте столбцы и перетаскивайте задачи между ними.',icon:'kanban',tone:'white',
  size:{w:620,h:360},minSize:{w:300,h:240},
  createData:()=>createBoard(),
  validate,
  renderCard:ctx=>boardView(ctx),
  renderScreen(ctx){
    const view=boardView(ctx,{screen:true});
    const help=el('p',{class:'muted kanban-help'},coarsePointer()
      ?'Нажмите на задачу или название столбца, чтобы изменить. Удержите задачу и перетащите её в другой столбец; удержание без движения открывает меню.'
      :'Нажмите на задачу или название столбца, чтобы изменить. Перетащите задачу в другой столбец, а столбец — за его название. ⋯ или правая кнопка открывают меню, Alt + стрелки двигают выбранную задачу.');
    return {element:el('div',{class:'kanban-page'},view.element,help),dispose:view.dispose};
  },
};
