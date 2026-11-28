'use strict';
/* قادة الحرب - core: map, data, simulation, AI */
const W=WORLD.W,H=WORLD.H;
function mulberry(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function hash2(x,y,s){let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1274126177);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296}
function vnoise(x,y,s){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);const a=hash2(xi,yi,s),b=hash2(xi+1,yi,s),c=hash2(xi,yi+1,s),d=hash2(xi+1,yi+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
function fbm(x,y,s){return(vnoise(x,y,s)*.5+vnoise(x*2,y*2,s+1)*.25+vnoise(x*4,y*4,s+2)*.125+vnoise(x*8,y*8,s+3)*.0625)/.9375}

const TERR={plains:{n:'سهول',def:1,c:[116,150,84]},forest:{n:'غابات',def:1.2,c:[70,116,70]},hills:{n:'تلال',def:1.3,c:[150,140,92]},mountain:{n:'جبال',def:1.55,c:[128,124,118]},desert:{n:'صحراء',def:1,c:[196,174,112]}};
const UNITS={
 inf:{n:'مشاة',ic:'◆',cost:40,mp:4,atk:7,def:9,spd:1},
 mtn:{n:'قوات جبلية',ic:'◆',cost:60,mp:4,atk:7,def:9,spd:1},
 art:{n:'مدفعية',ic:'◆',cost:75,mp:3,atk:14,def:6,spd:.9},
 arm:{n:'مدرعات',ic:'◆',cost:120,mp:3,atk:18,def:9,spd:1.5}
};
const FACTORY_COST=160;
const TECHS={
 inf:{n:'تسليح المشاة',d:'+12% هجوم ودفاع للمشاة لكل مستوى',costs:[60,120,200]},
 arm:{n:'هندسة المدرعات',d:'+20% هجوم للمدرعات لكل مستوى',costs:[70,130,210]},
 art:{n:'المدفعية الثقيلة',d:'+20% هجوم للمدفعية لكل مستوى',costs:[60,120,200]},
 ind:{n:'الإنتاج الصناعي',d:'+10% إنتاج لكل مستوى',costs:[50,100,170]},
 log:{n:'اللوجستيات',d:'تعافي أسرع وحركة أسرع',costs:[50,110,180]},
 sci:{n:'المعاهد العلمية',d:'+25% بحث لكل مستوى',costs:[60,120,190]}
};
const FOCI=[
 {id:'mob',n:'تعبئة وطنية',d:'+30 قوة بشرية و +10% تجنيد',req:[]},
 {id:'ind1',n:'التصنيع المكثف',d:'+1 مصنع في 3 مقاطعات',req:[]},
 {id:'sci',n:'أكاديمية البحث',d:'+1 نقطة بحث يوميا',req:[]},
 {id:'army1',n:'إعادة التسليح',d:'3 فرق مشاة مجانا في العاصمة',req:['mob']},
 {id:'ind2',n:'المجمع الصناعي الكبير',d:'+2 مصنع في العاصمة و +10% إنتاج',req:['ind1']},
 {id:'tank',n:'عقيدة المدرعات',d:'فرقتا مدرعات مجانا + المدرعات أرخص 15%',req:['ind1','sci']},
 {id:'draft',n:'التجنيد الشامل',d:'+60 قوة بشرية والمشاة أرخص 15%',req:['mob','army1']},
 {id:'unity',n:'الوحدة الوطنية',d:'+1 تعافي يوميا لكل الفرق',req:['sci']}
];
const PALETTE=[[205,70,70],[70,125,210],[225,185,55],[75,170,105],[170,105,200],[225,135,55],[65,175,190],[150,150,158],[140,95,65],[210,110,150],[125,160,60],[95,100,185],[240,240,240]];
function nationColor(i){const c=WORLD.countries[i],b=PALETTE[Math.min(c.col,12)],h=((i*2654435761)>>>0)%100/100,k=.88+h*.24;return[Math.min(255,b[0]*k),Math.min(255,b[1]*k),Math.min(255,b[2]*k)]}
const MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
function dateStr(day){const d=new Date(Date.UTC(2027,0,1+day));return d.getUTCDate()+' '+MONTHS[d.getUTCMonth()]+' '+d.getUTCFullYear()}

/* ---------- world map (real data, built offline into world.js) ---------- */
let MAP=null;
function genMap(){
  const pid=new Int16Array(W*H),t2=new Float32Array(W*H),rle=WORLD.rle;let k=0;
  for(let i=0;i<rle.length;i+=2){const v=rle[i],n=rle[i+1];pid.fill(v,k,k+n);k+=n}
  const m=WORLD.provs.length,P=WORLD.provs.map((p,i)=>({id:i,name:p.n,c:p.c,lx:p.lx,ly:p.ly,cx:p.cx,cy:p.cy,nb:p.nb.slice(),cells:[],tsum:0,pop:1,ind0:1,terr:'plains'}));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;t2[i]=fbm(x/W*9,y/H*6,40);const p=pid[i];if(p>=0){P[p].cells.push(i);P[p].tsum+=t2[i]}}
  for(const p of P){const tv=p.tsum/Math.max(1,p.cells.length),lat=84-p.cy/H*140;p.terr=tv>.60?'mountain':tv>.54?'hills':(tv<.40||(Math.abs(lat)<30&&Math.abs(lat)>14&&tv<.50))?'desert':tv>.47?'forest':'plains';delete p.tsum}
  const C=WORLD.countries;
  C.forEach((c,ci)=>{
    const n=c.pr.length,pp=Math.max(1,Math.min(12,Math.round(Math.sqrt(c.pop/n/1e6))+1));
    let base=Math.min(10,Math.max(1,Math.floor(c.F/n))),rem=Math.max(0,c.F-base*n);
    c.pr.forEach(i=>{P[i].pop=pp;P[i].ind0=base});
    for(let r=0;r<rem;r++){const i=c.pr[r%n===0?(c.pr.indexOf(c.cap)):r%n];if(P[i].ind0<10)P[i].ind0++;else{const j=c.pr.find(z=>P[z].ind0<10);if(j!=null)P[j].ind0++}}
  });
  const sea=new Set(WORLD.sea.map(e=>e[0]+'_'+e[1]));
  return{pid,land:null,P,m,caps:C.map(c=>c.cap),owner0:P.map(p=>p.c),t2,sea,N:C.length};
}
function isSea(a,b){return MAP.sea.has(a<b?a+'_'+b:b+'_'+a)}

