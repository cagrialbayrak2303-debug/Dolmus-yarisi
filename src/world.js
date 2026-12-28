/* ---------- Sahne ---------- */
const mobileControls=window.matchMedia('(pointer: coarse)').matches;
const liteGPU=(navigator.deviceMemory||8)<=4||mobileControls;
let renderer;
try{
  renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:save.quality==='high'||!liteGPU,powerPreference:'high-performance'});
}catch(error){
  $('ovMenu').querySelector('.card').innerHTML='<h2>3D sahne açılamadı</h2><p>WebGL destekleyen bir tarayıcıda oyunu tekrar aç.</p>';
  return;
}
let DPR=Math.min(window.devicePixelRatio||1,liteGPU?1.25:2);
renderer.setPixelRatio(DPR);
renderer.outputEncoding=THREE.sRGBEncoding;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0xffffff,.0026);
const cam=new THREE.PerspectiveCamera(60,1,.5,4200);
const POST={on:false,rays:.5,exp:1,blur:0,grade:[1.1,1.06,.5]};
let pMatRef=null,postReady=false;
function resize(){
  const w=window.innerWidth,h=window.innerHeight;renderer.setSize(w,h,false);
  cam.aspect=w/h;cam.fov=cam.aspect<1?72:55;cam.updateProjectionMatrix();
  if(pMatRef)pMatRef.uniforms.uS.value=renderer.getDrawingBufferSize(new THREE.Vector2()).y*.5/Math.tan(cam.fov*Math.PI/360);
  if(postReady&&POST.on)postSize();
}
window.addEventListener('resize',resize);resize();
const lin=h=>new THREE.Color(h).convertSRGBToLinear();
const LIGHT=(h,k)=>lin(h).multiplyScalar(k||4);     // k=4: araç lambası, k=16: sokak lambası (gölgelendiricide ayrılır)
const ANI=renderer.capabilities.getMaxAnisotropy();
const RAMP0=END+14,RAMP1=END+60,DEPTH=5.2,COAST=END+120,SEAS=300;
const rampY=s=>s<=RAMP0?0:s>=RAMP1?-DEPTH:-DEPTH*(s-RAMP0)/(RAMP1-RAMP0);
const RAMPA=Math.atan(DEPTH/(RAMP1-RAMP0));

/* --- Gökyüzü: güneş, renkler ve bulutlar tek kaynak; ışık, sis ve yansımalar buradan türetilir --- */
const skyU={sunDir:{value:new THREE.Vector3(0,1,0)},zen:{value:new THREE.Color()},hor:{value:new THREE.Color()},gnd:{value:new THREE.Color()},sunCol:{value:new THREE.Color()},cloudCol:{value:new THREE.Color()},cloudAmt:{value:.5},time:{value:0},env:{value:0}};
const skyMat=new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,fog:false,
  vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`
uniform vec3 sunDir,zen,hor,gnd,sunCol,cloudCol;uniform float cloudAmt,time,env;varying vec3 vD;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+17.1;a*=.5;}return s;}
float cum(vec2 w,float thr){float n=fbm(w)+.1*ns(w*7.+3.);return clamp((n-thr-.05)/.07,0.,1.);}
void main(){
  vec3 d=normalize(vD);float sd=max(dot(d,sunDir),0.);
  float t=pow(clamp(d.y,0.,1.),.5);
  vec3 c=mix(hor,zen,t);
  c+=sunCol*pow(sd,5.)*.12*(1.-t*.5);
  c=mix(c,sunCol*.85+hor*.2,pow(sd,60.)*.14);
  if(d.y>.006){
    vec2 uv=d.xz/(d.y+.16);
    float ci=fbm(uv*vec2(.22,.6)+vec2(time*.0015,3.7));
    c=mix(c,cloudCol*(.8+.3*pow(sd,4.)),smoothstep(.52,.85,ci)*.28*smoothstep(.006,.2,d.y));
    vec2 w=uv*.3+vec2(time*.0028,0.);
    w+=.3*vec2(fbm(w*1.7+5.2),fbm(w*1.7+1.3))-.15;
    float thr=1.-cloudAmt;
    float dn=cum(w,thr);
    vec2 sdir=normalize(sunDir.xz+1e-4);
    float d2=cum(w+sdir*.07,thr);float d3=cum(w+sdir*.16,thr);
    float lit=clamp(1.-(d2*.55+d3*.4),0.,1.);
    float base=smoothstep(.0,1.,dn)*(1.-lit);
    vec3 dark=mix(zen,hor,.6)*.62+cloudCol*.16;
    vec3 cc=mix(dark,cloudCol*1.12+sunCol*.22,lit);
    cc+=sunCol*.25*pow(sd,10.)*(1.-dn);
    float a=dn*smoothstep(.006,.14,d.y);
    c=mix(c,cc,a*.97);
  }
  c+=sunCol*(smoothstep(.99965,.99985,sd)*14.*(1.-env*.75)+pow(sd,900.)*2.);
  if(d.y<0.)c=mix(hor,gnd,smoothstep(0.,-.1,d.y));
  if(env>.5){                                   // yansıma çekimi: şehir bandı ve nötrleştirilmiş gök
    float band=smoothstep(.16,.03,d.y)*step(0.,d.y);
    float lum=dot(c,vec3(.3,.6,.1));c=mix(c,vec3(lum),.3);
    c=mix(c,gnd*.55+hor*.12,band*.8);
  }
  gl_FragColor=vec4(c,0.);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`});
const skyGeo=new THREE.SphereGeometry(3900,32,20);
const sky=new THREE.Mesh(skyGeo,skyMat);sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);
const envScene=new THREE.Scene();envScene.add(new THREE.Mesh(skyGeo,skyMat));
const pmrem=new THREE.PMREMGenerator(renderer);let envRT=null;
const sun=new THREE.DirectionalLight(0xffffff,2.4);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0005;sun.shadow.normalBias=.11;sun.shadow.radius=2.4;
const SH=88;Object.assign(sun.shadow.camera,{left:-SH,right:SH,top:SH,bottom:-SH,near:20,far:560});sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);scene.add(sun.target);
const hemi=new THREE.HemisphereLight(0xffffff,0x888888,.3);scene.add(hemi);
const TOD=[
  {ad:'Sabah seferi',el:27,dir:[-.62,.78],zen:0x3277d8,hor:0xdde3e4,sun:0xffe9cc,si:2.5,cloud:0xffffff,ca:.4,gnd:0x8f877b,exp:.86,night:.06,ray:.22,hem:.42,fog:.0026,grade:[1.12,1.07,.55]},
  {ad:'Öğle seferi',el:55,dir:[-.85,-.25],zen:0x2468d6,hor:0xc8ddee,sun:0xfff4e4,si:2.7,cloud:0xffffff,ca:.43,gnd:0x938c80,exp:.8,night:.02,ray:.15,hem:.42,fog:.0024,grade:[1.14,1.08,.3]},
  {ad:'Akşam seferi',el:12.5,dir:[-.3,-1],zen:0x3d66b4,hor:0xffc79a,sun:0xffc693,si:2.5,cloud:0xffe0cc,ca:.44,gnd:0x85776a,exp:.84,night:.55,ray:.26,hem:.55,fog:.0014,grade:[1.08,1.1,.9]}
];
const bU={uAmb:{value:new THREE.Color()},uNight:{value:0}};
const sunDir=new THREE.Vector3(),shR=new THREE.Vector3(),shU=new THREE.Vector3();
let activeTOD=-1;
function setTOD(i){
  i%=TOD.length;
  if(i===activeTOD)return;
  activeTOD=i;
  const t=TOD[i],e=t.el*Math.PI/180,h=Math.hypot(t.dir[0],t.dir[1]);
  sunDir.set(t.dir[0]/h*Math.cos(e),Math.sin(e),t.dir[1]/h*Math.cos(e)).normalize();
  skyU.sunDir.value.copy(sunDir);skyU.zen.value.copy(lin(t.zen));skyU.hor.value.copy(lin(t.hor));skyU.gnd.value.copy(lin(t.gnd));
  skyU.sunCol.value.copy(lin(t.sun));skyU.cloudCol.value.copy(lin(t.cloud));skyU.cloudAmt.value=t.ca;
  sun.color.copy(lin(t.sun));sun.intensity=t.si;scene.fog.color.copy(lin(t.hor)).lerp(lin(t.zen),.14);scene.fog.density=t.fog;
  hemi.color.copy(lin(t.zen)).lerp(lin(t.hor),.6);hemi.groundColor.copy(lin(t.gnd)).lerp(lin(t.sun),.45).multiplyScalar(.5+.35*Math.sin(e));hemi.intensity=t.hem;
  bU.uAmb.value.copy(lin(t.hor)).lerp(lin(t.zen),.3).multiplyScalar(.75);bU.uNight.value=t.night;
  if(pMatRef)pMatRef.uniforms.uCol.value.copy(lin(t.hor)).lerp(lin(t.zen),.3).multiplyScalar(.55);
  if(typeof backdropTint==='function')backdropTint(t);
  renderer.toneMappingExposure=t.exp;POST.exp=t.exp;POST.rays=t.ray;POST.grade=t.grade;
  shR.crossVectors(new THREE.Vector3(0,1,0),sunDir).normalize();shU.crossVectors(sunDir,shR).normalize();
  if(envRT)envRT.dispose();
  skyU.env.value=1;envRT=pmrem.fromScene(envScene,0,1,9000);skyU.env.value=0;
  scene.environment=envRT.texture;
  G.tod=t;
}
const _c=new THREE.Vector3();
function aimSun(cx,cz){
  _c.set(cx,0,cz);const tex=2*SH/sun.shadow.mapSize.x;
  const a=_c.dot(shR),b=_c.dot(shU);
  _c.addScaledVector(shR,Math.round(a/tex)*tex-a).addScaledVector(shU,Math.round(b/tex)*tex-b);
  sun.target.position.copy(_c);sun.position.copy(_c).addScaledVector(sunDir,280);
}

