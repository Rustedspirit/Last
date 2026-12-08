/* players.js: Manage > Players. Everyone ever seen, with search, sorting by change, charts, rename, edit stats and remove.
   Rename also teaches the importer the new name (see learned names in core.js).
   Edit changes one player's numbers on one saved date: power, kills, the 5 power categories, arena 1v1 and 3v3 (F1-F3).
   Arena numbers sync only to the private data repo (sync.js never puts them in public.json). */
const pSt=pref('psort',{k:'power',d:-1});
const P_OPTS=[{k:'power',label:'Total power'},{k:'kills',label:'Total kills'},{k:'dp',label:'Power change'},{k:'pp',label:'Power change %'},
 {k:'dk',label:'Kills change'},{k:'name',label:'Name'}];
let openP=new Set(),pRows=[],editP=null,editMsg=''; // editP: {key,date} of the player whose stats form is open
const nameOf=k=>(SN.flatMap(s=>s.players).find(p=>norm(p.name)===k)||{}).name;

async function renderPlayers(){
 SN=await allSnaps();
 $('#psort').innerHTML=sortBarHTML(pSt,P_OPTS);
 if(!SN.length){$('#alist').innerHTML='';$('#pl2').innerHTML='<div class="mu center" style="padding:14px">No data yet. Import a recording first.</div>';$('#pcount').textContent='';return;}
 const last=SN[SN.length-1],hist=new Map();
 SN.forEach(s=>s.players.forEach(p=>{const k=norm(p.name);(hist.get(k)||hist.set(k,[]).get(k)).push({...p,date:s.date});}));
 // latest value and change for each number, skipping snapshots where it was not read (ranking screens give only one)
 const two=(h,k)=>h.filter(x=>Number.isFinite(x[k])).slice(-2);
 pRows=[...hist.entries()].map(([k,h])=>{const p=h[h.length-1],P=two(h,'power'),K=two(h,'kills');
  const dp=P.length>1?P[1].power-P[0].power:NaN;
  return {key:k,name:p.name,power:P.length?P[P.length-1].power:NaN,kills:K.length?K[K.length-1].kills:NaN,inLast:p.date===last.date,date:p.date,
   dp,dk:K.length>1?K[1].kills-K[0].kills:NaN,pp:P.length>1?pct(dp,P[0].power):NaN,since:P.length>1?P[0].date:K.length>1?K[0].date:null};});
 $('#pcount').textContent=`${pRows.filter(p=>p.inLast).length} in latest (${last.date})`;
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

function drawPlayers(){
 const q=norm($('#psearch').value||'');
 // players still in the latest snapshot come first, then the rest
 const rows=sortRows(pRows.filter(p=>!q||p.key.includes(q)),pSt.k,pSt.d).sort((a,b)=>b.inLast-a.inLast);
 $('#psort').innerHTML=sortBarHTML(pSt,P_OPTS);
 $('#pl2').innerHTML=rows.length?`<table><thead><tr><th>#</th>${thS(pSt,'name','Player','nm')}${thS(pSt,'power','Power')}${thS(pSt,'dp','Power Δ')}${thS(pSt,'dk','Kills Δ')}${thS(pSt,'kills','Kills')}</tr></thead><tbody>`+
  rows.map((p,i)=>`<tr class="d" data-k="${esc(p.key)}"><td>${i+1}</td><td class="nm"><b>${esc(p.name)}</b>${p.inLast?'':`<span class="tag">last seen ${p.date}</span>`}</td>
   <td>${short(p.power)}</td><td>${Number.isFinite(p.dp)?dl(p.dp,(p.dp>0?'+':'')+short(p.dp)):'<span class="mu">–</span>'}</td><td>${Number.isFinite(p.dk)?dl(p.dk):'<span class="mu">–</span>'}</td><td>${fmt(p.kills)}</td></tr>`+
   (openP.has(p.key)?`<tr class="det"><td colspan="6"><div class="dw"><b>${esc(p.name)}</b> · power ${fmt(p.power)} · kills ${fmt(p.kills)}${p.since?` · change since ${p.since}: ${fpct(p.pp)} power`:''}
    <div class="chs">${playerCharts(p.name)}</div>
    <div class="row"><button class="g" data-ren="${esc(p.key)}">Rename</button><button class="g" data-ed="${esc(p.key)}">${editP&&editP.key===p.key?'Close edit':'Edit'}</button><button class="g danger" data-rm="${esc(p.key)}">Remove player</button></div>${editP&&editP.key===p.key?editHTML(p.key):''}</div></td></tr>`:'')).join('')+'</tbody></table>'
  :'<div class="mu center" style="padding:14px">No matches.</div>';}

bindSort($('#psort'),$('#pl2'),pSt,'psort',()=>drawPlayers());
$('#psearch').oninput=()=>drawPlayers();
$('#pl2').addEventListener('click',async e=>{
 const b=e.target.closest('button'),tr=e.target.closest('tr.d');
 if(tr&&!b){const k=tr.dataset.k;openP.has(k)?openP.delete(k):openP.add(k);drawPlayers();return;}
 if(!b)return;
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

/* ---------- charts ---------- */
function lineChart(title,pts){
 if(pts.length<2)return `<div class="mu ch">${title}: needs at least 2 snapshots</div>`;
 const W=320,H=130,L=6,R=6,T=10,B=18,vs=pts.map(p=>p.v),mn=Math.min(...vs),mx=Math.max(...vs),rg=(mx-mn)||1;
 const x=i=>L+i*(W-L-R)/(pts.length-1),y=v=>T+(H-T-B)*(1-(v-mn)/rg);
 const d=pts.map((p,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(p.v).toFixed(1)).join(' ');
 const area=d+` L${x(pts.length-1).toFixed(1)} ${H-B} L${x(0).toFixed(1)} ${H-B} Z`;
 const f=pts[0],l=pts[pts.length-1],c=l.v-f.v;
 return `<div class="ch"><div class="mu"><b style="color:var(--tx)">${title}</b> ${short(f.v)} → ${short(l.v)} ${dl(c,(c>0?'+':'')+short(c))}</div>
 <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${title} over time">
 ${[0,.5,1].map(t=>`<line x1="${L}" x2="${W-R}" y1="${(T+(H-T-B)*t).toFixed(1)}" y2="${(T+(H-T-B)*t).toFixed(1)}" stroke="var(--bd)" stroke-width="1"/>`).join('')}
 <path d="${area}" fill="var(--ac)" opacity=".12"/><path d="${d}" fill="none" stroke="var(--ac)" stroke-width="2" stroke-linejoin="round"/>
 ${pts.map((p,i)=>`<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3" fill="var(--card)" stroke="var(--ac)" stroke-width="2"><title>${p.d}: ${fmt(p.v)}</title></circle>`).join('')}
 <text x="${L}" y="${H-4}" font-size="10" fill="var(--mu)">${f.d}</text><text x="${W-R}" y="${H-4}" font-size="10" text-anchor="end" fill="var(--mu)">${l.d}</text></svg></div>`;}
const pSeries=(n,k)=>SN.map(s=>{const q=s.players.find(p=>norm(p.name)===norm(n));return q&&Number.isFinite(q[k])?{d:s.date,v:q[k]}:null;}).filter(Boolean);
const playerCharts=n=>lineChart('Power',pSeries(n,'power'))+lineChart('Kills',pSeries(n,'kills'));
