// Reminders for tasks with a due time (0.35.0).
// Extension: the service worker keeps one chrome.alarms alarm per upcoming reminder and shows a Chrome
// notification when it rings, even with no board tab open. Web version: only while the page is open,
// through the Notification API. The permission is asked for when a time is first set.
import {upcomingReminders,parseReminder,REMINDER_PREFIX} from '../widgets/tasks-data.js';
import {t} from './i18n.js';

export const FIRED_KEY='cabinet-board:reminders-fired:v1';
const GRACE=15*60000; // a reminder missed while the computer slept still rings if it is at most this late
const chrome=()=>globalThis.chrome;
const inExtension=()=>globalThis.location?.protocol==='chrome-extension:'||!globalThis.document;

/** Asks for the right to show notifications; must run from a click. Resolves to true when allowed. */
export async function askReminderPermission(){
  try{
    if(chrome()?.permissions?.request&&inExtension())return await chrome().permissions.request({permissions:['notifications']});
    if(!globalThis.Notification)return false;
    if(Notification.permission==='granted')return true;
    return (await Notification.requestPermission())==='granted';
  }catch{return false;}
}

/** Is the card (or a folder above it) closed with a PIN? Then the notification does not show the task's text. */
export function isLocked(nodes,id){
  const byId=new Map(nodes.map(node=>[node.id,node]));const seen=new Set();
  for(let node=byId.get(id);node&&!seen.has(node.id);node=byId.get(node.parentId)){if(node.pinProtected)return true;seen.add(node.id);}
  return false;
}
export function reminderText(nodes,reminder){
  return isLocked(nodes,reminder.nodeId)?{title:t('Напоминание о задаче'),body:t('Задача в карточке под PIN-кодом.')}:{title:reminder.text,body:reminder.card};
}

// ── Service worker side ──
/** Puts the alarms in step with the board: one per reminder ahead, none for the rest. */
export async function scheduleReminders(nodes,now=Date.now()){
  const alarms=chrome()?.alarms;if(!alarms?.getAll)return;
  const wanted=new Map(upcomingReminders(nodes,{now,grace:GRACE}).map(r=>[r.name,r]));
  for(const alarm of await alarms.getAll()){
    if(!alarm.name.startsWith(REMINDER_PREFIX))continue;
    if(wanted.has(alarm.name))wanted.delete(alarm.name);else await alarms.clear(alarm.name);
  }
  for(const reminder of wanted.values())alarms.create(reminder.name,{when:Math.max(reminder.when,now+1000)});
}
/** An alarm rang: shows the notification if the task is still open with the same time, once. */
export async function ringReminder(name,nodes,{local,boardUrl,now=Date.now()}){
  const parsed=parseReminder(name);if(!parsed)return false;
  if(now-parsed.when>GRACE)return false;
  const reminder=upcomingReminders(nodes,{now,grace:GRACE,limit:1000}).find(r=>r.name===name);
  if(!reminder)return false;
  const {[FIRED_KEY]:raw}=await local.get(FIRED_KEY);
  let fired=[];try{fired=JSON.parse(raw||'[]');}catch{}
  if(!Array.isArray(fired))fired=[];
  if(fired.includes(name))return false;
  await local.set({[FIRED_KEY]:JSON.stringify([...fired,name].slice(-200))});
  const notifications=chrome()?.notifications;if(!notifications?.create)return false;
  const {title,body}=reminderText(nodes,reminder);
  notifications.create(name,{type:'basic',iconUrl:boardUrl.replace(/index\.html.*$/,'icons/icon-128.png'),title,message:body||'',priority:2,requireInteraction:true});
  return true;
}
/** A click on a reminder opens the board on that tasks card. */
export function openFromNotification(name,boardUrl){
  const parsed=parseReminder(name);if(!parsed)return false;
  chrome()?.tabs?.create?.({url:boardUrl+'#/widget/'+encodeURIComponent(parsed.nodeId)});
  chrome()?.notifications?.clear?.(name);
  return true;
}

// ── Web page side (no service worker alarms) ──
/** While the page is open: rings the next reminder on time. getNodes() gives the board; returns a re-plan function. */
export function pageReminders(getNodes,open){
  let timer=null;const fired=new Set();
  const plan=()=>{
    clearTimeout(timer);
    if(!globalThis.Notification||Notification.permission!=='granted')return;
    const nodes=getNodes(),next=upcomingReminders(nodes,{grace:60000}).find(r=>!fired.has(r.name));
    if(!next)return;
    timer=setTimeout(()=>{
      fired.add(next.name);
      const {title,body}=reminderText(getNodes(),next);
      try{const note=new Notification(title,{body,tag:next.name,icon:'./icons/icon-192.png',requireInteraction:true});note.onclick=()=>{globalThis.focus();open(next.nodeId);note.close();};}catch{/* Phones need a service worker for this. */}
      plan();
    },Math.min(Math.max(0,next.when-Date.now()),2**31-1));
  };
  plan();
  return plan;
}
