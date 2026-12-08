/* core.js: shared helpers, on-device storage (IndexedDB), name matching helpers, sort controls.
   Loaded first; every other file uses these. */
const APP_VERSION='1.0';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'–';
const sgn=n=>Number.isFinite(n)?(n>0?'+':'')+fmt(n):'–';
const short=n=>{if(!Number.isFinite(n))return '–';const a=Math.abs(n),s=n<0?'-':'';
 return a>=1e9?s+(a/1e9).toFixed(2)+'B':a>=1e6?s+(a/1e6).toFixed(2)+'M':a>=1e4?s+(a/1e3).toFixed(1)+'K':s+fmt(a);};
const pct=(d,base)=>Number.isFinite(d)&&base>0?d/base*100:NaN;
const fpct=n=>Number.isFinite(n)?(n>0?'+':'')+n.toFixed(1)+'%':'–';
// coloured change pill
const dl=(n,txt)=>`<span class="pill ${n>0?'pos':n<0?'neg':'zero'}">${txt??sgn(n)}</span>`;
const CATS=['Structure','Tech','Troop','Hero','Mod Vehicle'];
let resetSel=true,SN=[];

/* ---------- storage (IndexedDB) ---------- */
let _db;
function db(){return _db||(_db=new Promise((res,rej)=>{const r=indexedDB.open('alliance',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('snaps',{keyPath:'date'});
 r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}));}
async function tx(mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction('snaps',mode);const o=fn(t.objectStore('snaps'));
 t.oncomplete=()=>res(o&&o.result);t.onerror=()=>rej(t.error);});}
const allSnaps=async()=>((await tx('readonly',s=>s.getAll()))||[]).sort((a,b)=>a.date<b.date?-1:1);
// every change made on this device is signed with the officer's name (see who() in sync.js)
const putSnap=(x,clean,what)=>{if(!clean){x.dirty=true;
  x.log=[...(x.log||[]),{by:who(true)||'?',at:new Date().toISOString(),what:what||'Edited'}].slice(-30);queueSync();}
 return tx('readwrite',s=>s.put(x));};
const delSnap=d=>{if(GH()&&!GH().ro){setTombs([...tombs().filter(t=>t.date!==d),{date:d,by:who(true)||'?'}]);queueSync();}return tx('readwrite',s=>s.delete(d));};
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist();}catch(e){}

/* ---------- name helpers ---------- */
const norm=s=>{const n=String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');return n||String(s||'').trim().toLowerCase();};
function lev(a,b){const m=a.length,n=b.length;if(!m||!n)return Math.max(m,n);
 let p=Array.from({length:n+1},(_,i)=>i);
 for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c;}
 return p[n];}
const sim=(a,b)=>{a=norm(a);b=norm(b);const L=Math.max(a.length,b.length);return L?1-lev(a,b)/L:0;};

// arena power as the game shows it: "218.1M" -> 218100000. Returns NaN when the text has no such number.
const UNIT={K:1e3,M:1e6,B:1e9};
function arenaNum(t){
 t=String(t||'').replace(/(\d)[oO]/g,'$10').replace(/[oO](\d)/g,'0$1');
 let m=[...t.matchAll(/(\d{1,3})\s?[.,·]\s?(\d)\s?([KMB])/gi)].pop();
 if(m)return Math.round(parseFloat(m[1]+'.'+m[2])*UNIT[m[3].toUpperCase()]);
 m=[...t.matchAll(/(?:^|[^\d])(\d{2,4})\s?([KMB])\b/gi)].pop(); // dot not seen: 2181M is 218.1M
 if(m)return Math.round(parseInt(m[1],10)/10*UNIT[m[2].toUpperCase()]);
 return NaN;}
// a power number typed by hand: "85.2M", "1B", "850k" or in full "85,200,000"
function typedPower(t){t=String(t||'').trim().replace(/,/g,'');const m=t.match(/^(\d+(?:\.\d+)?)\s*([KMB])$/i);
 if(m)return Math.round(parseFloat(m[1])*UNIT[m[2].toUpperCase()]);return /^\d+$/.test(t)?parseInt(t,10):NaN;}
