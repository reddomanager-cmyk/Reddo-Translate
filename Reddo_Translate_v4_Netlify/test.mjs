import {test} from 'node:test';import assert from 'node:assert/strict';
import {translate as rawTranslate,getConfig} from './lib/api.mjs';import {promptFor,languages} from './lib/dialects.mjs';
const env={WORKER_CODE:'RD-'+'A'.repeat(32),OLLAMA_API_KEY:'fake-key',SUPABASE_URL:'https://test.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test',ADMIN_KEY:'A'.repeat(64)};
const translate=(req,env,upstream)=>rawTranslate(req,env,(url,opts)=>url.includes('/rest/v1/')?Promise.resolve(Response.json([{status:'ok',worker_name:'Tester',dialect:'es-CO',remaining:null}])):upstream(url,opts));
const input={text:'Hey babe',from:'en',to:'es-CO',style:'local'};
const req=(data=input,code=env.WORKER_CODE)=>new Request('https://example.com/api/translate',{method:'POST',headers:{'Content-Type':'application/json','X-Worker-Code':code},body:JSON.stringify(data)});
const output=(...items)=>new Response(items.map(x=>JSON.stringify(x)).join('\n')+'\n');
test('country prompts and local examples',()=>{assert.match(promptFor('en','es-CO','local'),/Quiubo, mor/);assert.match(promptFor('en','es-CO-paisa','local'),/qué hacés/);assert.match(promptFor('en','es-AR','local'),/andás/);assert.match(promptFor('en','es-CL','local'),/estai/);assert.match(promptFor('en','es-MX','local'),/Neta/);assert.doesNotMatch(promptFor('en','es-CO','literal'),/Ejemplos orientativos/);assert.equal(Object.keys(languages).length,27);});
test('config without secrets and correct cloud defaults',async()=>{const c=await getConfig(env).json();assert.equal(c.ready,true);assert.equal(c.model,'gemma4:31b');assert.equal(c.provider,'ollama');assert.doesNotMatch(JSON.stringify(c),/fake-key|long-test/);});
test('auth and input validation before provider',async()=>{const nope=()=>assert.fail('unexpected provider call');assert.equal((await translate(req(),{},nope)).status,503);assert.equal((await translate(req(input,'bad'),env,nope)).status,401);assert.equal((await translate(req({...input,to:'auto'}),env,nope)).status,400);assert.equal((await translate(req({...input,text:'x'.repeat(8001)}),env,nope)).status,400);});
test('cloud API request and streaming response',async()=>{const res=await translate(req(),env,async(url,opts)=>{assert.equal(url,'https://ollama.com/api/chat');assert.equal(opts.headers.Authorization,'Bearer fake-key');const p=JSON.parse(opts.body);assert.equal(p.think,false);assert.equal(p.stream,true);assert.equal(p.messages[1].content,input.text);assert.match(p.messages[0].content,/Quiubo, mor/);return output({message:{thinking:'hidden'}},{message:{content:'Quiubo, '}},{message:{content:'mor'},done:true,done_reason:'stop'});});assert.equal(res.status,200);const s=await res.text();assert.match(s,/Quiubo/);assert.match(s,/mor/);assert.match(s,/event: done/);assert.doesNotMatch(s,/hidden/);});
test('handles split UTF-8 and final line without newline',async()=>{const b=new TextEncoder().encode(JSON.stringify({message:{content:'¿Qué más?'},done:true}));const stream=new ReadableStream({start(c){for(let i=0;i<b.length;i+=3)c.enqueue(b.slice(i,i+3));c.close();}});const r=await translate(req(),env,async()=>new Response(stream));const s=await r.text();assert.match(s,/¿Qué más\?/);assert.match(s,/event: done/);});
test('rate limit and truncation / incomplete stream',async()=>{assert.equal((await translate(req(),env,async()=>new Response('rate',{status:429}))).status,429);for(const chunks of [[{message:{content:'partial'},done:true,done_reason:'length'}],[{message:{content:'partial'}}],[{message:{content:''},done:true}]]){const r=await translate(req(),env,async()=>output(...chunks));const s=await r.text();assert.match(s,/event: error/);assert.doesNotMatch(s,/event: done/);}});
test('local Ollama configuration and optional private server',async()=>{const local={...env,OLLAMA_API_KEY:'',OLLAMA_BASE_URL:'http://127.0.0.1:11434'};assert.equal((await getConfig(local).json()).ready,true);assert.equal((await getConfig({...local,OLLAMA_BASE_URL:'https://gpu.example.com'}).json()).ready,false);const r=await translate(req(),local,async(url,opts)=>{assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(opts.headers.Authorization,undefined);assert.equal(JSON.parse(opts.body).keep_alive,'30m');return output({message:{content:'Quiubo, mor'},done:true});});assert.match(await r.text(),/event: done/);});

import {admin,workerLogin,digest} from './lib/access.mjs';
const adminReq=(body,key=env.ADMIN_KEY)=>new Request('https://example.com/api/admin',{method:body?'POST':'GET',headers:{'X-Admin-Key':key},...(body?{body:JSON.stringify(body)}:{})});
const worker={id:'a0000000-0000-4000-8000-000000000000',name:'Ana',dialect:'es-CO',active:true,daily_limit:100,expires_at:null};
test('admin authentication and validation',async()=>{const no=()=>assert.fail('unexpected database call');assert.equal((await admin(adminReq(null,'bad'),env,no)).status,401);assert.equal((await admin(adminReq({...worker,action:'create',daily_limit:0}),env,no)).status,400);assert.equal((await admin(adminReq({action:'delete',id:'invalid'}),env,no)).status,400);});
test('admin creates high entropy code and stores hash only',async()=>{let payload;const r=await admin(adminReq({...worker,action:'create'}),env,async(url,opt)=>{assert.match(url,/reddo_workers\?select=/);assert.equal(opt.headers.apikey,env.SUPABASE_SECRET_KEY);assert.equal(opt.headers.Authorization,undefined);payload=JSON.parse(opt.body);assert.equal(opt.method,'POST');return Response.json([worker]);});const data=await r.json();assert.match(data.code,/^RD-[A-F0-9]{32}$/);assert.equal(payload.code_hash,digest(data.code));assert.doesNotMatch(JSON.stringify(payload),new RegExp(data.code));assert.equal(payload.code_suffix,data.code.slice(-6));});
test('admin rotates, updates and deletes',async()=>{for(const action of ['rotate','update','delete']){const r=await admin(adminReq({...worker,action}),env,async(url,opt)=>{assert.match(url,new RegExp(worker.id));assert.equal(opt.method,action==='delete'?'DELETE':'PATCH');if(action==='rotate')assert.ok(JSON.parse(opt.body).code_hash);if(action==='update')assert.equal(JSON.parse(opt.body).code_hash,undefined);return Response.json([worker]);});assert.equal(r.status,200);assert.equal(!!(await r.json()).code,action==='rotate');}});
test('admin list resets display day and never selects hashes',async()=>{const r=await admin(adminReq(null),env,async(url)=>{assert.doesNotMatch(url,/code_hash/);return Response.json([{...worker,usage_day:'2020-01-01',used_today:4}]);});assert.equal((await r.json()).workers[0].used_today,0);});
test('worker login validates code without consuming quota',async()=>{const r=await workerLogin(req(),env,async(url,opt)=>{assert.match(url,/rpc\/reddo_access/);assert.deepEqual(JSON.parse(opt.body),{p_hash:digest(env.WORKER_CODE),p_consume:false});return Response.json([{status:'ok',worker_name:'Ana',dialect:'es-CO',remaining:3}]);});assert.deepEqual(await r.json(),{name:'Ana',dialect:'es-CO',remaining:3});});
test('revoked and limited worker cannot reach Ollama; database fail closed',async()=>{for(const [status,expected] of [['denied',401],['limit',429],['offline',503]]){let calls=0;const r=await rawTranslate(req(),env,async(url,opt)=>{calls++;assert.match(url,/rpc\/reddo_access/);assert.equal(JSON.parse(opt.body).p_consume,true);return status==='offline'?new Response(null,{status:500}):Response.json([{status}]);});assert.equal(r.status,expected);assert.equal(calls,1);}});

