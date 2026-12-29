import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import source from '../assets/fps/arms.glb?packed';

const v = (x,y,z) => new T.Vector3(x,y,z);
const basis = (x,y,z) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
const forward = v(0,0,1);
const support = basis(v(0,0,-1),v(0,-1,0),v(-1,0,0))
  .multiply(new T.Quaternion().setFromAxisAngle(v(1,0,0),.22));
const firing = basis(v(0,-1,0),v(1,0,0),forward);
const magGrip = basis(v(0,1,0),v(-1,0,0),forward);
const upright = new T.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI/2);
const palm = v(0,-.034,-.078);
const names = ['index','middle','ring','little','thumb'];
const lerp = T.MathUtils.lerp;
const smooth = T.MathUtils.smoothstep;

// World and overlay cameras have different FOVs. Keep the physical depth and
// match projected X/Y. A uniform scale preserves the apparent size of the glove.
export function projectGrip(point, camera, overlay, out) {
  camera.updateMatrixWorld();
  out.copy(point).applyMatrix4(camera.matrixWorldInverse);
  out.x *= camera.projectionMatrix.elements[0]/overlay.projectionMatrix.elements[0];
  out.y *= camera.projectionMatrix.elements[5]/overlay.projectionMatrix.elements[5];
  return out;
}

class Glove {
  constructor(scene, side) {
    this.root = scene.getObjectByName('Glove_'+side);
    const joint = key => scene.getObjectByName(side+'_'+key);
    this.wrist = joint('wrist');
    this.arm = joint('forearm');
    this.sleeve = joint('sleeve');
    this.digits = names.map(name=>[0,1,2].map(i=>joint(name+i)));
    this.side = side === 'L' ? -1 : 1;
    this.elbow = v();
    this.inv = new T.Quaternion();
    this.root.traverse(node=>{ if(node.isSkinnedMesh) node.frustumCulled=false; });
  }

  pose(strength, pinch, trigger) {
    const left = this.side < 0;
    for(let i=0;i<4;i++) {
      const [base, mid, tip] = this.digits[i];
      const k = !left && i===0 ? .08+.55*trigger : strength;
      base.rotation.set(-(.10+(.35+i*.041)*k+pinch*.53),(.014*i-.021)*this.side,0);
      mid.rotation.x = -(.10+1.13*k);
      tip.rotation.x = -(.06+.56*k);
    }
    const [base,mid,tip] = this.digits[4];
    base.rotation.set(-.72-.24*strength,this.side*(.64-.29*pinch),-.12*this.side);
    mid.rotation.set(-.51*strength,-this.side*.47,0);
    tip.rotation.set(-.23*strength,-this.side*.24,0);
  }

  aimSleeve() {
    // Inverse solve from wrist to a virtual elbow below the camera. Counter-
    // rotate the wrist so the contact pose does not inherit sleeve motion.
    const root = this.root;
    this.elbow.set(this.side*.295,-.415,-.095).sub(root.position);
    // The elbow must stay outside the overlay frustum even at maximum reach.
    // Only extend fabric beyond the cuff. The watch, hand and fingers keep scale.
    this.sleeve.scale.z = Math.max(1,(this.elbow.length()/root.scale.x-.08)/.317);
    this.elbow.normalize()
      .applyQuaternion(this.inv.copy(root.quaternion).invert());
    this.arm.quaternion.setFromUnitVectors(forward,this.elbow);
    this.wrist.quaternion.copy(this.arm.quaternion).invert();
  }
}

// Seamless woven albedo with low-contrast mottling. Reuse the project's
// fabric normal and polymer grain. No external images or extra HTTP requests.
function ripstop() {
  const n=512, bytes=new Uint8Array(n*n*4);
  let s=91;
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const u=x*Math.PI*2/n, v=y*Math.PI*2/n;
    s=(Math.imul(s,1664525)+1013904223)>>>0;
    const pattern=Math.cos(3*u+2*v+Math.sin(6*v))+Math.sin(5*v-4*u+.7*Math.sin(7*u));
    const weave=(((x>>1)+(y>>1))%2)*15+(x%24<2||y%24<2?16:0);
    const c=168+weave+((s>>>24)-128)*.16+Math.round(pattern*1.4)*9;
    const p=(y*n+x)*4;
    bytes[p]=c+5; bytes[p+1]=c+3; bytes[p+2]=c-3; bytes[p+3]=255;
  }
  const t=new T.DataTexture(bytes,n,n);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.magFilter=T.LinearFilter;
  t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;
  t.colorSpace=T.SRGBColorSpace;
  t.needsUpdate=true;
  return t;
}

export class ArmRig {
  constructor(scene, worldCamera, overlayCamera, materials) {
    this.camera = worldCamera;
    this.overlay = overlayCamera;
    this.contact = v();
    this.temp = v();
    this.rotation = new T.Quaternion();
    this.inverse = new T.Quaternion();
    this.materials = materials;
    this.ready = this.load(scene).catch(error => {
      console.warn('手臂资源不可用，保留原有持枪模型', error);
    });
  }

