/* dashboard.js: draws the six dashboard sections from snapshots shaped like public.json:
   {snaps:[{date:'2026-11-29',players:[{name,power,kills,cats:[Structure,Tech,Troop,Hero,Mod Vehicle],arena1v1,arena3v3}]}]}
   arena1v1 and arena3v3 (arena power) are optional and login-only. arena1v1 comes from the Members screen
   (members.js); arena3v3 is typed in here by logged-in players as three parts arena3v3f:[F1,F2,F3], total = F1+F2+F3.
   Strict mode keeps every name below inside this file, so it does not clash with core.js and sync.js. */
'use strict';
{
const CATS=['Structure','Tech','Troop','Hero','Mod Vehicle'];
const CCOL=['#ffd166','#7ee0ff','#ff8fa3','#b9f6ca','#d0b3ff'];
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>{if(n==null||isNaN(n))return '–';const a=Math.abs(n);return a>=1e9?(n/1e9).toFixed(2)+'B':a>=1e6?(n/1e6).toFixed(1)+'M':a>=1e3?Math.round(n/1e3)+'K':String(Math.round(n));};
const sg=n=>n==null||isNaN(n)?'–':(n>0?'+':n<0?'−':'±')+fmt(Math.abs(n));
const pf=p=>(p>0?'+':p<0?'−':'±')+Math.abs(p).toFixed(1)+'%';
const cls=n=>n>0?'up':n<0?'dn':'';
const num=v=>v==null||v===''||isNaN(+v)?null:+v;
const sum=(a,f)=>a.reduce((t,p)=>t+(+f(p)||0),0);
const day=d=>{const x=new Date(d+'T00:00');return isNaN(x)?d:x.toLocaleDateString([],{month:'short',day:'numeric'});};
const dayL=d=>{const x=new Date(d+'T00:00');return isNaN(x)?d:x.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});};

// sample alliance: 30 players, 7 snapshots (seeded, so it is the same every time)
function sample(){
 let s=20261206;const r=()=>(s=s*16807%2147483647)/2147483647;
 const names=['IronVex','Kestrel','RazorMae','Ghostline','BlackHowl','Nyx','Tundra','Valkyr','Mossy','DeadEye','Rook','Saffron','Wraith','Bolt','Harlow','Cinder','Echo9','Juno','Marauder','Pike','Scarlet','Talon','Viper','Wolfram','Yara','ZedSlayer','Brick','Lumen','Quill','Sable'];
 const dates=['2026-11-15','2026-11-16','2026-11-22','2026-11-23','2026-11-29','2026-11-30','2026-12-06'];
 const base=names.map(n=>({name:n,power:9e6+r()**1.6*85e6,kills:2e5+r()**2*38e6,g:-.008+r()*.03,k:.005+r()*.06,w:[.3,.25,.2,.15,.1].map(x=>x*(.8+r()*.4)),a1:.12+r()*.1,a3:.3+r()*.2}));
 return dates.map((date,di)=>({date,players:base.filter((p,i)=>!(i===29&&di<4)&&!(i===28&&di>2)).map(p=>{
  const pw=Math.round(p.power*Math.pow(1+p.g,di)*(1+(r()-.5)*.006)),ws=sum(p.w,x=>x);
  return {name:p.name,power:pw,kills:Math.round(p.kills*Math.pow(1+p.k*(.5+r()),di)),cats:p.w.map(w=>Math.round(pw*w/ws)),arena1v1:Math.round(pw*p.a1*(1+(r()-.4)*.03)),arena3v3:Math.round(pw*p.a3*(1+(r()-.4)*.03))};})}));
}

