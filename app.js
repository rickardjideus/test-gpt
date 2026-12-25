/* Närmast vinner 2.0
   Spelmotorn (kartor, projektioner, poäng, bildfrågor och onlineprotokoll) är densamma som i originalversionen.
   Gränssnitt, avslöjandesekvens, ljud och resedagbok är nya. */
"use strict";
(()=>{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const km=(a,b)=>{const r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r,h=Math.sin(dl/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)**2;return 2*6371*Math.asin(Math.min(1,Math.sqrt(h)))};
const fmt=d=>d<10?d.toFixed(1).replace(".",","):Math.round(d).toLocaleString("sv-SE");
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const clean=s=>String(s||"").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g,"").trim().slice(0,16);
const RM=matchMedia("(prefers-reduced-motion: reduce)");
const MOB=matchMedia("(max-width:899px)");
const DATA="data/";
const TXTV=["#F08C66","#47C5B5"];
const COLV=["#E87850","#47C5B5"];
const MAPNAME={se:"Sverige",eu:"Europa",world:"Världen"};
const RESA={se:"Sverigeresan",eu:"Europaresan",world:"Jorden runt"};
const TRIP={5:"Weekend",10:"Roadtrip",15:"Expedition"};
const LVN={1:"Turisten",2:"Upptäckaren",3:"Kartografen"};

// ---------- Inställningar (egen nyckel för version 2.0) ----------
const LS="narmast-vinner-v2";
let PREF={};try{PREF=JSON.parse(localStorage.getItem(LS)||"{}")||{}}catch(e){PREF={}}
const savePref=()=>{try{localStorage.setItem(LS,JSON.stringify(PREF))}catch(e){}};
let S={names:[PREF.n1||"Spelare 1",PREF.n2||"Spelare 2"],rounds:[5,10,15].includes(PREF.rounds)?PREF.rounds:10,level:[1,2,3].includes(PREF.level)?PREF.level:2,map:["se","eu","world"].includes(PREF.map)?PREF.map:"se",play:["online","solo"].includes(PREF.play)?PREF.play:"local",dt:PREF.dt=="classic"?"classic":"precision"};

// ---------- Ljud (Web Audio, inga ljudfiler) ----------
const SND={on:PREF.sound!==false,ctx:null};
function ac(){
 if(!SND.on)return null;
 try{if(!SND.ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;SND.ctx=new C()}if(SND.ctx.state=="suspended")SND.ctx.resume()}catch(e){return null}
 return SND.ctx;
}
function tone(f,t0,dur,type,g,f2){const c=ac();if(!c)return;const t=c.currentTime+t0,o=c.createOscillator(),v=c.createGain();o.type=type||"sine";o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);v.gain.setValueAtTime(0.0001,t);v.gain.exponentialRampToValueAtTime(g||.1,t+.01);v.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(v);v.connect(c.destination);o.start(t);o.stop(t+dur+.05)}
function noise(t0,dur,g,freq,q){const c=ac();if(!c)return;const n=Math.max(1,Math.floor(c.sampleRate*dur)),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);const s=c.createBufferSource();s.buffer=b;const f=c.createBiquadFilter();f.type="bandpass";f.frequency.value=freq||2000;f.Q.value=q||1;const v=c.createGain();v.gain.value=g||.1;s.connect(f);f.connect(v);v.connect(c.destination);s.start(c.currentTime+t0)}
const sfx={
 pin(){noise(0,.03,.35,4200,5);tone(2100,0,.045,"triangle",.04)},
 lock(){noise(0,.07,.25,700,1.2);tone(392,0,.1,"triangle",.1);tone(784,.08,.18,"triangle",.1)},
 suspense(){let t=0;for(let i=0;i<16;i++){noise(t,.05,.05+.012*i,1400+i*70,2.5);t+=.105-i*.004}tone(160,0,1.25,"sine",.05,440)},
 target(){tone(1046.5,0,.55,"sine",.09);tone(1568,.07,.7,"sine",.06)},
 tick(){tone(1400,0,.035,"square",.018)},
 win(){[523.25,659.25,783.99,1046.5].forEach((f,i)=>tone(f,i*.1,.32,"triangle",.09));tone(1568,.42,.7,"sine",.06)},
 tie(){tone(659,0,.22,"triangle",.08);tone(659,.22,.34,"triangle",.08)},
 score(){tone(1568,0,.1,"sine",.07);tone(2093,.07,.2,"sine",.05)},
 ui(){tone(880,0,.035,"triangle",.035)},
 fanfare(){[392,523.25,659.25,783.99,1046.5].forEach((f,i)=>tone(f,i*.12,.4,"triangle",.09));[523.25,659.25,783.99].forEach(f=>tone(f,.66,1.1,"sine",.05))}
};
for(const k of Object.keys(sfx)){const f=sfx[k];sfx[k]=(...a)=>{try{f(...a)}catch(e){}}}
const buzz=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch(e){}};
function setSound(on){
 SND.on=on;PREF.sound=on;savePref();
 $("snd").setAttribute("aria-pressed",on);$("snd").setAttribute("aria-label",on?"Stäng av ljudet":"Slå på ljudet");
 $("mSound").textContent="Ljud: "+(on?"på":"av");
 if(on)sfx.ui();
}

// ---------- Karta ----------
let SWE=null,NB=null,LAKES=null,BORD=null,EU=null,euLoading=false,WGEO=null,wgLoading=false;
let W=600,H=1000,proj,path,MODE="se",K=1,PXU=1;
const svg=d3.select("#map").attr("preserveAspectRatio","xMidYMid meet");
const g=svg.append("g"),base=g.append("g");
// Nålar och linjer ligger i ett eget lager ovanpå, så att den detaljerade kartan inte ritas om vid varje animationsbild.
const ovl=d3.select("#ovl").attr("preserveAspectRatio","xMidYMid meet"),g2=ovl.append("g"),lay=g2.append("g"),layL=lay.append("g"),layM=lay.append("g");
// ritar polygoner med mjuka kurvor genom mittpunkterna
function smooth(geo){
 const rings=[];let cur;
 d3.geoPath(proj,{moveTo(x,y){cur=[[x,y]];rings.push(cur)},lineTo(x,y){cur.push([x,y])},closePath(){},arc(){}})(geo);
 const f=v=>Math.round(v*100)/100;let s="";
 for(const r of rings){const n=r.length;if(n<3)continue;
  const m=i=>{const a=r[i],b=r[(i+1)%n];return f((a[0]+b[0])/2)+","+f((a[1]+b[1])/2)};
  s+="M"+m(n-1);for(let i=0;i<n;i++)s+="Q"+f(r[i][0])+","+f(r[i][1])+" "+m(i);s+="Z"}
 return s;
}
const projSE=()=>d3.geoTransverseMercator().rotate([-16,-62]).fitExtent([[30,30],[570,970]],{type:"MultiPoint",coordinates:[[10.95,55.33],[24.17,69.06],[11.1,69.06],[24.17,55.33]]});
const projEU=()=>d3.geoAzimuthalEqualArea().rotate([-12,-52]).fitExtent([[10,10],[990,890]],{type:"MultiPoint",coordinates:[[-24,35],[40,35],[-10,71],[38,68],[34,34]]});
function setMap(mode){
 MODE=mode;base.selectAll("*").remove();
 document.body.classList.toggle("globe-mode",mode=="world");
 if(mode=="se"){W=600;H=1000;proj=projSE()}
 else if(mode=="world"){W=1000;H=1000;proj=d3.geoOrthographic().clipAngle(90).translate([W/2,H/2]).scale(GS0).rotate(GROT0);GL.last=d3.zoomIdentity;g.attr("transform",null);g2.attr("transform",null);K=1}
 else{W=1000;H=900;proj=projEU()}
 path=d3.geoPath(proj);
 svg.attr("viewBox",`0 0 ${W} ${H}`);ovl.attr("viewBox",`0 0 ${W} ${H}`);
 base.append("rect").attr("class","sea-rect").attr("x",-6000).attr("y",-6000).attr("width",14000).attr("height",14000);
 if(mode=="se"){
  base.append("path").attr("class","grat").attr("d",path(d3.geoGraticule().step([5,2])()));
  if(SWE){
   base.selectAll(".nb").data(NB.features).join("path").attr("class","nb").attr("d",smooth);
   base.append("path").attr("class","land").attr("d",smooth(SWE));
   base.append("path").attr("class","lake").attr("d",smooth(LAKES));
   base.append("path").attr("class","bord").attr("d",path(BORD));
  }
 }else if(mode=="world"){
  base.append("path").attr("class","ocean");base.append("path").attr("class","grat");base.append("g").attr("class","glob");
  GL.lo=false;globeDraw();
  if(!WGEO)loadWorld();
 }else{
  base.append("path").attr("class","grat").attr("d",path(d3.geoGraticule().step([10,10])()));
  if(EU)base.selectAll(".eu").data(EU.features).join("path").attr("class","land").attr("d",smooth);
  else loadEU();
 }
 zoom.translateExtent(mode=="world"?[[-Infinity,-Infinity],[Infinity,Infinity]]:[[-W*.4,-H*.25],[W*1.4,H*1.25]]);
 svg.call(zoom.transform,d3.zoomIdentity);
 measure();drawOverlay();coordLabel();
}
function measure(){const m=svg.node().getScreenCTM();PXU=m&&m.a?1/m.a:1}
// ---------- Jordglob ----------
const GS0=440,GROT0=[-10,-25];
let GL={last:null,lo:false,raf:0,idle:0};
const gvis=ll=>{const r=proj.rotate();return d3.geoDistance(ll,[-r[0],-r[1]])<Math.PI/2-1e-6};
function globeDraw(){
 if(MODE!="world")return;
 base.select(".ocean").attr("d",path({type:"Sphere"}));
 base.select(".grat").attr("d",path(d3.geoGraticule10()));
 if(WGEO)base.select(".glob").selectAll("path").data((GL.lo?WGEO.lo:WGEO.hi).features).join("path").attr("class","land").attr("d",path);
 drawOverlay();
}
function globeFrame(){
 GL.lo=true;
 if(!GL.raf)GL.raf=requestAnimationFrame(()=>{GL.raf=0;globeDraw()});
 clearTimeout(GL.idle);GL.idle=setTimeout(()=>{GL.lo=false;globeDraw();coordLabel()},200);
}
function rotBy(dx,dy){const r=proj.rotate(),c=180/Math.PI/proj.scale();proj.rotate([r[0]+dx*c,Math.max(-89,Math.min(89,r[1]-dy*c)),0])}
function globeZoom(e){
 const t=e.transform,l=GL.last||t;GL.last=t;K=1;
 if(Math.abs(t.k-l.k)>1e-9){
  let px=t.x+t.k*(l.x-t.x)/(t.k-l.k),py=t.y+t.k*(l.y-t.y)/(t.k-l.k);
  if(!isFinite(px)||!isFinite(py)){const tr=proj.translate();px=tr[0];py=tr[1]}
  const ll=proj.invert([px,py]);
  proj.scale(GS0*t.k);
  if(ll&&isFinite(ll[0])&&gvis(ll)){const q=proj(ll);rotBy(px-q[0],py-q[1])}
 }else rotBy(t.x-l.x,t.y-l.y);
 globeFrame();
}
function globeTo(rot,sc,dur,tr){
 svg.interrupt();
 tr=tr||[W/2,H/2];
 const r0=proj.rotate(),s0=proj.scale(),t0=proj.translate();
 let l1=rot[0];while(l1-r0[0]>180)l1-=360;while(l1-r0[0]<-180)l1+=360;
 svg.property("__zoom",d3.zoomIdentity.scale(sc/GS0));GL.last=svg.property("__zoom");
 if(!dur||RM.matches){proj.rotate([l1,rot[1],0]).scale(sc).translate(tr);GL.lo=false;globeDraw();coordLabel();return}
 svg.transition().duration(dur).ease(d3.easeCubicInOut).tween("globe",()=>u=>{
  proj.rotate([r0[0]+(l1-r0[0])*u,r0[1]+(rot[1]-r0[1])*u,0]).scale(s0*Math.pow(sc/s0,u)).translate([t0[0]+(tr[0]-t0[0])*u,t0[1]+(tr[1]-t0[1])*u]);GL.lo=u<1;globeDraw()})
  .on("end",coordLabel);
}
const zoom=d3.zoom().scaleExtent([1,40]).clickDistance(6)
 .on("zoom",e=>{if(MODE=="world"){globeZoom(e);return}g.attr("transform",e.transform);g2.attr("transform",e.transform);K=e.transform.k;drawOverlay()})
 .on("end",()=>{if(MODE!="world")coordLabel()});
