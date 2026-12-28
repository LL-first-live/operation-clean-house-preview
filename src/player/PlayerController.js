import * as THREE from 'three';

export class PlayerController {
  constructor(camera, arena, audio) {
    this.camera = camera;
    this.arena = arena;
    this.audio = audio;

    this.position = new THREE.Vector3(0, 0, 24);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;

    // High-Stakes Lethal CQB Vitals (2 ceramic plates, NO bullet-sponge crutch!)
    this.maxHealth = 100;
    this.health = 100;
    this.maxArmor = 100;
    this.armor = 50;
    this.armorPlates = 2;
    this.maxPlates = 3;
    this.adrenaline = 100;
    this.bulletTimeActive = false;
    this.invulnGrace = 0;
    this.lastStandReady = true;
    this.breachSlowMoTimer = 0; // Automatic 3.2s C4 Breach Slow-Motion!
    this.suppressRightLeanTimer = 0;

    // Movement & Action state
    this.radius = 0.48;
    this.standEyeHeight = 1.66;
    this.crouchEyeHeight = 1.05;
    this.currentEyeHeight = this.standEyeHeight;
    this.grounded = true;
    this.wasGrounded = true;
    this.fallSpeed = 0;
    this.onMetal = false;
    this.isCrouching = false;
    this.isSprinting = false;
    this.isSliding = false;
    this.slideTimer = 0;
    this.slideDir = new THREE.Vector3();

    // Tactical Lean (Q / E), Cover Mounting, Wall Proximity & Tactical Dash (Alt)!
    this.leanAmount = 0; // -1 left .. +1 right
    this.isMounted = false;
    this.wallProximity = 0;
    this.breath = 1;
    this.breathSpent = this.steadyAim = this.quietStep = false;
    this.footfall = 0;
    this.lastStrafeInput = 0;
    this._proxRay = new THREE.Raycaster();
    this._fwdDir = new THREE.Vector3();
    this._mountDir = new THREE.Vector3();
    this._leanRayOrigin = new THREE.Vector3();
    this._leanRayDir = new THREE.Vector3();
    this._proxTargets = [];
    this._proxTick = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashDir = new THREE.Vector3();

    // Armor Plate Insertion state (H)
    this.plateTimer = 0;

    this.stepTimer = 0;
    this.headbobPhase = 0;
    this.regenDelay = 0;
    this.landCamDip = 0;

    // Camera recoil & screen shake
    this.shakeIntensity = 0;
    this.recoilRoll = 0;
    this.recoilRollVel = 0;
    this.sensitivity = 1.0;
    this.invertY = false;
    this.reduceMotion = false;
    this.baseFov = 82;
    this.currentFov = 82;

    this.onLand = null;

    this.keys = {};
    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      // A consumed interaction must not turn into a right lean while E repeats.
      if (e.code === 'KeyE' && e.repeat) return;
      this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  setArena(arena) {
    this.arena = arena;
  }

  triggerBreachSlowMo(duration = 3.2) {
    this.breachSlowMoTimer = duration;
    this.audio.playBulletTimeToggle(true);
  }

  clearInputs() {
    this.steadyAim = this.quietStep = false;
    this.footfall = 0;
    this.keys = {};
    this.velocity.set(0, 0, 0);
    this.isSprinting = false;
    this.isSliding = false;
    this.isCrouching = false;
    this.dashTimer = 0;
  }

  reset(spawnPos) {
    this.breachSlowMoTimer = 0;
    this.position.copy(spawnPos);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.health = this.maxHealth;
    this.armor = 50;
    this.armorPlates = 2;
    this.adrenaline = 100;
    this.bulletTimeActive = false;
    this.invulnGrace = 0;
    this.lastStandReady = true;
    this.suppressRightLeanTimer = 0;
    this.isSliding = false;
    this.slideTimer = 0;
    this.leanAmount = 0;
    this.isMounted = false;
    this.wallProximity = 0;
    this.breath = 1;
    this.breathSpent = this.steadyAim = this.quietStep = false;
    this.footfall = 0;
    this.lastStrafeInput = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.plateTimer = 0;
    this.shakeIntensity = 0;
    this.recoilRoll = 0;
    this.recoilRollVel = 0;
    this.regenDelay = 0;
    this.landCamDip = 0;
    this.keys = {};
  }

  handleMouseMove(dx, dy) {
    const sens = 0.0021 * this.sensitivity * (this.currentFov / this.baseFov);
    this.yaw -= dx * sens;
    this.pitch -= dy * sens * (this.invertY ? -1 : 1);
    this.pitch = Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, this.pitch));
  }

  addRecoil(pitchKick, yawKick, rollKick = 0) {
    this.pitch = Math.min(Math.PI * 0.48, this.pitch + pitchKick);
    this.yaw += yawKick;
    this.recoilRollVel += rollKick * 12.0;
  }

  addShake(amount) {
    this.shakeIntensity = Math.min(1.0, this.shakeIntensity + amount);
  }

  suppressRightLean(duration = 0.30) {
    this.suppressRightLeanTimer = Math.max(this.suppressRightLeanTimer, duration);
  }

  triggerDash() {
    if (this.dashCooldown > 0 || this.dashTimer > 0) return false;
    let forward = 0;
    let strafe = 0;
    if (this.keys['KeyW']) forward += 1;
    if (this.keys['KeyS']) forward -= 1;
    if (this.keys['KeyD']) strafe += 1;
    if (this.keys['KeyA']) strafe -= 1;
    if (forward === 0 && strafe === 0) forward = 1;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    this.dashDir.set(-sinY * forward + cosY * strafe, 0, -cosY * forward - sinY * strafe).normalize();
    this.dashTimer = 0.16;
    this.dashCooldown = 1.65;
    this.isSliding = false;
    this.audio.playDash();
    return true;
  }

  startArmorPlate() {
    if (this.plateTimer > 0 || this.armorPlates <= 0 || this.armor >= this.maxArmor) return false;
    this.plateTimer = 0.95;
    this.audio.playArmorPlate();
    return true;
  }

  // Grounded CQB Adrenaline Feedback (NO free HP/armor lifesteal!)
  onKillSiphon(isHeadshot = false, isMelee = false) {
    this.adrenaline = Math.min(100, this.adrenaline + (isMelee ? 26 : isHeadshot ? 20 : 10));
  }

  takeDamage(amount) {
    if (this.invulnGrace > 0) return false;
    this.regenDelay = 4.2; // Must break line of sight & take cover to recover!
    this.addShake(Math.min(0.36, amount * 0.012));
    this.audio.playDamageTaken();

    if (this.armor > 0) {
      const absorb = Math.min(this.armor, amount * 0.55);
      this.armor = Math.max(0, this.armor - absorb);
      amount -= absorb;
    }

    const prevHp = this.health;
    this.health = Math.max(0, this.health - amount);

    // Tight Last-Stand Mercy Frame (0.35s) — careless open crossfire is genuinely lethal!
    if (this.health <= 0 && prevHp > 18 && this.lastStandReady) {
      this.health = 14;
      this.invulnGrace = 0.35;
      this.lastStandReady = false;
      return false;
    }
    return this.health <= 0;
  }

  heal(hp, armor = 35, plates = 1) {
    const needed = this.health < this.maxHealth || this.armor < this.maxArmor || this.armorPlates < this.maxPlates;
    if (!needed) return false;
    this.health = Math.min(this.maxHealth, this.health + hp);
    this.armor = Math.min(this.maxArmor, this.armor + armor);
    this.armorPlates = Math.min(this.maxPlates, this.armorPlates + plates);
    if (this.health > 45) this.lastStandReady = true;
    this.audio.playPickup(true);
    return true;
  }

  toggleBulletTime() {
    if (!this.bulletTimeActive && this.adrenaline >= 20) {
      this.bulletTimeActive = true;
      this.audio.playBulletTimeToggle(true);
      return true;
    } else if (this.bulletTimeActive) {
      this.bulletTimeActive = false;
      this.audio.playBulletTimeToggle(false);
      return false;
    }
    return false;
  }

  getEyePosition(out = new THREE.Vector3()) {
    return out.copy(this.camera.position);
  }

  getForward(out = new THREE.Vector3()) {
    this.camera.getWorldDirection(out);
    return out;
  }

  update(dt, realDt, { isADS, weaponSpeedMult, adsFov, hasInteract = false }) {
    if (this.invulnGrace > 0) this.invulnGrace = Math.max(0, this.invulnGrace - realDt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - realDt);
    if (this.breachSlowMoTimer > 0) this.breachSlowMoTimer = Math.max(0, this.breachSlowMoTimer - realDt);
    if (this.suppressRightLeanTimer > 0) this.suppressRightLeanTimer = Math.max(0, this.suppressRightLeanTimer - realDt);

    // Complete Warzone Armor Plate Insertion!
    if (this.plateTimer > 0) {
      this.plateTimer -= realDt;
      if (this.plateTimer <= 0) {
        this.plateTimer = 0;
        if (this.armorPlates > 0) {
          this.armorPlates--;
          this.armor = Math.min(this.maxArmor, this.armor + 55);
        }
      }
    }

    // Bullet-time adrenaline gauge
    if (this.bulletTimeActive) {
      this.adrenaline = Math.max(0, this.adrenaline - realDt * 24);
      if (this.adrenaline <= 0) {
        this.bulletTimeActive = false;
        this.audio.playBulletTimeToggle(false);
      }
    } else {
      this.adrenaline = Math.min(100, this.adrenaline + realDt * 9.5);
    }

    // Realistic slow cover-only auto-health regeneration
    if (this.regenDelay > 0) {
      this.regenDelay -= realDt;
    } else if (this.health > 0 && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + realDt * 14.0);
      if (this.health > 65) this.lastStandReady = true;
    }

    // Tactical Lean Left (Q) / Right (E) — suppressed automatically while interacting with doors/breaker/C4!
    let leanTarget = 0;
    if (this.keys['KeyQ']) leanTarget -= 1;
    if (this.keys['KeyE'] && !hasInteract && this.suppressRightLeanTimer <= 0) leanTarget += 1;
    if (this.isSprinting || this.isSliding) leanTarget = 0;
    this.leanAmount = THREE.MathUtils.lerp(this.leanAmount, leanTarget, Math.min(1, realDt * 12));

    // Movement Input
    let forward = 0;
    let strafe = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) forward += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) forward -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) strafe += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) strafe -= 1;
    this.lastStrafeInput = strafe;

    const crouchPressed = !!(this.keys['KeyC'] || this.keys['ControlLeft']);
    const sprintPressed = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']);

    const stationary = !forward && !strafe && this.grounded && !this.isSliding && this.dashTimer <= 0;
    if (!sprintPressed && this.breath > .38) this.breathSpent = false;
    this.steadyAim = stationary && isADS && sprintPressed && !this.breathSpent;
    this.breath = THREE.MathUtils.clamp(this.breath + realDt*(this.steadyAim ? -1/3 : 1/5),0,1);
    if (!this.breath) this.breathSpent = true;
    this.quietStep = crouchPressed && sprintPressed && !this.isSprinting && !this.isSliding && !this.steadyAim;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const wishDir = new THREE.Vector3(
      -sinY * forward + cosY * strafe,
      0,
      -cosY * forward - sinY * strafe
    );
    if (wishDir.lengthSq() > 0.001) wishDir.normalize();

    // Tactical Slide (`Shift` -> `C`) — grounded tight room-clearing slide
    if (crouchPressed && this.isSprinting && this.grounded && !this.isSliding && wishDir.lengthSq() > 0.1) {
      this.isSliding = true;
      this.slideTimer = 0.42;
      this.slideDir.copy(wishDir);
      this.audio.playSlide();
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= realDt;
      this.velocity.x = this.dashDir.x * 7.2;
      this.velocity.z = this.dashDir.z * 7.2;
      this.isSprinting = false;
    } else if (this.isSliding) {
      this.slideTimer -= realDt;
      const slideSpeed = 8.8 * (0.45 + 0.55 * (this.slideTimer / 0.42));
      this.velocity.x = this.slideDir.x * slideSpeed;
      this.velocity.z = this.slideDir.z * slideSpeed;
      if (this.slideTimer <= 0 || !this.grounded) this.isSliding = false;
      this.isCrouching = true;
      this.isSprinting = false;
    } else {
      this.isCrouching = crouchPressed;
      this.isSprinting = sprintPressed && forward > 0 && !isADS && !this.isCrouching;

      // Grounded Modern Warfare (2019) Clean House CQB movement pacing!
      let targetSpeed = 3.8 * weaponSpeedMult;
      if (this.isSprinting) targetSpeed = 6.2 * weaponSpeedMult;
      else if (this.quietStep) targetSpeed = 1.16 * weaponSpeedMult;
      else if (this.isCrouching) targetSpeed = 2.1 * weaponSpeedMult;
      else if (isADS) targetSpeed = 2.2 * weaponSpeedMult;

      const accel = this.grounded ? 14.0 : 4.5;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, wishDir.x * targetSpeed, Math.min(1, realDt * accel));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, wishDir.z * targetSpeed, Math.min(1, realDt * accel));
    }

    // Subtle tactical hop (no moon jumps indoors!)
    if (this.keys['Space'] && this.grounded) {
      this.velocity.y = 4.8;
      this.grounded = false;
      this.isSliding = false;
    }

    this.velocity.y -= 21.0 * realDt;

    const moveStep = realDt * (this.bulletTimeActive ? 0.86 : 1.0);
    const totalDx = this.velocity.x * moveStep;
    const totalDz = this.velocity.z * moveStep;
    const playerH = this.isCrouching ? 1.25 : 1.85;
    // Sub-step horizontal movement (<= 0.14m per step) so sprinting/strafing/sliding NEVER clips through thin walls!
    const subSteps = Math.max(1, Math.ceil(Math.hypot(totalDx, totalDz) / 0.14));
    for (let s = 0; s < subSteps; s++) {
      this.position.x += totalDx / subSteps;
      this.position.z += totalDz / subSteps;
      this.arena.resolveHorizontalCollision(this.position, this.radius, this.position.y, playerH);
    }

    this.wasGrounded = this.grounded;
    if (!this.grounded) this.fallSpeed = Math.min(this.fallSpeed, this.velocity.y);

    this.position.y += this.velocity.y * moveStep;
    const { groundY, onMetal } = this.arena.getGroundHeight(this.position.x, this.position.z, this.position.y);
    this.onMetal = onMetal;

    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
    } else if (this.grounded && this.position.y - groundY < 0.35 && this.velocity.y <= 0) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Trigger tactile Landing Bounce & Thud!
    if (this.grounded && !this.wasGrounded && this.fallSpeed < -3.2) {
      const impact = Math.min(1.0, Math.abs(this.fallSpeed) / 11.5);
      this.landCamDip = 0.14 * impact;
      this.audio.playLand(impact);
      if (this.onLand) this.onLand(impact);
      this.fallSpeed = 0;
    } else if (this.grounded) {
      this.fallSpeed = 0;
    }

    this.landCamDip = THREE.MathUtils.lerp(this.landCamDip, 0, Math.min(1, realDt * 12));

    const targetEye = this.isCrouching ? this.crouchEyeHeight : this.standEyeHeight;
    this.currentEyeHeight = THREE.MathUtils.lerp(this.currentEyeHeight, targetEye, Math.min(1, realDt * 13));

    this.footfall = 0;
    // Footstep cadence
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.grounded && horizSpeed > 1.0 && !this.isSliding && this.dashTimer <= 0) {
      this.headbobPhase += realDt * (this.isSprinting ? 14.0 : 9.0);
      this.stepTimer -= realDt;
      if (this.stepTimer <= 0) {
        const soft = this.quietStep ? .16 : this.isCrouching ? .45 : 1;
        this.audio.playFootstep(this.isSprinting, this.onMetal, soft);
        this.footfall = (this.isSprinting ? 8.6 : 4.2) * soft;
        this.stepTimer = this.isSprinting ? 0.29 : this.isCrouching ? 0.54 : 0.42;
      }
    } else {
      this.stepTimer = 0.08;
    }

    // Dynamic FOV (ADS + Sprint + Slide + Dash punch!)
    let targetFov = this.baseFov;
    if (isADS) targetFov = adsFov;
    else if (this.dashTimer > 0) targetFov = this.baseFov + 14;
    else if (this.isSliding) targetFov = this.baseFov + 11;
    else if (this.isSprinting) targetFov = this.baseFov + 7;

    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, realDt * 13));
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const motionScale = this.reduceMotion ? 0.25 : 1.0;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - realDt * 2.6);
    const bobAmp = this.grounded && !isADS && !this.isSliding ? Math.min(1, horizSpeed / 7) * 0.055 * motionScale : 0;
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.14 * motionScale;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.14 * motionScale;

    // Build lightweight occluder list once per frame for both lean camera wall-clamp & wall-proximity check
    const occluders = this.arena.occluderMeshes || this.arena.worldMeshes;
    this._proxTargets.length = 0;
    for (let i = 0; i < occluders.length; i++) this._proxTargets.push(occluders[i]);
    if (this.arena.doorMeshes) {
      for (let i = 0; i < this.arena.doorMeshes.length; i++) {
        const dm = this.arena.doorMeshes[i];
        const st = dm.userData.door?.state;
        if (st === 'CLOSED' || st === 'PEEKED' || st === 'PLANTING') this._proxTargets.push(dm);
      }
    }

    // Anti-clip lateral camera shift for Q/E Tactical Lean (clamped cleanly before adjacent walls!)
    const eyeY = this.position.y + this.currentEyeHeight + Math.sin(this.headbobPhase) * bobAmp - this.landCamDip * motionScale + shakeY;
    let leanDist = this.leanAmount * 0.44;
    if (Math.abs(leanDist) > 0.02) {
      const sign = leanDist >= 0 ? 1 : -1;
      this._leanRayOrigin.set(this.position.x, eyeY, this.position.z);
      this._leanRayDir.set(cosY * sign, 0, -sinY * sign);
      this._proxRay.set(this._leanRayOrigin, this._leanRayDir);
      this._proxRay.far = Math.abs(leanDist) + 0.16;
      const leanHits = this._proxRay.intersectObjects(this._proxTargets, false);
      if (leanHits.length > 0) {
        leanDist = sign * Math.min(Math.abs(leanDist), Math.max(0, leanHits[0].distance - 0.16));
      }
    }
    const leanOffX = cosY * leanDist;
    const leanOffZ = -sinY * leanDist;

    this.camera.position.set(
      this.position.x + leanOffX + shakeX,
      eyeY,
      this.position.z + leanOffZ
    );

    // Spring-damped subtle camera recoil roll
    this.recoilRollVel += (-this.recoilRoll * 95.0 - this.recoilRollVel * 14.0) * realDt;
    this.recoilRoll = THREE.MathUtils.clamp(this.recoilRoll + this.recoilRollVel * realDt, -0.065, 0.065);

    const slideRoll = this.isSliding ? -0.095 * motionScale : 0;
    const leanRoll = -this.leanAmount * 0.175 * (this.reduceMotion ? 0.55 : 1.0);
    const strafeRoll = -strafe * 0.016 * (isADS ? 0.2 : 1.0) * motionScale;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = THREE.MathUtils.lerp(
      this.camera.rotation.z,
      slideRoll + leanRoll + strafeRoll + this.recoilRoll * motionScale,
      Math.min(1, realDt * 18)
    );

    // Throttled zero-alloc wall-proximity pullback & corner cover-mount detection (20Hz, smoothly lerped!)
    this._proxTick = (this._proxTick + 1) % 3;
    if (this._proxTick === 0) {
      this._fwdDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      this._proxRay.set(this.camera.position, this._fwdDir);
      this._proxRay.far = 0.72;
      const proxHits = this._proxRay.intersectObjects(this._proxTargets, false);
      this.wallProximity = proxHits.length > 0
        ? THREE.MathUtils.clamp((0.72 - proxHits[0].distance) / 0.40, 0, 1)
        : 0;

      if (Math.abs(this.leanAmount) > 0.35 && isADS && this.wallProximity < 0.45) {
        this._mountDir.set(this.leanAmount > 0 ? -1 : 1, 0, 0).applyQuaternion(this.camera.quaternion);
        this._proxRay.set(this.camera.position, this._mountDir);
        this._proxRay.far = 0.85;
        this.isMounted = this._proxRay.intersectObjects(this._proxTargets, false).length > 0;
      } else {
        this.isMounted = false;
      }
    }

    return { horizSpeed };
  }
}
