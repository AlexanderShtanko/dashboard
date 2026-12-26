import {el,safeUrl} from '../core/dom.js';
import {hostOf} from './links-data.js';
import {icon} from '../core/icons.js';
import {addRow,moreButton,contextMenu,sortable,coarsePointer,openDialog,field} from '../core/ui.js';
import {MAX_TASKS,REPEATS,MAX_TASK_LENGTH,openTasks,doneTasks,addTask,patchTask,removeTask,restoreTask,reorderOpen,moveOpen,validDue,withDue,dueState,localDayKey,completeTask} from './tasks-data.js';
import {t,tk,formatter} from '../core/i18n.js';
import {askReminderPermission} from '../core/reminders.js';
import {readQuickDate} from '../core/quick-date.js';

const dayFormat=formatter(locale=>new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short'}));
const yearFormat=formatter(locale=>new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric'}));
/** «Сегодня», «Завтра, 14:00», «Пт, 18 дек.» — the due label of a task. */
export function dueLabel(item,now=new Date()){
  const state=dueState(item,now);if(!state)return '';
  const [y,m,d]=item.due.split('-').map(Number),date=new Date(y,m-1,d);
  const today=localDayKey(now),yesterday=localDayKey(new Date(now.getFullYear(),now.getMonth(),now.getDate()-1));
  const day=item.due===today?t('Сегодня'):state==='tomorrow'?t('Завтра'):item.due===yesterday?t('Вчера'):y===now.getFullYear()?dayFormat().format(date):yearFormat().format(date);
  return item.time?day+', '+item.time:day;
}

/** «Каждую неделю», the way a repeating task comes round. */
export function repeatLabel(repeat){
  return {day:t('Каждый день'),'mon-fri':t('По будням, пн–пт'),'sun-thu':t('По будням, вс–чт'),week:t('Каждую неделю'),month:t('Каждый месяц'),year:t('Каждый год')}[repeat]??'';
}

// A checklist in the spirit of Google Tasks: add right on the card, click a task to edit,
// ⋯ or right click for the menu, drag to reorder, completed tasks fold away.
function checklist(ctx,{screen=false}={}){
  const root=el('div',{class:'tasks'+(screen?' tasks-screen':'')});
  const items=()=>ctx.latest().data.items;
  let showDone=false,editing=null,cleanup=[];

  function save(next,{message,undo}={}){
    ctx.update({...ctx.latest().data,items:next},{render:false,silent:true});
    render();
    if(message)ctx.feedback?.(message,undo?{label:t('Отменить'),run:undo}:undefined);
  }
  const remind=(before='',undo)=>askReminderPermission().then(granted=>{if(!granted)ctx.feedback?.(before+t('Браузер не разрешил уведомления: напоминание не появится.'),undo?{label:t('Отменить'),run:undo}:undefined);});
  const add=addRow({label:t('Добавить задачу'),placeholder:t('Новая задача'),maxlength:MAX_TASK_LENGTH,className:'tasks-add',onAdd:text=>{
    if(items().length>=MAX_TASKS){ctx.feedback?.(t('В списке может быть до {n} задач.',{n:MAX_TASKS}));return;}
    const id=crypto.randomUUID(),quick=readQuickDate(text);
    if(quick.due){ // «Позвонить завтра в 18:00»: the date moves from the words to the task, and can be put back
      const message=t('Срок задачи: {due}',{due:dueLabel(quick)}),undo=()=>save(items().map(item=>item.id===id?{...withDue(item,'',''),text:text.trim().slice(0,MAX_TASK_LENGTH)}:item));
      save(addTask(items(),quick.text,id).map(item=>item.id===id?withDue(item,quick.due,quick.time,quick.repeat):item),{message,undo});
      if(quick.time)remind(message.replace(/\.?$/,'. '),undo);
    }else save(addTask(items(),text,id));
    if(!coarsePointer())add.show();
  }});

  function remove(item){
    const result=removeTask(items(),item.id);
    save(result.items,{message:t('Задача удалена.'),undo:()=>save(restoreTask(items(),result.removed,result.index))});
  }
  function toggle(item,done){
    const {items:list,next}=completeTask(items(),item.id,done),{due,day}=item;
    save(list,next?{message:t('Выполнено. Следующий раз: {due}',{due:dueLabel({due:next,time:item.time})}),undo:()=>save(patchTask(items(),item.id,{due,day}))}:{});
    const row=root.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
    if(next)row?.classList.add('just-done');
    row?.querySelector('input')?.focus({preventScroll:true});
  }
  function menu(item,openIndex){
    const count=openTasks(items()).length;
    return {title:item.text,items:[
      {label:t('Изменить'),icon:'edit',run:()=>startEdit(item.id)},
      !item.done&&(screen||coarsePointer())&&openIndex>0?{label:t('Выше'),icon:'arrow-up',run:()=>save(moveOpen(items(),openIndex,openIndex-1))}:null,
      !item.done&&(screen||coarsePointer())&&openIndex<count-1?{label:t('Ниже'),icon:'arrow-down',run:()=>save(moveOpen(items(),openIndex,openIndex+1))}:null,
      {label:item.due?t('Изменить срок'):t('Срок и напоминание'),icon:'calendar',run:()=>dueDialog(item)},
      {label:item.done?t('Вернуть в список'):t('Выполнено'),icon:item.done?'reset':'check',run:()=>toggle(item,!item.done)},
      {label:t('Удалить'),icon:'trash',danger:true,run:()=>remove(item)},
    ]};
  }
  function startEdit(id){editing=id;render();}
  // Due date and, optionally, a time: at that time a reminder pops up (it needs the browser's permission once).
  function dueDialog(item){
    const date=el('input',{type:'date',value:item.due||'',required:true});
    const time=el('input',{type:'time',value:item.time||''});
    const repeat=el('select',{},el('option',{value:''},t('Не повторять')),REPEATS.map(key=>el('option',{value:key,selected:key===item.repeat},repeatLabel(key))));
    const quick=(label,offset)=>el('button',{type:'button',class:'chip-button',onClick:()=>{const d=new Date();d.setDate(d.getDate()+offset);date.value=localDayKey(d);}},label);
    openDialog({title:t('Срок и напоминание'),
      body:[el('p',{class:'due-dialog-task'},item.text),
        el('div',{class:'due-quick'},quick(t('Сегодня'),0),quick(t('Завтра'),1),quick(t('Через неделю'),7)),
        field(t('Дата'),date),field(t('Время напоминания'),time,t('Без времени — только срок, без напоминания.')),field(t('Повтор'),repeat)],
      submitLabel:t('Сохранить'),
      remove:item.due?{label:t('Убрать срок'),run:()=>save(patchDue(item,'',''))}:null,
      onSubmit:()=>{
        if(!date.value)return t('Выберите дату.');
        if(time.value)remind();
        save(patchDue(item,date.value,time.value,repeat.value));
      }});
  }
  const patchDue=(item,due,time,repeat)=>items().map(entry=>entry.id===item.id?withDue(entry,due,time,repeat):entry);

  function row(item,openIndex){
    const check=el('input',{type:'checkbox',class:'task-check',checked:item.done,'aria-label':t(item.done?'Снять отметку: {text}':'Выполнено: {text}',{text:item.text}),
      onChange:event=>toggle(item,event.target.checked)});
    const li=el('li',{class:'task-item'+(item.done?' is-done':''),'data-id':item.id},check);
    if(!item.done)li.dataset.index=openIndex;
    if(editing===item.id){
      const input=el('input',{class:'task-input',value:item.text,maxlength:MAX_TASK_LENGTH,'aria-label':t('Текст задачи')});
      let finished=false;
      const finish=commit=>{
        if(finished)return;finished=true;editing=null;
        const text=input.value.trim();
        if(!commit||text===item.text){render();return;}
        if(!text){remove(item);return;}
        save(patchTask(items(),item.id,{text}));
      };
      input.addEventListener('keydown',event=>{
        if(event.key==='Enter'){event.preventDefault();finish(true);}
        if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finish(false);}
      });
      input.addEventListener('blur',()=>finish(true));
      li.append(input);
      queueMicrotask(()=>{input.focus({preventScroll:true});input.setSelectionRange(input.value.length,input.value.length);});
      return li;
    }
    const text=el('button',{type:'button',class:'task-text',onClick:()=>startEdit(item.id)},item.text);
    const more=moreButton(t('Действия с задачей: {text}',{text:item.text}),()=>menu(item,openIndex));
    contextMenu(li,more,()=>menu(item,openIndex));
    const state=dueState(item);
    const source=item.url&&safeUrl(item.url)?el('a',{class:'task-due task-link',href:safeUrl(item.url),rel:'noopener noreferrer',title:item.url,draggable:'false','data-no-card-drag':true},icon('links'),hostOf(item.url)):null;
    if(state){
      const chip=el('button',{type:'button',class:'task-due is-'+state,'data-no-card-drag':true,title:item.repeat&&!item.done?repeatLabel(item.repeat):t('Срок и напоминание'),onClick:()=>dueDialog(item)},
        item.time?icon('bell'):null,dueLabel(item),item.repeat&&!item.done?icon('repeat'):null);
      li.append(el('span',{class:'task-main'},text,el('span',{class:'task-chips'},chip,source)),more);
    }else if(source)li.append(el('span',{class:'task-main'},text,el('span',{class:'task-chips'},source)),more);
    else li.append(text,more);
    return li;
  }

  function render(){
    for(const dispose of cleanup)dispose();cleanup=[];
    const list=items(),open=openTasks(list),done=doneTasks(list);
    const keepAddOpen=add.isOpen()&&root.contains(document.activeElement);
    const openList=el('ul',{class:'task-list card-scroll-part','data-no-card-drag':true,'aria-label':t('Задачи')},open.map((item,i)=>row(item,i)));
    cleanup.push(sortable(openList,{onDrop:order=>save(reorderOpen(items(),order)),onCancel:render}).dispose);
    const children=[add.element];
    if(list.length&&!open.length)children.push(el('p',{class:'tasks-empty muted'},t('Всё сделано.')));
    children.push(openList);
    if(done.length){
      const toggleDone=el('button',{type:'button',class:'tasks-done-toggle','aria-expanded':String(showDone),'data-no-card-drag':true,
        onClick:()=>{showDone=!showDone;render();}},el('span',{class:'tasks-chevron','aria-hidden':'true'},icon('chevron-down')),t('Выполнено ({n})',{n:done.length}));
      const clear=el('button',{type:'button',class:'text-button tasks-clear','data-no-card-drag':true,onClick:()=>{
        const cleared=doneTasks(items());
        save(openTasks(items()),{message:t('Удалено выполненных: {n}.',{n:cleared.length}),undo:()=>{
          const current=items(),ids=new Set(current.map(item=>item.id));
          save([...current,...cleared.filter(item=>!ids.has(item.id))].slice(0,MAX_TASKS));
        }});
      }},t('Удалить выполненные'));
      children.push(el('div',{class:'tasks-done-head'},toggleDone,showDone?clear:null));
      if(showDone)children.push(el('ul',{class:'task-list task-list-done','data-no-card-drag':true,'aria-label':t('Выполненные задачи')},done.map(item=>row(item,-1))));
    }
    root.replaceChildren(...children);
    if(keepAddOpen)add.focus();
  }
  render();
  return {element:root,dispose(){for(const dispose of cleanup)dispose();}};
}

export const tasks={type:'tasks',version:1,title:tk('Задачи'),description:tk('Список дел как в Google Задачах.'),icon:'tasks',tone:'white',size:{w:330,h:300},minSize:{w:250,h:240},
  createData:()=>({items:[]}),
  validate:d=>Array.isArray(d.items)&&d.items.length<=MAX_TASKS&&new Set(d.items.map(t=>t.id)).size===d.items.length&&d.items.every(t=>typeof t.id==='string'&&typeof t.text==='string'&&t.text.length<=MAX_TASK_LENGTH&&typeof t.done==='boolean'&&validDue(t)),
  renderCard:ctx=>checklist(ctx),
  renderScreen(ctx){
    const view=checklist(ctx,{screen:true});
    return view;
  },
};
