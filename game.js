'use strict';
/* قادة الحرب - UI, rendering, input */
const $=s=>document.querySelector(s);
const cv=$('#map'),ctx=cv.getContext('2d');
let DPR=1,CW=0,CH=0;
let cam={s:1,x:0,y:0};
let off=null,offCtx=null,offImg=null,hiCv=null,hiCtx=null,dirty=true,paintQ=new Set(),running=false,speed=1,acc=0,lastT=0;
let sel={prov:-1,army:-1},panel=null,counters=[],autoSave=0;
let cache={tex:null};
const rgb=c=>'rgb('+c.map(v=>Math.max(0,Math.min(255,v|0))).join(',')+')';
const esc=s=>String(s).replace(/[&<>]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[m]));
const num=(v,d)=>(+v).toFixed(d==null?0:d);

/* ---------- map painting ---------- */
function initOff(){
  off=document.createElement('canvas');off.width=W;off.height=H;offCtx=off.getContext('2d');offImg=offCtx.createImageData(W,H);
  hiCv=document.createElement('canvas');hiCv.width=W;hiCv.height=H;hiCtx=hiCv.getContext('2d');
  paintAll();
}
function seaColor(x,y,near){
  const n=fbm(x/90,y/90,77),b=.85+n*.3;
  return near?[52*b+14,110*b+14,150*b+10]:[28*b,72*b,112*b];
}
function paintCell(x,y){
  const i=y*W+x,d=offImg.data,p=MAP.pid[i],o=i*4;
  let c;
  if(p<0){
    // shallow water near coast
    let near=false;
    for(let k=1;k<=3&&!near;k++){if((x>=k&&MAP.pid[i-k]>=0)||(x<W-k&&MAP.pid[i+k]>=0)||(y>=k&&MAP.pid[i-k*W]>=0)||(y<H-k&&MAP.pid[i+k*W]>=0))near=true}
    c=seaColor(x,y,near);
  }else{
    const P=MAP.P[p],ow=G?G.provs[p].owner:-1,tc=TERR[P.terr].c;
    const nc=ow>=0?G.nations[ow].color:[120,120,120];
    const sh=.82+MAP.t2[i]*.4;
    c=[(nc[0]*.62+tc[0]*.38)*sh,(nc[1]*.62+tc[1]*.38)*sh,(nc[2]*.62+tc[2]*.38)*sh];
    if(P.terr==='mountain'&&((x+y)%9<2))c=[c[0]*.82,c[1]*.82,c[2]*.82];
    // borders
    const r=x<W-1?MAP.pid[i+1]:p,dn=y<H-1?MAP.pid[i+W]:p,l=x>0?MAP.pid[i-1]:p,u=y>0?MAP.pid[i-W]:p;
    let k=1,coast=false;
    for(const q of [r,dn,l,u]){
      if(q<0){coast=true}
      else if(q!==p){const o2=G.provs[q].owner;k=Math.min(k,o2!==ow?.38:.76)}
    }
    if(coast)k=Math.min(k,.5);
    c=[c[0]*k,c[1]*k,c[2]*k];
  }
  d[o]=c[0];d[o+1]=c[1];d[o+2]=c[2];d[o+3]=255;
}
function paintAll(){for(let y=0;y<H;y++)for(let x=0;x<W;x++)paintCell(x,y);offCtx.putImageData(offImg,0,0);dirty=true}
function paintProv(pv){paintQ.add(pv);for(const b of MAP.P[pv].nb)paintQ.add(b)}
function flushPaint(){
  if(!paintQ.size)return;
  for(const pv of paintQ)for(const c of MAP.P[pv].cells)paintCell(c%W,(c/W)|0);
  paintQ.clear();offCtx.putImageData(offImg,0,0);dirty=true;
}
function drawHighlight(){
  hiCtx.clearRect(0,0,W,H);
  if(sel.prov<0)return;
  const id=hiCtx.createImageData(W,H),d=id.data,P=MAP.P[sel.prov];
  for(const c of P.cells){const o=c*4;d[o]=255;d[o+1]=240;d[o+2]=170;d[o+3]=70}
  hiCtx.putImageData(id,0,0);
}

