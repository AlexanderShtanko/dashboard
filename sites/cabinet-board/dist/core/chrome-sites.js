// Sites from Chrome itself: the most visited ones (chrome.topSites) and recently closed tabs (chrome.sessions).
// The permissions are optional (manifest optional_permissions), asked for on the first tap, so an update of
// the extension shows no new warning to people who never use this. Outside the extension none of it exists.
import {safeUrl} from './dom.js';

export const TOP_PERMISSIONS=['topSites'];
export const CLOSED_PERMISSIONS=['sessions','tabs']; // without "tabs" closed tabs come without their address and title

const api=()=>globalThis.chrome;
export const inExtension=()=>globalThis.location?.protocol==='chrome-extension:'&&!!api()?.runtime?.id;
const canAsk=()=>!!api()?.permissions?.contains;

export async function hasPermissions(permissions){
  if(!canAsk())return false;
  try{return await api().permissions.contains({permissions});}catch{return false;}
}
/** Must run inside a click handler: Chrome shows its prompt only for a user gesture. */
export async function askPermissions(permissions){
  if(!canAsk())return false;
  try{return await api().permissions.request({permissions});}catch{return false;}
}

/** Clean list of {title,url}: only http(s) and file addresses, no duplicates, no pages of this extension. */
export function cleanSites(list,limit=20){
  const seen=new Set(),result=[];
  for(const item of list||[]){
    const url=safeUrl(item?.url||'');
    if(!url||!/^(https?|file):/i.test(url)||seen.has(url))continue;
    seen.add(url);result.push({title:String(item.title||'').trim(),url});
    if(result.length>=limit)break;
  }
  return result;
}
export async function topSites(limit=12){
  if(!api()?.topSites?.get)return [];
  try{return cleanSites(await api().topSites.get(),limit);}catch{return [];}
}
/** Recently closed tabs (and the tabs of closed windows), newest first: {title,url,sessionId,closedAt}. */
export function flattenClosed(sessions,limit=15){
  const result=[],seen=new Set();
  for(const session of sessions||[]){
    const at=(session.lastModified||0)*1000;
    const tabs=session.tab?[session.tab]:session.window?.tabs||[];
    for(const tab of tabs){
      const url=safeUrl(tab?.url||'');
      if(!url||!/^(https?|file):/i.test(url)||seen.has(url))continue;
      seen.add(url);
      result.push({title:String(tab.title||'').trim(),url,sessionId:tab.sessionId||session.window?.sessionId||null,closedAt:at});
      if(result.length>=limit)return result;
    }
  }
  return result;
}
export async function recentlyClosed(limit=15){
  if(!api()?.sessions?.getRecentlyClosed)return [];
  try{return flattenClosed(await api().sessions.getRecentlyClosed({maxResults:25}),limit);}catch{return [];}
}
/** Brings a closed tab back with its history; falls back to opening its address. */
export async function reopen(item,{newTab=false}={}){
  if(item.sessionId&&api()?.sessions?.restore&&!newTab){
    try{await api().sessions.restore(item.sessionId);return;}catch{/* Already restored elsewhere: open the address. */}
  }
  if(newTab)globalThis.open(item.url,'_blank','noopener');else globalThis.location.href=item.url;
}
/** Called when Chrome's lists change, so a card can redraw itself. Returns a stop function. */
export function watchSites(listener){
  const chrome=api(),stops=[];
  const on=(event,fn)=>{if(event?.addListener){event.addListener(fn);stops.push(()=>event.removeListener(fn));}};
  on(chrome?.sessions?.onChanged,listener);
  on(chrome?.permissions?.onAdded,listener);
  on(chrome?.permissions?.onRemoved,listener);
  const visible=()=>{if(!document.hidden)listener();};
  document.addEventListener('visibilitychange',visible);stops.push(()=>document.removeEventListener('visibilitychange',visible));
  return ()=>stops.forEach(stop=>stop());
}
