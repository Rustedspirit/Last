/* compare.js: Compare tab (two snapshots side by side) and the line charts used across the app. */
const cSt=pref('csort',{k:'dk',d:-1});
let cView=pref('cview','tot'),cmp=[],cOpen=new Set();
const C_OPTS=[{k:'dk',label:'Kills gained'},{k:'dp',label:'Power gained'},{k:'pp',label:'Power gained %'},
 {k:'kills',label:'Total kills'},{k:'power',label:'Total power'},
 ...CATS.map((c,i)=>({k:'c'+i,label:c+' change'})),{k:'name',label:'Name'}];

async function initCompare(){
 const s=await allSnaps();
 if(s.length<2){$('#cmsg').textContent=s.length?'Save one more snapshot to compare.':'No snapshots yet. Start in the Import tab.';
  $('#sa').innerHTML=$('#sb').innerHTML='';['#cbox','#ckpi','#cextra','#cteam'].forEach(x=>$(x).hidden=true);return;}
 const opts=s.map(x=>`<option>${x.date}</option>`).join('');
 const pa=resetSel?'':$('#sa').value,pb=resetSel?'':$('#sb').value;resetSel=false;
 $('#sa').innerHTML=opts;$('#sb').innerHTML=opts;
 $('#sa').value=s.some(x=>x.date===pa)?pa:s[s.length-2].date;$('#sb').value=s.some(x=>x.date===pb)?pb:s[s.length-1].date;
 renderCompare();}
$('#sa').onchange=$('#sb').onchange=()=>renderCompare();

