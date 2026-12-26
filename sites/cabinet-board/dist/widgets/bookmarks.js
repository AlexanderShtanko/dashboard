import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk} from '../core/i18n.js';
import {openDialog,field} from '../core/ui.js';
import {inExtension,hasPermissions,askPermissions,watchSites} from '../core/chrome-sites.js';
import {BOOKMARK_PERMISSIONS,bookmarkRoots,followPath,pathOf,flatFolders,watchBookmarks} from '../core/chrome-bookmarks.js';
import {favicon} from './sites.js';
import {displayTitle} from './links-data.js';

// «Закладки» (0.64.0): one folder of Chrome's bookmarks, with the folders inside it to step into.
// Only the path of the folder is saved. Data format v1: {path:[root id, name, name…]}.
function view(ctx,{screen=false}={}){
  const head=el('div',{class:'bookmarks-head'}),body=el('div',{class:'sites-body card-scroll'});
  const root=el('div',{class:'sites bookmarks'+(screen?' sites-screen':'')},head,body);
  let alive=true,run=0,inside=[],stopWatch=null; // inside: names of the folders stepped into since the card opened
  const home=()=>ctx.latest().data.path;
  const message=(text,button)=>{head.replaceChildren();body.replaceChildren(el('div',{class:'sites-empty'},el('p',{},text),button||null));};
  const step=names=>{inside=names;body.scrollTop=0;draw();};

  function choose(roots,path){
    const folders=flatFolders(roots),select=el('select',{},folders.map(({folder,depth},i)=>el('option',{value:String(i)},'\u2003'.repeat(depth)+(folder.title||t('Без названия')))));
    select.value=String(Math.max(0,folders.findIndex(entry=>JSON.stringify(entry.path)===JSON.stringify(path))));
    openDialog({title:t('Папка закладок'),body:[field(t('Папка'),select)],submitLabel:t('Выбрать'),
      onSubmit:()=>{const chosen=folders[Number(select.value)];if(!chosen)return;ctx.update({...ctx.latest().data,path:chosen.path},{render:false,silent:true});step([]);}});
  }
  async function draw(){
    const mine=++run;
    if(!inExtension()){message(t('Работает в расширении Chrome: там видны закладки браузера.'));return;}
    if(!await hasPermissions(BOOKMARK_PERMISSIONS)){
      if(mine===run&&alive)message(t('Доске нужен доступ к закладкам Chrome.'),
        el('button',{type:'button',class:'button primary','data-no-card-drag':true,onClick:async()=>{if(await askPermissions(BOOKMARK_PERMISSIONS))draw();}},t('Разрешить')));
      return;
    }
    const roots=await bookmarkRoots();if(mine!==run||!alive)return;
    stopWatch??=watchBookmarks(later);
    const chain=followPath(roots,[...home(),...inside]),folder=chain.at(-1)??roots[0];
    if(!folder){message(t('Закладок пока нет.'));return;}
    const depth=followPath(roots,home()).length,deeper=chain.length>depth;inside=chain.slice(depth).map(entry=>entry.title);
    head.replaceChildren(...[
      deeper?el('button',{type:'button',class:'icon-button bookmarks-back','aria-label':t('Назад'),title:t('Назад'),onClick:()=>step(inside.slice(0,-1))},icon('arrow-left')):null,
      el('span',{class:'bookmarks-name'},folder.title||t('Закладки')),
      el('button',{type:'button',class:'icon-button','aria-label':t('Выбрать папку'),title:t('Выбрать папку'),onClick:()=>choose(roots,pathOf(chain))},icon('folder')),
    ].filter(Boolean));
    if(!folder.folders.length&&!folder.sites.length){body.replaceChildren(el('div',{class:'sites-empty'},el('p',{},t('В этой папке пусто.'))));return;}
    body.replaceChildren(el('ul',{class:'sites-list bookmarks-list'},
      folder.folders.map(child=>el('li',{},el('button',{type:'button',class:'site-row','data-no-card-drag':true,onClick:()=>step([...inside,child.title])},
        el('span',{class:'site-icon bookmarks-folder'},icon('folder')),el('span',{class:'site-title'},child.title||t('Без названия'))))),
      folder.sites.map(item=>el('li',{},el('a',{class:'site-row',href:item.url,rel:'noreferrer',title:displayTitle(item)+'\n'+item.url,'data-no-card-drag':true,draggable:'false'},
        favicon(item),el('span',{class:'site-title'},displayTitle(item)))))));
  }
  let pending;
  function later(){clearTimeout(pending);pending=setTimeout(()=>alive&&draw(),300);}
  draw();
  const stop=inExtension()?watchSites(later):()=>{};
  return {element:root,dispose(){alive=false;clearTimeout(pending);stop();stopWatch?.();}};
}

export const bookmarks={type:'bookmarks',version:1,title:tk('Закладки'),description:tk('Папка закладок Chrome прямо на доске.'),icon:'bookmark',size:{w:320,h:320},minSize:{w:220,h:180},
  createData:()=>({path:['1']}),
  validate:data=>!!data&&Array.isArray(data.path)&&data.path.length<=20&&data.path.every(name=>typeof name==='string'),
  renderCard:ctx=>view(ctx),
  renderScreen:ctx=>view(ctx,{screen:true}),
};
