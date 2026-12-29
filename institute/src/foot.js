import * as T from 'three';
import {group,box,tube,rod,blob,V} from './world.js';
import {mergeGroupMeshes} from './engine/MeshMerge.js';
import {projectGrip} from './weapons/ArmRig.js';

export function bootRig(scene,M){
 const root=group(scene),foot=group(root),leg=group(root);
 const dark=M.fabric.clone();dark.color.setHex(0x363b36);
 const leather=M.gun.clone();leather.color.setHex(0x45483d);
 box(foot,M.black,0,-.051,-.059,.135,.039,.319,.018);
 box(foot,leather,0,-.001,-.062,.139,.098,.306,.038);
 blob(foot,M.black,0,.008,-.152,.068,.071,.081);
 box(foot,leather,0,.103,.018,.139,.207,.158,.046);
 for(let i=0;i<7;i++)box(foot,M.iron,0,-.071,.07-i*.043,.134,.019,.026,.006);
 for(let i=0;i<5;i++){
  const y=.058+i*.021;
  for(const d of [-1,1]){
   const u=d*.043;rod(foot,M.iron,u,y,-.063,.008,.018,'z');
   tube(foot,M.black,[[u,y,-.074],[0,y+.009,-.085],[-u,y+.02,-.074]],.004)
  }
 }
 rod(leg,dark,0,.281,0,.103,.49,'y',.078);
 for(let i=0;i<5;i++)blob(leg,dark,0,.15+.032*i,0,.094,.04,.093).rotation.z=Math.sin(i*3.6)*.24;
 mergeGroupMeshes(foot);mergeGroupMeshes(leg);
 root.visible=false;
 const contact=V(),axis=V(0,1,0),knee=V(.101,-.455,-.144);
 return (g,c)=>{
  const a=g.action;root.visible=a?.type==='kick';
  if(!root.visible)return;
  const t=a.t,d=T.MathUtils.smoothstep;
  const hit=d(t,.071,.36)*(1-d(t,.399,.819));
  projectGrip(a.foot,g.cam,c,contact);
  root.position.set(.135,-.66,-.21).lerp(contact.add(V(0,-.048,.193)),hit);
  foot.rotation.set(.54*hit,.047,.09*hit);
  const v=knee.clone().sub(root.position);
  leg.quaternion.setFromUnitVectors(axis,v.clone().normalize());leg.scale.y=Math.max(.3,v.length()/.46)
 }
}
