/* Sea Merchant 3D — scene layer (Three.js). Mirrors the 2D game state; no game logic here. */
(function(){
'use strict';
const T=THREE;
const sc=document.querySelector('.sc');
if(!sc||!T){return}
/* ---------- hide the old 2D scene layers, keep them in DOM (the game still animates them) ---------- */
const st=document.createElement('style');
st.textContent='#svgA,#svgB,#svgC,#svgD,#svgE,#svgG,#svg,#cv{visibility:hidden!important}#c3d{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}';
document.head.appendChild(st);
const cv=document.createElement('canvas');cv.id='c3d';
sc.insertBefore(cv,sc.firstChild);
let R3;
try{R3=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:false,powerPreference:'high-performance'})}catch(e){document.head.removeChild(st);cv.remove();console.warn('3D unavailable',e);return}

R3.toneMapping=T.ACESFilmicToneMapping;R3.toneMappingExposure=1.05;
const scene=new T.Scene();
const cam=new T.PerspectiveCamera(36,2.5,.1,400);
/* ---------- helpers ---------- */
const col=h=>new T.Color(h);
function rng(seed){let s=seed*9301+49297;return()=>{s=(s*9301+49297)%233280;return s/233280}}
const mats={};
function M(c,o){const k=c+JSON.stringify(o||{});return mats[k]||(mats[k]=new T.MeshStandardMaterial(Object.assign({color:col(c),roughness:.85,metalness:0},o||{})))}
function mesh(g,m,x=0,y=0,z=0){const o=new T.Mesh(g,m);o.position.set(x,y,z);return o}
const box=(w,h,d,c,x,y,z)=>mesh(new T.BoxGeometry(w,h,d),M(c),x,y,z);
const cyl=(rt,rb,h,c,x,y,z,seg=10)=>mesh(new T.CylinderGeometry(rt,rb,h,seg),M(c),x,y,z);
const cone=(r,h,c,x,y,z,seg=10)=>mesh(new T.ConeGeometry(r,h,seg),M(c),x,y,z);
const sph=(r,c,x,y,z,sx=1,sy=1,sz=1,hemi)=>{const o=mesh(hemi?new T.SphereGeometry(r,16,10,0,Math.PI*2,0,Math.PI/2):new T.SphereGeometry(r,14,10),M(c),x,y,z);o.scale.set(sx,sy,sz);return o};

/* ---------- sky ---------- */
const skyG=new T.SphereGeometry(300,24,16);
const skyM=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,
 uniforms:{top:{value:col('#2f8fe0')},bot:{value:col('#cdeefc')},sunDir:{value:new T.Vector3(0,.3,-1)},sunCol:{value:col('#fff3b0')},dark:{value:0}},
 vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec3 vP;uniform vec3 top,bot,sunCol,sunDir;uniform float dark;void main(){float h=clamp(vP.y*1.6+.08,0.,1.);vec3 c=mix(bot,top,pow(h,.7));float s=max(dot(normalize(vP),normalize(sunDir)),0.);c+=sunCol*(pow(s,900.)*2.2+pow(s,28.)*.45+pow(s,6.)*.12);c=mix(c,c*.35,dark);gl_FragColor=vec4(c,1.);}'});
const sky=new T.Mesh(skyG,skyM);scene.add(sky);
const hemi=new T.HemisphereLight('#bfe3ff','#1a6f8f',.9);scene.add(hemi);
const sun=new T.DirectionalLight('#fff3b0',2.2);sun.position.set(10,12,-8);scene.add(sun);
scene.fog=new T.Fog('#cdeefc',40,150);

/* ---------- water ---------- */
const WN=88,WS=170;
const wg=new T.PlaneGeometry(WS,WS,WN,WN);wg.rotateX(-Math.PI/2);
const wpos=wg.attributes.position;const wcol=new Float32Array(wpos.count*3);wg.setAttribute('color',new T.BufferAttribute(wcol,3));
const wmat=new T.MeshPhongMaterial({vertexColors:true,shininess:200,specular:col('#5a5f66'),flatShading:false});
const water=new T.Mesh(wg,wmat);water.position.set(0,0,-30);scene.add(water);
const wbase=new Float32Array(wpos.count*2);for(let i=0;i<wpos.count;i++){wbase[i*2]=wpos.getX(i);wbase[i*2+1]=wpos.getZ(i)}
let seaA=col('#1aa0c8'),seaB=col('#0a4f78'),waveAmp=.12,waveSpd=1,wt=0,wphase=0;
function waveH(x,z,t,a){return a*(Math.sin(x*.55+t*1.3)*.55+Math.sin(z*.8-t*1.05+x*.2)*.35+Math.sin((x+z)*1.3+t*2.1)*.12)}
const tmpc=new T.Color();
function stepWater(dt){
 const spd=waveSpd;wphase+=dt*spd;const t=wphase;
 for(let i=0;i<wpos.count;i++){
  const x=wbase[i*2],z=wbase[i*2+1]+(-30);
  const h=waveH(x,z,t,waveAmp);wpos.setY(i,h);
  const d=Math.min(1,Math.max(0,(-(z)-4)/70));
  tmpc.copy(seaA).lerp(seaB,Math.min(1,d*.8+(.5-h/(waveAmp*2.2))*.18));
  const k=Math.max(0,h/(waveAmp*1.4));
  wcol[i*3]=tmpc.r+k*.07;wcol[i*3+1]=tmpc.g+k*.08;wcol[i*3+2]=tmpc.b+k*.08}
 wpos.needsUpdate=true;wg.attributes.color.needsUpdate=true;wg.computeVertexNormals()}