// Arena power is only for logged-in players: the app keeps the login (ghcfg) in this browser.
// The sample preview shows it so it can be reviewed; on the live site visitors never see it.
const APP=typeof GH==='function'; // core.js and sync.js loaded (live site)
const cfg=()=>{try{return APP?GH():JSON.parse(localStorage.getItem('ghcfg')||'null');}catch(e){return null;}};
const loggedIn=()=>!!(cfg()&&cfg().token);
const showArena=()=>loggedIn()||!real;
// Picking compare dates is also for logged-in players; visitors always see the latest two snapshots.
const canPick=showArena;
// The field report compares the newest snapshot with the one before it.
// Only dates that are a fairly full capture count (at least half as many players as the newer date), so a quick
// import of a few players is skipped.
const full=(s,ref,k)=>{const n=k?s.players.filter(p=>num(p[k])!=null).length:s.players.length;return n>0&&n*2>=ref;};
function prevFull(list,b,k){
 const B=list[b],ref=k?B.players.filter(p=>num(p[k])!=null).length:B.players.length;
 for(let i=b-1;i>=0;i--)if(full(list[i],ref,k))return i;
 return Math.max(0,b-1);
}
const defPick=()=>{const w=latestPair(true);if(w){ia=w.a;ib=w.b;}else{ib=snaps.length-1;ia=prevFull(snaps,ib);}};
// change of a measure among players who are on both dates, so a partial capture does not look like growth
// Names match without case, spaces or symbols ("-WolfEyes-" = "WolfEyes"), and through the saved name links
let AL={};
const key=n=>{try{return norm(typeof resolveName==='function'?resolveName(AL,n):n);}catch(e){return String(n).toLowerCase();}};
function matched(A,B,k){
 const m=new Map(A.players.map(p=>[key(p.name),num(p[k])]));let a=0,b=0,n=0;
 for(const p of B.players){const x=m.get(key(p.name)),y=num(p[k]);if(x!=null&&y!=null){a+=x;b+=y;n++;}}
 return n&&a?{pct:pct(b,a),d:b-a,n}:null;
}
// newest date up to i that has a measure for a fair share of players (Members screens have no kills, Kills rankings no power)
function lastWith(i,k){
 const top=Math.max(0,...snaps.map(s=>s.players.filter(p=>num(p[k])!=null).length));
 for(let j=i;j>=0;j--){const n=snaps[j].players.filter(p=>num(p[k])!=null).length;if(n&&n*2>=top)return j;}
 return -1;
}
// visitors' one line: newest two well-captured snapshots for power, else kills
function latestPair(loose){
 for(const k of ['power','kills']){
  let b=-1;for(let i=snaps.length-1;i>=0;i--)if(full(snaps[i],snaps[i].players.length,k)){b=i;break;}
  if(b<1)continue;const a=prevFull(snaps,b,k);if(a===b||!full(snaps[a],snaps[b].players.filter(p=>num(p[k])!=null).length,k))continue;
  const c=matched(snaps[a],snaps[b],k);if(c&&(c.d||loose))return {k,a,b,...c}; // identical totals: same screenshots saved twice, try the other stat
 }
 return null;
}
let snaps=sample(),ia=snaps.length-2,ib=snaps.length-1,mv='power',sortK='power',sortD=-1,open=new Set(),real=false;

function load(list){
 const a=(Array.isArray(list)?list:list&&list.snaps||[]).filter(x=>x&&x.date&&Array.isArray(x.players)&&x.players.length).sort((x,y)=>x.date<y.date?-1:1);
 if(!a.length)return false;
 snaps=a;try{AL=typeof learnedNames==='function'?learnedNames(a):{};}catch(e){AL={};}defPick();open.clear();fillPick();render();return true;
}
function fillPick(){
 const o=snaps.map((s,i)=>`<option value="${i}">${esc(dayL(s.date))} · ${s.players.length} players</option>`).join('');
 $('#da').innerHTML=o;$('#db').innerHTML=o;$('#da').value=ia;$('#db').value=ib;
}
function diff(){
 const A=snaps[ia],B=snaps[ib],m=new Map(A.players.map(p=>[key(p.name),p]));
 const rows=B.players.map(p=>{const q=m.get(key(p.name));
  return {name:p.name,power:num(p.power),kills:num(p.kills),cats:p.cats||null,dp:q&&num(p.power)!=null&&num(q.power)!=null?p.power-q.power:null,dk:q&&num(p.kills)!=null&&num(q.kills)!=null?p.kills-q.kills:null,
   dc:q&&p.cats&&q.cats?p.cats.map((c,i)=>c-q.cats[i]):null,isNew:!q,
   a1:num(p.arena1v1),a3:num(p.arena3v3),f3:Array.isArray(p.arena3v3f)?p.arena3v3f:null,da1:q&&num(p.arena1v1)!=null&&num(q.arena1v1)!=null?p.arena1v1-q.arena1v1:null,da3:q&&num(p.arena3v3)!=null&&num(q.arena3v3)!=null?p.arena3v3-q.arena3v3:null};});
 const inB=new Set(B.players.map(p=>key(p.name))),pair={};
 // A date without kills (Members screen) or without power (Kills ranking): take that stat's change from the
 // newest dates that have it, e.g. kills from Nov 30 to Dec 7 when Dec 10 only has power.
 const lo=Math.min(ia,ib),hi=Math.max(ia,ib);
 for(const [k,d] of [['power','dp'],['kills','dk']]){
  // headline only: the alliance's newest two dates that have this stat
  if(ia!==ib&&!rows.some(r=>r[d]!=null)){const b=lastWith(hi,k);let a=lastWith(lo,k);if(b>=0&&a>=b)a=b>0?lastWith(b-1,k):-1;if(a>=0&&b>a)pair[k]={a,b};}
  // Each player's own data: their newest figure up to the To date, and the change from their own
  // figure at the From date (or, if their newest is already that old, from their capture before it).
  const hist=new Map();
  for(let j=0;j<=hi;j++)for(const p of snaps[j].players){const v=num(p[k]);if(v==null)continue;const n=key(p.name);if(!hist.has(n))hist.set(n,[]);hist.get(n).push([j,v]);}
  rows.forEach(r=>{const h=hist.get(key(r.name));if(!h)return;const [jb,vb]=h[h.length-1];r[k]=vb;if(jb!==hi)r[k[0]+'At']=snaps[jb].date;
   if(ia===ib)return;const lim=jb>lo?lo:jb-1;let pa=null;for(const e of h)if(e[0]<=lim)pa=e;r[d]=pa?vb-pa[1]:null;});
 }
 return {A,B,rows,pair,left:A.players.filter(p=>!inB.has(key(p.name)))};
}

