/* import.js: Import tab. Name matching against every player saved before this date (newest numbers), review screen, save. Players read from the Ranking screen (src:'rank') have no categories, so they need a name and power and/or kills.
   Players read from the Members screen (src:'members') bring arena1v1 (Arena Power mode; login-only, never in public.json)
   and/or a rounded total power (Personal Power mode; powerApprox, an exact number already saved for that date is kept). */
let prevLeft=[];
function matchAgainst(players,prev,learned){
 players.forEach(p=>{p.flags=Array.isArray(p.flag)?p.flag:p.flag?[p.flag]:[];delete p.flag;
  // p.read keeps what the OCR read; if it differs from the saved name, the correction is learned on save
  p.read=p.name;const r=resolveName(learned||{},p.name);if(r!==p.name){p.learned=p.name;p.name=r;}});
 prevLeft=[];
 if(prev){
  const taken=new Set(),m=new Map();
  players.forEach(p=>{const q=prev.players.find(q=>!taken.has(q)&&norm(q.name)===norm(p.name));if(q&&p.name){taken.add(q);m.set(p,[q,1]);}});
  players.forEach(p=>{if(m.has(p))return;let best=null,bs=0;
   prev.players.forEach(q=>{if(taken.has(q))return;const s=sim(p.name,q.name);if(s>bs){bs=s;best=q;}});
   if(best&&bs>=.6){taken.add(best);m.set(p,[best,bs]);}});
  players.forEach(p=>{const mm=m.get(p);if(!mm){p.need=true;return;}const [q,s]=mm;
   // a close but different name (a letter or two off) is never matched silently: the review asks "Is this …?"
   if(s<1){p.verify={to:q.name,q,ans:null,off:lev(norm(p.name),norm(q.name))};return;}
   checkStats(p,q);});
  prevLeft=prev.players.filter(q=>!taken.has(q));
 }
 const seen={};players.forEach(p=>{const k=norm(p.name);if(k)(seen[k]=seen[k]||[]).push(p);});
 Object.values(seen).forEach(a=>{if(a.length>1)a.forEach(p=>p.flags.push('Duplicate name'));});
 return players;}

function checkStats(p,q){
 if(Number.isFinite(p.kills)&&p.kills<q.kills)p.flags.push('Kills went down since last snapshot');
 if(Number.isFinite(p.power)&&q.power>0&&p.power<q.power*.8)p.flags.push('Power dropped more than 20%');
 if(q.kills>0&&p.kills>q.kills*2)p.flags.push('Kills more than doubled');}

/* ---------- import UI ---------- */
let pending=[],known=[];
// every player name saved so far (latest spelling), for the "Existing player" link on each row
// everyone saved before this date, each with their newest numbers. A player missing from the last snapshot
// (a partial upload, or a screen that was skipped) is still compared with their last known numbers, not called new.
function roster(snaps,date){const m=new Map();let last=null;
 snaps.filter(s=>s.date<date).forEach(s=>{last=s.date;s.players.forEach(q=>{if(q.name)m.set(norm(q.name),q);});});
 return last?{date:last,players:[...m.values()]}:null;}
