import {t} from './i18n.js';
// Search over the cards of the board (tests/search.test.mjs). Pure: no DOM.
// A card matches when every word of the query is found in its title or in the text it holds
// (a note's body, tasks, scrum tasks and columns, shortcuts, habit names, a folder's description…).

const SKIP_KEYS=new Set(['id','color','tz','icon','endsAt','completed','rates','updatedAt','createdAt','date','at']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE=/^\d{4}-\d{2}-\d{2}(T|$)/;
const MAX_TEXTS=2000;

/** Lower case, "ё" as "е", no accents, single spaces: what both the query and the text go through. */
export function fold(text){
  return String(text??'').toLowerCase().replace(/ё/g,'е').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
}

/** Readable strings kept in a widget's data, in order. Ids, colours, dates and numbers are left out. */
export function dataTexts(data){
  const out=[];
  const walk=(value,key)=>{
    if(out.length>=MAX_TEXTS||SKIP_KEYS.has(key))return;
    if(typeof value==='string'){const text=value.trim();if(text&&!UUID.test(text)&&!ISO_DATE.test(text))out.push(text);}
    else if(Array.isArray(value))for(const item of value)walk(item,key);
    else if(value&&typeof value==='object')for(const [k,v] of Object.entries(value))walk(v,k);
  };
  walk(data,'');
  return out;
}

/** A short piece of text around the first match, on one line. */
export function snippet(text,word,radius=48){
  const flat=String(text).replace(/\s+/g,' ').trim(),at=fold(flat).indexOf(word);
  if(at<0)return flat.slice(0,radius*2);
  const start=Math.max(0,at-radius),end=Math.min(flat.length,at+word.length+radius);
  return (start>0?'…':'')+flat.slice(start,end).trim()+(end<flat.length?'…':'');
}

/**
 * Cards that match the query, best first: title from the start, then title anywhere, then content.
 * nodes: the board's nodes; skip(node) hides a card (cards closed with a PIN and everything inside them).
 * Each result: {node, path:[folder titles from the root], score, inTitle, text} — text is a snippet of
 * the content where the query was found, or '' when the title alone matched.
 */
export function searchCards(nodes,query,{skip=()=>false,limit=50}={}){
  const words=fold(query).split(' ').filter(Boolean);
  if(!words.length)return [];
  const byId=new Map(nodes.map(node=>[node.id,node])),results=[];
  for(const node of nodes){
    if(skip(node))continue;
    const title=fold(node.title);
    let texts=null,score=0,hit='';
    for(const word of words){
      const at=title.indexOf(word);
      if(at===0||at>0&&title[at-1]===' '){score+=3;continue;}
      if(at>0){score+=2;continue;}
      texts??=dataTexts(node.data);
      const found=texts.find(text=>fold(text).includes(word));
      if(!found){score=-1;break;}
      score+=1;if(!hit)hit=snippet(found,word);
    }
    if(score<0)continue;
    const path=[];const seen=new Set([node.id]);
    for(let parent=byId.get(node.parentId);parent&&!seen.has(parent.id);parent=byId.get(parent.parentId)){seen.add(parent.id);path.unshift(parent.title);}
    results.push({node,path,score,inTitle:!hit,text:hit});
  }
  results.sort((a,b)=>b.score-a.score||a.path.length-b.path.length||a.node.title.localeCompare(b.node.title,'ru'));
  return results.slice(0,limit);
}

/** Catalog filter: widget types whose name or description has every word of the query. */
export function filterCatalog(defs,query){
  const words=fold(query).split(' ').filter(Boolean);
  if(!words.length)return defs;
  return defs.filter(def=>{const own=[def.catalogTitle,def.title,def.description,...(def.keywords||[])].filter(Boolean),text=fold([...own,...own.map(item=>t(item))].join(' '));return words.every(word=>text.includes(word));});
}

/** [start,end) ranges of the original text where words of the query are found, merged and sorted. */
export function matchRanges(text,query){
  const source=String(text??''),words=fold(query).split(' ').filter(Boolean);
  if(!words.length||!source)return [];
  // Fold one character at a time and remember where each folded character came from.
  let folded='';const from=[];
  for(let i=0;i<source.length;i++){const part=fold(source[i])||(/\s/.test(source[i])?' ':'');for(const ch of part){folded+=ch;from.push(i);}}
  const ranges=[];
  for(const word of words)for(let at=folded.indexOf(word);at>=0;at=folded.indexOf(word,at+word.length))ranges.push([from[at],from[at+word.length-1]+1]);
  ranges.sort((a,b)=>a[0]-b[0]);
  const merged=[];for(const r of ranges){const last=merged.at(-1);if(last&&r[0]<=last[1])last[1]=Math.max(last[1],r[1]);else merged.push([...r]);}
  return merged;
}