// 1 · Dashboard
function overview(D,force){
 // power when the date has it; ranking imports of the Kills tab only have kills
 const M=force||(has(D.B.players,'power')&&(ia===ib||has(D.A.players,'power')||!has(D.B.players,'kills'))?'power':'kills'),dk=M==='power'?'dp':'dk',same=ia===ib;
 const pA=tot(D.A,'power'),pB=tot(D.B,'power'),kA=tot(D.A,'kills'),kB=tot(D.B,'kills');
 const nA=D.A.players.length,nB=D.B.players.length,aA=avg(D.A,'power'),aB=avg(D.B,'power');
 const cmp=k=>{const P=D.pair[k];return matched(P?snaps[P.a]:D.A,P?snaps[P.b]:D.B,k);};
 if(!force&&!same){const c=cmp(M),o=M==='power'?'kills':'power';if(!(c&&c.d)){const co=cmp(o);if(co&&co.d)return overview(D,o);}} // nothing changed in this stat: lead with the other one // nothing changed in this stat: lead with the other one
 const P=D.pair[M],DA=P?snaps[P.a]:D.A,DB=P?snaps[P.b]:D.B;
 const mB=M==='power'?pB:kB,mc=same?null:matched(DA,DB,M),ch=mc&&mc.pct;
 if(!canPick()){ // visitors: just the change
  const w=latestPair(),WM=has(D.B.players,'power')?'power':'kills';
  $('#headline').textContent=!w?`Alliance ${WM} ${fmt(tot(D.B,WM))}`:Math.abs(w.pct)<.05?`Alliance ${w.k} unchanged`:`Alliance ${w.k} ${w.pct>=0?'up':'down'} by ${pf(w.pct).replace(/^[+−]/,'')}`;
 }else $('#headline').textContent=same||ch==null?`Alliance ${M} ${fmt(mB??tot(DB,M))} on ${day(DB.date)}`
  :Math.abs(ch)<.05?`Alliance ${M} unchanged from ${day(DA.date)} to ${day(DB.date)}`:`Alliance ${M} ${ch>=0?'up':'down'} ${pf(ch).replace(/^[+−]/,'')} from ${day(DA.date)} to ${day(DB.date)}`;
 const up=D.rows.filter(r=>r[dk]>0).length,both=D.rows.filter(r=>r[dk]!=null).length;
 const NW=`${D.rows.filter(r=>r.isNew).length} new, ${D.left.length} gone.`,OT=M==='power'?'kills':'power';
 $('#subline').textContent=!canPick()?'':same?'Pick two different dates to compare.'
  :both?`${up} of ${both} players who appear on both dates gained ${M}. ${NW}`
  :`${day(D.A.date)} has no ${M} figures${has(D.A.players,OT)?` (only ${OT})`:''}, so ${M} can't be compared with ${day(D.B.date)}. ${NW}`;
 // Totals: a date without kills (Members screen) or power (Kills ranking) uses the newest earlier date that has them.
 // The change counts only players on both dates, so new or missing players don't skew it.
 const card=(l,k)=>{
  const lo=Math.min(ia,ib),hi=Math.max(ia,ib),b=lastWith(hi,k);if(b<0)return [l,null,null,null,''];
  let a=lastWith(lo,k);if(a>=b)a=b>0?lastWith(b-1,k):-1;const v=tot(snaps[b],k),c=!same&&a>=0&&a<b?matched(snaps[a],snaps[b],k):null;
  return [l,v,c?c.d:null,c?c.pct:null,b===hi?'':canPick()?`on ${day(snaps[b].date)}`:'from an earlier capture'];
 };
 const k=[card('Total power','power'),card('Total kills','kills'),['Players',nB,nB-nA,null,''],['Average power',aB,same||aB==null||aA==null?null:aB-aA,same||aB==null||!aA?null:pct(aB,aA),'']];
 $('#kpis').innerHTML=k.map(([l,v,d,p,note])=>`<div class="kpi"><span>${l}</span><b class="num">${fmt(v)}</b><span class="num ${cls(d)}">${same||d==null?'':(l==='Players'?(d>0?'+':d<0?'−':'±')+Math.abs(d):sg(d))+(p==null?'':` <i>${pf(p)}</i>`)}</span>${note?`<small class="note">${esc(note)}</small>`:''}</div>`).join('');
 const kp=$('#kpis');if(!canPick()){if(tf.nextElementSibling!==kp)kp.before(tf);}else if(kp.nextElementSibling!==tf)kp.after(tf); // visitors: chart right under the line
 drawTrend();
}
const has=(ps,k)=>ps.some(p=>num(p[k])!=null);
const tot=(s,k)=>has(s.players,k)?sum(s.players,p=>num(p[k])):null;
const avg=(s,k)=>{const v=s.players.filter(p=>num(p[k])!=null);return v.length?sum(v,p=>+p[k])/v.length:null;};
function pct(b,a){return a?(b-a)/a*100:0;}
const tf=$('#trend'),tsv=tf.querySelector('svg');
function drawTrend(){
 const W=tf.clientWidth,H=tf.clientHeight;if(!W||!H)return;
 const pub=!canPick(),lp=pub&&latestPair(); // visitors: no dates, same measure as the line above the chart
 const K=lp?lp.k:has(snaps[ib].players,'power')?'power':'kills',narrow=W<520,L=8,R=narrow?56:72,T=28,B=pub?12:28;
 // skip quick partial captures (fewer than half the usual players), they would show as fake dips
 const cnt=snaps.map(s=>s.players.filter(p=>num(p[K])!=null).length),top=Math.max(...cnt);
 const v=snaps.map((s,i)=>cnt[i]*2>=top?tot(s,K):null),idx=v.map((n,i)=>n==null?-1:i).filter(i=>i>=0);
 if(!idx.length){tsv.innerHTML='';return;}
 const vals=idx.map(i=>v[i]),mn=Math.min(...vals),mx=Math.max(...vals),sp=Math.max(mx-mn,Math.abs(mx)*.2)||1,mid=(mx+mn)/2,lo=mid-sp*.6,hi=mid+sp*.6;
 const x=i=>L+(snaps.length<2?(W-L-R)/2:(W-L-R)*i/(snaps.length-1)),y=n=>T+(H-T-B)*(1-(n-lo)/(hi-lo||1));
 const line=idx.map((i,n)=>(n?'L':'M')+x(i).toFixed(1)+' '+y(v[i]).toFixed(1)).join(' '),last=idx[idx.length-1];
 const a=Math.min(ia,ib),b=Math.max(ia,ib);
 tsv.innerHTML=`<defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f59e0b" stop-opacity=".5"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/></linearGradient></defs>`
 +`<rect x="${x(a)}" y="${T-10}" width="${Math.max(2,x(b)-x(a))}" height="${H-T-B+10}" fill="#f59e0b" opacity=".08"/>`
 +(idx.length>1?`<path d="${line} L${x(last)} ${H-B} L${x(idx[0])} ${H-B}Z" fill="url(#tg)"/><path d="${line}" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linejoin="round"/>`:'')
 +`<line x1="${L}" x2="${W-R}" y1="${H-B}" y2="${H-B}" stroke="#2a313c"/>`
 +idx.map(i=>{const on=i===ia||i===ib;return `<circle cx="${x(i)}" cy="${y(v[i])}" r="${on?6:3.5}" fill="${on?'#fbbf24':'#11151c'}" stroke="#f59e0b" stroke-width="2"/>`;}).join('')
 +(pub?'':(()=>{const pri=[snaps.length-1,ib,ia,0,...snaps.map((_,i)=>i)],put=[];let out='';
  for(const i of pri){if(put.some(j=>Math.abs(x(j)-x(i))<(narrow?58:64)))continue;put.push(i);
   const an=i===0?'start':i===snaps.length-1&&snaps.length>1?'end':'middle';out+=`<text x="${x(i)}" y="${H-8}" text-anchor="${an}">${esc(day(snaps[i].date))}</text>`;}
  return out;})())
 +`<text class="big" x="${x(last)+10}" y="${y(v[last])+6}">${fmt(v[last])}</text>`
 +`<text x="${L}" y="16">Total ${K} at each snapshot</text>`;
}
const trendObs=new ResizeObserver(drawTrend);trendObs.observe(tf);