/* --- Malzemeler ve geometri yardımcıları --- */
// kameraya çok yaklaşan nesne (arkadan gelen araç, üstten geçen levha) noktalanarak solar; ekranı kapatmaz
const NEARFADE='{float nd=length(vViewPosition);float th=fract(dot(floor(gl_FragCoord.xy),vec2(.7548776662,.5698402909)));if(smoothstep(2.6,5.6,nd)<th)discard;}';
let patchN=0;
function patch(mat,fn,key){const prev=mat.userData.chain;mat.userData.chain=sh=>{if(prev)prev(sh);fn(sh);};mat.onBeforeCompile=mat.userData.chain;mat.userData.pk=(mat.userData.pk||'')+'|'+(key||('p'+(patchN++)));mat.customProgramCacheKey=()=>mat.userData.pk;return mat;}
const nearFade=mat=>patch(mat,sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+NEARFADE);},'nf');
const S=(hex,rough,metal,extra)=>new THREE.MeshStandardMaterial(Object.assign({color:lin(hex),roughness:rough,metalness:metal||0},extra||{}));
const paints={};const paint=hex=>paints[hex]||(paints[hex]=nearFade(S(hex,.34,.3,{envMapIntensity:.8})));
const glassMat=nearFade(S(0x0b1218,.1,0,{envMapIntensity:1.4}));
// köşe renkleri: 1.5 üstü parlaklık "lamba" demektir; kendi ışığını verir, gece güçlenir
function lightFlags(mat){return patch(mat,sh=>{sh.uniforms.uNight=bU.uNight;
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uNight;vec3 lampE=vec3(0.0);')
    .replace('#include <color_fragment>',`
#ifdef USE_COLOR
{float mx=max(vColor.r,max(vColor.g,vColor.b));float f4=step(1.5,mx),f16=step(6.,mx);vec3 b=vColor/mix(1.,mix(4.,16.,f16),f4);diffuseColor.rgb*=b;
 lampE=b*f4*mix(.55+6.*uNight,14.*smoothstep(.3,.5,uNight),f16);}
#endif`)
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lampE;');},'lf');}
const miscMat=nearFade(lightFlags(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.05})));
const matteMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95,metalness:0});
const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_e=new THREE.Euler(),_v=new THREE.Vector3(),_one=new THREE.Vector3(1,1,1);
function part(g,x,y,z,c,rx,ry,rz){
  const q=g.index?g.toNonIndexed():g;_e.set(rx||0,ry||0,rz||0);_q.setFromEuler(_e);_m.compose(_v.set(x||0,y||0,z||0),_q,_one);q.applyMatrix4(_m);
  q.userData.c=c&&c.isColor?c:lin(c===undefined?0xffffff:c);return q;
}
const bx=(w,h,d,x,y,z,c,rx,ry,rz)=>part(new THREE.BoxGeometry(w,h,d),x,y,z,c,rx,ry,rz);
const cyl=(r1,r2,h,n,x,y,z,c,rx,ry,rz)=>part(new THREE.CylinderGeometry(r1,r2,h,n),x,y,z,c,rx,ry,rz);
const sph=(r,x,y,z,c,sx,sy,sz)=>{const g=new THREE.SphereGeometry(r,12,9);if(sx)g.scale(sx,sy,sz);return part(g,x,y,z,c);};
// iki nokta arasında incelen uzuv
function limb(ax,ay,az,bx_,by,bz,r1,r2,c,n){
  const dx=bx_-ax,dy=by-ay,dz=bz-az,L=Math.hypot(dx,dy,dz),g=new THREE.CylinderGeometry(r2,r1,L,n||7).toNonIndexed();
  _q.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx/L,dy/L,dz/L));_m.compose(_v.set((ax+bx_)/2,(ay+by)/2,(az+bz)/2),_q,_one);g.applyMatrix4(_m);
  g.userData.c=c&&c.isColor?c:lin(c===undefined?0xffffff:c);return g;
}
function prof(pts,width,bevel,c){
  const sh=new THREE.Shape();pts.forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));sh.closePath();
  const g=new THREE.ExtrudeGeometry(sh,{depth:width-2*bevel,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,steps:1,curveSegments:4});
  g.translate(0,0,-(width-2*bevel)/2);g.rotateY(Math.PI/2);return part(g,0,0,0,c);
}
function merge(ps){
  let n=0;for(const p of ps)n+=p.attributes.position.count;
  const P=new Float32Array(n*3),Nn=new Float32Array(n*3),C=new Float32Array(n*3),U=new Float32Array(n*2);let o=0,hasUv=false;
  for(const p of ps){
    const k=p.attributes.position.count;P.set(p.attributes.position.array,o*3);Nn.set(p.attributes.normal.array,o*3);
    const cc=p.attributes.color,c=p.userData.c||{r:1,g:1,b:1};
    if(cc)C.set(cc.array,o*3);else for(let i=0;i<k;i++){C[(o+i)*3]=c.r;C[(o+i)*3+1]=c.g;C[(o+i)*3+2]=c.b;}
    if(p.userData.keepUv&&p.attributes.uv){U.set(p.attributes.uv.array,o*2);hasUv=true;}
    o+=k;
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(Nn,3));g.setAttribute('color',new THREE.BufferAttribute(C,3));
  if(hasUv)g.setAttribute('uv',new THREE.BufferAttribute(U,2));
  g.userData.c=lin(0xffffff);return g;
}
function mesh(g,mat,parent,cast,recv){const m=new THREE.Mesh(g,mat);m.castShadow=cast!==false;m.receiveShadow=recv!==false;(parent||scene).add(m);return m;}
function cvs(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function ctex(c,rx,ry){const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=ANI;if(rx){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);}return t;}
function textTex(txt,w,h,bg,fg,px,border){
  const c=cvs(w,h),g=c.getContext('2d'),r=h*.2;
  const rr=(x,y,ww,hh,rad)=>{g.beginPath();g.moveTo(x+rad,y);g.arcTo(x+ww,y,x+ww,y+hh,rad);g.arcTo(x+ww,y+hh,x,y+hh,rad);g.arcTo(x,y+hh,x,y,rad);g.arcTo(x,y,x+ww,y,rad);g.closePath();};
  if(border){g.fillStyle=border;rr(0,0,w,h,r);g.fill();g.fillStyle=bg;rr(h*.06,h*.06,w-h*.12,h*.88,r*.8);g.fill();}
  else{g.fillStyle=bg;rr(0,0,w,h,r);g.fill();}
  g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';
  let fs=px;g.font=`800 ${fs}px system-ui,Arial,sans-serif`;while(g.measureText(txt).width>w*.88&&fs>10){fs-=2;g.font=`800 ${fs}px system-ui,Arial,sans-serif`;}
  g.fillText(txt,w/2,h/2+2);return ctex(c);
}
const dum=new THREE.Object3D();
function inst(geo,mat,list,cast){ // list: [x,y,z,ry,sx,sy,sz]
  const im=new THREE.InstancedMesh(geo,mat,list.length);
  list.forEach((p,i)=>{dum.position.set(p[0],p[1],p[2]);dum.rotation.set(0,p[3]||0,0);dum.scale.set(p[4]||1,p[5]||p[4]||1,p[6]||p[4]||1);dum.updateMatrix();im.setMatrixAt(i,dum.matrix);});
  im.castShadow=cast!==false;im.receiveShadow=true;im.frustumCulled=false;scene.add(im);return im;
}
function rect(x0,x1,s0,s1,y,mat){const m=new THREE.Mesh(new THREE.PlaneGeometry(x1-x0,s1-s0),mat);m.rotation.x=-Math.PI/2;m.position.set((x0+x1)/2,y,-(s0+s1)/2);m.receiveShadow=true;scene.add(m);return m;}
// yükseklik (gri ton) tuvalinden normal haritası üretir
function normalMap(hc,strength,wrapX){
  const w=hc.width,h=hc.height,src=hc.getContext('2d').getImageData(0,0,w,h).data,out=cvs(w,h),og=out.getContext('2d'),im=og.createImageData(w,h),d=im.data;
  const H=(x,y)=>src[(((y+h)%h)*w+(wrapX?(x+w)%w:Math.max(0,Math.min(w-1,x))))*4];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=(H(x+1,y)-H(x-1,y))*strength/255,dy=(H(x,y+1)-H(x,y-1))*strength/255,l=1/Math.hypot(dx,dy,1),i=(y*w+x)*4;
    d[i]=(-dx*l*.5+.5)*255;d[i+1]=(dy*l*.5+.5)*255;d[i+2]=(l*.5+.5)*255;d[i+3]=255;}
  og.putImageData(im,0,0);const t=new THREE.CanvasTexture(out);t.anisotropy=ANI;return t;
}
function noise(g,w,h,amp){const im=g.getImageData(0,0,w,h),d=im.data;for(let i=0;i<d.length;i+=4){const n=(Math.random()-.5)*amp;d[i]+=n;d[i+1]+=n;d[i+2]+=n;}g.putImageData(im,0,0);}
// uzak nesneler için aynı sis eğrisi, üst sınırlı
function hazy(mat,k,cap){return patch(mat,sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <fog_fragment>',`#ifdef USE_FOG\n{float fd=fogDensity*fogDepth*${k.toFixed(2)};gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,min(1.-exp(-fd*fd),${cap.toFixed(2)}));}\n#endif`);},'hz'+k+'_'+cap);}

/* --- Zemin, yol, kaldırım --- */
const zc=LEN/2-60,TL=48;
function flat(w,x,y,mat){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,LEN),mat);m.rotation.x=-Math.PI/2;m.position.set(x,y,-zc);m.receiveShadow=true;scene.add(m);return m;}
function roadQuad(xc,s0,y0,s1,y1,mat,flip){
  const g=new THREE.BufferGeometry(),xl=xc-5.25,xr=xc+5.25,ua=flip?1:0,ub=flip?0:1,va=(flip?-s0:s0)/TL,vb=(flip?-s1:s1)/TL;
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([xl,y0,-s0,xr,y0,-s0,xr,y1,-s1,xl,y1,-s1]),3));
  g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([ua,va,ub,va,ub,vb,ua,vb]),2));
  g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();
  const m=new THREE.Mesh(g,mat);m.receiveShadow=true;scene.add(m);return m;
}
let plotMat,concMat;
(function ground(){
  // asfalt: renk dokusu + pürüz haritası (tekerlek izleri daha parlak), şerit çizgileri dokuya işli
  const W=1024,H=2048,c=cvs(W,H),g=c.getContext('2d'),m=W/10.5,my=H/TL;
  const r=cvs(W,H),rg=r.getContext('2d'),hc=cvs(W,H),hg=hc.getContext('2d');hg.fillStyle='#808080';hg.fillRect(0,0,W,H);
  for(let i=0;i<9000;i++){const v=(Math.random()*90+80)|0;hg.fillStyle=`rgb(${v},${v},${v})`;const q=rnd(1.5,4);hg.fillRect(rnd(0,W),rnd(0,H),q,q);}
  noise(hg,W,H,70);
  g.fillStyle='#424448';g.fillRect(0,0,W,H);rg.fillStyle='rgb(0,222,0)';rg.fillRect(0,0,W,H);
  for(let i=0;i<70;i++){const v=Math.random()<.5?28:92;g.fillStyle=`rgba(${v},${v},${v+3},.06)`;const x=rnd(-40,W),y=rnd(-40,H),w=rnd(60,340),h=rnd(120,620);g.fillRect(x,y,w,h);}
  for(let i=0;i<2;i++){const x=rnd(40,W-300),y=rnd(0,H-500),w=rnd(120,260),h=rnd(200,460),a=rnd(.14,.34);g.save();g.translate(x+w/2,y+h/2);g.rotate(rnd(-.05,.05));g.filter='blur(3px)';g.fillStyle=`rgba(26,27,30,${a})`;g.fillRect(-w/2,-h/2,w,h);g.restore();rg.save();rg.filter='blur(3px)';rg.fillStyle='rgba(0,180,0,.6)';rg.fillRect(x,y,w,h);rg.restore();}
  noise(g,W,H,30);noise(rg,W,H,26);
  for(let l=0;l<3;l++){const cx=(1.75+3.5*l)*m;for(const o of[-.82,.82]){const x0=cx+o*m-.6*m;
    let gr=g.createLinearGradient(x0,0,x0+1.2*m,0);gr.addColorStop(0,'rgba(16,16,18,0)');gr.addColorStop(.5,'rgba(16,16,18,.3)');gr.addColorStop(1,'rgba(16,16,18,0)');g.fillStyle=gr;g.fillRect(x0,0,1.2*m,H);
    gr=rg.createLinearGradient(x0,0,x0+1.2*m,0);gr.addColorStop(0,'rgba(0,120,0,0)');gr.addColorStop(.5,'rgba(0,120,0,.75)');gr.addColorStop(1,'rgba(0,120,0,0)');rg.fillStyle=gr;rg.fillRect(x0,0,1.2*m,H);}}
  g.strokeStyle='rgba(16,16,18,.55)';g.lineWidth=2;hg.strokeStyle='rgb(10,10,10)';hg.lineWidth=3;
  for(let i=0;i<16;i++){g.beginPath();hg.beginPath();let x=rnd(30,W-30),y=rnd(0,H);g.moveTo(x,y);hg.moveTo(x,y);const n=3+((Math.random()*8)|0);for(let k=0;k<n;k++){x+=rnd(-22,22);y+=rnd(10,46);g.lineTo(x,y);hg.lineTo(x,y);}g.stroke();hg.stroke();}
  hg.fillStyle='rgb(150,150,150)';hg.fillRect(.22*m,0,.15*m,H);hg.fillRect(W-.37*m,0,.15*m,H);for(const x of[3.5,7])for(let y0=0;y0<TL;y0+=12)hg.fillRect(x*m-.065*m,y0*my,.13*m,4.5*my);
  g.fillStyle='rgba(228,227,218,.94)';g.fillRect(.22*m,0,.15*m,H);g.fillRect(W-.37*m,0,.15*m,H);
  for(const x of[3.5,7])for(let y0=0;y0<TL;y0+=12)g.fillRect(x*m-.065*m,y0*my,.13*m,4.5*my);
  const im=g.getImageData(0,0,W,H),d=im.data;for(let i=0;i<d.length;i+=4)if(d[i]>170&&Math.random()<.1){d[i]-=70;d[i+1]-=70;d[i+2]-=68;}g.putImageData(im,0,0);
  const rt=ctex(c);rt.wrapS=THREE.ClampToEdgeWrapping;rt.wrapT=THREE.RepeatWrapping;
  const rr=new THREE.CanvasTexture(r);rr.wrapS=THREE.ClampToEdgeWrapping;rr.wrapT=THREE.RepeatWrapping;rr.anisotropy=ANI;
  const rn=normalMap(hc,2.2,false);rn.wrapS=THREE.ClampToEdgeWrapping;rn.wrapT=THREE.RepeatWrapping;
  const rm=new THREE.MeshStandardMaterial({map:rt,roughnessMap:rr,normalMap:rn,normalScale:new THREE.Vector2(.6,.6),roughness:1,metalness:0,envMapIntensity:.9});
  const rmDark=new THREE.MeshStandardMaterial({map:rt,roughness:1,color:0x2a2a2a});
  for(const xc of[0,-12]){const f=xc<0;roadQuad(xc,-60,0,RAMP0,0,rm,f);roadQuad(xc,RAMP0,0,RAMP1,-DEPTH,rm,f);roadQuad(xc,RAMP1,-DEPTH,RAMP1+16,-DEPTH,rmDark,f);}
  // kaldırım: parke taşı
  const c2=cvs(256,256),g2=c2.getContext('2d');g2.fillStyle='#a9a69e';g2.fillRect(0,0,256,256);
  for(let y=0;y<8;y++)for(let x=-1;x<9;x++){const v=(Math.random()*18-9)|0;g2.fillStyle=`rgb(${166+v},${163+v},${155+v})`;g2.fillRect(x*32+((y&1)?16:0),y*32,31,31);}
  g2.strokeStyle='rgba(60,58,54,.45)';g2.lineWidth=1.2;for(let y=0;y<=8;y++){g2.beginPath();g2.moveTo(0,y*32);g2.lineTo(256,y*32);g2.stroke();}
  noise(g2,256,256,14);
  const h2=cvs(256,256),hg2=h2.getContext('2d');hg2.fillStyle='#b0b0b0';hg2.fillRect(0,0,256,256);hg2.strokeStyle='#202020';hg2.lineWidth=2.5;for(let y=0;y<=8;y++){hg2.beginPath();hg2.moveTo(0,y*32);hg2.lineTo(256,y*32);hg2.stroke();for(let x=-1;x<9;x++){const xx=x*32+((y&1)?16:0);hg2.beginPath();hg2.moveTo(xx,y*32);hg2.lineTo(xx,y*32+32);hg2.stroke();}}noise(hg2,256,256,40);
  const sn=normalMap(h2,1.6,true);sn.wrapS=sn.wrapT=THREE.RepeatWrapping;
  const sm=new THREE.MeshStandardMaterial({map:ctex(c2,2,LEN/2.1),normalMap:sn,normalScale:new THREE.Vector2(.8,.8),roughness:.92});
  flat(4.25,7.375,.16,sm);flat(4.25,-19.375,.16,sm);
  const curb=S(0xc4c2bc,.9);
  for(const x of[5.33,-17.33,-21.4,9.42])mesh(new THREE.BoxGeometry(.2,.17,LEN),curb,null,false).position.set(x,.085,-zc);
  // bina parselleri ve uzak zemin
  const c3=cvs(256,256),g3=c3.getContext('2d');g3.fillStyle='#8f8c84';g3.fillRect(0,0,256,256);
  for(let i=0;i<40;i++){const v=Math.random()<.5?70:140;g3.fillStyle=`rgba(${v},${v-1},${v-6},.08)`;g3.fillRect(rnd(-30,256),rnd(-30,256),rnd(30,120),rnd(30,120));}
  noise(g3,256,256,16);
  plotMat=new THREE.MeshStandardMaterial({map:ctex(c3,5,LEN/10),roughness:1});
  flat(50,34.5,.02,plotMat);
  rect(-71.5,-21.5,-60,END-SEAS,.02,plotMat);rect(-40,-21.5,END-SEAS,COAST,.02,plotMat);
  rect(-17.25,5.25,RAMP1,COAST,.02,plotMat);                                   // tünelin üstü: meydan
  const fm=S(0x6f7763,1);
  rect(-1600,1600,-900,END-SEAS,-.06,fm);rect(-40,-17.25,END-SEAS,COAST,-.06,fm);rect(5.25,1600,END-SEAS,COAST,-.06,fm);rect(-17.25,5.25,END-SEAS,RAMP0,-.06,fm);
  // refüj: beton ada + bariyer (rampaya kadar)
  concMat=S(0xa5a49e,.93);
  const L0=RAMP0+60;
  mesh(new THREE.BoxGeometry(1.5,.14,L0),S(0x9b9c98,.95),null,false).position.set(-6,.07,-(RAMP0-L0/2));
  const bs=new THREE.Shape();[[-.3,0],[-.3,.22],[-.11,.5],[-.08,.92],[.08,.92],[.11,.5],[.3,.22],[.3,0]].forEach((p,i)=>i?bs.lineTo(p[0],p[1]):bs.moveTo(p[0],p[1]));
  mesh(new THREE.ExtrudeGeometry(bs,{depth:L0,bevelEnabled:false}),concMat).position.set(-6,.14,-RAMP0);
})();