svg.call(zoom).on("dblclick.zoom",null);
const resetZoom=(t=500)=>MODE=="world"?globeTo(t?proj.rotate():GROT0,GS0,t):(t&&!RM.matches?svg.transition().duration(t).call(zoom.transform,d3.zoomIdentity):(svg.interrupt(),svg.call(zoom.transform,d3.zoomIdentity)));
d3.select("#zin").on("click",()=>{svg.transition().duration(250).call(zoom.scaleBy,1.8);sfx.ui()});
d3.select("#zout").on("click",()=>{svg.transition().duration(250).call(zoom.scaleBy,1/1.8);sfx.ui()});
d3.select("#zreset").on("click",()=>{resetZoom();sfx.ui()});
addEventListener("resize",()=>{measure();drawOverlay();setVars()});
// Koordinater för kartans mitt (expeditionsdetalj)
const dms=(v,p,n)=>{const a=Math.abs(v),d=Math.floor(a),m=Math.round((a-d)*60);return `${m==60?d+1:d}°${String(m==60?0:m).padStart(2,"0")}′ ${v>=0?p:n}`};
function coordLabel(){
 let ll=null;
 if(MODE=="world"){const r=proj.rotate();ll=[-r[0],-r[1]]}
 else{const t=d3.zoomTransform(svg.node());const m=svg.node().getScreenCTM(),rc=svg.node().getBoundingClientRect();if(!m||!rc.width)return;const u=[(rc.left+rc.width/2-m.e)/m.a,(rc.top+rc.height/2-m.f)/m.d];ll=proj.invert(t.invert(u))}
 if(!ll||!isFinite(ll[0]))return;
 let lon=((ll[0]+540)%360)-180;
 $("maplabel").textContent=`${dms(ll[1],"N","S")} · ${dms(lon,"E","W")}`;
}
async function loadEU(){
 if(euLoading)return;euLoading=true;
 hintMap("Laddar Europakartan …");
 try{
  EU=await fetchRetry(DATA+"europa.json",4,n=>hintMap(`Europakartan laddas långsamt … nytt försök ${n}`));
  if(MODE=="eu"){const tr=d3.zoomTransform(svg.node());setMap("eu");svg.call(zoom.transform,tr)}
  setTurn();
 }catch(e){euLoading=false;hintMap("Europakartan kunde inte laddas. Kontrollera nätet och ladda om sidan.")}
}
async function loadWorld(){
 if(wgLoading)return;wgLoading=true;
 hintMap("Laddar jordgloben …");
 try{
  WGEO=await fetchRetry(DATA+"varlden.json",4,n=>hintMap(`Jordgloben laddas långsamt … nytt försök ${n}`));
  if(MODE=="world")globeDraw();
  setTurn();
 }catch(e){wgLoading=false;hintMap("Jordgloben kunde inte laddas. Kontrollera nätet och ladda om sidan.")}
}
function hintMap(t){$("maphint").textContent=t||""}
// Nålar får bara sättas när kartan för det aktuella resmålet är färdigladdad.
const mapReady=()=>MODE=="se"?!!SWE:MODE=="eu"?!!EU:!!WGEO;
async function fetchRetry(url,tries,onWait){
 for(let i=0;;i++){
  try{const r=await fetch(url,{cache:"force-cache"});if(!r.ok)throw new Error("http "+r.status);return await r.json()}
  catch(e){if(i>=tries-1)throw e;onWait&&onWait(i+1);await new Promise(z=>setTimeout(z,1500*(i+1)))}
 }
}

// ---------- Nålar, mål och avståndslinjer ----------
let OV={pins:[],tgt:null,prog:0,showTgt:false};
const PIN="M0,0 C-3,-8 -13,-14 -13,-25 A13,13 0 1 1 13,-25 C13,-14 3,-8 0,0Z";
function posOf(d){
 const ll=[d.ll[1],d.ll[0]],q=proj(ll);
 d.x=q?q[0]:0;d.y=q?q[1]:0;d.hid=!q||(MODE=="world"&&!gvis(ll));
}
function lineD(p,t,k){
 if(MODE=="world"){const a=[p.ll[1],p.ll[0]],b=[t.ll[1],t.ll[0]];return path({type:"LineString",coordinates:[a,d3.geoInterpolate(a,b)(k)]})||""}
 return `M${p.x},${p.y}L${p.x+(t.x-p.x)*k},${p.y+(t.y-p.y)*k}`;
}
function drawOverlay(){
 if(!proj)return;
 const t=OV.tgt&&OV.showTgt?OV.tgt:null;
 for(const p of OV.pins)posOf(p);
 if(t)posOf(t);
 const lines=t&&OV.prog>0?OV.pins:[];
 layL.selectAll("path.ln").data(lines,d=>d.i).join("path").attr("class","ln").attr("stroke",d=>COLV[d.i]).attr("d",d=>lineD(d,t,OV.prog));
 const s=PXU/K;
 const items=[...OV.pins,...(t?[t]:[])];
 layM.selectAll("g.mk").data(items,d=>d.key).join(enter=>{
  const e=enter.append("g").attr("class","mk");
  e.each(function(d){
   const m=d3.select(this);
   if(d.key=="t"){
    m.append("circle").attr("class","pulse").attr("r",16).attr("fill","none").attr("stroke","#E8B85A").attr("stroke-width",2.5);
    m.append("circle").attr("class","pulse b").attr("r",16).attr("fill","none").attr("stroke","#E8B85A").attr("stroke-width",2);
    m.append("circle").attr("r",11).attr("fill","#E8B85A").attr("stroke","#102D32").attr("stroke-width",2.5);
    m.append("circle").attr("r",4).attr("fill","#102D32");
    m.append("text").attr("class","tgtl").attr("text-anchor","middle").attr("y",34).text(d.name);
   }else{
    const b=m.append("g").attr("class","body");
    b.append("ellipse").attr("cx",0).attr("cy",0).attr("rx",7).attr("ry",2.6).attr("fill","#102D32").attr("opacity",.35);
    b.append("path").attr("d",PIN).attr("fill",COLV[d.i]).attr("stroke","#F4EBD8").attr("stroke-width",2.5);
    b.append("circle").attr("cy",-25).attr("r",8.5).attr("fill","#F4EBD8");
    b.append("text").attr("class","pinl").attr("text-anchor","middle").attr("y",-20.5).attr("fill",COLV[d.i]).text(d.ini);
    const k=m.append("g").attr("class","kmg").attr("transform","translate(14,-30)");
    k.append("rect").attr("rx",5).attr("height",24).attr("fill",COLV[d.i]).attr("stroke","#102D32").attr("stroke-width",1.5);
    k.append("text").attr("class","kml").attr("x",8).attr("y",17.5).attr("fill","#102D32");
   }
  });
  return e;
 }).attr("transform",d=>`translate(${d.x},${d.y}) scale(${s})`).style("display",d=>d.hid?"none":null)
 .each(function(d){
  if(d.key=="t")return;
  const m=d3.select(this);
  const dr=d.drop==null?1:d.drop;
  m.select(".body").attr("transform",`translate(0,${-(1-dr)*70})`).attr("opacity",Math.min(1,dr*2.2));
  const kg=m.select(".kmg");
  if(d.label==null){kg.style("display","none")}
  else{kg.style("display",null);const txt=d.label;kg.select("text").text(txt);kg.select("rect").attr("width",16+txt.length*8.6)}
 });
}

// ---------- Bilder från Wikipedia/Wikimedia Commons (Världen) ----------
let WIMG={},wP=null;
const BADIMG=/map|karte|carte|locator|location|logo|flag|coat|collage|montage|diagram|plan\b|\.svg$|seal|emblem|icon|panorama.*360/i;
const strip=h=>{const d=document.createElement("div");d.innerHTML=String(h||"");return d.textContent.replace(/\s+/g," ").trim()};
async function wikiJSON(u){const r=await fetch(u);if(!r.ok)throw new Error("http "+r.status);return r.json()}
function prepWorld(){
 return wP||(wP=(async()=>{
  const ALLW=[...WORLD,...WORLD_SOLO],titles=ALLW.map(w=>w[4]);const name={};
  for(let i=0;i<titles.length;i+=50){
   const t=titles.slice(i,i+50);
   const j=await wikiJSON("https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=1280&titles="+encodeURIComponent(t.join("|")));
   const q=j.query||{},map={};
   for(const n of [...(q.normalized||[]),...(q.redirects||[])])map[n.to]=n.from;
   const back=x=>{let k=x;for(let n=0;n<3&&map[k];n++)k=map[k];return k};
   for(const p of Object.values(q.pages||{}))if(p.pageimage&&p.thumbnail&&p.thumbnail.source)name[back(p.title)]={file:p.pageimage,src:p.thumbnail.source};
  }
  const files=[...new Set(Object.values(name).map(v=>v.file))],meta={};
  for(let i=0;i<files.length;i+=50){
   const f=files.slice(i,i+50).map(x=>"File:"+x);
   const j=await wikiJSON("https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=extmetadata|mime|size&iiextmetadatafilter=Artist|LicenseShortName&titles="+encodeURIComponent(f.join("|")));
   const q=j.query||{},nm={};for(const n of q.normalized||[])nm[n.to]=n.from;
   for(const p of Object.values(q.pages||{})){
    const ii=p.imageinfo&&p.imageinfo[0];if(!ii||p.missing!==undefined)continue;
    const em=ii.extmetadata||{};
    meta[(nm[p.title]||p.title).replace(/^File:/,"").replace(/ /g,"_")]={mime:ii.mime,w:ii.width,artist:strip(em.Artist&&em.Artist.value).slice(0,80),lic:strip(em.LicenseShortName&&em.LicenseShortName.value),page:p.title};
   }
  }
  for(const w of ALLW){
   const n=name[w[4]];if(!n)continue;
   const m=meta[n.file.replace(/ /g,"_")];if(!m||!/jpe?g/.test(m.mime)||BADIMG.test(n.file)||m.w<500)continue;
   WIMG[w[4]]={src:n.src,artist:m.artist||"okänd fotograf",lic:m.lic,page:"https://commons.wikimedia.org/wiki/"+encodeURIComponent(m.page.replace(/ /g,"_"))};
  }
  if(!Object.keys(WIMG).length)throw new Error("inga bilder");
  return WIMG;
 })().catch(e=>{wP=null;throw e}));
}
const credit=(im,link)=>`Foto: ${esc(im.artist)}${im.lic?" · "+esc(im.lic):""} · `+(link?`<a href="${esc(im.page)}" target="_blank" rel="noopener">Wikimedia Commons</a>`:"Wikimedia Commons");
// Visar fotot. cb(ok) anropas en gång när det står klart om fotot gick att ladda (tidsgräns 10 s).
function showPhoto(c,revealed,cb){
 const f=$("photo");
 if(MODE!="world"||!c){f.hidden=true;f.innerHTML="";f.dataset.src="";return}
 f.hidden=false;
 let told=false,to=0;
 const tell=ok=>{if(told||!cb)return;told=true;clearTimeout(to);cb(ok)};
 if(cb)to=setTimeout(()=>tell(false),10000);
 const im=WIMG[c[4]];
 if(!im){
  f.dataset.src="";f.innerHTML='<div class="ph">Hämtar fotot …</div>';
  if(revealed){tell(false);return}
  prepWorld().then(()=>{
   if(!G||G.list[G.round]!==c){tell(false);return}
   if(WIMG[c[4]])showPhoto(c,false,ok=>tell(ok));else tell(false);
  },()=>tell(false));
  return;
 }
 if(f.dataset.src!==im.src){
  f.dataset.src=im.src;
  f.innerHTML=`<img src="${esc(im.src)}" alt="${revealed?"Foto av "+esc(c[0]):"Foto av platsen du ska gissa"}" decoding="async"><span class="zh">Förstora</span><figcaption></figcaption>`;
 }
 const i2=f.querySelector("img");
 if(i2){
  if(revealed)i2.alt="Foto av "+c[0];
  if(i2.complete&&i2.naturalWidth)tell(true);
  else if(i2.complete&&f.dataset.bad===im.src)tell(false);
  else{i2.addEventListener("load",()=>tell(true),{once:true});i2.addEventListener("error",()=>{f.dataset.bad=im.src;tell(false)},{once:true})}
 }
 const fc=f.querySelector("figcaption");if(fc)fc.innerHTML=credit(im,revealed);
}
// Bildfrågan: fotot om det gick att ladda (online: hos båda spelarna), annars får båda samma namnfråga.
function askPhoto(c){
 const r=G.round,q=G.q;
 // Reserv: är frågan fortfarande obestämd efter 14 s blir den en namnfråga (online meddelas den andra spelaren).
 setTimeout(()=>{
  if(!G||G.q!==q||q.mode!=null)return;
  if(ON){ON.nr.presence({im:{id:ON.cfgId,r,ok:false}}).catch(()=>{})}
  setQ("name","slow");
 },14000);
 showPhoto(c,false,ok=>{
  if(!G||G.q!==q||q.r!==r)return;
  q.mine=ok;
  if(ON){
   ON.nr.presence({im:{id:ON.cfgId,r,ok}}).catch(()=>{});
   const o=oppPeer(),im=o&&o.presence.im;
   if(im&&im.id===ON.cfgId&&im.r===r)q.opp=!!im.ok;
  }
  if(!ON||!ok)setQ(ok?"photo":"name",ok?null:"me");
  else if(q.opp!=null)setQ(q.opp?"photo":"name","opp");
  else setTurn();
 });
}
function setQ(mode,who){
 const q=G.q;if(!q||q.mode!=null)return;
 q.mode=mode;
 if(mode=="name"){
  const c=G.list[G.round],f=$("photo");
  f.dataset.src="";
  const why=who=="opp"?`Fotot kunde inte laddas hos ${esc(S.names[1-(ON?ON.me:0)])}`:who=="slow"?"Fotot tog för lång tid att ladda":"Fotot kunde inte laddas";
  f.innerHTML=`<div class="ph">${why}, så den här etappen blir en namnfråga${ON?" för er båda":""}.</div>`;
  $("qname").hidden=false;setDest(c[0]);$("qsub").textContent="Var ligger platsen?";
 }
 setTurn();
}
$("photo").addEventListener("click",e=>{const im=e.target.closest("img");if(!im)return;const lb=$("lightbox");lb.querySelector("img").src=im.src;lb.querySelector("img").alt=im.alt;lb.classList.add("on")});
$("lightbox").onclick=()=>$("lightbox").classList.remove("on");
function preloadNext(){if(MODE!="world"||!G)return;const n=G.list[G.round+1];const im=n&&WIMG[n[4]];if(im){const i=new Image();i.src=im.src}}