// 2 · Front line
function seg(){$('#mvp').setAttribute('aria-pressed',mv==='power');$('#mvk').setAttribute('aria-pressed',mv==='kills');}
function movers(D){
 if(mv==='power'&&!D.rows.some(r=>r.dp)&&D.rows.some(r=>r.dk)){mv='kills';seg();} // no power changes at all: show kills
 const key=mv==='power'?'dp':'dk',rows=D.rows.filter(r=>r[key]!=null);
 const g=[...rows].filter(r=>r[key]>0).sort((p,q)=>q[key]-p[key]).slice(0,8),d=[...rows].filter(r=>r[key]<0).sort((p,q)=>p[key]-q[key]).slice(0,8);
 const top=Math.max(1,...g.map(r=>r[key]),...d.map(r=>-r[key]));
 const bar=(r,neg)=>`<div class="row ${neg?'dn':''}"><span class="nm">${esc(r.name)}</span><span class="tr"><span class="br${neg?' neg':''}" style="width:${(Math.abs(r[key])/top*100).toFixed(1)}%"></span></span><span class="v num ${neg?'dn':'up'}">${sg(r[key])}</span></div>`;
 $('#gains').innerHTML=g.length?g.map(r=>bar(r,false)).join(''):'<p class="empty">No gains between these dates.</p>';
 $('#drops').innerHTML=d.length?d.map(r=>bar(r,true)).join(''):`<p class="empty">Nobody lost ${mv} between these dates.</p>`;
 $('#mvhead').textContent=ia===ib?'Pick two dates to see who pushed forward':g.length?`${g[0].name} pushed furthest: ${sg(g[0][key])} ${mv}`:canPick()?`No ${mv} gains from ${day((D.pair[mv]?snaps[D.pair[mv].a]:D.A).date)} to ${day((D.pair[mv]?snaps[D.pair[mv].b]:D.B).date)}`:`No ${mv} gains yet`;
}
$('#mvp').onclick=()=>{mv='power';seg();movers(diff());};
$('#mvk').onclick=()=>{mv='kills';seg();movers(diff());};

