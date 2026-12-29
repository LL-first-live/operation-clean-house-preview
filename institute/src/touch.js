import * as T from 'three';
import {V,PI} from './world.js';
import {move} from './layout.js';
import {liftPane} from './courtyard.js';
const ease=T.MathUtils.smoothstep,clamp=T.MathUtils.clamp;
const tap=(t,at,w)=>ease(t,at-.13,at)*(1-ease(t,at,at+w));

// Timing is measured from the start of each gesture, not from a delayed audio callback.
export function startTouch(g,i,kind=i.id,muted=false){
 if(g.action||g.lift)return;
 const pane=i.window,source=i.p.clone();
 let handle=i.handle||pane?.latch||g.map.root;
 if(kind==='knock'){source.set(.16,1.52,10.126);handle=g.map.front}
 if(kind==='photo')source.set(2.317,1.195,6.03);
 if(kind==='key')source.set(-7.375,1.095,2.142);
 if(kind==='phone')source.copy(g.map.phone.position).y+=.021;
 if(kind==='sample')source.copy(g.map.sample.position);
 const prop={key:g.map.key,photo:g.map.portrait,phone:g.map.phone,sample:g.map.sample,night:g.map.print}[kind];
 const duration=pane?1.36:kind==='knock'?2.66:kind==='sample'?1.01:kind==='phone'?1.19:kind==='lift'?1.11:.844;
 g.fx.sound(984,238,.36,.049,0,'bandpass');
 const a=g.action={type:kind,generic:true,source,contact:source.clone(),box:{handle},duration,
  reach:0,t:0,pane,prop,muted,origin:prop?.position.clone(),rotation:prop?.quaternion.clone(),
  keyTurn:kind==='lift',isPress:kind==='descent',isOpen:pane?.open};
 g.ads=false;g.hint('',0);
 if(a.keyTurn){g.map.insert.visible=true;g.map.insert.rotation.z=0}
 if(kind==='phone'){a.timeLeft=g.ringTime;g.ringTime=0}
 if(kind==='sample'){g.ao.wind=0;g.ao.stun=Math.max(g.ao.stun,.76)}
}
function putBack(a){
 if(a.prop){a.prop.position.copy(a.origin);a.prop.quaternion.copy(a.rotation)}
}
export function cancelTouch(g){
 const a=g.action;if(!a||a.committed||a.cancelling||a.type==='slam'||a.sound)return;
 a.cancelling=.21;a.was=a.reach;
 if(a.pane)liftPane(a.pane,+a.isOpen,a.isOpen?1.26:0);
 if(a.keyTurn)g.map.insert.visible=false;
 if(a.type==='knock')g.map.ring.rotation.x=0;
 if(a.type==='bolt')a.box.handle.rotation.z=0;
 if(a.type==='phone')g.ringTime=Math.max(1,a.timeLeft||1);
 putBack(a);
}
export function unwind(g,dt){
 const a=g.action;if(!a?.cancelling)return false;
 a.cancelling=Math.max(0,a.cancelling-dt);a.reach=a.was*ease(a.cancelling,0,.21);
 if(a.type==='relay'){const b=g.map.buttons[a.index];b.cap.position.y=b.rest}
 if(a.type==='open'||a.type==='turn')a.box.handle.rotation.z*=a.reach;
 if(!a.cancelling)g.action=null;
 return true
}
export function stepTouch(g,dt){
 const a=g.action,t=a.t+=dt,k=a.type,w=a.pane,u=t/a.duration;
 const sound=g.fx;
 a.reach=ease(u,0,.44)*(1-ease(u,.64,1));
 a.grasp=ease(u,.29,.46)*(1-ease(u,.74,.99));
 if(w){
  const q=ease(t,.45,1.056),angle=(a.isOpen?1-ease(t,.887,1.111):ease(t,.284,.477))*1.26;
  a.reach=ease(t,.03,.326)*(1-ease(t,1.085,1.35));a.grasp=a.reach*.65;
  if(!a.committed&&t>=.334){a.committed=true;sound.click(.43)}
  liftPane(w,a.isOpen?1-q:q,angle);
  a.contact.copy(w.item.p);a.contact.x-=.021;
  if(!a.scrape&&t>.46){
   a.scrape=true;sound.sound(970,138,.68,.33,0,'bandpass',a.source);
   sound.sound(277,185,.34,.043,.033,'triangle',a.source)
  }
  if(!a.latched&&t>1.042){
   a.latched=true;w.open=!a.isOpen;sound.thud(.22,a.source);
   if(w.open&&!g.discovered){
    g.discovered=true;g.say('[ Two taps against the sill. One from the drain below. ]',3.12);
    sound.knock(w.item.p,0,.35);sound.knock(w.item.p,.29,.35);sound.knock(V(5.7,-1.5,w.item.p.z),1.038,.95)
   }
  }
 }else if(k==='bolt'){
   const h=a.box.handle;
   h.rotation.z=-.29*ease(t,.33,.458)*(1-ease(t,.518,.716));
   h.localToWorld(a.contact.set(.093,0,.061));
   if(t>.399&&!a.committed){
    a.committed=true;sound.click(.312);sound.thud(.17,a.source);
    if(g.floor===1&&g.ao.awake)g.ao.noise(g.pos,3);
    g.say(g.floor?'[ The bolt grinds against its housing. ]':'[ Locked from the other side. ]',1.92)
   }
 }else if(k==='knock'){
   a.grasp=.68*ease(t,.24,.56);a.reach=ease(t,.024,.521)*(1-ease(t,1.573,2.068));
   const ring=g.map.ring;
   ring.rotation.x=-.925*(ease(t,.56,.864)*(1-ease(t,.868,1.029))+ease(t,1.106,1.382)*(1-ease(t,1.386,1.525)));
   ring.localToWorld(a.contact.set(0,-.168,.01));
   if(!a.first&&t>.505){a.first=true;sound.click(.076)}
   if(!a.committed&&t>1.02){a.committed=true;sound.knock(a.source,0,.79)}
   if(!a.second&&t>1.519){a.second=true;sound.knock(a.source,0,.78)}
   if(!a.reply&&t>2.323){
    a.reply=true;g.knocked=true;sound.knock(V(.15,1.5,9.8),0,1.21,true);
    g.say('[ One knock from inside. ]',2.21);g.shake=g.reduce?0:.006;
   }
 }else if(a.keyTurn||a.isPress){
  const click=a.keyTurn?.44:.36;
  a.reach=ease(t,0,click)*(1-ease(t,a.duration-.29,a.duration));
  a.grasp=a.keyTurn?a.reach*.8:.18;
  if(a.keyTurn){
   g.map.insert.rotation.z=-1.37*ease(t,.468,.728)*(1-ease(t,.749,.913));
   const k=g.map.insert;
   k.position.copy(a.source);k.position.z+=.018+.096*(1-a.reach);
   k.visible=a.reach>.61;
   a.contact.z=k.position.z+.04
  }else{
   g.map.latchButton.position.z=7.722-.031*tap(t,.445,.138);
   a.contact.z=a.source.z+.03*tap(t,.445,.138);
  }
  if(!a.committed&&t>=click){a.committed=true;sound.click(.27)}
  if(!a.stop&&u>.68){a.stop=true;sound.thud(.21,a.source)}
 }else{
  const pick=ease(u,.421,.907);
  a.reach=ease(u,.01,.413)*(1-ease(u,.815,1));
  if(!a.committed&&u>.407){
   a.committed=true;sound.click(k==='key'?.28:.094);
   sound.sound(k==='key'?2595:3450,578,.303,.122,0,'bandpass',a.source);
   if(k==='key')sound.sound(2739,2176,.29,.042,.057,'sine',a.source)
  }
  if(a.prop){
   const offset=g.pos.clone().sub(a.source).setY(0).normalize().multiplyScalar(pick*(k==='sample'?.17:.112));
   offset.y=pick*(k==='sample'?.59:.184);
   a.prop.position.copy(a.origin).add(offset);
   a.prop.quaternion.copy(a.rotation);a.prop.rotateX(k==='photo'?.28*pick:-.29*pick);a.prop.rotateZ(.14*pick);
   a.contact.copy(a.source).add(offset);
   if(k==='phone'){
    a.contact.x-=.045;a.contact.z+=.048;
    a.prop.rotateX(.99*pick);a.prop.rotateY(-.26*pick);
   }
  }
 }
 if(t<a.duration)return;
 g.action=null;putBack(a);
 if(w||k==='knock'||k==='bolt')return;
 if(k==='lift'||k==='descent'){
   if(a.keyTurn)g.map.insert.visible=false;
 if(a.type==='knock')g.map.ring.rotation.x=0;
 if(a.type==='bolt')a.box.handle.rotation.z=0;
   g.lift=.001;g.liftDing=false;g.fx.door(false,a.source);
   g.say(k==='lift'?'Service lift   /   B1   Listening gallery':'Service lift   /   B3',2.22);
   if(k==='descent'){g.savedAmmo=g.ammo;g.before=[...g.found]}
   document.getElementById('prompt').textContent='';document.getElementById('objective').textContent=g.task()[0];return
 }
 if(k==='phone'){g.pickup(a.muted);return}
 if(k==='key'){g.hasKey=true;g.map.key.visible=false;g.map.access.color.setHex(0x37dcab)}
 if(k==='sample'){
   g.map.sample.visible=false;g.hasVial=true;g.flash=true;g.found.add('gate');
   g.ao.lure=0;g.ao.stun=2.7;g.ao.wind=0;g.ao.noise(g.pos,25)
 }
 g.guideTime=g.assist=0;g.read(k)
}

