/* data.js: Data tab. Snapshot list, cloud sync settings, backup export/import. */
async function renderData(){
 const s=await allSnaps(),c=GH();
 $('#ghrepo').value=(c||{}).repo||'';$('#ghro').checked=!!(c&&c.ro);
 $('#ghtok').placeholder=c?'Token saved on this device (paste to replace)':'Token (starts with github_pat_)';
 $('#snaps').innerHTML=s.length?[...s].reverse().map(x=>`<div class="snap"><span style="flex:1"><b style="color:var(--tx)">${x.date}</b> · ${x.players.length} players${x.dirty&&c&&!c.ro?' · <span class="flag">not uploaded yet</span>':''}</span><button class="g danger" data-d="${x.date}">Delete</button></div>`).join(''):'None yet.';
 $('#ver').textContent=`Alliance Tracker ${APP_VERSION}`;}
$('#snaps').addEventListener('click',async e=>{const d=e.target.dataset.d;if(d&&confirm(`Delete snapshot ${d}?`)){await delSnap(d);resetSel=true;renderData();}});
$('#exp').onclick=async()=>{
 const blob=new Blob([JSON.stringify({v:1,snaps:await allSnaps()})],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`alliance-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();};
$('#imp').onchange=async e=>{
 try{const j=JSON.parse(await e.target.files[0].text());
  if(!Array.isArray(j.snaps))throw new Error('bad file');
  for(const s of j.snaps)await putSnap(s);resetSel=true;alert(`Restored ${j.snaps.length} snapshot(s).`);renderData();}
 catch(err){alert('Could not read that backup file.');}};
$('#ghsave').onclick=()=>{
 const repo=$('#ghrepo').value.trim().replace(/^https?:\/\/github\.com\//,'').replace(/\.git$/,'').replace(/\/$/,''),token=$('#ghtok').value.trim()||(GH()||{}).token;
 if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||!token){alert('Enter the repo as username/repo-name and paste your token.');return;}
 try{localStorage.setItem('ghcfg',JSON.stringify({repo,token,ro:$('#ghro').checked}));}catch(e){alert('This browser blocked saving the token.');return;}
 $('#ghtok').value='';sync();};
$('#ghoff').onclick=()=>{if(confirm('Disconnect cloud sync on this device? Your data stays here and in the repo.')){try{localStorage.removeItem('ghcfg');}catch(e){}setGh('Disconnected.');}};