/* ---------- camera / drawing ---------- */
function resize(){
  DPR=Math.min(window.devicePixelRatio||1,2);CW=innerWidth;CH=innerHeight;
  cv.width=CW*DPR;cv.height=CH*DPR;dirty=true;
}
function fitCam(){
  const s=Math.max(CW/W,(CH-150)/H);cam.s=Math.max(s,CW/W);
  cam.x=(CW-W*cam.s)/2;cam.y=Math.max(60,(CH-H*cam.s)/2);clampCam();
}
function clampCam(){
  const minS=Math.max(CW/W*.95,.3);cam.s=Math.max(minS,Math.min(8,cam.s));
  const w=W*cam.s,h=H*cam.s;
  cam.x=w<CW?(CW-w)/2:Math.min(40,Math.max(CW-w-40,cam.x));
  cam.y=h<CH?(CH-h)/2:Math.min(70,Math.max(CH-h-70,cam.y));
}
const s2m=(x,y)=>[(x-cam.x)/cam.s,(y-cam.y)/cam.s];
const m2s=(x,y)=>[x*cam.s+cam.x,y*cam.s+cam.y];
function centerOn(pv){const P=MAP.P[pv];cam.s=Math.max(cam.s,2.2);cam.x=CW/2-P.lx*cam.s;cam.y=(CH-120)/2-P.ly*cam.s;clampCam();dirty=true}
function rrect(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function render(){
  if(!G||!off)return;
  flushPaint();
  ctx.setTransform(DPR,0,0,DPR,0,0);
  ctx.fillStyle='#0a1a2a';ctx.fillRect(0,0,CW,CH);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(off,cam.x,cam.y,W*cam.s,H*cam.s);
  if(sel.prov>=0)ctx.drawImage(hiCv,cam.x,cam.y,W*cam.s,H*cam.s);
  const me=G.player;
  // nation labels
  const nProvs=new Array(G.nations.length).fill(0);for(let i=0;i<MAP.m;i++)nProvs[G.provs[i].owner]++;
  if(true){
    ctx.textAlign='center';ctx.textBaseline='middle';
    for(const n of G.nations){if(n.dead)continue;
      const cnt=nProvs[n.id];if(!cnt)continue;
      if(cam.s<.85&&cnt<4)continue;if(cam.s<1.6&&cnt<2)continue;if(cam.s>=3&&false)continue;
      const cp=MAP.P[n.cap],[x,y]=m2s(cp.lx,cp.ly);if(x<-60||y<-30||x>CW+60||y>CH+30)continue;
      const fs=Math.max(10,Math.min(22,cam.s*7));ctx.font='800 '+fs+'px "Noto Sans Arabic",Tahoma,sans-serif';
      ctx.lineWidth=4;ctx.strokeStyle='rgba(8,16,26,.85)';ctx.strokeText(n.name,x,y);ctx.fillStyle='#fff6df';ctx.fillText(n.name,x,y)}
  }
  // province names at zoom
  if(cam.s>=2.4){
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 11px "Noto Sans Arabic",Tahoma,sans-serif';
    for(let i=0;i<MAP.m;i++){const P=MAP.P[i],[x,y]=m2s(P.lx,P.ly);if(x<-40||y<-40||x>CW+40||y>CH+40)continue;
      ctx.lineWidth=3;ctx.strokeStyle='rgba(8,16,26,.8)';ctx.strokeText(P.name,x,y+20);ctx.fillStyle='#e9f1fa';ctx.fillText(P.name,x,y+20);
      const pr=G.provs[i];ctx.font='10px sans-serif';ctx.fillStyle='#ffd98a';ctx.strokeText('⚙ '+pr.ind,x,y+32);ctx.fillText('⚙ '+pr.ind,x,y+32);ctx.font='600 11px "Noto Sans Arabic",Tahoma,sans-serif'}
  }
  // capitals
  for(const n of G.nations){if(n.dead)continue;const P=MAP.P[n.cap],[x,y]=m2s(P.lx,P.ly);
    ctx.font=(cam.s>2?15:12)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('★',x,y-(cam.s>3.2?10:0)-(cam.s>=3.2?4:0)+(cam.s<3.2?-14:0))}
  if(cam.s>=.7){ctx.setLineDash([3,5]);ctx.strokeStyle='rgba(255,255,255,.28)';ctx.lineWidth=1.2;ctx.beginPath();
    for(const e of WORLD.sea){const A=MAP.P[e[0]],B=MAP.P[e[1]];const [x1,y1]=m2s(A.lx,A.ly),[x2,y2]=m2s(B.lx,B.ly);ctx.moveTo(x1,y1);ctx.lineTo(x2,y2)}ctx.stroke();ctx.setLineDash([])}
  // movement lines
  ctx.lineCap='round';
  for(const a of G.armies){
    if(a.st==='moving'&&a.path.length&&(a.owner===me||a.id===sel.army)){
      ctx.beginPath();let [x,y]=m2s(MAP.P[a.prov].lx,MAP.P[a.prov].ly);ctx.moveTo(x,y);
      for(const p of a.path){[x,y]=m2s(MAP.P[p].lx,MAP.P[p].ly);ctx.lineTo(x,y)}
      ctx.strokeStyle=a.id===sel.army?'#ffe28a':'rgba(255,255,255,.55)';ctx.lineWidth=a.id===sel.army?3:2;ctx.setLineDash([7,5]);ctx.stroke();ctx.setLineDash([]);
    }
    if(a.st==='fighting'&&a.fp>=0){
      const [x1,y1]=m2s(MAP.P[a.prov].lx,MAP.P[a.prov].ly),[x2,y2]=m2s(MAP.P[a.fp].lx,MAP.P[a.fp].ly);
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle='#ff5a4a';ctx.lineWidth=3;ctx.stroke();
      ctx.font='bold 18px sans-serif';ctx.fillStyle='#fff';ctx.strokeStyle='#000';ctx.lineWidth=3;ctx.strokeText('✸',(x1+x2)/2,(y1+y2)/2);ctx.fillText('✸',(x1+x2)/2,(y1+y2)/2)}
  }
  // counters
  counters=[];
  const byProv={};
  for(const a of G.armies){const k=a.prov;(byProv[k]=byProv[k]||{})[a.owner]=(byProv[k][a.owner]||[]);byProv[k][a.owner].push(a)}
  const cs=Math.max(15,Math.min(30,cam.s*6+6));
  for(const k in byProv){
    const P=MAP.P[k];let [x,y]=m2s(P.lx,P.ly);if(x<-40||y<-40||x>CW+40||y>CH+40)continue;
    const owners=Object.keys(byProv[k]);let ox=-(owners.length-1)*(cs+4)/2;
    for(const o of owners){
      if(cam.s<1.2&&+o!==me&&!atWar(me,+o)){continue}
      const list=byProv[k][o],n=list.reduce((s,a)=>s+a.divs.length,0),col=G.nations[o].color;
      const cx=x+ox,cy=y+(cam.s>=3.2?-2:6);ox+=cs+4;
      const isSel=list.some(a=>a.id===sel.army),mine=+o===me,moving=list.some(a=>a.st==='moving'),fight=list.some(a=>a.st==='fighting');
      ctx.fillStyle='rgba(0,0,0,.45)';rrect(cx-cs/2+1,cy-cs*.33+2,cs,cs*.66,4);ctx.fill();
      ctx.fillStyle=rgb(col);rrect(cx-cs/2,cy-cs*.33,cs,cs*.66,4);ctx.fill();
      ctx.lineWidth=isSel?3:1.5;ctx.strokeStyle=isSel?'#ffe28a':(mine?'#fff':'#0008');ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx-cs/2+4,cy-cs*.33+4);ctx.lineTo(cx+cs/2-4,cy+cs*.33-4);ctx.moveTo(cx+cs/2-4,cy-cs*.33+4);ctx.lineTo(cx-cs/2+4,cy+cs*.33-4);ctx.stroke();
      ctx.font='800 '+(cs*.45|0)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      const lum=col[0]*.3+col[1]*.6+col[2]*.1;ctx.lineWidth=3;ctx.strokeStyle=lum>140?'rgba(255,255,255,.9)':'rgba(0,0,0,.85)';ctx.strokeText(n,cx,cy);ctx.fillStyle=lum>140?'#111':'#fff';ctx.fillText(n,cx,cy);
      if(moving||fight){ctx.font='10px sans-serif';ctx.fillText(fight?'⚔':'➜',cx+cs/2,cy-cs*.33)}
      counters.push({x:cx,y:cy,w:cs,h:cs*.66,prov:+k,owner:+o,armies:list});
    }
  }
}
function loop(t){
  const dt=Math.min(.25,(t-lastT)/1000||0);lastT=t;
  if(G&&speed>0&&!G.over&&!modalOpen()){
    acc+=dt*[0,1.2,3,7,16][speed];
    let guard=0;
    while(acc>=1&&guard++<24){acc-=1;tickUI()}
  }
  if(dirty||paintQ.size||(G&&speed>0)){render();dirty=false}
  requestAnimationFrame(loop);
}
function modalOpen(){return !$('#start').classList.contains('hidden')||!$('#modal').classList.contains('hidden')}
function tickUI(){
  const prevOwner=G.provs.map(p=>p.owner);
  if(G.autoplay)aiAutoPlayer();
  tick();
  autoSave++;if(autoSave>=30){autoSave=0;saveGame()}
  updateTop();
  if(panel&&G.day%2===0)renderPanel();
  if(sel.prov>=0||sel.army>=0)renderCard();
  if(G.over)showEnd();
}

