import * as THREE from 'three';
import { ArmRig } from './ArmRig.js';
import {
  createWeaponMaterials,
  buildCAD_M4A1,
  buildCAD_MP7,
  buildCAD_R870,
  buildCAD_AX50,
  buildCAD_Deagle,
  buildCAD_ActionProps,
  applyCamoToWeaponMaterials,
  applyOperatorToWeaponMaterials,
} from './WeaponModels.js';

export class WeaponViewmodel {
  constructor(weaponScene, textures, renderer, interactions) {
    this.scene = weaponScene;
    this.textures = textures;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.actionRig = new THREE.Group();
    this.scene.add(this.actionRig);

    this.models = {};
    this.currentId = null;
    this.currentData = null;

    // 6-DOF Spring-Damper Weapon Physics State
    this.adsProgress = 0;
    this.recoilPos = new THREE.Vector3();
    this.recoilPosVel = new THREE.Vector3();
    this.recoilRot = new THREE.Vector3();
    this.recoilRotVel = new THREE.Vector3();
    this.boltSpring = 0;
    this.boltVel = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.swayRotX = 0;
    this.swayRotY = 0;
    this.strafeTilt = 0;
    this.breathPhase = 0;
    this.wallPullback = 0;
    this.mountBlend = 0;
    this.reloadBumpFlags = { slam: false, slap: false };
    this.bobPhase = 0;
    this.sprintBlend = 0;
    this.slideBlend = 0;
    this.equipProgress = 1;
    this.isReloading = false;
    this.pumpTimer = 0;
    this.landDip = 0;
    this.muzzleFlashTimer = 0;

    // Action timers
    this.knifeTimer = 0;
    this.knifeDuration = 0.42;
    this.grenadeTimer = 0;
    this.grenadeDuration = 0.62;
    this.plateTimer = 0;
    this.plateDuration = 0.95;
    this.inspectTimer = 0;
    this.inspectDuration = 2.6;

    // Hands-on world gestures & thermal suppressor glow
    this.nvgFlipTimer = 0;
    this.nvgFlipDuration = 0.34;
    this.nvgFlipEntering = true;
    this.doorPushTimer = 0;
    this.doorPushDuration = 0.32;
    this.interactions = interactions;
    this.magOffset = new THREE.Vector3(-.035,-.014,.085);
    this.c4PlantTimer = 0;
    this.c4PlantDuration = 0.68;
    this.signalTimer = 0;
    this.signalDuration = 0.48;
    this.signalMode = 'POINT';
    this.heatLevel = 0;
    this.afterSmokeTimer = 0;

    // Brass shell & 12G hull ejection + volumetric barrel smoke wisps in viewmodel space!
    this.shells = [];
    this.shellGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 8);
    this.shellMat = new THREE.MeshStandardMaterial({ color: 0xefc058, roughness: 0.16, metalness: 0.96 });
    this.hullGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.042, 8);
    this.hullMat = new THREE.MeshStandardMaterial({ color: 0xb8241a, roughness: 0.42, metalness: 0.18 });

    this.smokeWisps = [];
    this.smokeMatBase = new THREE.SpriteMaterial({
      map: this.textures.cache.smokeParticle,
      color: 0xd0dce8,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });

    this.mats = createWeaponMaterials(textures);
    this._buildAll();
    this.armRig = new ArmRig(weaponScene, renderer.camera, renderer.weaponCamera, this.mats);
  }

  _buildAll() {
    this.models.m4a1 = buildCAD_M4A1(this.mats);
    this.models.mp7 = buildCAD_MP7(this.mats);
    this.models.r870 = buildCAD_R870(this.mats);
    this.models.ax50 = buildCAD_AX50(this.mats);
    this.models.deagle = buildCAD_Deagle(this.mats);

    for (const id of Object.keys(this.models)) {
      this.models[id].group.visible = false;
      this.root.add(this.models[id].group);
    }

    const props = buildCAD_ActionProps(this.mats);
    this.knifeRig = props.knifeRig;
    this.knifeArc = props.knifeArc;
    this.grenadeRig = props.grenadeRig;
    this.grenadePin = props.grenadePin;
    this.plateRig = props.plateRig;
    this.c4Rig = props.c4Rig;
    this.c4Led = props.c4Led;
    this.interactHandRig = props.interactHandRig;
    this.actionRig.add(this.knifeRig, this.grenadeRig, this.plateRig, this.c4Rig, this.interactHandRig);
  }

  applyCamo(camoKey) {
    applyCamoToWeaponMaterials(this.mats, camoKey);
    // Keep cloned thermal-glow suppressor materials synced with selected camo!
    for (const id of Object.keys(this.models)) {
      const m = this.models[id];
      if (m && m.suppressorMat) {
        m.suppressorMat.color.copy(this.mats.darkMetal.color);
        m.suppressorMat.metalness = this.mats.darkMetal.metalness;
        m.suppressorMat.roughness = this.mats.darkMetal.roughness;
      }
    }
  }

  resetState() {
    this.heatLevel = 0;
    this.afterSmokeTimer = 0;
    this.nvgFlipTimer = 0;
    this.doorPushTimer = 0;
    this.interactions.cancel();
    this.adsProgress = this.sprintBlend = this.slideBlend = this.mountBlend = 0;
    this.wallPullback = this.landDip = this.strafeTilt = 0;
    this.swayX = this.swayY = this.swayRotX = this.swayRotY = 0;
    this.boltSpring = this.boltVel = 0;
    this.c4PlantTimer = 0;
    this.signalTimer = 0;
    this.knifeTimer = 0;
    this.grenadeTimer = 0;
    this.plateTimer = 0;
    this.inspectTimer = 0;
    this.pumpTimer = 0;
    this.isReloading = false;
    this.muzzleFlashTimer = 0;
    this.recoilPos.set(0, 0, 0);
    this.recoilPosVel.set(0, 0, 0);
    this.recoilRot.set(0, 0, 0);
    this.recoilRotVel.set(0, 0, 0);
    if (this.knifeRig) this.knifeRig.visible = false;
    if (this.grenadeRig) this.grenadeRig.visible = false;
    if (this.plateRig) this.plateRig.visible = false;
    if (this.c4Rig) this.c4Rig.visible = false;
    if (this.interactHandRig) this.interactHandRig.visible = false;
    for (const s of this.shells) this.scene.remove(s.mesh);
    for (const w of this.smokeWisps) this.scene.remove(w.sprite);
    this.shells = [];
    this.smokeWisps = [];
    for (const id of Object.keys(this.models)) {
      const m = this.models[id];
      if (m && m.arms) {
        m.arms.lHand.visible = true;
        m.arms.rHand.visible = true;
      }
      if (m && m.suppressorMat) m.suppressorMat.emissiveIntensity = 0;
      if (m && m.flash) m.flash.visible = false;
    }
  }

  applyOperator(opKey) {
    applyOperatorToWeaponMaterials(this.mats, opKey);
    this.armRig.tint();
  }

  equip(weaponData) {
    if (this.currentId && this.models[this.currentId]) {
      this.models[this.currentId].group.visible = false;
    }
    this.currentId = weaponData.id;
    this.currentData = weaponData;
    const m = this.models[this.currentId];
    if (m) {
      m.group.visible = true;
      m.mag.position.copy(m.magBasePos);
      m.arms.lHand.position.copy(m.arms.lBasePos);
      m.arms.lHand.rotation.copy(m.arms.lBaseRot);
      m.arms.lHand.visible = true;
      m.arms.rHand.visible = true;
    }
    this.heatLevel = 0;
    this.equipProgress = 0;
    this.isReloading = false;
    this.inspectTimer = 0;
    this.pumpTimer = 0;
  }

  triggerFire(weaponData) {
    this.inspectTimer = 0;
    const isAds = this.adsProgress > 0.5;
    const mountDamp = 1.0 - this.mountBlend * 0.42;
    const adsDamp = isAds ? 0.72 : 1.0;

    // Sharp 6-DOF spring velocity impulses (instant snappy kick + organic damped settle!)
    this.recoilPosVel.z += weaponData.kickBack * 18.5 * adsDamp * mountDamp;
    this.recoilPosVel.y += weaponData.kickBack * 2.2 * adsDamp * mountDamp;
    this.recoilPosVel.x += (Math.random() - 0.5) * weaponData.kickBack * 2.8 * mountDamp;

    this.recoilRotVel.x += weaponData.recoilPitch * 28.0 * adsDamp * mountDamp;
    this.recoilRotVel.y += (Math.random() - 0.5) * weaponData.recoilYaw * 24.0 * mountDamp;
    this.recoilRotVel.z += (Math.random() > 0.42 ? 1 : -1) * (0.85 + weaponData.kickBack * 11.0) * mountDamp;

    // Instant high-velocity bolt carrier / slide slam!
    this.boltVel = 4.6;
    this.muzzleFlashTimer = weaponData.suppressed ? 0.036 : 0.052;
    this.heatLevel = Math.min(1.0, this.heatLevel + (weaponData.suppressed ? 0.14 : 0.08));

    const m = this.models[this.currentId];
    if (m && m.flash) {
      m.flash.visible = true;
      m.flash.rotation.z = Math.random() * Math.PI * 2;
      const sc = weaponData.id === 'r870' ? 1.6 : weaponData.id === 'deagle' ? 1.25 : 0.58;
      m.flash.scale.setScalar(sc * (0.85 + Math.random() * 0.3));
      this._spawnMuzzleSmoke(m.flash);
    }

    if (weaponData.id === 'r870') this.pumpTimer = 0.52;
    else if (weaponData.id === 'ax50') this.pumpTimer = 0.68;

    this._ejectShell(weaponData.id === 'r870');
  }

  _spawnMuzzleSmoke(flashNode) {
    if (this.smokeWisps.length > 14) {
      const old = this.smokeWisps.shift();
      this.scene.remove(old.sprite);
    }
    const worldPos = new THREE.Vector3();
    flashNode.getWorldPosition(worldPos);
    const sprite = new THREE.Sprite(this.smokeMatBase.clone());
    sprite.position.copy(worldPos);
    sprite.scale.setScalar(0.11);
    this.scene.add(sprite);
    this.smokeWisps.push({
      sprite,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.24 + Math.random() * 0.14, -0.25),
      age: 0,
      maxAge: 0.45,
    });
  }

  _ejectShell(isShotgun = false) {
    const m = this.models[this.currentId];
    if (!m) return;
    if (this.shells.length > 22) {
      const old = this.shells.shift();
      this.scene.remove(old.mesh);
    }
    const mesh = new THREE.Mesh(
      isShotgun ? this.hullGeo : this.shellGeo,
      isShotgun ? this.hullMat : this.shellMat
    );
    const pos = m.ejectPos.clone();
    m.group.localToWorld(pos);
    mesh.position.copy(pos);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.scene.add(mesh);

    this.shells.push({
      mesh,
      vel: new THREE.Vector3(1.55 + Math.random() * 0.75, 1.15 + Math.random() * 0.55, 0.22 + Math.random() * 0.45),
      rotVel: new THREE.Vector3(24 + Math.random() * 12, 28 + Math.random() * 14, 20),
      life: 0.58,
    });
  }

  triggerReload() {
    this.inspectTimer = 0;
    this.isReloading = true;
    this.reloadBumpFlags.slam = false;
    this.reloadBumpFlags.slap = false;
  }
  triggerKnife() { this.inspectTimer = 0; this.knifeTimer = this.knifeDuration; }
  triggerGrenadeThrow() { this.inspectTimer = 0; this.grenadeTimer = this.grenadeDuration; }
  triggerArmorPlate() { this.inspectTimer = 0; this.plateTimer = this.plateDuration; }
  triggerNvgFlip(entering = true) {
    this.nvgFlipEntering = !!entering;
    this.nvgFlipTimer = this.nvgFlipDuration;
  }
  triggerDoorPush() {
    this.doorPushTimer = this.doorPushDuration;
  }
  triggerC4Plant() {
    this.inspectTimer = 0;
    this.c4PlantTimer = this.c4PlantDuration;
  }
  triggerSquadSignal(mode = 'POINT') {
    this.signalMode = mode === 'HOLD' ? 'HOLD' : 'POINT';
    this.signalTimer = this.signalDuration;
  }
  triggerInspect() {
    if (this.isReloading || this.isBusyAction) return;
    this.inspectTimer = this.inspectDuration;
  }
  triggerLandingDip(strength = 0.065) { this.landDip = Math.min(0.11, this.landDip + strength); }

  addMouseSway(dx, dy) {
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00022, -0.052, 0.052);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00022, -0.044, 0.044);
    this.swayRotY = THREE.MathUtils.clamp(this.swayRotY - dx * 0.0009, -0.11, 0.11);
    this.swayRotX = THREE.MathUtils.clamp(this.swayRotX + dy * 0.0007, -0.085, 0.085);
  }

  get isBusyAction() {
    return !!this.interactions.action || this.knifeTimer > 0 || this.grenadeTimer > 0 || this.plateTimer > 0;
  }

  update(dt, { isADS, isSprinting, isSliding, isCrouching = false, isMounted = false, steadyAim = false, wallProximity = 0, strafeInput = 0, leanAmount, moveSpeed, grounded, reloadFrac, hideForScope, nvgActive = false, cantedMode = false, irLaserDist = 3.2, magFrac = 1.0 }) {
    const data = this.currentData;
    const m = this.models[this.currentId];
    if (!data || !m) return;

    const breaker = this.interactions.action;
    let weaponLowerForAction = breaker ? breaker.lower * .69 : 0;

    if (this.knifeTimer > 0) {
      this.knifeTimer = Math.max(0, this.knifeTimer - dt);
      const t = 1 - this.knifeTimer / this.knifeDuration;
      this.knifeRig.visible = true;
      weaponLowerForAction = Math.sin(t * Math.PI);
      const swing = Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.85);
      this.knifeRig.position.set(
        THREE.MathUtils.lerp(0.36, -0.34, t),
        THREE.MathUtils.lerp(0.06, -0.18, t) + swing * 0.05,
        -0.36 - swing * 0.14
      );
      this.knifeRig.rotation.set(
        -0.25 + swing * 0.45,
        THREE.MathUtils.lerp(-0.6, 1.35, t),
        THREE.MathUtils.lerp(-0.7, 0.95, t)
      );
      this.knifeArc.material.opacity = Math.sin(t * Math.PI) * 0.82;
    } else {
      this.knifeRig.visible = false;
    }

    if (this.grenadeTimer > 0) {
      this.grenadeTimer = Math.max(0, this.grenadeTimer - dt);
      const t = 1 - this.grenadeTimer / this.grenadeDuration;
      this.grenadeRig.visible = true;
      weaponLowerForAction = Math.max(weaponLowerForAction, Math.sin(t * Math.PI) * 0.72);
      if (t < 0.45) {
        const u = t / 0.45;
        this.grenadeRig.position.set(-0.18 + u * 0.12, -0.28 + u * 0.22, -0.34);
        this.grenadeRig.rotation.set(0.2, 0.4 * u, -0.2);
        this.grenadePin.position.x = 0.026 + Math.max(0, u - 0.5) * 0.14;
      } else {
        const u = (t - 0.45) / 0.55;
        this.grenadeRig.position.set(-0.06 + u * 0.14, -0.06 + Math.sin(u * Math.PI) * 0.14 - u * 0.26, -0.34 - Math.sin(u * Math.PI) * 0.24);
        this.grenadeRig.rotation.set(-0.9 * u, 0.3, 0.2);
      }
    } else {
      this.grenadeRig.visible = false;
    }

    if (this.plateTimer > 0) {
      this.plateTimer = Math.max(0, this.plateTimer - dt);
      const t = 1 - this.plateTimer / this.plateDuration;
      this.plateRig.visible = true;
      weaponLowerForAction = Math.max(weaponLowerForAction, Math.sin(t * Math.PI) * 0.92);
      if (t < 0.35) {
        const u = t / 0.35;
        this.plateRig.position.set(-0.22 + u * 0.18, -0.45 + u * 0.34, -0.38);
        this.plateRig.rotation.set(0.22, 0.35 * (1 - u), -0.15 * (1 - u));
      } else if (t < 0.78) {
        const u = (t - 0.35) / 0.43;
        this.plateRig.position.set(-0.04, -0.11 - u * 0.34, -0.38 + u * 0.08);
        this.plateRig.rotation.set(0.22 + u * 0.3, 0, 0);
      } else {
        const u = (t - 0.78) / 0.22;
        this.plateRig.position.set(-0.04 - u * 0.2, -0.45 - u * 0.15, -0.30);
      }
    } else {
      this.plateRig.visible = false;
    }

    // Hands-on C4 Plant gesture
    if (this.c4PlantTimer > 0) {
      this.c4PlantTimer = Math.max(0, this.c4PlantTimer - dt);
      const t = 1 - this.c4PlantTimer / this.c4PlantDuration;
      this.c4Rig.visible = true;
      weaponLowerForAction = Math.max(weaponLowerForAction, Math.sin(t * Math.PI) * 0.85);
      const reach = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      this.c4Rig.position.set(
        THREE.MathUtils.lerp(-0.18, 0.02, reach),
        THREE.MathUtils.lerp(-0.28, -0.02, reach),
        THREE.MathUtils.lerp(-0.28, -0.52, reach)
      );
      this.c4Rig.rotation.set(0.35 * reach, -0.15 * reach, -0.12);
      if (this.c4Led) this.c4Led.visible = Math.floor(t * 16) % 2 === 0;
    } else if (this.c4Rig) {
      this.c4Rig.visible = false;
    }

    // Short left-hand gestures. The breaker uses the world-space arm rig.
    if (this.nvgFlipTimer > 0) {
      this.nvgFlipTimer = Math.max(0, this.nvgFlipTimer - dt);
      const t = 1 - this.nvgFlipTimer / this.nvgFlipDuration;
      const arc = Math.sin(t * Math.PI);
      this.interactHandRig.visible = true;
      weaponLowerForAction = Math.max(weaponLowerForAction, arc * 0.18);
      const yStart = this.nvgFlipEntering ? 0.24 : -0.14;
      const yEnd = this.nvgFlipEntering ? 0.04 : 0.22;
      this.interactHandRig.position.set(-0.22 + arc * 0.16, THREE.MathUtils.lerp(yStart, yEnd, t), -0.26 - arc * 0.04);
      this.interactHandRig.rotation.set(0.65 - t * 0.5, 0.35, -0.35);
    } else if (this.doorPushTimer > 0) {
      this.doorPushTimer = Math.max(0, this.doorPushTimer - dt);
      const t = 1 - this.doorPushTimer / this.doorPushDuration;
      const env = Math.sin(t * Math.PI);
      this.interactHandRig.visible = true;
      weaponLowerForAction = Math.max(weaponLowerForAction, env * 0.22);
      this.interactHandRig.position.set(-0.20 + env * 0.09, -0.06 + env * 0.05, -0.30 - env * 0.24);
      this.interactHandRig.rotation.set(0.42, 0.12, -0.22);
    } else if (this.signalTimer > 0) {
      this.signalTimer = Math.max(0, this.signalTimer - dt);
      const t = 1 - this.signalTimer / this.signalDuration;
      const env = Math.sin(t * Math.PI);
      this.interactHandRig.visible = true;
      weaponLowerForAction = Math.max(weaponLowerForAction, env * 0.16);
      if (this.signalMode === 'HOLD') {
        // Crisp raised tactical stop fist in left viewport!
        this.interactHandRig.position.set(-0.22 + env * 0.06, THREE.MathUtils.lerp(-0.14, 0.10, env), -0.28);
        this.interactHandRig.rotation.set(0.32, 0.18, -0.15);
      } else {
        // Double-jab forward tactical breach/push signal!
        const jab = Math.abs(Math.sin(t * Math.PI * 2.0));
        this.interactHandRig.position.set(-0.20 + env * 0.05, -0.05 + env * 0.04, -0.26 - jab * 0.18);
        this.interactHandRig.rotation.set(0.55, 0.12, -0.25);
      }
    } else if (this.interactHandRig) {
      this.interactHandRig.visible = false;
    }

    // Thermal suppressor heat glow & lingering wisps + live PMAG brass cartridge depletion!
    this.heatLevel = Math.max(0, this.heatLevel - dt * 0.22);
    if (m.suppressorMat) {
      m.suppressorMat.emissive.setHex(0xff3a08);
      m.suppressorMat.emissiveIntensity = Math.pow(this.heatLevel, 1.8) * 1.35;
    }
    if (this.heatLevel > 0.25 && m.flash) {
      this.afterSmokeTimer -= dt;
      if (this.afterSmokeTimer <= 0) {
        this.afterSmokeTimer = 0.18;
        this._spawnMuzzleSmoke(m.flash);
      }
    }
    if (m.magBullets) {
      for (let bi = 0; bi < m.magBullets.length; bi++) {
        m.magBullets[bi].visible = magFrac > bi * 0.22;
      }
    }

    // NV-compatible low-glare holographic reticle transition under GPNVG-18s!
    if (m.holoMat && m.holoMat.uniforms && m.holoMat.uniforms.uNvgMode) {
      const curNvg = m.holoMat.uniforms.uNvgMode.value;
      m.holoMat.uniforms.uNvgMode.value = THREE.MathUtils.lerp(curNvg, nvgActive ? 1.0 : 0.0, Math.min(1, dt * 10));
    }

    // Prevent 3-hand overlap: hide weapon's own left/right hand whenever an action rig occupies it!
    // Visibility is authoritative even on the final animation frame (timer == 0).
    const leftHandBusy = this.grenadeRig.visible || this.plateRig.visible ||
      this.c4Rig.visible || this.interactHandRig.visible;
    const rightHandBusy = this.knifeRig.visible;

    this.root.visible = !hideForScope;

    const canAds = isADS && !this.isReloading && !isSprinting && !this.isBusyAction;
    if (canAds || isSprinting) this.inspectTimer = 0;

    this.adsProgress = THREE.MathUtils.lerp(this.adsProgress, canAds ? 1 : 0, Math.min(1, dt * data.adsSpeed));
    this.equipProgress = Math.min(1, this.equipProgress + dt * 4.4);
    const equipDrop = Math.pow(1 - this.equipProgress, 2) * 0.26;

    const sprintTarget = isSprinting && !isADS && !this.isReloading && !this.isBusyAction ? 1 : 0;
    this.sprintBlend = THREE.MathUtils.lerp(this.sprintBlend, sprintTarget, Math.min(1, dt * 11));
    this.slideBlend = THREE.MathUtils.lerp(this.slideBlend, isSliding ? 1 : 0, Math.min(1, dt * 12));
    this.landDip = THREE.MathUtils.lerp(this.landDip, 0, Math.min(1, dt * 11));
    this.mountBlend = THREE.MathUtils.lerp(this.mountBlend, isMounted ? 1 : 0, Math.min(1, dt * 12));
    this.wallPullback = THREE.MathUtils.lerp(this.wallPullback, wallProximity, Math.min(1, dt * 14));

    // Critically damped 6-DOF spring integration (substepped for frame-rate stability)
    const simDt = Math.min(0.033, dt);
    const posK = 260, posD = 22;
    this.recoilPosVel.x += (-this.recoilPos.x * posK - this.recoilPosVel.x * posD) * simDt;
    this.recoilPosVel.y += (-this.recoilPos.y * posK - this.recoilPosVel.y * posD) * simDt;
    this.recoilPosVel.z += (-this.recoilPos.z * 210 - this.recoilPosVel.z * 19) * simDt;
    this.recoilPos.addScaledVector(this.recoilPosVel, simDt);
    this.recoilPos.z = THREE.MathUtils.clamp(this.recoilPos.z, -0.04, 0.16);
    this.recoilPos.y = THREE.MathUtils.clamp(this.recoilPos.y, -0.03, 0.05);
    this.recoilPos.x = THREE.MathUtils.clamp(this.recoilPos.x, -0.04, 0.04);

    const rotK = 220, rotD = 18;
    this.recoilRotVel.x += (-this.recoilRot.x * rotK - this.recoilRotVel.x * rotD) * simDt;
    this.recoilRotVel.y += (-this.recoilRot.y * rotK - this.recoilRotVel.y * rotD) * simDt;
    this.recoilRotVel.z += (-this.recoilRot.z * 195 - this.recoilRotVel.z * 16) * simDt;
    this.recoilRot.addScaledVector(this.recoilRotVel, simDt);
    this.recoilRot.x = THREE.MathUtils.clamp(this.recoilRot.x, -0.10, 0.34);
    this.recoilRot.y = THREE.MathUtils.clamp(this.recoilRot.y, -0.12, 0.12);
    this.recoilRot.z = THREE.MathUtils.clamp(this.recoilRot.z, -0.18, 0.18);

    // Bolt carrier reciprocation spring
    this.boltVel += (-this.boltSpring * 1450 - this.boltVel * 48) * simDt;
    this.boltSpring = THREE.MathUtils.clamp(this.boltSpring + this.boltVel * simDt, 0, 1.0);

    this.swayX = THREE.MathUtils.lerp(this.swayX, 0, Math.min(1, dt * 10));
    this.swayY = THREE.MathUtils.lerp(this.swayY, 0, Math.min(1, dt * 10));
    this.swayRotX = THREE.MathUtils.lerp(this.swayRotX, 0, Math.min(1, dt * 11));
    this.swayRotY = THREE.MathUtils.lerp(this.swayRotY, 0, Math.min(1, dt * 11));
    this.strafeTilt = THREE.MathUtils.lerp(this.strafeTilt, -strafeInput * 0.048 * (1 - this.adsProgress * 0.65), Math.min(1, dt * 10));

    // Organic figure-8 operator breathing sway (heavily stabilized when crouched or mounted!)
    this.breathPhase += dt * (isSprinting ? 4.2 : 1.55);
    const breathAmp = (steadyAim ? .10 : isMounted ? 0.25 : isCrouching ? 0.55 : 1.0) * (1 - this.adsProgress * 0.62);
    const breathX = Math.sin(this.breathPhase) * 0.0028 * breathAmp;
    const breathY = Math.sin(this.breathPhase * 2.0) * 0.0022 * breathAmp;

    if (grounded && moveSpeed > 0.3 && !isSliding) {
      this.bobPhase += dt * (isSprinting ? 14.2 : 9.0);
    } else {
      this.bobPhase += dt * 1.5;
    }
    const bobScale = (1 - this.adsProgress * 0.88) * (grounded ? Math.min(1, moveSpeed / 6) : 0.14);
    const bobX = Math.cos(this.bobPhase) * (isSprinting ? 0.022 : 0.011) * bobScale;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * (isSprinting ? 0.020 : 0.010) * bobScale + Math.sin(this.bobPhase * 0.5) * 0.002;

    let reloadRotX = 0, reloadRotY = 0, reloadRotZ = 0, reloadOffY = 0;
    if (this.isReloading) {
      const f = reloadFrac;
      const env = Math.sin(Math.min(1, f) * Math.PI);
      reloadRotZ = 0.44 * env;
      reloadRotX = 0.24 * env;
      reloadRotY = 0.18 * env;
      reloadOffY = -0.035 * env;

      if (this.currentId === 'm4a1') {
        // Roll the magazine well into view before the support hand leaves the rail.
        reloadRotX = .12 * env;
        reloadRotY = .34 * env;
        reloadRotZ = -.50 * env;
        reloadOffY = .097 * env;
        // Only release the magazine once the support hand has reached it.
        const out = THREE.MathUtils.smoothstep(f,.18,.40) * (1-THREE.MathUtils.smoothstep(f,.46,.66));
        m.mag.position.copy(m.magBasePos);
        m.mag.position.y -= .225*out;
        m.mag.position.z -= .024*out;
        if (f >= .66 && !this.reloadBumpFlags.slam) {
          this.reloadBumpFlags.slam = true;
          this.recoilPosVel.y += .36;
          this.recoilRotVel.z -= .42;
        }
      } else if (f < 0.36) {
        const u = f / 0.36;
        m.mag.position.y = m.magBasePos.y - u * 0.26;
        m.arms.lHand.position.set(
          THREE.MathUtils.lerp(m.arms.lBasePos.x, m.magBasePos.x - 0.02, Math.min(1, u * 2)),
          THREE.MathUtils.lerp(m.arms.lBasePos.y, m.mag.position.y - 0.02, Math.min(1, u * 1.5)),
          THREE.MathUtils.lerp(m.arms.lBasePos.z, m.magBasePos.z + 0.02, Math.min(1, u * 2))
        );
      } else if (f < 0.66) {
        const u = (f - 0.36) / 0.30;
        m.mag.position.y = m.magBasePos.y - (1 - u) * 0.26;
        m.arms.lHand.position.set(m.magBasePos.x - 0.02, m.mag.position.y - 0.02, m.magBasePos.z + 0.02);
        if (f > 0.56 && !this.reloadBumpFlags.slam) {
          this.reloadBumpFlags.slam = true;
          this.recoilPosVel.y += 0.45; // Tactile mag-seat bump!
          this.recoilRotVel.z -= 0.55;
        }
      } else {
        m.mag.position.copy(m.magBasePos);
        const u = (f - 0.66) / 0.34;
        const slap = Math.sin(u * Math.PI);
        if (f > 0.78 && !this.reloadBumpFlags.slap) {
          this.reloadBumpFlags.slap = true;
          this.recoilPosVel.x += 0.42; // Crisp bolt-release slap jolt!
          this.recoilRotVel.z += 0.68;
          this.boltVel = 3.2;
        }
        m.arms.lHand.position.set(
          THREE.MathUtils.lerp(m.arms.lBasePos.x, -0.045, slap),
          THREE.MathUtils.lerp(m.arms.lBasePos.y, 0.035, slap),
          THREE.MathUtils.lerp(m.arms.lBasePos.z, -0.03, slap)
        );
        if (m.bolt) m.bolt.position.z = m.boltBaseZ + slap * 0.06;
      }
      if (f >= 1) {
        this.isReloading = false;
        m.mag.position.copy(m.magBasePos);
        m.arms.lHand.position.copy(m.arms.lBasePos);
      }
    } else {
      m.mag.position.copy(m.magBasePos);
      if (this.pumpTimer > 0 && m.pump) {
        const pFrac = Math.sin((this.pumpTimer / 0.52) * Math.PI);
        m.pump.position.z = m.pumpBaseZ + pFrac * 0.09;
        m.arms.lHand.position.set(m.arms.lBasePos.x, m.arms.lBasePos.y, m.arms.lBasePos.z + pFrac * 0.09);
      } else {
        m.arms.lHand.position.lerp(m.arms.lBasePos, Math.min(1, dt * 16));
        if (m.pump) m.pump.position.z = m.pumpBaseZ;
      }
    }

    if (m.bolt && !this.isReloading) {
      const slideTravel = this.currentId === 'deagle' ? 0.058 : 0.066;
      m.bolt.position.z = m.boltBaseZ + Math.max(this.boltSpring * slideTravel, this.recoilPos.z * 0.55);
    }

    let pumpPitch = 0;
    if (this.pumpTimer > 0) {
      this.pumpTimer = Math.max(0, this.pumpTimer - dt);
      pumpPitch = Math.sin((this.pumpTimer / 0.55) * Math.PI) * 0.14;
    }

    let inspX = 0, inspY = 0, inspZ = 0, inspRX = 0, inspRY = 0, inspRZ = 0;
    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const t = 1 - this.inspectTimer / this.inspectDuration;
      const env = Math.sin(t * Math.PI);
      const flip = Math.sin(t * Math.PI * 2);
      inspX = -0.11 * env;
      inspY = 0.045 * env;
      inspZ = 0.07 * env;
      inspRX = 0.22 * env + 0.15 * flip;
      inspRY = 0.75 * env;
      inspRZ = -0.45 * env + 0.35 * flip;
    }

    const px = THREE.MathUtils.lerp(data.hipPos[0], data.adsPos[0], this.adsProgress);
    const py = THREE.MathUtils.lerp(data.hipPos[1], data.adsPos[1], this.adsProgress);
    const pz = THREE.MathUtils.lerp(data.hipPos[2], data.adsPos[2], this.adsProgress);

    // AUTHENTIC MODERN WARFARE NVG / [B] CANTED LASER AIMING + DYNAMIC WORLD RAYCAST LENGTH!
    const useLaser = nvgActive || cantedMode;
    const cantAmt = useLaser && !data.sniperScope ? this.adsProgress : 0;
    if (m.irLaser) {
      m.irLaser.visible = useLaser;
      m.irLaser.material.opacity = useLaser ? (0.78 + this.adsProgress * 0.18) : 0.0;
      const beamWidth = useLaser ? (1.20 + this.adsProgress * 0.25) : 1.0;
      const baseLen = this.currentId === 'mp7' ? 3.0 : 3.2;
      const clampedLen = THREE.MathUtils.clamp(irLaserDist - 0.15, 0.35, 16.0);
      const lenScale = clampedLen / baseLen;
      m.irLaser.scale.set(beamWidth, lenScale, beamWidth);
      m.irLaser.position.z = -0.045 - clampedLen * 0.5;
    }

    // Wall-proximity CQB high-ready pullback so suppressor NEVER clips into walls or closed doors!
    const pullZ = this.wallPullback * 0.165;
    const pullY = this.wallPullback * 0.032;
    const pullPitch = this.wallPullback * 0.42;
    const pullYaw = this.wallPullback * 0.18;

    this.root.position.set(
      px + cantAmt * 0.085 + bobX + breathX + this.recoilPos.x + this.swayX * (1 - this.adsProgress * 0.78) - 0.09 * this.sprintBlend + inspX - this.slideBlend * 0.04,
      py - cantAmt * 0.025 - bobY + breathY + pullY + this.recoilPos.y + this.swayY * (1 - this.adsProgress * 0.78) - equipDrop - this.landDip + reloadOffY + 0.035 * this.sprintBlend + inspY - weaponLowerForAction * 0.34,
      pz + this.recoilPos.z + pullZ + inspZ - Math.max(0,reloadOffY)*.72
    );

    this.root.rotation.set(
      this.recoilRot.x + this.swayRotX + pullPitch + reloadRotX - equipDrop * 1.4 + 0.42 * this.sprintBlend + pumpPitch + inspRX - weaponLowerForAction * 0.65,
      this.recoilRot.y + this.swayRotY + pullYaw + 0.68 * this.sprintBlend + reloadRotY + inspRY,
      this.recoilRot.z + this.strafeTilt + reloadRotZ + 0.36 * this.sprintBlend + this.slideBlend * 0.36 - (leanAmount || 0) * 0.14 * (1 - this.mountBlend * 0.25) + cantAmt * 0.62 + inspRZ
    );

    this.armRig.update(this, m, reloadFrac, leftHandBusy, rightHandBusy, breaker);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0 && m.flash) m.flash.visible = false;
    }

    // Update brass shells
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.vel.y -= 9.5 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.shells.splice(i, 1);
      }
    }

    // Update curling barrel smoke wisps
    for (let i = this.smokeWisps.length - 1; i >= 0; i--) {
      const w = this.smokeWisps[i];
      w.age += dt;
      w.sprite.position.addScaledVector(w.vel, dt);
      const frac = w.age / w.maxAge;
      w.sprite.scale.setScalar(0.11 + frac * 0.28);
      w.sprite.material.opacity = Math.max(0, (1 - frac) * 0.28);
      if (w.age >= w.maxAge) {
        this.scene.remove(w.sprite);
        this.smokeWisps.splice(i, 1);
      }
    }
  }
}
