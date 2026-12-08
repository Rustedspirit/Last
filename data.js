/* data.js: Manage > Data. Snapshot list, cloud sync settings, backup export/import. */
async function renderData(){
 const s=await allSnaps(),c=GH();
 $('#syncon').hidden=!c;$('#syncoff').hidden=!!c;$('#ghadv').open=false;
 $('#syncmode').textContent=c&&c.ro?' (view only)':'';
 $('#ghrepo').value=(c||{}).repo||DEFAULT_REPO;$('#ghro').checked=!!(c&&c.ro);
 $('#ghtok').placeholder=c?'Token saved on this device (paste to replace)':'Token (starts with github_pat_)';
 $('#lkout').hidden=$('#lkcopy').hidden=true;$('#lkout').value='';
 $('#whorow').hidden=!c||(c.ro&&!c.sb);$('#whoname').textContent=who()||'(not set)';
 const sb=!!(c&&c.sb);$('#ghadv').hidden=sb;$('#whoedit').textContent=sb?'Log out':'Change name'; // personal accounts: no tokens, the name is the account
 $('#snaps').innerHTML=s.length?[...s].reverse().map(x=>`<div class="snap"><span style="flex:1"><b style="color:var(--tx)">${x.date}</b> · ${x.players.length} players${x.dirty&&c&&!c.ro?' · <span class="flag">not uploaded yet</span>':''}${logHTML(x.log)}</span><button class="g danger" data-d="${x.date}">Delete</button></div>`).join(''):'None yet.';
 $('#ver').textContent=`Alliance dashboard ${APP_VERSION}`;}
// who changed this snapshot: the latest change, then the full list when tapped
const when=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});};
const logLine=e=>`<b>${esc(e.by)}</b> · ${esc(e.what)} · ${when(e.at)}`;
function logHTML(log){if(!log||!log.length)return '';const r=[...log].reverse();
 return r.length===1?`<div class="small">${logLine(r[0])}</div>`:`<details class="small"><summary>${logLine(r[0])}</summary>${r.slice(1).map(e=>`<div>${logLine(e)}</div>`).join('')}</details>`;}
$('#whoedit').onclick=()=>{if((GH()||{}).sb){if(confirm('Log out on this phone?'))sbLogout();return;}const n=(prompt('Your name (shown on every change you make)',who())||'').trim();if(n){setWho(n);renderData();if(window.dashWho)dashWho();}else alert('The name cannot be empty.');};
$('#ghnow').onclick=()=>sync();
$('#ghlinkgo').onclick=()=>{if(!useSetup($('#ghlink').value)){alert('That does not look like a setup link. Ask for a new one.');return;}
 $('#ghlink').value='';location.reload();};
$('#lkmake').onclick=()=>{const t=$('#lktok').value.trim()||(GH()||{}).token;
 if(!t){alert('Paste a token first.');return;}
 $('#lkout').value=makeSetupLink(t,$('#lkro').checked);$('#lkout').hidden=$('#lkcopy').hidden=false;$('#lktok').value='';};
$('#lkcopy').onclick=async()=>{try{await navigator.clipboard.writeText($('#lkout').value);toast('Link copied. Send it privately.');}catch(e){$('#lkout').select();}};
$('#snaps').addEventListener('click',async e=>{const d=e.target.dataset.d;if(d&&needWho()&&confirm(`Delete snapshot ${d}?`)){await delSnap(d);resetSel=true;renderData();window.dispatchEvent(new Event('datachanged'));}});
$('#exp').onclick=async()=>{
 const blob=new Blob([JSON.stringify({v:1,snaps:await allSnaps()})],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`alliance-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();};
$('#imp').onchange=async e=>{
 if(!needWho()){e.target.value='';return;}
 try{const j=JSON.parse(await e.target.files[0].text());
  if(!Array.isArray(j.snaps))throw new Error('bad file');
  for(const s of j.snaps)await putSnap(s,false,'Restored from a backup');resetSel=true;alert(`Restored ${j.snaps.length} snapshot(s).`);renderData();window.dispatchEvent(new Event('datachanged'));}
 catch(err){alert('Could not read that backup file.');}};
$('#ghsave').onclick=()=>{
 const repo=$('#ghrepo').value.trim().replace(/^https?:\/\/github\.com\//,'').replace(/\.git$/,'').replace(/\/$/,''),token=$('#ghtok').value.trim()||(GH()||{}).token;
 if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||!token){alert('Enter the repo as username/repo-name and paste your token.');return;}
 try{localStorage.setItem('ghcfg',JSON.stringify({repo,token,ro:$('#ghro').checked}));}catch(e){alert('This browser blocked saving the token.');return;}
 $('#ghtok').value='';location.reload();}; // reloads as connected; the page syncs on start
$('#ghoff').onclick=()=>{if(confirm('Disconnect cloud sync on this device? Your data stays here and in the repo.')){try{localStorage.removeItem('ghcfg');}catch(e){}location.reload();}};
$('#pwmake').onclick=async()=>{
 const t=$('#pwtok').value.trim(),a=$('#pw1').value,b=$('#pw2').value,m=$('#pwmsg');
 if(!t){m.textContent='Paste the alliance token first.';return;}
 if(t===(GH()||{}).token&&!(GH()||{}).pw){m.textContent='Use a separate alliance token, not your own.';return;}
 if(a.length<10){m.textContent='Use a password of at least 10 characters.';return;}
 if(a!==b){m.textContent='The two passwords do not match.';return;}
 m.textContent='Creating…';
 const u=await makeUnlock(t,a,$('#ghrepo').value.trim()||DEFAULT_REPO);
 const blob=new Blob([JSON.stringify(u)],{type:'application/json'}),l=document.createElement('a');
 l.href=URL.createObjectURL(blob);l.download='unlock.json';l.click();
 $('#pwtok').value=$('#pw1').value=$('#pw2').value='';
 m.textContent='unlock.json downloaded. Upload it to the public repo (Rustedspirit/Last) next to index.html. Share the password, never the file contents.';};
