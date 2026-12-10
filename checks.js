/* checks.js: officer checks inside Manage (logged-in players only), each where it is used:
   - Manage > Upload, under the upload: Who's missing = saved players who are not in a picked date yet
     (the date just saved, after an upload).
   - Manage > Players, views next to "All players":
     Inactive = players whose power and kills have not gone up in their last 2 or more captures.
     Duplicates = two saved names that are probably one person (like "2 STINKY001" and "STINKY001"),
     merged with mergePlayer() from players.js. "Not the same" answers are kept in snapshot.notSame and sync privately.
   - Manage > Data: Export one date, or every date, as a CSV spreadsheet (includes arena power). */
let ckDate=null,ckMsg='',pView='all';
const ckDay=d=>{const x=new Date(d+'T00:00');return isNaN(x)?d:x.toLocaleDateString([],{month:'short',day:'numeric'});};

// every saved player: their captures in date order (one entry per date they appear on)
function ckHistory(S){const h=new Map();
 S.forEach(s=>s.players.forEach(p=>{const k=norm(p.name);(h.get(k)||h.set(k,[]).get(k)).push({...p,date:s.date});}));
 return h;}

// Upload pane: who's missing for the picked date (newest by default)
async function renderMissing(){
 SN=await allSnaps();const box=$('#ckmissbox');
 if(!SN.length){box.innerHTML='';return;}
 const ds=SN.map(s=>s.date);if(!ds.includes(ckDate))ckDate=ds[ds.length-1];
 box.innerHTML=missingHTML(ckHistory(SN));}
// Players pane: counts on the view buttons, and the Inactive or Duplicates view when one is open (SN is fresh from renderPlayers)
function renderPlayerChecks(){
 const H=ckHistory(SN),I=SN.length?inactiveList(H):[],D=dupPairs(H);
 $('#pvin').textContent=I.length?`(${I.length})`:'';$('#pvdu').textContent=D.length?`(${D.length})`:'';
 document.querySelectorAll('#pviews button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===pView)));
 $('#pvall').hidden=pView!=='all';$('#pvcheck').hidden=pView==='all';
 $('#pvcheck').innerHTML=pView==='inactive'?inactiveHTML(I):pView==='dups'?dupHTML(H,D):'';}
$('#pviews').addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(!b)return;pView=b.dataset.v;ckMsg='';renderPlayerChecks();});
// Data pane
async function renderExport(){SN=await allSnaps();$('#ckexpbox').innerHTML=SN.length?exportHTML():'';}

/* ---------- who's missing ---------- */
function missingFor(H,date){
 return [...H.values()].filter(h=>!h.some(x=>x.date===date)).map(h=>{const l=h[h.length-1];
  const P=[...h].reverse().find(x=>Number.isFinite(x.power));return {name:l.name,last:l.date,power:P?P.power:NaN};})
  .sort((a,b)=>a.last<b.last?1:a.last>b.last?-1:String(a.name).localeCompare(String(b.name)));}
function missingHTML(H){
 const ds=SN.map(s=>s.date),m=missingFor(H,ckDate),n=(SN.find(s=>s.date===ckDate)||{players:[]}).players.length;
 return `<div class="card" id="ckmiss"><div class="ch-h"><h3>Who’s missing</h3><span class="mu small">${n} saved on this date</span></div>
  <div class="row"><label for="ckdate" class="mu">Date</label><select id="ckdate">${[...ds].reverse().map(d=>`<option value="${d}"${d===ckDate?' selected':''}>${ckDay(d)}</option>`).join('')}</select></div>
  ${m.length?`<div class="mu small">${m.length} saved player${m.length>1?'s are':' is'} not in ${ckDay(ckDate)} yet. Newest seen first; players near the bottom may have left.</div>
   <div class="cklist">${m.map(p=>`<div class="ckr"><b>${esc(p.name)}</b><span class="tag">last seen ${ckDay(p.last)}</span><span class="ckv">${short(p.power)}</span></div>`).join('')}</div>`
  :`<div class="mu small">Everyone saved is in ${ckDay(ckDate)}.</div>`}</div>`;}
// one line for the Upload screen after a save
async function missingAfterSave(date){
 const S=await allSnaps(),m=missingFor(ckHistory(S),date);if(!m.length)return '';
 return ` ${m.length} saved player${m.length>1?'s are':' is'} not in this date yet.`;}

/* ---------- inactive ----------
   For each player, the last date power or kills went up. Captures after that date where a number could be
   compared (the player already had that number before) are counted; 2 or more means no growth lately. */
