import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk,plural,formatter} from '../core/i18n.js';
import {openDialog,field} from '../core/ui.js';
import {localDayKey} from './tasks-data.js';
import {MAX_EVENTS,MAX_EVENT_TITLE,isCountdown,isRealDate,countdown} from './countdown-data.js';
import {watchDay} from './calendar.js';

// «Обратный отсчёт» (0.64.0): days left to a holiday, a trip, a deadline. The nearest one is large, the rest are lines.
const near=formatter(locale=>new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'long',timeZone:'UTC'}));
const far=formatter(locale=>new Intl.DateTimeFormat(locale,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}));
const dateLabel=key=>(key.slice(0,4)===String(new Date().getFullYear())?near():far()).format(new Date(key+'T00:00:00Z'));
const daysWord=count=>plural(Math.abs(count),'день|дня|дней');
const left=days=>days===0?t('Сегодня'):days===1?t('Завтра'):days<0?t('{n} {days} назад',{n:-days,days:daysWord(days)}):days+' '+daysWord(days);

function view(ctx,{screen=false}={}){
  const root=el('div',{class:'countdown'+(screen?' countdown-screen':'')});
  const events=()=>ctx.latest().data.events;
  const save=(next,message,undo)=>{ctx.update({...ctx.latest().data,events:next},{render:false,silent:true});render();if(message)ctx.feedback?.(message,undo?{label:t('Отменить'),run:undo}:undefined);};

  function edit(event=null){
    if(!event&&events().length>=MAX_EVENTS){ctx.feedback?.(t('На карточке может быть до {n} дат.',{n:MAX_EVENTS}));return;}
    const title=el('input',{value:event?.title??'',maxlength:MAX_EVENT_TITLE,required:true,placeholder:t('День рождения, отпуск, экзамен')});
    const date=el('input',{type:'date',value:event?.date??'',required:true});
    const yearly=el('input',{type:'checkbox',class:'task-check',checked:!!event?.yearly});
    openDialog({title:event?t('Изменить дату'):t('Новая дата'),focus:title,
      body:[field(t('Название'),title),field(t('Дата'),date),el('label',{class:'clock-option'},yearly,el('span',{},t('Каждый год')))],
      submitLabel:event?t('Сохранить'):t('Добавить'),
      remove:event?{run:()=>{const before=events();save(before.filter(entry=>entry.id!==event.id),t('Дата удалена.'),()=>save(before));}}:null,
      onSubmit:()=>{
        const text=title.value.trim();if(!text)return t('Введите название.');
        if(!isRealDate(date.value))return t('Выберите дату.');
        const next={id:event?.id??crypto.randomUUID(),title:text,date:date.value,...(yearly.checked?{yearly:true}:{})};
        save(event?events().map(entry=>entry.id===event.id?next:entry):[...events(),next]);
      }});
  }
  function render(){
    const [first,...rest]=countdown(events());
    const add=el('button',{type:'button',class:'add-row-button','data-no-card-drag':true,onClick:()=>edit()},el('span',{class:'add-row-icon','aria-hidden':'true'},icon('plus')),t('Добавить дату'));
    const about=({event,target,years})=>dateLabel(target)+(years>0?' · '+years+' '+plural(years,'год|года|лет'):'');
    root.replaceChildren(...first?[
      el('button',{type:'button',class:'countdown-main'+(first.days===0?' is-today':''),onClick:()=>edit(first.event)},
        first.days===0?el('span',{class:'countdown-number is-word'},t('Сегодня'))
          :el('span',{class:'countdown-number'},el('strong',{},String(Math.abs(first.days))),el('span',{},first.days<0?t('{days} назад',{days:daysWord(first.days)}):daysWord(first.days))),
        el('span',{class:'countdown-title'},first.event.title),
        el('span',{class:'countdown-date'},about(first))),
      rest.length?el('ul',{class:'countdown-list card-scroll'},rest.map(entry=>el('li',{},el('button',{type:'button',class:'countdown-row'+(entry.days<0?' is-past':''),onClick:()=>edit(entry.event)},
        el('span',{class:'countdown-row-text'},el('span',{class:'countdown-row-title'},entry.event.title),el('span',{class:'countdown-row-date'},about(entry))),
        el('span',{class:'countdown-row-days'},left(entry.days)))))):null,
    ].filter(Boolean):[],add);
  }
  render();
  return {element:root,dispose:watchDay(render)};
}

export const countdownWidget={type:'countdown',version:1,title:tk('Обратный отсчёт'),description:tk('Сколько дней осталось до праздника, поездки или срока.'),icon:'hourglass',size:{w:290,h:260},minSize:{w:200,h:180},
  createData:()=>({events:[{id:'new-year',title:t('Новый год'),date:localDayKey().slice(0,4)+'-01-01',yearly:true}]}),
  validate:isCountdown,
  renderCard:ctx=>view(ctx),
  renderScreen:ctx=>view(ctx,{screen:true}),
};