// ---------- Spelmotor ----------
// Duellbanken används på samma skärm och online. Ensamläget har en egen bank utan överlapp,
// så att man inte kan träna på duellernas destinationer.
const LIST=(m,solo)=>solo?(m=="se"?CITIES_SOLO:m=="eu"?EUC_SOLO:WORLD_SOLO):(m=="se"?CITIES:m=="eu"?EUC:WORLD);
let ON=null,G=null,phase="home",pin=null,FX=0,revealDone=false,revealSkip=null;
function pool(level,map,solo){
 let L=LIST(map,solo);
 if(map=="world")L=L.filter(c=>WIMG[c[4]]);
 if(level==1)return L.filter(c=>c[3]==1);
 if(level==2)return L.filter(c=>c[3]<=2);
 return L.filter(c=>c[3]>=2);
}
// Räcker inte svårighetsgradens resmål fylls resan på med närmaste svårighetsgrad,
// i stället för att resan tyst blir kortare än vald längd.
function poolInfo(level,map,solo,rounds){
 const base=pool(level,map,solo);
 let L=LIST(map,solo);if(map=="world")L=L.filter(c=>WIMG[c[4]]);
 const near=level==1?L.filter(c=>c[3]==2):level==3?L.filter(c=>c[3]==1):[];
 const extra=base.length<rounds?shuffle(near.slice()).slice(0,rounds-base.length):[];
 return {base,extra,total:Math.min(rounds,base.length+extra.length)};
}
function pickList(level,map,solo,rounds){
 const {base,extra}=poolInfo(level,map,solo,rounds);
 return shuffle(shuffle(base.slice()).slice(0,rounds).concat(extra));
}
const newGame=(list,map,level,solo,dt)=>{document.body.classList.toggle("solo",!!solo);return {round:0,list,map,level,solo:!!solo,dt:solo?"solo":dt=="classic"?"classic":"precision",np:solo?1:2,rounds:list.length,wins:[0,0],pts:[0,0],shown:[0,0],tot:[0,0],hist:[],guess:[null,null],order:[0,1],step:0,q:null}};
// Det som avgör duellen: vunna etapper i Klassisk duell, annars totalpoäng.
const metric=i=>G.dt=="classic"?G.wins[i]:G.pts[i];
const DTN={precision:"Precisionsduell",classic:"Klassisk duell",solo:"Ensam"};
// Vinnaren: Klassisk duell avgörs av vunna etapper och vid lika av poängen, Precisionsduell av poängen.
function winnerOf(){
 if(G.dt=="classic"&&G.wins[0]!==G.wins[1])return G.wins[0]>G.wins[1]?0:1;
 return G.pts[0]>G.pts[1]?0:G.pts[1]>G.pts[0]?1:-1;
}
const leaderOf=m=>m[0]>m[1]?0:m[1]>m[0]?1:-1;
function start(){
 if(S.map!=MODE)setMap(S.map);
 const solo=S.play=="solo";
 const list=pickList(S.level,S.map,solo,S.rounds);
 if(!list.length){screen("setup");$("setupst").textContent="Det finns inga resmål för det här valet just nu. Välj ett annat resmål eller en annan svårighetsgrad.";return}
 G=newGame(list,S.map,S.level,solo,S.dt);
 screen(null);newRound();
}
const cur=()=>G.order[G.step];
// Spärr mot dubbeltryck: ett snabbt andra tryck får inte hoppa över nästa steg.
const GUARD={until:0};
const guard=ms=>{const n=performance.now();if(n<GUARD.until)return false;GUARD.until=n+ms;return true};
const hold=ms=>{GUARD.until=Math.max(GUARD.until,performance.now()+ms)};
const AWN=["Mitt i prick!","Mästarkartograf","På rätt spår","Bra lokalsinne","Vilse på äventyr"];
const AWT={se:[5,20,50,120],eu:[15,60,180,450],world:[50,250,800,2000]};
const award=(map,d)=>{const t=AWT[map]||AWT.se;let i=0;while(i<4&&d>t[i])i++;return i};
// Poäng efter avstånd: 100 för en fullträff, sedan avtar poängen mjukt. Skalan är anpassad efter kartans storlek.
const PD={se:120,eu:350,world:1500};
const points=(map,d)=>Math.max(0,Math.min(100,Math.round(100*Math.exp(-d/(PD[map]||PD.se)))));
const qText=m=>m=="world"?"Var är fotot taget?":m=="eu"?"Var på kartan ligger staden?":"Var på kartan ligger platsen?";

function newRound(){
 FX++;revealDone=false;revealSkip=null;$("go").classList.remove("skip");
 G.shown=[metric(0),metric(1)];
 G.q={r:G.round,mine:null,opp:null,mode:MODE=="world"?null:"name"};
 document.body.classList.remove("revealed");
 closeSheet();$("plaque").classList.remove("on");
 G.order=G.solo||G.round%2==0?[0,1]:[1,0];G.step=0;G.guess=[null,null];pin=null;
 OV={pins:[],tgt:null,prog:0,showTgt:false};drawOverlay();
 const c=G.list[G.round];
 $("qeye").textContent=MODE=="world"?"Bildfråga":"Nästa destination";
 if(MODE=="world"){$("qname").textContent="";$("qname").hidden=true;$("qsub").textContent=qText(MODE);$("photo").dataset.src="";askPhoto(c);preloadNext()}
 else{$("qname").hidden=false;setDest(c[0]);$("qsub").textContent=qText(MODE);showPhoto(null)}
 renderHeader();renderLog();
 resetZoom(0);
 if(ON){phase="guess";setTurn();renderOpp()}
 else if(G.solo){phase="guess";screen(null);setTurn()}
 else handoff();
}
function setDest(name){
 const el=$("qname");el.textContent=name;el.classList.toggle("long",name.length>14);
 el.classList.remove("flip");void el.offsetWidth;el.classList.add("flip");
}
function handoff(){
 phase="handoff";pin=null;OV.pins=[];drawOverlay();resetZoom(0);
 const p=cur(),c=G.list[G.round],other=G.order[1-G.step];
 $("pass").style.setProperty("--pc",COLV[p]);$("pass").style.setProperty("--pci",["#a84d2b","#1a7066"][p]);
 $("hName").textContent=S.names[p];
 $("hStage").textContent=`${G.round+1} / ${G.list.length}`;
 $("hTrip").textContent=MAPNAME[MODE];
 $("hSeat").textContent=`${G.round+1}${p?"B":"A"}`;
 $("hDest").textContent=MODE=="world"?"Hemlig – se fotot":c[0];
 $("hNote").textContent=G.step==0?`${S.names[other]} tittar bort medan du sätter din nål.`:`${S.names[G.order[0]]}s nål är satt och dold. Nu är det din tur.`;
 screen("handoff");setTurn();
 setTimeout(()=>$("hoGo").focus({preventScroll:true}),50);
}
$("hoGo").onclick=()=>{if(!guard(300))return;screen(null);phase="guess";hold(250);setTurn();sfx.ui()};
function setTurn(){
 if(!G||phase=="home")return;
 if(phase=="guess"||phase=="handoff"){
  const p=ON?ON.me:cur();
  $("turn").style.setProperty("--tc",COLV[p]);
  $("turntxt").textContent=`${S.names[p]}, det är din tur!`;
  goLabel("lock","Lås min gissning");$("go").disabled=!pin||!mapReady();
  $("hint").textContent=pin?"Du kan flytta din nål tills du låser svaret.":"Tryck på kartan där du tror att "+(MODE=="world"?"fotot är taget.":"destinationen ligger.");
  if(!mapReady())hintMap(MODE=="world"?"Jordgloben laddas …":MODE=="eu"?"Europakartan laddas …":"Sverigekartan laddas …");
  else if(G.q&&G.q.mode==null)hintMap(ON?"Väntar på att fotot laddas hos er båda …":"Fotot laddas …");
  else hintMap(pin||phase!="guess"?"":"Tryck på kartan för att sätta ut din nål");
 }
}
function goLabel(icon,text){
 $("gotxt").textContent=text;
 const u=$("go").querySelector("svg");if(u)u.style.display=icon?"":"none";
}
// Kan man sätta en nål just nu? Kräver gissningsfas, färdig karta och (i Världen online) att frågan är bestämd.
const canPlace=()=>phase=="guess"&&mapReady()&&!!G&&!!G.q&&G.q.mode!=null;
svg.on("click",e=>placeAt(e));
function placeAt(e){
 if(phase!="guess")return false;
 if(!mapReady()){hintMap("Kartan laddas – vänta ett ögonblick …");return false}
 if(!canPlace()){hintMap("Fotot laddas – vänta ett ögonblick …");return false}
 const [x,y]=d3.pointer(e,g.node());
 const ll=proj.invert([x,y]);
 if(!ll||!isFinite(ll[0])||!isFinite(ll[1])||(MODE=="world"&&!gvis(ll)))return false;
 const i=ON?ON.me:cur();
 pin={i,key:"p"+i,ini:(S.names[i]||"?").charAt(0).toUpperCase(),ll:[ll[1],ll[0]],drop:RM.matches?1:0};
 OV.pins=[pin];
 const pp=pin;animate(260,u=>{pp.drop=u;drawOverlay()},FX,d3.easeBackOut);
 sfx.pin();buzz(8);setTurn();
 return true;
}
// Tangentbord på kartan: pilar flyttar (vrider jordgloben), + och − zoomar, Enter eller mellanslag sätter nålen vid siktet.
// Trycker man Enter igen utan att ha flyttat kartan låses gissningen.
const KB={pin:null,view:""};
const viewKey=()=>MODE=="world"?proj.rotate().map(v=>v.toFixed(3)).join()+proj.scale().toFixed(2):String(d3.zoomTransform(svg.node()));
svg.on("keydown",e=>{
 const k=e.key,t=d3.zoomTransform(svg.node()),st=(W/12)/t.k;
 const mv={ArrowLeft:[st,0],ArrowRight:[-st,0],ArrowUp:[0,st],ArrowDown:[0,-st]}[k];
 if(mv){e.preventDefault();svg.interrupt();svg.call(zoom.translateBy,mv[0],mv[1]);if(MODE!="world")coordLabel();return}
 if(k=="+"||k=="="){e.preventDefault();svg.call(zoom.scaleBy,1.5);return}
 if(k=="-"||k=="_"){e.preventDefault();svg.call(zoom.scaleBy,1/1.5);return}
 if(k=="0"){e.preventDefault();resetZoom(0);return}
 if(k=="Enter"||k==" "){
  e.preventDefault();e.stopPropagation();
  if(phase=="reveal"){$("go").click();return}
  if(phase!="guess")return;
  if(k=="Enter"&&pin&&KB.pin===pin&&KB.view===viewKey()&&!$("go").disabled){$("go").click();return}
  const r=svg.node().getBoundingClientRect();
  if(placeAt({clientX:r.left+r.width/2,clientY:r.top+r.height/2})){KB.pin=pin;KB.view=viewKey();$("hint").textContent="Nålen sitter vid siktet. Tryck Enter igen för att låsa, eller flytta kartan och sätt om nålen."}
 }
});
$("go").onclick=()=>{
 if(phase=="reveal"&&!revealDone&&revealSkip){if(guard(250))revealSkip(true);return}
 if(!guard(400))return;
 if(ON){onlineGo();return}
 if(phase=="guess"&&pin&&mapReady()){
  G.guess[cur()]=pin;sfx.lock();buzz(18);
  if(G.step==0&&!G.solo){G.step=1;handoff()}else reveal();
 }else if(phase=="reveal"&&revealDone){sfx.ui();next()}
};
// Skyddsnät: fastnar något (fel i en animation, pausade timers i bakgrunden) tar spelet sig vidare själv.
function watchdog(){
 if(!G)return;
 try{
  if(phase=="reveal"&&!revealDone&&revealSkip&&performance.now()-(G.revealAt||0)>6000)revealSkip(true);
  else if(phase=="guess"&&pin&&canPlace()&&$("go").disabled&&!ON)setTurn();
 }catch(e){}
}
setInterval(watchdog,2000);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState=="visible")setTimeout(watchdog,300)});
addEventListener("error",()=>setTimeout(watchdog,500));
addEventListener("unhandledrejection",()=>setTimeout(watchdog,500));
function next(){G.round++;if(G.round>=G.list.length)end();else newRound()}

// Avstånd som skulle se lika ut efter avrundning visas med fler decimaler, så att det syns vem som var närmast.
const fmtN=(d,dec)=>d.toLocaleString("sv-SE",{minimumFractionDigits:dec,maximumFractionDigits:dec});
function fmtDs(ds){
 const a=ds.map(fmt);
 if(ds.length<2||a[0]!==a[1]||ds[0]===ds[1])return a;
 for(const dec of [1,2,3]){const b=ds.map(x=>fmtN(x,dec));if(b[0]!==b[1]||dec==3)return b}
}
const fmtGap=x=>x<1?Math.max(1,Math.round(x*1000))+" meter":fmt(x)+" km";