function knownNames(snaps){const m=new Map();snaps.forEach(s=>s.players.forEach(q=>{if(q.name)m.set(norm(q.name),{name:q.name,power:q.power});}));return [...m.values()];}
$('#go').onclick=async()=>{
 const fs=[...$('#vid').files];if(!fs.length){alert('Pick a video or screenshots first');return;}
 const date=$('#date').value;if(!date){alert('Pick a date');return;}
 $('#go').disabled=true;$('#prog').hidden=false;$('#review').hidden=true;
 try{
  await ensureOCR(); // the text reader loads only when needed (manage.js)
  const out=await processFiles(fs,(p,m)=>{$('#prog').value=p;$('#stat').textContent=m;});let players=out.players;
  const snaps=await allSnaps();const prev=roster(snaps,date);
  pending=matchAgainst(players,prev,learnedNames(snaps));known=knownNames(snaps);
  $('#stat').textContent=`Done: ${pending.length} players read.`+(out.memRows?` ${out.memRows} Members-screen card(s) read.`:'')+(out.skipped?` ${out.skipped} screen(s) skipped`+(out.why&&out.why.length?` (${out.why.join('; ')}).`:` (not a Details screen, or the numbers didn’t add up). Pause longer on those players and record them again.`):'')+(prev?` Compared with ${prev.date}.`:' First snapshot, so nothing to compare yet.');
  const w=p=>p.flags.length+(p.need||(p.verify&&!p.verify.ans)?2:0);pending.sort((a,b)=>w(b)-w(a));renderReview();
 }catch(e){$('#stat').textContent='Error: '+e.message;}
 $('#go').disabled=false;$('#prog').hidden=true;
};
const catSum=p=>(p.cats||[]).reduce((a,b)=>a+b,0);
// ranking rows: only power and/or kills, nothing to cross-check
const fromRank=p=>(p.src==='rank'||p.src==='members'||p.src==='manual')&&!(Array.isArray(p.cats)&&p.cats.some(Number.isFinite));
const valid=p=>fromRank(p)?(Number.isFinite(p.power)||Number.isFinite(p.kills)||Number.isFinite(p.arena1v1)):aligned(p);
// arena power can be typed like the game shows it (218.1M) or in full
const arenaIn=t=>{const v=typedPower(t);return Number.isFinite(v)?v:toNum(t);};
const aligned=p=>Array.isArray(p.cats)&&p.cats.length===5&&p.cats.every(Number.isFinite)&&Number.isFinite(p.power)&&Number.isFinite(p.kills)&&catSum(p)===p.power;
// "An existing player": every saved player, closest name first; players nobody on this upload matched come before the rest
function candidates(p){
 const used=new Set(pending.filter(x=>x!==p&&x.res&&x.res.from).map(x=>norm(x.res.from))),left=new Set(prevLeft.map(q=>norm(q.name)));
 const all=new Map();prevLeft.concat(known).forEach(q=>{const k=norm(q.name);if(q.name&&!used.has(k)&&!all.has(k))all.set(k,q);});
 const pw=q=>Number.isFinite(q.power)&&Number.isFinite(p.power)?Math.abs(q.power-p.power):Infinity;
 return [...all.values()].sort((a,b)=>left.has(norm(b.name))-left.has(norm(a.name))||sim(p.name,b.name)-sim(p.name,a.name)||pw(a)-pw(b)||String(a.name).localeCompare(String(b.name)));}
// "Is this STINKY001?" for a name close to a saved player. Yes = same player (the reading is learned on save), No = ask new or which player
function verifyHTML(p,i){const v=p.verify;
 if(!v||v.ans==='no')return '';
 if(v.ans==='yes')return `<div class="ask"><span class="pos">✓ Same player as “${esc(v.to)}”. “${esc(v.was)}” will be recognised next time.</span> <button class="g" data-vu="${i}">Change</button></div>`;
 return `<div class="ask"><b>Is “${esc(p.name||'?')}” the saved player “${esc(v.to)}”?</b><div class="mu">The names are ${v.off>2?'similar':v.off+' letter'+(v.off>1?'s':'')+' apart'}${Number.isFinite(v.q.power)?`. “${esc(v.to)}” last had ${fmt(v.q.power)} power`:''}.</div>
  <div class="row"><button class="g" data-vy="${i}">Yes, “${esc(v.to)}”</button><button class="g" data-vn="${i}">No, someone else</button></div></div>`;}
function askHTML(p,i){
 if(!p.need)return '';
 if(p.res){const t=p.res==='new'?'New player':`Existing player “${esc(p.res.from)}” (${p.res.mode==='changed'?'changed their name':'name was misread'})`;
  return `<div class="ask"><span class="pos">✓ ${t}</span> <button class="g" data-undo="${i}">Change</button></div>`;}
 let h=`<div class="ask"><b>“${esc(p.name||'?')}” is not a saved player yet. Is this…</b><div class="row"><button class="g" data-new="${i}">A new player</button><button class="g" data-ex="${i}">An existing player</button></div>`;
 if(p.ex){const c=candidates(p);
  h+=c.length?`<select data-pick="${i}"><option value="">Which player?</option>${c.map(q=>`<option value="${esc(q.name)}"${p.pick===q.name?' selected':''}>${esc(q.name)}${Number.isFinite(q.power)?' · '+fmt(q.power)+' power':''}</option>`).join('')}</select>`:'<div class="mu">No players saved yet, so there is nobody to pick.</div>';
  if(p.pick)h+=`<div class="row"><button class="g" data-mode="changed" data-i="${i}">They changed their name</button><button class="g" data-mode="misread" data-i="${i}">I misread, use old name</button></div>`;}
 return h+'</div>';}
