// Calm mode for live backgrounds: when nobody touches the page for a while, the cards fade out
// and only the moving background is left; any mouse move, key, touch or wheel brings them back.
export const IDLE_DELAY=10000;
export const IDLE_EVENTS=['pointermove','pointerdown','keydown','wheel','touchstart','focusin'];

/**
 * Watches activity on `target` and calls onChange(true) after `delay` ms without any, onChange(false) on the next one.
 * Nothing is hidden while off, while busy() says the page is in use (a menu, typing, a drag), or while the tab is hidden.
 */
export function createIdle({target=window,delay=IDLE_DELAY,busy=()=>false,onChange=()=>{},timers={set:(fn,ms)=>setTimeout(fn,ms),clear:id=>clearTimeout(id)}}={}){
  let on=false,idle=false,timer=null;
  const show=()=>{if(idle){idle=false;onChange(false);}};
  const arm=()=>{timers.clear(timer);timer=on?timers.set(fire,delay):null;};
  function fire(){timer=null;if(!on)return;if(busy()){arm();return;}if(!idle){idle=true;onChange(true);}}
  const wake=()=>{show();arm();};
  for(const type of IDLE_EVENTS)target.addEventListener?.(type,wake,{passive:true,capture:true});
  return{
    set(value){value=!!value;if(value===on)return;on=value;if(!on)show();arm();},
    wake,
    get idle(){return idle;},
    get on(){return on;},
  };
}
