import {profileDirection} from './profile-direction.mjs?v=83';
const $=id=>document.getElementById(id);
const ui=Object.fromEntries(['access','from','to','swap','source','result','paste','clear','copy','count','status','elapsed','style','auto','translate','notice','quick','dialog','login','code','cancel','loginError'].map(id=>[id,$(id)]));
const get=(storage,k,f='')=>{try{return storage.getItem(k)??f;}catch{return f;}};
const set=(storage,k,v)=>{try{storage.setItem(k,v);}catch{}};
let engineConnected=false,engineModel="gemma3:4b",checkingAccess=false;
let translationModelAvailable=false;
const betaModel="translategemma:4b";
const AUTO_DELAY=750;
let code=get(sessionStorage,'red_v3_code'),ready=false,timer,controller,version=0,running=false,complete=false;
const preferences=()=>{for(const key of ['from','to','style'])set(localStorage,'red_v2_'+key,ui[key].value);set(localStorage,'red_auto',String(ui.auto.checked));};
const notice=message=>{ui.notice.hidden=!message;ui.notice.textContent=message||'';};
function setEngine(ok,hint){engineConnected=ok;$('engineState').textContent=ok?'Local engine connected':'Local engine not connected';$('engineHint').textContent=hint||(ok?(translationModelAvailable?'Unified engine · TranslateGemma 4B + Gemma 3':'Gemma 3 fallback · Run ollama pull translategemma:4b to enable unified translation'):'Install Ollama and the model, then connect.');$('connectEngine').textContent=ok?'Reconnect engine':'Connect local engine';}
const localFetch=(path,options={})=>fetch('http://127.0.0.1:11434'+path,{...options,targetAddressSpace:'loopback',cache:'no-store',credentials:'omit'});
async function prepareLocal(settings,signal){const r=await fetch('/api/prepare',{method:'POST',headers:{'Content-Type':'application/json','X-Worker-Code':code},body:JSON.stringify(settings),cache:'no-store',signal});const d=await r.json().catch(()=>({}));if(r.status===401){logout();ui.loginError.textContent=d.error||'Access revoked.';}if(r.status===404&&settings.profileId){await loadProfiles(settings.profileId);throw Error('Profile no longer available. Select another profile.');}if(!r.ok)throw Error(d.error||'Authorization failed.');return d;}
$('connectEngine').addEventListener('click',async()=>{
 if(!code){openAccess();return;}
 const b=$('connectEngine'),currentCode=code;b.disabled=true;
 try{
  const r=await localFetch('/api/tags',{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();
  const data=await r.json();if(code!==currentCode)return;
  if(!data.models?.some(m=>m.name===engineModel||m.model===engineModel)){setEngine(false,'Model missing. Run the local engine installer.');return;}
  translationModelAvailable=Boolean(data.models?.some(m=>m.name===betaModel||m.model===betaModel));
  setEngine(false,'Loading the local model into memory…');b.textContent='Loading engine…';
  const warm=await localFetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:translationModelAvailable?betaModel:engineModel,messages:[],stream:false,keep_alive:'30m'}),signal:AbortSignal.timeout(90000)});
  if(!warm.ok)throw Error();const loaded=await warm.json();if(loaded.error||!loaded.done)throw Error();
  if(code!==currentCode)return;setEngine(true);if(ui.source.value.trim())changed();
 }catch{if(code===currentCode)setEngine(false,'Could not load the model. Open Ollama and reconnect. Check browser local network permission.');}
 finally{b.disabled=!code;}
});
function openAccess(){ui.code.value=code;if(!ui.dialog.open)ui.dialog.showModal();ui.code.focus();}
function stop(){clearTimeout(timer);version++;controller?.abort();controller=null;running=false;ui.translate.textContent='Translate →';}
function reset(){stop();complete=false;ui.result.value='';ui.copy.disabled=true;ui.elapsed.textContent='';ui.elapsed.title='';ui.status.textContent='Ready';notice('');}
function changed(){reset();ui.count.textContent=`${ui.source.value.length} / 8000`;preferences();updateQuick();if(ready&&engineConnected&&code&&ui.auto.checked&&ui.source.value.trim())timer=setTimeout(translate,AUTO_DELAY);}
function updateQuick(){for(const el of ui.quick.children)el.classList.toggle('selected',el.dataset.id===ui.to.value);}
function updateRunning(){ui.translate.textContent=running?'Cancel ×':'Translate →';}
async function translate(){clearTimeout(timer);if(!ui.source.value.trim()){notice('Type or paste a message first.');return;}if(!ready){notice('The administrator has not configured the engine yet.');return;}if(!code){openAccess();return;}if(!engineConnected){notice('Connect your local engine first.');return;}
  stop();const id=version;const thisController=new AbortController();controller=thisController;running=true;complete=false;ui.result.value='';ui.copy.disabled=true;ui.elapsed.textContent='';ui.elapsed.title='';ui.status.textContent='Translating…';notice('');updateRunning();const start=performance.now();let first=null,done=false,stats={};
  try{    const original=ui.source.value;
    const prep=await prepareLocal({kind:'translate',from:ui.from.value,to:ui.to.value,style:ui.style.value,profileId:$('profile').value||null},thisController.signal);
    if(id!==version)return;
    const authMs=performance.now()-start;
    const chatStyle=await import('/chat-style.mjs?v=83');
    if(id!==version)return;
    const actualTo=prep.to||ui.to.value,actualFrom=prep.from||ui.from.value;
    const instant=chatStyle.fastChat(original,actualFrom,actualTo,prep.style||ui.style.value,!!$('profile').value);
    if(instant!==null){ui.result.value=instant;complete=true;ui.copy.disabled=false;ui.status.textContent='Translation ready · Quick match';ui.elapsed.textContent=`${((performance.now()-start)/1000).toFixed(2)} s`;ui.elapsed.title=chatStyle.performanceLabel(authMs,{},null,true);return;}
    const style=prep.style||ui.style.value;
    const hybrid=chatStyle.unifiedRoute(actualFrom,actualTo,original,translationModelAvailable);
    const prepared=hybrid?chatStyle.unifiedPrepare(original,actualFrom,actualTo,style):chatStyle.normalizeChatInput(original,actualFrom,actualTo,style);
    const legacyPrepared=hybrid?chatStyle.normalizeChatInput(original,actualFrom,actualTo,style):prepared;
    const system=chatStyle.buildCompactSystem(prep,original,legacyPrepared,actualFrom,actualTo);
    const messages=hybrid?chatStyle.unifiedMessages(prepared.text,actualFrom,actualTo):[{role:'system',content:system},{role:'user',content:prepared.text}];
    const response=await localFetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:hybrid?betaModel:prep.model,messages,stream:true,keep_alive:'30m',options:{temperature:0,...(hybrid?{num_ctx:4096}:{}),num_predict:Math.min(4096,Math.max(128,Math.ceil(original.length*1.5)+80))}}),signal:thisController.signal});
    if(!response.ok||!response.body)throw Error('Local engine error ('+response.status+'). Check Ollama and reconnect.');
    const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
    const line=raw=>{if(!raw.trim()||done)return;const data=JSON.parse(raw);if(data.error)throw Error('Ollama could not complete translation.');if(data.message?.content){if(first===null)first=performance.now()-start;ui.result.value+=data.message.content;ui.status.textContent='Receiving translation…';}if(data.done){if(data.done_reason==='length')throw Error('Translation reached its output limit. Try shorter text.');stats=data;done=true;}};
    try{while(!done){const {value,done:ended}=await reader.read();if(id!==version)return;if(ended){buffer+=decoder.decode();if(buffer.trim())line(buffer);break;}buffer+=decoder.decode(value,{stream:true});let idx;while((idx=buffer.indexOf('\n'))>=0){line(buffer.slice(0,idx));buffer=buffer.slice(idx+1);}}}finally{await reader.cancel().catch(()=>{});}
    if(id!==version)return;if(!done||!ui.result.value.trim())throw Error('Translation did not finish.');let refined=hybrid?chatStyle.finishUnified(original,ui.result.value,prepared,actualFrom,actualTo,prep.profilePrefs,style):chatStyle.finishChatInput(original,ui.result.value,prepared,actualFrom,actualTo);
    let retryMs=null,retryAccepted=false;
    // Only retry a flagged high-risk result. Source stays on localhost and the
    // original authorization is valid for this single user-requested translation.
    if(chatStyle.unifiedRetry(refined.notices)){
     ui.status.textContent='Checking translation…';const retryStart=performance.now();
     try{
      const retrySignal=AbortSignal.any([thisController.signal,AbortSignal.timeout(30000)]);
      const retry=await localFetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:prep.model,messages:[{role:'system',content:system+'\nRe-translate from the original only. Carefully preserve actor, recipient, verb tense, negations, numbers, dates, emojis and exact meaning. Do not embellish.'},{role:'user',content:legacyPrepared.text}],stream:false,keep_alive:'30m',options:{temperature:0,num_predict:Math.min(4096,Math.max(128,Math.ceil(original.length*1.5)+80))}}),signal:retrySignal});
      if(id!==version)return;
      if(retry.ok){const data=await retry.json();if(id!==version)return;if(data.done&&data.done_reason!=='length'&&typeof data.message?.content==='string'&&data.message.content.trim()){
       const candidate=hybrid?chatStyle.finishUnified(original,data.message.content,{...legacyPrepared,suffix:''},actualFrom,actualTo,prep.profilePrefs,style):chatStyle.finishChatInput(original,data.message.content,prepared,actualFrom,actualTo);
       if(chatStyle.acceptUnifiedRetry(refined,candidate)){refined=candidate;retryAccepted=true;}
      }}
     }catch(e){if(id!==version||thisController.signal.aborted)return;/* retain first result and warning */}
     retryMs=performance.now()-retryStart;
    }
    if(id!==version)return;
    ui.result.value=refined.text;if(refined.notices.length)notice(refined.notices.join(' '));complete=true;ui.copy.disabled=false;ui.status.textContent=refined.notices.length?'Translation ready · Review':retryAccepted?'Translation ready · Rechecked':hybrid?'Translation ready · Unified':'Translation ready';ui.elapsed.textContent=`${((performance.now()-start)/1000).toFixed(2)} s`;ui.elapsed.title=(hybrid?'TranslateGemma 4B · ': 'Gemma 3 · ')+chatStyle.performanceLabel(authMs,stats,first)+(retryMs===null?'':' | Quality retry: '+(retryMs/1000).toFixed(2)+' s ('+(retryAccepted?'accepted':'review first result')+')');
  }catch(e){if(id!==version)return;complete=false;ui.copy.disabled=true;ui.status.textContent=ui.result.value?'Incomplete result':'Not translated';notice(e.name==='AbortError'?'Translation canceled.':e.message||'Connection error.');}
  finally{if(id===version){running=false;controller=null;updateRunning();}}
}
ui.source.addEventListener('input',changed);ui.from.addEventListener('change',()=>{const p=selectedProfile();if(p){const lang=p.dialect.split('-')[0];if(ui.from.value.split('-')[0]===lang)ui.to.value=lang==='es'?'en':'es-419';applyProfile();}changed();});for(const x of [ui.to,ui.style])x.addEventListener('change',()=>{clearSelection();changed();});ui.auto.addEventListener('change',()=>{preferences();clearTimeout(timer);if(ui.auto.checked&&ui.source.value.trim()&&ready&&engineConnected&&code&&!complete&&!running)timer=setTimeout(translate,AUTO_DELAY);});
ui.translate.addEventListener('click',()=>{if(running){stop();ui.status.textContent='Canceled';ui.copy.disabled=true;return;}translate();});
ui.clear.addEventListener('click',()=>{ui.source.value='';changed();ui.source.focus();});
ui.paste.addEventListener('click',async()=>{try{ui.source.value=(await navigator.clipboard.readText()).slice(0,8000);changed();ui.source.focus();}catch{ui.source.focus();notice('Use Ctrl+V or long-press to paste.');}});
ui.copy.addEventListener('click',async()=>{if(!complete)return;try{await navigator.clipboard.writeText(ui.result.value);ui.status.textContent='Copied ✓';}catch{ui.result.focus();ui.result.select();notice('Use Ctrl+C to copy the selected text.');}});
ui.swap.addEventListener('click',()=>{const oldFrom=ui.from.value,oldTo=ui.to.value,translated=complete?ui.result.value:null;ui.from.value=oldTo;ui.to.value=oldFrom==='auto'?'en':oldFrom;applyProfile();if(translated!==null)ui.source.value=translated.slice(0,8000);changed();});
async function verifyCode(next){const r=await fetch('/api/access',{method:'POST',headers:{'X-Worker-Code':next}});const data=await r.json();if(!r.ok)throw Error(data.error||'Sign-in failed.');return data;}
function applyWorker(worker,defaults){$('connectEngine').disabled=false;ui.access.textContent=worker.name+' · Sign out';if(defaults&&[...ui.to.options].some(o=>o.value===worker.dialect)){ui.to.value=worker.dialect;preferences();updateQuick();}}
function logout(){clearProfiles();reset();setEngine(false,'Sign in to connect your local engine.');$('connectEngine').disabled=true;code='';set(sessionStorage,'red_v3_code','');ui.source.value='';ui.count.textContent='0 / 8000';ui.access.textContent='⚿ Sign in';openAccess();}
ui.access.addEventListener('click',()=>code?logout():openAccess());ui.cancel.addEventListener('click',()=>ui.dialog.close());ui.login.addEventListener('submit',async e=>{e.preventDefault();const next=ui.code.value.trim().toUpperCase();const button=ui.login.querySelector('[type=submit]');button.disabled=true;ui.loginError.textContent='';try{const worker=await verifyCode(next);code=next;set(sessionStorage,'red_v3_code',code);applyWorker(worker,true);ui.dialog.close();notice('');await loadProfiles();if(ui.source.value.trim()&&engineConnected)translate();}catch(e){ui.loginError.textContent=e.message;}finally{button.disabled=false;}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!ui.dialog.open&&!$('profileDialog').open){e.preventDefault();translate();}});
let profiles=[],editingProfile=null,profileBusy=false,profileEpoch=0;
const profileSelect=$('profile'),profileDialog=$('profileDialog');
const profileMessage=t=>{$('profileMessage').textContent=t||'';};
function selectedProfile(){return profiles.find(p=>p.id===profileSelect.value);}
function clearSelection(){profileSelect.value='';set(sessionStorage,'red_v82_profile','');$('editProfile').disabled=true;ui.to.disabled=false;ui.style.disabled=false;}
function clearProfiles(){profileEpoch++;profiles=[];profileSelect.replaceChildren(new Option('No profile – choose a dialect',''));profileSelect.disabled=true;$('newProfile').disabled=true;clearSelection();$('profileForm').reset();if(profileDialog.open)profileDialog.close();}
async function profileAPI(path,body){const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Worker-Code':code},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok)throw Error(data.error||'Profile request failed.');return data;}
async function loadProfiles(preferred=''){const epoch=profileEpoch;try{const data=await profileAPI('profiles');if(epoch!==profileEpoch||!code)return;profiles=data.profiles;profileSelect.replaceChildren(new Option('No profile – choose a dialect',''));for(const [label,items] of [['Company profiles',profiles.filter(p=>p.company)],['My personal profiles',profiles.filter(p=>!p.company)]]){if(!items.length)continue;const group=document.createElement('optgroup');group.label=label;for(const p of items)group.append(new Option(p.name,p.id));profileSelect.append(group);}profileSelect.disabled=false;$('newProfile').disabled=false;profileSelect.value=profiles.some(p=>p.id===preferred)?preferred:'';applyProfile();}catch(e){if(epoch===profileEpoch)notice(e.message);}}
function applyProfile(){const p=selectedProfile();set(sessionStorage,'red_v82_profile',p?.id||'');$('editProfile').disabled=!p||!!p.company;ui.to.disabled=!!p;ui.style.disabled=!!p;if(p){const pair=profileDirection(ui.from.value,ui.to.value,p.dialect);ui.from.value=pair.from;ui.to.value=pair.to;ui.style.value=p.style;}}
profileSelect.addEventListener('change',()=>{applyProfile();changed();});
function openProfile(p){if(!code||profileBusy||p?.company)return;editingProfile=p?.id||null;$('profileTitle').textContent=p?'Edit profile':'New profile';$('profileName').value=p?.name||'';$('profileDialect').replaceChildren(...[...ui.to.options].map(o=>new Option(o.textContent,o.value)));$('profileDialect').value=p?.dialect||ui.to.value;$('profileStyle').value=p?.style||ui.style.value;$('profileGlossary').value=p?.glossary||'';$('profileNotes').value=p?.notes||'';$('profileSample').value='';$('deleteProfile').hidden=!p;profileMessage('');profileDialog.showModal();}
$('newProfile').addEventListener('click',()=>openProfile(null));$('editProfile').addEventListener('click',()=>openProfile(selectedProfile()));$('closeProfile').addEventListener('click',()=>profileDialog.close());profileDialog.addEventListener('close',()=>{$('profileSample').value='';});
function busyProfile(v){profileBusy=v;for(const id of ['saveProfile','analyzeSample','deleteProfile','closeProfile'])$(id).disabled=v;}
profileDialog.addEventListener('cancel',e=>{if(profileBusy)e.preventDefault();});
$('profileForm').addEventListener('submit',async e=>{e.preventDefault();if(profileBusy)return;busyProfile(true);const epoch=profileEpoch;try{const r=await profileAPI('profiles',{action:editingProfile?'update':'create',id:editingProfile,name:$('profileName').value,dialect:$('profileDialect').value,style:$('profileStyle').value,glossary:$('profileGlossary').value,notes:$('profileNotes').value});if(epoch!==profileEpoch)return;profileDialog.close();await loadProfiles(r.profile.id);changed();}catch(e){if(epoch===profileEpoch)profileMessage(e.message);}finally{busyProfile(false);}});
$('deleteProfile').addEventListener('click',async()=>{if(profileBusy||!editingProfile||!confirm('Delete this profile?'))return;busyProfile(true);const epoch=profileEpoch;try{await profileAPI('profiles',{action:'delete',id:editingProfile});if(epoch!==profileEpoch)return;profileDialog.close();await loadProfiles();changed();}catch(e){if(epoch===profileEpoch)profileMessage(e.message);}finally{busyProfile(false);}});
$('analyzeSample').addEventListener('click',async()=>{if(profileBusy)return;const sample=$('profileSample').value;if(sample.trim().length<30){profileMessage('Paste at least 30 characters.');return;}busyProfile(true);const epoch=profileEpoch;profileMessage('Analyzing language…');try{if(!engineConnected)throw Error('Connect your local engine first.');const prep=await prepareLocal({kind:'analyze'});if(epoch!==profileEpoch)return;const res=await localFetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:prep.model,messages:[{role:'system',content:prep.system},{role:'user',content:sample}],stream:false,format:'json',keep_alive:'30m',options:{temperature:0,num_predict:850}}),signal:AbortSignal.timeout(90000)});if(!res.ok)throw Error('Local analysis failed.');const raw=JSON.parse((await res.json()).message.content);const r={dialect:[...ui.to.options].some(o=>o.value===raw.dialect)?raw.dialect:'unknown',glossary:typeof raw.glossary==='string'?raw.glossary.slice(0,1800):'',notes:typeof raw.notes==='string'?raw.notes.slice(0,1200):'',confidence:['low','medium','high'].includes(raw.confidence)?raw.confidence:'low'};if(epoch!==profileEpoch)return;if(r.dialect!=='unknown')$('profileDialect').value=r.dialect;$('profileGlossary').value=r.glossary;$('profileNotes').value=r.notes;$('profileSample').value='';profileMessage((r.dialect==='unknown'?'Dialect uncertain. Choose manually.':'Suggested dialect · '+r.confidence+' confidence (model estimate).')+' Review the suggested preferences before saving.');}catch(e){if(epoch===profileEpoch)profileMessage(e.message);}finally{busyProfile(false);}});
(async()=>{try{const r=await fetch('/api/config');if(!r.ok)throw Error();const cfg=await r.json();ready=cfg.ready;engineModel=cfg.model;for(const select of [ui.from,ui.to]){select.replaceChildren();for(const l of cfg.languages){if(select===ui.to&&l.id==='auto')continue;const opt=document.createElement('option');opt.value=l.id;opt.textContent=l.id==='auto'?'Auto-detect':l.name[0].toUpperCase()+l.name.slice(1);select.append(opt);}}
  for(const [key,fallback] of [['from','en'],['to','es-MX'],['style','local']]){const saved=get(localStorage,'red_v2_'+key,fallback);ui[key].value=[...ui[key].options].some(o=>o.value===saved)?saved:fallback;}ui.auto.checked=get(localStorage,'red_auto','true')==='true';
  for(const [id,label] of [['es-MX','Mexico'],['es-AR','Argentina'],['es-CO','Colombia'],['es-CO-paisa','Medellín'],['es-CO-bogota','Bogotá'],['es-CL','Chile'],['es-EC','Ecuador'],['es-VE','Venezuela'],['es-ES','Spain'],['en','English']]){const b=document.createElement('button');b.className='chip';b.textContent=label;b.dataset.id=id;b.addEventListener('click',()=>{clearSelection();ui.to.value=id;changed();});ui.quick.append(b);}updateQuick();if(!ready)notice('Reddo access service is not configured. Contact your administrator.');else if(!code)openAccess();else {try{applyWorker(await verifyCode(code),false);await loadProfiles(get(sessionStorage,'red_v82_profile'));if(ui.source.value.trim())changed();}catch(e){logout();ui.loginError.textContent=e.message;}} 
}catch{notice('Could not connect to the server. Reload the page.');}})();

// Recheck access periodically; every inference also requires a fresh online authorization.
setInterval(async()=>{if(!code||checkingAccess)return;checkingAccess=true;const current=code;try{await verifyCode(current);}catch(e){if(code===current){logout();ui.loginError.textContent='Access could not be verified. Sign in again.';}}finally{checkingAccess=false;}},30000);

window.addEventListener('focus',()=>{if(code&&!running&&!profileBusy&&!profileDialog.open)loadProfiles(profileSelect.value);});