// Situationsanpassade meddelanden: små marginaler, ledarskiften, upphämtningar och matchbollar.
function situation(d,w,pt,before){
 const out=[],n=G.list.length,rem=n-(G.round+1);
 if(G.solo){
  const prev=G.hist.slice(0,-1).map(h=>h.p[0]);
  const key=`${G.map}-${G.level}-${n}`,rec=+((PREF.best||{})[key])||0;
  if(rec&&G.pts[0]>rec&&G.pts[0]-pt[0]<=rec)out.push("Du har passerat ditt rekord!");
  else if(prev.length&&pt[0]>Math.max(...prev)&&pt[0]>=50)out.push("Din bästa etapp hittills!");
  const last3=G.hist.slice(-3);
  if(last3.length==3&&last3.every(h=>h.p[0]>=70)&&!out.length)out.push(`${last3.length} starka etapper i rad!`);
  if(rem==1&&!out.length)out.push("Sista etappen väntar!");
  return out;
 }
 const after=[metric(0),metric(1)],lb=leaderOf(before),la=leaderOf(after),lead=Math.abs(after[0]-after[1]);
 const classic=G.dt=="classic",per=classic?1:100,unit=classic?(lead==1?"etapp":"etapper"):"poäng",nm=i=>S.names[i];
 if(rem==0){const wn=winnerOf();out.push(wn<0?"Resan slutar helt jämnt!":`${nm(wn)} vinner resan!`)}
 else if(la>=0&&lead>per*rem)out.push(`${nm(la)} har redan säkrat segern!`);
 else if(rem==1)out.push(la>=0?`Sista etappen: ${nm(la)} leder med ${lead} ${unit}.`:"Allt avgörs på sista etappen!");
 else if(la>=0&&(classic?lead>=rem-1:lead>100*(rem-1)-30))out.push(`Matchboll för ${nm(la)}!`);
 else if(lb>=0&&la>=0&&lb!==la)out.push(`Ledarskifte! ${nm(la)} tar över ledningen.`);
 else if(lb<0&&la>=0&&G.round>0)out.push(`${nm(la)} tar ledningen.`);
 else if(lb>=0&&la<0)out.push("Helt lika i ställningen!");
 else if(w>=0&&lb>=0&&lb!==w&&(classic||Math.abs(before[0]-before[1])-lead>=40))out.push(`Upphämtning! ${nm(w)} knappar in.`);
 if(w>=0){const gap=Math.abs(d[0]-d[1]),t0=(AWT[G.map]||AWT.se)[0];if(gap<Math.max(t0,.04*Math.max(d[0],d[1])))out.push(`Bara ${fmtGap(gap)} skilde!`)}
 return out.slice(0,2);
}

// Avslöjande: all spellogik räknas ut direkt, animationerna är bara visuella.
function reveal(){
 phase="reveal";revealDone=false;G.revealAt=performance.now();
 const before=[metric(0),metric(1)];
 const c=G.list[G.round],t=[c[1],c[2]];
 const d=G.guess.slice(0,G.np).map(p=>km(p.ll,t));
 const pt=d.map(x=>points(G.map,x));
 const w=G.solo?0:d[0]<d[1]?0:d[1]<d[0]?1:-1;
 if(!G.solo&&w>=0)G.wins[w]++;
 d.forEach((x,i)=>{G.tot[i]+=x;G.pts[i]+=pt[i]});
 const aw=d.map(x=>award(G.map,x));
 G.hist.push({city:c[0],c,ll:t,d,p:pt,w,aw,ds:fmtDs(d),msg:null});
 const msg=situation(d,w,pt,before);G.hist[G.hist.length-1].msg=msg;
 revealFx(c,d,w,aw,pt,msg);
}
function animate(dur,fn,tok,ease){
 if(RM.matches||!dur){fn(1);return}
 const t0=performance.now(),e=ease||d3.easeCubicOut;
 const step=now=>{if(tok!==FX)return;const u=Math.min(1,(now-t0)/dur);fn(e(u));if(u<1)requestAnimationFrame(step)};
 requestAnimationFrame(step);
}
const later=(ms,fn,tok)=>{if(RM.matches){fn();return}setTimeout(()=>{if(tok===FX)fn()},ms)};
// Sekvensen tar cirka 2,8 s: zoom, nålar, mål, avståndslinjer, vinnare och poäng. "Hoppa över" går direkt till slutläget.
function revealFx(c,d,w,aw,pt,msg){
 const tok=++FX,rm=RM.matches,ds=fmtDs(d);
 document.body.classList.add("revealed");
 hintMap("");
 $("go").disabled=false;$("go").classList.add("skip");goLabel(null,"Hoppa över animationen");
 $("turn").style.setProperty("--tc","#E8B85A");$("turntxt").textContent=G.solo?"Din gissning är låst":"Gissningarna är låsta";
 $("hint").textContent="Tryck på knappen för att se resultatet direkt.";
 hold(350);
 if(!rm)sfx.suspense();
 const t=[c[1],c[2]];
 OV={pins:G.guess.slice(0,G.np).map((p,i)=>({i,key:"p"+i,ini:(S.names[i]||"?").charAt(0).toUpperCase(),ll:p.ll,drop:rm?1:0,label:null})),tgt:{key:"t",ll:t,name:c[0]},prog:0,showTgt:rm};
 drawOverlay();
 buildSheet(c,d,w,aw,pt,msg);
 fitAll(rm?0:700);
 const showName=()=>{if(MODE=="world"){$("qname").hidden=false;setDest(c[0]);if(G.q&&G.q.mode=="photo"){$("qsub").textContent="Här är fotot taget";showPhoto(c,true)}else $("qsub").textContent="Här ligger "+c[0]}else $("qsub").textContent="Här ligger "+c[0]};
 // 1. nålarna landar
 OV.pins.forEach((p,k)=>later(250+k*120,()=>animate(380,u=>{p.drop=u;drawOverlay()},tok,d3.easeBounceOut),tok));
 // 2. rätt destination avslöjas
 later(800,()=>{OV.showTgt=true;drawOverlay();sfx.target();showName()},tok);
 // 3. avståndslinjer och kilometer räknas upp
 later(1050,()=>{
  let lastTick=0;
  animate(900,u=>{OV.prog=u;OV.pins.forEach(p=>{p.label=fmt(d[p.i]*u)+" km"});drawOverlay();const n=performance.now();if(n-lastTick>80&&u<1){lastTick=n;sfx.tick()}},tok,d3.easeCubicOut);
 },tok);
 // 4. vinnaren, poängen och resultatarket
 let done=false;
 const finish=skipped=>{
  if(done)return;done=true;revealDone=true;
  const t2=++FX;revealSkip=null;
  if(skipped){svg.interrupt();fitAll(0)}
  OV.showTgt=true;OV.prog=1;OV.pins.forEach(p=>{p.drop=1;p.label=ds[p.i]+" km"});drawOverlay();
  if(skipped)showName();
  if(!(skipped&&MOB.matches))plaque(w,aw,pt,msg);
  const bestTier=Math.min(...aw);
  if(G.solo?aw[0]<=2:w>=0){sfx.win();buzz([30,50,70])}else{sfx.tie();buzz(30)}
  if(w>=0&&bestTier<=1&&!skipped)confetti([COLV[w],"#E8B85A","#F4EBD8"],bestTier==0?260:140);
  const upd=()=>{G.shown=[metric(0),metric(1)];renderHeader("all");sfx.score()};
  if(rm||skipped)upd();else later(300,upd,t2);
  // På mobil hinner skylten synas innan resultatarket glider upp (annars täcker de varandra).
  if(MOB.matches&&!rm&&!skipped)later(950,()=>{openSheet();countSheet(ds,t2)},t2);else{openSheet();countSheet(ds,t2)}
  revealDone=true;$("go").classList.remove("skip");
  $("turntxt").textContent=G.solo?`+${pt[0]} poäng`:w<0?"Exakt lika nära!":`${S.names[w]} tar etappen`;
  $("turn").style.setProperty("--tc",w<0?"#E8B85A":COLV[w]);
  const last=G.round+1>=G.list.length;
  $("hint").textContent=last?"Det var sista etappen.":"Nästa destination väntar.";
  goLabel(null,last?"Till resedagboken →":"Nästa destination →");$("go").disabled=false;
  hold(skipped?450:350);
  if(!ON)$("go").focus({preventScroll:true});
  renderLog();
 };
 revealSkip=finish;
 if(rm)finish(false);else later(2000,()=>finish(false),tok);
}
function plaque(w,aw,pt,msg){
 const el=$("plaque"),c=G.list[G.round];
 el.innerHTML=G.solo?`<small>Etapp ${G.round+1} · +${pt[0]} poäng</small><b>${AWN[aw[0]]}</b>`:w<0?`<small>Etapp ${G.round+1}</small><b>Exakt lika nära!</b>`:`<small>Etapp ${G.round+1}</small><b>${esc(S.names[w])} var närmast!</b>`;
 el.insertAdjacentHTML("beforeend",`<span class="pans">Rätt svar: <em>${esc(c[0])}</em></span>${msg&&msg.length?`<span class="pmsg">${esc(msg[0])}</span>`:""}`);
 el.style.borderColor=w<0?"#E8B85A":COLV[w];
 el.classList.remove("on");void el.offsetWidth;el.classList.add("on");
 clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove("on"),MOB.matches?1250:2400);
}
// Zoomar så att båda gissningarna och rätt plats syns, i den del av kartan som inte täcks av resultatarket.
function fitRect(){
 const r=$("stage").getBoundingClientRect();let bottom=r.bottom;
 if(MOB.matches){const sh=$("sheet");const h=Math.min(sh.scrollHeight,sh.getBoundingClientRect().height||sh.scrollHeight);bottom=Math.max(r.top+160,r.bottom-h)}
 return {left:r.left,top:r.top,right:r.right,bottom};
}
function fitAll(dur){
 measure();
 const rect=fitRect(),m=svg.node().getScreenCTM();if(!m)return;
 const toU=(sx,sy)=>[(sx-m.e)/m.a,(sy-m.f)/m.d];
 const [ux0,uy0]=toU(rect.left,rect.top),[ux1,uy1]=toU(rect.right,rect.bottom);
 const pts=[OV.tgt.ll,...OV.pins.map(p=>p.ll)].map(ll=>[ll[1],ll[0]]);
 if(MODE=="world"){
  let cen=d3.geoCentroid({type:"MultiPoint",coordinates:pts});if(!isFinite(cen[0])||!isFinite(cen[1]))cen=pts[0];
  const md=Math.max(...pts.map(p=>d3.geoDistance(p,cen)));
  const top=uy0+(MOB.matches?0:120*PXU);
  const half=Math.min(ux1-ux0,uy1-top)/2-(MOB.matches?26:50)*PXU;
  const minSc=Math.max(half,GS0*.62);
  // Ligger punkterna på olika sidor av jorden visas rätt plats i mitten, i stället för en för liten glob.
  if(md>=Math.PI/2*.9)cen=pts[0];
  const sc=md>=Math.PI/2*.9?Math.max(minSc,Math.min(GS0,half)):Math.max(minSc,Math.min(GS0*14,half/Math.max(Math.sin(md),.01)));
  globeTo([-cen[0],-cen[1]],sc,dur,[(ux0+ux1)/2,(top+uy1)/2]);
  return;
 }
 const xy=pts.map(p=>proj(p));
 const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]);
 const bx0=Math.min(...xs),bx1=Math.max(...xs),by0=Math.min(...ys),by1=Math.max(...ys);
 const padX=90*PXU,padT=(MOB.matches?80:150)*PXU,padB=70*PXU;
 const maxK=MODE=="se"?14:10;
 let k=Math.min((ux1-ux0-2*padX)/Math.max(bx1-bx0,1),(uy1-uy0-padT-padB)/Math.max(by1-by0,1));
 k=Math.max(1,Math.min(maxK,k));
 const cx=(ux0+ux1)/2,cy=(uy0+padT+uy1-padB)/2;
 const tr=d3.zoomIdentity.translate(cx-k*(bx0+bx1)/2,cy-k*(by0+by1)/2).scale(k);
 if(dur)svg.transition().duration(dur).ease(d3.easeCubicInOut).call(zoom.transform,tr);else svg.call(zoom.transform,tr);
}