// 3 · Base build
function mix(D){
 const withC=D.rows.filter(r=>Array.isArray(r.cats)&&r.cats.length===5),tot=CATS.map((_,i)=>sum(withC,r=>r.cats[i])),all=sum(tot,x=>x)||1;
 const both=withC.filter(r=>r.dc),dTot=CATS.map((_,i)=>sum(both,r=>r.dc[i])),baseT=CATS.map((_,i)=>sum(both,r=>r.cats[i]-r.dc[i]));
 const best=ia===ib?-1:dTot.indexOf(Math.max(...dTot));
 if(!withC.length){$('#mixhead').textContent=`No power categories on ${day(D.B.date)}`;$('#stackbar').innerHTML='';$('#stackbar').hidden=true;$('#cats').innerHTML='';return;}
 $('#stackbar').hidden=false;
 $('#mixhead').textContent=!withC.length?'No category data on this date':best<0||!both.length?`${CATS[tot.indexOf(Math.max(...tot))]} is the biggest share of alliance power`:`${CATS[best]} grew the most across the base: ${sg(dTot[best])}`;
 $('#stackbar').innerHTML=withC.length?tot.map((t,i)=>`<div style="flex:${t};background:${CCOL[i]};color:#0a1a5c" title="${CATS[i]}">${t/all>.09?Math.round(t/all*100)+'%':''}</div>`).join(''):'';
 $('#cats').innerHTML=CATS.map((c,i)=>{const lead=[...withC].sort((p,q)=>q.cats[i]-p.cats[i])[0];
  return `<div class="cat"><span class="k"><span class="sw" style="background:${CCOL[i]}"></span>${c} · ${Math.round(tot[i]/all*100)}%</span><b class="num">${fmt(tot[i])}</b>`
  +(both.length&&ia!==ib?`<span class="d num ${cls(dTot[i])}">${sg(dTot[i])} (${pf(pct(baseT[i]+dTot[i],baseT[i]))})</span>`:'')
  +(lead?`<div class="lead">Top: ${esc(lead.name)} · ${fmt(lead.cats[i])}</div>`:'')+'</div>';}).join('');
}

// 4 · Kill feed
function arena(D){
 const g=D.rows.filter(r=>r.dk!=null&&r.dk>0).sort((p,q)=>q.dk-p.dk).slice(0,3),order=[1,0,2],h=[120,90,70];
 $('#killhead').textContent=ia===ib||!g.length?(canPick()?`Kill feed, ${day(D.B.date)}`:'Kill feed'):`${g[0].name} topped the kill feed: ${sg(g[0].dk)}`;
 $('#podium').innerHTML=g.length?order.filter(i=>g[i]).map(i=>`<div class="pod p${i+1}"><div class="who">${esc(g[i].name)}</div><div class="gain num">${sg(g[i].dk)}</div><div class="blk" style="height:${h[i]}px">${i+1}</div></div>`).join(''):'<p class="empty" style="grid-column:1/-1;text-align:center;color:#cbb7a6">Pick two dates to see who gained the most kills.</p>';
 // top 20 by kills gained between the two snapshots (players on both dates); total kills in small print
 const t=ia===ib?[]:D.rows.filter(r=>r.dk!=null).sort((p,q)=>q.dk-p.dk).slice(0,20),mx=t.length&&Math.max(t[0].dk,1);
 $('#ranks').innerHTML=t.length?t.map((r,i)=>`<li><span class="r">${i+1}</span><span><span>${esc(r.name)}</span><div class="meter"><i style="width:${(Math.max(r.dk,0)/mx*100).toFixed(1)}%"></i></div></span><span class="v num">${sg(r.dk)}<small>${fmt(r.kills)} total</small></span></li>`).join(''):'';
}

// 5 · Arena power (logged-in players only)
function apRow(D,k,label,el){
 const rows=D.rows.filter(r=>r[k]!=null).sort((a,b)=>b[k]-a[k]),dk='d'+k;
 if(!rows.length){el.innerHTML=`<div class="apm"><b>${label}</b></div><p class="empty">No ${label} arena power recorded on ${esc(day(D.B.date))}.</p>`;return null;}
 const tot=sum(rows,r=>r[k]),dt=sum(rows,r=>r[dk]);
 el.innerHTML=`<div class="apm"><b>${label}</b><span>Alliance total <strong class="num">${fmt(tot)}</strong> <span class="num ${cls(dt)}">${ia===ib?'':sg(dt)}</span> · ${rows.length} players</span>${rows.length>3?'<span class="aph">Slide for all players →</span>':''}</div>`
 +`<div class="apcards scroll">${rows.map((r,i)=>`<div class="apc${i<3?' t'+(i+1):''}"><span class="r">#${i+1}</span><span class="n">${esc(r.name)}</span><b class="num">${fmt(r[k])}</b>${k==='a3'&&r.f3?`<span class="f num">${r.f3.map((v,j)=>`F${j+1} ${fmt(v)}`).join(' · ')}</span>`:''}<span class="d num ${cls(r[dk])}">${r[dk]==null?'new':ia===ib?'':sg(r[dk])}</span></div>`).join('')}</div>`;
 return rows[0];
}
function arenaPower(D){
 $('#arena-power').hidden=$('#apnav').hidden=!showArena();if(!showArena())return;
 const t1=apRow(D,'a1','1v1',$('#ap1')),t3=apRow(D,'a3','3v3',$('#ap3'));
 ed3(D);
 $('#aphead').textContent=t1&&t3?(t1.name===t3.name?`${t1.name} rules both 1v1 and 3v3`:`${t1.name} rules 1v1, ${t3.name} rules 3v3`):'Arena power';
}

