/* members.js: reads the alliance Members screen when the switch at the top right says "Arena Power".
   Each player card shows a name, a building level and the arena 1v1 power, rounded like 218.1M.
   It is saved as arena1v1. Arena power is for logged-in players only: sync.js never puts it in public.json.
   R3/R4/R5 headers, the Warlord/Recruiter/Muse/Butler titles and "Online"/"3h ago" are ignored.
   Reading areas are measured on a 1179x2556 screenshot, like ocr.js. */
const MEM={label:[770,315,1045,395],btn:[1060,305,1140,390],
 cols:[[215,590],[770,1150]],val:[[388,590],[946,1150]],top:250,bottom:2300,
 leadName:[470,690,885,755],leadVal:[440,775,615,845],leadBottom:860};
let wBlock;
async function initMembers(){if(wBlock)return;
 wBlock=await Tesseract.createWorker('eng');await wBlock.setParameters({tessedit_pageseg_mode:'4'});}

// cheap test: the blue switch button next to the "Arena Power" label
function memBtn(cv){
 const g=cv.getContext('2d',{willReadFrequently:true}),sx=cv.width/REF_W,sy=cv.height/REF_H,[x1,y1,x2,y2]=MEM.btn;
 const d=g.getImageData(Math.round(x1*sx),Math.round(y1*sy),Math.round((x2-x1)*sx),Math.round((y2-y1)*sy)).data;
 let r=0,b=0,n=d.length/4;for(let i=0;i<d.length;i+=4){r+=d[i];b+=d[i+2];}
 return b/n>170&&(b-r)/n>40;}
// 'arena' when the label says Arena Power, 'other' for another mode, null when the label is not on screen
async function memMode(cv){
 if(!memBtn(cv))return null;
 const t=(await wName.recognize(crop(cv,MEM.label,0))).data.text;
 return /arena|na.{0,3}p[o0]w/i.test(t)?'arena':/power|members/i.test(t)?'other':null;}

// "218.1M" -> 218100000. Returns NaN when the text has no such number.
const UNIT={K:1e3,M:1e6,B:1e9};
function arenaNum(t){
 t=String(t||'').replace(/(\d)[oO]/g,'$10').replace(/[oO](\d)/g,'0$1');
 let m=[...t.matchAll(/(\d{1,3})\s?[.,·]\s?(\d)\s?([KMB])/gi)].pop();
 if(m)return Math.round(parseFloat(m[1]+'.'+m[2])*UNIT[m[3].toUpperCase()]);
 m=[...t.matchAll(/(?:^|[^\d])(\d{2,4})\s?([KMB])\b/gi)].pop(); // dot not seen: 2181M is 218.1M
 if(m)return Math.round(parseInt(m[1],10)/10*UNIT[m[2].toUpperCase()]);
 return NaN;}
// the gender icon before a name reads as junk like "©r", so drop it
function cleanName(t){
 t=String(t||'').trim().replace(/\s+/g,' ');const icon=/^[^\p{L}\p{N}\s]/u.test(t);
 t=t.replace(/^[^\p{L}\p{N}]+/u,'');if(icon)t=t.replace(/^[a-z]['’`"=\s]*(?=[^a-z])/,'').replace(/^[^\p{L}\p{N}]+/u,'');
 return t.replace(/[^\p{L}\p{N}]+$/u,'').trim();}

// Reads one Members screen into ar. top=true when the screen is not scrolled (the R5 leader is on screen).
async function readMembers(cv,ar,top){
 await initMembers();
 const sy=cv.height/REF_H,S=1.5,y0=top?MEM.leadBottom:MEM.top,found=[];
 for(let c=0;c<2;c++){const [x0,x1]=MEM.cols[c];
  const lines=((await wBlock.recognize(crop(cv,[x0,y0,x1,MEM.bottom],'dark',S))).data.lines||[])
   .map(l=>({t:l.text.trim(),a:y0+l.bbox.y0/(sy*S),b:y0+l.bbox.y1/(sy*S)})).filter(l=>l.t);
  for(let i=1;i<lines.length;i++){const L=lines[i],v=arenaNum(L.t);if(!Number.isFinite(v))continue;
   const n=lines[i-1];if(L.a-n.b>70||Number.isFinite(arenaNum(n.t)))continue; // name is the line just above
   const name=cleanName(n.t);if(name.length<2||/^(online|r\d)\b|ago$/i.test(name))continue;
   const tight=arenaNum((await wName.recognize(crop(cv,[MEM.val[c][0],L.a-8,MEM.val[c][1],L.b+8],'dark'))).data.text);
   found.push({name,v:Number.isFinite(tight)?tight:v,sure:tight===v,img:crop(cv,[x0,n.a-8,x1,n.b+8],0,1).toDataURL('image/jpeg',.7)});}}
 if(top){ // R5 leader: white name on the banner, power under it
  const name=cleanName((await wName.recognize(crop(cv,MEM.leadName,'white'))).data.text),
   v=arenaNum((await wName.recognize(crop(cv,MEM.leadVal,'dark'))).data.text);
  if(name.length>=2&&Number.isFinite(v))found.push({name,v,sure:true,img:crop(cv,MEM.leadName,0,1).toDataURL('image/jpeg',.7)});}
 found.forEach(f=>ar.push(f));
 return found.length;}

// Joins all Members-screen reads with the other players. Adds arena1v1 to players already read
// from Details or Ranking screens, and adds the rest as arena-only players.
function mergeArena(out,ar){
 if(!ar.length)return out;
 const g=[];
 // same player: similar name, or one name inside the other with the same number ("cf =~ HUNTER" and "HUNTER")
 const inside=(a,b)=>{a=norm(a);b=norm(b);return a.length>=4&&b.length>=4&&(a.includes(b)||b.includes(a));};
 ar.forEach(r=>{let e=g.find(e=>Object.keys(e.names).some(n=>sim(n,r.name)>=.85||(inside(n,r.name)&&e.v[r.v])));
  if(!e){e={names:{},v:{},sure:false,img:r.img};g.push(e);}
  e.names[r.name]=(e.names[r.name]||0)+1;e.v[r.v]=(e.v[r.v]||0)+(r.sure?2:1);if(r.sure)e.sure=true;});
 const top=o=>Object.keys(o).sort((a,b)=>o[b]-o[a]);
 g.forEach(e=>{const ns=top(e.names);let name=ns[0];
  ns.forEach(n=>{if(n!==name&&inside(n,name)&&norm(n).length<norm(name).length)name=n;}); // drop icon junk read in some frames
  const vs=top(e.v),v=parseInt(vs[0],10),flags=[];
  if(vs.length>1)flags.push('Arena power read differently in different frames, please check');
  else if(!e.sure)flags.push('Arena power number looked unusual, please check');
  const d=out.players.find(p=>sim(p.name,name)>=.85);
  if(d){d.arena1v1=v;if(flags.length)d.flag=[].concat(d.flag||[],flags);return;}
  out.players.push({name,img:e.img,power:NaN,kills:NaN,cats:null,arena1v1:v,src:'arena',flag:flags.length?flags:null});});
 out.arenaRows=ar.length;
 return out;}