// ---------- Resultatarket ----------
const TROPHY='<svg viewBox="0 0 24 24"><path d="M7 4h10v4a5 5 0 0 1-10 0z M7 6H4a3 3 0 0 0 3 4 M17 6h3a3 3 0 0 1-3 4 M12 13v4 M8 20h8 M9.5 17h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>';
const BOOK='<svg class="fico" viewBox="0 0 48 48"><path d="M8 10c6-2 12-1 16 3 4-4 10-5 16-3v28c-6-2-12-1-16 3-4-4-10-5-16-3z M24 13v28" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
function factFor(c){return MODE=="se"?FACTS[c[0]]:MODE=="eu"?FACTS_EU[c[0]]:c[5]}
function buildSheet(c,d,w,aw,pt,msg){
 const fact=factFor(c),im=MODE=="world"?WIMG[c[4]]:null;
 const win=G.solo?AWN[aw[0]]:w<0?"Exakt lika nära!":`${esc(S.names[w])} var närmast!`;
 const tallyA=G.pts[0],tallyB=G.pts[1],P=G.solo?[0]:[0,1];
 const ansSub=MODE=="world"?"Här är fotot taget":"Rätt svar";
 $("sheetin").innerHTML=`<div class="answer">${im?`<img class="athumb" src="${esc(im.src)}" alt="" onerror="this.remove()">`:""}<div><div class="eyebrow">Etapp ${G.round+1} · ${ansSub}</div><div class="aname${c[0].length>22?" xl":c[0].length>14?" l":""}">${esc(c[0])}</div></div></div>
 <div class="rhead"><div class="eyebrow">${TROPHY}Resultat</div><h2>${win}</h2></div>${msg&&msg.length?`<div class="rmsg">${msg.map(m=>`<span>${esc(m)}</span>`).join("")}</div>`:""}
 <div class="rcards${G.solo?" one":""}">${P.map(i=>`<div class="rc${w==i&&!G.solo?" win":""}" style="--pc:${COLV[i]};--pct:${TXTV[i]}"><div class="rn">${esc(S.names[i])}</div><div class="rk"><span data-km="${i}">0</span> km</div><div class="rp">+${pt[i]} poäng</div>${G.solo?"":`<div class="award t${aw[i]}">${AWN[aw[i]]}</div>`}</div>`).join("")}</div>
 ${tallyHTML()}
  ${G.round==0&&!G.solo?`<p class="ptip">${G.dt=="classic"?"Klassisk duell: närmast vinner etappen. Flest vunna etapper vinner resan.":"Precisionsduell: 100 poäng för fullträff, färre ju längre bort. Högst totalpoäng vinner."}</p>`:G.round==0?`<p class="ptip">100 poäng för fullträff, färre ju längre bort nålen hamnar.</p>`:""}
 ${fact?`<div class="fact">${im?`<img class="fimg" src="${esc(im.src)}" alt="" onerror="this.remove()">`:BOOK}<div><b>Visste du att?</b><p>${esc(fact)}</p></div></div>`:""}`;
 const sh=$("sheet");sh.hidden=false;sh.classList.remove("open","min");setVars();
}
function tallyHTML(){
 const A=G.pts[0],B=G.pts[1];
 if(G.solo)return `<div class="rtally one">Totalt <span class="a">${A}</span> poäng <span class="d">av ${(G.round+1)*100}</span></div>`;
 if(G.dt=="classic")return `<div class="rtally" aria-label="Vunna etapper ${G.wins[0]} mot ${G.wins[1]}"><span class="a">${G.wins[0]}</span><span class="d">–</span><span class="b">${G.wins[1]}</span></div><div class="rsub">Vunna etapper · poäng ${A}–${B}</div>`;
 return `<div class="rtally" aria-label="Poängställning ${A} mot ${B}"><span class="a">${A}</span><span class="d">–</span><span class="b">${B}</span></div>`;
}
// d är färdigformaterade avstånd (med extra decimaler när det behövs); räkneverket landar exakt på dem.
function countSheet(ds,tok){
 const els=[...document.querySelectorAll("#sheetin [data-km]")],raw=G.hist[G.hist.length-1].d;
 animate(700,u=>els.forEach(e=>{const i=+e.dataset.km;e.textContent=u<1?fmt(raw[i]*u):ds[i]}),tok);
}
function openSheet(){const sh=$("sheet");sh.hidden=false;void sh.offsetWidth;sh.classList.add("open");sh.classList.remove("min");sh.scrollTop=0}
function closeSheet(){const sh=$("sheet");sh.classList.remove("open","min");if(!MOB.matches)sh.hidden=true;else setTimeout(()=>{if(!sh.classList.contains("open"))sh.hidden=true},500)}
$("grip").onclick=()=>{const sh=$("sheet");sh.classList.toggle("min");sfx.ui()};
function setVars(){
 const ds=document.documentElement.style;
 ds.setProperty("--acth",$("act").offsetHeight+"px");
 ds.setProperty("--stageh",$("stage").offsetHeight+"px");
}

// ---------- Konfetti ----------
const cv=$("fx"),cx=cv.getContext("2d");let parts=[],raf=0;
function confetti(colors,n){try{confetti2(colors,n)}catch(e){}}
function confetti2(colors,n){
 if(RM.matches)return;
 const r=cv.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);
 cv.width=r.width*dpr;cv.height=r.height*dpr;cx.setTransform(dpr,0,0,dpr,0,0);
 for(let i=0;i<n;i++){const side=i%2;parts.push({x:side?r.width+10:-10,y:r.height*(.25+Math.random()*.35),vx:(side?-1:1)*(3+Math.random()*7),vy:-(5+Math.random()*8),s:5+Math.random()*5,a:Math.random()*6,va:(Math.random()-.5)*.35,c:colors[i%colors.length],w:Math.random()*6.3,life:0})}
 if(!raf)raf=requestAnimationFrame(tick);
}
function tick(){
 const r=cv.getBoundingClientRect();cx.clearRect(0,0,r.width,r.height);
 parts=parts.filter(p=>p.y<r.height+30&&p.life<360);
 for(const p of parts){p.life++;p.vy+=.2;p.vx*=.985;p.vy*=.99;p.x+=p.vx+Math.sin(p.w+p.life/12)*.5;p.y+=p.vy;p.a+=p.va;
  cx.save();cx.translate(p.x,p.y);cx.rotate(p.a);cx.scale(1,Math.cos(p.life/6+p.w));cx.fillStyle=p.c;cx.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);cx.restore()}
 raf=parts.length?requestAnimationFrame(tick):0;
}

// ---------- Poängtavla, etapper och logg ----------
function renderHeader(bump){
 if(!G)return;
 const unit=G.dt=="classic"?"etapper":"poäng";
 for(const i of [0,1]){$("pn"+i).innerHTML=`<span>${esc(S.names[i])}</span>`;$("pv"+i).textContent=G.shown[i];$("pv"+i).setAttribute("aria-label",`${S.names[i]}: ${G.shown[i]} ${unit}`);$("pu"+i).textContent=unit}
 for(const i of bump==="all"?(G.solo?[0]:[0,1]):[bump])if(i===0||i===1){const el=$("pv"+i);el.classList.remove("bump");void el.offsetWidth;el.classList.add("bump")}
 const n=G.list.length;
 $("stg").textContent=`Etapp ${Math.min(G.round+1,n)} av ${n}`;
 $("trip").textContent=`${MAPNAME[G.map]} · ${TRIP[n]||n+" etapper"}`;
 // Avslutade etapper är knappar som visar etappens resultat.
 $("dots").innerHTML=G.list.map((_,i)=>{const h=G.hist[i];const done=h&&(i<G.round||(i==G.round&&revealDone));const cls=done?(G.solo?(h.aw[0]<=2?"w0":"wt"):h.w<0?"wt":"w"+h.w):i==G.round?"now":"";
  return done?`<button type="button" data-leg="${i}" aria-label="Etapp ${i+1}: ${esc(h.city)}. Visa resultatet."><i class="${cls}"></i></button>`:`<i class="${cls}" aria-hidden="true"></i>`}).join("");
}
function renderLog(){
 if(!G)return;
 const H2=G.hist.slice(0,phase=="reveal"&&!revealDone?G.hist.length-1:G.hist.length);
 $("log").innerHTML=H2.length?`<h4>Resan hittills</h4><ol>${H2.map((h,n)=>`<li class="lk" data-leg="${n}"><span class="no">${n+1}</span><span><button type="button" data-leg="${n}" aria-label="Etapp ${n+1}: ${esc(h.city)}. Visa resultatet.">${esc(h.city)}</button></span>${h.ds.map((x,i)=>`<span class="k${h.w==i?" w"+i:""}">${x} km</span>`).join("")}</li>`).join("")}</ol>`:"";
}

// Tidigare etapper: en liten dialog med resultatet, öppnas från progressprickarna eller loggen.
let legFrom=null;
function openLeg(k){
 if(!G||!G.hist[k])return;
 const h=G.hist[k],P=G.solo?[0]:[0,1],pop=$("legpop");
 if(pop.hidden)legFrom=document.activeElement;
 const res=G.solo?AWN[h.aw[0]]:h.w<0?"Exakt lika nära":`${S.names[h.w]} var närmast`;
 $("lpin").innerHTML=`<button type="button" class="lpx" id="lpx" aria-label="Stäng">✕</button>
  <div class="eyebrow">Etapp ${k+1} av ${G.list.length} · ${esc(res)}</div>
  <h2 id="lpt">${esc(h.city)}</h2>
  ${P.map(i=>`<div class="lpr"><b style="color:${TXTV[i]}">${esc(S.names[i])}</b><span>${h.ds[i]} km</span><em>+${h.p[i]} p</em></div>`).join("")}
  ${h.msg&&h.msg.length?`<p class="lpm">${h.msg.map(esc).join(" · ")}</p>`:""}
  <div class="lpnav"><button type="button" class="ghost" id="lpprev" ${k==0?"disabled":""}>← Föregående</button><button type="button" class="ghost" id="lpnext" ${k>=doneLegs()-1?"disabled":""}>Nästa →</button></div>`;
 pop.hidden=false;
 $("lpx").onclick=closeLeg;
 $("lpprev").onclick=()=>openLeg(k-1);$("lpnext").onclick=()=>openLeg(k+1);
 ($("lpx")).focus({preventScroll:true});
}
const doneLegs=()=>G?G.hist.length-(phase=="reveal"&&!revealDone?1:0):0;
function closeLeg(){const pop=$("legpop");if(pop.hidden)return;pop.hidden=true;if(legFrom&&legFrom.isConnected)legFrom.focus({preventScroll:true});else $("go").focus({preventScroll:true});legFrom=null}
$("legpop").addEventListener("click",e=>{if(e.target.id=="legpop")closeLeg()});
$("legpop").addEventListener("keydown",e=>{
 if(e.key=="Escape"){e.preventDefault();e.stopPropagation();closeLeg();return}
 if(e.key=="Tab"){const f=[...$("legpop").querySelectorAll("button:not([disabled])")];if(!f.length)return;const a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}
});
for(const id of ["dots","log"])$(id).addEventListener("click",e=>{const b=e.target.closest("[data-leg]");if(!b)return;const k=+b.dataset.leg;if(k<doneLegs()){sfx.ui();openLeg(k)}});

