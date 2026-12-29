import * as T from 'three';
const tau = Math.PI * 2;
const v = (x,y,z) => new T.Vector3(x,y,z);
const bell = (x,w) => Math.exp(-x*x/(w*w));
const plain = new T.MeshStandardMaterial({vertexColors:true,roughness:.81,side:T.DoubleSide});
const refined = new WeakSet();
const human = [[0xbe9076,0x352c27],[0x938675,0x574f45],[0xd2a786,0x71665a],[0x956247,0x211b18]];

// Indexed patches permit continuous sections around a face or garment, with
// rigid accessories sharing the identical transform and one material pass.
class Surface {
  constructor(){this.p=[]; this.i=[]; this.c=[];this.uv=[]}
  patch(nx,ny,fn) {
    const start=this.p.length/3;
    for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
      const [x,y,z,c,k=1] = fn(i/nx,j/ny);
      this.p.push(x/1000,y/1000,z/1000);
      this.c.push(c.r*k,c.g*k,c.b*k);
      this.uv.push(i/nx,j/ny);
      if(i&&j){
        const a=start+j*(nx+1)+i;
        this.i.push(a-nx-2,a-nx-1,a,a-nx-2,a,a-1);
      }
    }
  }
  oval(x,y,z,w,h,d,col,tilt=0,n=10){
    const c = new T.Color(col);
    this.patch(n,Math.ceil(n*.58),(u,t)=>{
      const a=(t-.5)*Math.PI,b=(u-.5)*tau;
      const dx=w*Math.sin(b)*Math.cos(a);
      return [x+dx,y+h*Math.sin(a)+dx*tilt,z+d*Math.cos(b)*Math.cos(a),c];
    });
  }
  line(points,r,col) {
    const c = new T.Color(col);
    const curve = new T.CatmullRomCurve3(points.map(p=>v(...p)));
    this.patch(5,Math.max(5,points.length*2),(u,t)=>{
      const p=curve.getPoint(t),dir=curve.getTangent(t);
      const basis=v(0,0,1);
      if(Math.abs(dir.z)>.94)basis.set(0,1,0);
      basis.cross(dir).normalize();
      const width=r*(.45+.55*Math.sin(Math.PI*t));
      p.addScaledVector(basis,Math.cos(tau*u)*width);
      p.addScaledVector(basis.cross(dir),Math.sin(tau*u)*width);
      return [p.x,p.y,p.z,c];
    });
  }
  finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.i);g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
}
function section(rows,y) {
  let i=1;
  while(i<rows.length-1&&rows[i][0]<y)i++;
  const a=rows[i-1],b=rows[i],t=(y-a[0])/(b[0]-a[0]);
  return a.slice(1).map((n,k)=>n+t*(b[k+1]-n));
}
const contour=[
 [-127,2,62,3],[-122,32,57,31],[-111,51,42,57],[-94,67,26,75],[-75,79,15,87],
 [-57,86,8,97],[-33,93,1,107],[-13,99,-2,111],[15,98,-4,112],
 [34,98,-4,115],[68,94,-7,111],[92,81,-10,94],[113,61,-11,72],
 [126,40,-11,46],[133,1,-12,1]
];
export function face(variant,guard,animated=false) {
  const s=new Surface(),[skin,hair]=human[variant],tone=new T.Color(guard?0x303638:skin);
  // Sculpt sockets, brow, zygoma, lips, nose and jaw into a continuous surface.
  s.patch(guard?38:76,guard?30:56,(u,t)=>{
    const a=tau*(u-.5),y=-127+260*t;
    const [rx,offset,r]=section(contour,y);
    const x=Math.sin(a)*rx,front=Math.max(0,Math.cos(a));
    const d=Math.abs(x),socket=bell(d-38,20)*bell(y-13,13);
    const nose=(13*bell(x,11)*bell(y+3,34)+18*bell(x,14)*bell(y+23,11));
    let z=offset+r*Math.cos(a);
    z+=front*(nose-8*socket+7*bell(d-36,26)*bell(y-32,10)
      +5*bell(d-45,26)*bell(y+15,18)+5*bell(d,30)*bell(y+54,11));
    let tint=1-front*(.38*socket+.14*bell(y+33,7)*bell(d,24)+.10*bell(d-54,20)*bell(y+4,12));
    tint*=.94+.04*Math.sin(33*x+47*y);
    if (guard) {z+=front*4*Math.sin(y*.22+d*.052)*bell(y+70,39);tint*=.76+.14*Math.cos(x*1.8)}
    if(!guard&&variant===1){
      tint*=.8-front*(.24*bell(y+64,38)+.4*bell(d-39,31)*bell(y,21));
      tint*=.94+.088*Math.sin(x*.83+y*.429)*Math.cos(x*.3-y*.47);
      z-=front*9*bell(d-57,18)*bell(y+39,25);
      z+=front*(4.3*bell(d-51,31)*bell(y+14,11)+4*bell(d-31,25)*bell(y-36,12));
      z+=front*bell(x-58,37)*Math.sin(.13*y)*3.5;
    }
    return [x,y,z,tone,tint];
  });
  for(const d of [-1,1]){
    if(guard){
      s.oval(d*42,9,106,46,24,14,0x13171a,-d*.11);
      s.oval(d*42,9,115,41,18,9,0x263339,-d*.11);
      s.line([[d*9,16,121],[d*36,21,122],[d*68,18,120]],1.15,0x57666e);
      s.line([[d*18,-32,118],[d*54,-49,91],[d*85,-68,43]],2.8,0x15191b);
      s.line([[d*9,-49,109],[d*43,-66,95],[d*68,-79,66]],1.65,0x4a5150);
      for(let j=0;j<4;j++)s.oval(d*(8+j*6),-50-j,112-j,1.25,1.25,1,0x0d1111,0,6);
    } else {
      if(variant===1){
       for(let j=0;j<3;j++)s.line([[d*7,43+7*j,112],[d*22,47+j*7,109],[d*47,46+j*7,96],[d*66,44+j*7,79]],1.42,0x695447);
       s.line([[d*16,-27,116],[d*29,-38,106],[d*35,-49,103],[d*39,-68,98]],1.69,0x54413a);
       s.line([[d*14,5,111],[d*33,-4,106],[d*52,-4,94],[d*63,4,83]],2.04,0x483733)
      }
      s.oval(d*95,-6,-2,13,29,16,skin,-d*.2);
      s.oval(d*99,-6,10,6,17,6,0x915f4b);
      // A narrow opening follows the eyelids. Brow arches toward the nose.
      s.oval(d*37,12,95,21,8,8,0x352e2f,-d*.12);
      if(!animated){
      s.oval(d*37,12,99,17,5.8,5.4,0x937e6a,-d*.12);
      s.oval(d*35,12,104,5.6,5.4,1.5,0x422f24);
      s.oval(d*35,12,105,2.7,3.7,1,0x161311);
      s.oval(d*35-1,14,106,1,1,.5,0xe2d4bf,0,6);
      }
      s.line([[17*d,13,105],[34*d,18,105],[45*d,17,102],[57*d,11,94]],1.7,0x56382c);
      s.line([[23*d,4,106],[41*d,2,99],[57*d,5,92]],1.6,0x97654c);
      if(!animated)s.line([[15*d,33,113],[31*d,35,112],[46*d,34,105],[65*d,25,88]],3.7,hair);
      s.oval(d*10,-26,116,10,6.8,7.7,skin);
      s.oval(d*10,-30,122,4.2,1.8,1.8,0x583127);
    }
  }
  if(!guard){
    s.oval(0,-56,107,28,5,4.8,0x50312e);
    if(!animated)s.oval(0,-62,105,23,4.1,5.4,0x614038);
    s.line([[-28,-60,102],[-14,-58,110],[0,-58,112],[14,-58,110],[28,-60,102]],1.7,0x512d28);
    const c=new T.Color(hair);
    // Hairline and swept growth direction vary by cut.
    s.patch(50,19,(u,t)=>{
      const a=(u-.5)*tau;
      const edge=variant%2?-69:-100;
      const fringe=Math.max(0,Math.cos(a));
      const floor=edge+fringe*(edge===-100?171:143)+9*Math.sin(3*a+variant)+4*Math.sin(a*6);
      const y=floor+(133-floor)*t;
      const [rx,offset,r]=section(contour,y);
      const wobble=Math.sin(a*28+3*t)*2+Math.cos(8*a+6*t)*2;
      const vol=1-t*t*t;
      return [(rx+(12+wobble)*vol)*Math.sin(a),y+10*t,
        offset+(r+(14+wobble)*vol)*Math.cos(a)-3,c,.85+.19*Math.sin(30*a+5*t)];
    });
    if(variant===0||variant===2)s.oval(0,1,-116,56,58,42,hair,0,14);
    for(const d of [-1,1]) {
      s.line([[d*42,110,58],[d*77,75,78],[d*91,23,52],[d*91,-19,33]],6.5,hair);
      s.line([[d*75,86,64],[d*88,52,67],[d*94,4,46]],2,0x584239);
    }
  }
  return s.finish();
}
