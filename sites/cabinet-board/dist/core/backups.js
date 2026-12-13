// Automatic copies of the board, kept on this device only (never synced): a bad merge, a wrong import
// or a deleted folder can always be taken back from «Меню → Данные → Резервные копии».
// A copy is {at, reason, cards, json}; the list is newest first.
// Kept: up to RECENT copies from the last 24 hours, then one per day (the latest of that day) for DAYS days.
export const BACKUP_KEY='cabinet-board:backups:v1';
export const HOUR=3600000;
export const DAY=24*HOUR;
const RECENT=6,DAYS=14;
export const BACKUP_REASONS=['daily','auto','sync','import','restore','template'];
const valid=entry=>entry&&typeof entry==='object'&&Number.isFinite(entry.at)&&typeof entry.json==='string'&&entry.json.length>0;
export function parseBackups(raw){
  try{const list=JSON.parse(raw||'[]');return Array.isArray(list)?list.filter(valid).sort((a,b)=>b.at-a.at):[];}catch{return [];}
}
const dayOf=at=>{const d=new Date(at);return d.getFullYear()*10000+d.getMonth()*100+d.getDate();};
/** Thins a list out to what is kept (see above). */
export function pruneBackups(list,now=Date.now()){
  const kept=[],days=new Set();let recent=0;
  for(const entry of [...list].sort((a,b)=>b.at-a.at)){
    if(now-entry.at<DAY&&entry.at<=now+HOUR){if(recent<RECENT){kept.push(entry);recent++;days.add(dayOf(entry.at));}continue;}
    if(now-entry.at>DAYS*DAY)continue;
    const day=dayOf(entry.at);if(days.has(day))continue;
    days.add(day);kept.push(entry);
  }
  return kept;
}
const countCards=json=>{try{return JSON.parse(json)?.nodes?.length??0;}catch{return 0;}};
/** The list with a copy of json added, or the same list when nothing is due: the newest copy is younger than gap, or holds the same board. */
export function withBackup(list,json,{reason='auto',gap=0,now=Date.now()}={}){
  if(typeof json!=='string'||!json)return list;
  const latest=list[0];
  if(latest&&(latest.json===json||now-latest.at<gap))return list;
  return pruneBackups([{at:now,reason:BACKUP_REASONS.includes(reason)?reason:'auto',cards:countCards(json),json},...list],now);
}
/** Saves the list; when the storage is full the oldest copies go first. Returns what was saved. */
export function storeBackups(storage,list){
  for(let keep=list.length;keep>=0;keep--){
    try{
      if(keep)storage.setItem(BACKUP_KEY,JSON.stringify(list.slice(0,keep)));else storage.removeItem(BACKUP_KEY);
      return list.slice(0,keep);
    }catch{/* Too big: try with one copy less. */}
  }
  return [];
}
/** Adds a copy through a synchronous storage (the page). Returns true when one was written. */
export function backup(storage,json,options){
  const list=parseBackups(storage.getItem(BACKUP_KEY)),next=withBackup(list,json,options);
  if(next===list)return false;
  storeBackups(storage,next);return true;
}