/* ---------- ship ---------- */
const DIM=[{L:4.2,B:1.25,H:.95,m:1},{L:5.0,B:1.45,H:1.05,m:2},{L:6.2,B:1.75,H:1.25,m:3},{L:7.0,B:1.95,H:1.35,m:3}];
const cloth=[];const flags=[];
function loft(L,B,D,hullC,trimC,lv){
 const NS=13,NP=9,g=new T.BufferGeometry(),pos=[],idx=[],cols=[],cH=col(hullC),cD=col(hullC).multiplyScalar(.5),cT=col(trimC);
 const sec=[];
 for(let i=0;i<NS;i++){
  const t=i/(NS-1),x=(t-.5)*L;
  // plan-view half beam: round stern, pointed bow
  let hb=B*.5*(t<.12?Math.sqrt(t/.12)*.85+.15*(t/.12):t>.7?Math.pow(Math.max(0,1-(t-.7)/.3),.8):1);
  hb=Math.max(.04,hb);
  const sheer=D*(1+.35*Math.pow(1-t,3)*(lv>=2?1.2:.7)+.28*Math.pow(t,3)); // stern high, bow up
  const keel=-D*1.05*(1-.45*Math.pow(t>.8?(t-.8)/.2:0,1.4))*(t<.1?.55+.45*t/.1:1);
  const pts=[];
  for(let j=0;j<NP;j++){const u=j/(NP-1)*2-1; // -1 port rail .. 1 starboard rail
   const a=Math.abs(u),sgn=Math.sign(u)||1;
   const y=keel+(sheer-keel)*Math.pow(a,.6)*1.0;
   const w=hb*Math.pow(a,.9)*(0.82+.18*a);
   pts.push([x,y,w*sgn])}
  sec.push(pts)}
 const vmap=[];
 sec.forEach((pts,i)=>pts.forEach((p,j)=>{pos.push(p[0],p[1],p[2]);const yy=(p[1]-(-D*1.05))/(D*2.3);const c=yy>.86?cT:cH.clone().lerp(cD,Math.max(0,.75-yy)*.9);cols.push(c.r,c.g,c.b)}));
 for(let i=0;i<NS-1;i++)for(let j=0;j<NP-1;j++){const a=i*NP+j,b=a+1,c=a+NP,d=c+1;idx.push(a,c,b,b,c,d)}
 // transom
 const last=(NS-1)*NP;for(let j=0;j<NP-1;j++){idx.push(last+j,last+j+1,last+j+1)}
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.setIndex(idx);g.computeVertexNormals();
 // deck strip
 const dp=[],di=[];sec.forEach((pts,i)=>{const p0=pts[0],p1=pts[NP-1];dp.push(p0[0],p0[1]*.97,p0[2]*.96,p1[0],p1[1]*.97,p1[2]*.96)});
 for(let i=0;i<NS-1;i++){const a=i*2,b=a+1,c=a+2,d=a+3;di.push(a,c,b,b,c,d)}
 const dg=new T.BufferGeometry();dg.setAttribute('position',new T.Float32BufferAttribute(dp,3));dg.setIndex(di);dg.computeVertexNormals();
 return{hull:g,deck:dg,sec,sheerAt:t=>{const x=(t-.5)*L;return D*(1+.35*Math.pow(1-t,3)*(lv>=2?1.2:.7)+.28*Math.pow(t,3))}}}
