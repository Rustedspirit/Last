/* sync.js: GitHub cloud sync with the private data repo (one small file per snapshot, data/YYYY-MM-DD.json).
   The token is kept in this browser only.
   View-only mode (cfg.ro): downloads from the repo, never uploads or deletes.
   Public view: after each sync with write access, a read-only copy of all snapshots is written to
   public.json in the public site repo. Visitors who are not logged in load that file. */
const DEFAULT_REPO='Rustedspirit/Last_data'; // private data repo (the name only, no secrets)
const PUB_REPO='Rustedspirit/Last',PUB_FILE='public.json'; // public site repo; holds the read-only copy
const canEdit=()=>{const c=GH();return !!(c&&!c.ro);};
// the officer's name, saved on this device and put on every change they make. ask=true asks once if missing.
function who(ask){const c=GH();if(!c)return '';
 if(!c.who&&ask){const n=(prompt('Your name? It is shown on every change you make.')||'').trim().slice(0,30);if(n)setWho(n);return n;}
 return c.who||'';}
// call before any change: asks for the name if this device has none; false = do not make the change
function needWho(){if(!canEdit()||who(true))return true;alert('Your name is required to make changes. It is shown on every change you make.');return false;}
function setWho(n){const c=GH();if(!c)return;c.who=String(n).trim().slice(0,30);try{localStorage.setItem('ghcfg',JSON.stringify(c));}catch(e){}}
const GH=()=>{try{return JSON.parse(localStorage.getItem('ghcfg')||'null');}catch(e){return null;}};
const tombs=()=>{try{return JSON.parse(localStorage.getItem('ghtomb')||'[]');}catch(e){return [];}};
const setTombs=a=>{try{localStorage.setItem('ghtomb',JSON.stringify(a));}catch(e){}};
const b64e=s=>btoa(unescape(encodeURIComponent(s))),b64d=s=>decodeURIComponent(escape(atob(s.replace(/\s/g,''))));
const ghApi=(c,path,opt={})=>fetch(`https://api.github.com/repos/${c.repo}/contents/${path}`,{cache:'no-store',...opt,headers:{Authorization:'Bearer '+c.token,Accept:'application/vnd.github+json',...(opt.headers||{})}});
let syncing=false,syncTimer=null;
// status shown in the Data tab and in the header pill
function setGh(m,state){
 const e=$('#ghstat');if(e)e.textContent=m;
 const p=$('#syncpill'),t=$('#synctx');if(!p)return;
 const c=GH();p.className='syncpill '+(state||'');
 t.textContent=!c?'Public view':state==='busy'?'Syncing…':state==='err'?'Sync failed':state!=='ok'?'Connected':(c.ro?'View only · ':'Synced · ')+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});}
