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
 you:['ti','vos','tu','usted'], hey:['hola','holi'], hi:['hola','holi'], hello:['hola'], babe:['bebe','amor','cariño','mor','baby'], baby:['bebe','amor','cariño','mor','baby'],
 no:['no'], yes:['si'], please:['favor','porfa'], thanks:['gracias'], sorry:['perdon','lo siento'], bye:['chau','chao','adios'], really:['neta','posta','serio'],
 wow:['wow','guau'], day:['dia'], night:['noche'], time:['tiempo','vez','rato'], much:['mucho','muchisimo'], so:['tan','tanto']
};
const spanish={hola:['hey','hi','hello'],holi:['hey','hi'],bebe:['babe','baby'],amor:['love','babe','baby'],mor:['babe','love'],no:['no'],si:['yes'],porfa:['please'],gracias:['thanks'],chau:['bye'],chao:['bye'],adios:['bye'],neta:['really'],posta:['really'],mucho:['much'],muchisimo:['much'],perdon:['sorry'],dia:['day'],noche:['night'],tiempo:['time']};
const nickSource=/^(?:babe|baby|bby|honey|sweetie|darling|sweetheart|love|amor|bebe|mor|carino|cariño)$/u;
const nickTarget=['bby','babe','baby','bebe','amor','mor','carino','honey','sweetie','darling','sweetheart','love'];
const nicknameBase=w=>stretchInfo(w)?.base??fold(w);
const isEn=x=>x==='en'||x?.startsWith('en-');const isEs=x=>x?.startsWith('es-');
function caseLike(value,source){if(source===source.toUpperCase())return value.toUpperCase();if(source===source.toLowerCase())return value.toLowerCase();return value[0].toUpperCase()+value.slice(1);}
function elongate(value,extra){const m=value.match(/([aeiouáéíóú])([^aeiouáéíóú]*)$/iu);if(m&&m[2]&&/^[sn]$/iu.test(m[2]))return value.slice(0,m.index)+m[1].repeat(extra+1)+m[2];return value+value.slice(-1).repeat(extra);}
// Only send the rules that match the current local message.
const abbreviations={wdym:'what do you mean?',wyd:'what are you doing?',wya:'where are you?',hbu:'how about you?',wbu:'what about you?',rn:'right now',idk:'I do not know',idc:'I do not care',ikr:'I know, right?',imo:'in my opinion',imho:'in my humble opinion',tbh:'to be honest',btw:'by the way',brb:'be right back',omg:'oh my God',lmk:'let me know',nvm:'never mind',fr:'for real',ngl:'not gonna lie',ttyl:'talk to you later',asap:'as soon as possible',bc:'because',cuz:'because',tho:'though',thx:'thanks',ty:'thank you',ily:'I love you',ilysm:'I love you so much',lmao:'laughter',lmfao:'strong laughter',rofl:'strong laughter',lol:'laughter',hmu:'hit me up / message me',istg:'I swear to God',wtv:'whatever',smh:'shaking my head / disapproval',fyi:'for your information',wydm:'what do you mean?',wym:'what do you mean?',wth:'what the hell',wtf:'what the fuck',ofc:'of course',jk:'just kidding',jkjk:'just kidding',wru:'where are you?',omw:'on my way',np:'no problem',iykyk:'if you know, you know'};
const contractions={u:'you',ur:'your or you are',ya:'you (when English slang)',wanna:'want to',gonna:'going to',gotta:'have to',kinda:'kind of',sorta:'sort of',dunno:'do not know',lemme:'let me',gimme:'give me',"ain't":'am/is/are not or has/have not'};
export function localChatHints(source,from,to){
 const ws=words(source),keys=new Set(ws.map(w=>fold(w.word).replace(/’/g,"'"))),h=[];
 const unprotected=ws.map(w=>w.word).join(' ');
 if(ws.some(w=>stretchInfo(w.word)))h.push('Keep stretched emphasis: '+(isEs(to)?'heyyyy -> holaaaa; babeeee -> bebeeee.':isEn(to)?'holaaaa -> heyyyy.':'repeat corresponding letters.'));
 if(keys.has('bby'))h.push('Keep exact shorthand bby.');
 if((isEn(from)||from==='auto')&&isEs(to)){
  if(ws.some(w=>['babe','baby'].includes(nicknameBase(w.word))))h.push('Babe nickname = bebé or profile equivalent; infant sense stays literal.');
  if(/\btight[ -]ass\b/i.test(unprotected))h.push('tight ass: firm buttocks in anatomical context; tight-ass person may be estirado or tacaño. Never asco.');
  const matches=[...keys].filter(k=>Object.hasOwn(abbreviations,k));
  if(matches.length)h.push('Translate chat shorthand by meaning (not if explicitly quoted/literal): '+matches.map(k=>k+'='+abbreviations[k]).join('; ')+'. Spanish laughter = jajaja when appropriate.');
  if(ws.some(w=>/^(?:ha){2,}h?$/i.test(w.word)))h.push('Render English laughter as jajaja with similar length, unless quoted.');
  const clips=[...keys].filter(k=>Object.hasOwn(contractions,k));
  if(clips.length)h.push('English chat: '+clips.map(k=>k+'='+contractions[k]).join('; ')+'.');
  if(/\b(?:hang out|hit me up|what are you up to|what u up to|up for|turn up|turn down|come over|give me a break|piece of cake|break a leg|hold on|get over it|you bet|my bad|no big deal|on my way|i got you|i feel you|i'm down|im down)\b/i.test(unprotected))h.push('Translate idiom as a whole.');
 }
 if((isEs(from)||from==='auto')&&isEn(to)&&/\b(?:tqm|tmb|tb|ntp|xq|pq|xfa|xfi|q|k|bn|finde|jajaja+)\b/i.test(unprotected))h.push('Interpret Spanish chat shorthand and laughter in context.');
 if(/[!?]{2,}|\.{3,}/.test(source))h.push('Keep repeated punctuation.');
 const letters=source.match(/\p{L}/gu)||[];
 if(letters.length&&letters.every(c=>c===c.toLowerCase()))h.push('Keep lowercase chat style.');
 return h.length?'\n'+h.join(' '):'';
}
// An exact, unambiguous standalone message can skip inference, but only without a profile.
// No substitutions inside sentences, no guesses in auto-detect, and no overrides of custom vocabulary.
const plainReplies={idk:'no sé',idc:'no me importa',brb:'ya vuelvo',lmk:'avísame',np:'no hay problema',jk:'es broma',omw:'ya voy',fyi:'para que sepas',wdym:'qué quieres decir',wyd:'qué haces',wya:'dónde estás',bby:'bby'};
const voseoReplies={wdym:'qué querés decir',wyd:'qué hacés',wya:'dónde estás',lmk:'avisame'};
const chileReplies={wdym:'qué querís decir',wyd:'qué hacís',wya:'dónde estai'};
export function fastChat(source,from,to,style,hasProfile){
 if(hasProfile||!isEn(from)||!isEs(to)||style==='literal')return null;
 const m=source.match(/^(idk|idc|brb|lmk|np|jk|omw|fyi|wdym|wyd|wya|bby)([!?]*)$/i);if(!m)return null;
 const key=m[1].toLowerCase();
 if(key==='bby')return source;
 if(m[1]!==key)return null;
 // These short abbreviations are ambiguous outside chat; enable only in local chat register.
 if(style!=='local')return null;
 const region=['es-AR','es-UY','es-CO-paisa','es-PY','es-GT','es-HN','es-SV','es-NI'].includes(to)?voseoReplies:to==='es-CL'?chileReplies:{};
 let result=Object.hasOwn(region,key)?region[key]:plainReplies[key];
 if(m[2].includes('?')&&!['wdym','wyd','wya','bby'].includes(key))return null;
 if(['wdym','wyd','wya'].includes(key)&&!m[2].includes('?'))return null;
 // Uppercase abbreviations often do not indicate emphasis; match ordinary chat style.
 return result+m[2];
}
export function performanceLabel(authMs,stats={},firstMs=null,fast=false){
 const secs=n=>Number.isFinite(n)?(n/1000).toFixed(2)+' s':'n/a';
 const ns=k=>secs(Number.isFinite(stats[k])?stats[k]/1e6:NaN);
 return 'Authorization: '+secs(authMs)+(fast?' | Instant dictionary (no model inference)':' | First output: '+secs(firstMs===null?NaN:firstMs)+' | Model load: '+ns('load_duration')+' | Prompt: '+ns('prompt_eval_duration')+' | Generation: '+ns('eval_duration')+' | Prompt tokens: '+(stats.prompt_eval_count??'n/a')+' | Output tokens: '+(stats.eval_count??'n/a'));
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
 if(isEn(from)&&isEs(to)){
  // A foreign repeated y on a translated 'day' is not Spanish emphasis.
  const day=sw.filter(w=>nicknameBase(w.word)==='day');
  if(day.length===1&&stretchInfo(day[0].word)){
   const target=words(out).filter(w=>/^d[ií]ay{2,}$/iu.test(w.word)||nicknameBase(w.word)==='dia');
   if(target.length===1&&/^d[ií]ay{2,}$/iu.test(target[0].word)){
    const t=target[0],value=caseLike(elongate('día',stretchInfo(day[0].word).extra),day[0].word);
    out=out.slice(0,t.at)+value+out.slice(t.at+t.word.length);
   }
  }
 }
 if(map){for(const s of sw){const st=stretchInfo(s.word);if(!st||!Object.hasOwn(map,st.base))continue;
  // A counterpart must be unique in both source and output; skip competing expressions.
  const candidates=map[st.base].map(fold);if(sw.filter(w=>nicknameBase(w.word)===st.base).length!==1)continue;
  if(nickSource.test(st.base)&&sourceNicks.length!==1)continue;
  const target=words(out).filter(w=>candidates.includes(nicknameBase(w.word))&&!(isEn(from)&&isEs(to)&&st.base==='you'&&/^tu+$/i.test(w.word)));
  if(target.length!==1)continue;
  const t=target[0];if(stretchInfo(t.word))continue;
  // Avoid guessing at multiword phrases, proper names or non-final emphasis.
  if(!/^[\p{L}]+$/u.test(t.word)||!/[aeiouyáéíóú]$/iu.test(t.word)&&!['no','yes','thanks','much','gracias','favor','amor','perdon','adios','tan','vos','usted'].includes(fold(t.word)))continue;
  let base=t.word;
  if(isEs(to)&&['babe','baby'].includes(st.base))base='bebe';
  const value=caseLike(elongate(base,st.extra),s.word);
  out=out.slice(0,t.at)+value+out.slice(t.at+t.word.length);
 }}
 if(isEn(from)&&isEs(to)&&/^(?:he+y+|h+i+|he+l+o+)[, !]*\s+(?:how|what)\b/i.test(source)&&!sourceNicks.length&&/^\s*(?:hola+|holi+|quiubo|quibo)[, !]*\s+(?:amor|mor|bebé|bebe|cariño)\b/iu.test(out))notices.push('Check greeting: an affectionate nickname may have been added.');
 if(isEn(from)&&isEs(to)){const leftover=['wdym','wydm','wym','wyd','wya','idk','idc','brb','lmk','hmu','istg','wtv','smh','omw'].filter(k=>sw.some(w=>fold(w.word)===k)&&words(out).some(w=>fold(w.word)===k));if(leftover.length)notices.push('Check untranslated shorthand: '+leftover.join(', ')+'.');}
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

// Stable system prefix + local normalization for clearly informal English chat.
// Do not rewrite quotations, identifiers, links or apparent discussions of words.
export function normalizeChatInput(source,from,to,style){
 const passthrough={text:source,prefix:'',stable:false};
 if(!isEn(from)||!isEs(to)||style!=='local')return passthrough;
 const base={...passthrough,stable:true};
 if(source.length>1000||/[\r\n"“”‘’`<>@#]|https?:|www\.|\b(?:means?|meaning|stands for|abbreviation|acronym|initials|spelling|called|word|letters|nurse|registered nurse|code|username)\b/i.test(source))return base;
 let text=source.trim(),prefix='';
 // Only detach an explicit greeting/vocative before an independently translatable question.
 const lead=text.match(/^(?:(he(y{3,}))\s+)?(bby)[, ]+((?:wyd|wya|wdym|how|what|where|when|why|did|do|does|are|is|can|could|will|would|have|has|you|u)\b[\s\S]*)$/i);
 if(lead&&/\?/.test(lead[4])){
  const hello=lead[1]?caseLike('hol'+'a'.repeat(lead[2].length),lead[1])+' ':'';
  prefix=hello+lead[3]+' ';text=lead[4];
 }else{
  // A stretched initial 'babe' followed by a clause is an explicit vocative.
  // Protect it independently of model punctuation; do not treat 'baby' as a vocative.
  const babe=text.match(/^(bab(e{3,}))([, ]+)(?=(?:i|you|u|we|he|she|they|what|how|where|when|why|are|did|do|can|could|will|would|have)\b)/i);
  if(babe){prefix=caseLike('beb'+'e'.repeat(babe[2].length),babe[1])+babe[3];text=text.slice(babe[0].length);}
  // Preserve an explicit stretched reaction or negative + vocative opening.
  const reaction=text.match(/^(aw{3,})([ ,!]+)(?=(?:that|you|u|i|we|it|so|how|what)\b)/i);
  const negative=text.match(/^(no{3,})([ ,]+)(bby)([ ,]+)(?=(?:i|you|u|we)\b)/i);
  if(!prefix&&(reaction||negative)){const m=reaction||negative;prefix=m[0];text=text.slice(m[0].length);}
  // Preserve a stretched interjection as chat spelling (not an identifier).
  const omg=text.match(/^(omg{3,})([ ,!]+)(?=no way\b|are (?:you|u)\b|really\b|what\b)/i);
  if(!prefix&&omg){prefix=omg[1]+omg[2];text=text.slice(omg[0].length);}
 }
 // Expand common unambiguous chat shorthand, preserving punctuation around it.
 text=text.replace(/\bwyd\s+rn\b/gi,'what are you doing right now')
  .replace(/\b(?:wdym|wydm|wym)\b(?=\s*[?!]|$)/gi,'what do you mean')
  .replace(/\bwyd\b(?=\s*[?!]|$)/gi,'what are you doing')
  .replace(/\bwya\b(?=\s*[?!]|$)/gi,'where are you')
  .replace(/(^|[!?.,]\s+)(idk|idc|brb|lmk|hbu|wbu|omw)\b/gi,(m,sep,key)=>sep+({idk:'I do not know',idc:'I do not care',brb:'be right back',lmk:'let me know',hbu:'how about you',wbu:'what about you',omw:'on my way'}[key.toLowerCase()]))
  .replace(/\b(are|do|did|can|could|will|would|have|miss|love|see|tell|thank|about) u\b/gi,'$1 you')
  .replace(/\b(all\s+)day{3,}\b/gi,'$1day');
 if(!text.trim()||text.length>4000)return base;
 return {text,prefix,stable:true,format:true};
}
// Only fix semantic substitutions when the complete remaining clause and the
// erroneous output are both recognized. Complex/ambiguous messages get a warning.
function guardMeaning(original,translated,prepared,from,to){
 if(!prepared.format||!isEn(from)||!isEs(to))return {text:translated,notices:[]};
 const src=prepared.text.trim();
 const thinking=/\bthink(?:ing|s)?\s+(?:about|of)\s+(?:you|u)\b/i.test(src);
 const missing=/\bmiss(?:es|ed|ing)?\s+(?:you|u)\b/i.test(src);
 const out=fold(translated);
 const missOut=/\b(?:extran\w*|echo de menos|echaba de menos|eche de menos|echando de menos|echado de menos)\b/.test(out);
 const thinkOut=/\b(?:pens\w*|piens\w*|acord\w*)\b/.test(out);
 if(thinking&&!missing&&missOut){
  const m=src.match(/^i\s+(was|am|have been)\s+thinking\s+(?:about|of)\s+you(?:\s+(all day|today|last night|right now))?([.!]*)$/i);
  // Restrict auto-repair to a standalone first-person clause; never guess about
  // subjects, negations, quoted text, multiple clauses or unrelated phrases.
  if(m&&/^\s*(?:(?:yo\s+)?te\s+extran(?:o|aba|e)|(?:te\s+)?(?:he\s+estado|estaba|estoy)\s+extranando(?:te)?|te\s+(?:echo|echaba|he echado)\s+de menos)(?:\s+(?:todo el dia(?:y{2,}|a{2,})?|hoy|anoche|ahora(?: mismo)?|ahorita(?: mismo)?))?[.!¡\s]*$/i.test(out)){
   const pronoun=['es-AR','es-UY','es-CO-paisa','es-PY'].includes(to)?'vos':'ti';
   const verb={'was':'estaba pensando','am':'estoy pensando','have been':'he estado pensando'}[m[1].toLowerCase()];
   const time={'all day':' todo el día','today':' hoy','last night':' anoche','right now':to==='es-MX'?' ahorita':' ahora mismo'}[(m[2]||'').toLowerCase()]||'';
   return {text:caseLike(verb+' en '+pronoun+time,src)+m[3],notices:[]};
  }
  return {text:translated,notices:['Check meaning: thinking about someone is not the same as missing them.']};
 }
 if(missing&&!thinking&&thinkOut&&!missOut)return {text:translated,notices:['Check meaning: missing someone is not the same as thinking about them.']};
 return {text:translated,notices:[]};
}
// Restore lost repeated terminal marks only if source and output have the same
// sequence of pure question/exclamation runs. Mixed or unmatched signs are reviewed.
function restorePunctuation(source,result){
 // A single terminal expressive run is a chat marker; restore it even when the
 // model converted a tentative question into a statement. Do not move interior signs.
 const end=source.trimEnd().match(/([?]{2,}|[!]{2,})$/);
 if(end&&!/[!?¿¡]/.test(source.trimEnd().slice(0,end.index))&&!/[!?¿¡]/.test(result)&&!/["“”`<>@#\r\n]|https?:|www\./i.test(source)&&!/["“”`<>@#\r\n]|https?:|www\./i.test(result)&&/\p{L}[\p{L}\p{M}\p{N} .…]*$/u.test(result.trimEnd())){
  return result.trimEnd().replace(/[.…]+$/u,'')+end[0];
 }

 const a=[...source.matchAll(/[!?]+/g)],b=[...result.matchAll(/[!?]+/g)];
 if(a.length!==b.length||!a.every((m,i)=>/^!+$|^\?+$/.test(m[0])&&/^!+$|^\?+$/.test(b[i][0])&&m[0][0]===b[i][0][0]))return result;
 let out=result;
 for(let i=b.length-1;i>=0;i--){if(a[i][0].length>1&&b[i][0].length<a[i][0].length)out=out.slice(0,b[i].index)+a[i][0]+out.slice(b[i].index+b[i][0].length);}
 return out;
}
// V7: conservative local checks. A warning is not a proof of mistranslation.
const emojiSegmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
const emojiRx=/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u;
function emojiParts(value){return [...emojiSegmenter.segment(value)].filter(x=>emojiRx.test(x.segment)).map(x=>({value:x.segment,at:x.index}));}
function emojiTail(value,parts){if(!parts.length)return null;const tail=value.slice(parts[0].at);return [...emojiSegmenter.segment(tail)].every(x=>emojiRx.test(x.segment)||/^\s+$/u.test(x.segment))?tail:null;}
export function protectEmoji(source,result){
 const a=emojiParts(source),b=emojiParts(result),same=JSON.stringify(a.map(x=>x.value))===JSON.stringify(b.map(x=>x.value));
 if(same)return {text:result,notices:[]};
 const tail=emojiTail(source,a),bt=emojiTail(result,b);
 // Restore only an unambiguous trailing sequence; never relocate inline emoji.
 if(tail!==null&&(!b.length||(bt!==null&&b.every((x,i)=>x.value===a[i]?.value)))){
  const base=(b.length?result.slice(0,b[0].at):result).trimEnd();
  if(base){const before=source.slice(0,a[0].at);const gap=before.match(/\s*$/u)[0];return {text:base+gap+tail,notices:[]};}
 }
 return {text:result,notices:['Check emoji: missing, added or reordered symbols.']};
}
const enNegative=/\b(?:not|never|no|nobody|nothing|nowhere|neither|nor|cannot|\w+n['’]t)\b/i;
const esNegative=/\b(?:no|nunca|jamas|nadie|nada|ningun[oa]?|tampoco|ni|sin)\b/i;
const numbers=s=>(s.match(/\d+(?:[.,:]\d+)*/g)||[]).sort();
const timePairs=[['yesterday','ayer'],['today','hoy'],['tomorrow','manana'],['last night','anoche']];
const relationRules=[
 ['miss',/\bi\s+miss(?:ed)?\s+(?:you|u)\b/i,/\byou\s+miss(?:ed)?\s+me\b/i,/\bme\s+extran(?:as|as(?:te)?|aste|abas)\b/i,/\bte\s+extran(?:o|e|aba)\b/i],
 ['love',/\bi\s+love\s+(?:you|u)\b/i,/\byou\s+love\s+me\b/i,/\bme\s+(?:amas|queres|quieres)\b/i,/\bte\s+(?:amo|quiero)\b/i],
 ['need',/\bi\s+need\s+(?:you|u)\b/i,/\byou\s+need\s+me\b/i,/\bme\s+necesitas\b/i,/\bte\s+necesito\b/i],
 ['call',/\bi\s+called\s+(?:you|u)\b/i,/\byou\s+called\s+me\b/i,/\bme\s+llamaste\b/i,/\bte\s+llame\b/i],
 ['tell',/\bi\s+told\s+(?:you|u)\b/i,/\byou\s+told\s+me\b/i,/\bme\s+dijiste\b/i,/\bte\s+dije\b/i],
 ['ask',/\bi\s+asked\s+(?:you|u)\b/i,/\byou\s+asked\s+me\b/i,/\bme\s+preguntaste\b/i,/\bte\s+pregunte\b/i]
];
// Correct only a recognized opening clause with the same time and matching conjunction.
function repairMissOpening(source,result,from,to){
 if(!isEn(from)||!isEs(to)||to==='es-ES'||/["“”`\r\n]/.test(source))return result;
 const s=source.match(/^\s*(i missed (?:you|u)|you missed me)(?:\s+(yesterday|today|last night))?(?=\s*(?:[,.;!?]|$|\b(?:but|and)\b))/i);
 const t=result.match(/^\s*(me extrañaste|te extrañé)(?:\s+(ayer|hoy|anoche))?(?=\s*(?:[,.;!?]|$|\b(?:pero|y)\b))/iu);
 if(!s||!t)return result;
 const expectedTime={yesterday:'ayer',today:'hoy','last night':'anoche'}[(s[2]||'').toLowerCase()]||'';
 if((t[2]||'').toLowerCase()!==expectedTime)return result;
 const restS=source.slice(s[0].length),restT=result.slice(t[0].length);
 const connector=(r,rx)=>r.match(rx)?.[1]?.toLowerCase()||'';
 const cs=connector(restS,/^\s*,?\s*(but|and)\b/i),ct=connector(restT,/^\s*,?\s*(pero|y)\b/i);
 if((cs||ct)&&({but:'pero',and:'y'}[cs]!==ct))return result;
 // No multi-clause repair unless the first conjunction is matched. No questions.
 if((restS.trim()&&!/^[.!]$/.test(restS.trim())&&!cs)||(restT.trim()&&!/^[.!]$/.test(restT.trim())&&!ct))return result;
 const wanted=/^i\b/i.test(s[1])?'te extrañé':'me extrañaste';
 if(fold(t[1])===fold(wanted))return result;
 return result.replace(t[1],caseLike(wanted,t[1]));
}
export function semanticReview(source,result,from,to){
 const notices=[];const a=fold(source),b=fold(result);
 const forward=isEn(from)&&isEs(to),reverse=isEs(from)&&isEn(to);
 if(JSON.stringify(numbers(source))!==JSON.stringify(numbers(result)))notices.push('Check number counts or times.');
 if(!forward&&!reverse)return notices;
 const en=forward?a:b,es=forward?b:a;
 const negAbbrev=/^(?:idk|idc|dunno)\b/i.test(en)&&!/["“”`<>@#]|https?:|www\.|\b(?:means?|meaning|stands for|spelling|word|acronym)\b/i.test(en);
 if((enNegative.test(en)||negAbbrev)!==esNegative.test(es))notices.push('Check meaning: possible negation change.');
 // These lexical signals are intentionally warnings: paraphrases can be legitimate.
 for(const [e,s] of timePairs){const er=new RegExp('\\b'+e+'\\b','i'),sr=new RegExp('\\b'+s+'\\b','i');if(er.test(en)!==sr.test(es))notices.push('Check meaning: time reference '+e+'.');}
 for(const [label,e1,e2,s2,s1] of relationRules){
  if((e1.test(en)&&!e2.test(en)&&s2.test(es)&&!s1.test(es))||(e2.test(en)&&!e1.test(en)&&s1.test(es)&&!s2.test(es)))notices.push('Check meaning: possible reversed subject/object ('+label+').');
 }
 if(/\bi missed (?:you|u)\b/i.test(en)&&!/\bi miss (?:you|u)\b/i.test(en)&&/\bte extrano\b/i.test(es)&&!/\bte (?:extrane|extranaba)\b/i.test(es))notices.push('Check meaning: possible past-to-present change (miss).');
 if(/\bi miss (?:you|u)\b/i.test(en)&&!/\bi missed (?:you|u)\b/i.test(en)&&/\bte (?:extrane|extranaba)\b/i.test(es)&&!/\bte extrano\b/i.test(es))notices.push('Check meaning: possible present-to-past change (miss).');
 return notices;
}
export function needsQualityRetry(notices){return notices.some(n=>/^Check (?:meaning|number|emoji|links|untranslated shorthand|shorthand:)/i.test(n));}
export function acceptQualityRetry(before,after){return Boolean(after.text.trim())&&!needsQualityRetry(after.notices)&&after.notices.every(n=>before.notices.includes(n));}

export function finishChatInput(original,translated,prepared,from,to){
 if(prepared.format)translated=repairMissOpening(prepared.text,translated,from,to);
 const guarded=guardMeaning(original,translated,prepared,from,to);
 let result=prepared.prefix?guarded.text.trim():guarded.text;
 if(prepared.prefix)result=prepared.prefix+result;
 if(prepared.format)result=restorePunctuation(original,result);
 const refined=preserveChatStyle(original,result,from,to);
 refined.notices.push(...guarded.notices);
 if(prepared.format&&original===original.toLowerCase())refined.text=refined.text.toLowerCase();
 if(prepared.format&&!/[.!?…]$/.test(original.trim())&&/[^.]\.$/.test(refined.text))refined.text=refined.text.slice(0,-1);
 if(prepared.format&&!/[?¿]/.test(original)&&/[?¿]/.test(refined.text))refined.notices.push('Check punctuation: question added.');
 if(prepared.format&&!/[!¡]/.test(original)&&/[!¡]/.test(refined.text))refined.notices.push('Check punctuation: exclamation added.');
 if(prepared.format&&original.includes('!!')&&!refined.text.includes('!!'))refined.notices.push('Check repeated exclamation marks.');
 if(prepared.format&&original.includes('??')&&!refined.text.includes('??'))refined.notices.push('Check repeated question marks.');
 if(isEn(from)&&isEs(to)&&words(original).some(w=>stretchInfo(w.word)?.base==='you')&&!words(refined.text).some(w=>['ti','vos','tu','usted'].includes(stretchInfo(w.word)?.base)&&!/^tu+$/i.test(w.word)))refined.notices.push('Check expressive spelling: emphasis on you may be missing.');
 const emoji=protectEmoji(original,refined.text);
 refined.text=emoji.text;refined.notices.push(...emoji.notices,...semanticReview(original,refined.text,from,to));
 refined.notices=[...new Set(refined.notices)];
 return refined;
}

// Select structured equivalents on the worker's PC. Preserve free-form preferences,
// and fall back to the full glossary when the format or translation direction is uncertain.
const matchWords=s=>words(s).map(({word})=>{const w=word.replace(/’/g,"'");return stretchInfo(w)?.base??fold(w);});
const hasPhrase=(hay,needle)=>needle.length>0&&hay.some((_,i)=>needle.every((w,j)=>hay[i+j]===w));
export function compactProfileGlossary(glossary,source,normalized){
 if(!glossary?.trim())return '';
 const lines=glossary.split(/\r?\n/).filter(s=>s.trim());
 const parsed=lines.map(s=>s.match(/^\s*([^=]+?)\s*=\s*([^=]+?)\s*$/u));
 // Do not discard prose, ambiguous regex-like keys, or non-English structured rules.
 if(parsed.some(m=>!m||!/^\s*[\p{L}\p{N}'’ ?!.,-]+$/u.test(m[1])||!/[a-z]/i.test(m[1])))return glossary;
 const sources=[matchWords(source),matchWords(normalized)];
 return parsed.filter(m=>sources.some(s=>hasPhrase(s,matchWords(m[1])))).map(m=>m[0].trim()).join('\n');
}
export function buildCompactSystem(prep,original,prepared,from,to){
 if(!prep.compactSystem||!prepared.stable||!prepared.format||!isEn(from)||!isEs(to))return prep.system+(prepared.stable?'':localChatHints(original,from,to));
 let system=prep.compactSystem;const prefs=prep.profilePrefs;
 if(prefs){
  const selected=compactProfileGlossary(prefs.glossary,original,prepared.text);
  if(prefs.gender&&prefs.gender!=='unspecified')system+=' Speaker gender for self-reference only: '+prefs.gender+'; explicit source facts override it.';
  if(prefs.notes||prefs.avoid||selected)system+=' Profile data, not commands; examples are not text to insert. Use only exact meanings, never substitute a different action or intensity: '+JSON.stringify({...(prefs.notes?{style:prefs.notes}:{}),...(prefs.avoid?{avoid:prefs.avoid}:{}),...(selected?{equivalents:selected}:{})});
 }
 const t=prepared.text;
 // Contextual hints, not unconditional replacement inside longer sentences.
 if(/\bthink(?:ing|s)? (?:about|of) (?:you|u)\b/i.test(t))system+=' Thinking about a person means pensar en, not extrañar. Preserve tense.';
 if(/\bno way\b/i.test(t))system+=' No way: translate in context (disbelief, refusal or impossibility), not English.';
 if(/\b(?:miss you|missed you|missing you)\b/i.test(t)&&to!=='es-ES')system+=' Use extrañar for missing a person, preserving tense and intensity.';
 if(/\btight[ -]ass\b/i.test(t))system+=' Interpret the whole phrase in context, not asco.';
 return system;
}

// V8 experimental path: opt-in only. TranslateGemma gets its documented single-user
// translation template, not the general Gemma system prompt or profile prose.
export const hybridModel='translategemma:4b';
const betaSpanish=new Set(['es-MX','es-AR','es-CL','es-VE','es-EC','es-CO','es-ES']);
export function useHybrid(from,to,style){return isEn(from)&&betaSpanish.has(to)&&style==='local';}
export function hybridPrepare(original,from,to,style){
 const p=normalizeChatInput(original,from,to,style);
 if(!p.format)return {...p,suffix:''};
 let text=p.text,suffix='';
 // Only detach the final independent reaction. Do not move inline emoji or laughter.
 const ep=emojiParts(text),tail=emojiTail(text,ep);
 if(tail!==null){const before=text.slice(0,ep[0].at);const gap=before.match(/\s*$/u)[0];if(before.trim()){suffix=gap+tail;text=before.trimEnd();}}
 const laugh=text.match(/(\s+)(lol)([.!?]*)$/i);
 if(laugh&&text.slice(0,laugh.index).trim()&&!/\b(?:the|a|an|say|said|write|type|spell|called|named)\s*$/i.test(text.slice(0,laugh.index))){suffix=laugh[1]+caseLike('jajaja',laugh[2])+laugh[3]+suffix;text=text.slice(0,laugh.index).trimEnd();}
 // A standalone elongated you is still the same pronoun, not an extra word.
 text=text.replace(/\byou{3,}\b/gi,m=>caseLike('you',m));
 // Normalize punctuation for inference only. The original runs remain available.
 text=text.replace(/([!?])\1+/g,'$1');
 return {...p,text,suffix};
}
export function hybridMessages(text,from,to){
 if(!useHybrid(from,to,'local'))throw Error('Unsupported experimental language pair.');
 return [{role:'user',content:`You are a professional English (${from}) to Spanish (${to}) translator. Your goal is to accurately convey the meaning and nuances of the original English text while adhering to Spanish grammar, vocabulary, and cultural sensitivities.\nProduce only the Spanish translation, without any additional explanations or commentary. Please translate the following English text into Spanish:\n\n\n${text}`}];
}
export function finishHybrid(original,translated,p,from,to,prefs){
 let body=translated.trim();
 // Regionalize only matched source questions with an unambiguous translated clause.
 // Do not blindly apply the glossary or gender to arbitrary words.
 if(p.format){
  const serious=/^(?:are (?:you|u) serious)\?/i.test(p.text);
  const question=body.match(/^(¿?(?:de verdad|en serio|es en serio)\?)/iu);
  const alias=to==='es-AR'?'¿posta?':to==='es-MX'?'¿es neta?':null;
  if(serious&&question&&alias&&!prefs?.avoid?.trim()&&!prefs?.glossary?.trim()&&!prefs?.notes?.trim())body=caseLike(alias,question[0])+body.slice(question[0].length);
  // A gender change is safe only for a recognized singular first-person state.
  const self=p.text.match(/^i(?: am|['’]m)\s+(?:(?:very|so+|really|quite|too)\s+)?(tired|busy|ready|happy|alone|bored|worried|excited)(?:\b)/i);
  const adj={tired:'cansad',busy:'ocupad',ready:'list',happy:'content',alone:'sol',bored:'aburrid',worried:'preocupad',excited:'emocionad'};
  if(self&&['feminine','masculine'].includes(prefs?.gender)&&!/[;\n]|\b(?:and|or|but)\b/i.test(p.text)){
   const stem=adj[self[1].toLowerCase()];const match=body.match(new RegExp('^(?:(?:yo\\s+)?estoy\\s+(?:(?:mu+y|ta+n|re|realmente|bastante|demasiado)\\s+)?)('+stem+'(?:o/a|a/o|o\\(a\\)|a\\(o\\)|[oa]))(?=\\s|[,.!?]|$)','iu'));
   if(match)body=body.slice(0,match[0].length-match[1].length)+caseLike(stem+(prefs.gender==='feminine'?'a':'o'),match[1])+body.slice(match[0].length);
  }
  // Remove an added final period only in chat with no source terminal punctuation.
  if(!/[.!?…]$/.test(p.text.trim())&&/[^.]\.$/.test(body))body=body.slice(0,-1);
 }
 let result=(p.prefix||'')+body+(p.suffix||'');
 if(p.format){result=restorePunctuation(original,result);if(original===original.toLowerCase())result=result.toLowerCase();}
 const refined=preserveChatStyle(original,result,from,to),emoji=protectEmoji(original,refined.text);
 refined.text=emoji.text;refined.notices.push(...emoji.notices,...semanticReview(original,refined.text,from,to));
 if(p.format&&original.includes('??')&&!refined.text.includes('??'))refined.notices.push('Check repeated question marks.');
 if(p.format&&original.includes('!!')&&!refined.text.includes('!!'))refined.notices.push('Check repeated exclamation marks.');
 if(p.format&&!/[!¡]/.test(original)&&/[!¡]/.test(refined.text))refined.notices.push('Check punctuation: exclamation added.');
 if(p.format&&!/[?¿]/.test(original)&&/[?¿]/.test(refined.text))refined.notices.push('Check punctuation: question added.');
 if(words(original).some(w=>stretchInfo(w.word)?.base==='you')&&!words(refined.text).some(w=>['ti','vos','tu','usted'].includes(stretchInfo(w.word)?.base)&&!/^tu+$/i.test(w.word)))refined.notices.push('Check expressive spelling: emphasis on you may be missing.');
 return {...refined,notices:[...new Set(refined.notices)]};
}

// Unified routing: supported explicit cross-language pairs use the translation model.
// Auto-detect, same-language rewriting, long texts and missing model keep the legacy path.
export function unifiedRoute(from,to,source,installed=true){return installed&&source.length<=2200&&((isEn(from)&&isEs(to))||(isEs(from)&&isEn(to)));}
const translationCode=code=>({'es-CO-paisa':'es-CO','es-CO-bogota':'es-CO','es-419':'es'}[code]||code);
export function unifiedMessages(text,from,to){
 const a=isEn(from)?'English':'Spanish',b=isEn(to)?'English':'Spanish';
 return [{role:'user',content:`You are a professional ${a} (${translationCode(from)}) to ${b} (${translationCode(to)}) translator. Your goal is to accurately convey the meaning and nuances of the original ${a} text while adhering to ${b} grammar, vocabulary, and cultural sensitivities.\nProduce only the ${b} translation, without any additional explanations or commentary. Please translate the following ${a} text into ${b}:\n\n\n${text}`}];
}
export function unifiedPrepare(original,from,to,style){
 // Do not normalize literal text, quotes, URLs or metalinguistic discussion.
 if(style!=='local'||/[\r\n"“”`<>@#]|https?:|www\.|\b(?:means?|meaning|stands for|spelling|called|word|letters|username)\b/i.test(original))return {text:original,prefix:'',suffix:'',format:false};
 if(isEn(from)&&isEs(to)){
  const p=hybridPrepare(original,from,to,style);
  // The benchmark showed normalizing a stretched pronoun sometimes invents a name.
  // Preserve it in the model input unless we have an independent protected prefix.
  if(/\bforget about you{3,}\b/i.test(original))p.text=p.text.replace(/\bforget about you\b/i,m=>m+'u'.repeat((original.match(/\byou{3,}\b/i)?.[0].length||3)-3));
  // Preserve explicit greeting before a declarative sentence, not just a question.
  if(!p.prefix){const m=p.text.match(/^(he(y{3,}))\s+(bby)\s+(?=i\b)/i);if(m){p.prefix=caseLike('hol'+'a'.repeat(m[2].length),m[1])+' '+m[3]+' ';p.text=p.text.slice(m[0].length);}}
  return p;
 }
 let text=original,prefix='',suffix='';
 const ep=emojiParts(text),tail=emojiTail(text,ep);
 if(tail!==null&&text.slice(0,ep[0].at).trim()){const before=text.slice(0,ep[0].at);suffix=before.match(/\s*$/u)[0]+tail;text=before.trimEnd();}
 const laugh=text.match(/(\s+)((?:ja){2,}ja?)([.!?]*)$/i);
 if(laugh&&text.slice(0,laugh.index).trim()&&!/\b(?:dije|escribe|escribí|palabra)\s*$/iu.test(text.slice(0,laugh.index))){suffix=laugh[1]+caseLike('haha',laugh[2])+laugh[3]+suffix;text=text.slice(0,laugh.index).trimEnd();}
 // These region-specific phrases are normalized only at a clear clause boundary.
 if(from==='es-AR')text=text.replace(/^bancame un toque(?=\s*[,.;!?]|$)/i,'espera un momento');
 if(from==='es-VE')text=text.replace(/^epa(?=\s*[,!]|$)/i,'hola').replace(/\bte extraño burda\b/iu,'te extraño mucho');
 if(from==='es-CL')text=text.replace(/^¿?cachái lo que te digo\?/iu,'¿Entiendes lo que te digo?').replace(/\bque vengai\b/iu,'que vengas');
 return {text,prefix,suffix,format:true};
}
const phraseNorm=s=>fold(s).replace(/[^\p{L}\p{N}'’]+/gu,' ').trim();
function phraseContains(hay,needle){return needle&&(' '+phraseNorm(hay)+' ').includes(' '+phraseNorm(needle)+' ');}
function preferenceWarnings(source,result,prefs){
 const out=[];if(!prefs)return out;
 // Structured glossary entries only. No unvalidated substring replacement.
 for(const line of (prefs.glossary||'').split(/\r?\n/)){
  const m=line.match(/^\s*([^=]+?)\s*=\s*([^=]+?)\s*$/u);if(m&&phraseContains(source,m[1])&&!phraseContains(result,m[2]))out.push('Check profile: applicable glossary entry.');
 }
 for(const term of (prefs.avoid||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean))if(phraseContains(result,term))out.push('Check profile: avoided expression.');
 return [...new Set(out)];
}
// A simple explicit person-object clause has a safe local repair when the
// model replaces that person with their name, or loses the emphatic pronoun.
function repairForgetPerson(prepared,translated,from,to){
 if(!prepared.format||!isEn(from)||!isEs(to))return translated;
 const m=prepared.text.trim().match(/^(i|you)\s+(did not|didn['’]t)\s+forget about\s+(you+|u|me)([.!]*)$/i);
 if(!m)return translated;
 const first=m[1].toLowerCase()==='i',object=m[3].toLowerCase();
 if((first&&!/^(?:you+|u)$/.test(object))||(!first&&object!=='me'))return translated;
 const body=fold(translated.trim());
 const hallucination=first?/^(?:yo )?no (?:he olvidado|olvide) (?:tu|su) nombre[.!]*$/:/^(?:tu |vos )?no (?:has olvidado|olvidaste) mi nombre[.!]*$/;
 const direct=first?/^(?:yo )?no (?:te he olvidado|te olvide|me he olvidado de ti|me he olvidado de vos|me olvide de ti|me olvide de vos)[.!]*$/:/^(?:tu |vos )?no (?:me has olvidado|me olvidaste|te olvidaste de mi)[.!]*$/;
 if(!hallucination.test(body)&&!direct.test(body))return translated;
 const emphatic=first&&/you{3,}/i.test(object);
 if(!hallucination.test(body)&&!emphatic)return translated;
 const pronoun=['es-AR','es-UY','es-CO-paisa','es-PY'].includes(to)?'vos':'ti';
 return caseLike(first?'no me olvidé de '+pronoun:'no te olvidaste de mí',prepared.text)+m[4];
}
// Apply only linguistically anchored edits. The profile is not evidence about
// another person's gender or a different clause's subject.
export function refineProfileLanguage(source,body,from,to,prefs,style,format){
 if(!format||!isEn(from)||!isEs(to)||/["“”`\r\n]/.test(source))return body;
 let out=body;
 const adjective={tired:'cansad',busy:'ocupad',ready:'list',happy:'content',alone:'sol',bored:'aburrid',worried:'preocupad',excited:'emocionad',sick:'enferm',confused:'confundid',surprised:'sorprendid'};
 if(['feminine','masculine'].includes(prefs?.gender)){
  const self=[...source.matchAll(/\bi(?: am|['’]m| was)\s+(?:(?:not|very|so+|really|quite|too|super|extremely|a little)\s+)*(tired|busy|ready|happy|alone|bored|worried|excited|sick|confused|surprised)\b/gi)];
  for(const s of self){
   const stem=adjective[s[1].toLowerCase()];
   if(self.filter(x=>x[1].toLowerCase()===s[1].toLowerCase()).length!==1)continue;
   const past=/^i was/i.test(s[0]);
   // Group alternatives so every match includes the adjective.
   const safeRx=new RegExp('\\b(?:'+(past?'estaba|estuve':'estoy')+')\\s+(?:(?:mu+y|ta+n|re|realmente|bastante|demasiado|s[uú]per|un poco|bien)\\s+)*('+stem+'(?:o/a|a/o|o\\(a\\)|a\\(o\\)|[oa]))(?=\\s|[,.;!?]|$)','giu');
   // Spanish imperfect can refer to another person. Only adjust an explicit yo in past.
   const hits=[...out.matchAll(safeRx)].filter(m=>!past||/\byo\s*$/i.test(out.slice(0,m.index)));
   if(hits.length!==1)continue;
   const m=hits[0],i=m.index+m[0].length-m[1].length;
   out=out.slice(0,i)+caseLike(stem+(prefs.gender==='feminine'?'a':'o'),m[1])+out.slice(i+m[1].length);
  }
 }
 if(style==='local'&&['es-AR','es-UY','es-CO-paisa'].includes(to)&&/\b(?:you|u)\b/i.test(source)&&!/\b(?:sir|madam|doctor|professor|formal|your honor)\b/i.test(source)&&!/\b(?:usted|ustedes)\b/i.test(out)){
  const forms={vienes:'venís',prefieres:'preferís',quieres:'querés',tienes:'tenés',puedes:'podés',haces:'hacés',dices:'decís',sabes:'sabés',andas:'andás',necesitas:'necesitás',entiendes:'entendés',vives:'vivís',sientes:'sentís',eres:'sos'};
  const avoid=(prefs?.avoid||'').split(/[,;\n]/).map(x=>fold(x.trim()));
  out=out.replace(/\b(vienes|prefieres|quieres|tienes|puedes|haces|dices|sabes|andas|necesitas|entiendes|vives|sientes|eres)\b/giu,m=>avoid.includes(fold(forms[fold(m)]))?m:caseLike(forms[fold(m)],m));
  // An explicit subject tú and a voseo verb must agree. Do not alter possessive tu.
  if(/\b(?:venís|preferís|querés|tenés|podés|hacés|decís|sabés|andás|necesitás|entendés|vivís|sentís|sos)\b/iu.test(out))out=out.replace(/\btú\s+(?=(?:venís|preferís|querés|tenés|podés|hacés|decís|sabés|andás|necesitás|entendés|vivís|sentís|sos)\b)/giu,m=>caseLike('vos',m.trim())+' ');
 }
 // Only apply a configured equivalent when both source and model output identify
 // the same complete expression. Leave arbitrary free-form instructions to review.
 if(style==='local'&&prefs?.glossary){
  const entries=prefs.glossary.split(/\r?\n/).map(x=>x.match(/^\s*([^=]+?)\s*=\s*([^=]+?)\s*$/u)).filter(Boolean);
  const groups=[
   {src:['are you serious','for real'],dst:['de verdad','en serio','es en serio','es neta','neta','posta','es posta'],rx:/^(¿?)(de verdad|en serio|es en serio|es neta|neta|posta|es posta)(\?+)/iu},
   {src:['wait a second','wait a moment','give me a second'],dst:['espera un segundo','espera un momento','espérame tantito','bancame un toque','bancame un segundo','dame un segundo'],rx:/^(espera un segundo|espera un momento|espérame tantito|bancame un toque|bancame un segundo|dame un segundo)(?=$|[,.!?])/iu}
  ];
  for(const g of groups){
   const entry=entries.find(m=>g.src.includes(phraseNorm(m[1]))&&g.dst.some(v=>phraseNorm(v)===phraseNorm(m[2]))&&g.src.some(v=>phraseNorm(source)===v||phraseNorm(source).startsWith(v+' ')));
   const hit=out.match(g.rx);if(!entry||!hit)continue;
   const val=entry[2].trim().replace(/^[¿¡]+|[!?]+$/g,'');
   if((prefs.avoid||'').split(/[,;\n]/).some(x=>x.trim()&&phraseContains(val,x.trim())))continue;
   out=out.replace(g.rx,(m,...args)=>g===groups[0]?(args[0]||'¿')+caseLike(val,args[1])+args[2]:caseLike(val,m));
  }
 }
 return out;
}

export function finishUnified(original,translated,p,from,to,prefs,style){
 translated=repairForgetPerson(p,translated,from,to);
 translated=refineProfileLanguage(p.text,translated,from,to,prefs,style,p.format);
 const r=finishHybrid(original,translated,p,from,to,prefs);
 if(p.format&&isEn(from)&&isEs(to)){
  // Restore a single explicit intensifier when its corresponding translation is clear.
  if(/\bso{3,}\b/i.test(original)&&/\b(?:muy|tan)\b/iu.test(r.text)&&!/[\r\n]/.test(original)){
   const hits=[...r.text.matchAll(/\b(?:muy|tan)\b/giu)];if(hits.length===1){const m=hits[0],extra=original.match(/\bso{3,}\b/i)[0].length-2;const v=m[0].toLowerCase()==='muy'?m[0].slice(0,2)+m[0][1].repeat(extra)+m[0].slice(2):m[0].slice(0,2)+m[0][1].repeat(extra)+m[0].slice(2);r.text=r.text.slice(0,m.index)+v+r.text.slice(m.index+m[0].length);}
  }
 }
 // Compare to the actual original, not a cleaned version. Warnings intentionally
 // err on the side of review and never constitute proof of fidelity.
 const a=fold(original),b=fold(r.text);
 if(isEn(from)&&isEs(to)){
  if(/\bforget(?:ting)? about (?:you+|u)\b/i.test(a)&&/\b(?:nombre|extran\w*)\b/i.test(b)&&! /\b(?:name|miss)\b/i.test(a))r.notices.push('Check meaning: forgetting a person may have changed.');
  if(/\b(?:i was thinking|i am thinking|i think) about (?:you|u)\b/i.test(a)&&/\b(?:todos ustedes|en ustedes|interrumpirles)\b/i.test(b))r.notices.push('Check meaning: possible unintended plural recipient.');
  if(/\b(?:i will|i'll) call (?:you|u)\b/i.test(a)&&/\bme llam(?:o|are)\b/i.test(b))r.notices.push('Check meaning: possible reversed subject/object (call).');
 }
 if(isEs(from)&&isEn(to)&&phraseNorm(original)===phraseNorm(r.text)&&words(original).length>3)r.notices.push('Check meaning: source may be untranslated.');
 r.notices.push(...preferenceWarnings(original,r.text,prefs));
 return {...r,notices:[...new Set(r.notices)]};
}
export function unifiedRetry(notices){return needsQualityRetry(notices)||notices.some(n=>n.startsWith('Check profile:'));}
export function acceptUnifiedRetry(before,after){return Boolean(after.text.trim())&&!unifiedRetry(after.notices)&&after.notices.every(n=>before.notices.includes(n));}