function clothGeo(w,h,bulge,seg=10){const g=new T.PlaneGeometry(w,h,seg,seg);const p=g.attributes.position;g.userData={bulge,w,h};g.userData.base=p.array.slice();return g}
function sail(w,h,c,bulge,flip){const g=clothGeo(w,h,bulge);const m=new T.MeshStandardMaterial({color:col(c),emissive:col(c).multiplyScalar(.32),roughness:.9,side:T.DoubleSide});const o=new T.Mesh(g,m);o.userData.sail=1;o.userData.ph=Math.random()*6;cloth.push(o);return o}
function flag(w,h,c){const g=new T.PlaneGeometry(w,h,8,3);const m=new T.MeshStandardMaterial({color:col(c),side:T.DoubleSide,roughness:.8});const o=new T.Mesh(g,m);o.userData.flag=1;o.userData.base=g.attributes.position.array.slice();flags.push(o);return o}
function person(c,x,y,z,s=1){const g=new T.Group();g.add(cyl(.07*s,.08*s,.26*s,c,0,.14*s,0,6));g.add(sph(.06*s,'#e8b98a',0,.33*s,0));g.add(cyl(.075*s,.075*s,.02*s,'#2d2418',0,.37*s,0,8));g.position.set(x,y,z);return g}
function buildShip(lv,P,opts){
 opts=opts||{};P=Object.assign({hull:'#6b4426',hull2:'#3c2412',trim:'#c9a24a',sail:'#e9dfc6',sail2:'#a89a78',flag:'#a8322a',mast:'#4a3220',coat:'#8a3a2e',skull:false,crew:true},P||{});
 lv=Math.max(0,Math.min(3,lv|0));const d=DIM[lv],grp=new T.Group(),inner=new T.Group();grp.add(inner);
 const lf=loft(d.L,d.B,d.H,P.hull,P.trim,lv);
 const hull=new T.Mesh(lf.hull,new T.MeshStandardMaterial({vertexColors:true,roughness:.75,emissive:col(P.hull).multiplyScalar(.12),side:T.DoubleSide}));inner.add(hull);
 const deck=new T.Mesh(lf.deck,new T.MeshStandardMaterial({color:col('#a07a4a'),roughness:.9,side:T.DoubleSide}));inner.add(deck);
 const deckY=d.H*.62; // approx deck height inside hull
 // castles
 const castle=lv>=2;
 if(castle){inner.add(box(d.L*.26,d.H*.62,d.B*.82,P.hull,-d.L*.34,d.H*.95,0));inner.add(box(d.L*.27,.08,d.B*.86,P.trim,-d.L*.34,d.H*1.27,0));
  inner.add(box(d.L*.16,d.H*.4,d.B*.6,P.hull,d.L*.36,d.H*.85,0))}
 else inner.add(box(d.L*.2,d.H*.42,d.B*.7,P.hull,-d.L*.36,d.H*.82,0));
 // gun ports
 if(lv>=1){const n=lv+2;for(let i=0;i<n;i++){const x=-d.L*.2+i*(d.L*.55/n);[-1,1].forEach(s=>inner.add(box(.17,.13,.04,'#140c07',x,d.H*.55,s*(d.B*.43))))}}
 // trim rail stripe
 // masts
 const nm=d.m,mastX=nm==1?[.04]:nm==2?[.1,-.18]:[.22,-.05,-.3],mastH=[d.L*.82,d.L*.85,d.L*.9,d.L*.95][lv];
 const sailTop=[];
 mastX.forEach((fx,mi)=>{
  const mh=mastH*(mi==0&&nm>1?1:.88)*(nm==3&&mi==2?.72:1),mx=fx*d.L;
  const mast=cyl(.045+lv*.008,.06+lv*.01,mh,P.mast,mx,d.H*.7+mh/2,0,8);inner.add(mast);
  const rows=nm==3&&mi<2?3:2, last=nm==3&&mi==2; // mizzen has lateen
  let y0=d.H*.95;const avail=mh*.86;
  if(last){const s=sail(d.L*.3,mh*.45,P.sail,.07);s.rotation.y=Math.PI/2;s.position.set(mx,d.H*.9+mh*.45,0);s.rotation.y=0;s.rotation.x=0;inner.add(s)}
  else for(let r=0;r<rows;r++){
   const w=d.B*1.5*(r==0?1.05:r==1?.9:.65),h=avail/rows*.82;const yy=y0+r*avail/rows;
   const yard=cyl(.03,.03,w*1.08,P.mast,mx,yy+h*.5+.02,0,6);yard.rotation.x=Math.PI/2;yard.rotation.y=.5;inner.add(yard);
   const s=sail(w,h,P.sail,.16);s.rotation.y=Math.PI/2-.5;s.position.set(mx+.05,yy,0);s.userData.mx=mx;inner.add(s)}
  sailTop.push(d.H*.7+mh);
  if(mi==0||nm==1){const nest=cyl(.17,.12,.12,P.mast,mx,d.H*.7+mh*.78,0,10);inner.add(nest);if(P.crew)inner.add(person(P.coat,mx,d.H*.7+mh*.78+.05,0,.9))}
  const fl=flag(.55,.28,P.flag);fl.position.set(mx-.28,d.H*.7+mh+.12,0);fl.rotation.y=Math.PI/2;fl.rotation.y=0;fl.userData.ox=mx;inner.add(fl);fl.position.set(mx-.28,d.H*.7+mh+.12,0)});
 // bowsprit + jib
 const bs=cyl(.03,.045,d.L*.28,P.mast,d.L*.52,d.H*1.0,0,6);bs.rotation.z=-1.1;inner.add(bs);
 const jib=sail(d.L*.2,d.L*.22,P.sail2,.08);jib.rotation.y=Math.PI/2;jib.position.set(d.L*.45,d.H*1.15,0);inner.add(jib);
 // crew + helm
 if(P.crew){inner.add(person(P.coat,-d.L*.3,d.H*(castle?1.3:1.05),0,1.05));[.1,.25,-.05].slice(0,2+lv).forEach((o,i)=>inner.add(person(i%2?'#e9dfc6':'#2f5a8a',d.L*o,d.H*.68,(i%2?.3:-.32)*d.B,.95)))}
 if(P.skull){const sk=box(.5,.5,.02,'#ddd',0,0,0);}
 // lanterns
 const lan=sph(.07,'#ffd36a',-d.L*.46,d.H*(castle?1.35:1.1),d.B*.3);lan.material=new T.MeshBasicMaterial({color:col('#ffd36a')});inner.add(lan);
 // cargo crates
 const crates=new T.Group();crates.name='crates';inner.add(crates);
 inner.position.y=d.H*.3;
 grp.userData={d,lv,inner,crates};
 return grp}
