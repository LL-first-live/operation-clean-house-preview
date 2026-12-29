import * as T from 'three';
import {group,box,add,blob,tube,V,PI,unlit} from './world.js';
import {mergeGroupMeshes} from './engine/MeshMerge.js';
import {pool} from './material.js';
const ease=T.MathUtils.smoothstep;
export function cicada(parent,M){
 const insect=group(parent),shell=group(insect),parts=[];
 const velvet=new T.MeshStandardMaterial({color:0x273428,roughness:.58,metalness:.11});
 const amber=new T.MeshStandardMaterial({color:0xbe6328,roughness:.32});
 const eye=new T.MeshStandardMaterial({color:0x64210b,roughness:.14,metalness:.22});
 const clear=new T.MeshPhysicalMaterial({color:0xf2cd8b,transparent:true,opacity:.32,side:T.DoubleSide,roughness:.27,depthWrite:false});
 const thread=new T.MeshStandardMaterial({color:0x583718,roughness:.62});
 blob(shell,velvet,0,.129,.123,.142,.098,.173);
 blob(shell,velvet,0,.134,.242,.182,.094,.079);
 for(let i=0;i<8;i++){
  const f=1-i/10;
  blob(shell,velvet,0,.114,-i*.046,.123*f,.094*f,.086);
  blob(shell,amber,0,.111,-i*.046-.026,.124*f,.094*f,.041)
 }
 for(const s of [-1,1]){
  blob(shell,eye,.133*s,.16,.273,.052,.048,.051);
  blob(shell,M.paper,.135*s,.188,.307,.009,.009,.009);
  tube(shell,thread,[[s*.057,.191,.29],[s*.104,.233,.337],[s*.185,.267,.375]],.0045);
  tube(shell,amber,[[s*.102,.197,.24],[s*.097,.232,.109],[s*.056,.188,-.023]],.0091);
  for(let j=0;j<3;j++){
    const z=.205-.111*j;
    tube(shell,velvet,[[.078*s,.108,z],[.184*s,.104,z+.077],[s*(.24+j*.033),.024,z+.09-.12*j],[s*.323,.011,z+.128-.113*j]],.009)
  }
  const wing=group(insect,.097*s,.18,.15);
  const v=[[0,0,0],[.074,.012,-.022],[.123,.008,-.161],[.147,0,-.446],[.117,0,-.591],[.069,0,-.643],[.024,0,-.636],[-.044,0,-.487],[-.058,0,-.178],[0,0,0]];
  const shape=new T.Shape(v.map(q=>new T.Vector2(s*q[0],q[2])));
  add(wing,new T.ShapeGeometry(shape,9),clear,0,0,0).rotation.x=PI/2;
  tube(wing,thread,v.map(a=>[s*a[0],a[1],a[2]]),.0037);
  for(let j=3;j<9;j++)tube(wing,j%2?amber:thread,[[0,0,0],[s*(j<6?.064:.012),.003,-.209],[v[j][0]*s,0,v[j][2]]],.002);
  for(const z of [-.278,-.409,-.508])tube(wing,thread,[[-.027*s,0,z],[.059*s,.004,z-.03],[.119*s,0,z]],.002);
  parts.push([wing,s]);mergeGroupMeshes(wing)
 }
 mergeGroupMeshes(shell);
 const shadow=add(parent,new T.PlaneGeometry(.066,.101),new T.MeshBasicMaterial({map:pool(),transparent:true,opacity:.76,color:0x381e05,depthWrite:false}),-.051,.301,.084);shadow.rotation.x=-PI/2;
 insect.scale.setScalar(.068);
 return t=>{
  const k=ease(t,3.15,4.06);
  insect.visible=t<4.2;shadow.visible=t<4.2;shadow.material.opacity=.73*(1-k);
  insect.position.set(-.051+.391*k,.301+.354*k,.085-.258*k);
  insect.rotation.set(.011*Math.cos(t*6),-.955+.031*Math.sin(t*6),-.066*k);
  for(const [wing,s] of parts){
    wing.rotation.z=s*(-.59+.092*Math.sin(7*t)+ease(t,2.73,3.17)*(.65+.834*Math.sin(78.8*t)));
    wing.rotation.y=s*(-.14-.69*ease(t,2.92,3.38))
  }
 }
}
