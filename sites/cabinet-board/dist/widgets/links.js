import {el,safeUrl} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {swallowTap} from '../core/ui.js';
import {MAX_LINKS,normalizeUrl,hostOf,displayTitle,avatarLetter,avatarColor,moveItem,faviconUrl} from './links-data.js';
import {t,tk} from '../core/i18n.js';
import {inExtension as chromeSites,hasPermissions,askPermissions,topSites,TOP_PERMISSIONS} from '../core/chrome-sites.js';

// Shortcuts in the spirit of Chrome's new tab page: round tiles with favicons,
// a ⋯ menu on hover, a dialog to add or edit, and drag to reorder.
// Data format is unchanged since v1: {items:[{title,url}]}.

const reducedMotion=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const coarsePointer=()=>globalThis.matchMedia?.('(pointer: coarse)').matches;
const inExtension=()=>globalThis.location?.protocol==='chrome-extension:';

function tileIcon(item){
  const letter=el('span',{class:'link-letter','aria-hidden':'true'},avatarLetter(item));
  letter.style.setProperty('--avatar',avatarColor(item));
  const circle=el('span',{class:'link-circle'},letter);
  const img=el('img',{class:'link-favicon',alt:'',draggable:'false',referrerpolicy:'no-referrer',decoding:'async'});
  img.addEventListener('load',()=>{if(img.naturalWidth>1)circle.classList.add('has-favicon');else img.remove();});
  img.addEventListener('error',()=>img.remove());
  img.src=faviconUrl(item.url,{extension:inExtension()});
  circle.append(img);
  return circle;
}