/* ---------- game state ---------- */
let G=null;
const R=()=>G.rng();
function newGame(playerId,diff,seed){
  if(!MAP)MAP=genMap();
  const rs=seed||((Math.random()*1e9)|0);
  G={v:1,day:0,player:playerId,diff:diff??1,seed:rs,rngState:rs,nextId:1,
    nations:[],provs:[],armies:[],wars:[],truce:{},log:[],over:null};
  G.rng=mulberry(rs);
  WORLD.countries.forEach((d,i)=>G.nations.push({id:i,name:d.n,color:nationColor(i),cap:d.cap,dead:false,pp:0,mp:50,rp:0,
    techs:{inf:0,arm:0,art:0,ind:0,log:0,sci:0},research:null,focus:null,foci:[],queue:[],allies:[],
    mods:{pp:0,rp:0,infCost:1,armCost:1,regen:0,mp:0},start:0,upkeep:0,ppNet:0,rpNet:0,popTotal:d.pop}));
  MAP.P.forEach((p,i)=>{
    const o=MAP.owner0[i];
    G.provs.push({owner:o,ind:p.ind0});
    G.nations[o].start++;
  });
  // initial armies
  for(const n of G.nations){
    const mine=provsOf(n.id);
    const count=2+Math.round(mine.length*.8)+Math.round(Math.sqrt(n.popTotal/1e6)/3);
    const border=mine.filter(i=>MAP.P[i].nb.some(b=>G.provs[b].owner!==n.id));
    for(let k=0;k<count;k++){
      const where=(k<3)?n.cap:(border.length?border[(R()*border.length)|0]:n.cap);
      addDivs(n.id,where,k%5===4?'art':'inf',1);
    }
  }
  const pairs=[],nbs=G.nations.map(n=>nbSet(n.id));
  for(const a of G.nations)for(const b of nbs[a.id])if(a.id<b&&a.id!==playerId&&b!==playerId)pairs.push([a.id,b]);
  const taken=new Set();
  for(const [a,b] of pairs){if(taken.has(a)||taken.has(b))continue;if(R()<.35){makeAlly(a,b);taken.add(a);taken.add(b)}}
  logEv('بدأت اللعبة. أنت تقود '+G.nations[playerId].name,'good');
  return G;
}
function nbSet(a){const r=new Set();for(let i=0;i<MAP.m;i++)if(G.provs[i].owner===a)for(const j of MAP.P[i].nb){const o=G.provs[j].owner;if(o!==a)r.add(o)}return r}
function neighbors(a,b){return nbSet(a).has(b)}
function logEv(t,kind){G.log.unshift({day:G.day,t,kind});if(G.log.length>120)G.log.pop();if(typeof onEvent==='function')onEvent(t,kind)}
function nat(i){return G.nations[i]}
function provsOf(n){const r=[];for(let i=0;i<MAP.m;i++)if(G.provs[i].owner===n)r.push(i);return r}
function atWar(a,b){return G.wars.some(w=>(w.a===a&&w.b===b)||(w.a===b&&w.b===a))}
function enemiesOf(a){const r=[];for(const w of G.wars){if(w.a===a)r.push(w.b);else if(w.b===a)r.push(w.a)}return r}
function allied(a,b){return a===b||G.nations[a].allies.includes(b)}
function makeAlly(a,b){if(!allied(a,b)){G.nations[a].allies.push(b);G.nations[b].allies.push(a)}}
function breakAlly(a,b){G.nations[a].allies=G.nations[a].allies.filter(x=>x!==b);G.nations[b].allies=G.nations[b].allies.filter(x=>x!==a)}
function truceKey(a,b){return a<b?a+'_'+b:b+'_'+a}
function hasTruce(a,b){return (G.truce[truceKey(a,b)]||0)>G.day}
function addDivs(owner,prov,type,n){
  let a=G.armies.find(x=>x.owner===owner&&x.prov===prov&&x.st==='idle');
  if(!a){a={id:G.nextId++,owner,prov,divs:[],st:'idle',path:[],days:0,fp:-1};G.armies.push(a)}
  for(let i=0;i<n;i++)a.divs.push({t:type,hp:100});
  return a;
}
function armyPower(a){let s=0;for(const d of a.divs){const u=UNITS[d.t];s+=(u.atk+u.def)/2*d.hp/100}return s}
function nationPower(n){let s=0;for(const a of G.armies)if(a.owner===n)s+=armyPower(a);return s}
function armiesAt(p){return G.armies.filter(a=>a.prov===p)}

