import * as THREE from 'three';
import { WEAPONS } from './WeaponData.js';

export class WeaponSystem {
  constructor(scene, camera, arena, audio, viewmodel) {
    this.scene = scene;
    this.camera = camera;
    this.arena = arena;
    this.audio = audio;
    this.viewmodel = viewmodel;

    this.weapons = WEAPONS;
    this.states = [];
    this.currentIndex = 0;
    this.lastIndex = 3;
    this.grenades = 4;
    this.maxGrenades = 4;

    this.isFiring = false;
    this.isADS = false;
    this.fireCooldown = 0;
    this.meleeCooldown = 0;
    this.grenadeCooldown = 0;
    this.pendingGrenadeTimer = 0;
    this.pendingGrenadePlayer = null;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.reloadDuration = 1.55;
    this.dynamicSpread = 0;
    this.semiLock = false;

    this.tracers = [];
    this.sparks = [];
    this.smokeClouds = [];
    this.decals = [];
    this.persistentDebris = [];
    this.activeGrenades = [];
    this.explosions = [];
    this.smokeTexture = arena.textures.cache.smokeParticle;
    this.cqbFlashbangMode = true;
    this.lastLoudShotTime = -999;
    this.lastLoudPos = new THREE.Vector3();
    this.lastSuppressedShotTime = -999;
    this.lastShotPos = new THREE.Vector3();

    // REAL-TIME SHADOW-CASTING SureFire M600 Weapon Flashlight with TIR Optic Gobo Map (`L` key)!
    // Casts tight hot central spot + realistic spill corona ring & crisp dynamic shadows!
    this.flashlightOn = false;
    this.flashlight = new THREE.SpotLight(0xfff1dc, 0, 23, Math.PI * 0.21, 0.68, 1.32);
    if (arena.textures.cache.flashlightGobo) {
      this.flashlight.map = arena.textures.cache.flashlightGobo;
    }
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(512, 512); // 4x faster shadow pass, crisp with gobo cookie!
    this.flashlight.shadow.camera.near = 0.25;
    this._flashlightShadowWanted = true;
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._laserTargets = [];
    this._laserTick = 0;
    this._lastLaserDist = 14.0;
    this.flashlight.shadow.camera.far = 23;
    this.flashlight.shadow.bias = -0.0008;
    this.flashlight.shadow.normalBias = 0.025;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight, this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Subtle soft bounce fill right around the flashlight spill so dark rooms feel grounded
    this.flashBounce = new THREE.PointLight(0xffdfb0, 0, 5.5, 1.8);
    this.scene.add(this.flashBounce);

    // Restrained camera-safe volumetric dust cone (starts 1.25m ahead of lens with valid GLSL edge0<edge1 smoothstep!)
    const coneLen = 5.6;
    const coneGeo = new THREE.CylinderGeometry(0.08, 0.78, coneLen, 24, 1, true);
    coneGeo.rotateX(Math.PI / 2); // +Y -> +Z (narrow near end uv.y=1), -Y -> -Z (wide far end uv.y=0)
    coneGeo.translate(0, 0, -(coneLen * 0.5 + 1.25)); // Strictly ahead of camera & viewmodel!
    const coneMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xffe6c0) },
        uOpacity: { value: 0.024 },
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
          // Valid GLSL smoothstep (edge0 < edge1): smoothly 0 at both near cap (uv.y=1) and far end (uv.y=0)
          float nearFade = 1.0 - smoothstep(0.58, 1.0, vUv.y);
          float farFade = smoothstep(0.0, 0.68, vUv.y);
          float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.8);
          float alpha = nearFade * farFade * fresnel * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    this.flashlightCone = new THREE.Mesh(coneGeo, coneMat);
    this.flashlightCone.visible = false;
    this.flashlightCone.frustumCulled = false;
    this.flashlightCone.userData.noAO = true;
    this.scene.add(this.flashlightCone);

    // Localized Dynamic Muzzle Flash Bounce Light (illuminates nearby walls & enemy faces on each shot!)
    this.muzzleBounceLight = new THREE.PointLight(0xffb45a, 0, 9.5, 1.75);
    this.muzzleBounceTimer = 0;
    this.muzzleBounceMax = 0.06;
    this.muzzleBouncePeak = 10;
    this.scene.add(this.muzzleBounceLight);

    // Crisp NVG IR Laser Impact Dot (projected onto surfaces & enemies when GPNVG-18 is active!)
    this.irLaserDot = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.smokeTexture,
        color: 0x8dffbe,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.irLaserDot.scale.setScalar(0.11);
    this.irLaserDot.visible = false;
    this.irLaserDot.userData.noAO = true;
    this.scene.add(this.irLaserDot);

    this.raycaster = new THREE.Raycaster();
    this.decalGeo = new THREE.CircleGeometry(0.028, 10);
    this.decalMat = new THREE.MeshBasicMaterial({
      color: 0x0b0a09,
      transparent: true,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      depthWrite: false,
    });
    this.sparkGeo = new THREE.BoxGeometry(0.032, 0.032, 0.14);
    this.splinterGeo = new THREE.BoxGeometry(0.028, 0.018, 0.19);

    // Shared geometries & materials for persistent floor debris (splinters, glass shards, plaster rubble, brass casings)
    this.debrisWoodGeo = new THREE.BoxGeometry(0.020, 0.008, 0.145);
    this.debrisWoodMat = new THREE.MeshStandardMaterial({ color: 0x6e4a2b, roughness: 0.85, metalness: 0.04 });
    this.debrisGlassGeo = new THREE.ConeGeometry(0.036, 0.007, 3);
    this.debrisGlassMat = new THREE.MeshStandardMaterial({
      color: 0xbce6ff,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.72,
    });
    this.debrisPlasterGeo = new THREE.BoxGeometry(0.034, 0.014, 0.038);
    this.debrisPlasterMat = new THREE.MeshStandardMaterial({ color: 0x8d8e88, roughness: 0.94, metalness: 0.02 });
    this.debrisBrassGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 6);
    this.debrisBrassMat = new THREE.MeshStandardMaterial({ color: 0xd9a848, roughness: 0.24, metalness: 0.92 });
    this.debrisHullGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.042, 6);
    this.debrisHullMat = new THREE.MeshStandardMaterial({ color: 0xb5241a, roughness: 0.48, metalness: 0.15 });

    this.callbacks = {};
    this.reset();
  }

  setArena(arena) {
    this.arena = arena;
  }

  setFlashlight(on) {
    this.flashlightOn = on;
    this.flashlight.visible = on;
    this.flashBounce.visible = on;
    this.flashlight.castShadow = on && this._flashlightShadowWanted;
    this.flashlight.intensity = on ? 34 : 0;
    this.flashBounce.intensity = on ? 1.25 : 0;
    this.flashlightCone.visible = on;
  }

  setFlashlightShadows(enabled) {
    this._flashlightShadowWanted = !!enabled;
    this.flashlight.castShadow = this.flashlightOn && this._flashlightShadowWanted;
  }

  toggleFlashlight() {
    this.setFlashlight(!this.flashlightOn);
    this.audio.playFlashlightClick();
    return this.flashlightOn;
  }

  reset() {
    this.states = this.weapons.map((w) => ({
      mag: w.magSize,
      reserve: w.maxReserve,
    }));
    this.currentIndex = 0;
    this.lastIndex = this.weapons.length - 1;
    this.grenades = 4;
    this.isFiring = false;
    this.isADS = false;
    this.fireCooldown = 0;
    this.meleeCooldown = 0;
    this.grenadeCooldown = 0;
    this.pendingGrenadeTimer = 0;
    this.pendingGrenadePlayer = null;
    this.pendingGrenadeDoor = null;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.dynamicSpread = 0;
    this.semiLock = false;

    this._clearEffects();
    this.viewmodel.resetState();
    this.viewmodel.equip(this.currentWeapon);
  }

  _clearEffects() {
    for (const t of this.tracers) this.scene.remove(t.mesh);
    for (const s of this.sparks) this.scene.remove(s.mesh);
    for (const c of this.smokeClouds) this.scene.remove(c.sprite);
    for (const d of this.decals) this.scene.remove(d);
    for (const db of this.persistentDebris) this.scene.remove(db.mesh);
    for (const g of this.activeGrenades) this.scene.remove(g.mesh);
    for (const ex of this.explosions) {
      this.scene.remove(ex.sphere);
      this.scene.remove(ex.ring);
      this.scene.remove(ex.light);
    }
    this.tracers = [];
    this.sparks = [];
    this.smokeClouds = [];
    this.decals = [];
    this.persistentDebris = [];
    this.activeGrenades = [];
    this.explosions = [];
    this.muzzleBounceLight.intensity = 0;
    this.muzzleBounceTimer = 0;
    this.irLaserDot.visible = false;
  }

  get currentWeapon() {
    return this.weapons[this.currentIndex];
  }

  get currentState() {
    return this.states[this.currentIndex];
  }

  switchWeapon(index) {
    if (this.viewmodel.interactions.action) return;
    if (index < 0 || index >= this.weapons.length || index === this.currentIndex) return;
    this.lastIndex = this.currentIndex;
    this.currentIndex = index;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.20;
    this.semiLock = false;
    this.viewmodel.equip(this.currentWeapon);
    this.audio.playWeaponSwap();
  }

  cycleWeapon(dir) {
    const next = (this.currentIndex + dir + this.weapons.length) % this.weapons.length;
    this.switchWeapon(next);
  }

  startReload() {
    const w = this.currentWeapon;
    const st = this.currentState;
    if (this.isReloading || this.viewmodel.isBusyAction || st.mag >= w.magSize || st.reserve <= 0) return;
    this.isReloading = true;
    this.reloadDuration = w.reloadTime;
    this.reloadTimer = w.reloadTime;
    this.viewmodel.triggerReload();
    this.audio.playReload(w.reloadTime);
  }

  triggerInspect() {
    if (this.isReloading || this.viewmodel.isBusyAction) return;
    this.viewmodel.triggerInspect();
    this.audio.playInspect();
  }

  setFiring(down) {
    if (down && this.viewmodel.interactions.action) return;
    this.isFiring = down;
    if (!down) this.semiLock = false;
  }

  setADS(down) {
    if (down && this.viewmodel.interactions.action) return;
    this.isADS = down;
  }

  throwGrenade(player, peekedDoor = null) {
    if (this.grenades <= 0 || this.grenadeCooldown > 0 || this.viewmodel.isBusyAction) return;
    this.grenades--;
    this.grenadeCooldown = 0.85;
    this.isReloading = false;
    this.viewmodel.triggerGrenadeThrow();
    this.audio.playGrenadePin();
    this.pendingGrenadeTimer = peekedDoor ? 0.18 : 0.28;
    this.pendingGrenadePlayer = player;
    this.pendingGrenadeDoor = peekedDoor;
    if (peekedDoor && this.callbacks.onDoorCrackRoll) {
      this.callbacks.onDoorCrackRoll(peekedDoor);
    }
  }

  _spawnPhysicalGrenade(player, peekedDoor = null) {
    const origin = player.getEyePosition(new THREE.Vector3());
    const dir = player.getForward(new THREE.Vector3());
    if (peekedDoor) {
      // Low underhand roll smoothly through a cracked 25-degree door gap!
      origin.y -= 0.48;
      origin.addScaledVector(dir, 0.62);
    } else {
      origin.addScaledVector(dir, 0.5);
    }

    const group = new THREE.Group();
    // Authentic M84 Stun Grenade hexagonal canister!
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: 0x2a312c, roughness: 0.45, metalness: 0.65 })
    );
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.025, 6),
      new THREE.MeshBasicMaterial({ color: 0x38d9ff })
    );
    band.position.y = 0.02;
    group.add(body, band);
    group.position.copy(origin);
    this.scene.add(group);

    let vel;
    if (peekedDoor) {
      dir.setY(0).normalize();
      vel = dir.multiplyScalar(8.6);
      vel.y = 0.55;
    } else {
      vel = dir.multiplyScalar(14.5);
      vel.y += 3.2;
      vel.addScaledVector(player.velocity, 0.3);
    }

    this.activeGrenades.push({ mesh: group, led: band, pos: group.position, vel, fuse: 1.45 });
  }

  triggerMelee(player, enemyManager) {
    if (this.meleeCooldown > 0 || this.viewmodel.isBusyAction) return;
    this.meleeCooldown = 0.52;
    this.isReloading = false;
    this.viewmodel.triggerKnife();

    const eye = player.getEyePosition(new THREE.Vector3());
    const fwd = player.getForward(new THREE.Vector3());

    let hitAny = false;
    for (const enemy of enemyManager.enemies) {
      if (!enemy.alive) continue;
      const toEnemy = enemy.position.clone().add(new THREE.Vector3(0, 1.15, 0)).sub(eye);
      const dist = toEnemy.length();
      if (dist < 3.4 && toEnemy.normalize().dot(fwd) > 0.48) {
        hitAny = true;
        const dmg = 200;
        const killed = enemy.takeDamage(dmg, false, fwd, 9.0);
        this.spawnSparks(enemy.position.clone().add(new THREE.Vector3(0, 1.25, 0)), fwd.clone().negate(), 0xd8d8d8, 8);
        if (this.callbacks.onHitEnemy) {
          this.callbacks.onHitEnemy(enemy, dmg, false, killed, '近战军刀', false, true, false);
        }
      }
    }
    this.audio.playKnifeSlash(hitAny);
    if (hitAny) player.addShake(0.24);
  }

  _fireShot(player, enemyManager) {
    const w = this.currentWeapon;
    const st = this.currentState;
    if (st.mag <= 0) {
      this.audio.playDryFire();
      this.semiLock = true;
      if (st.reserve > 0) this.startReload();
      return;
    }

    st.mag--;
    this.fireCooldown = 60 / w.rpm;
    if (!w.automatic) this.semiLock = true;

    this.audio.playGunshot(w.id);
    const floorSurface = this.arena.getFloorSurface
      ? this.arena.getFloorSurface(player.position.x, player.position.z, player.position.y)
      : 'wood';
    this.audio.playShellClink(w.id === 'r870' ? 0.44 : 0.34, floorSurface);
    this.viewmodel.triggerFire(w);

    const adsMult = player.steadyAim ? .32 : this.isADS ? .50 : 1.0;
    const mountMult = player.isMounted ? 0.60 : 1.0;
    const pitchKick = w.recoilPitch * adsMult * mountMult * (0.95 + Math.random() * 0.25);
    const yawKick = (Math.random() - 0.5) * 2 * w.recoilYaw * adsMult * mountMult;
    const rollKick = (Math.random() > 0.45 ? 1 : -1) * (w.id === 'r870' ? 0.042 : w.id === 'deagle' ? 0.024 : 0.012) * adsMult * mountMult;
    player.addRecoil(pitchKick, yawKick, rollKick);
    player.addShake((w.id === 'r870' ? 0.28 : w.id === 'deagle' ? 0.16 : 0.062) * mountMult);
    const nowSec = performance.now() * 0.001;
    this.lastShotPos.copy(player.position);
    if (!w.suppressed) {
      this.lastLoudShotTime = nowSec;
      this.lastLoudPos.copy(player.position);
    } else {
      this.lastSuppressedShotTime = nowSec;
    }

    if (this.callbacks.onShotFired) this.callbacks.onShotFired();

    const eye = this.camera.position.clone();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);

    const muzzleStart = eye
      .clone()
      .addScaledVector(fwd, 0.72)
      .addScaledVector(right, this.isADS ? 0.0 : 0.16)
      .addScaledVector(up, this.isADS ? -0.04 : -0.11);

    // Fire localized dynamic world muzzle-flash bounce light (even suppressed gas subtly lights close walls/faces!)
    this.muzzleBounceLight.position.copy(muzzleStart).addScaledVector(fwd, 0.22);
    this.muzzleBounceLight.color.setHex(w.suppressed ? 0xffa852 : 0xffca72);
    this.muzzleBounceLight.distance = w.suppressed ? 6.8 : 11.5;
    this.muzzleBouncePeak = w.suppressed ? 8.5 : (w.id === 'r870' ? 32.0 : 22.0);
    this.muzzleBounceMax = w.suppressed ? 0.052 : 0.075;
    this.muzzleBounceTimer = this.muzzleBounceMax;
    this.muzzleBounceLight.intensity = this.muzzleBouncePeak;

    // Eject persistent physical floor casing on floorboards beside operator!
    const ejectOrigin = eye.clone().addScaledVector(right, 0.28).addScaledVector(up, -0.16).addScaledVector(fwd, 0.28);
    this.spawnFloorDebris(ejectOrigin, right.clone().addScaledVector(up, 0.45), w.id === 'r870' ? 'hull' : 'brass', 1, 2.2);

    const baseSpread = this.isADS ? w.adsSpread * (player.steadyAim ? .55 : 1) : w.hipSpread;
    const moveSpread = Math.min(0.020, Math.hypot(player.velocity.x, player.velocity.z) * (this.isADS ? 0.0005 : 0.0018));
    const airSpread = player.grounded ? 0 : 0.022;
    const totalSpread = baseSpread + moveSpread + airSpread + this.dynamicSpread;
    this.dynamicSpread = Math.min(0.038, this.dynamicSpread + (w.automatic ? 0.0034 : 0.0065));

    const targets = [
      ...this.arena.worldMeshes,
      ...(this.arena.doorMeshes || []).filter((m) => m.userData.door && m.userData.door.state !== 'BREACHED'),
      ...(this.arena.lightMeshes || []).filter((m) => m.userData.shootableLight?.alive),
      ...(this.arena.glassMeshes || []).filter((m) => m.userData.glassPane?.alive),
      ...(this.arena.breakableMeshes || []),
      ...enemyManager.getHitMeshes(),
      ...(enemyManager.getCivilianHitMeshes ? enemyManager.getCivilianHitMeshes() : []),
    ];

    for (let p = 0; p < w.pellets; p++) {
      const spreadX = (Math.random() - 0.5) * 2 * totalSpread;
      const spreadY = (Math.random() - 0.5) * 2 * totalSpread;
      const rayDir = fwd.clone().addScaledVector(right, spreadX).addScaledVector(up, spreadY).normalize();

      this.raycaster.set(eye, rayDir);
      this.raycaster.far = w.range;
      const hits = this.raycaster.intersectObjects(targets, false);

      let endPoint = eye.clone().addScaledVector(rayDir, w.range);
      let penDamageScale = 1.0;

      for (let hIdx = 0; hIdx < hits.length; hIdx++) {
        const hit = hits[hIdx];
        endPoint.copy(hit.point);
        const normal = hit.face
          ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
          : rayDir.clone().negate();

        const ud = hit.object.userData;

        // 1. SHOOTABLE INTERIOR LAMP / BULB -> SHATTERS INTO REAL DARKNESS + PERSISTENT GLASS SHARDS!
        if (ud && ud.shootableLight && ud.shootableLight.alive) {
          this.arena.shootLight(ud.shootableLight);
          this.audio.playGlassShatter(hit.point);
          this.spawnSparks(hit.point, normal, 0xffe49e, 16, 7.2);
          this.spawnFloorDebris(hit.point, normal, 'glass', 7, 3.2);
          this.spawnSmokePuff(hit.point, new THREE.Vector3(0, -0.4, 0), 0x8f9aa8, 0.35, 0.7, 0.38);
          if (this.callbacks.onLightShotOut) this.callbacks.onLightShotOut(hit.point.clone());
          continue;
        }

        // 2. SHATTERABLE GLASS PARTITION -> PERSISTENT SHARDS + PENETRATION!
        if (ud && ud.glassPane && ud.glassPane.alive) {
          this.arena.shatterGlass(ud.glassPane);
          this.audio.playGlassShatter(hit.point);
          this.spawnSparks(hit.point, normal, 0xc8efff, 22, 6.8, true);
          this.spawnFloorDebris(hit.point, normal, 'glass', 14, 4.0);
          penDamageScale *= 0.92;
          continue;
        }

        // 2.5 DESTRUCTIBLE 1F CRT TV & BREAKABLE GLASS BOTTLES / PORCELAIN MUGS!
        if (ud && ud.breakableTV && this.arena.tvAlive) {
          this.arena.shatterTV();
          this.audio.playGlassShatter(hit.point);
          this.audio.playWoodSplinter(false, hit.point);
          this.spawnSparks(hit.point, normal, 0x78e4ff, 24, 7.6);
          this.spawnFloorDebris(hit.point, normal, 'glass', 12, 3.8);
          this.spawnSmokePuff(hit.point, normal, 0x8ea0b2, 0.42, 0.72, 0.36);
          if (this.callbacks.onLightShotOut) this.callbacks.onLightShotOut(hit.point.clone(), '电视已摧毁');
          break;
        }
        if (ud && ud.breakableProp && ud.breakableProp.alive) {
          const bp = ud.breakableProp;
          this.arena.shatterProp(bp);
          this.audio.playGlassShatter(hit.point);
          this.spawnSparks(hit.point, normal, bp.kind === 'glass' ? 0x9ce2b4 : 0xdcdad2, 10, 5.2);
          this.spawnFloorDebris(hit.point, normal, bp.kind === 'glass' ? 'glass' : 'plaster', 6, 3.1);
          continue;
        }

        // 2.6 SHOOTABLE CO2 FIRE EXTINGUISHER -> DENSE CONCEALMENT SMOKE CLOUD!
        if (ud && ud.fireExtinguisher && ud.fireExtinguisher.alive) {
          const ext = ud.fireExtinguisher;
          this.arena.ruptureExtinguisher(ext);
          if (this.audio.playExtinguisherBurst) this.audio.playExtinguisherBurst(hit.point);
          this.spawnSparks(hit.point, normal, 0xe8f2ff, 18, 7.5);
          this.spawnSmokeScreen(hit.point);
          if (enemyManager.addSmokeZone) enemyManager.addSmokeZone(hit.point, 4.4, 7.5);
          if (this.callbacks.onExtinguisherBurst) this.callbacks.onExtinguisherBurst(hit.point);
          break;
        }

        // 3. WOODEN INTERIOR DOOR -> BALLISTIC LOCK BREACH / SPLINTER DEBRIS / WALLBANG PENETRATION!
        if (ud && ud.door && ud.door.state !== 'BREACHED') {
          const door = ud.door;
          if (!door.isBreachC4) {
            // Precision ballistic lock shoot-out pops door latch open!
            if (
              door.state === 'CLOSED' &&
              this.arena.isNearDoorLock &&
              this.arena.isNearDoorLock(door, hit.point)
            ) {
              this.arena.shootDoorLock(door, w.id === 'r870');
              if (this.audio.playLockSnap) this.audio.playLockSnap(hit.point);
              else this.audio.playWoodSplinter(true, hit.point);
              this.spawnSparks(hit.point, normal, 0xffd866, 16, 7.6);
              this.spawnFloorDebris(hit.point, normal, 'wood', 6, 3.8);
              if (this.callbacks.onDoorLockShot) this.callbacks.onDoorLockShot(door);
              break;
            }
            this.audio.playWoodSplinter(w.id === 'r870', hit.point);
            this.spawnSparks(hit.point, normal, 0x9c6e42, 12, 6.2, true);
            this.spawnFloorDebris(hit.point, normal, 'wood', w.id === 'r870' ? 9 : 4, 3.8);
            this.spawnSmokePuff(hit.point.clone().addScaledVector(normal, 0.08), normal, 0x8a755e, 0.38, 0.65, 0.34);
            this.spawnDecal(hit.point, normal);
            door.hp -= w.damage;
            if (door.hp <= 0 && (door.state === 'CLOSED' || door.state === 'PEEKED')) {
              const res = this.arena.openDoor(door, true);
              this.audio.playWoodSplinter(true, door.center);
              this.spawnFloorDebris(door.center, normal, 'wood', 10, 4.5);
              if (res === 'TRIPWIRE_DETONATED' && this.callbacks.onTripwireDetonated) {
                this.callbacks.onTripwireDetonated(door.center.clone());
              }
            }
            penDamageScale *= 0.75; // Wallbang penetration!
            continue;
          } else {
            this.spawnSparks(hit.point, normal, 0xffd27a, 8);
            this.spawnDecal(hit.point, normal);
            break;
          }
        }

        // 3.5 UNARMED CIVILIAN HIT (ROE VIOLATION!)
        if (ud && ud.civilian && ud.civilian.alive) {
          const isHead = ud.hitzone === 'HEAD';
          const dmg = Math.round(w.damage * (isHead ? 2.0 : 1.0) * penDamageScale);
          const killed = ud.civilian.takeDamage(dmg, rayDir);
          this.spawnSparks(hit.point, normal, 0x9c2220, 6);
          if (this.callbacks.onHitCivilian) {
            this.callbacks.onHitCivilian(ud.civilian, killed);
          }
          break;
        }

        // 4. HOSTILE INSURGENT HIT (with hit-zone directional stagger!)
        if (ud && ud.enemy && ud.enemy.alive) {
          const isHead = ud.hitzone === 'HEAD';
          const mult = isHead ? w.headMult : ud.hitzone === 'LIMB' ? 0.85 : 1.0;
          let falloff = 1.0;
          if (w.id === 'r870') falloff = Math.max(0.35, 1 - Math.max(0, hit.distance - 8) / 24);
          const dmg = Math.round(w.damage * mult * falloff * penDamageScale);
          const isWallbang = penDamageScale < 0.99;
          const killed = ud.enemy.takeDamage(dmg, isHead, rayDir, w.knockback, ud.hitzone);
          this.spawnSparks(hit.point, normal, isHead ? 0xffd866 : 0xa82820, isHead ? 10 : 6);
          if (this.callbacks.onHitEnemy) {
            this.callbacks.onHitEnemy(ud.enemy, dmg, isHead, killed, w.name, p > 0, false, isWallbang);
          }
          break;
        }

        // 5. SOLID WALL / FURNITURE / PERSISTENT PLASTER RUBBLE & DUST!
        this.spawnSparks(hit.point, normal, w.id === 'r870' ? 0xff8a30 : 0xd8c8a8, 6);
        if (p % 2 === 0) {
          this.spawnFloorDebris(hit.point, normal, 'plaster', w.id === 'r870' ? 3 : 2, 3.0);
        }
        this.spawnSmokePuff(hit.point.clone().addScaledVector(normal, 0.1), normal, 0x9aa4ae, 0.42, 0.7, 0.38);
        this.spawnDecal(hit.point, normal);
        break;
      }

      if (w.pellets === 1 || p % 2 === 0) {
        this.spawnTracer(muzzleStart, endPoint, w.tracerColor);
      }
    }

    if (st.mag === 0 && st.reserve > 0) {
      setTimeout(() => {
        if (!this.isReloading && this.currentState.mag === 0 && this.currentState.reserve > 0) {
          this.startReload();
        }
      }, 190);
    }
  }

  triggerFlashbang(center, player, enemyManager) {
    const dist = player.position.distanceTo(center);
    this.audio.playFlashbangDetonate(dist, center);
    this.lastLoudShotTime = performance.now() * 0.001;
    this.lastLoudPos.copy(center);
    player.addShake(Math.max(0.12, Math.min(0.45, 5 / (dist + 2))));

    const light = new THREE.PointLight(0xffffff, 95, 24, 1.4);
    light.position.copy(center).add(new THREE.Vector3(0, 0.5, 0));
    this.scene.add(light);
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    sphere.position.copy(center);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.5, 20),
      new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(center);
    this.scene.add(sphere, ring);
    this.explosions.push({ sphere, ring, light, age: 0, maxAge: 0.34, radius: 6 });

    for (let k = 0; k < 5; k++) {
      this.spawnSmokePuff(
        center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8)),
        new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.2 + Math.random(), (Math.random() - 0.5) * 1.4),
        0xd8e4f0,
        0.9,
        1.4,
        0.42
      );
    }

    const stunned = enemyManager.stunRadius(center, 10.8, 5.0);
    if (this.callbacks.onFlashbang) this.callbacks.onFlashbang(dist, stunned);
  }

  triggerExplosion(center, radius, maxDamage, player, enemyManager, sourceLabel = 'C4 破门爆破', friendlySafe = true) {
    const playerDist = player.position.distanceTo(center);
    this.audio.playExplosion(playerDist, center);
    this.lastLoudShotTime = performance.now() * 0.001;
    this.lastLoudPos.copy(center);
    player.addShake(Math.max(0.18, Math.min(0.85, 11 / (playerDist + 3))));
    this.spawnFloorDebris(center, new THREE.Vector3(-1, 0.35, 0), 'plaster', 16, 6.5);
    this.spawnFloorDebris(center, new THREE.Vector3(-1, 0.35, 0), 'wood', 10, 5.8);

    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff922e, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    sphere.position.copy(center);
    this.scene.add(sphere);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.9, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(center.x, center.y - 0.4, center.z);
    this.scene.add(ring);

    const light = new THREE.PointLight(0xff8426, 62, 26, 1.5);
    light.position.copy(center).add(new THREE.Vector3(0, 0.6, 0));
    this.scene.add(light);

    this.explosions.push({ sphere, ring, light, age: 0, maxAge: 0.52, radius });
    this.spawnSparks(center, new THREE.Vector3(-1, 0.4, 0), 0xff9a36, 32, 12.5, true);

    for (let k = 0; k < 10; k++) {
      const off = new THREE.Vector3((Math.random() - 0.5) * 1.8, (Math.random() - 0.3) * 1.2, (Math.random() - 0.5) * 1.8);
      const isFire = k < 3;
      this.spawnSmokePuff(
        center.clone().add(off),
        new THREE.Vector3(-2.5 + Math.random() * 1.2, 1.4 + Math.random() * 2.0, (Math.random() - 0.5) * 2.2),
        isFire ? 0xff7e26 : 0x323840,
        isFire ? 1.3 : 1.9,
        isFire ? 0.65 : 2.6,
        isFire ? 0.68 : 0.56
      );
    }
    if (this.callbacks.onExplosion) this.callbacks.onExplosion(playerDist);

    for (const enemy of enemyManager.enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(center);
      if (dist <= radius) {
        const dmg = Math.round(maxDamage * (1 - (dist / radius) * 0.6));
        const pushDir = enemy.position.clone().sub(center).normalize();
        const killed = enemy.takeDamage(dmg, false, pushDir, 14.0);
        if (this.callbacks.onHitEnemy) {
          this.callbacks.onHitEnemy(enemy, dmg, false, killed, sourceLabel, false, false, false);
        }
      }
    }

    if (!friendlySafe && playerDist < radius * 0.55) {
      const selfDmg = Math.round(28 * (1 - playerDist / (radius * 0.55)));
      if (selfDmg > 4 && this.callbacks.onPlayerDamaged) {
        this.callbacks.onPlayerDamaged(selfDmg, center);
      }
    }
  }

  spawnTracer(start, end, colorHex) {
    const dist = start.distanceTo(end);
    if (dist < 0.35) return;
    const len = Math.min(dist, 4.0);
    const geo = new THREE.BoxGeometry(0.018, 0.018, len);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const dir = end.clone().sub(start).normalize();
    mesh.position.copy(start).addScaledVector(dir, len * 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, dir, speed: 210, remaining: dist, life: 0.12 });
  }

  spawnSparks(pos, normal, colorHex, count = 6, speedScale = 6.0, isDebris = false, size = 1) {
    const mat = isDebris
      ? new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.7, transparent: true, opacity: 1 })
      : new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
    const geo = isDebris ? this.splinterGeo : this.sparkGeo;

    for (let i = 0; i < count; i++) {
      if (this.sparks.length > 110) {
        const old = this.sparks.shift();
        this.scene.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.scale.setScalar(size);
      mesh.position.copy(pos);
      const vel = normal
        .clone()
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.7, Math.random() * 1.2, (Math.random() - 0.5) * 1.7))
        .normalize()
        .multiplyScalar(speedScale * (0.45 + Math.random() * 0.95));
      mesh.lookAt(pos.clone().add(vel));
      this.scene.add(mesh);
      this.sparks.push({ mesh, vel, life: (isDebris ? 0.45 : 0.18) + Math.random() * 0.25, isDebris });
    }
  }

  spawnSmokeScreen(center) {
    // Billowing gray tactical smoke screen for 3F HVT "Black Wolf" concealment!
    for (let i = 0; i < 6; i++) {
      const jitter = new THREE.Vector3((Math.random() - 0.5) * 1.9, 0.55 + Math.random() * 0.85, (Math.random() - 0.5) * 1.9);
      const drift = new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.22 + Math.random() * 0.18, (Math.random() - 0.5) * 0.45);
      this.spawnSmokePuff(center.clone().add(jitter), drift, 0x9aa4ae, 1.55, 5.2, 0.62);
    }
  }

  spawnSmokePuff(pos, velDir, colorHex, startScale = 0.5, maxAge = 0.8, opacity = 0.42) {
    if (!this.smokeTexture) return;
    if (this.smokeClouds.length > 48) {
      const old = this.smokeClouds.shift();
      this.scene.remove(old.sprite);
    }
    const mat = new THREE.SpriteMaterial({
      map: this.smokeTexture,
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.setScalar(startScale);
    this.scene.add(sprite);
    this.smokeClouds.push({
      sprite,
      vel: velDir.clone(),
      startScale,
      baseOpacity: opacity,
      age: 0,
      maxAge,
    });
  }

  spawnFloorDebris(pos, normal, kind = 'wood', count = 4, speedScale = 3.6) {
    const geo = kind === 'glass'
      ? this.debrisGlassGeo
      : kind === 'plaster'
      ? this.debrisPlasterGeo
      : kind === 'brass'
      ? this.debrisBrassGeo
      : kind === 'hull'
      ? this.debrisHullGeo
      : this.debrisWoodGeo;
    const mat = kind === 'glass'
      ? this.debrisGlassMat
      : kind === 'plaster'
      ? this.debrisPlasterMat
      : kind === 'brass'
      ? this.debrisBrassMat
      : kind === 'hull'
      ? this.debrisHullMat
      : this.debrisWoodMat;

    for (let i = 0; i < count; i++) {
      if (this.persistentDebris.length >= 160) {
        const oldest = this.persistentDebris.shift();
        this.scene.remove(oldest.mesh);
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      if (kind === 'wood') {
        mesh.scale.set(0.6 + Math.random() * 0.9, 1, 0.5 + Math.random() * 1.1);
      } else if (kind === 'glass' || kind === 'plaster') {
        const s = 0.65 + Math.random() * 0.9;
        mesh.scale.set(s, 1, s);
      }
      mesh.rotation.set(Math.random() * 3, Math.random() * 6.28, Math.random() * 3);
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      const vel = normal
        .clone()
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.35, 0.35 + Math.random() * 0.95, (Math.random() - 0.5) * 1.35))
        .normalize()
        .multiplyScalar(speedScale * (0.45 + Math.random() * 0.75));
      this.persistentDebris.push({
        mesh,
        vel,
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
        settled: false,
        bounces: 0,
        isCylinder: kind === 'brass' || kind === 'hull',
      });
    }
  }

  spawnDecal(pos, normal) {
    if (this.decals.length >= 70) {
      const oldest = this.decals.shift();
      this.scene.remove(oldest);
    }
    const mesh = new THREE.Mesh(this.decalGeo, this.decalMat);
    mesh.position.copy(pos).addScaledVector(normal, 0.014);
    mesh.lookAt(pos.clone().add(normal));
    mesh.userData.noAO = true;
    this.scene.add(mesh);
    this.decals.push(mesh);
  }

  update(dt, realDt, player, enemyManager, nvgActive = false, cantedMode = false) {
    const fwd = this._fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const right = this._right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = this._up.set(0, 1, 0).applyQuaternion(this.camera.quaternion);

    // Track Shadow-Casting SureFire Flashlight + Camera-Safe Volumetric Dust Cone cleanly with barrel!
    if (this.flashlightOn) {
      this.flashlight.position
        .copy(this.camera.position)
        .addScaledVector(right, 0.17)
        .addScaledVector(up, -0.07)
        .addScaledVector(fwd, 0.30);
      this.flashlightTarget.position.copy(this.camera.position).addScaledVector(fwd, 12.0);
      this.flashlightTarget.updateMatrixWorld();
      this.flashBounce.position.copy(this.camera.position).addScaledVector(fwd, 1.45);

      this.flashlightCone.visible = !nvgActive;
      this.flashlightCone.position.copy(this.flashlight.position);
      this.flashlightCone.quaternion.copy(this.camera.quaternion);
    } else {
      this.flashlightCone.visible = false;
    }

    // Decay Dynamic World Muzzle Flash Bounce Light
    if (this.muzzleBounceTimer > 0) {
      this.muzzleBounceTimer = Math.max(0, this.muzzleBounceTimer - realDt);
      const frac = this.muzzleBounceTimer / this.muzzleBounceMax;
      this.muzzleBounceLight.intensity = frac * frac * this.muzzleBouncePeak;
    } else if (this.muzzleBounceLight.intensity > 0) {
      this.muzzleBounceLight.intensity = 0;
    }

    // Project sharp NVG / Canted IR Laser Impact Dot onto walls/doors/hostiles (throttled 30Hz, zero GC alloc!)
    const wCur = this.currentWeapon;
    let irLaserDist = this._lastLaserDist;
    const showIrDot = (nvgActive || cantedMode) && (wCur.id === 'm4a1' || wCur.id === 'mp7') && !this.isReloading && !player.isSprinting && !this.viewmodel.isBusyAction;
    if (showIrDot) {
      this._laserTick = (this._laserTick + 1) % 2;
      if (this._laserTick === 0) {
        this.raycaster.set(this.camera.position, fwd);
        this.raycaster.far = 36;
        this._laserTargets.length = 0;
        const occluders = this.arena.occluderMeshes || this.arena.worldMeshes;
        for (let i = 0; i < occluders.length; i++) this._laserTargets.push(occluders[i]);
        if (this.arena.doorMeshes) {
          for (let i = 0; i < this.arena.doorMeshes.length; i++) {
            const dm = this.arena.doorMeshes[i];
            if (dm.userData.door && dm.userData.door.state !== 'BREACHED') this._laserTargets.push(dm);
          }
        }
        const eMeshes = enemyManager.getHitMeshes();
        for (let i = 0; i < eMeshes.length; i++) this._laserTargets.push(eMeshes[i]);
        if (enemyManager.getCivilianHitMeshes) {
          const cMeshes = enemyManager.getCivilianHitMeshes();
          for (let i = 0; i < cMeshes.length; i++) this._laserTargets.push(cMeshes[i]);
        }
        const lHits = this.raycaster.intersectObjects(this._laserTargets, false);
        if (lHits.length > 0) {
          const lh = lHits[0];
          this._lastLaserDist = lh.distance;
          irLaserDist = lh.distance;
          this.irLaserDot.visible = true;
          this.irLaserDot.position.copy(lh.point).addScaledVector(fwd, -0.04);
          const dotScale = THREE.MathUtils.clamp(0.065 + lh.distance * 0.0085, 0.075, 0.24);
          this.irLaserDot.scale.setScalar(dotScale);
        } else {
          this.irLaserDot.visible = false;
        }
      }
    } else {
      this.irLaserDot.visible = false;
    }

    this.fireCooldown = Math.max(0, this.fireCooldown - realDt);
    this.meleeCooldown = Math.max(0, this.meleeCooldown - realDt);
    this.grenadeCooldown = Math.max(0, this.grenadeCooldown - realDt);
    this.dynamicSpread = Math.max(0, this.dynamicSpread - realDt * 0.088);

    if (this.pendingGrenadeTimer > 0) {
      this.pendingGrenadeTimer -= realDt;
      if (this.pendingGrenadeTimer <= 0 && this.pendingGrenadePlayer) {
        this._spawnPhysicalGrenade(this.pendingGrenadePlayer, this.pendingGrenadeDoor || null);
        this.pendingGrenadePlayer = null;
        this.pendingGrenadeDoor = null;
      }
    }

    let reloadFrac = 0;
    if (this.isReloading) {
      this.reloadTimer -= realDt;
      reloadFrac = 1 - Math.max(0, this.reloadTimer) / this.reloadDuration;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const w = this.currentWeapon;
        const st = this.currentState;
        const need = w.magSize - st.mag;
        const take = Math.min(need, st.reserve);
        st.mag += take;
        st.reserve -= take;
      }
    }

    if (
      this.isFiring &&
      !this.isReloading &&
      !this.viewmodel.isBusyAction &&
      !player.isSprinting &&
      this.fireCooldown <= 0 &&
      !this.semiLock
    ) {
      this._fireShot(player, enemyManager);
    }

    // Plate, melee and grenade actions may interrupt a reload.
    if (!this.isReloading && reloadFrac === 0) this.viewmodel.isReloading = false;
    this.viewmodel.update(realDt, {
      isADS: this.isADS && !player.isSprinting,
      isSprinting: player.isSprinting,
      isSliding: player.isSliding,
      isCrouching: player.isCrouching,
      isMounted: player.isMounted,
      steadyAim: player.steadyAim,
      wallProximity: player.wallProximity,
      strafeInput: player.lastStrafeInput || 0,
      leanAmount: player.leanAmount,
      moveSpeed: Math.hypot(player.velocity.x, player.velocity.z),
      grounded: player.grounded,
      reloadFrac,
      hideForScope: false,
      nvgActive,
      cantedMode,
      irLaserDist,
      magFrac: this.currentState.mag / Math.max(1, this.currentWeapon.magSize),
    });

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      const step = t.speed * dt;
      t.mesh.position.addScaledVector(t.dir, step);
      t.remaining -= step;
      t.life -= dt;
      t.mesh.material.opacity = Math.max(0, t.life / 0.12);
      if (t.remaining <= 0 || t.life <= 0) {
        this.scene.remove(t.mesh);
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 15 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.isDebris) {
        s.mesh.rotation.x += dt * 11;
        s.mesh.rotation.z += dt * 9;
      }
      s.mesh.material.opacity = Math.max(0, s.life * (s.isDebris ? 2.4 : 4.2));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }

    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const c = this.smokeClouds[i];
      c.age += dt;
      const frac = c.age / c.maxAge;
      c.sprite.position.addScaledVector(c.vel, dt);
      c.vel.multiplyScalar(0.95);
      c.sprite.scale.setScalar(c.startScale * (1 + frac * 2.2));
      c.sprite.material.opacity = Math.max(0, (1 - frac) * c.baseOpacity);
      if (c.age >= c.maxAge) {
        this.scene.remove(c.sprite);
        this.smokeClouds.splice(i, 1);
      }
    }

    // Settle persistent wood splinters, glass shards, plaster chips & spent brass casings onto floorboards!
    for (let i = 0; i < this.persistentDebris.length; i++) {
      const db = this.persistentDebris[i];
      if (db.settled) continue;
      db.vel.y -= 17.0 * dt;
      db.mesh.position.addScaledVector(db.vel, dt);
      db.mesh.rotation.x += db.rotVel.x * dt;
      db.mesh.rotation.y += db.rotVel.y * dt;
      db.mesh.rotation.z += db.rotVel.z * dt;
      const { groundY } = this.arena.getGroundHeight(db.mesh.position.x, db.mesh.position.z, db.mesh.position.y);
      if (db.mesh.position.y <= groundY + 0.010) {
        db.mesh.position.y = groundY + 0.010;
        db.bounces++;
        if (db.bounces <= 1 && Math.abs(db.vel.y) > 1.2) {
          db.vel.y = -db.vel.y * 0.28;
          db.vel.x *= 0.42;
          db.vel.z *= 0.42;
          db.rotVel.multiplyScalar(0.45);
        } else {
          db.settled = true;
          db.vel.set(0, 0, 0);
          db.mesh.rotation.x = db.isCylinder ? Math.PI / 2 : 0;
          db.mesh.rotation.z = 0;
        }
      }
    }

    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      const g = this.activeGrenades[i];
      g.fuse -= dt;
      g.vel.y -= 18 * dt;
      const prev = g.pos.clone();
      g.pos.addScaledVector(g.vel, dt);
      g.mesh.rotation.x += dt * 7;
      g.mesh.rotation.z += dt * 5;
      g.led.visible = Math.floor(g.fuse * 14) % 2 === 0;

      const { groundY } = this.arena.getGroundHeight(g.pos.x, g.pos.z, g.pos.y);
      if (g.pos.y < groundY + 0.08) {
        g.pos.y = groundY + 0.08;
        if (Math.abs(g.vel.y) > 1.2) {
          g.vel.y = -g.vel.y * 0.45;
          g.vel.x *= 0.72;
          g.vel.z *= 0.72;
          this.audio.playGrenadeBounce(Math.min(1, Math.abs(g.vel.y) / 6), g.pos);
        } else {
          g.vel.y = 0;
          g.vel.x *= 0.85;
          g.vel.z *= 0.85;
        }
      }

      const clamped = g.pos.clone();
      this.arena.resolveHorizontalCollision(clamped, 0.12, g.pos.y, 0.2);
      if (Math.abs(clamped.x - g.pos.x) > 0.001) {
        g.pos.x = clamped.x;
        g.vel.x *= -0.5;
        this.audio.playGrenadeBounce(0.6, g.pos);
      }
      if (Math.abs(clamped.z - g.pos.z) > 0.001) {
        g.pos.z = clamped.z;
        g.vel.z *= -0.5;
        this.audio.playGrenadeBounce(0.6, g.pos);
      }
      if (prev.distanceToSquared(g.pos) < 1e-6) g.vel.set(0, 0, 0);

      if (g.fuse <= 0) {
        const blastPos = g.pos.clone();
        this.scene.remove(g.mesh);
        this.activeGrenades.splice(i, 1);
        this.triggerFlashbang(blastPos, player, enemyManager);
      }
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.age += dt;
      const frac = ex.age / ex.maxAge;
      const s = 1 + frac * ex.radius * 0.75;
      ex.sphere.scale.setScalar(s);
      ex.sphere.material.opacity = Math.max(0, (1 - frac) * 0.85);
      ex.ring.scale.setScalar(1 + frac * ex.radius * 1.4);
      ex.ring.material.opacity = Math.max(0, (1 - frac) * 0.8);
      ex.light.intensity = Math.max(0, (1 - frac) * 60);
      if (ex.age >= ex.maxAge) {
        this.scene.remove(ex.sphere);
        this.scene.remove(ex.ring);
        this.scene.remove(ex.light);
        this.explosions.splice(i, 1);
      }
    }

    return {
      reloadFrac,
      showScope: false,
      crosshairSpread: Math.min(1.6, this.dynamicSpread * 38 + (player.isSprinting ? 0.8 : 0)),
    };
  }
}
