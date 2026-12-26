// Pure helpers for the note widget (tests/note.test.mjs). A note stays plain text (data format v1: {body}); these read
// the light marks people type anyway: "- " lists, "1. " numbers, "[ ] " boxes, "# " headings, **bold** and addresses.

const MARK=/^(\s*)(?:(?:[-*•]\s+)?\[([ xXхХ]?)\]\s+|([-*•])\s+|(\d{1,3})[.)]\s+)/;
const HEADING=/^(#{1,3})\s+(?=\S)/;
const INLINE=/\*\*(?=\S)([^*]+?)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(?:https?:\/\/|www\.)[^\s<>«»]+/gi;
const TAIL=/[.,;:!?)\]…]+$/;

/** The address without the punctuation of the sentence around it; a closing bracket stays when it was opened inside. */
function trimUrl(raw){
  let url=raw;
  for(;;){
    const tail=TAIL.exec(url);if(!tail)return url;
    if(url.endsWith(')')&&url.split('(').length>=url.split(')').length)return url;
    url=url.slice(0,-1);
  }
}
/** Pieces of one line: [{text, at, bold?, url?}], where `at` is the place of the piece in the whole note. */
export function inline(text,at=0,bold=false){
  const pieces=[];let from=0;
  const push=(piece,start)=>{if(piece.text)pieces.push({...piece,at:at+start,...(bold?{bold:true}:{})});};
  INLINE.lastIndex=0;
  for(const match of [...text.matchAll(INLINE)]){
    push({text:text.slice(from,match.index)},from);
    from=match.index+match[0].length;
    if(match[1]!==undefined)pieces.push(...inline(match[1],at+match.index+2,true));
    else if(match[2]!==undefined)push({text:match[2],url:match[3]},match.index+1);
    else{const url=trimUrl(match[0]);from=match.index+url.length;push({text:url.replace(/^https?:\/\//i,'').replace(/\/$/,''),url:/^www/i.test(url)?'https://'+url:url},match.index);}
  }
  push({text:text.slice(from)},from);
  return pieces;
}
/** Lines of a note: {kind:'text'|'heading'|'item'|'number'|'check'|'blank', line, at, indent, level?, number?, done?, pieces}. */
export function parseNote(body){
  let start=0;
  return String(body).split('\n').map((source,line)=>{
    const at=start;start+=source.length+1;
    if(!source.trim())return {kind:'blank',line,at,indent:0,pieces:[]};
    const heading=HEADING.exec(source);
    if(heading)return {kind:'heading',level:heading[1].length,line,at:at+heading[0].length,indent:0,pieces:inline(source.slice(heading[0].length),at+heading[0].length)};
    const mark=MARK.exec(source);
    if(!mark)return {kind:'text',line,at,indent:0,pieces:inline(source,at)};
    const text=at+mark[0].length,indent=Math.min(4,Math.floor(mark[1].replaceAll('\t','  ').length/2)),pieces=inline(source.slice(mark[0].length),text);
    if(mark[2]!==undefined)return {kind:'check',done:/\S/.test(mark[2]),line,at:text,indent,pieces};
    if(mark[4]!==undefined)return {kind:'number',number:Number(mark[4]),line,at:text,indent,pieces};
    return {kind:'item',line,at:text,indent,pieces};
  });
}
/** The note with the box of one line ticked or cleared. */
export function toggleCheck(body,line,done){
  const lines=String(body).split('\n');
  if(MARK.exec(lines[line]??'')?.[2]===undefined)return body;
  lines[line]=lines[line].replace(/\[[ xXхХ]?\]/,done?'[x]':'[ ]');
  return lines.join('\n');
}
/** What Enter should do inside a list: {from, to, insert} (a change of the text), or null for an ordinary new line. */
export function continueList(body,caret){
  const from=body.lastIndexOf('\n',caret-1)+1,end=body.indexOf('\n',caret),line=body.slice(from,end<0?undefined:end),mark=MARK.exec(line+(/\S$/.test(line)?'':' '));
  if(!mark||caret<from+mark[0].trimEnd().length)return null;
  if(!line.slice(mark[0].length).trim())return {from,to:from+line.length,insert:''}; // an empty point ends the list
  const lead=mark[0].replace(/\[[ xXхХ]?\]/,'[ ]').replace(/\d+/,number=>String(Number(number)+1));
  return {from:caret,to:caret,insert:'\n'+lead};
}
const PREFIX={item:'- ',check:'[ ] ',heading:'# '};
/** Turns the lines of a selection into a list, boxes or a heading, or back into plain lines: {from, to, insert}. */
export function toggleLines(body,start,end,kind){
  const from=body.lastIndexOf('\n',start-1)+1,stop=body.indexOf('\n',Math.max(start,end-(end>start?1:0))),to=stop<0?body.length:stop;
  const lines=body.slice(from,to).split('\n'),kinds=parseNote(lines.join('\n'));
  const plain=line=>line.replace(HEADING,'').replace(MARK,'$1');
  const off=kinds.every(line=>line.kind===kind||line.kind==='blank')&&kinds.some(line=>line.kind===kind);
  return {from,to,insert:lines.map((line,i)=>off?plain(line):kinds[i].kind==='blank'&&lines.length>1?line:kinds[i].kind===kind?line:plain(line).replace(/^(\s*)/,'$1'+PREFIX[kind])).join('\n')};
}
/** Puts ** around the selection, or takes them away: {from, to, insert, select:[start,end]}. */
export function toggleBold(body,start,end){
  const inner=body.slice(start,end);
  if(body.slice(start-2,start)==='**'&&body.slice(end,end+2)==='**')return {from:start-2,to:end+2,insert:inner,select:[start-2,end-2]};
  if(/^\*\*[^*]+\*\*$/.test(inner))return {from:start,to:end,insert:inner.slice(2,-2),select:[start,end-4]};
  return {from:start,to:end,insert:'**'+inner+'**',select:[start+2,end+2]};
}
