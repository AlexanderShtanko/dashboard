// Shared widget controls in the spirit of Chrome and Google apps:
// a ⋯ menu attached to <body>, a small form dialog, an inline "+ Add" row,
// right-click / long-press for menus and mouse drag to reorder a list.
import {el} from './dom.js';
import {icon} from './icons.js';
import {CARD_COLORS} from './colors.js';
import {t} from './i18n.js';

const glyph=value=>typeof value==='string'&&/^[a-z-]+$/.test(value)?icon(value):value??'';
export const reducedMotion=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const coarsePointer=()=>globalThis.matchMedia?.('(pointer: coarse)').matches;

/** A touch outside an open menu only closes it: the tap must not also press what is underneath. */
export function swallowTap(event){
  if(event.pointerType!=='touch')return;
  const stop=click=>{click.preventDefault();click.stopPropagation();};
  document.addEventListener('click',stop,{capture:true,once:true});
  setTimeout(()=>document.removeEventListener('click',stop,true),700);
}

let active=null;

export function closeMenu(restoreFocus=false){
  if(!active)return;
  const {menu,anchor,cleanup}=active;active=null;
  menu.remove();cleanup();
  anchor?.setAttribute('aria-expanded','false');
  if(restoreFocus&&anchor?.isConnected)anchor.focus({preventScroll:true});
}

/**
 * items: [{label, icon, run, danger, disabled}]; null is skipped. at: {x,y} opens the menu there (a right click). Clicking the same anchor again closes it.
 * colors: optional {label, current, pick(key)} shows a row of colour swatches under the title.
 */
export function openMenu(anchor,{title,items,className='',colors=null,at=null}){
  const reopen=active?.anchor===anchor&&!at;
  closeMenu();
  if(reopen)return;
  const entries=items.filter(Boolean);
  const menu=el('div',{class:'widget-menu item-menu '+className,role:'menu','aria-label':title||t('Действия')},
    title?el('div',{class:'widget-menu-title',role:'presentation'},title):null,
    colors?el('div',{class:'swatch-row',role:'group','aria-label':colors.label||t('Цвет')},...CARD_COLORS.map(([key,label])=>
      el('button',{type:'button',class:'swatch','data-color':key,title:t(label),'aria-label':t('Цвет: {name}',{name:t(label)}),'aria-pressed':String(key===(colors.current||'')),
        onClick:()=>{closeMenu(true);colors.pick(key);}},key===(colors.current||'')?icon('check'):null))):null,
    ...entries.map(item=>el('button',{type:'button',role:'menuitem',class:'widget-menu-item'+(item.danger?' danger':''),disabled:!!item.disabled,
      onClick:()=>{closeMenu(true);item.run();}},el('span',{'aria-hidden':'true'},glyph(item.icon)),item.label)));
  document.body.append(menu);
  const rect=at?{left:at.x,right:at.x,top:at.y,bottom:at.y-4}:anchor.getBoundingClientRect(),box=menu.getBoundingClientRect(),pad=10;
  let top=rect.bottom+6;if(top+box.height>innerHeight-pad)top=Math.max(pad,rect.top-box.height-6);
  menu.style.left=Math.max(pad,Math.min(at?at.x:rect.right-box.width,innerWidth-box.width-pad))+'px';
  menu.style.top=top+'px';
  anchor.setAttribute('aria-expanded','true');
  const buttons=[...menu.querySelectorAll('button:not(:disabled)')];
  buttons[0]?.focus({preventScroll:true});
  const outside=event=>{if(!menu.contains(event.target)&&(at||!anchor.contains(event.target))){swallowTap(event);closeMenu();}};
  const keys=event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeMenu(true);return;}
    if(event.key==='Tab'){closeMenu();return;}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    const i=buttons.indexOf(document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(i+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
    buttons[next]?.focus();
  };
  const away=()=>closeMenu();
  document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',keys,true);
  addEventListener('resize',away);document.addEventListener('wheel',away,{passive:true,capture:true});
  active={menu,anchor,cleanup:()=>{
    document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',keys,true);
    removeEventListener('resize',away);document.removeEventListener('wheel',away,true);
  }};
}