/* ---------- top bar ---------- */
function updateTop(){
  const n=G.nations[G.player];econ(G.player);
  $('#date').textContent=dateStr(G.day);
  $('#res').innerHTML=
   '<span class="chip">إنتاج <b>'+num(n.ppNet,1)+'</b>/يوم</span>'+
   '<span class="chip">بشر <b>'+num(n.mp)+'</b></span>'+
   '<span class="chip">بحث <b>'+num(n.rpNet,1)+'</b></span>'+
   '<span class="chip">فرق <b>'+n.divs+'</b></span>'+
   '<span class="chip">أراضي <b>'+provsOf(G.player).length+'</b>/'+Math.ceil(MAP.m*.4)+'</span>';
  document.querySelectorAll('.sp').forEach(b=>b.classList.toggle('on',+b.dataset.sp===speed));
}
function toast(t,kind){
  const d=document.createElement('div');d.className='toast '+(kind||'');d.textContent=t;$('#toasts').appendChild(d);
  setTimeout(()=>d.remove(),4600);while($('#toasts').children.length>3)$('#toasts').firstChild.remove();
}
function onEvent(t,kind){if(G&&(kind==='good'||kind==='bad'||/استسلمت|أعلنت|سقطت/.test(t)))toast(t,kind)}
function hint(t){return;const h=$('#hint');if(t){h.textContent=t;h.style.display='block'}else h.style.display='none'}

/* ---------- input ---------- */
const ptrs=new Map();let drag=null,pinch=null;
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===1)drag={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y,moved:false};
  if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),s:cam.s,mx:(a.x+b.x)/2,my:(a.y+b.y)/2};drag=null}});
cv.addEventListener('pointermove',e=>{
  if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===2&&pinch){const [a,b]=[...ptrs.values()],d=Math.hypot(a.x-b.x,a.y-b.y);
    const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,[wx,wy]=s2m(pinch.mx,pinch.my);cam.s=pinch.s*d/pinch.d;clampCam();cam.x=mx-wx*cam.s;cam.y=my-wy*cam.s;clampCam();dirty=true;return}
  if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>8)drag.moved=true;
    if(drag.moved){cam.x=drag.cx+dx;cam.y=drag.cy+dy;clampCam();dirty=true}}});
