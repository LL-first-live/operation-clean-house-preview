// Node-only regression using the actual switch meshes and glTF skin.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SafehouseArena } from '../src/world/SafehouseArena.js';
import { HouseArchive } from '../src/game/HouseArchive.js';
import { DIFFICULTY_PRESETS, EnemyManager } from '../src/ai/EnemyManager.js';
import { InteractionController } from '../src/game/InteractionController.js';

const data = await readFile(new URL('../src/assets/fps/arms.glb',import.meta.url));
const {scene} = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
let count = 0;
scene.traverse(m=>{
  if(!m.isSkinnedMesh) return;
  count += m.geometry.index.count / 3;
  const {skinWeight:w,skinIndex:idx}=m.geometry.attributes;
  for(let i=0;i<w.count;i++){
    const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);
    assert.ok(Math.abs(sum-1)<1e-5);
    assert.ok(idx.getX(i)<m.skeleton.bones.length && idx.getY(i)<m.skeleton.bones.length);
  }
});
for(const side of ['L','R']) {
  for(const suffix of ['forearm','wrist','sleeve','thumb2','index2','middle2','ring2','little2'])
    assert.ok(scene.getObjectByName(side+'_'+suffix).isBone);
}
assert.ok(count>=12000 && count<=18000);
console.log('[OK] Rig and skin weights, triangles =',count);

const arena = Object.create(SafehouseArena.prototype);
arena.matDarkSteel = new T.MeshStandardMaterial();
arena.matCastIron = new T.MeshStandardMaterial();
arena._interactRay = new T.Raycaster();
arena._interactDir = new T.Vector3();
arena._interactBlockers = [];
arena.occluderMeshes = [];
arena.doorMeshes = [];
const vec = (...a) => new T.Vector3(...a);
for (const basement of [false,true]) {
  const group = new T.Group();
  if(basement) group.position.set(-.20,-1.75,-5.2);
  else group.position.set(-2.35,1.45,4.27);
  const box = arena._buildBreakerSwitch(group,new T.Mesh(),basement?-Math.PI/2:0);
  const eye = basement ? vec(-1.05,-1.54,-5.2) : vec(-2.35,1.66,5.12);
  const forward = box.grip.getWorldPosition(vec()).sub(eye).normalize();
  const far = eye.clone().addScaledVector(forward,-1);
  let commits = 0;
  const controller = new InteractionController(arena,a=>{
    assert.ok(a.committed);
    assert.equal(a.box,box);
    assert.ok(box.grip.getWorldPosition(vec()).distanceTo(a.target)<1e-6);
    assert.equal(box.handle.rotation.x,.82);
    arena.powerCut=true;
    commits++;
  });
  const reset = () => {
    controller.cancel();
    arena.powerCut=false;
    arena.setBreakerTravel(box,0);
  };
  const begin = () => assert.equal(controller.start(box,eye,forward),true);
  reset();
  assert.equal(controller.start(box,far,forward),false);
  assert.equal(controller.start(box,eye,forward.clone().negate()),false);
  const wall = new T.Mesh(new T.BoxGeometry(.14,.14,.14),arena.matDarkSteel);
  wall.position.copy(eye).addScaledVector(forward,.28);
  wall.updateMatrixWorld();
  arena.occluderMeshes.push(wall);
  assert.equal(controller.start(box,eye,forward),false);
  arena.occluderMeshes.length=0;
  for(const reason of ['cancel','distance','turn','wall']){
    begin();
    assert.equal(controller.start(box,eye,forward),false);
    for(let j=0;j<9;j++) controller.update(.05,eye,forward);
    assert.equal(controller.action.phase,'pull');
    assert.ok(box.handle.rotation.x>-.82);
    if(reason==='cancel') controller.cancel();
    if(reason==='distance') controller.update(.02,far,forward);
    if(reason==='turn') controller.update(.02,eye,forward.clone().negate());
    if(reason==='wall'){
      arena.occluderMeshes.push(wall);
      controller.update(.02,eye,forward);
      arena.occluderMeshes.length=0;
    }
    assert.equal(controller.action,null);
    assert.equal(box.handle.rotation.x,-.82);
    assert.equal(commits,0);
  }
  begin();
  for(let n=0;n<10;n++) controller.update(.05,eye,forward);
  controller.release();
  assert.equal(controller.action.phase,'cancel');
  for(let n=0;n<6;n++) controller.update(.05,eye,forward);
  assert.equal(controller.action,null);
  assert.equal(commits,0);
  assert.equal(box.handle.rotation.x,-.82);
  for(const fps of [20,30,60,144]){
    reset();
    const before = commits;
    begin();
    for(let n=1;n<=fps+1;n++){
      controller.update(1/fps,eye,forward);
      if(n/fps < .54 - 1e-6) assert.equal(commits,before);
    }
    assert.equal(commits,before+1);
    assert.equal(controller.action,null);
    assert.equal(controller.start(box,eye,forward),false);
  }
  reset();
  begin();
  for(let n=0;n<12;n++) controller.update(.05,eye,forward);
  controller.cancel();
  assert.equal(arena.powerCut,true);
  assert.equal(box.handle.rotation.x,.82);
  console.log('[OK]',basement?'B1':'Porch','LOS / range / cancel / repeat / 20–144 Hz / one-shot commit');
}
const presets=Object.values(DIFFICULTY_PRESETS);
assert.equal(presets.length,3);
const observer=Object.create(EnemyManager.prototype);
const guard={alerted:false,surrendered:false};
observer._hasLineOfSight=()=>true;
const detect = d => presets.map(cfg=>observer.hearFootfall(guard,vec(),vec(0,0,d),4.2,cfg));
assert.deepEqual(detect(3.6),[false,true,true]);
assert.deepEqual(detect(4.8),[false,false,true]);
observer._hasLineOfSight=()=>false;
assert.deepEqual(detect(3.6),[false,false,false]);
assert.equal(guard.alerted,false);
assert.ok(presets[0].reaction > presets[1].reaction && presets[1].reaction > presets[2].reaction);
console.log('[OK] Three difficulty profiles, hearing without targeting through walls');

for (const first of ['phone','ledger']) {
  const archive = new HouseArchive();
  archive[first]=true;
  assert.equal(archive.ready,false);
  archive.phone=archive.ledger=true;
  archive.input='';
  for (const n of '9999') archive.enter('Digit'+n);
  assert.equal(archive.wrong,true);
  assert.equal(archive.open,false);
  archive.enter('Digit9');
  archive.enter('Backspace');
  for (const n of archive.hour+archive.minute) archive.enter('Numpad'+n);
  assert.equal(archive.open,true);
  archive.choice='original';
  const line = archive.aftermath;
  archive.choice='protect';
  assert.notEqual(archive.aftermath,line);
  archive.reset();
  assert.equal(archive.aftermath,'');
  assert.equal(archive.journal,'');
  assert.equal(archive.input,null);
}
console.log('[OK] Case clues in either order, keypad, endings and clean reset');
console.log('INTERACTION AUDIT: 0 failures');
