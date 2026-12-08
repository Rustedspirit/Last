/* accounts.js: personal player accounts on the alliance server (Supabase).
   Each player logs in with their in-game name and a password. Supabase needs an email, so the app turns the name
   into a made-up address that is never emailed. New accounts wait until an admin approves them (Manage > Accounts).
   Roles: admin (changes everything, manages accounts) and member (what members may change is set by admins:
   view only, their own arena 3v3, or everything). The database enforces all of this (see supabase-setup.sql).
   The server address and publishable key below are meant to be public. Never put the secret key here.
   Switch: until SB_LIVE is true, only a phone that opened the site address ending in #sbtest uses the new login
   (#sboff turns it off again). Everyone else keeps the alliance password. Loaded right after sync.js. */
const SB_URL='',SB_KEY='',SB_LIVE=false;
const SB_MAIL='@players.lastz-alliance.app'; // made-up address ending, never emailed
try{if(location.hash==='#sbtest'||location.hash==='#sboff'){location.hash==='#sbtest'?localStorage.setItem('sbtest','1'):localStorage.removeItem('sbtest');
 history.replaceState(null,'',location.pathname+location.search);}}catch(e){}
const SB_ON=!!(SB_URL&&SB_KEY)&&(SB_LIVE||(()=>{try{return localStorage.getItem('sbtest')==='1';}catch(e){return false;}})());

/* ---------- session on this phone ---------- */
const sbS=()=>{try{return JSON.parse(localStorage.getItem('sbsess')||'null');}catch(e){return null;}};
const sbSave=s=>{try{s?localStorage.setItem('sbsess',JSON.stringify(s)):localStorage.removeItem('sbsess');}catch(e){}};
// the login as the rest of the app sees it (same shape as the old ghcfg); null = not logged in or not approved yet
function sbCfg(){const s=sbS(),m=s&&s.me;if(!m||m.status!=='active')return null;
 const admin=m.role==='admin';
 return {sb:true,token:'sb',repo:'',ro:!(admin||m.member_can==='edit'),who:m.name,role:m.role,admin,
  arena:admin||m.member_can!=='view',a:m.alliance_id||1};}
async function sbEmail(name){
 const h=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(name).normalize('NFC').trim().toLowerCase())));
 return 'p'+[...h.slice(0,12)].map(b=>b.toString(16).padStart(2,'0')).join('')+SB_MAIL;}

