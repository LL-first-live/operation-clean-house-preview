import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGroupMeshes} from './engine/MeshMerge.js';
import {courtyard} from './courtyard.js';
import {upper,lower,rect} from './layout.js';
import {rnd,canvas,ink,label,pool} from './material.js';
export const V=(...a)=>new T.Vector3(...a), PI=Math.PI;
export const unlit=(color,intensity=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(intensity)});
export function add(g,geo,mat,x,y,z){
 const o=new T.Mesh(geo,mat);o.position.set(x,y,z);g.add(o);
 o.castShadow=o.receiveShadow=!mat.isMeshBasicMaterial&&!mat.transparent;return o
}
export function box(g,m,x,y,z,w,h,d,round=0){
 const geo=round?new RoundedBoxGeometry(w,h,d,2,round):new T.BoxGeometry(w,h,d);
 if(m.map?.wrapS===T.RepeatWrapping&&!round){
  const uv=geo.attributes.uv;const unit=m.userData.tile||2.36;
  for(let i=0;i<uv.count;i++){
   const f=i>>2;uv.setXY(i,uv.getX(i)*(f<2?d:w)/unit,uv.getY(i)*(f===2||f===3?d:h)/unit)
  }
 }
 return add(g,geo,m,x,y,z)
}
export function rod(g,m,x,y,z,r,h,axis='y',r2=r){
 const o=add(g,new T.CylinderGeometry(r,r2,h,r>=.12&&r<.25?36:18),m,x,y,z);
 if(axis==='x')o.rotation.z=PI/2;if(axis==='z')o.rotation.x=PI/2;return o
}
export function blob(g,m,x,y,z,a,b,c){
 const o=add(g,new T.SphereGeometry(1,14,10),m,x,y,z);o.scale.set(a,b,c);return o
}
export function tube(g,m,pts,r){
 const c=new T.CatmullRomCurve3(pts.map(a=>V(...a)));
 return add(g,new T.TubeGeometry(c,pts.length*3,r,7,false),m,0,0,0)
}
export function group(g,x=0,y=0,z=0){
 const o=new T.Group();g.add(o);o.position.set(x,y,z);return o
}
export function plaque(g,x,y,z,w,h,title,sub='',ang=0,bg,fg){
 const m=new T.MeshBasicMaterial({map:label(title,sub,bg,fg,w/h),color:0xe3dbc8});
 const o=add(g,new T.PlaneGeometry(w,h),m,x,y,z);o.rotation.y=ang;return o
}
export function pail(g,M,x,y,z){
 const p=group(g,x,y,z);
 for(let i=0;i<3;i++){
  rod(p,M.aqua,0,.06+i*.12,0,.119,.12);
  rod(p,M.silver,0,.012+i*.12,0,.121,.014);
  rod(p,M.bone,0,.11+i*.12,0,.123,.011);
 }
 rod(p,M.bone,0,.373,0,.127,.036,'y',.129);
 rod(p,M.gold,0,.395,0,.043,.012);
 tube(p,M.silver,[[-.123,.27,0],[-.133,.46,0],[-.08,.535,0],[.08,.535,0],[.133,.46,0],[.123,.27,0]],.005);
 rod(p,M.black,0,.54,0,.012,.132,'x');
 for(const s of [-1,1]){
  box(p,M.gold,.123*s,.268,0,.017,.061,.052,.005);
  rod(p,M.silver,.138*s,.27,0,.012,.014,'x');
 }
 for(let k=0;k<33;k++){
  const a=rnd()*PI*2;blob(p,M.rust,Math.sin(a)*.119,rnd()*.34+.013,Math.cos(a)*.119,.006*rnd()+.002,.008*rnd(),.006)
 }
 return p
}
export function vial(g,M,x,y,z){
 const o=group(g,x,y,z);
 rod(o,M.glass,0,0,0,.027,.154);blob(o,M.glass,0,-.076,0,.027,.024,.027);
 rod(o,M.black,0,.079,0,.032,.035);rod(o,M.gold,0,.06,0,.032,.009);
 rod(o,M.paper,0,-.008,0,.028,.056);
 for(let j=0;j<6;j++)box(o,M.black,(j-3)*.005,-.005,.027,.002,.029,.004);
 return o
}
export function growth(g,M,x,y,z,size,angle=0){
 const o=group(g,x,y,z);o.rotation.y=angle;
 for(let j=0;j<14;j++){
  const a=PI*2*j/14,L=size*(.53+.56*rnd());
  const pts=[[0,0,0]];
  for(let n=1;n<8;n++){
   const r=n*L/7,az=a+.15*Math.sin(n+j);pts.push([Math.cos(az)*r,Math.sin(az)*r,.045+rnd()*.08])
  }
  tube(o,j%3?M.bark:M.wine,pts,(.012+rnd()*.034)*size);
  for(const s of [-1,1]){
   const p=pts[4];tube(o,M.flesh,[p,[p[0]+.19*Math.cos(a+s),p[1]+.19*Math.sin(a+s),.046],[p[0]+.43*Math.cos(a+s),p[1]+.43*Math.sin(a+s),.019]],.009*size)
  }
 }
 for(let j=0;j<30;j++)blob(o,j%3===0?M.flesh:M.bark,(rnd()-.5)*.53*size,(rnd()-.5)*.7*size,.07,rnd()*.102+.032,rnd()*.182+.066,rnd()*.13+.044);
 return o
}
function texturePaper(){
 return ink(canvas(256,350,(c,w,h)=>{
  c.fillStyle='#c1b59a';c.fillRect(0,0,w,h);
  c.fillStyle='#554d44';c.font='bold 21px Arial';c.fillText('INSTITUTE   04',17,31);c.fillRect(18,42,214,3);
  for(let j=0;j<16;j++){c.fillStyle=j%5?'#887762':'#573b2f';c.fillRect(18,64+14*j,76+rnd()*141,j%5?3:6)}
  c.strokeStyle='#8f4b35';c.lineWidth=5;c.strokeRect(116,273,110,48);c.fillStyle=c.strokeStyle;c.fillText('CLOSED',125,304)
 }))
}
export function buildFloor(scene,M,isB,photo){
 const root=group(scene),staticG=group(root),items=[],walls=[],coll=[],lamps=[],out={root,items,walls,coll,lamps,staticG};
 const b=(m,...args)=>box(staticG,m,...args),r=(m,...args)=>rod(staticG,m,...args),sg=(...args)=>plaque(staticG,...args);
 const item=(id,x,y,z,range,skip)=>items.push({id,p:V(x,y,z),range,skip});
 const halo=pool(),warm=unlit(0xffba6b,2.3),cool=unlit(0xb1eef1,1.8),ruby=unlit(0xff3815,2.4);
 const ao=new T.MeshBasicMaterial({color:0x080c0b,map:halo,transparent:true,opacity:.86,depthWrite:false});
 function shade(x,z,w,d,y=.012){
  const o=add(staticG,new T.PlaneGeometry(w,d),ao,x,y,z);o.rotation.x=-PI/2
 }
 function glow(x,y,z,col,sz,opacity){
  const sm=new T.SpriteMaterial({map:halo,color:col,opacity,blending:T.AdditiveBlending,transparent:true,depthWrite:false});
  const sp=new T.Sprite(sm);sp.position.set(x,y,z);sp.scale.setScalar(sz);root.add(sp);return sp
 }
 function lamp(x,y,z,col,power,range){
  const l=new T.PointLight(col,power,range,1.7);l.position.set(x,y,z);root.add(l);l.userData.base=power;lamps.push(l);return l
 }
 function lightbox(x,z,live=true){
  b(M.iron,x,3.36,z,1.82,.11,.43);b(M.silver,x,3.302,z,1.74,.044,.38);
  for(const dz of [-.09,.09])r(live?cool:M.steel,x,3.252,z+dz,.03,1.65,'x');
  for(const dx of [-.76,.76])r(M.black,x+dx,3.488,z,.009,.25);
  if(live){glow(x,3.1,z,0x8ae9ed,2.5,.125);return lamp(x,3.04,z,0xb9e1de,14,7.9)}
 }
 const loosePaper=new T.MeshStandardMaterial({map:texturePaper(),side:T.DoubleSide});
 function papers(x,y,z,k=4){
  for(let i=0;i<k;i++){
   const o=add(staticG,new T.PlaneGeometry(.262,.33),loosePaper,x+.13*rnd(),y+i*.002,z+.1*rnd());o.rotation.order='YXZ';o.rotation.set(-PI/2,rnd()*.96-.48,0);o.castShadow=false
  }
 }
 function seat(x,z,w,along){
  const o=group(staticG,x,0,z);if(along)o.rotation.y=PI/2;
  for(let a of [-1,1])for(const dz of [-.23,.23])rod(o,M.iron,(w/2-.15)*a,.22,dz,.024,.42);
  for(let i=0;i<4;i++)box(o,M.wood,0,.431,-.222+i*.148,w,.071,.136,.008);
  for(let a of [-1,1])rod(o,M.metal||M.iron,(w/2-.15)*a,.66,-.253,.025,.76);
  for(let i=0;i<3;i++)box(o,M.wood,0,.68+.13*i,-.26,w,.12,.058,.009)
 }
 function filing(x,z,w,d,ax=false){
  const o=group(staticG,x,0,z);if(ax)o.rotation.y=PI/2;
  const span=ax?d:w,deep=ax?w:d,n=Math.round(span/.54);
  box(o,M.steel,0,1.033,0,span,2.06,deep);
  for(let j=0;j<n;j++){
   const px=-span/2+span*(j+.5)/n;
   box(o,j%2?M.green:M.paint,px,1.057,deep/2,span/n-.024,1.936,.037);
   for(let y of [.23,1.79])for(let h=0;h<4;h++)box(o,M.iron,px,y+h*.034,deep/2+.025,.26,.019,.014);
   box(o,M.silver,px,1.53,deep/2+.027,.192,.097,.01);
   box(o,M.paper,px,1.53,deep/2+.036,.147,.059,.01);
   box(o,M.iron,px-.14,.963,deep/2+.035,.043,.227,.043,.01);
   rod(o,M.gold,px-.14,1.113,deep/2+.035,.022,.022,'z');
  }
 }
 function desk(x,z,w,d,rec=false){
  b(rec?M.paint:M.wood,x,.474,z,w,.938,d);
  b(M.black,x,.062,z,w+.018,.117,d+.018);
  b(M.steel,x,.934,z,w+.088,.047,d+.079);
  b(rec?M.wood:M.wall,x,.98,z,w+.1,.056,d+.09,.014);
  if(rec)for(let i=-w*.49;i<w*.495;i+=.062)b(M.wood,x+i,.479,z+d*.5,.032,.82,.025);
  else for(const side of [-1,1]){
    for(let j=0;j<3;j++){
     b(M.steel,x+side*w*.258,.235+.266*j,z+d*.5,w*.467,.251,.03);
     b(M.silver,x+side*w*.258,.264+.266*j,z+d*.5+.029,.196,.028,.036)
    }
  }
 }
 function husk(x,y,z,k,ang,m){
   const a=group(staticG,x,y,z);a.scale.setScalar(k);a.rotation.set(.05,ang,rnd()*.429-.213);
   blob(a,M.bark,0,.116,0,.182,.47,.147);
   for(let j=0;j<8;j++){
    const h=j/7;blob(a,m,0,.12-.59*h,.042,.2-.114*h,.115,.152-.055*h)
   }
   blob(a,m,0,.321,.052,.245,.195,.192);
   for(let e of [-1,1]){
     blob(a,M.iron,e*.147,.36,.191,.07,.08,.06);
     blob(a,m,e*.185,-.26,-.035,.106,.47,.097).rotation.z=.183*e;
     for(let j=0;j<3;j++){
      const v=.269-j*.1;
      tube(a,m,[[e*.091,v,.135],[e*(.331+j*.023),v+.145,.064],[e*.334,v-.068,.175],[e*.195,v-.254,.21]],.021)
     }
     tube(a,M.bark,[[e*.037,.47,.192],[e*.042,.231,.239],[e*.039,.04,.167],[e*.02,-.38,.162]],.011)
   }
 }
 const area=isB?lower:upper;
 b(isB?M.floor:M.floor,0,-.131,isB?0:5.4,isB?16.3:20,.26,isB?21:9.34);
 b(M.wall,0,3.73,isB?0:5.4,isB?16.3:20,.24,isB?21:9.34);
 for(const [x,z,w,d,type] of area){
   let col=rect(x,z,w,d);col.type=type;coll.push(col);
   const along=d>w;
   if(type!=='rail')shade(x,z,w+1.47,d+1.43);
   if(['wall','window','brick','island','iron','elevator'].includes(type)){
    walls.push(col);
    if(type==='window'){courtyard(out,M);continue}
    if(type==='iron'||type==='elevator'){out.mainBarrier=col;continue}
    if(type==='island'&&x>0){
     // Warm translucent shedding bay. A solid dark centre still blocks sight.
     b(M.black,x,1.824,z,2.19,3.64,4.667);
     for(let y of [.26,3.38]){
      b(M.iron,x,y,z,w,.52,d);b(M.rust,x,y+.135,z,w+.03,.043,d+.032)
     }
     const fogged=ink(canvas(512,512,(c,w,h)=>{
       const tint=c.createLinearGradient(0,0,0,h);
       for(const [k,v] of [[0,'#dda976ce'],[.25,'#d6805047'],[.47,'#ffc99720'],[.9,'#cf814997'],[1,'#3f200ace']])tint.addColorStop(k,v);
       c.fillStyle=tint;c.fillRect(0,0,w,h);
       for(let i=0;i<3000;i++){
         c.fillStyle=i%5?'#fcdfae4d':'#5f2910ad';const u=rnd()*w,v=rnd()*h;
         c.fillRect(u,v,.9+rnd()*1.8,i%8?rnd()*3:rnd()**4*134);
       }
     }));
     const resin=new T.MeshBasicMaterial({map:fogged,transparent:true,opacity:.71,depthWrite:false});
     const casing=M.coat.clone();casing.color.setHex(0xffd2a7);casing.roughness=.25;
     const seam=unlit(0xe27a32,1.32);
     for(let side of [-1,1]){
      for(let k=-1;k<=1;k++){
       const px=x+1.147*k,pz=z+side*2.832;
       r(M.iron,px,3.039,pz,.509,.203);r(seam,px,2.932,pz,.434,.043);
       tube(staticG,M.silver,[[px,3.21,pz],[px-.18,2.648,pz],[px+.125,2.31,pz]],.039);
       husk(px,1.827+.366*Math.sin(k*2),pz,(k===0?1.22:k<0?.63:.86)+.083*rnd(),side<0?PI:0,casing);
      }
      b(resin,x,1.82,z+d*side*.5,w,2.59,.02);
      b(resin,x+w*side*.5,1.82,z,.022,2.6,d);
      b(seam,x+w*side*.5,.546,z,.025,.031,d);
      for(let j=0;j<5;j++){
       const zz=z-3.33+j*1.665;
       b(M.steel,x+side*w/2,1.819,zz,.111,2.69,.137);
       if(j<4){
        const X=x+side*1.521,Z=zz+.803;
        r(M.iron,X,2.849,Z,.186,.366);
        for(let a of [-.14,0,.14])tube(staticG,M.black,[[X,3.021,Z+a],[X+.065,2.36,Z+a],[X-.138,2.06,Z]],.029);
        husk(X,1.634+Math.sin(j*1.61)*.21,Z,.844,side*PI/2,casing);
       }
      }
      r(M.silver,x+w*side*.5,1.029,z,.036,d,'z');
     }
     for(let offset of [2.971,-2.91])lamp(x+.274,2.19,z+offset,0xff8731,4.762,4.84);
     lamp(5.143,2.241,-.379,0xee7945,4.61,5.2);
     for(let j=0;j<81;j++){
      let a=rnd()*PI;
      let f=b(j%3?M.glass:M.silver,6.48+(rnd()-.5)*1.54,.024,1.253+rnd()*.985,.015+rnd()*.082,.021,.029+rnd()*.124);f.rotation.y=a
     }
     continue
    }
    const length=Math.max(w,d),thick=Math.min(w,d);
    const strip=(m,y,h,pad=0)=>b(m,x,y,z,w+(along?pad:0),h,d+(along?0:pad));
    strip(isB?M.tile:M.plaster,2.53,2.24);
    strip(isB?M.paint:M.green,.733,1.467);
    strip(M.iron,.093,.186,.071);strip(M.iron,1.45,.058,.047);strip(M.bone,1.515,.03,.032);
    strip(M.steel,3.52,.154,.072);
    if(type==='brick'){b(M.brick,x,3.26,z+.088,w,6.52,d);b(M.wall,x,.32,z+.17,w,.64,d+.05)}
    if(type==='island'){
     for(let k=0;k<10;k++){
       const zz=z-3.009+.665*k, tilt=k===3?.085:0;
       b(M.paint,-5.661,1.292,zz,.073,2.534,.621).rotation.y=tilt;
       for(let u=0;u<5;u++)b(M.black,-5.719,2.077+.047*u,zz,.026,.023,.31);
       b(M.iron,-5.732,1.16,zz-.203,.047,.248,.046);
       sg(-5.73,1.685,zz,.244,.113,'W '+(12+k),'',-PI/2,'#c5c6bd','#233234')
     }
     for(const side of [-1,1]){
      b(M.iron,x,2.215,z+side*d*.5,w-.36,1.26,.074);
      for(let i=-1;i<=1;i++){
       b(M.glass,x+i*1.075,2.219,z+side*(d*.5+.045),1.036,1.14,.03);
       for(let h=0;h<13;h++)b(M.steel,x+i*1.075,1.74+h*.073,z+side*(d*.5+.068),1.033,.026,.048);
      }
      for(let j=0;j<3;j++)b(M.iron,x+side*w/2,1.79,z-2.68+j*2.65,.144,3.56,.124);
      rod(staticG,M.silver,x+side*w/2,1.1,z,.034,d,'z');
     }
    }
    if(length>1.9){
     const side=along?x>0?-1:1:z<5?1:-1;
     for(let j=0;j<Math.round(length/1.3);j++){
      const off=(rnd()-.5)*length;shade(x+(along?side*(thick*.5):off),z+(along?off:side*(thick*.5)),along?1:2.1,along?2.1:1)
     }
    }
   }else if(type==='screen'){
    walls.push(col);
    const glass=new T.MeshStandardMaterial({transparent:true,opacity:.213,color:0x718784,depthWrite:false,roughness:.35,metalness:.19});
    b(M.paint,x,.47,z,w,.94,d);
    b(M.iron,x,3.115,z,w,.98,d);
    b(glass,x,1.84,z,w,1.812,.015).castShadow=false;
    for(const y of [.918,2.65])b(M.steel,x,y,z,w,.113,.221);
    for(let j=-4;j<=4;j++)b(M.iron,.39*j,1.78,z,.032,1.766,.076);
    b(M.iron,0,1.16,z,w,.066,.099);
    sg(0,.48,z+.111,2.82,.524,'←   BYPASS   →','COLD STORE    /    B3',0,'#6d3721','#f8d7a4');
    sg(0,.48,z-.111,2.82,.524,'←   BYPASS   →','SERVICE LIFT',PI,'#16473c');
    b(M.black,0,2.44,z+.069,1.72,.242,.068);
    sg(0,2.44,z+.109,1.68,.215,'SEALED  ·  USE SIDE AISLES','',0,'#672b19');
    for(const dx of [-1.61,1.61])b(ruby,dx,1.97,z+.059,.031,.261,.033);

    for(const x of [-6.7,6.7]){
     sg(x*.927,2.807,3.776,1.91,.453,x<0?'LOCKERS':'SHEDDING BAY',x<0?'WEST   /   QUIET':'EAST   /   BROKEN GLASS',0,x<0?'#183738':'#713120');
     for(const d of [-.69,.69])r(M.black,x*.927+d,3.251,3.776,.011,.554);

    }
   }else if(type==='locker')filing(x,z,w,d,along);
   else if(type==='seat')seat(x,z,Math.max(w,d),along);
   else if(type==='box'){
    b(M.wood,x,.503,z,w,1.007,d);b(M.steel,x,.976,z,w+.034,.05,d+.042);
    for(const s of [-1,1])b(M.black,x+w*.334*s,.52,z,.043,1.046,d+.024);
   }else if(['desk','counter','reception'].includes(type))desk(x,z,w,d,type==='reception')
 }
 // Exposed heating mains, valves, cable drops and service tags.
 for(const x of (isB?[-1.294,1.278]:[-2.81,3.7,-8.21])){
   const z=isB?0:5.5,span=isB?19.8:8.8;
   for(let j=0;j<3;j++){
    const xx=x+j*.23;r(j===1?M.rust:M.steel,xx,3.315,z,j===0?.09:.06,span,'z');
    for(let dz=-span*.45;dz<span*.5;dz+=3.25)r(M.iron,xx,3.315,z+dz,j===0?.113:.08,.108,'z')
   }
   for(let dz=-span*.44;dz<span*.5;dz+=3.25){b(M.black,x+.21,3.181,z+dz,.93,.04,.061);r(M.iron,x-.18,3.4,z+dz,.02,.471)}
 }
 for(let i=0;i<(isB?42:24);i++){
  let x=(rnd()-.5)*(isB?14:8),z=isB?rnd()*18-9:rnd()*7+2;
  if(i%4===0)papers(x,.021,z,1);
  else b(i%2?M.steel:M.wood,x,.021,z,.029+rnd()*.073,.012,.04+rnd()*.11).rotation.y=rnd()*3
 }
 function entrance(){
   b(M.snow,0,-.112,13.08,20,.222,6.2);
   for(let x of [-1.13,1.13]){
    b(M.black,x,1.48,10.08,.16,2.96,.45);
    b(M.steel,x,1.45,10.22,.065,2.9,.21);
   }
   b(M.iron,0,2.9,10.012,2.41,.18,.49);
   b(M.brick,0,4.9,10.03,2.076,3.86,.3);

   const door=out.door=group(root,-1.02,0,10);
   box(door,M.paint,1.02,1.411,0,2.04,2.82,.126,.017);
   for(let s of [-1,1]){
    for(let dx of [.515,1.525])for(let y of [.6,1.941]){
     box(door,M.iron,dx,y,.066*s,.827,y<1?1:1.494,.022);
     box(door,M.green,dx,y,.077*s,.76,y<1?.926:1.42,.021);
     box(door,M.paint,dx,y,.093*s,.68,y<1?.851:1.34,.012)
    }
    box(door,M.black,1.84,1.14,.121*s,.111,.383,.047,.01);
    const latch=group(door,1.84,1.204,.145*s);
    rod(latch,M.gold,0,0,.043*s,.035,.107,'z');rod(latch,M.gold,-.093,0,.095*s,.022,.213,'x');
    if(s===1)out.front=latch;else out.inside=latch;
    rod(door,M.gold,1.843,1.04,.15*s,.027,.03,'z');
    for(let y of [.21,1.48,2.64])rod(door,M.silver,.025,y,.08*s,.028,.172)
   }
   const pivot=out.ring=group(door,1.185,1.615,.183);
   box(door,M.iron,1.185,1.523,.112,.235,.335,.046,.032);
   rod(door,M.gold,1.185,1.615,.151,.054,.075,'z');
   rod(door,M.gold,1.185,1.431,.145,.051,.064,'z');
   add(pivot,new T.TorusGeometry(.09,.013,10,39),M.gold,0,-.09,0);
   rod(pivot,M.gold,0,0,0,.022,.089,'x');
   mergeGroupMeshes(door,new Set([out.front,out.inside,pivot]));
   out.entry=rect(0,10,2.04,.172);coll.push(out.entry);walls.push(out.entry);
   sg(0,3.173,10.193,2.523,.438,'INSTITUTE    No. 4','RESEARCH ANNEX     /     STAFF ENTRANCE',0,'#203c35','#efd8a1');
   sg(1.54,1.74,10.244,.46,.57,'04','RESTRICTED',0,'#2c3733','#e0d0a7');
   plaque(door,1.553,2.228,.119,.239,.288,'4','',0,'#243b32','#dbb16b');
   for(const x of [-2.96,2.96,-5.91,5.91]){
     b(M.black,x,2.01,10.24,2.2,2.14,.11);
     for(const a of [-.486,.486])for(const h of [1.56,2.492])b(M.glass,x+a,h,10.313,.926,.909,.056);
     for(let j=-4;j<=4;j++)r(M.iron,x+j*.235,2,10.44,.016,2.08);
     b(M.iron,x,1.38,10.451,2.08,.049,.05);b(M.iron,x,2.63,10.451,2.08,.049,.05);
     b(M.wall,x,.916,10.36,2.37,.14,.42);b(M.snow,x,1.018,10.38,2.36,.086,.39)
   }
   for(let x of [-1.65,1.65]){
    b(M.steel,x,2.593,10.365,.25,.5,.14);
    b(warm,x,2.583,10.45,.17,.36,.091);for(let h=0;h<5;h++)b(M.iron,x,2.41+h*.088,10.51,.241,.016,.054);
    glow(x,2.53,10.59,0xffbd72,.97,.49);
    lamp(x,2.612,10.91,0xffb764,7.2,4.49)
   }
   for(let x of [-4.71,4.7])r(M.steel,x,2.93,10.389,.103,6);
   for(let i=0;i<3;i++)b(M.wall,0,-.032,10.595+i*.518,3.64+i*.448,.12-i*.023,.508);
   for(let i=0;i<13;i++){
    const a=add(staticG,new T.PlaneGeometry(.135,.287),ao,(i%2?-.14:.14)+Math.sin(i*.13)*.45,.05,10.31+i*.395);
    a.rotation.order='YXZ';a.rotation.set(-PI/2,i%2?-.2:.2,0)
   }
   for(let x of [-5.31,5.31]){
    b(M.iron,x,.86,12.9,.082,.075,5.9);
    for(let j=0;j<29;j++)r(M.black,x,.645,10.34+j*.197,.026,1.296)
   }
   b(M.black,0,1.37,15.64,14,2.74,.23);for(let i=0;i<62;i++)r(M.iron,-6+i*.2,1.45,15.47,.026,2.98)
   item('entry',.56,1.24,10,1.68,out.entry);
 }

 function files(x,y,z,n){
   for(let i=0;i<n;i++){
    const h=.19+rnd()*.107;
    b([M.green,M.mustard,M.paint,M.wood,M.bone][i%5],x+i*.062,y+h/2,z,.059,h,.221);
    b(M.paper,x+i*.062,y+.093,z+.112,.04,.103,.004)
   }
 }
 function worklight(x,y,z){
  r(M.iron,x,y+.019,z,.15,.042);
  tube(staticG,M.iron,[[x,y+.026,z],[x-.045,y+.42,z-.043],[x+.17,y+.567,z]],.013);
  r(M.paint,x+.18,y+.514,z,.077,.112,'y',.17);r(warm,x+.18,y+.45,z,.149,.012);
  glow(x+.18,y+.43,z,0xffb960,.58,.25);
  lamp(x+.19,y+.36,z+.025,0xffb45e,1.28,2.56)
 }
 function signboard(x,y,z){
  b(M.wood,x,y,z,2.35,1.46,.102);
  for(let j=0;j<15;j++){
    const xx=x+(j%5-2)*.43+rnd()*.062,yy=y+(Math.floor(j/5)-1)*.433+rnd()*.04;
    const paper=add(staticG,new T.PlaneGeometry(.316,.391),loosePaper,xx,yy,z+.059+j*.0004);paper.rotation.z=(rnd()-.5)*.26;
    r(j%3?M.red:M.gold,xx,yy+.15,z+.086,.012,.026,'z')
  }
 }
 function serviceDoor(x,z,angle,title,sub){
  const o=group(staticG,x,0,z);o.rotation.y=angle;
  box(o,M.iron,0,1.344,0,1.68,2.69,.154);
  for(let s of [-1,1]){
   box(o,M.paint,.37*s,1.28,.077,.721,2.54,.066);
   box(o,M.black,.37*s,1.914,.117,.379,.644,.039);
   box(o,M.glass,.37*s,1.914,.146,.342,.601,.029);
   box(o,M.silver,.361*s,1.081,.15,.636,.056,.05);
   if(s<0){
    const handle=group(root,x,1.081,z);handle.rotation.y=angle;
    const bar=group(handle,-.233,0,.208);rod(bar,M.gold,0,0,0,.036,.097,'z');
    rod(bar,M.gold,.079,0,.061,.025,.192,'x');
    items.push({id:'bolt',handle:bar,ward:isB,p:bar.localToWorld(V(.093,0,.061)),range:1.56});
   }
   for(let h=0;h<6;h++)box(o,M.black,.37*s,.299+h*.057,.116,.426,.032,.017)
  }
  plaque(o,0,2.947,.083,1.673,.33,title,sub,0,'#513125')
 }
 if(!isB){
  entrance();
  for(let x of [-1.137,1.137])b(M.steel,x,1.435,1.08,.251,2.871,.391);
  b(M.iron,0,3.154,1.018,2.19,.991,.17);
  out.shutters=[];
  for(const side of [-1,1]){
   const sh=group(root,side*.5,0,.967);
   box(sh,M.steel,0,1.32,0,.994,2.64,.131);
   box(sh,M.black,0,1.7,.071,.38,.726,.026);
   for(let i=-2;i<=2;i++)box(sh,M.iron,i*.062,1.7,.096,.017,.731,.023);
   box(sh,M.iron,0,.856,.072,.93,.156,.021);
   out.shutters.push(sh)
  }
  sg(0,2.95,1.113,1.84,.383,'SERVICE LIFT','B1    /    LISTENING GALLERY');
  b(M.black,1.262,1.28,1.307,.25,.554,.065);
  r(M.gold,1.258,1.302,1.37,.071,.079,'z');
  out.access=unlit(0xc7371e);r(out.access,1.261,1.461,1.352,.033,.024,'z');
  item('lift',1.258,1.302,1.407,2.13,out.mainBarrier);
  b(M.black,1.258,1.302,1.41,.012,.075,.008);
  const insert=out.insert=group(root);
  box(insert,M.gold,0,0,.012,.032,.024,.144);
  box(insert,M.red,0,0,.108,.104,.054,.089,.012);insert.visible=false;
  b(M.iron,-3.993,3.027,4.99,.26,1.076,2.131);
  sg(-3.833,2.794,5.006,1.73,.349,'STAFF OFFICE','KEY CONTROL     /     04',PI/2);
  sg(-2.45,1.994,1.032,2.44,.544,'←   STAFF OFFICE','LIFT KEY   /   DUTY DESK',0,'#244638');
  sg(2.962,1.993,1.035,2.093,.535,'NO ADMITTANCE','CLEARANCE REQUIRED',0,'#5b281e');
  lightbox(-1.19,5.1);lightbox(.49,8.44,false);lightbox(-6.42,5.244,false);
  lamp(2.744,2.81,7.09,0x8abccd,6.71,5.86);
  lamp(-7.34,2.586,6.09,0xffc885,5.3,6.8);
  lamp(.32,2.77,1.919,0xffac72,4.9,4.8);
  signboard(-7.41,2.17,1.071);
  sg(2.597,.632,6.346,1.37,.288,'RECEPTION','REGISTRY   /   4',0,'#3e3228');
  worklight(1.94,1.01,5.619);worklight(-8.58,1.01,1.81);
  pail(staticG,M,3.02,1.014,5.778);
  papers(3.67,1.015,5.741,6);
  files(3.58,1.01,5.471,12);files(-7.14,1.01,1.581,13);
  for(let j=0;j<4;j++)files(-7.71,1.01,7.72+j*.181,11);
  for(let j=0;j<7;j++){
    b(M.wood,-6.176,1.042+j*.037,7.739,.466,.036,.3).rotation.y=rnd()*.211;
  }
  const frame=out.portrait=group(root,2.47,1.186,5.961);frame.rotation.x=-.386;
  box(frame,M.wood,0,0,0,.506,.354,.032,.012);
  box(frame,M.paper,0,0,.019,.465,.315,.009);
  add(frame,new T.PlaneGeometry(.43,.286),new T.MeshBasicMaterial({map:photo,color:0xe0ccac}),0,0,.026);
  item('photo',2.486,1.206,6.032,1.915);
  papers(-7.624,1.011,1.928,4);
  const key=out.key=group(root,-7.4,1.043,2.10);
  box(key,M.red,0,0,0,.139,.018,.209,.007);key.rotation.y=-.18;
  plaque(key,0,.011,0,.119,.166,'B3','LIFT',0,'#8a2818','#fbeacc').rotateX(-PI/2);
  add(key,new T.TorusGeometry(.036,.006,8,18),M.gold,.082,0,.064).rotation.x=-PI/2;
  box(key,M.gold,.14,.003,.093,.105,.014,.019);
  for(let i=0;i<3;i++)box(key,M.gold,.151+i*.018,.003,.112,.012,.017,.03);
  item('key',-7.4,1.098,2.14,1.95);
  pail(staticG,M,-8,1.01,1.59);
  // Two soft pads keep cups from ringing through the old vent.
  for(const [x,h,rad,m] of [[-6.974,.118,.051,M.bone],[-6.826,.083,.046,M.aqua]]){
    r(M.wood,x,1.017,2.018,rad+.014,.012);r(m,x,1.024+h/2,2.018,rad,h);
    r(M.black,x,1.025+h,2.018,rad*.9,.002);
    add(staticG,new T.TorusGeometry(.027,.007,7,20),m,x+.049,1.019+h*.51,2.018)
  }
  // A hook low enough for the boy. Several turns of cotton muffle the wire.
  tube(staticG,M.gold,[[1.268,1.007,9.807],[1.268,.92,9.787],[1.268,.912,9.707],[1.268,.966,9.684]],.016);
  for(let i=0;i<9;i++)r(i===2?M.aqua:M.bone,1.268,.913,9.712+i*.007,.019,.008,'z');

  r(M.silver,-7.744,1.036,1.754,.009,.194,'z');
  blob(staticG,M.silver,-7.744,1.036,1.641,.026,.009,.044);
  for(let i=0;i<2;i++){
    const x=-8.11+.059*i;r(i?M.wine:M.iron,x,1.03,2.016,.009,.152,'z');
    for(let j=0;j<4;j++)r(M.paper,x,1.031,2.084-j*.006,.01,.002,'z')
  }
  // Tangled landline, perforated handset and glasses beside the brass tag.
  b(M.black,-6.52,1.076,1.932,.34,.143,.263,.027);
  b(M.iron,-6.52,1.171,1.795,.39,.065,.086,.025);
  for(let i=0;i<4;i++)for(let j=0;j<3;j++)b(M.bone,-6.591+.049*j,1.154,1.89+.041*i,.037,.015,.029);
  tube(staticG,M.black,[[-6.71,1.17,1.824],[-6.867,1.07,2.18],[-6.855,.651,2.375],[-6.42,.8,2.345],[-6.33,1.08,2.067]],.01);
  for(let x of [-7.78,-7.683])add(staticG,new T.TorusGeometry(.047,.004,7,28),M.iron,x,1.031,2.068).rotation.x=-PI/2;
  r(M.iron,-7.661,1.034,2.014,.005,.134,'z');
  sg(-7.154,1.319,1.158,1.035,.214,'DR O. BISHOP','');
  for(let h of [1.761,2.117,2.481])b(M.wood,-7.55,h,1.211,2.758,.047,.344);
  for(let j=-2;j<=2;j++)b(M.wood,-7.55+j*.68,2.121,1.211,.04,.743,.344);
  for(let j=0;j<6;j++)files(-8.789+j%4*.676,1.791+Math.floor(j/4)*.357,1.204,Math.round(3+rnd()*4));
  sg(-6.564,2.301,1.174,.525,.153,'BISHOP','',0,'#d9cbb1','#423318');
  serviceDoor(-5.42,9.714,PI,'ARCHIVE','CLOSED');
  for(let i=0;i<16;i++)b(M.steel,-4.20,2.451,3.987+i*.123,.33,.033,.061);
  for(let x of [-2.645,2.336]){
    b(M.steel,x,1.986,9.807,2.11,1.51,.078);
    b(M.iron,x,1.985,9.748,2.008,1.39,.052);
    for(let j=-4;j<=4;j++)b(M.black,x+.193*j,1.976,9.672,.029,1.328,.054);
    b(M.bone,x,1.205,9.748,2.31,.1,.282);
  }
  sg(0,2.938,9.783,1.52,.281,'WAY OUT','',PI,'#164d3b');
  const flakes=new Float32Array(3*920);
  for(let k=0;k<flakes.length;k+=3){flakes[k]=rnd()*14-7;flakes[k+1]=rnd()*6;flakes[k+2]=10.59+rnd()*5.1}
  const snowGeo=new T.BufferGeometry();snowGeo.setAttribute('position',new T.BufferAttribute(flakes,3));
  out.snow=new T.Points(snowGeo,new T.PointsMaterial({size:.027,map:halo,transparent:true,depthWrite:false,color:0xfff2db,opacity:.88}));root.add(out.snow);
 }else{
  const back=group(staticG,0,0,10.086);back.rotation.y=PI;
  box(back,M.steel,0,1.348,0,2.392,2.7,.14);
  for(let i=-8;i<=8;i++)box(back,M.iron,i*.13,1.297,.105,.033,2.61,.038);
  plaque(back,0,2.88,0,1.671,.326,'LIFT   /   B3');
  out.fault=lightbox(-.08,5.167);
  lightbox(.13,.724,false);
  lightbox(-6.791,-1.786);lightbox(6.813,1.577,false);
  lamp(6.618,2.26,-2.312,0xd67849,4.08,6.824);
  lamp(2.083,2.635,-6.66,0xb8cdca,8.5,6.349);
  lamp(-2.91,1.958,-6.128,0xa9482e,4.36,5.62);
  lamp(0,2.788,-9.38,0xffaf70,4.71,4.11);
  lamp(0,2.42,9.3,0xd98148,4.1,4.43);

  for(let zz of [-6,3.21]){
   for(const s of [-1,1])r(M.steel,.92*s,3.344,zz,.013,.582);
   b(M.iron,0,3.004,zz,2.171,.462,.101);
   sg(0,3.004,zz+.058,2.024,.372,zz>0?'↑    B3    /    COLD STORE':'SAMPLE ARCHIVE    04','');
   sg(0,3.004,zz-.057,2.024,.372,'LIFT     ↑','',PI);
  }
  for(const x of [-4,4]){

   for(let z of [-1.6,.7]){
    for(let h=0;h<4;h++)r(M.steel,Math.sign(x)*7.789,1.16+h*.186,z,.043,2.2,'z');
   }
  }
  serviceDoor(-7.765,4.503,PI/2,'WARD   03','SEALED');
  for(let i=-10;i<=10;i++)b(M.steel,7.76,1.54+i*.126,-5.241,.096,.117,2.167);
  tube(staticG,M.silver,[[7.641,3.271,-4.22],[7.63,.627,-4.22],[7.622,.536,-4.116],[7.64,3.281,-4.116]],.019);
  b(warm,7.643,2.984,-5.196,.14,.194,1.003);
  papers(-3.016,1.011,6.634,6);files(-3.461,1.011,6.383,7);
  const phone=out.phone=group(root,-2.167,1.04,6.75);
  box(phone,M.black,0,0,0,.114,.034,.212,.016);
  box(phone,unlit(0xe59944),0,.019,0,.092,.006,.078);
  for(let k=0;k<3;k++)for(let j=0;j<3;j++)box(phone,M.steel,-.031+.031*k,.022,.048+j*.019,.023,.006,.013);
  out.dropped=phone.clone();root.add(out.dropped);out.dropped.visible=false;
  const notice=group(staticG,-3.216,1.243,6.629);
  box(notice,M.wood,0,0,0,.329,.459,.024);
  plaque(notice,0,.001,.021,.309,.423,'03','LIGHTS OUT',0,'#ebddba','#48302a');
  rod(notice,M.silver,0,.189,.026,.011,.123,'x');
  item('moth',-3.217,1.25,6.68,1.744);
  item('phone',-2.184,1.121,6.78,1.99);
  worklight(-2.946,1.01,6.693);
  for(let i=0;i<14;i++){
    const x=-6.56+rnd()*1.71;const z=-8.94+rnd()*.51;
    r(i%2?M.aqua:M.paint,x,1.141,z,.057,.265);
    r(M.iron,x,1.29,z,.048,.036)
  }
  sg(0,2.926,-9.81,2.25,.467,'B3   /   COLD STORE','NO ENTRY',0,'#5c2118');
  b(M.iron,0,3.25,-10,2.329,1,.239);
  b(M.black,0,1.315,-10.421,2.507,2.829,.162);
  for(let s of [-1,1]){
   b(M.steel,s*1.177,1.397,-9.887,.156,2.795,.36);
   b(ruby,s*1.175,2.292,-9.67,.047,.28,.058);
   glow(s*1.145,2.293,-9.561,0xff5b32,.7,.42);
  }
  out.gate=group(root,0,0,-9.93);
  for(let j=-9;j<=9;j++)box(out.gate,M.iron,.119*j,1.308,0,.041,2.616,.126);
  for(let h of [.175,1.039,2.433])box(out.gate,M.steel,0,h,.027,2.184,.11,.117);
  mergeGroupMeshes(out.gate);
  out.vines=[];for(let pos of [[-2,1.076,-9.785,1.2,0],[1.97,1.77,-9.857,1.81,0],[5.68,1.08,-2.89,.84,PI/2],[-1.829,1.65,-.97,1.07,PI/2],[-3.36,1.32,3.136,1.021,0],[-7.81,1.445,-4.98,1.27,PI/2]]){
   const vine=growth(root,M,...pos);mergeGroupMeshes(vine);out.vines.push(vine);
  }
  const heir=group(staticG,.98,0,-8.69);
  shade(.98,-8.62,2.3,2.12,.017);
  shade(.46,-8.158,1.22,.65,.023);
  const slate=M.coat.clone();slate.color.setHex(0x66554a);
  const cuff=M.flesh.clone();cuff.color.setHex(0x9da8aa);
  const coldSkin=new T.MeshStandardMaterial({color:0x716d65,roughness:.86});
  const nails=new T.MeshStandardMaterial({color:0x444350,roughness:.44});

  // A grown adult, curled against the locked gate.
  blob(heir,slate,-.032,.245,.049,.332,.218,.443);
  for(let j=0;j<7;j++){
   const z=-.25+j*.086;
   blob(heir,slate,-.021,.318,z,.291+.059*Math.sin(j*.36),.177,.086).rotation.y=-.055;
  }
  tube(heir,M.black,[[-.214,.39,.317],[-.229,.472,.103],[-.24,.454,-.122],[-.21,.34,-.287]],.037);
  tube(heir,M.black,[[.14,.365,.32],[.158,.475,.117],[.202,.46,-.141],[.179,.345,-.282]],.035);
  blob(heir,M.green,-.04,.506,.028,.208,.086,.283);
  tube(heir,M.iron,[[-.231,.541,.215],[-.212,.551,.101],[-.207,.558,-.081],[-.176,.519,-.187]],.016);
  for(let j=0;j<3;j++)box(heir,M.wood,-.023,.591,.104-j*.069,.39,.012,.032);
  const hood=group(heir,-.096,.255,.425);
  blob(hood,slate,.04,-.006,0,.244,.235,.23);
  for(let j=0;j<23;j++){
   const a=j*PI*2/23;
   blob(hood,M.fabric,Math.cos(a)*.18+.04,Math.sin(a)*.173,.126,.049,.051,.045)
  }
  blob(hood,M.black,.04,-.036,.149,.165,.155,.13);
  for(let j=0;j<20;j++){
    const a=j*PI*2/20;
    tube(hood,M.iron,[[.036,.065,.253],[Math.cos(a)*.078+.035,Math.sin(a)*.079-.025,.262],[Math.cos(a)*.148+.042,Math.sin(a)*.144-.031,.209]],.008)
  }
  blob(heir,M.iron,.02,.214,-.32,.25,.186,.266);
  for(let j of [-1,1]){
   tube(heir,M.iron,[[j*.102,.216,-.32],[j*.138+.2,.207,-.694],[j*.142+.544,.15,-.82]],.097);
   blob(heir,M.black,j*.145+.57,.137,-.825,.094,.104,.169);
  }
  tube(heir,slate,[[.212,.274,.203],[.383,.128,.199],[.34,.13,.508]],.094);
  tube(heir,slate,[[-.205,.275,.207],[-.428,.15,.287],[-.637,.112,.463]],.091);
  for(let i=0;i<5;i++){
   const m=blob(heir,i===4?M.iron:slate,-.592-.026*i,.112,.423+.02*i,.091,.094,.039);
   m.rotation.y=-.86;
  }
  blob(heir,coldSkin,-.769,.091,.52,.101,.038,.064);
  for(let j=-1;j<=2;j++){
   const z=.5+j*.027,tx=-.928+Math.abs(j-.6)*.019;
   tube(heir,coldSkin,[[-.793,.089,z],[tx+.036,.082,z+.016],[tx,.063,z+.009]],.014);
   blob(heir,nails,tx,.066,z+.008,.011,.009,.009)
  }
  tube(heir,coldSkin,[[-.729,.09,.559],[-.803,.083,.61],[-.863,.087,.614]],.019);
  out.sample=vial(root,M,.05,.107,-8.133);out.sample.rotation.z=-1.274;
  glow(.08,.161,-8.118,0xfad888,.25,.27);
  pail(staticG,M,1.663,.01,-8.273);
  for(let j=0;j<5;j++)husk(1.61+.068*Math.sin(j),.355-.037*j,-8.152,.06+rnd()*.052,.55,M.bone);
  const diary=group(staticG,-.287,.062,-8.416);diary.rotation.y=-.425;
  box(diary,M.wine,0,0,0,.268,.074,.352,.014);box(diary,M.paper,0,.004,.024,.242,.049,.327);
  box(diary,M.red,-.087,.046,0,.015,.023,.369);
  tube(diary,M.red,[[-.084,.038,.12],[-.102,.016,.184],[-.153,-.024,.174],[-.285,-.029,.287]],.008);
  papers(-.126,.018,-8.52,5);
  item('sample',.14,.297,-8.03,2.35,coll.find(c=>c.type==='body'));
 }
 const dust=new Float32Array(840);
 for(let k=0;k<dust.length;k+=3){
  dust[k]=rnd()*14-7;dust[k+1]=rnd()*3.6;dust[k+2]=isB?rnd()*19-9:rnd()*8+1
 }
 const dg=new T.BufferGeometry();dg.setAttribute('position',new T.BufferAttribute(dust,3));
 out.dust=new T.Points(dg,new T.PointsMaterial({color:0xfbe0b7,map:halo,size:.019,transparent:true,depthWrite:false,opacity:.234}));root.add(out.dust);
 mergeGroupMeshes(staticG,null,{allowTransparent:true});
 root.updateMatrixWorld(true);return out
}
export function air(o,t,dt){
 for(const item of [o.dust,o.snow]){
  if(!item)continue;
  const s=item===o.snow,p=item.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   p.setY(i,(p.getY(i)+(s?6:3.6)-dt*(s?.76+(i%5)*.135:.04))%(s?6:3.6));
   if(s)p.setX(i,(p.getX(i)+7+dt*(.36+.18*Math.cos(t+i)))%14-7)
  }
  p.needsUpdate=true;item.position.x=.094*Math.sin(t*.424)
 }
}
