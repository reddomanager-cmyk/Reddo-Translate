import {db,json,ready,adminOK,uuid} from './access.mjs';
import {languages,styles} from './dialects.mjs';
const table='reddo_company_profiles';
const fields='id,name,dialect,style,glossary,notes,gender,avoid,scope,worker_ids';
const validId=v=>typeof v==='string'&&uuid.test(v);
export const companyPrefix='company:';
const visible=(p,id)=>p.scope==='global'||(p.scope==='assigned'&&Array.isArray(p.worker_ids)&&p.worker_ids.includes(id));
const publicProfile=p=>({id:companyPrefix+p.id,name:p.name,dialect:p.dialect,style:p.style,glossary:p.glossary,notes:p.notes,gender:p.gender,avoid:p.avoid,company:true});
export async function companyList(workerId,env,fetchImpl,id=null){
 if(!validId(workerId)||(id!==null&&!validId(id)))return [];
 const filter=encodeURIComponent(`(scope.eq.global,and(scope.eq.assigned,worker_ids.cs.{${workerId}}))`);
 const rows=await db(env,`${table}?select=${fields}&or=${filter}&order=name.asc&limit=${id?1:1000}${id?'&id=eq.'+id:''}`,{},fetchImpl);
 return rows.filter(p=>visible(p,workerId)&&(!id||p.id===id)).map(publicProfile);
}
export function companyValues(x){
 const clean=(v,n)=>{if(typeof v!=='string'||v.length>n)throw Error('Invalid or oversized field.');return v.trim();};
 const name=clean(x.name,80),glossary=clean(x.glossary??'',1800),notes=clean(x.notes??'',1200),avoid=clean(x.avoid??'',600);
 if(!name||!Object.hasOwn(languages,x.dialect)||x.dialect==='auto'||!Object.hasOwn(styles,x.style)||!['global','assigned','disabled'].includes(x.scope)||!['unspecified','feminine','masculine','neutral'].includes(x.gender))throw Error('Check profile settings.');
 if(!Array.isArray(x.worker_ids)||x.worker_ids.length>1000||!x.worker_ids.every(validId))throw Error('Invalid worker selection.');
 const worker_ids=[...new Set(x.worker_ids.map(v=>v.toLowerCase()))];
 if(x.scope==='assigned'&&!worker_ids.length)throw Error('Select at least one worker.');
 return {name,dialect:x.dialect,style:x.style,glossary,notes,gender:x.gender,avoid,scope:x.scope,worker_ids};
}
export async function companyAdmin(req,env=process.env,fetchImpl=fetch){
 if(!ready(env)||!env.ADMIN_KEY||env.ADMIN_KEY.length<32)return json(503,{error:'Admin setup required.'});
 if(!adminOK(req,env))return json(401,{error:'Incorrect admin key.'});
 if(req.method==='GET'){try{return json(200,{profiles:await db(env,`${table}?select=${fields}&order=name.asc&limit=1000`,{},fetchImpl)});}catch{return json(503,{error:'Company profiles unavailable. Run the V6.2 database migration.'});}}
 if(req.method!=='POST')return json(405,{error:'Method not allowed.'});
 let x;try{const raw=await req.text();if(raw.length>60000)throw Error();x=JSON.parse(raw);if(!x||typeof x!=='object'||Array.isArray(x))throw Error();}catch{return json(400,{error:'Invalid request.'});}
 if(!['create','update','delete'].includes(x.action)||(x.action!=='create'&&!validId(x.id)))return json(400,{error:'Invalid action.'});
 let v;try{if(x.action!=='delete')v=companyValues(x);}catch(e){return json(400,{error:e.message});}
 try{
  if(v?.scope==='assigned'&&v.worker_ids.length){const rows=await db(env,'reddo_workers?select=id&limit=1000',{},fetchImpl);const known=new Set(rows.map(w=>w.id));if(v.worker_ids.some(id=>!known.has(id)))return json(400,{error:'A selected worker no longer exists. Refresh the list.'});}
  if(x.action==='create'){const rows=await db(env,`${table}?select=id&limit=1000`,{},fetchImpl);if(rows.length>=1000)return json(400,{error:'Company profile limit reached.'});}
  const rows=await db(env,`${table}?select=${fields}${x.action==='create'?'':'&id=eq.'+x.id}`,{method:x.action==='create'?'POST':x.action==='update'?'PATCH':'DELETE',headers:{Prefer:'return=representation'},...(v?{body:JSON.stringify(v)}:{})},fetchImpl);
  return rows?.length?json(200,{profile:rows[0]}):json(404,{error:'Profile not found.'});
 }catch{return json(503,{error:'Could not save company profile. Check connection and use a unique name.'});}
}
