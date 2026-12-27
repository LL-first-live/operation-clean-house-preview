import * as THREE from 'three';
import { mergeGroupMeshes } from '../engine/MeshMerge.js';
import { getCharGeos } from './CharGeos.js';

// Task Force 141 Tier-1 SAS Teammates: Capt. John Price & Sgt. Kyle "Gaz" Garrick!
// High-detail articulated 2-segment rigs with authentic gear (Boonie hat + beard on Price,
// FAST helmet + 4-tube GPNVG-18s on Gaz, Crye JPC plate carriers, suppressed M4A1s,
// PEQ-15 green IR lasers, subtle helmet IR strobe, and tactical door/C4 breach stacking!)
export class SquadmateManager {
  constructor(scene, audio, textures = null) {
    this.scene = scene;
    this.audio = audio;
    this.textures = textures;
    this.mates = [];
    this.tracers = [];
    this.raycaster = new THREE.Raycaster();
    this._losBlockers = [];
    this._tmpDir = new THREE.Vector3();
    this.breachPushPhase = null; // '1F' | '3F' | null
    this.breachPushTimer = 0;
    this.strobeClock = 0;
    this.calledOutRooms = new Set();
    this.calloutCooldown = 0;
    this.squadOrder = 'FOLLOW'; // 'FOLLOW' | 'HOLD'
    this.holdPos = null;
    this.breachDoorOrder = null;
    this.breachDoorWeapons = null;
    this.breachDoorTimer = 0;
  }

  triggerSignal(mateIdx, type, duration = 1.35) {
    const m = this.mates[mateIdx];
    if (!m) return;
    m.signalType = type;
    m.signalTimer = duration;
    m.signalDuration = duration;
  }

  toggleHoldOrder(playerPos) {
    if (this.squadOrder === 'HOLD') {
      this.squadOrder = 'FOLLOW';
      this.holdPos = null;
      this.triggerSignal(0, 'POINT_FORWARD', 1.25);
      this.triggerSignal(1, 'POINT_FORWARD', 1.25);
    } else {
      this.squadOrder = 'HOLD';
      this.holdPos = playerPos.clone();
      this.breachDoorOrder = null;
      this.triggerSignal(0, 'HOLD_FIST', 1.45);
      this.triggerSignal(1, 'LOW_PALM', 1.25);
    }
    return this.squadOrder;
  }

  commandDoorBreach(door, safehouse, weapons) {
    if (!door || door.isBreachC4) return false;
    this.squadOrder = 'FOLLOW';
    this.holdPos = null;
    this.breachDoorOrder = door;
    this.breachDoorWeapons = weapons;
    this.breachDoorTimer = 0.85;
    this.triggerSignal(0, 'POINT_FORWARD', 1.45);
    this.triggerSignal(1, 'LOW_PALM', 0.9);
    return true;
  }

  _animateHandSignal(m, dt, timeSec) {
    if (!m.lArm) return;
    let tx = -0.88, ty = 0.46, tz = 0.16;
    if (m.signalTimer > 0 && m.signalType) {
      m.signalTimer = Math.max(0, m.signalTimer - dt);
      const t = 1 - m.signalTimer / Math.max(0.01, m.signalDuration);
      if (m.signalType === 'HOLD_FIST') {
        tx = -2.55; ty = 0.15; tz = 0.25;
      } else if (m.signalType === 'POINT_FORWARD') {
        const jab = Math.sin(t * Math.PI * 2.0) * 0.12;
        tx = -1.62 + jab; ty = 0.08; tz = 0.05;
      } else if (m.signalType === 'LOW_PALM') {
        const wave = Math.sin(t * Math.PI * 4.0) * 0.28;
        tx = -0.84 + wave; ty = 0.18; tz = 0.20;
      } else if (m.signalType === 'COUNTDOWN') {
        tx = -2.45 + Math.sin(t * Math.PI * 6.0) * 0.16; ty = 0.12; tz = 0.22;
      }
      if (m.signalTimer <= 0) m.signalType = null;
    } else if (timeSec !== undefined) {
      tx += Math.sin(timeSec * 1.4) * 0.025;
    }
    const r = Math.min(1, dt * 11);
    m.lArm.rotation.x = THREE.MathUtils.lerp(m.lArm.rotation.x, tx, r);
    m.lArm.rotation.y = THREE.MathUtils.lerp(m.lArm.rotation.y, ty, r);
    m.lArm.rotation.z = THREE.MathUtils.lerp(m.lArm.rotation.z, tz, r);
  }

  updateLobbyIdle(dt, timeSec) {
    this.mates.forEach((m, idx) => {
      // Face door/alley naturally and breathe calmly in the London rain
      m.root.rotation.y = THREE.MathUtils.lerp(m.root.rotation.y, idx === 0 ? 0.35 : -0.35, Math.min(1, dt * 3));
      m.torso.position.y = 0.96 + Math.sin(timeSec * 1.65 + idx * 1.2) * 0.014;
      if (m.head) {
        m.head.rotation.y = Math.sin(timeSec * 0.52 + idx * 2.1) * 0.22;
      }
      if (m.signalTimer <= 0) {
        m.idleSignalTimer -= dt;
        if (m.idleSignalTimer <= 0) {
          m.idleSignalTimer = 4.2 + Math.random() * 3.8;
          const opts = ['HOLD_FIST', 'POINT_FORWARD', 'LOW_PALM'];
          this.triggerSignal(idx, opts[Math.floor(Math.random() * opts.length)], 1.25);
        }
      }
      this._animateHandSignal(m, dt, timeSec);
    });
  }