// 1v1 and 3v3 editors: logged-in players with write access type F1, F2, F3 for one player on the shown date.
// Saved into that date's snapshot on this phone, then synced to the private data repo (never public.json).
function ed3(D){
 const box=$('#ap3ed');box.hidden=$('#ap1ed').hidden=!(APP&&real&&typeof canEdit==='function'&&canEdit());if(box.hidden)return;
 $('#ap1date').textContent=`Saves to ${dayL(D.B.date)}. Type the number in full or like the game shows it (218.1M).`;
 $('#ap3date').textContent=`Saves to ${dayL(D.B.date)}. Type numbers in full or like the game shows them (85.2M).`;
 $('#e3list').innerHTML=D.B.players.map(p=>`<option value="${esc(p.name)}">`).join('');
}
const e3vals=()=>['#e3f1','#e3f2','#e3f3'].map(id=>{const t=$(id).value.trim();return t?typedPower(t):null;});
const e3total=()=>{const v=e3vals();$('#e3tot').textContent=v.every(x=>Number.isFinite(x))?fmt(v[0]+v[1]+v[2])+' ('+v.reduce((a,b)=>a+b,0).toLocaleString('en-US')+')':'–';};
const e3player=()=>{const k=norm($('#e3n').value);return k?snaps[ib].players.find(p=>norm(p.name)===k):null;};
if(APP){
 ['#e3f1','#e3f2','#e3f3'].forEach(id=>$(id).addEventListener('input',e3total));
 $('#e3n').addEventListener('change',()=>{const p=e3player(),f=p&&Array.isArray(p.arena3v3f)?p.arena3v3f:[];
  ['#e3f1','#e3f2','#e3f3'].forEach((id,j)=>$(id).value=Number.isFinite(f[j])?f[j]:'');e3total();$('#e3msg').textContent=p?'':'New name: this adds the player to this date.';});
 const save=async del=>{
  const name=$('#e3n').value.trim();if(!name){$('#e3msg').textContent='Type a player name.';return;}
  const v=e3vals();if(!del&&!v.every(x=>Number.isFinite(x)&&x>=0)){$('#e3msg').textContent='Enter F1, F2 and F3.';return;}
  if(!needWho())return;
  const date=snaps[ib].date,s=(await allSnaps()).find(x=>x.date===date);if(!s)return;
  let p=s.players.find(q=>norm(q.name)===norm(name));
  if(del){if(!p||!Number.isFinite(p.arena3v3)){$('#e3msg').textContent='No 3v3 saved for this player.';return;}delete p.arena3v3;delete p.arena3v3f;}
  else{if(!p){p={name,power:NaN,kills:NaN,cats:null};s.players.push(p);}p.arena3v3=v[0]+v[1]+v[2];p.arena3v3f=v;}
  await putSnap(s,false,`${del?'Removed':'Set'} 3v3 for ${p.name}`);
  $('#e3msg').textContent=del?`Removed 3v3 for ${p.name}.`:`Saved: ${p.name} 3v3 total ${fmt(p.arena3v3)}.`;
  await boot();};
 $('#e3save').onclick=()=>save(false);$('#e3del').onclick=()=>save(true);
 // 1v1 editor: same idea, one number (arena1v1) for one player on the shown date. Private data only.
 $('#e1n').addEventListener('change',()=>{const k=norm($('#e1n').value),p=k?snaps[ib].players.find(q=>norm(q.name)===k):null;
  $('#e1v').value=p&&Number.isFinite(p.arena1v1)?p.arena1v1:'';$('#e1msg').textContent=p?'':'New name: this adds the player to this date.';});
 const save1=async del=>{
  const name=$('#e1n').value.trim();if(!name){$('#e1msg').textContent='Type a player name.';return;}
  const v=typedPower($('#e1v').value);if(!del&&!(Number.isFinite(v)&&v>=0)){$('#e1msg').textContent='Enter the 1v1 power.';return;}
  if(!needWho())return;
  const date=snaps[ib].date,s=(await allSnaps()).find(x=>x.date===date);if(!s)return;
  let p=s.players.find(q=>norm(q.name)===norm(name));
  if(del){if(!p||!Number.isFinite(p.arena1v1)){$('#e1msg').textContent='No 1v1 saved for this player.';return;}delete p.arena1v1;$('#e1v').value='';}
  else{if(!p){p={name,power:NaN,kills:NaN,cats:null};s.players.push(p);}p.arena1v1=v;}
  await putSnap(s,false,`${del?'Removed':'Set'} 1v1 for ${p.name}`);
  $('#e1msg').textContent=del?`Removed 1v1 for ${p.name}.`:`Saved: ${p.name} 1v1 ${fmt(p.arena1v1)}.`;
  await boot();};
 $('#e1save').onclick=()=>save1(false);$('#e1del').onclick=()=>save1(true);
}

