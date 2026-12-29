import * as T from 'three';
import {add,blob,rod,box,group,tube,pail,V,PI,unlit} from './world.js';
import {cicada} from './summer.js';
import {mergeGroupMeshes} from './engine/MeshMerge.js';
import {canvas,ink,pool,rnd} from './material.js';
const ease=T.MathUtils.smoothstep, $=id=>document.getElementById(id);
function family(scene,M){
 const set=group(scene),s=group(set);
 // The first camera is below adult eye height. The wire handle folds down,
 // leaving the enamel lid free for the spoon.
 box(s,M.wall,0,-.104,.12,3,.208,1.32);
 box(s,M.brick,-1,.52,-.524,1.1,1.2,.26);
 const hinge=group(set,-.48,0,-.422),door=group(hinge,.48,0,.422);
 box(door,M.paint,-.04,.71,-.506,.878,1.53,.163);
 for(let k of [-1,1]){
   box(door,M.wood,k*.384-.04,.566,-.414,.068,1.3,.073);
   box(door,M.green,k*.181-.04,.541,-.411,.305,.73,.051,.011)
 }
 box(door,M.iron,-.04,.048,-.389,.876,.097,.04);
 box(s,M.wood,.471,.691,-.526,.14,1.56,.29);
 box(s,M.wood,.018,-.056,-1.063,1.21,.105,1.18);
 box(s,unlit(0xf3b462,1.36),0,.66,-1.616,1.584,1.52,.049);
 const silhouette=group(set,.121,0,-.769);
 for(let side of [-1,1]){
   const x=side*.116,z=.065*side;
   rod(silhouette,M.iron,x,.424,z,.102,.712,'y',.084);
   for(let i=0;i<6;i++)blob(silhouette,M.iron,x,.149+.031*i,z,.09,.038,.089).rotation.z=Math.sin(i*6)*.38;
   box(silhouette,M.black,x,.033,z+.051,.158,.047,.289,.021);
   box(silhouette,M.wood,x,.081,z+.052,.157,.079,.278,.04);
   blob(silhouette,M.black,x,.083,z+.144,.079,.049,.064);
   blob(silhouette,M.wood,x,.126,z,.082,.059,.089);
   for(let j=0;j<4;j++)rod(silhouette,M.black,x,.14-.007*j,z+.067+.017*j,.003,.106,'x');
 }
 box(silhouette,M.coat,0,.802,.014,.577,.76,.348,.071);
 const glow=new T.PointLight(0xffc88a,.02,1.79,1.641);glow.position.set(.29,.34,-.522);set.add(glow);
 const tin=group(set,-.081,.006,.013);
 // Turned enamel and rolled rims in the close shot. Paint loss stays flush to the steel.
 const enamel=new T.MeshStandardMaterial({roughness:.31,metalness:.14,map:ink(canvas(1536,240,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,0,h);
  for(let [k,col] of [[0,'#133943'],[.08,'#33575d'],[.22,'#387281'],[.55,'#417c81'],[.88,'#416978'],[1,'#0e3538']])g.addColorStop(k,col);
  c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let j=0;j<22000;j++){
    const x=rnd()*w,y=rnd()*h;c.fillStyle=j%2?'#02091b13':'#eefdf715';c.fillRect(x,y,rnd()*3,1.8)
  }
  for(let j=0;j<88;j++){
    const x=rnd()*w,y=j%2?rnd()**4*165:h-rnd()**3*141;
    c.fillStyle='#442419a2';c.beginPath();c.ellipse(x,y,rnd()*9+1,rnd()*5+1,rnd()*.4,0,PI*2);c.fill();
    for(let k=0;k<20;k++){c.fillStyle=k%2?'#c494674f':'#190c0975';c.fillRect(x+rnd()*24-12,y+rnd()*10-5,2,1.3)}
  }
  for(let j=0;j<60;j++){
   let x=rnd()*w,y=rnd()*h;c.strokeStyle='#b8dece42';c.beginPath();c.moveTo(x,y);c.lineTo(x+14+rnd()*57,y+8-rnd()*13);c.stroke()
  }
 }))});
 const cream=M.bone.clone();cream.color.setHex(0xcbbd95);cream.roughness=.41;
 function turned(mat,rows){return add(tin,new T.LatheGeometry(rows.map(([r,y])=>new T.Vector2(r,y)),96),mat,0,0,0)}
 for(let k=0;k<3;k++){
   turned(enamel,[[.123,.002],[.13,.008],[.131,.014],[.131,.076],[.13,.084],[.124,.091]]).position.y=k*.09;
   for(let y of [.008,.086])add(tin,new T.TorusGeometry(.13,.0041,12,88),y<.01?M.silver:cream,0,y+k*.09,0).rotation.x=PI/2;
 }
 turned(cream,[[.126,.263],[.135,.264],[.137,.268],[.137,.283],[.135,.289],[.126,.295],[.116,.295],[.111,.291],[.107,.290],[.086,.294],[.04,.296],[.03,.3],[.018,.302],[.001,.302]]);
 for(let [r,y,m] of [[.136,.272,M.silver],[.133,.289,enamel],[.109,.292,cream],[.092,.293,cream],[.05,.296,cream]])
  add(tin,new T.TorusGeometry(r,.0014,7,96),m===enamel?M.gold:m,0,y,0).rotation.x=PI/2;
 turned(M.gold,[[.028,.297],[.028,.301],[.021,.305],[.012,.306],[.008,.31]]);
 turned(M.black,[[.014,.304],[.011,.309],[.019,.317],[.022,.325],[.02,.329],[.016,.331],[.001,.331]]);
 const tape=ink(canvas(640,154,(c,w,h)=>{
  c.fillStyle='#dbc9a4';c.fillRect(0,0,w,h);
  for(let j=0;j<1250;j++){c.fillStyle='#5d2a051e';c.fillRect(rnd()*w,rnd()*h,rnd()*7,2)}
  c.translate(53,111);c.rotate(-.043);c.fillStyle='#323741';c.font='italic 93px Georgia';c.fillText('O. Bishop',18,0,513)
 }));
 add(tin,new T.CylinderGeometry(.1316,.1316,.039,48,1,true,-.682,1.157),new T.MeshStandardMaterial({map:tape,roughness:.93}),0,.222,0);
 for(let side of [-1,1]){
  box(tin,M.silver,.133*side,.19,0,.012,.144,.044,.005);
  rod(tin,M.gold,side*.143,.218,0,.019,.023,'x');
  tube(tin,M.silver,[[side*.15,.218,0],[side*.14,.108,-.094],[side*.103,.045,-.154],[0,.042,-.166]],.005)
 }
 const shade=new T.MeshBasicMaterial({map:pool(),color:0x110703,transparent:true,depthWrite:false,opacity:.91});
 for(let k=0;k<3;k++)add(s,new T.PlaneGeometry(.49,.4),shade,-.103,.002+k*.0006,-.036).rotation.x=-PI/2;
 const spoon=group(set,.012,.301,.088),metal=M.silver.clone();metal.metalness=.32;metal.roughness=.19;
 blob(spoon,metal,0,0,0,.039,.008,.026);
 blob(spoon,M.bone,-.001,.002,0,.031,.006,.021);
 tube(spoon,metal,[[.027,.002,0],[.063,.014,.001],[.121,.016,.003],[.259,.026,0]],.005);
 blob(spoon,metal,.244,.025,.001,.058,.008,.013);
 const grip=group(spoon,.242,.023,0),skin=new T.MeshStandardMaterial({color:0xc28a60,roughness:.8});
 blob(grip,skin,.061,.017,-.003,.065,.032,.044);
 for(let j=0;j<4;j++){
  const x=j*.017;
  tube(grip,skin,[[x+.021,.03,-.014],[x,.019,-.02],[x,-.01,-.017],[x+.002,-.013,.012]],.009)
 }
 blob(grip,skin,.014,.012,.016,.028,.012,.012).rotation.z=.17;
 tube(grip,skin,[[.081,.012,0],[.154,.019,0],[.361,.056,-.014]],.033);
 // Sunlit foliage shadows on the front step.
 const shadeMap=ink(canvas(512,512,c=>{
   for(let i=0;i<230;i++){
    const a=rnd()*6.28,d=145+rnd()*202;
    c.fillStyle='rgba(23,35,11,.33)';c.beginPath();c.ellipse(275+Math.cos(a)*d,173+Math.sin(a)*d,12+rnd()*48,7+rnd()*22,a+.61,0,PI*2);c.fill()
   }
 }));
 const leaf=add(set,new T.PlaneGeometry(1.54,1.04),new T.MeshBasicMaterial({map:shadeMap,depthWrite:false,transparent:true}),0,.005,.01);leaf.rotation.order='YXZ';leaf.rotation.x=-PI/2;
 const sun=new T.DirectionalLight(0xffdb9c,1.921);sun.position.set(4.8,4,1.55);set.add(sun);
 const fill=new T.PointLight(0xffdeb2,1.132,1.75,1.45);fill.position.set(.34,.63,.44);set.add(fill);
 for(let j=0;j<30;j++){
  const a=rnd()*PI*2,d=.23+.39*rnd();
  const flake=blob(s,j%2?M.mustard:M.wood,d*Math.sin(a),.005,d*Math.cos(a),.016*rnd(),.002,.024*rnd());flake.rotation.y=a
 }
 mergeGroupMeshes(s);mergeGroupMeshes(tin);mergeGroupMeshes(spoon);set.visible=false;
 const bug=cicada(set,M);
 const lip=group(door,.081,.286,-.349);
 for(let x of [-.229,.235]){
   rod(lip,M.iron,x,.071,0,.036,.083,'z');
   for(let i=0;i<6;i++)rod(lip,M.gold,x+.022*Math.cos(i*PI/3),.071+.022*Math.sin(i*PI/3),.043,.0039,.006,'z')
 }
 const drop=blob(set,new T.MeshStandardMaterial({color:0xb8c9bc,roughness:.09,metalness:.55}),-.148,.33,-.302,.005,.009,.005);
 const rim=box(door,unlit(0xffbc6d,.86),-.079,.004,-.376,.756,.003,.006);
 const flecks=group(set);
 for(let i=0;i<67;i++)blob(flecks,unlit(0xe6b963),rnd()*1.13-.57,rnd()*.881,-.338+rnd()*.546,.00094,.0018,.001);
 return {set,tin,spoon,leaf,bug,drop,rim,flecks,hinge,glow,silhouette}
}
function visitor(scene,M){
 const body=group(scene),upper=group(body,0,.933,0),hood=group(upper,0,.707,-.039),legs=[];
 const wax=M.coat.clone();wax.color.setHex(0x453f36);wax.roughness=.682;
 const hem=M.fabric.clone();hem.color.setHex(0x242527);
 const torso=group(upper);
 blob(torso,wax,0,.333,0,.267,.413,.189);
 for(let i=0;i<8;i++){
  const y=-.044+.083*i;
  blob(torso,wax,0,y,.002,.23+.041*Math.cos(i*.95),.126,.168+.012*Math.sin(i))
 }
 const bag=group(torso,0,.363,.175);
 box(bag,M.green,0,0,0,.401,.548,.188,.059);box(bag,hem,0,-.081,.101,.355,.294,.069,.029);
 for(let k of [-1,1]){
   box(bag,M.wood,.103*k,0,.142,.043,.454,.018);
   box(bag,M.iron,.103*k,-.055,.161,.058,.041,.017);
   tube(bag,M.black,[[.151*k,.146,.031],[.177*k,.324,-.09],[.18*k,.257,-.319],[.153*k,-.201,-.212]],.033)
 }
 box(bag,M.wine,.055,.117,.129,.168,.12,.027,.006);
 blob(hood,M.iron,0,.021,-.026,.119,.144,.118);
 blob(hood,wax,0,.036,.026,.159,.195,.143);
 for(let j=0;j<29;j++){
   const a=PI*2*j/29;blob(hood,j%5?hem:M.bone,Math.cos(a)*.123,.02+Math.sin(a)*.147,-.068,.033,.037,.04)
 }
 blob(hood,wax,0,-.053,.097,.172,.119,.114);
 for(let side of [-1,1]){
  const hip=group(body,side*.125,.905,0),calf=group(hip,0,-.431,0);
  blob(hip,hem,0,-.199,0,.115,.298,.119);blob(calf,hem,0,-.177,0,.092,.263,.094);
  box(calf,M.black,0,-.389,-.053,.173,.148,.298,.041);
  box(calf,M.iron,0,-.451,-.057,.175,.043,.301,.012);
  for(let j=0;j<3;j++)blob(calf,M.black,0,-.264-j*.038,-.035,.093,.036,.087);
  legs.push({side,hip,calf})
 }
 const arm=group(upper,.244,.576,-.018),elbow=group(arm,0,-.323,0);
 blob(arm,wax,0,-.13,0,.114,.244,.118);
 blob(elbow,wax,0,-.128,0,.093,.218,.096);blob(elbow,M.black,0,-.343,0,.066,.103,.081);
 for(let j=0;j<4;j++)blob(elbow,hem,-.036+.023*j,-.402,.023,.022,.043,.038);
 tube(torso,wax,[[-.232,.584,-.013],[-.329,.255,.004],[-.381,.052,-.105]],.102);
 blob(torso,M.black,-.397,.016,-.128,.069,.092,.076);
 const tin=pail(upper,M,-.394,-.562,-.145);
 const contact=add(body,new T.PlaneGeometry(1.11,.721),new T.MeshBasicMaterial({map:pool(),transparent:true,opacity:.934,depthWrite:false,color:0x070507}),0,.052,.039);contact.rotation.x=-PI/2;
 mergeGroupMeshes(torso);mergeGroupMeshes(hood);mergeGroupMeshes(tin);
 body.visible=false;return {body,upper,hood,arm,elbow,tin,legs}
}
export class Opening{
 constructor(g,M){
  const scene=g.lens.scene;
  this.memory=family(scene,M);this.son=visitor(scene,M);
  this.archive=new T.WebGLRenderTarget(960,540,{type:T.HalfFloatType});
  const unit=this.monitor=group(g.cam,0,0,-.46);
  const screen=new T.ShaderMaterial({uniforms:{feed:{value:this.archive.texture}},
   vertexShader:'varying vec2 coords;void main(){coords=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 coords; uniform sampler2D feed;void main(){ vec3 c=texture2D(feed,coords).rgb; float Y=dot(c,vec3(.27,.6,.13)); float raster=.92+.08*sin(coords.y*1512.); gl_FragColor=vec4(mix(c,vec3(Y),.88)*vec3(.84,1.,1.1)*raster*1.5,1.);}'});

  box(unit,M.black,0,0,0,.461,.281,.039,.012);
  box(unit,M.steel,0,0,.021,.421,.247,.012,.003);
  add(unit,new T.PlaneGeometry(.4,.225),screen,0,0,.031);
  for(let side of [-1,1]){
   for(let i=0;i<4;i++)box(unit,M.black,side*.224,.052-i*.032,.029,.014,.023,.014,.004);
   for(let i=0;i<4;i++)blob(unit,M.iron,side*(.225+.004*i),-.056-i*.02,.026,.031,.013,.015);
   tube(unit,M.black,[[side*.247,-.061,.01],[side*.283,-.142,.076],[side*.319,-.291,.121]],.046)
  }
  box(unit,unlit(0xe8b575),.121,-.128,.022,.033,.003,.004);
  this.monitor.visible=false;this.phase=0
 }
 start(g){
  this.time=0;this.saved=false;this.phase=1;this.index=0;this.memory.set.visible=true;
  g.map.root.visible=false;g.flash=false;g.shake=0;
  this.monitor.visible=false;this.son.body.visible=false;
  this.cues=[[1.903,'tin'],[2.412,'tin'],[4.123,'reply'],[6,'click'],[6.353,'boot'],[6.83,'boot'],[7.364,'boot'],[7.815,'boot'],[8.606,'iron'],[9.11,'iron'],[10.96,'boot'],[11.502,'boot'],[12.185,'reply'],[14.41,'click'],[17.847,'click']];
  this.cues=this.cues.map(([a,b])=>[a+(a>=6?10:4),b]);
  this.cues.push([.15,'cicada'],[3.16,'flight'],[9.17,'drip'],[12.95,'draft'],[15.87,'static'],[24.45,'gate'],[27.56,'click'],[30.67,'reply'],[32.9,'switch']);
  for(const cue of this.cues)if(cue[0]>=24&&cue[1]==='click'&&cue[0]!==27.56)cue[0]+=8;
  this.cues.sort((a,b)=>a[0]-b[0]);
  $('reel').hidden=false;this.step(g,0)
 }
 stop(g){
  g.levels[2].seat.rotation.set(0,0,0);g.levels[2].seat.position.y=.85;
  g.levels[0].door.rotation.y=0;
  this.phase=0;this.memory.set.visible=this.monitor.visible=this.son.body.visible=false;
  g.levels[0].root.visible=true;g.floorTo(0);$('reel').hidden=true;$('shade').style.opacity=0;
  g.lens.u.archive.value=0;g.cam.rotation.order='YXZ'
 }
 step(g,dt){
  const clock=this.time+=dt,r=g.reduce,c=g.cam,m=this.memory,v=this.son;
  const t=clock<12?Math.max(0,clock-4):clock<16?5.9:clock<24?clock-10:clock<32?13.999:clock-18;
  const tap=(a,w=.143)=>ease(t,a-w,a)*(1-ease(t,a,a+.177));
  const stage=this.phase=clock<12?1:clock<16?4:clock<24?2:clock<32?5:3;
  m.set.visible=stage===1;v.body.visible=stage===2;g.map.root.visible=stage!==1;
  this.monitor.visible=stage===3&&t<18.09;
  const inRoom=stage===5&&clock>27.56;
  const room=g.levels[2];room.root.visible=inRoom;
  g.map.root.visible=!inRoom&&stage!==1;
  m.bug(clock);
  $('shade').style.opacity=1-ease(clock,0,.52)+ease(clock,11.36,12)*(1-ease(clock,12,12.78))+.89*ease(clock,15.44,15.97)*(1-ease(clock,15.98,16.33));
  $('reel').dataset.mode=stage;
  $('stamp').textContent=stage===1?'JUL 1998':stage===4?'':inRoom?'07    LISTENING GALLERY    /    LIVE':stage===2||stage===5?'04    STAFF ENTRANCE     /     16 DEC 2019':'19 DEC 2019     /     03:42';
  $('line').textContent=clock>6.84&&clock<8.091?'“Still awake in there?”':clock>23.76&&clock<24.67?'[ Signal lost ]':clock>16.54&&clock<20.34?'Owen Bishop’s son. Last seen here.':clock>32.61&&clock<36.79?'Three nights. No sign of him coming out.':'';
  $('cutTitle').hidden=clock<12.03||clock>15.93;
  const u=g.lens.u;u.archive.value=stage===1?1:(stage===2||stage===5)?2:0;
  if(stage===1){
   const k=r?.46:ease(t,.14,5.72);
   c.position.set(-.31+.133*k,.493+.102*k,.883-.143*k);
   c.lookAt(-.043,.206,.005);c.fov=37;
   const strike=tap(1.903)+tap(2.412);
   m.spoon.position.set(.002+.47*(1-ease(t,.474,1.39)+ease(t,2.79,3.835)),.364-.064*strike+.064*ease(t,2.75,3.63),.065);
   m.spoon.rotation.set(.042,-.291,.206+.186*strike);
   m.tin.rotation.z=-.009*(tap(1.957,.06)+tap(2.468,.06));
   m.leaf.rotation.y=.165*Math.cos(clock*.916);m.flecks.position.y=.026*Math.sin(clock);
   m.drop.position.y=.327-.372*ease(clock,8.207,8.785);
   m.rim.visible=clock>8.13;
   const fOpen=ease(clock,8.99,10.911);
   m.hinge.rotation.y=fOpen*1.376;m.glow.intensity=.02+1.12*fOpen;
   m.silhouette.position.z=-.998+.229*ease(clock,10.33,11.29);
   m.rim.scale.x=.012+.988*ease(clock,8.117,9.381);
   if(clock<3.56){
    const f=r?.51:ease(clock,0,3.62);
    c.position.set(-.118+.033*f,.366+.067*f,.221+.025*f);
    c.lookAt(-.05,.309,.081);c.fov=29
   }else if(clock>8.02){
    const f=ease(clock,8.64,11.39);
    c.position.set(-.252+.326*f,.257,-.161+.051*f);
    c.lookAt(-.149+.274*f,.316-.065*f,-.343-.402*f);c.fov=37+17*f
   }
  }else if(stage===4){
   c.position.set(.601,1.073,13.119);c.lookAt(0,1.31,10);c.fov=49
  }else if(stage===5){
   if(!inRoom){
    const f=ease(clock,24.08,26.73);$('shade').style.opacity=.93*(1-ease(clock,24.38,24.69));
    c.position.set(-.652,1.232,12.75);c.lookAt(.1,1.411,10.06);c.fov=37-7*f;
    g.map.door.rotation.y=.78*(1-f)
   }else{
    const f=ease(clock,27.56,31.89);
    c.position.set(3.811,3.892,7.262);c.lookAt(0,1.806,-1.35);c.fov=46-6*f;
    room.seat.rotation.z=Math.sin((clock-27.56)*2.9)*.046;
    room.seat.rotation.y=.261*Math.cos((clock-27.56)*1.673);
   }
  }else if(stage===2){
   c.position.set(2.591,3.799,13.962);c.lookAt(-.123,1.015,11.138);c.fov=43;
   const stepIn=ease(t,5.982,8.04),away=ease(t,10.271,12.167),turn=ease(t,9.91,11.191),look=ease(t,12.171,13.336);
   const gait=Math.sin((t-6.12)*6.183)*(1-ease(t,7.63,8.05)+ease(t,10.66,11.158)*(1-ease(t,11.727,12.178)));
   const up=ease(t,7.69,8.421)*(1-ease(t,9.488,10.143)),hit=tap(8.606)+tap(9.11);
   v.body.position.set(-.127+.301*stepIn-.57*away,0,13.3-2.446*stepIn+1.306*away);
   v.body.rotation.y=2.68*turn-.246*look;
   if(clock>18.22&&clock<19.71){
     c.position.set(-1.55,1.11,11.47);c.lookAt(.004,1.41,10.591);c.fov=46;u.archive.value=0
   }
   v.hood.rotation.y=-.23*up-1.241*look;v.hood.rotation.x=.116+.129*look;
   v.upper.position.y=.931+.028*Math.abs(gait);v.upper.rotation.x=-.098-.161*up-.069*look;
   v.upper.rotation.y=-.115*gait-.408*look;
   v.tin.rotation.x=.139*gait+.17;
   v.arm.rotation.x=.21+.249*gait+.816*up+.448*hit;
   v.elbow.rotation.x=.241+1.643*up-.986*hit;
   for(let {side,hip,calf} of v.legs){hip.rotation.x=.414*gait*side;calf.rotation.x=-.076-Math.max(0,gait*side)*.411}
  }else{
   const k=ease(t,14,15.595),lower=ease(t,16.626,18.23);
   c.position.set(0,1.644,13.5);c.rotation.order='YXZ';c.rotation.set(-.056,0,0);c.fov=66;
   this.monitor.position.set(-.056*k-.05*lower,-.032*k-.532*lower,-.195-.283*k+.12*lower);
   this.monitor.rotation.set(-.147*k-.941*lower,.074*k,-.042*k-.097*lower)
  }
  c.updateProjectionMatrix();c.updateMatrixWorld(true);
  g.fx.update(c,stage===1||inRoom,inRoom?2:0);
  while(this.index<this.cues.length&&this.cues[this.index][0]<=clock){
   const [,type]=this.cues[this.index++];
   if(type==='tin'){g.fx.sound(1035,948,.511,.128);g.fx.sound(2051,2023,.368,.061);g.fx.sound(2843,682,.097,.18,0,'bandpass')}
   if(type==='iron'||type==='reply')g.fx.knock(null,0,type==='iron'?.83:1.05,type==='reply');
   if(type==='click')g.fx.click(.24);
   if(type==='boot')g.fx.boot(true,false);
   if(type==='cicada')g.fx.summer();
   if(type==='flight')g.fx.sound(4862,920,.74,.112,0,'bandpass');
   if(type==='drip'){g.fx.sound(763,1221,.245,.061);g.fx.sound(630,170,1.304,.164,0,'bandpass')}
   if(type==='draft')g.fx.sound(494,59,2.32,.21,0,'lowpass');
   if(type==='static'||type==='switch')g.fx.sound(3301,567,.217,.089,0,'highpass');
   if(type==='gate')g.fx.sound(616,132,.991,.32,0,'bandpass');
  }
  if(stage===5&&clock>=31.7&&!this.saved){
   const lens=g.lens;lens.r.setRenderTarget(this.archive);lens.r.clear();lens.r.render(lens.scene,c);lens.r.setRenderTarget(null);this.saved=true
  }
  if(clock>=37)g.endIntro()
 }
}
