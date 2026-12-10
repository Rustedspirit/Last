/* manage.js: the Manage section at the bottom of the dashboard (logged-in players only).
   Three panes: Upload (import.js), Players (players.js) and Data (data.js). Officer checks (checks.js) sit inside them:
   Who's missing under Upload, Inactive and Duplicates as views of Players, CSV export in Data.
   Also connects a device from a setup link (#setup=...) before the dashboard starts. Loaded just before dashboard.js. */

// opened from a setup link: connect, then remove the code from the address bar
if(location.hash.includes('setup=')){const ok=useSetup(location.hash);history.replaceState(null,'',location.pathname+location.search);
 setTimeout(()=>toast(ok?'Cloud sync connected':'That setup link is not valid. Ask for a new one.'),300);}
addEventListener('hashchange',()=>{if(location.hash.includes('setup='))location.reload();}); // link opened while the page was open
$('#date').value=new Date().toISOString().slice(0,10);

// the text reader (tesseract.js) is big, so it loads only for players who upload
let ocrLoad=null;
function ensureOCR(){
 if(window.Tesseract)return Promise.resolve();
 return ocrLoad||(ocrLoad=new Promise((res,rej)=>{const s=document.createElement('script');
  s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';s.onload=()=>res();
  s.onerror=()=>{ocrLoad=null;s.remove();rej(new Error('Could not load the text reader. Check the connection and try again.'));};
  document.head.appendChild(s);}));}

let hqCur='import';
function hqPane(t){
 if(t==='import'&&!canEdit())t='players'; // view-only devices cannot upload
 hqCur=t;
 document.querySelectorAll('#hqtabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.t===t)));
 document.querySelectorAll('#hq .pane').forEach(p=>p.hidden=p.dataset.t!==t);
 if(t==='import'&&canEdit()){ensureOCR().catch(()=>{});renderMissing();}
 if(t==='players')renderPlayers();if(t==='data'){renderData();renderExport();}}
document.querySelectorAll('#hqtabs button').forEach(b=>b.onclick=()=>hqPane(b.dataset.t));

// shows Manage, the header Upload button and the sync pill only on a logged-in device
function hqRefresh(){
 const c=GH();setMode();
 ['#hq','#hqnav','#hqbtn','#syncpill'].forEach(id=>$(id).hidden=!c);
 if(!c)return;
 $('#hqbtn').textContent=canEdit()?'Upload':'Manage';
 setGh('Connected.');hqPane(hqCur);}
$('#syncpill').onclick=()=>sync();
// new data from a sync or a save: redraw the open pane (Upload keeps its review)
addEventListener('datachanged',()=>{if(GH()&&hqCur!=='import')hqPane(hqCur);});
hqRefresh();
