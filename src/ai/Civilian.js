import * as THREE from 'three';
import { mergeGroupMeshes } from '../engine/MeshMerge.js';
import { getCharGeos } from './CharGeos.js';

// Grounded, realistic unarmed civilian non-combatant for Operation Clean House ROE tension!
// ZERO floating HUD markers — players must visually identify threats vs frightened civilians in the dark!
export class Civilian {
  constructor(scene, spec, textures = null) {
    this.scene = scene;
    this.spec = spec;
    this.textures = textures;
    this.alive = true;
    this.hp = 45;
    this.floor = spec.floor || 1;
    this.room = spec.room || '';
    this.isHostage = !!spec.isHostage;
    this.state = this.isHostage ? 'HANDS_UP' : 'IDLE_SCARED'; // 'IDLE_SCARED' | 'HANDS_UP' | 'COWERING' | 'DEAD'
    this.spotted = false;
    this.cowerTimer = 0;
    this.tremblePhase = Math.random() * Math.PI * 2;
    this.crouchBlend = 0;
    this.armsUpBlend = 0;
    this.deathProgress = 0;
    this.fallDir = new THREE.Vector3(0, 0, -1);

    this.root = new THREE.Group();
    this.root.position.copy(spec.pos);
    this.root.rotation.y = spec.yaw || 0;
    this.position = this.root.position;
    this.hitMeshes = [];
    this.contactShadow = null;

    this._buildModel();
    this.scene.add(this.root);
  }

  _buildModel() {
    const cache = this.textures ? this.textures.cache : null;
    const fab = cache ? cache.fabric : null;

    // Soft civilian everyday clothing (lighter muted knit sweater/coat, NO vest/helmet/weapon!)
    const shirtMat = new THREE.MeshStandardMaterial({
      map: fab ? fab.map : null,
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: this.spec.shirtColor || 0xc2b8a8,
      roughness: 0.92,
      metalness: 0.02,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      map: fab ? fab.map : null,
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(0.8, 0.8),
      color: 0x3b4450,
      roughness: 0.90,
      metalness: 0.03,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xb08a70,
      roughness: 0.80,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x4e3c2e,
      roughness: 0.90,
      metalness: 0.03,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0x22201f,
      roughness: 0.86,
      metalness: 0.06,
    });

    const tag = (mesh, hitzone) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { civilian: this, hitzone };
      this.hitMeshes.push(mesh);
      return mesh;
    };

    const add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = false;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // Grounded Contact AO shadow disc beneath shoes
    if (cache && cache.aoShadow) {
      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.86, 0.86),
        new THREE.MeshBasicMaterial({
          map: cache.aoShadow,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.014;
      sh.userData.noAO = true;
      this.contactShadow = sh;
      this.root.add(sh);
    }

    // Pelvis
    const cg = getCharGeos();
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.86, 0);
    this.root.add(this.pelvis);
    add(this.pelvis, cg.pelvisBelt, pantsMat, 0, 0, 0);

