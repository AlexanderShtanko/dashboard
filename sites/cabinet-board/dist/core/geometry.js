export const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const normalizeAngle=value=>((value+180)%360+360)%360-180;
export function resizeRotated(layout,point,sx,sy,min={w:220,h:170},proportional=false){
  const angle=layout.rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const anchor={x:layout.x-c*sx*layout.w/2+s*sy*layout.h/2,y:layout.y-s*sx*layout.w/2-c*sy*layout.h/2};
  const dx=point.x-anchor.x,dy=point.y-anchor.y;
  let w=clamp(sx*(dx*c+dy*s),min.w,1600),h=clamp(sy*(-dx*s+dy*c),min.h,1600);
  if(proportional){const scale=clamp(Math.max(w/layout.w,h/layout.h),Math.max(min.w/layout.w,min.h/layout.h),Math.min(1600/layout.w,1600/layout.h));w=layout.w*scale;h=layout.h*scale;}
  return {...layout,w,h,x:anchor.x+c*sx*w/2-s*sy*h/2,y:anchor.y+s*sx*w/2+c*sy*h/2};
}
export function containsPoint(layout,point){const a=-layout.rotation*Math.PI/180,dx=point.x-layout.x,dy=point.y-layout.y;return Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=layout.w/2&&Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=layout.h/2;}
export function boundsOf(nodes){if(!nodes.length)return {left:0,right:800,top:0,bottom:500};const bounds=nodes.map(({layout:l})=>{const c=Math.abs(Math.cos(l.rotation*Math.PI/180)),s=Math.abs(Math.sin(l.rotation*Math.PI/180)),w=(l.w*c+l.h*s)/2,h=(l.w*s+l.h*c)/2;return {left:l.x-w,right:l.x+w,top:l.y-h,bottom:l.y+h};});return {left:Math.min(...bounds.map(b=>b.left)),right:Math.max(...bounds.map(b=>b.right)),top:Math.min(...bounds.map(b=>b.top)),bottom:Math.max(...bounds.map(b=>b.bottom))};}

export const ZOOM_MIN=.2,ZOOM_MAX=2;
/**
 * Camera that shows every card: bounds are fitted into the free part of the viewport
 * (the viewport minus the insets kept for the dock and breadcrumbs) with `pad` pixels
 * around them. The zoom may go above 100%, so a few cards fill the screen instead of
 * sitting small in the middle.
 */
export function fitCamera(bounds,{w,h,top=0,bottom=0,left=0,right=0,pad=24,min=ZOOM_MIN,max=ZOOM_MAX}){
  const bw=Math.max(1,bounds.right-bounds.left),bh=Math.max(1,bounds.bottom-bounds.top);
  const aw=Math.max(1,w-left-right-2*pad),ah=Math.max(1,h-top-bottom-2*pad);
  const z=clamp(Math.min(aw/bw,ah/bh),min,max);
  return {z,x:(left+w-right)/2-(bounds.left+bounds.right)/2*z,y:(top+h-bottom)/2-(bounds.top+bounds.bottom)/2*z};
}
/** Reads a zoom typed by hand: "150", "150%", "1,5x" → 1.5; null when it is not a number. */
export function parseZoom(text,{min=ZOOM_MIN,max=ZOOM_MAX}={}){
  const raw=String(text??'').trim().replace(',','.').replace(/\s+/g,'');
  const m=/^(\d+(?:\.\d+)?|\.\d+)(%|x|×)?$/i.exec(raw);if(!m)return null;
  let value=Number(m[1]);if(!Number.isFinite(value))return null;
  value=m[2]&&m[2]!=='%'?value:value/100;
  return clamp(value,min,max);
}

/**
 * Magnet for a card being moved: its left / centre / right line sticks to the same lines of other cards,
 * and its top / middle / bottom likewise, when they are within `threshold` board pixels.
 * Rotated cards use their bounding box. Returns the snapped layout and the guide lines to draw:
 * {axis:'x', at, from, to} is a vertical line at x = at, from y = from to y = to (and the other way for 'y').
 */
export function snapMove(layout,others,threshold){
  const box=l=>boundsOf([{layout:l}]);
  const lines={x:b=>[b.left,(b.left+b.right)/2,b.right],y:b=>[b.top,(b.top+b.bottom)/2,b.bottom]};
  const self=box(layout),boxes=others.map(box),shift={x:0,y:0};
  for(const axis of ['x','y']){
    let best=null;
    for(const other of boxes)for(const mine of lines[axis](self))for(const theirs of lines[axis](other)){
      const d=theirs-mine;if(Math.abs(d)<=threshold&&(best===null||Math.abs(d)<Math.abs(best)))best=d;
    }
    if(best!==null)shift[axis]=best;
  }
  const snapped={...layout,x:layout.x+shift.x,y:layout.y+shift.y},moved=box(snapped),guides=[];
  for(const axis of ['x','y']){
    if(!shift[axis]&&!boxes.some(other=>lines[axis](other).some(t=>lines[axis](moved).some(m=>Math.abs(t-m)<.5))))continue;
    const [lo,hi]=axis==='x'?['top','bottom']:['left','right'];
    for(const at of new Set(lines[axis](moved))){
      const hits=boxes.filter(other=>lines[axis](other).some(t=>Math.abs(t-at)<.5));
      if(hits.length)guides.push({axis,at,from:Math.min(moved[lo],...hits.map(b=>b[lo])),to:Math.max(moved[hi],...hits.map(b=>b[hi]))});
    }
  }
  return {layout:snapped,guides};
}