function queueSync(){if(!GH())return;clearTimeout(syncTimer);syncTimer=setTimeout(()=>sync(),1500);}
async function sync(){
 const c=GH();if(!c){setGh('Not connected.');return;}if(syncing)return;syncing=true;setGh('Syncing…','busy');
 try{
  const r=await ghApi(c,'data'),remote=new Map();
  if(r.status===404){const rr=await fetch(`https://api.github.com/repos/${c.repo}`,{headers:{Authorization:'Bearer '+c.token}});
   if(!rr.ok)throw new Error('Repo not found, or the token cannot access it');}
  else if(r.status===401)throw new Error('Token rejected (expired or wrong)');
  else if(!r.ok)throw new Error('GitHub error '+r.status);
  else (await r.json()).forEach(f=>{const m=f.name.match(/^(\d{4}-\d{2}-\d{2})\.json$/);if(m)remote.set(m[1],f.sha);});
  if(!c.ro){for(const t of tombs()){if(remote.has(t.date)){
   const d=await ghApi(c,`data/${t.date}.json`,{method:'DELETE',body:JSON.stringify({message:`Delete ${t.date} by ${t.by||who()||'?'}`,sha:remote.get(t.date)})});
   if(!d.ok&&d.status!==404)throw new Error('Could not delete '+t.date);remote.delete(t.date);}}}
  setTombs([]);
  const local=await allSnaps();let up=0,down=0;
  for(const [date,sha] of remote){const l=local.find(x=>x.date===date);
   if(l&&l.sha===sha)continue;
   if(l&&l.dirty&&!c.ro)continue; // our edit wins, uploaded below
   const g=await ghApi(c,`data/${date}.json`);if(!g.ok)throw new Error('Could not read '+date);
   const j=await g.json(),s=JSON.parse(b64d(j.content));
   if(l)s.players.forEach(p=>{const o=l.players.find(q=>norm(q.name)===norm(p.name));if(o&&o.img)p.img=o.img;}); // keep local name images
   s.sha=j.sha;s.dirty=false;await putSnap(s,true);down++;}
  if(!c.ro)for(const l of local)if(l.pub&&!remote.has(l.date)){await tx('readwrite',s=>s.delete(l.date));down++;} // public copy only, not in the repo
  if(!c.ro){for(const l of local){if(l.pub||!(l.dirty||!l.sha||!remote.has(l.date)))continue;
   const last=(l.log||[]).slice(-1)[0];
   const body={message:`Update ${l.date}`+(last?` by ${last.by}: ${last.what}`:''),content:b64e(JSON.stringify({date:l.date,players:l.players.map(({name,power,kills,cats,arena1v1,arena3v3,arena3v3f})=>({name,power,kills,cats,arena1v1,arena3v3,arena3v3f})),log:l.log||[],aliases:l.aliases,notSame:l.notSame}))}; // arena, learned names and "not the same" duplicate answers only go to the private repo
   if(remote.has(l.date))body.sha=remote.get(l.date);
   const w=await ghApi(c,`data/${l.date}.json`,{method:'PUT',body:JSON.stringify(body)});
   if(!w.ok)throw new Error(w.status===404||w.status===403?'The token cannot write to this repo (needs Contents: read and write, or tick View only)':`Could not save ${l.date} (${w.status})`);
   l.sha=(await w.json()).content.sha;l.dirty=false;await putSnap(l,true);up++;}}
  else{ // view only: drop local snapshots that no longer exist in the repo
   for(const l of local)if((l.sha||l.pub)&&!remote.has(l.date)){await tx('readwrite',s=>s.delete(l.date));down++;}}
  if(up||down){resetSel=true;window.dispatchEvent(new Event('datachanged'));}
  const pub=c.ro?'':await publish(c);
  setGh(`Synced ${new Date().toLocaleTimeString()} · ${up} uploaded, ${down} downloaded`+(c.ro?' · view only':'')+pub,'ok');
 }catch(e){setGh('Sync failed: '+e.message,'err');}
 syncing=false;}

/* ---------- public read-only copy ----------
   Only name, power, kills and categories go public. Arena power (arena1v1, arena3v3 and its F1-F3 parts arena3v3f) is login-only and never goes here.
   Written only when it changed. */
async function publish(c){
 try{
  const snaps=(await allSnaps()).filter(x=>!x.pub).map(x=>({date:x.date,players:x.players.map(({name,power,kills,cats})=>({name,power,kills,cats})),log:x.log||[]}));
  const text=JSON.stringify({v:1,snaps});
  const api=`https://api.github.com/repos/${PUB_REPO}/contents/${PUB_FILE}`,h={Authorization:'Bearer '+c.token,Accept:'application/vnd.github+json'};
  const g=await fetch(api,{cache:'no-store',headers:h});let sha;
  if(g.ok){const j=await g.json();sha=j.sha;if(j.content&&b64d(j.content)===text)return '';}
  else if(g.status!==404)return ' · public copy not updated (the alliance token has no access to '+PUB_REPO+')';
  const w=await fetch(api,{method:'PUT',headers:h,body:JSON.stringify({message:'Update public view',content:b64e(text),...(sha?{sha}:{})})});
  return w.ok?' · public view updated':' · public copy not updated (the alliance token needs Contents: Read and write on '+PUB_REPO+')';
 }catch(e){return ' · public copy not updated';}}
// visitors who are not logged in: load the public copy (replaces earlier public copies on this device)
async function loadPublic(){
 if(GH())return;
 let j;try{const r=await fetch(PUB_FILE+'?v='+Date.now(),{cache:'no-store'});if(!r.ok)return;j=await r.json();}catch(e){return;}
 if(!j||!Array.isArray(j.snaps))return;
 const local=await allSnaps(),dates=new Set(j.snaps.map(x=>x.date));let n=0;
 for(const l of local)if(l.pub&&!dates.has(l.date)){await tx('readwrite',s=>s.delete(l.date));n++;}
 for(const x of j.snaps){const l=local.find(y=>y.date===x.date);
  if(l&&!l.pub)continue; // this device's own data wins
  if(l&&JSON.stringify([l.players,l.log])===JSON.stringify([x.players,x.log]))continue;
  await putSnap({date:x.date,players:x.players,log:x.log||[],pub:true},true);n++;}
 if(n){resetSel=true;window.dispatchEvent(new Event('datachanged'));}}