/* --- Aydınlatma direkleri --- */
(function lamps(){
  const g=merge([cyl(.07,.11,9.2,8,0,4.6,0,0x7d8389),cyl(.16,.2,.5,8,0,.25,0,0x666c72),
    bx(2.5,.09,.11,-1.2,9.25,0,0x7d8389,0,0,-.1),bx(2.5,.09,.11,1.2,9.25,0,0x7d8389,0,0,.1),
    bx(.8,.1,.3,-2.6,9.37,0,0x5f656b),bx(.8,.1,.3,2.6,9.37,0,0x5f656b),
    bx(.55,.03,.2,-2.6,9.31,0,LIGHT(0xffe2a8,16)),bx(.55,.03,.2,2.6,9.31,0,LIGHT(0xffe2a8,16))]);
  const l=[];for(let s=-40;s<RAMP0-4;s+=42)l.push([-6,.14,-s]);
  inst(g,miscMat,l);
})();

/* --- Binalar: pencere, dükkân, balkon gölgelendiricide; camların arkasında oda var, cam gökyüzünü yansıtır --- */
const bMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.88,metalness:0});
bMat.extensions={derivatives:true};bMat.customProgramCacheKey=()=>'bld';
bMat.onBeforeCompile=sh=>{
  sh.uniforms.uAmb=bU.uAmb;sh.uniforms.uNight=bU.uNight;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float aSeed;varying float vSeed;varying vec3 vN0;varying vec3 vSz;varying vec3 vLp;varying vec3 vWpB;')
    .replace('#include <begin_vertex>',`#include <begin_vertex>
vSeed=aSeed;vN0=normal;vec3 bsc=vec3(1.0);vec4 wpB=vec4(transformed,1.0);
#ifdef USE_INSTANCING
bsc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));wpB=instanceMatrix*wpB;
#endif
vSz=bsc;vLp=vec3(position.x*bsc.x,(position.y+.5)*bsc.y,position.z*bsc.z);vWpB=(modelMatrix*wpB).xyz;`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying float vSeed;varying vec3 vN0;varying vec3 vSz;varying vec3 vLp;varying vec3 vWpB;uniform vec3 uAmb;uniform float uNight;float winMask=0.0;vec3 roomE=vec3(0.0);
float bh(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.5);return fract(p.x*p.y);}
float bxm(float a,float b,float x,float w){return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
vec3 roomCol(vec3 ro,vec3 rd,vec3 bxs,float rr,float shop){
  vec3 tt=vec3((rd.x>0.?bxs.x-ro.x:-ro.x)/(abs(rd.x)<1e-4?1e-4:rd.x),(rd.y>0.?bxs.y-ro.y:-ro.y)/(abs(rd.y)<1e-4?1e-4:rd.y),bxs.z/rd.z);
  float tm=min(tt.x,min(tt.y,tt.z));vec3 hp=ro+rd*tm;
  vec3 wc=mix(vec3(.78,.72,.6),vec3(.6,.7,.74),rr);wc=mix(wc,vec3(.82,.63,.5),step(.66,rr));
  vec3 ic;
  if(tt.z<=tm+1e-4){
    vec2 q=hp.xy/bxs.xy;ic=wc*.85;
    if(shop>.5){float s2=step(.5,fract(q.y*4.))*step(.08,q.x)*step(q.x,.92);ic=mix(ic,wc*.45+.25*vec3(fract(rr*7.),fract(rr*13.),fract(rr*29.)),s2*.7);}
    else{
      ic=mix(ic,wc*.32,step(.1,q.x)*step(q.x,.52)*step(q.y,.36));
      ic=mix(ic,vec3(.88,.84,.76),step(.6,q.x)*step(q.x,.84)*step(.5,q.y)*step(q.y,.76)*step(.4,rr));
      ic=mix(ic,wc*.22,step(.68,q.x)*step(q.x,.93)*step(q.y,.72)*step(rr,.4));
    }
  }else if(tt.y<=tm+1e-4){ic=rd.y>0.?vec3(.86):vec3(.38,.28,.2);}
  else ic=wc*.6;
  return ic*(1.-.55*hp.z/bxs.z);
}`)
    .replace('#include <color_fragment>',`#include <color_fragment>
{
  vec3 an=abs(vN0);float sd=floor(fract(vSeed)*512.+.5)/512.;float ind=step(1.,vSeed+.0005);
  float W=an.x>.5?vSz.z:vSz.x;float u=(an.x>.5?vLp.z:vLp.x)+W*.5;float y=vLp.y;float H=vSz.y;
  const float gf=3.7;const float fh=3.05;
  float nb=max(2.,floor(W/(2.9+sd*.9)));float bw=W/nb;float nf=max(1.,floor((H-gf-.7)/fh));
  float cu=u/bw;float yy=(y-gf)/fh;float gy=y/gf;
  // türevler dallardan önce, bir kez
  float wu=min(fwidth(cu)*.8+1e-4,.25),wy=min(fwidth(yy)*.8+1e-4,.25),wg=min(fwidth(gy)*.8+1e-4,.25),wm=min(fwidth(u)*.8+1e-4,.4),wh=min(fwidth(y)*.8+1e-4,.4);
  float fade=clamp(1.25-max(wu,wy)*3.2,0.,1.);
  vec3 rdw=normalize(vWpB-cameraPosition);
  vec3 Tn=an.x>.5?vec3(0.,0.,1.):vec3(1.,0.,0.);
  vec3 Ni=an.x>.5?vec3(-sign(vN0.x),0.,0.):vec3(0.,0.,-sign(vN0.z));
  vec3 rd=vec3(dot(rdw,Tn),rdw.y,max(dot(rdw,Ni),.02));
  vec3 wall=diffuseColor.rgb*(.9+.1*smoothstep(0.,H,y));
  wall*=1.-.3*(1.-smoothstep(0.,.35,y));                            // su basman
  if(an.y<.5){
    if(ind<.5){
      if(y>gf&&yy<nf){
        vec2 f=vec2(fract(cu),fract(yy));vec2 id=vec2(floor(cu),floor(yy));
        float r=bh(id+sd*91.);float bal=step(.5,bh(vec2(id.x,sd*7.)));
        float wx0=mix(.22,.14,bal),wx1=mix(.78,.86,bal),wy0=mix(.3,.1,bal);const float wy1=.8;
        float w=bxm(wx0,wx1,f.x,wu)*bxm(wy0,wy1,f.y,wy);
        float inner=bxm(wx0+.035,wx1-.035,f.x,wu)*bxm(wy0+.05,wy1-.05,f.y,wy);
        float mull=bxm(.485,.515,f.x,wu);
        float gl=inner*(1.-mull);
        float rr=bh(id*1.7+sd*17.);
        vec3 ic=roomCol(vec3(f.x*bw,f.y*fh,0.),rd,vec3(bw,fh,4.4),rr,0.);
        float lit=step(1.-uNight,bh(id+sd*5.3));
        vec3 rl=mix(uAmb*(.6+.6*rr),vec3(.95,.66,.34),lit);
        float curtain=step(.72,r);
        float cov=curtain*step(.28*(1.-(r-.72)*2.9),abs(f.x-.5));
        vec3 curt=mix(vec3(.72,.68,.6),vec3(.58,.64,.68),bh(id+3.1));
        float rail=bal*bxm(.08,.92,f.x,wu)*bxm(.03,.34,f.y,wy);
        float slab=bal*bxm(.06,.94,f.x,wu)*bxm(-.02,.05,f.y,wy);
        float under=bal*bxm(.08,.92,f.x,wu)*bxm(.86,1.,f.y,wy);      // üst balkonun gölgesi
        vec3 cw=mix(wall,wall*1.1,w);
        cw=mix(cw,mix(vec3(.012,.016,.02),curt*.5,cov),gl);
        cw*=1.-.3*under;
        cw=mix(cw,mix(wall*.74,vec3(.2,.22,.24),.3),rail);
        cw=mix(cw,wall*1.08,slab);
        cw*=1.-.12*bxm(-.02,.03,f.y,wy)*(1.-bal);
        diffuseColor.rgb=mix(mix(wall,vec3(.05,.06,.07),.2),cw,fade);
        winMask=gl*(1.-rail)*(1.-cov)*fade;
        roomE=(ic*rl*(1.-cov)+curt*rl*.3*cov*lit)*gl*(1.-rail)*fade;
      }else if(y<=gf){
        float id=floor(cu);float fx=fract(cu);float r=bh(vec2(id,sd*13.));float fd=clamp(1.25-wu*3.2,0.,1.);
        float sg=bxm(.76,.96,gy,wg)*bxm(.04,.96,fx,wu);
        float gl=bxm(.07,.7,gy,wg)*bxm(.07,.93,fx,wu);
        float door=bxm(.58,.62,fx,wu);
        vec3 sc=.5+.5*cos(6.2831*(r+vec3(0.,.33,.67)));sc=mix(sc,vec3(.8),.35)*.5;
        vec3 cw=mix(wall*.7,sc,sg*step(.25,r));
        cw=mix(cw,vec3(.012,.016,.02),gl);cw=mix(cw,wall*.55,gl*door);
        diffuseColor.rgb=mix(wall*.5,cw,fd);winMask=gl*(1.-door)*fd;
        vec3 ic=roomCol(vec3(fx*bw,y,0.),rd,vec3(bw,gf*.74,6.),r,1.);
        roomE=ic*mix(uAmb*1.2,vec3(1.1,.95,.75),step(.35,r)*min(1.,uNight*2.+.2))*winMask;
      }else{diffuseColor.rgb=wall*mix(.82,1.,smoothstep(H-.55,H-.45,y)*(1.-smoothstep(H-.12,H-.06,y)));}
    }else{
      float rib=.5+.5*sin(u*7.);float fd=clamp(1.25-wm*2.6,0.,1.);
      vec3 cw=wall*(1.-.06*rib*fd);
      float sy0=H*.52;float strip=bxm(sy0,sy0+1.5,y,wh)*bxm(1.2,W-1.2,u,wm);
      float pane=bxm(.06,.94,fract(u/2.4),min(wm/2.4,.25));
      cw=mix(cw,vec3(.02,.03,.04),strip*pane);winMask=strip*pane*fd;
      vec3 bc=.5+.5*cos(6.2831*(sd*3.+vec3(0.,.33,.67)));
      cw=mix(cw,mix(bc,vec3(.42),.72)*.5,smoothstep(H-1.25,H-1.15,y));
      float dr=bxm(.5,.5+5.,mod(u,17.),wm)*(1.-smoothstep(4.3,4.4,y));      // yükleme kapısı
      cw=mix(cw,vec3(.2,.22,.25)*(1.-.25*step(.5,fract(y*2.2))),dr);
      diffuseColor.rgb=cw;
    }
  }else if(vN0.y>.5){
    vec2 e=min(vLp.xz+vSz.xz*.5,vSz.xz*.5-vLp.xz);float par=1.-smoothstep(.3,.4,min(e.x,e.y));
    diffuseColor.rgb=mix(vec3(.3,.29,.28),diffuseColor.rgb*.8,par);
  }
}`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.05,winMask);')
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{ // sıva dokusu: ince kabartı, uzakta söner
  vec3 q=vLp*7.;float gk=clamp(1.-fwidth(q.y)*1.5,0.,1.)*(1.-winMask)*step(abs(vN0.y),.5);
  float n0=bh(floor(q.xy)+floor(q.z)),nx=bh(floor(q.xy+vec2(1.,0.))+floor(q.z+1.)),ny=bh(floor(q.xy+vec2(0.,1.))+floor(q.z));
  normal=normalize(normal+vec3(nx-n0,ny-n0,0.)*.09*gk);
}`)
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=roomE;');
};
(function buildings(){
  const list=[],pal=[0xd3c9b6,0xc9b69f,0xc4c8cb,0xcfad94,0xb1bdc6,0xd9d0bd,0xbdb3a1,0xc6bfb1,0xb7a692,0xd2bfa8,0xa9b3a0,0xc9a79a],fab=[0xa5adb5,0x96a1ab,0xb9bdc1,0x8fa0af,0xc3c0b8];
  for(const side of[1,-1]){
    let s=-70;const sEnd=side>0?END+34:END-SEAS-6;
    while(s<sEnd){
      const idx=clamp((s-S0)/SEG,0,N-1),ind=idx<3.2&&Math.random()<.8;
      let w,d,h,c;
      if(ind){w=rnd(16,26);d=rnd(18,34);h=rnd(7,11);c=fab[(Math.random()*fab.length)|0];}
      else{w=rnd(11,17);d=rnd(11,19);const fl=idx<3.2?rnd(2,4):idx<8.5?rnd(3,8):rnd(5,13);h=3.7+Math.round(fl)*3.05+.9;c=pal[(Math.random()*pal.length)|0];}
      const set=rnd(0,5),x=side>0?12.6+set+w/2:-(24.6+set+w/2);
      list.push({x,h,s:s+d/2,w,d,c,seed:(ind?1:0)+Math.random()*.999});s+=d+(Math.random()<.2?rnd(7,13):rnd(.4,2.2));
    }
  }
  const geo=new THREE.BoxGeometry(1,1,1),seed=new Float32Array(list.length);
  const im=new THREE.InstancedMesh(geo,bMat,list.length),col=new THREE.Color(),roof=[];
  list.forEach((b,i)=>{
    dum.position.set(b.x,b.h/2,-b.s);dum.rotation.set(0,0,0);dum.scale.set(b.w,b.h,b.d);dum.updateMatrix();im.setMatrixAt(i,dum.matrix);
    im.setColorAt(i,col.copy(lin(b.c)));seed[i]=b.seed;
    if(b.seed<1){roof.push([b.x+rnd(-2,2),b.h+1.2,-b.s+rnd(-2,2),0,3.2,2.4,3.6]);if(Math.random()<.6)roof.push([b.x+rnd(-4,4),b.h+.45,-b.s+rnd(-4,4),0,1.6,.9,1.1]);}
  });
  geo.setAttribute('aSeed',new THREE.InstancedBufferAttribute(seed,1));
  im.castShadow=true;im.receiveShadow=true;im.frustumCulled=false;scene.add(im);
  inst(new THREE.BoxGeometry(1,1,1),S(0x9f9c94,.9),roof);
})();

