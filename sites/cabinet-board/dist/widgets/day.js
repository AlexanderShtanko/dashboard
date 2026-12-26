import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk,plural} from '../core/i18n.js';
import {addRow} from '../core/ui.js';
import {dueTasks,completeTask,localDayKey} from './tasks-data.js';
import {dueLabel} from './tasks.js';
import {watchDay} from './calendar.js';
import {daySections} from './day-data.js';

// «Мой день» (0.64.0): what is overdue and what is due today, from every tasks card. The tasks stay in their own cards:
// a tick here is a tick there. Nothing is saved with this card. Data format v1: {}.
const TITLES={overdue:tk('Просрочено'),today:tk('Сегодня'),tomorrow:tk('Завтра'),week:tk('Ближайшие дни')};
const signature=list=>JSON.stringify(list.map(({nodeId,card,task})=>[nodeId,card,task.id,task.due,task.time,task.text,task.repeat]));

function day(ctx,{screen=false}={}){
  const root=el('div',{class:'day'+(screen?' day-screen':'')});
  const due=()=>dueTasks(ctx.board?.());
  let shown='';
  const add=addRow({label:t('Добавить на сегодня'),placeholder:t('Новая задача'),maxlength:1000,className:'tasks-add',onAdd:text=>{ctx.addTask?.(text);add.show();}});
  const itemsOf=id=>ctx.board().find(node=>node.id===id)?.data.items??[];

  function tick({nodeId,task}){
    const {items,next}=completeTask(itemsOf(nodeId),task.id,true);
    ctx.updateCards(new Map([[nodeId,{items}]]),next?t('Выполнено. Следующий раз: {due}',{due:dueLabel({due:next,time:task.time})}):t('Выполнено.'));
  }
  function toToday(list){
    const today=localDayKey(),changes=new Map();
    for(const {nodeId,task} of list)changes.set(nodeId,{items:(changes.get(nodeId)?.items??itemsOf(nodeId)).map(item=>item.id===task.id?{...item,due:today}:item)});
    ctx.updateCards(changes,t('Перенесено на сегодня.'));
  }
  function row(entry,key){
    const {nodeId,card,task}=entry,when=key==='today'||key==='tomorrow'?task.time||'':dueLabel(task);
    return el('li',{class:'day-task'},
      el('input',{type:'checkbox',class:'task-check','aria-label':t('Выполнено: {text}',{text:task.text}),onChange:()=>tick(entry)}),
      el('button',{type:'button',class:'day-open',title:card,onClick:()=>ctx.openCard?.(nodeId)},
        el('span',{class:'day-text'},task.text),
        el('span',{class:'day-meta'},when?el('span',{class:'day-when'},when):null,task.repeat?icon('repeat'):null,el('span',{class:'day-card'},card))));
  }
  function render(){
    const list=due(),sections=daySections(list,{ahead:screen?7:1});shown=signature(list);
    const left=sections.filter(([key])=>key==='overdue'||key==='today').reduce((sum,[,entries])=>sum+entries.length,0);
    const keep=root.contains(document.activeElement)&&add.isOpen(),scroll=root.querySelector('.day-list')?.scrollTop??0;
    root.replaceChildren(
      el('p',{class:'day-count'+(left?'':' is-clear')},left?null:icon('check'),left?left+' '+plural(left,'задача|задачи|задач'):t('На сегодня всё сделано')),
      el('div',{class:'day-list card-scroll'},sections.map(([key,entries])=>el('section',{class:'day-section is-'+key},
        el('div',{class:'day-head'},el('h3',{},t(TITLES[key])),
          key==='overdue'?el('button',{type:'button',class:'text-button',onClick:()=>toToday(entries)},t('На сегодня')):null),
        el('ul',{class:'day-tasks','aria-label':t(TITLES[key])},entries.map(entry=>row(entry,key)))))),
      add.element);
    root.querySelector('.day-list').scrollTop=scroll;if(keep)add.focus();
  }
  render();
  const stopBoard=ctx.watchBoard?ctx.watchBoard(()=>{if(signature(due())!==shown)render();}):()=>{},stopDay=watchDay(render);
  return {element:root,dispose(){stopBoard();stopDay();}};
}

export const dayWidget={type:'day',version:1,title:tk('Мой день'),description:tk('Просроченные и сегодняшние задачи из всех списков в одном месте.'),icon:'sunrise',tone:'white',size:{w:320,h:340},minSize:{w:230,h:200},
  createData:()=>({}),validate:data=>!!data&&typeof data==='object',
  renderCard:ctx=>day(ctx),
  renderScreen:ctx=>day(ctx,{screen:true}),
};