/* ---------- setup links ----------
   A setup link is the site address plus #setup=<code>. The part after # never leaves the phone
   (it is not sent to GitHub Pages), and the app removes it from the address bar right away. */
const b64u=s=>b64e(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64u=s=>b64d(s.replace(/-/g,'+').replace(/_/g,'/'));
function makeSetupLink(token,ro){return location.origin+location.pathname+'#setup='+b64u(JSON.stringify({r:GH()?.repo||DEFAULT_REPO,t:token,ro:!!ro}));}
// takes a full link or just the code; returns true when it connected this device
function useSetup(text){
 const m=String(text||'').match(/setup=([\w-]+)/);if(!m)return false;
 let j;try{j=JSON.parse(unb64u(m[1]));}catch(e){return false;}
 if(!j||!j.t||!/^[\w.-]+\/[\w.-]+$/.test(j.r||''))return false;
 try{localStorage.setItem('ghcfg',JSON.stringify({repo:j.r,token:j.t,ro:!!j.ro}));}catch(e){return false;}
 return true;}
function toast(m){const t=document.createElement('div');t.className='toast';t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),3500);}

/* ---------- alliance password ----------
   unlock.json (in the public repo) holds the alliance token encrypted with the alliance password
   (PBKDF2 600,000 rounds + AES-GCM). Without the password it is unreadable. */
const PW_ITER=600000;
const toB=u=>btoa(String.fromCharCode(...u)),fromB=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function pwKey(pw,salt,iter){const b=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function makeUnlock(token,pw,repo){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await pwKey(pw,salt,PW_ITER),new TextEncoder().encode(JSON.stringify({r:repo,t:token}))));
 return {v:1,iter:PW_ITER,salt:toB(salt),iv:toB(iv),ct:toB(ct)};}
async function getUnlock(){try{const r=await fetch('unlock.json?v='+Date.now(),{cache:'no-store'});return r.ok?await r.json():null;}catch(e){return null;}}
// returns true when the password opened it and this device is now connected
async function tryUnlock(u,pw,name){
 try{const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB(u.iv)},await pwKey(pw,fromB(u.salt),u.iter||PW_ITER),fromB(u.ct));
  const j=JSON.parse(new TextDecoder().decode(pt));
  localStorage.setItem('ghcfg',JSON.stringify({repo:j.r,token:j.t,ro:false,pw:true,who:name}));return true;}
 catch(e){return false;}}
// Log out: forgets the login on this device only and goes back to the public view.
// Snapshots saved on this phone and in the data repo are kept; changes not yet synced are sent first.
async function logout(){
 const c=GH();if(!c)return;
 const pending=async()=>tombs().length||(await allSnaps()).some(s=>!s.pub&&(s.dirty||!s.sha));
 if(!c.ro&&await pending()){await sync();
  if(await pending()&&!confirm('Some changes on this phone are not synced yet. They stay saved on this phone and will sync after you log in again. Log out anyway?'))return;}
 else if(!confirm('Log out on this phone? You will see the public view until you log in again.'))return;
 try{if(c.who)localStorage.setItem('at_lastwho',JSON.stringify(c.who));localStorage.removeItem('ghcfg');}catch(e){}
 location.replace(location.pathname+location.search);}
// viewers see the data but not the upload and edit controls
function setMode(){document.body.classList.toggle('viewer',!canEdit());}
// on start: not connected but the site has an unlock.json → show the officer login
async function checkLock(){
 setMode();
 if(GH()){$('#lockcard').hidden=true;return;}
 const u=await getUnlock();$('#lockcard').hidden=!u;if(!u)return;
 const go=async()=>{const pw=$('#lockpw').value,name=$('#lockname').value.trim().slice(0,30);
  if(!name){$('#lockmsg').textContent='Enter your username.';return;}if(!pw)return;$('#lockgo').disabled=true;$('#lockmsg').textContent='Unlocking…';
  if(await tryUnlock(u,pw,name)){$('#lockcard').hidden=true;$('#lockpw').value='';setMode();toast('Logged in. You can now upload and change data.');sync();}
  else $('#lockmsg').textContent='Wrong password.';
  $('#lockgo').disabled=false;};
 $('#lockgo').onclick=go;$('#lockpw').onkeydown=e=>{if(e.key==='Enter')go();};}