import {profiles,profileValues} from './lib/profiles.mjs';
import {analyze} from './lib/api.mjs';
const pid='b0000000-0000-4000-8000-000000000000';
const ru={id:pid,name:'Ru',dialect:'es-CO-paisa',style:'local',glossary:'Hey babe = quibo mor',notes:'Uses vos and short messages'};
const authRow={status:'ok',worker_name:'Ana',dialect:'es-CO',remaining:null,worker_id:worker.id};
const profileReq=(body,code=env.WORKER_CODE)=>new Request('https://example.com/api/profiles',{method:body?'POST':'GET',headers:{'X-Worker-Code':code},...(body?{body:JSON.stringify(body)}:{})});
test('profiles require valid active code and proper fields',async()=>{assert.equal((await profiles(profileReq(null,'bad'),env,()=>assert.fail())).status,401);assert.throws(()=>profileValues({...ru,dialect:'auto'}));assert.throws(()=>profileValues({...ru,notes:'x'.repeat(1201)}));assert.equal((await profiles(profileReq({action:'create',name:''}),env,async()=>Response.json([authRow]))).status,400);});
test('profile list and mutation always use authenticated worker id',async()=>{for(const body of [null,{action:'update',...ru},{action:'delete',id:pid}]){const r=await profiles(profileReq(body),env,async(url,opts)=>{if(url.includes('/rpc/'))return Response.json([authRow]);if(url.includes('reddo_company_profiles')){assert.equal(body,null);return Response.json([]);}assert.match(url,new RegExp('worker_id=eq.'+worker.id));if(body)assert.match(url,new RegExp('id=eq.'+pid));if(body?.action==='update')assert.equal(JSON.parse(opts.body).worker_id,undefined);return Response.json([ru]);});assert.equal(r.status,200);}});
test('profile create ignores injected worker id and validates ownership',async()=>{const r=await profiles(profileReq({action:'create',...ru,worker_id:pid}),env,async(url,opts)=>{if(url.includes('/rpc/'))return Response.json([authRow]);if(url.includes('&select=id&'))return Response.json([]);assert.equal(JSON.parse(opts.body).worker_id,worker.id);assert.equal(JSON.parse(opts.body).id,undefined);return Response.json([ru]);});assert.equal(r.status,200);});
test('foreign profile cannot be updated or translated',async()=>{const dbStub=async(url)=>{if(url.includes('/rpc/'))return Response.json([authRow]);assert.match(url,new RegExp('worker_id=eq.'+worker.id));assert.match(url,/reddo_profiles/);return Response.json([]);};assert.equal((await profiles(profileReq({action:'update',...ru}),env,dbStub)).status,404);assert.equal((await rawTranslate(req({...input,profileId:pid}),env,dbStub)).status,404);});
test('profile controls translation dialect and register server-side',async()=>{const r=await rawTranslate(req({...input,to:'es-MX',style:'literal',profileId:pid}),env,async(url,opts)=>{if(url.includes('/rpc/'))return Response.json([authRow]);if(url.includes('reddo_profiles')){assert.match(url,new RegExp('worker_id=eq.'+worker.id));return Response.json([ru]);}const b=JSON.parse(opts.body);assert.match(b.messages[0].content,/Spanish \(Colombia – Medellin\)/);assert.match(b.messages[0].content,/quibo mor/);assert.match(b.messages[0].content,/Uses vos/);assert.equal(b.messages[1].content,input.text);return output({message:{content:'quibo mor'},done:true});});assert.match(await r.text(),/event: done/);});
test('sample analysis is authenticated, counted and returns reviewable suggestions without writing samples',async()=>{let n=0;const sample='Quiubo mor, cómo vas pues, qué hacés hoy, hágale.';const r=await analyze(req({sample}),env,async(url,opts)=>{n++;if(url.includes('/rpc/')){assert.equal(JSON.parse(opts.body).p_consume,true);return Response.json([authRow]);}assert.equal(url,'https://ollama.com/api/chat');const b=JSON.parse(opts.body);assert.equal(b.messages[1].content,sample);assert.equal(b.format,'json');return Response.json({message:{content:JSON.stringify({dialect:ru.dialect,glossary:ru.glossary,notes:ru.notes,confidence:'medium'})}});});assert.equal(n,2);assert.equal(r.status,200);assert.deepEqual(await r.json(),{dialect:ru.dialect,glossary:ru.glossary,notes:ru.notes,confidence:'medium'});});
test('sample analysis rejects short input and revoked worker before inference',async()=>{assert.equal((await analyze(req({sample:'hi'}),env,()=>assert.fail())).status,400);assert.equal((await analyze(req({sample:'x'.repeat(40)}),env,async(url)=>{assert.match(url,/rpc/);return Response.json([{status:'denied'}]);})).status,401);});

import {prepare} from './lib/prepare.mjs';
const prepareReq=x=>new Request('https://example.com/api/prepare',{method:'POST',headers:{'X-Worker-Code':env.WORKER_CODE},body:JSON.stringify(x)});
test('browser prepare never accepts source text or sample',async()=>{for(const x of [{kind:'translate',from:'en',to:'es-CO',style:'local',text:'private'},{kind:'analyze',sample:'private'}])assert.equal((await prepare(prepareReq(x),env,()=>assert.fail())).status,400);});
test('browser prepare checks worker and quota every time',async()=>{for(const [status,expected] of [['denied',401],['limit',429],['ok',200]]){const r=await prepare(prepareReq({kind:'translate',from:'en',to:'es-CO-paisa',style:'local'}),env,async(url,o)=>{assert.match(url,/rpc\/reddo_access/);assert.equal(JSON.parse(o.body).p_consume,true);return Response.json([{...authRow,status}]);});assert.equal(r.status,expected);if(expected===200){const data=await r.json();assert.equal(data.model,'gemma3:4b');assert.match(data.system,/quiubo/i);}}});
test('browser prepare enforces profile ownership',async()=>{const r=await prepare(prepareReq({kind:'translate',from:'en',to:'es-AR',style:'natural',profileId:pid}),env,async(url,o)=>{if(url.includes('/rpc/'))return Response.json([authRow]);assert.match(url,new RegExp('worker_id=eq.'+worker.id));return Response.json([ru]);});const data=await r.json();assert.equal(r.status,200);assert.match(data.system,/quibo mor/);});
test('browser prepare authorizes analysis without sample',async()=>{const r=await prepare(prepareReq({kind:'analyze'}),env,async()=>Response.json([authRow]));assert.equal(r.status,200);assert.match((await r.json()).system,/actual nationality/);});

