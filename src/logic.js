/* ---------- Oyun durumu ---------- */
const G={tod:null,state:'menu',t:0,W:[],C:[],R:[],O:[],P:null,earn:0,carried:0,compl:0,finished:0,shake:0,count:0};
const input={brake:false};
let toastT=0;
function toast(msg,ms){const el=$('toast');el.textContent=msg;el.classList.add('on');toastT=(ms||1400)/1000;}
function fl(msg){const d=document.createElement('div');d.className='fl';d.textContent=msg;d.style.left=(50+rnd(-12,12))+'%';document.body.appendChild(d);setTimeout(()=>d.remove(),1000);}
function clearRun(){
  for(const group of [G.W,G.C,G.R,G.O,G.P?[G.P]:[]]){
    for(const {g} of group){
      scene.remove(g);
      g.userData.dispose?.();
    }
  }
  toastT=0;
  $('toast').classList.remove('on');
  G.W=[];G.C=[];G.R=[];G.O=[];G.P=null;
}
function addWaiting(s,from){
  const left=G.route.last-from,dest=from+1+Math.min(left-1,Math.floor(Math.pow(Math.random(),1.5)*left));
  for(let k=0;k<12&&G.W.some(w=>Math.abs(w.s-s)<.8);k++)s+=.85;
  const g=makePerson(dest);g.position.set(rnd(6.1,6.9),.16,-s);
  G.W.push({s,from,dest,g,gone:false,ph:Math.random()*6,rv:Math.random()<.55});
}
function newRun(){
  clearRun();
  G.route=ROUTES[save.route];
  G.start=stopS(G.route.first);G.finish=stopS(G.route.last);
  setTOD(G.route.tod??save.sefer);
  G.remaining=G.route.seconds;G.earn=0;G.carried=0;G.compl=0;G.finished=0;G.shake=0;G.t=0;
  G.collisions=0;G.endShown=false;G.camX=LX[2];G.labelT=0;
  input.brake=false;
  $('bBrake').classList.remove('dn');
  const livery=PAINTS[save.paint];
  const hard=Math.min(save.sefer,8);
  G.P={s:G.start,x:LX[2],lane:2,from:2,v:0,len:BUS,pass:[],passed:G.route.first,bt:0,inv:0,horn:0,full:0,bell:-1,g:makeDolmus(livery.body,livery.stripe,0,0,true)};
  const rc=[[0xd9d4c2,0x2a6a3c,-12,1,25.4,1],[0xcfcfcc,0xb52f2b,-30,1,24.4,2]];
  for(const r of rc)G.R.push({s:G.start+r[2],x:LX[r[3]],lane:r[3],v:0,cr:r[4]+hard*.45,len:BUS,load:0,cap:9,stop:0,next:G.route.first+1,did:false,patient:r[5]===2,fin:false,lc:0,g:makeDolmus(r[0],r[1],r[5],3),bl:0,hd:-1});
  for(let i=G.route.first;i<G.route.last;i++){
    const departure=i===G.route.first;
    const k=departure?4:2+((Math.random()*3)|0);
    const off=departure?0:rnd(-3,3);for(let j=0;j<k;j++)addWaiting(stopS(i)+off+(j-(k-1)/2)*1.15+rnd(-.12,.12),i);
    const m=2+((Math.random()*2)|0);
    for(let j=0;j<m;j++)addWaiting(stopS(i)+rnd(60,SEG-70),i);
  }
  let s=G.start+70;
  const spacing=G.route===ROUTES.evening?.85:1;
  while(s<G.finish-30){
    const r=Math.random(),lane=r<.42?0:r<.84?1:2,v0=lane===0?rnd(15,18):lane===1?rnd(12,15):rnd(9,12);
    G.C.push({s,x:LX[lane],lane,v:v0,v0,len:4.2,laneWait:rnd(.2,1.4),g:makeCar()});s+=rnd(24,50)*spacing;
  }
  for(let i=0;i<18;i++){const g=makeCar(),ln=i%3;G.O.push({s:G.start-10+(i/3|0)*rnd(50,62)+ln*17,ln,x:[-8.5,-12,-15.5][ln],v:[21,19,16.5][ln]+rnd(-.6,.6),g});g.rotation.y=Math.PI;}
  buildRoute();lastChips='~';
  G.state='count';G.count=2.6;
  ['hud','cl','cr','bPause'].forEach(id=>$(id).style.display=id==='hud'||id==='bPause'?'block':'flex');
  $('count').style.display='flex';
  hud(true);
}

