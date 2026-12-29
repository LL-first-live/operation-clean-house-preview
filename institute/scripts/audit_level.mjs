import assert from 'node:assert/strict';
import {upper,lower,waypoints,move,clear,rect,start,basement,chasePath,pursuit,canReach} from '../src/layout.js';
import {readFileSync} from 'node:fs';
function audit(plan,spawn,names){
 const solids=plan.map(r=>rect(...r));
 const seen=new Set(),q=[spawn];
 const step=.24;
 for(let k=0;k<q.length;k++){
  const p=q[k];for(const [a,b] of [[0,step],[0,-step],[step,0],[-step,0]]){
    const n={...p};move(n,a,b,solids);
    if(Math.abs(n.x-p.x-a)>.0001||Math.abs(n.z-p.z-b)>.0001)continue;
    const id=[Math.round(n.x/step),Math.round(n.z/step)].join();
    assert(Math.abs(n.x)<11&&n.z<16&&n.z>-11,'World seal '+id);
    if(!seen.has(id)){seen.add(id);q.push(n)}
  }
 }
 for(const name of names){
   const pt=waypoints[name],r=q.filter(p=>Math.hypot(p.x-pt[0],p.z-pt[1])<1.44);
   assert(r.length>=3,name);console.log(name,r.length,'reachable approaches')
 }
 console.log('Walkable samples',q.length);
 return solids
}
import {Relay,orders,galleryPlan,stations} from '../src/echo.js';
Object.assign(waypoints,{switchboard:[-5.24,5.11],exit:[.72,7.69]});
stations.forEach((s,i)=>waypoints['pad'+i]=s);
audit(galleryPlan,{x:0,z:6.58},['switchboard','exit','pad0','pad1','pad2']);
for(let i=0;i<orders.length;i++){
 const r=new Relay();r.reset(i);const [a,b,c]=r.order;
 assert(!r.strike(b)&&r.cursor===0);
 assert(r.strike(a));assert(!r.strike(c));assert(!r.solved);
 assert(r.strike(a)&&r.strike(b)&&r.strike(c)&&r.solved);
 r.reset(i);assert(r.cursor===0&&!r.solved&&!r.fault);
}
console.log('All relay patterns, retry and restart / 0 failures');
const above=audit(upper,start,['desk','key','lift']);
const below=audit(lower,basement,['phone','vial']);
assert(!clear({x:0,z:0},{x:7,z:0},below));
assert(!canReach(1,.92,false,2));assert(!canReach(1,.19,true,2));
for(const hz of [15,30,60,144]){
 const test={x:0,z:13};
 const gate=rect(0,10,2.04,.19);for(let i=0;i<hz;i++)move(test,0,-18/hz,[...above,gate]);
 assert(test.z>10.39);
 for(const target of [{x:0,z:7.52},{x:5.92,z:5.5},{x:0,z:-7.6},{x:-6.4,z:1}]){
  const p={x:-6.33,z:-4.897};
  for(let j=0;j<hz*22&&Math.hypot(target.x-p.x,target.z-p.z)>.47;j++){
   const point=chasePath(p,target,below);
   const dx=point.x-p.x,dz=point.z-p.z,step=Math.min(1,2.22/hz/Math.hypot(dx,dz));
   move(p,dx*step,dz*step,below,.405)
  }
  assert(Math.hypot(p.x-target.x,p.z-target.z)<.5,'chase '+JSON.stringify({hz,p,target}))
 }
}
assert.equal(pursuit('hunt',0,1,true).mode,'stagger');
for(const f of ['src/render.js','src/opening.js','src/weapons/WeaponModels.js']){
 let s=readFileSync(f,'utf8');assert(!/\binverse\s*\(/.test(s));
 for(const m of s.matchAll(/(?<!\.)smoothstep\(([-.\d]+),\s*([-.\d]+)/g))assert(+m[1]<+m[2])
}
console.log('Door, view, navigation, chase, GLSL / 0 failures')


import {Ao} from '../src/ao.js';
import {Vector3} from 'three';
const walls=below.filter((_,i)=>['island','iron','screen','wall'].includes(lower[i][4]));
for(const hz of [20,60,144]){
  const foe=Object.create(Ao.prototype);
  foe.root={rotation:{y:0}};foe.carry={};foe.pos=new Vector3();foe.reset();
  const g={pos:new Vector3(-1.782,0,8.002),map:{walls,coll:below},flash:true,elapsed:0,fx:{thud(){}},hint(){},hit(){this.count++},count:0};
  foe.animate=()=>{};foe.wake(g.pos,false);
  for(let j=0;j<15*hz&&g.count===0;j++){g.elapsed+=1/hz;foe.step(g,1/hz)}
  console.log('Pursuit around table',hz,'Hz',g.elapsed.toFixed(2),'s');
  assert(g.count>0,JSON.stringify(foe.pos))
}
console.log('Institute audit complete / 0 failures')
