import {boundsOf} from './geometry.js';

// «Навести порядок» (0.61.0, tests/tidy.test.mjs): puts cards into even columns with equal gaps and no overlaps.
// Pure: takes cards and gives back new layouts. Cards stay close to where they were: each one keeps its column
// when it can and only moves up under the card above it; a pile of cards spreads into the neighbouring columns.

export const TIDY_GAP=20;
const COLUMN={min:240,max:320};
const median=list=>{const sorted=[...list].sort((a,b)=>a-b);return sorted[sorted.length>>1];};

/** The width of one column: what most narrow cards already have, within sensible limits. */
export function columnWidth(cards){
  const narrow=cards.map(card=>card.layout.w).filter(w=>w<=COLUMN.max*1.35);
  return Math.round(Math.min(COLUMN.max,Math.max(COLUMN.min,narrow.length?median(narrow):COLUMN.max))/10)*10;
}

function pack(items,{unit,columns}){
  const step=unit+TIDY_GAP,top=new Array(columns).fill(0),result=new Map();
  // Reading order: rows first. Cards whose tops differ by less than a header count as one row.
  const order=[...items].sort((a,b)=>Math.round(a.top/60)-Math.round(b.top/60)||a.left-b.left||a.index-b.index);
  for(const item of order){
    let best=null;
    for(let column=0;column+item.span<=columns;column++){
      const y=Math.max(...top.slice(column,column+item.span)),cost=y+Math.abs(column-item.want)*unit*.9;
      if(!best||cost<best.cost)best={column,y,cost};
    }
    top.fill(best.y+item.h+TIDY_GAP,best.column,best.column+item.span);
    result.set(item.id,{left:best.column*step,top:best.y,column:best.column});
  }
  return result;
}

/**
 * cards: [{id, layout, min:{w}}]; aspect: width to height of the screen the board is seen on.
 * Returns Map id → layout. The left top corner of the group stays where it was. Running it again changes nothing.
 */
export function tidy(cards,{aspect=1.6}={}){
  if(!cards.length)return new Map();
  const unit=columnWidth(cards),step=unit+TIDY_GAP,home=boundsOf(cards);
  let items=cards.map((card,index)=>{
    const least=Math.ceil(((card.min?.w??0)+TIDY_GAP)/step),span=Math.max(1,least,Math.min(Math.round((card.layout.w+TIDY_GAP)/step),Math.floor((1600+TIDY_GAP)/step)));
    return {id:card.id,index,span,h:Math.round(card.layout.h),left:card.layout.x-card.layout.w/2-home.left,top:card.layout.y-card.layout.h/2-home.top,want:0};
  });
  const area=items.reduce((sum,item)=>sum+item.span*step*(item.h+TIDY_GAP),0);
  const spread=Math.max(1,Math.round((home.right-home.left+TIDY_GAP)/step));
  // As many columns as make the board about the shape of the screen, and no more than the cards already take up.
  const ideal=Math.max(1,Math.round(Math.sqrt(area*aspect)/step)),widest=Math.max(...items.map(item=>item.span));
  const columns=Math.max(widest,Math.min(items.reduce((sum,item)=>sum+item.span,0),spread>ideal*1.35?ideal:Math.max(ideal,Math.min(spread,Math.ceil(ideal*1.35)))));
  const squeeze=spread>columns?columns/spread:1;
  for(const item of items)item.want=Math.min(columns-item.span,Math.max(0,Math.round(item.left/step*squeeze)));
  // Packed again from its own result until nothing moves, so a second «Навести порядок» leaves a tidy board alone.
  let placed=pack(items,{unit,columns});
  for(let round=0;round<12;round++){
    items=items.map(item=>{const at=placed.get(item.id);return {...item,left:at.left,top:at.top,want:at.column};});
    const next=pack(items,{unit,columns}),same=[...next].every(([id,at])=>at.left===placed.get(id).left&&at.top===placed.get(id).top);
    placed=next;if(same)break;
  }
  const used=Math.min(...[...placed.values()].map(at=>at.left));
  return new Map(items.map(item=>{
    const at=placed.get(item.id),w=item.span*step-TIDY_GAP;
    return [item.id,{x:Math.round(home.left)+at.left-used+w/2,y:Math.round(home.top)+at.top+item.h/2,w,h:item.h,rotation:0}];
  }));
}
