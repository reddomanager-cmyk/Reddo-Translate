// Local-only chat fidelity helpers. No network or persistent storage.
const protectedPattern = /https?:\/\/[^\s<>]+|www\.[^\s<>]+|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|[@#][\p{L}\p{N}_]+/gu;
const wordPattern = /\p{L}+(?:['’]\p{L}+)*/gu;
const fold = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function words(s){
 const protectedRanges=[...s.matchAll(protectedPattern)].map(m=>[m.index,m.index+m[0].length]);
 return [...s.matchAll(wordPattern)].filter(m=>!protectedRanges.some(([a,b])=>m.index<b&&m.index+m[0].length>a)).map(m=>({word:m[0],at:m.index}));
}
const stretchRx=/(\p{L})\1{2,}/giu;
function stretchInfo(w){const runs=[...w.matchAll(stretchRx)];if(runs.length!==1)return null;const r=runs[0];return {base:fold(w.slice(0,r.index)+r[1]+w.slice(r.index+r[0].length)),extra:r[0].length-1};}
const english={
 hey:['hola','holi'], hi:['hola','holi'], hello:['hola'], babe:['bebe','amor','cariño','mor','baby'], baby:['bebe','amor','cariño','mor','baby'],
 no:['no'], yes:['si'], please:['favor','porfa'], thanks:['gracias'], sorry:['perdon','lo siento'], bye:['chau','chao','adios'], really:['neta','posta','serio'],
 wow:['wow','guau'], much:['mucho','muchisimo'], so:['tan','tanto']
};
const spanish={hola:['hey','hi','hello'],holi:['hey','hi'],bebe:['babe','baby'],amor:['love','babe','baby'],mor:['babe','love'],no:['no'],si:['yes'],porfa:['please'],gracias:['thanks'],chau:['bye'],chao:['bye'],adios:['bye'],neta:['really'],posta:['really'],mucho:['much'],muchisimo:['much'],perdon:['sorry']};
const nickSource=/^(?:babe|baby|bby|honey|sweetie|darling|sweetheart|love|amor|bebe|mor|carino|cariño)$/u;
const nickTarget=['bby','babe','baby','bebe','amor','mor','carino','honey','sweetie','darling','sweetheart','love'];
const nicknameBase=w=>stretchInfo(w)?.base??fold(w);
const isEn=x=>x==='en'||x?.startsWith('en-');const isEs=x=>x?.startsWith('es-');
function caseLike(value,source){if(source===source.toUpperCase())return value.toUpperCase();if(source===source.toLowerCase())return value.toLowerCase();return value[0].toUpperCase()+value.slice(1);}
function elongate(value,extra){const m=value.match(/([aeiouáéíóú])([^aeiouáéíóú]*)$/iu);if(m&&m[2]&&/^[sn]$/iu.test(m[2]))return value.slice(0,m.index)+m[1].repeat(extra+1)+m[2];return value+value.slice(-1).repeat(extra);}
export function localChatHints(source,from,to){
 const ws=words(source),lower=source.toLowerCase(),h=[];
 const stretched=ws.filter(w=>stretchInfo(w.word));
 if(stretched.length){h.push('This source has deliberately repeated letters. Preserve the emphasis on the corresponding translated word, not an unrelated word. '+(isEs(to)?'Examples: heyyyy -> holaaaa; babeeee -> bebeeee; nooooo -> nooooo.':isEn(to)?'Examples: holaaaa -> heyyyy; bebeeee -> babeeee; nooooo -> nooooo.':''));}
 if(ws.some(w=>fold(w.word)==='bby'))h.push('Keep the exact shorthand bby (including its case). Do not expand, translate or omit it.');
 if(isEn(from)||from==='auto'){
  if(isEs(to)&&/\b(?:babe|baby)\b/i.test(source))h.push('Babe/baby used as a nickname means bebé or the profile equivalent, not an extra greeting. Literal infant references are not nicknames.');
  if(isEs(to)&&/\btight[ -]ass\b/i.test(source))h.push('Interpret tight ass as a whole phrase: anatomical context means firm buttocks (trasero firme / culo firme depending on register); a tight-ass person may be uptight or stingy (estirado, tacaño). Never translate ass as disgust/asco. Preserve ambiguity when context is insufficient.');
  if(isEs(to)&&/\b(?:idk|idc|ikr|imo|imho|tbh|btw|brb|rn|wyd|wya|hbu|wbu|omg|lmk|nvm|fr|ngl|ttyl|asap|bc|cuz|tho|thx|ty|ily|lmao|lmfao|rofl|lol)\b/i.test(lower))h.push('Interpret chat abbreviations by context, e.g. idk=no sé, brb=ya vuelvo, rn=ahora mismo, wyd=qué haces, hbu=y tú, tbh=la verdad, ngl=no te voy a mentir, lol=laughter. Preserve explicitly quoted abbreviations and bby.');
  if(/\b(?:u|ur|r|ya|wanna|gonna|gotta|kinda|sorta|dunno|lemme|gimme|ain['’]?t)\b/i.test(lower))h.push('Read informal contractions and clipped chat words by meaning: u/ya = you, ur = your or you are, wanna = want to, gonna = going to, gotta = have to, lemme = let me, gimme = give me. Preserve the casual register without adding details. Interpret ya by context.');
  if(/\b(?:hang out|hit me up|what are you up to|what u up to|up for|turn up|turn down|come over|give me a break|piece of cake|break a leg|hold on|get over it|you bet|my bad|no big deal|on my way|i got you|i feel you|i'm down|im down)\b/i.test(lower))h.push('Interpret idioms and phrasal verbs as a unit. Translate their contextual meaning, not individual words.');
 }
 if((isEs(from)||from==='auto')&&isEn(to)&&/\b(?:tqm|tmb|tb|ntp|xq|pq|xfa|xfi|q|k|bn|finde|jajaja+)\b/i.test(lower))h.push('Interpret Spanish chat shorthand and laughter in context (tqm, ntp, xq, pq, xfa, tmb, jajaja); use equivalent informal English rather than a literal spelling. Keep bby as written.');
 if(/[!?]{2,}|\.{3,}/.test(source))h.push('Preserve repeated punctuation, including multiple question/exclamation marks and ellipses.');
 const letters=source.match(/\p{L}/gu)||[];
 if(letters.length&&letters.every(c=>c===c.toLowerCase()))h.push('Source is lowercase chat: retain that informal casing where natural, except protected names and literals.');
 return h.length?'\nLocal source-specific fidelity reminders: '+h.join(' '):'';
}
// Fix only a unique, recognized counterpart. Never blindly replace all words or add missing terms.
export function preserveChatStyle(source,result,from,to){
 let out=result;const sw=words(source);const notices=[];
 const map=(isEn(from)&&isEs(to))?english:(isEs(from)&&isEn(to))?spanish:null;
 const sourceNicks=sw.filter(w=>nickSource.test(nicknameBase(w.word)));
 if(sourceNicks.length===1&&fold(sourceNicks[0].word)==='bby'){
  const targets=words(out).filter(w=>nickTarget.includes(fold(w.word)));
  if(targets.length===1){const t=targets[0];out=out.slice(0,t.at)+sourceNicks[0].word+out.slice(t.at+t.word.length);}
 }
 if(map){for(const s of sw){const st=stretchInfo(s.word);if(!st||!Object.hasOwn(map,st.base))continue;
  // A counterpart must be unique in both source and output; skip competing expressions.
  const candidates=map[st.base].map(fold);if(sw.filter(w=>nicknameBase(w.word)===st.base).length!==1)continue;
  if(nickSource.test(st.base)&&sourceNicks.length!==1)continue;
  const target=words(out).filter(w=>candidates.includes(nicknameBase(w.word)));
  if(target.length!==1)continue;
  const t=target[0];if(stretchInfo(t.word))continue;
  // Avoid guessing at multiword phrases, proper names or non-final emphasis.
  if(!/^[\p{L}]+$/u.test(t.word)||!/[aeiouyáéíóú]$/iu.test(t.word)&&!['no','yes','thanks','much','gracias','favor','amor','perdon','adios','tan'].includes(fold(t.word)))continue;
  let base=t.word;
  if(isEs(to)&&['babe','baby'].includes(st.base))base='bebe';
  const value=caseLike(elongate(base,st.extra),s.word);
  out=out.slice(0,t.at)+value+out.slice(t.at+t.word.length);
 }}
 if(isEn(from)&&isEs(to)&&/^(?:he+y+|h+i+|he+l+o+)[, !]*\s+(?:how|what)\b/i.test(source)&&!sourceNicks.length&&/^\s*(?:hola+|holi+|quiubo|quibo)[, !]*\s+(?:amor|mor|bebé|bebe|cariño)\b/iu.test(out))notices.push('Check greeting: an affectionate nickname may have been added.');
 const bbySource=sw.filter(w=>fold(w.word)==='bby').length;
 if(bbySource&&words(out).filter(w=>fold(w.word)==='bby').length!==bbySource)notices.push('Check shorthand: bby may not have been preserved.');
 const protectedSource=[...source.matchAll(protectedPattern)].map(m=>m[0]);
 if(protectedSource.some(x=>!out.includes(x)))notices.push('Check links, mentions or email addresses.');
 const numberTokens=s=>s.match(/\d+(?:[.,:]\d+)*/g)||[];
 const left=numberTokens(source),right=numberTokens(out);if(left.some(n=>!right.includes(n)))notices.push('Check numbers or times.');
 if(sw.some(w=>stretchInfo(w.word))&&!words(out).some(w=>stretchInfo(w.word)))notices.push('Check expressive spelling.');
 if(isEs(to)&&/\btight[ -]ass\b/i.test(source)&&/\basco\b/i.test(out)&&!/\b(?:disgust|gross|nasty|repuls)\w*/i.test(source))notices.push('Check idiomatic meaning.');
 return {text:out,notices};
}
