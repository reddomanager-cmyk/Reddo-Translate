import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {languages} from './dialects.mjs';
export const digest=s=>createHash('sha256').update(s).digest('hex');
const codePattern=/^RD-[A-F0-9]{32}$/;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export const json=(status,data)=>Response.json(data,{status,headers});
export const ready=env=>/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(env.SUPABASE_URL||'')&&!!env.SUPABASE_SECRET_KEY;
const secret=env=>env.SUPABASE_SECRET_KEY||'';
export async function db(env,path,options={},fetchImpl=fetch){
 if(!ready(env))throw Error('Database not configured');
 const key=secret(env);const h={apikey:key,'Content-Type':'application/json',...options.headers};if(!key.startsWith('sb_secret_'))h.Authorization=`Bearer ${key}`;
 const r=await fetchImpl(env.SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/'+path,{...options,headers:h,signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Database unavailable');return r.status===204?null:r.json();
}
export async function checkWorker(req,env,consume,fetchImpl=fetch){
 const code=(req.headers.get('x-worker-code')||'').trim().toUpperCase();if(!codePattern.test(code))return {status:401,error:'Invalid code or disabled access.'};
 try{const rows=await db(env,'rpc/reddo_access',{method:'POST',body:JSON.stringify({p_hash:digest(code),p_consume:consume})},fetchImpl);const row=rows?.[0];if(!row||row.status==='denied')return {status:401,error:'Invalid, expired or disabled code.'};if(row.status==='limit')return {status:429,error:'Daily limit reached. Resets at midnight UTC.'};if(row.status!=='ok')throw Error();return {status:200,worker:{name:row.worker_name,dialect:row.dialect,remaining:row.remaining},workerId:row.worker_id};}catch{return {status:503,error:'Could not verify access. Try again.'};}
}
export async function workerLogin(req,env=process.env,fetchImpl=fetch){if(req.method!=='POST')return json(405,{error:'Method not allowed.'});const r=await checkWorker(req,env,false,fetchImpl);return json(r.status,r.status===200?r.worker:{error:r.error});}
export const adminOK=(req,env)=>typeof env.ADMIN_KEY==='string'&&env.ADMIN_KEY.length>=32&&timingSafeEqual(Buffer.from(digest(req.headers.get('x-admin-key')||'')),Buffer.from(digest(env.ADMIN_KEY)));
const fields='id,name,dialect,active,expires_at,daily_limit,usage_day,used_today,total_requests,last_seen,created_at,code_suffix';
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function values(x){const name=typeof x.name==='string'?x.name.trim():'';if(!name||name.length>100||typeof x.dialect!=='string'||!Object.hasOwn(languages,x.dialect)||!x.dialect.startsWith('es-')||typeof x.active!=='boolean'||!(x.daily_limit===null||(Number.isInteger(x.daily_limit)&&x.daily_limit>=1&&x.daily_limit<=100000)))throw Error('Check name, dialect and limit.');let expiry=null;if(x.expires_at!==null&&x.expires_at!==undefined&&x.expires_at!==''){if(typeof x.expires_at!=='string'||!Number.isFinite(Date.parse(x.expires_at)))throw Error('Invalid date.');expiry=new Date(x.expires_at).toISOString();}return {name,dialect:x.dialect,active:x.active,daily_limit:x.daily_limit,expires_at:expiry};}
const makeCode=()=>`RD-${randomBytes(16).toString('hex').toUpperCase()}`;
export async function admin(req,env=process.env,fetchImpl=fetch){
 if(!ready(env)||!env.ADMIN_KEY||env.ADMIN_KEY.length<32)return json(503,{error:'Admin setup required.'});
 if(!adminOK(req,env))return json(401,{error:'Incorrect admin key.'});
 if(req.method==='GET'){try{const rows=await db(env,`reddo_workers?select=${fields}&order=created_at.desc&limit=1000`,{},fetchImpl);const today=new Date().toISOString().slice(0,10);return json(200,{workers:rows.map(x=>({...x,used_today:x.usage_day===today?x.used_today:0})),languages:Object.entries(languages).filter(([id])=>id.startsWith('es-')).map(([id,[name]])=>({id,name}))});}catch{return json(503,{error:'Database unavailable.'});}}
 if(req.method!=='POST')return json(405,{error:'Method not allowed.'});
 let x;try{const raw=await req.text();if(raw.length>8192)throw Error();x=JSON.parse(raw);if(!x||typeof x!=='object')throw Error();}catch{return json(400,{error:'Invalid request.'});}
 const action=x.action;if(!['create','update','rotate','delete'].includes(action)|| (action!=='create'&&!uuid.test(x.id||'')))return json(400,{error:'Invalid action.'});
 let row,code;try{if(action==='create'||action==='update')row=values(x);if(action==='create'||action==='rotate'){code=makeCode();row={...row,code_hash:digest(code),code_suffix:code.slice(-6)};}}catch(e){return json(400,{error:e.message});}
 try{const path='reddo_workers'+(action==='create'?'?':`?id=eq.${x.id}&`)+`select=${fields}`;const result=await db(env,path,{method:action==='create'?'POST':action==='delete'?'DELETE':'PATCH',headers:{Prefer:'return=representation'},...(action==='delete'?{}:{body:JSON.stringify(row)})},fetchImpl);if(!result?.length)return json(404,{error:'Worker not found.'});return json(200,{worker:result[0],...(code?{code}:{})});}catch{return json(503,{error:'Could not save changes.'});}
}
