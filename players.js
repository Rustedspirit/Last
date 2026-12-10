/* players.js: Manage > Players. Everyone ever saved, as a tidy card per player: power, kills, arena 1v1 and 3v3,
   and the 5 power categories. Each figure is the player's newest one; a small date shows when it is older than
   the newest saved date (Members screens give power only, Kills rankings give kills only).
   Options on each card: rename, edit stats, remove. Rename also teaches the importer the new name (see learned names in core.js).
   Edit changes one player's numbers on one saved date: power, kills, the 5 power categories, arena 1v1 and 3v3 (F1-F3).
   Arena numbers sync only to the private data repo (sync.js never puts them in public.json). */
const pSt=pref('psort',{k:'power',d:-1});
const P_OPTS=[{k:'power',label:'Power'},{k:'kills',label:'Kills'},{k:'a1',label:'Arena 1v1'},{k:'a3',label:'Arena 3v3'},{k:'name',label:'Name'}];
if(!P_OPTS.some(o=>o.k===pSt.k)){pSt.k='power';pSt.d=-1;} // older saved sorts (changes) no longer exist
let openP=new Set(),pRows=[],editP=null,editMsg=''; // editP: {key,date} of the player whose stats form is open
const nameOf=k=>(SN.flatMap(s=>s.players).find(p=>norm(p.name)===k)||{}).name;
const pDay=d=>{const x=new Date(d+'T00:00');return isNaN(x)?d:x.toLocaleDateString([],{month:'short',day:'numeric'});};

async function renderPlayers(){
 SN=await allSnaps();
 $('#psort').innerHTML=sortBarHTML(pSt,P_OPTS);
 if(!SN.length){$('#alist').innerHTML='';$('#pl2').innerHTML='<div class="card mu center" style="padding:14px">No data yet. Upload screenshots first.</div>';$('#pcount').textContent='';return;}
 const last=SN[SN.length-1],hist=new Map();
 SN.forEach(s=>s.players.forEach(p=>{const k=norm(p.name);(hist.get(k)||hist.set(k,[]).get(k)).push({...p,date:s.date});}));
 // newest saved figure of each kind, with the date it comes from
 const newest=(h,ok)=>{for(let i=h.length-1;i>=0;i--)if(ok(h[i]))return h[i];return null;};
 const fig=(h,k)=>{const r=newest(h,x=>Number.isFinite(x[k]));return r?{v:r[k],d:r.date}:{v:NaN,d:null};};
 pRows=[...hist.entries()].map(([k,h])=>{const p=h[h.length-1],P=fig(h,'power'),K=fig(h,'kills'),A1=fig(h,'arena1v1'),A3=fig(h,'arena3v3');
  const C=newest(h,x=>Array.isArray(x.cats)&&x.cats.length===5),F=A3.d&&h.find(x=>x.date===A3.d);
  return {key:k,name:p.name,inLast:p.date===last.date,date:p.date,
   power:P.v,pd:P.d,kills:K.v,kd:K.d,a1:A1.v,a1d:A1.d,a3:A3.v,a3d:A3.d,f3:F&&Array.isArray(F.arena3v3f)?F.arena3v3f:null,
   cats:C?C.cats:null,cd:C?C.date:null};});
 pRows.newest=last.date;
 $('#pcount').textContent=`${pRows.length} players · ${pRows.filter(p=>p.inLast).length} on ${pDay(last.date)}`;
 drawPlayers();drawLinks();}

/* ---------- saved name links (snapshot.aliases, see core.js) ---------- */
function drawLinks(){
 const a=learnedNames(SN),ks=Object.keys(a).sort((x,y)=>String(a[x].to).localeCompare(String(a[y].to))||x.localeCompare(y));
 $('#alist').innerHTML=ks.length?`<table><thead><tr><th class="nm">Read as</th><th class="nm">Linked to</th><th></th></tr></thead><tbody>`+
  ks.map(k=>`<tr><td class="nm">${esc(a[k].from||k)}</td><td class="nm"><b>${esc(resolveName(a,a[k].to))}</b></td>
   <td style="white-space:nowrap"><button class="g" data-aed="${esc(k)}">Edit</button> <button class="g danger" data-arm="${esc(k)}">Remove</button></td></tr>`).join('')+'</tbody></table>'
  :'<div class="mu" style="padding:8px 0">No saved name links yet.</div>';}
