/* ocr.js: reads the player's Details screen (screenshots or screen recording) with tesseract.js.
   Reading areas (BOX) are measured on a 1179x2556 iPhone screenshot and scaled to each file.
   Ranking screens (Power / Kills tabs) are read by rank.js, the Members screen (Arena Power) by members.js. */
// regions measured on a 1179x2556 screenshot; scaled to the video size
const REF_W=1179,REF_H=2556;
const BOX={name:[300,695,700,765],power:[375,780,640,830],kills:[720,780,935,830],
 cats:[[1010,1070],[1125,1180],[1235,1295],[1350,1405],[1465,1520]],catX:[780,1040]};
let sched,wName;
async function initOCR(){
 if(sched)return;
 sched=Tesseract.createScheduler();
 for(let i=0;i<2;i++){const w=await Tesseract.createWorker('eng');
  await w.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789,'});sched.addWorker(w);}
 wName=await Tesseract.createWorker('eng');await wName.setParameters({tessedit_pageseg_mode:'7'});
}
const thr_w=215;
function crop(src,[x1,y1,x2,y2],thr,scale=3){
 const sx=src.width/REF_W,sy=src.height/REF_H,w=Math.round((x2-x1)*sx),h=Math.round((y2-y1)*sy);
 const c=document.createElement('canvas');c.width=w*scale;c.height=h*scale;
 const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';
 g.drawImage(src,x1*sx,y1*sy,w,h,0,0,c.width,c.height);
 if(thr){const d=g.getImageData(0,0,c.width,c.height),p=d.data;
  // 'white': keep only near-white text (made black), everything else white
  // 'dark': keep only dark grey text (made black); coloured icons and light backgrounds become white
  for(let i=0;i<p.length;i+=4){const mx=Math.max(p[i],p[i+1],p[i+2]),mn=Math.min(p[i],p[i+1],p[i+2]);
   const v=thr==='white'?(mn>thr_w?0:255):thr==='dark'?(mx<125&&mx-mn<70?0:255):(.299*p[i]+.587*p[i+1]+.114*p[i+2])>thr?255:0;p[i]=p[i+1]=p[i+2]=v;}
  g.putImageData(d,0,0);}
 return c;}
// cheap test: the gold name banner is only on the Details screen
function isDetails(cv){
 const g=cv.getContext('2d'),sx=cv.width/REF_W,sy=cv.height/REF_H;
 const d=g.getImageData(Math.round(980*sx),Math.round(705*sy),Math.round(40*sx),Math.round(40*sy)).data;
 let r=0,gr=0,b=0,n=d.length/4;for(let i=0;i<d.length;i+=4){r+=d[i];gr+=d[i+1];b+=d[i+2];}
 r/=n;gr/=n;b/=n;return r>140&&gr>90&&gr<190&&b<125&&r-b>60;}
function fingerprint(cv){
 const s=document.createElement('canvas');s.width=24;s.height=6;const g=s.getContext('2d',{willReadFrequently:true});
 const sx=cv.width/REF_W,sy=cv.height/REF_H;g.drawImage(cv,100*sx,675*sy,980*sx,180*sy,0,0,24,6);
 const d=g.getImageData(0,0,24,6).data,o=[];for(let i=0;i<d.length;i+=4)o.push(d[i]*.3+d[i+1]*.59+d[i+2]*.11);return o;}
const fpDiff=(a,b)=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;
const toNum=t=>{const s=t.replace(/\D/g,'');return s?parseInt(s,10):NaN;};
async function readNums(cv){
 const jobs=[crop(cv,BOX.power,200),crop(cv,BOX.kills,200),...BOX.cats.map(([a,b])=>crop(cv,[BOX.catX[0],a,BOX.catX[1],b],0))];
 const res=await Promise.all(jobs.map(c=>sched.addJob('recognize',c)));
 const [power,kills,...cats]=res.map(r=>toNum(r.data.text));
 const ok=[power,kills,...cats].every(Number.isFinite)&&cats.reduce((a,b)=>a+b,0)===power; // checksum
 return {power,kills,cats,ok};}
const same=(a,b)=>a.power===b.power&&a.kills===b.kills;

const seek=(v,t)=>new Promise(r=>{const f=()=>{v.removeEventListener('seeked',f);r();};v.addEventListener('seeked',f);v.currentTime=t;});

// Merge every aligned reading (5 categories add up to total power) of the same player.
// Same categories+power = same player, even if the screen animated or the name misread.
function aggregate(runs){
 const g=new Map();let skipped=0;const why=[];
 runs.forEach(c=>{
  if(!c.okAll.length){skipped++;if(c.file)why.push(c.file+': '+c.why);return;}
  c.okAll.forEach(r=>{const k=r.power+'|'+r.cats.join(',');
   const e=g.get(k)||{r,kills:{},names:[],img:null};
   e.kills[r.kills]=(e.kills[r.kills]||0)+(c.still?2:1);g.set(k,e);
   if(c.name)e.names.push(c.name);if(!e.img&&c.img)e.img=c.img;});});
 const top=o=>Object.keys(o).sort((a,b)=>o[b]-o[a]);
 const players=[...g.values()].map(e=>{
  const nc={};e.names.forEach(n=>nc[n]=(nc[n]||0)+1);
  const ks=top(e.kills),kills=parseInt(ks[0],10);let flag=null;
  if(ks.length>1)flag='Kills read differently in different frames, please check';
  else if(e.kills[ks[0]]<2)flag='Kills seen in only one frame, please check';
  return {name:top(nc)[0]||'',img:e.img,power:e.r.power,kills,cats:e.r.cats,flag};});
 return {players,skipped,why};}

async function processVideo(file,onProg,runs,rk,ar,st){
 await initOCR();
 const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';
 const url=URL.createObjectURL(file);v.src=url;
 await new Promise((res,rej)=>{v.onloadedmetadata=res;v.onerror=()=>rej(new Error('Cannot read this video'));});
 const cv=document.createElement('canvas');cv.width=v.videoWidth;cv.height=v.videoHeight;
 const g=cv.getContext('2d',{willReadFrequently:true});
 let cur=null,rfp=null,mfp=null;const STEP=.5;
 for(let t=0;t<v.duration;t+=STEP){
  onProg(t/v.duration,`Scanning ${Math.round(t)}s of ${Math.round(v.duration)}s · ${runs.length} players found${rk.length?` · ${rk.length} ranking rows read`:''}${ar.length?` · ${ar.length} member cards read`:''}`);
  await seek(v,t);g.drawImage(v,0,0);
  const rb=rankBands(cv);
  if(rb.length>=3){cur=null;
   // ranking list: read it unless it hasn't moved since the last frame
   const fp=rankPrint(cv);if(rfp&&fpDiff(fp,rfp)<4)continue;
   if(await readRanking(cv,rk,rb))rfp=fp;else rfp=null;continue;}
  rfp=null;
  if(!isDetails(cv)){cur=null;
   // Members screen in Arena Power mode: read it unless the list hasn't moved since the last frame
   const mode=await memMode(cv);if(mode)st.mem=mode;
   if(!st.mem){mfp=null;continue;}
   const fp=rankPrint(cv);if(mfp&&fpDiff(fp,mfp)<4)continue;
   mfp=fp;await readMembers(cv,ar,mode===st.mem,st.mem);continue;}
  mfp=null;
  const fp=fingerprint(cv);
  if(cur&&fpDiff(fp,cur.fp)<30){if(cur.done)continue;}
  else{cur={fp,reads:[],okAll:[],done:false,rec:null,name:null,img:null,last:null};runs.push(cur);}
  const r=await readNums(cv);cur.last=r;
  if(r.ok){cur.okAll.push(r);
   if(!cur.name){cur.name=(await wName.recognize(crop(cv,BOX.name,200))).data.text.trim().replace(/\s+/g,' ');
    cur.img=crop(cv,BOX.name,0,1).toDataURL('image/jpeg',.7);}
   if(cur.reads.some(x=>same(x,r))){cur.rec=r;cur.done=true;}else cur.reads.push(r);}
 }
 URL.revokeObjectURL(url);
}

// opens a picture; falls back to an <img> where createImageBitmap is missing or refuses the file
async function loadPic(file){
 try{return await createImageBitmap(file);}catch(e){}
 return await new Promise(res=>{const u=URL.createObjectURL(file),i=new Image();
  i.onload=()=>res(i);i.onerror=()=>res(null);i.src=u;});}
// A cropped screenshot (e.g. only the Members cards, no top bar) is much shorter than a phone screen, so the reading areas,
// measured on a full 1179x2556 screen, wouldn't fit. Put it on a full-screen-shaped canvas (same width, filled with its own
// background colour) just below the top bar, so the player cards land where they would on a full screenshot.
function padCrop(bmp){
 const w=bmp.naturalWidth||bmp.width,h=bmp.naturalHeight||bmp.height,cv=document.createElement('canvas');cv.width=w;
 const full=Math.round(w*REF_H/REF_W),top=Math.round(270*w/REF_W),g=cv.getContext('2d',{willReadFrequently:true});
 if(h>=full*.9||h+top>Math.round(2290*w/REF_W)){cv.height=h;g.drawImage(bmp,0,0);return cv;}
 cv.height=full;g.drawImage(bmp,0,0);const p=g.getImageData(2,2,1,1).data;
 g.fillStyle=`rgb(${p[0]},${p[1]},${p[2]})`;g.fillRect(0,0,w,full);g.drawImage(bmp,0,top);return cv;}
async function processImage(file,runs,rk,ar,st){
 await initOCR();
 const c={still:true,okAll:[],name:null,img:null,file:file.name,why:'could not open the picture'};runs.push(c);
 const bmp=await loadPic(file);if(!bmp)return;
 const cv=padCrop(bmp);
 const rb=rankBands(cv);
 if(rb.length>=3){c.why='looked like a Ranking list, but no rows could be read';if(await readRanking(cv,rk,rb))runs.pop();return;}
 if(!isDetails(cv)){
  // Members screen: the Arena Power label may be scrolled out of view, then the mode of the earlier file counts.
  // If the blue switch check fails, read the label anyway before giving up.
  // When the switch label can't be told apart (mode 'unknown'), the cards are still read and the upload review asks which power it is.
  let mode=await memMode(cv);if(!mode)mode=await memMode(cv,true);if(mode)st.mem=mode;
  c.why='not a Details, Ranking or Members screen';
  if(st.mem){c.why='Members screen, but no player cards could be read';if(await readMembers(cv,ar,mode===st.mem,st.mem))runs.pop();}
  else st.later.push({cv,c}); // maybe a scrolled Members screen: read it if a later file shows the label
  return;}
 c.why='Details screen, but the numbers didn’t add up';
 const r=await readNums(cv);if(!r.ok)return;
 c.okAll.push(r);c.name=(await wName.recognize(crop(cv,BOX.name,200))).data.text.trim().replace(/\s+/g,' ');
 c.img=crop(cv,BOX.name,0,1).toDataURL('image/jpeg',.7);}
async function processFiles(files,onProg){
 const runs=[],rk=[],ar=[],st={mem:null,later:[]};
 for(let i=0;i<files.length;i++){const f=files[i],lab=`File ${i+1} of ${files.length}`;
  if(f.type.startsWith('video')||/\.(mp4|mov|m4v)$/i.test(f.name)){st.mem=null;await processVideo(f,(p,m)=>onProg((i+p)/files.length,`${lab}: ${m}`),runs,rk,ar,st);}
  else{onProg(i/files.length,`${lab}: reading screenshot`);await processImage(f,runs,rk,ar,st);}}
 // screens read before any label was seen: use the label found later; if none was ever found, keep them only when
 // they clearly hold player cards (2 or more), and let the upload review ask which power it is
 for(const {cv,c} of st.later){const tmp=[];const n=await readMembers(cv,tmp,false,st.mem||'unknown');
  if(n&&(st.mem||n>=2)){ar.push(...tmp);runs.splice(runs.indexOf(c),1);}}
 return mergeMembers(mergeRank(aggregate(runs),rk),ar);}