/** A round ⋯ button that appears on hover, like on Chrome's shortcut tiles. */
export function moreButton(label,getMenu){
  const button=el('button',{type:'button',class:'item-more','aria-label':label,'aria-haspopup':'menu','aria-expanded':'false','data-no-card-drag':true,
    onClick:event=>{event.preventDefault();event.stopPropagation();openMenu(button,getMenu());}},icon('more'));
  return button;
}

/** Right click with a mouse, long press on a touch screen. */
export function contextMenu(target,anchor,getMenu,{touch=true}={}){
  let press=null,lastPointer='';
  const cancel=()=>{if(press){clearTimeout(press.timer);press=null;}};
  target.addEventListener('pointerdown',event=>{lastPointer=event.pointerType;},true);
  target.addEventListener('contextmenu',event=>{
    if(event.target.closest('input,textarea'))return;
    if(!touch&&lastPointer==='touch')return; // the long press belongs to someone else (e.g. sortable)
    event.preventDefault();event.stopPropagation();
    if(active?.anchor!==anchor)openMenu(anchor,getMenu());
  });
  target.addEventListener('pointerdown',event=>{
    if(!touch||event.pointerType!=='touch'||!event.isPrimary)return;
    cancel();
    press={x:event.clientX,y:event.clientY,timer:setTimeout(()=>{
      press=null;
      const swallow=click=>{click.preventDefault();click.stopPropagation();};
      target.addEventListener('click',swallow,{capture:true,once:true});
      setTimeout(()=>target.removeEventListener('click',swallow,true),700);
      if(active?.anchor!==anchor)openMenu(anchor,getMenu());
    },480)};
  });
  target.addEventListener('pointermove',event=>{if(press&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>8)cancel();});
  for(const type of ['pointerup','pointercancel','pointerleave'])target.addEventListener(type,cancel);
}

/**
 * Small modal form, like Chrome's "Добавить ярлык".
 * onSubmit returns an error message to keep the dialog open, or nothing to close it.
 */
export function openDialog({title,body=[],submitLabel=t('Готово'),cancelLabel=t('Отмена'),onSubmit,remove,className='',focus}){
  const error=el('p',{class:'form-error',role:'alert'});
  const submit=submitLabel?el('button',{class:'button primary',type:'submit'},submitLabel):null;
  let dialog;
  const close=()=>{if(dialog.open)dialog.close();};
  const form=el('form',{class:'item-dialog-form',onSubmit:event=>{
    event.preventDefault();
    const result=onSubmit?.();
    if(typeof result==='string'){error.textContent=result;return;}
    close();
  }},
    ...body,error,
    el('div',{class:'modal-actions'},
      remove?el('button',{type:'button',class:'button item-dialog-remove',onClick:()=>{close();remove.run();}},remove.label||t('Удалить')):null,
      el('button',{type:'button',class:'button',onClick:close},submit?cancelLabel:t('Закрыть')),submit));
  dialog=el('dialog',{class:'modal small item-dialog '+className,'aria-label':title},el('h2',{},title),form);
  dialog.addEventListener('close',()=>dialog.remove());
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();
  });
  document.body.append(dialog);dialog.showModal();
  (focus||form.querySelector('input:not([readonly]),textarea,select,button[type=submit]'))?.focus();
  return {dialog,close,setError:text=>{error.textContent=text;},submit};
}

export function field(label,input,hint){
  return el('label',{class:'field'},el('span',{},label),input,hint?el('small',{class:'field-hint'},hint):null);
}

/**
 * "+ Добавить …" row that turns into an input, like Google Tasks.
 * Enter adds and keeps the field open for the next item; Esc or leaving an empty field closes it.
 */