/* ---------- learned names ----------
   When a name is corrected (edited on the review screen, "I misread" choice, or Rename in Players),
   the app remembers it in snapshot.aliases: {misread name (norm): {to: correct name, at: time}}.
   Aliases travel with the snapshots to the private data repo, so every logged-in phone learns them.
   They are followed only from older to newer corrections, so renaming back and forth can't loop.
   The newest entry for a name wins; an entry with an empty "to" means the link was removed (Manage > Players > Saved name links). */
function learnedNames(snaps,keepRemoved){const a={};
 snaps.forEach(s=>Object.entries(s.aliases||{}).forEach(([k,v])=>{if(v&&(!a[k]||a[k].at<v.at))a[k]=v;}));
 if(!keepRemoved)Object.keys(a).forEach(k=>{if(!a[k].to)delete a[k];});return a;}
function resolveName(a,n){let at='';for(let i=0;i<10;i++){const v=a[norm(n)];if(!v||v.at<=at)break;n=v.to;at=v.at;}return n;}
// adds misread → correct pairs to a snapshot (changes it in place); "from" keeps the name as it was read, for the list in Manage > Players
function addAliases(s,pairs){const at=new Date().toISOString();
 pairs.forEach(([from,to])=>{if(!from||!to||norm(from)===norm(to))return;s.aliases={...(s.aliases||{}),[norm(from)]:{to,at,from}};});return s;}
// removes a saved link (an empty "to" newer than the old entry hides it everywhere)
function dropAlias(s,key){s.aliases={...(s.aliases||{}),[key]:{to:'',at:new Date().toISOString()}};return s;}

/* ---------- small settings store ---------- */
const pref=(k,def)=>{try{const v=localStorage.getItem('at_'+k);return v==null?def:JSON.parse(v);}catch(e){return def;}};
const setPref=(k,v)=>{try{localStorage.setItem('at_'+k,JSON.stringify(v));}catch(e){}};

/* ---------- sorting (used by Manage > Players) ----------
   state = {k: column key, d: -1 high→low / 1 low→high}. Blank values always go last. */
function sortRows(rows,k,d){return rows.sort((x,y)=>{const u=x[k],v=y[k];
 if(typeof u==='string'||typeof v==='string')return d*String(u??'').localeCompare(String(v??''),undefined,{sensitivity:'base'});
 const fu=Number.isFinite(u),fv=Number.isFinite(v);if(!fu||!fv)return fu?-1:fv?1:0;return d*(u-v)||String(x.name).localeCompare(String(y.name));});}
function sortBarHTML(st,opts){
 const txt=st.k==='name'?['Z → A','A → Z']:['High → Low','Low → High'];
 return `<div class="sortbar"><span class="lab">Sort by</span><select data-sk>${opts.map(o=>`<option value="${o.k}"${o.k===st.k?' selected':''}>${esc(o.label)}</option>`).join('')}</select>
 <div class="seg"><button data-sd="-1" class="${st.d<0?'on':''}">${txt[0]}</button><button data-sd="1" class="${st.d>0?'on':''}">${txt[1]}</button></div></div>`;}
// wires a sort bar container and a table container; onChange redraws
function bindSort(bar,table,st,save,onChange){
 const set=(k,d)=>{st.k=k;st.d=d;setPref(save,st);onChange();};
 bar.addEventListener('change',e=>{if(e.target.dataset.sk!=null)set(e.target.value,e.target.value==='name'?1:-1);});
 bar.addEventListener('click',e=>{const b=e.target.closest('[data-sd]');if(b)set(st.k,+b.dataset.sd);});
 table.addEventListener('click',e=>{const th=e.target.closest('th[data-k]');if(!th)return;e.stopPropagation();
  const k=th.dataset.k;set(k,st.k===k?-st.d:(k==='name'?1:-1));},true);}
// table header cell with sort arrow
const thS=(st,k,label,cls='')=>`<th data-k="${k}" class="${cls}${st.k===k?' on':''}">${label}${st.k===k?`<span class="ar">${st.d<0?'▼':'▲'}</span>`:''}</th>`;