  triggerBreachPush(phase) {
    this.breachPushPhase = phase;
    this.breachPushTimer = phase === '3F' ? 6.0 : 4.8;
  }

  spawnSquad() {
    this.clear();
    this.breachPushPhase = null;
    this.breachPushTimer = 0;
    this.calledOutRooms.clear();
    this.calloutCooldown = 0;
    this.squadOrder = 'FOLLOW';
    this.holdPos = null;
    this.breachDoorOrder = null;
    this.breachDoorWeapons = null;
    this.breachDoorTimer = 0;
    const specs = [
      {
        name: 'CAPT. PRICE',
        callsign: '普莱斯上尉',
        start: new THREE.Vector3(-1.22, 0, 4.55),
        boonie: true,
        uniformColor: 0x4b5a46, // Classic SAS olive field jacket (legible under flashlight & tungsten!)
        strobeOffset: 0.0,
      },
      {
        name: 'SGT. GAZ',
        callsign: '加兹',
        start: new THREE.Vector3(1.22, 0, 4.55),
        boonie: false,
        uniformColor: 0x3e4c5c, // London CTSFO/SAS slate tactical jacket
        strobeOffset: 0.72,
      },
    ];
    for (const s of specs) {
      this.mates.push(this._createMate(s));
    }
  }

  _createMate(spec) {
    const root = new THREE.Group();
    root.position.copy(spec.start);

    const cache = this.textures ? this.textures.cache : null;
    const fab = cache ? cache.fabric : null;
    const poly = cache ? cache.polymer : null;
    const gm = cache ? cache.gunmetal : null;

    const uniformMat = new THREE.MeshStandardMaterial({
      map: fab ? fab.map : null,
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      color: spec.uniformColor,
      roughness: 0.86,
      metalness: 0.05,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      map: fab ? fab.map : null,
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(1.0, 1.0),
      color: 0x252b33,
      roughness: 0.90,
      metalness: 0.04,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      map: poly ? poly.map : null,
      normalMap: poly ? poly.normalMap : null,
      normalScale: new THREE.Vector2(1.05, 1.05),
      color: 0x1b2028,
      roughness: 0.76,
      metalness: 0.16,
    });
    const tanMat = new THREE.MeshStandardMaterial({
      map: fab ? fab.map : null,
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: 0x6b5d49,
      roughness: 0.84,
      metalness: 0.08,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      map: gm ? gm.map : null,
      normalMap: gm ? gm.normalMap : null,
      normalScale: new THREE.Vector2(0.75, 0.75),
      color: 0x232a34,
      roughness: 0.34,
      metalness: 0.86,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      normalMap: poly ? poly.normalMap : null,
      normalScale: new THREE.Vector2(0.8, 0.8),
      color: 0x14171c,
      roughness: 0.86,
      metalness: 0.12,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: spec.boonie ? 0xb58d72 : 0x7a543c, roughness: 0.76 });
    const beardMat = new THREE.MeshStandardMaterial({
      normalMap: fab ? fab.normalMap : null,
      normalScale: new THREE.Vector2(0.9, 0.9),
      color: 0x3b2a1e,
      roughness: 0.94,
    });
    const nvgGlowMat = new THREE.MeshStandardMaterial({
      color: 0x161b1f,
      emissive: 0x28eb84,
      emissiveIntensity: 0.0, // Strictly dark matte optics until NVGs flip down!
      roughness: 0.16,
      metalness: 0.55,
    });
    const strobeMat = new THREE.MeshBasicMaterial({ color: 0x252c34 });
    const strobeHaloMat = new THREE.SpriteMaterial({
      map: cache ? cache.smokeParticle : null,
      color: 0x9effdb,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const add = (p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = false; // Keep shadow map razor fast!
      mesh.receiveShadow = true;
      p.add(mesh);
      return mesh;
    };

    // Grounded Contact AO disc beneath boots
    if (cache && cache.aoShadow) {
      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.94, 0.94),
        new THREE.MeshBasicMaterial({
          map: cache.aoShadow,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.014;
      root.add(sh);
    }

    // === PELVIS & TACTICAL BELT ===
    const cg = getCharGeos();
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.89, 0);
    root.add(pelvis);
    add(pelvis, cg.pelvisBelt, pantsMat, 0, 0, 0);
    add(pelvis, new THREE.BoxGeometry(0.40, 0.064, 0.28), vestMat, 0, 0.032, 0);
    add(pelvis, new THREE.BoxGeometry(0.062, 0.052, 0.03), metalMat, 0, 0.032, 0.145);
    add(pelvis, cg.pouch, metalMat, 0.21, -0.05, 0.03);

    // === ARTICULATED 2-SEGMENT LEGS ===
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.13, 0.85, 0);
      add(hip, new THREE.CapsuleGeometry(0.086, 0.26, 5, 10), pantsMat, 0, -0.19, 0);
      add(hip, cg.kneepad, vestMat, 0, -0.39, 0.058);

      const knee = new THREE.Group();
      knee.position.set(0, -0.40, 0);
      add(knee, new THREE.CapsuleGeometry(0.071, 0.26, 5, 10), pantsMat, 0, -0.19, 0);
      add(knee, cg.boot, bootMat, 0, -0.40, 0.052);
      hip.add(knee);
      root.add(hip);
      return { hip, knee };
    };
    const leftLegRig = buildLeg(-1);
    const rightLegRig = buildLeg(1);

    // === UPPER TORSO + SCULPTED CRYE JPC PLATE CARRIER ===
    const torso = new THREE.Group();
    torso.position.y = 0.96;
    root.add(torso);

    const chest = add(torso, new THREE.CapsuleGeometry(0.20, 0.35, 6, 14), uniformMat, 0, 0.28, 0);
    chest.scale.set(1.22, 1.0, 0.76);
    add(torso, cg.plateCarrier, vestMat, 0, 0.29, 0.01);
    for (let row = 0; row < 3; row++) {
      add(torso, new THREE.BoxGeometry(0.28, 0.020, 0.016), tanMat, 0, 0.33 + row * 0.042, 0.154);
    }
    for (const mx of [-0.096, 0, 0.096]) {
      add(torso, cg.pouch, tanMat, mx, 0.18, 0.156);
    }
    // Tactical Radio + Whip Antenna + Coiled PTT Handset Wire + Rear Hydration Pack
    add(torso, new THREE.BoxGeometry(0.070, 0.145, 0.052), metalMat, -0.20, 0.30, -0.105);
    add(torso, new THREE.CylinderGeometry(0.0045, 0.007, 0.46, 6), metalMat, -0.20, 0.58, -0.125, -0.14);
    add(torso, new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), metalMat, -0.15, 0.44, 0.135, 0.28, 0, -0.32);
    // Slim rear pack & tight shoulder caps
    add(torso, new THREE.BoxGeometry(0.24, 0.31, 0.10), vestMat, 0, 0.29, -0.165);
    for (const sx of [-0.228, 0.228]) {
      const sh = add(torso, new THREE.CapsuleGeometry(0.072, 0.09, 5, 10), uniformMat, sx, 0.425, 0, 0, 0, sx > 0 ? -0.28 : 0.28);
      sh.scale.set(0.92, 1.0, 0.88);
    }

