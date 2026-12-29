import * as T from 'three';
import {V,group,box,rod,blob,tube,add,PI,unlit} from './world.js';
import {mergeGroupMeshes} from './engine/MeshMerge.js';
import {canvas,ink,pool} from './material.js';

const ring=(o,m,x,y,z,r,t)=>add(o,new T.TorusGeometry(r,t,7,36),m,x,y,z);
const cloth=(m,c)=>{const n=m.clone();n.color.setHex(c);return n};
function horn(o,M,size){
 const bell=group(o);bell.scale.setScalar(size);
 const edge=[[.049,0],[.052,.21],[.065,.304],[.089,.368],[.156,.427],[.246,.472],[.308,.49],[.306,.505],[.233,.486],[.144,.444],[.079,.389],[.048,.311],[.043,.088]];
 const bronze=M.rust.clone();bronze.color.setHex(0xc49571);bronze.roughness=.56;bronze.metalness=.34;
 const lip=add(bell,new T.LatheGeometry(edge.map(([x,y])=>new T.Vector2(x,y)),48),bronze,0,0,0);
 lip.rotation.x=PI/2;
 ring(bell,M.rust,0,0,.505,.309,.011);
 for(let i=0;i<12;i++){
  const a=i*PI/6,f=(s,z)=>[Math.cos(a)*s,Math.sin(a)*s,z];
  tube(bell,M.rust,[f(.052,.24),f(.086,.35),f(.149,.416),f(.311,.485)],.006)
 }
 rod(bell,M.black,0,0,.342,.071,.033,'z');
 ring(bell,M.silver,0,0,.367,.072,.006);
 for(let i=-3;i<=3;i++)box(bell,M.iron,.014*i,0,.369,.007,.105,.015);
 for(let j=0;j<25;j++){
   const a=j*PI*2/25,z=.502,cs=Math.cos(a),sn=Math.sin(a);
   const radius=.16+.039*Math.sin(2.33*j);
   tube(bell,j%3?M.bark:M.wine,[[.316*cs,.312*sn,z-.013],[.278*cs,.279*sn,z+.026],[.225*cs,.228*sn,z+.023],[radius*cs,radius*sn,z-.04]],.013);
   if(j%2)tube(bell,M.bone,[[.234*cs,.232*sn,z+.022],[.182*cs,.18*sn,z+.022],[radius*cs-.021,.126*sn,z-.05]],.008);
   if(j%4===1)tube(bell,M.flesh,[[.316*cs,.312*sn,z],[.296*cs,.299*sn-.058,z+.021],[.29*cs,.307*sn-.197,z+.044]],.008)
 }
 return bell
}
function shadow(root,w){
 const m=new T.MeshBasicMaterial({map:pool(),transparent:true,opacity:.88,color:0x030302,depthWrite:false});
 add(root,new T.PlaneGeometry(w,w*.61),m,0,.022,0).rotation.x=-PI/2
}
export function porter(scene,M){
 const root=group(scene),back=group(root,0,1.31,0),coat=group(back),head=group(back,0,.79,.077),limbs=[];
 const tar=cloth(M.coat,0x272624),hide=cloth(M.coat,0x92684b),old=cloth(M.fabric,0x898378);
 shadow(root,1.84);
 const section=[[.38,-.8],[.34,-.41],[.238,-.169],[.224,.021],[.332,.269],[.386,.447],[.289,.526],[.109,.573]];
 const robe=add(coat,new T.LatheGeometry(section.map(([x,y])=>new T.Vector2(x,y)),38),tar,0,0,0);robe.scale.z=.683;
 for(let i=0;i<19;i++){
  const a=i*2*PI/19;
  const pts=section.map(([r,y])=>[Math.sin(a)*(r+.004),y,Math.cos(a)*.687*r]);
  tube(coat,i%2?M.iron:tar,pts,.012)
 }
 for(let s of [-1,1]){
  tube(coat,hide,[[s*.23,.49,.126],[s*.196,.427,.248],[-s*.139,-.001,.169],[-s*.194,-.148,.134]],.024);
  tube(coat,M.silver,[[s*.12,.43,0],[s*.22,.773,-.054],[s*.452,.936,-.03],[s*.421,1.211,.037]],.032);
  const upper=group(back,s*.339,.394,.014),lower=group(upper,0,-.607,.015);
  tube(upper,tar,[[0,0,0],[.123*s,-.311,-.123],[s*.044,-.625,0]],.112);
  for(let i=0;i<6;i++)blob(upper,hide,.05*s,-.492-.023*i,-.007,.121,.033,.127);
  tube(lower,old,[[.04*s,0,0],[0,-.332,.06],[-.043*s,-.624,.097]],.079);
  blob(lower,hide,-.04*s,-.669,.116,.084,.118,.062);
  for(let j=-2;j<=2;j++){
    const x=-.04*s+j*.031;
    tube(lower,M.bone,[[x,-.684,.135],[x*1.34,-.779,.157],[x*1.61,-.973+.036*Math.abs(j),.231],[x*1.3,-.997+.036*Math.abs(j),.295]],.016)
  }
  const leg=group(root,s*.161,.948,0);rod(leg,tar,0,-.418,0,.093,.852);
  box(leg,M.black,0,-.837,.061,.199,.189,.401,.064);
  limbs.push({s,upper,lower,leg});mergeGroupMeshes(lower);mergeGroupMeshes(upper,new Set([lower]));mergeGroupMeshes(leg)
 }
 for(let i=0;i<12;i++){
   const a=i*PI/6,c=Math.cos(a),s=Math.sin(a);
   tube(coat,i%3?M.bark:M.flesh,[[.116*c,.774,.118*s],[.29*c,.568,.22*s],[.33*c,.383,.25*s],[.29*c,.202+.179*Math.cos(a*7),.259*s]],.018+(i%3)*.008);
   for(let k=0;k<3;k++){
     const bias=Math.sin(a*7+k*2)*.057;
     tube(coat,k===1?tar:hide,[[.266*c,-.037,.146*s],[.293*c,-.469,.211*s],[.351*c+bias,-.771,.247*s],[.387*c,-.87+bias,.281*s]],.008+k*.003)
   }
 }
 const keys=group(back,.215,-.019,.194);
 ring(keys,M.gold,0,0,0,.066,.01);
 for(let j=0;j<4;j++){rod(keys,M.gold,j*.029-.046,-.119,0,.009,.126);box(keys,M.gold,j*.029-.041,-.174,0,.02,.029,.025)}
 box(coat,old,-.123,.205,.213,.135,.204,.025,.008);
 box(coat,M.iron,-.123,.227,.23,.093,.023,.005);
 rod(coat,M.iron,0,.56,0,.087,.365);
 for(let j=0;j<3;j++){
  const n=j-1,k=horn(head,M,j===1?1.09:j===0?.48:.694);
  k.position.set(n*.333,n===0?-.043:.197,-.17);k.rotation.set(-.05+.336*n,.689*n,.19*n)
 }
 for(let j=-2;j<=2;j++)tube(coat,M.black,[[j*.046,.72,0],[j*.127,.548,-.167],[j*.157,.018,-.222],[j*.071,.24,.074]],.019);
 mergeGroupMeshes(coat);mergeGroupMeshes(head);mergeGroupMeshes(keys);
 const light=new T.PointLight(0xf7b574,.61,2.95);light.position.set(-.44,.946,.889);back.add(light);
 root.visible=false;
 return {root,pose(t,alert,strike,still){
  const h=still?0:Math.sin(6.61*t);
  back.rotation.x=.12+alert*.148+strike*.51;back.rotation.z=.049*h;
  head.rotation.y=.34*Math.sin(t*1.7)*(1-alert);head.rotation.z=.31+.103*Math.sin(t*2);
  keys.rotation.x=h*.38;
  for(const {s,upper,lower,leg} of limbs){
   leg.rotation.x=s*.293*h;upper.rotation.x=-.14+.156*h*s-strike*1.06-alert*.49;
   upper.rotation.z=s*(.16+strike*.241);lower.rotation.x=-.17+.224*h*s-strike*.26
  }
 }}
}
// One lopsided wing surface per side, with an independent articulated edge.
function wingMat(){
 const map=ink(canvas(512,512,(c,w,h)=>{
  c.fillStyle='#cfbfa0';c.fillRect(0,0,w,h);
  let seed=41323;const r=()=>((seed=seed*48271%2147483647)/2147483647);
  for(let j=0;j<17000;j++){
   c.fillStyle=j%2?'#60362b42':'#fff6d65b';c.fillRect(r()*w,r()*h,1+r()*4,1+r()*6)
  }
  for(let i=0;i<19;i++){
   c.strokeStyle=i%3?'#683b2c84':'#a76739';c.lineWidth=1+r()*5;c.beginPath();c.moveTo(0,256);
   c.quadraticCurveTo(371,163+r()*185,512,i*29);c.stroke()
  }
  for(const [x,y] of [[344,164],[299,348],[419,239]]){
    for(let i=0;i<4;i++){c.beginPath();c.ellipse(x,y,42-i*10,30-i*7,.512,0,2*PI);c.fillStyle=['#51342a','#a96738','#dec18c','#312622'][i];c.fill()}
  }
 }));
 return new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.64,emissive:0x291c12})
}
export function moth(scene,M){
 const root=group(scene),thorax=group(root),wings=[],mat=wingMat(),tissue=cloth(M.coat,0xb58d72);
 const amber=unlit(0xffb36b,1.35);
 for(let j=0;j<9;j++){
  const w=.123+Math.sin(j*.43)*.081;
  blob(thorax,j%3?M.bark:tissue,0,.201-j*.086,-.19+.044*j,w,.148,w);
 }
 blob(thorax,M.bone,0,.146,.142,.206,.182,.159);
 for(let n=-4;n<=4;n++)tube(thorax,M.bark,[[n*.026,.26,.206],[n*.034,.15,.302],[n*.028,-.032,.295],[n*.023,-.106,.256]],.009);
 for(const s of [-1,1]){
  blob(thorax,M.black,.133*s,.17,.267,.052,.084,.043);blob(thorax,amber,.133*s,.166,.304,.018,.044,.012);
  for(let j=0;j<4;j++){
   tube(thorax,M.flesh,[[.08*s,.135-j*.077,0],[(.371+j*.081)*s,.299-j*.151,.1],[(.481+j*.061)*s,.014-j*.142,.235],[.313*s,-.28-j*.099,.496]],.023-j*.002);
   tube(thorax,M.bone,[[.086*s,.211,.135],[.211*s,.387,.114],[.32*s,.542-.064*j,.185]],.009)
  }
  for(let j=0;j<2;j++){
   const mesh=group(root,.138*s,.1-j*.159,0);
   const p=[],uv=[],indices=[],spokes=19,rows=7;
   const vtx=(a,b)=>{
    const l=(j?.83:1.157)*a*(1-.26*(b-.41)**2)+.024*Math.sin(41*b)*a;
    return [l*s,(j?-.312:.289)*a+(b-.5)*(.114+.845*Math.sin(2.36*a)),.074*Math.sin(3.14*a)+a*.065*Math.cos(11*b)]
   };
   for(let x=0;x<=rows;x++)for(let y=0;y<=spokes;y++){
    const a=x/rows,b=y/spokes;p.push(...vtx(a,b));uv.push(a,b);
    if(x&&y){const q=x*(spokes+1)+y;indices.push(q,q-1,q-spokes-2,q,q-spokes-2,q-spokes-1)}
   }
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
   add(mesh,geo,mat,0,0,0);
   for(let k=0;k<=5;k++)tube(mesh,k===5?M.bark:tissue,[0,.28,.67,1].map(a=>vtx(a,k/5)),k===5?.023:.008);
   wings.push({s,j,mesh});mergeGroupMeshes(mesh)
  }
 }
 mergeGroupMeshes(thorax);
 const glow=new T.PointLight(0xffc788,1.15,2.96);glow.position.set(.21,.41,.603);root.add(glow);
 root.visible=false;
 return {root,pose(t,flare,fold){
   thorax.rotation.x=.116*Math.sin(t*4.5)-.35*flare;
   root.rotation.z=Math.sin(t*2.45)*.126;
   for(const {s,j,mesh} of wings){
    mesh.rotation.y=s*(fold*1.41+.333*Math.sin(t*(12+flare*8)-j*.381)*(1-fold));
    mesh.rotation.z=s*(.08*Math.sin(t*5.62)+.153*flare)
   }
 }}
}
export function crown(chest,M){
 const fins=[];
 for(const s of [-1,1])for(let i=0;i<6;i++){
  const n=group(chest,s*(.193+.019*i),.624-.068*i,-.062);
  const variance=.091*Math.sin(7*i+s*5);
  const path=[[0,0,0],[s*.236,.375,.028],[s*(.478+.037*i),.729,.104],[s*(.512+.037*i+variance),.993,.319],[s*(.306+variance),1.164+.082*Math.cos(i*3+s),.528+variance]];
  for(let k=0;k<3;k++){
   const twist=path.map(([x,y,z],a)=>[x+(k-1)*.029,y-.055*a,z+.046*Math.sin(1.37*a+k+s)]);
   tube(n,k===0?M.wine:M.flesh,twist,.009);
   const [x,y,z]=twist[2];
   tube(n,M.bark,[[x,y,z],[x-s*.08,y+.13,z+.055],[x-s*(.162+.035*k),y+.111,z+.088]],.014)
  }
  for(let j=0;j<4;j++){
    const a=V(...path[j]),b=V(...path[j+1]),h=a.distanceTo(b);
    const seg=rod(n,j<2?M.bark:M.bone,0,0,0,[.081,.063,.039,.002][j],h,'y',[.107,.081,.063,.039][j]);
    seg.position.lerpVectors(a,b,.5);seg.quaternion.setFromUnitVectors(V(0,1,0),b.sub(a).normalize());
    if(j>0)for(let q=0;q<4;q++){
     const theta=q*PI/2;
     const knuckle=blob(n,j===2?M.bark:M.flesh,a.x+.044*Math.sin(theta),a.y+.018*q,a.z+.051*Math.cos(theta),.045,.083,.034);
     knuckle.rotation.z=s*(.54-q*.26)
   }
   if(j<3)blob(n,M.flesh,...path[j],.086-j*.019,.096-j*.018,.091-j*.018)
  }
  tube(n,M.wine,path.map(v=>[v[0]+s*.042,v[1],v[2]+.031]),.014);
  mergeGroupMeshes(n);fins.push({s,i,n});n.visible=false
 }
 return (t,v,swipe=0)=>{
  for(const {s,i,n} of fins){
   n.visible=v>.01;n.scale.setScalar(.01+(.884+.077*Math.sin(i*33+s))*v);
   n.rotation.z=s*(.175-i*.33+.068*Math.sin(t*3+i+s));n.rotation.x=-.26+.088*i+swipe*.76
  }
 }
}