/* ---------- Güncelleme ---------- */
const atCurb=o=>Math.abs(o.x-LX[2])<.55;
function zoneIndex(s){const i=Math.round((s-S0)/SEG);return i>=0&&i<N&&Math.abs(s-stopS(i))<=ZONE?i:-1;}
function freeLane(self,lane,back,fwd,obs){
  for(const o of obs){if(o===self||o.dead||o.fin)continue;if(o.lane===lane||Math.abs(o.x-LX[lane])<2){const d=o.s-self.s;if(d>-back&&d<fwd)return false;}}
  return true;
}
function gapAhead(self,obs){
  let best=1e9,bo=null;
  for(const o of obs){if(o===self||o.dead||o.fin||o.s<=self.s)continue;if(Math.abs(o.x-self.x)<1.9){const g=o.s-self.s-(o.len+self.len)/2;if(g<best){best=g;bo=o;}}}
  return [best,bo];
}
function stepPlayer(dt,obs){
  const P=G.P,mx=maxV();
  if(G.state==='run'){
    if(input.brake)P.v=Math.max(0,P.v-brakeD()*dt);
    else P.v=Math.min(mx,P.v+accel()*(1-.45*P.v/mx)*dt);
  }else P.v=Math.max(0,P.v-Math.max(brakeD(),P.v*P.v/(2*Math.max(1,RAMP0-4-P.s)))*dt);
  P.s+=P.v*dt;
  const dx=LX[P.lane]-P.x,st=(10+save.up.lastik*1.8)*dt;P.x+=Math.abs(dx)<st?dx:Math.sign(dx)*st;
  P.inv-=dt;P.horn-=dt;P.full-=dt;
  // çarpışma
  for(const o of obs){
    if(o===P)continue;const dz=o.s-P.s,L=(o.len+BUS)/2;
    if(Math.abs(dz)<L&&Math.abs(o.x-P.x)<1.9){
      if(Math.abs(P.x-LX[P.lane])>.8&&Math.abs(dz)<L-.7&&P.from!==P.lane){P.lane=P.from;if(P.inv<=0){P.inv=.6;G.shake=.15;buzz(30);toast('Şerit dolu!',700);for(let k=0;k<12;k++)emit(P.x+Math.sign(o.x-P.x)*1.05,rnd(.6,1.3),-P.s+rnd(-2,2),rnd(-2,2),rnd(.5,4),P.v+rnd(-3,3),rnd(.3,.6),.05,1,6);}}
      else if(dz>0){
        const rel=P.v-o.v;P.s=o.s-L-.02;P.v=Math.max(0,Math.min(P.v,o.v)*(rel>5?.6:1));
        if(rel>5&&P.inv<=0){for(let k=0;k<26;k++)emit(P.x+rnd(-.9,.9),rnd(.5,1.1),-P.s-2.7,rnd(-5,5),rnd(1,6),rnd(-2,7)+o.v,rnd(.35,.8),.06,1,6);for(let k=0;k<14;k++)emit(P.x+rnd(-.9,.9),rnd(.4,1.4),-P.s-2.5,rnd(-2,2),rnd(.5,2.5),rnd(-1,3),rnd(.6,1.1),.6,.4,rnd(.5,.9));P.inv=1.2;G.shake=.4;sCrash();buzz(120);G.collisions++;G.earn-=20;toast('Çarptın! −₺20');}
      }else{o.s=P.s-L-.02;o.v=Math.min(o.v,P.v);}
    }
  }
  // iniş - biniş
  P.bt-=dt;
  if(atCurb(P)&&P.v<1.2&&P.bt<=0){
    let done=false;const zi=zoneIndex(P.s);
    if(zi>G.route.first){
      const k=P.pass.findIndex(q=>q.dest===zi);
      if(k>=0){const q=P.pass.splice(k,1)[0],f=fare(q.from,q.dest);G.earn+=f;G.carried++;sCoin();fl('+₺'+f);P.bt=.2;done=true;}
    }
    if(!done){
      const w=G.W.find(w=>!w.gone&&Math.abs(w.s-P.s)<5.5);
      if(w){
        if(P.pass.length<cap()){w.gone=true;scene.remove(w.g);P.pass.push({dest:w.dest,from:w.from});sBoard();P.bt=.28;}
        else if(P.full<=0){toast('Dolu! Yer yok');P.full=2.5;}
      }
    }
  }
  // kaçırılan durak
  while(P.passed<G.route.last-1&&P.s>stopS(P.passed+1)+ZONE+3){
    P.passed++;const k=P.pass.filter(q=>q.dest===P.passed).length;
    if(k){
      P.pass=P.pass.filter(q=>q.dest!==P.passed);G.compl++;sBad();buzz(200);G.shake=.3;
      toast(`${STOPS[P.passed]} kaçtı! ${k} yolcu para vermedi`,2200);
      if(G.compl>=3){finish(false);return;}
    }
  }
  // zil
  const j=P.passed+1,d=stopS(j)-P.s;
  if(j<G.route.last&&d<230&&d>ZONE&&P.bell!==j&&P.pass.some(q=>q.dest===j)){P.bell=j;sBell();}
  if(G.state==='run'&&P.s>=G.finish-ZONE){
    for(const q of P.pass){G.earn+=fare(q.from,q.dest);G.carried++;}
    if(P.pass.length)sCoin();P.pass=[];finish(true);
  }
}
function stepRival(r,dt,obs){
  if(r.fin||G.state==='count')return;
  let vt=r.cr,want=1;r.lc-=dt;
  const last=G.route.last;
  if(r.done)vt=Math.min(vt,15);
  if(r.stop>0){vt=0;want=r.lane;if(r.v<.6)r.stop-=dt;}
  else{
    const ds=stopS(r.next)-r.s;let busy=false;
    if(r.next<last&&r.load>=2&&!r.did&&ds<75&&ds>-4){
      busy=true;want=2;vt=Math.min(vt,Math.sqrt(Math.max(0,18*(ds-1))));
      if(ds<3.5&&r.v<3&&atCurb(r)){r.load-=Math.ceil(r.load*.45);r.stop=1.1;r.did=true;}
    }
    if(!busy&&r.load<r.cap&&!r.done&&(!r.patient||r.load<5)){
      let w=null;for(const q of G.W){if(q.gone||!q.rv)continue;const d=q.s-r.s;if(d>1&&d<(r.patient?58:42)&&(!w||q.s<w.s))w=q;}
      if(w){
        const d=w.s-r.s;want=2;vt=Math.min(vt,Math.sqrt(Math.max(0,18*(d-1.5))));
        if(d<3.6&&r.v<3&&atCurb(r)){
          w.gone=true;scene.remove(w.g);r.load++;r.stop=.55;
          if(Math.abs(r.s-G.P.s)<55&&G.state==='run')toast('Rakip kaptı!',900);
        }
      }
    }
    if(ds<-(ZONE+2)&&r.next<last){r.next++;r.did=false;}
  }
  const ga=gapAhead(r,obs),gap=ga[0],o=ga[1];
  if(o&&gap<18){
    if(o.v<r.v-.5||gap<6){
      for(const c of[1,0,2]){if(Math.abs(c-r.lane)===1&&freeLane(r,c,9,16,obs)){if(r.stop<=0&&r.lc<=0&&!(want===2&&r.lane===2&&gap>8)){r.lane=c;r.lc=1.2;}break;}}
    }
    vt=Math.min(vt,Math.max(0,o.v+(gap-(o===G.P?13:4))*1.1));
  }else if(r.lane!==want&&r.stop<=0){
    const c=r.lane+Math.sign(want-r.lane);if(r.lc<=0&&freeLane(r,c,8,30,obs)){r.lane=c;r.lc=1.2;}
  }
  r.v+=clamp(vt-r.v,-13*dt,9.5*dt);if(r.v<0)r.v=0;r.s+=r.v*dt;
  const dx=LX[r.lane]-r.x,st=7*dt;r.x+=Math.abs(dx)<st?dx:Math.sign(dx)*st;
  if(r.s>=G.finish-ZONE&&!r.done){r.done=true;G.finished++;}
  if(r.s>G.finish+67.5){r.fin=true;r.g.visible=false;r.s=END+500;r.x=99;}
}
function stepCars(dt,obs){
  if(G.state==='count')return;
  const cellSize=64;
  const buckets=new Map();
  const cell=o=>Math.floor(o.s/cellSize);
  for(const o of obs){
    if(o.dead||o.fin)continue;
    const i=cell(o);
    if(!buckets.has(i))buckets.set(i,[]);
    buckets.get(i).push(o);
  }
  const empty=[];
  for(const c of G.C){
    if(c.dead)continue;
    if(c.s>G.finish+67.5){c.dead=true;c.g.visible=false;c.s=END+900;c.x=99;continue;}
    const i=cell(c);
    const nearby=(buckets.get(i-1)||empty).concat(buckets.get(i)||empty,buckets.get(i+1)||empty);
    const [gap,leader]=gapAhead(c,nearby);
    const desiredGap=4+c.v*.62;
    let vt=c.v0;
    c.laneWait-=dt;
    if(leader&&gap<desiredGap+12){
      vt=Math.min(vt,Math.max(0,leader.v+(gap-desiredGap)*.75));
      if(c.lane>0&&c.laneWait<=0&&leader.v<c.v0-2&&freeLane(c,c.lane-1,12,desiredGap+14,nearby)){
        c.lane--;c.laneWait=2.3;
      }
    }
    c.v+=clamp(vt-c.v,-13*dt,4*dt);if(c.v<0)c.v=0;c.s+=c.v*dt;
    const dx=LX[c.lane]-c.x,st=5*dt;c.x+=Math.abs(dx)<st?dx:Math.sign(dx)*st;
  }
}
function horn(){
  const P=G.P;if(G.state!=='run'||P.horn>0)return;
  P.horn=hornCd();
  const obs=[P].concat(G.R,G.C);
  for(const c of G.C){
    const d=c.s-P.s;
    if(d>0&&d<55&&Math.abs(c.x-P.x)<1.9){
      const opts=c.lane===1?[0,2]:[1];
      for(const l of opts)if(l!==P.lane&&freeLane(c,l,10,15+c.v*.45,obs)){c.lane=l;c.laneWait=2.3;break;}
    }
  }
}
function finish(ok){
  if(G.state==='end')return;
  G.state='end';G.endOk=ok;G.endT=1.1;
  const rank=1+G.finished,bonus=ok?[200,80,0][rank-1]:0;
  G.rank=rank;G.bonus=bonus;
  G.missionBonus=ok&&G.compl===0&&G.carried>=G.route.target?G.route.bonus:0;
  G.score=Math.max(0,G.earn+bonus+G.missionBonus);
  save.bank=Math.max(0,save.bank+G.earn+bonus+G.missionBonus);
  if(ok){
    save.sefer++;
    save.records[save.route]=Math.max(save.records[save.route]||0,G.score);
    save.best=Math.max(save.best,G.score);
  }
  persist();
}
function update(dt){
  if(G.state!=='pause')G.t+=dt;
  if(G.state==='run')G.remaining=Math.max(0,G.remaining-dt);
  if(G.state==='run'&&G.remaining<=0){toast('Mesai bitti!',1800);finish(false);}
  if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').classList.remove('on');}
  if(G.state==='menu'||G.state==='pause'||!G.P)return;
  const P=G.P;
  if(G.state==='count'){
    G.count-=dt;const n=Math.ceil(G.count/.85);
    $('count').textContent=n>0?n:'';
    if(G.count<=0){G.state='run';$('count').style.display='none';toast('Sefer başladı · yolcuları duraklarına bırak',1600);}
  }
  const obs=[P].concat(G.R,G.C);
  if(G.state!=='end')stepPlayer(dt,obs);
  else {P.v=Math.max(0,P.v-brakeD()*dt);P.s+=P.v*dt;}
  for(const r of G.R)stepRival(r,dt,obs);
  stepCars(dt,obs);
  if(G.state==='end'&&!G.endShown){
    G.endT-=dt;
    if(G.endT<=0){G.endShown=true;showEnd();}
  }
  for(const o of G.O){o.s-=o.v*dt;if(o.s<P.s-40){let far=P.s+rnd(330,420);for(const q of G.O)if(q!==o&&q.ln===o.ln&&q.s+22>far)far=q.s+rnd(22,60);o.s=far;}}
  // konumlar
  P.g.position.set(P.x,rampY(P.s),-P.s);
  P.g.rotation.z=reducedMotion?0:clamp((LX[P.lane]-P.x)*.016,-.045,.045);
  P.g.userData.bl.emissiveIntensity=(input.brake||G.state!=='run')?7:.5;
  for(const r of G.R)if(!r.fin){r.g.position.set(r.x,rampY(r.s),-r.s);r.g.rotation.x=r.s>RAMP0&&r.s<RAMP1?-RAMPA:0;r.g.userData.bl.emissiveIntensity=(r.stop>0||r.v<r.pv-.02)?7:.5;r.pv=r.v;if(r.hd!==r.load){r.hd=r.load;r.g.userData.setHeads(r.load);}}
  for(const c of G.C){const d=c.s-P.s;c.g.visible=!c.dead&&d>-40&&d<540;if(c.g.visible){c.g.position.set(c.x,rampY(c.s),-c.s);c.g.rotation.x=c.s>RAMP0&&c.s<RAMP1?-RAMPA:0;}}
  for(const o of G.O){o.g.visible=o.s<RAMP1+7&&o.s-P.s<560;o.g.position.set(o.x,rampY(o.s),-o.s);o.g.rotation.x=o.s>RAMP0&&o.s<RAMP1?-RAMPA:0;}
  for(const w of G.W){if(w.gone)continue;const d=w.s-P.s;w.g.visible=d>-25&&d<420;if(w.g.visible&&d<120)w.g.userData.arm.rotation.z=.12+Math.sin(G.t*8+w.ph)*.42;}
  G.labelT-=dt;
  if(G.labelT<=0){labels();G.labelT=1/30;}
  if(hornHeld){if(G.state!=='run')hornOff();else if(P.horn<=0)horn();}
  fx(dt);
  setEngine(P.v,G.state==='run',input.brake);
  hud(false,dt);
}
function fx(dt){
  const P=G.P;
  if(G.state==='run'||G.state==='end'){
    const acc=!input.brake&&G.state==='run'&&P.v<maxV()*.97,hard=acc&&P.v<9,rate=hard?30:acc?9:3;
    if(Math.random()<rate*dt)emit(P.x-.62,.36,-P.s+2.8,rnd(-.5,.5),rnd(.5,1.1),.8+P.v*.3,rnd(.8,1.3),hard?.22:.15,hard?.26:.13,rnd(.35,.6));
    if(input.brake&&P.v>10&&Math.random()<34*dt)for(const sx of[-.86,.86])emit(P.x+sx,.12,-P.s+1.5,rnd(-.6,.6)+sx*.5,rnd(.2,.6),P.v*.3,rnd(.5,.8),.3,.16,rnd(1.1,1.5));
    for(const r of G.R){if(r.fin||Math.abs(r.s-P.s)>130)continue;const ra=r.v>(r.pv2||0)+.01;r.pv2=r.v;if(ra&&Math.random()<(r.v<9?24:6)*dt)emit(r.x-.62,.36+rampY(r.s),-r.s+2.8,rnd(-.5,.5),rnd(.5,1.1),.8+r.v*.3,rnd(.8,1.2),.2,.22,rnd(.35,.6));}
  }
  stepParticles(dt,G.t);
}
/* yolcu etiketleri: ekrana izdüşürülür; aynı durağa gidenler birleşir, üst üste binmez, ekrandan taşmaz */
const labPool=[],_lp=new THREE.Vector3();
function labels(){
  const P=G.P,box=$('labs'),W=window.innerWidth,H=window.innerHeight,list=[];
  if(G.state==='run'||G.state==='count'){
    for(const w of G.W){if(w.gone)continue;const d=w.s-P.s;if(d<-3||d>105)continue;
      const prev=list.find(q=>q.dest===w.dest&&Math.abs(q.s-w.s)<5);if(prev){prev.n++;continue;}
      list.push({s:w.s,x:w.g.position.x,dest:w.dest,n:1,d});}
    list.sort((a,b)=>a.d-b.d);
  }
  const placed=[];let k=0;
  for(const q of list){
    if(k>=6)break;
    _lp.set(q.x,2.25,-q.s).project(cam);if(_lp.z>1)continue;
    let sx=(_lp.x*.5+.5)*W,sy=(-_lp.y*.5+.5)*H;const sc=clamp(1.25-q.d/110,.78,1.1),tw=(STOPS[q.dest].length*8.6+(q.n>1?40:20))*sc,th=24*sc;
    sx=clamp(sx,tw/2+4,W-tw/2-4);
    let bumps=0;for(let it=0;it<8;it++){const hit=placed.find(o=>Math.abs(o.x-sx)<(o.w+tw)/2+3&&Math.abs(o.y-sy)<(o.h+th)/2+2);if(!hit)break;sy=hit.y-(hit.h+th)/2-3;bumps++;}
    if(bumps>2||sy<230||sy>H-150)continue;
    placed.push({x:sx,y:sy,w:tw,h:th});
    let el=labPool[k];if(!el){el=document.createElement('div');el.className='lab';box.appendChild(el);labPool.push(el);}
    const txt=TR(STOPS[q.dest])+(q.n>1?' ×'+q.n:'');if(el._t!==txt){el._t=txt;el.textContent=txt;el.style.background=stopCol(q.dest);}
    el.style.display='block';el.style.transform=`translate(${sx.toFixed(1)}px,${(sy-6).toFixed(1)}px) translate(-50%,-100%) scale(${sc.toFixed(2)})`;k++;
  }
  for(;k<labPool.length;k++)labPool[k].style.display='none';
}
function render(dt=1/60){
  const P=G.P;
  const s=P?P.s:stopS(ROUTES[save.route].first)+60+(G.t*7)%650;
  const moving=P&&G.state!=='pause';
  const speed=moving&&!reducedMotion?P.v:0;
  if(moving)G.camX+=(P.x-G.camX)*(1-Math.exp(-8*dt));
  const x=P?G.camX:0;
  let sx=0,sy=0;
  if(moving&&G.shake>0){
    G.shake=Math.max(0,G.shake-dt);
    if(!reducedMotion){sx=rnd(-.25,.25)*G.shake;sy=rnd(-.15,.15)*G.shake;}
  }
  const port=cam.aspect<1;
  cam.position.set(x*.8+sx,(port?5.3:4.4)+sy,-s+(port?12.5:11)+speed*.055);
  cam.lookAt(x*.8+.65,port?1.7:1.5,-s-(port?13:18)-speed*.2);cam.updateMatrixWorld();
  sky.position.copy(cam.position);skyU.time.value=G.t;
  aimSun(0,-s-48);
  seaU.uT.value=G.t;POST.blur=.04*clamp((speed-14)/16,0,1);
  drawFrame();
}
/* kare süresi uzarsa kaliteyi kademeli düşür */
let qT=0,qN=0,qL=0;
function quality(dt){
  if(save.quality!=='auto'||G.state!=='run'||window.__noLoop||dt<=0||dt>.5)return;
  qT+=dt;qN++;
  if(qT<2.5)return;
  const avg=qT/qN;qT=0;qN=0;
  if(avg<1/38||qL>=3)return;
  qL++;
  if(qL===1&&POST.on)setPost(false);
  else if(qL<=2){DPR=Math.min(DPR,1);renderer.setPixelRatio(DPR);resize();}
  else sun.castShadow=false;
}

