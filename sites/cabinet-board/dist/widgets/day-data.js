// Pure helper for «Мой день» (tests/day.test.mjs).
import {localDayKey} from './tasks-data.js';

/** Tasks with a date (from dueTasks, soonest first) by when they are due: [['overdue'|'today'|'tomorrow'|'week', entries]], empty ones left out. */
export function daySections(entries,{ahead=1,now=new Date()}={}){
  const key=days=>localDayKey(new Date(now.getFullYear(),now.getMonth(),now.getDate()+days));
  const today=key(0),tomorrow=key(1),end=key(ahead),groups={overdue:[],today:[],tomorrow:[],week:[]};
  for(const entry of entries){
    const {due}=entry.task;
    if(due<today)groups.overdue.push(entry);
    else if(due===today)groups.today.push(entry);
    else if(due<=end)groups[due===tomorrow?'tomorrow':'week'].push(entry);
  }
  return Object.entries(groups).filter(([,list])=>list.length);
}