function setCrates(g,n){const c=g.userData.crates,d=g.userData.d;if(c.userData.n===n)return;c.userData.n=n;while(c.children.length)c.remove(c.children[0]);
 for(let i=0;i<n;i++){const row=i%3,lay=Math.floor(i/3);const x=-d.L*.1+row*d.L*.1,z=(lay%2?.26:-.26)*d.B*.7,y=d.H*.74+Math.floor(lay/2)*.18;
  c.add(box(.24,.2,.24,['#8a5a2b','#a8782f','#6b4426'][i%3],x,y,z+((i*7)%3-1)*.05))}}

/* ---------- ports ---------- */
const PCFG=[ // [ground,houseWall,roof,landmarks,hill]
 ['#e0b46a','#ecd9ae','#c89a45',['pyramids','lighthouse'],0],
 ['#c9b99a','#efe3c8','#b8683a',['golddome','houses'],1],
 ['#4b7a5a','#e9e1d3','#b8683a',['domes','minarets'],1],
 ['#8a9a6a','#ffffff','#c4553a',['palms','houses'],0],
 ['#b7a98a','#f6efdd','#c9b99a',['temple'],1],
 ['#7da35a','#e6c9a0','#c4553a',['volcano','houses'],1],
 ['#d6b87a','#e5c88a','#c4553a',['fort','dome'],0],
 ['#e8d3a2','#ecd2a4','#b8683a',['spires','houses'],1],
 ['#b9ad88','#efe3c0','#c4553a',['hilltop','houses'],1],
 ['#d9cba0','#ffffff','#2e6fc0',['domes','houses'],0],
 ['#9fb27a','#fbfbf4','#999999',['terrace'],1],
 ['#c9b98a','#d9c391','#b8683a',['fort','mount'],1],
 ['#7d8f6a','#e8e0d0','#b8683a',['cedars','lighthouse','houses'],1],
 ['#7a8a6a','#e6d5b5','#b34a3a',['domes','minarets'],1],
 ['#c6a982','#e8c9a5','#c4553a',['canal','campanile'],0],
 ['#e0c58a','#d9a85a','#d9a85a',['fort','palms'],0],
 ['#9fb27a','#e8c9a5','#c4553a',['lighthouse','houses','mount'],1],
 ['#b9a77a','#ecd9ae','#c4553a',['spires','mount','houses'],1],
 ['#a3b87a','#f6f0e6','#c4553a',['towers','houses'],0],
 ['#cdb98a','#e5d3a8','#b8683a',['fort','colossus'],0],
 ['#c9b99a','#e8dcc0','#c4553a',['palace','houses'],1],
 ['#e0c58a','#d9b878','#c8a05a',['fort','palms'],0],
 ['#9ab070','#ecdcc0','#b8683a',['houses','spires'],1],
 ['#9fae7a','#e6d5b5','#b34a3a',['towers','houses'],0],
 ['#a9b283','#efe0c0','#b8683a',['stairs','dome'],1],
 ['#7a8a6a','#e0d6c0','#6b7d92',['fort','houses'],1],
 ['#8fa36a','#e8d8b8','#b8683a',['houses','mount'],1],
 ['#7a8f62','#d8c8a8','#8a5a3a',['monastery','mount'],1],
 ['#7da35a','#f2ead8','#c4553a',['palms','tower','houses'],1]];