function pend(e){
  const was=ptrs.has(e.pointerId);ptrs.delete(e.pointerId);
  if(drag&&!drag.moved&&e.type==='pointerup'&&was)tap(e.clientX,e.clientY);
  if(ptrs.size<2)pinch=null;if(ptrs.size===0)drag=null;
  if(ptrs.size===1){const p=[...ptrs.values()][0];drag={x:p.x,y:p.y,cx:cam.x,cy:cam.y,moved:true}}}
cv.addEventListener('pointerup',pend);cv.addEventListener('pointercancel',pend);
cv.addEventListener('wheel',e=>{e.preventDefault();const [wx,wy]=s2m(e.clientX,e.clientY);cam.s*=e.deltaY<0?1.15:.87;clampCam();cam.x=e.clientX-wx*cam.s;cam.y=e.clientY-wy*cam.s;clampCam();dirty=true},{passive:false});
function tap(x,y){
  if(!G)return;
  // counters first
  for(let i=counters.length-1;i>=0;i--){const c=counters[i];
    if(Math.abs(x-c.x)<=c.w/2+4&&Math.abs(y-c.y)<=c.h/2+6){
      if(c.owner===G.player){
        const idx=c.armies.findIndex(a=>a.id===sel.army);const a=c.armies[(idx+1)%c.armies.length];
        if(sel.army===a.id&&c.armies.length===1){sel.army=-1}else sel.army=a.id;
        sel.prov=c.prov;drawHighlight();renderCard();dirty=true;return;
      }
      if(sel.army>=0)break; // let enemy-province tap act as attack
      sel.prov=c.prov;drawHighlight();renderCard();dirty=true;return;
    }}
  const [mx,my]=s2m(x,y),ix=Math.floor(mx),iy=Math.floor(my);
  let pv=-1;
  if(ix>=0&&iy>=0&&ix<W&&iy<H)pv=MAP.pid[iy*W+ix];
  if(pv<0){sel.prov=-1;sel.army=-1;drawHighlight();renderCard();hint('');dirty=true;return}
  const a=G.armies.find(z=>z.id===sel.army);
  if(a&&a.owner===G.player&&pv!==a.prov){
    const ok=orderMove(a,pv);
    if(ok){toast(G.provs[pv].owner===G.player||allied(G.player,G.provs[pv].owner)?'الجيش في الطريق':(atWar(G.player,G.provs[pv].owner)?'الجيش يتحرك للهجوم':'تحرك'),'');
      sel.prov=pv;drawHighlight();renderCard();dirty=true;return}
    else{toast('مفيش طريق لهناك. لازم تكون في حرب أو الأرض ليك أو لحليف.','bad')}
  }
  sel.prov=pv;if(a&&pv===a.prov){}else if(a&&pv!==a.prov){}
  drawHighlight();renderCard();dirty=true;
}

/* ---------- card ---------- */
function renderCard(){
  const c=$('#card');
  if(!G){c.classList.remove('open');return}
  const a=G.armies.find(z=>z.id===sel.army);
  if(sel.army>=0&&!a)sel.army=-1;
  if(sel.prov<0&&!a){c.classList.remove('open');hint('');return}
  const pv=sel.prov>=0?sel.prov:a.prov,P=MAP.P[pv],pr=G.provs[pv],ow=G.nations[pr.owner];
  let h='<div class="flex"><h3 class="sp1"><span class="dot" style="background:'+rgb(ow.color)+'"></span>'+esc(P.name)+' <span class="sub">('+esc(ow.name)+')</span></h3><button class="ib" style="width:30px;height:30px" onclick="clearSel()">✕</button></div>';
  h+='<div class="sub">'+TERR[P.terr].n+' •  مصانع: '+pr.ind+' •  سكان: '+P.pop+(G.nations[pr.owner].cap===pv?' •  عاصمة':'')+'</div>';
  const here=armiesAt(pv);
  if(here.length){h+='<div class="sub" style="margin-top:4px">الجيوش هنا: '+here.map(x=>esc(G.nations[x.owner].name)+' ×'+x.divs.length).join(' ، ')+'</div>'}
  if(a&&a.owner===G.player){
    h+='<div class="item"><div class="t">جيشك المحدد: '+a.divs.length+' فرقة • القوة '+num(avgHp([a]))+'%</div><div class="sub">'+unitSummary(a)+'</div>'+
      '<div class="sub">'+(a.st==='moving'?'في الطريق...':a.st==='fighting'?'في معركة!':'جاهز. اضغط على مقاطعة مجاورة أو بعيدة علشان تحركه.')+'</div>'+
      '<div class="flex"><button class="btn alt" onclick="doSplit()">تقسيم نصفين</button><button class="btn alt" onclick="doStop()">إيقاف</button><button class="btn alt" onclick="clearArmy()">إلغاء التحديد</button></div></div>';
    hint('اضغط على المقاطعة اللي عايز الجيش يروحلها');
  } else hint('');
  if(pr.owner===G.player){
    const n=G.nations[G.player];
    h+='<div class="flex"><button class="btn" onclick="buildFactory('+pv+')"> مصنع جديد ('+FACTORY_COST+' إنتاج)</button>';
    const mine=here.filter(x=>x.owner===G.player);
    if(mine.length&&!a)h+='<button class="btn alt" onclick="selArmy('+mine[0].id+')">اختيار الجيش</button>';
    h+='</div>';
  }else if(!atWar(G.player,pr.owner)&&pr.owner!==G.player){
    h+='<div class="sub">مش في حرب مع '+esc(ow.name)+'. من قائمة الدول تقدر تعلن الحرب.</div>';
  }
  c.innerHTML=h;c.classList.add('open');
}
function unitSummary(a){const m={};for(const d of a.divs)m[d.t]=(m[d.t]||0)+1;return Object.keys(m).map(k=>UNITS[k].ic+' '+UNITS[k].n+' ×'+m[k]).join(' • ')}
function clearSel(){sel.prov=-1;sel.army=-1;drawHighlight();renderCard();dirty=true}
function clearArmy(){sel.army=-1;renderCard();dirty=true}
function selArmy(id){sel.army=id;renderCard();dirty=true}
function doSplit(){const a=G.armies.find(z=>z.id===sel.army);if(!a)return;const b=splitArmy(a);if(b){sel.army=b.id;toast('تم التقسيم. الجيش الجديد: '+b.divs.length+' فرقة','good')}else toast('مينفعش تقسم','bad');renderCard();dirty=true}
function doStop(){const a=G.armies.find(z=>z.id===sel.army);if(a&&a.st==='moving'){a.st='idle';a.path=[]}renderCard();dirty=true}
function buildFactory(pv){const N=G.nations[G.player];if(N.queue.length>=12)return toast('قايمة الإنتاج مليانة','bad');queueAdd(G.player,'fac',pv);toast('اتضاف مصنع لقايمة الإنتاج','good');if(panel==='prod')renderPanel()}

