// The window of the extension's button: the open page goes to the board as a shortcut, a task or a note.
import {el} from './core/dom.js';
import {icon} from './core/icons.js';
import {t,setLang,getLang} from './core/i18n.js';
import {registry} from './widgets/index.js';
import {hostOf,faviconUrl} from './widgets/links-data.js';
import {openStored,readTargets,saveTargets,saveToBoard} from './core/capture.js';

const local=chrome.storage.local,root=document.getElementById('save');
const openBoard=()=>{chrome.tabs.create({url:chrome.runtime.getURL('board/index.html')});window.close();};

async function start(){
  const [board,targets,[tab]]=await Promise.all([openStored(local,registry),readTargets(local),chrome.tabs.query({active:true,currentWindow:true})]);
  const state=board?.store.state,theme=state?.theme;
  setLang(state?state.lang??'ru':undefined);
  document.documentElement.lang=getLang();document.documentElement.dir=getLang()==='he'?'rtl':'ltr';
  document.documentElement.dataset.theme=theme==='dark'||theme!=='light'&&matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';
  if(!board){root.replaceChildren(el('div',{class:'empty'},el('p',{},t('Сначала откройте доску: она ещё не создана.')),el('button',{type:'button',onClick:openBoard},t('Открыть доску'))));return;}
  const page={title:(tab?.title??'').trim(),url:/^https?:/i.test(tab?.url??'')?tab.url:''};
  let kind=page.url?'links':'tasks';
  const texts={links:page.title,tasks:page.url?page.title:'',note:''};

  const error=el('p',{class:'error',role:'alert'}),slot=el('div'),where=el('select',{});
  const kinds=[['links',t('Ссылка'),'links'],['tasks',t('Задача'),'tasks'],['note',t('Заметка'),'note']];
  function draw(){
    const input=el('textarea',{rows:kind==='note'?'3':'1',maxlength:kind==='links'?'200':'1000',value:texts[kind],onInput:()=>{texts[kind]=input.value;error.textContent='';},
      onKeydown:event=>{if(event.key==='Enter'&&(kind!=='note'||event.ctrlKey||event.metaKey)&&!event.shiftKey&&!event.isComposing){event.preventDefault();form.requestSubmit();}}});
    slot.replaceChildren(el('label',{class:'field'},el('span',{},kind==='links'?t('Название'):kind==='tasks'?t('Текст задачи'):t('Заметка')),input));
    const cards=saveTargets(board.store,kind),fresh=el('option',{value:'new'},t('Новая карточка'));
    const names=cards.map(card=>el('option',{value:card.id},[...board.store.ancestors(card.id).slice(0,-1),card].map(node=>node.title).join(' › ')));
    where.replaceChildren(...kind==='note'?[fresh,...names]:[...names,fresh]);
    where.value=cards.some(card=>card.id===targets[kind])||targets[kind]==='new'?targets[kind]:where.options[0].value;
    input.focus();input.select();
  }
  const form=el('form',{onSubmit:async event=>{
    event.preventDefault();const text=texts[kind].trim();
    try{
      const what=kind==='links'?{kind,title:text||page.title,url:page.url}:kind==='tasks'?{kind,text,title:'',url:page.url}:{kind,text,title:page.title,url:page.url};
      const result=await saveToBoard({local,registry,what,target:where.value});
      root.replaceChildren(el('div',{class:'done',role:'status'},icon('check'),el('strong',{},result.duplicate?t('Эта ссылка уже есть на доске.'):t('Сохранено на доску')),el('span',{},result.card)));
      setTimeout(()=>window.close(),result.duplicate?1800:1100);
    }catch(problem){error.textContent=problem.message;}
  }},
    page.url?el('div',{class:'page'},el('img',{alt:'',src:faviconUrl(page.url,{extension:true,size:32})}),el('span',{},hostOf(page.url))):null,
    el('div',{class:'kinds',role:'radiogroup','aria-label':t('Сохранить на доску')},kinds.map(([key,label,glyph])=>el('label',{},
      el('input',{type:'radio',name:'kind',value:key,checked:key===kind,disabled:key==='links'&&!page.url,onChange:()=>{kind=key;error.textContent='';draw();}}),icon(glyph),label))),
    slot,el('label',{class:'field'},el('span',{},t('Куда')),where),error,
    el('div',{class:'actions'},el('button',{type:'button',onClick:openBoard},t('Открыть доску')),el('button',{type:'submit',class:'primary'},t('Сохранить'))));
  root.replaceChildren(form);draw();
}
start().catch(problem=>{root.replaceChildren(el('div',{class:'empty'},el('p',{class:'error',role:'alert'},problem.message),el('button',{type:'button',onClick:openBoard},t('Открыть доску'))));});