/* ---------- talking to the server ---------- */
async function sbAuth(path,body,token){
 const r=await fetch(SB_URL+'/auth/v1/'+path,{method:'POST',headers:{apikey:SB_KEY,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(j.msg||j.error_description||j.message||('Server error '+r.status));return j;}
const sbKeep=j=>({access:j.access_token,refresh:j.refresh_token,exp:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),user_id:j.user&&j.user.id});
let sbRefreshing=null;
// a fresh access token, or null when not logged in. A refused refresh logs this phone out.
async function sbToken(){let s=sbS();if(!s||!s.refresh)return null;
 if(s.exp-60>Date.now()/1000)return s.access;
 return sbRefreshing||(sbRefreshing=(async()=>{
  try{const j=await sbAuth('token?grant_type=refresh_token',{refresh_token:s.refresh});s={...sbS(),...sbKeep(j)};sbSave(s);return s.access;}
  catch(e){if(!/fetch|network|load/i.test(e.message))sbSave(null);return null;}
  finally{sbRefreshing=null;}})());}
async function sbRest(path,opt={}){
 const t=await sbToken();
 const r=await fetch(SB_URL+'/rest/v1/'+path,{cache:'no-store',...opt,headers:{apikey:SB_KEY,'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{}),...(opt.headers||{})}});
 const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null;}catch(e){}
 if(!r.ok)throw new Error((j&&(j.message||j.msg))||('Server error '+r.status));return j;}
const sbRpc=(fn,args)=>sbRest('rpc/'+fn,{method:'POST',body:JSON.stringify(args||{})});
// reads this account's name, role and approval again (an admin may have changed them)
async function sbMe(){const s=sbS();if(!s)return null;
 const rows=await sbRest(`members?select=name,role,status,alliance_id,alliances(member_can)&user_id=eq.${s.user_id}`);
 const m=rows&&rows[0],t=sbS();if(!t)return null;
 if(!m){sbSave(null);return null;} // account removed
 t.me={name:m.name,role:m.role,status:m.status,alliance_id:m.alliance_id,member_can:(m.alliances&&m.alliances.member_can)||'view'};sbSave(t);return t.me;}
async function sbLogout(){const s=sbS();if(s){try{await sbAuth('logout',{},await sbToken());}catch(e){}}
 sbSave(null);try{await tx('readwrite',x=>x.clear());}catch(e){} // arena power stays private: nothing is left on this phone
 location.reload();}

/* ---------- sync with the server (called by sync() in sync.js) ----------
   Same idea as the GitHub sync: each date is one row; a changed time means download, a local change means upload. */
const sbClean=ps=>ps.map(({name,power,kills,cats,arena1v1,arena3v3,arena3v3f})=>({name,power,kills,cats,arena1v1,arena3v3,arena3v3f}));
async function sbSync(c){
 const a=c.a,list=await sbRest(`snapshots?select=date,updated_at&alliance_id=eq.${a}`),remote=new Map(list.map(x=>[x.date,x.updated_at]));
 if(!c.ro)for(const t of tombs())if(remote.has(t.date)){await sbRest(`snapshots?alliance_id=eq.${a}&date=eq.${t.date}`,{method:'DELETE'});remote.delete(t.date);}
 setTombs([]);
 const local=await allSnaps();let up=0,down=0;
 for(const [date,rev] of remote){const l=local.find(x=>x.date===date);
  if(l&&l.sha===rev&&!l.pub)continue;
  if(l&&l.dirty&&!c.ro)continue; // our change wins, uploaded below
  const r=(await sbRest(`snapshots?select=players,log,aliases,updated_at&alliance_id=eq.${a}&date=eq.${date}`))[0];if(!r)continue;
  const s={date,players:r.players||[],log:r.log||[],sha:r.updated_at,dirty:false};if(r.aliases)s.aliases=r.aliases;
  if(l)s.players.forEach(p=>{const o=(l.players||[]).find(q=>norm(q.name)===norm(p.name));if(o&&o.img)p.img=o.img;}); // keep name images
  await putSnap(s,true);down++;}
 for(const l of local)if(!remote.has(l.date)&&!(l.dirty&&!c.ro)&&(l.pub||remote.size)){ // the server is the source (an empty one, before the data move, deletes nothing)
  await tx('readwrite',x=>x.delete(l.date));down++;}
 if(!c.ro)for(const l of local){if(l.pub||!l.dirty)continue;
  const last=(l.log||[]).slice(-1)[0];
  const w=await sbRest('snapshots?on_conflict=alliance_id,date',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},
   body:JSON.stringify({alliance_id:a,date:l.date,players:sbClean(l.players),log:l.log||[],aliases:l.aliases||null,updated_by:(last&&last.by)||c.who})});
  l.sha=w[0].updated_at;l.dirty=false;await putSnap(l,true);up++;}
 return {up,down};}
// visitors: name, power, kills and categories only (the server leaves out arena power)
const sbPublic=()=>sbRpc('public_snaps',{a:1});

/* ---------- login card ---------- */
let sbMode='in';
function sbCard(){
 const s=sbS(),me=s&&s.me,c=$('#lockcard');
 c.hidden=!!sbCfg();if(c.hidden)return;
 const wait=me&&me.status==='pending';
 $('#locksum').textContent=wait?'Waiting for approval':'Player login';
 $('#lockname').hidden=$('#lockpw').hidden=$('#lockgo').hidden=$('#lockalt').hidden=wait;
 $('#lockpw2').hidden=wait||sbMode!=='new';$('#lockoutp').hidden=!wait;
 $('#locktx').textContent=wait?`Your account ${me.name} is waiting for an admin to approve it. Check back later.`
  :sbMode==='new'?'Make your own account. Use your in-game name exactly as it is in the game, so your stats are yours. An admin approves new accounts.'
  :'Log in with your in-game name and your own password to pick compare dates, see Arena power, and more.';
 $('#lockname').placeholder='In-game name';$('#lockname').autocomplete='username';
 $('#lockpw').placeholder=sbMode==='new'?'New password (8 or more characters)':'Password';$('#lockpw').autocomplete=sbMode==='new'?'new-password':'current-password';
 $('#lockgo').textContent=sbMode==='new'?'Create account':'Log in';
 $('#lockalt').innerHTML=sbMode==='new'?'Already have an account? <a href="#" id="lockmode">Log in</a>':'No account yet? <a href="#" id="lockmode">Create one</a>';
 if(wait)c.open=true;}
const sbErr=m=>/invalid login/i.test(m)?'Wrong name or password.':/already (registered|exists)/i.test(m)?'That name already has an account. Log in instead, or ask an admin.'
 :/fetch|network|load/i.test(m)?'Could not reach the server. Check the connection.':m;
// page start: refresh this account from the server, wire the card. after() runs when the login state changes.
async function sbLogin(after){
 const was=!!sbCfg();
 if(sbS()){try{await sbMe();}catch(e){}}
 sbCard();
 if(was!==!!sbCfg())await after();
 $('#lockcard').addEventListener('click',e=>{if(e.target.id==='lockmode'){e.preventDefault();sbMode=sbMode==='new'?'in':'new';$('#lockmsg').textContent='';sbCard();}
  if(e.target.id==='lockout'){e.preventDefault();sbLogout();}});
 const go=async()=>{
  const name=$('#lockname').value.trim().slice(0,30),pw=$('#lockpw').value,msg=$('#lockmsg');
  if(!name){msg.textContent='Enter your in-game name.';return;}
  if(sbMode==='new'){if(pw.length<8){msg.textContent='Use a password of 8 or more characters.';return;}
   if(pw!==$('#lockpw2').value){msg.textContent='The two passwords do not match.';return;}}
  else if(!pw)return;
  $('#lockgo').disabled=true;msg.textContent=sbMode==='new'?'Creating…':'Logging in…';
  try{const email=await sbEmail(name);
   const j=sbMode==='new'?await sbAuth('signup',{email,password:pw,data:{name}}):await sbAuth('token?grant_type=password',{email,password:pw});
   if(!j.access_token)throw new Error('The server did not log you in. Ask the admin to turn off "Confirm email" in Supabase.');
   sbSave(sbKeep(j));await sbMe();
   $('#lockpw').value=$('#lockpw2').value='';msg.textContent='';sbMode='in';sbCard();
   if(sbCfg()){toast('Logged in. Manage is at the bottom of the page.');await after();}}
  catch(e){msg.textContent=sbErr(e.message);}
  $('#lockgo').disabled=false;};
 $('#lockgo').onclick=go;['#lockpw','#lockpw2'].forEach(id=>$(id).onkeydown=e=>{if(e.key==='Enter')go();});}

/* ---------- Manage > Accounts (admins) ---------- */
const accWhen=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleDateString([],{month:'short',day:'numeric'});};
async function renderAccounts(){
 const c=sbCfg(),box=$('#acclist'),wait=$('#accwait');if(!c||!c.admin)return;
 let rows;try{rows=await sbRest(`members?select=user_id,name,role,status,created_at&alliance_id=eq.${c.a}&order=name`);}
 catch(e){box.textContent='Could not load accounts: '+e.message;return;}
 const me=sbS().user_id,pend=rows.filter(r=>r.status==='pending'),act=rows.filter(r=>r.status==='active');
 accBadge(pend.length);
 wait.innerHTML=pend.length?pend.map(r=>`<div class="snap"><span style="flex:1"><b style="color:var(--tx)">${esc(r.name)}</b> · asked ${accWhen(r.created_at)}</span><button class="p" data-act="ok" data-u="${r.user_id}">Approve</button><button class="g danger" data-act="rm" data-u="${r.user_id}" data-n="${esc(r.name)}">Decline</button></div>`).join(''):'Nobody is waiting.';
 box.innerHTML=act.map(r=>`<div class="snap"><span style="flex:1"><b style="color:var(--tx)">${esc(r.name)}</b> · ${r.role==='admin'?'<span class="hi">Admin</span>':'Member'}${r.user_id===me?' (you)':''}</span>`
  +(r.user_id===me?'':`<button class="g" data-act="${r.role==='admin'?'mem':'adm'}" data-u="${r.user_id}">${r.role==='admin'?'Make member':'Make admin'}</button><button class="g" data-act="pw" data-u="${r.user_id}" data-n="${esc(r.name)}">New password</button><button class="g danger" data-act="rm" data-u="${r.user_id}" data-n="${esc(r.name)}">Remove</button>`)+'</div>').join('');
 $('#acccan').value=sbS().me.member_can;}
function accBadge(n){const b=$('#hqacc');if(b)b.textContent=n?`Accounts (${n})`:'Accounts';}
async function accAct(e){
 const b=e.target.closest('button[data-act]');if(!b)return;const u=b.dataset.u,n=b.dataset.n,act=b.dataset.act;
 try{
  if(act==='ok')await sbRpc('admin_set',{target:u,new_status:'active'});
  else if(act==='adm'||act==='mem')await sbRpc('admin_set',{target:u,new_role:act==='adm'?'admin':'member'});
  else if(act==='rm'){if(!confirm(`Remove the account ${n}? Their stats stay. They can ask for a new account.`))return;await sbRpc('admin_remove',{target:u});}
  else if(act==='pw'){const p=prompt(`New password for ${n} (8 or more characters). Tell them privately, and they can log in with it.`);if(p==null)return;
   await sbRpc('admin_reset_password',{target:u,pw:p});alert(`Done. ${n} can now log in with the new password.`);}
  renderAccounts();}
 catch(e){alert(e.message);}}
async function accCan(e){const c=sbCfg();try{await sbRpc('admin_member_can',{a:c.a,v:e.target.value});await sbMe();toast('Saved.');}catch(x){alert(x.message);renderAccounts();}}

/* ---------- moving the data from the old login (GitHub repo Last_data) ----------
   Uses the old alliance password (or this phone's old connection) to read every data/YYYY-MM-DD.json,
   then adds or updates the same dates on the server. Nothing is deleted anywhere, so it is safe to run again. */
async function oldToken(pw){
 const old=(()=>{try{return JSON.parse(localStorage.getItem('ghcfg')||'null');}catch(e){return null;}})();
 if(!pw&&old&&old.token)return {repo:old.repo||DEFAULT_REPO,token:old.token};
 const u=await getUnlock();if(!u)throw new Error('unlock.json is gone. Use a phone that was logged in with the old password.');
 try{const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB(u.iv)},await pwKey(pw,fromB(u.salt),u.iter||PW_ITER),fromB(u.ct));
  const j=JSON.parse(new TextDecoder().decode(pt));return {repo:j.r,token:j.t};}
 catch(e){throw new Error('Wrong old alliance password.');}}