/* ---------- panels ---------- */
const PT={prod:'الإنتاج',res:'البحث العلمي',focus:'الأهداف الوطنية',dip:'الدول والدبلوماسية',army:'الجيوش'};
function openPanel(p){
  if(panel===p){closePanel();return}
  panel=p;$('#sheet').classList.add('open');$('#sheetTitle').textContent=PT[p]||'';
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.p===p));
  renderPanel();
}
function closePanel(){panel=null;$('#sheet').classList.remove('open');document.querySelectorAll('#nav button').forEach(b=>b.classList.remove('on'))}
function renderPanel(){
  if(!panel)return;const b=$('#sheetBody'),st=b.scrollTop;
  const N=G.nations[G.player];econ(G.player);let h='';
  if(panel==='prod'){
    h+='<div class="sub">دخل الإنتاج: <b>'+num(N.gross,1)+'</b> • تكلفة الجيش: <b>'+num(N.upkeep,1)+'</b> • الصافي: <b>'+num(N.ppNet,1)+'</b> يوميا • القوة البشرية: '+num(N.mp)+' (+'+num(N.mpRegen,1)+'/يوم)</div>';
    h+='<div class="flex" style="margin:6px 0">';
    for(const k in UNITS){const u=UNITS[k];h+='<button class="btn" onclick="addProd(\''+k+'\')">'+u.ic+' '+u.n+'<br><span style="font-weight:400;font-size:11px">'+unitCost(G.player,k)+' إنتاج • '+u.mp+' بشر • هجوم '+u.atk+' • دفاع '+u.def+'</span></button>'}
    h+='</div><div class="sub">المصانع تتبني من كارت أي مقاطعة بتاعتك على الخريطة.</div>';
    if(!N.queue.length)h+='<div class="item sub">القايمة فاضية. اختار حاجة تتصنع.</div>';
    N.queue.forEach((it,i)=>{
      const nm=it.k==='fac'?' مصنع في '+esc(MAP.P[it.prov].name):UNITS[it.k].ic+' '+UNITS[it.k].n;
      h+='<div class="item"><div class="flex"><div class="t sp1">'+nm+(i<4?'':' <span class="sub">(في الانتظار)</span>')+'</div><button class="btn red" onclick="cancelProd('+it.id+')">إلغاء</button></div><div class="bar"><i style="width:'+Math.min(100,it.prog/it.cost*100)+'%"></i></div><div class="sub">'+num(it.prog)+' / '+it.cost+'</div></div>';
    });
  }
  if(panel==='res'){
    h+='<div class="sub">نقاط البحث: <b>'+num(N.rpNet,2)+'</b> يوميا. بتبحث في حاجة واحدة في كل مرة.</div>';
    for(const k in TECHS){const t=TECHS[k],lv=N.techs[k],cur=N.research&&N.research.k===k;
      h+='<div class="item"><div class="flex"><div class="sp1"><div class="t">'+t.n+' <span class="sub">مستوى '+lv+'/3</span></div><div class="sub">'+t.d+'</div></div>';
      if(lv<3&&!cur)h+='<button class="btn" onclick="startRes(\''+k+'\')">ابحث ('+t.costs[lv]+')</button>';
      else if(cur)h+='<span class="sub">جاري البحث</span>';
      h+='</div>';
      if(cur)h+='<div class="bar"><i style="width:'+Math.min(100,N.research.prog/t.costs[lv]*100)+'%"></i></div>';
      h+='</div>'}
  }
  if(panel==='focus'){
    h+='<div class="sub">هدف واحد في كل مرة، بياخد 35 يوم.</div>';
    for(const f of FOCI){const done=N.foci.includes(f.id),cur=N.focus&&N.focus.id===f.id,av=focusAvailable(N,f);
      const rq=f.req.map(r=>FOCI.find(x=>x.id===r).n).join(' + ');
      h+='<div class="item"><div class="flex"><div class="sp1"><div class="t">'+(done?' ':cur?' ':av?'':' ')+f.n+'</div><div class="sub">'+f.d+(rq?' • يحتاج: '+rq:'')+'</div></div>';
      if(av&&!cur&&!N.focus)h+='<button class="btn" onclick="startFocus(\''+f.id+'\')">ابدأ</button>';
      h+='</div>';if(cur)h+='<div class="bar"><i style="width:'+((35-N.focus.left)/35*100)+'%"></i></div><div class="sub">باقي '+N.focus.left+' يوم</div>';h+='</div>'}
  }
  if(panel==='dip'){
    const nb=nbSet(G.player),en=new Set(enemiesOf(G.player));
    const pc=new Array(G.nations.length).fill(0);for(let i=0;i<MAP.m;i++)pc[G.provs[i].owner]++;
    const rel=n=>(n.id===G.player?0:en.has(n.id)?1:nb.has(n.id)?2:n.allies.includes(G.player)?3:4);
    const list=G.nations.filter(n=>!n.dead&&(n.id===G.player||rel(n)<4||pc[n.id]>=4)).sort((a,b)=>rel(a)-rel(b)||pc[b.id]-pc[a.id]).slice(0,45);
    h+='<div class="sub">بتظهر دولك والجيران والأعداء والحلفاء وأكبر الدول.</div>';
    for(const n of list){
      const me=n.id===G.player,war=atWar(G.player,n.id),al=allied(G.player,n.id)&&!me,tr=hasTruce(G.player,n.id),nb2=nb.has(n.id);
      h+='<div class="item"><div class="flex"><div class="sp1"><div class="t"><span class="dot" style="background:'+rgb(n.color)+'"></span>'+esc(n.name)+(me?' (أنت)':'')+'</div>'+
        '<div class="sub">أراضي '+pc[n.id]+' • فرق '+G.armies.filter(a=>a.owner===n.id).reduce((s,a)=>s+a.divs.length,0)+' • قوة '+num(nationPower(n.id))+
        (war?' • <b style="color:#ff7a6a">في حرب معاك</b>':'')+(al?' • <b style="color:#7fe3a0">حليف</b>':'')+(tr&&!war?' • هدنة':'')+'</div>'+
        (n.allies.length?'<div class="sub">حلفاء: '+n.allies.map(x=>esc(G.nations[x].name)).join('، ')+'</div>':'')+'</div>'+
        '<button class="btn alt" onclick="centerOn('+n.cap+');closePanel()">موقع</button></div>';
      if(!me){h+='<div class="flex">';
        if(war)h+='<button class="btn" onclick="offerPeace('+n.id+')">عرض سلام</button>';
        else if(al)h+='<button class="btn alt" onclick="doBreak('+n.id+')">إنهاء التحالف</button>';
        else{
          h+='<button class="btn red'+(tr||!nb2?' off':'')+'" onclick="doWar('+n.id+')">إعلان حرب'+(!nb2?' (مش جار)':tr?' (هدنة)':'')+'</button>';
          h+='<button class="btn alt" onclick="offerAlly('+n.id+')">عرض تحالف</button>';
        }
        h+='</div>'}
      h+='</div>'}
  }
  if(panel==='army'){
    const mine=G.armies.filter(a=>a.owner===G.player);
    h+='<div class="sub">'+N.divs+' فرقة في '+mine.length+' جيش • التكلفة '+num(N.upkeep,1)+' إنتاج يوميا</div>';
    if(!mine.length)h+='<div class="item sub">معندكش جيوش!</div>';
    for(const a of mine){h+='<div class="item"><div class="flex"><div class="sp1"><div class="t">'+a.divs.length+' فرقة في '+esc(MAP.P[a.prov].name)+'</div><div class="sub">'+unitSummary(a)+' • قوة '+num(avgHp([a]))+'% • '+(a.st==='moving'?'متحرك':a.st==='fighting'?'⚔ يقاتل':'جاهز')+'</div></div><button class="btn" onclick="selArmy('+a.id+');sel.prov='+a.prov+';drawHighlight();centerOn('+a.prov+');closePanel();renderCard()">اختار</button></div></div>'}
  }
  b.innerHTML=h;b.scrollTop=st;
}
function addProd(k){const N=G.nations[G.player];if(N.queue.length>=12)return toast('قايمة الإنتاج مليانة','bad');queueAdd(G.player,k);renderPanel()}
function cancelProd(id){const N=G.nations[G.player];N.queue=N.queue.filter(x=>x.id!==id);renderPanel()}
function startRes(k){const N=G.nations[G.player];N.research={k,prog:0};toast('بدأ البحث','good');renderPanel()}
function startFocus(id){const N=G.nations[G.player];N.focus={id,left:35};renderPanel()}
function doWar(id){
  if(!neighbors(G.player,id)||hasTruce(G.player,id))return;
  confirmBox('تعلن الحرب على '+G.nations[id].name+'؟ حلفاؤهم هيدخلوا الحرب معاهم.',()=>{declareWar(G.player,id);renderPanel();dirty=true});
}
function offerPeace(id){
  const w=G.wars.find(w=>(w.a===G.player&&w.b===id)||(w.a===id&&w.b===G.player));
  const r=peaceCheck(w);if(r.ok){makePeace(G.player,id);toast('تم السلام. هدنة 120 يوم','good')}else toast(r.why,'bad');renderPanel();dirty=true;
}
function offerAlly(id){
  const n=G.nations[id];
  if(enemiesOf(G.player).includes(id))return toast('في حرب معاهم','bad');
  const shared=enemiesOf(id).some(e=>enemiesOf(G.player).includes(e)),pw=nationPower(G.player)/(nationPower(id)+1);
  const free=!enemiesOf(id).length&&!enemiesOf(G.player).length&&pw>.5&&pw<2;
  if(shared||free){
    for(const e of enemiesOf(G.player))if(atWar(id,e)===false&&!allied(id,e)){/* ally joins on future wars */}
    makeAlly(G.player,id);toast(n.name+' وافقت على التحالف','good')
  }else toast(n.name+' رفضت التحالف. جرب لما يكون عندكم عدو مشترك.','bad');
  renderPanel();
}
function doBreak(id){breakAlly(G.player,id);renderPanel()}
function confirmBox(t,fn){
  const m=$('#modal');m.classList.remove('hidden');
  m.innerHTML='<div class="title" style="font-size:22px;margin-top:30vh">'+esc(t)+'</div><button class="btn big" id="cy">أيوه</button><button class="btn alt big" id="cn">لأ</button>';
  $('#cy').onclick=()=>{m.classList.add('hidden');fn()};$('#cn').onclick=()=>m.classList.add('hidden');
}