    // === HEAD: TIGHT PROPORTIONED CAPT. PRICE OR SGT. GAZ + MS2000 IR STROBE ===
    add(torso, new THREE.CylinderGeometry(0.058, 0.072, 0.12, 12), skinMat, 0, 0.55, 0.015);
    const head = new THREE.Group();
    head.position.set(0, 0.668, 0.032);
    head.rotation.set(0.06, 0, -0.07); // Cheek-weld head cant!
    const skull = add(head, new THREE.SphereGeometry(0.130, 16, 14), skinMat);
    skull.scale.set(0.90, 1.07, 0.98);
    // Recessed shaded brow ridge, nose bridge & matte dark tactical eyewear (no protruding dot eyes!)
    const browShadeMat = new THREE.MeshStandardMaterial({ color: 0x2e211a, roughness: 0.92 });
    const glassesMat = new THREE.MeshStandardMaterial({ color: 0x151a20, roughness: 0.16, metalness: 0.78 });
    add(head, new THREE.BoxGeometry(0.138, 0.018, 0.044), browShadeMat, 0, 0.038, 0.104);
    add(head, new THREE.BoxGeometry(0.124, 0.022, 0.026), browShadeMat, 0, 0.016, 0.108);
    add(head, new THREE.BoxGeometry(0.024, 0.042, 0.032), skinMat, 0, -0.004, 0.118);