/* ---------- war & diplomacy ---------- */
function declareWar(a,b){
  if(atWar(a,b)||a===b)return false;
  if(allied(a,b))return false;
  const sa=provsOf(a).length,sb=provsOf(b).length;
  G.wars.push({a,b,start:G.day,sa,sb});
  logEv(nat(a).name+' أعلنت الحرب على '+nat(b).name,(a===G.player||b===G.player)?'bad':'');
  for(const x of nat(b).allies)if(!atWar(x,a)&&!allied(x,a)&&!nat(x).dead){G.wars.push({a,b:x,start:G.day,sa,sb:provsOf(x).length});logEv(nat(x).name+' دخلت الحرب دفاعا عن حليفتها','')}
  for(const x of nat(a).allies)if(!atWar(x,b)&&!allied(x,b)&&!nat(x).dead){G.wars.push({a:x,b,start:G.day,sa:provsOf(x).length,sb});logEv(nat(x).name+' انضمت للحرب مع حليفتها','')}
  return true;
}
function makePeace(a,b){
  G.wars=G.wars.filter(w=>!((w.a===a&&w.b===b)||(w.a===b&&w.b===a)));
  G.truce[truceKey(a,b)]=G.day+120;
  // pull armies out of each other's land
  for(const ar of G.armies){
    if(ar.st==='fighting'&&((ar.owner===a&&G.provs[ar.fp].owner===b)||(ar.owner===b&&G.provs[ar.fp].owner===a))){ar.st='idle';ar.path=[]}
    if(ar.owner===a&&G.provs[ar.prov].owner===b||ar.owner===b&&G.provs[ar.prov].owner===a){const h=nat(ar.owner).cap;ar.prov=nat(ar.owner).dead?ar.prov:h;ar.st='idle';ar.path=[]}
  }
  logEv('تم السلام بين '+nat(a).name+' و '+nat(b).name,'');
}
function warLoss(n,w){const start=(w.a===n)?w.sa:w.sb;return Math.max(0,1-provsOf(n).length/Math.max(1,start))}
function peaceCheck(w){
  const la=warLoss(w.a,w),lb=warLoss(w.b,w),dur=G.day-w.start;
  if(la>=.15||lb>=.15)return{ok:true};
  if(dur>=120)return{ok:true};
  return{ok:false,why:'ما زالوا يريدون القتال. جرّب بعد '+Math.max(1,120-dur)+' يوما أو بعد أن يخسروا 15% من أراضيهم.'};
}
function capitulate(loser,winner){
  const L=nat(loser);if(L.dead)return;
  L.dead=true;
  let n=0;for(let i=0;i<MAP.m;i++)if(G.provs[i].owner===loser){G.provs[i].owner=winner;n++;if(typeof paintProv==='function')paintProv(i)}
  G.armies=G.armies.filter(a=>a.owner!==loser);
  for(const a of G.armies)if(a.st==='fighting'&&G.provs[a.fp].owner===a.owner){a.st='idle';a.path=[]}
  G.wars=G.wars.filter(w=>w.a!==loser&&w.b!==loser);
  for(const x of G.nations)x.allies=x.allies.filter(y=>y!==loser);
  L.allies=[];
  logEv(L.name+' استسلمت! '+nat(winner).name+(n?' ضمت '+n+' مقاطعة':' ضمت أراضيها'),'good');
  if(loser===G.player&&!G.over){G.over='lose'}
  checkWin();
}
function checkWin(){
  if(G.over||G.keepGoing)return;
  const mine=provsOf(G.player).length;
  if(mine>=Math.ceil(MAP.m*.4)||G.nations.every(n=>n.dead||n.id===G.player))G.over='win';
}
function capture(pv,by){
  const p=G.provs[pv],old=p.owner;if(old===by)return;
  p.owner=by;if(typeof paintProv==='function')paintProv(pv);
  if(typeof onCapture==='function')onCapture(pv,by,old);
  if(nat(old).cap===pv){
    const left=provsOf(old);const lost=1-left.length/Math.max(1,nat(old).start);
    logEv('سقطت عاصمة '+nat(old).name+' بيد '+nat(by).name+'!',(old===G.player||by===G.player)?(old===G.player?'bad':'good'):'');
    if(!left.length||lost>=.4)capitulate(old,by);
    else{left.sort((a,b)=>G.provs[b].ind-G.provs[a].ind);nat(old).cap=left[0];logEv(nat(old).name+' نقلت عاصمتها إلى '+MAP.P[left[0]].name,'')}
  }
  else if(provsOf(old).length===0){capitulate(old,by)}
}

