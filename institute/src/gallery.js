import * as T from 'three';
import {group,box,rod,blob,tube,plaque,V,unlit,add,PI} from './world.js';
import {pool,rnd} from './material.js';
import {mergeGroupMeshes} from './engine/MeshMerge.js';
import {rect} from './layout.js';
import {galleryPlan,stations,names} from './echo.js';

export function gallery(scene,M,night){
 const root=group(scene),s=group(root),items=[],coll=galleryPlan.map(q=>rect(...q)),lamps=[];
 const o={root,items,coll,walls:[coll[0],coll[1],coll[2],coll[3]],lamps,shutters:[],dials:[],buttons:[]};
 const b=(m,...a)=>box(s,m,...a),r=(m,...a)=>rod(s,m,...a),halo=pool();
 const amber=unlit(0xffcc83,2),white=unlit(0xc5f6ff,2.5),red=unlit(0xff320c,1.4);
 function light(x,y,z,c,p,d){
  const q=new T.PointLight(c,p,d,1.65);q.position.set(x,y,z);q.userData.base=p;lamps.push(q);root.add(q);return q
 }
 function bloom(x,y,z,c,size,k){
  const a=new T.Sprite(new T.SpriteMaterial({map:halo,depthWrite:false,transparent:true,color:c,opacity:k,blending:T.AdditiveBlending}));
  root.add(a);a.position.set(x,y,z);a.scale.setScalar(size);return a
 }
 const tor=(g,m,x,y,z,R,t)=>{let q=add(g,new T.TorusGeometry(R,t,7,54),m,x,y,z);q.rotation.x=PI/2;return q};
 // A listening balcony, cantilevered over an open shaft.
 b(M.wood,0,-.147,4.17,12.4,.29,8.3);b(M.wall,0,2.9,8.24,12.5,5.8,.31);
 b(M.iron,0,-.25,.17,12.45,.58,.27);
 for(let x of [-6.2,6.2]){
  b(M.wood,x,2.51,4.18,.25,5.7,8.33);
  for(let j=0;j<48;j++)b(j%8?M.iron:M.gold,x*.976,2.61,.25+.165*j,.07,5.22,.043);
  for(let k=0;k<4;k++){
   const z=1.49+1.776*k;
   b(M.black,x*.963,3.2,z,.32,1.65,1.32);
   for(let j=0;j<7;j++)b(M.fabric,x*.931,3.19,z+.172*(j-3),.12,1.47,.15,.043);
   b(amber,x*.949,2.29,z,.043,.032,1.27)
  }
 }
 for(let i=-2;i<=2;i++){
  b(M.iron,i*2.56,5.24,3.99,.112,.4,8.25);
  for(let z of [1.89,5.6]){
   b(M.fabric,i*2.56,5.4,z,2.52,.19,3.69);
   for(let j=-4;j<=4;j++)b(M.black,i*2.56+j*.233,5.28,z,.023,.14,3.68)
  }
 }
 for(let y of [.16,.59,1.038])r(y===1.038?M.gold:M.steel,0,y,.254,.037,12.26,'x');
 for(let j=-6;j<=6;j++)r(M.steel,j, .5,.23,.036,1.076);
 const axis=-4.7;
 for(let j=-8;j<=8;j++){
  const angle=j*.239,p=group(s,9.4*Math.sin(angle),0,axis-9.4*Math.cos(angle));p.rotation.y=-angle;
  box(p,M.wall,0,0,0,2.45,28,.29);box(p,M.steel,-1.094,0,.199,.11,27,.21);
  for(let y of [-7,-2,3,8]){
   box(p,M.black,0,y,.2,1.88,4.79,.25);
   for(let h of [-1.04,1.04]){
    rod(p,M.iron,0,y+h,.44,.92,.32,'z');
    rod(p,M.fabric,0,y+h,.62,.42,.31,'z',.812);
    blob(p,M.black,0,y+h,.822,.26,.26,.171);
    add(p,new T.TorusGeometry(.815,.026,6,28),M.steel,0,y+h,.615)
   }
   box(p,j%4?M.rust:amber,0,y+2.29,.396,1.79,.026,.044)
  }
 }
 for(let y of [-9,-5.7,-4.88,-4.6,-3.73,6.94,8.3,9.72]){
  tor(s,M.iron,0,y,axis,7.84,.136);
  tor(s,y<0?amber:white,0,y-.119,axis,7.82,.022);
 }
 for(let j=0;j<44;j++){
   let x=rnd()*15-7.5,z=axis-2.2-rnd()*5;
   r(j%3?M.iron:M.rust,x,2,z,.012+rnd()*.044,22);
   if(j%3===0)r(red,x,rnd()*4,z,.04,.12);
 }
 for(const side of [-1,1]){
  r(M.steel,side*4.16,1.16,axis,.151,23);
  for(let j=-2;j<=2;j++){
   tube(s,j===1?M.gold:M.black,[[side*(4.17+j*.11),7.88,axis-.4],[side*3.93,3.67+.25*j,axis+1.74],[side*5,2.51+.28*j,-.7],[side*6.02,4,.6]],.031)
  }
  b(M.iron,side*5.53,.45,1.45,1.01,.9,2);b(M.steel,side*5.53,.92,1.45,1.04,.08,2.02);
  for(let i=0;i<28;i++)r(i%5?M.black:M.red,side*(5.31+i%4*.112),.982,.74+Math.floor(i/4)*.15,.033,.057)
 }
 // The restraining chair is the only moving object in the well.
 const seat=o.seat=group(root,0,.85,axis+.67);
 for(let side of [-1,1]){
  for(let z of [-.36,.44]){
   rod(seat,M.steel,side*.464,6.61,z,.018,13.3);
   rod(seat,M.gold,side*.464,.36,z,.044,.259)
  }
  box(seat,M.iron,side*.43,.244,0,.067,.49,.936);
  box(seat,M.wood,side*.43,.561,.1,.21,.095,.84,.029);
  for(let z of [.21,.39])box(seat,M.wine,side*.43,.641,z,.229,.135,.081,.025);
  tube(seat,M.black,[[side*.47,.36,.1],[side*.91,.09,.11],[side*1.14,-.78,-.36],[side*1.53,-2.62,-.28],[side*1.72,-6.34,.31]],.034);
  tube(seat,M.silver,[[side*.34,.21,.286],[side*.36,-.19,.411],[side*.36,-.579,.628]],.029);
 }
 box(seat,M.iron,0,-.578,.623,.9,.086,.329);
 box(seat,M.wood,0,.042,0,.94,.18,.877,.047);
 box(seat,M.wine,0,.193,0,.753,.18,.787,.065);
 const back=group(seat,0,.168,-.386);back.rotation.x=-.12;
 box(back,M.wood,0,.779,0,.819,1.56,.127,.059);
 for(let i=0;i<7;i++)box(back,M.wine,0,.31+.16*i,.112,.72,.149,.139,.041);
 box(back,M.bone,0,1.41,.132,.59,.292,.207,.097);
 for(let y of [.644,1.39]){
  box(back,M.black,0,y,.248,.856,.096,.054,.02);box(back,M.gold,.191,y,.281,.127,.09,.019)
 }
 for(let j=-5;j<=5;j++){
  const x=j*.052;
  tube(back,j%3?M.black:M.rust,[[x,1.47,0],[x*1.29,1.812+rnd()*.4,-.2],[x*4,1.78,-.44],[x*6,3.97,-.53],[x*5,8,-1.7]],.013);
 }
 mergeGroupMeshes(seat);
 for(let y of [4.21,4.33,4.61]){
  tor(s,M.iron,0,y,axis+.67,1.54,.07);
  tor(s,white,0,y-.065,axis+.67,1.54,.019)
 }
 for(let j=0;j<16;j++){
  const a=j*PI/8,x=1.41*Math.cos(a),z=axis+.67+1.41*Math.sin(a);
  r(M.steel,x,4.155,z,.178,.153);r(white,x,4.066,z,.144,.03);
  if(!(j%2))r(M.steel,x,7.073,z,.026,5.83)
 }
 o.overhead=light(.19,3.69,axis+1.33,0xe7fbff,23,8);
 o.haze=bloom(0,3.95,axis+.69,0xcaffff,6,.15);
 light(-2,1.39,-10.77,0x64c1d4,30,10);light(2.81,-1,-6.5,0xfb6419,18,10);
 // Three separate monitoring stations. Their physical labels double as the accessible relay code.
 b(M.wood,0,.54,.806,7.81,1.08,1.084);b(M.iron,0,1.085,.806,7.916,.07,1.129);
 for(let j=-20;j<=20;j++)b(M.black,j*.19,.516,1.356,.045,.953,.035);
 for(let i=0;i<3;i++){
   const x=stations[i][0],v=group(s,x,1.16,1);v.rotation.x=.32;
   box(v,M.steel,0,.013,.032,1.687,.271,.697,.027);
   box(v,M.black,0,.16,0,1.6,.05,.61);
   const lens=unlit(0x734836);o.dials.push(lens);
   rod(v,M.iron,0,.199,.038,.169,.12);
   const cap=rod(v,lens,0,.271,.038,.126,.055);cap.updateWorldMatrix(true,false);
   const point=cap.localToWorld(V(0,.027,0));
   root.attach(cap);o.buttons.push({cap,rest:cap.position.y});
   // A second light sits on the front bezel, visible from the lift and when crouched.
   box(s,lens,x,1.136,1.389,1.39,.055,.017);
   for(let u=-3;u<=3;u++)box(s,M.silver,x+u*.181,.799,1.394,.049,.054,.021);
   for(let side of [-1,1])for(let j=0;j<4;j++){
     rod(v,j===0?M.red:M.silver,side*(.3+.121*j),.217,.098,.039,.09);
     box(v,M.bone,side*(.3+.121*j),.197,-.097,.05,.013,.124)
   }
   plaque(s,x,.959,1.39,.93,.193,names[i],'' ,0,'#342821','#efdaaa');
   tube(s,M.silver,[[x-.626,1.22,.67],[x-.643,1.71,.683],[x-.543,1.818,.797],[x-.409,1.76,.941]],.014);
   rod(s,M.bone,x-.389,1.743,.983,.041,.212,'z').rotation.x+=.389;
   blob(s,M.black,x-.38,1.69,1.08,.049,.053,.051);
   items.push({id:'relay'+i,p:point,range:2.01,handle:cap});
 }
 for(let x of [-3,3]){
  light(x,2.814,2.38,0xffbf73,6.51,5.4);
  r(M.iron,x,4.083,2.15,.013,2.4);r(M.green,x,2.911,2.15,.131,.23,'y',.313);r(amber,x,2.79,2.15,.29,.025)
 }
 plaque(s,0,.617,1.378,1.925,.237,'REPEAT THE THREE KNOCKS','',0,'#382d24');
 // Switchboard, suspended receiver, duty print and return lift.
 const d=group(s,-5.664,1.19,5.85);d.rotation.y=PI/2;
 box(d,M.wood,0,.04,0,3.25,2.38,.44);
 for(let i=-6;i<7;i++)for(let j=0;j<5;j++){
  rod(d,M.gold,i*.188,.332+j*.104,.273,.035,.063,'z');
  rod(d,M.black,i*.188,.332+j*.104,.307,.021,.013,'z')
 }
 for(let j=0;j<5;j++)tube(d,j%2?M.red:M.green,[[-.188*j,.435,.322],[-.238*j,-.174-j*.07,.49],[.166*j,-.179-j*.106,.457],[.188*(j+1),.54,.322]],.013);
 tube(d,M.black,[[-1.38,.656,.229],[-1.21,-.51,.414],[-1.37,-.665,.461],[-1.389,-.189,.48]],.019);
 box(d,M.black,-1.383,-.147,.5,.075,.48,.075);
 for(let y of [-.372,.081])rod(d,M.black,-1.383,y,.552,.08,.139,'z');
 const print=o.print=group(root,-5.35,1.178,5.11);print.rotation.y=PI/2;
 box(print,M.bone,0,0,0,.59,.428,.029);
 add(print,new T.PlaneGeometry(.55,.37),new T.MeshBasicMaterial({map:night}),0,0,.018);
 plaque(d,0,1.036,.23,2.69,.187,'NIGHT SHIFT     /     CALL RELAY','',0,'#33251f');
 const tag=group(s,-4.97,1.368,6.14);tag.rotation.y=PI/2;
 box(tag,M.wood,0,0,0,.38,.482,.037);
 plaque(tag,0,0,.023,.336,.419,'14','PORTER',0,'#dec6a1','#563320');
 tube(tag,M.wine,[[0,.21,.014],[-.13,.427,-.005],[.01,.575,-.06],[.123,.38,.011],[.04,.21,.013]],.016);
 items.push({id:'porter',p:V(-4.91,1.362,6.14),range:1.67});
 items.push({id:'night',p:V(-5.24,1.178,5.11),range:1.9});
 light(-4.32,2.51,5.18,0xffdc9c,5.8,4.8);
 // A small, unmistakable, blue-lined lift opposite the listening well.
 for(let h of [-1,1]){
  let panel=group(root,h*.5,1.33,7.965);o.shutters.push(panel);
  box(panel,M.steel,0,0,0,.999,2.67,.106);
  for(let j=0;j<9;j++)box(panel,M.iron,(j-4)*.106,0,-.069,.039,2.56,.04);
  b(M.fabric,h*1.86,1.61,8,1.543,3.22,.301);
  b(M.gold,h*1.044,1.33,7.833,.089,2.68,.145);
 }
 b(white,0,2.75,7.77,2.19,.103,.129);
 plaque(s,0,3.112,7.75,2,.415,'B3   /   COLD STORE','',PI,'#193244');
 o.latch=unlit(0xee452a);b(M.black,.72,1.23,7.774,.191,.331,.062);o.latchButton=rod(root,o.latch,.72,1.231,7.722,.056,.055,'z');
 light(.01,2.556,7.368,0xb2e3f6,7.4,5.4);
 items.push({id:'descent',p:V(.72,1.241,7.69),range:1.89});
 const particles=new Float32Array(1260);
 for(let i=0;i<particles.length;i+=3){particles[i]=rnd()*12-6;particles[i+1]=rnd()*3.6;particles[i+2]=rnd()*12-6}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(particles,3));
 o.dust=new T.Points(geo,new T.PointsMaterial({map:halo,size:.021,color:0xffd490,depthWrite:false,transparent:true,opacity:.51}));root.add(o.dust);
 mergeGroupMeshes(s);root.updateMatrixWorld(true);return o
}