/* ---------- menus ---------- */
function showMenu(){
  const m=$('#modal');m.classList.remove('hidden');
  m.innerHTML='<div class="title" style="font-size:26px">القائمة</div>'+
   '<button class="btn big" id="mR">رجوع للعبة</button>'+
   '<button class="btn alt big" id="mS"> حفظ اللعبة</button>'+
   '<button class="btn alt big" id="mL"> سجل الأحداث</button>'+
   '<button class="btn alt big" id="mH">❓ طريقة اللعب</button>'+
   '<button class="btn red big" id="mN">لعبة جديدة</button>';
  $('#mR').onclick=()=>m.classList.add('hidden');
  $('#mS').onclick=()=>{toast(saveGame()?'تم الحفظ':'فشل الحفظ',saveGame()?'good':'bad')};
  $('#mL').onclick=showLog;$('#mH').onclick=()=>showHelp(true);
  $('#mN').onclick=()=>{m.classList.add('hidden');showStart()};
}
function showLog(){
  const m=$('#modal');
  m.innerHTML='<div class="title" style="font-size:24px">سجل الأحداث</div><div style="max-width:560px;margin:auto">'+G.log.map(l=>'<div class="item"><span class="sub">'+dateStr(l.day)+'</span><br>'+esc(l.t)+'</div>').join('')+'</div><button class="btn big" id="mB">رجوع</button>';
  $('#mB').onclick=showMenu;
}
const HELP='<div class="help" style="max-width:560px;margin:auto"><p> <b>الهدف:</b> سيطر على 40% من مقاطعات الخريطة، أو ابقى آخر دولة.</p><p> <b>الخريطة:</b> اسحب بصباعك للتحريك، وبصباعين للتكبير. اضغط على أي مقاطعة تشوف بياناتها.</p><p> <b>الجيوش:</b> اضغط على المربع الملون بتاعك لاختيار الجيش، وبعدين اضغط على المقاطعة اللي عايز تروحلها. لو أرض عدو في حرب معاك هيهاجم. التقسيم من الكارت.</p><p> <b>الإنتاج:</b> كل مصنع بيدي إنتاج يومي. الجيش بيكلف إنتاج كل يوم، فمتكترش من غير اقتصاد.</p><p> <b>البحث والأهداف:</b> بيدوك مميزات دايمة. ابدأهم بدري.</p><p> <b>الدبلوماسية:</b> تقدر تعلن الحرب على جيرانك، أو تتحالف. الحلفاء بيدخلوا الحرب معاك. الدول التانية ممكن تهاجمك بعد فترة، فجهّز دفاعك.</p><p><b>الجزر والبحر:</b> الخطوط المتقطعة على الخريطة طرق بحرية بين الجزر والقارات. الجيش بيعدي منها بس أبطأ 3 مرات.</p><p><b>العاصمة:</b> لو العاصمة وقعت الدولة كلها بتستسلم، احميها كويس!</p><p>⏱ <b>الوقت:</b> الأزرار فوق للإيقاف والسرعة. ابدأ بالإيقاف وانت بتخطط.</p><p> اللعبة بتتحفظ تلقائيا كل شهر.</p></div>';
function showHelp(fromMenu){
  const m=$('#modal');m.classList.remove('hidden');
  m.innerHTML='<div class="title" style="font-size:24px">طريقة اللعب</div>'+HELP+'<button class="btn big" id="mB">تمام</button>';
  $('#mB').onclick=()=>fromMenu?showMenu():m.classList.add('hidden');
}
function showEnd(){
  if(!G.over||G._shown)return;G._shown=true;speed=0;updateTop();
  const m=$('#modal');m.classList.remove('hidden');const win=G.over==='win';
  m.innerHTML='<div class="title" style="margin-top:22vh;color:'+(win?'#7fe3a0':'#ff7a6a')+'">'+(win?' نصر!':' هزيمة')+'</div><div class="tag">'+(win?'سيطرت على العالم في '+dateStr(G.day):'عاصمتك سقطت وبلدك استسلمت في '+dateStr(G.day))+'</div>'+
   (win?'<button class="btn big" id="eC">كمّل اللعب</button>':'')+'<button class="btn alt big" id="eN">لعبة جديدة</button>';
  if(win)$('#eC').onclick=()=>{m.classList.add('hidden');G.over=null;G._shown=false;G.keepGoing=true};
  $('#eN').onclick=()=>{m.classList.add('hidden');showStart()};
}

