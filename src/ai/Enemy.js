import * as THREE from 'three';
import { mergeGroupMeshes } from '../engine/MeshMerge.js';
import { getCharGeos } from './CharGeos.js';

// Grounded, realistic Modern Warfare "Clean House" Al-Qatala / Insurgent Cell Profiles
export const ENEMY_TYPES = {
  STRIKER: {
    id: 'STRIKER',
    name: '武装分子',
    code: 'INSURGENT RIFLEMAN',
    hp: 76,
    speed: 3.4,
    damage: 15,
    fireRate: 0.34,
    burstLen: 3,
    projSpeed: 74,
    range: 24,
    armorColor: 0x363e37, // Matte olive-grey field jacket (legible tactical silhouette)
    pantsColor: 0x2d323a,
    vestColor: 0x23262b,
    rigColor: 0x695b47,
    hasHelmet: false,
    hasFlashlight: true,
    scale: 1.0,
  },
  RUSHER: {
    id: 'RUSHER',
    name: '近战突击手',
    code: 'CQB BREACHER',
    hp: 68,
    speed: 4.3,
    damage: 17,
    fireRate: 0.46,
    burstLen: 2,
    projSpeed: 68,
    range: 16,
    armorColor: 0x453830, // Warm brown flannel / tactical jacket
    pantsColor: 0x2b3038,
    vestColor: 0x23262b,
    rigColor: 0x5f5444,
    hasHelmet: false,
    hasFlashlight: false,
    scale: 0.99,
  },
  ENFORCER: {
    id: 'ENFORCER',
    name: '装甲守卫',
    code: 'ARMORED ENFORCER',
    hp: 138,
    speed: 2.8,
    damage: 18,
    fireRate: 0.26,
    burstLen: 4,
    projSpeed: 78,
    range: 24,
    armorColor: 0x2d3540,
    pantsColor: 0x252b34,
    vestColor: 0x1f2329,
    rigColor: 0x47433c,
    hasHelmet: true,
    hasFlashlight: true,
    scale: 1.06,
  },
  JUGGERNAUT: {
    id: 'JUGGERNAUT',
    name: '首领“黑狼”',
    code: 'HVT // BLACK WOLF',
    hp: 260,
    speed: 2.6,
    damage: 21,
    fireRate: 0.22,
    burstLen: 5,
    projSpeed: 82,
    range: 26,
    armorColor: 0x242a33,
    pantsColor: 0x1e232a,
    vestColor: 0x1b1f26,
    rigColor: 0x63523c,
    hasHelmet: true,
    hasFlashlight: true,
    isHVT: true,
    scale: 1.12,
  },
};

