// The hosting gateway verifies identity and supplies these headers.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const text=(v,n=100)=>typeof v==='string'?v.slice(0,n):'';
const number=v=>Number.isFinite(v)?v:null;
async function body(req){if(Number(req.headers.get('content-length'))>160000)fail('This plan is too large.',413);const s=await req.text();if(s.length>160000)fail('This plan is too large.',413);try{return JSON.parse(s)}catch{fail('Invalid request.')}}
function checkedMember(m,id){
  if(!m||m.id!==id||!m.p||!text(m.name,30).trim()||!['home','gym','hybrid'].includes(m.p.mode))fail('Check the person’s profile.');
  if(!/^#[a-fA-F0-9]{6}$/.test(m.color))fail('Choose a valid profile colour.');
  if(!Array.isArray(m.logs)||!Array.isArray(m.weights)||!Array.isArray(m.walks))fail('Invalid plan records.');
  for(const a of [m.logs,m.weights,m.walks])if(a.length>2000)fail('Export older records before adding more.');
  const clean=JSON.parse(JSON.stringify(m));delete clean._version;delete clean.sample;return clean;
}
export async function api(req,env){
 try{
  const url=new URL(req.url),path=url.pathname,method=req.method;
  if(!['GET','HEAD'].includes(method)&&req.headers.get('origin')!==url.origin)return json({error:'This request must come from this app.'},403);
  const id=req.headers.get('oai-authenticated-user-id'),email=req.headers.get('oai-authenticated-user-email');
  const user=id&&email?{id,email}:null;
  if(path==='/api/session'){
   if(!user)return json({user:null,account:null});
   const account=await env.DB.prepare('SELECT display_name AS name FROM accounts WHERE user_id=?').bind(id).first();
   return json({user,account});
  }
  if(!user)return json({error:'Sign in to save or view shared plans.'},401);
  if(path==='/api/account'&&method==='POST'){
   const b=await body(req),name=text(b.name,60).trim();if(!name)fail('Enter your name.');
   await env.DB.prepare('INSERT INTO accounts(user_id,display_name,created_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name').bind(id,name,new Date().toISOString()).run();return json({name});
  }
  if(path==='/api/members'&&method==='GET'){
   const r=await env.DB.prepare('SELECT data,version FROM members WHERE owner_id=? ORDER BY updated_at').bind(id).all();
   return json({members:r.results.map(x=>({...JSON.parse(x.data),_version:x.version}))});
  }
  const memberMatch=path.match(/^\/api\/members\/([A-Za-z0-9_-]{1,64})$/);
  if(memberMatch){
   const memberId=memberMatch[1];
   if(method==='PUT'){
    const b=await body(req),m=checkedMember(b.member,memberId),version=b.version;if(!Number.isInteger(version)||version<0)fail('Invalid plan version.');
    const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE owner_id=?').bind(id).first();if(version===0&&count.n>=50)fail('This account supports up to 50 people.');
    const row=await env.DB.prepare('INSERT INTO members(owner_id,id,data,version,updated_at) SELECT ?,?,?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM members WHERE owner_id=? AND id=?) ON CONFLICT(owner_id,id) DO UPDATE SET data=excluded.data,version=members.version+1,updated_at=excluded.updated_at WHERE members.version=excluded.version-1 RETURNING version').bind(id,memberId,JSON.stringify(m),version+1,new Date().toISOString(),version,id,memberId).first();
    if(!row)return json({error:'This plan changed on another device. Export your unsaved copy, then reload before editing again.'},409);
    return json(row);
   }
   if(method==='DELETE'){
    const b=await body(req);if(!Number.isInteger(b.version))fail('Invalid plan version.');
    const result=await env.DB.prepare('DELETE FROM members WHERE owner_id=? AND id=? AND version=? RETURNING id').bind(id,memberId,b.version).first();
    if(!result)return json({error:'The plan changed on another device. Reload before removing it.'},409);
    await env.DB.prepare('UPDATE shares SET revoked=1 WHERE owner_id=? AND member_id=?').bind(id,memberId).run();return json({ok:true});
   }
  }
  if(path==='/api/shares'&&method==='GET'){
   const r=await env.DB.prepare('SELECT token,title,sections,created_at AS createdAt,expires_at AS expiresAt,revoked FROM shares WHERE owner_id=? ORDER BY created_at DESC LIMIT 100').bind(id).all();
   return json({shares:r.results.map(s=>({...s,sections:JSON.parse(s.sections)}))});
  }
  if(path==='/api/shares'&&method==='POST'){
   const b=await body(req),row=await env.DB.prepare('SELECT data FROM members WHERE owner_id=? AND id=?').bind(id,b.memberId).first();if(!row)fail('Save this person’s plan before sharing.',404);
   const sections=[...new Set((b.sections||[]).filter(x=>['meals','training','targets','progress'].includes(x)))];if(!sections.length)fail('Choose at least one section.');
   const m=JSON.parse(row.data),src=b.snapshot||{},snapshot={name:m.name,sharedAt:new Date().toISOString()};
   if(sections.includes('meals'))snapshot.meals=Object.entries(m.mealPlan?.picks||{}).filter(([slot,x])=>['breakfast','lunch','dinner','snack'].includes(slot)&&Number.isInteger(x.r)&&x.r>=0&&x.r<36&&x.por>=.25&&x.por<=3).map(([slot,x])=>({slot,recipe:x.r,portion:x.por}));
   if(sections.includes('training'))snapshot.training=(Array.isArray(src.training)?src.training:[]).slice(0,7).map(w=>({day:text(w.day,12),title:text(w.title,100),minutes:Math.max(0,Math.min(300,number(w.minutes)||0)),detail:text(w.detail,250),ids:(Array.isArray(w.ids)?w.ids:[]).filter(x=>typeof x==='string'&&/^[a-z]+$/.test(x)).slice(0,8)}));
   if(sections.includes('targets'))snapshot.targets=Object.fromEntries(['cal','P','C','F'].map(k=>[k,number(src.targets?.[k])]));
   if(sections.includes('progress'))snapshot.progress={units:m.p.units,weights:(m.weights||[]).slice(-90).map(w=>({date:text(w.date,10),kg:number(w.kg)})),sessions:(m.logs||[]).slice(-30).map(w=>({date:text(w.date,10),name:text(w.name,100),minutes:number(w.minutes)}))};
   const bytes=new Uint8Array(24);crypto.getRandomValues(bytes);const token=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
   const days=[1,7,30].includes(b.days)?b.days:7,expiresAt=new Date(Date.now()+days*86400000).toISOString();
   await env.DB.prepare('INSERT INTO shares(token,owner_id,member_id,title,data,sections,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?)').bind(token,id,b.memberId,m.name+'’s plan',JSON.stringify(snapshot),JSON.stringify(sections),snapshot.sharedAt,expiresAt).run();
   return json({token,expiresAt},201);
  }
  const shareMatch=path.match(/^\/api\/shares\/([a-f0-9]{48})$/);
  if(shareMatch){
   if(method==='DELETE'){await env.DB.prepare('UPDATE shares SET revoked=1 WHERE token=? AND owner_id=?').bind(shareMatch[1],id).run();return json({ok:true});}
   if(method==='GET'){const s=await env.DB.prepare('SELECT data,expires_at,revoked FROM shares WHERE token=?').bind(shareMatch[1]).first();if(!s||s.revoked||s.expires_at<=new Date().toISOString())return json({error:'This shared plan has expired or was revoked.'},404);return json({snapshot:JSON.parse(s.data),expiresAt:s.expires_at});}
  }
  return json({error:'Page not found.'},404);
 }catch(e){return json({error:e.status?e.message:'The service could not complete this request. Please try again.'},e.status||503)}
}
