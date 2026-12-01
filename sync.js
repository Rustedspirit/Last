/* sync.js: GitHub cloud sync with the PRIVATE data repo (one small file per snapshot, data/YYYY-MM-DD.json).
   The token is kept in this browser only. The public site never contains player data.
   View-only mode (cfg.ro): downloads from the repo, never uploads or deletes. */
const DEFAULT_REPO='Rustedspirit/Last_data'; // private data repo (the name only, no secrets)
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
 t.textContent=!c?'Local only':state==='busy'?'Syncing…':state==='err'?'Sync failed':state!=='ok'?'Connected':(c.ro?'View only · ':'Synced · ')+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});}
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
   const d=await ghApi(c,`data/${t.date}.json`,{method:'DELETE',body:JSON.stringify({message:`Delete ${t.date}`,sha:remote.get(t.date)})});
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
  if(!c.ro){for(const l of local){if(!(l.dirty||!l.sha||!remote.has(l.date)))continue;
   const body={message:`Update ${l.date}`,content:b64e(JSON.stringify({date:l.date,players:l.players.map(({name,power,kills,cats})=>({name,power,kills,cats}))}))};
   if(remote.has(l.date))body.sha=remote.get(l.date);
   const w=await ghApi(c,`data/${l.date}.json`,{method:'PUT',body:JSON.stringify(body)});
   if(!w.ok)throw new Error(w.status===404||w.status===403?'The token cannot write to this repo (needs Contents: read and write, or tick View only)':`Could not save ${l.date} (${w.status})`);
   l.sha=(await w.json()).content.sha;l.dirty=false;await putSnap(l,true);up++;}}
  else{ // view only: drop local snapshots that no longer exist in the repo
   for(const l of local)if(l.sha&&!remote.has(l.date)){await tx('readwrite',s=>s.delete(l.date));down++;}}
  if(up||down){resetSel=true;window.dispatchEvent(new Event('datachanged'));}
  setGh(`Synced ${new Date().toLocaleTimeString()} · ${up} uploaded, ${down} downloaded`+(c.ro?' · view only':''),'ok');
 }catch(e){setGh('Sync failed: '+e.message,'err');}
 syncing=false;}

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
async function tryUnlock(u,pw){
 try{const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB(u.iv)},await pwKey(pw,fromB(u.salt),u.iter||PW_ITER),fromB(u.ct));
  const j=JSON.parse(new TextDecoder().decode(pt));
  localStorage.setItem('ghcfg',JSON.stringify({repo:j.r,token:j.t,ro:false,pw:true}));return true;}
 catch(e){return false;}}
// on start: not connected but the site has an unlock.json → show the password box
async function checkLock(){
 if(GH()){$('#lockcard').hidden=true;return;}
 const u=await getUnlock();$('#lockcard').hidden=!u;if(!u)return;
 const go=async()=>{const pw=$('#lockpw').value;if(!pw)return;$('#lockgo').disabled=true;$('#lockmsg').textContent='Unlocking…';
  if(await tryUnlock(u,pw)){$('#lockcard').hidden=true;$('#lockpw').value='';toast('Unlocked. This device now syncs by itself.');sync();}
  else $('#lockmsg').textContent='Wrong password.';
  $('#lockgo').disabled=false;};
 $('#lockgo').onclick=go;$('#lockpw').onkeydown=e=>{if(e.key==='Enter')go();};}
