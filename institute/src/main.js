import * as T from 'three';
import './style.css';
import photoFile from './assets/steps.png';
import nightFile from './assets/night.png';
import gateFile from './assets/gate.png';
import {gallery} from './gallery.js';
import {Relay,names,stations} from './echo.js';
import {Lens} from './render.js';
import {materials} from './material.js';
import {buildFloor,air,V,group,box,PI} from './world.js';
import {start,basement,waypoints,clear,move,canReach,rect} from './layout.js';
import {Soundscape} from './audio.js';
import {startTouch,stepTouch,cancelTouch,unwind,lean} from './touch.js';
import {liftPane,drafts} from './courtyard.js';
import {Opening} from './opening.js';
import {Encounters} from './encounters.js';
import {Ao} from './ao.js';
import {Viewer,calls} from './records.js';

const $=id=>document.getElementById(id),show=(id,val)=>$(id).hidden=!val;
const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep;
const texts={
 bolt:'[E]  Try the latch',entry:'[E]  Turn the handle',photo:'[E]  Pick up the photograph',key:'[E]  Take the lift key and folded note',night:'[E]  Examine the duty print',descent:'[E]  Take the lift to B3',
 lift:'[E]  Unlock the service lift',phone:'[E]  Check the handset',sample:'[E]  Recover the black vial'
};
const shotDir=V(),target=V(),up=V(0,1,0),ray=new T.Raycaster();
class Game{
 constructor(photo,night,gate){
  const lib=this.lib=materials(),lens=this.lens=new Lens(lib);
  this.fx=new Soundscape();this.cam=lens.camera;
  this.levels=[buildFloor(lens.scene,lib.M,false,photo),buildFloor(lens.scene,lib.M,true,photo),gallery(lens.scene,lib.M,night)];this.relay=new Relay();
  this.ao=new Ao(this.levels[1].root,lib.M);this.haunt=new Encounters(this);
  this.viewer=new Viewer({photo:photo.image,night:night.image,gate:gate.image},lib.M);
  this.film=new Opening(this,lib.M);this.watched=false;
  this.pos=V();this.held=new Set();this.sens=1;this.reduce=false;
  this.prev=0;this.drag=null;this.isCaptured=false;
  this.reset();this.inputs();this.toMenu();this.loop=this.loop.bind(this);requestAnimationFrame(this.loop);
  window.__UNWAKING__={status:()=>({state:this.state,floor:this.floor,inside:this.inside,ammo:this.ammo,clues:Array.from(this.found),silent:this.silent,objective:this.task()[0]}),perf:()=>{
   const t=[...lens.frames].sort((a,b)=>a-b),q=n=>Number((t[Math.max(0,Math.ceil(t.length*n)-1)]||0).toFixed(1));
   return {p50:q(.50),p95:q(.95),p99:q(.99),width:lens.target.width,height:lens.target.height,scale:lens.scale}
  }}
 }
 floorTo(n){
  this.floor=n;this.map=this.levels[n];
  this.levels.forEach((l,i)=>l.root.visible=n===i)
 }
 reset(){
  if(this.film.phase)this.film.stop(this);
  this.relay.reset();this.levels[2].shutters.forEach((s,i)=>s.position.x=i?.5:-.5);
  this.levels[2].latch.color.setHex(0xee452a);this.levels[2].seat.position.y=.85;
  this.levels[2].haze.visible=true;this.levels[2].overhead.intensity=23;
  this.delay=3;this.hasWarned=false;this.heldVial=false;this.showcase=0;this.assist=0;this.heldSince=0;this.levels[2].dials.forEach(a=>a.color.setHex(0x734836));this.levels[2].buttons.forEach(a=>a.cap.position.y=a.rest);this.levels[2].seat.rotation.y=0;this.routeSound=0;this.levels[1].dropped.visible=false;
  if(this.action?.prop){
   this.action.prop.position.copy(this.action.origin);this.action.prop.quaternion.copy(this.action.rotation)
  }
  this.discovered=this.knocked=false;this.draw=0;
  this.levels[0].windows.forEach(w=>{w.open=false;liftPane(w,0,0);w.flakes.visible=false;w.curtain.rotation.x=w.slip.rotation.x=0});
  for(const o of this.levels)for(const i of o.items)if(i.id==='bolt')i.handle.rotation.z=0;
  this.levels[0].ring.rotation.x=0;this.levels[0].insert.visible=false;
  this.levels[2].latchButton.position.z=7.722;
  this.elapsed=0;this.ammo=3;this.aim=0;this.ads=false;this.recoil=0;this.floorTo(0);
  this.inside=false;this.door='closed';this.handleTries=0;this.hasKey=false;this.hasVial=false;
  this.map.door.rotation.y=0;this.map.inside.rotation.z=0;this.map.front.rotation.z=0;
  Object.assign(this.map.entry,rect(0,10,2.04,.172));
  this.map.key.visible=true;this.map.access.color.setHex(0xc7371e);
  this.map.shutters.forEach((s,j)=>s.position.x=j? .5:-.5);
  this.flash=false;this.lift=0;this.decoy=null;this.action=null;this.hitWait=0;this.bob=0;this.wound=0;this.hp=2;this.crouch=false;this.height=1.64;this.runBias=0;
  this.nextShot=0;this.stepDist=0;this.nextPing=6;
  this.found=new Set();this.silent=null;this.active=null;this.offering=0;this.intro=null;
  this.pos.set(start.x,0,start.z);this.pitch=-.056;this.yaw=0;
  this.hintClock=this.capClock=this.guideTime=this.shake=this.toggleLamp=0;
  this.haunt.reset();this.ao.reset();this.levels[1].lamps.forEach(l=>l.intensity=l.userData.base);this.levels[1].sample.visible=true;this.levels[1].phone.visible=true;
  this.levels[1].vines.forEach(v=>v.scale.setScalar(1));this.levels[1].gate.position.y=0;this.ringTime=0;this.buzzNext=0;this.finalClock=0;this.closedSoft=false;this.outro=false;this.lastCue=-1;this.summer=false;this.liftDing=false;this.offering=0;
  this.held.clear();this.ending=false;this.safeTime=0;
  for(const el of ['sense','prompt','caption','quiet','objective'])$(el).textContent='';
  $('shade').style.opacity=0;show('hold',false)
 }
 screen(state){
  this.state=state;
  $('reel').hidden=state!=='intro';show('direct',state==='menu'&&this.watched);
  $('end').classList.toggle('closedCase',state==='end');
  for(const el of ['menu','settings','read','end'])show(el,el===state||(state==='down'&&el==='end'));
  show('hud',state==='play'||state==='finish');$('tag').hidden=state==='finish';
  this.held.clear();this.ads=false;this.drag=null;this.offering=0;this.heldSince=0;
  if(state!=='play'&&state!=='finish'&&state!=='intro')this.release();
  this.prev=performance.now()
 }
 toMenu(){this.reset();this.screen('menu');this.fx.pause()}
 capture(){
   if(!['play','finish','intro'].includes(this.state)||document.hidden||!document.hasFocus()||document.pointerLockElement)return;
   try{const p=$('screen').requestPointerLock();p?.catch(()=>{})}catch{}
 }
 release(){if(document.pointerLockElement===$('screen'))document.exitPointerLock()}
 start(replay=false){
  this.reset();this.fx.init();
  if(!this.watched||replay){
   this.watched=true;this.screen('intro');this.film.start(this);this.capture();return
  }
  this.endIntro()
 }
 endIntro(){
  this.film.stop(this);this.screen('play');this.capture();this.guideTime=4;
  this.head(0);
  this.hint('WASD   Move       E   Interact       L   Light',4)
 }
 say(text,dur=3.1){this.capClock=dur;$('caption').textContent=text}
 hint(text,dur=2.6){this.hintClock=dur;$('sense').textContent=text}
 pause(fromMenu=false){
  if(!fromMenu&&!['play','finish','read','intro'].includes(this.state))return;
  this.previous=fromMenu?'menu':this.state;
  $('resume').textContent=fromMenu?'Return to title':'Resume';
  $('pt').textContent=fromMenu?'Field controls':'Paused';show('restart',!fromMenu);
  this.screen('settings');this.fx.pause()
 }
 resume(){
   this.screen(this.previous);
   if(this.previous!=='menu'){this.fx.init();if(this.previous!=='read')this.capture()}
 }
 turn(dx,dy){
   if(this.state!=='play')return;
   if(this.action?.contact&&this.action.reach>.01)return;
   this.yaw-=dx*.0021*this.sens;this.pitch=clamp(this.pitch-dy*.0021*this.sens,-1.34,1.31)
 }
 inputs(){
  const screen=$('screen');
  window.addEventListener('resize',()=>this.lens.resize());
  $('direct').onclick=()=>this.start(true);$('start').onclick=()=>this.start();$('guide').onclick=()=>this.pause(true);
  $('resume').onclick=()=>this.resume();$('restart').onclick=()=>this.start();
  $('again').onclick=()=>{if(this.state==='down')this.restore();else this.start()};
  $('home').onclick=()=>this.toMenu();
  $('putBack').onclick=()=>this.closeRead();
  $('sensitivity').oninput=e=>this.sens=+e.target.value;
  $('volume').oninput=e=>this.fx.setVolume(+e.target.value);
  $('reduce').onchange=e=>this.reduce=e.target.checked;
  $('quality').onchange=e=>{
   this.lens.quality=e.target.value;this.lens.scale=e.target.value==='auto'?1:+e.target.value;
   this.lens.lockout=2;this.lens.resize();
  };
  document.addEventListener('pointerlockchange',()=>{
    const lock=document.pointerLockElement===screen;
    if(lock&&(document.hidden||!document.hasFocus()||!['play','finish','intro'].includes(this.state))){this.release();return}
    if(!lock&&this.isCaptured&&['play','finish','intro'].includes(this.state)&&!this.recentRead)this.pause();
    this.isCaptured=lock;this.recentRead=false
  });
  const blur=()=>{this.held.clear();this.ads=false;this.drag=null;this.pause();this.release()};
  window.addEventListener('blur',blur);window.addEventListener('pagehide',blur);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)blur()});
  screen.addEventListener('pointerdown',e=>{
    if(this.state==='read'){this.drag={x:e.clientX,y:e.clientY};return}
    if(this.state!=='play')return;
    if(document.pointerLockElement!==screen){
      this.drag={x:e.clientX,y:e.clientY};this.capture();return
    }
    if(this.action){if(e.button===2)cancelTouch(this);return}
    if(e.button===0)this.shoot();if(e.button===2)this.ads=true;
  });
  window.addEventListener('pointerup',e=>{this.drag=null;if(e.button===2)this.ads=false});
  window.addEventListener('mousemove',e=>{
   if(document.pointerLockElement===screen){this.turn(e.movementX,e.movementY);return}
   if(this.drag&&e.buttons){
    let dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;
    this.drag={x:e.clientX,y:e.clientY};
    if(this.state==='read')this.viewer.drag(dx,dy);else this.turn(dx*2,dy*2)
   }
  });
  window.addEventListener('wheel',e=>{
    if(this.state==='read'){e.preventDefault();this.viewer.zoom=clamp(this.viewer.zoom-e.deltaY*.0012,.75,1.75)}
  },{passive:false});
  window.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('keyup',e=>{this.held.delete(e.code);if(e.code==='KeyE'){this.offering=0;this.heldSince=0;show('hold',false)}});
  window.addEventListener('keydown',e=>{
   const k=e.code;
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   if(this.state==='menu'){
     if(k==='Enter'&&document.activeElement?.tagName!=='BUTTON'){e.preventDefault();this.start()}
     return
   }
   if(this.state==='settings'){if(k==='Escape'&&!e.repeat)this.resume();return}
   if(this.state==='intro'){
    e.preventDefault();if(!e.repeat&&(k==='Space'||k==='Enter'))this.endIntro();
    if(k==='Escape'&&!e.repeat)this.pause();
    return
   }
   if(this.state==='read'){
    if(e.repeat)return;
    if(k==='KeyF'){this.fx.click();this.viewer.flip()}
    if(['Escape','KeyE','KeyJ'].includes(k)){e.preventDefault();this.closeRead()}
    return
   }
   if(!['play','finish','intro'].includes(this.state))return;
   if(k==='Tab'||k==='Space'||k.startsWith('Arrow'))e.preventDefault();
   this.held.add(k);if(e.repeat)return;
   if(k==='Escape'){this.pause();return}
   if(this.state!=='play')return;
   if(this.action||this.lift){if(k==='KeyS')cancelTouch(this);return}
   if(k==='Tab'){
    this.guideTime=6;
    if(this.floor===2&&!this.relay.solved){
     if(this.relay.called)this.assist=6;
     else{this.relay.called=true;this.relay.clock=0;this.relay.last=-1;this.say('[ The three knocks repeat. ]',2.61)}
    }return
   }
   if(k==='KeyJ'){
    if(this.action||this.lift)return;
    if(this.found.size)this.read([...this.found].at(-1));else this.hint('No personal effects collected.');return
   }
   if(k==='KeyL'&&!this.toggleLamp){this.toggleLamp=.35;return}
   if((k==='KeyR'||k==='KeyQ')&&this.floor===1&&this.silent!==null&&!this.hasVial){
     if(this.decoy){
       if(!this.decoy.tripped&&this.decoy.pos.distanceTo(this.pos)<1.51&&clear(this.pos,this.decoy.pos,this.map.walls)){
         if(k==='KeyQ'){this.decoy=null;this.map.dropped.visible=false;this.fx.click();this.hint('Handset recovered.')}
       }else this.hint(this.decoy.tripped?'Battery drained.':'Move closer to retrieve the handset.');
     }else if(k==='KeyR'){this.delay=this.delay===3?6:3;this.hint('Delay set to '+this.delay+' seconds.')}
     else {
       this.decoy={time:this.delay,flight:0,pos:this.pos.clone(),tripped:false,
       launch:V(-.123,-.161,-.34).applyMatrix4(this.cam.matrixWorld)};
       this.map.dropped.visible=true;this.map.dropped.position.copy(this.decoy.launch);
       this.fx.click(.32);this.hint('Handset armed. Move away.',1.55)
     }return
   }
   if(k==='KeyC'){this.crouch=!this.crouch;return}
   if(k==='KeyM'&&this.ringTime>0&&this.target()?.id==='phone'){this.answer(true);return}
   if(k==='KeyF'&&this.hasVial){this.haunt.tap(this);return}
   if(k==='KeyE'||k==='KeyF'){this.use(k);return}
   if(k==='Space')this.shoot()
  });
 }
 read(id){
  this.found.add(id);this.recentRead=true;this.screen('read');
  this.fx.click(.14);
  this.viewer.show(id,this.found,id=>this.read(id));
 }
 closeRead(){
  if(this.state!=='read')return;
  this.screen('play');this.capture();this.fx.click(.09);
  this.hint(this.floor===1?(this.hasVial?'Remember how the boy knocked.':'Q   Leave a ring here.   R   Change delay.'):this.floor===2?'Watch the lamps and echo the order.':'J   Review personal effects')
 }
 shoot(){
   if(this.state!=='play'||this.elapsed<this.nextShot||this.action||this.lift||this.hasVial)return;
   this.draw=1;this.nextShot=this.elapsed+.49;
   if(!this.ammo){this.fx.click(.061);this.hint('Empty. Break line of sight.');return}
   this.ammo--;this.recoil=1;this.fx.shot();this.shake=this.reduce?0:.016;
   const ao=this.ao;
   this.cam.getWorldDirection(shotDir);
   ray.set(this.cam.position,shotDir);ray.far=25;
   const intercepted=this.haunt.shot(this,ray);
   if(ao.awake&&!intercepted&&this.haunt.status!=='hunt'){
    ao.root.updateMatrixWorld(true);
    const hit=ray.intersectObject(ao.root,true).find(o=>o.point.y>.08);
    if(hit&&clear(this.pos,hit.point,this.map.coll)){ao.stun=2.25;ao.wind=0;ao.swing=0;this.fx.thud(.65,ao.pos);this.hint('[ A sharp intake of breath. ]',1.08);this.fx.sound(1750,345,.691,.126,0,'bandpass',ao.pos)}
    else ao.noise(this.pos,7);
   }
   this.pitch=Math.min(1.22,this.pitch+(this.reduce?.012:.033))
 }
 hit(origin=this.ao.pos){
  if(this.hitWait>0||this.safeTime>0||this.state!=='play')return;
  this.hp--;this.hitWait=2.2;this.wound=1;this.fx.thud(.84);this.shake=this.reduce?0:.043;
  const dx=this.pos.x-origin.x,dz=this.pos.z-origin.z,d=Math.max(1,Math.hypot(dx,dz));
  move(this.pos,dx*.386/d,dz*.386/d,this.map.coll);
  if(this.hp<=0){
   this.screen('down');this.fx.pause();
   if(this.floor===2){
    $('endtag').textContent='B1   /   LISTENING GALLERY';$('endtitle').textContent='He heard you';
    $('ending').textContent='Crouch when the brass mouths open. Stay low until the lift unlocks.';
    $('found').textContent='Checkpoint   /   Listening desk';$('again').textContent='Retry from B1';return
   }
   $('endtag').textContent='B3   /   SIGNAL LOST';$('endtitle').textContent='Lost in the dark';
   $('ending').textContent='Use the side passages to break sight. Hold Shift to run. A shot only buys a few seconds.';
   $('found').textContent='Checkpoint   /   Service lift';$('again').textContent='Retry from B3'
   if(this.haunt.status==='hunt')$('ending').textContent='Point the torch at the face between the wings. Keep it there until they fold.';
   if(this.hasVial)$('ending').textContent='Wait until his back opens. Tap F twice to answer the knock, then hold E.';
  }else this.say(this.floor===2?'[ The sound cuts through you. Get low. ]':this.hasVial?'[ Two taps. Just like the boy. ]':'[ Your breath catches. ]',1.51)
 }
 restore(){
   this.fx.init();this.screen('play');
   this.haunt.reset();this.toggleLamp=0;
   if(this.floor===2){
    this.hp=2;this.ammo=this.savedB1;this.hitWait=this.wound=this.shake=this.recoil=0;this.action=null;this.crouch=false;
    this.runBias=this.aim=0;this.pos.set(0,0,2.47);this.height=1.64;this.pitch=0;this.yaw=PI;
    this.safeTime=1.4;this.haunt.haunt(this);this.capture();return
   }
   this.ammo=this.savedAmmo;
   this.found=new Set(this.before);this.action=null;this.lift=0;this.hasVial=false;this.silent=null;
   this.nextShot=0;this.showcase=0;this.wound=this.recoil=this.hitWait=0;this.offering=0;this.draw=1;this.aim=this.runBias=0;this.held.clear();this.capClock=this.hintClock=0;
   this.routeSound=0;this.delay=3;this.heldVial=false;this.hasWarned=false;this.arrive();this.map.dropped.visible=false;this.map.sample.visible=true;this.map.phone.visible=true;this.decoy=null;
   this.ao.reset();this.hp=2;show('hold',false);this.say('',0);this.capture()
 }
 task(){
   if(this.state==='intro')return ['Review the last sighting',null];
   if(this.state==='end')return ['Case closed',null];
  if(!this.inside)return this.door==='closed'?['Open the iron door',[.57,10]]:['Step inside',[0,7.2]];
   if(!this.floor){
    if(this.lift)return ['Descending to B1',null];
    if(!this.hasKey)return ['Find the lift key in the staff office',waypoints.key];
    return ['Use the key at the service lift',waypoints.lift];
   }
   if(this.floor===2){
    if(this.lift)return ['Descending to B3',null];
    if(!this.found.has('night'))return ['Examine the print on the switchboard',[-5.24,5.11]];
    if(this.haunt.listening==='listen')return [this.crouch?'Stay low. Slip past him to the blue lift.':'C   Crouch. Cross quietly to the lift.',[.72,7.68]];
    if(this.relay.solved)return ['Return to the blue lift behind the desk',[.72,7.69]];
    return ['Echo the three lamps at the listening desk',stations[this.relay.order[this.relay.cursor]]]
   }
   if(this.silent===null)return ['Find the vibrating phone',waypoints.phone];
   if(this.haunt.status==='hunt')return [this.flash?'Hold the beam on the face between the wings':'L   Switch on the torch and face the wings',[this.haunt.wing.root.position.x,this.haunt.wing.root.position.z]];
   if(this.hasVial&&!this.haunt.response)return [this.haunt.armed?(this.haunt.distress?'Answer the way his son did.':'C   Duck under the sweep'):'Find Dr Bishop. Wait for his knock.',[this.ao.pos.x,this.ao.pos.z]];
   if(this.hasVial)return ['Face Dr Bishop and hold E to return the vial',[this.ao.pos.x,this.ao.pos.z]];
   const lane=this.pos.x<0?-6.62:6.62;
   if(this.pos.z>3.32&&Math.abs(this.pos.x)<5.98)return ['Reach the iron gate via either side aisle',[lane,4.42]];
   if(this.pos.z>-4.4)return ['Follow the aisle to the iron gate',[lane,-5.14]];
   return ['Look for the black vial by the iron gate',waypoints.vial];
 }
 target(){
  if(this.action||this.lift||this.state!=='play')return null;
  this.cam.getWorldDirection(shotDir);
  let best=0,selected=null;
  const candidates=this.map.items.slice();
  if(this.hasVial&&this.haunt.response>0&&clear(this.pos,this.ao.pos,this.map.coll))candidates.push({id:'return',p:this.ao.pos.clone().setY(1.38),range:3.2});
  for(const i of candidates){
   if(i.id.startsWith('relay')&&this.relay.solved||i.id==='key'&&this.hasKey||i.id==='sample'&&(this.hasVial||!this.ao.awake||!['fold','gone'].includes(this.haunt.status))||i.id==='phone'&&this.silent!==null)continue;
   if(i.id==='entry'&&this.door!=='closed'&&this.door!=='locked')continue;
   const dist=target.subVectors(i.p,this.cam.position).length(),dot=target.normalize().dot(shotDir);
   if(!canReach(dist,dot,clear(this.cam.position,i.p,this.map.walls,0,i.skip),i.range))continue;
   const rating=2*dot-dist*.13;
   if(rating>best){best=rating;selected=i}
  }
  return selected
 }
 use(k){
  if(this.action||this.lift)return;
  if(this.ringTime>0&&k==='KeyE'&&this.target()?.id==='phone'){this.answer(false);return}
  const i=this.target();
  if(!i){this.guideTime=3.1;this.hint('Move closer and face the object.');return}
  if(i.id==='entry'){
   if(this.door==='closed'){if(k==='KeyF')startTouch(this,i,'knock');else this.begin('open')}
   else this.begin(k==='KeyF'?'kick':this.handleTries++%2===0?'turn':'push');
   return
  }
  if(k!=='KeyE')return;
  if(i.window||['porter','moth','bolt','photo','night','key','sample'].includes(i.id)){startTouch(this,i);return}
  if(i.id.startsWith('relay')){
   if(!this.found.has('night')){this.hint('Check the print on the switchboard first.');this.guideTime=5;return}
   const n=+i.id.at(-1);
   this.action={type:'relay',index:n,t:0,reach:0,contact:i.p.clone(),box:{handle:i.handle},duration:.54};this.ads=false;return
  }
  if(i.id==='descent'){
    if(this.haunt.listening!=='clear'||!this.relay.solved||this.relay.drop<1.85){this.hint('The lift is interlocked with the listening desk.');this.guideTime=5;return}
    startTouch(this,i);return
  }
  if(i.id==='lift'){
    if(!this.hasKey){this.hint('Key missing. STAFF OFFICE is to the left.');this.guideTime=5;return}
    startTouch(this,i);return
  }
  if(i.id==='phone')this.answer(false)
 }
 answer(muted){
  const i=this.map.items.find(it=>it.id==='phone');
  if(!i||this.silent!==null||this.action)return;
  if(this.cam.position.distanceTo(i.p)>2.39||this.cam.getWorldDirection(shotDir).dot(target.subVectors(i.p,this.cam.position).normalize())<.24){
   this.ringTime=0;this.hint('Face the handset to pick it up.');return
  }
  startTouch(this,i,'phone',muted)
 }
 strike(n){
   const r=this.relay;
   if(r.strike(n)){
     this.knock(n);this.fx.click(.25);
     if(r.solved){this.savedB1=this.ammo;this.hint('',0);this.say('[ The winch releases. ]',1.35)}
   }else{
     this.fx.sound(118,54,.65,.128,0,'sawtooth');this.guideTime=7;this.hint('Listen again. The lamps repeat the order.')
   }
 }
 begin(type){
  const isOpen=type==='open',o=this.map,handle=isOpen?o.front:o.inside;
  const contact=type==='push'?V(.25,1.39,9.843):type==='kick'?null:V();
  this.action={type,t:0,reach:0,contact,box:{handle},duration:isOpen?1.46:.96};
  if(type==='turn'||isOpen)handle.localToWorld(contact.set(-.114,0,isOpen?.094:-.094));
  if(type==='kick')this.action.foot=V(.327,.857,9.866);
  this.ads=false;this.hint('',0);
 }
 doorAction(dt){
  const a=this.action;if(!a)return;
  if(unwind(this,dt))return;
  if(a.generic){stepTouch(this,dt);return}
  const o=this.map,t=a.t+=dt,s=a.type;
  if(s==='relay'){
    const b=o.buttons[a.index];
    a.reach=smooth(t,0,.225)*(1-smooth(t,.286,.54));
    b.cap.position.y=b.rest-.036*smooth(t,.194,.253)*(1-smooth(t,.286,.417));
    a.contact.copy(b.cap.position);a.contact.y+=.027;
    if(!a.sound&&t>.222){a.sound=true;this.strike(a.index)}
    if(t>=a.duration)this.action=null;
    return
  }
  a.reach=s==='kick'?0:smooth(t,0,.32)*(1-smooth(t,.485,.896));
  if(s==='open'||s==='turn'){
    const h=a.box.handle;
    h.rotation.z=.61*smooth(t,.298,.488)*(1-smooth(t,.532,.772));
    if(t<.534)h.localToWorld(a.contact.set(-.115,0,s==='open'?.094:-.094));
  }
  if(s==='open')o.door.rotation.y=1.515*smooth(t,.48,1.458);
  if(!a.sound&&t>.354&&s!=='slam'){
    a.sound=true;
    if(s==='open')this.fx.door(false,o.door.position);
    else if(s==='kick'){this.fx.door(true,o.door.position);this.shake=this.reduce?0:.061;this.say('It will not move.',1.8)}
    else if(s==='turn'){this.fx.click(.65);this.say('The handle turns. The bolt stays put.',1.96)}
    else{this.fx.thud(.58);this.shake=this.reduce?0:.021;this.say('Something is holding it shut.',2.25)}
  }
  if(s==='slam'){
    o.door.rotation.y=1.515*(1-smooth(t,0,.375));a.reach=0;
    if(t>=.375&&!a.latched){
     a.latched=true;this.fx.door(true,o.door.position);this.shake=this.reduce?0:.061;
     this.say('[ The iron door slams behind you. ]',2.08)
    }
  }
  if(t>=a.duration){
    if(s==='open'){this.door='open';Object.assign(o.entry,rect(-.968,9,.192,2));this.hint('Step inside.')}
    if(s==='slam'){this.door='locked';Object.assign(o.entry,rect(0,10,2.04,.16));this.hint('A blue lunch tin, under the lamp on your right.',4.39)}
    this.action=null
  }
 }
 enterGallery(){
   this.floorTo(2);this.pos.set(0,0,6.58);this.yaw=0;this.pitch=.014;this.crouch=false;this.height=1.64;this.flash=false;
   this.nextPing=Infinity;this.guideTime=6;this.hint('The receiver on the left is off the hook.',4);
   $('shade').style.opacity=0;
 }
 knock(n){
   const p=this.map.items[n].p;
   this.fx.thud(.28,p);this.fx.sound([243,351,464][n],128+n*67,.78,.22,.01,'sine',p);
   this.fx.sound(1140,235,.47,.22,.027,'bandpass',p)
 }
 echo(dt){
   const o=this.map,r=this.relay;r.fault=Math.max(0,r.fault-dt);
   if(!this.found.has('night'))return;
   r.clock+=dt;
   const slot=Math.floor(r.clock/.86)%6,n=r.order[slot],pulse=r.clock%.86<.55;
   if(!r.solved){
    o.seat.rotation.y=.083*Math.sin(r.clock*1.47);
    if(slot!==r.last){r.last=slot;if(n!==undefined)this.knock(n)}
    this.assist-=dt;
    const pattern=this.assist>0||r.repeats>=2?r.hint:slot<3?(slot+1)+'   /   '+names[n]:'Your turn   ·   Tab for sequence';
    $('sense').textContent='Echo   '+r.cursor+' / 3    ·    '+pattern;this.hintClock=.12
   }else{
    r.drop+=dt;
    o.seat.position.y=.85-8.71*Math.min(1,(r.drop/1.47)**2);
    o.overhead.intensity=23*(1-smooth(r.drop,.42,1.3));o.haze.visible=r.drop<1;
    if(!r.struck&&r.drop>1.45){
     r.struck=true;this.fx.thud(.96);this.fx.sound(580,40,2,.48,.12,'lowpass');
     this.haunt.haunt(this);
     this.shake=this.reduce?0:.03;this.guideTime=6
    }
    for(let j of [2.2,2.95,3.7])if(r.drop-dt<j&&r.drop>=j)this.fx.thud(.24+j*.08,V(-2+j,-1,-1))
   }
   o.dials.forEach((a,i)=>a.color.setHex(r.solved?0x89c1cd:r.fault?0xb42412:i===n&&pulse?0xffe694:r.order.slice(0,r.cursor).includes(i)?0x468b90:0x6c4131))
 }
 arrive(){
   this.floorTo(1);this.pos.set(basement.x,0,basement.z);this.yaw=0;this.pitch=-.093;this.crouch=false;this.height=1.64;this.flash=true;
   this.guideTime=6;this.safeTime=2.5;this.nextPing=0;this.ringTime=0;this.buzzNext=0;this.hint('A vibration on your left.',4);
   $('shade').style.opacity=0
 }
 pickup(mute){
  if(this.silent!==null)return;
  this.ringTime=0;this.silent=mute;this.map.phone.visible=false;this.ao.wake(this.pos,mute);this.safeTime=2;
  this.found.add('phone');this.fx.click();this.silenceHint=0;
  if(mute){this.say('[ The ringing stops. Footsteps to the left. ]');this.hint('J   Review the missed calls.   Q   Place the phone.')}
  else this.read('phone')
 }
 offer(){
  if(!this.hasVial||this.ending)return;
  this.ending=true;this.fx.thud(.25);this.ao.wind=0;this.ao.stun=0;this.ao.swing=0;
  this.screen('finish');this.ads=false;this.aim=0;this.moving=false;this.crouch=false;this.shake=0;this.wound=0;this.flash=true;this.finalClock=0;this.capClock=0;this.hintClock=0;
  this.ao.carry.visible=false;this.fx.click();$('tag').hidden=true;
  $('prompt').textContent=$('objective').textContent=$('tip').textContent=$('ammo').textContent=$('quiet').textContent=$('sense').textContent=$('dot').textContent='';
  show('hold',false);show('dot',false)
 }
 endingTick(dt){
  const ao=this.ao,f=this.finalClock+=dt;
  if(f>18.95){
    if(!this.outro){
     this.outro=true;this.levels[1].root.visible=false;
     const reception=this.levels[0];reception.root.visible=true;reception.door.rotation.y=1.05;
     this.flash=false;this.fx.sound(478,158,2.38,.094,0,'bandpass')
    }
    this.levels[0].door.rotation.y=1.05*(1-smooth(f,19.73,21.95));
    if(f>21.9&&!this.closedSoft){
      this.closedSoft=true;this.fx.click(.23);this.fx.thud(.117);this.say('[ The iron door clicks shut. ]',1.84)
    }
    $('shade').style.opacity=1-smooth(f,19,19.73)+smooth(f,23.66,24.89);
    if(f>24.99)this.finish();
    return
  }
  const theta=Math.atan2(this.pos.x-ao.pos.x,this.pos.z-ao.pos.z)-ao.root.rotation.y;
  ao.root.rotation.y+=Math.atan2(Math.sin(theta),Math.cos(theta))*Math.min(1,dt*4);
  const h=smooth(f,0,2.86),bow=Math.sin(clamp(f/3.31,0,1)*PI);
  ao.animate(this.elapsed,dt,0,bow,h);
  ao.cradle(f);this.haunt.ribs(this.elapsed,this.haunt.open*(1-smooth(f,0,.54)));
  const targetPitch=Math.atan2(1.52-this.height,Math.max(.7,this.pos.distanceTo(ao.pos)));
  const angle=Math.atan2(this.pos.x-ao.pos.x,this.pos.z-ao.pos.z)-this.yaw;
  this.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,dt*3.9);
  this.pitch+=(targetPitch-this.pitch)*Math.min(1,dt*4.3);
  this.map.vines.forEach((v,i)=>v.scale.setScalar(1-.996*smooth(f,6+i*.51,13+i*.51)));
  if(f>11){
   const fade=1-smooth(f,11,18.8);
   this.map.lamps.forEach(l=>l.intensity=l.userData.base*fade);
  }
  const cues=[
   [.1,'[ He takes the vial. ]',1.87],
   [2.15,'“You’ve grown, lad.”',2.24],
   [4.64,'“You shouldn’t have come to the gate.”',2.6],
   [7.57,'“I’ve still got the vial, look.”',2.54],
   [10.44,'“It never worked, though.”',2.4],
   [13.12,'“Come and sit on the steps, lad.”',2.85],
   [16.24,'“Show me the cicada.”',2.47]
  ];
  for(let i=0;i<cues.length;i++)if(f>=cues[i][0]&&this.lastCue<i){this.lastCue=i;this.say(cues[i][1],cues[i][2])}
  if(f>14.2&&!this.summer){this.summer=true;this.fx.summer()}
  $('shade').style.opacity=smooth(f,17.96,18.91);
 }
 finish(){
  $('shade').style.opacity=0;this.screen('end');this.fx.pause();
  $('endtag').textContent='INTO THE UNWAKING    /    04';
  $('endtitle').textContent='The front steps';
  $('ending').textContent='In winter, twenty feet below the snow, I heard a cicada.\n\nThis time the iron door closed softly.';
  $('found').textContent='CALL    '+(this.silent?'SILENCED':'ANSWERED')+'     /     PERSONAL EFFECTS    '+this.found.size+' OF 8';
  $('again').textContent='Play again'
 }

 tick(dt){
  const time=this.elapsed+=dt;
  const pressed=k=>this.held.has(k);
  this.hp=Math.min(2,this.hp);this.hitWait=Math.max(0,this.hitWait-dt);this.safeTime=Math.max(0,this.safeTime-dt);
  this.wound=Math.max(0,this.wound-dt*.185);this.recoil*=Math.exp(-dt*15);this.shake*=Math.exp(-dt*9);
  if(this.toggleLamp>0){
   const before=this.toggleLamp;this.toggleLamp=Math.max(0,before-dt);
   if(before>.198&&this.toggleLamp<=.198){this.flash=!this.flash;this.fx.click(.155)}
  }
  this.hintClock-=dt;this.capClock-=dt;this.guideTime-=dt;
  if(this.hintClock<=0)$('sense').textContent='';
  if(this.capClock<=0)$('caption').textContent='';
  this.turn((pressed('ArrowRight')-pressed('ArrowLeft'))*776*dt,(pressed('ArrowDown')-pressed('ArrowUp'))*576*dt);
  if(this.state==='finish'){this.endingTick(dt);this.head(dt);return}
  if(this.lift>0){
    this.lift+=dt;
    this.map.shutters.forEach((s,i)=>s.position.x=(i?1:-1)*(.5+.89*smooth(this.lift,.35,1.49)));
    $('shade').style.opacity=smooth(this.lift,.92,1.72);
    if(this.lift>1.8&&!this.liftDing){this.liftDing=true;this.fx.thud(.67)}
    if(this.lift>2.48){this.lift=0;this.held.clear();if(this.floor===0)this.enterGallery();else this.arrive()}
    this.head(dt);return
  }
  const z=Number(pressed('KeyS'))-Number(pressed('KeyW')),x=Number(pressed('KeyD'))-Number(pressed('KeyA'));
  this.run=!!(x||z)&&!this.crouch&&(pressed('ShiftLeft')||pressed('ShiftRight'))&&!this.ads;
  const speed=this.offering>0?.84:this.crouch?1.26:this.run?4.56:this.ads?1.63:2.54;
  const f=speed*dt/Math.max(1,Math.hypot(x,z));
  this.moving=!!(x||z)&&!this.action;
  if(this.moving){
    const px=this.pos.x,pz=this.pos.z;
    move(this.pos,(Math.cos(this.yaw)*x+Math.sin(this.yaw)*z)*f,(Math.cos(this.yaw)*z-Math.sin(this.yaw)*x)*f,this.map.coll);
    const travelled=Math.hypot(px-this.pos.x,pz-this.pos.z);
    this.bob+=travelled*3.58;this.stepDist+=travelled;
    if(this.stepDist>(this.run?1.37:1.023)){
     this.stepDist=0;this.fx.boot(this.pos.z>10&&!this.floor,this.crouch,this.floor);
    }
  }
  if(this.floor===2){
    this.echo(dt);this.haunt.gallery(this,dt);
    if(this.state!=='play')return
  }
  this.doorAction(dt);
  if(this.state!=='play')return;
  if(this.inside||this.ads)this.draw=Math.min(1,this.draw+dt*1.74);
  if(this.door==='open'&&this.pos.z<7.88&&!this.inside){
   this.hint('',0);this.inside=true;this.door='closing';this.action={t:0,type:'slam',duration:.53,reach:0};
  }
  this.runBias=T.MathUtils.lerp(this.runBias,this.run?1:0,Math.min(dt*9,1));
  this.showcase=T.MathUtils.lerp(this.showcase,this.hasVial?1:0,Math.min(dt*8,1));
  this.aim=T.MathUtils.lerp(this.aim,this.ads&&!this.action&&!this.hasVial?1:0,Math.min(dt*15,1));
  this.head(dt);
  if(this.floor===1){

    if(this.ao.awake&&!this.crouch&&this.moving&&this.pos.x>5.61&&this.pos.z>1.23&&this.pos.z<2.47&&time>this.routeSound){
     this.routeSound=time+.63;this.fx.sound(7702,1834,.52,.26,0,'highpass');this.fx.sound(2411,1822,.33,.11,.036,'triangle');
     if(!this.ao.lure)this.ao.noise(this.pos,5);
     this.hint('[ Glass crunches underfoot. ]',1.4)
    }
    if(this.silent===null&&!this.action){
     const d=this.cam.position.distanceTo(this.map.phone.position);
     this.buzzNext-=dt;
     if(this.buzzNext<=0){this.fx.buzz(this.map.phone.position);this.buzzNext=2.83}
     this.map.phone.position.x=-2.167+(this.buzzNext>2.17?Math.sin(time*182)*.005:0);
     if(this.ringTime>0&&d>2.36){this.ringTime=0;this.hint('Move closer to the handset.')}
     if(this.ringTime===0&&d<1.97&&this.target()?.id==='phone')this.ringTime=8;
     if(this.ringTime>0){
      this.ringTime-=dt;
      if(this.ringTime<=0)this.answer(true)
     }
    }
    const l=this.map.fault;l.intensity=l.userData.base*((!this.reduce&&time%12<.19)?.41:.91+.05*Math.sin(time*3.6));
    if(this.decoy){
      const d=this.decoy;
      if(d.flight<1){
       d.flight=Math.min(1,d.flight+dt/.538);
       const a=d.flight;this.map.dropped.position.copy(d.launch).lerp(d.pos,a);
       this.map.dropped.position.y= .029+(d.launch.y-.029)*(1-a*a);
       this.map.dropped.rotation.x=1.1*(1-a);this.map.dropped.rotation.z=.39*Math.sin(a*PI);
       if(a===1)this.fx.thud(.126,d.pos)
      }
      this.decoy.time-=dt;
      if(this.decoy.time<=0&&!this.decoy.tripped){
        this.decoy.tripped=true;this.fx.buzz(this.decoy.pos);
        this.ao.noise(this.decoy.pos,6);this.ao.lure=this.silent?2.65:5.75;
        this.hint('[ The old handset vibrates. ]',1.6);
      }
    }
    this.haunt.ambush(this,dt);this.haunt.finale(this,dt);
    if(this.state!=='play')return;
    if(this.hasVial&&!this.heldVial&&this.target()?.id==='return'){
     this.heldVial=true;this.ao.wind=0;this.ao.stun=Math.max(this.ao.stun,1.55);this.say('[ He sees the vial. ]',1.42)
    }
    if(this.offering>0){this.ao.stun=Math.max(this.ao.stun,.08);this.ao.wind=0}
    this.ao.step(this,dt);
    if(this.ao.awake){
      const away=target.subVectors(this.pos,this.ao.pos).setY(0),d=away.length();
      if(d>0&&d<.925&&clear(this.pos,this.ao.pos,this.map.coll)){
       away.multiplyScalar((.925-d)/d);move(this.pos,away.x,away.z,this.map.coll)
      }
    }
    if(this.state!=='play')return;
    if(this.hasVial){
      const ao=this.ao;
      if(this.held.has('KeyE')&&this.target()?.id==='return'){
       if(!this.heldSince)this.heldSince=performance.now();
       this.offering=Math.min(this.offering+dt,(performance.now()-this.heldSince)/1000);
      }else {this.offering=0;this.heldSince=0}
      show('hold',this.offering>0);$('hold').firstElementChild.style.width=100*clamp(this.offering/.79,0,1)+'%';
      if(this.offering>=.79){this.offer();return}
    }
  }
  const active=this.active=this.target();let verb=active?texts[active.id]:'';
  if(active?.window)verb=active.window.open?'[E]  Lower the sash':'[E]  Unfasten the window';
  if(active?.id==='entry'&&this.door==='closed')verb='[E]  Turn the handle     [F]  Knock twice';
  if(active?.id.startsWith('relay'))verb='[E]  Strike   /   '+names[+active.id.at(-1)];
  if(active?.id==='porter')verb='[E]  Read the night porter’s pass';
  if(active?.id==='moth')verb='[E]  Examine the ward card';
  if(active?.id==='descent'&&this.haunt.listening!=='clear')verb='B3 lift   /   Interlocked';
  if(active?.id==='entry'&&this.door==='locked')verb=(this.handleTries%2?'[E]  Push':'[E]  Try handle')+'     [F]  Kick';
  if(active?.id==='lift'&&!this.hasKey)verb='[E]  Check lift   /   Locked';
  if(active?.id==='return')verb='Hold [E]   Return the vial';
  if(this.hasVial&&this.haunt.armed&&this.haunt.distress&&!this.haunt.response)verb=this.haunt.knocks?'[F]  Once more':'[F]  Tap the vial twice';
  if(this.ringTime>0&&active?.id==='phone')verb='HOME     /     [E]  Answer     [M]  Silence';
  $('zone').textContent=this.floor===2?'B1   /   LISTENING GALLERY':this.floor?(Math.abs(this.pos.x)>5.5&&Math.abs(this.pos.z)<3.93?(this.pos.x<0?'B3   /   LOCKERS':'B3   /   SHEDDING BAY'):'B3   /   COLD STORE'):this.pos.z>10?'THE STEPS':this.pos.x<-4?'STAFF OFFICE':'RECEPTION';
  $('prompt').textContent=verb||'';
  $('tip').textContent=this.hasVial?'VIAL IN HAND':'TAB   Bearing'+(this.found.size?'     J   Evidence':'')+(this.floor===1&&this.silent!==null?!this.decoy?'    Q  Place   R  '+this.delay+'s':this.decoy.tripped?'':'    Q  Retrieve   '+Math.ceil(this.decoy.time)+'s':'');
  $('ammo').textContent=this.hasVial?'':('● '.repeat(this.ammo)+'○ '.repeat(3-this.ammo)).trim()+'   /   '+this.ammo;
  $('quiet').textContent=this.crouch?'CROUCHED':'';
  show('dot',this.aim<.8);
  const [objective,tgt]=this.task();
  $('objective').textContent=objective;
  if(this.guideTime>0&&tgt&&this.ringTime<=0&&!active){
   const dx=tgt[0]-this.pos.x,dz=tgt[1]-this.pos.z,a=Math.atan2(dx,-dz)+this.yaw;
   const name=['Ahead','Ahead right','Right','Behind right','Behind','Behind left','Left','Ahead left'][(Math.round(a*4/PI)%8+8)%8];
   $('objective').textContent+='   /   '+name+'   '+Math.hypot(dx,dz).toFixed(1)+' m';
  }
  if(time>this.nextPing&&this.inside&&!this.action){
    this.nextPing=time+5.7+Math.random()*6;this.fx.sound(1927,870,.213,.046,0,'triangle',V(2,1,-2))
  }
 }
 head(dt){
  if(this.outro){
   const c=this.cam,q=this.reduce?0:smooth(this.finalClock,19,24.8);
   c.position.set(-.69-.23*q,1.24+.153*q,13.729+.649*q);c.lookAt(0,1.639,10.12);
   c.fov=56;c.updateProjectionMatrix();c.updateMatrixWorld(true);this.fx.update(c,false,false);return
  }
  this.height=T.MathUtils.lerp(this.height,this.crouch?1.091:1.644,Math.min(1,dt*13));
  const c=this.cam,shake=(Math.random()-.5)*this.shake;
  c.position.copy(this.pos);c.position.y=this.height+(this.reduce?0:(this.moving?.016*Math.sin(this.bob*2):.004*Math.sin(this.elapsed*1.343)));
  c.rotation.order='YXZ';c.rotation.set(this.pitch+shake,this.yaw+shake*.526,-shake*.5);
  lean(this,c);
  if(this.action?.foot){
    const a=this.action,k=smooth(a.t,0,.285)*(1-smooth(a.t,.396,.791)),p=a.foot;
    const dy=Math.atan2(this.pos.x-p.x,this.pos.z-p.z)-this.yaw;
    c.rotation.y+=Math.atan2(Math.sin(dy),Math.cos(dy))*k;
    c.rotation.x+=(-.332-this.pitch)*k;
    if(!this.reduce)c.rotation.z+=.036*k
  }
  c.fov=66-this.aim*15-(this.ending&&!this.reduce?9*smooth(this.finalClock,3,15):0);c.updateProjectionMatrix();c.updateMatrixWorld(true);
  const vent=this.inside&&!this.floor?Math.max(...this.map.windows.map(w=>w.amount*clamp(1-w.item.p.distanceTo(c.position)/6,0,1))):0;
  this.fx.update(c,this.inside,this.floor,vent);
 }
 loop(now){
  requestAnimationFrame(this.loop);
  const raw=Math.max(0,(now-this.prev)/1000);this.prev=now;
  if(document.hidden||['settings','down','end'].includes(this.state))return;
  const dt=Math.min(raw,.25);
  if(this.state==='intro'){
   this.elapsed+=dt;this.film.step(this,dt)
  }else if(this.state==='menu'){
   this.elapsed+=dt;
   this.cam.position.set(-2.74+.125*Math.sin(this.elapsed*.228),1.63,14.37);
   this.cam.lookAt(-1.776,1.65,10.36);this.cam.fov=53;
   this.cam.updateProjectionMatrix();this.cam.updateMatrixWorld(true);
  }else if(this.state!=='read'){
    this.lens.measure(raw);
    for(let i=0,n=Math.max(1,Math.ceil(dt/.018));i<n;i++){
      this.tick(dt/n);if(!['play','finish','intro'].includes(this.state))break
    }
  }
  if(this.state!=='read')air(this.outro?this.levels[0]:this.map,this.elapsed,dt);
  if(this.floor===0&&this.state==='play')drafts(this.map,this.elapsed,dt);
  this.lens.frame(this,dt)
 }
}
async function boot(){
 const photo=await new T.TextureLoader().loadAsync(photoFile);
 photo.colorSpace=T.SRGBColorSpace;photo.anisotropy=4;document.getElementById('lastPhoto').src=photoFile;
 const [night,gate]=await Promise.all([nightFile,gateFile].map(file=>new T.TextureLoader().loadAsync(file)));
 for(const t of [night,gate]){t.colorSpace=T.SRGBColorSpace;t.anisotropy=4}
 new Game(photo,night,gate);$('start').disabled=false;$('start').firstChild.textContent='Enter the grounds '
}
boot().catch(e=>{console.error(e);show('error',true);$('error').textContent='Unable to start the 3D scene. Please use desktop Chrome or Edge with WebGL 2. '+e.message})