async function renderCompare(){
 const s=SN=await allSnaps(),A=s.find(x=>x.date===$('#sa').value),B=s.find(x=>x.date===$('#sb').value);
 if(!A||!B||A===B){$('#cmsg').textContent='Choose two different dates.';['#cbox','#ckpi','#cextra'].forEach(x=>$(x).hidden=true);return;}
 const note=A.date>B.date?' Note: “From” is later than “To”, so changes are reversed.':'';
 const ma=new Map(A.players.map(p=>[norm(p.name),p]));const used=new Set();
 cmp=[];const added=[];
 B.players.forEach(p=>{const q=ma.get(norm(p.name));
  if(!q){added.push(p);return;}used.add(norm(p.name));
  const r={name:p.name,power:p.power,kills:p.kills,dp:p.power-q.power,dk:p.kills-q.kills};
  r.pp=pct(r.dp,q.power);CATS.forEach((_,i)=>r['c'+i]=((p.cats||[])[i]??NaN)-((q.cats||[])[i]??NaN));
  r.now=p.cats;cmp.push(r);});
 const missing=A.players.filter(p=>!used.has(norm(p.name)));
 $('#cmsg').textContent=`${cmp.length} players compared · ${added.length} new · ${missing.length} missing.`+note;
 // KPI tiles
 const sum=k=>cmp.reduce((a,p)=>a+(Number.isFinite(p[k])?p[k]:0),0);
 const basePow=cmp.reduce((a,p)=>a+(Number.isFinite(p.dp)?p.power-p.dp:0),0);
 const top=k=>cmp.reduce((b,p)=>Number.isFinite(p[k])&&(!b||p[k]>b[k])?p:b,null);
 const tk=top('dk'),tp=top('dp');
 $('#ckpi').hidden=false;
 $('#ckpi').innerHTML=[
  ['Kills gained',sgn(sum('dk')),`avg ${sgn(Math.round(sum('dk')/(cmp.length||1)))} per player`],
  ['Power gained',(sum('dp')>0?'+':'')+short(sum('dp')),fpct(pct(sum('dp'),basePow))+' alliance total'],
  ['Top killer',tk?esc(tk.name):'–',tk?sgn(tk.dk)+' kills':''],
  ['Top power gain',tp?esc(tp.name):'–',tp?(tp.dp>0?'+':'')+short(tp.dp)+' power':'']
 ].map(([k,v,s])=>`<div class="kpi"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');
 $('#cbox').hidden=false;drawCmp();
 $('#cteam').hidden=false;$('#cteam').innerHTML='<h2>Alliance totals over time</h2><div class="chs">'+lineChart('Total power',tSeries('power'))+lineChart('Total kills',tSeries('kills'))+'</div><div class="mu small">Totals add up the players present in each snapshot.</div>';
 $('#cextra').hidden=!(missing.length||added.length);
 $('#cextra').innerHTML=(missing.length?`<h2>Missing from ${B.date} (${missing.length})</h2><div class="mu">${missing.map(p=>esc(p.name)).join(', ')}</div>`:'')
  +(added.length?`<h2 style="margin-top:10px">New in ${B.date} (${added.length})</h2><div class="mu">${added.map(p=>esc(p.name)).join(', ')}</div>`:'');}

function drawCmp(){
 const q=norm($('#csearch').value||'');
 const rows=sortRows(cmp.filter(p=>!q||norm(p.name).includes(q)),cSt.k,cSt.d);
 $('#cview').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.v===cView));
 $('#csort').innerHTML=sortBarHTML(cSt,C_OPTS);
 const cols=cView==='cat'
  ?CATS.map((c,i)=>({k:'c'+i,label:c+' Δ',f:p=>dl(p['c'+i],(p['c'+i]>0?'+':'')+short(p['c'+i]))}))
  :[{k:'dk',label:'Kills Δ',f:p=>dl(p.dk)},{k:'dp',label:'Power Δ',f:p=>dl(p.dp,(p.dp>0?'+':'')+short(p.dp))},
    {k:'pp',label:'Power %',f:p=>`<span class="${p.pp>0?'pos':p.pp<0?'neg':'mu'}">${fpct(p.pp)}</span>`},
    {k:'kills',label:'Kills',f:p=>fmt(p.kills)},{k:'power',label:'Power',f:p=>short(p.power)}];
 const tot=k=>rows.reduce((s,p)=>s+(Number.isFinite(p[k])?p[k]:0),0);
 const totCell=c=>c.k==='pp'?'':c.k==='kills'?fmt(tot('kills')):c.k==='dk'?sgn(tot('dk')):(tot(c.k)>0&&c.k!=='power'?'+':'')+short(tot(c.k));
 const span=cols.length+2;
 $('#ctab').innerHTML=`<table><thead><tr><th>#</th>${thS(cSt,'name','Player','nm')}${cols.map(c=>thS(cSt,c.k,c.label)).join('')}</tr></thead><tbody>`+
  rows.map((p,i)=>`<tr class="d" data-n="${esc(p.name)}"><td>${i+1}</td><td class="nm"><b>${esc(p.name)}</b></td>${cols.map(c=>`<td>${c.f(p)}</td>`).join('')}</tr>`+
   (cOpen.has(p.name)?detRow(p,span):'')).join('')+
  `<tr class="tot"><td></td><td class="nm">Total (${rows.length})</td>${cols.map(c=>`<td>${totCell(c)}</td>`).join('')}</tr></tbody></table>`+
  (rows.length?'':'<div class="mu center" style="padding:12px">No players match.</div>');}
const detRow=(p,span)=>`<tr class="det"><td colspan="${span}"><div class="dw"><b>${esc(p.name)}</b> now: power ${fmt(p.power)} · kills ${fmt(p.kills)}
 <div class="catg">${CATS.map((c,i)=>`<div><div class="mu small">${c}</div>${short((p.now||[])[i])} ${dl(p['c'+i],(p['c'+i]>0?'+':'')+short(p['c'+i]))}</div>`).join('')}</div>
 <div class="chs">${playerCharts(p.name)}</div></div></td></tr>`;

let cLastK=cSt.k;
bindSort($('#csort'),$('#ctab'),cSt,'csort',()=>{
 // choosing a category in "Sort by" shows the Categories view; choosing a total shows Totals
 if(cSt.k!==cLastK){if(/^c\d$/.test(cSt.k))cView='cat';else if(cSt.k!=='name')cView='tot';setPref('cview',cView);}
 cLastK=cSt.k;drawCmp();});
$('#cview').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;cView=b.dataset.v;setPref('cview',cView);drawCmp();});
$('#csearch').oninput=()=>drawCmp();
$('#ctab').addEventListener('click',e=>{const tr=e.target.closest('tr.d');if(!tr)return;const n=tr.dataset.n;cOpen.has(n)?cOpen.delete(n):cOpen.add(n);drawCmp();});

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
const tSeries=k=>SN.map(s=>({d:s.date,v:s.players.reduce((a,p)=>a+(Number.isFinite(p[k])?p[k]:0),0)}));
const playerCharts=n=>lineChart('Power',pSeries(n,'power'))+lineChart('Kills',pSeries(n,'kills'));