/* --- Ağaçlar: dallı gövde + yaprak kümeleri (şeffaf kesimli kartlar) --- */
(function trees(){
  const lc=cvs(256,256),lg=lc.getContext('2d');
  for(let i=0;i<150;i++){
    const a=rnd(0,6.283),rr=Math.sqrt(Math.random())*104,x=128+Math.cos(a)*rr,y=128+Math.sin(a)*rr*.92,l=rnd(13,24),v=rnd(-22,22);
    lg.save();lg.translate(x,y);lg.rotate(rnd(0,6.283));
    lg.fillStyle=`rgb(${70+v*.8|0},${116+v|0},${52+v*.5|0})`;lg.beginPath();lg.ellipse(0,0,l,l*.46,0,0,6.283);lg.fill();
    lg.strokeStyle='rgba(30,54,24,.5)';lg.lineWidth=1.2;lg.beginPath();lg.moveTo(-l,0);lg.lineTo(l,0);lg.stroke();lg.restore();
  }
  const leafTex=ctex(lc);
  const leafMat=new THREE.MeshStandardMaterial({map:leafTex,alphaTest:.45,vertexColors:true,roughness:1,metalness:0,envMapIntensity:.3});
  // yaprak ışığı geçirir: güneş arkadayken kararmaz
  patch(leafMat,sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n#if NUM_DIR_LIGHTS>0\ntotalEmissiveRadiance+=diffuseColor.rgb*directionalLights[0].color*(.07*max(dot(-normalize(vNormal),directionalLights[0].direction),0.)+.02);\n#endif');});
  const depthMat=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:leafTex,alphaTest:.45});
  // rüzgâr: yapraklar yükseldikçe daha çok salınır; her ağacın fazı konumundan gelir
  const wind=sh=>{sh.uniforms.uT=seaU.uT;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uT;').replace('#include <begin_vertex>',`#include <begin_vertex>
#ifdef USE_INSTANCING
{float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.13;float k=max(transformed.y-2.6,0.);
 transformed.x+=(sin(uT*1.3+ph+transformed.y*.6)*.055+sin(uT*3.1+ph*1.7+transformed.z*2.)*.02)*k;
 transformed.z+=(cos(uT*1.1+ph*1.3+transformed.x*.8)*.04+sin(uT*3.7+ph+transformed.x*2.3)*.018)*k;
 transformed.y+=sin(uT*2.3+ph+transformed.x*3.+transformed.z*2.)*.012*k;}
#endif`);};
  patch(leafMat,wind,'wind');patch(depthMat,wind,'windd');
  const A=[],skip=s=>{for(let i=0;i<N;i++){if(Math.abs(s-stopS(i))<15)return true;if(i%2===1&&i<N-1&&Math.abs(s-stopS(i)-95)<16)return true;}return false;};
  for(const x of[8.7,-20.7]){let s=-30+rnd(0,10);while(s<(x>0?RAMP0+20:COAST-6)){if(!skip(s))A.push([x+rnd(-.3,.3),.16,-s,rnd(0,6.28),rnd(.82,1.22),(Math.random()*4)|0]);s+=rnd(13,31);}}
  inst(new THREE.BoxGeometry(1,1,1),S(0x40372f,1),A.map(p=>[p[0],.165,p[2],0,1.5,.02,1.5]),false);
  for(let v=0;v<4;v++){
    const bark=[0x5a4d42,0x66594c,0x54483e,0x6b5f52][v],H=rnd(2.7,3.4),lean=rnd(-.12,.12);
    const tp=[limb(0,0,0,lean,H,lean*.5,.24,.15,bark,8)],tips=[];
    const nb=4+(v%2);
    for(let i=0;i<nb;i++){const a=i/nb*6.283+rnd(-.4,.4),r=rnd(1.1,1.7),y1=H+rnd(.9,1.6),bxx=lean+Math.cos(a)*r,bzz=lean*.5+Math.sin(a)*r;
      tp.push(limb(lean,H-.25,lean*.5,bxx,y1,bzz,.12,.05,bark,6));tips.push([bxx,y1,bzz]);
      const a2=a+rnd(-.8,.8);tp.push(limb(bxx*.6+lean*.4,H+(y1-H)*.55,bzz*.6,bxx*.6+Math.cos(a2)*.9,y1+.5,bzz*.6+Math.sin(a2)*.9,.06,.03,bark,5));tips.push([bxx*.6+Math.cos(a2)*.9,y1+.5,bzz*.6+Math.sin(a2)*.9]);}
    tp.push(limb(lean,H-.2,lean*.5,lean*1.4,H+2.1,lean*.5,.13,.05,bark,6));tips.push([lean*1.4,H+2.2,lean*.5]);
    inst(merge(tp),matteMat,A.filter(p=>p[5]===v).map(p=>p.slice(0,5)));
    // yaprak kartları: çift yüzlü, normalleri taç merkezinden dışarı (yumuşak hacim)
    const cy=H+1.5,cards=[];
    const addCard=(px,py,pz,size,shade)=>{
      for(const flip of[0,1]){
        const g=new THREE.PlaneGeometry(size,size).toNonIndexed();g.userData.keepUv=true;
        _e.set(rnd(-.9,.9),rnd(0,6.283)+(flip?Math.PI:0),rnd(0,6.283));_q.setFromEuler(_e);
        if(flip){/* arka yüz aynı düzlemde */}
        _m.compose(_v.set(px,py,pz),_q,_one);
        if(flip){const base=cards[cards.length-1];const p=base.attributes.position.array.slice(),uv=base.attributes.uv.array.slice();
          const ng=new THREE.BufferGeometry(),np=new Float32Array(p.length),nu=new Float32Array(uv.length);
          for(let t=0;t<p.length/9;t++){for(let k=0;k<3;k++){const src=t*9+[0,2,1][k]*3,dst=t*9+k*3;np[dst]=p[src];np[dst+1]=p[src+1];np[dst+2]=p[src+2];const su=t*6+[0,2,1][k]*2,du=t*6+k*2;nu[du]=uv[su];nu[du+1]=uv[su+1];}}
          ng.setAttribute('position',new THREE.BufferAttribute(np,3));ng.setAttribute('uv',new THREE.BufferAttribute(nu,2));ng.setAttribute('normal',base.attributes.normal.clone());ng.setAttribute('color',base.attributes.color.clone());ng.userData.keepUv=true;cards.push(ng);continue;}
        g.applyMatrix4(_m);const p=g.attributes.position,nn=g.attributes.normal,cc=new Float32Array(p.count*3);
        for(let i=0;i<p.count;i++){let nx=p.getX(i)-lean,ny=p.getY(i)-cy+.9,nz=p.getZ(i);const l=Math.hypot(nx,ny,nz)||1;nn.setXYZ(i,nx/l,ny/l,nz/l);
          const k=shade*(.62+.5*clamp((p.getY(i)-H)/3.4,0,1));cc[i*3]=k*rnd(.92,1.08);cc[i*3+1]=k;cc[i*3+2]=k*rnd(.85,1.05);}
        g.setAttribute('color',new THREE.BufferAttribute(cc,3));cards.push(g);
      }
    };
    for(const t of tips)for(let k=0;k<5;k++)addCard(t[0]+rnd(-.75,.75),t[1]+rnd(-.35,.85),t[2]+rnd(-.75,.75),rnd(1.5,2.3),rnd(.85,1.1));
    for(let k=0;k<16;k++){const a=rnd(0,6.283),e=rnd(-.2,1.3),r=rnd(1.5,2.3);addCard(lean+Math.cos(a)*Math.cos(e)*r,cy+Math.sin(e)*r*.85,Math.sin(a)*Math.cos(e)*r,rnd(1.6,2.4),rnd(.9,1.15));}
    for(let k=0;k<7;k++)addCard(lean+rnd(-.8,.8),cy+rnd(-.7,.8),rnd(-.8,.8),rnd(1.8,2.4),.6);
    const im=inst(merge(cards),leafMat,A.filter(p=>p[5]===v).map(p=>p.slice(0,5)));im.customDepthMaterial=depthMat;
  }
})();