export class Enemy {
  constructor(scene, typeKey, spawnPos, waveScale = 1.0, textures = null) {
    this.scene = scene;
    this.textures = textures;
    this.spec = ENEMY_TYPES[typeKey] || ENEMY_TYPES.STRIKER;
    this.maxHp = Math.round(this.spec.hp * waveScale);
    this.hp = this.maxHp;
    this.alive = true;
    this.deathTimer = 0;
    this.deathProgress = 0;
    this.deathSettled = false;
    this.fallDir = new THREE.Vector3(0, 0, -1);
    this.fallPitchTarget = -Math.PI / 2;
    this.fallRollTarget = 0;
    this.flinchTimer = 0;
    this.hitFlashTimer = 0;
    this.stunTimer = 0; // Blinded by M84 Flashbang!

    this.cqbHold = true;
    this.cqbFloor = 1;
    this.cqbRoom = '';
    this.cqbBehindBreach = false;
    this.doorAmbusher = false;
    this.alerted = false;

    // Cover & "Going Dark" reactive CQB state
    this.coverPos = spawnPos.clone();
    this.peekPos = spawnPos.clone();
    this.watchYaw = 0;
    this.preferCrouch = false;
    this.leanDir = 1;
    this.crouchBlend = 0;
    this.leanBlend = 0;
    this.inCoverMode = false;
    this.coverCycleTimer = 1.6 + Math.random() * 1.6;
    this.darkReactTimer = 0;
    this.pendingLightSwitch = 0;
    this.acquireTimer = 0;
    this.weaponLightOn = !!this.spec.hasFlashlight;
    this.sweepPhase = Math.random() * Math.PI * 2;

    // Clean House "Fake Surrender / Weapon Grab" Deceiver state machine & directional hit stagger!
    this.isDeceiver = false;
    this.deceiveState = 'NONE'; // 'NONE' | 'FAKING' | 'DRAWING' | 'HOSTILE'
    this.deceiveTimer = 0;
    this.deceivePoseBlend = 0;
    this.staggerPitch = 0;
    this.staggerYaw = 0;
    this.gunGroup = null;

    // SureFire flashlight tactical dazzle + multi-joint death collapse metadata
    this.dazzleTimer = 0;
    this.dazzleCooldown = 0;
    this.dazzleBlend = 0;
    this.deathStyle = 'CHEST_FOLD'; // 'HEAD_SNAP' | 'CHEST_FOLD' | 'KNEE_BUCKLE'
    this.wallSlump = false;
    this.wallSlumpChecked = false;
    this.smokeDeployed = false;
    this.surrendered = false;
    this.surrenderBlend = 0;
    this.isHostageTaker = false;
    this.hostageCiv = null;

    this.deathVel = new THREE.Vector3();
    this.deathSpin = new THREE.Vector3();
    this.poppedHelmet = null;
    this.helmetVel = new THREE.Vector3();

    this.root = new THREE.Group();
    this.root.position.copy(spawnPos);
    this.root.scale.setScalar(this.spec.scale);
    this.scene.add(this.root);

    this.position = this.root.position;
    this.hitMeshes = [];

    this.strafeDir = Math.random() > 0.5 ? 1 : -1;
    this.strafeTimer = 1.4 + Math.random() * 2.2;
    this.fireTimer = 0.72 + Math.random() * 0.55;
    this.burstRemaining = this.spec.burstLen;
    this.walkPhase = Math.random() * 6.28;
    this.muzzleTimer = 0;
    this.weaponBeam = null;
    this.weaponLightLens = null;
    this.contactShadow = null;

    this._buildRealisticInsurgent();
  }

  _buildRealisticInsurgent() {
    const cache = this.textures ? this.textures.cache : null;
    const fab = cache ? cache.fabric : null;
    const poly = cache ? cache.polymer : null;
    const gm = cache ? cache.gunmetal : null;
    const wood = cache ? cache.woodFloor : null;

    this.armorMat = new THREE.MeshStandardMaterial({
      map: fab ? fab.map : null,
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      color: this.spec.armorColor,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.88,
      metalness: 0.05,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      map: fab ? fab.map : null,
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(1.0, 1.0),
      color: this.spec.pantsColor,
      roughness: 0.92,
      metalness: 0.04,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      map: poly ? poly.map : null,
      normalMap: poly ? poly.normalMap : null,
      normalScale: new THREE.Vector2(1.05, 1.05),
      color: this.spec.vestColor,
      roughness: 0.78,
      metalness: 0.14,
    });
    const rigMat = new THREE.MeshStandardMaterial({
      map: fab ? fab.map : null,
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(1.2, 1.2),
      color: this.spec.rigColor,
      roughness: 0.86,
      metalness: 0.06,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      map: gm ? gm.map : null,
      normalMap: gm ? gm.normalMap : null,
      normalScale: new THREE.Vector2(0.75, 0.75),
      color: 0x242a32,
      roughness: 0.36,
      metalness: 0.84,
    });
    const woodGunMat = new THREE.MeshStandardMaterial({
      map: wood ? wood.map : null,
      normalMap: wood ? wood.normalMap : null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      color: 0x623b22,
      roughness: 0.68,
      metalness: 0.06,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      normalMap: poly ? poly.normalMap : null,
      normalScale: new THREE.Vector2(0.8, 0.8),
      color: 0x16171a,
      roughness: 0.84,
      metalness: 0.12,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xa47b5f,
      roughness: 0.76,
      metalness: 0.02,
    });
    const balaclavaMat = new THREE.MeshStandardMaterial({
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: 0x181a1f,
      roughness: 0.94,
      metalness: 0.02,
    });
    const goggleGlintMat = new THREE.MeshStandardMaterial({
      color: 0x2e211c,
      emissive: this.spec.isHVT ? 0x6c2818 : 0x1a1410,
      emissiveIntensity: this.spec.isHVT ? 0.65 : 0.2,
      roughness: 0.16,
      metalness: 0.72,
    });

    const tag = (mesh, hitzone) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { enemy: this, hitzone };
      this.hitMeshes.push(mesh);
      return mesh;
    };