// 6 · Players
function playerTable(D){
 const q=$('#q').value.trim().toLowerCase(),rows=D.rows.filter(r=>!q||String(r.name).toLowerCase().includes(q));
 const SK=sortK==='power'&&!has(D.B.players,'power')?'kills':sortK; // no power on this date: rank by kills
 rows.sort((a,b)=>{const x=a[SK],y=b[SK];if(SK==='name')return sortD*String(x).localeCompare(String(y));return sortD*((x??-1e18)-(y??-1e18))||String(a.name).localeCompare(String(b.name));});
 const RK=has(D.B.players,'power')?'power':'kills',rank=new Map([...D.rows].sort((a,b)=>(b[RK]??-1)-(a[RK]??-1)).map((r,i)=>[r.name,i+1]));
 // logged-in players also get Arena 1v1 and 3v3 columns (sortable); visitors never see arena power
 const ar=showArena(),nc=ar?7:5;document.querySelectorAll('#tbl .arc').forEach(th=>th.hidden=!ar);
 $('#playershead').textContent=`Players on ${day(D.B.date)}: ${D.rows.length}`;
 document.querySelectorAll('#tbl th').forEach(th=>{if(th.dataset.k===SK)th.setAttribute('aria-sort',sortD>0?'ascending':'descending');else th.removeAttribute('aria-sort');});
 $('#tbl tbody').innerHTML=rows.length?rows.map(r=>{const n=esc(r.name),o=open.has(r.name);
  return `<tr class="m" data-n="${n}" aria-expanded="${o}"><td><span class="rk">${rank.get(r.name)}.</span> ${n}${r.isNew?'<span class="badge">New</span>':''}</td><td class="num">${fmt(r.power)}${r.pAt&&canPick()?`<small class="at">${esc(day(r.pAt))}</small>`:''}</td><td class="num ${cls(r.dp)}">${sg(r.dp)}</td><td class="num">${fmt(r.kills)}${r.kAt&&canPick()?`<small class="at">${esc(day(r.kAt))}</small>`:''}</td><td class="num ${cls(r.dk)}">${sg(r.dk)}</td>${ar?`<td class="num">${fmt(r.a1)}</td><td class="num">${fmt(r.a3)}</td>`:''}</tr>`
  +(o?`<tr class="x"><td colspan="${nc}">${r.cats?`<div class="cg">${CATS.map((c,i)=>`<span>${c}: <b class="num">${fmt(r.cats[i])}</b> <span class="num ${cls(r.dc&&r.dc[i])}">${r.dc?sg(r.dc[i]):''}</span></span>`).join('')}</div>`:'No categories: this player came from a ranking screen.'}${showArena()&&(r.a1!=null||r.a3!=null)?`<div class="cg" style="margin-top:6px"><span>Arena 1v1: <b class="num">${fmt(r.a1)}</b></span><span>Arena 3v3: <b class="num">${fmt(r.a3)}</b>${r.f3?` (${r.f3.map((v,j)=>`F${j+1} ${fmt(v)}`).join(' + ')})`:''}</span></div>`:''}</td></tr>`:'');}).join('')
  :`<tr><td colspan="${nc}" class="empty">No player matches that name.</td></tr>`;
 $('#left').textContent=D.left.length?`Not on ${day(D.B.date)} (were on ${day(D.A.date)}): ${D.left.map(p=>p.name).join(', ')}`:'';
}
$('#tbl thead').onclick=e=>{const k=e.target.closest('th')?.dataset.k;if(!k)return;sortD=k===sortK?-sortD:(k==='name'?1:-1);sortK=k;playerTable(diff());};
$('#tbl tbody').onclick=e=>{const tr=e.target.closest('tr.m');if(!tr)return;const n=snaps[ib].players.find(p=>String(p.name)===tr.dataset.n)?.name;if(n==null)return;open.has(n)?open.delete(n):open.add(n);playerTable(diff());};
$('#q').oninput=()=>playerTable(diff());

function gate(){
 const ok=canPick();$('#pick').hidden=!ok;
 if(!ok)defPick();
}
function render(){gate();const D=diff();overview(D);movers(D);mix(D);arena(D);arenaPower(D);playerTable(D);if(tabbed())setTabs();} // Arena power may have just appeared or gone
$('#da').onchange=e=>{ia=+e.target.value;render();};
$('#db').onchange=e=>{ib=+e.target.value;render();};