    const nvgGroup = new THREE.Group();
    let strobeCore;
    let strobeHalo;
    if (spec.boonie) {
      // Capt. Price sculpted beard + mustache + tapered angled SAS boonie hat!
      const beard = add(head, cg.beard, beardMat, 0, -0.054, 0.050);
      beard.scale.set(0.86, 0.64, 0.66);
      add(head, new THREE.BoxGeometry(0.098, 0.024, 0.040), beardMat, 0, -0.018, 0.116);
      add(head, new THREE.CylinderGeometry(0.122, 0.140, 0.088, 18), uniformMat, 0, 0.092, 0);
      // Tapered drooping cloth boonie brim instead of flat disc
      const brim = add(head, new THREE.ConeGeometry(0.215, 0.048, 22, 1, true), uniformMat, 0, 0.054, 0);
      brim.material = uniformMat.clone();
      brim.material.side = THREE.DoubleSide;
      // Discreet MS2000 IR IFF strobe on top-rear of hat
      strobeCore = add(head, new THREE.BoxGeometry(0.032, 0.014, 0.032), strobeMat, 0, 0.142, -0.02);
      strobeCore.castShadow = false;
      strobeHalo = new THREE.Sprite(strobeHaloMat);
      strobeHalo.position.set(0, 0.158, -0.02);
      strobeHalo.scale.setScalar(0.26);
      head.add(strobeHalo);
    } else {
      // Sgt. Gaz FAST ballistic helmet + dark wrap-around eyewear + sculpted Peltor ComTacs
      add(head, new THREE.BoxGeometry(0.148, 0.032, 0.032), glassesMat, 0, 0.018, 0.116);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.152, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
        vestMat
      );
      dome.position.y = 0.022;
      dome.castShadow = true;
      head.add(dome);
      for (const ex of [-0.142, 0.142]) {
        add(head, cg.earcup, tanMat, ex, -0.005, -0.008);
        add(head, new THREE.BoxGeometry(0.014, 0.022, 0.13), metalMat, ex * 1.06, 0.042, 0.01);
      }
      // Rear NVG battery counterweight pack on Gaz's FAST helmet
      add(head, new THREE.BoxGeometry(0.090, 0.052, 0.038), vestMat, 0, 0.055, -0.144);
      strobeCore = add(head, new THREE.BoxGeometry(0.034, 0.015, 0.034), strobeMat, 0, 0.180, -0.025);
      strobeCore.castShadow = false;
      strobeHalo = new THREE.Sprite(strobeHaloMat);
      strobeHalo.position.set(0, 0.194, -0.025);
      strobeHalo.scale.setScalar(0.28);
      head.add(strobeHalo);
    }

    // 4-Tube GPNVG-18 Panoramic NVG Rig (tilts down over eyes when NVGs go active!)
    nvgGroup.position.set(0, 0.070, 0.150);
    add(nvgGroup, new THREE.BoxGeometry(0.054, 0.048, 0.040), metalMat, 0, 0.018, -0.008);
    const nvgLenses = [];
    for (const nx of [-0.078, -0.027, 0.027, 0.078]) {
      add(nvgGroup, new THREE.CylinderGeometry(0.018, 0.020, 0.088, 10), metalMat, nx, -0.018, 0.030, Math.PI / 2);
      const lens = add(nvgGroup, new THREE.CircleGeometry(0.015, 10), nvgGlowMat, nx, -0.018, 0.076);
      lens.castShadow = false;
      nvgLenses.push(lens);
    }
    head.add(nvgGroup);
    torso.add(head);

    // === ARTICULATED ARMS WITH CHEEK-WELD SUPPRESSED M4A1 SOPMOD + PEQ-15 IR LASER ===
    const lArm = new THREE.Group();
    lArm.position.set(-0.245, 0.42, 0.04);
    lArm.rotation.set(-0.88, 0.46, 0.16);
    add(lArm, new THREE.CapsuleGeometry(0.058, 0.21, 5, 8), uniformMat, 0, -0.14, 0);
    add(lArm, new THREE.CapsuleGeometry(0.050, 0.21, 5, 8), uniformMat, 0.09, -0.31, 0.15, -0.78, 0, -0.46);
    add(lArm, new THREE.SphereGeometry(0.044, 8, 8), bootMat, 0.21, -0.37, 0.28);
    torso.add(lArm);

    const rArm = new THREE.Group();
    rArm.position.set(0.24, 0.42, 0.03);
    rArm.rotation.set(-1.02, -0.16, -0.12);
    add(rArm, new THREE.CapsuleGeometry(0.058, 0.21, 5, 8), uniformMat, 0, -0.14, 0);
    add(rArm, new THREE.CapsuleGeometry(0.050, 0.19, 5, 8), uniformMat, -0.07, -0.30, 0.12, -0.68, 0, 0.28);
    add(rArm, new THREE.SphereGeometry(0.044, 8, 8), bootMat, -0.11, -0.38, 0.20);
    torso.add(rArm);

    // Detailed Suppressed M4A1 Rifle tucked cleanly against shoulder pocket!
    const gun = new THREE.Group();
    gun.position.set(0.118, 0.345, 0.32);
    gun.rotation.set(0.02, -0.04, 0);
    add(gun, new THREE.BoxGeometry(0.062, 0.090, 0.32), metalMat, 0, 0, 0);
    add(gun, new THREE.BoxGeometry(0.052, 0.068, 0.25), vestMat, 0, 0.008, 0.24); // M-LOK handguard
    add(gun, new THREE.CylinderGeometry(0.020, 0.020, 0.23, 12), vestMat, 0, 0.012, 0.47, Math.PI / 2); // Suppressor!
    add(gun, new THREE.BoxGeometry(0.038, 0.155, 0.062), tanMat, 0, -0.096, 0.075, 0.16); // PMAG
    add(gun, new THREE.BoxGeometry(0.046, 0.052, 0.090), metalMat, 0, 0.070, 0.02); // EOTech optic
    add(gun, new THREE.BoxGeometry(0.044, 0.082, 0.23), vestMat, 0, -0.016, -0.24); // Crane stock

    const muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe09c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    muzzleFlash.position.set(0, 0.012, 0.61);
    muzzleFlash.visible = false;
    gun.add(muzzleFlash);

    // Crisp PEQ-15 Green Tactical IR Laser Beam (razor-sharp when NVG is active!)
    const laser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0026, 0.0026, 5.4, 6),
      new THREE.MeshBasicMaterial({
        color: 0x62ffa8,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    laser.rotation.x = Math.PI / 2;
    laser.position.set(0.030, 0.028, 3.02);
    laser.visible = false; // Only visible under NVGs!
    gun.add(laser);

    const beamGeo = new THREE.ConeGeometry(0.55, 3.2, 12, 1, true);
    beamGeo.translate(0, -1.6, 0);
    beamGeo.rotateX(-Math.PI / 2);
    const flashlightCone = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffecd0,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flashlightCone.position.set(0.03, 0.0, 0.54);
    flashlightCone.visible = false; // Permanently hidden — eliminates sharp triangular cone artifacts!
    gun.add(flashlightCone);

    torso.add(gun);
    mergeGroupMeshes(pelvis);
    mergeGroupMeshes(torso, new Set([head, lArm, rArm, gun]));
    mergeGroupMeshes(head, new Set([nvgGroup, strobeCore, strobeHalo]));
    mergeGroupMeshes(nvgGroup, new Set(nvgLenses));
    mergeGroupMeshes(lArm);
    mergeGroupMeshes(rArm);
    mergeGroupMeshes(gun, new Set([muzzleFlash, laser, flashlightCone]));
    this.scene.add(root);

    return {
      spec,
      root,
      pelvis,
      torso,
      head,
      lArm,
      nvgGroup,
      nvgGlowMat,
      strobeMat,
      strobeHalo,
      position: root.position,
      leftLegRig,
      rightLegRig,
      muzzleFlash,
      laser,
      flashlightCone,
      crouchBlend: 0,
      walkPhase: Math.random() * 6,
      fireCooldown: 0.65 + Math.random() * 0.5,
      muzzleTimer: 0,
      losTimer: 0,
      cachedTarget: null,
      signalType: null,
      signalTimer: 0,
      signalDuration: 0,
      idleSignalTimer: 3.2 + (spec.boonie ? 0 : 2.6),
      floorStuckTimer: 0,
    };
  }

  clear() {
    for (const m of this.mates) this.scene.remove(m.root);
    for (const t of this.tracers) this.scene.remove(t.mesh);
    this.mates = [];
    this.tracers = [];
  }

  update(dt, player, safehouse, enemyManager, nvgActive, onMateKill, onCallout = null) {
    if (this.mates.length === 0) return;

    this.strobeClock += dt;
    if (this.calloutCooldown > 0) this.calloutCooldown -= dt;
    if (this.breachPushTimer > 0) {
      this.breachPushTimer = Math.max(0, this.breachPushTimer - dt);
      if (this.breachPushTimer <= 0) this.breachPushPhase = null;
    }

    const playerFloorY = player.position.y < -1.2 ? -3.20 : player.position.y > 5.5 ? 6.9 : player.position.y > 2.2 ? 3.45 : 0.0;
    const frontDoorRef = safehouse.frontDoor || safehouse.doors[0];
    const frontDoorState = frontDoorRef?.state || 'CLOSED';
    const frontDoorOpen = frontDoorState === 'OPEN';
    const breachDoorState = safehouse.breachDoor?.state || 'CLOSED';
    const breachDoorClosed = safehouse.breachDoor && breachDoorState !== 'BREACHED';

    this.mates.forEach((m, idx) => {
      if (m.muzzleTimer > 0) {
        m.muzzleTimer -= dt;
        if (m.muzzleTimer <= 0) m.muzzleFlash.visible = false;
      }

      // Flip squadmates' GPNVG-18s down & reveal crisp IR PEQ-15 laser + pulsing MS2000 IR IFF strobe ONLY under NVGs!
      const targetNvgRot = nvgActive ? 0.0 : -0.78;
      m.nvgGroup.rotation.x = THREE.MathUtils.lerp(m.nvgGroup.rotation.x, targetNvgRot, Math.min(1, dt * 8));
      m.nvgGlowMat.emissiveIntensity = nvgActive ? 2.4 : 0.15;
      m.laser.visible = nvgActive;
      m.laser.material.opacity = 0.88;
      m.flashlightCone.visible = false;

      // Authentic military double-pulse IR strobe glint visible through GPNVG-18 tubes!
      if (nvgActive) {
        const cycle = (this.strobeClock + m.spec.strobeOffset) % 1.65;
        const pulseOn = (cycle < 0.085) || (cycle > 0.19 && cycle < 0.275);
        m.strobeMat.color.setHex(pulseOn ? 0xeafff4 : 0x2a664c);
        m.strobeHalo.material.opacity = pulseOn ? 0.92 : 0.08;
        m.strobeHalo.scale.setScalar(pulseOn ? 0.36 : 0.14);
      } else {
        m.strobeMat.color.setHex(0x232a32);
        m.strobeHalo.material.opacity = 0;
      }

      m.fireCooldown = Math.max(0, m.fireCooldown - dt);

      // Tight CQB Tactical Stacking & Synchronized Breach Push Waypoints:
      // 1. Tight Alley Stack-Up hugging brick jambs outside 1F front entry
      // 2. Synchronized 1F Foyer Entry Push (Price cuts left, Gaz slices right)
      // 3. Tight 3F East Wall Stack-Up beside armored door + crouch/brace on C4 PLANTING
      // 4. Synchronized 3F War Room Breach Push through C4 smoke
      // 5. Tight bounding overwatch behind/flanking player inside rooms
      let target;
      let forcedLookAt = null;
      let wantCrouch = false;
      const f1Alive = enemyManager.getFloorAliveCount(1);
      const f2Alive = enemyManager.getFloorAliveCount(2);

      if (!frontDoorOpen && player.position.z > 3.6 && playerFloorY < 1.5 && !this.breachDoorOrder) {
        target = new THREE.Vector3(idx === 0 ? -1.22 : 1.22, 0, 4.55);
        forcedLookAt = new THREE.Vector3(0, 1.35, 3.6);
        wantCrouch = frontDoorState === 'PEEKED';
      } else if (this.breachDoorOrder) {
        const dPos = this.breachDoorOrder.center;
        if (idx === 1) {
          // Gaz sprints straight to door and violently kicks it open!
          target = new THREE.Vector3(dPos.x, playerFloorY, dPos.z + (this.breachDoorOrder.axis === 'x' ? 0.85 : 0));
          forcedLookAt = dPos.clone();
          this.breachDoorTimer -= dt;
          if (m.position.distanceTo(new THREE.Vector3(dPos.x, playerFloorY, dPos.z)) < 1.65 || this.breachDoorTimer <= 0) {
            const dRef = this.breachDoorOrder;
            this.breachDoorOrder = null;
            safehouse.openDoor(dRef, true);
            this.audio.playWoodSplinter(true, dRef.center);
            if (this.breachDoorWeapons) {
              this.breachDoorWeapons.spawnSparks(dRef.center, new THREE.Vector3(0, 0, -1), 0x9c6e42, 16, 6.4, true);
              this.breachDoorWeapons.spawnFloorDebris(dRef.center, new THREE.Vector3(0, 0.2, -1), 'wood', 10, 4.6);
            }
            this.triggerBreachPush(dRef === frontDoorRef ? '1F' : '3F');
          }
        } else {
          // Price holds tight flank covering breach lane!
          target = new THREE.Vector3(dPos.x - 1.15, playerFloorY, dPos.z + 1.1);
          forcedLookAt = dPos.clone();
        }
      } else if (this.squadOrder === 'HOLD' && this.holdPos) {
        const hFlank = idx === 0 ? -1.1 : 1.1;
        target = new THREE.Vector3(
          THREE.MathUtils.clamp(this.holdPos.x + hFlank, -6.4, 6.4),
          this.holdPos.y > 5.5 ? 6.9 : this.holdPos.y > 2.2 ? 3.45 : 0.0,
          THREE.MathUtils.clamp(this.holdPos.z + 0.5, -8.8, 11.2)
        );
        wantCrouch = true;
      } else if (this.breachPushPhase === '1F' && playerFloorY < 1.5) {
        if (player.position.z > 3.6) {
          // Player still outside doorway: stack tight & cover directly INTO the foyer, never stare at brick wall!
          target = idx === 0
            ? new THREE.Vector3(-1.15, 0, 3.15)
            : new THREE.Vector3(1.15, 0, 3.15);
          forcedLookAt = new THREE.Vector3(0, 1.35, 0.5);
        } else {
          target = idx === 0
            ? new THREE.Vector3(-1.35, 0, 2.15)
            : new THREE.Vector3(1.45, 0, 2.10);
          forcedLookAt = idx === 0
            ? new THREE.Vector3(-2.0, 1.2, -0.8)
            : new THREE.Vector3(1.8, 1.2, -2.5);
        }
      } else if (playerFloorY < 1.5 && f1Alive === 0 && player.position.z < 3.4) {
        // 1F clear -> naturally stage beside west stairs for 2F push!
        target = new THREE.Vector3(idx === 0 ? -5.1 : -3.8, 0, idx === 0 ? 1.85 : 1.35);
        forcedLookAt = new THREE.Vector3(-5.9, 1.8, -1.8);
      } else if (playerFloorY > 2.2 && playerFloorY < 5.5 && f2Alive === 0) {
        // 2F clear -> naturally stage beside east stairs for 3F ascent!
        target = new THREE.Vector3(idx === 0 ? 4.95 : 3.9, 3.45, idx === 0 ? -3.8 : -2.6);
        forcedLookAt = new THREE.Vector3(5.9, 5.2, -1.2);
      } else if (playerFloorY > 5.5 && breachDoorClosed && player.position.x > 1.2) {
        const planting = breachDoorState === 'PLANTING';
        target = new THREE.Vector3(planting ? 2.25 : 2.12, 6.9, idx === 0 ? -1.15 : -3.85);
        forcedLookAt = planting
          ? new THREE.Vector3(3.6, 7.6, idx === 0 ? -0.4 : -4.6) // Brace head away from C4 blast!
          : new THREE.Vector3(1.4, 8.1, -2.5);
        wantCrouch = planting;
      } else if (this.breachPushPhase === '3F' && playerFloorY > 5.5) {
        target = idx === 0
          ? new THREE.Vector3(-0.35, 6.9, -1.15)
          : new THREE.Vector3(-0.45, 6.9, -4.15);
        forcedLookAt = idx === 0
          ? new THREE.Vector3(-4.2, 8.0, 0.8)
          : new THREE.Vector3(-3.2, 8.0, -7.8);
      } else {
        const flankX = idx === 0 ? -1.45 : 1.45;
        const backZ = idx === 0 ? 1.75 : 2.25;
        target = new THREE.Vector3(
          THREE.MathUtils.clamp(player.position.x + flankX, -6.4, 6.4),
          playerFloorY,
          THREE.MathUtils.clamp(player.position.z + backZ, -8.8, 11.2)
        );
      }

      // Personal-space yield so Price & Gaz never body-block doorways or trap player in narrow hallways!
      const pDx = m.position.x - player.position.x;
      const pDz = m.position.z - player.position.z;
      const pDistSq = pDx * pDx + pDz * pDz;
      if (pDistSq < 0.85 * 0.85 && pDistSq > 0.0001) {
        const pRightX = Math.cos(player.yaw);
        const pRightZ = -Math.sin(player.yaw);
        const sideSign = idx === 0 ? -1 : 1;
        target.x += pRightX * sideSign * 0.95;
        target.z += pRightZ * sideSign * 0.95;
      }

      // Smooth Staircase Navigation across floors (ZERO visible instant teleportation!)
      const mateFloor = m.position.y < -1.2 ? 0 : m.position.y > 5.5 ? 3 : m.position.y > 2.2 ? 2 : 1;
      const pFloor = playerFloorY < -1.2 ? 0 : playerFloorY > 5.5 ? 3 : playerFloorY > 2.2 ? 2 : 1;
      if (Math.abs(m.position.y - playerFloorY) > 1.4 && mateFloor !== pFloor) {
        m.floorStuckTimer = (m.floorStuckTimer || 0) + dt;
        const goingUp = pFloor > mateFloor;
        if (mateFloor === 0 && goingUp) {
          target = m.position.z < -9.2 ? new THREE.Vector3(-7.05, -3.20, -10.8) : new THREE.Vector3(-7.05, 0.0, -6.4);
          if (Math.hypot(m.position.x + 7.05, m.position.z + 10.8) < 1.2) target = new THREE.Vector3(-7.05, 0.0, -6.4);
        } else if (mateFloor === 1 && !goingUp) {
          target = m.position.z > -7.2 ? new THREE.Vector3(-7.05, 0.0, -6.5) : new THREE.Vector3(-7.05, -3.20, -11.4);
          if (Math.hypot(m.position.x + 7.05, m.position.z + 6.5) < 1.2) target = new THREE.Vector3(-7.05, -3.20, -11.4);
        } else if (mateFloor === 1 && goingUp) {
          target = m.position.z > 2.0 ? new THREE.Vector3(-7.05, 0.0, 2.5) : new THREE.Vector3(-7.05, 3.45, -2.9);
          if (Math.hypot(m.position.x + 7.05, m.position.z - 2.5) < 1.3) target = new THREE.Vector3(-7.05, 3.45, -2.9);
        } else if (mateFloor === 2 && !goingUp) {
          target = m.position.z < -2.1 ? new THREE.Vector3(-7.05, 3.45, -2.8) : new THREE.Vector3(-7.05, 0.0, 2.6);
          if (Math.hypot(m.position.x + 7.05, m.position.z + 2.8) < 1.3) target = new THREE.Vector3(-7.05, 0.0, 2.6);
        } else if (mateFloor === 2 && goingUp) {
          target = m.position.z < -2.0 ? new THREE.Vector3(7.05, 3.45, -2.7) : new THREE.Vector3(7.05, 6.90, 2.6);
          if (Math.hypot(m.position.x - 7.05, m.position.z + 2.7) < 1.3) target = new THREE.Vector3(7.05, 6.90, 2.6);
        } else if (mateFloor === 3 && !goingUp) {
          target = m.position.z > 2.0 ? new THREE.Vector3(7.05, 6.90, 2.5) : new THREE.Vector3(7.05, 3.45, -2.9);
          if (Math.hypot(m.position.x - 7.05, m.position.z - 2.5) < 1.3) target = new THREE.Vector3(7.05, 3.45, -2.9);
        }
        // Discreet off-camera catch-up ONLY if truly stuck > 4.5s AND strictly behind player view!
        if (m.floorStuckTimer > 4.5) {
          const pFwdX = -Math.sin(player.yaw);
          const pFwdZ = -Math.cos(player.yaw);
          const candX = THREE.MathUtils.clamp(player.position.x - pFwdX * 3.4 + (idx === 0 ? -0.9 : 0.9), -6.4, 6.4);
          const candZ = THREE.MathUtils.clamp(player.position.z - pFwdZ * 3.4, -10.5, 3.2);
          const dX = candX - player.position.x;
          const dZ = candZ - player.position.z;
          const dLen = Math.hypot(dX, dZ);
          const dot = dLen > 0.1 ? (dX * pFwdX + dZ * pFwdZ) / dLen : 1;
          if (dot < -0.35 && dLen > 3.0) {
            m.position.set(candX, playerFloorY, candZ);
            m.floorStuckTimer = 0;
          }
        }
      } else {
        m.floorStuckTimer = 0;
      }

      const toTarget = new THREE.Vector3(target.x - m.position.x, 0, target.z - m.position.z);
      const dist = toTarget.length();
      const l = Math.min(1, dt * 9);
      m.crouchBlend = THREE.MathUtils.lerp(m.crouchBlend, wantCrouch ? 1 : 0, l);
      const cb = m.crouchBlend;

      if (dist > 0.35) {
        toTarget.normalize();
        const spd = Math.min(4.8, dist * 2.4);
        m.position.x += toTarget.x * spd * dt;
        m.position.z += toTarget.z * spd * dt;
        safehouse.resolveHorizontalCollision(m.position, 0.38, m.position.y, 1.8);
        const { groundY } = safehouse.getGroundHeight(m.position.x, m.position.z, m.position.y);
        m.position.y = THREE.MathUtils.lerp(m.position.y, groundY, Math.min(1, dt * 10));

        m.walkPhase += dt * spd * 2.5;
        const s = Math.sin(m.walkPhase);
        const c = Math.cos(m.walkPhase);
        m.leftLegRig.hip.rotation.x = s * 0.54 - cb * 0.55;
        m.leftLegRig.knee.rotation.x = Math.max(0, -c * 0.70) + cb * 0.85;
        m.rightLegRig.hip.rotation.x = -s * 0.54 - cb * 0.45;
        m.rightLegRig.knee.rotation.x = Math.max(0, c * 0.70) + cb * 0.75;
        m.pelvis.position.y = 0.89 - cb * 0.22;
        m.torso.position.y = 0.96 - cb * 0.23 + Math.abs(c) * 0.028;
      } else {
        m.leftLegRig.hip.rotation.x = THREE.MathUtils.lerp(m.leftLegRig.hip.rotation.x, -cb * 0.68, l);
        m.leftLegRig.knee.rotation.x = THREE.MathUtils.lerp(m.leftLegRig.knee.rotation.x, cb * 1.12, l);
        m.rightLegRig.hip.rotation.x = THREE.MathUtils.lerp(m.rightLegRig.hip.rotation.x, -cb * 0.40, l);
        m.rightLegRig.knee.rotation.x = THREE.MathUtils.lerp(m.rightLegRig.knee.rotation.x, cb * 0.78, l);
        m.pelvis.position.y = THREE.MathUtils.lerp(m.pelvis.position.y, 0.89 - cb * 0.23, l);
        m.torso.position.y = THREE.MathUtils.lerp(m.torso.position.y, 0.96 - cb * 0.24, l);
      }
      m.leftLegRig.hip.position.y = 0.85 - cb * 0.22;
      m.rightLegRig.hip.position.y = 0.85 - cb * 0.22;

      // Engage nearest visible hostile on same floor with suppressed fire (throttled 10Hz, zero alloc!)
      let targetEnemy = m.cachedTarget;
      if (targetEnemy && (!targetEnemy.alive || targetEnemy.deceiveState === 'FAKING' || Math.abs(targetEnemy.position.y - m.position.y) > 1.8)) {
        targetEnemy = null;
        m.cachedTarget = null;
      }
      m.losTimer -= dt;
      if (m.losTimer <= 0) {
        m.losTimer = 0.10;
        let bestDist = 14.0;
        targetEnemy = null;
        const mateEye = m.position.clone().add(new THREE.Vector3(0, 1.42 - cb * 0.24, 0));

        this._losBlockers.length = 0;
        const occluders = safehouse.occluderMeshes || safehouse.worldMeshes;
        for (let i = 0; i < occluders.length; i++) this._losBlockers.push(occluders[i]);
        if (safehouse.doorMeshes) {
          for (let i = 0; i < safehouse.doorMeshes.length; i++) {
            const dm = safehouse.doorMeshes[i];
            const st = dm.userData.door?.state;
            if (st !== 'OPEN' && st !== 'BREACHED') this._losBlockers.push(dm);
          }
        }

        for (const e of enemyManager.enemies) {
          // Leave split-second ROE judgement & room clearing to player — no off-screen kill stealing!
          if (!e.alive || e.surrendered || !e.alerted || e.deceiveState === 'FAKING' || Math.abs(e.position.y - m.position.y) > 1.8) continue;
          if (e.cqbFloor === 1 && player.position.z >= 3.8) continue;
          const playerNear = player.position.distanceTo(e.position) < 9.5;
          const mateNear = m.position.distanceTo(e.position) < 5.2;
          if (!playerNear && !mateNear) continue;
          const d = e.position.distanceTo(m.position);
          if (d < bestDist) {
            this._tmpDir.set(e.position.x - mateEye.x, e.position.y + 1.32 - mateEye.y, e.position.z - mateEye.z).normalize();
            this.raycaster.set(mateEye, this._tmpDir);
            this.raycaster.far = d - 0.3;
            const blocked = this.raycaster.intersectObjects(this._losBlockers, false);
            if (blocked.length === 0) {
              bestDist = d;
              targetEnemy = e;
            }
          }
        }
        m.cachedTarget = targetEnemy;
      }

      if (targetEnemy) {
        const dx = targetEnemy.position.x - m.position.x;
        const dz = targetEnemy.position.z - m.position.z;
        m.root.rotation.y = Math.atan2(dx, dz);

        // Live situational squad tactical room callout (once per room!)
        if (onCallout && this.calloutCooldown <= 0 && targetEnemy.cqbRoom && !this.calledOutRooms.has(targetEnemy.cqbRoom)) {
          this.calledOutRooms.add(targetEnemy.cqbRoom);
          this.calloutCooldown = 6.5;
          onCallout(m.spec.callsign, `发现目标：${targetEnemy.cqbRoom}！`, m.position.clone());
        }

        if (m.fireCooldown <= 0) {
          m.fireCooldown = 1.65 + Math.random() * 0.7;
          m.muzzleFlash.visible = true;
          m.muzzleTimer = 0.05;
          if (this.audio.playSuppressedAllyShot) {
            this.audio.playSuppressedAllyShot(m.position.distanceTo(player.position), m.position);
          } else {
            this.audio.playEnemyShot(m.position.distanceTo(player.position) + 10, false, m.position);
          }

          const start = new THREE.Vector3();
          m.muzzleFlash.getWorldPosition(start);
          const end = targetEnemy.position.clone().add(new THREE.Vector3(0, 1.25, 0));
          this._spawnTracer(start, end);

          const dmg = 9;
          const killed = targetEnemy.takeDamage(dmg, false, end.clone().sub(start).normalize(), 3.2);
          if (killed && onMateKill) onMateKill(m.spec.callsign, targetEnemy);
        }
      } else if (forcedLookAt) {
        m.root.rotation.y = Math.atan2(forcedLookAt.x - m.position.x, forcedLookAt.z - m.position.z);
      } else {
        m.root.rotation.y = Math.atan2(-Math.sin(player.yaw), -Math.cos(player.yaw));
      }
      this._animateHandSignal(m, dt);
    });

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.mesh.material.opacity = Math.max(0, t.life * 7);
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        this.tracers.splice(i, 1);
      }
    }
  }

  _spawnTracer(start, end) {
    const dist = start.distanceTo(end);
    const geo = new THREE.CylinderGeometry(0.011, 0.011, dist, 5);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x8effc8,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.11 });
  }
}