  async load(scene) {
    // Parse embedded bytes, including when opened with file://. No decoder,
    // CDN, external buffers or network request at launch.
    const bytes = Uint8Array.from(atob(source), c=>c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const {scene: model} = await new GLTFLoader().parseAsync(await new Response(stream).arrayBuffer(),'');
    const weave = ripstop();
    const left = new Glove(model,'L'), right = new Glove(model,'R');
    model.traverse(node=>{
      if(!node.isSkinnedMesh) return;
      const fabric = node.material.name==='Ripstop';
      const m = fabric ? this.materials.sleeve : this.materials.glove;
      if (fabric) node.material.map = weave;
      node.material.normalMap = m.normalMap;
      node.material.normalScale.setScalar(fabric ? .42 : .22);
      node.material.roughnessMap = m.roughnessMap;
      node.material.envMapIntensity = .62;
    });
    this.left = left;
    this.right = right;
    this.model = model;
    model.visible = false;
    scene.add(model);
    this.tint();
  }

  tint() {
    if(!this.model) return;
    this.model.traverse(node=>{
      if(!node.isSkinnedMesh) return;
      const color = (node.material.name==='Ripstop'?this.materials.sleeve:this.materials.glove).color;
      node.material.color.copy(color).multiplyScalar(5).addScalar(.58);
    });
  }

  update(vm, weapon, f, busyLeft, busyRight, action) {
    const primary = vm.currentId === 'm4a1';
    const use = this.model && vm.root.visible;
    if(this.model) this.model.visible = !!(use && (primary || action));
    weapon.arms.lHand.visible = !busyLeft && !action && !(use && primary);
    weapon.arms.rHand.visible = !busyRight && !(use && primary);
    if(action) projectGrip(action.target,this.camera,this.overlay,this.contact);
    if(!use) {
      if(action) {
        vm.interactHandRig.visible = true;
        vm.interactHandRig.position.set(-.15,-.27,-.29).lerp(this.contact,action.reach);
        vm.interactHandRig.rotation.set(.35,.12,-.24);
      }
      return;
    }
    if(!primary && !action) return;
    const L = this.left, R = this.right;
    L.root.visible = !busyLeft;
    R.root.visible = primary && !busyRight;
    const gun = vm.root;
    if(R.root.visible) {
      R.root.position.copy(weapon.firingWrist).applyQuaternion(gun.quaternion).add(gun.position);
      R.root.quaternion.copy(gun.quaternion).multiply(firing);
      R.pose(1,.2,T.MathUtils.clamp(vm.boltSpring,0,1));
      R.aimSleeve();
    }
    if(!L.root.visible) return;
    const hand = L.root;
    hand.position.copy(weapon.supportWrist || weapon.arms.lBasePos);
    hand.quaternion.copy(support);
    let grip=1, pinch=0;
    if(primary && vm.isReloading) {
      const follow = smooth(f,0,.18)*(1-smooth(f,.69,.99));
      const lift = Math.sin(Math.PI*follow);
      hand.position.lerp(this.temp.copy(weapon.mag.position).add(vm.magOffset),follow);
      hand.position.x -= lift*.078;
      hand.position.y -= lift*.04;
      hand.quaternion.slerp(magGrip,follow);
      grip = 1-.9*lift;
      pinch = follow*.4;
    }
    hand.position.applyQuaternion(gun.quaternion).add(gun.position);
    hand.quaternion.premultiply(gun.quaternion);
    hand.scale.setScalar(1);
    if(action) {
      const { reach, grasp, box } = action;
      const scale = this.camera.projectionMatrix.elements[5]/this.overlay.projectionMatrix.elements[5];
      box.handle.parent.getWorldQuaternion(this.rotation)
        .premultiply(this.inverse.copy(this.camera.quaternion).invert()).multiply(upright);
      if(action.kind==='relay'||action.kind==='key'||action.kind==='sample'||action.kind==='phone'){
        const pose=action.kind==='relay'?.34:action.kind==='phone'?.42:.27;
        this.rotation.identity().setFromAxisAngle(v(0,1,0),action.yaw).multiply(new T.Quaternion().setFromAxisAngle(v(1,0,0),pose))
         .premultiply(this.inverse.copy(this.camera.quaternion).invert())
      }else if(action.kind==='lift'||action.pane){
        this.rotation.multiply(new T.Quaternion().setFromAxisAngle(v(0,1,0),action.twist))
      }
      this.temp.copy(palm).multiplyScalar(scale).applyQuaternion(this.rotation);
      hand.position.lerp(this.contact.sub(this.temp),reach);
      hand.position.x -= Math.sin(Math.PI*reach)*.098;
      hand.quaternion.slerp(this.rotation,reach);
      hand.scale.setScalar(lerp(1,scale,reach));
      grip = 1-smooth(reach,.02,.61)+grasp;
      pinch = grasp;
    }
    L.pose(grip,pinch,0);
    L.aimSleeve();
  }
}