// sticky menu: tap scrolls to the section (or opens it as a tab when logged in), the current section stays highlighted
const nav=$('.nav'),links=[...nav.querySelectorAll('a')];
const smooth=()=>matchMedia('(prefers-reduced-motion: no-preference)').matches?'smooth':'auto';
// logged in: one section at a time, like tabs (Dashboard, Kill feed, … Manage). Visitors keep the long scrolling page.
const bands=[...document.querySelectorAll('section.band')];
const tabbed=()=>document.body.classList.contains('tabs');
function showTab(id,top){
 const s=bands.find(b=>b.id===id&&!b.hidden)||bands[0];id=s.id;
 bands.forEach(b=>b.classList.toggle('cur',b===s));curSec=id;mark(id);
 try{history.replaceState(null,'',id==='overview'?location.pathname+location.search:'#'+id);}catch(e){}
 if(top!==false)scrollTo(0,0);}
function setTabs(){
 const on=APP&&loggedIn();document.body.classList.toggle('tabs',on);
 if(on){const h=location.hash.slice(1);showTab(bands.some(b=>b.id===h&&!b.hidden)?h:(curSec||'overview'),false);}
 else bands.forEach(b=>b.classList.remove('cur'));}
nav.onclick=e=>{const a=e.target.closest('a');if(!a)return;e.preventDefault();const id=a.getAttribute('href').slice(1);
 if(tabbed()){showTab(id);return;}
 const s=$('#'+id);if(s)s.scrollIntoView({behavior:smooth(),block:'start'});mark(id);};
// the header Upload / Manage button opens the Manage tab
$('#hqbtn').addEventListener('click',e=>{if(tabbed()){e.preventDefault();showTab('hq');}});
function mark(id){links.forEach(l=>{const on=l.getAttribute('href')==='#'+id;l.classList.toggle('on',on);if(on){l.setAttribute('aria-current','true');nav.scrollTo({left:l.offsetLeft-(nav.clientWidth-l.offsetWidth)/2,behavior:smooth()});}else l.removeAttribute('aria-current');});}
// hide the menu while scrolling down, show it again on a small scroll up
let lastY=scrollY,ticking=false,lockUntil=0;
function onScroll(){const y=scrollY,dy=y-lastY;
 if(y<80||Date.now()<lockUntil)nav.classList.remove('hid');
 else if(dy>8)nav.classList.add('hid');
 else if(dy<-8)nav.classList.remove('hid');
 if(Math.abs(dy)>8||y<80)lastY=y;ticking=false;}
addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(onScroll);}},{passive:true});
nav.addEventListener('click',()=>{lockUntil=Date.now()+1200;nav.classList.remove('hid');},true);
let curSec='';
const secObs=new IntersectionObserver(es=>{if(tabbed())return;const v=es.filter(e=>e.isIntersecting);if(!v.length)return;const id=v[0].target.id;if(id!==curSec){curSec=id;mark(id);}},{rootMargin:'-70px 0px -65% 0px'});
document.querySelectorAll('section.band').forEach(s=>secObs.observe(s));
mark('overview');
setTabs();
if(!APP){fillPick();render();}
// data: logged-in players see this phone's synced snapshots, visitors see public.json
async function boot(){
 let ok=false;
 if(APP&&loggedIn()){try{ok=load(await allSnaps());}catch(e){}}
 if(!ok){try{const r=await fetch('public.json?v='+Date.now(),{cache:'no-store'});if(r.ok)ok=load(await r.json());}catch(e){}}
 if(ok){real=true;render();}
}
// Player login: alliance password and saved login from sync.js
function showWho(){const c=cfg(),p=$('#whop');p.hidden=!c;if($('#logout'))$('#logout').hidden=!c;if(c)p.textContent=c.ro?'View only':'Logged in'+(c.who?' · '+c.who:'');}
async function login(){
 showWho();if(!APP)return;
 ['#logout','#logout2'].forEach(id=>{if($(id))$(id).onclick=()=>logout();});
 if(!$('#lockname').value)$('#lockname').value=pref('lastwho','');
 if(loggedIn()){$('#lockcard').hidden=true;sync();return;}
 const u=await getUnlock();$('#lockcard').hidden=!u;if(!u)return;
 const go=async()=>{const pw=$('#lockpw').value,name=$('#lockname').value.trim().slice(0,30);
  if(!name){$('#lockmsg').textContent='Enter your username.';return;}if(!pw)return;
  $('#lockgo').disabled=true;$('#lockmsg').textContent='Unlocking…';
  if(await tryUnlock(u,pw,name)){$('#lockcard').hidden=true;$('#lockpw').value='';showWho();if(typeof hqRefresh==='function')hqRefresh();setTabs();toast('Logged in. Manage is in the menu.');await boot();sync();}
  else $('#lockmsg').textContent='Wrong password.';
  $('#lockgo').disabled=false;};
 $('#lockgo').onclick=go;$('#lockpw').onkeydown=e=>{if(e.key==='Enter')go();};
}
// a sync that downloaded new snapshots: redraw with them
addEventListener('datachanged',()=>{if(loggedIn())boot();});
window.dashWho=showWho; // manage.js updates the name in the header after Change name
boot();login();
}
