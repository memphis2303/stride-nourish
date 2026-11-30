const ONLINE_ORIGIN='https://stride-nourish-plans.alluringcargo1.chatgpt.site';
let session=null,account=null,cloudLoading=true,cloudError='',sharedSnapshot=null;
const versions={},dirtyMembers=new Set(),sharedToken=new URLSearchParams(location.search).get('share');
const isHosted=location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1';
async function request(path,method='GET',data){
 const r=await fetch(path,{method,credentials:'same-origin',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
 let value;try{value=await r.json()}catch{throw Error('The account service is not available in this preview. Open the online app to sign in.')}
 if(!r.ok)throw Object.assign(new Error(value.error||'The request could not be completed.'),{status:r.status});return value;
}
function signInLink(label='Sign in / create account'){
 const returnTo='/'+(sharedToken?'?share='+encodeURIComponent(sharedToken):'');
 return `<a class="button-link" target="_top" href="${isHosted?'':ONLINE_ORIGIN}/signin-with-chatgpt?return_to=${encodeURIComponent(returnTo)}">${label}</a>`;
}
function renderAccount(){
 $('accountTools').innerHTML=cloudLoading?'<span class="small">Connecting…</span>':session?`<button class="account-button" data-act="account">${esc(account?.name||'Finish account setup')}</button><button class="account-button" data-act="manageShares">Shared plans</button>`:signInLink();
}
function accountBanner(){
 if(cloudError)return `<div class="banner"><span><b>Your cloud plans could not be loaded.</b> ${esc(cloudError)}</span><button data-act="retryCloud">Retry connection</button></div>`;
 if(cloudLoading)return '<div class="banner"><span>Connecting to your account…</span></div>';
 if(!session)return `<div class="banner"><div><b>Your plan, wherever you are.</b><p class="small">Sign in with ChatGPT, or create a ChatGPT account, to save plans across devices and share selected sections. You can try the planner below without an account.</p></div>${signInLink()}</div>`;
 if(!account)return '<div class="banner"><span><b>Finish setting up your account.</b> Choose a display name to save and share your plans.</span><button data-act="account">Create my planner account</button></div>';
 const draft=readDraft();return Object.keys(draft).length?`<div class="banner"><span>A plan saved in this browser is available to import. Nothing is uploaded until you choose to import it.</span><button data-act="importDraft">Import browser plan</button></div>`:'';
}
function readDraft(){try{const d=JSON.parse(ls.get('sn-household')||'{}');return Object.fromEntries(Object.entries(d).filter(([,m])=>m&&m.name&&m.p&&!m.sample))}catch{return {}}}
function note(){
 if(cloudLoading){$('saveNote').textContent='Connecting…';return}
 $('saveNote').textContent=mode==='cloud'?(dirtyMembers.size?'Changes not saved · open Account to retry':Object.keys(pending).length?'Saving to your account…':'Saved to your account · private to you'):cloudError?'Account connection unavailable':'Guest draft · saved in this browser';
 renderAccount();
}
function accountDialog(){
 if(!session){open(`<div class="row"><h2>Save your progress</h2><button class="ghost" data-act="close">Close</button></div><p>Use your ChatGPT sign-in to access your own private plans on another device. If you don’t have an account, choose Sign up on the sign-in page.</p>${signInLink()}<p class="small muted">Downloaded copies work as a guest draft. Account saving and shared links use the online app.</p>`);return}
 if(!account){open(`<form data-form="account"><div class="row"><h2>Create your planner account</h2><button type="button" class="ghost" data-act="close">Close</button></div><p class="muted">Signed in as ${esc(session.email)}. Your plans stay private until you choose what to share.</p><label style="margin-top:16px">Display name<input name="displayName" maxlength="60" autocomplete="name" required></label><p class="err" id="accountError" role="alert"></p><button>Create account</button></form>`);return}
 open(`<div class="row"><h2>Your account</h2><button class="ghost" data-act="close">Close</button></div><p><b>${esc(account.name)}</b><br>${esc(session.email)}</p><p class="muted">Plans are saved to this account and available when you sign in on another device. People you share with can view only the sections you selected.</p><p class="small">${esc($('saveNote').textContent)}</p><div class="row" style="margin-top:16px"><button data-act="exportData">Download my data</button>${dirtyMembers.size?'<button data-act="retrySave">Retry unsaved changes</button>':''}<a class="button-link secondary" target="_top" href="/signout-with-chatgpt?return_to=%2F">Sign out</a></div>`);
}
async function save(m){
 if(m.sample){toast('Add yourself to start tracking.');return}
 if(cloudLoading||cloudError){toast('Reconnect to your account before changing a plan.');return}
 if(session&&!account){accountDialog();return}
 members[m.id]=m;render();
 if(mode!=='cloud'){persistLocal();return}
 dirtyMembers.add(m.id);
 if(pending[m.id]){pending[m.id].again=true;return pending[m.id].promise}
 const job={again:false};pending[m.id]=job;note();
 job.promise=(async()=>{
  try{do{job.again=false;const clean=JSON.parse(JSON.stringify(members[m.id]));const result=await request('/api/members/'+encodeURIComponent(m.id),'PUT',{member:clean,version:versions[m.id]||0});versions[m.id]=result.version;members[m.id]._version=result.version}while(job.again);dirtyMembers.delete(m.id)}
  catch(e){cloudError='';job.error=e;toast(e.message)}finally{delete pending[m.id];note()}
 })();await job.promise;
}
async function removeMember(m){
 if(mode==='cloud'){try{if(pending[m.id])await pending[m.id].promise;await request('/api/members/'+encodeURIComponent(m.id),'DELETE',{version:versions[m.id]||0})}catch(e){toast(e.message);return}}
 delete members[m.id];delete versions[m.id];dirtyMembers.delete(m.id);if(mode!=='cloud')persistLocal();view='everyone';ls.set('sn-view',view);render();note();toast(m.name+' removed.');
}
async function initCloud(){
 cloudLoading=true;cloudError='';mode='loading';members={};render();note();
 if(!isHosted){session=null;account=null;mode='local';members=readDraft();cloudLoading=false;render();note();return}
 try{
  const result=await request('/api/session');session=result.user;account=result.account;
  if(sharedToken){cloudLoading=false;mode=session?'cloud':'local';if(session){const s=await request('/api/shares/'+encodeURIComponent(sharedToken));sharedSnapshot=s;}render();note();return}
  if(session){const data=await request('/api/members');for(const m of data.members){members[m.id]=m;versions[m.id]=m._version}mode='cloud'}
  else{members=readDraft();mode='local'}
 }catch(e){cloudError=e.message;mode='unavailable'}
 cloudLoading=false;render();note();
}
function shareDialog(m){
 if(!m||m.sample){toast('Add your own plan before sharing.');return}
 if(!session||!account){accountDialog();return}
 const hasMeals=!!m.mealPlan&&Object.keys(m.mealPlan.picks||{}).length>0;
 open(`<form data-form="share"><div class="row"><h2>Share ${esc(m.name)}’s plan</h2><button type="button" class="ghost" data-act="close">Close</button></div><p class="muted">Create a read-only snapshot. Anyone signed in with the link can view the selected sections. Future changes aren’t added automatically.</p><fieldset><legend>Choose what to include</legend><label class="inline"><input type="checkbox" name="sections" value="meals" ${hasMeals?'checked':'disabled'}>Meals & recipes${hasMeals?'':' · build a meal plan first'}</label><label class="inline"><input type="checkbox" name="sections" value="training" checked>Weekly training plan</label><label class="inline"><input type="checkbox" name="sections" value="targets">Calorie & macro targets</label><label class="inline"><input type="checkbox" name="sections" value="progress">Weight history & session logs (optional)</label></fieldset><p class="small muted">Medication, age, height and health check-ins are never included. Only this person’s selected sections will be shared.</p><label style="margin-top:14px">Link expires<select name="expiry"><option value="1">After 1 day</option><option value="7" selected>After 7 days</option><option value="30">After 30 days</option></select></label><input type="hidden" name="memberId" value="${esc(m.id)}"><p id="shareError" class="err" role="alert"></p><button>Create shared link</button></form>`);
}
function snapshotFor(m){const t=safeTargets(m);return {training:workouts(m).map(w=>({day:w.day,title:w.title,minutes:w.minutes,detail:w.detail,ids:w.ids})),targets:t.error?{}:{cal:t.cal,P:t.P,C:t.C,F:t.F}}}
let latestShare='';
async function createShare(form){
 const err=$('shareError'),button=form.querySelector('button:not([type=button])');button.disabled=true;err.textContent='';
 try{const m=members[form.elements.memberId.value];if(pending[m.id])await pending[m.id].promise;if(dirtyMembers.has(m.id))throw Error('Your latest changes are not saved. Open Account to retry saving first.');const sections=[...form.querySelectorAll('[name=sections]:checked')].map(x=>x.value);if(!sections.length)throw Error('Choose a section to share.');const s=await request('/api/shares','POST',{memberId:m.id,sections,days:+form.elements.expiry.value,snapshot:snapshotFor(m)});latestShare=location.origin+'/?share='+s.token;
  open(`<div class="row"><h2>Your shared link is ready</h2><button class="ghost" data-act="close">Close</button></div><p>Shared: ${sections.map(esc).join(', ')}. This read-only snapshot expires ${new Date(s.expiresAt).toLocaleString()}.</p><label>Plan link<input id="shareLink" readonly value="${esc(latestShare)}" style="margin:10px 0"></label><div class="row"><button data-act="copyShare">Copy link</button><button class="ghost" data-act="nativeShare">Share…</button><button class="link" data-revoke="${s.token}">Revoke link</button></div><p class="small muted">Only share the link with people you trust. Revoking it blocks future access; it cannot remove a copy someone already saved.</p>`);
 }catch(e){err.textContent=e.message;button.disabled=false}
}
async function manageShares(){
 if(!session){accountDialog();return}
 open('<div class="row"><h2>Shared plans</h2><button class="ghost" data-act="close">Close</button></div><p>Loading shared links…</p>');
 try{const data=await request('/api/shares');open(`<div class="row"><h2>Shared plans</h2><button class="ghost" data-act="close">Close</button></div><p class="muted">Revoking a link stops future access to its snapshot.</p>${data.shares.length?data.shares.map(s=>`<article class="shared-row"><h3>${esc(s.title)}</h3><p class="small muted">${s.sections.map(esc).join(', ')} · ${s.revoked?'Revoked':new Date(s.expiresAt)<new Date()?'Expired':'Expires '+new Date(s.expiresAt).toLocaleDateString()}</p>${!s.revoked&&new Date(s.expiresAt)>new Date()?`<div class="row"><button class="ghost" data-copy-token="${s.token}">Copy link</button><button class="link" data-revoke="${s.token}">Revoke</button></div>`:''}</article>`).join(''):'<p>No shared links yet. Open a person’s plan and choose Share plan.</p>'}`)}catch(e){dlg.querySelector('p').textContent=e.message}
}
function sharedView(){
 if(cloudLoading)return '<section class="card"><h1>Opening shared plan…</h1></section>';
 if(cloudError)return `<section class="card"><h1>Shared plan unavailable</h1><p>${esc(cloudError)}</p><a href="/">Open my planner</a></section>`;
 if(!session)return `<section class="card"><span class="tag">Shared plan</span><h1 style="margin-top:14px">A plan was shared with you.</h1><p class="muted">Sign in to view the sections its owner chose to share.</p>${signInLink('Sign in to view plan')}</section>`;
 if(!sharedSnapshot)return '<section class="card"><h1>This plan is unavailable.</h1><a href="/">Open my planner</a></section>';
 const s=sharedSnapshot.snapshot,t=s.targets;
 return `<div class="head"><div><span class="tag">Shared snapshot · read only</span><h1 style="margin-top:12px">${esc(s.name)}’s plan</h1><p class="muted">Shared ${new Date(s.sharedAt).toLocaleDateString()} · link expires ${new Date(sharedSnapshot.expiresAt).toLocaleDateString()}</p></div><a class="button-link" href="/">My plans</a></div>${t?`<section class="card"><h2>Daily targets</h2><p>${t.cal} kcal · ${t.P} g protein · ${t.C} g carbs · ${t.F} g fat</p></section>`:''}${s.meals?`<section style="margin-top:20px"><h2>Meals & recipes</h2><div class="grid recipes" style="margin-top:14px">${s.meals.map(x=>{const r=RECIPES[x.recipe];return r?`<article class="card rc">${foodPhoto(r)}<div class="in"><span class="tag">${esc(x.slot)}</span><h3>${esc(r.name)}</h3><p>${x.portion}× serving · ${Math.round(r.kcal*x.portion)} kcal</p><button class="ghost" data-recipe="${x.recipe}">View recipe</button></div></article>`:''}).join('')||'<p>No meals were included.</p>'}</div></section>`:''}${s.training?`<section class="card" style="margin-top:20px"><h2>Training week</h2>${s.training.map(w=>`<div class="shared-row"><b>${esc(w.day)} · ${esc(w.title)}</b><p class="small muted">${w.minutes} min · ${esc(w.detail)}</p><div class="moves">${w.ids.filter(id=>EX[id]).map(id=>`<button data-ex="${id}">${esc(EX[id].name)}</button>`).join('')}</div></div>`).join('')}</section>`:''}${s.progress?`<section class="card" style="margin-top:20px"><h2>Shared progress</h2><h3 style="margin-top:14px">Weight check-ins</h3>${s.progress.weights.map(w=>`<p>${esc(w.date)} · ${s.progress.units==='lb'?(w.kg*LB).toFixed(1)+' lb':w.kg.toFixed(1)+' kg'}</p>`).join('')||'<p>No check-ins.</p>'}<h3 style="margin-top:14px">Sessions</h3>${s.progress.sessions.map(w=>`<p>${esc(w.date)} · ${esc(w.name)} · ${w.minutes} min</p>`).join('')||'<p>No sessions.</p>'}</section>`:''}<p class="small muted" style="margin-top:20px">Nutrition estimates are general planning guidance. Photos illustrate the recipes; follow ingredient amounts for your serving.</p>`;
}
function downloadData(){const data={app:'Stride & Nourish',formatVersion:2,exportedAt:new Date().toISOString(),members};const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='stride-nourish-my-data.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Data download started.')}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 try{
  if(b.dataset.homePick){const m=cur();if(m.sample){toast('Add yourself to use a home workout in your plan.');return}const n=clone(m);n.p.cardio=b.dataset.homePick;await save(n);toast('Home cardio added to your training week.');return}
  if(b.dataset.revoke){await request('/api/shares/'+b.dataset.revoke,'DELETE');toast('Shared link revoked.');await manageShares();return}
  if(b.dataset.copyToken){await navigator.clipboard.writeText(location.origin+'/?share='+b.dataset.copyToken);toast('Shared link copied.');return}
  switch(b.dataset.act){
   case 'account':accountDialog();break;
   case 'sharePlan':shareDialog(cur());break;
   case 'manageShares':await manageShares();break;
   case 'retryCloud':await initCloud();break;
   case 'copyShare':try{await navigator.clipboard.writeText(latestShare);toast('Shared link copied.')}catch{$('shareLink')?.select();toast('Select and copy the link.')}break;
   case 'nativeShare':if(navigator.share){try{await navigator.share({title:'Stride & Nourish plan',url:latestShare})}catch(e){if(e.name!=='AbortError')toast('Select and copy the link.')}}else{$('shareLink')?.select();toast('Select and copy the link.')}break;
   case 'exportData':downloadData();break;
   case 'retrySave':for(const id of [...dirtyMembers])await save(members[id]);accountDialog();break;
   case 'importDraft':{b.disabled=true;const draft=readDraft();for(const m of Object.values(draft)){m.id=crypto.randomUUID().replaceAll('-','');delete m._version;await save(m)}if(!dirtyMembers.size){ls.set('sn-household','{}');render();toast('Browser plan imported.')}break}
  }
 }catch(e){toast(e.message)}
});
document.addEventListener('submit',async e=>{
 const kind=e.target.dataset.form;if(!['account','share'].includes(kind))return;e.preventDefault();
 if(kind==='share')return createShare(e.target);
 const b=e.target.querySelector('button:not([type=button])');b.disabled=true;try{account=await request('/api/account','POST',{name:e.target.elements.displayName.value.trim()});dlg.close();render();note();toast('Account created. Add a person to start your plan.')}catch(err){$('accountError').textContent=err.message;b.disabled=false}
});
window.addEventListener('beforeunload',e=>{if(Object.keys(pending).length||dirtyMembers.size){e.preventDefault();e.returnValue=''}});