$('#alist').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||!SN.length)return;
 if(!needWho())return;
 const a=learnedNames(SN),k=b.dataset.aed||b.dataset.arm,v=a[k];if(!v)return;const L=SN[SN.length-1],from=v.from||k;
 if(b.dataset.arm){if(!confirm(`Remove the link “${from}” → “${v.to}”? Saved stats stay as they are; next time “${from}” is read it will not be changed.`))return;
  await putSnap(dropAlias(L,k),false,`Removed name link ${from} → ${v.to}`);}
 else{const nn=(prompt(`Link “${from}” to which player? Type their name exactly.`,v.to)||'').trim();if(!nn||nn===v.to)return;
  if(norm(nn)===k){await putSnap(dropAlias(L,k),false,`Removed name link ${from} → ${v.to}`);}
  else{if(!SN.some(s=>s.players.some(p=>norm(p.name)===norm(nn)))&&!confirm(`No saved player is called “${nn}”. Link to that name anyway?`))return;
   await putSnap(addAliases(L,[[from,nn]]),false,`Name link ${from} → ${nn}`);}}
 renderPlayers();});

// one stat tile: label, value, and the date it comes from when that is older than the newest saved date
function pStat(lab,v,d,extra=''){
 const old=d&&d!==pRows.newest;
 return `<div class="ps"><span class="pl">${lab}</span><b class="pv${Number.isFinite(v)?'':' none'}">${short(v)}</b>${old?`<span class="pd">${pDay(d)}</span>`:''}${extra}</div>`;}
function playerCard(p,i){
 const open=openP.has(p.key),ed=editP&&editP.key===p.key;
 return `<div class="pc${open?' open':''}" data-k="${esc(p.key)}">
  <div class="ph"><span class="pr">${i+1}</span><b class="pn">${esc(p.name)}</b>${p.inLast?'':`<span class="tag">last seen ${pDay(p.date)}</span>`}
   <button class="g pt" data-tog="${esc(p.key)}" aria-expanded="${open}">${open?'Close':'Options'}</button></div>
  <div class="pg">${pStat('Power',p.power,p.pd)}${pStat('Kills',p.kills,p.kd)}${pStat('Arena 1v1',p.a1,p.a1d)}
   ${pStat('Arena 3v3',p.a3,p.a3d,p.f3?`<span class="pf">${p.f3.map((v,j)=>`F${j+1} ${short(v)}`).join(' · ')}</span>`:'')}</div>
  <div class="pcat"><div class="pch">Power categories${p.cd&&p.cd!==pRows.newest?` <span class="pd">${pDay(p.cd)}</span>`:''}</div>
   ${p.cats?`<div class="pcg">${CATS.map((c,j)=>`<div><span class="pl">${esc(c)}</span><b class="pv">${short(p.cats[j])}</b></div>`).join('')}</div>`
    :'<div class="mu small">Not recorded yet (only the Details screen shows them).</div>'}</div>
  ${open?`<div class="row pa"><button class="g" data-ren="${esc(p.key)}">Rename</button><button class="g" data-ed="${esc(p.key)}">${ed?'Close edit':'Edit stats'}</button><button class="g danger" data-rm="${esc(p.key)}">Remove player</button></div>${ed?editHTML(p.key):''}`:''}
 </div>`;}
function drawPlayers(){
 const q=norm($('#psearch').value||'');
 // players still in the latest snapshot come first, then the rest
 const rows=sortRows(pRows.filter(p=>!q||p.key.includes(q)),pSt.k,pSt.d).sort((a,b)=>b.inLast-a.inLast);
 $('#psort').innerHTML=sortBarHTML(pSt,P_OPTS);
 $('#pl2').innerHTML=rows.length?rows.map(playerCard).join(''):'<div class="card mu center" style="padding:14px">No matches.</div>';}

