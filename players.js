/* players.js: Players tab. Everyone ever seen, with search, sorting by change, charts, rename and remove.
   Rename also teaches the importer the new name (see learned names in core.js). */
const pSt=pref('psort',{k:'power',d:-1});
const P_OPTS=[{k:'power',label:'Total power'},{k:'kills',label:'Total kills'},{k:'dp',label:'Power change'},{k:'pp',label:'Power change %'},
 {k:'dk',label:'Kills change'},{k:'name',label:'Name'}];
let openP=new Set(),pRows=[];
const nameOf=k=>(SN.flatMap(s=>s.players).find(p=>norm(p.name)===k)||{}).name;

async function renderPlayers(){
 SN=await allSnaps();
 $('#psort').innerHTML=sortBarHTML(pSt,P_OPTS);
 if(!SN.length){$('#pl2').innerHTML='<div class="mu center" style="padding:14px">No data yet. Import a recording first.</div>';$('#pcount').textContent='';return;}
 const last=SN[SN.length-1],hist=new Map();
 SN.forEach(s=>s.players.forEach(p=>{const k=norm(p.name);(hist.get(k)||hist.set(k,[]).get(k)).push({...p,date:s.date});}));
 // latest value and change for each number, skipping snapshots where it was not read (ranking screens give only one)
 const two=(h,k)=>h.filter(x=>Number.isFinite(x[k])).slice(-2);
 pRows=[...hist.entries()].map(([k,h])=>{const p=h[h.length-1],P=two(h,'power'),K=two(h,'kills');
  const dp=P.length>1?P[1].power-P[0].power:NaN;
  return {key:k,name:p.name,power:P.length?P[P.length-1].power:NaN,kills:K.length?K[K.length-1].kills:NaN,inLast:p.date===last.date,date:p.date,
   dp,dk:K.length>1?K[1].kills-K[0].kills:NaN,pp:P.length>1?pct(dp,P[0].power):NaN,since:P.length>1?P[0].date:K.length>1?K[0].date:null};});
 $('#pcount').textContent=`${pRows.filter(p=>p.inLast).length} in latest (${last.date})`;
 drawPlayers();}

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
    <div class="row"><button class="g" data-ren="${esc(p.key)}">Rename</button><button class="g danger" data-rm="${esc(p.key)}">Remove player</button></div></div></td></tr>`:'')).join('')+'</tbody></table>'
  :'<div class="mu center" style="padding:14px">No matches.</div>';}

bindSort($('#psort'),$('#pl2'),pSt,'psort',()=>drawPlayers());
$('#psearch').oninput=()=>drawPlayers();
$('#pl2').addEventListener('click',async e=>{
 const b=e.target.closest('button'),tr=e.target.closest('tr.d');
 if(tr&&!b){const k=tr.dataset.k;openP.has(k)?openP.delete(k):openP.add(k);drawPlayers();return;}
 if(!b)return;
 if((b.dataset.rm||b.dataset.ren)&&!needWho())return;
 if(b.dataset.rm){const k=b.dataset.rm;
  if(!confirm(`Remove “${nameOf(k)}” from all saved snapshots? Their history will be erased.`))return;
  for(const s of SN){const n=s.players.filter(p=>norm(p.name)!==k);if(n.length===s.players.length)continue;n.length?await putSnap({...s,players:n},false,`Removed player ${nameOf(k)}`):await delSnap(s.date);}
  openP.delete(k);resetSel=true;renderPlayers();}
 else if(b.dataset.ren){const k=b.dataset.ren,old=nameOf(k),nn=(prompt('New name',old)||'').trim();
  if(!nn||nn===old)return;
  if(norm(nn)!==k&&SN.some(s=>s.players.some(p=>norm(p.name)===norm(nn)))){alert('Another player already has that name.');return;}
  const L=SN[SN.length-1];addAliases(L,[[old,nn]]); // future reads of the old name become the new one
  for(const s of SN){let c=s===L;s.players.forEach(p=>{if(norm(p.name)===k){p.name=nn;c=true;}});if(c)await putSnap(s,false,`Renamed ${old} → ${nn}`);}
  openP.delete(k);openP.add(norm(nn));resetSel=true;renderPlayers();}});