// Let the body travel first. Project a bounded shoulder reach from the new eye
// position. The player's collision disc stays planted and the eye cannot enter a wall.
export function lean(g,c){
 const a=g.action;if(!a?.contact||a.reach<=.001)return;
 const p=a.source||a.contact,planar=V(p.x-c.position.x,0,p.z-c.position.z);
 const f=a.reach,d=planar.length();
 const step=clamp(d-.705,0,g.reduce?.29:1.15)*f;
 planar.normalize().multiplyScalar(step);
 move(c.position,planar.x,planar.z,g.map.coll,.18);
 const dy=clamp(c.position.y-(p.y+.275),-.34,1.02);
 c.position.y-=dy*f;
 const delta=p.clone().sub(c.position);
 const horizontal=Math.hypot(delta.x,delta.z);
 const yaw=Math.atan2(-delta.x,-delta.z)-g.yaw;
 const angle=Math.atan2(Math.sin(yaw),Math.cos(yaw));
 const limit=g.reduce?.095:.64;
 c.rotation.y+=clamp(angle,-limit,limit)*f*.8;
 c.rotation.x+=clamp(Math.atan2(delta.y,horizontal)-g.pitch,-limit,limit)*f*.86;
 if(!g.reduce)c.rotation.z+=.008*f
}