bindSort($('#psort'),$('#pl2'),pSt,'psort',()=>drawPlayers());
$('#psearch').oninput=()=>drawPlayers();
$('#pl2').addEventListener('click',async e=>{
 const b=e.target.closest('button');
 if(!b)return;
 if(b.dataset.tog){const k=b.dataset.tog;if(openP.has(k)){openP.delete(k);if(editP&&editP.key===k)editP=null;}else openP.add(k);drawPlayers();return;}
 if(b.dataset.ed){const k=b.dataset.ed;editP=editP&&editP.key===k?null:{key:k,date:null};editMsg='';drawPlayers();return;}
 if(b.dataset.esave){saveEdit();return;}
 if((b.dataset.rm||b.dataset.ren)&&!needWho())return;
 if(b.dataset.rm){const k=b.dataset.rm;
  if(!confirm(`Remove “${nameOf(k)}” from all saved snapshots? Their history will be erased.`))return;
  for(const s of SN){const n=s.players.filter(p=>norm(p.name)!==k);if(n.length===s.players.length)continue;n.length?await putSnap({...s,players:n},false,`Removed player ${nameOf(k)}`):await delSnap(s.date);}
  openP.delete(k);if(editP&&editP.key===k)editP=null;resetSel=true;renderPlayers();window.dispatchEvent(new Event('datachanged'));}
 else if(b.dataset.ren){const k=b.dataset.ren,old=nameOf(k),nn=(prompt('New name',old)||'').trim();
  if(!nn||nn===old)return;
  if(norm(nn)!==k&&SN.some(s=>s.players.some(p=>norm(p.name)===norm(nn)))){alert('Another player already has that name.');return;}
  const L=SN[SN.length-1];addAliases(L,[[old,nn]]); // future reads of the old name become the new one
  for(const s of SN){let c=s===L;s.players.forEach(p=>{if(norm(p.name)===k){p.name=nn;c=true;}});if(c)await putSnap(s,false,`Renamed ${old} → ${nn}`);}
  if(editP&&editP.key===k)editP.key=norm(nn);openP.delete(k);openP.add(norm(nn));resetSel=true;renderPlayers();window.dispatchEvent(new Event('datachanged'));}});

/* ---------- edit stats ----------
   One player on one saved date. A blank box means "not recorded". Numbers can be typed in full or like the game shows them (85.2M).
   Categories and 3v3 F1-F3 are all-or-nothing, so the dashboard never adds up half a set. */
const EF=[['power','Power'],['kills','Kills'],...CATS.map((c,i)=>['c'+i,c]),['a1','Arena 1v1'],['f0','3v3 F1'],['f1','3v3 F2'],['f2','3v3 F3']];
const editDates=k=>SN.filter(s=>s.players.some(p=>norm(p.name)===k)).map(s=>s.date);
const editRec=(k,d)=>{const s=SN.find(x=>x.date===d);return s&&s.players.find(p=>norm(p.name)===k);};
function editVals(p){const c=Array.isArray(p.cats)?p.cats:[],f=Array.isArray(p.arena3v3f)?p.arena3v3f:[],v={power:p.power,kills:p.kills,a1:p.arena1v1};
 CATS.forEach((_,i)=>v['c'+i]=c[i]);[0,1,2].forEach(i=>v['f'+i]=f[i]);return v;}
