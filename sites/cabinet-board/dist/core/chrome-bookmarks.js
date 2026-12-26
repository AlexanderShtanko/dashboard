// Chrome's bookmarks for the card «Закладки» (0.64.0). Like the other permissions, "bookmarks" is optional and asked for
// on the first tap; nothing is ever changed in the browser's bookmarks.
import {cleanSites} from './chrome-sites.js';

export const BOOKMARK_PERMISSIONS=['bookmarks'];
const api=()=>globalThis.chrome?.bookmarks;

/** The whole tree as folders: [{id, title, folders, sites}], one for each root Chrome has (the bar, other, mobile). */
export async function bookmarkRoots(){
  try{return (await api().getTree())[0]?.children?.map(folderOf)??[];}catch{return [];}
}
export function folderOf(node){
  const children=node.children??[];
  return {id:String(node.id),title:String(node.title||'').trim(),folders:children.filter(child=>!child.url).map(folderOf),sites:cleanSites(children.filter(child=>child.url),300)};
}
/**
 * A folder by its path: the id of a root (the same in every Chrome) and the names below it, so the choice also works
 * on another computer, where the folders inside have other ids. Returns the chain from the root to the folder, as far as it exists.
 */
export function followPath(roots,path){
  const chain=[];let level=roots;
  for(const [i,name] of (path??[]).entries()){
    const next=level.find(folder=>i===0?folder.id===name:folder.title===name);
    if(!next)break;
    chain.push(next);level=next.folders;
  }
  return chain;
}
export const pathOf=chain=>chain.map((folder,i)=>i===0?folder.id:folder.title);
/** Every folder with its path and depth, for a list to choose from. */
export function flatFolders(roots,path=[]){
  return roots.flatMap(folder=>{const here=[...path,path.length?folder.title:folder.id];return [{folder,path:here,depth:path.length},...flatFolders(folder.folders,here)];});
}
export function watchBookmarks(listener){
  const events=['onCreated','onRemoved','onChanged','onMoved','onChildrenReordered','onImportEnded'].map(name=>api()?.[name]).filter(event=>event?.addListener);
  for(const event of events)event.addListener(listener);
  return ()=>{for(const event of events)event.removeListener(listener);};
}