    const add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = false; // Main tagged torso/limbs cast crisp silhouette shadows; skip 250+ tiny pouch shadow draws!
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // Grounded Contact AO shadow disc beneath boots!
    if (cache && cache.aoShadow) {
      const shMat = new THREE.MeshBasicMaterial({
        map: cache.aoShadow,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), shMat);
      this.contactShadow.rotation.x = -Math.PI / 2;
      this.contactShadow.position.y = 0.014;
      this.root.add(this.contactShadow);
    }

    // === PELVIS & UTILITY BELT ===
    const cg = getCharGeos();
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.89, 0);
    this.root.add(this.pelvis);
    add(this.pelvis, cg.pelvisBelt, pantsMat, 0, 0, 0);
    add(this.pelvis, new THREE.BoxGeometry(0.39, 0.062, 0.27), vestMat, 0, 0.035, 0);
    add(this.pelvis, new THREE.BoxGeometry(0.06, 0.052, 0.03), metalMat, 0, 0.035, 0.14); // Belt buckle
    add(this.pelvis, cg.pouch, rigMat, 0.20, -0.04, 0.02); // Drop pouch
    add(this.pelvis, cg.pouch, rigMat, -0.05, -0.02, -0.14, 0, 0, Math.PI / 2); // Rear dump pouch
    // Coiled shoulder radio PTT cable across left chest strap
    add(this.pelvis, new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), metalMat, -0.16, 0.42, 0.14, 0.22, 0, -0.35);

    // === ARTICULATED UPPER TORSO + SCULPTED SAPI PLATE CARRIER ===
    this.upperBody = new THREE.Group();
    this.upperBody.position.set(0, 0.96, 0);
    this.root.add(this.upperBody);

    const torso = tag(new THREE.Mesh(new THREE.CapsuleGeometry(0.195, 0.35, 6, 14), this.armorMat), 'BODY');
    torso.scale.set(1.22, 1.0, 0.76);
    torso.position.y = 0.28;
    this.upperBody.add(torso);

    // Scarf / shemagh collar fold & trapezius transition
    add(this.upperBody, new THREE.CylinderGeometry(0.118, 0.205, 0.13, 14), rigMat, 0, 0.50, 0.01);

    // Chamfered Hexagonal SAPI Ballistic Plate Carrier + MOLLE Webbing + Rounded Mag Pouches
    add(this.upperBody, cg.plateCarrier, vestMat, 0, 0.29, 0.01);
    for (let row = 0; row < 3; row++) {
      add(this.upperBody, new THREE.BoxGeometry(0.28, 0.020, 0.016), rigMat, 0, 0.33 + row * 0.042, 0.148);
    }
    for (const mx of [-0.095, 0, 0.095]) {
      add(this.upperBody, cg.pouch, rigMat, mx, 0.18, 0.152);
    }
    // Shoulder straps
    for (const sx of [-0.125, 0.125]) {
      add(this.upperBody, new THREE.BoxGeometry(0.052, 0.15, 0.23), vestMat, sx, 0.47, 0.01);
    }
    // Small radio + slim rear pack on Enforcer / HVT
    if (this.spec.hasHelmet) {
      add(this.upperBody, new THREE.BoxGeometry(0.064, 0.140, 0.044), metalMat, -0.195, 0.30, -0.092);
      add(this.upperBody, new THREE.CylinderGeometry(0.0045, 0.0065, 0.38, 6), metalMat, -0.195, 0.54, -0.110, -0.14);
      add(this.upperBody, new THREE.BoxGeometry(0.24, 0.31, 0.10), vestMat, 0, 0.29, -0.165);
    }

    // Tight Natural Shoulder Caps (snug against torso — no floating spheres!)
    for (const sx of [-0.228, 0.228]) {
      const shCap = add(this.upperBody, new THREE.CapsuleGeometry(0.072, 0.09, 5, 10), this.armorMat, sx, 0.425, 0, 0, 0, sx > 0 ? -0.28 : 0.28);
      shCap.scale.set(0.92, 1.0, 0.88);
    }

    // === NECK + TIGHT PROPORTIONED HEAD WITH CHEEK-WELD TILT ===
    add(this.upperBody, new THREE.CylinderGeometry(0.058, 0.074, 0.12, 12), balaclavaMat, 0, 0.55, 0.015);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.665, 0.032);
    this.headGroup.rotation.set(0.07, 0, -0.08); // Subtle tactical cheek-weld head tilt toward stock!

    const skull = tag(new THREE.Mesh(new THREE.SphereGeometry(0.132, 16, 14), balaclavaMat), 'HEAD');
    skull.scale.set(0.91, 1.09, 0.99);
    this.headGroup.add(skull);

    // Sculpted dark balaclava brow/eye recess + smoked ballistic eyewear (zero bright-peach blob!)
    const browShadowMat = new THREE.MeshStandardMaterial({ color: 0x0e1014, roughness: 0.96, metalness: 0.02 });
    const smokedGlassMat = new THREE.MeshStandardMaterial({
      color: 0x161b22,
      emissive: this.spec.isHVT ? 0x42160c : 0x080a0d,
      emissiveIntensity: this.spec.isHVT ? 0.35 : 0.0,
      roughness: 0.18,
      metalness: 0.72,
    });
    // Subtle dark brow ridge + shaded eye socket slit
    add(this.headGroup, new THREE.BoxGeometry(0.146, 0.020, 0.048), balaclavaMat, 0, 0.044, 0.110);
    add(this.headGroup, new THREE.BoxGeometry(0.132, 0.032, 0.028), browShadowMat, 0, 0.018, 0.108);
    // Subtle nose bridge under knit balaclava
    add(this.headGroup, new THREE.BoxGeometry(0.026, 0.052, 0.036), balaclavaMat, 0, -0.008, 0.120);
    if (this.spec.hasHelmet || this.spec.id === 'STRIKER') {
      // Dark smoked wrap-around ballistic eyewear across recessed eyes
      add(this.headGroup, new THREE.BoxGeometry(0.156, 0.036, 0.034), smokedGlassMat, 0, 0.020, 0.120);
      add(this.headGroup, new THREE.BoxGeometry(0.162, 0.008, 0.038), vestMat, 0, 0.038, 0.121);
    } else {
      // Dim weathered skin glint deeply shadowed inside knit slit (not glowing flat box!)
      const darkSkinMat = new THREE.MeshStandardMaterial({ color: 0x5c4637, roughness: 0.88, metalness: 0.02 });
      add(this.headGroup, new THREE.BoxGeometry(0.108, 0.018, 0.022), darkSkinMat, 0, 0.016, 0.113);
    }

    // Detachable Helmet (on Enforcers & HVT Black Wolf) or Knit Beanie (on standard fighters)
    this.helmetCap = new THREE.Group();
    if (this.spec.hasHelmet) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.154, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.60),
        vestMat
      );
      dome.position.y = 0.018;
      dome.castShadow = true;
      this.helmetCap.add(dome);
      for (const ex of [-0.142, 0.142]) {
        add(this.helmetCap, cg.earcup, rigMat, ex, -0.005, -0.008);
        // Side ARC tactical helmet rails
        add(this.helmetCap, new THREE.BoxGeometry(0.014, 0.022, 0.13), metalMat, ex * 1.06, 0.042, 0.01);
      }
      // Front Wilcox NVG helmet shroud
      add(this.helmetCap, new THREE.BoxGeometry(0.048, 0.046, 0.022), metalMat, 0, 0.092, 0.142);
      // Ballistic goggles resting on helmet brow
      add(this.helmetCap, new THREE.BoxGeometry(0.175, 0.048, 0.052), goggleGlintMat, 0, 0.066, 0.136);
      if (this.spec.isHVT) {
        // HVT wears matte dual-tube NVGs!
        for (const nx of [-0.042, 0.042]) {
          add(this.helmetCap, new THREE.CylinderGeometry(0.020, 0.022, 0.095, 10), metalMat, nx, 0.028, 0.168, Math.PI / 2);
          add(this.helmetCap, new THREE.CircleGeometry(0.017, 10), goggleGlintMat, nx, 0.028, 0.218);
        }
      }
    } else {
      // Ribbed dark knit watch-cap beanie (can still pop off on crisp headshot!)
      const beanie = new THREE.Mesh(
        new THREE.SphereGeometry(0.140, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
        rigMat
      );
      beanie.position.y = 0.025;
      this.helmetCap.add(beanie);
      add(this.helmetCap, new THREE.TorusGeometry(0.131, 0.020, 8, 18), rigMat, 0, 0.044, 0, Math.PI / 2);
    }
    this.headGroup.add(this.helmetCap);
    this.upperBody.add(this.headGroup);

    // === ARTICULATED 2-SEGMENT LEGS ===
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.128, 0.85, 0);
      const thigh = tag(new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.26, 5, 10), pantsMat), 'LIMB');
      thigh.position.y = -0.19;
      hip.add(thigh);
      add(hip, cg.kneepad, vestMat, 0, -0.39, 0.055);
      if (side > 0) {
        add(hip, new THREE.BoxGeometry(0.185, 0.028, 0.185), vestMat, 0, -0.18, 0); // Thigh holster strap
        add(hip, cg.pouch, metalMat, 0.095, -0.18, 0.01);
      }

      const knee = new THREE.Group();
      knee.position.set(0, -0.40, 0);
      const shin = tag(new THREE.Mesh(new THREE.CapsuleGeometry(0.069, 0.26, 5, 10), pantsMat), 'LIMB');
      shin.position.y = -0.19;
      knee.add(shin);
      add(knee, cg.boot, bootMat, 0, -0.40, 0.05);
      hip.add(knee);
      this.root.add(hip);
      return { hip, knee };
    };
    this.leftLegRig = buildLeg(-1);
    this.rightLegRig = buildLeg(1);

    // === ARTICULATED ARMS WITH TIGHT CHEEK-WELD RIFLE SHOULDERING ===
    this.lArm = new THREE.Group();
    this.lArm.position.set(-0.245, 0.42, 0.04);
    this.lArm.rotation.set(-0.88, 0.46, 0.16);
    const lArmUpper = tag(add(this.lArm, new THREE.CapsuleGeometry(0.058, 0.21, 5, 8), this.armorMat, 0, -0.14, 0), 'LIMB');
    add(this.lArm, new THREE.CapsuleGeometry(0.050, 0.21, 5, 8), this.armorMat, 0.09, -0.31, 0.15, -0.78, 0, -0.46);
    add(this.lArm, new THREE.SphereGeometry(0.044, 8, 8), bootMat, 0.21, -0.37, 0.28);
    this.upperBody.add(this.lArm);

    this.rArm = new THREE.Group();
    this.rArm.position.set(0.24, 0.42, 0.03);
    this.rArm.rotation.set(-1.02, -0.16, -0.12);
    const rArmUpper = tag(add(this.rArm, new THREE.CapsuleGeometry(0.058, 0.21, 5, 8), this.armorMat, 0, -0.14, 0), 'LIMB');
    add(this.rArm, new THREE.CapsuleGeometry(0.050, 0.19, 5, 8), this.armorMat, -0.07, -0.30, 0.12, -0.68, 0, 0.28);
    add(this.rArm, new THREE.SphereGeometry(0.044, 8, 8), bootMat, -0.11, -0.38, 0.20);
    this.upperBody.add(this.rArm);

    // Authentic AK-74 / Krinkov / Tactical Rifle seated tightly into shoulder pocket!
    const gunGroup = new THREE.Group();
    gunGroup.position.set(0.118, 0.345, 0.32);
    gunGroup.rotation.set(0.02, -0.04, 0);
    add(gunGroup, new THREE.BoxGeometry(0.060, 0.088, 0.32), metalMat, 0, 0, 0);
    // Wooden AK handguard on insurgents, dark rail on Enforcer/HVT
    add(gunGroup, new THREE.BoxGeometry(0.056, 0.068, 0.22), this.spec.hasHelmet ? vestMat : woodGunMat, 0, 0.005, 0.23);
    add(gunGroup, new THREE.CylinderGeometry(0.015, 0.017, 0.46, 10), metalMat, 0, 0.018, 0.33, Math.PI / 2);
    // Curved extruded banana AK magazine!
    add(gunGroup, cg.curvedMag, this.spec.hasHelmet ? vestMat : woodGunMat, 0, -0.095, 0.08);
    // Buttstock tucked firmly into shoulder pocket
    add(gunGroup, new THREE.BoxGeometry(0.042, 0.085, 0.24), this.spec.hasHelmet ? vestMat : woodGunMat, 0, -0.016, -0.24);
    // Underbarrel tactical weapon light mount
    add(gunGroup, new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), metalMat, 0.032, 0.0, 0.34, Math.PI / 2);

    this.weaponLightLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.011, 8),
      new THREE.MeshBasicMaterial({ color: this.spec.isHVT ? 0xff5a42 : 0xfff0cc })
    );
    this.weaponLightLens.position.set(0.032, 0.0, 0.39);
    this.weaponLightLens.visible = this.weaponLightOn;
    gunGroup.add(this.weaponLightLens);

    this.muzzleFlashPos = new THREE.Vector3(0, 0.018, 0.59);
    this.muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 8, 8),
      new THREE.MeshBasicMaterial({
        color: 0xffc668,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
      })
    );
    this.muzzleFlash.position.copy(this.muzzleFlashPos);
    this.muzzleFlash.visible = false;
    gunGroup.add(this.muzzleFlash);

    // Smooth volumetric tactical weapon flashlight cone (zero hard polygon edge or rim ring!)
    const beamGeo = new THREE.ConeGeometry(0.68, 4.0, 28, 1, true);
    beamGeo.translate(0, -2.0, 0);
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color(this.spec.isHVT ? 0xff4c36 : 0xffe6bc) },
        uOpacity: { value: this.spec.isHVT ? 0.088 : 0.068 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float nearFade = 1.0 - smoothstep(0.72, 1.0, vUv.y);
          float farFade = smoothstep(0.0, 0.72, vUv.y);
          float edgeFade = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.6);
          float alpha = nearFade * farFade * edgeFade * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    this.weaponBeam = new THREE.Mesh(beamGeo, beamMat);
    this.weaponBeam.position.set(0.032, 0.0, 0.39);
    this.weaponBeam.visible = this.weaponLightOn;
    this.weaponBeam.userData.noAO = true;
    gunGroup.add(this.weaponBeam);

    this.upperBody.add(gunGroup);
    this.gunGroup = gunGroup;

    // Batch static character sub-parts per articulated joint (keeps hitMeshes & animated nodes intact!)
    mergeGroupMeshes(this.pelvis);
    mergeGroupMeshes(this.upperBody, new Set([torso, this.headGroup, this.lArm, this.rArm, gunGroup]));
    mergeGroupMeshes(this.helmetCap);
    mergeGroupMeshes(this.headGroup, new Set([skull, this.helmetCap]));
    mergeGroupMeshes(this.lArm, new Set([lArmUpper]));
    mergeGroupMeshes(this.rArm, new Set([rArmUpper]));
    mergeGroupMeshes(gunGroup, new Set([this.weaponLightLens, this.muzzleFlash, this.weaponBeam]));
  }

  setWeaponLight(on) {
    this.weaponLightOn = !!on;
    if (this.weaponBeam) this.weaponBeam.visible = this.alive && this.weaponLightOn;
    if (this.weaponLightLens) this.weaponLightLens.visible = this.alive && this.weaponLightOn;
  }

  animateStride(dt, speed, isMoving, targetCrouch = 0, targetLean = 0) {
    const lerpAmt = Math.min(1, dt * 8.5);
    this.crouchBlend = THREE.MathUtils.lerp(this.crouchBlend, targetCrouch, lerpAmt);
    this.leanBlend = THREE.MathUtils.lerp(this.leanBlend, targetLean, lerpAmt);
    const cb = this.crouchBlend;

    if (isMoving) {
      this.walkPhase += dt * speed * 2.5;
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);
      this.leftLegRig.hip.rotation.x = s * (0.56 - cb * 0.2) - cb * 0.65;
      this.leftLegRig.knee.rotation.x = Math.max(0, -c * 0.68) + cb * 0.95;
      this.rightLegRig.hip.rotation.x = -s * (0.56 - cb * 0.2) - cb * 0.50;
      this.rightLegRig.knee.rotation.x = Math.max(0, c * 0.68) + cb * 0.85;
      this.pelvis.position.y = 0.89 - cb * 0.24;
      this.upperBody.position.y = 0.96 - cb * 0.25 + Math.abs(c) * 0.028;
    } else {
      this.leftLegRig.hip.rotation.x = THREE.MathUtils.lerp(this.leftLegRig.hip.rotation.x, -cb * 0.72, lerpAmt);
      this.leftLegRig.knee.rotation.x = THREE.MathUtils.lerp(this.leftLegRig.knee.rotation.x, cb * 1.18, lerpAmt);
      this.rightLegRig.hip.rotation.x = THREE.MathUtils.lerp(this.rightLegRig.hip.rotation.x, -cb * 0.42, lerpAmt);
      this.rightLegRig.knee.rotation.x = THREE.MathUtils.lerp(this.rightLegRig.knee.rotation.x, cb * 0.82, lerpAmt);
      this.pelvis.position.y = THREE.MathUtils.lerp(this.pelvis.position.y, 0.89 - cb * 0.25, lerpAmt);
      this.upperBody.position.y = THREE.MathUtils.lerp(this.upperBody.position.y, 0.96 - cb * 0.26, lerpAmt);
    }

    this.leftLegRig.hip.position.y = 0.85 - cb * 0.24;
    this.rightLegRig.hip.position.y = 0.85 - cb * 0.24;
    this.upperBody.position.x = this.leanBlend * 0.16;
    this.upperBody.rotation.z = -this.leanBlend * 0.22;
  }

  getMuzzleWorldPos() {
    const p = new THREE.Vector3();
    this.muzzleFlash.getWorldPosition(p);
    return p;
  }

  applyDeceivePose(dt) {
    const target = this.deceiveState === 'FAKING' ? 1.0 : this.deceiveState === 'DRAWING' ? 0.25 : 0.0;
    const rate = this.deceiveState === 'DRAWING' ? 16.0 : 8.0;
    this.deceivePoseBlend = THREE.MathUtils.lerp(this.deceivePoseBlend, target, Math.min(1, dt * rate));
    const b = this.deceivePoseBlend;
    if (this.gunGroup) {
      this.gunGroup.rotation.x = b * 0.92; // Lower rifle down deceptively toward hip/floor
      this.gunGroup.position.y = 0.345 - b * 0.14;
    }
    if (this.lArm) {
      // Raise left arm upward in fake surrender gesture!
      this.lArm.rotation.x = THREE.MathUtils.lerp(-0.88, -2.55, b);
      this.lArm.rotation.z = THREE.MathUtils.lerp(0.16, 0.42, b);
    }
  }

  triggerDazzle(duration = 0.85) {
    this.dazzleTimer = Math.max(this.dazzleTimer, duration);
    this.dazzleCooldown = 9.5;
    this.fireTimer = Math.max(this.fireTimer, duration + 0.25);
  }

  applyDazzlePose(dt) {
    const active = this.dazzleTimer > 0;
    this.dazzleBlend = THREE.MathUtils.lerp(this.dazzleBlend, active ? 1.0 : 0.0, Math.min(1, dt * 12));
    const b = this.dazzleBlend;
    if (b > 0.01) {
      if (this.lArm) {
        this.lArm.rotation.x = THREE.MathUtils.lerp(-0.88, -2.25, b);
        this.lArm.rotation.z = THREE.MathUtils.lerp(0.16, -0.35, b);
      }
      if (this.headGroup) {
        this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, 0.42 * b, Math.min(1, dt * 10));
      }
    }
  }

  stun(duration = 4.6) {
    if (!this.alive || this.surrendered) return;
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.alerted = true;
    if (this.deceiveState === 'FAKING' || this.deceiveState === 'DRAWING') {
      this.deceiveState = 'HOSTILE';
    }
  }

  triggerSurrender() {
    if (!this.alive || this.surrendered) return false;
    this.surrendered = true;
    this.alerted = true;
    this.deceiveState = 'NONE';
    this.setWeaponLight(false);
    this.muzzleFlash.visible = false;
    if (this.gunGroup) this.gunGroup.visible = false;
    return true;
  }

  applySurrenderPose(dt) {
    this.surrenderBlend = THREE.MathUtils.lerp(this.surrenderBlend, 1.0, Math.min(1, dt * 6.5));
    const b = this.surrenderBlend;
    this.pelvis.position.y = THREE.MathUtils.lerp(this.pelvis.position.y, 0.44, Math.min(1, dt * 7));
    this.upperBody.position.y = THREE.MathUtils.lerp(this.upperBody.position.y, 0.51, Math.min(1, dt * 7));
    this.upperBody.rotation.x = THREE.MathUtils.lerp(this.upperBody.rotation.x, 0.12, Math.min(1, dt * 7));
    this.leftLegRig.hip.position.y = THREE.MathUtils.lerp(this.leftLegRig.hip.position.y, 0.42, Math.min(1, dt * 7));
    this.rightLegRig.hip.position.y = THREE.MathUtils.lerp(this.rightLegRig.hip.position.y, 0.42, Math.min(1, dt * 7));
    this.leftLegRig.hip.rotation.x = -1.25 * b;
    this.leftLegRig.knee.rotation.x = 1.55 * b;
    this.rightLegRig.hip.rotation.x = -1.25 * b;
    this.rightLegRig.knee.rotation.x = 1.55 * b;
    if (this.lArm) {
      this.lArm.rotation.set(-2.55 * b, 0.15, 0.35 * b);
    }
    if (this.rArm) {
      this.rArm.rotation.set(-2.55 * b, -0.15, -0.35 * b);
    }
  }

  takeDamage(amount, isHeadshot, hitDir, knockback = 5.0, hitzone = 'BODY') {
    if (!this.alive) return false;
    this.alerted = true;
    if (this.deceiveState === 'FAKING' || this.deceiveState === 'DRAWING') {
      this.deceiveState = 'HOSTILE';
    }
    this.hp -= amount;
    this.flinchTimer = isHeadshot ? 0.24 : 0.17;
    this.hitFlashTimer = 0.06;
    // Hit-zone directional stagger impulse
    if (hitzone === 'HEAD' || isHeadshot) {
      this.staggerPitch = -0.52;
      this.staggerYaw = (Math.random() - 0.5) * 0.28;
    } else if (hitzone === 'LIMB') {
      this.staggerPitch = -0.14;
      this.staggerYaw = (Math.random() > 0.5 ? 1 : -1) * 0.42;
    } else {
      this.staggerPitch = -0.28;
      this.staggerYaw = (Math.random() - 0.5) * 0.22;
    }
    this.armorMat.emissive.setHex(0x4a1610);
    this.armorMat.emissiveIntensity = 0.85;

    if (hitDir) {
      this.position.x += hitDir.x * 0.10;
      this.position.z += hitDir.z * 0.10;
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.deathTimer = 22.0; // Bodies remain cleanly on floorboards after room clear!
      this.deathProgress = 0;
      this.deathSettled = false;
      this.deathStyle = (isHeadshot || hitzone === 'HEAD')
        ? 'HEAD_SNAP'
        : (hitzone === 'LIMB')
        ? 'KNEE_BUCKLE'
        : 'CHEST_FOLD';
      this.wallSlump = false;
      this.wallSlumpChecked = false;
      this.muzzleFlash.visible = false;
      if (this.weaponBeam) this.weaponBeam.visible = false;
      if (this.weaponLightLens) this.weaponLightLens.visible = false;
      if (this.contactShadow) this.contactShadow.visible = false;

      const kb = Math.min(6.5, (knockback || 4.2) * (isHeadshot ? 1.05 : 0.8));
      const dir = hitDir ? hitDir.clone().setY(0).normalize() : new THREE.Vector3(0, 0, -1);
      if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
      this.fallDir.copy(dir);
      // Natural collapse direction: lean back away from bullet impact (head travels along fallDir)
      this.root.rotation.y = Math.atan2(-dir.x, -dir.z);
      this.fallPitchTarget = -Math.PI * 0.49;
      this.fallRollTarget = (Math.random() - 0.5) * 0.34;
      this.deathVel.set(dir.x * kb * 0.45, 0.75 + Math.min(1.1, kb * 0.14), dir.z * kb * 0.45);
      this.deathSpin.set(0, 0, (Math.random() - 0.5) * 0.9);

      // Pop helmet/beanie off on clean headshot!
      if (isHeadshot && this.helmetCap && this.helmetCap.parent) {
        const worldPos = new THREE.Vector3();
        this.helmetCap.getWorldPosition(worldPos);
        this.headGroup.remove(this.helmetCap);
        this.helmetCap.position.copy(worldPos);
        this.scene.add(this.helmetCap);
        this.poppedHelmet = this.helmetCap;
        this.helmetVel.set(
          dir.x * 3.8 + (Math.random() - 0.5) * 2.0,
          4.2 + Math.random() * 1.6,
          dir.z * 3.8 + (Math.random() - 0.5) * 2.0
        );
      }
      return true;
    }
    return false;
  }

  dispose() {
    this.scene.remove(this.root);
    if (this.poppedHelmet) this.scene.remove(this.poppedHelmet);
  }
}