// "Existing player" on every row: link the read name to a player already saved; on save the stats go to that player and the name is learned for next time
function linkHTML(p,i){
 if(p.link)return `<div class="ask"><span class="pos">✓ Linked to existing player “${esc(p.link.to)}”. Stats will be saved to them, and “${esc(p.link.was)}” will be recognised next time.</span> <button class="g" data-unlink="${i}">Unlink</button></div>`;
 if(!p.linkOpen)return '';
 const c=[...known].sort((a,b)=>sim(p.name,b.name)-sim(p.name,a.name)||String(a.name).localeCompare(String(b.name)));
 return `<div class="ask">${c.length?`<select data-linkto="${i}"><option value="">Link “${esc(p.name||'?')}” to which player?</option>${c.map(q=>`<option value="${esc(q.name)}">${esc(q.name)}${Number.isFinite(q.power)?' · '+fmt(q.power)+' power':''}</option>`).join('')}</select>`:'<div class="mu">No players saved yet, so there is nobody to link to.</div>'} <button class="g" data-linkx="${i}">Cancel</button></div>`;}
// Members-screen numbers: which power is it? Picked by the app from the switch label, changeable here; asked when the app couldn't tell.
const PTYPES=[['personal','Personal power (total)'],['arena','Arena 1v1 power']];
const memOpen=p=>(p.mem||[]).filter(m=>!m.t);
function typeHTML(p,i){
 if(!(p.mem||[]).length)return '';
 return p.mem.map((m,j)=>`<div class="${m.t?'ptype':'ask ptype'}">${m.t?'':`<b>The app read ${fmt(m.v)} from the Members screen but couldn’t tell which power it is. Please pick:</b>`}
  <div class="row" style="align-items:center"><label style="margin:0">Power type${p.mem.length>1?' for '+fmt(m.v):''}</label><select data-pt="${i}" data-k="${j}">${m.t?'':'<option value="" selected>Which power is this?</option>'}${PTYPES.map(([v,l])=>`<option value="${v}"${m.t===v?' selected':''}>${l}</option>`).join('')}</select></div></div>`).join('');}
