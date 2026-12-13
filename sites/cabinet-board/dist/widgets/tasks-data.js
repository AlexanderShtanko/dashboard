// Pure helpers for the tasks widget (tests/tasks.test.mjs). Data format v1: {items:[{id,text,done}]}.
export const MAX_TASKS=500;
export const MAX_TASK_LENGTH=1000;

export const openTasks=items=>items.filter(item=>!item.done);
export const doneTasks=items=>items.filter(item=>item.done);

/** New tasks go to the top of the open list, like Google Tasks. */
export function addTask(items,text,id){
  const clean=String(text).trim().slice(0,MAX_TASK_LENGTH);
  if(!clean||items.length>=MAX_TASKS)return items;
  return [{id,text:clean,done:false},...items];
}

export const patchTask=(items,id,patch)=>items.map(item=>item.id===id?{...item,...patch}:item);

/** Removes a task and remembers where it was, so «Отменить» can put it back. */
export function removeTask(items,id){
  const index=items.findIndex(item=>item.id===id);
  if(index<0)return {items,removed:null,index:-1};
  return {items:items.filter(item=>item.id!==id),removed:items[index],index};
}

export function restoreTask(items,removed,index){
  if(!removed||items.some(item=>item.id===removed.id)||items.length>=MAX_TASKS)return items;
  const next=items.slice();next.splice(Math.max(0,Math.min(index,next.length)),0,removed);return next;
}

/** order: new order of the open tasks as their indexes in openTasks(items). Done tasks keep their order after them. */
export function reorderOpen(items,order){
  const open=openTasks(items);
  if(order.length!==open.length||new Set(order).size!==open.length||order.some(i=>!open[i]))return items;
  return [...order.map(i=>open[i]),...doneTasks(items)];
}

export function moveOpen(items,from,to){
  const open=openTasks(items);
  if(to<0||to>=open.length||from===to)return items;
  const order=open.map((_,i)=>i);order.splice(from,1);order.splice(to,0,from);
  return reorderOpen(items,order);
}

// Due dates and reminders (0.35.0). A task may carry due:'YYYY-MM-DD' and, with it, time:'HH:MM'.
// Both are optional, so the data stays v1 and older versions keep the fields untouched.
// A task with a time gets a reminder at that moment (extension: chrome.alarms + notification).
const DATE_RE=/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME_RE=/^([01]\d|2[0-3]):[0-5]\d$/;
export const isDueDate=value=>typeof value==='string'&&DATE_RE.test(value);
export const isDueTime=value=>typeof value==='string'&&TIME_RE.test(value);
/** The optional due fields of a task are well formed: a time only together with a date. */
export const validDue=item=>(item.due===undefined||isDueDate(item.due))&&(item.time===undefined||(isDueTime(item.time)&&item.due!==undefined));
/** The task with a new due date and time; empty values take them away. */
export function withDue(item,due,time){
  const next={...item};delete next.due;delete next.time;
  if(isDueDate(due)){next.due=due;if(isDueTime(time))next.time=time;}
  return next;
}
const pad=n=>String(n).padStart(2,'0');
export const localDayKey=(date=new Date())=>`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
/** The moment of a task's reminder in this device's time zone, or null without a time. */
export function dueAt(item){
  if(!isDueDate(item.due)||!isDueTime(item.time))return null;
  const [y,m,d]=item.due.split('-').map(Number),[h,min]=item.time.split(':').map(Number);
  return new Date(y,m-1,d,h,min).getTime();
}
/** 'overdue' | 'today' | 'tomorrow' | 'later', or null for a task without a date. */
export function dueState(item,now=new Date()){
  if(!isDueDate(item.due))return null;
  const today=localDayKey(now);
  if(item.due<today)return item.done?'later':'overdue';
  if(item.due===today){const at=dueAt(item);return at!==null&&at<now.getTime()&&!item.done?'overdue':'today';}
  const tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
  return item.due===localDayKey(tomorrow)?'tomorrow':'later';
}
/** Open tasks with a date from every tasks card: [{nodeId, card, task}], soonest first. */
export function dueTasks(nodes){
  const result=[];
  for(const node of nodes||[]){
    if(node?.type!=='tasks'||!Array.isArray(node.data?.items))continue;
    for(const task of node.data.items)if(!task.done&&isDueDate(task.due))result.push({nodeId:node.id,card:node.title,task});
  }
  return result.sort((a,b)=>(a.task.due+(a.task.time||'99')).localeCompare(b.task.due+(b.task.time||'99')));
}
/** Reminders still ahead (or missed by less than grace): [{name, when, nodeId, taskId, text, card}], at most limit. */
export const REMINDER_PREFIX='task|';
export function upcomingReminders(nodes,{now=Date.now(),grace=0,limit=50,skip=()=>false}={}){
  const result=[];
  for(const node of nodes||[]){
    if(node?.type!=='tasks'||!Array.isArray(node.data?.items)||skip(node))continue;
    for(const task of node.data.items){
      const when=dueAt(task);
      if(task.done||when===null||when<now-grace)continue;
      result.push({name:REMINDER_PREFIX+node.id+'|'+task.id+'|'+when,when,nodeId:node.id,taskId:task.id,text:task.text,card:node.title});
    }
  }
  return result.sort((a,b)=>a.when-b.when).slice(0,limit);
}
/** Reads an alarm name back: {nodeId, taskId, when} or null. */
export function parseReminder(name){
  if(typeof name!=='string'||!name.startsWith(REMINDER_PREFIX))return null;
  const [nodeId,taskId,when]=name.slice(REMINDER_PREFIX.length).split('|');
  return nodeId&&taskId&&Number.isFinite(Number(when))?{nodeId,taskId,when:Number(when)}:null;
}