const PB={};
function buildPort(i){
 const cfg=PCFG[i%PCFG.length],r=rng(i*13+7),g=new T.Group();
 const [gc,wall,roof,lm,hill]=cfg;
 // coast ground: long low land with cove
 const land=new T.Mesh(new T.BoxGeometry(150,3,26),M(gc,{roughness:1}));land.position.set(0,-1.1,-39);g.add(land);
 const shore=new T.Mesh(new T.BoxGeometry(150,.6,8),M('#d9c79a',{roughness:1}));shore.position.set(0,-.05,-27.5);g.add(shore);
 // quay
 g.add(box(46,.5,2.2,'#8a7a62',0,.15,-26.2));
 for(let k=-9;k<=9;k++)g.add(cyl(.12,.14,.8,'#4a3220',k*2.4,.25,-25.0,6));
 if(hill){for(let k=0;k<3;k++){const h=sph(10+r()*8,gc,-30+k*22+r()*8,-2,-50-r()*6,1.4,.55+r()*.4,1,true);h.material=M(k%2?'#7aa05a':gc);g.add(h)}}
 // base houses
 const nH=34;for(let k=0;k<nH;k++){const x=(r()-.5)*54,z=-35+r()*8,w=.9+r()*1.2,h=.8+r()*1.3,dd=.9+r()*.8,yb=hill?Math.max(0,3-Math.abs(x)*.12)*r():0;
  const hh=h+(hill?Math.max(0,3.2-Math.abs(x)*.1):0)*0;
  const hs=box(w,h,dd,wall,x,h/2+yb,z);g.add(hs);const rf=mesh(new T.ConeGeometry(Math.max(w,dd)*.78,.5+r()*.3,4),M(roof),x,h+.25+yb,z);rf.rotation.y=Math.PI/4;g.add(rf)}
 const lmx=()=>(r()-.5)*30;
 lm.forEach((n,li)=>{const x=li==0?(r()-.5)*10:(li%2?-1:1)*(10+r()*14);
  switch(n){
  case 'pyramids':[[0,-31,8],[8,-27,5.5],[-8,-28,4]].forEach(([dx,dz,s])=>{const p=cone(s*.75,s,'#dcab52',x+dx,s/2-.2,dz-6,4);p.rotation.y=Math.PI/4;g.add(p)});break;
  case 'lighthouse':{const lx=x+(li?0:14);g.add(cyl(.5,.9,7,'#f4efe2',lx,3.5,-26,10));g.add(cyl(.7,.7,.5,'#444',lx,7.2,-26,10));g.add(sph(.45,'#ffd36a',lx,7.8,-26));g.add(cone(.7,.8,'#b34a3a',lx,8.6,-26,10));break}
  case 'golddome':g.add(sph(2.6,'#e8b923',x,3.5,-30,1,1,1,true));g.add(box(5,3.5,5,'#efe3c8',x,1.75,-30));break;
  case 'domes':[[0,3],[4.5,2],[-4.5,2],[0,0]].forEach(([dx,s],k)=>{if(!s)return;g.add(box(s*1.5,s*1.3,s*1.5,wall,x+dx,s*.65,-29));g.add(sph(s*.78,k?'#7a8fa6':'#6b7d92',x+dx,s*1.3,-29,1,1,1,true))});break;
  case 'dome':g.add(box(5,3,5,wall,x,1.5,-29));g.add(sph(2.4,'#8fa3b8',x,3,-29,1,1,1,true));break;
  case 'minarets':[-6,6].forEach(dx=>{g.add(cyl(.28,.36,9,'#f4efe2',x+dx,4.5,-27.5,10));g.add(cone(.42,1.6,'#6b7d92',x+dx,9.8,-27.5,10))});break;
  case 'temple':{g.add(box(8,.5,4,'#efe6d2',x,3.1,-30));g.add(cone(5,1.6,'#efe6d2',x,4.1,-30,4)).rotation.y=Math.PI/4;[...Array(7)].forEach((_,k)=>g.add(cyl(.22,.26,3,'#f6efdd',x-3.4+k*1.13,1.4,-28.3,8)));g.add(box(9,.5,5,'#efe6d2',x,0,-30));break}
  case 'volcano':{const v=cone(11,12,'#6b5a4a',x+16,4.2,-52,14);g.add(v);const top=cone(2.4,1.8,'#d94b2b',x+16,9.6,-52,10);g.add(top);for(let k=0;k<4;k++)g.add(sph(1.5+k*.5,'#8a8a8a',x+16+k*.6,10.8+k*1.4,-52,1,.8,1)).material=new T.MeshBasicMaterial({color:col('#999'),transparent:true,opacity:.5-k*.08});break}
  case 'fort':{g.add(box(24,3.2,3,wall,x,1.6,-30));for(let k=0;k<12;k++)g.add(box(1,.8,1.2,wall,x-11+k*2,3.6,-30));g.add(box(5,7,5,wall,x-9,3.5,-31));g.add(box(5,7,5,wall,x+9,3.5,-31));g.add(cone(3.2,2,'#a34a2a',x-9,8,-31,4));g.add(cone(3.2,2,'#a34a2a',x+9,8,-31,4));break}
  case 'spires':{[0,5].forEach((dx,k)=>{g.add(box(2.6,7+k,2.6,'#efe3c0',x+dx,3.5+k/2,-29.5));g.add(cone(1.6,5,'#8a9aa6',x+dx,9.5+k,-29.5,4)).rotation.y=Math.PI/4;});g.add(box(9,4,4,'#efe3c0',x+2.5,2,-29));break}
  case 'hilltop':g.add(box(2,2.4,2,'#efe3c0',x,11,-46));g.add(cone(1.6,2.8,'#c8b47a',x,13.4,-46,4));break;
  case 'terrace':for(let k=0;k<5;k++)g.add(box(26-k*3.4,2,4,wall,x,1+k*2,-30-k*3));break;
  case 'cedars':for(let k=0;k<14;k++){const cx=x+(r()-.5)*24,h=3+r()*3;g.add(cyl(.12,.16,1.2,'#5a3a1e',cx,.6,-33-r()*6,6));g.add(cone(1.1,h,'#2e5f3a',cx,1.2+h/2,-33-r()*6+0,8))}break;
  case 'palms':for(let k=0;k<8;k++){const px=x+(r()-.5)*26,pz=-28-r()*6;const t=cyl(.09,.14,3.4,'#8a5a2b',px,1.7,pz,6);t.rotation.z=(r()-.5)*.3;g.add(t);for(let f=0;f<6;f++){const lf=mesh(new T.PlaneGeometry(1.6,.3),new T.MeshStandardMaterial({color:col('#3f8f3a'),side:T.DoubleSide}),px,3.5,pz);lf.rotation.set(-.3,f*Math.PI/3,0);lf.translateX(.8);g.add(lf)}}break;
  case 'mount':{[[ -30,16,34],[0,20,44],[30,14,30],[-55,12,26],[55,12,26]].forEach(([mx,h,w],k)=>{g.add(cone(w*.5,h,k%2?'#7d8f6a':'#8b8f74',mx+x*.3,h/2-1,-60-k*2,6));g.add(cone(w*.14,h*.28,'#ffffff',mx+x*.3,h*.86-1,-60-k*2,6))});break}
  case 'canal':for(let k=0;k<4;k++){g.add(box(46,.2,1.3,'#3f7fa8',0,.12,-30+k*1.8))};g.add(box(52,.1,10,'#b8a888',0,0,-33));break;
  case 'campanile':g.add(box(1.6,12,1.6,'#c4553a',x,6,-30));g.add(cone(1.4,3,'#3aa28a',x,13.5,-30,4)).rotation.y=Math.PI/4;break;
  case 'towers':[[0,8],[5,6],[-5,5.5]].forEach(([dx,h])=>g.add(box(2,h,2,'#e8ecef',x+dx,h/2,-30)));break;
  case 'colossus':g.add(box(1,6,1,'#c9962a',x-7,3,-26));g.add(box(1,6,1,'#c9962a',x-4,3,-26));g.add(box(5,.8,1.2,'#c9962a',x-5.5,6.3,-26));g.add(sph(.7,'#c9962a',x-5.5,7.5,-26));break;
  case 'palace':g.add(box(18,4,4,'#f0e6c8',x,2,-30));for(let k=0;k<9;k++)g.add(cyl(.25,.25,3,'#fff',x-8+k*2,1.8,-28,8));g.add(box(4,8,4,'#e4d9b8',x+9,4,-31));break;
  case 'monastery':g.add(box(5,4,4,'#d8c8a8',x,12,-48));g.add(cone(2.6,2.4,'#8a5a3a',x,15,-48,4)).rotation.y=Math.PI/4;break;
  case 'stairs':for(let k=0;k<9;k++)g.add(box(5,.35,1.2,'#e0d6c0',x,.2+k*.6,-26-k*1.0).rotateX(0));break;
  case 'tower':g.add(cyl(.9,1.2,9,'#f2ead8',x,4.5,-30,12));g.add(cone(1.4,2,'#c4553a',x,10,-30,12));break;
  case 'houses':for(let k=0;k<10;k++){const hx=x+(r()-.5)*18,hz=-29-r()*3,hh=1.2+r()*1.4;g.add(box(1.4,hh,1.2,wall,hx,hh/2,hz));const rf=mesh(new T.ConeGeometry(1.1,.7,4),M(roof),hx,hh+.35,hz);rf.rotation.y=Math.PI/4;g.add(rf)}break;
  }});
 // boats at quay
 for(let k=0;k<3;k++){const b=buildShip(Math.random()<.3?1:0,{hull:['#6b4a30','#8a5a2b','#4a5a6a'][k],sail:'#f2ead8',crew:false});b.scale.setScalar(.65);b.position.set(-16+k*14+r()*4,0,-21-r()*2);b.rotation.y=r()>.5?0:Math.PI;b.userData.bob=r()*6;g.add(b);(g.userData.boats=g.userData.boats||[]).push(b)}
 return g}