function renderReview(){
 const un=pending.filter(p=>p.need&&!p.res||p.verify&&!p.verify.ans).length,fl=pending.filter(p=>p.flags.length).length,pt=pending.filter(p=>memOpen(p).length).length;
 $('#sum').textContent=`${pending.length} players · ${un} to identify · ${fl} flagged`+(pt?` · ${pt} power type to pick`:'');
 $('#review').hidden=false;
 $('#plist').innerHTML=(pt>1?`<div class="card ask"><b>${pt} players read from the Members screen: the app couldn’t tell if the switch was on Personal Power or Arena Power.</b> Set all of them to:
  <div class="row">${PTYPES.map(([v,l])=>`<button class="g" data-ptall="${v}">${l}</button>`).join('')}</div><div class="mu">You can still change each player below.</div></div>`:'')+pending.map((p,i)=>`<div class="card pl">
  ${p.img?`<img src="${p.img}" alt="name">`:''}
  <div style="flex:1;min-width:0"><label>Name</label><div class="row" style="flex-wrap:nowrap;margin:0"><input class="n" style="flex:1;min-width:0;width:auto" data-i="${i}" data-f="name" value="${esc(p.name)}">${p.link?'':`<button class="g" data-link="${i}" style="white-space:nowrap">Existing player</button>`}</div>
  ${linkHTML(p,i)}
  <div class="row"><div><label>Power</label><input class="v" inputmode="numeric" data-i="${i}" data-f="power" value="${Number.isFinite(p.power)?p.power:''}"></div>
  <div><label>Kills</label><input class="v" inputmode="numeric" data-i="${i}" data-f="kills" value="${Number.isFinite(p.kills)?p.kills:''}"></div>
  ${Number.isFinite(p.arena1v1)||p.src==='manual'?`<div><label>Arena 1v1</label><input class="v" data-i="${i}" data-f="arena1v1" value="${Number.isFinite(p.arena1v1)?p.arena1v1:''}"></div>`:''}</div>
  ${p.src==='manual'?'<div class="mu">Added by hand. Fill in what you know: power, kills and/or arena 1v1 power (218.1M or the full number).</div>'
  :p.src==='members'&&fromRank(p)?`<div class="mu">From the Members screen: ${[p.powerApprox&&'total power (Personal Power)',Number.isFinite(p.arena1v1)&&'arena 1v1 power (only logged-in players see it)',memOpen(p).length&&'power of an unknown type'].filter(Boolean).join(' and ')}, rounded like the game shows it. Compare it with the screenshot.</div>`
  :fromRank(p)?`<div class="mu">From the Ranking screen: only ${[Number.isFinite(p.power)&&'power',Number.isFinite(p.kills)&&'kills'].filter(Boolean).join(' and ')||'a name'} read. These numbers have no built-in check, so compare them with the screenshot.</div>`:`<div class="cats">${CATS.map((c,j)=>`<div><label>${c}</label><input class="v" inputmode="numeric" data-i="${i}" data-c="${j}" value="${Number.isFinite((p.cats||[])[j])?p.cats[j]:''}"></div>`).join('')}</div>
  <div class="${aligned(p)?'pos':'flag'}">${aligned(p)?'✓ All 7 values line up (categories add up to total power)':`⚠ Categories add up to ${fmt(catSum(p))} but total power is ${fmt(p.power)}`}</div>`}
  ${typeHTML(p,i)}
  ${fromRank(p)&&!valid(p)&&!memOpen(p).length?'<div class="flag">⚠ Enter power, kills or arena power</div>':''}
  ${p.learned?`<div class="mu">Read as “${esc(p.learned)}”, corrected to the name learned earlier.</div>`:''}
  ${p.flags.map(f=>`<div class="flag">⚠ ${esc(f)}</div>`).join('')}
  ${p.link?'':verifyHTML(p,i)+askHTML(p,i)}
  <div class="row"><button class="g danger" data-del="${i}">Remove</button></div></div></div>`).join('')
  +'<div class="row"><button class="g" data-addp="1">+ Add a player by hand</button></div>';
}
$('#plist').addEventListener('change',e=>{const t=e.target,d=t.dataset;
 if(d.pt!=null){const p=pending[d.pt];memSetType(p,p.mem[d.k],t.value);renderReview();return;}
 if(d.pick!=null){pending[d.pick].pick=t.value;renderReview();return;}
 if(d.linkto!=null){const p=pending[d.linkto];if(!t.value)return;
  p.link={was:p.name,to:t.value,need:p.need,res:p.res,flags:p.flags,orig:p.orig,verify:p.verify};p.name=t.value;p.need=false;p.res=null;p.verify=null;p.linkOpen=false;
  p.flags=p.flags.filter(f=>f!=='Duplicate name'&&!f.startsWith('Name “'));renderReview();return;}
 if(d.i==null)return;const p=pending[d.i];
 if(d.c!=null){p.cats=p.cats||[];p.cats[d.c]=toNum(t.value);renderReview();return;}
 if(!d.f)return;p[d.f]=d.f==='name'?t.value.trim():d.f==='arena1v1'||d.f==='power'?arenaIn(t.value):toNum(t.value);if(d.f==='power')delete p.powerApprox;if(d.f!=='name')renderReview();});
$('#plist').addEventListener('click',e=>{const bt=e.target.closest('button');if(!bt)return;const d=bt.dataset;
 if(d.del!=null)pending.splice(d.del,1);
 else if(d.addp){pending.push({name:'',power:NaN,kills:NaN,cats:null,src:'manual',flags:[],need:false});renderReview();
  const ns=document.querySelectorAll('#plist input.n'),n=ns[ns.length-1];if(n){n.scrollIntoView({block:'center'});n.focus();}return;}
 else if(d.ptall)pending.forEach(p=>memOpen(p).forEach(m=>memSetType(p,m,d.ptall)));
 else if(d.new!=null)pending[d.new].res='new';
 else if(d.ex!=null)pending[d.ex].ex=true;
 else if(d.link!=null)pending[d.link].linkOpen=true;
 else if(d.linkx!=null)pending[d.linkx].linkOpen=false;
 else if(d.unlink!=null){const p=pending[d.unlink],l=p.link;p.name=l.was;p.need=l.need;p.res=l.res;p.flags=l.flags;p.orig=l.orig;p.verify=l.verify;p.link=null;}
 else if(d.vy!=null){const p=pending[d.vy],v=p.verify;v.ans='yes';v.was=p.name;v.flags=p.flags.slice();p.name=v.to;checkStats(p,v.q);}
 else if(d.vn!=null){const p=pending[d.vn];p.verify.ans='no';p.need=true;p.res=null;}
 else if(d.vu!=null){const p=pending[d.vu],v=p.verify;p.name=v.was;p.flags=v.flags;v.ans=null;}
 else if(d.undo!=null&&pending[d.undo].verify&&pending[d.undo].verify.ans==='no'&&!pending[d.undo].res){const p=pending[d.undo];p.verify.ans=null;p.need=false;}
 else if(d.undo!=null){const p=pending[d.undo];if(p.orig!=null){p.name=p.orig;p.orig=null;}p.res=null;p.ex=false;p.pick='';}
 else if(d.mode){const p=pending[d.i];p.res={from:p.pick,mode:d.mode};if(d.mode==='misread'){p.orig=p.name;p.name=p.pick;}}
 else return;
 renderReview();});