/* ---------- movement & combat ---------- */
function armySpeed(a){let s=9;for(const d of a.divs)s=Math.min(s,UNITS[d.t].spd);return s*(1+.12*nat(a.owner).techs.log)}
function stepDays(a,to){let d=Math.max(1,Math.round(3/armySpeed(a)));if(to!=null&&isSea(a.prov,to))d*=3;return d}
function passable(owner,pv){const o=G.provs[pv].owner;return allied(owner,o)}
function findPath(a,target){
  const me=a.owner,from=a.prov;if(from===target)return[];
  const q=[from],prev=new Map([[from,-1]]);
  while(q.length){
    const u=q.shift();
    for(const v of MAP.P[u].nb){
      if(prev.has(v))continue;
      const o=G.provs[v].owner;
      const ok=allied(me,o)||atWar(me,o);
      if(!ok)continue;
      prev.set(v,u);
      if(v===target){const path=[];let c=v;while(c!==from){path.unshift(c);c=prev.get(c)}return path}
      if(allied(me,o))q.push(v); // only expand through friendly land
    }
  }
  return null;
}
function orderMove(a,target){
  const path=findPath(a,target);if(!path||!path.length)return false;
  if(a.st==='fighting'){a.fp=-1}
  a.path=path;a.st='moving';a.days=stepDays(a,path[0]);a.fp=-1;return true;
}
function splitArmy(a){
  if(a.divs.length<2||a.st==='fighting')return null;
  const half=Math.floor(a.divs.length/2),moved=a.divs.splice(a.divs.length-half,half);
  const b={id:G.nextId++,owner:a.owner,prov:a.prov,divs:moved,st:'idle',path:[],days:0,fp:-1};
  if(a.st==='moving'){b.st='idle'}
  G.armies.push(b);return b;
}
function mergeArmies(){
  const idle={};
  for(const a of G.armies){if(a.st!=='idle')continue;const k=a.owner+'_'+a.prov;if(idle[k]){idle[k].divs.push(...a.divs);a.divs=[]}else idle[k]=a}
  G.armies=G.armies.filter(a=>a.divs.length>0);
}
function topPower(list,key,terr,atkSide,provTerr){
  const arr=[];
  for(const a of list){const t=nat(a.owner).techs;
    for(const d of a.divs){
      const u=UNITS[d.t];let v=u[key];
      if(d.t==='inf')v*=1+.12*t.inf;if(d.t==='arm'&&key==='atk')v*=1+.2*t.arm;if(d.t==='art'&&key==='atk')v*=1+.2*t.art;
      if(d.t==='mtn'&&(provTerr==='mountain'||provTerr==='hills'))v*=1.5;
      arr.push(v*d.hp/100)}}
  arr.sort((x,y)=>y-x);let s=0;arr.forEach((v,i)=>s+=i<12?v:v*.3);return s;
}
function allDivs(list){let n=0;for(const a of list)n+=a.divs.length;return n}
function avgHp(list){let s=0,n=0;for(const a of list)for(const d of a.divs){s+=d.hp;n++}return n?s/n:0}
function hurt(list,dmg){const n=allDivs(list);if(!n)return;const each=dmg/n;for(const a of list)for(const d of a.divs)d.hp-=each*(.8+R()*.4)}
function retreat(a){
  const opts=MAP.P[a.prov].nb.filter(b=>allied(a.owner,G.provs[b].owner));
  a.st='idle';a.path=[];a.fp=-1;
  if(!opts.length){a.divs=[];return}
  opts.sort((x,y)=>(MAP.P[x].nb.filter(z=>atWar(a.owner,G.provs[z].owner)).length)-(MAP.P[y].nb.filter(z=>atWar(a.owner,G.provs[z].owner)).length));
  a.prov=opts[0];
}
function resolveBattles(){
  const groups={};
  for(const a of G.armies)if(a.st==='fighting'&&a.fp>=0)(groups[a.fp]=groups[a.fp]||[]).push(a);
  for(const k in groups){
    const fp=+k,atk=groups[k].filter(a=>a.divs.length&&a.st==='fighting');if(!atk.length)continue;
    const owner=atk[0].owner;
    const defs=G.armies.filter(d=>d.prov===fp&&d.divs.length&&atk.some(a=>atWar(a.owner,d.owner)));
    const tr=MAP.P[fp].terr,T=TERR[tr].def;
    if(!defs.length){ // walk in
      capture(fp,owner);
      for(const a of atk){a.prov=fp;a.fp=-1;if(a.path.length&&a.path[0]===fp)a.path.shift();if(a.path.length){a.st='moving';a.days=stepDays(a,a.path[0])}else{a.st='idle'}}
      continue;
    }
    const A=topPower(atk,'atk',tr,true,tr)*.6*(.8+R()*.4);
    const D=topPower(defs,'def',tr,false,tr)*T*.6*(.8+R()*.4);
    hurt(defs,A);hurt(atk,D);
    for(const a of [...atk,...defs])a.divs=a.divs.filter(d=>d.hp>0);
    for(const a of atk)if(a.divs.length&&avgHp([a])<30){retreat(a)}
    for(const d of defs)if(d.divs.length&&avgHp([d])<15){retreat(d)}
  }
  G.armies=G.armies.filter(a=>a.divs.length>0);
}
function moveArmies(){
  for(const a of G.armies){
    if(a.st!=='moving'||!a.path.length)continue;
    a.days--;if(a.days>0)continue;
    const nx=a.path[0],o=G.provs[nx].owner;
    if(atWar(a.owner,o)){
      const defs=G.armies.filter(d=>d.prov===nx&&atWar(a.owner,d.owner));
      if(defs.length){a.st='fighting';a.fp=nx}
      else{capture(nx,a.owner);if(G.armies.includes(a)){a.prov=nx;a.path.shift();if(a.path.length){a.days=stepDays(a,a.path[0])}else a.st='idle'}}
    } else if(allied(a.owner,o)){
      a.prov=nx;a.path.shift();if(a.path.length)a.days=stepDays(a,a.path[0]);else a.st='idle';
    } else {a.st='idle';a.path=[]}
  }
}