async function moveOld(){
 const c=sbCfg(),msg=$('#mvmsg'),btn=$('#mvgo');if(!c||!c.admin)return;
 btn.disabled=true;msg.textContent='Reading the old data…';
 try{const g=await oldToken($('#mvpw').value);
  const r=await ghApi(g,'data');if(!r.ok)throw new Error(r.status===401?'The old token no longer works.':'Could not read the old data ('+r.status+').');
  const files=(await r.json()).filter(f=>/^\d{4}-\d{2}-\d{2}\.json$/.test(f.name));let n=0;
  for(const f of files){msg.textContent=`Moving ${n+1} of ${files.length}…`;
   const j=await (await ghApi(g,'data/'+f.name)).json(),s=JSON.parse(b64d(j.content));
   await sbRest('snapshots?on_conflict=alliance_id,date',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
    body:JSON.stringify({alliance_id:c.a,date:s.date||f.name.slice(0,10),players:sbClean(s.players||[]),log:s.log||[],aliases:s.aliases||null,updated_by:c.who})});n++;}
  const now=await sbRest(`snapshots?select=date&alliance_id=eq.${c.a}`);
  msg.textContent=`Done: moved ${n} dates from the old data. The server now has ${now.length} dates.`;$('#mvpw').value='';
  await sync();}
 catch(e){msg.textContent=e.message;}
 btn.disabled=false;}
if(SB_ON&&$('#acclist')){$('#accwait').onclick=accAct;$('#acclist').onclick=accAct;$('#acccan').onchange=accCan;$('#mvgo').onclick=moveOld;}
