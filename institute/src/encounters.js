import * as T from 'three';
import {V,PI} from './world.js';
import {move,clear} from './layout.js';
import {porter,moth,crown} from './apparitions.js';

const ease=T.MathUtils.smoothstep,clamp=T.MathUtils.clamp;
const facing=V(),offset=V();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function look(o,point,dt){
 const yaw=Math.atan2(point.x-o.position.x,point.z-o.position.z)-o.rotation.y;
 o.rotation.y+=Math.atan2(Math.sin(yaw),Math.cos(yaw))*Math.min(1,dt*7)
}
function visible(g,p,threshold){
 return clear(g.pos,p,g.map.walls)&&g.cam.getWorldDirection(facing).dot(offset.subVectors(p,g.cam.position).normalize())>=threshold
}
export class Encounters{
 constructor(g){
  const M=g.lib.M;
  this.watch=porter(g.levels[2].root,M);this.wing=moth(g.levels[1].root,M);
  this.ribs=crown(g.ao.chest,M);
  this.reset()
 }
 reset(){
  this.watch.root.visible=this.wing.root.visible=false;
  this.listening='idle';this.ear=0;this.heard=V();this.wakeAt=0;
  this.warning=false;this.status='perched';this.time=0;this.light=0;this.flight=0;
  this.open=0;this.knocks=0;this.response=0;this.rest=0;this.lastTap=-100;
  this.armed=false;this.charge=0;this.sweep=0;this.distress=0;
  this.ribs(0,0)
 }
 haunt(g){
  const o=this.watch.root;
  o.visible=true;o.rotation.x=0;o.scale.setScalar(1);o.position.set(g.pos.x>0?-2.56:2.56,0,6.25);o.rotation.y=PI;
  this.heard.set(g.pos.x,0,2.38);this.listening='listen';this.ear=0;this.wind=0;this.quiet=0;
  this.nextFoot=0;this.lunge=0;this.recover=0;
  g.map.latch.color.setHex(0xb1452d);g.fx.knock(o.position);g.say('[ Brass resonates behind you. ]',2.4);
  g.guideTime=0;g.hint('C   Crouch. Let the room go quiet.',4.3)
 }
 release(g){
  this.listening='clear';this.ear=0;g.guideTime=7;
  g.map.latch.color.setHex(0xabdcf8);g.fx.click(.51);
  g.say('[ The blue lift unlocks. ]',2.33)
 }
 gallery(g,dt){
  if(!g.relay.struck||this.listening==='idle')return;
  const o=this.watch.root,p=o.position,t=this.ear+=dt;
  if(this.listening==='clear'){
   look(o,this.heard,dt);o.rotation.x=.37*ease(t,.23,1.44);
   this.watch.pose(g.elapsed,0,0,true);return
  }
  if(g.moving&&!g.crouch){this.heard.copy(g.pos);this.quiet=0}
  const d=distance(g.pos,p);this.lunge=Math.max(0,this.lunge-dt);this.recover=Math.max(0,this.recover-dt);
  if(this.wind>0){
   this.wind-=dt;
   if(this.wind<=0){
    this.wind=0;this.lunge=.52;this.recover=1.41;
    g.fx.sound(1953,78,.54,.44,0,'bandpass',p);
    if(d<2.13&&!g.crouch&&clear(p,g.pos,g.map.coll))g.hit(p);
   }
  }else if(t>.96&&this.recover<=0){
   const len=distance(this.heard,p);
   look(o,this.heard,dt);
   if(len>1.74){
    const k=Math.min(1,dt*(g.run?3.48:1.636)/len);
    move(p,(this.heard.x-p.x)*k,(this.heard.z-p.z)*k,g.map.coll,.4);
    if(t>this.nextFoot){this.nextFoot=t+.57;g.fx.thud(.34,p);g.fx.sound(1750,1102,.268,.035,.085,'triangle',p)}
   }
   if((len<1.82||d<1.67)&&t>1.32){
     this.wind=.95;g.fx.sound(169,459,.956,.18,0,'triangle',p);
     if(d<2.52)g.say(g.crouch?'[ Hold low. ]':'[ The horns draw breath. Get low. ]',1.18)
   }
  }
  this.watch.pose(g.elapsed,this.wind>0?1:0,Math.sin(this.lunge*PI/.52),this.wind>0||this.recover>0);
  if(g.crouch)this.quiet+=dt;else this.quiet=0;
  if(t>3.52&&this.quiet>=2.24&&g.pos.z>=5.53)this.release(g);
  const near=distance(g.pos,p);
  if(near>.001&&near<.89){
   const k=(.89-near)/near;
   move(g.pos,(g.pos.x-p.x)*k,(g.pos.z-p.z)*k,g.map.coll)
  }
 }
 shot(g,ray){
  const first=g.floor===2;
  if(first&&this.listening!=='listen'||!first&&(g.floor!==1||this.status!=='hunt'))return false;
  const o=first?this.watch.root:this.wing.root;
  o.updateMatrixWorld(true);
  const hit=ray.intersectObject(o,true).find(h=>h.point.y>.11);
  if(!hit||!clear(g.pos,hit.point,g.map.walls)){
   if(first){this.heard.copy(g.pos);this.quiet=0}return false
  }
  g.fx.thud(.71,o.position);
  if(first)this.release(g);else this.repel(g);
  return true
 }
 repel(g){
  this.status='fold';this.time=0;
  this.fall=this.wing.root.position.clone();this.flight=0;
  g.fx.sound(5475,171,.97,.4,0,'bandpass',this.fall);g.ao.stun=Math.max(g.ao.stun,1.73);
  g.say('[ The wings fold. ]',1.67);g.hint('',0)
 }
 ambush(g,dt){
  const o=this.wing.root,p=o.position;
  if(this.status==='gone')return;
  if(this.status==='perched'){
    if(g.silent===null||g.pos.z> -4.25)return;
    this.status='hunt';o.visible=true;this.time=0;this.nextDive=3.44;this.flight=0;
    g.ao.swing=0;
    p.set(Math.sign(g.pos.x||1)*2.78,2.375,-6.591);this.base=p.clone();
    g.say('[ Something peels away from the ceiling. ]',2.46);
    g.fx.sound(5226,210,.84,.66,0,'highpass',p);
    g.hint('L   Torch     ·     Keep the beam on its face.',4.1)
  }
  const t=this.time+=dt;
  if(this.status==='fold'){
   const f=ease(t,0,.827);p.y=T.MathUtils.lerp(this.fall.y,.247,f);
   o.rotation.z=.85*f;this.wing.pose(t,0,f);
   if(t>=1.34){this.status='gone';o.visible=false}
   return
  }
  // Only one threat may strike during the ambush. The doctor's pursuit resumes afterwards.
  g.ao.stun=Math.max(g.ao.stun,.35);g.ao.wind=0;
  look(o,g.pos,dt);
  if(g.flash&&visible(g,p,.949)){
    this.light+=dt;
    if(this.light>.69){this.repel(g);return}
  }else this.light=Math.max(0,this.light-dt*.39);
  if(t>this.nextDive-1.1&&!this.warning){
    this.warning=true;this.focus=g.pos.clone();this.focus.y=1.33;
    g.fx.sound(2800,643,.93,.27,0,'bandpass',p);g.say('[ Wings go still. Step aside. ]',1.29)
  }
  if(t>=this.nextDive&&!this.flight){
    if(clear(p,this.focus,g.map.walls)){
      this.flight=.001;this.origin=p.clone();this.hit=false
    }else{this.nextDive=t+2.95;this.warning=false}
  }
  if(this.flight){
   const f=this.flight+=dt;
   if(f<.625){
    p.lerpVectors(this.origin,this.focus,ease(f,0,.62));
    if(!this.hit&&f>.436&&distance(g.pos,p)<1.08&&clear(g.pos,p,g.map.walls)){this.hit=true;g.hit(p)}
   }else{
    p.lerpVectors(this.focus,this.base,ease(f,.62,1.65));p.y+=.326*Math.sin(ease(f,.62,1.65)*PI)
   }
   if(f>1.65){this.flight=0;this.warning=false;this.nextDive=t+2.644}
  }else{
    p.x=this.base.x+Math.sin(t*1.85)*.377;p.y=2.137+.227*Math.sin(t*2.73);p.z=this.base.z+.226*Math.cos(t*1.39)
  }
  this.wing.pose(this.warning&&!this.flight?this.nextDive:t,this.flight?.84:0,Math.min(.85,this.light));
 }
 tap(g){
  if(!g.hasVial||g.state!=='play'||!this.armed||!this.distress||this.response>0||g.elapsed-this.lastTap<.195)return;
  this.lastTap=g.elapsed;this.knocks++;
  g.fx.sound(1328,791,.351,.108);g.fx.sound(3359,1223,.147,.086,0,'bandpass');
  if(this.knocks===2){
    this.response=7;this.knocks=0;this.sweep=0;this.charge=0;g.ao.wind=0;
    g.ao.stun=0;g.ao.cooldown=.21;g.fx.knock(g.ao.pos,.31,.62,true);
    g.say('[ One knock in reply. ]',1.91);g.hint('Hold E to give him the vial.',3)
  }
 }
 finale(g,dt){
  const a=g.ao,t=g.elapsed;
  if(!g.hasVial)return;
  const d=distance(g.pos,a.pos),line=clear(g.pos,a.pos,g.map.coll,.021);
  this.sweep=Math.max(0,this.sweep-dt);this.rest=Math.max(0,this.rest-dt);
  if(this.response>0){
    this.response=Math.max(0,this.response-dt);
    if(this.response===0){this.armed=false;this.rest=1.16;this.distress=0}
  }
  if(this.knocks&&t-this.lastTap>1.59)this.knocks=0;
  if(!this.armed&&line&&d<6.4&&this.rest<=0){
    this.armed=true;g.fx.thud(.52,a.pos);this.rest=1.46;
    g.say('[ His back splits at the seams. ]',1.754);g.hint('',0)
  }
  if(!this.response&&this.armed&&line&&this.rest<=0&&d<4.6){
    if(!this.charge){this.charge=1.38;g.fx.sound(83,281,1.38,.24,0,'triangle',a.pos);g.say('[ The ribs draw back. ]',1.17)}
    this.charge=Math.max(0,this.charge-dt);
    if(this.charge===0){
      this.sweep=.591;this.rest=4.05;g.fx.thud(.658,a.pos);
      if(d<3.39&&!g.crouch)g.hit(a.pos);
      this.distress=1;g.fx.knock(a.pos,.412,1.15,true);
      if(g.state==='play')g.say('[ One knock. He waits. ]',1.72)
    }
  }else if(!line||d>=4.6)this.charge=0;
  this.open=T.MathUtils.damp(this.open,this.armed&&!this.response?1:0,3.21,dt);
  this.ribs(t,this.open,Math.sin(this.sweep/.591*PI));
 }
}
