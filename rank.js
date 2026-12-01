/* rank.js: reads the in-game Ranking screen (Power tab or Kills tab), from screenshots or a scrolling recording.
   Each row gives a name and ONE number (power or kills). There is no checksum here, so values are
   cross-checked by reading the same row in several frames, by the comma format, and by the list order.
   Reading areas are measured on a 1179x2556 screenshot, like ocr.js. */
const RANK={head:[820,466,1125,524],name:[400,815],val:[822,1150],minH:185,maxH:225,top:540,bottom:2300};

// Rows are separated by thin plain-grey lines. Scan the left and right card edges to find whole rows.
function rankBands(cv){
 const g=cv.getContext('2d',{willReadFrequently:true}),sx=cv.width/REF_W,sy=cv.height/REF_H;
 const cols=[60,1120].map(x=>g.getImageData(Math.round(x*sx),0,1,cv.height).data);
 const gap=y=>cols.every(d=>{const r=d[y*4],gg=d[y*4+1],b=d[y*4+2];return Math.max(r,gg,b)-Math.min(r,gg,b)<14&&(r+gg+b)/3<=201;});
 const out=[];let s=null;const y0=Math.round(400*sy),y1=Math.min(cv.height,Math.round(2400*sy));
 for(let y=y0;y<y1;y++){const isG=gap(y);
  if(!isG&&s==null)s=y;
  else if(isG&&s!=null){const a=s/sy,b=y/sy;if(b-a>=RANK.minH&&b-a<=RANK.maxH)out.push([a,b]);s=null;}}
 return out;}
// small picture of the list, to skip video frames where the list did not move
function rankPrint(cv){
 const s=document.createElement('canvas');s.width=8;s.height=40;const g=s.getContext('2d',{willReadFrequently:true});
 const sx=cv.width/REF_W,sy=cv.height/REF_H;g.drawImage(cv,45*sx,RANK.top*sy,1090*sx,(RANK.bottom-RANK.top)*sy,0,0,8,40);
 const d=g.getImageData(0,0,8,40).data,o=[];for(let i=0;i<d.length;i+=4)o.push(d[i]*.3+d[i+1]*.59+d[i+2]*.11);return o;}
const goodFmt=t=>/^\d{1,3}(,\d{3})+$/.test(t.replace(/\s/g,''));

// Reads one ranking screen into rk (one entry per row). Returns false if this is not a Power/Kills ranking.
async function readRanking(cv,rk,bands){
 bands=bands||rankBands(cv);if(bands.length<3)return false;
 const head=(await wName.recognize(crop(cv,RANK.head,0))).data.text;
 const kind=/kill/i.test(head)?'kills':/power/i.test(head)?'power':null;if(!kind)return false;
 let prev=null;const rows=[];
 for(let i=0;i<bands.length;i++){const [a,b]=bands[i],m=(b-a)*.2;
  const vb=[RANK.val[0],a+m,RANK.val[1],b-m],nb=[RANK.name[0],a+m,RANK.name[1],b-m];
  const [vr,nr]=await Promise.all([sched.addJob('recognize',crop(cv,vb,'white')),wName.recognize(crop(cv,nb,0))]);
  const raw=vr.data.text.trim(),name=nr.data.text.trim().replace(/\s+/g,' ').replace(/^[|\[\]{}()'"`~_.,:;!]+\s*/,'');
  // your own row sits apart at the bottom, so it is not part of the order check
  const own=i>0&&a-bands[i-1][1]>30;
  const row={kind,name,v:toNum(raw),fmt:goodFmt(raw),order:false,img:null,nb};
  if(!own&&prev&&Number.isFinite(prev.v)&&Number.isFinite(row.v)&&row.v>prev.v)row.order=prev.order=true;
  if(!own)prev=row;rows.push(row);}
 rows.forEach(r=>{if(r.name&&Number.isFinite(r.v)){r.img=crop(cv,r.nb,0,1).toDataURL('image/jpeg',.7);delete r.nb;rk.push(r);}});
 return true;}

// Combines all ranking reads with the Details-screen players. Details values win (they have the checksum).
function mergeRank(out,rk){
 if(!rk.length)return out;
 const m=new Map();
 rk.forEach(r=>{const k=norm(r.name);if(!k)return;
  const e=m.get(k)||{names:{},power:{},kills:{},fmt:{},order:false,img:r.img};m.set(k,e);
  e.names[r.name]=(e.names[r.name]||0)+1;e[r.kind][r.v]=(e[r.kind][r.v]||0)+(r.fmt?2:1);
  if(r.fmt)e.fmt[r.kind+r.v]=true;if(r.order)e.order=true;});
 const top=o=>Object.keys(o).sort((a,b)=>o[b]-o[a]);
 // the Power tab and the Kills tab can misread the same name differently ("DMoss" / "PDMgss"):
 // join a power-only entry with the most similar kills-only entry
 const only=k=>[...m.entries()].filter(([,e])=>Object.keys(e[k]).length&&!Object.keys(e[k==='power'?'kills':'power']).length);
 only('power').forEach(([kp,ep])=>{let best=null,bs=0;
  only('kills').forEach(([kk,ek])=>{if(!m.has(kk))return;const s=sim(top(ep.names)[0],top(ek.names)[0]);if(s>bs){bs=s;best=[kk,ek];}});
  if(best&&bs>=.6&&bs<1){const [kk,ek]=best;ek.power=ep.power;Object.assign(ek.fmt,ep.fmt);ek.order=ek.order||ep.order;
   ek.joined=`Power and kills joined by similar names “${top(ep.names)[0]}” and “${top(ek.names)[0]}”, please check`;
   m.delete(kp);}});
 m.forEach(e=>{
  const name=top(e.names)[0],flags=[];const val={};
  ['power','kills'].forEach(k=>{const ks=top(e[k]);if(!ks.length)return;val[k]=parseInt(ks[0],10);
   if(ks.length>1)flags.push(`${k==='power'?'Power':'Kills'} read differently in different frames, please check`);
   else if(!e.fmt[k+ks[0]])flags.push(`${k==='power'?'Power':'Kills'} number looked unusual, please check`);});
  if(e.joined)flags.push(e.joined);
  if(e.order)flags.push('Out of order in the ranking list, please check the number');
  // same player already read from a Details screen: fill in only what is missing
  const d=out.players.find(p=>sim(p.name,name)>=.85);
  if(d){if(!Number.isFinite(d.kills)&&'kills' in val)d.kills=val.kills;return;}
  out.players.push({name,img:e.img,power:val.power??NaN,kills:val.kills??NaN,cats:null,src:'rank',
   flag:flags.length?flags:null});});
 out.rankRows=rk.length;
 return out;}