/* --- Duraklar, levhalar, üst geçitler --- */
(function stops(){
  const steel=0x364350,shelterL=[],glassL=[],gantL=[],overL=[],signL=[];
  const shelter=merge([bx(2.4,.08,7.8,0,2.66,0,steel),bx(2.5,.2,.1,0,2.55,3.9,steel),bx(2.5,.2,.1,0,2.55,-3.9,steel),bx(.1,.2,7.9,-1.2,2.55,0,0x2b5d9b),bx(.1,.2,7.9,1.2,2.55,0,steel),
    cyl(.05,.05,2.6,8,-.95,1.3,3.7,steel),cyl(.05,.05,2.6,8,-.95,1.3,-3.7,steel),cyl(.05,.05,2.6,8,1.0,1.3,3.7,steel),cyl(.05,.05,2.6,8,1.0,1.3,-3.7,steel),cyl(.05,.05,2.6,8,1.0,1.3,0,steel),
    cyl(.1,.1,.03,8,-.95,.015,3.7,steel),cyl(.1,.1,.03,8,-.95,.015,-3.7,steel),cyl(.1,.1,.03,8,1.0,.015,3.7,steel),cyl(.1,.1,.03,8,1.0,.015,-3.7,steel),
    bx(.46,.06,4.4,.55,.5,-.6,0x8a6a45),bx(.05,.3,4.4,.76,.82,-.6,0x8a6a45),bx(.06,.5,.4,.55,.25,1.3,steel),bx(.06,.5,.4,.55,.25,-2.5,steel),
    bx(.16,2.05,1.5,.15,1.28,3.72,steel),bx(.02,1.8,1.3,.06,1.3,3.72,LIGHT(0x9fc0e6,16)),bx(.02,1.8,1.3,.24,1.3,3.72,0x2b5d9b),
    cyl(.045,.055,4.5,8,-1.6,2.25,5.2,0x8a9096),bx(3.0,.86,.05,-.02,4.02,5.2,0xffffff)]);
  const glassG=merge([bx(.03,1.9,3.55,1.0,1.45,1.85),bx(.03,1.9,3.55,1.0,1.45,-1.85)]);
  const gantry=merge([cyl(.16,.2,9.9,8,-5.62,4.95,0,0x7d8389),cyl(.16,.2,9.9,8,5.9,4.95,0,0x7d8389),bx(11.7,.2,.2,.14,9.75,0,0x7d8389),bx(11.7,.2,.2,.14,8.5,0,0x7d8389),
    bx(.1,1.25,.1,-4.6,9.12,0,0x7d8389,0,0,.6),bx(.1,1.25,.1,4.7,9.12,0,0x7d8389,0,0,-.6),bx(.1,1.25,.1,-2.6,9.12,0,0x7d8389,0,0,-.6),bx(.1,1.25,.1,-.9,9.12,0,0x7d8389,0,0,.6),bx(5.9,1.65,.1,2.0,9.1,.14,0x666c72)]);
  // üst geçit: kiriş, korkuluk dikmeleri, basamaklı merdiven
  const blue=0x2a5c98,conc=0xaaa9a3,DY=8.3,ov=[bx(33,.55,3.2,-5.9,DY-.28,0,conc),bx(33,.3,.5,-5.9,DY-.7,1.2,0x8f8e88),bx(33,.3,.5,-5.9,DY-.7,-1.2,0x8f8e88),
    bx(.9,DY-.55,1.3,-6,(DY-.55)/2,0,conc),bx(1.5,.3,2.2,-6,DY-.75,0,0x8f8e88),bx(.8,DY-.55,1.7,10.4,(DY-.55)/2,0,conc),bx(.8,DY-.55,1.7,-22,(DY-.55)/2,0,conc)];
  for(const sz of[1.54,-1.54]){ov.push(bx(33,.07,.07,-5.9,DY+1.1,sz,blue),bx(33,.05,.05,-5.9,DY+.55,sz,blue),bx(33,.12,.1,-5.9,DY+.06,sz,blue));for(let x=-22.2;x<=10.5;x+=1.65)ov.push(bx(.06,1.1,.06,x,DY+.55,sz,blue));}
  const NS=30,run=.46,rise=DY/NS;
  for(const x of[10.4,-22]){
    for(let k=0;k<NS;k++)ov.push(bx(2,rise+.02,run+.02,x,DY-rise*(k+.5),1.7+run*(k+.5),conc));
    ov.push(bx(2,.25,NS*run+.3,x,DY/2-.38,1.7+NS*run/2,0x8f8e88,Math.atan2(DY,NS*run),0,0));
    for(const sx of[-.98,.98]){ov.push(bx(.06,.06,Math.hypot(DY,NS*run),x+sx,DY/2+1.05,1.7+NS*run/2,blue,Math.atan2(DY,NS*run),0,0));for(let k=0;k<NS;k+=3)ov.push(bx(.05,1.05,.05,x+sx,DY-rise*(k+.5)+.52,1.7+run*(k+.5),blue));}
  }
  const over=merge(ov);
  const zoneC=cvs(128,1024),zg=zoneC.getContext('2d');
  zg.strokeStyle='rgba(232,184,34,.95)';zg.lineWidth=7;zg.strokeRect(8,8,112,1008);
  zg.lineWidth=5;zg.beginPath();for(let y=30;y<1000;y+=60){zg.moveTo(14,y);zg.lineTo(114,y+30);zg.lineTo(14,y+60);}zg.stroke();
  zg.clearRect(16,400,96,224);zg.save();zg.translate(64,512);zg.scale(1,3.6);zg.fillStyle='rgba(232,184,34,.95)';zg.font='800 30px system-ui,Arial,sans-serif';zg.textAlign='center';zg.textBaseline='middle';zg.fillText('DURAK',0,1);zg.restore();
  const zi=zg.getImageData(0,0,128,1024),zd=zi.data;for(let i=3;i<zd.length;i+=4)if(zd[i]>0&&Math.random()<.2)zd[i]*=.45;zg.putImageData(zi,0,0);
  const zoneMat=new THREE.MeshStandardMaterial({map:ctex(zoneC),transparent:true,roughness:.8,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,depthWrite:false});
  for(let i=0;i<N;i++){
    const z=-stopS(i);
    const zp=new THREE.Mesh(new THREE.PlaneGeometry(3.1,ZONE*2),zoneMat);zp.rotation.x=-Math.PI/2;zp.position.set(3.55,.012,z);zp.receiveShadow=true;scene.add(zp);
    shelterL.push([8.05,.16,z]);
    const sm=new THREE.MeshStandardMaterial({map:textTex(TR(STOPS[i]),512,138,'#1f55a5','#ffffff',84,'#ffffff'),roughness:.6});
    for(const f of[1,-1]){const sg=new THREE.Mesh(new THREE.PlaneGeometry(2.9,.78),sm);sg.position.set(8.03,4.18,z+5.2+f*.03);if(f<0)sg.rotation.y=Math.PI;scene.add(sg);}
    if(i>0){
      const gz=z+150;gantL.push([0,0,gz]);
      const gp=new THREE.Mesh(new THREE.PlaneGeometry(5.7,1.48),nearFade(new THREE.MeshStandardMaterial({map:textTex(TR(STOPS[i])+'   150 m',1024,266,'#0d6b3f','#ffffff',150,'#ffffff'),roughness:.55})));
      gp.position.set(2.0,9.1,gz+.2);scene.add(gp);
    }
    if(i%2===1&&i<N-1)overL.push([0,0,z-95]);
  }
  inst(shelter,miscMat,shelterL);
  inst(glassG,new THREE.MeshStandardMaterial({color:lin(0x9fc6dd),roughness:.05,metalness:0,transparent:true,opacity:.3,envMapIntensity:1.6}),shelterL,false);
  inst(gantry,miscMat,gantL);inst(over,miscMat,overL);
})();

/* --- Araç modelleri --- */
const BLOB=(()=>{const c=cvs(64,128),g=c.getContext('2d'),gr=g.createRadialGradient(32,64,4,32,64,62);gr.addColorStop(0,'rgba(0,0,0,.6)');gr.addColorStop(.55,'rgba(0,0,0,.32)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,128);const t=new THREE.CanvasTexture(c);return new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,opacity:.42,fog:false});})();
function blob(g,w,l){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,l),BLOB);m.rotation.x=-Math.PI/2;m.position.y=.02;m.renderOrder=1;g.add(m);}
function wheels(ps,x,r,zf,zr,w,half){
  for(const sx of[-1,1])for(const z of[zf,zr]){
    ps.push(cyl(r,r,w,18,sx*x,r,z,0x0e0f10,0,0,Math.PI/2),cyl(r*.62,r*.62,w+.02,14,sx*x,r,z,0x9a9fa4,0,0,Math.PI/2),cyl(r*.5,r*.5,w+.03,14,sx*x,r,z,0x61676d,0,0,Math.PI/2),cyl(r*.16,r*.16,w+.05,8,sx*x,r,z,0xb9bdc1,0,0,Math.PI/2));
    ps.push(cyl(r*1.3,r*1.3,.03,20,sx*(half+.012),r+.02,z,0x0a0b0c,0,0,Math.PI/2));
  }
}
const plateMat=new THREE.MeshStandardMaterial({map:textTex('GEBZE · HAREM',512,96,'#ffffff','#10202e',62,'#10202e'),roughness:.5});
const routePlates=Object.fromEntries(Object.entries(ROUTES).map(([key,r])=>[
  key,textTex(TR(routeName(r)),512,96,'#142633','#f8d475',59,'#f8d475')
]));
const routePlate=key=>routePlates[key];
const numTex=['41 J 1453','41 M 0934','34 M 2710','34 KD 482','41 AB 771','34 TC 906','16 FR 318'].map(t=>nearFade(new THREE.MeshStandardMaterial({map:textTex(t,256,64,'#f4f4f4','#111111',44,'#1a3fa0'),roughness:.5})));
nearFade(plateMat);
const busPaints={};
function busPaint(hex,own){const k=hex+(own?'o':'');if(busPaints[k])return busPaints[k];const m=new THREE.MeshPhysicalMaterial({color:lin(hex),roughness:.45,metalness:.1,clearcoat:.8,clearcoatRoughness:.24,envMapIntensity:.75});return busPaints[k]=own?m:nearFade(m);}
// oyuncunun kendi aracı asla solmaz
const own={glass:S(0x0b1218,.1,0,{envMapIntensity:1.4}),misc:lightFlags(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.05})),chrome:S(0xdfe3e6,.14,1,{envMapIntensity:1.2}),plate:new THREE.MeshStandardMaterial({map:plateMat.map,roughness:.5}),num:new THREE.MeshStandardMaterial({map:numTex[0].map,roughness:.5})};
const chrome=nearFade(S(0xdfe3e6,.14,1,{envMapIntensity:1.2}));
// camın arkası: koltuklar ve yolcu başları dokuya çizilir; oyuncunun aracında yolcu sayısıyla güncellenir
function cabinTex(w,h,slots){
  const c=cvs(w,h),g=c.getContext('2d'),t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;
  const draw=n=>{
    const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#0b1016');gr.addColorStop(1,'#151c24');g.fillStyle=gr;g.fillRect(0,0,w,h);
    const sw=w/slots;
    for(let i=0;i<slots;i++){const x=sw*(i+.5);g.fillStyle='#1d242c';g.fillRect(x-sw*.3,h*.52,sw*.6,h*.5);g.fillRect(x-sw*.2,h*.4,sw*.4,h*.16);}
    for(let i=0;i<Math.min(n,slots);i++){const k=(i*7+3)%slots,x=sw*(k+.5)+((i*13)%5-2),sk=['#6e5646','#63493a','#77604f'][i%3],hr=['#120e0c','#21180f','#2e2116','#3c3a38'][i%4];
      g.fillStyle=['#3f2422','#1f3346','#253c2e','#322a40','#46381f'][i%5];g.fillRect(x-sw*.27,h*.62,sw*.54,h*.4);
      g.fillStyle=sk;g.beginPath();g.ellipse(x,h*.42,h*.15,h*.19,0,0,6.283);g.fill();
      g.fillStyle=hr;g.beginPath();g.ellipse(x,h*.36,h*.165,h*.15,0,Math.PI,6.283);g.fill();g.fillRect(x-h*.165,h*.33,h*.33,h*.07);}
    t.needsUpdate=true;
  };
  draw(0);return {t,draw};
}
function makeDolmus(body,stripe,ni,heads,mine){
  const g=new THREE.Group(),F=mine?(m=>m):nearFade,gM=mine?own.glass:glassMat,mM=mine?own.misc:miscMat,cM=mine?own.chrome:chrome;
  const paintG=merge([prof([[-2.5,.52],[-2.57,.95],[-2.58,1.6],[-2.53,2.1],[-2.44,2.3],[-2.25,2.41],[1.05,2.41],[1.32,2.36],[1.5,2.2],[2.12,1.5],[2.3,1.36],[2.52,1.3],[2.57,1.12],[2.57,.75],[2.5,.52]],2.05,.11),
    bx(2.105,.74,.12,0,1.87,1.28),bx(2.105,.74,.12,0,1.87,.08),bx(2.105,.74,.14,0,1.87,-1.02),bx(2.105,.09,3.75,0,2.255,.28),bx(2.105,.06,3.75,0,1.48,.28)]);
  mesh(paintG,busPaint(body,mine),g);
  mesh(prof([[-2.22,1.5],[-2.22,2.22],[1.62,2.22],[2.25,1.5]],2.085,0),gM,g);
  // cam arkası
  const rear=cabinTex(256,96,4),side=cabinTex(512,96,7);
  const cm=(t,r,e)=>F(new THREE.MeshStandardMaterial({map:t,roughness:r,metalness:0,envMapIntensity:e}));
  const rw=new THREE.Mesh(new THREE.PlaneGeometry(1.6,.56),cm(rear.t,.1,1.3));rw.position.set(0,1.9,2.75);g.add(rw);
  const sm_=cm(side.t,.6,.35);
  for(const sx of[-1,1]){const sw=new THREE.Mesh(new THREE.PlaneGeometry(3.5,.6),sm_);sw.position.set(sx*1.056,1.87,.2);sw.rotation.y=sx*Math.PI/2;g.add(sw);}
  // pencere dikmeleri camın önünde kalsın
  mesh(merge([bx(2.13,.64,.12,0,1.87,1.28),bx(2.13,.64,.12,0,1.87,.08),bx(2.13,.64,.14,0,1.87,-1.02),bx(2.13,.05,3.6,0,2.19,.2),bx(2.13,.05,3.6,0,1.55,.2)]),busPaint(body,mine),g,false);
  g.userData.setHeads=n=>{rear.draw(n);side.draw(n);};g.userData.setHeads(heads||0);
  const dk=0x15171a,rub=0x0d0e10;
  const ms=[bx(2.103,.19,4.96,0,1.24,-.02,stripe),bx(2.103,.05,4.96,0,1.1,-.02,stripe),
    bx(1.96,.3,4.7,0,.5,0,dk),
    bx(2.1,.2,.22,0,.56,2.68,0x26292d),bx(1.9,.035,.24,0,.675,2.68,0x35383c),bx(2.1,.26,.24,0,.6,-2.6,0x26292d),
    bx(1.0,.2,.05,0,1.0,-2.69,rub),bx(.42,.2,.07,-.72,1.03,-2.675,LIGHT(0xfff1cc)),bx(.42,.2,.07,.72,1.03,-2.675,LIGHT(0xfff1cc)),bx(.14,.12,.07,-1.0,1.03,-2.66,0xd9811f),bx(.14,.12,.07,1.0,1.03,-2.66,0xd9811f),
    bx(1.3,.15,1.75,0,2.55,.45,0xc9ccce),bx(1.1,.04,1.5,0,2.64,.45,0x9ea2a6),
    bx(.07,.05,.3,-1.1,1.72,-1.72,dk),bx(.07,.05,.3,1.1,1.72,-1.72,dk),bx(.06,.3,.18,-1.19,1.66,-1.84,dk),bx(.06,.3,.18,1.19,1.66,-1.84,dk),
    bx(.012,1.52,.035,1.04,1.27,-.4,rub),bx(.012,1.52,.035,1.04,1.27,.75,rub),bx(.012,.035,1.15,1.04,2.03,.175,rub),
    bx(.012,1.4,.03,-1.04,1.2,-.9,rub),
    bx(.025,.74,.03,0,1.15,2.7,rub),bx(1.74,.7,.03,0,1.9,2.705,rub),
    bx(.12,.07,.06,-.55,2.33,2.52,0xd9811f),bx(.12,.07,.06,.55,2.33,2.52,0xd9811f),
    cyl(.045,.045,.4,8,-.62,.34,2.55,0x55595d,Math.PI/2,0,0),
    bx(.3,.34,.03,-.86,.36,2.2,rub),bx(.3,.34,.03,.86,.36,2.2,rub),
    bx(.15,.1,.06,-.86,1.0,2.715,0xd9811f),bx(.15,.1,.06,.86,1.0,2.715,0xd9811f),bx(.15,.08,.06,-.86,1.47,2.71,0xdcdcdc),bx(.15,.08,.06,.86,1.47,2.71,0xdcdcdc),bx(.19,.6,.04,-.86,1.24,2.7,rub),bx(.19,.6,.04,.86,1.24,2.7,rub)];
  wheels(ms,.86,.38,-1.62,1.5,.27,1.025);
  mesh(merge(ms),mM,g);
  mesh(merge([bx(2.11,.03,.04,0,.685,2.795),bx(1.2,.03,.03,0,1.17,-2.7),bx(.22,.04,.04,.3,1.22,2.715)]),cM,g,false);
  const bl=F(new THREE.MeshStandardMaterial({color:lin(0x5a0c0c),emissive:new THREE.Color(1,.03,.02),emissiveIntensity:.5,roughness:.35}));
  mesh(merge([bx(.15,.3,.06,-.86,1.24,2.716),bx(.15,.3,.06,.86,1.24,2.716)]),bl,g,false);g.userData.bl=bl;
  const rb=new THREE.Mesh(new THREE.PlaneGeometry(1.3,.22),mine?own.plate:plateMat);rb.position.set(0,2.06,2.772);g.add(rb);
  const np=new THREE.Mesh(new THREE.PlaneGeometry(.54,.135),mine?own.num:numTex[ni||0]);np.position.set(0,.98,2.722);g.add(np);
  if(mine){
    const signMat=new THREE.MeshBasicMaterial({map:routePlate(save.route),toneMapped:false});
    rb.material=signMat;
    for(const side of [-1,1]){
      const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.85,.3),signMat);
      sign.position.set(side*1.07,1.34,.85);
      sign.rotation.y=side*Math.PI/2;
      g.add(sign);
    }
  }
  blob(g,2.5,5.9);
  const localMaterials=[rw.material,sm_,bl];
  if(mine)localMaterials.push(rb.material);
  g.userData.dispose=()=>{
    for(const child of g.children)child.geometry.dispose();
    for(const material of localMaterials)material.dispose();
    rear.t.dispose();side.t.dispose();
  };
  scene.add(g);return g;
}
const CARGEO={};
function carGeo(t){
  if(CARGEO[t])return CARGEO[t];
  let body,glass,extra=[],ms=[],zr,hl,tl;
  if(t==='sedan'||t==='taksi'){
    body=prof([[-2.1,.35],[-2.15,.75],[-2.0,.95],[-1.35,1.0],[-.85,1.42],[.45,1.42],[1.05,1.0],[1.95,.9],[2.15,.7],[2.1,.35]],1.78,.06);
    glass=prof([[-1.39,1.05],[-.96,1.4],[.56,1.4],[1.08,1.05]],1.795,0);extra=[bx(1.82,.42,.09,0,1.23,.22)];zr=2.2;hl=.82;tl=.84;
    if(t==='taksi')ms.push(bx(.5,.16,.22,0,1.56,.2,LIGHT(0xffeb9a)));
  }else if(t==='hatch'){
    body=prof([[-1.9,.35],[-1.95,.8],[-1.86,1.06],[-1.55,1.46],[.3,1.46],[.9,1.02],[1.75,.92],[1.95,.7],[1.9,.35]],1.74,.06);
    glass=prof([[-1.87,1.1],[-1.62,1.43],[.4,1.43],[.93,1.07]],1.755,0);extra=[bx(1.78,.42,.09,0,1.25,.55)];zr=2.0;hl=.8;tl=.9;
  }else{
    body=prof([[-2.15,.35],[-2.2,1.0],[-2.13,1.78],[-1.95,1.87],[.5,1.87],[1.22,1.22],[1.95,1.06],[2.15,.75],[2.1,.35]],1.82,.06);
    glass=merge([prof([[.05,1.28],[.05,1.8],[.62,1.8],[1.26,1.24]],1.835,0),bx(.6,.44,.06,-.36,1.5,2.255),bx(.6,.44,.06,.36,1.5,2.255)]);zr=2.26;hl=.9;tl=1.3;
    ms.push(bx(.02,1.2,.03,0,1.15,2.275,0x101214),bx(1.66,.02,.03,0,1.22,2.275,0x101214),bx(.16,.04,.04,.14,1.12,2.285,0x8d9196),bx(.1,.5,.05,-.84,1.3,2.27,LIGHT(0xb00a05)),bx(.1,.5,.05,.84,1.3,2.27,LIGHT(0xb00a05)));
  }
  wheels(ms,.78,.32,-1.3,1.25,.22,t==='van'?.91:t==='hatch'?.87:.89);
  ms.push(bx(.34,.13,.06,-.58,tl,zr,LIGHT(0xb00a05)),bx(.34,.13,.06,.58,tl,zr,LIGHT(0xb00a05)),bx(.36,.13,.06,-.58,hl,-zr+.02,LIGHT(0xfff1cc)),bx(.36,.13,.06,.58,hl,-zr+.02,LIGHT(0xfff1cc)),
    bx(1.7,.16,.1,0,.42,zr-.04,0x24272b),bx(1.7,.16,.1,0,.42,-zr+.06,0x24272b));
  return CARGEO[t]={paint:merge([body].concat(extra)),glass,misc:merge(ms),zr};
}
const carCols=[0xc9c9c7,0xc9c9c7,0x1d2126,0x80858b,0x80858b,0xa3211c,0x1e4d8c,0x565b63,0xb1b3b6,0x2f5d44,0x8c1f2a,0x275f9e,0xb9862a];
function makeCar(){
  const g=new THREE.Group(),r=Math.random(),t=r<.08?'taksi':r<.5?'sedan':r<.82?'hatch':'van';
  const cg=carGeo(t),c=t==='taksi'?0xe2b400:t==='van'&&Math.random()<.7?0xc9c9c7:carCols[(Math.random()*carCols.length)|0];
  mesh(cg.paint,paint(c),g);mesh(cg.glass,glassMat,g);mesh(cg.misc,miscMat,g);
  const np=new THREE.Mesh(new THREE.PlaneGeometry(.5,.12),numTex[3+((Math.random()*4)|0)]);np.position.set(0,.6,cg.zr+.035);g.add(np);
  blob(g,2.1,4.7);
  const shadow=g.children[g.children.length-1];
  g.userData.dispose=()=>{np.geometry.dispose();shadow.geometry.dispose();};
  scene.add(g);return g;
}