// ---------- Resedagboken ----------
function end(){
 phase="end";FX++;closeSheet();closeLeg();document.body.classList.remove("revealed");
 const n=G.hist.length,solo=G.solo,P=solo?[0]:[0,1];
 const w=solo?0:winnerOf();
 const st=P.map(i=>{
  const ds=G.hist.map(h=>h.d[i]);const bi=ds.indexOf(Math.min(...ds)),wi=ds.indexOf(Math.max(...ds));
  const bestAw=Math.min(...G.hist.map(h=>h.aw[i]));const cnt=G.hist.filter(h=>h.aw[i]==bestAw).length;
  return {pts:G.pts[i],wins:G.wins[i],tot:G.tot[i],avg:G.tot[i]/n,best:ds[bi],bestC:G.hist[bi].city,worst:ds[wi],worstC:G.hist[wi].city,aw:bestAw,awc:cnt};
 });
 // Ensamläget: personligt rekord per karta, svårighet och längd
 let rec=null;
 if(solo){
  const key=`${G.map}-${G.level}-${n}`;PREF.best=PREF.best&&typeof PREF.best=="object"?PREF.best:{};
  const prev=+PREF.best[key]||0;rec={prev,isNew:G.pts[0]>prev};
  if(rec.isNew){PREF.best[key]=G.pts[0];savePref()}
 }
 const col=i=>`style="--pc:${COLV[i]};color:${COLV[i]}"`;
 const stat=(label,f)=>`<div class="stat${solo?" one":""}"><div class="sl">${label}</div>${P.map(i=>`<div class="sv" ${col(i)}>${f(st[i],i)}</div>`).join("")}</div>`;
 const max=n*100;
 const share=solo?G.pts[0]/max:0,verdict=share>=.8?"Mästerligt":share>=.6?"Strålande resa":share>=.4?"Bra jobbat":share>=.2?"Snyggt kämpat":"Vilket äventyr";
 const head=solo?`<h2>${verdict}, ${esc(S.names[0])}!</h2>
  <div class="sub">${RESA[G.map]} · ${n} destinationer · ${LVN[G.level]||""}</div>
  <div class="fine rec${rec.isNew?" new":""}">${rec.isNew?(rec.prev?`Nytt personligt rekord! Förra rekordet var ${rec.prev} poäng.`:"Ditt första rekord på den här resan!"):`Ditt rekord på den här resan: ${rec.prev} poäng`}</div>`
  :`<h2>${w<0?"Helt jämnt!":esc(S.names[w])+" vinner!"}</h2>
  <div class="sub">${DTN[G.dt]} · ${RESA[G.map]} · ${n} destinationer · ${LVN[G.level]||""}</div>${G.dt=="classic"&&w>=0&&G.wins[0]==G.wins[1]?`<div class="fine rec">Lika många vunna etapper – poängen avgjorde.</div>`:""}`;
 $("diary").innerHTML=`<div class="dhead">
  <div class="kicker">Resedagboken</div><div class="fine" style="letter-spacing:.2em;text-transform:uppercase;font:600 12px var(--cond);margin-top:6px">Expeditionen är avslutad</div>
  ${medalSVG(w)}
  ${head}
 </div>
 <div class="dscore${solo?" one":""}">${P.map(i=>`<div style="--pc:${COLV[i]}"><div class="n">${esc(S.names[i])}</div><div class="v">${G.dt=="classic"?G.wins[i]:G.pts[i]}</div><div class="l">${solo?`poäng av ${max} möjliga`:G.dt=="classic"?`${G.wins[i]==1?"vunnen etapp":"vunna etapper"} · ${G.pts[i]} poäng`:`poäng · ${G.wins[i]} ${G.wins[i]==1?"vunnen etapp":"vunna etapper"}`}</div></div>`).join("")}</div>
 <div class="dsec"><h3>Resan i siffror</h3>
  ${stat("Totalt avstånd från rätt svar",s=>fmt(s.tot)+" km")}
  ${stat("Genomsnittligt fel",s=>fmt(s.avg)+" km")}
  ${stat("Bästa gissning",s=>`${fmt(s.best)} km<small>${esc(s.bestC)}</small>`)}
  ${stat("Sämsta gissning",s=>`${fmt(s.worst)} km<small>${esc(s.worstC)}</small>`)}
  ${stat("Finaste utmärkelse",s=>`${s.awc}×<small>${AWN[s.aw]}</small>`)}
 </div>
 <div class="dsec"><h3>Resrutten</h3><svg class="routemap" id="routemap" role="img" aria-label="Karta över resans destinationer"></svg></div>
 <div class="dsec"><h3>Etapp för etapp</h3><ul class="legs${solo?" one":""}"><li class="hd"><span></span><span>Destination</span>${P.map(i=>`<span class="k">${esc(S.names[i])}</span>`).join("")}</li>${G.hist.map((h,k)=>`<li><span class="no">${k+1}</span><span class="nm">${esc(h.city)}<small>${solo?AWN[h.aw[0]]:h.w>=0?AWN[h.aw[h.w]]:"Exakt lika nära"}</small></span>${h.d.map((x,i)=>`<span class="k${h.w==i&&!solo?" w"+i:""}">${h.ds[i]} km<small>+${h.p[i]} p</small></span>`).join("")}</li>`).join("")}</ul></div>
 <div class="dact"><button class="cta big" id="again">${solo?"Spela igen":"Revansch!"}</button><div class="row2"><button class="ghost" id="newexp">Ny expedition</button><button class="ghost" id="share"><svg><use href="#i-share"/></svg>Dela resultatet</button></div></div>`;
 drawRoute();
 screen("end");$("end").scrollTop=0;
 if(!RM.matches){sfx.fanfare();if(w>=0&&(!solo||rec.isNew||G.pts[0]>=max*.6))setTimeout(()=>confetti([COLV[w],"#E8B85A","#F4EBD8"],220),300)}
 $("again").onclick=()=>{sfx.ui();start()};
 $("newexp").onclick=()=>{sfx.ui();leaveOnline();G=null;phase="setup";screen("setup")};
 $("share").onclick=()=>shareCard(w,st,rec);
 if(ON){
  $("newexp").textContent="Lämna resan";
  if(ON.host)$("again").onclick=()=>{sfx.ui();ON.cfg=makeCfg();ON.nr.presence({cfg:ON.cfg,g:null,ready:null}).catch(()=>{});startOnline(ON.cfg)};
  else{$("again").disabled=true;$("again").textContent=`${S.names[0]} startar revanschen`}
 }
 $("go").disabled=true;
}
function medalSVG(w){
 const c=w<0?"#E8B85A":COLV[w];let rays="";
 for(let i=0;i<16;i++){const a=i*22.5;rays+=`<path d="M60 8 l3.5 14 h-7z" fill="#E8B85A" opacity="${i%2?.55:.9}" transform="rotate(${a} 60 60)"/>`}
 return `<svg class="medal" viewBox="0 0 120 120" aria-hidden="true">${rays}<circle cx="60" cy="60" r="34" fill="#E8B85A"/><circle cx="60" cy="60" r="28" fill="none" stroke="#102D32" stroke-opacity=".35" stroke-width="1.5"/><g transform="translate(36 36) scale(.75)"><use href="#i-rose" width="64" height="64" style="color:#102D32"/></g><circle cx="60" cy="60" r="34" fill="none" stroke="${c}" stroke-width="3"/></svg>`;
}
function drawRoute(){
 const el=d3.select("#routemap");el.selectAll("*").remove();
 let w,h,p,land=[],nb=[];
 if(G.map=="se"){w=600;h=1000;p=projSE();if(SWE)land=[SWE];if(NB)nb=NB.features;el.style("max-height","min(64dvh,560px)")}
 else if(G.map=="eu"){w=1000;h=900;p=projEU();if(EU)land=EU.features}
 else{w=1000;h=520;p=d3.geoNaturalEarth1().fitExtent([[6,6],[994,514]],{type:"Sphere"});if(WGEO)land=WGEO.lo.features}
 const pa=d3.geoPath(p);
 el.attr("viewBox",`0 0 ${w} ${h}`).attr("preserveAspectRatio","xMidYMid meet");
 if(G.map=="world")el.append("path").attr("d",pa({type:"Sphere"})).attr("fill","#2a5666");
 el.append("path").attr("class","grat").attr("d",pa(d3.geoGraticule().step(G.map=="se"?[5,2]:[15,15])()));
 el.selectAll(".nb").data(nb).join("path").attr("class","nb").attr("d",pa);
 el.selectAll(".land").data(land).join("path").attr("class","land").attr("d",pa);
 const pts=G.hist.map(x=>[x.ll[1],x.ll[0]]);
 el.append("path").attr("d",pa({type:"LineString",coordinates:pts})).attr("fill","none").attr("stroke","#102D32").attr("stroke-width",2.2).attr("stroke-dasharray","6 6").attr("opacity",.8).attr("vector-effect","non-scaling-stroke");
 const r=w/42;
 const gg=el.selectAll(".st").data(G.hist).join("g").attr("transform",x=>{const q=p([x.ll[1],x.ll[0]]);return `translate(${q[0]},${q[1]})`});
 gg.append("circle").attr("r",r).attr("fill",x=>x.w<0?"#E8B85A":COLV[x.w]).attr("stroke","#102D32").attr("stroke-width",r/5);
 gg.append("text").attr("text-anchor","middle").attr("dy",r*.38).attr("font-family","Barlow Condensed, sans-serif").attr("font-weight",700).attr("font-size",r*1.1).attr("fill","#102D32").text((x,k)=>k+1);
}
async function shareCard(w,st,rec){
 sfx.ui();
 try{await document.fonts.ready}catch(e){}
 const c=document.createElement("canvas");c.width=1080;c.height=1350;const x=c.getContext("2d");
 x.fillStyle="#102D32";x.fillRect(0,0,1080,1350);
 x.strokeStyle="rgba(244,235,216,.06)";x.lineWidth=2;
 for(let y=80;y<1350;y+=70){x.beginPath();for(let X=0;X<=1080;X+=20)x.lineTo(X,y+Math.sin(X/120+y/90)*14);x.stroke()}
 x.strokeStyle="rgba(244,235,216,.18)";x.lineWidth=2;x.strokeRect(40,40,1000,1270);
 const star=(cx0,cy0,R)=>{x.save();x.translate(cx0,cy0);for(let k=0;k<4;k++){x.rotate(Math.PI/2);x.fillStyle="#E8B85A";x.beginPath();x.moveTo(0,-R);x.lineTo(R*.2,-R*.2);x.lineTo(0,0);x.lineTo(-R*.2,-R*.2);x.closePath();x.fill();x.fillStyle="#F4EBD8";x.beginPath();x.moveTo(0,-R);x.lineTo(R*.2,-R*.2);x.lineTo(0,0);x.closePath();x.fill()}x.restore();x.strokeStyle="rgba(232,184,90,.6)";x.lineWidth=3;x.beginPath();x.arc(cx0,cy0,R*1.05,0,7);x.stroke()};
 star(540,170,70);
 x.textAlign="center";x.fillStyle="#F4EBD8";x.font="800 96px Fraunces, Georgia, serif";x.fillText("NÄRMAST",540,330);
 x.fillStyle="#E8B85A";x.font="700 64px 'Barlow Condensed', sans-serif";x.letterSpacing="24px";x.fillText("VINNER",552,405);x.letterSpacing="0px";
 x.fillStyle="#a9b9b4";x.font="600 30px 'Barlow Condensed', sans-serif";x.fillText(`RESEDAGBOKEN · ${RESA[G.map].toUpperCase()} · ${G.hist.length} DESTINATIONER`,540,470);
 x.fillStyle="#E8B85A";x.font="800 76px Fraunces, Georgia, serif";
 const title=G.solo?`${S.names[0]}: ${G.pts[0]} poäng`:w<0?"Helt jämnt!":S.names[w]+" vinner!";let fs=76;while(x.measureText(title).width>940&&fs>40){fs-=4;x.font=`800 ${fs}px Fraunces, Georgia, serif`}x.fillText(title,540,600);
 if(G.solo){
  const n=G.hist.length;x.fillStyle=COLV[0];x.font="700 220px 'Barlow Condensed', sans-serif";x.fillText(String(G.pts[0]),540,880);
  x.font="600 44px 'Barlow Condensed', sans-serif";x.fillText(`POÄNG AV ${n*100} MÖJLIGA`,540,950);
  x.fillStyle="#a9b9b4";x.font="500 32px Barlow, sans-serif";x.fillText(`${fmt(st[0].avg)} km i snitt · bästa ${fmt(st[0].best)} km (${st[0].bestC})`.slice(0,60),540,1010);
 }else{
 [0,1].forEach(i=>{const X=i?760:320;x.fillStyle=COLV[i];x.font="700 40px 'Barlow Condensed', sans-serif";x.fillText(S.names[i].toUpperCase(),X,710);x.font="700 170px 'Barlow Condensed', sans-serif";x.fillText(String(G.dt=="classic"?st[i].wins:G.pts[i]),X,870);
  x.font="600 40px 'Barlow Condensed', sans-serif";x.fillText(G.dt=="classic"?`etapper · ${G.pts[i]} poäng`:`poäng · ${st[i].wins} etapper`,X,950);x.fillStyle="#a9b9b4";x.font="500 30px Barlow, sans-serif";x.fillText(`${fmt(st[i].avg)} km i snitt`,X,1000)});
 x.fillStyle="#a9b9b4";x.font="700 100px 'Barlow Condensed', sans-serif";x.fillText("–",540,860);
 }
 x.fillStyle="rgba(244,235,216,.18)";x.fillRect(140,1080,800,2);
 x.fillStyle="#F4EBD8";x.font="500 38px Barlow, sans-serif";x.fillText(G.solo?"En värld. Hur nära kommer du?":"Två spelare. En värld. Vem kommer närmast?",540,1160);
 x.fillStyle="#E8B85A";x.font="600 30px 'Barlow Condensed', sans-serif";x.fillText(location.host+location.pathname.replace(/index\.html$/,""),540,1240);
 c.toBlob(async b=>{
  if(!b)return;
  const file=new File([b],"narmast-vinner.png",{type:"image/png"});
  try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:"Närmast vinner",text:"Min resedagbok från Närmast vinner"});return}}catch(e){if(e&&e.name=="AbortError")return}
  const a=document.createElement("a");a.href=URL.createObjectURL(b);a.download="narmast-vinner.png";document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);
  toast("Resultatkortet är sparat som bild");
 },"image/png");
}

// ---------- Onlinespel (samma protokoll som originalet, egen namnrymd) ----------
function makeCfg(){
 const L=LIST(S.map);
 const ids=pickList(S.level,S.map,false,S.rounds).map(c=>L.indexOf(c));
 return {id:Math.floor(Math.random()*1e9),map:S.map,lv:S.level,dt:S.dt,ids};
}
function validCfg(c){
 if(!c||typeof c!="object"||!["se","eu","world"].includes(c.map)||!Number.isInteger(c.id)||!Array.isArray(c.ids)||!c.ids.length||c.ids.length>15)return null;
 if(c.dt!==undefined&&!["precision","classic"].includes(c.dt))return null;
 if(c.lv!==undefined&&![1,2,3].includes(c.lv))return null;
 const L=LIST(c.map);
 return c.ids.every(i=>Number.isInteger(i)&&i>=0&&i<L.length)?c:null;
}
function oppPeer(){return ON?ON.nr.peers().find(p=>!p.sameTab&&p.presence&&p.presence.code===ON.code&&typeof p.presence.name=="string")||null:null}
const MQTT_URLS=window.MQTT_URLS||["wss://broker.hivemq.com:8884/mqtt","wss://broker.emqx.io:8084/mqtt","wss://test.mosquitto.org:8081"];
const BASE="narmast-vinner/v2/";
function connectOne(url,extra){
 return new Promise((res,rej)=>{
  const cl=mqtt.connect(url,{clientId:"nv2-"+Math.random().toString(36).slice(2,12),clean:true,connectTimeout:7000,reconnectPeriod:3000,keepalive:30,...(extra||{})});
  const to=setTimeout(()=>{cl.end(true);rej("timeout")},8000);
  cl.once("connect",()=>{clearTimeout(to);res(cl)});
  cl.once("error",()=>{clearTimeout(to);cl.end(true);rej("error")});
 });
}
const fresh=d=>d&&typeof d=="object"&&!Array.isArray(d)&&Math.abs(Date.now()-(+d.t||0))<1800000;
// Tar emot ett rumsmeddelande bara om det är ett litet JSON-objekt (skydd mot skräp och för stora meddelanden).
const MAXMSG=4096;
function parseMsg(buf){
 if(!buf||!buf.length||buf.length>MAXMSG)return null;
 try{const d=JSON.parse(buf.toString());return d&&typeof d=="object"&&!Array.isArray(d)?d:null}catch(e){return null}
}
// Serverordning: värden tar första server som svarar. Gästen letar efter värden på varje server i tur och ordning,
// och börjar med den server som står i inbjudningslänken (&s=), så att reservservrar fungerar för båda.
let INV_S=-1;
function peerRoom(host,code,onTry){
 return new Promise(async(res,rej)=>{
  if(!window.mqtt||typeof mqtt.connect!="function"){rej({code:"mqtt-saknas"});return}
  const mine=BASE+code+"/"+(host?"host":"guest"),theirs=BASE+code+"/"+(host?"guest":"host");
  const will={topic:mine,payload:"",retain:true,qos:1};
  let order=MQTT_URLS.map((_,i)=>i);
  if(!host&&INV_S>=0&&INV_S<order.length)order=[INV_S,...order.filter(i=>i!==INV_S)];
  let cl=null,bi=-1,other=null,reached=false;
  const look=(c,topic,ms)=>new Promise(r=>{
   let done=false;
   const fin=d=>{if(done)return;done=true;clearTimeout(to);c.removeListener("message",h);try{c.unsubscribe(topic)}catch(e){}r(d)};
   const h=(tp,buf)=>{if(tp===topic){const d=parseMsg(buf);if(fresh(d))fin(d)}};
   const to=setTimeout(()=>fin(null),ms);
   c.on("message",h);c.subscribe(topic,{qos:1});
  });
  for(const i of order){
   let c;try{c=await connectOne(MQTT_URLS[i],{will})}catch(e){continue}
   reached=true;onTry&&onTry(i);
   const o=await look(c,host?mine:theirs,host?1500:4500);
   if(host){if(o){c.end(true);rej({code:"unavailable-id"});return}cl=c;bi=i;break}
   if(o){cl=c;bi=i;other=o;break}
   c.end(true);
  }
  if(!cl){rej({code:reached?"peer-unavailable":"ingen-server"});return}
  if(!host){const g2=await look(cl,mine,1200);if(g2){cl.end(true);rej({code:"full"});return}}
  let me={},opp=null,hs=[],conn=true,ch=[];
  const fire=()=>setTimeout(()=>hs.forEach(h=>h()),0);
  const pub=()=>{me.t=Date.now();cl.publish(mine,JSON.stringify(me),{retain:true,qos:1})};
  cl.on("message",(tp,buf)=>{
   if(tp!==theirs)return;
   if(!buf.length){opp=null;fire();return}
   const d=parseMsg(buf);if(!d)return;
   opp=fresh(d)?d:null;
   fire();
  });
  cl.subscribe(theirs,{qos:1});
  cl.on("connect",()=>{conn=true;ch.forEach(h=>h(true));cl.subscribe(theirs,{qos:1});pub()});
  cl.on("offline",()=>{conn=false;ch.forEach(h=>h(false))});
  const hb=setInterval(()=>{if(cl.connected)pub()},15000);
  const vis=()=>{if(document.visibilityState=="visible"){if(!cl.connected)try{cl.reconnect()}catch(e){}else{pub();cl.unsubscribe(theirs,()=>cl.subscribe(theirs,{qos:1}))}}};
  const onl=()=>{if(!cl.connected)try{cl.reconnect()}catch(e){}};
  document.addEventListener("visibilitychange",vis);addEventListener("online",onl);
  res({
   presence:async p=>{me={...me};for(const k in p){if(p[k]===null)delete me[k];else me[k]=p[k]}pub();fire()},
   peers:()=>[{sameTab:true,presence:me},...(opp?[{sameTab:false,presence:opp}]:[])],
   onPeers:h=>{hs.push(h);fire();return()=>{hs=hs.filter(x=>x!=h)}},
   connected:()=>cl.connected,
   onConnection:h=>{ch.push(h);return()=>{ch=ch.filter(x=>x!=h)}},
   bi,
   leave:()=>{clearInterval(hb);document.removeEventListener("visibilitychange",vis);removeEventListener("online",onl);try{cl.publish(mine,"",{retain:true,qos:1},()=>cl.end())}catch(e){}}
  });
 });
}

