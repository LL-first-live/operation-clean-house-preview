// Original bilateral glove pattern for the preview. Coordinates below are in mm.
// Rebuild locally with node scripts/make_arms.mjs. No downloads or DCC runtime.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFile } from 'node:fs/promises';

globalThis.FileReader = class {
  async readAsArrayBuffer(file) {
    this.result = await file.arrayBuffer();
    this.onloadend();
  }
};
const scene = new T.Scene();
const cloth = new T.MeshStandardMaterial({ name: 'Ripstop', vertexColors: true, roughness: .79 });
const trim = new T.MeshStandardMaterial({ name: 'Grip', vertexColors: true, roughness: .47 });
const black = 0x24292b, seam = 0x968c78, fabric = 0x626762, leather = 0x484c49;
let triangles = 0;
function arm(side) {
  const sign = side === 'L' ? 1 : -1;
  const bones = [], positions = [], uv = [], colors = [], weights = [], joints = [], faces = [[], []];
  function joint(name, parent, x=0, y=0, z=0) {
    const bone = new T.Bone();
    bone.name = side+'_'+name;
    bone.position.set(sign*x,y,z).multiplyScalar(.001);
    if (parent !== null) bones[parent].add(bone);
    return bones.push(bone)-1;
  }
  const elbow = joint('forearm',null), wrist = joint('wrist',elbow);
  const sleeveJoint = joint('sleeve',elbow,0,0,80);
  // Profiles in descending z. Each ring can vary centre, flattening, accent and skin weights.
  function shell(rows, n, color, material, bind, power=1, rumple=0) {
    const start = positions.length/3, index=faces[material];
    const shape=v=>Math.sign(v)*Math.pow(Math.abs(v),power);
    rows.forEach(([z,w,h,x=0,y=0,tint=color],k)=>{
      const [a,b=a,mix=0]=typeof bind==='function'?bind(z):[bind];
      const c=new T.Color(tint);
      for(let i=0;i<n;i++){
        const t=Math.PI*2*i/n, u=Math.cos(t), v=Math.sin(t);
        const r=1+rumple*(.48*Math.cos(5*t+z*.04)+.32*Math.sin(8*t-z*.08)+.2*Math.cos(13*t+z*.03));
        positions.push(sign*(x+w*shape(u)*r)*.001,(y+h*shape(v)*r)*.001,(z+rumple*(100*Math.sin(2*t+z*.031)+50*Math.sin(3*t+z*.07)))*.001);
        uv.push(i/n,z*.006);
        colors.push(c.r,c.g,c.b);
        joints.push(a,b,0,0);
        weights.push(1-mix,mix,0,0);
        if(!k) continue;
        const j=start+k*n+i, next=start+k*n+(i+1)%n;
        if(sign===1) index.push(j-n,j,next,next,next-n,j-n);
        else index.push(j-n,next,j,next,j-n,next-n);
      }
    });
  }
  function pad(x,y,z,w,h,d,col,bone,n=10){
    shell([[z+d,.01,.01,x,y],[z+d*.8,w*.8,h*.78,x,y],[z+d*.48,w,h,x,y],
      [z-d*.48,w,h,x,y],[z-d*.84,w*.8,h*.78,x,y],[z-d,.01,.01,x,y]],n,col,1,bone,.68);
  }
  // Gathered sleeve, bellows folds and reinforced cuff.
  const sleeve=[];
  for(let j=0;j<=23;j++){
    const f=j/23, z=397-314*f, w=61-17*f+3.9*Math.sin(j*1.47)*Math.cos(j*.73);
    sleeve.push([z,w,w*.94,2*Math.sin(j),0,0x545851]);
  }
  sleeve.push([79,47,43],[73,46,42],[69,38,35],[67,36,34]);
  shell(sleeve,28,fabric,0,z=>[elbow,sleeveJoint,z>80?1:0],.89,.128);
  shell([[84,45,43],[81,48,45],[78,48,45,0,0,seam],[76,47,44],[68,45,42],[62,43,39],[60,39,37]],22,black,0,elbow,.89);
  shell([[76,37,36],[65,39,35],[45,35,32],[31,32,29],[22,31,27],[11,30,25],[0,30,24],[-11,32,23],[-26,37,23,2],[-42,43,22,3],[-60,46,20,1],[-74,46,17],[-83,43,15],[-90,37,10],[-92,28,3]],
    24,leather,0,z=>[wrist,elbow,T.MathUtils.smoothstep(z,-18,24)],.8);
  // Two raised borders around a woven wrist strap.
  shell([[60,35,31],[58,38,35],[55,38,35,0,0,seam],[54,38,35],[52,38,34],[31,36,32],[29,36,32,0,0,seam],[27,36,32],[24,33,29]],24,0x373a36,0,elbow,.85);
  pad(0,32,42,23,4,13,black,elbow);
  pad(0,35,42,19,3,10,0x525652,elbow);
  for(let i=-1;i<=1;i++) pad(i*6,38,42,1,1,6,i===0?0xb8894d:seam,elbow,6);
  if(side==='L'){
    // Recessed analogue instrument with engraved bezel, contrasting hands and crown.
    const dial = positions.length;
    shell([[45,.1,.1],[45,19,19],[43,22,22],[36,23,23],[33,20,20],[32,.1,.1]],24,black,1,elbow);
    shell([[46,.1,.1],[46,18,18],[45,20,20],[44,20,20]],24,0x71716c,1,elbow);
    shell([[46.6,.1,.1],[46.6,17.6,17.6],[45,17.6,17.6]],24,0x10191d,1,elbow);
    for(let i=0;i<12;i++){
      const t=i*Math.PI/6;
      pad(Math.cos(t)*14.9,Math.sin(t)*14.9,46.8,i%3?.7:1.4,i%3?.7:1.4,.36,0xc7d0b7,elbow,5);
    }
    pad(0,5,47,.82,6,.3,0xe1ddbe,elbow,6);
    pad(-3,0,47,5,.98,.36,0xcf8843,elbow,6);
    // Tilt the dial towards the inside of the wrist.
    for(let i=dial;i<positions.length;i+=3){
      const x=positions[i], y=positions[i+1], z=positions[i+2];
      positions[i]=-z*.893-y*.45;
      positions[i+1]=-z*.45+y*.893;
      positions[i+2]=.043+x;
    }
  }
  // Overlaid leather yoke, individual impact shells and topstitching.
  pad(0,18,-49,37,5,24,0x353838,wrist,16);
  for(let i=0;i<4;i++){
    const x=(1.5-i)*21.5;
    pad(x,17.8-Math.abs(x)*.12,-69,10,7.5,13,black,wrist);
    pad(x,24-Math.abs(x)*.12,-69,7,2.2,8,0x4a504f,wrist);
    pad(x*.68,22,-40,3.2,1.8,10,0x676761,wrist,8);
  }
  for(let i=0;i<8;i++) pad((i-3.5)*6,22.7,-55,1.85,.75,.6,seam,wrist,5);
  // Phalanges share rings across each flexion crease; use two-joint blends.
  const names=['index','middle','ring','little','thumb'];
  for(let i=0;i<5;i++){
    const thumb=i===4, x=thumb?34:(1.5-i)*21.5, y=thumb?-7:-1;
    const z=-[83,86,82,76,29][i], len=[81,87,81,69,76][i], radius=[11.3,11.5,10.9,10,14][i];
    const a=joint(names[i]+'0',wrist,x,y,z);
    const b=joint(names[i]+'1',a,0,0,-len*.435);
    const c=joint(names[i]+'2',b,0,0,-len*.755);
    const skin=zz=>{
      const t=(z-zz)/len;
      if(t<.22) return [wrist,a,T.MathUtils.smoothstep(t,-.14,.15)];
      if(t<.61) return [a,b,T.MathUtils.smoothstep(t,.32,.55)];
      return [b,c,T.MathUtils.smoothstep(t,.65,.86)];
    };
    const contour=[[-.19,1],[-.05,1.06],[.10,1.02],[.27,.93],[.34,.91],[.40,.99],[.445,1.01],[.50,.96],[.57,.89],[.66,.87],[.73,.91],[.79,.92],[.86,.88],[.92,.82],[.97,.63],[1,.36],[1.015,.01]];
    shell(contour.map(([t,k])=>[z-t*len,k*radius,k*radius*1.04,x,y,t===.34||t===.66?black:leather]),12,leather,0,skin,.89);
    pad(x,y+radius*.85,z-len*.216,radius*.78,2.7,len*.146,black,a,8);
    pad(x,y+radius*.84,z-len*.58,radius*.69,2,len*.086,0x353835,b,8);
    pad(x,y-radius*.8,z-len*.87,radius*.72,2.5,len*.108,black,c,8);
  }
  const geo=new T.BufferGeometry();
  for(const [key,values,size] of [['position',positions,3],['color',colors,3],['uv',uv,2],['skinWeight',weights,4]])
    geo.setAttribute(key,new T.Float32BufferAttribute(values,size));
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  geo.setIndex(faces.flat());
  geo.addGroup(0,faces[0].length,0);
  geo.addGroup(faces[0].length,faces[1].length,1);
  geo.computeVertexNormals();
  const mesh=new T.SkinnedMesh(geo,[cloth,trim]);
  mesh.name='Glove_'+side;
  mesh.add(bones[0]);
  mesh.bind(new T.Skeleton(bones));
  scene.add(mesh);
  triangles+=geo.index.count/3;
}
arm('L'); arm('R');
const binary=await new GLTFExporter().parseAsync(scene,{binary:true});
await writeFile(new URL('../src/assets/fps/arms.glb',import.meta.url),new Uint8Array(binary));
console.log('Original glove pair:',triangles,'triangles,',binary.byteLength,'bytes');