/* ---------- economy ---------- */
function econ(n){
  const N=nat(n);let ind=0,pop=0;
  for(let i=0;i<MAP.m;i++)if(G.provs[i].owner===n){ind+=G.provs[i].ind;pop+=MAP.P[i].pop}
  let divs=0;for(const a of G.armies)if(a.owner===n)divs+=a.divs.length;
  const mult=1+.1*N.techs.ind+N.mods.pp;
  const gross=ind*mult*(n===G.player?1:[.7,.95,1.25][G.diff]);
  N.upkeep=divs*.35;N.ppNet=Math.max(1,gross-N.upkeep);
  N.rpNet=(1+(N.mods.rp))*(1+.25*N.techs.sci)+(provsOf(n).length>0?0:0);
  N.mpRegen=pop*.05*(1.1+N.mods.mp);
  N.ind=ind;N.gross=gross;N.divs=divs;N.pop=pop;
}
function unitCost(n,t){const N=nat(n);let c=UNITS[t].cost;if(t==='inf'||t==='mtn')c*=N.mods.infCost;if(t==='arm')c*=N.mods.armCost;return Math.round(c)}
function queueAdd(n,k,prov){
  const N=nat(n);
  const cost=k==='fac'?FACTORY_COST:unitCost(n,k);
  N.queue.push({k,prov:prov==null?-1:prov,prog:0,cost,id:G.nextId++});
}
function applyFocus(N,id){
  const own=provsOf(N.id);
  if(id==='mob'){N.mp+=30;N.mods.mp+=.1}
  if(id==='ind1'){const c=own.filter(i=>G.provs[i].ind<8);for(let k=0;k<3&&c.length;k++){const j=(R()*c.length)|0;G.provs[c[j]].ind++;c.splice(j,1)}}
  if(id==='sci')N.mods.rp+=1;
  if(id==='army1')addDivs(N.id,N.cap,'inf',3);
  if(id==='ind2'){G.provs[N.cap].ind=Math.min(10,G.provs[N.cap].ind+2);N.mods.pp+=.1}
  if(id==='tank'){addDivs(N.id,N.cap,'arm',2);N.mods.armCost*=.85}
  if(id==='draft'){N.mp+=60;N.mods.infCost*=.85}
  if(id==='unity')N.mods.regen+=1;
  if(N.id===G.player)logEv('اكتمل الهدف الوطني: '+FOCI.find(f=>f.id===id).n,'good');
}
function focusAvailable(N,f){return !N.foci.includes(f.id)&&f.req.every(r=>N.foci.includes(r))}
function econDaily(n){
  const N=nat(n);if(N.dead)return;
  econ(n);
  N.mp=Math.min(N.mp+N.mpRegen,400);
  // production
  let rem=N.ppNet;
  for(const it of N.queue.slice(0,4)){
    if(rem<=0)break;
    const put=Math.min(rem,it.cost-it.prog,it.cost/8);it.prog+=put;rem-=put;
  }
  for(const it of [...N.queue]){
    if(it.prog<it.cost-1e-6)continue;
    if(it.k==='fac'){
      const pr=G.provs[it.prov];
      if(pr&&pr.owner===n&&pr.ind<10)pr.ind++;
      N.queue=N.queue.filter(x=>x!==it);
      if(n===G.player)logEv('اكتمل بناء مصنع في '+MAP.P[it.prov].name,'good');
    } else {
      const u=UNITS[it.k];
      if(N.mp>=u.mp){
        N.mp-=u.mp;
        const cap=G.provs[N.cap].owner===n?N.cap:provsOf(n)[0];
        if(cap!=null)addDivs(n,cap,it.k,1);
        N.queue=N.queue.filter(x=>x!==it);
        if(n===G.player)logEv('وصلت فرقة جديدة: '+u.n,'good');
      }
    }
  }
  // research
  if(N.research){
    N.research.prog+=N.rpNet;
    const cost=TECHS[N.research.k].costs[N.techs[N.research.k]];
    if(N.research.prog>=cost){N.techs[N.research.k]++;if(n===G.player)logEv('اكتمل البحث: '+TECHS[N.research.k].n+' مستوى '+N.techs[N.research.k],'good');N.research=null}
  }
  // focus
  if(N.focus){N.focus.left--;if(N.focus.left<=0){N.foci.push(N.focus.id);applyFocus(N,N.focus.id);N.focus=null}}
}
function recover(){
  for(const a of G.armies){
    if(a.st==='fighting')continue;
    const N=nat(a.owner),home=G.provs[a.prov].owner===a.owner;
    const r=(home?1.6:.5)+.4*N.techs.log+N.mods.regen;
    for(const d of a.divs)d.hp=Math.min(100,d.hp+r);
  }
}