// ---------- Öppna resor och räknare (anonym närvaro, egen anslutning) ----------
// Varje öppen sida publicerar en kort, behållen närvaropost under narmast-vinner/v2/here/<slumpat id>.
// Posten innehåller bara läge (meny/spelar) och, om värden valt det, den öppna resans kod, namn och resmål.
// Brokern raderar posten via "sista viljan" när anslutningen bryts; gamla poster rensas också bort lokalt.
const HERE=BASE+"here/",PZ_TTL=50000;
const PZ={cl:null,uid:Math.random().toString(36).slice(2,12),seen:new Map(),last:"",ok:false};
function pzOpen(o){
 if(!o||typeof o!="object")return null;
 const name=clean(o.name);
 if(!/^\d{4}$/.test(String(o.code))||!name||!["se","eu","world"].includes(o.map)||![1,2,3].includes(o.lv)||!(Number.isInteger(o.n)&&o.n>=1&&o.n<=15))return null;
 const sv=Number.isInteger(o.s)&&o.s>=0&&o.s<MQTT_URLS.length?o.s:0;
 return {code:String(o.code),name,map:o.map,lv:o.lv,n:o.n,s:sv};
}
function pzMine(){
 const st=G&&["handoff","guess","wait","reveal","waitnext"].includes(phase)?"play":"menu";
 let open=null;
 if(ON&&ON.host&&ON.pub&&ON.cfg&&!ON.cfgId&&phase=="lobby"&&!oppPeer())open={code:ON.code,name:ON.name,map:ON.cfg.map,lv:ON.cfg.lv,n:ON.cfg.ids.length,s:Math.max(0,ON.nr.bi|0)};
 return {st,open};
}
function pzPub(force){
 if(!PZ.cl||!PZ.cl.connected)return;
 const m=pzMine(),j=JSON.stringify(m);
 if(!force&&j===PZ.last)return;
 PZ.last=j;
 try{PZ.cl.publish(HERE+PZ.uid,JSON.stringify({...m,t:Date.now()}),{retain:true,qos:0})}catch(e){}
}
function pzSync(){pzPub(false);pzRender()}
function pzRender(){
 const now=Date.now();
 for(const [k,v] of PZ.seen)if(now-v.at>PZ_TTL)PZ.seen.delete(k);
 const show=PZ.ok;
 $("plaza").hidden=$("plaza2").hidden=!show;
 if(!show)return;
 const me=pzMine();
 let n=1,playing=me.st=="play"?1:0;const open=[];
 for(const [k,v] of PZ.seen){n++;if(v.d.st=="play")playing++;const o=pzOpen(v.d.open);if(o&&!(ON&&ON.code===o.code))open.push({...o,t:v.at})}
 const seenCodes=new Set();
 const list=open.sort((x,y)=>y.t-x.t).filter(o=>!seenCodes.has(o.code)&&seenCodes.add(o.code)).slice(0,6);
 const cnt=`<i aria-hidden="true"></i><b>${n}</b> inne${playing?` · ${playing} spelar`:""}`;
 const html=list.length?list.map(o=>`<li><span class="who">${esc(o.name)}<span class="rt">${esc(routeText(o.map,o.lv,o.n))}</span></span><button type="button" class="hop" data-code="${o.code}" data-s="${o.s}" aria-label="Hoppa på ${esc(o.name)}s resa">Hoppa på</button></li>`).join(""):
  `<li class="empty">Inga öppna resor just nu. Starta en onlineresa så syns den här för andra.</li>`;
 for(const [ne,le] of [["pzn","pzl"],["pzn2","pzl2"]]){
  if($(ne).dataset.h!==cnt){$(ne).dataset.h=cnt;$(ne).innerHTML=cnt}
  if($(le).dataset.h!==html){$(le).dataset.h=html;$(le).innerHTML=html}
 }
}
function pzHop(code){
 if(ON||joining)return;
 sfx.ui();
 $("code").value=code;phase="join";screen("join");
 if(clean($("jn").value))goOnline(false,code);
 else{$("joinst").textContent="Skriv ditt namn och tryck på Gå ombord.";setTimeout(()=>$("jn").focus(),60)}
}
for(const id of ["pzl","pzl2"])$(id).addEventListener("click",e=>{const b=e.target.closest("button.hop");if(b){INV_S=+b.dataset.s||0;pzHop(b.dataset.code)}});
async function plazaStart(){
 if(!window.mqtt||typeof mqtt.connect!="function")return;
 const will={topic:HERE+PZ.uid,payload:"",retain:true,qos:0};
 for(const url of MQTT_URLS){try{PZ.cl=await connectOne(url,{will});break}catch(e){}}
 const cl=PZ.cl;if(!cl)return;
 cl.on("message",(tp,buf,pk)=>{
  if(!tp.startsWith(HERE))return;
  const id=tp.slice(HERE.length);
  if(id===PZ.uid||!/^[a-z0-9]{4,16}$/.test(id))return;
  if(!buf.length){PZ.seen.delete(id);pzRender();return}
  const d=parseMsg(buf);
  if(!d||!["menu","play"].includes(d.st))return;
  // Behållna poster måste vara färska; nya meddelanden räknas från när de kom fram (tål felställda klockor).
  if(pk&&pk.retain&&Math.abs(Date.now()-(+d.t||0))>PZ_TTL)return;
  if(PZ.seen.size>2000&&!PZ.seen.has(id))return;
  PZ.seen.set(id,{d:{st:d.st,open:d.open},at:Date.now()});
  clearTimeout(PZ.rt);PZ.rt=setTimeout(pzRender,120);
 });
 const sub=()=>{PZ.seen.clear();cl.subscribe(HERE+"+",{qos:0})};
 cl.on("connect",()=>{PZ.ok=true;sub();pzPub(true);pzRender()});
 cl.on("offline",()=>{PZ.ok=false;pzRender()});
 PZ.ok=true;sub();pzPub(true);pzRender();
 setInterval(()=>{pzPub(true);pzRender()},20000);
 setInterval(pzRender,5000);
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState=="visible"){if(!cl.connected){try{cl.reconnect()}catch(e){}}else pzPub(true)}});
 addEventListener("online",()=>{if(!cl.connected)try{cl.reconnect()}catch(e){}});
 addEventListener("pagehide",()=>{try{cl.publish(HERE+PZ.uid,"",{retain:true,qos:0})}catch(e){}});
}
let joining=false;
async function goOnline(host,code){
 if(joining)return;joining=true;$("startbtn").disabled=$("joinbtn").disabled=true;
 try{await goOnline2(host,code)}finally{joining=false;$("startbtn").disabled=$("joinbtn").disabled=false}
}
const LMSG=["Ombordstigning pågår","Kaptenen kontrollerar kartorna","Kompassen kalibreras","Väntar på medresenär"];
async function goOnline2(host,code){
 const st=host?$("setupst"):$("joinst");
 st.textContent=host?"Bokar en avgång …":"Söker avgången …";
 try{
  await leaveOnline();
  let nr;
  for(let i=0;;i++){
   try{nr=await peerRoom(host,code,i2=>{if(!host&&i2!==(INV_S>=0?INV_S:0))st.textContent="Söker avgången på reservservern …"});break}
   catch(e){if(host&&e.code=="unavailable-id"&&i<4){code=String(1000+Math.floor(Math.random()*9000));continue}throw e}
  }
  const name=clean(host?$("n1").value:$("jn").value)||(host?"Kapten":"Medresenär");
  if(host){PREF.n1=name}else{PREF.jn=name}savePref();
  ON={nr,host,code,me:host?0:1,name,cfg:host?makeCfg():null,cfgId:null,starting:false,pub:host&&!!$("pub").checked};
  document.body.classList.add("online");
  await nr.presence({code,name,cfg:ON.cfg,g:null,ready:null});
  ON.off=nr.onPeers(sync);
  ON.offc=nr.onConnection(c=>{if(!ON)return;if(!c)toast("Anslutningen bröts – försöker igen …");else if(ON.cfgId)toast("Ansluten igen")});
  st.textContent="";
  phase="lobby";
  showLobby();
  sync();
 }catch(e){
  const c=e&&e.code;
  st.textContent=c=="peer-unavailable"?`Hittade ingen resa med koden ${code}. Kontrollera koden och att din vän har skapat resan.`:
   c=="full"?"Den resan har redan två resenärer.":
   c=="ingen-server"?"Kunde inte nå onlineservern. Kontrollera internetanslutningen och försök igen.":
   c=="mqtt-saknas"?"Onlinefunktionen kunde inte laddas. Ladda om sidan och försök igen.":
   "Det gick inte att ansluta"+(c?` (${c})`:"")+". Försök igen.";
  ON=null;document.body.classList.remove("online");
 }
}
function flap(el,txt){if(el.dataset.t===txt)return;el.dataset.t=txt;el.innerHTML=[...txt].map((ch,i)=>`<span class="f" style="animation-delay:${i*90}ms">${esc(ch)}</span>`).join("")}
function routeText(map,lv,n){return `${MAPNAME[map]} · ${TRIP[n]||n} · ${LVN[lv]||""}`}
function showLobby(){
 const o=oppPeer(),op=o&&o.presence;
 flap($("lcode"),ON.code);
 const cfg=ON.host?ON.cfg:validCfg(op&&op.cfg);
 $("lroute").textContent=cfg?routeText(cfg.map,cfg.lv||2,cfg.ids.length)+" · "+DTN[cfg.dt=="classic"?"classic":"precision"]:"–";
 const hostName=ON.host?ON.name:(op?clean(op.name):"–"),guestName=ON.host?(op?clean(op.name):"–"):ON.name;
 $("lhost").textContent=hostName;$("lguest").textContent=guestName;
 const ready=!!op;
 $("lguests").textContent=ready?"Ombord":"Väntar";$("lguests").className="bs "+(ready?"on":"wait");
 $("lhosts").textContent=ON.host||op?"Ombord":"Ansluter";$("lhosts").className="bs "+(ON.host||op?"on":"wait");
 $("lmsg").textContent=ready?"Klart för avgång":ON.host?LMSG[Math.floor(Date.now()/4000)%LMSG.length]:"Söker kaptenen";
 const link=location.origin+location.pathname+"?kod="+ON.code+(ON.nr.bi>0?"&s="+ON.nr.bi:"");
 $("llink").value=link;
 $("linvite").hidden=!ON.host;
 $("lshare").hidden=!navigator.share;
 screen("lobby");
}
$("lcopy").onclick=async()=>{const v=$("llink").value;try{await navigator.clipboard.writeText(v);toast("Länken är kopierad")}catch(e){$("llink").select();document.execCommand&&document.execCommand("copy");toast("Länken är markerad – kopiera den")}};
$("lshare").onclick=async()=>{try{await navigator.share({title:"Närmast vinner",text:`Häng med på en resa! Koden är ${ON.code}.`,url:$("llink").value})}catch(e){}};
$("lcancel").onclick=()=>{const h=ON&&ON.host;leaveOnline();phase=h?"setup":"join";screen(h?"setup":"join")};
async function leaveOnline(){
 if(!ON)return;const o=ON;ON=null;document.body.classList.remove("online");
 try{o.off&&o.off();o.offc&&o.offc();o.nr.leave()}catch(e){}
 for(const i of [0,1])$("ost"+i).textContent="";
 pzSync();
}
function startOnline(cfg){
 ON.cfgId=cfg.id;
 const o=oppPeer(),opp=o?clean(o.presence.name)||"Medresenär":"Medresenär";
 S.names=ON.host?[ON.name,opp]:[opp,ON.name];
 S.map=cfg.map;S.level=cfg.lv||S.level;
 if(cfg.map!=MODE)setMap(cfg.map);
 const L=LIST(cfg.map);if(cfg.map=="world")prepWorld().catch(()=>{});
 G=newGame(cfg.ids.map(i=>L[i]),cfg.map,cfg.lv||2,false,cfg.dt);
 ON.nr.presence({g:null,ready:null,im:null}).catch(()=>{});
 screen(null);
 toast(ON.host?`${opp} har gått ombord`:`Välkommen ombord, ${ON.name}`);
 newRound();
}
function renderOpp(){
 if(!ON||!G)return;
 const opi=1-ON.me,o=oppPeer(),el=$("ost"+opi);$("ost"+ON.me).textContent=phase=="wait"?"Har låst":"";$("ost"+ON.me).className="ost"+(phase=="wait"?" ok":"");
 if(!o){el.textContent="Frånkopplad";el.className="ost";return}
 const gg=o.presence.g;
 const locked=gg&&gg.id===ON.cfgId&&gg.r===G.round;
 el.textContent=phase=="reveal"||phase=="waitnext"?"":locked?"Har låst":"Funderar …";
 el.className="ost"+(locked?" ok":"");
}
function sync(){
 pzSync();
 if(!ON)return;
 const o=oppPeer();
 if(phase=="lobby")showLobby();
 if(!o){
  if(ON.cfgId&&phase!="end"){renderOpp();if(phase=="wait")$("hint").textContent="Din vän har tappat anslutningen. Väntar på att hen kommer tillbaka …"}
  return;
 }
 const op=o.presence;
 const cfg=ON.host?ON.cfg:validCfg(op.cfg);
 if(!cfg)return;
 if(cfg.id!==ON.cfgId){
  if(ON.host&&ON.cfgId&&phase!="end")return;
  if(phase=="lobby"){
   if(ON.starting)return;ON.starting=true;sfx.score();
   const go=async()=>{if(!ON||phase!="lobby")return;if(cfg.map=="world"){try{await prepWorld()}catch(e){}}if(ON&&phase=="lobby"){ON.starting=false;startOnline(cfg)}};
   setTimeout(go,RM.matches?0:1400);return;
  }
  startOnline(cfg);return;
 }
 const opi=1-ON.me;
 if(op.name&&clean(op.name)!==S.names[opi]){S.names[opi]=clean(op.name);renderHeader()}
 renderOpp();
 const im=op.im;
 if(G&&G.q&&G.q.mode==null&&im&&im.id===ON.cfgId&&im.r===G.round){
  G.q.opp=!!im.ok;
  if(!im.ok)setQ("name","opp");else if(G.q.mine===true)setQ("photo");
 }
 const gg=op.g;
 if(phase=="wait"&&gg&&gg.id===ON.cfgId&&gg.r===G.round&&isFinite(gg.la)&&isFinite(gg.lo)&&Math.abs(gg.la)<=90&&Math.abs(gg.lo)<=180){
  G.guess[opi]={i:opi,ll:[gg.la,gg.lo]};
  reveal();return;
 }
 if(phase=="wait")$("hint").textContent=`${S.names[opi]} funderar fortfarande. Resultatet visas när båda har låst.`;
 const rd=op.ready;
 if(phase=="waitnext"&&rd&&rd.id===ON.cfgId&&rd.r>=G.round)next();
}
function onlineGo(){
 const opi=1-ON.me;
 if(phase=="guess"&&pin){
  G.guess[ON.me]={...pin,ll:[+pin.ll[0].toFixed(5),+pin.ll[1].toFixed(5)]};phase="wait";sfx.lock();buzz(18);
  ON.nr.presence({g:{id:ON.cfgId,r:G.round,la:+pin.ll[0].toFixed(5),lo:+pin.ll[1].toFixed(5)}}).catch(()=>{});
  $("go").disabled=true;goLabel("lock",`Väntar på ${S.names[opi]} …`);
  $("turntxt").textContent="Din gissning är låst";
  $("hint").textContent=`Väntar på att ${S.names[opi]} låser sin gissning.`;
  hintMap("");renderOpp();
  sync();
 }else if(phase=="reveal"&&revealDone){
  phase="waitnext";sfx.ui();
  ON.nr.presence({ready:{id:ON.cfgId,r:G.round}}).catch(()=>{});
  $("go").disabled=true;goLabel(null,`Väntar på ${S.names[opi]} …`);
  sync();
 }
}

