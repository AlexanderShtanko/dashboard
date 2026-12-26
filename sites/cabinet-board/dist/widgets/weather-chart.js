import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t} from '../core/i18n.js';
import {describe,temperature,temperatureScale,smoothPath} from './weather-data.js';

// The next 24 hours (0.66.0): the temperature as a line and, on a scale of its own under it, the chance of rain or snow
// as bars. Pointing at an hour (or the arrow keys) tells its numbers. The compact one is for a tall card.
const NS='http://www.w3.org/2000/svg';
const svg=(tag,attrs={},...children)=>{const node=document.createElementNS(NS,tag);for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);node.append(...children.flat());return node;};
const hourOf=hour=>hour.time.slice(11,16);

export function hourChart(hours,{compact=false}={}){
  if(!hours||hours.length<4)return null;
  const wet=hours.some(hour=>hour.rain>=10),plot=el('div',{class:'hours-plot',dir:'ltr'}),read=el('div',{class:'hours-read','aria-hidden':'true',hidden:true});
  const temps=hours.map(hour=>hour.temp),low=temps.indexOf(Math.min(...temps)),high=temps.indexOf(Math.max(...temps));
  const peak=hours.reduce((best,hour,i)=>hour.rain>(hours[best].rain??0)?i:best,0);
  const root=el('div',{class:'hours'+(compact?' is-compact':''),role:'img',...(compact?{}:{tabindex:'0'}),
    'aria-label':t('Температура по часам: {list}',{list:hours.filter((_,i)=>i%3===0).map(hour=>hourOf(hour)+' '+temperature(hour.temp)+(hour.rain>=10?', '+Math.round(hour.rain)+'%':'')).join('; ')})},plot,read);
  let width=0,x=()=>0,y=()=>0,at=-1,cursor=null;

  function draw(){
    const step=width<330?6:3,side=16,icons=compact?0:26,top=icons+18,line=compact?44:84,rainTop=top+line+(compact?7:22),rain=wet?(compact?12:30):0,axis=rainTop+rain+(compact?13:18);
    const scale=temperatureScale(hours),gap=(width-side*2)/(hours.length-1),bar=Math.max(3,Math.min(14,gap-2));
    x=i=>side+i*gap;y=value=>top+line*(scale.high-value)/(scale.high-scale.low);
    const points=hours.map((hour,i)=>[x(i),y(hour.temp)]),path=smoothPath(points);
    const label=(i,dy)=>svg('text',{x:Math.max(side,Math.min(width-side,x(i))),y:y(temps[i])+dy,class:'hours-value'},temperature(temps[i]));
    const drawing=svg('svg',{style:`width:${width}px;height:${axis+3}px`,viewBox:`0 0 ${width} ${axis+3}`,'aria-hidden':'true'},
      svg('path',{d:path+`L${x(hours.length-1)},${top+line+4}L${x(0)},${top+line+4}Z`,class:'hours-area'}),
      svg('line',{x1:side,x2:width-side,y1:rainTop+rain,y2:rainTop+rain,class:'hours-base'}),
      wet?hours.map((hour,i)=>{if(!(hour.rain>=5))return [];const h=Math.max(2,rain*hour.rain/100),r=Math.min(3,h/2,bar/2),left=x(i)-bar/2,right=left+bar,foot=rainTop+rain;
        return svg('path',{class:'hours-rain',d:`M${left},${foot}V${foot-h+r}Q${left},${foot-h} ${left+r},${foot-h}H${right-r}Q${right},${foot-h} ${right},${foot-h+r}V${foot}Z`});}):[],
      wet&&!compact?svg('text',{x:Math.max(52,Math.min(width-52,x(peak))),y:rainTop+rain-rain*hours[peak].rain/100-5,class:'hours-peak'},t('осадки {n}%',{n:Math.round(hours[peak].rain)})):[],
      svg('path',{d:path,class:'hours-line'}),
      svg('circle',{cx:x(0),cy:y(temps[0]),r:4,class:'hours-now'}),
      label(high,-9),low===high||Math.abs(x(low)-x(high))<34?[]:label(low,-9),
      hours.map((hour,i)=>i%step===0&&(i===0||x(i)-x(0)>=46)?svg('text',{x:x(i),y:axis,class:'hours-time'+(i===0?' is-first':'')},i===0?t('Сейчас'):hourOf(hour)):[]));
    drawing.querySelector('.is-first')?.setAttribute('x','4');
    const looks=compact?[]:hours.map((hour,i)=>{if(i%step||hour.code===null)return null;const look=el('span',{class:'hours-look'},icon(describe(hour.code,hour.isDay).icon));look.style.insetInlineStart=x(i)+'px';return look;}).filter(Boolean);
    cursor=svg('g',{class:'hours-cursor',visibility:'hidden'},svg('line',{y1:icons,y2:rainTop+rain}),svg('circle',{r:5}));drawing.append(cursor);
    plot.replaceChildren(drawing,...looks);
  }
  function show(i){
    at=i;read.hidden=i<0;cursor?.setAttribute('visibility',i<0?'hidden':'visible');if(i<0)return;
    const hour=hours[i];cursor.firstChild.setAttribute('x1',x(i));cursor.firstChild.setAttribute('x2',x(i));cursor.lastChild.setAttribute('cx',x(i));cursor.lastChild.setAttribute('cy',y(hour.temp));
    read.replaceChildren(el('strong',{},temperature(hour.temp)),el('span',{},[hourOf(hour),hour.code===null?'':describe(hour.code,hour.isDay).text,hour.rain===null?'':t('осадки {n}%',{n:Math.round(hour.rain)})].filter(Boolean).join(' · ')));
    read.style.left=Math.max(0,Math.min(width-read.offsetWidth,x(i)-read.offsetWidth/2))+'px';
  }
  if(!compact){
    const near=event=>{const left=plot.getBoundingClientRect().left;show(Math.max(0,Math.min(hours.length-1,Math.round((event.clientX-left-x(0))/(x(1)-x(0))))));};
    plot.addEventListener('pointermove',near);plot.addEventListener('pointerdown',near);plot.addEventListener('pointerleave',()=>show(-1));
    root.addEventListener('blur',()=>show(-1));
    root.addEventListener('keydown',event=>{
      const by={ArrowRight:1,ArrowLeft:-1}[event.key];if(!by)return;
      event.preventDefault();show(Math.max(0,Math.min(hours.length-1,at<0?0:at+by)));
    });
  }
  // Drawn for the width it really has, so the text keeps its size on a phone and on a wide card.
  new ResizeObserver(([entry])=>{const next=Math.round(entry.contentRect.width);if(next>120&&next!==width){width=next;draw();show(-1);}}).observe(plot);
  return root;
}