    // Legs
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.118, 0.82, 0);
      const thigh = tag(new THREE.Mesh(new THREE.CapsuleGeometry(0.076, 0.26, 5, 10), pantsMat), 'LIMB');
      thigh.position.y = -0.18;
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.set(0, -0.38, 0);
      const shin = tag(new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.26, 5, 10), pantsMat), 'LIMB');
      shin.position.y = -0.18;
      knee.add(shin);
      add(knee, cg.boot, shoeMat, 0, -0.39, 0.045);
      hip.add(knee);
      this.root.add(hip);
      return { hip, knee };
    };
    this.leftLeg = buildLeg(-1);
    this.rightLeg = buildLeg(1);

    // Upper torso (plain knit sweater/coat — clearly unarmed silhouette under flashlight/NVG!)
    this.upperBody = new THREE.Group();
    this.upperBody.position.set(0, 0.94, 0);
    this.root.add(this.upperBody);

    const torso = tag(new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.34, 6, 14), shirtMat), 'BODY');
    torso.scale.set(1.16, 1.0, 0.74);
    torso.position.y = 0.27;
    this.upperBody.add(torso);

    // Collar/lapel fold + neck + natural head with recessed shaded brow/eye contours (no protruding dot eyes!)
    add(this.upperBody, new THREE.CylinderGeometry(0.088, 0.118, 0.062, 12), shirtMat, 0, 0.50, 0.01);
    for (const sx of [-0.048, 0.048]) {
      add(this.upperBody, new THREE.BoxGeometry(0.042, 0.095, 0.020), shirtMat, sx, 0.455, 0.125, -0.18, 0, sx > 0 ? -0.32 : 0.32);
    }
    add(this.upperBody, new THREE.CylinderGeometry(0.055, 0.068, 0.12, 12), skinMat, 0, 0.54, 0.01);
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.66, 0.02);
    const skull = tag(new THREE.Mesh(new THREE.SphereGeometry(0.126, 16, 14), skinMat), 'HEAD');
    skull.scale.set(0.91, 1.07, 0.97);
    this.headGroup.add(skull);
    const browShadeMat = new THREE.MeshStandardMaterial({ color: 0x6b4b38, roughness: 0.90 });
    add(this.headGroup, new THREE.BoxGeometry(0.118, 0.013, 0.030), browShadeMat, 0, 0.032, 0.105);
    add(this.headGroup, new THREE.BoxGeometry(0.108, 0.015, 0.018), browShadeMat, 0, 0.014, 0.109);
    add(this.headGroup, new THREE.BoxGeometry(0.020, 0.036, 0.026), skinMat, 0, -0.004, 0.116);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.133, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.set(0, 0.024, -0.012);
    this.headGroup.add(hair);
    this.upperBody.add(this.headGroup);

    // Expressive Arms (bare palms clearly visible when raised!)
    const buildArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.225, 0.42, 0.01);
      tag(add(arm, new THREE.CapsuleGeometry(0.050, 0.22, 5, 8), shirtMat, 0, -0.14, 0), 'LIMB');
      const fore = new THREE.Group();
      fore.position.set(0, -0.28, 0);
      add(fore, new THREE.CapsuleGeometry(0.044, 0.20, 5, 8), shirtMat, 0, -0.12, 0);
      // Visible bare hands (instant silhouette tell: empty open palms, NO rifle!)
      add(fore, new THREE.BoxGeometry(0.058, 0.095, 0.030), skinMat, 0, -0.25, 0.01);
      arm.add(fore);
      this.upperBody.add(arm);
      return { arm, fore };
    };
    this.leftArm = buildArm(-1);
    this.rightArm = buildArm(1);
    mergeGroupMeshes(this.headGroup, new Set([skull]));
  }

  triggerCower(duration = 4.2) {
    if (!this.alive) return;
    this.state = 'COWERING';
    this.cowerTimer = Math.max(this.cowerTimer, duration);
  }

  takeDamage(amount, hitDir) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.triggerCower(6.0);
    if (this.hp <= 0) {
      this.alive = false;
      this.state = 'DEAD';
      this.deathProgress = 0;
      if (this.contactShadow) this.contactShadow.visible = false;
      const d = hitDir ? hitDir.clone().setY(0).normalize() : new THREE.Vector3(0, 0, -1);
      if (d.lengthSq() < 0.01) d.set(0, 0, -1);
      this.fallDir.copy(d);
      this.root.rotation.y = Math.atan2(-d.x, -d.z);
      return true;
    }
    return false;
  }

  update(dt, playerPos, arena) {
    this.tremblePhase += dt * 16.0;

    if (!this.alive) {
      this.deathProgress = Math.min(1, this.deathProgress + dt * 3.8);
      arena.resolveHorizontalCollision(this.position, 0.42, this.position.y, 1.3);
      const torsoProbe = this.position.clone().addScaledVector(this.fallDir, 0.75);
      const bx = torsoProbe.x, bz = torsoProbe.z;
      arena.resolveHorizontalCollision(torsoProbe, 0.24, this.position.y, 0.8);
      this.position.x += torsoProbe.x - bx;
      this.position.z += torsoProbe.z - bz;
      arena.resolveHorizontalCollision(this.position, 0.42, this.position.y, 1.3);
      const { groundY } = arena.getGroundHeight(this.position.x, this.position.z, this.position.y);
      this.position.y = THREE.MathUtils.lerp(this.position.y, groundY + 0.13, Math.min(1, dt * 8));
      this.root.rotation.x = THREE.MathUtils.lerp(this.root.rotation.x, -Math.PI * 0.49, Math.min(1, dt * 7.5));
      this.pelvis.position.y = THREE.MathUtils.lerp(this.pelvis.position.y, 0.86, Math.min(1, dt * 6));
      this.upperBody.position.y = THREE.MathUtils.lerp(this.upperBody.position.y, 0.94, Math.min(1, dt * 6));
      this.leftArm.arm.rotation.set(0, 0, 0.65);
      this.rightArm.arm.rotation.set(0, 0, -0.58);
      return;
    }

    if (this.cowerTimer > 0) {
      this.cowerTimer -= dt;
      if (this.cowerTimer <= 0 && this.spotted) this.state = 'HANDS_UP';
    }

    // Face player timidly when spotted on same floor
    if (this.spotted && Math.abs(playerPos.y - this.position.y) < 1.9) {
      const targetYaw = Math.atan2(playerPos.x - this.position.x, playerPos.z - this.position.z);
      let dy = targetYaw - this.root.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.root.rotation.y += dy * Math.min(1, dt * 6.5);
    }

    const l = Math.min(1, dt * 7.5);
    const wantCrouch = this.state === 'COWERING' ? 1.0 : this.state === 'IDLE_SCARED' ? 0.35 : 0.12;
    const wantArmsUp = this.state === 'HANDS_UP' ? 1.0 : 0.0;
    this.crouchBlend = THREE.MathUtils.lerp(this.crouchBlend, wantCrouch, l);
    this.armsUpBlend = THREE.MathUtils.lerp(this.armsUpBlend, wantArmsUp, l);

    const cb = this.crouchBlend;
    const au = this.armsUpBlend;
    const shiver = Math.sin(this.tremblePhase) * (this.state === 'COWERING' ? 0.045 : 0.018);

    this.pelvis.position.y = 0.86 - cb * 0.32;
    this.upperBody.position.y = 0.94 - cb * 0.33;
    this.upperBody.rotation.x = cb * 0.32 + shiver * 0.5;
    this.leftLeg.hip.position.y = 0.82 - cb * 0.30;
    this.rightLeg.hip.position.y = 0.82 - cb * 0.30;
    this.leftLeg.hip.rotation.x = -cb * 0.95;
    this.leftLeg.knee.rotation.x = cb * 1.42;
    this.rightLeg.hip.rotation.x = -cb * 0.72;
    this.rightLeg.knee.rotation.x = cb * 1.15;

    if (this.state === 'COWERING') {
      // Curl arms defensively shielding head
      this.leftArm.arm.rotation.set(-1.95 + shiver, 0.45, 0.25);
      this.leftArm.fore.rotation.set(-1.35, 0, -0.35);
      this.rightArm.arm.rotation.set(-1.95 - shiver, -0.45, -0.25);
      this.rightArm.fore.rotation.set(-1.35, 0, 0.35);
    } else {
      // High clearly visible unarmed open-hands surrender posture!
      const upRotX = THREE.MathUtils.lerp(-0.45, -2.55, au);
      const foreRotX = THREE.MathUtils.lerp(-0.85, -0.35, au);
      this.leftArm.arm.rotation.set(upRotX + shiver, 0.15, THREE.MathUtils.lerp(0.2, 0.35, au));
      this.leftArm.fore.rotation.set(foreRotX, 0, -0.1);
      this.rightArm.arm.rotation.set(upRotX - shiver, -0.15, THREE.MathUtils.lerp(-0.2, -0.35, au));
      this.rightArm.fore.rotation.set(foreRotX, 0, 0.1);
    }
  }

  dispose() {
    this.scene.remove(this.root);
  }
}