export function addRow({label,placeholder,maxlength=200,onAdd,className=''}){
  const root=el('div',{class:'add-row '+className,'data-no-card-drag':true});
  let open=false;
  function show(focus=true){
    open=true;
    const input=el('input',{class:'add-row-input',placeholder,maxlength,'aria-label':label,enterkeyhint:'done'});
    const form=el('form',{class:'add-row-form',onSubmit:event=>{
      event.preventDefault();
      const text=input.value.trim();
      if(!text){hide(true);return;}
      input.value='';
      onAdd(text);
      // On a phone the keyboard goes away after each item, so the list is visible again.
      if(coarsePointer())hide();
    }},el('span',{class:'add-row-icon','aria-hidden':'true'},icon('plus')),input);
    input.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();hide(true);}});
    input.addEventListener('blur',()=>setTimeout(()=>{if(open&&!input.value.trim()&&!root.contains(document.activeElement))hide();},120));
    root.replaceChildren(form);
    if(focus)input.focus({preventScroll:false});
  }
  function hide(restoreFocus=false){
    open=false;
    const button=el('button',{type:'button',class:'add-row-button',onClick:()=>show()},
      el('span',{class:'add-row-icon','aria-hidden':'true'},icon('plus')),label);
    root.replaceChildren(button);
    if(restoreFocus)button.focus({preventScroll:true});
  }
  hide();
  return {element:root,show,hide,isOpen:()=>open,focus:()=>{if(!coarsePointer())root.querySelector('input')?.focus({preventScroll:true});}};
}

/**
 * Drag to reorder the children of a vertical list.
 * Items carry data-index; onDrop receives the new order of original indexes.
 * Mouse and pen: just drag. Touch only with `touch` set: hold the row, then drag
 * (a swipe still scrolls); a hold without moving calls touch.onMenu(item).
 */