/* ---------- AI ---------- */
function aiEconomy(n){
  const N=nat(n);
  if(!N.research){const ks=Object.keys(TECHS).filter(k=>N.techs[k]<3);if(ks.length){const k=ks[(R()*ks.length)|0];N.research={k,prog:0}}}
  if(!N.focus){const f=FOCI.filter(f=>focusAvailable(N,f));if(f.length){const pick=f[(R()*f.length)|0];N.focus={id:pick.id,left:35}}}
  if(N.queue.length<3){
    const at=enemiesOf(n).length>0,r=R();
    if(r<(at?.12:.3)){const c=provsOf(n).filter(i=>G.provs[i].ind<6);if(c.length)queueAdd(n,'fac',c[(R()*c.length)|0])}
    else{const t=r<.55?'inf':r<.7?'mtn':r<.85?'art':'arm';queueAdd(n,t)}
  }
}
function aiArmies(n){
  const enemies=enemiesOf(n);
  if(!enemies.length)return;
  const mine=G.armies.filter(a=>a.owner===n&&a.st==='idle');
  for(const a of mine){
    if(!a.divs.length)continue;
    const adjE=MAP.P[a.prov].nb.filter(b=>enemies.includes(G.provs[b].owner));
    if(adjE.length){
      let best=-1,bs=-1e9;
      for(const b of adjE){
        const defs=armiesAt(b).filter(d=>enemies.includes(d.owner));
        const dp=defs.length?topPower(defs,'def',0,false,MAP.P[b].terr)*TERR[MAP.P[b].terr].def:0;
        const mp=topPower([a],'atk',0,true,MAP.P[b].terr);
        const cap=enemies.includes(G.provs[b].owner)&&nat(G.provs[b].owner).cap===b?25:0;
        const sc=(dp===0?30:(mp/(dp+.1)-1.5)*10)+cap;
        if(sc>bs){bs=sc;best=b}
      }
      if(bs>0.5||(G.provs[best].owner!==undefined&&armiesAt(best).every(d=>!enemies.includes(d.owner)))){orderMove(a,best)}
    } else {
      // move toward nearest enemy-adjacent friendly province
      const path=pathToFront(a,enemies);
      if(path&&path.length)orderMove(a,path[path.length-1]);
    }
  }
}
function pathToFront(a,enemies){
  const me=a.owner,from=a.prov,q=[from],prev=new Map([[from,-1]]);
  while(q.length){const u=q.shift();
    for(const v of MAP.P[u].nb){if(prev.has(v))continue;const o=G.provs[v].owner;
      if(enemies.includes(o)){ // u is front
        const path=[];let c=u;while(c!==from){path.unshift(c);c=prev.get(c)}return path}
      if(allied(me,o)){prev.set(v,u);q.push(v)}}}
  return null;
}
function aiDiplomacy(n){
  const N=nat(n);if(n===G.player||N.dead)return;
  const en=enemiesOf(n);
  // peace
  for(const w of G.wars.filter(w=>w.a===n||w.b===n)){
    const other=w.a===n?w.b:w.a;if(other===G.player)continue;
    if(peaceCheck(w).ok&&R()<.4)makePeace(w.a,w.b);
  }
  if(en.length>=2)return;
  if(G.day<30)return;
  const chance=[.04,.08,.14][G.diff];
  if(R()>chance)return;
  const myP=nationPower(n);if(myP<6)return;
  const nbs=nbSet(n),cand=G.nations.filter(o=>!o.dead&&nbs.has(o.id)&&!allied(n,o.id)&&!hasTruce(n,o.id));
  let best=null,bs=0;
  for(const o of cand){const r=myP/(nationPower(o.id)+1);if(o.id===G.player&&(G.diff===0||G.day<[200,150,90][G.diff]))continue;if(r>1.6&&r>bs){bs=r;best=o}}
  if(best)declareWar(n,best.id);
}
function aiAutoPlayer(){ // for tests / autoplay of player's nation
  aiEconomy(G.player);aiArmies(G.player);
}

/* ---------- daily tick ---------- */
function tick(){
  G.day++;
  for(const n of G.nations)econDaily(n.id);
  moveArmies();resolveBattles();recover();
  if(G.day%2===0)mergeArmies();
  for(const n of G.nations){
    if(n.dead||n.id===G.player)continue;
    if((G.day+n.id)%3===0)aiEconomy(n.id);
    if((G.day+n.id)%2===0)aiArmies(n.id);
    if((G.day+n.id)%10===0)aiDiplomacy(n.id);
  }
  checkWin();
}
function saveGame(){
  const o={v:1,day:G.day,player:G.player,diff:G.diff,seed:G.seed,nextId:G.nextId,
    nations:G.nations,provs:G.provs,armies:G.armies,wars:G.wars,truce:G.truce,log:G.log.slice(0,40),over:G.over,rs:G.rng.state};
  try{localStorage.setItem('qadat_save',JSON.stringify(o));return true}catch(e){return false}
}
function loadGame(){
  try{const s=localStorage.getItem('qadat_save');if(!s)return false;const o=JSON.parse(s);
    if(!MAP)MAP=genMap();
    G={...o,rng:mulberry(o.seed+o.day*7919)};return true}catch(e){return false}
}