function inactiveList(H){
 const out=[];
 for(const h of H.values()){
  let grew=h[0].date,cnt=0,stats={power:null,kills:null};
  for(const x of h){let up=false,cmp=false;
   for(const k of ['power','kills']){if(!Number.isFinite(x[k]))continue;
    if(stats[k]!=null){cmp=true;if(x[k]>stats[k])up=true;}stats[k]=x[k];}
   if(up){grew=x.date;cnt=0;}else if(cmp)cnt++;}
  if(cnt>=2){const l=h[h.length-1];out.push({name:l.name,since:grew,cnt,last:l.date,power:stats.power,kills:stats.kills});}}
 const newest=SN[SN.length-1].date;
 return out.sort((a,b)=>(b.last===newest)-(a.last===newest)||b.cnt-a.cnt||String(a.name).localeCompare(String(b.name)));}
function inactiveHTML(L){
 const newest=SN[SN.length-1].date;
 return `<div class="card" id="ckinact"><div class="ch-h"><h3>Inactive check</h3><span class="mu small">${L.length} flagged</span></div>
  <div class="mu small">Power and kills have not gone up in the player’s last 2 or more captures. Uploading the same screenshots twice can make someone look inactive.</div>
  ${L.length?`<div class="cklist">${L.map(p=>`<div class="ckr"><b>${esc(p.name)}</b>${p.last===newest?'':`<span class="tag">last seen ${ckDay(p.last)}</span>`}
   <span class="ckv">${short(p.power)} · ${short(p.kills)} kills</span><span class="cks">No growth since ${ckDay(p.since)} · ${p.cnt} captures</span></div>`).join('')}</div>`
  :'<div class="mu small" style="margin-top:6px">Nobody flagged. Everyone grew in at least one of their last 2 captures.</div>'}</div>`;}

/* ---------- possible duplicates ----------
   Two names are suggested when one contains the other (STINKY001 / 2STINKY001) or they are close (most letters the same),
   and they were never saved on the same date (two names on one date are usually two people). */
const ckPair=(a,b)=>[a,b].sort().join('|');
function notSame(){const n={};SN.forEach(s=>Object.assign(n,s.notSame||{}));return n;}
function dupPairs(H){
 const ks=[...H.keys()],ns=notSame(),out=[];
 const dates=new Map(ks.map(k=>[k,new Set(H.get(k).map(x=>x.date))]));
 for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++){const a=ks[i],b=ks[j];
  if(ns[ckPair(a,b)])continue;
  const short_=a.length<b.length?a:b,long_=short_===a?b:a;
  const contains=short_.length>=3&&long_.includes(short_),close=Math.min(a.length,b.length)>=4&&sim(a,b)>=.75;
  if(!contains&&!close)continue;
  if([...dates.get(a)].some(d=>dates.get(b).has(d)))continue;
  // suggest keeping the name seen most recently, then the one with more captures
  const ha=H.get(a),hb=H.get(b),la=ha[ha.length-1].date,lb=hb[hb.length-1].date;
  const keepA=la!==lb?la>lb:ha.length!==hb.length?ha.length>hb.length:a.length>=b.length;
  out.push({a,b,keep:keepA?a:b,score:contains?1:sim(a,b)});}
 return out.sort((x,y)=>y.score-x.score);}
function dupHTML(H,P){
 const info=k=>{const h=H.get(k),l=h[h.length-1],pw=[...h].reverse().find(x=>Number.isFinite(x.power));
  return {name:l.name,last:l.date,n:h.length,power:pw?pw.power:NaN};};
 return `<div class="card" id="ckdup"><div class="ch-h"><h3>Possible duplicates</h3><span class="mu small">${P.length} pair${P.length===1?'':'s'}</span></div>
  <div class="mu small">Names that look like one person saved twice, never on the same date. Tap the name to keep: the other one’s numbers move to it and the reader learns the link. The suggested name to keep is highlighted.</div>
  ${P.length?`<div class="row"><button class="p" data-dall="1">Merge all ${P.length} (keep highlighted names)</button></div>`+P.map(p=>{const A=info(p.a),B=info(p.b);
   const btn=(k,x)=>`<button class="g ckk${k===p.keep?' sug':''}" data-dkeep="${esc(k)}" data-dfrom="${esc(k===p.a?p.b:p.a)}"><b>Keep ${esc(x.name)}</b><span>${x.n} date${x.n>1?'s':''} · last ${ckDay(x.last)} · ${short(x.power)}</span></button>`;
   return `<div class="ckd">${btn(p.a,A)}${btn(p.b,B)}<button class="g ckno" data-dno="${esc(ckPair(p.a,p.b))}">Not the same</button></div>`;}).join('')
  :'<div class="mu small" style="margin-top:6px">No likely duplicates.</div>'}
  <div class="mu small" id="ckmsg">${esc(ckMsg)}</div></div>`;}