let curPort=-1,portG=null;
function showPort(i){if(i===curPort&&portG)return;if(portG){scene.remove(portG)}curPort=i;portG=PB[i]||(PB[i]=buildPort(i));scene.add(portG)}

/* ---------- ships in scene ---------- */
let shipG=null,shipSig='',escG=[],ambShips=[];
const SH=new T.Group();scene.add(SH);
function palSig(){try{return JSON.stringify(PL)}catch(e){return''}}
function ensureShip(){
 const lv=(typeof S!=='undefined'&&S&&S.lv)|0,sig=lv+palSig();
 if(sig!==shipSig){shipSig=sig;if(shipG)SH.remove(shipG);cloth.length=0;flags.length=0;shipG=buildShip(lv,typeof PL!=='undefined'?PL:{});shipG.scale.setScalar(.72);SH.add(shipG);buildEsc();buildAmb()}
 const n=Math.min(9,Math.ceil(((typeof load==='function'&&S)?load():0)/(typeof CAP!=='undefined'?CAP:300)*9));setCrates(shipG,n)}
let escN=-1;
function buildEsc(){escG.forEach(e=>SH.remove(e));escG=[];const n=Math.min(4,(S&&S.esc)|0);escN=(S&&S.esc)|0;
 for(let i=0;i<n;i++){const e=buildShip(1,{hull:'#6b4a30',trim:'#4a7fc9',flag:'#4a7fc9',sail:'#f4f7ff',sail2:'#c9d6ee',coat:'#2f5fa8',crew:false});e.scale.setScalar(.4);e.userData.off=[-5.2-i*2.0,0,(i%2?2.6:-2.8)-i*.6];escG.push(e);SH.add(e)}}
function buildAmb(){ambShips.forEach(a=>scene.remove(a));ambShips=[];
 for(let i=0;i<3;i++){const a=buildShip(i%2?1:0,{hull:'#6a4a2a',trim:'#2e8f4a',flag:'#2e8f4a',sail:'#fff6dc',coat:'#2e8f4a',crew:false});a.scale.setScalar(.7);a.userData.sp=(.35+i*.12)*(i%2?-1:1);a.userData.z=-20-i*4;a.userData.x=-40+i*30;scene.add(a);ambShips.push(a)}}