export function sortable(list,{onDrop,onCancel,itemSelector=':scope>[data-index]',touch=null}){
  const HOLD_MS=touch?.hold??320,TOUCH_SLOP=8,EDGE=48;
  let drag=null,suppressUntil=0,frame=0;
  const moving=new Map(); // rows in their slide animation
  const items=()=>[...list.querySelectorAll(itemSelector)];
  function listen(on){
    const method=on?'addEventListener':'removeEventListener';
    document[method]('pointermove',move,true);document[method]('pointerup',up,true);
    document[method]('pointercancel',cancel,true);document[method]('keydown',key,true);
    document[method]('touchmove',blockScroll,{capture:true,passive:false});
  }
  // Once a row is lifted the finger carries it: the page must not scroll under it.
  function blockScroll(event){if(drag?.active&&drag.touch)event.preventDefault();}
  function stop(){
    if(drag){clearTimeout(drag.timer);drag.node.classList.remove('dragging');list.classList.remove('reordering');}
    drag=null;moving.clear();cancelAnimationFrame(frame);listen(false);
  }
  function lift(){
    drag.active=true;drag.node.classList.add('dragging');list.classList.add('reordering');closeMenu();
    document.activeElement?.blur?.();
    if(drag.touch){navigator.vibrate?.(12);frame=requestAnimationFrame(autoScroll);}
  }
  function move(event){
    if(!drag||event.pointerId!==drag.pointerId)return;
    const distance=Math.hypot(event.clientX-drag.x,event.clientY-drag.y);
    if(!drag.active){
      if(drag.touch){if(distance>TOUCH_SLOP)stop();return;} // a swipe: let the page scroll
      if(distance<5)return;
      lift();
    }
    event.preventDefault();
    drag.lastX=event.clientX;drag.lastY=event.clientY;
    if(distance>6)drag.moved=true;
    place();
  }
  // The row under the pointer decides the slot: its upper half puts the lifted row above it,
  // the lower half below. Rows still sliding into place are skipped: their painted position
  // is the old one, and reading it made the lifted row jump back and forth.
  function place(){
    const target=document.elementFromPoint(drag.lastX,drag.lastY)?.closest('[data-index]');
    if(!target||target===drag.node||target.parentNode!==list||moving.has(target))return;
    const r=target.getBoundingClientRect(),ref=drag.lastY>r.top+r.height/2?target.nextSibling:target;
    if(ref===drag.node||ref===drag.node.nextSibling)return;
    animate(()=>list.insertBefore(drag.node,ref));
  }
  // Near the top or bottom edge the list's scroller (or the page) scrolls by itself.
  function scroller(){
    for(let node=list.parentElement;node&&node!==document.body&&node!==document.documentElement;node=node.parentElement){
      if(/(auto|scroll)/.test(getComputedStyle(node).overflowY)&&node.scrollHeight>node.clientHeight+1)return node;
    }
    return document.scrollingElement;
  }
  function autoScroll(){
    if(!drag?.active)return;
    const box=scroller(),page=box===document.scrollingElement;
    const r=page?{top:0,bottom:innerHeight}:box.getBoundingClientRect();
    const top=Math.max(r.top,0),bottom=Math.min(r.bottom,innerHeight),y=drag.lastY;
    const step=distance=>Math.ceil((EDGE-Math.max(distance,0))/EDGE*10);
    if(y<top+EDGE&&box.scrollTop>0){box.scrollTop-=step(y-top);place();}
    else if(y>bottom-EDGE&&box.scrollTop<box.scrollHeight-box.clientHeight){box.scrollTop+=step(bottom-y);place();}
    frame=requestAnimationFrame(autoScroll);
  }
  function up(event){
    if(!drag||event.pointerId!==drag.pointerId)return;
    const {active,moved,touch:byTouch,node}=drag;stop();if(!active)return;
    suppressUntil=performance.now()+400;
    if(byTouch&&!moved){onCancel?.();touch.onMenu?.(node);return;}
    const order=items().map(item=>Number(item.dataset.index));
    if(order.every((value,i)=>value===i)){onCancel?.();return;}
    onDrop(order);
  }
  function cancel(event){if(drag?.pointerId===event.pointerId){const active=drag.active;stop();if(active)onCancel?.();}}
  function key(event){
    if(event.key!=='Escape'||!drag?.active)return;
    event.preventDefault();event.stopPropagation();stop();suppressUntil=performance.now()+400;onCancel?.();
  }
  function animate(change){
    if(reducedMotion()){change();return;}
    const all=items(),before=new Map(all.map(item=>[item,item.offsetTop]));
    change();
    for(const item of all){
      if(item===drag.node)continue;
      const dy=before.get(item)-item.offsetTop;if(!dy)continue;
      const slide=item.animate?.([{transform:`translateY(${dy}px)`},{transform:'none'}],{duration:150,easing:'cubic-bezier(.2,.7,.3,1)'});
      if(!slide)continue;
      moving.set(item,slide);
      slide.onfinish=slide.oncancel=()=>{if(moving.get(item)!==slide)return;moving.delete(item);if(drag?.active)place();};
    }
  }
  list.addEventListener('pointerdown',event=>{
    if(drag||!event.isPrimary||event.button!==0)return;
    const byTouch=event.pointerType==='touch';
    if(byTouch&&!touch)return;
    if(event.target.closest('input,textarea,.item-more,[data-no-sort]'))return;
    const node=event.target.closest('[data-index]');
    if(!node||node.parentNode!==list)return;
    drag={node,pointerId:event.pointerId,touch:byTouch,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,active:false,moved:false,timer:0};
    if(byTouch)drag.timer=setTimeout(()=>{if(drag&&!drag.active&&node.isConnected)lift();},HOLD_MS);
    listen(true);
  });
  list.addEventListener('click',event=>{if(performance.now()<suppressUntil){event.preventDefault();event.stopPropagation();}},true);
  // A hold on touch must not select text or open the system menu.
  if(touch)list.addEventListener('contextmenu',event=>{if(drag?.touch||performance.now()<suppressUntil)event.preventDefault();});
  return {dispose:stop};
}