/* ---------- HUD ---------- */
let hudT=0,lastChips='';
function buildRoute(){
  const el=$('route');el.querySelectorAll('.tick,.dot').forEach(e=>e.remove());
  for(let i=G.route.first;i<=G.route.last;i++){const t=document.createElement('div');t.className='tick';t.style.left=((stopS(i)-G.start)/(G.finish-G.start)*100)+'%';el.appendChild(t);}
  const cols=['#d9d4c2','#f0f0f0','#'+PAINTS[save.paint].body.toString(16).padStart(6,'0')];
  G.dots=cols.map(c=>{const d=document.createElement('div');d.className='dot';d.style.background=c;el.appendChild(d);return d;});
}
function hud(force,dt=0){
  hudT-=dt;if(!force&&hudT>0)return;hudT=.08;
  const P=G.P;if(!P)return;
  const sec=Math.ceil(G.remaining),clock=$('clock');
  clock.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
  clock.classList.toggle('urgent',sec<=60);
  $('money').textContent=(G.earn<0?'−₺':'₺')+Math.abs(G.earn);
  $('load').innerHTML=`<small>YOLCU</small>${P.pass.length}/${cap()}`;
  const rank=G.state==='end'?G.rank:1+G.R.filter(r=>r.done||r.s>P.s).length;
  $('rank').innerHTML=`<small>SIRA</small>${rank}/3`;
  $('compl').innerHTML='<small>ŞİKÂYET</small>'+'●'.repeat(G.compl)+'○'.repeat(Math.max(0,3-G.compl));
  const pos=s=>clamp((s-G.start)/(G.finish-G.start),0,1)*100+'%';
  G.dots[0].style.left=pos(G.R[0].s);G.dots[1].style.left=pos(G.R[1].s);G.dots[2].style.left=pos(P.s);
  let j=Math.min(G.route.last,P.passed+1);if(j<G.route.last&&stopS(j)-P.s<-4&&!P.pass.some(q=>q.dest===j))j++;
  const dist=stopS(j)-P.s,d=Math.max(0,Math.ceil(dist)),k=P.pass.filter(q=>q.dest===j).length,b=$('banner');
  b.className='';
  if(k&&j<G.route.last){
    const name=STOPS[j],braking=P.v*P.v/(2*brakeD())+P.v*.55;
    if(dist < -ZONE)b.textContent=name+' geçildi';
    else if(zoneIndex(P.s)===j){
      b.className='bell';
      b.textContent=name+' · '+(!atCurb(P)?'Sağa yanaş':P.v>=1.2?'Fren yap':'İniş sürüyor')+' ('+k+')';
    }else if(dist<=braking){
      b.className='bell';
      b.textContent=name+' · '+(atCurb(P)?'Fren yap':'Sağa geç, fren yap')+' · '+d+' m';
    }else b.textContent=name+' · '+k+' inecek · '+d+' m';
  }else b.textContent=j===G.route.last?'Son durak '+STOPS[j]+' · '+d+' m':STOPS[j]+' · '+d+' m';
  const cnt={};for(const q of P.pass)cnt[q.dest]=(cnt[q.dest]||0)+1;
  const key=JSON.stringify(cnt);
  if(key!==lastChips){lastChips=key;P.g.userData.setHeads(P.pass.length);$('chips').innerHTML=Object.keys(cnt).map(Number).sort((a,b)=>a-b).map(i=>`<span class="chip" style="background:${stopCol(i)}">${STOPS[i]} ${cnt[i]}</span>`).join('');}
  const missionHud=$('missionHud');
  missionHud.textContent=G.compl?'Görev · Şikâyet alındı':`Görev · ${Math.min(G.carried,G.route.target)}/${G.route.target} yolcu`;
  missionHud.classList.toggle('ready',G.compl===0&&G.carried>=G.route.target);
  $('bHorn').classList.toggle('cd',P.horn>0);
}

