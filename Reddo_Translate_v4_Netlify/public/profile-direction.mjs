// Profile dialect is the regional side of a bidirectional pair, not always the target.
const family=code=>code==='en'||code?.startsWith('en-')?'en':code?.startsWith('es-')?'es':null;
export function profileDirection(from,to,dialect){
 const lang=family(dialect);
 if(!lang)return {from,to:dialect};
 const other=lang==='es'?'en':'es';
 if(family(from)===lang&&family(to)===other)return {from:dialect,to};
 return {from:family(from)===other?from:lang==='es'?'en':'es-419',to:dialect};
}
