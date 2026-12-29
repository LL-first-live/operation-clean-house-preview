import * as T from 'three';
import {ink,canvas,rnd} from './material.js';
import {group,box,add,rod,PI} from './world.js';
const $=s=>document.getElementById(s);
export const calls=[
  'Dad? Pick up. Mum’s asking if you’ve left the lab.',
  'Dad, please answer. I’m sat by her bed. She’s gone quiet.',
  "Mum isn’t breathing. Please come and fetch me, Dad."
];
const titles={photo:'Dinner on the steps',key:'Under the lunch tin',night:'The night shift',phone:'Fourteen missed calls',gate:'The last visitor',sample:'The last entry',porter:'The winter porter',moth:'Lights out'};
const smallCaps=(c,s,x,y,size=26)=>{c.font='bold '+size+'px Consolas, monospace';c.fillText(s,x,y)};
function words(c,txt,x,y,width,dy){
 let line='';
 for(const w of txt.split(' ')){
  if(line&&c.measureText(line+' '+w).width>width){c.fillText(line,x,y);line=w;y+=dy}else line+= (line?' ':'')+w;
 }
 c.fillText(line,x,y);
}
function documentFace(key,reverse,img){
 const phone=key==='phone',photo=['photo','night','gate'].includes(key),w=photo?1050:phone?532:800,h=photo?720:phone?896:850;
 const tex=canvas(w,h,(c)=>{
  if(key==='porter'||key==='moth'){
    const night=key==='porter',tone=night?'#703e2c':'#155054';
    c.fillStyle='#dfceac';c.fillRect(0,0,w,h);
    for(let i=0;i<22000;i++){c.fillStyle=rnd()<.45?'#8a473915':'#722d1012';c.fillRect(rnd()*w,rnd()*h,rnd()*3,rnd()*2)}
    c.fillStyle=tone;c.fillRect(0,0,w,145);c.fillStyle='#f1e8cd';
    smallCaps(c,night?'14   /   WINTER PORTER':'03   /   NIGHT WARD',54,92,44);
    c.fillStyle=tone;smallCaps(c,reverse?'ON THE BACK':night?'A. HOLT    ·    1998':'M. ELLIS    ·    1998',55,226,32);
    c.fillRect(54,264,w-108,2);c.font='italic 47px Georgia';c.fillStyle='#283a47';
    const line=night?(reverse?'Even your breathing hurts tonight. Leave the wax plugs by my coat.':'I stitched felt under both heels so winter rounds wake no one.'):(reverse?'I can still hear the others reading in the dark. Please leave the door ajar.':'Please dim the far gate lamp. My eyelids burn under the glare.');
    words(c,line,56,371,w-126,69);c.fillStyle=tone;smallCaps(c,night?'B1    ·    LISTENING GALLERY':'B3    ·    LIGHT SENSITIVITY',59,773,27);
    return
  }
  if(phone){
   c.fillStyle='#16272a';c.fillRect(0,0,w,h);
   c.fillStyle='#8dcbbf';smallCaps(c,'NO SERVICE          DEC 1998',26,42,23);
   c.fillStyle='#f0d29a';smallCaps(c,reverse?'INSTITUTE   /   B3':'HOME     /    14 MISSED',26,116,31);
   c.fillStyle='#92a9ac';c.fillRect(26,146,w-52,1);
   if(!reverse){
    const times=['20:14','23:37','04:01'];
    for(let i=0;i<3;i++){
      const y=209+207*i;
      c.fillStyle='#8ec5bc';smallCaps(c,times[i]+'    /    VOICE MAIL',28,y,21);
      c.fillStyle='#faebd4';c.font='30px Georgia';words(c,calls[i],28,y+48,w-60,41);
    }
    c.fillStyle='#e2ba78';smallCaps(c,'SILENT MODE     /     ON',27,853,25)
   }else{
    c.fillStyle='#e6d4b9';c.font='italic 39px Georgia';words(c,'Dad’s phone still works. It has all my messages. I don’t remember leaving the last one.',42,256,w-80,60);
    c.fillStyle='#92c7b4';smallCaps(c,'DRAFT   /   DEC 2019',32,758,25)
   }
   return
  }
  c.fillStyle=reverse?'#d7c7a5':'#eddebc';c.fillRect(0,0,w,h);
  for(let i=0;i<21000;i++){c.fillStyle=rnd()<.5?'#88370516':'#ffffff27';c.fillRect(rnd()*w,rnd()*h,rnd()*3,rnd()*3)}
  c.strokeStyle='#82603e29';c.lineWidth=2;c.strokeRect(12,13,w-24,h-26);
  if(photo&&!reverse){const a=img[key],k=Math.min(994/a.width,658/a.height);c.drawImage(a,(w-k*a.width)/2,(h-k*a.height)/2,k*a.width,k*a.height);return}
  c.fillStyle='#514b3f';
  if(photo){
    c.save();c.translate(58,54);c.rotate(-.034);
    const d={
      photo:['JULY    /    1998','He wanted to keep it in the tin.','Owen let it go after tea.','THE STEPS   ·   AGE EIGHT'],
      night:['12 DEC    /    1998     ·     20:06','Last test failed. I knew by six.','I kept the machine running.','O. BISHOP    ·    NIGHT LOG'],
      gate:['16 DEC    /    2019     ·     03:42','He shoved me out. Then he stood','guard till I stopped knocking.','FOUND INSIDE THE RED NOTEBOOK']
    }[key];
    smallCaps(c,d[0],64,125,29);
    c.fillStyle='#213444';c.font='italic 54px Georgia';
    c.fillText(d[1],64,276,885);
    c.fillText(d[2],64,364,885);
    c.fillStyle='#7e5e43';smallCaps(c,d[3],66,521,24);c.restore();return
  }
  for(let j=0;j<12;j++){c.fillStyle='#51615832';c.fillRect(52,202+j*47,w-104,1)}
  c.fillStyle='#3f4c42';smallCaps(c,key==='key'?'INSTITUTE No. 4   /   OFFICE':'B3    /    PERSONAL NOTEBOOK',60,83,31);
  c.fillRect(58,103,w-116,2);
  const headline=key==='key'?(reverse?'NIGHT DUTY  /  04':'FOR YOU'):(reverse?'IN HIS HAND':'LAST PAGE');
  c.fillStyle='#8c4128';smallCaps(c,headline,61,161,30);
  const text=key==='key'?(reverse?['Lift stops at B1.','Listen for three knocks.','Repeat them on the desk.','Watch the lamps if you','can’t hear the order.']:['Owen,','The soup’s in the blue tin.','I put a spoon in this time.','Stop chewing my pens.','Love, Ruth']):
   (reverse?['Dad wrote this on the cover.','','Lock the iron door.','Never come back here.','Please.']:['It’s what Mum had.','Same blue fingertips.','I found the vial.','He keeps pushing me back','through the gate.']);
  c.fillStyle='#243a46';c.font='italic 45px Georgia';
  text.forEach((s,i)=>c.fillText(s,61,273+i*81,w-120));
  c.fillStyle='#725c47';smallCaps(c,key==='key'?'DR O. BISHOP    ·    04':'16 DEC 2019    ·    04:11',62,759,28);
  if(key==='key'&&!reverse){
   c.beginPath();c.strokeStyle='#88513342';c.lineWidth=10;c.arc(526,555,141,.38,5.7);c.stroke();
   c.lineWidth=3;c.beginPath();c.arc(525,554,150,.6,5.6);c.stroke()
  }
 });
 return {map:ink(tex),r:w/h}
}
export class Viewer{
 constructor(image,M){
  this.scene=new T.Scene();this.camera=new T.OrthographicCamera(-1,1,1,-1,.01,12);this.camera.position.z=4;
  this.cards={};
  for(let key of Object.keys(titles)){
    const g=group(this.scene),phone=key==='phone',d=phone?.065:.009;g.visible=false;
    for(let j=0;j<2;j++){
      const {map,r}=documentFace(key,!!j,image);
      if(!j){
        box(g,phone?M.black:M.paper,0,0,0,r+(phone?.069:0),1+(phone?.171:0),d,phone?.044:.002);
        if(phone){rod(g,M.silver,0,-.535,d/2,.02,.009,'z');box(g,M.silver,0,.543,d/2,.127,.012,.01)}
        this.cards[key]={g,r}
      }
      const surf=add(g,new T.PlaneGeometry(r,1),new T.MeshBasicMaterial({map}),0,0,(j?-1:1)*(d/2+.001));
      surf.rotation.y=j*PI;
    }
  }
  this.scene.add(new T.HemisphereLight(0xfff3dc,0x626456,2.3));
  const a=new T.DirectionalLight(0xffdea4,1.5);a.position.set(1,3,3);this.scene.add(a);
  this.scene.background=null
 }
 show(id,owned,onPick){
  if(this.active)this.active.g.visible=false;
  this.id=id;this.active=this.cards[id];this.active.g.visible=true;
  this.x=0;this.y=0;this.spin=-.14;this.zoom=1;this.rev=false;
  $('paperTitle').textContent=titles[id];$('folio').textContent='PERSONAL EFFECTS  /  0'+(Object.keys(titles).indexOf(id)+1);
  $('legend').textContent='Drag to turn   ·   Scroll to zoom';
  const bar=$('bookbar');bar.textContent='';
  for(const [k,t] of Object.entries({photo:'Steps',key:'Note',night:'Shift',phone:'Phone',gate:'Gate',sample:'Journal',porter:'Pass',moth:'Ward'})){
    if(!owned.has(k))continue;
    const b=document.createElement('button');b.textContent=t;b.classList.toggle('sel',id===k);
    b.onclick=()=>onPick(k);bar.append(b)
  }
  this.buttons()
 }
 buttons(){
  const bar=$('paperBtns');bar.textContent='';
  const b=document.createElement('button');
  b.textContent=(this.id==='phone'?(this.rev?'Messages':'Draft'):(this.rev?'Front':'Reverse'))+'  [F]';
  b.onclick=()=>this.flip();bar.append(b)
 }
 flip(){this.rev=!this.rev;this.x=this.y=0;this.buttons()}
 drag(dx,dy){this.x+=dx*.009;this.y=T.MathUtils.clamp(this.y+dy*.006,-.9,.9)}
 update(dt,aspect){
  const {g,r}=this.active,c=this.camera;
  c.left=-aspect;c.right=aspect;c.updateProjectionMatrix();
  this.spin=T.MathUtils.lerp(this.spin,(this.rev?PI:0)+this.x,1-Math.exp(-dt*14));
  g.rotation.set(this.y,this.spin,0,'YXZ');
  g.scale.setScalar(Math.min(this.id==='phone'?1.125:1.29,aspect*1.79/r)*this.zoom)
 }
}
