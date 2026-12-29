import * as T from 'three';
let seed=6731;
export function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
export function canvas(w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const x=c.getContext('2d');paint(x,w,h);return c
}
export function ink(c,repeat=false){
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;return t
}
function paper(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function noise(c,w,h,n){
 const b=c.getImageData(0,0,w,h);for(let i=0;i<b.data.length;i+=4){
  const val=(rnd()-.5)*n;
  for(let j=0;j<3;j++)b.data[i+j]+=val
 }c.putImageData(b,0,0)
}
const palettes={plaster:'#afa790',green:'#46645f',tile:'#9e9e8e',floor:'#525350',brick:'#633f32',steel:'#485154',paint:'#23453f',wood:'#73533b',bark:'#6e3931',fabric:'#c4c3be',coat:'#bfb4a1',gun:'#c0c3ca',wall:'#79736a',snow:'#a5beda',flesh:'#855d50',rust:'#724130'};
export function surface(kind){
 const base=palettes[kind], n=512;
 const src=canvas(n,n,(c,w,h)=>{
  paper(c,0,0,w,h,base);
  for(let i=0;i<600;i++){
   const x=rnd()*w,y=rnd()*h,r=80*rnd()+3;
   const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,rnd()>.46?'#e2dacf12':'#00100d16');g.addColorStop(1,'#00000000');paper(c,x-r,y-r,r*2,r*2,g)
  }
  if(['tile','floor','brick'].includes(kind)){
   const dx=kind==='brick'?96:kind==='tile'?64:128,dy=kind==='brick'?32:dx;
   const width=kind==='brick'?128:dx;
   for(let j=0;j<n/dy;j++)for(let k=-1;k<n/width;k++){
    const x=k*width+(kind==='brick'&&j%2?.5*width:0),y=j*dy;
    paper(c,x,y,width,kind==='brick'?4:2.3,kind==='brick'?'#aa998373':'#1d201daf');
    paper(c,x,y,kind==='brick'?4:2.3,dy,kind==='brick'?'#ac93876e':'#20241eba');
    paper(c,x+3,y+3,width-3,1.5,'#ffffff3d');
    paper(c,x+3,y+3,1,dy-3,'#ffffff4d');
    c.globalAlpha=rnd()*.16;paper(c,x+4,y+4,width-4,dy-4,rnd()>.4?'#20211b':'#fefce7');c.globalAlpha=1
   }
  }
  if(kind==='wood'){
   for(let k=0;k<2400;k++){
    const x=rnd()*w;paper(c,x,rnd()*h,1+rnd()*1.7,rnd()*220,rnd()>.5?'#14070320':'#ffe7c212')
   }
  }
  if(kind==='fabric'||kind==='coat')for(let i=0;i<w;i+=4){
   paper(c,i,0,1,h,'#f5efef29');paper(c,0,i,w,2,'#15171129')
  }
  if(['plaster','green','wall','paint','steel','tile','rust','coat'].includes(kind)){
   const dim=kind==='coat'?35:135;
   for(let i=0;i<dim;i++){
    const x=rnd()*w,y=rnd()*h,a=.02+rnd()*.17;
    const g=c.createLinearGradient(0,y,0,y+150);g.addColorStop(0,'rgba(35,17,7,'+a+')');g.addColorStop(1,'rgba(55,33,12,0)');paper(c,x,y,rnd()*5+.7,154,g)
   }
   if(kind!=='coat')for(let i=0;i<135;i++){
    const x=rnd()*w,y=rnd()*h,r=rnd()**4*19+1;
    for(let k=0;k<60;k++){
     const a=rnd()*Math.PI*2,d=rnd()*r;
     paper(c,x+d*Math.cos(a)*.76,y+d*Math.sin(a),rnd()*4+.6,rnd()*5+.4,k<30?'#281a1748':'#c4b09344')
    }
   }
  }
  if(['green','plaster','wall','floor','tile','brick'].includes(kind)){
   for(let k=0;k<5;k++){
    let x=rnd()*w,y=rnd()*h;
    c.beginPath();c.moveTo(x,y);for(let j=0;j<15;j++){x+=(rnd()-.38)*17;y+=rnd()*12;c.lineTo(x,y)}
    c.strokeStyle='#170d0838';c.stroke()
   }
  }
  if(kind==='flesh'||kind==='bark'){
   for(let i=0;i<75;i++){
    let x=rnd()*w,k=rnd()*7;c.beginPath();c.moveTo(x,0);
    for(let y=0;y<=h;y+=13)c.lineTo(x+Math.sin(y/57+k)*18+(rnd()-.5)*6,y);
    c.strokeStyle=i%2?'#fee2b73a':'#260d0f55';c.lineWidth=rnd()*4;c.stroke()
   }
  }
  for(let k=0;k<(kind==='floor'?29000:3000);k++){
    paper(c,rnd()*w,rnd()*h,rnd()*2.2+.4,rnd()*1.8+.2,rnd()>.5?'#1a141347':'#f7edd53b')
  }
  noise(c,w,h,kind==='floor'||kind==='brick'?28:15);
 });
 const t=ink(src,true);
 const d=src.getContext('2d').getImageData(0,0,n,n).data;
 const p=new Uint8Array(n*n*4),bump=(x,y)=>d[4*((y+n)%n*n+(x+n)%n)+1];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=4*(y*n+x);p[i]=128+T.MathUtils.clamp((bump(x-1,y)-bump(x+1,y))*.78,-96,96);p[i+1]=128+T.MathUtils.clamp((bump(x,y+1)-bump(x,y-1))*.78,-96,96);p[i+2]=248;p[i+3]=255
 }
 const normal=new T.DataTexture(p,n,n);normal.wrapS=normal.wrapT=T.RepeatWrapping;normal.flipY=true;normal.magFilter=T.LinearFilter;normal.minFilter=T.LinearMipmapLinearFilter;normal.generateMipmaps=true;normal.needsUpdate=true;
 return {map:t,normalMap:normal}
}
export function materials(){
 const M={},cache={};
 for(const k in palettes){
  const metal=['steel','paint','rust','gun'].includes(k),wet=['flesh','bark','floor'].includes(k);
  const tex=cache[k]=surface(k);
  M[k]=new T.MeshStandardMaterial({...tex,roughness:wet?.34:metal?.51:k==='tile'?.39:.84,metalness:metal?.43:.03,normalScale:new T.Vector2(.62,.62)});
 }
 for(const [k,v,m,r] of [['black',0x121719,.42,.5],['iron',0x253239,.6,.46],['silver',0x9ba4a4,.74,.38],['gold',0xc79a51,.65,.33],['bone',0xbab29b,.18,.6],['red',0xad3422,.32,.56],['aqua',0x398586,.29,.47],['glass',0x426767,.53,.21],['wine',0x581916,.1,.38],['paper',0xc7b998,0,.86],['mustard',0xc58236,.15,.55]]){
  M[k]=new T.MeshStandardMaterial({color:v,metalness:m,roughness:r})
 }
 return {M,cache:{gunmetal:cache.gun,polymer:cache.gun,carbon:cache.gun,fabric:cache.fabric}}
}
export function label(title,sub='',bg='#163e3b',fg='#efdfb5',ratio=4){
 const h=Math.max(92,Math.floor(768/ratio));
 return ink(canvas(768,h,(c,w,h)=>{
   paper(c,0,0,w,h,bg);
   c.strokeStyle=fg;c.lineWidth=3;c.strokeRect(10,10,w-20,h-20);
   c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';
   c.font='bold '+Math.floor(h*(sub?.445:.60))+'px Arial';c.fillText(title,w/2,h*(sub?.39:.53),w-54);
   if(sub){c.font='bold '+Math.floor(h*.175)+'px Consolas';c.fillText(sub,w/2,h*.76,w-55)}
   for(let i=0;i<500;i++)paper(c,rnd()*w,rnd()*h,rnd()*4,rnd()*5,'#28130635');
   noise(c,w,h,12)
 }))
}
export function pool(){
 return ink(canvas(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.43,'rgba(255,255,255,.42)');g.addColorStop(1,'rgba(255,255,255,0)');paper(c,0,0,128,128,g)
 }))
}