function editHTML(k){
 const ds=editDates(k);if(!ds.length)return '';if(!editP.date||!ds.includes(editP.date))editP.date=ds[ds.length-1];
 const v=editVals(editRec(k,editP.date)),box=(id,lab)=>`<div><label>${esc(lab)}</label><input class="v" id="ev_${id}" inputmode="decimal" autocomplete="off" value="${Number.isFinite(v[id])?v[id]:''}"></div>`;
 return `<div class="edit" id="pedit"><h4>Edit stats</h4>
  <div class="row"><label for="edate" class="mu">Date</label><select id="edate">${ds.map(d=>`<option${d===editP.date?' selected':''}>${d}</option>`).join('')}</select></div>
  <div class="mu small">Type numbers in full or like the game shows them (85.2M). Leave a box empty if it was not recorded.</div>
  <div class="cats">${box('power','Power')}${box('kills','Kills')}</div>
  <div class="mu small" style="margin-top:8px">Power categories (all five or none) · sum <b id="ecsum">${short(CATS.reduce((a,_,i)=>a+(Number.isFinite(v['c'+i])?v['c'+i]:0),0))}</b></div>
  <div class="cats">${CATS.map((c,i)=>box('c'+i,c)).join('')}</div>
  <div class="mu small" style="margin-top:8px">Arena power (logged-in players only, never public)</div>
  <div class="cats">${box('a1','Arena 1v1')}<div></div>${[0,1,2].map(i=>box('f'+i,'3v3 F'+(i+1))).join('')}</div>
  <div class="row"><button class="g" data-esave="1">Save changes</button><span class="mu" id="emsg">${esc(editMsg)}</span></div></div>`;}
$('#pl2').addEventListener('change',e=>{if(e.target.id==='edate'&&editP){editP.date=e.target.value;editMsg='';drawPlayers();}});
$('#pl2').addEventListener('input',e=>{if(!/^ev_c\d$/.test(e.target.id))return;
 const s=CATS.reduce((a,_,i)=>{const n=typedPower(($('#ev_c'+i)||{}).value);return a+(Number.isFinite(n)?n:0);},0);const o=$('#ecsum');if(o)o.textContent=short(s);});
async function saveEdit(){
 const msg=t=>{editMsg=t;const m=$('#emsg');if(m)m.textContent=t;};
 const v={},bad=[];
 for(const [id,lab] of EF){const t=($('#ev_'+id)||{}).value||'';v[id]=t.trim()?typedPower(t):null;if(t.trim()&&!(Number.isFinite(v[id])&&v[id]>=0))bad.push(lab);}
 if(bad.length){msg(`Not a number: ${bad.join(', ')}.`);return;}
 const cs=CATS.map((_,i)=>v['c'+i]),fs=[0,1,2].map(i=>v['f'+i]),all=a=>a.every(x=>x!=null),none=a=>a.every(x=>x==null);
 if(!all(cs)&&!none(cs)){msg('Fill all five power categories, or leave all five empty.');return;}
 if(!all(fs)&&!none(fs)){msg('Fill 3v3 F1, F2 and F3, or leave all three empty.');return;}
 if(!needWho())return;
 const {key,date}=editP,s=(await allSnaps()).find(x=>x.date===date),p=s&&s.players.find(q=>norm(q.name)===key);if(!p){msg('That date is no longer saved.');return;}
 const old=editVals(p),changed=[],same=(a,b)=>(Number.isFinite(a)?a:null)===b;
 if(!same(old.power,v.power))changed.push('power');if(!same(old.kills,v.kills))changed.push('kills');
 if(CATS.some((_,i)=>!same(old['c'+i],cs[i])))changed.push('categories');if(!same(old.a1,v.a1))changed.push('arena 1v1');
 if([0,1,2].some(i=>!same(old['f'+i],fs[i])))changed.push('3v3');
 if(!changed.length){msg('Nothing changed.');return;}
 p.power=v.power??NaN;p.kills=v.kills??NaN;p.cats=all(cs)?cs:null;delete p.powerApprox;
 if(v.a1!=null)p.arena1v1=v.a1;else delete p.arena1v1;
 if(all(fs)){p.arena3v3f=fs;p.arena3v3=fs[0]+fs[1]+fs[2];}else{delete p.arena3v3f;delete p.arena3v3;}
 await putSnap(s,false,`Edited ${p.name} (${changed.join(', ')})`);
 resetSel=true;editMsg=`Saved ${changed.join(', ')} for ${p.name} on ${date}.`;await renderPlayers();window.dispatchEvent(new Event('datachanged'));}
