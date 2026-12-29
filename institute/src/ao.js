import * as T from 'three';
import {mergeGroupMeshes} from './engine/MeshMerge.js';
import {V,box,rod,blob,tube,group,add,vial,unlit,PI} from './world.js';
import {chasePath,move,clear,resolve} from './layout.js';
import {face} from './face.js';
import {rnd} from './material.js';

const smooth=T.MathUtils.smoothstep;
function cloth(parent,m,rows,count=28){
 const p=[],uv=[],idx=[];
 rows.forEach(([y,w,d,x,z],j)=>{
  for(let i=0;i<=count;i++){
   const a=i*2*PI/count,f=.014*Math.sin(a*8+j*.41)+.008*Math.sin(17*a);
   p.push(x+(w+f)*Math.sin(a),y,z+(d+f)*Math.cos(a));uv.push(i/count,1-j/(rows.length-1));
   if(i&&j){const n=j*(count+1)+i;idx.push(n-count-2,n-count-1,n,n-count-2,n,n-1)}
  }
 });
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const mat=m.clone();mat.side=T.DoubleSide;return add(parent,g,mat,0,0,0)
}
function strand(parent,mat,points,r){
 const curve=new T.CatmullRomCurve3(points.map(a=>V(...a))),steps=17;
 const geo=new T.TubeGeometry(curve,steps,Math.max(.005,r),8,false);
 const attrs=geo.attributes.position,pos=V();
 for(let j=0;j<=steps;j++){
  const t=j/steps,centre=curve.getPointAt(t),k=(1.05+.148*Math.sin(j*1.64))*(1-t**1.24)+.018;
  for(let i=0;i<=8;i++){
    const n=j*9+i;pos.fromBufferAttribute(attrs,n).sub(centre).multiplyScalar(k).add(centre);attrs.setXYZ(n,pos.x,pos.y,pos.z)
  }
 }
 geo.computeVertexNormals();return add(parent,geo,mat,0,0,0);
}
function creep(g,m,x,y,z,k,size=1){
 for(let n=0;n<k;n++){
   const a=n*2.381,b=(.061+rnd()*.125)*size,dx=Math.cos(a)*b,dz=Math.sin(a)*b;
   const h=(.11+rnd()*.385)*size;
   const c=n%3===0?m.flesh:n%5===0?m.wine:m.bark;
   const pts=[[x,y,z],[x+dx*.83,y+.109*size,z+dz*.66],[x+dx*1.68,y+.09*size,z+dz*1.63],[x+dx*1.87,y-h*.38,z+dz*1.37],[x+dx*1.8-.044*size,y-h*.84,z+dz*.84],[x+dx*1.5,y-h,z+dz*1.1]];
   strand(g,c,pts,(.012+rnd()*.033)*size);
   if(n%2===0){
     strand(g,m.flesh,[pts[2],pts[3],[x+2*dx,y-h*.47,z+dz*1.82],[x+dx*2.15,y-h*.71,z+dz*2.06]],.009*size)
   }
   blob(g,c,x+dx*1.38,y+.062*size,z+dz*1.39,.033*size,.066*size,.034*size)
 }
}
export class Ao {
 constructor(scene,m){
  const root=this.root=group(scene),chest=this.chest=group(root,0,1.055,0);
  this.chains=[];
  this.pos=root.position;
  this.carry=vial(root,m,0,1.51,.25);this.carry.visible=false;
  const body=group(chest);
  cloth(body,m.coat,[[-.413,.397,.353,.02,.068],[-.27,.374,.311,.013,.04],[0,.283,.22,0,0],[.25,.316,.215,0,0],[.51,.379,.238,-.037,.028],[.69,.423,.218,-.036,.089],[.79,.35,.214,-.027,.151],[.84,.174,.129,-.046,.19]]);
  blob(body,m.coat,-.035,.732,.081,.397,.168,.219);
  for(let i=0;i<7;i++)blob(body,m.rust,.013,.59-i*.111,.27-i*.009,.017,.017,.014);
  for(const s of [-1,1])tube(body,m.bone,[[s*.181,.81,.22],[s*.211,.716,.295],[s*.083,.421,.266],[s*.024,.302,.235]],.024);
  box(body,m.black,-.201,.428,.254,.112,.169,.009).rotation.z=.125;
  box(body,m.paper,-.201,.428,.26,.104,.148,.007).rotation.z=.125;
  box(body,m.red,-.198,.406,.27,.08,.022,.006);
  // Cloth folds and a frayed seam follow the coat instead of a flat colour strip.
  for(const side of [-1,1]){
   tube(body,m.paper,[[side*.071,.409,.268],[side*.062,.173,.223],[side*.045,-.105,.246],[side*.132,-.393,.234]],.009)
   box(body,m.coat,side*.188,.021,.203,.17,.189,.032,.01).rotation.y=side*.45;
   tube(body,m.bone,[[side*.102,.119,.221],[side*.176,.097,.229],[side*.27,.118,.171]],.005);
  }
  for(let n=0;n<17;n++){
    const a=rnd()*6.28,x=Math.sin(a),z=Math.cos(a);
    strand(body,n%3?m.coat:m.bone,[[x*.338,-.31,z*.252],[x*.367,-.396,z*.254],[x*.392,-.427-rnd()*.107,z*.273]],rnd()*.018+.005)
  }
  creep(body,m,-.325,.692,.12,16);
  creep(body,m,.27,.76,-.06,9);
  for(let i=0;i<16;i++)blob(body,m.flesh,-.207+rnd()*.23,.847+rnd()*.093,-.015+rnd()*.13,.068,.186,.069).rotation.x=-rnd()*.9;
  rod(body,m.flesh,-.04,.845,.22,.112,.243);
  const head=this.head=group(chest,-.037,.943,.305);
  const skin=m.flesh.clone();skin.color.setHex(0xf4e8d0);
  const skull=add(head,face(1,false),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72}),0,.013,.017);
  skull.scale.set(1.32,1.48,1.29);
  for(let j=0;j<9;j++){
    const dx=.061+rnd()*.055;
    strand(head,j%3?m.bark:skin,[[.123,.103,.048],[dx,.062,.131],[dx*.88,-.02,.144],[dx*.93,-.065-rnd()*.07,.134]],.004+rnd()*.012)
  }
  const specs=group(head,0,.032,.168);specs.rotation.z=-.118;
  for(let s of [-1,1]){
   add(specs,new T.TorusGeometry(.049,.0056,8,24),m.gold,.058*s,0,0).scale.y=.85;
   if(s===1){
     const lens=blob(specs,new T.MeshStandardMaterial({transparent:true,opacity:.23,color:0xf4b555,roughness:.11,metalness:.36}),.058,.001,0,.046,.038,.005);
     lens.material.depthWrite=false
   }
   rod(specs,m.gold,s*.123,.003,-.088,.0045,.186,'z')
  }
  rod(specs,m.gold,0,.007,.005,.005,.031,'x');
  for(let i=0;i<34;i++)tube(head,i%3?m.steel:m.bone,[[.022,.229,-.04],[-.108,.17,.049],[-.125+rnd()*.078,.082+rnd()*.044,.133]],.0048);
  for(let j=0;j<52;j++){
    const a=j*2.41,c=Math.cos(a),s=Math.sin(a),y=.132+rnd()*.061;
    if(s>.29)continue;
    tube(head,j%2?m.steel:m.bone,[[c*.106,y,s*.122],[c*.148,y-.062,s*.159],[c*.142,y-.172,s*.165-.023]],.0057)
  }
  blob(specs,unlit(0xffc069),.034,.016,.009,.007,.004,.003);
  creep(head,m,.111,.047,-.055,9,.46);mergeGroupMeshes(head);
  mergeGroupMeshes(body);
  for(const s of [-1,1]){
   const hip=group(root,s*.153,1.009,0),leg=group(hip),knee=group(hip,0,-.493,0);
   blob(leg,m.iron,0,-.267,0,.123,.314,.125);
   blob(knee,m.iron,0,-.191,0,.109,.311,.118);box(knee,m.black,0,-.426,.067,.21,.165,.357,.047);
   const upper=group(chest,s*.354,.654,.092),sleeve=group(upper),elbow=group(upper,0,-.466,0),hand=group(elbow,0,-.511,.013);
   cloth(sleeve,m.coat,[[-.398,.125,.123,0,0],[-.369,.135,.14,0,0],[-.343,.122,.131,0,0],[-.309,.147,.142,0,0],[-.238,.139,.143,0,0],[-.127,.158,.15,0,0],[.031,.145,.152,0,0],[.111,.108,.14,0,0],[.152,.047,.09,0,0]],22);
   blob(sleeve,m.bark,0,-.393,0,.119,.148,.12);
   blob(elbow,skin,0,-.211,0,.105,.339,.109);
   for(let i=0;i<5;i++){
    const x=.078*Math.cos(i*1.25),z=.079*Math.sin(i*1.25);
    tube(elbow,m.bark,[[x,.044,z],[x*1.32,-.128,z*1.32],[x*.62,-.358,z*.95],[.054,-.469,z]],.017)
   }
   blob(hand,skin,0,-.064,0,.098,.138,.061);
   tube(hand,skin,[[-s*.068,-.03,.021],[-s*.109,-.087,.034],[-s*.109,-.129,.079],[-s*.085,-.156,.102]],.026);
   for(let j=-1.5;j<=1.5;j++){
    const h=.149-.025*Math.abs(j),x=j*.037;
    tube(hand,skin,[[x,-.132,.025],[x*1.24,-.177,.029],[x*1.3,-.165-h*.6,.072],[x*1.21,-.145-h,.084]],.018);
    blob(hand,m.bone,x*1.21,-.149-h,.084,.014,.026,.012)
   }
   if(s<0)creep(sleeve,m,0,-.139,0,11);
   mergeGroupMeshes(leg);mergeGroupMeshes(knee);mergeGroupMeshes(sleeve);mergeGroupMeshes(hand);mergeGroupMeshes(elbow,new Set([hand]));
   this.chains.push({s,hip,knee,upper,elbow,hand})
  }
  const contact=new T.MeshBasicMaterial({color:0x060400,opacity:.58,transparent:true,depthWrite:false});
  add(root,new T.CircleGeometry(.437,24),contact,0,.016,0).rotation.x=-PI/2;
  this.reset()
 }
 reset(){
  this.pos.set(-6.33,0,-2.8);this.root.rotation.y=0;this.root.visible=false;this.wind=0;this.nextFoot=0;this.lure=0;
  this.carry.visible=false;this.phase=0;this.stun=0;this.cooldown=0;this.awake=false;
  this.goal=null;this.alert=0;this.pathTime=0;this.target=null;this.swing=0;this.patrol=0;this.seen=false;
 }
 wake(p,quiet){
  this.root.visible=this.awake=true;this.noise(p,quiet?1.1:8);
  if(quiet){this.goal=V(-6.62,0,2.32);this.alert=3}
 }
 noise(p,t=6){this.goal=p.clone();this.alert=t;this.pathTime=0}
 animate(t,dt,speed=0,bow=0,hold=0){
  const hurt=Math.min(1,this.stun*3);
  this.phase+=dt*speed*5.91;
  const swing=Math.min(1,speed*.6)*Math.sin(this.phase);
  this.chest.position.y=1.054+Math.sin(t*2)*.013+Math.abs(swing)*.042-.14*hurt-.145*bow;
  // Shorten the hip hinge when recoiling. Keep the lower front of the coat clear of the knees.
  this.chest.position.z=.043+.156*hurt+.151*bow+.035*Math.abs(swing);
  this.chest.rotation.set(.192+.026*Math.cos(t*1.7)+hurt*.172+bow*.245,.089*swing,-.056+swing*.042);
  this.head.rotation.set(-.19+.058*Math.sin(t*3)+.22*hurt+.4*bow,.17*Math.sin(t*1.9),.21+.015*Math.sin(t*27));
  for(const {s,hip,knee,upper,elbow,hand} of this.chains){
   hip.rotation.x=-.041+s*swing*.46;knee.rotation.x=.206+Math.max(0,-s*swing*.63);
   upper.rotation.set(-.194-swing*s*.48-hurt*.378-this.swing*1.73-.46*hold,-s*.04,s*(.149+.37*hurt+.15*this.swing));
   elbow.rotation.set(-.279-.18*Math.sin(t*1.42+s)-1.684*hold,0,-s*(.12+.661*hold));
   hand.rotation.x=-.095+.1*Math.sin(t*3+s)
  }
 }
 cradle(t){
  const amount=smooth(t,.08,1.36),close=smooth(t,1.44,4.05);
  // One world object, two independent shoulder-space solves.
  const target=V(-.07+.046*close,.15+close*.318,.871-close*.439);
  const recognition=smooth(t,9,11.4)*(1-smooth(t,12.1,14.7));
  this.head.rotation.x+=.38*close-.34*smooth(t,13,17)+.18*recognition;
  this.head.rotation.y-=.29*smooth(t,9.7,12.96);
  this.chest.position.y-=.056*recognition;
  this.chest.rotation.z-=.071*smooth(t,10,13.4);
  this.head.rotation.z+=.15*smooth(t,8,13);
  this.carry.visible=t>.43;
  this.carry.position.copy(target).applyQuaternion(this.chest.quaternion).add(this.chest.position);
  this.carry.quaternion.copy(this.chest.quaternion).multiply(new T.Quaternion().setFromAxisAngle(V(0,0,1),-1.21+close*1.05));
  for(const {s,upper,elbow,hand} of this.chains){
    const dst=target.clone().add(V(s*.082,s*.029-.092,.012)).sub(upper.position);
    const d=Math.min(1.049,Math.max(.148,dst.length())),a=.466,b=.603,along=(d*d+a*a-b*b)/(2*d);
    const axis=dst.normalize(),pole=V(s*.58,-1,.22);
    pole.addScaledVector(axis,-axis.dot(pole)).normalize();
    const bend=axis.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    const down=V(0,-1,0),q=new T.Quaternion().setFromUnitVectors(down,bend.clone().normalize());
    const low=axis.multiplyScalar(d).sub(bend).normalize().applyQuaternion(q.clone().invert());
    upper.quaternion.slerp(q,amount);
    elbow.quaternion.slerp(new T.Quaternion().setFromUnitVectors(down,low),amount);
    hand.rotation.x=-.072-.219*amount;
  }
 }
 step(g,dt){
  if(!this.awake)return;
  const p=g.pos, time=g.elapsed,dist=p.distanceTo(this.pos);
  this.cooldown=Math.max(0,this.cooldown-dt);this.stun=Math.max(0,this.stun-dt);this.pathTime-=dt;this.alert-=dt;
  this.swing=Math.max(0,this.swing-dt*2.77);
  const sees=clear(this.pos,p,g.map.walls)&&dist<(g.flash?15:g.crouch?4.4:8.3);
  this.seen=sees;this.lure=Math.max(0,this.lure-dt);
  let speed=0;
  if(this.stun<=0){
   if((this.lure<=0||dist<1.77)&&(sees||dist<(g.run?10:g.moving&&!g.crouch?5.6:0))){this.goal=p.clone();this.alert=4.1}
   if(g.hasVial)this.goal=p.clone();else if(!this.goal||this.alert<=0||(!sees&&this.goal.distanceTo(this.pos)<.42&&this.lure<=0)){
     const loop=[[-6.58,-5.71],[0,-6.54],[6.67,-5.7],[6.84,4.6],[0,4.84],[-6.68,4.29]];
     const a=loop[this.patrol++%loop.length];this.noise(V(a[0],0,a[1]),10.7)
   }
   if(this.pathTime<=0){
    const target=this.goal.clone();
    resolve(target,g.map.coll,.419);
    this.target=chasePath(this.pos,target,g.map.coll,.402);
    this.pathTime=.19
   }
   const openPath=sees&&clear(this.pos,p,g.map.coll,.396);
   if(openPath&&(this.lure<=0||dist<1.77))this.target=p;
   const canHit=!g.hasVial&&sees&&dist<1.61&&clear(this.pos,p,g.map.coll,.038);
   const dx=this.target.x-this.pos.x,dz=this.target.z-this.pos.z;
   const l=Math.hypot(dx,dz);
   if(l>.02){
    const angle=Math.atan2(dx,dz)-this.root.rotation.y;
    this.root.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(dt*7.5,1);
    speed=this.cooldown>.71?0:sees?2.47:1.73;
    if(g.hasVial){speed*=.79;if(dist<1.924&&sees||g.haunt?.charge>0)speed=0}
    if(canHit&&dist<1.22)speed=0;
    const d=Math.min(l,speed*dt);
    move(this.pos,dx/l*d,dz/l*d,g.map.coll,.405)
   }
   if(canHit&&this.cooldown<=0){
     if(!this.wind){this.wind=.71;g.fx.thud(.46,this.pos);g.fx.sound?.(621,250,.416,.16,0,'bandpass',this.pos)}
     else if((this.wind-=dt)<=0){
      this.wind=0;this.cooldown=2.65;this.swing=1;
      if(dist<1.54&&clear(this.pos,p,g.map.coll))g.hit()
     }
   }else this.wind=0
  }else this.wind=0;
  if(this.wind>0)this.swing=.22;
  if(this.stun<=0&&this.goal&&dist<13&&time>(this.nextFoot||0)&&speed>.1){
    this.nextFoot=time+.94/Math.max(1.3,speed);
    const foot=this.phase%6.28>3.14;
    g.fx.thud(foot?.459:.358,this.pos);
    g.fx.sound?.(foot?940:606,163,.36,.15,.099,'bandpass',this.pos);
    if(Math.abs(this.pos.x)>5.5)g.fx.sound?.(438,381,.414,.036,.086,'triangle',this.pos)
  }
  this.animate(time,dt,speed);
 }
}
