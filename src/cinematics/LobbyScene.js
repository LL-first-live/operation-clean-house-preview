import * as THREE from 'three';
import {
  createWeaponMaterials,
  buildCADWeaponById,
  applyCamoToWeaponMaterials,
} from '../weapons/WeaponModels.js';

// Dedicated Dark-Studio 360-Degree Interactive CAD Gunsmith Turntable
export class LobbyScene {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;

    this.weaponId = 'm4a1';
    this.camoKey = 'OBSIDIAN';

    // Isolated high-contrast Gunsmith Studio dome far from the safehouse
    this.gunsmithGroup = new THREE.Group();
    this.gunsmithGroup.position.set(0, 30, 0);
    this.gunsmithGroup.visible = false;
    this.scene.add(this.gunsmithGroup);

    // Slate-navy cyclorama studio sphere so dark obsidian weapons pop crisply like MW19 Gunsmith
    const studioDome = new THREE.Mesh(
      new THREE.SphereGeometry(14, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x1b2636, side: THREE.BackSide })
    );
    studioDome.userData.noAO = true;
    this.gunsmithGroup.add(studioDome);

    this.gunsmithPivot = new THREE.Group();
    this.gunsmithGroup.add(this.gunsmithPivot);
    this.gunsmithRotY = 1.15;
    this.gunsmithRotX = 0.08;
    this.gunsmithMats = createWeaponMaterials(textures);

    // Matte-dark metallic studio pedestal disc beneath glowing tactical turntable rings
    const pedDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 48),
      new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.28, metalness: 0.85 })
    );
    pedDisc.rotation.x = -Math.PI / 2;
    pedDisc.position.y = -0.345;
    this.gunsmithGroup.add(pedDisc);

    // Sleek glowing tactical turntable ring
    const pedRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.63, 48),
      new THREE.MeshBasicMaterial({ color: 0xff9a2e, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    pedRing.rotation.x = -Math.PI / 2;
    pedRing.position.y = -0.34;
    this.gunsmithGroup.add(pedRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.435, 48),
      new THREE.MeshBasicMaterial({ color: 0x2ee6ff, side: THREE.DoubleSide, transparent: true, opacity: 0.4 })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = -0.34;
    this.gunsmithGroup.add(innerRing);

    // 4-Point Pro Cyclorama Studio Lighting on the CAD weapon!
    const gKey = new THREE.PointLight(0xffe9c8, 42, 14);
    gKey.position.set(2.1, 1.7, 2.2);
    const gRim = new THREE.PointLight(0x68dcff, 38, 14);
    gRim.position.set(-2.2, 1.2, -1.6);
    const gTopKicker = new THREE.DirectionalLight(0xe4f2ff, 2.6);
    gTopKicker.position.set(0.4, 3.2, -1.2);
    const gTopTarget = new THREE.Object3D();
    gTopTarget.position.set(0, 0, 0);
    gTopKicker.target = gTopTarget;
    const gFill = new THREE.PointLight(0xdce8f5, 24, 12);
    gFill.position.set(0, -0.8, 2.0);
    this.gunsmithGroup.add(gKey, gRim, gTopKicker, gTopTarget, gFill);

    this.setWeaponShowcase('m4a1', 'OBSIDIAN');
  }

  setWeaponShowcase(weaponId, camoKey = this.camoKey) {
    this.weaponId = weaponId;
    this.camoKey = camoKey;

    while (this.gunsmithPivot.children.length > 0) {
      this.gunsmithPivot.remove(this.gunsmithPivot.children[0]);
    }
    applyCamoToWeaponMaterials(this.gunsmithMats, camoKey);
    const built = buildCADWeaponById(weaponId, this.gunsmithMats, false);
    built.group.scale.setScalar(2.25);
    built.group.position.set(0, -0.02, weaponId === 'deagle' ? 0.08 : 0.16);
    this.gunsmithPivot.add(built.group);
  }

  rotateGunsmith(dx, dy) {
    this.gunsmithRotY += dx * 0.008;
    this.gunsmithRotX = THREE.MathUtils.clamp(this.gunsmithRotX + dy * 0.005, -0.55, 0.55);
  }

  setGunsmithVisible(visible) {
    this.gunsmithGroup.visible = visible;
  }

  update(dt, timeSec) {
    if (this.gunsmithGroup.visible) {
      this.gunsmithRotY += dt * 0.26;
      this.gunsmithPivot.rotation.y = this.gunsmithRotY;
      this.gunsmithPivot.rotation.x = this.gunsmithRotX;
      this.gunsmithPivot.position.y = Math.sin(timeSec * 1.8) * 0.032;
    }
  }
}
