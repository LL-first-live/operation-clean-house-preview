// Metres. X increases to the right, the entry view faces north (-Z).
export const start={x:0,z:13.5};
export const basement={x:0,z:9.1};
export const waypoints={desk:[2.72,5.9],key:[-7.4,2.04],lift:[0,1.1],phone:[-2.18,6.48],vial:[.78,-8.26]};
export const radius=.32;
export const rect=(x,z,w,d)=>({x,z,w,d,x1:x-w/2,x2:x+w/2,z1:z-d/2,z2:z+d/2});
export const upper=[
 [-5.5,.91,9,.2,'wall'],[4.99,.91,8,.2,'wall'],
 [-10,5.6,.2,9.6,'wall'],[9,5.6,.2,9.6,'wall'],
 [-5.53,10,9.02,.25,'brick'],[5.02,10,8,.25,'brick'],
 [-4,2.44,.2,3.1,'wall'],[-4,8.04,.2,4.02,'wall'],
 [4.96,5.5,.2,9.3,'window'],
 [2.99,5.83,3.36,.94,'reception'],[3.94,4.56,.9,1.61,'counter'],
 [-7.54,1.78,3.48,1.03,'desk'],[-9.38,5.76,.9,3.1,'locker'],
 [-6.4,7.93,3,1.06,'desk'],[-3.46,7.91,.65,2.45,'seat'],
 [4.18,8.98,1.18,1.21,'box'],[-2.44,1.59,1.2,.94,'box'],
 [0,.85,2.02,.22,'elevator'],
 [-5.6,13,.18,6,'rail'],[5.6,13,.18,6,'rail'],[0,15.53,11.2,.12,'rail']
];
export const lower=[
 [0,10.27,16.3,.25,'wall'],[-8,0,.24,20.3,'wall'],[8,0,.24,20.3,'wall'],
 [-4.62,-10,7,.24,'wall'],[4.62,-10,7,.24,'wall'],[0,-10,2.3,.22,'iron'],
 [0,-.38,3.66,.185,'screen'],
 [-3.73,-.36,3.84,6.8,'island'],[3.73,-.36,3.84,6.8,'island'],
 [-2.54,6.65,2.12,.88,'desk'],[5.76,8.32,2.5,.76,'locker'],
 [-6.83,8,1.54,1.53,'box'],[7.47,-6.84,.75,3.2,'locker'],
 [-5.43,-8.58,3.7,1.1,'desk'],[3.83,-8.54,2.38,.72,'seat'],
 [-7.49,-2,.68,1.14,'box'],[.94,-8.62,1.32,1.07,'body']
];
export function resolve(pos,boxes,r=radius){
 for(let t=0;t<3;t++)for(const b of boxes){
  const x=Math.max(b.x1,Math.min(pos.x,b.x2)),z=Math.max(b.z1,Math.min(pos.z,b.z2));
  const dx=pos.x-x,dz=pos.z-z,ds=dx*dx+dz*dz;
  if(ds>=r*r)continue;
  if(ds<.0000001){
    const d=[pos.x-b.x1,b.x2-pos.x,pos.z-b.z1,b.z2-pos.z];
    const i=d.indexOf(Math.min(...d));
    if(i<2)pos.x=i?b.x2+r:b.x1-r;else pos.z=i===2?b.z1-r:b.z2+r;
  }else{const push=r/Math.sqrt(ds)-1;pos.x+=dx*push;pos.z+=dz*push}
 }
}
export function move(pos,dx,dz,boxes,r=radius){
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.11));
 for(let i=0;i<n;i++){pos.x+=dx/n;pos.z+=dz/n;resolve(pos,boxes,r)}
}
export function clear(a,b,boxes,pad=0,ignore=null){
 for(const q of boxes){
  if(q===ignore)continue;
  let lo=0,hi=1;
  for(const axis of ['x','z']){
   const min=q[axis+'1']-pad,max=q[axis+'2']+pad,delta=b[axis]-a[axis];
   if(Math.abs(delta)<1e-7){if(a[axis]<min||a[axis]>max){lo=2;break}}
   else{
    const near=(min-a[axis])/delta,far=(max-a[axis])/delta;
    lo=Math.max(lo,Math.min(near,far));hi=Math.min(hi,Math.max(near,far))
   }
  }
  if(lo<=hi&&hi>.001&&lo<.999)return false;
 }
 return true
}
export function chasePath(a,b,boxes,r=.405){
 if(clear(a,b,boxes,r))return b;
 const points=[a,b];
 for(const q of boxes){
  if(q.x1<=-7.9||q.x2>=7.9||q.z1<=-9.8||q.z2>=10)continue;
  for(const x of [q.x1-r-.06,q.x2+r+.06])for(const z of [q.z1-r-.06,q.z2+r+.06]){
   const pt={x,z};if(clear(pt,pt,boxes,r))points.push(pt)
  }
 }
 const dist=points.map(()=>Infinity),prev=[],used=[];dist[0]=0;
 for(let i=0;i<points.length;i++){
   let j=-1;
   for(let k=0;k<points.length;k++)if(!used[k]&&(j<0||dist[k]<dist[j]))j=k;
   if(j<0||j===1||dist[j]===Infinity)break;
   used[j]=true;
   for(let k=1;k<points.length;k++)if(!used[k]){
     const d=dist[j]+Math.hypot(points[j].x-points[k].x,points[j].z-points[k].z);
     if(d<dist[k]&&clear(points[j],points[k],boxes,r)){prev[k]=j;dist[k]=d}
   }
 }
 let at=1;while(prev[at]>0)at=prev[at];return points[at]
}
export const canReach=(dist,dot,free,range)=>free&&dist<=range&&dot>.58;
export function pursuit(mode,time,health,shot){
 if(shot)return {mode:'stagger',time:2.25,health};
 if(mode==='stagger'&&time>0)return {mode,time,health};
 return {mode:'hunt',time:0,health};
}