/* ---------- clouds, gulls, rain ---------- */
function cloudTex(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');const g=x.createRadialGradient(64,64,4,64,64,62);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);const t=new T.CanvasTexture(c);return t}
const ctex=cloudTex(),clouds=[];
for(let i=0;i<9;i++){const g=new T.Group(),n=3+(i%3);for(let k=0;k<n;k++){const s=new T.Sprite(new T.SpriteMaterial({map:ctex,transparent:true,opacity:.75,depthWrite:false,fog:false}));s.scale.set(16+k*3,7+k,1);s.position.set(k*7-n*3,(k%2)*1.2,0);g.add(s)}g.position.set(-70+i*18,26+(i%4)*5,-90-(i%3)*15);g.userData.v=.25+(i%4)*.08;scene.add(g);clouds.push(g)}
const gulls=[];for(let i=0;i<4;i++){const g=new T.Group();const m=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide});[-1,1].forEach(s=>{const w=new T.Mesh(new T.PlaneGeometry(.55,.14),m);w.position.x=s*.28;w.userData.s=s;g.add(w)});g.position.set(-40+i*25,10+i*2,-22-i*4);g.userData.v=1.5+i*.35;g.userData.ph=i*1.7;scene.add(g);gulls.push(g)}
const RN=900,rp=new Float32Array(RN*6),rg=new T.BufferGeometry();for(let i=0;i<RN;i++){const x=(Math.random()-.5)*60,y=Math.random()*20,z=-Math.random()*50+10;rp.set([x,y,z,x-.15,y-.9,z],i*6)}
rg.setAttribute('position',new T.BufferAttribute(rp,3));const rain=new T.LineSegments(rg,new T.LineBasicMaterial({color:0xcfe6ff,transparent:true,opacity:.55,fog:false}));rain.visible=false;scene.add(rain);

/* ---------- state mirror ---------- */
let lastPal=null,storm=false,stormK=0,flash=0,flashT=0;
function readPal(){
 if(typeof S==='undefined'||!S||typeof PAL==='undefined')return;
 const p=S.storm?STORM:PAL[S.loc];if(p===lastPal)return;lastPal=p;
 skyM.uniforms.top.value.set(p[0]);skyM.uniforms.bot.value.set(p[1]);
 seaA=col(p[2]);seaB=col(p[3]);
 hemi.color.set(p[1]);hemi.groundColor.set(p[3]);
 sun.color.set(S.storm?'#aab4c0':p[7]);sun.intensity=S.storm?.7:2.2;hemi.intensity=S.storm?.7:.9;
 scene.fog.color.set(p[1]);scene.background=null;
 // sun direction from 2D sun position (x 0..800, y 0..320)
 const sx=(p[4]-400)/400,sy=(220-p[5])/220;
 const dir=new T.Vector3(sx*.9,Math.max(.08,sy*.55+.1),-1).normalize();skyM.uniforms.sunDir.value.copy(dir);skyM.uniforms.sunCol.value.set(S.storm?'#555':p[7]);
 sun.position.copy(dir).multiplyScalar(30);
 waveAmp=S.storm?.42:.13;waveSpd=S.storm?1.8:1;rain.visible=!!S.storm;storm=!!S.storm;
 wmat.specular.set(S.storm?'#334':'#8a8f96');wmat.shininess=S.storm?40:200}
function cs(el){return getComputedStyle(el)}
function matrixOf(el){const t=cs(el).transform;if(!t||t==='none')return[1,0,0,1,0,0];const m=t.match(/matrix\(([^)]+)\)/);return m?m[1].split(',').map(Number):[1,0,0,1,0,0]}
let lastX=400,vx=0;
/* ---------- camera / resize ---------- */
function resize(){const w=sc.clientWidth||800,h=sc.clientHeight||320;const dpr=Math.min(window.devicePixelRatio||1,1.75);R3.setPixelRatio(dpr);R3.setSize(w,h,false);cam.aspect=w/h;
 // keep ~16 world units visible horizontally even on narrow screens
 const vis=Math.max(15,Math.min(22,15/Math.min(1,cam.aspect/1.6)));const dist=14.5;cam.fov=Math.max(30,Math.min(62,2*Math.atan(vis/2/cam.aspect/dist)*180/Math.PI));cam.updateProjectionMatrix()}