/* --- Yolcular: incelen uzuvlar, omuz, boyun, dirsekli el sallama --- */
const cloth=[0x9b352c,0x295f8c,0x2c7a4e,0x60427e,0xab5b26,0x34424f,0xb89c35,0xcbc7be,0x1f2227,0x7c2e4a].map(h=>S(h,.9));
const skins=[0xd9ab89,0xcb9a76,0xb98460],hairs=[0x1d1714,0x3a2a1e,0x6b4a2c,0x8d8a86];
const personGeo=[],foreGeo=[];
for(let v=0;v<8;v++){
  const sk=skins[v%3],scarf=v>=6,fem=v>=4,pants=[0x2a323c,0x3d4148,0x1c1e22,0x4a5a72][v%4],hip=fem?.15:.14;
  const ps=[limb(-.09,.9,0,-.1,.5,.01,.085,.062,pants),limb(-.1,.5,.01,-.1,.1,0,.06,.046,pants),limb(.09,.9,0,.1,.5,.01,.085,.062,pants),limb(.1,.5,.01,.1,.1,0,.06,.046,pants),
    bx(.1,.085,.25,-.1,.045,.045,0x151515),bx(.1,.085,.25,.1,.045,.045,0x151515),
    part(new THREE.CylinderGeometry(hip+.02,hip,.2,10).scale(1,1,.72),0,.94,0,pants),
    limb(0,1.42,0,0,1.52,.005,.05,.046,sk),sph(.125,0,1.64,.005,sk,.9,1.12,.98),
    limb(.265,1.1,0,.27,.86,.03,.042,.036,sk),sph(.045,.27,.81,.035,sk,.8,1.2,1)];
  if(scarf){const sc=[0x7c3a4a,0x2c5672][v%2];ps.push(sph(.15,0,1.655,-.02,sc,1,1.08,1.02),part(new THREE.CylinderGeometry(.09,.17,.18,10),0,1.47,-.005,sc));}
  else if(fem)ps.push(sph(.142,0,1.68,-.02,hairs[v%4],1,.95,1.05),part(new THREE.CylinderGeometry(.11,.13,.3,8).scale(1,1,.6),0,1.52,-.085,hairs[v%4]));
  else ps.push(sph(.137,0,1.685,-.018,hairs[v%4],1,.82,1.04));
  if(v%3===0)ps.push(bx(.09,.28,.32,.38,.78,0,0x3b2f26),limb(.3,1.36,0,.38,.92,0,.012,.012,0x3b2f26,4));
  personGeo.push(merge(ps));
  foreGeo.push(merge([limb(0,0,0,.02,.27,.02,.043,.036,sk),sph(.046,.02,.32,.02,sk,.8,1.25,1)]));
}
// gövde: omuzlu, bele doğru daralan; sallayan kolun üst kısmı omuzdan dışarı-yukarı
const torsoGeo=[0,1].map(f=>merge([part(new THREE.CylinderGeometry(f?.185:.21,f?.15:.165,.5,10).scale(1,1,.66),0,1.2,0),sph(.066,-.2,1.4,0,undefined,1,.8,.9),sph(.066,.2,1.4,0,undefined,1,.8,.9),
  part(new THREE.CylinderGeometry(.075,.2,.1,10).scale(1,1,.66),0,1.47,0),
  limb(.235,1.38,0,.265,1.1,0,.058,.046),limb(-.235,1.38,0,-.4,1.5,.03,.058,.048)]));
function makePerson(dest){
  const g=new THREE.Group(),v=(Math.random()*8)|0;
  mesh(personGeo[v],matteMat,g,true,false);mesh(torsoGeo[v>=4?1:0],cloth[(Math.random()*cloth.length)|0],g,true,false);
  const piv=new THREE.Group();piv.position.set(-.4,1.5,.03);mesh(foreGeo[v],matteMat,piv,true,false);g.add(piv);g.userData.arm=piv;
  const sc=rnd(.95,1.08);g.scale.set(sc,sc*rnd(.98,1.03),sc);g.rotation.y=rnd(-.2,.55);
  scene.add(g);return g;
}

/* Her bölge için yol kenarında küçük bir dükkân. */
{
  const shops=[
    {stop:1,offset:62,name:'ÇAYIROVA BÜFE',ink:'#264961',color:0x345d75},
    {stop:3,offset:57,name:'İÇMELER FIRINI',ink:'#984629',color:0xa35039},
    {stop:5,offset:55,name:'KARTAL ÇAY BAHÇESİ',ink:'#2a5548',color:0x387463},
    {stop:7,offset:62,name:'MALTEPE MANAV',ink:'#415a33',color:0x526b3a},
    {stop:9,offset:57,name:'BOSTANCI SİMİTÇİSİ',ink:'#883c39',color:0x9d4842},
    {stop:12,offset:57,name:'ÜSKÜDAR BÜFE',ink:'#284452',color:0x3e6476}
  ];
  for(const shop of shops){
    const z=-(stopS(shop.stop)+shop.offset), x=9.85;
    const parts=[
      bx(2.8,2.65,4.7,x,1.48,z,shop.color),
      bx(3.0,.16,4.95,x,2.87,z,0xd4cbb9),
      bx(.04,1.16,3.15,x-1.42,1.42,z,0x213442),
      bx(.38,.17,3.25,x-1.59,.79,z,0xccb593),
      bx(.045,.9,.06,x-1.45,1.42,z,0xc5b08f)
    ];
    for(let i=0;i<10;i++){
      parts.push(bx(1.0,.08,.36,x-1.82,2.06,z+(i-4.5)*.36,i%2?0xe9ddbc:shop.color,0,0,.18));
    }
    mesh(merge(parts),matteMat,null,false);
    const signMat=new THREE.MeshBasicMaterial({map:textTex(shop.name,512,96,shop.ink,'#fff2d7',60),toneMapped:false});
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(3.75,.63),signMat);
    sign.rotation.y=-Math.PI/2;
    sign.position.set(x-1.42,2.51,z);
    scene.add(sign);
  }
}

