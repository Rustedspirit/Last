/* app.js: tabs and start-up. Loaded last. */
function showTab(t){
 if(t==='import'&&!canEdit())t='compare'; // viewers have no Import tab
 document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t===t));
 document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id===t));
 if(t==='compare')initCompare();if(t==='players')renderPlayers();if(t==='data')renderData();}
const curTab=()=>(document.querySelector('.tabs button.on')||{}).dataset?.t;
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>showTab(b.dataset.t));
$('#date').value=new Date().toISOString().slice(0,10);
$('#syncpill').onclick=()=>GH()?sync():showTab('data');
// after a sync downloads new data or a snapshot is saved, refresh the open view
async function subline(){const s=await allSnaps();$('#subline').textContent=s.length?`${s.length} snapshot${s.length>1?'s':''} · latest ${s[s.length-1].date}`:'Last Z alliance stats';return s;}
window.addEventListener('datachanged',()=>{subline();const t=curTab();if(t==='compare'||t==='players'||t==='data')showTab(t);});
(async()=>{
 // opened from a setup link: connect, then remove the code from the address bar
 if(location.hash.includes('setup=')){const ok=useSetup(location.hash);history.replaceState(null,'',location.pathname+location.search);
  toast(ok?'Cloud sync connected':'That setup link is not valid. Ask for a new one.');}
 const s=await subline();
 // open the dashboard; with no data yet, start on Import
 showTab(s.length?'compare':'import');
 setGh(GH()?'Connected.':'Not connected.');
 checkLock();
 if(GH())sync();else loadPublic();})();