$('#save').onclick=async()=>{
 if(!needWho())return;
 const date=$('#date').value;
 if(pending.some(p=>p.verify&&!p.verify.ans)){alert('Some names are close to a saved player. Answer “Is this …?” for each of them first.');return;}
 if(pending.some(p=>p.need&&!p.res)){alert('For each name marked “not a saved player yet”, choose new player or existing player.');return;}
 const npt=pending.filter(p=>memOpen(p).length).length;
 if(npt){alert(`${npt} player(s) from the Members screen need a power type. Pick Personal power or Arena 1v1 power for each (or use “Set all of them”).`);return;}
 const bad=pending.filter(p=>!p.name||!valid(p));
 if(bad.length){alert(`${bad.length} player(s) are missing a name, or their values don’t line up (the 5 categories must add up to total power; ranking and arena players need power, kills or arena power). Fix or remove them.`);return;}
 const all=await allSnaps(),old=all.find(s=>s.date===date);
 if(old&&!confirm(`A snapshot for ${date} already exists. Add these players to it? Players already in it get the new numbers; everyone else is kept.`))return;
 // players who changed their name: carry their history over to the new name
 const ren=pending.filter(p=>p.res&&p.res.mode==='changed');
 for(const s of all){if(s.date===date)continue;let c=false;
  s.players.forEach(q=>{const r=ren.find(p=>norm(p.res.from)===norm(q.name));if(r){q.name=r.name;c=true;}});if(c)await putSnap(s,false,'Renamed '+ren.map(p=>`${p.res.from} → ${p.name}`).join(', '));}
 const fresh=pending.map(({name,img,power,kills,cats,arena1v1,powerApprox})=>({name,img,power,kills,cats:Array.isArray(cats)&&cats.some(Number.isFinite)?cats:null,...(Number.isFinite(arena1v1)?{arena1v1}:{}),...(powerApprox?{powerApprox}:{})}));
 // learn every corrected name (typed over, matched to an old name, or "I misread")
 const learn=pending.filter(p=>p.read&&norm(p.read)!==norm(p.name)).map(p=>[p.read,p.name]);
 await putSnap(addAliases({date,players:mergeInto(old?old.players:[],fresh).map(({powerApprox,...p})=>p),log:old?old.log:[],...(old&&old.aliases?{aliases:old.aliases}:{})},learn),false,old?`Added or updated ${fresh.length} players`:`Imported ${fresh.length} players`);
 resetSel=true;window.dispatchEvent(new Event("datachanged"));
 $('#review').hidden=true;const miss=await missingAfterSave(date);
 $('#stat').innerHTML=`Saved ${pending.length} players for ${esc(date)}.${miss?esc(miss)+' <button class="g" id="seemiss">See who</button>':''} Tip: export a backup in Manage > Data.`;pending=[];
 ckDate=date;await renderMissing();const sm=$('#seemiss');if(sm)sm.onclick=()=>$('#ckmissbox').scrollIntoView({behavior:'smooth',block:'start'});
};

// adds newly read players to an existing snapshot of the same date
function mergeInto(oldP,fresh){
 const out=oldP.map(p=>({...p}));
 fresh.forEach(n=>{const q=out.find(p=>norm(p.name)===norm(n.name));
  if(!q){out.push(n);return;}
  // rounded power from the Members screen (277.1M) does not replace an exact number that rounds the same
  if(Number.isFinite(n.power)&&!(n.powerApprox&&Number.isFinite(q.power)&&Math.abs(q.power-n.power)<=5e4))q.power=n.power;if(Number.isFinite(n.kills))q.kills=n.kills;if(Number.isFinite(n.arena1v1))q.arena1v1=n.arena1v1;
  if(n.cats)q.cats=n.cats;else if(q.cats&&q.cats.reduce((a,b)=>a+b,0)!==q.power)q.cats=null; // old categories no longer add up
  if(n.img&&!q.img)q.img=n.img;});
 return out;}