// ---------- Skärmar och inställningar ----------
function screen(id){
 for(const s of document.querySelectorAll(".screen"))s.classList.toggle("on",s.id===id);
 document.body.classList.toggle("on-home",id=="home");
 pzSync();
 if(id==null)requestAnimationFrame(()=>{measure();setVars();drawOverlay()});
}
function toast(t){const el=$("toast");el.textContent=t;el.classList.add("on");clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove("on"),2600)}
for(const b of document.querySelectorAll("[data-go]"))b.onclick=()=>{sfx.ui();phase=b.dataset.go;screen(b.dataset.go)};
const playBtn=v=>$("segP").querySelector(`[data-v="${v}"]`);
$("bStart").onclick=()=>{if(S.play=="solo")playBtn("local").click();else sfx.ui();phase="setup";screen("setup")};
$("bSolo").onclick=()=>{if(S.play!="solo")playBtn("solo").click();else sfx.ui();phase="setup";screen("setup");setTimeout(()=>$("n1").focus({preventScroll:true}),60)};
$("bJoin").onclick=()=>{sfx.ui();phase="join";screen("join");setTimeout(()=>$("code").focus(),60)};
function radio(id,key,after){
 const el=$(id);
 const set=v=>{for(const x of el.children)if(x.dataset.v!==undefined)x.setAttribute("aria-checked",String(x.dataset.v==String(v)))};
 set(S[key]);
 el.addEventListener("click",e=>{const b=e.target.closest("button[data-v]");if(!b)return;S[key]=isNaN(+b.dataset.v)?b.dataset.v:+b.dataset.v;set(S[key]);PREF[key]=S[key];savePref();sfx.ui();after&&after()});
 el.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight"].includes(e.key))return;const bs=[...el.querySelectorAll("button[data-v]")];let i=bs.findIndex(b=>b.getAttribute("aria-checked")=="true");i=(i+(e.key=="ArrowRight"?1:-1)+bs.length)%bs.length;bs[i].click();bs[i].focus();e.preventDefault()});
}
function modeUI(){
 const on=S.play=="online",one=on||S.play=="solo";
 $("n2w").hidden=one;$("names").classList.toggle("one",one);$("pubw").hidden=!on;$("duelw").hidden=S.play=="solo";
 $("n1").previousElementSibling.textContent=one?"Ditt namn":"Spelare 1";
 $("setupst").textContent="";
 poolUI();
}
// Talar om i förväg när vald svårighetsgrad har för få resmål för resans längd.
function poolUI(){
 const el=$("poolst"),solo=S.play=="solo";
 if(S.map=="world"&&!Object.keys(WIMG).length){el.hidden=true;return}
 const {base,extra,total}=poolInfo(S.level,S.map,solo,S.rounds),lv=LVN[S.level]||"";
 let t="";
 if(!total)t="Det finns inga resmål för det här valet. Välj en annan svårighetsgrad.";
 else if(total<S.rounds)t=`Det finns bara ${total} resmål för det här valet, så resan blir ${total} etapper.`;
 else if(extra.length)t=`${lv} har ${base.length} resmål ${solo?"i ensamläget ":""}för ${MAPNAME[S.map]}. Resan fylls på med ${extra.length} från ${S.level==1?"Upptäckaren":"Turisten"} så att den blir ${S.rounds} etapper.`;
 el.textContent=t;el.hidden=!t;
}
function mapUI(){$("worldhint").hidden=S.map!="world";if(S.map=="eu")loadEU();if(S.map=="world"){prepWorld().then(poolUI,()=>{})}poolUI()}
radio("segP","play",modeUI);radio("segM","map",mapUI);radio("segR","rounds",poolUI);radio("segL","level",poolUI);radio("segD","dt");
// Onlineresor är privata som standard: de syns bara i listan om värden själv kryssar i det.
$("pub").checked=PREF.pub===true;$("pub").onchange=()=>{PREF.pub=$("pub").checked;savePref()};
$("n1").value=S.names[0];$("n2").value=S.names[1];$("jn").value=PREF.jn||"";
modeUI();mapUI();
$("setupform").onsubmit=async e=>{
 e.preventDefault();
 const st=$("setupst"),b=$("startbtn");
 if(S.map=="world"){
  b.disabled=true;b.textContent="Hämtar foton …";st.textContent="";
  try{await prepWorld()}catch(err){b.disabled=false;b.textContent="Nu åker vi!";st.textContent="Fotona kunde inte hämtas från Wikipedia. Kontrollera internetanslutningen och försök igen.";return}
  b.disabled=false;b.textContent="Nu åker vi!";
 }
 sfx.ui();
 if(S.play=="online"){goOnline(true,String(1000+Math.floor(Math.random()*9000)));return}
 S.names=[clean($("n1").value)||(S.play=="solo"?"Du":"Spelare 1"),clean($("n2").value)||"Spelare 2"];
 if(S.names[0]==S.names[1])S.names[1]+=" 2";
 PREF.n1=S.names[0];if(S.play!="solo")PREF.n2=S.names[1];savePref();
 start();
};
$("code").addEventListener("input",e=>{e.target.value=e.target.value.replace(/\D/g,"").slice(0,4)});
$("joinform").onsubmit=e=>{
 e.preventDefault();
 const c=$("code").value.replace(/\D/g,"");
 if(c.length!=4){$("joinst").textContent="Koden har fyra siffror.";$("code").focus();return}
 if(!clean($("jn").value)){$("joinst").textContent="Skriv ditt namn så att din vän ser vem som går ombord.";$("jn").focus();return}
 sfx.ui();goOnline(false,c);
};
$("snd").onclick=()=>setSound(!SND.on);
$("mSound").onclick=()=>setSound(!SND.on);
$("menu").onclick=()=>{sfx.ui();screen("menuscr")};
$("mResume").onclick=()=>{sfx.ui();screen(phase=="handoff"?"handoff":phase=="end"?"end":phase=="lobby"?"lobby":null)};
$("mQuit").onclick=()=>{sfx.ui();FX++;closeLeg();leaveOnline();G=null;phase="home";OV={pins:[],tgt:null,prog:0,showTgt:false};drawOverlay();closeSheet();document.body.classList.remove("revealed");screen("home")};
document.addEventListener("keydown",e=>{
 if(e.key=="Escape"){$("lightbox").classList.remove("on");return}
 if(e.key=="Enter"&&!$("go").disabled&&(phase=="guess"||phase=="reveal")&&!document.querySelector(".screen.on")&&document.activeElement.tagName!="INPUT"&&document.activeElement.tagName!="BUTTON"){e.preventDefault();$("go").click()}
});
setSound(SND.on);

// Startsidans koordinater växlar mellan spelets destinationer
(function coords(){
 const all=[...CITIES,...EUC,...WORLD];let i=0;
 const tickc=()=>{if(!document.body.classList.contains("on-home"))return;const c=all[Math.floor(Math.random()*all.length)];const el=$("coords");el.style.opacity=0;setTimeout(()=>{el.textContent=`${dms(c[1],"N","S")} · ${dms(c[2],"E","W")}`;el.style.opacity=1},500)};
 setInterval(tickc,3800);
})();

// Startläge: inbjudningslänk med ?kod=1234 öppnar Anslut direkt
setMap(S.map=="world"?"se":S.map=="eu"?"eu":"se");
const QS=new URLSearchParams(location.search),kod=QS.get("kod");
{const sv=+QS.get("s");if(Number.isInteger(sv)&&sv>=0&&sv<MQTT_URLS.length)INV_S=sv}
if(kod&&/^\d{4}$/.test(kod)){$("code").value=kod;phase="join";screen("join");setTimeout(()=>$("jn").focus(),80)}
else screen("home");
G=null;

plazaStart();

// Sverigekartan laddas direkt i bakgrunden
(async()=>{
 try{
  const j=await fetchRetry(DATA+"sverige.json",4,n=>hintMap(`Sverigekartan laddas långsamt … nytt försök ${n}`));
  SWE=j.swe;NB=j.nb;LAKES=j.lakes;BORD=j.bord;
  if(MODE=="se"){const tr=d3.zoomTransform(svg.node());setMap("se");svg.call(zoom.transform,tr)}
  setTurn();
 }catch(e){hintMap("Sverigekartan kunde inte laddas. Kontrollera nätet och ladda om sidan.")}
})();
})();
