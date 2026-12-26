// Pure helpers for the countdown widget (tests/countdown.test.mjs).
// Data format v1: {events:[{id, title, date:'YYYY-MM-DD', yearly?:true}]}.
import {isDueDate,localDayKey} from './tasks-data.js';
export const MAX_EVENTS=50;
export const MAX_EVENT_TITLE=120;

export const isCountdown=data=>!!data&&Array.isArray(data.events)&&data.events.length<=MAX_EVENTS&&new Set(data.events.map(event=>event?.id)).size===data.events.length
  &&data.events.every(event=>typeof event.id==='string'&&typeof event.title==='string'&&event.title.length<=MAX_EVENT_TITLE&&isRealDate(event.date)&&(event.yearly===undefined||typeof event.yearly==='boolean'));
/** A date that exists in the calendar: 2026-02-30 does not. */
export function isRealDate(value){
  if(!isDueDate(value))return false;
  const [y,m,d]=value.split('-').map(Number);return new Date(Date.UTC(y,m-1,d)).getUTCDate()===d;
}
const dayNumber=key=>{const [y,m,d]=key.split('-').map(Number);return Date.UTC(y,m-1,d)/864e5;};
const pad=n=>String(n).padStart(2,'0');
/** The day an event is counted to: its own date, or for a yearly one the next anniversary (29 February falls on the 28th in other years). */
export function targetOf(event,now=new Date()){
  const today=localDayKey(now);
  if(!event.yearly||event.date>=today)return event.date;
  const [,month,day]=event.date.split('-').map(Number);
  for(let year=now.getFullYear();;year++){
    const last=new Date(Date.UTC(year,month,0)).getUTCDate(),key=`${year}-${pad(month)}-${pad(Math.min(day,last))}`;
    if(key>=today)return key;
  }
}
/** Events with their day and the days left (negative once it has passed): the nearest first, then the past ones, latest first. */
// How many years it has been is told for birthdays and the like, not for the New Year a card starts with.
export function countdown(events,now=new Date()){
  const today=dayNumber(localDayKey(now));
  return events.map(event=>{const target=targetOf(event,now);return {event,target,days:dayNumber(target)-today,years:event.yearly&&event.id!=='new-year'?Number(target.slice(0,4))-Number(event.date.slice(0,4)):0};})
    .sort((a,b)=>(a.days<0)-(b.days<0)||(a.days<0?b.days-a.days:a.days-b.days)||a.event.title.localeCompare(b.event.title));
}