function shortcuts(ctx,{screen=false}={}){
  const grid=el('div',{class:'links-grid'+(screen?' links-grid-large':''),role:'list','aria-label':t('Ярлыки')});
  const root=el('div',{class:'links-shortcuts'},grid);
  let menu=null,menuCleanup=null,dialog=null,drag=null,press=null,suppressUntil=0;
  const moving=new Map(); // tiles in their slide animation
  const items=()=>ctx.latest().data.items;

  function save(next,message){
    ctx.update({...ctx.latest().data,items:next});
    if(message)ctx.feedback?.(message);
    render();
  }
  function render(focusIndex=null){
    const list=items();
    grid.replaceChildren(...list.map(tile),...(list.length<MAX_LINKS?[addTile()]:[]));
    if(focusIndex!==null)grid.children[focusIndex]?.querySelector('a')?.focus({preventScroll:true});
  }

  function tile(item,index){
    const title=displayTitle(item);
    const link=el('a',{class:'link-tile-link',href:safeUrl(item.url),rel:'noreferrer',draggable:'false',title:title+'\n'+hostOf(item.url)},
      tileIcon(item),el('span',{class:'link-title'},title));
    const more=el('button',{type:'button',class:'link-more','aria-label':t('Изменить или удалить: {title}',{title}),'aria-haspopup':'menu','aria-expanded':'false',
      onClick:event=>{event.preventDefault();event.stopPropagation();openMenu(more,index,true);}},icon('more'));
    const node=el('div',{class:'link-tile',role:'listitem','data-index':index,'data-no-card-drag':true},link,more);
    link.addEventListener('contextmenu',event=>{event.preventDefault();if(menu?.anchor!==more)openMenu(more,index);});
    link.addEventListener('keydown',event=>{
      if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();reorder(index,index+(event.key==='ArrowLeft'?-1:1));
    });
    node.addEventListener('pointerdown',event=>pointerDown(event,node,more,index));
    return node;
  }
  function addTile(){
    return el('div',{class:'link-tile link-add',role:'listitem','data-no-card-drag':true},
      el('button',{type:'button',class:'link-tile-link',onClick:()=>openDialog()},
        el('span',{class:'link-circle'},icon('plus')),el('span',{class:'link-title'},t('Добавить'))));
  }

  function reorder(from,to){
    const list=items();if(to<0||to>=list.length)return;
    save(moveItem(list,from,to));
    if(screen)render(to);
  }
  function remove(index){
    const list=items();if(!list[index])return;
    save(list.filter((_,i)=>i!==index),t('Ярлык «{title}» удалён.',{title:displayTitle(list[index])}));
  }

  // ⋯ menu, attached to <body> so board zoom and card rotation do not distort it.
  function closeMenu(restoreFocus=false){
    if(!menu)return;
    const anchor=menu.anchor;menu.remove();menu=null;menuCleanup?.();menuCleanup=null;
    anchor?.setAttribute('aria-expanded','false');
    if(restoreFocus&&anchor?.isConnected)anchor.focus({preventScroll:true});
  }
  function openMenu(anchor,index,toggle=false){
    const reopen=menu?.anchor===anchor;closeMenu();if(reopen&&toggle)return;
    const item=items()[index];if(!item)return;
    const last=items().length-1;
    const entries=[
      [t('Изменить'),icon('edit'),()=>openDialog(index)],
      ...(coarsePointer()&&index>0?[[t('Сдвинуть левее'),icon('chevron-left'),()=>reorder(index,index-1)]]:[]),
      ...(coarsePointer()&&index<last?[[t('Сдвинуть правее'),icon('chevron-right'),()=>reorder(index,index+1)]]:[]),
      [t('Удалить'),icon('trash'),()=>remove(index),true],
    ];
    menu=el('div',{class:'widget-menu link-menu',role:'menu','aria-label':t('Ярлык: {title}',{title:displayTitle(item)})},
      el('div',{class:'widget-menu-title',role:'presentation'},displayTitle(item)),
      ...entries.map(([label,glyph,run,danger])=>el('button',{type:'button',role:'menuitem',class:'widget-menu-item'+(danger?' danger':''),
        onClick:()=>{closeMenu();run();}},el('span',{'aria-hidden':'true'},glyph),label)));
    menu.anchor=anchor;anchor.setAttribute('aria-expanded','true');
    document.body.append(menu);
    const rect=anchor.getBoundingClientRect(),box=menu.getBoundingClientRect(),pad=10;
    let top=rect.bottom+6;if(top+box.height>innerHeight-pad)top=Math.max(pad,rect.top-box.height-6);
    menu.style.left=Math.max(pad,Math.min(rect.right-box.width,innerWidth-box.width-pad))+'px';
    menu.style.top=top+'px';
    const buttons=[...menu.querySelectorAll('button')];buttons[0]?.focus({preventScroll:true});
    const outside=event=>{if(!menu?.contains(event.target)&&event.target!==anchor){swallowTap(event);closeMenu();}};
    const keys=event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeMenu(true);return;}
      if(event.key==='Tab'){closeMenu();return;}
      if(!['ArrowDown','ArrowUp'].includes(event.key))return;
      event.preventDefault();const i=buttons.indexOf(document.activeElement);
      buttons[(i+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();
    };
    const away=()=>closeMenu();
    document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',keys,true);
    addEventListener('resize',away);document.addEventListener('wheel',away,{passive:true,capture:true});
    menuCleanup=()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',keys,true);removeEventListener('resize',away);document.removeEventListener('wheel',away,true);};
  }

  // Add / edit dialog, like Chrome's "Добавить ярлык".
  function closeDialog(){const current=dialog;dialog=null;if(current?.open)current.close();current?.remove();}
  function openDialog(index=null){
    closeDialog();closeMenu();
    const editing=index===null?null:items()[index];
    if(index!==null&&!editing)return;
    const title=el('input',{maxlength:160,value:editing?.title||'',autocomplete:'off',placeholder:t('Как подписать ярлык')});
    const url=el('input',{type:'text',inputmode:'url',value:editing?.url||'',placeholder:t('например, ya.ru'),autocomplete:'off',spellcheck:'false',autocapitalize:'off'});
    const error=el('p',{class:'form-error',role:'alert'});
    const done=el('button',{class:'button primary',type:'submit'},t('Готово'));
    const check=()=>{done.disabled=!normalizeUrl(url.value);error.textContent='';};
    url.addEventListener('input',check);
    url.addEventListener('blur',()=>{if(url.value.trim()&&!normalizeUrl(url.value))error.textContent=t('Проверьте адрес: например, ya.ru или https://example.com');});
    const form=el('form',{class:'link-dialog-form',onSubmit:event=>{
      event.preventDefault();
      const href=normalizeUrl(url.value);
      if(!href){error.textContent=t('Проверьте адрес: например, ya.ru или https://example.com');url.focus();return;}
      const entry={title:title.value.trim()||hostOf(href)||href,url:href};
      const list=items().slice();
      if(editing){const at=list.indexOf(editing);list[at>=0?at:index]={...editing,...entry};}else list.push(entry);
      closeDialog();
      save(list);
    }},
      el('label',{class:'field'},el('span',{},t('Название')),title),
      el('label',{class:'field'},el('span',{},t('Адрес сайта')),url),
      error,
      el('div',{class:'modal-actions'},
        editing?el('button',{type:'button',class:'button link-dialog-remove',onClick:()=>{closeDialog();remove(index);}},t('Удалить')):null,
        el('button',{type:'button',class:'button',onClick:closeDialog},t('Отмена')),done));
    dialog=el('dialog',{class:'modal small link-dialog','aria-label':editing?t('Изменить ярлык'):t('Добавить ярлык')},
      el('h2',{},editing?t('Изменить ярлык'):t('Добавить ярлык')),form);
    // Adding in the extension: the most visited sites from Chrome as one-tap suggestions.
    if(!editing&&chromeSites()){
      const box=el('div',{class:'link-suggestions'});form.insertBefore(box,error.nextSibling);
      const fill=item=>{title.value=item.title||hostOf(item.url);url.value=item.url;check();done.focus();};
      const show=async()=>{
        const taken=new Set(items().map(item=>item.url));
        const list=(await topSites(16)).filter(item=>!taken.has(item.url)).slice(0,8);
        if(!list.length){box.remove();return;}
        box.replaceChildren(el('span',{class:'link-suggestions-title'},t('Часто посещаемые')),
          el('div',{class:'link-suggestion-chips'},...list.map(item=>el('button',{type:'button',class:'link-suggestion',title:item.url,onClick:()=>fill(item)},tileIcon(item),el('span',{},displayTitle(item))))));
      };
      hasPermissions(TOP_PERMISSIONS).then(granted=>{
        if(granted)show();
        else box.replaceChildren(el('button',{type:'button',class:'text-button link-suggestions-ask',onClick:async()=>{if(await askPermissions(TOP_PERMISSIONS))show();}},t('Выбрать из часто посещаемых')));
      });
    }
    dialog.addEventListener('close',()=>{if(dialog?.open===false)closeDialog();});
    dialog.addEventListener('click',event=>{if(event.target===dialog)closeDialog();});
    document.body.append(dialog);dialog.showModal();check();
    (editing?title:url).focus();
  }

  // Mouse and pen: drag a tile onto another to reorder. Touch: long press opens the menu.
  function pointerDown(event,node,more,index){
    if(!event.isPrimary||event.button!==0||event.target.closest('.link-more'))return;
    if(event.pointerType==='touch'){
      press={pointerId:event.pointerId,x:event.clientX,y:event.clientY,timer:setTimeout(()=>{press=null;suppressUntil=performance.now()+700;if(menu?.anchor!==more)openMenu(more,index);},480)};
      listen(true);return;
    }
    event.preventDefault(); // no text selection; click still follows
    drag={node,pointerId:event.pointerId,x:event.clientX,y:event.clientY,active:false};
    listen(true);
  }
  function listen(on){
    const method=on?'addEventListener':'removeEventListener';
    document[method]('pointermove',onMove,true);document[method]('pointerup',onUp,true);
    document[method]('pointercancel',onCancel,true);document[method]('keydown',onKey,true);
  }
  function stopGestures(){
    if(press)clearTimeout(press.timer);press=null;
    if(drag){drag.node.classList.remove('dragging');grid.classList.remove('reordering');}
    drag=null;moving.clear();listen(false);
  }
  function onMove(event){
    if(press&&event.pointerId===press.pointerId){if(Math.hypot(event.clientX-press.x,event.clientY-press.y)>8)stopGestures();return;}
    if(!drag||event.pointerId!==drag.pointerId)return;
    if(!drag.active){
      if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5)return;
      drag.active=true;drag.node.classList.add('dragging');grid.classList.add('reordering');closeMenu();
    }
    place(event.clientX,event.clientY);
  }
  // The tile under the pointer decides the slot: its left half puts the dragged tile before it,
  // the right half after it. Tiles still sliding into place are skipped: their painted position
  // is the old one, and reading it made tiles jump back and forth.
  function place(x,y){
    drag.lastX=x;drag.lastY=y;
    const target=document.elementFromPoint(x,y)?.closest('.link-tile');
    if(!target||target===drag.node||target.parentNode!==grid||target.classList.contains('link-add')||moving.has(target))return;
    const r=target.getBoundingClientRect(),ref=x>r.left+r.width/2?target.nextSibling:target;
    if(ref===drag.node||ref===drag.node.nextSibling)return;
    animate(()=>grid.insertBefore(drag.node,ref));
  }
  function onUp(event){
    if(press&&event.pointerId===press.pointerId){stopGestures();return;}
    if(!drag||event.pointerId!==drag.pointerId)return;
    const active=drag.active;stopGestures();if(!active)return;
    suppressUntil=performance.now()+400;
    const list=items(),order=[...grid.querySelectorAll('.link-tile:not(.link-add)')].map(tile=>Number(tile.dataset.index));
    if(order.length!==list.length||order.every((value,i)=>value===i)){render();return;}
    save(order.map(i=>list[i]));
  }
  function onCancel(event){
    if(press?.pointerId===event.pointerId){stopGestures();return;}
    if(drag?.pointerId===event.pointerId){const active=drag.active;stopGestures();if(active)render();}
  }
  function onKey(event){
    if(event.key!=='Escape'||!drag?.active)return;
    event.preventDefault();event.stopPropagation();stopGestures();suppressUntil=performance.now()+400;render();
  }
  // Positions in the card's own coordinates, so zoom and rotation do not skew the animation.
  function animate(change){
    if(reducedMotion()){change();return;}
    const tiles=[...grid.children],before=new Map(tiles.map(tile=>[tile,[tile.offsetLeft,tile.offsetTop]]));
    change();
    for(const tile of tiles){
      const [x,y]=before.get(tile),dx=x-tile.offsetLeft,dy=y-tile.offsetTop;
      if(!dx&&!dy)continue;
      const slide=tile.animate?.([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:170,easing:'cubic-bezier(.2,.7,.3,1)'});
      if(!slide)continue;
      moving.set(tile,slide);
      slide.onfinish=slide.oncancel=()=>{if(moving.get(tile)!==slide)return;moving.delete(tile);if(drag?.active)place(drag.lastX,drag.lastY);};
    }
  }
  grid.addEventListener('click',event=>{if(performance.now()<suppressUntil){event.preventDefault();event.stopPropagation();}},true);

  render();
  return {element:root,dispose(){stopGestures();closeMenu();closeDialog();}};
}

export const links={type:'links',version:1,title:tk('Ярлыки'),description:tk('Любимые сайты плитками, как на новой вкладке Chrome.'),icon:'links',tone:'sand',size:{w:340,h:250},createData:()=>({items:[]}),
  validate:d=>Array.isArray(d.items)&&d.items.length<=MAX_LINKS&&d.items.every(item=>typeof item.title==='string'&&typeof item.url==='string'&&safeUrl(item.url)),
  renderCard:ctx=>shortcuts(ctx),
  renderScreen(ctx){
    const view=shortcuts(ctx,{screen:true});
    return view;
  }
};
