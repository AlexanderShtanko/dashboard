import {fold} from './search.js';

// Ctrl+K besides cards (0.62.0, tests/commands.test.mjs): commands found by name and small sums. Pure, no DOM.

/**
 * commands: [{id, title, keywords?, …}] with titles already in the interface language.
 * Every word of the query must begin a word of the title or of the keywords; titles win over keywords.
 */
export function findCommands(commands,query,limit=6){
  const words=fold(query).split(' ').filter(Boolean);
  if(!words.length)return [];
  const starts=(text,word)=>text.startsWith(word)||text.includes(' '+word);
  const clean=text=>fold(text).replace(/[«»"“”„:().,–—-]+/g,' ').replace(/\s+/g,' ').trim();
  return commands.map((command,index)=>{
    const title=clean(command.title),extra=clean(command.keywords||'');let score=0;
    for(const word of words){
      if(title.startsWith(word))score+=4;else if(starts(title,word))score+=3;else if(word.length>1&&starts(extra,word))score+=1;else return null;
    }
    return {command,score,index};
  }).filter(Boolean).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit).map(entry=>entry.command);
}

/** The value of a sum such as "12,5*8", "(3+4)/2", "15% * 200" or "2^10"; null when the text is not one. */
export function calculate(text){
  const source=String(text??'').trim().replace(/^=/,'').replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g,'$1').replace(/×|х(?=\s*\d)/g,'*').replace(/÷|:/g,'/').replace(/−|–/g,'-').replace(/,/g,'.');
  if(source.length>120||!/\d/.test(source)||!/[-+*/^%]/.test(source.slice(1))||!/^[\d\s.+\-*/^%()]+$/.test(source))return null;
  let at=0;const skip=()=>{while(source[at]===' ')at++;},eat=ch=>{skip();if(source[at]!==ch)return false;at++;return true;};
  const fail=()=>{throw new Error('sum');};
  function number(){skip();const m=/^\d*\.?\d+|^\d+\./.exec(source.slice(at));if(!m)fail();at+=m[0].length;return Number(m[0]);}
  function atom(){let value;if(eat('(')){value=sum();if(!eat(')'))fail();}else value=number();while(eat('%'))value/=100;return value;}
  function power(){if(eat('-'))return -power();if(eat('+'))return power();const base=atom();return eat('^')?base**power():base;}
  function product(){let value=power();for(;;){if(eat('*'))value*=power();else if(eat('/'))value/=power();else return value;}}
  function sum(){let value=product();for(;;){if(eat('+'))value+=product();else if(eat('-'))value-=product();else return value;}}
  try{const value=sum();skip();if(at!==source.length||!Number.isFinite(value))return null;return Number(value.toPrecision(12));}catch{return null;}
}
