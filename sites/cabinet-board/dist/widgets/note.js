import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk} from '../core/i18n.js';
import {parseNote,toggleCheck,continueList,toggleLines,toggleBold} from './note-data.js';

// Like a sticky note in Google Keep: click the text and type right on the card, it saves by itself. While nobody types
// (0.63.0) the note is shown laid out: lists, boxes that can be ticked, headings, bold and links that open.
// The separate screen is a larger editor for the same text. Data format v1: {body}.
function words(pieces){
  return pieces.map(piece=>{
    const text=piece.url?el('a',{href:piece.url,rel:'noopener noreferrer',draggable:'false','data-at':piece.at},piece.text):el('span',{'data-at':piece.at},piece.text);
    return piece.bold?el('strong',{},text):text;
  });
}
function line(entry,onCheck){
  const text=el('span',{class:'note-words',dir:'auto','data-end':entry.at+entry.pieces.reduce((sum,piece)=>Math.max(sum,piece.at-entry.at+piece.text.length),0)},words(entry.pieces));
  const props=(name,extra={})=>({class:'note-line '+name,...(entry.indent?{style:'--indent:'+entry.indent}:{}),...extra});
  if(entry.kind==='heading')return el('div',{class:'note-line note-heading is-'+entry.level,role:'heading','aria-level':String(entry.level+2)},text);
  if(entry.kind==='item')return el('div',props(''),el('span',{class:'note-mark','aria-hidden':'true'},'•'),text);
  if(entry.kind==='number')return el('div',props(''),el('span',{class:'note-mark'},entry.number+'.'),text);
  if(entry.kind==='check')return el('div',props('note-check'+(entry.done?' is-done':'')),
    el('input',{type:'checkbox',class:'note-box','data-no-card-drag':true,checked:entry.done,'aria-label':entry.pieces.map(piece=>piece.text).join('')||t('Пункт'),onChange:event=>onCheck(entry.line,event.target.checked)}),text);
  return el('div',{class:'note-line'},text);
}
/** The place in the note's text under the pointer. */
function placeAt(view,event,length){
  const spot=document.caretPositionFromPoint?.(event.clientX,event.clientY),range=spot?null:document.caretRangeFromPoint?.(event.clientX,event.clientY);
  const node=spot?.offsetNode??range?.startContainer,offset=spot?.offset??range?.startOffset??0;
  if(!node||!view.contains(node))return length;
  const holder=node.nodeType===3?node.parentElement.closest('[data-at]'):null;
  if(holder)return Number(holder.dataset.at)+offset;
  const row=(node.nodeType===3?node.parentElement:node).closest?.('.note-line')?.querySelector('.note-words');
  return row?Number(row.dataset.end):length;
}

function editor(ctx,{screen=false}={}){
  const root=el('div',{class:'note'+(screen?' note-screen':'')});
  let body=ctx.node.data.body,debounce,input=null;
  const save=()=>{
    clearTimeout(debounce);
    if(input)body=input.value;
    const data=ctx.latest()?.data;
    if(!data||body===data.body)return;
    ctx.update({...data,body},{render:false,silent:true});
  };

  function show(){
    input=null;
    const view=el('div',{class:'note-view'+(screen?'':' card-scroll'),tabindex:'0',role:'group','aria-label':t('Текст заметки: {title}',{title:ctx.node.title}),
      onClick:event=>{
        if(event.defaultPrevented||event.target.closest('a,input')||!getSelection().isCollapsed)return;
        write(placeAt(view,event,body.length));
      },
      onKeydown:event=>{if(event.key==='Enter'&&event.target===view){event.preventDefault();write(body.length);}}},
      parseNote(body).map(entry=>line(entry,(at,done)=>{
        body=toggleCheck(body,at,done);save();
        const top=view.scrollTop;show();const next=root.querySelector('.note-view');next.scrollTop=top;
        next.querySelectorAll('.note-line')[at]?.querySelector('input')?.focus({preventScroll:true});
      })));
    root.replaceChildren(view);
  }

  function write(caret=null){
    const scroll=root.querySelector('.note-view')?.scrollTop??0;
    const field=input=el('textarea',{class:screen?'note-editor':'note-inline card-scroll','aria-label':t('Текст заметки: {title}',{title:ctx.node.title}),
      placeholder:screen?t('Начните писать…'):t('Заметка…'),maxlength:100000,value:body,spellcheck:'true',dir:'auto'});
    // In the list view and on the screen the note is as tall as its text (CSS field-sizing where supported).
    const grow=()=>{
      if(globalThis.CSS?.supports?.('field-sizing','content')||!field.closest('.list-view,.detail-content'))return;
      field.style.height='auto';field.style.height=field.scrollHeight+2+'px';
    };
    // Through the browser's own typing, so that its Ctrl+Z takes the change back too.
    const change=({from,to,insert,select})=>{
      field.focus({preventScroll:true});field.setSelectionRange(from,to);
      if(!document.execCommand(insert?'insertText':'delete',false,insert)){field.setRangeText(insert,from,to,'end');field.dispatchEvent(new Event('input'));}
      if(select)field.setSelectionRange(...select);
    };
    const lines=kind=>()=>change(toggleLines(field.value,field.selectionStart,field.selectionEnd,kind));
    const bold=()=>change(toggleBold(field.value,field.selectionStart,field.selectionEnd));
    const tool=(label,name,run)=>el('button',{type:'button',title:label,'aria-label':label,'data-no-card-drag':true,onPointerdown:event=>event.preventDefault(),onClick:run},icon(name));
    const tools=el('div',{class:'note-tools',role:'toolbar','aria-label':t('Оформление текста'),hidden:!screen},
      tool(t('Список с галочками'),'checkbox',lines('check')),tool(t('Список'),'list',lines('item')),tool(t('Заголовок'),'heading',lines('heading')),tool(t('Жирный')+' (Ctrl+B)','bold',bold));
    field.addEventListener('input',()=>{grow();clearTimeout(debounce);debounce=setTimeout(save,400);});
    field.addEventListener('focus',()=>{tools.hidden=false;});
    field.addEventListener('blur',event=>{
      save();
      if(tools.contains(event.relatedTarget)||!document.hasFocus())return; // another window took the focus: the caret stays
      if(!screen)tools.hidden=true;
      if(body.trim()&&field.isConnected)show();
    });
    field.addEventListener('keydown',event=>{
      if(event.isComposing)return;
      if(event.key==='Escape'&&!screen){event.preventDefault();field.blur();}
      if(event.key==='Enter'&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey&&field.selectionStart===field.selectionEnd){
        const next=continueList(field.value,field.selectionStart);if(next){event.preventDefault();change(next);}
      }
      if((event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&event.code==='KeyB'){event.preventDefault();bold();}
    });
    root.replaceChildren(field,tools);
    requestAnimationFrame(grow);
    if(caret!==null){field.focus({preventScroll:true});field.setSelectionRange(caret,caret);field.scrollTop=scroll;}
  }

  if(body.trim())show();else write();
  return {element:root,dispose:()=>{if(input)save();clearTimeout(debounce);}};
}

export const note={type:'note',version:1,title:tk('Заметка'),description:tk('Мысль на полях или целая история.'),icon:'note',tone:'paper',size:{w:290,h:250},
  createData:()=>({body:''}),validate:d=>typeof d.body==='string'&&d.body.length<=100000,
  renderCard:ctx=>editor(ctx),
  renderScreen:ctx=>editor(ctx,{screen:true}),
};
