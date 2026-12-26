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

/** Is a card on the screen, or within `margin` screen pixels of it? camera: {x,y,z}; w, h: the board's size on screen. */
export function nearView(layout,camera,{w,h,margin=0}){
  const b=boundsOf([{layout}]);
  return b.right*camera.z+camera.x>-margin&&b.left*camera.z+camera.x<w+margin&&b.bottom*camera.z+camera.y>-margin&&b.top*camera.z+camera.y<h+margin;
}

export const ZOOM_MIN=.2;
export const ZOOM_MAX=2;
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

const SNAP_LINES={x:b=>[b.left,(b.left+b.right)/2,b.right],y:b=>[b.top,(b.top+b.bottom)/2,b.bottom]};
const snapBox=l=>boundsOf([{layout:l}]);
/**
 * Guide lines for a card box `moved` against the boxes of other cards. `own` limits which of the card's
 * lines count (indexes into left/centre/right or top/middle/bottom), e.g. only the edge being resized.
 * {axis:'x', at, from, to, marks} is a vertical line at x = at, from y = from to y = to; `marks` are the
 * anchor points on it (corners for an edge line, the centre for a centre line), one or two per card.
 */
export function snapGuides(moved,boxes,own={x:[0,1,2],y:[0,1,2]}){
  const guides=[];
  for(const axis of ['x','y']){
    const [lo,hi]=axis==='x'?['top','bottom']:['left','right'];
    const mine=SNAP_LINES[axis](moved),seen=new Set();
    for(const i of own[axis]){
      const at=mine[i];if(seen.has(Math.round(at*2)))continue;seen.add(Math.round(at*2));
      const marks=[],add=(b,k)=>marks.push(k===1?(b[lo]+b[hi])/2:b[lo],...(k===1?[]:[b[hi]]));
      const hits=[];
      for(const other of boxes){const k=SNAP_LINES[axis](other).findIndex(t=>Math.abs(t-at)<.5);if(k>=0){hits.push(other);add(other,k);}}
      if(!hits.length)continue;add(moved,i);
      guides.push({axis,at,from:Math.min(moved[lo],...hits.map(b=>b[lo])),to:Math.max(moved[hi],...hits.map(b=>b[hi])),marks:[...new Set(marks.map(m=>Math.round(m*2)/2))]});
    }
  }
  return guides;
}
const nearest=(mine,boxes,axis,threshold)=>{
  let best=null;
  for(const other of boxes)for(const m of mine)for(const theirs of SNAP_LINES[axis](other)){
    const d=theirs-m;if(Math.abs(d)<=threshold&&(best===null||Math.abs(d)<Math.abs(best)))best=d;
  }
  return best;
};
/**
 * Magnet for a card being moved: its left / centre / right line sticks to the same lines of other cards,
 * and its top / middle / bottom likewise, when they are within `threshold` board pixels.
 * Rotated cards use their bounding box. Returns the snapped layout and the guide lines to draw.
 */
export function snapMove(layout,others,threshold){
  const self=snapBox(layout),boxes=others.map(snapBox),shift={x:0,y:0};
  for(const axis of ['x','y'])shift[axis]=nearest(SNAP_LINES[axis](self),boxes,axis,threshold)??0;
  const snapped={...layout,x:layout.x+shift.x,y:layout.y+shift.y};
  return {layout:snapped,guides:snapGuides(snapBox(snapped),boxes)};
}
/**
 * Magnet for a card being resized by a corner (sx, sy = ±1: which corner): the dragged right/left edge
 * and bottom/top edge stick to other cards' lines within `threshold`; the opposite edges stay put.
 * Rotated cards and proportional resizing (`lock`) only get guides, not a pull: there an edge cannot
 * move alone. A pull that would make the card smaller than `min` is skipped.
 */
export function snapResize(layout,others,threshold,sx,sy,min={w:220,h:170},lock=false){
  const boxes=others.map(snapBox),own={x:[sx>0?2:0],y:[sy>0?2:0]};
  let snapped=layout;
  if(!lock&&!(normalizeAngle(layout.rotation)%180)){
    const self=snapBox(layout),edge={x:SNAP_LINES.x(self)[own.x[0]],y:SNAP_LINES.y(self)[own.y[0]]};
    const dx=nearest([edge.x],boxes,'x',threshold)??0,dy=nearest([edge.y],boxes,'y',threshold)??0;
    // A card turned by 180° has its width along x as well; only the box edges matter here.
    const w=layout.w+sx*dx,h=layout.h+sy*dy;
    snapped={...layout,...(dx&&w>=min.w&&w<=1600?{w,x:layout.x+dx/2}:{}),...(dy&&h>=min.h&&h<=1600?{h,y:layout.y+dy/2}:{})};
  }
  return {layout:snapped,guides:snapGuides(snapBox(snapped),boxes,own)};
}