/* --- Ufuk: alçak tepeler, karşı kıyı silüeti --- */
const vnh=(x,y)=>{const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v);};
function vnoise(x,y){const xi=Math.floor(x),yi=Math.floor(y);let fx=x-xi,fy=y-yi;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);return (vnh(xi,yi)*(1-fx)+vnh(xi+1,yi)*fx)*(1-fy)+(vnh(xi,yi+1)*(1-fx)+vnh(xi+1,yi+1)*fx)*fy;}
function fbm2(x,y){let a=.5,f=1,s=0;for(let i=0;i<4;i++){s+=a*vnoise(x*f,y*f);f*=2.03;a*=.5;}return s;}
const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const hillMat=hazy(new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0}),.62,.8);
function hills(x0,x1,s0,s1,nx,ns,hf){
  const g=new THREE.PlaneGeometry(1,1,nx,ns),p=g.attributes.position,col=new Float32Array(p.count*3);
  const f1=lin(0x38553a),f2=lin(0x52694a),town=lin(0xa39d92),dry=lin(0x7d7b62);
  for(let i=0;i<p.count;i++){const u=p.getX(i)+.5,v=p.getY(i)+.5,x=x0+u*(x1-x0),sv=s0+v*(s1-s0);p.setXYZ(i,x,hf(x,sv),-sv);}
  g.computeVertexNormals();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),m=vnoise(x*.02,z*.02),m2=vnoise(x*.09+9,z*.09),m3=vnoise(x*.3+4,z*.3+2);
    const c=f1.clone().lerp(f2,m);c.lerp(dry,sstep(.6,.85,m2)*.4);c.lerp(town,sstep(.45,.6,m3)*sstep(.35,.6,m2)*.75);   // yamaçlarda yerleşim benekleri
    const k=.85+.25*m2;col[i*3]=c.r*k;col[i*3+1]=c.g*k;col[i*3+2]=c.b*k;
  }
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  const m=new THREE.Mesh(g,hillMat);m.frustumCulled=false;scene.add(m);return m;
}
hills(70,1500,-900,COAST,60,170,(x,sv)=>sstep(70,420,x)*(10+62*fbm2(x*.0021+3,sv*.0021))*(.5+.5*sstep(70,900,x))-.3);
hills(-1500,-90,-900,END-SEAS,56,150,(x,sv)=>sstep(-90,-420,x)*(6+44*fbm2(x*.0024+11,sv*.0024+4))*sstep(END-SEAS,END-SEAS-260,sv)-.3);
// karşı kıyı: iki katman silüet (tepe çizgisi, yapılar, kubbe ve minareler), pusla renklenir
const backdrops=[];
function backdropTint(t){const fog=scene.fog.color;backdrops.forEach(b=>b.mat.color.copy(lin(b.base)).lerp(lin(t.zen),.25).lerp(fog,b.haze));}
(function backdrop(){
  function layer(seed,amp,blocks,mosques){
    const W=4096,H=256,c=cvs(W,H),g=c.getContext('2d');g.fillStyle='#fff';
    const top=x=>H-28-amp*(.5*Math.sin(x*.0019+seed)+.3*Math.sin(x*.0047+seed*2.1)+.2*Math.sin(x*.011+seed*.7)+1)*.5*H/100;
    g.beginPath();g.moveTo(0,H);for(let x=0;x<=W;x+=4)g.lineTo(x,top(x));g.lineTo(W,H);g.fill();
    let sr=seed*9301+49297;const rr=()=>{sr=(sr*9301+49297)%233280;return sr/233280;};
    for(let i=0;i<blocks;i++){const x=rr()*W,w=4+rr()*14,h=4+rr()*rr()*26;g.fillRect(x,top(x)-h+3,w,h+4);}
    for(let i=0;i<mosques;i++){const x=200+rr()*(W-400),y=top(x)+2,s=.8+rr()*.9;
      g.beginPath();g.arc(x,y-9*s,13*s,Math.PI,0);g.fill();g.fillRect(x-17*s,y-10*s,34*s,12*s);g.beginPath();g.arc(x-15*s,y-7*s,6*s,Math.PI,0);g.arc(x+15*s,y-7*s,6*s,Math.PI,0);g.fill();
      for(const mx of[-24,24]){g.fillRect(x+mx*s-1.3*s,y-46*s,2.6*s,48*s);g.beginPath();g.moveTo(x+mx*s-2.2*s,y-46*s);g.lineTo(x+mx*s,y-58*s);g.lineTo(x+mx*s+2.2*s,y-46*s);g.fill();g.fillRect(x+mx*s-2.2*s,y-33*s,4.4*s,2*s);}}
    if(seed<2){const x=W*.62,y=top(x)+2;g.fillRect(x-7,y-46,14,48);g.beginPath();g.moveTo(x-8.5,y-46);g.lineTo(x,y-70);g.lineTo(x+8.5,y-46);g.fill();g.fillRect(x-9,y-40,18,3);}   // kule
    const t=new THREE.CanvasTexture(c);t.anisotropy=ANI;return t;
  }
  [[1.3,34,520,7,END+1750,0x55606a,.62,300],[4.1,58,260,3,END+2350,0x66727c,.8,380]].forEach(L=>{
    const mat=new THREE.MeshBasicMaterial({map:layer(L[0],L[1],L[2],L[3]),transparent:true,alphaTest:.5,fog:false,color:0x808080});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(6400,L[7]),mat);m.position.set(-700,L[7]/2-34,-L[4]);m.frustumCulled=false;scene.add(m);
    backdrops.push({mat,base:L[5],haze:L[6]});
  });
})();

/* --- Harem: alt geçit, meydan, terminal saçağı, rıhtım, deniz, feribot --- */
const seaU={uT:{value:0}};
const seaMat=new THREE.MeshStandardMaterial({color:lin(0x0a3040),roughness:.09,metalness:0,envMapIntensity:1.3});
patch(seaMat,sh=>{
  sh.uniforms.uT=seaU.uT;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSeaP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvSeaP=(modelMatrix*vec4(transformed,1.0)).xyz;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vSeaP;uniform float uT;vec2 seaG=vec2(0.0);float seaFoam=0.0;\nfloat sh2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\nfloat sn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sh2(i),sh2(i+vec2(1.,0.)),f.x),mix(sh2(i+vec2(0.,1.)),sh2(i+vec2(1.,1.)),f.x),f.y);}\n#define LAND0 '+(END-SEAS+.4).toFixed(1)+'\n#define LAND1 '+(COAST+.4).toFixed(1))
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{
  vec2 p=vSeaP.xz;float dist=length(vSeaP-cameraPosition);vec2 gs=seaG;
  vec3 nw=normalize(vec3(-gs.x,1.,-gs.y));
  normal=normalize((viewMatrix*vec4(nw,0.)).xyz);
}`)
    .replace('#include <color_fragment>',`#include <color_fragment>
{
  float sS=-vSeaP.z;if(sS<LAND0||(vSeaP.x>-40.4&&sS<LAND1))discard;
  vec2 p=vSeaP.xz;float dist=length(vSeaP-cameraPosition);vec2 gs=vec2(0.);
  #define WV(dx,dz,k,sp,a) {float ph=dot(vec2(dx,dz),p)*k+uT*sp;gs+=vec2(dx,dz)*(k*a*cos(ph))/(1.+dist*k*.03);}
  WV(.8,.6,.2,.8,.45) WV(-.35,.94,.37,1.2,.26) WV(.96,-.28,.83,1.8,.11) WV(.5,.87,1.6,2.5,.06) WV(-.72,.69,2.9,3.3,.034) WV(.12,-.99,5.1,4.4,.02) WV(.6,-.8,8.3,5.6,.012) WV(-.9,-.44,13.,7.,.007)
  seaG=gs;
  // kıyıya uzaklık
  float dA=sS-LAND0;float dB=length(vec2(max(-40.4-vSeaP.x,0.),max(sS-LAND1,0.)));float dS=min(dA,dB);
  float nearK=smoothstep(220.,50.,dist);float shallow=smoothstep(13.,0.,dS)*nearK;
  // sığ suda dip, dalga eğimiyle kırılarak görünür
  vec2 rp=p+gs*3.5;float bed=.55+.45*sn2(rp*.35)+.25*sn2(rp*1.3);
  vec3 shal=mix(vec3(.012,.085,.1),vec3(.03,.16,.16),bed);
  diffuseColor.rgb=mix(diffuseColor.rgb,shal,shallow*.8);
  // köpük: kıyıya vuran bantlar + dağınık köpük
  float band=sin(dS*1.5-uT*1.4+sn2(p*.3)*4.);float fo=smoothstep(.6,1.,band)*smoothstep(6.,1.,dS)*.7;
  fo=max(fo,smoothstep(1.6,.2,dS+sn2(p*1.7+uT*.3)*1.2));fo*=(.5+.5*sn2(p*4.+uT*.6))*nearK;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.9),clamp(fo,0.,1.));seaFoam=clamp(fo,0.,1.);
}`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.9,seaFoam);');
});
hazy(seaMat,.34,.55);
(function harem(){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(12000,12000),seaMat);m.rotation.x=-Math.PI/2;m.position.set(-800,-1.3,-(END+900));m.frustumCulled=false;m.receiveShadow=true;scene.add(m);
  const conc=0xa5a49e,dk=0x77766f,wallMat=S(0x9a9992,.95);
  // rampa yan duvarları (üçgen) ve orta duvar
  const tri=new THREE.Shape();tri.moveTo(RAMP0,0);tri.lineTo(RAMP1+16,0);tri.lineTo(RAMP1+16,-DEPTH-.3);tri.lineTo(RAMP1,-DEPTH-.3);tri.closePath();
  const wall=(x,th)=>{const g=new THREE.ExtrudeGeometry(tri,{depth:th,bevelEnabled:false});g.translate(0,0,-th/2);g.rotateY(Math.PI/2);const w=mesh(g,wallMat);w.position.x=x;return w;};
  wall(5.45,.4);wall(-17.45,.4);wall(-6,1.5);
  // meydan döşemesi (tünel tavanı) ve alın
  const deck=merge([bx(23.5,.9,COAST-RAMP1,-6,-.45,-(RAMP1+COAST)/2,conc),bx(23.5,.5,.5,-6,.25,-(RAMP1+.25),dk),bx(10.5,.06,.3,0,-.93,-(RAMP1-.05),LIGHT(0xffe2a8,16)),bx(10.5,.06,.3,-12,-.93,-(RAMP1-.05),LIGHT(0xffe2a8,16))]);
  mesh(deck,miscMat);
  // tünel içi: derinleştikçe kararan perdeler, sonunda siyah
  const cur=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.42,depthWrite:false,fog:false});
  for(let k=0;k<5;k++){const p=new THREE.Mesh(new THREE.PlaneGeometry(22.5,4.4),cur);p.position.set(-6,-DEPTH+2.15,-(RAMP1+1.4+k*1.5));p.renderOrder=3+k;scene.add(p);}
  const back=new THREE.Mesh(new THREE.PlaneGeometry(22.5,4.4),new THREE.MeshBasicMaterial({color:0x000000,fog:false}));back.position.set(-6,-DEPTH+2.15,-(RAMP1+9));scene.add(back);
  // rampa kenarı korkulukları
  const rl=[],post=new THREE.BoxGeometry(.07,1.05,.07),railM=S(0x2f3b46,.6,.4);
  for(let q=RAMP0;q<RAMP1+1;q+=2.3){rl.push([5.42,.7,-q]);rl.push([-17.42,.7,-q]);}
  for(let x=-17;x<5.3;x+=2.3)rl.push([x,.75,-(RAMP1+.3)]);
  for(let q=END-SEAS+2;q<COAST-1;q+=2.5)rl.push([-39.6,.55,-q]);
  for(let x=-39;x<60;x+=2.5)rl.push([x,.55,-(COAST-.5)]);
  inst(post,railM,rl);
  const bar=(w,d,x,z)=>mesh(new THREE.BoxGeometry(w,.07,d),railM).position.set(x,1.22,z);
  bar(.09,RAMP1-RAMP0,5.42,-(RAMP0+RAMP1)/2);bar(.09,RAMP1-RAMP0,-17.42,-(RAMP0+RAMP1)/2);bar(22.6,.09,-6,-(RAMP1+.3));
  mesh(new THREE.BoxGeometry(.09,.07,COAST-END+SEAS),railM).position.set(-39.6,1.08,-(END-SEAS+COAST)/2);
  mesh(new THREE.BoxGeometry(100,.07,.09),railM).position.set(10.4,1.08,-(COAST-.5));
  // rıhtım duvarı + köpük şeridi
  const quay=S(0x8e8c84,.95),foam=new THREE.MeshBasicMaterial({color:0xdfe9ec,transparent:true,opacity:.55,fog:false,depthWrite:false});
  mesh(new THREE.BoxGeometry(.8,2.4,COAST-END+SEAS),quay).position.set(-40.4,-1,-(END-SEAS+COAST)/2);
  mesh(new THREE.BoxGeometry(1560,2.4,.8),quay).position.set(-820,-1,-(END-SEAS+.4));
  mesh(new THREE.BoxGeometry(1641,2.4,.8),quay).position.set(780,-1,-(COAST+.4));
  // terminal saçağı: kolonlar, çatı, tabela, peronda bekleyen dolmuşlar
  const z0=RAMP1+6,cx=25,steel=0x364350;
  const ps=[bx(30,.28,34,cx,5.9,-(z0+17),0xd0d2d2),bx(30.4,.7,.3,cx,5.75,-(z0-.1),0x1f55a5),bx(30.4,.7,.3,cx,5.75,-(z0+34.1),0x1f55a5),bx(.3,.7,34.4,cx-15.1,5.75,-(z0+17),0x1f55a5),bx(.3,.7,34.4,cx+15.1,5.75,-(z0+17),0x1f55a5)];
  for(const x of[cx-13,cx,cx+13])for(const dz of[2,17,32]){ps.push(cyl(.22,.26,5.8,10,x,2.9,-(z0+dz),0xc3c5c5),bx(.9,.14,.9,x,.07,-(z0+dz),dk));}
  for(const x of[cx-9,cx-2.5,cx+4,cx+10.5])ps.push(bx(.5,.16,24,x,.08,-(z0+17),0x9a9992));                          // peron bordürleri
  ps.push(bx(4.4,2.7,3.2,cx+11.6,1.35,-(z0+30),0xd9d5cb),bx(4.6,.16,3.6,cx+11.6,2.78,-(z0+30),0x1f55a5),bx(2.4,1.1,.05,cx+11.6,1.55,-(z0+28.38),0x0d1318),bx(4.4,.5,.06,cx+11.6,2.42,-(z0+28.37),LIGHT(0xfff1cc,16)));   // bilet gişesi
  for(const x of[cx-13,cx+13]){ps.push(bx(.1,.42,.1,x,.21,-(z0+9),steel),bx(.1,.42,.1,x,.21,-(z0+11),steel),bx(.5,.06,2.4,x,.45,-(z0+10),0x8a6a45));}
  mesh(merge(ps),miscMat);
  const sg=new THREE.Mesh(new THREE.PlaneGeometry(11,1.7),new THREE.MeshStandardMaterial({map:textTex('HAREM',1024,160,'#1f55a5','#ffffff',128,'#ffffff'),roughness:.5}));
  sg.position.set(cx,7.1,-(z0-.3));scene.add(sg);
  for(const p of[[cx-12.4,7.1],[cx+12.4,7.1]])mesh(new THREE.BoxGeometry(.12,1.4,.12),S(steel,.6,.4)).position.set(p[0],6.6,-(z0-.3));
  [[0x3f9fd6,0xf2f2f0,4,3],[0xcfcfcc,0xb52f2b,5,5],[0x3f9fd6,0xf2f2f0,6,2]].forEach((b,i)=>{const d=makeDolmus(b[0],b[1],b[2],b[3]);d.position.set(cx-5.8+i*6.5,.02,-(z0+14+i*1.5));d.rotation.y=Math.PI;});
  // feribot
  const fb=merge([bx(64,5,13,0,1.2,0,0xe8e8e4),bx(64.2,1.6,13.2,0,-.6,0,0x1c2c3c),bx(64.2,.35,13.2,0,.4,0,0xb8322b),bx(40,3,10.5,-2,5.2,0,0xf0f0ec),bx(40.2,1,10.7,-2,5.3,0,0x1b2732),bx(14,2.6,8,-8,8,0,0xf0f0ec),bx(14.2,.9,8.2,-8,8.2,0,0x1b2732),
    bx(64.3,.7,13.3,0,2.3,0,0x1b2732),bx(40.3,.5,10.8,-2,4.3,0,0x25313c),bx(30,.25,10.9,-2,6.5,0,0xc9a227),cyl(1.4,1.7,4.4,12,4,9.4,0,0xb8322b),cyl(1.45,1.45,.9,12,4,11.2,0,0x15181b),bx(.12,4,.12,-12,11,0,0x3a3d41)]);
  const ferry=mesh(fb,miscMat);ferry.position.set(-190,-1.2,-(END+250));ferry.rotation.y=.5;
})();

/* --- Parçacıklar: egzoz dumanı, fren tozu --- */
const PMAX=260,pPos=new Float32Array(PMAX*3),pDat=new Float32Array(PMAX*4),pList=[];let pHead=0;
for(let i=0;i<PMAX;i++)pList.push({life:0,age:1,vx:0,vy:0,vz:0,ph:0});
const pGeo=new THREE.BufferGeometry();pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3));pGeo.setAttribute('aD',new THREE.BufferAttribute(pDat,4));
const pMat=pMatRef=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uS:{value:600},uCol:{value:new THREE.Color(1,1,1)}},
  vertexShader:'attribute vec4 aD;varying vec4 vD;uniform float uS;void main(){vD=aD;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=aD.y*(aD.w>4.?1.:1.+aD.x*3.2)*uS/max(-mv.z,.2);}',
  fragmentShader:`varying vec4 vD;uniform vec3 uCol;
