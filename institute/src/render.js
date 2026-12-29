import * as T from 'three';
import {buildCAD_M4A1,createWeaponMaterials} from './weapons/WeaponModels.js';
import {bootRig} from './foot.js';
import {ArmRig} from './weapons/ArmRig.js';
import {V,vial,PI} from './world.js';
import {canvas,ink} from './material.js';

const clamp=T.MathUtils.clamp;
export class Lens{
 constructor(lib){
  const canvasEl=document.getElementById('screen');
  const r=this.r=new T.WebGLRenderer({canvas:canvasEl,antialias:false,powerPreference:'high-performance',alpha:false});
  r.autoClear=false;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
  r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.16;
  this.scene=new T.Scene();this.scene.background=new T.Color(0x101c23);
  this.scene.fog=new T.FogExp2(0x1b272c,.048);
  const camera=this.camera=new T.PerspectiveCamera(66,1,.045,58);
  this.scene.add(camera);
  const hemi=this.ambient=new T.HemisphereLight(0xb7cfde,0x52504b,.45);
  const moon=new T.DirectionalLight(0x89abcd,.26);moon.position.set(-3,7,4);this.scene.add(moon,hemi);
  const spot=this.spot=new T.SpotLight(0xffedc9,36,15,.457,.77,1.55);
  spot.castShadow=true;spot.shadow.mapSize.set(1024,1024);
  spot.shadow.camera.near=.12;spot.shadow.camera.far=16;spot.shadow.bias=-.00019;spot.shadow.normalBias=.014;
  spot.position.set(.154,-.106,-.087);spot.target.position.set(.08,-.042,-6);
  camera.add(spot,spot.target);
  const gobo=ink(canvas(256,256,(ctx)=>{
    const gradient=ctx.createRadialGradient(128,128,2,128,128,128);
    [[0,'#fff8e4'],[.25,'#dadada'],[.61,'#bdbdbd'],[.65,'#aaa'],[.72,'#dadada'],[.84,'#bcbcbc'],[1,'#232323']].forEach(([p,c])=>gradient.addColorStop(p,c));
    ctx.fillStyle=gradient;ctx.fillRect(0,0,256,256)
  }));
  spot.map=gobo;
  this.pop=new T.PointLight(0xffac57,0,5,2);camera.add(this.pop);this.pop.position.set(0,0,-.6);
  const overlay=this.overlay=new T.Scene();
  this.handCam=new T.PerspectiveCamera(60,1,.016,5);
  const mats=createWeaponMaterials(lib), gun=this.gun=buildCAD_M4A1(mats);
  gun.irLaser.visible=false;overlay.add(gun.group);
  this.boot=bootRig(overlay,lib.M);
  this.sample=vial(overlay,lib.M,0,0,0);this.sample.visible=false;
  this.rig=new ArmRig(overlay,camera,this.handCam,mats);
  this.vm={root:gun.group,currentId:'m4a1',isReloading:false,interactHandRig:new T.Group(),boltSpring:0};
  this.fill=new T.HemisphereLight(0xaec3c8,0x595552,.84);overlay.add(this.fill);
  const key=new T.DirectionalLight(0xf1d1a8,1.74);key.position.set(-4,6,2);overlay.add(key);
  const rim=new T.DirectionalLight(0xa9c7d1,1.75);rim.position.set(3,6,-5);overlay.add(rim);
  this.target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true,samples:0});
  this.post=new T.Scene();this.passCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
  this.u={sceneFrame:{value:this.target.texture},clock:{value:0},archive:{value:0},trauma:{value:0},black:{value:0},exposure:{value:1.1},texel:{value:new T.Vector2(1,1)}};
  const mat=new T.ShaderMaterial({depthWrite:false,depthTest:false,toneMapped:false,uniforms:this.u,
   vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`varying vec2 st;uniform sampler2D sceneFrame;uniform float clock,trauma,black,exposure,archive;uniform vec2 texel;
   vec3 src(vec2 uv){return texture2D(sceneFrame,uv).rgb;}
   void main(){
    vec2 q=st-.5;float vig=smoothstep(.21,.73,length(q));vec3 col=src(st);
    vec3 blur=src(st+texel*vec2(.56,.45))+src(st-texel*vec2(.56,.45))+src(st+texel*vec2(-.56,.45))+src(st-texel*vec2(-.56,.45));
    col=mix(col,blur*.25,.38);
    col*=exposure;
    col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,.88);
    col=max(vec3(0.),col*(1.-vig*.58));
    col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
    col=pow(clamp(col,0.,1.),vec3(.4545));
    float grain=fract(sin(dot(gl_FragCoord.xy+fract(clock)*89.,vec2(41.129,87.74)))*17624.31)-.5;
    col+=grain*.025;col+=vec3(.006,.011,.014);
    col=mix(col,vec3(.36,.024,.009),trauma*(vig*.91+.08));
    if(archive>.5 && archive<1.5){
      col=col*vec3(1.,.956,.84)+vec3(.052,.026,.014)+grain*.056;
    }else if(archive>1.5){
      col=mix(col,vec3(dot(col,vec3(.25,.62,.13))),.84)*vec3(.84,1.,1.055);
      col=col*(.96+.043*sin(st.y*1750.))+grain*.086;
    }
    gl_FragColor=vec4(col*(1.-black),1.);
   }`});
  this.post.add(new T.Mesh(new T.PlaneGeometry(2,2),mat));
  this.scale=1;this.quality='auto';this.frames=[];this.lockout=4;
  this.resize()
 }
 resize(){
  const w=innerWidth,h=innerHeight,r=this.r;
  this.camera.aspect=this.handCam.aspect=w/h;this.camera.updateProjectionMatrix();this.handCam.updateProjectionMatrix();
  const pr=Math.min(1.25,window.devicePixelRatio||1)*Math.min(1,1728/w)*this.scale;
  r.setPixelRatio(pr);r.setSize(w,h,false);this.target.setSize(r.domElement.width,r.domElement.height);
  this.u.texel.value.set(1/r.domElement.width,1/r.domElement.height)
 }
 measure(dt){
  this.frames.push(dt*1000);if(this.frames.length>180)this.frames.shift();
  if(this.quality!=='auto'||(this.lockout-=dt)>0||this.frames.length<45)return;
  const avg=this.frames.slice(-42).reduce((a,b)=>a+b)/42;
  const prev=this.scale;
  if(avg>28)this.scale=Math.max(.63,this.scale-.155);
  if(avg<18)this.scale=Math.min(1,this.scale+.095);
  if(Math.abs(prev-this.scale)>.01)this.resize();this.lockout=2.35
 }
 hand(g,dt){
  const gun=this.gun,root=gun.group;
  const ads=g.aim,wt=g.bob,walk=g.moving?1:0;
  const lock=g.action,lower=lock?.reach||g.showcase||0;
  const lamp=Math.sin(PI*(g.toggleLamp||0)/.35),kick=lock?.foot?Math.sin(PI*lock.t/.96):0;
  this.boot(g,this.handCam);
  const bob=g.reduce?0:(Math.sin(wt*2)*.0055*walk+.002*Math.sin(g.elapsed*1.53))*(1-ads);
  const side=g.reduce?0:Math.cos(wt)*.008*walk*(1-ads);
  root.position.set(.154*(1-ads)+side+.083*lower,-.161+.047*ads+bob-.47*(1-g.draw)-.175*lower-.13*kick+.016*lamp-.44*g.showcase-.052*g.runBias,-.465+.13*ads+.073*g.recoil+.105*g.runBias);
  root.rotation.set(-.41*(1-g.draw)+.086*g.recoil-.34*lower-.24*g.runBias,-.024*(1-ads)+side*1.2,-.064*g.runBias-.12*lower-.156*lamp-.282*kick);
  gun.bolt.position.z=gun.boltBaseZ+.062*g.recoil;gun.flash.visible=g.recoil>.69&&!g.reduce;
  this.pop.intensity=gun.flash.visible?6:0;this.vm.boltSpring=g.recoil;
  const grip=lock?.contact?{target:lock.contact,box:lock.box,reach:lower,kind:lock.type,yaw:g.yaw,pane:lock.pane,twist:lock.pane?.latch.rotation.z*.77||g.levels[0].insert.rotation.z*.65,grasp:lock.type==='relay'?0:lock.grasp??lower}:null;
  this.rig.update(this.vm,gun,0,false,false,grip);
  if(lamp>.001&&this.rig.left&&!lock)this.rig.left.pose(.93,.69*lamp,0);
  if(this.rig.left&&g.draw<1){
   const l=this.rig.left;l.root.position.y-=(1-g.draw)*(1-lower)*.48;l.aimSleeve()
  }
  const hand=this.rig.left,obj=this.sample;obj.visible=g.hasVial;
  if(g.hasVial){
   const k=clamp(g.offering/.79,0,1);
   const knock=.16*Math.sin(Math.PI*clamp((g.elapsed-g.haunt.lastTap)*6,0,1));
   obj.rotation.set(.065+knock,-.078,.19-.26*k-knock);
   obj.position.set(-.129+.117*k,-.155-.31*(1-g.showcase)+bob+.085*k,-.436-.185*k);
   if(hand){
    const h=hand.root;
    h.scale.setScalar(1);h.rotation.set(.38,.19,PI*.5);
    h.position.copy(obj.position).sub(V(0,-.036,-.088).applyQuaternion(h.quaternion));h.position.y-=.033;
    hand.pose(.85,.27,0);hand.aimSleeve()
   }
  }
 }
 frame(g,dt){
  const r=this.r,menu=g.state==='menu',read=g.state==='read',play=g.state==='play'||g.state==='finish';
  const a=innerWidth/innerHeight;
  this.spot.intensity=g.flash&&!menu&&!g.outro?(g.state==='finish'?Math.min(12,1.92*g.ao.pos.distanceTo(g.pos)**2):g.floor===1&&g.ao.awake?Math.min(26,4.75*g.ao.pos.distanceTo(g.pos)**2):26):0;
  this.spot.shadow.autoUpdate=false;this.spot.shadow.needsUpdate=this.spot.intensity>0&&!read;
  this.ambient.intensity=g.outro?.65:g.floor===1?.34:g.inside?.43:.63;
  this.scene.fog.density=g.outro?.041:g.floor===1?.061:.043;
  if(!read&&!menu&&g.state!=='intro')this.hand(g,dt);
  if(!play)this.pop.intensity=0;
  r.setRenderTarget(this.target);r.clear();r.render(this.scene,this.camera);
  if(!menu&&!read&&g.state!=='intro'&&g.state!=='finish'&&g.state!=='end'&&g.state!=='down'){
    r.clearDepth();r.render(this.overlay,this.handCam)
  }
  this.u.clock.value=g.elapsed;this.u.trauma.value=g.wound;this.u.black.value=read?.79:0;
  this.u.exposure.value=g.film.phase===2?1.52:menu?1.18:1.06;
  r.setRenderTarget(null);r.clear();r.render(this.post,this.passCam);
  if(read){r.clearDepth();g.viewer.update(dt,a);r.render(g.viewer.scene,g.viewer.camera)}
 }
}