import {companyAdmin,companyValues,companyList} from './lib/company.mjs';
const company={...ru,id:'c0000000-0000-4000-8000-000000000000',dialect:'es-MX',gender:'feminine',avoid:'che',scope:'global',worker_ids:[]};
const outsider='d0000000-0000-4000-8000-000000000000';
test('company profile admin endpoints require administrator key',async()=>{for(const b of [null,{...company,action:'create'},{id:company.id,action:'delete'}])assert.equal((await companyAdmin(adminReq(b,'bad'),env,()=>assert.fail())).status,401);});
test('company profile field validation and assignment requirements',()=>{assert.throws(()=>companyValues({...company,scope:'assigned'}));assert.throws(()=>companyValues({...company,worker_ids:['bad']}));assert.throws(()=>companyValues({...company,gender:'invalid'}));assert.throws(()=>companyValues({...company,avoid:'x'.repeat(601)}));assert.deepEqual(companyValues({...company,worker_ids:[worker.id,worker.id]}).worker_ids,[worker.id]);});
test('admin creates global profile and validates assigned workers',async()=>{const b={...company,action:'create',scope:'assigned',worker_ids:[worker.id]};const mock=async(url,opt)=>{if(url.includes('reddo_workers'))return Response.json([{id:worker.id}]);if(opt.method==='POST'){assert.equal(JSON.parse(opt.body).scope,'assigned');assert.deepEqual(JSON.parse(opt.body).worker_ids,[worker.id]);return Response.json([company]);}return Response.json([]);};assert.equal((await companyAdmin(adminReq(b),env,mock)).status,200);assert.equal((await companyAdmin(adminReq({...b,worker_ids:[outsider]}),env,mock)).status,400);});
test('admin reads, edits, disables and deletes company profiles',async()=>{for(const action of ['list','update','disable','delete']){const b=action==='list'?null:action==='delete'?{id:company.id,action}:{...company,action:'update',scope:action==='disable'?'disabled':'global'};const r=await companyAdmin(adminReq(b),env,async(url,opt)=>{assert.match(url,/reddo_company_profiles/);if(action!=='list')assert.match(url,new RegExp(company.id));if(action==='disable')assert.equal(JSON.parse(opt.body).scope,'disabled');return Response.json([company]);});assert.equal(r.status,200);}});
test('worker sees global and own assignments only, never worker IDs',async()=>{const rows=[company,{...company,id:pid,scope:'assigned',worker_ids:[worker.id]},{...company,id:outsider,scope:'assigned',worker_ids:[outsider]},{...company,scope:'disabled'}];const list=await companyList(worker.id,env,async(url)=>{assert.match(decodeURIComponent(url),/scope.eq.global,and\(scope.eq.assigned,worker_ids.cs/);return Response.json(rows);});assert.equal(list.length,2);assert.ok(list.every(p=>p.company&&!Object.hasOwn(p,'worker_ids')));assert.ok(list.every(p=>p.id.startsWith('company:')));});
test('worker profile list merges global and personal without exposing assignments',async()=>{const r=await profiles(profileReq(null),env,async(url)=>url.includes('/rpc/')?Response.json([authRow]):url.includes('reddo_company_profiles')?Response.json([company]):Response.json([ru]));const data=await r.json();assert.equal(data.profiles.length,2);assert.equal(data.profiles[0].id,'company:'+company.id);assert.equal(data.profiles[1].id,pid);});
test('worker cannot edit or delete company profile through personal API',async()=>{for(const action of ['update','delete']){const r=await profiles(profileReq({...company,id:'company:'+company.id,action}),env,async(url)=>{assert.match(url,/rpc/);return Response.json([authRow]);});assert.equal(r.status,400);}});
test('prepare applies current shared profile and rejects disabled or foreign assignments',async()=>{for(const [p,expected] of [[company,200],[{...company,scope:'assigned',worker_ids:[worker.id]},200],[{...company,scope:'assigned',worker_ids:[outsider]},404],[{...company,scope:'disabled'},404]]){const r=await prepare(prepareReq({kind:'translate',from:'en',to:'es-AR',style:'literal',profileId:'company:'+company.id}),env,async(url)=>url.includes('/rpc/')?Response.json([authRow]):Response.json([p]));assert.equal(r.status,expected);if(expected===200){const d=await r.json();assert.match(d.system,/Spanish \(Mexico\)/);assert.match(d.system,/feminine/);assert.match(d.system,/avoid_expressions/);}}});
test('suspended worker cannot list or use global profiles',async()=>{const mock=async(url)=>{assert.match(url,/rpc/);return Response.json([{status:'denied'}]);};assert.equal((await profiles(profileReq(null),env,mock)).status,401);assert.equal((await prepare(prepareReq({kind:'translate',from:'en',to:'es-MX',style:'local',profileId:'company:'+company.id}),env,mock)).status,401);});

test('expressive spelling instructions are included for every translation direction and register',async()=>{
 for(const [from,to] of [['en','es-CL'],['en','es-MX'],['es-AR','en'],['es-CL','es-AR']])for(const style of ['local','natural','literal']){
  const r=await prepare(prepareReq({kind:'translate',from,to,style}),env,async()=>Response.json([authRow]));
  assert.equal(r.status,200);const {system}=await r.json();
  assert.match(system,/Preserve expressive spelling/);assert.match(system,/Never add nicknames absent from the source/);assert.match(system,/repeated punctuation/);
 }
});
test('expressive fidelity follows personal and shared profile instructions',async()=>{
 for(const [profileId,p] of [[pid,ru],['company:'+company.id,company]]){
  const r=await prepare(prepareReq({kind:'translate',from:'en',to:'es-AR',style:'local',profileId}),env,async(url)=>url.includes('/rpc/')?Response.json([authRow]):Response.json([p]));
  assert.equal(r.status,200);const {system}=await r.json();assert.ok(system.indexOf('Personal translation preferences')<system.indexOf('Preserve expressive spelling'));assert.match(system,/Never add nicknames absent from the source/);
 }
});

import {localChatHints,preserveChatStyle} from './public/chat-style.mjs';
test('chat spelling preserves the emphasis of recognizable translated greetings',()=>{
 assert.equal(preserveChatStyle('heyyyy how are ya?', 'Hola, ¿cómo estai?', 'en','es-CL').text,'holaaaa, ¿cómo estai?');
 assert.equal(preserveChatStyle('HEYYYY!', 'Hola!', 'en','es-MX').text,'HOLAAAA!');
 assert.equal(preserveChatStyle('holaaaa', 'Hey', 'es-AR','en').text,'heyyyy');
 assert.equal(preserveChatStyle('nooooo', 'No', 'en','es-AR').text,'nooooo');
 assert.equal(preserveChatStyle('heyyyy','holaaaa','en','es-AR').text,'holaaaa');
});
test('nicknames and shorthand retain intentional spelling without replacing unrelated words',()=>{
 assert.equal(preserveChatStyle('babeeee','Amor','en','es-MX').text,'bebeeee');
 assert.equal(preserveChatStyle('bby, how are you?','Bebé, ¿cómo estás?','en','es-MX').text,'bby, ¿cómo estás?');
 assert.equal(preserveChatStyle('BBY!','bby!','en','es-AR').text,'BBY!');
 assert.equal(preserveChatStyle('bby and babe','bebé y amor','en','es-MX').text,'bebé y amor');
 assert.match(preserveChatStyle('bby and babe','bebé y amor','en','es-MX').notices.join(' '),/bby/);
 assert.equal(preserveChatStyle('babe','amor','en','es-MX').text,'amor');
});
test('ordinary text, protected URLs and ambiguous counterparts are not blindly rewritten',()=>{
 for(const [src,dst] of [['hey','Hola'],['heyyyy hello','hola hola'],['https://example.com/heyyyy','https://example.com/heyyyy'],['@heyyyy','@heyyyy'],['I have a tight ass','Tengo un trasero firme']])assert.equal(preserveChatStyle(src,dst,'en','es-MX').text,dst);
 assert.match(preserveChatStyle('heyyyy how are ya?','Hola, amor, ¿cómo estai?','en','es-CL').notices.join(' '),/greeting/);
 assert.match(preserveChatStyle('tight ass','apretado asco','en','es-MX').notices.join(' '),/idiomatic/);
 assert.match(preserveChatStyle('in 10 minutes','en 20 minutos','en','es-AR').notices.join(' '),/numbers/);
});
test('local context hints cover slang, abbreviation, repeated punctuation and ambiguity',()=>{
 const h=localChatHints('heyyyy bby, tight ass??? idk brb', 'en','es-CL');
 for(const v of [/heyyyy -> holaaaa/,/exact shorthand bby/,/firm buttocks/,/tacaño/,/idk=I do not know/,/repeated punctuation/])assert.match(h,v);
 assert.doesNotMatch(localChatHints('https://example.com/bby','en','es-MX'),/exact shorthand/);
});
test('prepare includes resolved profile target and expressive fidelity without transmitting source',async()=>{
 const r=await prepare(prepareReq({kind:'translate',from:'en',to:'es-AR',style:'natural',profileId:'company:'+company.id}),env,async(url)=>url.includes('/rpc/')?Response.json([authRow]):Response.json([company]));
 const d=await r.json();assert.equal(d.to,'es-MX');assert.match(d.system,/keep bby exactly/);assert.match(d.system,/Preserve expressive spelling/);
});
test('informal contractions and reverse translation get context-sensitive reminders',()=>{
 assert.match(localChatHints('what u up to? gonna call ya','en','es-CL'),/gonna=going to/);
 assert.match(localChatHints('tqm, ntp jajaja','es-MX','en'),/Spanish chat shorthand/);
 assert.doesNotMatch(localChatHints('tight ass','en','en-GB'),/trasero firme/);
});

import {fastChat,performanceLabel} from './public/chat-style.mjs';
test('dynamic hints include actual abbreviations and exclude unrelated ones',()=>{
 const h=localChatHints('nooooo hahaha wdym??','en','es-AR');assert.match(h,/wdym=what do you mean/);assert.doesNotMatch(h,/idk=|brb=/);assert.match(h,/repeated punctuation/);
 assert.match(localChatHints('istg hmu wtv smh','en','es-MX'),/istg=I swear to God/);
 assert.doesNotMatch(localChatHints('https://example.com/wdym','en','es-MX'),/wdym=/);
 assert.match(preserveChatStyle('nooooo wdym??','nooooo wdym??','en','es-AR').notices.join(' '),/wdym/);
});
test('quick match only handles standalone known chat without a profile',()=>{
 assert.equal(fastChat('wdym??','en','es-AR','local',false),'qué querés decir??');
 assert.equal(fastChat('wdym?','en','es-CL','local',false),'qué querís decir?');
 assert.equal(fastChat('BBY!','en','es-AR','local',false),'BBY!');
 for(const s of ['bby wyd rn?','nooooo wdym??','what does wdym mean?','https://example.com/wdym','wdym'])assert.equal(fastChat(s,'en','es-AR','local',false),null);
 assert.equal(fastChat('wdym?','en','es-AR','local',true),null);
 assert.equal(fastChat('wdym?','auto','es-AR','local',false),null);
 assert.equal(fastChat('wdym?','en','es-AR','literal',false),null);
});
test('timings distinguish network authorization from inference and report absent metrics',()=>{
 assert.match(performanceLabel(250,{load_duration:20000000,prompt_eval_duration:800000000,eval_duration:650000000,prompt_eval_count:28,eval_count:8},1100),/Authorization: 0.25 s.*Prompt: 0.80 s.*Generation: 0.65 s.*Prompt tokens: 28/);
 assert.match(performanceLabel(100,{},null,true),/Instant dictionary/);
 assert.match(performanceLabel(100),/First output: n\/a/);
});
test('compact prepare preserves profile authorization, selected register and compact base',async()=>{
 const r=await prepare(prepareReq({kind:'translate',from:'en',to:'es-AR',style:'local'}),env,async()=>Response.json([authRow]));const d=await r.json();assert.equal(d.style,'local');assert.ok(d.system.length<900);assert.match(d.system,/Preserve every clause/);assert.match(d.system,/tenés/);
});

import {normalizeChatInput,finishChatInput} from './public/chat-style.mjs';
test('stable local chat input protects an explicit leading bby and greeting',()=>{
 const p=normalizeChatInput('heyyyy bby did you sleep well?','en','es-MX','local');
 assert.equal(p.text,'did you sleep well?');assert.equal(p.prefix,'holaaaa bby ');assert.equal(p.stable,true);
 assert.equal(finishChatInput('heyyyy bby did you sleep well?','¿Dormiste bien?',p,'en','es-MX').text,'holaaaa bby ¿dormiste bien?');
});
test('stable input expands combined shorthand and preserves bby',()=>{
 const p=normalizeChatInput('bby wyd rn? i miss you','en','es-AR','local');
 assert.equal(p.text,'what are you doing right now? i miss you');assert.equal(p.prefix,'bby ');
 assert.equal(finishChatInput('bby wyd rn? i miss you','¿Qué hacés ahora mismo? Te extraño.',p,'en','es-AR').text,'bby ¿qué hacés ahora mismo? te extraño');
});
test('stable input expands idk without changing date or rest of source',()=>{
 const p=normalizeChatInput('idk what to do today, any ideas?','en','es-MX','local');assert.equal(p.text,'I do not know what to do today, any ideas?');
});
test('stretched omg interjection is preserved for recognized conversational opening',()=>{
 const p=normalizeChatInput('omggg no way!! are u serious?','en','es-MX','local');assert.equal(p.prefix,'omggg ');assert.equal(p.text,'no way!! are you serious?');
 assert.equal(finishChatInput('omggg no way!! are u serious?','No manches!! ¿Neta?',p,'en','es-MX').text,'omggg no manches!! ¿neta?');
});
test('normalization avoids quoted terms, links, technical context and other registers',()=>{
 for(const source of ['what does wdym mean?','https://example.com/wyd','"idk"','idk what a registered nurse does','bby is a username','the word idk','@idk wyd?'])assert.equal(normalizeChatInput(source,'en','es-MX','local').text,source);
 assert.equal(normalizeChatInput('idk','en','es-MX','literal').text,'idk');assert.equal(normalizeChatInput('idk','auto','es-MX','local').stable,false);
});
test('new prompts remain stable for identical profile and settings',async()=>{
 const settings={kind:'translate',from:'en',to:'es-MX',style:'local',profileId:'company:'+company.id};
 const mock=async(url)=>url.includes('/rpc/')?Response.json([authRow]):Response.json([company]);
 const a=await (await prepare(prepareReq(settings),env,mock)).json(),b=await (await prepare(prepareReq(settings),env,mock)).json();assert.equal(a.system,b.system);assert.match(a.system,/No extra greetings, fillers or intensifiers/);
});

import {compactProfileGlossary,buildCompactSystem} from './public/chat-style.mjs';
const mexGlossary='Hey babe = Qué onda amor\nBabe = bebé\nAre you serious? = ¿Es neta?\nNo way = no manches\nI miss you so much = te extraño un buen\nWait a second = espérame tantito';
test('smart glossary matches complete source phrases after safe normalization',()=>{
 const src='omggg no way!! are u serious?',p=normalizeChatInput(src,'en','es-MX','local');
 assert.equal(compactProfileGlossary(mexGlossary,src,p.text),'Are you serious? = ¿Es neta?\nNo way = no manches');
 assert.equal(compactProfileGlossary(mexGlossary,'bby wyd rn? i miss you','what are you doing right now? i miss you'),'');
 assert.equal(compactProfileGlossary(mexGlossary,'babeeee i was thinking about u','i was thinking about u'),'Babe = bebé');
 assert.equal(compactProfileGlossary('Always prefer tú.\nBabe = bebé','hi','hi'),'Always prefer tú.\nBabe = bebé');
});
test('compact prompt preserves full notes, gender and avoid preferences; excludes irrelevant glossary',async()=>{
 const profile={...company,glossary:mexGlossary,notes:'Use natural Mexican tuteo. Preserve emotional intensity.',avoid:'che, parce'};
 const r=await prepare(prepareReq({kind:'translate',from:'en',to:'es-AR',style:'natural',profileId:'company:'+company.id}),env,async url=>url.includes('/rpc/')?Response.json([authRow]):Response.json([profile]));
 const d=await r.json(),src='omggg no way!! are u serious?',p=normalizeChatInput(src,'en',d.to,d.style);
 const sys=buildCompactSystem(d,src,p,'en',d.to);
 assert.equal(d.to,'es-MX');assert.equal(d.profilePrefs.gender,'feminine');assert.match(sys,/feminine/);assert.match(sys,/che, parce/);assert.match(sys,/Preserve emotional intensity/);assert.match(sys,/no manches/);assert.match(sys,/Es neta/);assert.doesNotMatch(sys,/espérame tantito|Qué onda amor|te extraño un buen/);assert.ok(sys.length<d.system.length);assert.match(d.system,/espérame tantito/);
});
test('compact client falls back for older deployments, other registers and quoted text',()=>{
 const d={system:'legacy profile',compactSystem:'compact',profilePrefs:{glossary:mexGlossary}};
 for(const [src,from,to,style] of [['idk','en','es-MX','literal'],['"bby"','en','es-MX','local'],['hola','es-MX','en','local']]){
  const p=normalizeChatInput(src,from,to,style);assert.ok(buildCompactSystem(d,src,p,from,to).startsWith('legacy profile'));
 }
 assert.equal(buildCompactSystem({system:'legacy'},'hi',normalizeChatInput('hi','en','es-MX','local'),'en','es-MX'),'legacy');
});
test('stretched explicit babe vocative survives independently of the model',()=>{
 const src='babeeee i was thinking about u all dayyyy',p=normalizeChatInput(src,'en','es-MX','local');
 assert.equal(p.prefix,'bebeeee ');assert.equal(p.text,'i was thinking about you all day');
 const r=finishChatInput(src,'Estaba pensando en ti todo el díaaaa.',p,'en','es-MX');assert.equal(r.text,'bebeeee estaba pensando en ti todo el díaaaa');assert.equal(r.notices.length,0);
 for(const src of ['baby is sleeping','"babeeee" i said','babeeee is a word'])assert.equal(normalizeChatInput(src,'en','es-MX','local').prefix,'');
});
test('punctuation diagnostics flag invented and changed emphasis without deleting legitimate signs',()=>{
 const src='i was thinking about you',p=normalizeChatInput(src,'en','es-MX','local');assert.match(finishChatInput(src,'¿estaba pensando en ti?',p,'en','es-MX').notices.join(' '),/question added/);
 const q='no way!! are u serious?',pq=normalizeChatInput(q,'en','es-MX','local');assert.match(finishChatInput(q,'¿no manches?! ¿es neta?',pq,'en','es-MX').notices.join(' '),/repeated exclamation/);
 const ok='did you sleep well?',po=normalizeChatInput(ok,'en','es-MX','local');assert.equal(finishChatInput(ok,'¿Dormiste bien?',po,'en','es-MX').notices.length,0);
});

test('V6.9 repairs the observed meaning error and restores emphasis on translated day',()=>{
 const src='babeeee i was thinking about u all dayyyy';
 const p=normalizeChatInput(src,'en','es-MX','local');
 assert.equal(p.text,'i was thinking about you all day');
 const r=finishChatInput(src,'te extraño todo el díayyy',p,'en','es-MX');
 assert.equal(r.text,'bebeeee estaba pensando en ti todo el díaaaa');assert.deepEqual(r.notices,[]);
});
test('V6.9 repairs only a recognized standalone thinking clause across dialects',()=>{
 for(const [src,dialect,out,want] of [
  ['I was thinking about you all day','es-AR','Te extrañaba todo el día','Estaba pensando en vos todo el día'],
  ['i am thinking of you right now','es-MX','te extraño','estoy pensando en ti ahorita'],
  ['i have been thinking about you since yesterday','es-CL','te extraño desde ayer','te extraño desde ayer'],
  ['i was thinking about you and i miss you','es-AR','pensaba en vos y te extraño','pensaba en vos y te extraño']]){
  const p=normalizeChatInput(src,'en',dialect,'local');assert.equal(finishChatInput(src,out,p,'en',dialect).text,want);
 }
});
test('V6.9 leaves complex semantic substitutions visible for review rather than guessing',()=>{
 const src='i was thinking about you since yesterday',p=normalizeChatInput(src,'en','es-MX','local');
 const r=finishChatInput(src,'te extraño desde ayer',p,'en','es-MX');assert.equal(r.text,'te extraño desde ayer');assert.match(r.notices.join(' '),/Check meaning/);
 const miss='i miss you',pm=normalizeChatInput(miss,'en','es-MX','local');assert.match(finishChatInput(miss,'pienso en ti',pm,'en','es-MX').notices.join(' '),/Check meaning/);
});
test('V6.9 keeps correct meaning and restores day/night emphasis without foreign suffixes',()=>{
 for(const [src,out,want] of [['all dayyyy','todo el día','todo el díaaaa'],['all dayyyy','todo el díayyy','todo el díaaaa'],['all nightttt','toda la noche','toda la nocheeee'],['dayyyy day','día día','día día'],['visit https://test.invalid/dayyyy','visita https://test.invalid/dayyyy','visita https://test.invalid/dayyyy']])assert.equal(preserveChatStyle(src,out,'en','es-MX').text,want);
});
test('V6.9 restores repeated punctuation only when terminal sign runs align',()=>{
 const src='omggg no way!! are u serious?',p=normalizeChatInput(src,'en','es-MX','local');
 const r=finishChatInput(src,'¡No manches! ¿es neta?',p,'en','es-MX');assert.equal(r.text,'omggg ¡no manches!! ¿es neta?');assert.deepEqual(r.notices,[]);
 const q='really?? why???',pq=normalizeChatInput(q,'en','es-AR','local');assert.equal(finishChatInput(q,'¿en serio? ¿por qué?',pq,'en','es-AR').text,'¿en serio?? ¿por qué???');
 assert.match(finishChatInput(src,'¿no manches?! ¿es neta?',p,'en','es-MX').notices.join(' '),/repeated exclamation/);
});
test('V6.9 semantic repair is not applied to literal or quoted content',()=>{
 for(const [src,style] of [['i was thinking about you','literal'],['"i was thinking about you"','local']]){
  const p=normalizeChatInput(src,'en','es-MX',style);assert.equal(finishChatInput(src,'te extraño',p,'en','es-MX').text,'te extraño');
 }
});
test('V6.9 compact prompt explicitly separates thinking from missing and profile examples',()=>{
 const src='i was thinking about u all dayyyy',p=normalizeChatInput(src,'en','es-MX','local');
 const s=buildCompactSystem({system:'legacy',compactSystem:'Translate only.',profilePrefs:{notes:'Use Mexican chat',glossary:'I miss you = te extraño'}},src,p,'en','es-MX');
 assert.match(s,/pensar en, not extrañar/);assert.match(s,/examples are not text to insert/);assert.doesNotMatch(s,/I miss you =/);
});

import {protectEmoji,semanticReview,needsQualityRetry,acceptQualityRetry} from './public/chat-style.mjs';
test('V7 preserves exact trailing emoji graphemes, skin tones, flags, hearts and order',()=>{
 for(const suffix of ['🥹❤️','👍🏽 🇲🇽','👩‍👩‍👧‍👦 ❤️','1️⃣ 2️⃣','🥹🥹']){
  const src='thank you '+suffix;assert.deepEqual(protectEmoji(src,'gracias'),{text:'gracias '+suffix,notices:[]});
  assert.deepEqual(protectEmoji(src,'gracias '+suffix),{text:'gracias '+suffix,notices:[]});
 }
 assert.equal(protectEmoji('thanks 🥹❤️','gracias 🥹').text,'gracias 🥹❤️');
});
test('V7 reviews ambiguous inline, added or reordered emojis rather than guessing',()=>{
 for(const [a,b] of [['yes 🥹 but no','sí pero no'],['thanks','gracias ❤️'],['thanks ❤️🥹','gracias 🥹❤️'],['yes 🥹 then ❤️','sí 🥹 después']]){
  const r=protectEmoji(a,b);assert.equal(r.text,b);assert.match(r.notices.join(),/emoji/);
 }
});
test('V7 keeps stretched reactions and restores missing trailing emojis in chat',()=>{
 const src="awwww that's so sweet of you 🥹❤️",p=normalizeChatInput(src,'en','es-MX','local');
 assert.equal(p.prefix,'awwww ');assert.equal(p.text,"that's so sweet of you 🥹❤️");
 const r=finishChatInput(src,'Qué lindo de tu parte',p,'en','es-MX');assert.equal(r.text,'awwww qué lindo de tu parte 🥹❤️');assert.deepEqual(r.notices,[]);
});
test('V7 protects negative reaction and vocative, flags lost you emphasis instead of guessing',()=>{
 const src="nooooo bby i didn't forget about youuu",p=normalizeChatInput(src,'en','es-MX','local');assert.equal(p.prefix,'nooooo bby ');
 const r=finishChatInput(src,'No me olvidé de ti',p,'en','es-MX');assert.equal(r.text,'nooooo bby no me olvidé de tiii');assert.deepEqual(r.notices,[]);
 const q=finishChatInput(src,'no te olvidé',p,'en','es-MX');assert.match(q.notices.join(),/emphasis on you/);
});
test('V7 restores subject only in a matched unambiguous opening miss clause',()=>{
 for(const [src,to,wrong,correct] of [
  ["i missed you yesterday but i'm busy today",'es-MX','me extrañaste ayer, pero estoy ocupada hoy','te extrañé ayer, pero estoy ocupada hoy'],
  ['I missed you last night','es-AR','Me extrañaste anoche','Te extrañé anoche'],
  ['you missed me today','es-CL','te extrañé hoy','me extrañaste hoy'],
  ['i missed you yesterday and i need you','es-VE','me extrañaste ayer y te necesito','te extrañé ayer y te necesito']]){
  const r=finishChatInput(src,wrong,normalizeChatInput(src,'en',to,'local'),'en',to);assert.equal(r.text,correct);assert.deepEqual(r.notices,[]);
 }
});
test('V7 detects other subject swaps in both directions without blind edits',()=>{
 for(const [a,b,from,to] of [['I love you','Me amas','en','es-MX'],['you called me','te llamé','en','es-AR'],['te dije ayer','you told me yesterday','es-CL','en'],['I need you','me necesitas','en','es-VE'],['me extrañaste','I missed you','es-MX','en']])assert.match(semanticReview(a,b,from,to).join(),/reversed subject/);
 assert.equal(semanticReview('I love you and you love me','te amo y me amas','en','es-MX').length,0);
});
test('V7 flags potential changes in negation, dates, counts, and miss tense',()=>{
 for(const [a,b,pattern] of [['I never said that','dije eso',/negation/],['I called you yesterday','te llamé hoy',/time reference/],['2 and 2','2',/number counts/],['I missed you','te extraño',/past-to-present/],['I miss you','te extrañé',/present-to-past/]])assert.match(semanticReview(a,b,'en','es-MX').join(),pattern);
 assert.deepEqual(semanticReview("I didn't call you yesterday",'no te llamé ayer','en','es-AR'),[]);
});
test('V7 retry runs for serious warnings and cannot accept unresolved or newly flagged results',()=>{
 const a={text:'me amas',notices:['Check meaning: possible reversed subject/object (love).']};
 assert.equal(needsQualityRetry(a.notices),true);assert.equal(needsQualityRetry(['Check punctuation: exclamation added.']),false);
 assert.equal(acceptQualityRetry(a,{text:'te amo',notices:[]}),true);
 assert.equal(acceptQualityRetry(a,{text:'me amas',notices:a.notices}),false);
 assert.equal(acceptQualityRetry(a,{text:'te amo!',notices:['Check punctuation: exclamation added.']}),false);
 assert.equal(acceptQualityRetry(a,{text:'',notices:[]}),false);
});
test('V7 does not automatically rewrite uncertain time or connector, quotations, or literal text',()=>{
 for(const [src,out,style] of [['i missed you yesterday','me extrañaste hoy','local'],['i missed you but you called me','te extrañé y me llamaste','local'],['"i missed you"','me extrañaste','local'],['i missed you','me extrañaste','literal']]){
  const r=finishChatInput(src,out,normalizeChatInput(src,'en','es-MX',style),'en','es-MX');assert.equal(r.text,out);
 }
});
test('V7 validates regional equivalents in both directions across available Spanish dialects',()=>{
 for(const dialect of Object.keys(languages).filter(x=>x.startsWith('es-'))){
  assert.deepEqual(semanticReview('I called you yesterday','te llamé ayer','en',dialect),[]);
  assert.deepEqual(semanticReview('no te llamé ayer',"I didn't call you yesterday",dialect,'en'),[]);
  assert.match(semanticReview('I called you yesterday','me llamaste ayer','en',dialect).join(),/reversed subject/);
 }
});

import {hybridPrepare,hybridMessages,finishHybrid,useHybrid} from './public/chat-style.mjs';
test('V8 beta accepts only explicit supported English-to-Spanish local pairs',()=>{
 for(const to of ['es-MX','es-AR','es-CL','es-VE','es-EC','es-CO','es-ES'])assert.ok(useHybrid('en',to,'local'));
 for(const [from,to,style] of [['auto','es-MX','local'],['es-AR','en','local'],['en','es-CO-paisa','local'],['en','es-MX','literal'],['en','es-AR','natural']])assert.equal(useHybrid(from,to,style),false);
});
test('V8 sends documented single-user translation prompt without profile prose',()=>{
 const messages=hybridMessages('Are you serious? I really miss you.','en','es-AR');assert.equal(messages.length,1);assert.equal(messages[0].role,'user');assert.match(messages[0].content,/English \(en\) to Spanish \(es-AR\)/);assert.ok(messages[0].content.endsWith('\n\n\nAre you serious? I really miss you.'));
});
test('V8 protects greeting, bby, terminal laughter and repeated questions with the observed model output',()=>{
 const src='heyyyy bby are you serious?? i really miss you lol',p=hybridPrepare(src,'en','es-AR','local');assert.equal(p.text,'are you serious? i really miss you');assert.equal(p.prefix,'holaaaa bby ');assert.equal(p.suffix,' jajaja');
 const r=finishHybrid(src,'¿De verdad? Te extraño mucho.',p,'en','es-AR',null);assert.equal(r.text,'holaaaa bby ¿posta?? te extraño mucho jajaja');assert.deepEqual(r.notices,[]);
 const custom=finishHybrid(src,'¿De verdad? Te extraño mucho.',p,'en','es-AR',{notes:'Use neutral Spanish.'});assert.equal(custom.text,'holaaaa bby ¿de verdad?? te extraño mucho jajaja');
});
test('V8 restores final emojis exactly and adjusts explicit first-person state for authorized profile gender',()=>{
 const src="heyyyy bby are you okay?? 😭😭",p=hybridPrepare(src,'en','es-MX','local');assert.equal(p.text,'are you okay?');assert.equal(finishHybrid(src,'¿Estás bien?',p,'en','es-MX',null).text,'holaaaa bby ¿estás bien?? 😭😭');
 const s="i'm very tired today ❤️",q=hybridPrepare(s,'en','es-MX','local');assert.equal(finishHybrid(s,'Estoy muy cansado hoy.',q,'en','es-MX',{gender:'feminine'}).text,'estoy muy cansada hoy ❤️');
});
test('V8 leaves ambiguous quotes and inline reaction in model input and flags omitted pronoun emphasis',()=>{
 for(const src of ['what does lol mean?', '"lol"', 'visit https://example.org/lol', 'i laughed lol then cried'])assert.equal(hybridPrepare(src,'en','es-MX','local').text,src);
 const s="nooooo bby i didn't forget about youuu",p=hybridPrepare(s,'en','es-MX','local');assert.equal(p.text,"i didn't forget about you");const r=finishHybrid(s,'No te he olvidado.',p,'en','es-MX',null);assert.equal(r.text,'nooooo bby no te he olvidado');assert.match(r.notices.join(' '),/emphasis on you/);
});
test('V8 preserves observed subject and numbers, flags errors rather than initiating extra inference',()=>{
 for(const [s,out,want] of [['You missed me but I didn\'t miss you.','Me extrañaste, pero yo no te extrañé.','Me extrañaste, pero yo no te extrañé.'],["I'll call you in 15 minutes, not 50!!",'Te llamaré en 15 minutos, ¡no en 50!','Te llamaré en 15 minutos, ¡no en 50!!']]){
 const p=hybridPrepare(s,'en','es-MX','local');const r=finishHybrid(s,out,p,'en','es-MX',null);assert.equal(r.text,want);assert.deepEqual(r.notices,[]);
 }
});

import {unifiedRoute,unifiedMessages,unifiedPrepare,finishUnified,unifiedRetry,acceptUnifiedRetry} from './public/chat-style.mjs';
test('unified routes explicit cross-language pairs across registers and keeps auto and same-language fallback',()=>{
 for(const code of Object.keys(languages).filter(x=>x.startsWith('es-')))for(const en of ['en','en-US','en-GB']){assert.equal(unifiedRoute(en,code,'hello'),true);assert.equal(unifiedRoute(code,en,'hola'),true);}
 for(const [a,b,s,i] of [['auto','en','hola',true],['es-MX','es-AR','hola',true],['en','es-AR','hi',false],['en','es-AR','a'.repeat(2201),true]])assert.equal(unifiedRoute(a,b,s,i),false);
});
test('unified uses the documented prompt in both directions and maps regional subcodes',()=>{
 assert.match(unifiedMessages('hola','es-CO-paisa','en-US')[0].content,/Spanish \(es-CO\) to English \(en-US\)/);
 assert.match(unifiedMessages('hello','en','es-419')[0].content,/English \(en\) to Spanish \(es\)/);
});
test('unified flags known benchmark hallucination and pluralization',()=>{
 for(const [s,o] of [["I didn't forget about you yesterday",'No he olvidado tu nombre ayer'],['I was thinking about you all day','Pensaba en todos ustedes todo el día'],["I'll call you in 15 minutes",'Me llamo en 15 minutos']])assert.ok(unifiedRetry(finishUnified(s,o,unifiedPrepare(s,'en','es-MX','local'),'en','es-MX',null,'local').notices));
});
test('unified reverse normalizes a clear Argentine idiom and restores trailing reaction',()=>{
 const s='bancame un toque, recién llegué a casa jajaja',p=unifiedPrepare(s,'es-AR','en','local');assert.equal(p.text,'espera un momento, recién llegué a casa');assert.equal(p.suffix,' haha');assert.equal(finishUnified(s,'Wait a moment, I just got home.',p,'es-AR','en',null,'local').text,'wait a moment, i just got home haha');
});
test('unified respects literal input and checks applicable profile glossary and avoid entries',()=>{
 const s='Are you serious?',p=unifiedPrepare(s,'en','es-AR','literal');assert.equal(p.text,s);assert.equal(p.format,false);
 const r=finishUnified(s,'¿De verdad?',p,'en','es-AR',{glossary:'Are you serious? = ¿Posta?',avoid:'de verdad'},'literal');assert.ok(unifiedRetry(r.notices));
 const good=finishUnified(s,'¿Posta?',p,'en','es-AR',{glossary:'Are you serious? = ¿Posta?',avoid:'de verdad'},'literal');assert.equal(acceptUnifiedRetry(r,good),true);
});

test('V8.1 recognizes explicit simple forget-person clauses and only repairs known substitutions',()=>{
 const fixtures=[
  ["nooooo bby i didn't forget about youuu",'No he olvidado tu nombre','es-MX','nooooo bby no me olvidé de tiii'],
  ["i didn't forget about youuu",'No te he olvidado','es-MX','no me olvidé de tiii'],
  ["I did not forget about you",'No he olvidado tu nombre','es-AR','No me olvidé de vos'],
  ["you didn't forget about me",'No olvidaste mi nombre','es-CL','no te olvidaste de mí']];
 for(const [s,o,to,want] of fixtures){const r=finishUnified(s,o,unifiedPrepare(s,'en',to,'local'),'en',to,null,'local');assert.equal(r.text,want);assert.deepEqual(r.notices,[]);}
 for(const [s,o] of [["i didn't forget about your name",'no olvidé tu nombre'],["i didn't forget about you because i remember your name",'no olvidé tu nombre porque recuerdo tu nombre']])assert.equal(finishUnified(s,o,unifiedPrepare(s,'en','es-MX','local'),'en','es-MX',null,'local').text,o);
 const s="i didn't forget about you yesterday",o='no he olvidado tu nombre ayer';assert.ok(unifiedRetry(finishUnified(s,o,unifiedPrepare(s,'en','es-MX','local'),'en','es-MX',null,'local').notices));
});
test('V8.1 resolves unambiguous singular self-reference with profile gender even when intensifier is stretched',()=>{
 for(const [s,o,to,gender,want] of [
  ["heyyyy bby i'm soooo tired today 😭😭",'Estoy muy cansado/a hoy','es-MX','feminine','holaaaa bby estoy muuuuy cansada hoy 😭😭'],
  ["i'm really worried",'Estoy preocupado(a)','es-AR','feminine','estoy preocupada'],
  ["i am very ready",'Estoy muy lista/o','es-CL','masculine','estoy muy listo']]){
  const r=finishUnified(s,o,unifiedPrepare(s,'en',to,'local'),'en',to,{gender},'local');assert.equal(r.text,want);assert.deepEqual(r.notices,[]);
 }
 const s='you are tired',p=unifiedPrepare(s,'en','es-MX','local');assert.equal(finishUnified(s,'estás cansado',p,'en','es-MX',{gender:'feminine'},'local').text,'estás cansado');
 const q="i'm tired and my brother is tired",pq=unifiedPrepare(q,'en','es-MX','local');assert.equal(finishUnified(q,'estoy cansado y mi hermano está cansado',pq,'en','es-MX',{gender:'feminine'},'local').text,'estoy cansada y mi hermano está cansado');
});
test('V8.1 preserves a single terminal expressive run without inventing a negation warning for common shorthand',()=>{
 for(const [s,o,want] of [['idk bby maybe we can talk later??','No sé, cariño, quizás podamos hablar más tarde.','no sé, bby, quizás podamos hablar más tarde??'],['idc maybe tomorrow??','No me importa, quizá mañana.','no me importa, quizá mañana??'],['maybe we can go later??','Tal vez podemos ir más tarde.','tal vez podemos ir más tarde??'],['that is amazing!!','Eso es increíble.','eso es increíble!!']]){
  const r=finishUnified(s,o,unifiedPrepare(s,'en','es-MX','local'),'en','es-MX',null,'local');assert.equal(r.text,want);assert.deepEqual(r.notices,[]);
 }
 assert.match(semanticReview('idk what to do','sé qué hacer','en','es-MX').join(),/negation/);
 const s='really?? why???',p=unifiedPrepare(s,'en','es-MX','local');assert.equal(finishUnified(s,'en serio por qué',p,'en','es-MX',null,'local').text,'en serio por qué');
});
test('V8.1 never stretches an unaccented possessive as the translation of youuu',()=>{
 const r=preserveChatStyle('thinking about youuu','pensando en tu nombre','en','es-MX');assert.equal(r.text,'pensando en tu nombre');
});

import {profileDirection} from './public/profile-direction.mjs';
import {refineProfileLanguage} from './public/chat-style.mjs';
test('V8.2 profile direction survives swap in either direction',()=>{
 assert.deepEqual(profileDirection('en','es-MX','es-AR'),{from:'en',to:'es-AR'});
 assert.deepEqual(profileDirection('es-MX','en','es-AR'),{from:'es-AR',to:'en'});
 assert.deepEqual(profileDirection('es-AR','en-GB','es-AR'),{from:'es-AR',to:'en-GB'});
 assert.deepEqual(profileDirection('en','es-AR','es-MX'),{from:'en',to:'es-MX'});
 assert.deepEqual(profileDirection('auto','es-AR','es-AR'),{from:'en',to:'es-AR'});
});
test('V8.2 server authorizes reverse translation while retaining profile and language',async()=>{
 const r=await prepare(prepareReq({kind:'translate',from:'es-MX',to:'en',style:'natural',profileId:'company:'+company.id}),env,async(url)=>url.includes('/rpc/')?Response.json([authRow]):Response.json([company]));
 assert.equal(r.status,200);const d=await r.json();assert.equal(d.from,'es-MX');assert.equal(d.to,'en');assert.equal(d.profilePrefs.gender,'feminine');assert.match(d.system,/Spanish \(Mexico\) to English/);
});
test('V8.2 compound self-reference adjusts only matched first-person adjective',()=>{
 const source="i really miss you but i'm super busy right now";
 const r=finishUnified(source,'te extraño mucho pero estoy muy ocupado ahora mismo',unifiedPrepare(source,'en','es-VE','local'),'en','es-VE',{gender:'feminine'},'local');assert.equal(r.text,'te extraño mucho pero estoy muy ocupada ahora mismo');
 for(const [s,o,w] of [["i'm busy but you're tired",'estoy ocupado pero estás cansado','estoy ocupada pero estás cansado'],['you are busy and he is tired','estás ocupado y él está cansado','estás ocupado y él está cansado'],["i'm tired and my brother is tired",'estoy cansado y mi hermano está cansado','estoy cansada y mi hermano está cansado']])assert.equal(refineProfileLanguage(s,o,'en','es-MX',{gender:'feminine'},'local',true),w);
});
test('V8.2 local voseo preserves singular person and is not applied to literal or formal text',()=>{
 const s='are you coming over tomorrow or do you wanna stay home?',o='¿vienes mañana o prefieres quedarte en casa?';
 assert.equal(refineProfileLanguage(s,o,'en','es-AR',{},'local',true),'¿venís mañana o preferís quedarte en casa?');
 assert.equal(refineProfileLanguage(s,o,'en','es-MX',{},'local',true),o);assert.equal(refineProfileLanguage(s,o,'en','es-AR',{},'literal',true),o);
 assert.equal(refineProfileLanguage('sir, do you want to come?','¿quiere venir usted?','en','es-AR',{},'local',true),'¿quiere venir usted?');
 assert.equal(refineProfileLanguage('do you want to go?','¿tú quieres ir?','en','es-AR',{},'local',true),'¿vos querés ir?');
});
test('V8.2 applies configured matching local equivalents but never arbitrary unrelated entries',()=>{
 const p={glossary:'Are you serious? = ¿Posta?\nWait a second = bancame un toque'};
 assert.equal(refineProfileLanguage('Are you serious?','¿De verdad?','en','es-AR',p,'local',true),'¿Posta?');
 assert.equal(refineProfileLanguage('Wait a second.','Espera un segundo.','en','es-AR',p,'local',true),'Bancame un toque.');
 assert.equal(refineProfileLanguage('Are you serious?','¿De verdad?','en','es-AR',{glossary:'Are you serious? = te extraño'},'local',true),'¿De verdad?');
});
