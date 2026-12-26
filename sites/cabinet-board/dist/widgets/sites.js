import {el} from '../core/dom.js';
import {t,tk,formatter} from '../core/i18n.js';
import {hostOf,displayTitle,avatarLetter,avatarColor,faviconUrl} from './links-data.js';
import {inExtension,hasPermissions,askPermissions,topSites,recentlyClosed,reopen,watchSites,TOP_PERMISSIONS,CLOSED_PERMISSIONS} from '../core/chrome-sites.js';

// «Сайты из Chrome»: the most visited sites and recently closed tabs, straight from the browser.
// Nothing of it is saved with the board: only which list is shown. Data format v1: {mode:'top'|'closed'}.
const MODES=[['top',tk('Часто посещаемые')],['closed',tk('Недавно закрытые')]];
const timeFormat=formatter(locale=>new Intl.RelativeTimeFormat(locale,{numeric:'auto',style:'short'}));
function ago(at){
  if(!at)return '';
  const minutes=Math.round((Date.now()-at)/60000);
  if(minutes<1)return t('только что');
  if(minutes<60)return timeFormat().format(-minutes,'minute');
  const hours=Math.round(minutes/60);
  return hours<24?timeFormat().format(-hours,'hour'):timeFormat().format(-Math.round(hours/24),'day');
}
export function favicon(item){
  const letter=el('span',{class:'link-letter','aria-hidden':'true'},avatarLetter(item));
  letter.style.setProperty('--avatar',avatarColor(item));
  const circle=el('span',{class:'site-icon'},letter);
  const img=el('img',{alt:'',draggable:'false',decoding:'async',referrerpolicy:'no-referrer'});
  img.addEventListener('load',()=>{if(img.naturalWidth>1)circle.classList.add('has-favicon');else img.remove();});
  img.addEventListener('error',()=>img.remove());
  img.src=faviconUrl(item.url,{extension:inExtension(),size:32});
  circle.append(img);return circle;
}

function view(ctx,{screen=false}={}){
  const tabs=el('div',{class:'sites-tabs',role:'tablist'});
  const body=el('div',{class:'sites-body card-scroll'});
  const root=el('div',{class:'sites'+(screen?' sites-screen':'')},tabs,body);
  let alive=true,generation=0;
  const mode=()=>ctx.latest().data.mode==='closed'?'closed':'top';

  function drawTabs(){
    tabs.replaceChildren(...MODES.map(([key,label])=>el('button',{type:'button',role:'tab',class:'sites-tab','aria-selected':String(mode()===key),'data-no-card-drag':true,
      onClick:()=>{if(mode()===key)return;ctx.update({...ctx.latest().data,mode:key},{render:false,silent:true});drawTabs();draw();}},t(label))));
  }
  function message(text,button){body.replaceChildren(el('div',{class:'sites-empty'},el('p',{},text),button||null));}
  async function draw(){
    const run=++generation,current=mode();
    if(!inExtension()){message(t('Работает в расширении Chrome: там видны часто посещаемые сайты и недавно закрытые вкладки.'));return;}
    const permissions=current==='top'?TOP_PERMISSIONS:CLOSED_PERMISSIONS;
    if(!await hasPermissions(permissions)){
      if(run!==generation||!alive)return;
      message(current==='top'?t('Доске нужен доступ к списку часто посещаемых сайтов.'):t('Доске нужен доступ к недавно закрытым вкладкам.'),
        el('button',{type:'button',class:'button primary','data-no-card-drag':true,onClick:async()=>{if(await askPermissions(permissions))draw();}},t('Разрешить')));
      return;
    }
    const items=current==='top'?await topSites(screen?24:12):await recentlyClosed(screen?25:15);
    if(run!==generation||!alive)return;
    if(!items.length){message(current==='top'?t('Chrome пока не собрал часто посещаемые сайты.'):t('Недавно закрытых вкладок нет.'));return;}
    body.replaceChildren(el('ul',{class:'sites-list'},...items.map(item=>{
      const title=displayTitle(item),meta=current==='closed'?[hostOf(item.url),ago(item.closedAt)].filter(Boolean).join(' · '):hostOf(item.url);
      const inner=[favicon(item),el('span',{class:'site-text'},el('span',{class:'site-title'},title),el('span',{class:'site-meta'},meta))];
      if(current==='top')return el('li',{},el('a',{class:'site-row',href:item.url,rel:'noreferrer',title:title+'\n'+item.url,'data-no-card-drag':true,draggable:'false'},...inner));
      const row=el('a',{class:'site-row',href:item.url,rel:'noreferrer',title:title+'\n'+item.url,'data-no-card-drag':true,draggable:'false'},...inner);
      // A plain click brings the tab back with its history; Ctrl/⌘/Shift or the middle button opens the address in a new tab as usual.
      row.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.button!==0)return;event.preventDefault();reopen(item);});
      return el('li',{},row);
    })));
  }
  drawTabs();draw();
  let pending;
  const stop=inExtension()?watchSites(()=>{clearTimeout(pending);pending=setTimeout(()=>alive&&draw(),300);}):()=>{};
  return {element:root,dispose(){alive=false;clearTimeout(pending);stop();}};
}

export const sites={type:'sites',version:1,title:tk('Сайты из Chrome'),description:tk('Часто посещаемые сайты и недавно закрытые вкладки — прямо из браузера.'),
  icon:'sites',size:{w:320,h:320},minSize:{w:240,h:200},
  createData:()=>({mode:'top'}),
  validate:d=>d&&(d.mode==='top'||d.mode==='closed'),
  renderCard:ctx=>view(ctx),
  renderScreen:ctx=>view(ctx,{screen:true})
};