/* ---------- start screen ---------- */
let pick=0,diffPick=1,qSearch='';
function nationRank(i){const c=WORLD.countries[i];return c.F*3+Math.sqrt(c.pop/1e6)+c.pr.length*2}
function showStart(keepFocus){
  const s=$('#start');s.classList.remove('hidden');
  if(!MAP)MAP=genMap();
  if(!pick||pick<0)pick=WORLD.countries.findIndex(c=>c.n==='مصر');if(pick<0)pick=0;
  const has=!!localStorage.getItem('qadat_save');
  const order=WORLD.countries.map((c,i)=>i).sort((a,b)=>nationRank(b)-nationRank(a));
  let h='<div class="title">قادة الحرب</div><div class="tag">لعبة استراتيجية كبرى على خريطة العالم الحقيقية</div>';
  h+='<div class="tag" style="color:#ffd98a">اختار دولتك: <b id="pk">'+esc(WORLD.countries[pick].n)+'</b></div>';
  h+='<input id="qs" placeholder="دور على دولة..." value="'+esc(qSearch)+'" style="display:block;margin:0 auto 8px;width:min(360px,100%);padding:10px;border-radius:10px;border:1px solid #2c4560;background:#10202f;color:#fff;font:inherit;text-align:center;user-select:text;-webkit-user-select:text">';
  h+='<div class="ngrid" id="ng"></div>';
  h+='<div class="tag">مستوى الصعوبة</div><div class="diff">'+['سهل','عادي','صعب'].map((t,i)=>'<button data-d="'+i+'" class="'+(i===diffPick?'on':'')+'">'+t+'</button>').join('')+'</div>';
  h+='<button class="btn big" id="bGo">ابدأ لعبة جديدة</button>';
  if(has)h+='<button class="btn alt big" id="bCont">كمّل اللعبة المحفوظة</button>';
  h+='<button class="btn alt big" id="bHelp">طريقة اللعب</button>';
  s.innerHTML=h;
  const fill=()=>{
    const q=qSearch.trim();let list=order.filter(i=>!q||WORLD.countries[i].n.includes(q));
    if(!q)list=list.slice(0,24);else list=list.slice(0,40);
    if(!list.includes(pick)&&!q)list.push(pick);
    $('#ng').innerHTML=list.map(i=>{const c=WORLD.countries[i],pw=nationRank(i),t=pw>110?'قوة عظمى':pw>45?'قوة كبيرة':pw>20?'متوسطة':'صغيرة';
      return '<div class="ncard'+(i===pick?' sel':'')+'" data-n="'+i+'"><b><span class="dot" style="background:'+rgb(nationColor(i))+'"></span>'+esc(c.n)+'</b>'+c.pr.length+' مقاطعة • '+t+'</div>'}).join('')||'<div class="sub">مفيش نتيجة</div>';
    s.querySelectorAll('.ncard').forEach(e=>e.onclick=()=>{pick=+e.dataset.n;$('#pk').textContent=WORLD.countries[pick].n;fill()});
  };
  fill();
  $('#qs').oninput=e=>{qSearch=e.target.value;fill()};
  s.querySelectorAll('.diff button').forEach(e=>e.onclick=()=>{diffPick=+e.dataset.d;s.querySelectorAll('.diff button').forEach(x=>x.classList.toggle('on',+x.dataset.d===diffPick))});
  $('#bGo').onclick=()=>begin(false);
  if(has)$('#bCont').onclick=()=>begin(true);
  $('#bHelp').onclick=()=>{s.innerHTML='<div class="title" style="font-size:24px">طريقة اللعب</div>'+HELP+'<button class="btn big" id="bb">رجوع</button>';$('#bb').onclick=()=>showStart()};
  s.scrollTop=0;
}
function begin(cont){
  if(cont){if(!loadGame()){toast('مفيش لعبة محفوظة','bad');return}}
  else newGame(pick,diffPick);
  sel={prov:-1,army:-1};G._shown=false;
  $('#start').classList.add('hidden');$('#modal').classList.add('hidden');
  if(!off)initOff();else paintAll();
  speed=0;updateTop();closePanel();renderCard();fitCam();cam.s=Math.max(cam.s,2);centerOn(G.nations[G.player].cap);dirty=true;
  if(!cont)setTimeout(()=>showHelp(false),50);
}

/* ---------- wiring ---------- */
document.querySelectorAll('.sp').forEach(b=>b.onclick=()=>{speed=+b.dataset.sp;updateTop()});
document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>openPanel(b.dataset.p));
$('#sheetClose').onclick=closePanel;$('#btnMenu').onclick=showMenu;
addEventListener('resize',()=>{resize();if(G)clampCam()});
addEventListener('keydown',e=>{if(e.code==='Space'){speed=speed?0:1;updateTop();e.preventDefault()}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&G&&!G.over)saveGame()});
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
resize();showStart();requestAnimationFrame(loop);
/* test hooks */
window.__t={start:(n,d)=>{pick=n;diffPick=d;begin(false);$('#modal').classList.add('hidden')},step:n=>{for(let i=0;i<n;i++)tick();updateTop();dirty=true},get G(){return G},setSpeed:s=>{speed=s},openPanel,centerOn,sel,drawHighlight,renderCard,fit:()=>{fitCam();dirty=true},cam,tap,closeModal:()=>$('#modal').classList.add('hidden'),renderNow:()=>{render()}};