window.addEventListener('resize',resize);
if(window.ResizeObserver)new ResizeObserver(resize).observe(sc);
cam.position.set(0,3.2,14.5);cam.lookAt(0,2.2,-6);
resize();
/* ---------- frame ---------- */
let t0=performance.now(),acc=0;
function frame(now){
 requestAnimationFrame(frame);
 if(document.hidden||!sc.getClientRects().length)return;
 const dt=Math.min(.05,(now-t0)/1000);t0=now;acc+=dt;
 if(typeof S==='undefined'||!S)return;
 readPal();ensureShip();if(((S.esc)|0)!==escN)buildEsc();
 // which port to show: the game swaps #port html mid-sail
 const pp=document.getElementById('port');let pi=S.loc;if(pp&&pp._h&&typeof PORTS!=='undefined'){const k=PORTS.indexOf(pp._h);if(k>=0)pi=k}
 showPort(pi);
 const po=pp?parseFloat(cs(pp).opacity):1;
 if(portG){portG.visible=po>.02;portG.traverse(o=>{if(o.material&&o.material.opacity!==undefined&&!o.userData.keep){}});portG.position.y=(1-po)*-3;portG.userData.boats&&portG.userData.boats.forEach(b=>{b.position.y=Math.sin(acc*1.1+b.userData.bob)*.06;b.rotation.z=Math.sin(acc*.9+b.userData.bob)*.03})}
 // ship placement from the (hidden) SVG ship
 const sh=document.getElementById('ship'),fl=document.getElementById('flipg');
 if(sh){const m=matrixOf(sh),x=m[4],op=parseFloat(cs(sh).opacity);vx=(x-lastX)/Math.max(dt,.001);lastX=x;
  const wx=(x-400)/800*17;SH.position.x=wx;SH.visible=op>.02;
  const fm=fl?matrixOf(fl)[0]:1;const yaw=(1-fm)/2*Math.PI;
  const by=-.6+yaw;shipG&&(shipG.rotation.y=by);
  const sp=Math.min(1,Math.abs(vx)/260);
  wphase+=sp*dt*3.2; // water streams past while sailing
  if(shipG){const h=waveH(wx,0,wphase,waveAmp);const sl=waveH(wx+1.5,0,wphase,waveAmp)-waveH(wx-1.5,0,wphase,waveAmp);
   shipG.position.y=h*.9-.12+Math.sin(acc*1.7)*.02;shipG.rotation.z=-sl*.18+Math.sin(acc*.9)*(storm?.05:.015);shipG.rotation.x=Math.sin(acc*.8+1)*(storm?.07:.012)}
  const dirv=Math.cos(by);
  escG.forEach((e,i)=>{const o=e.userData.off;e.position.set(o[0]*(dirv>=0?1:-1),waveH(wx+o[0],o[2],wphase,waveAmp)*.9-.05,o[2]);e.rotation.y=by;e.rotation.z=Math.sin(acc*1.1+i)*.03})}
 // animate cloth / flags
 const wind=storm?2.2:1;
 cloth.forEach(c=>{const g=c.geometry,p=g.attributes.position,b=g.userData.base,w=g.userData.w,h=g.userData.h,bu=g.userData.bulge*(1+Math.sin(acc*1.3*wind+c.userData.ph)*.18);
  for(let i=0;i<p.count;i++){const u=b[i*3]/w+.5,v=b[i*3+1]/h+.5;p.setZ(i,Math.sin(Math.PI*u)*Math.sin(Math.PI*Math.min(1,v+.02))*bu*Math.max(w,h)*.5)}p.needsUpdate=true;g.computeVertexNormals()});
 flags.forEach(f=>{const p=f.geometry.attributes.position,b=f.userData.base;for(let i=0;i<p.count;i++){const x=b[i*3]+.28;p.setZ(i,Math.sin(x*9-acc*(8*wind))*.05*(x+.1)*3)}p.needsUpdate=true});
 // ambient ships
 ambShips.forEach((a,i)=>{a.userData.x+=a.userData.sp*dt*3;if(a.userData.x>50)a.userData.x=-50;if(a.userData.x<-50)a.userData.x=50;a.position.set(a.userData.x,waveH(a.userData.x,a.userData.z,wphase,waveAmp)*.9-.05,a.userData.z);a.rotation.y=a.userData.sp>0?0:Math.PI;a.visible=!storm});
 clouds.forEach(c=>{c.position.x+=c.userData.v*dt*2;if(c.position.x>110)c.position.x=-110;c.visible=!storm||true;});
 gulls.forEach(g=>{g.position.x+=g.userData.v*dt*2;if(g.position.x>45)g.position.x=-45;const f=Math.sin(acc*7+g.userData.ph)*.5;g.children.forEach(w=>{w.rotation.z=w.userData.s*f});g.position.y+=Math.sin(acc+g.userData.ph)*.003;g.visible=!storm});
 // rain + lightning
 if(storm){const a=rg.attributes.position.array;for(let i=0;i<RN;i++){a[i*6+1]-=dt*28;a[i*6+4]-=dt*28;a[i*6]-=dt*3;a[i*6+3]-=dt*3;if(a[i*6+1]<-1){const x=(Math.random()-.5)*60,y=16+Math.random()*6,z=-Math.random()*50+10;a.set([x,y,z,x-.15,y-.9,z],i*6)}}rg.attributes.position.needsUpdate=true;
  flashT-=dt;if(flashT<0){flashT=2+Math.random()*5;flash=1}flash=Math.max(0,flash-dt*3);skyM.uniforms.dark.value=.35-flash*.35;hemi.intensity=.7+flash*2}
 else{skyM.uniforms.dark.value=0}
 // dark/flash overlays from game (svgH) are 2D and stay on top
 stepWater(dt);
 // gentle camera sway
 cam.position.x=Math.sin(acc*.25)*.35;cam.position.y=3.2+Math.sin(acc*.4)*.08;cam.lookAt(0,2.2,-6);
 R3.render(scene,cam)}
requestAnimationFrame(frame);
window.__s3d={scene,cam,R3,frame:()=>frame(performance.now()),resize,get portG(){return portG},showPort,buildShip,SH};
})();