float ph(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float pn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ph(i),ph(i+vec2(1.,0.)),f.x),mix(ph(i+vec2(0.,1.)),ph(i+vec2(1.,1.)),f.x),f.y);}
void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.;
  if(vD.w>4.){float a=smoothstep(1.,.0,r)*(1.-vD.x);if(a<.02)discard;gl_FragColor=vec4(mix(vec3(1.,.35,.06),vec3(1.,.85,.4),a)*9.*a,a);return;}
  float n=pn(q*5.+vD.w*37.)*.6+pn(q*11.+vD.w*11.)*.4;
  float a=smoothstep(1.,.25,r+(n-.5)*.7)*vD.z*(1.-vD.x)*(1.-vD.x)*smoothstep(0.,.08,vD.x);if(a<.004)discard;gl_FragColor=vec4(uCol*vD.w*(.8+.4*n),a);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`});
const pPts=new THREE.Points(pGeo,pMat);pPts.frustumCulled=false;pPts.renderOrder=20;scene.add(pPts);
function emit(x,y,z,vx,vy,vz,life,size,alpha,shade){
  const i=pHead;pHead=(pHead+1)%PMAX;const q=pList[i];q.life=life;q.age=0;q.vx=vx;q.vy=vy;q.vz=vz;q.ph=Math.random()*6.283;
  pPos[i*3]=x;pPos[i*3+1]=y;pPos[i*3+2]=z;pDat[i*4]=0;pDat[i*4+1]=size;pDat[i*4+2]=alpha;pDat[i*4+3]=shade;
}
function stepParticles(dt,t){
  for(let i=0;i<PMAX;i++){const q=pList[i];if(q.age>=1){pDat[i*4+2]=0;continue;}
    q.age+=dt/q.life;const sp=pDat[i*4+3]>4,tb=sp?0:Math.sin(t*3.1+q.ph)*.6;
    pPos[i*3]+=(q.vx+tb)*dt;pPos[i*3+1]+=q.vy*dt;pPos[i*3+2]+=q.vz*dt;
    if(sp){q.vy-=14*dt;if(pPos[i*3+1]<.05){pPos[i*3+1]=.05;q.vy=Math.abs(q.vy)*.35;}}else{q.vx*=1-1.8*dt;q.vz*=1-1.8*dt;q.vy+=.5*dt;}
    pDat[i*4]=Math.min(1,q.age);}
  pGeo.attributes.position.needsUpdate=true;pGeo.attributes.aD.needsUpdate=true;
}

/* --- Görüntü işleme (HDR): parlama, yatay ışık çizgisi, gökyüzünden süzülen güneş ışınları, ton eşleme --- */
const fsCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),fsScene=new THREE.Scene(),fsQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),null);fsQuad.frustumCulled=false;fsScene.add(fsQuad);
const FSV='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const fsMat=(fs,u)=>new THREE.ShaderMaterial({vertexShader:FSV,fragmentShader:fs,uniforms:u,depthTest:false,depthWrite:false,toneMapped:false});
// rgb: eşik üstü parlaklık; a: gökyüzü pikseli × güneşe yakınlık (ışın kaynağı; binalar ve araçlar ışını keser)
const mBright=fsMat(`uniform sampler2D t;uniform vec2 sunUv;uniform float asp;varying vec2 vUv;
void main(){vec4 c=texture2D(t,vUv);float l=max(c.r,max(c.g,c.b));vec3 b=c.rgb*smoothstep(3.1,6.,l);b=min(b,vec3(24.));
  vec2 dd=(vUv-sunUv)*vec2(asp,1.);float prox=smoothstep(.75,0.,length(dd));
  float skyL=min(dot(c.rgb,vec3(.3,.6,.1)),6.);gl_FragColor=vec4(b,(1.-clamp(c.a,0.,1.))*skyL*prox*prox);}`,{t:{value:null},sunUv:{value:new THREE.Vector2(.5,.8)},asp:{value:1}});
const mBlur=fsMat('uniform sampler2D t;uniform vec2 d;varying vec2 vUv;void main(){vec4 c=texture2D(t,vUv)*.2;c+=(texture2D(t,vUv+d)+texture2D(t,vUv-d))*.17;c+=(texture2D(t,vUv+d*2.)+texture2D(t,vUv-d*2.))*.115;c+=(texture2D(t,vUv+d*3.)+texture2D(t,vUv-d*3.))*.07;c+=(texture2D(t,vUv+d*4.)+texture2D(t,vUv-d*4.))*.045;gl_FragColor=c;}',{t:{value:null},d:{value:new THREE.Vector2()}});
const mRays=fsMat('uniform sampler2D t;uniform vec2 sunUv;varying vec2 vUv;void main(){vec2 dl=(vUv-sunUv)*(.94/44.);vec2 uv=vUv;float a=0.;float w=1.;for(int i=0;i<44;i++){uv-=dl;a+=texture2D(t,uv).a*w;w*=.962;}gl_FragColor=vec4(vec3(a/22.),1.);}',{t:{value:null},sunUv:{value:new THREE.Vector2(.5,.8)}});
const mComp=fsMat(`uniform sampler2D tMain,tBloom,tStreak,tRays;uniform float ray,expo,blur;uniform vec3 sunC,grade;varying vec2 vUv;
vec3 fit(vec3 v){vec3 a=v*(v+.0245786)-.000090537;vec3 b=v*(.983729*v+.4329510)+.238081;return a/b;}
vec3 aces(vec3 c){const mat3 I=mat3(vec3(.59719,.07600,.02840),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));const mat3 O=mat3(vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));
  c*=expo/.6;c=I*c;c=fit(c);c=O*c;return clamp(c,0.,1.);}
void main(){vec3 c=texture2D(tMain,vUv).rgb;
  if(blur>.001){ // hız bulanıklığı: kenarlara doğru artan radyal iz, ortası net
    vec2 dv=vUv-vec2(.5,.56);float k=blur*smoothstep(.3,.8,length(dv*vec2(1.,.75)));
    c=(c+texture2D(tMain,vUv-dv*k).rgb+texture2D(tMain,vUv-dv*k*2.).rgb+texture2D(tMain,vUv-dv*k*3.).rgb+texture2D(tMain,vUv-dv*k*4.).rgb)*.2;}
  c+=texture2D(tBloom,vUv).rgb*.09+texture2D(tStreak,vUv).rgb*vec3(.55,.75,1.)*.05;
  c+=texture2D(tRays,vUv).r*sunC*ray;
  c=aces(c);
  c=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  // renk ayarı: doygunluk, kontrast, gölgede serin / ışıkta sıcak ton
  float lm=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(lm),c,grade.x);c=(c-.5)*grade.y+.5;
  c+=grade.z*vec3(.035,.008,-.04)*smoothstep(.3,.9,lm)-grade.z*vec3(.02,.0,-.03)*(1.-smoothstep(.0,.45,lm));c=clamp(c,0.,1.);
  float v=smoothstep(1.3,.4,length((vUv-.5)*vec2(1.05,1.2)));c*=mix(.84,1.,v);
  gl_FragColor=vec4(c,1.);}`,{tMain:{value:null},tBloom:{value:null},tStreak:{value:null},tRays:{value:null},ray:{value:.5},expo:{value:1},blur:{value:0},grade:{value:new THREE.Vector3(1.1,1.06,.5)},sunC:{value:new THREE.Color(1,1,1)}});
let rtMain=null,rtA=null,rtB=null,rtC=null,rtD=null,rtE=null,rtF=null,postChecked=false;
function postSize(){
  const sz=renderer.getDrawingBufferSize(new THREE.Vector2()),w=sz.x,h=sz.y,qw=Math.max(8,w>>2),qh=Math.max(8,h>>2);
  [rtMain,rtA,rtB,rtC,rtD,rtE,rtF].forEach(r=>r&&r.dispose());
  rtMain=new THREE.WebGLMultisampleRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,type:THREE.HalfFloatType});rtMain.samples=4;
  const q=()=>new THREE.WebGLRenderTarget(qw,qh,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,format:THREE.RGBAFormat,type:THREE.HalfFloatType});
  rtA=q();rtB=q();rtC=q();rtD=q();rtE=q();rtF=q();POST.qw=qw;POST.qh=qh;postChecked=false;
}
function pass(mat,target){fsQuad.material=mat;renderer.setRenderTarget(target);renderer.render(fsScene,fsCam);}
const _sp=new THREE.Vector3(),_cf=new THREE.Vector3(),_wh=new THREE.Color(1,1,1);
function drawFrame(){
  if(!POST.on||!rtMain){renderer.setRenderTarget(null);renderer.render(scene,cam);return;}
  renderer.setRenderTarget(rtMain);
  if(!postChecked){postChecked=true;const gl=renderer.getContext();renderer.render(scene,cam);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){setPost(false);renderer.setRenderTarget(null);renderer.render(scene,cam);return;}}
  else renderer.render(scene,cam);
  _sp.copy(cam.position).addScaledVector(sunDir,1000).project(cam);cam.getWorldDirection(_cf);
  const front=clamp(_cf.dot(sunDir)*2.4-.5,0,1),su=_sp.x*.5+.5,sv=_sp.y*.5+.5;
  mBright.uniforms.t.value=rtMain.texture;mBright.uniforms.sunUv.value.set(su,sv);mBright.uniforms.asp.value=cam.aspect;pass(mBright,rtA);
  mBlur.uniforms.t.value=rtA.texture;mBlur.uniforms.d.value.set(1.3/POST.qw,0);pass(mBlur,rtB);
  mBlur.uniforms.t.value=rtB.texture;mBlur.uniforms.d.value.set(0,1.3/POST.qh);pass(mBlur,rtC);
  mBlur.uniforms.t.value=rtB.texture;mBlur.uniforms.d.value.set(5/POST.qw,0);pass(mBlur,rtD);
  mRays.uniforms.t.value=rtC.texture;mRays.uniforms.sunUv.value.set(su,sv);pass(mRays,rtE);
  mBlur.uniforms.t.value=rtE.texture;mBlur.uniforms.d.value.set(1/POST.qw,1/POST.qh);pass(mBlur,rtF);
  const u=mComp.uniforms;u.tMain.value=rtMain.texture;u.tBloom.value=rtC.texture;u.tStreak.value=rtD.texture;u.tRays.value=rtF.texture;u.ray.value=POST.rays*front;u.expo.value=POST.exp;u.blur.value=POST.blur||0;u.grade.value.set(POST.grade[0],POST.grade[1],POST.grade[2]);u.sunC.value.copy(skyU.sunCol.value).lerp(_wh,.3);
  pass(mComp,null);
}
function refreshMaterials(){scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});skyMat.needsUpdate=true;}
function setPost(on){
  const gl=renderer.getContext();
  const ok=on&&renderer.capabilities.isWebGL2&&!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
  const changed=ok!==POST.on;POST.on=ok;
  renderer.toneMapping=ok?THREE.NoToneMapping:THREE.ACESFilmicToneMapping;
  if(ok)postSize();
  else {
    renderer.setRenderTarget(null);
    for(const target of [rtMain,rtA,rtB,rtC,rtD,rtE,rtF])target?.dispose();
    rtMain=rtA=rtB=rtC=rtD=rtE=rtF=null;
  }
  if(changed)refreshMaterials();
}
postReady=true;
function applyQuality(level){
  DPR=Math.min(window.devicePixelRatio||1,level==='low'?1:level==='high'?2:(liteGPU?1.25:1.75));
  renderer.setPixelRatio(DPR);
  const shadowSize=level==='high'?2048:1024;
  if(sun.shadow.mapSize.x!==shadowSize){
    sun.shadow.map?.dispose();
    sun.shadow.map=null;
    sun.shadow.mapSize.set(shadowSize,shadowSize);
  }
  sun.castShadow=level!=='low';
  setPost(renderer.capabilities.isWebGL2&&(level==='high'||(level==='auto'&&!liteGPU)));
  resize();
}
applyQuality(save.quality);