/* ---------- Ekranlar ---------- */
const show=id=>{['ovMenu','ovGar','ovEnd','ovPause','ovScores'].forEach(o=>$(o).classList.toggle('on',o===id));};
function hideGameUi(){['hud','cl','cr','bPause','count'].forEach(id=>$(id).style.display='none');labPool.forEach(e=>e.style.display='none');}
function menu(){G.state='menu';clearRun();setEngine(0,false,false);refreshRoute();hideGameUi();$('mKasa').textContent=`Kasa: ₺${save.bank}`+(save.sefer?` · ${save.sefer} sefer`:'');show('ovMenu');}
const routeOptions=Object.entries(ROUTES).map(([key,r])=>`<option value="${key}">${routeName(r)}</option>`).join('');
for(const id of ['routeChoice','scoreRoute'])$(id).innerHTML=routeOptions;
$('routeChoice').value=save.route;
$('qualityChoice').value=save.quality;
function refreshRoute(){
  const route=ROUTES[save.route];
  setTOD(route.tod??save.sefer);
  $('mission').textContent=`Görev · ${route.target} yolcu taşı, şikâyet almadan var. Ödül ₺${route.bonus}.`;
}
$('routeChoice').onchange=e=>{save.route=e.target.value;persist();refreshRoute();};
$('qualityChoice').onchange=e=>{save.quality=e.target.value;persist();qT=qN=qL=0;applyQuality(save.quality);};
let garBack='ovMenu';
function garage(from){
  garBack=from;$('gKasa').textContent=`Kasa: ₺${save.bank}`;
  $('gList').innerHTML=Object.keys(UPG).map(k=>{
    const u=UPG[k],lv=save.up[k],full=lv>=u.max,c=COST[lv];
    return `<div class="up"><div class="t"><b>${u.ad}</b><span>${u.acik}</span><div class="lv">${'■'.repeat(lv)}${'□'.repeat(u.max-lv)}</div></div><button data-k="${k}" ${full||save.bank<c?'disabled':''}>${full?'Tam':'₺'+c}</button></div>`;
  }).join('');
  $('paintChoice').innerHTML=Object.entries(PAINTS).map(([key,p])=>
    `<option value="${key}">${p.name}${save.paints.includes(key)?'':' · ₺'+p.cost}</option>`
  ).join('');
  $('paintChoice').value=save.paint;
  paintSelection();
  show('ovGar');
}
function paintSelection(){
  const key=$('paintChoice').value,owned=save.paints.includes(key),button=$('paintBuy');
  button.hidden=owned;
  if(owned){save.paint=key;persist();return;}
  button.textContent='Rengi aç · ₺'+PAINTS[key].cost;
  button.disabled=save.bank<PAINTS[key].cost;
}
$('paintChoice').onchange=paintSelection;
$('paintBuy').onclick=()=>{
  const key=$('paintChoice').value,p=PAINTS[key];
  if(!p||save.paints.includes(key)||save.bank<p.cost)return;
  save.bank-=p.cost;
  save.paints.push(key);
  save.paint=key;
  persist();
  audioInit();sCoin();garage(garBack);
};
$('gList').addEventListener('click',e=>{
  const k=e.target&&e.target.dataset&&e.target.dataset.k;if(!k)return;
  const lv=save.up[k],c=COST[lv];if(lv>=UPG[k].max||save.bank<c)return;
  save.bank-=c;save.up[k]++;persist();audioInit();sCoin();garage(garBack);
});
function showEnd(){
  hideGameUi();
  $('eTitle').textContent=G.endOk?STOPS[G.route.last]+' · Sefer tamamlandı':G.compl>=3?'Sefer yarıda kaldı':'Mesai bitti';
  const rows=[['Taşınan yolcu',G.carried],['Yol parası','₺'+(G.earn+20*G.collisions)]];
  if(G.endOk)rows.push([`Varış sırası: ${G.rank}.`,'+₺'+G.bonus]);else if(G.compl>=3)rows.push(['Üç şikâyet','Hat durduruldu']);
  if(G.collisions)rows.push(['Çarpışma cezası','−₺'+20*G.collisions]);
  if(G.endOk)rows.push(['Sefer görevi',G.missionBonus?'+₺'+G.missionBonus:'Tamamlanamadı'],['Skor',G.score]);
  rows.push(['Şikâyet',G.compl]);
  $('eRows').innerHTML=rows.map(r=>`<div class="sat"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('')+`<div class="sat top"><span>Kasa</span><b>₺${save.bank}</b></div>`;
  show('ovEnd');
}
function go(){audioInit();show('');newRun();}
$('mGo').onclick=go;$('eGo').onclick=go;$('eMenu').onclick=menu;
$('mGar').onclick=()=>garage('ovMenu');$('eGar').onclick=()=>garage('ovEnd');
$('gBack').onclick=()=>{if(garBack==='ovEnd')showEnd();else menu();};
function pause(){hornOff();if(G.state==='run'||G.state==='count'){G.prev=G.state;G.state='pause';input.brake=false;dragId=null;setEngine(0,false,false);updateSoundButton();$('bBrake').classList.remove('dn');show('ovPause');}}
$('bPause').onclick=pause;
$('pSound').onclick=()=>{save.muted=!save.muted;persist();audioInit();updateSoundButton();};
$('pGo').onclick=()=>{G.state=G.prev||'run';show('');};
$('pMenu').onclick=()=>{save.bank=Math.max(0,save.bank+G.earn);persist();menu();};

/* ---------- Skorlar ---------- */
const scoreApi=document.querySelector('meta[name="leaderboard-api"]').content.trim();
let scoreBack='ovMenu',scoreRequest=0;
function showScores(from){
  scoreBack=from;
  $('scoreRoute').value=save.route;
  $('scoreName').value=save.scoreName;
  show('ovScores');
  refreshScores();
}
function scoreURL(route){
  const url=new URL(scoreApi,location.href);
  url.searchParams.set('route',route);
  return url;
}
async function refreshScores(){
  const request=++scoreRequest,route=$('scoreRoute').value;
  const score=save.records[route]||0,status=$('scoreStatus');
  $('localBest').textContent='Kişisel rekor · '+score+(route==='full'&&save.best>score?' · Önceki rekor '+save.best:'');
  $('scores').replaceChildren();
  $('scoreForm').hidden=!scoreApi||!score;
  if(!scoreApi){status.textContent='Çevrimiçi sıralama henüz yayında değil.';return;}
  status.textContent='Sıralama yükleniyor…';
  try{
    const res=await fetch(scoreURL(route),{cache:'no-store',signal:AbortSignal.timeout(7000)});
    if(!res.ok)throw new Error('Sıralama yüklenemedi');
    const {scores}=await res.json();
    if(request!==scoreRequest)return;
    for(const row of scores.slice(0,20)){
      const li=document.createElement('li');
      li.textContent=row.name+' · '+row.score;
      $('scores').appendChild(li);
    }
    status.textContent=scores.length?'Çevrimiçi ilk 20 · Oyuncuların bildirdiği skorlar':'Bu güzergahta henüz çevrimiçi skor yok.';
  }catch(error){
    if(request===scoreRequest)status.textContent='Çevrimiçi sıralamaya şu anda ulaşılamıyor.';
  }
}
$('mScores').onclick=()=>showScores('ovMenu');
$('eScores').onclick=()=>showScores('ovEnd');
$('scoreBack').onclick=()=>{scoreRequest++;show(scoreBack);};
$('scoreRoute').onchange=refreshScores;
$('scoreForm').onsubmit=async event=>{
  event.preventDefault();
  const route=$('scoreRoute').value,name=$('scoreName').value.normalize('NFC').trim(),score=save.records[route];
  if(!scoreApi||!score)return;
  if(name.length<2||name.length>24||!/^[\p{L}\p{N} ._-]+$/u.test(name)){
    $('scoreStatus').textContent='Oyuncu adı 2–24 karakter olmalı. Harf, rakam, boşluk, nokta, tire ve alt çizgi kullanabilirsin.';
    return;
  }
  const button=$('scoreSend'),status=$('scoreStatus');
  button.disabled=true;
  try{
    if(!save.scoreId)save.scoreId=crypto.randomUUID();
    save.scoreName=name;
    persist();
    const res=await fetch(scoreURL(route),{
      method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(7000),
      body:JSON.stringify({id:save.scoreId,name,score})
    });
    if(!res.ok)throw new Error('Skor gönderilemedi');
    if($('ovScores').classList.contains('on'))await refreshScores();
  }catch(error){
    status.textContent='Skor gönderilemedi. Kişisel rekor bu cihazda kayıtlı.';
  }finally{
    button.disabled=false;
  }
};

/* ---------- Kontroller ---------- */
function lane(d){const P=G.P;if(!P||G.state!=='run')return;const nl=clamp(P.lane+d,0,2);if(nl!==P.lane){P.from=P.lane;P.lane=nl;}}
function press(el,fn){el.addEventListener('pointerdown',e=>{e.preventDefault();fn();});}
press($('bL'),()=>lane(-1));press($('bR'),()=>lane(1));
// korna basılı tutuldukça çalar; önündekileri savma etkisi bekleme süresi doldukça yinelenir
let hornHeld=false;
function hornOn(){if(hornHeld||G.state!=='run')return;hornHeld=true;audioInit();hornStart();horn();$('bHorn').classList.add('dn');}
function hornOff(){if(!hornHeld)return;hornHeld=false;hornStop();$('bHorn').classList.remove('dn');}
const bh_=$('bHorn');
bh_.addEventListener('pointerdown',e=>{e.preventDefault();try{bh_.setPointerCapture(e.pointerId);}catch(_){}hornOn();});
['pointerup','pointercancel','lostpointercapture'].forEach(n=>bh_.addEventListener(n,hornOff));
const bb=$('bBrake');
bb.addEventListener('pointerdown',e=>{e.preventDefault();try{bb.setPointerCapture(e.pointerId);}catch(_){}input.brake=true;bb.classList.add('dn');});
['pointerup','pointercancel','lostpointercapture'].forEach(n=>bb.addEventListener(n,()=>{input.brake=false;bb.classList.remove('dn');}));
// parmağı ekranda sağa sola kaydırınca dolmuş şerit değiştirir; her ~1/6 ekran genişliği bir şerit
let dragId=null,dragX=0,dragLane=1;const cv=$('c');
cv.addEventListener('pointerdown',e=>{if(!G.P||G.state!=='run')return;dragId=e.pointerId;dragX=e.clientX;dragLane=G.P.lane;try{cv.setPointerCapture(e.pointerId);}catch(_){}});
cv.addEventListener('pointermove',e=>{if(e.pointerId!==dragId||!G.P||G.state!=='run')return;const P=G.P,step=Math.max(44,window.innerWidth*.16),nl=clamp(dragLane+Math.round((e.clientX-dragX)/step),0,2);if(nl!==P.lane){P.from=P.lane;P.lane=nl;}});
['pointerup','pointercancel','lostpointercapture'].forEach(n=>cv.addEventListener(n,e=>{if(e.pointerId===dragId)dragId=null;}));
window.addEventListener('keydown',e=>{
  if(e.repeat)return;
  const k=e.key.toLowerCase();
  if(k==='escape'){
    if(G.state==='pause')$('pGo').click();else pause();
    return;
  }
  if(G.state!=='run')return;
  if(k==='arrowleft'||k==='a')lane(-1);else if(k==='arrowright'||k==='d')lane(1);
  else if(k===' '||k==='arrowdown'||k==='s'){input.brake=true;e.preventDefault();}
  else if(k==='h'||k==='arrowup'||k==='w')hornOn();
});
window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();if(k===' '||k==='arrowdown'||k==='s')input.brake=false;if(k==='h'||k==='arrowup'||k==='w')hornOff();});
document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('dblclick',e=>e.preventDefault());
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('blur',pause);

/* ---------- Döngü ---------- */
let last=0;
function frame(t){
  const elapsed=last?(t-last)/1000:0;last=t;
  if(!document.hidden&&G.state!=='pause'){
    const dt=Math.min(.05,elapsed);
    update(dt);
    render(dt);
    quality(elapsed);
  }
  if(!window.__noLoop)requestAnimationFrame(frame);
}
window.__game={scene,cam,renderer,setTOD,drawFrame:()=>drawFrame(),G,save,update,render,newRun,input,lane,horn,stopS,END,STOPS};
menu();requestAnimationFrame(frame);
})();
</script>
</body>
</html>