/* ---------- export ---------- */
function exportHTML(){
 const ds=SN.map(s=>s.date);
 return `<div class="card" id="ckexp"><h3>Export spreadsheet (CSV)</h3>
  <div class="mu small">Opens in Excel, Numbers or Google Sheets. Includes arena power, so share it only with officers.</div>
  <div class="row"><select id="ckxd">${[...ds].reverse().map(d=>`<option value="${d}">${ckDay(d)}</option>`).join('')}<option value="all">All dates</option></select>
   <button class="g" data-xcsv="1">Download CSV</button></div>
  <label class="chk"><input type="checkbox" id="ckfill"> Fill blanks with each player’s newest earlier number (adds a “from” date column)</label></div>`;}
const csvCell=v=>{v=v==null||(typeof v==='number'&&!Number.isFinite(v))?'':String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
function csvFor(date,fill){
 const head=['Date','Name','Power','Kills',...CATS,'Arena 1v1','Arena 3v3','3v3 F1','3v3 F2','3v3 F3'];if(fill)head.push('Older numbers from');
 const rows=[head],H=ckHistory(SN);
 for(const s of SN){if(date!=='all'&&s.date!==date)continue;
  const ps=[...s.players].sort((a,b)=>(Number.isFinite(b.power)?b.power:-1)-(Number.isFinite(a.power)?a.power:-1)||String(a.name).localeCompare(String(b.name)));
  for(const p0 of ps){let p={...p0},from=new Set();
   if(fill){const h=H.get(norm(p.name))||[];
    const back=(ok,set)=>{if(ok(p))return;const o=[...h].reverse().find(x=>x.date<s.date&&ok(x));if(o){set(o);from.add(o.date);}};
    back(x=>Number.isFinite(x.power),o=>p.power=o.power);back(x=>Number.isFinite(x.kills),o=>p.kills=o.kills);
    back(x=>Array.isArray(x.cats)&&x.cats.length===5,o=>p.cats=o.cats);back(x=>Number.isFinite(x.arena1v1),o=>p.arena1v1=o.arena1v1);
    back(x=>Number.isFinite(x.arena3v3),o=>{p.arena3v3=o.arena3v3;p.arena3v3f=o.arena3v3f;});}
   const c=Array.isArray(p.cats)?p.cats:[],f=Array.isArray(p.arena3v3f)?p.arena3v3f:[];
   const r=[s.date,p.name,p.power,p.kills,...CATS.map((_,i)=>c[i]),p.arena1v1,p.arena3v3,f[0],f[1],f[2]];
   if(fill)r.push([...from].sort().join(' '));rows.push(r);}}
 return '﻿'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';}
function downloadCSV(){
 const d=$('#ckxd').value,fill=$('#ckfill').checked,blob=new Blob([csvFor(d,fill)],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`alliance-${d==='all'?'all-dates':d}.csv`;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}

/* ---------- events ---------- */
$('#ckmissbox').addEventListener('change',e=>{if(e.target.id==='ckdate'){ckDate=e.target.value;renderMissing();}});
$('#ckexpbox').addEventListener('click',e=>{if(e.target.closest('[data-xcsv]'))downloadCSV();});
$('#pvcheck').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
 if(!(b.dataset.dkeep||b.dataset.dno||b.dataset.dall))return;
 if(!needWho())return;
 const H=ckHistory(SN),nm=k=>{const h=H.get(k);return h?h[h.length-1].name:k;};
 if(b.dataset.dno){const L=SN[SN.length-1];L.notSame={...(L.notSame||{}),[b.dataset.dno]:new Date().toISOString()};
  const [x,y]=b.dataset.dno.split('|');await putSnap(L,false,`Marked ${nm(x)} and ${nm(y)} as different players`);ckMsg='';}
 else if(b.dataset.dkeep){const to=b.dataset.dkeep,from=b.dataset.dfrom;
  if(!confirm(`Merge “${nm(from)}” into “${nm(to)}” on all dates?`))return;
  await mergePlayer(from,to,'all');ckMsg=`Merged ${nm(from)} into ${nm(to)}.`;}
 else{const P=dupPairs(H);if(!confirm(`Merge ${P.length} pair${P.length>1?'s':''}, keeping the highlighted names?\n\n`+P.map(p=>`${nm(p.a===p.keep?p.b:p.a)} → ${nm(p.keep)}`).join('\n')))return;
  // a name may be in two pairs: follow earlier merges so nothing is merged twice
  const gone={},res=k=>{while(gone[k])k=gone[k];return k;};let n=0;
  for(const p of P){const to=res(p.keep),from=res(p.keep===p.a?p.b:p.a);if(to===from)continue;
   if(await mergePlayer(from,to,'all')){gone[from]=to;n++;}}
  ckMsg=`Merged ${n} pair${n===1?'':'s'}.`;}
 resetSel=true;await renderPlayers();window.dispatchEvent(new Event('datachanged'));});
