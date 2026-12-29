import * as T from 'three';
import {group,add,box,rod,blob,tube,unlit,plaque,V,PI} from './world.js';
import {ink,canvas,pool,rnd} from './material.js';
import {mergeGroupMeshes} from './engine/MeshMerge.js';

// Local +Z faces the lobby. The exterior wall sits beyond a narrow light well.
export function courtyard(o,M){
 const root=group(o.root,4.96,0,5.5);root.rotation.y=-PI/2;
 const s=group(root),b=(m,...v)=>box(s,m,...v),r=(m,...v)=>rod(s,m,...v);
 const glow=unlit(0xfcd297,1.57),blue=unlit(0x39516a,.76),night=unlit(0x162331);
 const materials=Array.from({length:3},(_,k)=>new T.MeshStandardMaterial({
  transparent:true,roughness:.36,depthWrite:false,side:T.DoubleSide,metalness:.09,
  map:ink(canvas(512,300,(c,w,h)=>{
   const g=c.createLinearGradient(0,0,0,h);
   for(const [pos,col] of [[0,'#b4d7e896'],[.27,'#a8c9ce42'],[.54,'#a9c5d22f'],[.85,'#85a4bb89'],[1,'#bcd8e4ed']])g.addColorStop(pos,col);
   c.fillStyle=g;c.fillRect(0,0,w,h);
   for(let i=0;i<3700;i++){
    const u=rnd()*w,v=h*(1-rnd()**1.6);
    c.fillStyle=i%3?'#f5ffff41':'#12221642';
    c.fillRect(u,v,.64+1.38*rnd(),i%24?.7+rnd()*2:12+82*rnd())
   }
   c.globalCompositeOperation='destination-out';c.globalAlpha=.19;c.lineCap='round';c.lineWidth=31;
   for(let i=0;i<6;i++){
    c.beginPath();c.arc(270+k*26,348,171+i*12,3.78,5.93);c.stroke()
   }
  }))
 }));
 b(M.brick,0,3,-3.88,10.5,8,.23);b(M.snow,0,.13,-2.04,10,.28,4.05);
 for(let x of [-4.4,4.4])b(M.wall,x,2,-2,.2,6,4);
 for(let x of [-3.6,-1.34,1,3.26]){
  r(M.steel,x,2.4,-3.54,.082,6);
  for(let y of [1.49,4.45]){
   b(night,x+.62,y,-3.698,.982,1.67,.14);
   for(let v of [-1,1]){
    b(x===-1.34&&y>2?glow:blue,x+.62+v*.216,y,-3.604,.379,1.52,.035);
   }
   b(M.iron,x+.62,y+.079,-3.566,.95,.05,.092);
   b(M.snow,x+.62,y-.843,-3.48,1.26,.109,.53)
  }
 }
 const moon=new T.PointLight(0x97c5ef,8.8,6.08,1.52);moon.position.set(-.62,2.55,-2.75);root.add(moon);
 b(M.green,0,.64,0,.001+9.28,1.28,.24);b(M.plaster,0,3.43,0,9.28,.51,.25);
 b(M.iron,0,.12,.13,9.31,.234,.044);
 b(M.wood,0,1.29,.169,9.31,.089,.461);
 const cloth=M.fabric.clone();cloth.color.setHex(0x757c7c);
 for(let i=0;i<3;i++)b(cloth,-2.733+.005*i,1.354+.018*i,.233,.318,.024,.218,.011).rotation.y=-.18+.013*i;
 b(M.steel,0,3.16,.15,9.31,.1,.111);
 o.windows=[];
 for(let j=0;j<5;j++){
  const zn=[2.16,3.835,5.51,7.185,8.86][j],u=zn-5.5,operable=(j===0||j===3);
  b(M.paint,u,1.35,.07,1.688,.089,.25);
  for(const side of [-1,1]){
    b(M.wall,u+.808*side,2.22,0,.088,1.88,.3);
    b(M.iron,u+.77*side,2.219,.16,.038,1.8,.035);
    if(operable)r(M.gold,u+.74*side,1.991,.168,.011,1.26)
  }
  const sash=group(operable?root:s,u,1.4,.127);
  for(let side of [-1,1]){
   b(M.steel,u,.424*side+2.72,0,1.523,.055,.11);
   box(sash,M.paint,0,.43+.394*side,0,1.499,.08,.074);
   box(sash,M.iron,side*.723,.43,0,.053,.849,.082);
   for(let y of [2.696,2.916])r(M.black,u+side*.13,y,.088,.009,.088)
  }
  for(let k of [-1,0,1]){
    b(M.iron,u+.38*k,2.736,.009,.028,.886,.086);
    box(sash,M.steel,.38*k,.431,0,.026,.747,.071)
  }
  add(s,new T.PlaneGeometry(1.494,.79),materials[j%3],u,2.72,-.037);
  add(sash,new T.PlaneGeometry(1.42,.724),materials[(j+1)%3],0,.438,-.009);
  for(let k=0;k<9;k++)r(M.black,u-.712+k*.178,2.225,-.219,.01,1.76);
  b(M.iron,u,1.67,-.22,1.52,.034,.034);
  b(M.snow,u,1.357,-.3,1.59,.074,.293);
  if(!operable){
   for(let z of [-.54,.54])box(sash,M.iron,z,.41,.058,.093,.83,.04);
   continue
  }
  box(sash,M.black,0,.085,.041,.293,.15,.032,.012);
  const latch=group(sash,0,.085,.054);
  rod(latch,M.gold,0,0,.046,.034,.105,'z');
  rod(latch,M.gold,0,0,.1,.022,.247,'x');
  for(let x of [-.115,.115])blob(latch,M.gold,x,0,.1,.028,.029,.025);
  const light=new T.PointLight(0xb4defb,.05,3.95,1.86);light.position.set(u,1.91,.39);root.add(light);
  const slip=group(root,u-.418,1.344,.211);
  box(slip,M.paper,0,0,.073,.36,.006,.184);
  plaque(slip,0,.005,.073,.339,.146,j===0?'O. BISHOP':'NIGHT SHIFT',j===0?'CALL HOME':'RETURN THE KEY',0,'#e4d3a8','#392d25').rotation.x=-PI/2;
  const curtain=group(root,u+.494,1.346,.163);
  // A tagged draught strip lifts off the sill, exposing a child's hand-drawn knock code.
  box(curtain,M.paper,0,.005,.091,.314,.008,.175);
  const code=add(root,new T.PlaneGeometry(.32,.172),unlit(0xffffff),u+.494,1.342,.254);
  code.rotation.x=-PI/2;code.material.map=ink(canvas(420,240,c=>{
   c.fillStyle='#805330';c.fillRect(0,0,420,240);c.strokeStyle='#e3c18c';c.lineWidth=5;
   for(let x of [54,137,348]){c.beginPath();c.arc(x,106,21,0,PI*2);c.stroke()}
   c.beginPath();c.moveTo(233,36);c.lineTo(224,173);c.stroke()
  }));
  const v={sash,latch,slip,curtain,light,amount:0,open:false,u};
  const id=j===0?'northPane':'southPane';
  const item={id,p:V(4.673,1.486,zn),range:1.67,window:v};
  v.item=item;o.items.push(item);o.windows.push(v);
 }
 for(const u of [-4.498,4.49])b(M.plaster,u,2.222,.01,.61,1.861,.22);
 const motes=(n,k,alpha)=>{
  const pos=new Float32Array(n*3);
  for(let i=0;i<n;i++)pos.set([rnd()*k-k*.5,rnd()*3.58,-.33-rnd()*3.2],i*3);
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(pos,3));
  const flake=new T.Points(geometry,new T.PointsMaterial({color:0xd8efff,map:pool(),size:.026,transparent:true,depthWrite:false,opacity:alpha}));
  flake.frustumCulled=false;root.add(flake);return flake
 };
 o.flurry=motes(446,8.8,.85);for(const w of o.windows){w.flakes=motes(54,1.39,.44);w.flakes.position.x=w.u}
 mergeGroupMeshes(s);return o
}
export function liftPane(w,k,angle){
 w.amount=k;w.sash.position.y=1.4+k*.503;w.latch.rotation.z=angle;
 w.item.p.y=w.sash.position.y+.085;w.light.intensity=.19+.635*k
}
export function drafts(o,t,dt){
 const p=o.flurry.geometry.attributes.position;
 for(let i=0;i<p.count;i++)p.setY(i,(p.getY(i)+3.6-dt*(.62+i%7*.06))%3.6);
 p.needsUpdate=true;o.flurry.position.x=.09*Math.sin(t);
 for(const w of o.windows){
   const k=w.amount;
   w.slip.rotation.x=-k*(.262+.13*Math.sin(t*13));
   w.curtain.rotation.x=-k*(1.97+.1*Math.cos(t*9));
   w.flakes.visible=k>.07;
   if(!w.flakes.visible)continue;
   const a=w.flakes.geometry.attributes.position;
   for(let i=0;i<a.count;i++){
    const f=(t*(.44+.057*(i%8))+i*.618)%1;
    a.setY(i,1.47+k*(.047*(i%9))-1.341*f*f);
    a.setZ(i,.08+k*f*1.31)
   }
   a.needsUpdate=true
 }
}
