import {getLang,locale} from './i18n.js';

// Dates typed as words (0.62.0, tests/commands.test.mjs): «Позвонить завтра в 18:00» becomes the task «Позвонить» due
// tomorrow at 18:00. Understands today / tomorrow / the day after, week days, "in 3 days", 25.12 or 25 декабря, and a time,
// in the interface language. Only words at the very end or the very beginning count, so "Купить «Завтра»" inside a
// longer text stays as it was typed.

const WORDS={
  ru:{days:[['послезавтра',2],['сегодня',0],['завтра',1]],at:['в','к'],on:['в','во','на'],inDays:/^через\s+(\d{1,3})\s+(?:день|дня|дней)$/,week:[['через неделю',7]]},
  en:{days:[['day after tomorrow',2],['today',0],['tomorrow',1],['tonight',0]],at:['at','by'],on:['on','next','by'],inDays:/^in\s+(\d{1,3})\s+days?$/,week:[['in a week',7]]},
  fr:{days:[['après-demain',2],["aujourd'hui",0],['aujourd’hui',0],['demain',1]],at:['à','a'],on:['le'],inDays:/^dans\s+(\d{1,3})\s+jours?$/,week:[['dans une semaine',7]]},
  de:{days:[['übermorgen',2],['heute',0],['morgen',1]],at:['um','bis'],on:['am','nächsten'],inDays:/^in\s+(\d{1,3})\s+tag(?:en)?$/,week:[['in einer woche',7]]},
  el:{days:[['μεθαύριο',2],['σήμερα',0],['αύριο',1]],at:['στις','στη'],on:['την','το','τη'],inDays:/^σε\s+(\d{1,3})\s+(?:ημέρα|ημέρες|μέρα|μέρες)$/,week:[['σε μια εβδομάδα',7]]},
  he:{days:[['מחרתיים',2],['היום',0],['מחר',1]],at:['בשעה','ב'],on:['ב','ביום'],inDays:/^בעוד\s+(\d{1,3})\s+(?:יום|ימים)$/,week:[['בעוד שבוע',7]]},
};
// The forms after «в»: «в среду», «в пятницу», «в субботу».
const RU_WEEKDAYS=['воскресенье','понедельник','вторник','среду','четверг','пятницу','субботу'];
const RU_MONTHS=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const pad=n=>String(n).padStart(2,'0');
const key=date=>`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
const plus=(now,days)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+days);
const low=text=>text.toLocaleLowerCase(locale()).normalize('NFC');

function names(lang){
  const day=new Intl.DateTimeFormat(locale(),{weekday:'long',timeZone:'UTC'}),month=new Intl.DateTimeFormat(locale(),{day:'numeric',month:'long',timeZone:'UTC'});
  const weekdays=Array.from({length:7},(_,i)=>[low(day.format(new Date(Date.UTC(2023,0,1+i)))),i]); // 1 January 2023 was a Sunday
  if(lang==='ru')RU_WEEKDAYS.forEach((name,i)=>weekdays.push([name,i]));
  const months=lang==='ru'?RU_MONTHS:Array.from({length:12},(_,i)=>low(month.formatToParts(new Date(Date.UTC(2023,i,1))).find(part=>part.type==='month')?.value??''));
  return {weekdays,months};
}
/** A phrase that is a day and nothing else → Date, or null. */
function dayOf(phrase,now,words,known,first=false){
  let text=low(phrase).replace(/[.,]$/,'').trim();
  for(const [word,days] of [...words.days,...words.week])if(text===word)return plus(now,days);
  const later=words.inDays.exec(text);if(later)return plus(now,Number(later[1]));
  const bare=text.replace(new RegExp(`^(?:${words.on.join('|')})\\s+`),'');
  const weekday=known.weekdays.find(([name])=>bare===name||text===name);
  // The next such day; «в пятницу» said on a Friday is a week from now. «Среда обитания» and «враждебная среда» are not dates.
  if(weekday&&!(bare===text&&(first||text==='среда')))return plus(now,(weekday[1]-now.getDay()+7)%7||7);
  let m=/^(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2}))?$/.exec(bare),day,month,year;
  if(m){day=Number(m[1]);month=Number(m[2])-1;year=m[3]?Number(m[3].length===2?'20'+m[3]:m[3]):null;}
  else{
    m=/^(\d{1,2})\.?\s+(?:de\s+|ב)?(\S+?)$/.exec(bare)||(getLang()==='en'&&(m=/^(\S+)\s+(\d{1,2})$/.exec(bare))?[m[0],m[2],m[1]]:null);
    if(!m)return null;
    month=known.months.findIndex(name=>name===m[2]||name.length>4&&m[2].length>=3&&name.startsWith(m[2]));day=Number(m[1]);year=null;
    if(month<0)return null;
  }
  if(month<0||month>11||day<1)return null;
  let date=new Date(year??now.getFullYear(),month,day);
  if(date.getDate()!==day)return null;
  if(year===null&&date<plus(now,0))date=new Date(now.getFullYear()+1,month,day);
  return date;
}
/** {text, due, time}: the text without the date words. due is '' when there were none; a time alone means today (or tomorrow when it has passed). */
export function readQuickDate(input,now=new Date()){
  const source=String(input??'').trim().replace(/\s+/g,' '),none={text:source,due:'',time:''};
  const words=WORDS[getLang()]??WORDS.en,known=names(getLang()),tokens=source.split(' ');
  if(tokens.length<2)return none;
  const clock=token=>{const m=/^(\d{1,2})[:.](\d{2})$/.exec(token.replace(/[,;]$/,''));if(!m||!token.includes(':')||Number(m[1])>23||Number(m[2])>59)return '';return pad(Number(m[1]))+':'+m[2];};
  const glued=token=>getLang()==='he'?token.replace(/^ב-?(?=\d)/,''):token;
  let rest=tokens.slice(),time='',due=null;
  // Up to three looks at each end: day then time, time then day.
  for(let round=0;round<3;round++){
    let found=false;
    for(const end of [true,false]){
      const take=n=>end?rest.slice(-n):rest.slice(0,n),drop=n=>{rest=end?rest.slice(0,-n):rest.slice(n);found=true;};
      if(!time){
        const at=clock(glued(end?rest.at(-1)??'':rest[0]??''));
        if(at&&rest.length>1){time=at;drop(1);if(end&&words.at.includes(low(rest.at(-1)??''))&&rest.length>1)drop(1);continue;}
        if(!end&&words.at.includes(low(rest[0]??''))&&clock(rest[1]??'')&&rest.length>2){time=clock(rest[1]);drop(2);continue;}
      }
      if(!due)for(let n=Math.min(4,rest.length-1);n>=1;n--){const day=dayOf(take(n).join(' '),now,words,known,!end);if(day){due=day;drop(n);break;}}
    }
    if(!found||(time&&due))break;
  }
  if(!time&&!due)return none;
  if(!due){const [h,m]=time.split(':').map(Number);due=plus(now,h*60+m<=now.getHours()*60+now.getMinutes()?1:0);}
  const text=rest.join(' ').replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g,'');
  return text?{text,due:key(due),time}:none;
}
