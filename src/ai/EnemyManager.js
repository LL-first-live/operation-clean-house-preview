import * as THREE from 'three';
import { Enemy } from './Enemy.js';
import { Civilian } from './Civilian.js';

export const DIFFICULTY_PRESETS = {
  STANDARD: {
    label: '写实特工',
    description: '警觉较慢，掩体外停留更久。适合第一次潜入。',
    reaction: .48, hearing: .68, peripheral: .30, exposure: 1.18, regroup: 1.14, duck: .42,
    dmgMult: 0.72,
    fireDelayMult: 1.25,
    projSpeedMult: 0.86,
    accuracySpread: 1.45,
  },
  VETERAN: {
    label: '现代老兵',
    description: '会循声转向、交替探身。蹲行可以避开巡听。',
    reaction: .30, hearing: 1, peripheral: .12, exposure: .88, regroup: .92, duck: .66,
    dmgMult: 1.0,
    fireDelayMult: 1.0,
    projSpeedMult: 1.0,
    accuracySpread: 1.05,
  },
  HARDCORE: {
    label: '真实硬核',
    description: '听觉敏锐，反应迅速。短暂露头后迅速转移回掩体。',
    reaction: .19, hearing: 1.28, peripheral: -.06, exposure: .68, regroup: .73, duck: .92,
    dmgMult: 1.45,
    fireDelayMult: 0.80,
    projSpeedMult: 1.18,
    accuracySpread: 0.70,
  },
};

export class EnemyManager {
  constructor(scene, arena, audio, textures = null) {
    this.scene = scene;
    this.arena = arena;
    this.audio = audio;
    this.textures = textures;

    this.enemies = [];
    this.civilians = [];
    this.projectiles = []; // Physical dodgeable glowing enemy tracer bolts
    this.raycaster = new THREE.Raycaster();
    this._losBlockers = [];
    this._tmpDir = new THREE.Vector3();
    this._frameTick = 0;
    this._tmpToPlayer = new THREE.Vector3();
    this._tmpEnemyEye = new THREE.Vector3();
    this._tmpEnemyFwd = new THREE.Vector3();
    this._tmpNorm = new THREE.Vector3();
    this._tmpProjBlockers = [];
    this.onPlayerHit = null;
    this.onBulletNearMiss = null;
    this.onDoorAmbush = null; // Scripted 2F Bedroom blind-fire scare!
    this.onCivilianSpotted = null;
    this.onCivilianHit = null;
    this.onDeceiverSurrender = null;
    this.onDeceiverSnapDraw = null;
    this.onHvtSmoke = null;
    this.onHostageSaved = null;
    this.smokeZones = [];

    // Shared localized PointLight for dynamic enemy muzzle flash wall/face bounce in dark rooms!
    this.enemyMuzzleLight = new THREE.PointLight(0xffa448, 0, 7.5, 1.8);
    this.enemyMuzzleLightTimer = 0;
    this.scene.add(this.enemyMuzzleLight);

    this.difficulty = 'STANDARD';
    this.upstairsStepTimer = 3.2;
    this.roomFoleyTimer = 4.5;
    this.ambushQueue = [];
  }

  setArena(arena) {
    this.arena = arena;
  }

  // A footstep turns a guard towards the last sound. It can never grant LOS
  // or a firing solution. Only test occlusion on actual steps, not every tick.
  hearFootfall(e, eye, source, radius, cfg) {
    if (!radius || e.alerted || e.surrendered) return false;
    const distance = eye.distanceTo(source);
    const range = radius * cfg.hearing;
    if (distance > range || (distance > range*.38 && !this._hasLineOfSight(eye,source))) return false;
    e.watchYaw = Math.atan2(source.x-eye.x,source.z-eye.z);
    e.heardTimer = 1.4;
    return true;
  }

  setDifficulty(diffKey) {
    if (DIFFICULTY_PRESETS[diffKey]) this.difficulty = diffKey;
  }

  reset(cqbSpawns = [], civilianSpawns = []) {
    for (const e of this.enemies) e.dispose();
    for (const c of this.civilians) c.dispose();
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.enemies = [];
    this.civilians = [];
    this.projectiles = [];
    this.ambushQueue = [];
    this.smokeZones = [];
    this.upstairsStepTimer = 3.4;
    this.enemyMuzzleLight.intensity = 0;
    this.enemyMuzzleLightTimer = 0;

    for (const csp of civilianSpawns) {
      this.civilians.push(new Civilian(this.scene, csp, this.textures));
    }
    const hostageCiv = this.civilians.find((c) => c.isHostage) || null;

    for (const sp of cqbSpawns) {
      const e = new Enemy(this.scene, sp.type, sp.pos, 0.94, this.textures);
      e.cqbHold = true;
      e.cqbFloor = sp.floor;
      e.cqbRoom = sp.room || '';
      e.cqbBehindBreach = !!sp.behindBreach;
      e.doorAmbusher = !!sp.doorAmbusher;
      e.isDeceiver = !!sp.deceiver;
      e.isHostageTaker = !!sp.hostageTaker;
      if (e.isHostageTaker && hostageCiv) e.hostageCiv = hostageCiv;
      e.alerted = false;
      e.heardTimer = 0;
      e.lastSeenYaw = null;
      e.coverCycleTimer *= DIFFICULTY_PRESETS[this.difficulty].exposure;
      e.coverPos = sp.coverPos ? sp.coverPos.clone() : sp.pos.clone();
      e.peekPos = sp.peekPos ? sp.peekPos.clone() : sp.pos.clone();
      e.watchYaw = sp.watchYaw !== undefined ? sp.watchYaw : (sp.floor === 3 ? Math.PI * 0.5 : 0);
      e.preferCrouch = !!sp.preferCrouch;
      e.leanDir = sp.leanDir || 1;
      e.root.rotation.y = e.watchYaw;
      this.enemies.push(e);
    }
  }

  addSmokeZone(pos, radius = 4.2, duration = 7.5) {
    this.smokeZones.push({ pos: pos.clone(), radius, timer: duration });
  }

  _isInSmoke(pos) {
    for (let i = 0; i < this.smokeZones.length; i++) {
      const sz = this.smokeZones[i];
      if (Math.abs(pos.y - sz.pos.y) < 2.2 && pos.distanceTo(sz.pos) < sz.radius) return true;
    }
    return false;
  }

  // Ready-or-Not Tactical Compliance Shout (`[X]`): pressures stunned, dazzled, wounded or flanked hostiles to drop weapon & kneel!
  challengeCompliance(playerPos, playerFwd) {
    let surrenderedCount = 0;
    let snapDrew = false;
    for (const e of this.enemies) {
      if (!e.alive || e.surrendered || e.spec.isHVT || e.isHostageTaker) continue;
      if (Math.abs(e.position.y - playerPos.y) > 1.9) continue;
      const d = e.position.distanceTo(playerPos);
      if (d > 8.8) continue;
      const toE = e.position.clone().sub(playerPos).setY(0).normalize();
      if (toE.dot(playerFwd) < 0.65) continue;

      const vulnerable =
        e.stunTimer > 0 ||
        e.dazzleTimer > 0 ||
        e.hp / e.maxHp < 0.65 ||
        !e.alerted;
      if (vulnerable) {
        if (e.isDeceiver && e.deceiveState === 'NONE') {
          e.alerted = true;
          e.deceiveState = 'DRAWING';
          e.deceiveTimer = 0.58;
          snapDrew = true;
          if (this.onDeceiverSnapDraw) this.onDeceiverSnapDraw(e.position.clone());
        } else {
          if (e.triggerSurrender()) surrenderedCount++;
        }
      }
    }
    return { surrenderedCount, snapDrew };
  }

  getCivilianHitMeshes() {
    const out = [];
    for (const c of this.civilians) {
      if (c.alive) {
        for (const m of c.hitMeshes) out.push(m);
      }
    }
    return out;
  }

  get civiliansKilled() {
    let k = 0;
    for (const c of this.civilians) if (!c.alive) k++;
    return k;
  }

  // Tactical "Going Dark" Reaction: when player cuts the main breaker or shoots out a room lamp,
  // affected insurgents visibly hesitate, flip on weapon lights to sweep the room, and lose sight accuracy!
  onDarknessEvent(eventPos = null, isWholeHouse = false) {
    let reactedCount = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (!isWholeHouse && eventPos) {
        if (Math.abs(e.position.y + 1.4 - eventPos.y) > 2.6) continue;
        if (e.position.distanceTo(eventPos) > 10.5) continue;
      }
      e.darkReactTimer = Math.max(e.darkReactTimer, 1.2 + Math.random() * 0.85);
      if (!e.weaponLightOn) {
        e.pendingLightSwitch = 0.32 + Math.random() * 0.55;
      }
      e.acquireTimer = Math.max(e.acquireTimer, 0.65);
      e.fireTimer = Math.max(e.fireTimer, 0.85 + Math.random() * 0.45);
      reactedCount++;
    }
    return reactedCount;
  }

  getFloorAliveCount(floorNum) {
    let c = 0;
    for (const e of this.enemies) {
      if (e.alive && !e.surrendered && e.cqbFloor === floorNum) c++;
    }
    return c;
  }

  get aliveCount() {
    let c = 0;
    for (const e of this.enemies) if (e.alive && !e.surrendered) c++;
    return c;
  }

  stunRadius(center, radius = 10.5, duration = 4.8) {
    let count = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.abs(e.position.y - center.y) > 2.2) continue;
      if (e.position.distanceTo(center) <= radius) {
        e.stun(duration);
        count++;
      }
    }
    return count;
  }

  getHitMeshes() {
    const out = [];
    for (const e of this.enemies) {
      if (e.alive) {
        for (const m of e.hitMeshes) out.push(m);
      }
    }
    return out;
  }

  _hasLineOfSight(from, to) {
    this._tmpDir.subVectors(to, from);
    const dist = this._tmpDir.length();
    if (dist < 0.4) return true;
    this._tmpDir.divideScalar(dist);
    this.raycaster.set(from, this._tmpDir);
    this.raycaster.far = dist - 0.3;
    this._losBlockers.length = 0;
    const occluders = this.arena.occluderMeshes || this.arena.worldMeshes;
    for (let i = 0; i < occluders.length; i++) this._losBlockers.push(occluders[i]);
    if (this.arena.doorMeshes) {
      for (let i = 0; i < this.arena.doorMeshes.length; i++) {
        const dm = this.arena.doorMeshes[i];
        const st = dm.userData.door?.state;
        if (st === 'CLOSED' || st === 'PEEKED' || st === 'PLANTING') this._losBlockers.push(dm);
      }
    }
    const hits = this.raycaster.intersectObjects(this._losBlockers, false);
    return hits.length === 0;
  }

  _firePhysicalBolt(enemy, targetPos, diffCfg, ignoreDoorMesh = null, darknessPenalty = 1.0) {
    enemy.muzzleFlash.visible = true;
    enemy.muzzleTimer = 0.065;
    const isHeavy = enemy.spec.id === 'ENFORCER' || enemy.spec.id === 'JUGGERNAUT';
    const muzzlePos = enemy.getMuzzleWorldPos();
    this.audio.playEnemyShot(muzzlePos.distanceTo(targetPos), isHeavy, muzzlePos);

    // Localized muzzle flash bounce illuminates enemy face and nearby room walls!
    this.enemyMuzzleLight.position.copy(muzzlePos);
    this.enemyMuzzleLight.intensity = isHeavy ? 14.5 : 10.5;
    this.enemyMuzzleLightTimer = 0.062;

    const aimTarget = targetPos.clone();
    aimTarget.y -= 0.14;
    const spread = diffCfg.accuracySpread * (ignoreDoorMesh ? 0.95 : 1.0) * darknessPenalty;
    aimTarget.x += (Math.random() - 0.5) * spread;
    aimTarget.y += (Math.random() - 0.5) * spread * 0.55;
    aimTarget.z += (Math.random() - 0.5) * spread;

    const dir = aimTarget.sub(muzzlePos).normalize();
    const speed = enemy.spec.projSpeed * diffCfg.projSpeedMult;

    const geo = new THREE.BoxGeometry(0.032, 0.032, 1.15);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff7832,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(muzzlePos);
    mesh.lookAt(muzzlePos.clone().add(dir));
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      pos: mesh.position,
      dir,
      speed,
      damage: Math.max(4, Math.round(enemy.spec.damage * diffCfg.dmgMult)),
      origin: enemy.position.clone(),
      ignoreDoorMesh,
      life: 1.8,
    });
  }

  update(dt, player, context = {}) {
    const diffCfg = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.STANDARD;
    const playerPos = player.position;
    const playerEye = player.getEyePosition(new THREE.Vector3());
    this._frameTick++;

    // Floor-based visibility culling (supports B1=0, F1=1, F2=2, F3/Roof=3)
    const playerFloor = playerPos.y < -1.2 ? 0 : playerPos.y > 5.5 ? 3 : playerPos.y > 2.2 ? 2 : 1;
    const frontDoor = this.arena.doors.find((d) => d.label && d.label.includes('正门'));
    const outsideWithFrontClosed = playerPos.z > 4.4 && playerPos.y > -0.5 && frontDoor && frontDoor.state === 'CLOSED';
    const nearWestStair = playerPos.x < -4.2;
    const nearEastStair = playerPos.x > 4.2;
    const isFloorVisible = (floorNum, behindBreach) => {
      if (outsideWithFrontClosed && floorNum !== 0) return false;
      if (behindBreach && this.arena.breachDoor && this.arena.breachDoor.state !== 'BREACHED' && playerFloor < 3) return false;
      if (floorNum === playerFloor) return true;
      return (
        (playerFloor === 0 && floorNum === 1 && (nearWestStair || nearEastStair)) ||
        (playerFloor === 1 && floorNum === 0 && (nearWestStair || nearEastStair)) ||
        (playerFloor === 1 && floorNum === 2 && nearWestStair) ||
        (playerFloor === 2 && floorNum === 1 && nearWestStair) ||
        (playerFloor === 2 && floorNum === 3 && nearEastStair) ||
        (playerFloor === 3 && floorNum === 2 && nearEastStair)
      );
    };

    for (let si = this.smokeZones.length - 1; si >= 0; si--) {
      this.smokeZones[si].timer -= dt;
      if (this.smokeZones[si].timer <= 0) this.smokeZones.splice(si, 1);
    }
    const playerFlashlightOn = !!context.playerFlashlightOn;
    const recentPlayerLoud = !!context.recentPlayerLoud;
    const recentSuppressedShot = !!context.recentSuppressedShot;
    const lastShotPos = context.lastShotPos || null;
    const lastLoudPos = context.lastLoudPos || null;
    const playerSilentCrouch = !!context.playerSilentCrouch;

    if (this.enemyMuzzleLightTimer > 0) {
      this.enemyMuzzleLightTimer -= dt;
      this.enemyMuzzleLight.intensity = Math.max(0, (this.enemyMuzzleLightTimer / 0.062) * 12.0);
    }

    // 1. ATMOSPHERIC 3D-SPATIALIZED MUFFLED UPSTAIRS FOOTSTEPS WHEN PLAYER IS CLEARING 1F!
    if (playerPos.y < 1.8 && playerPos.z < 3.6 && this.getFloorAliveCount(2) > 0) {
      this.upstairsStepTimer -= dt;
      if (this.upstairsStepTimer <= 0) {
        this.upstairsStepTimer = 3.8 + Math.random() * 2.8;
        const upstairsHostile = this.enemies.find((e) => e.alive && e.cqbFloor === 2);
        const stepPos = upstairsHostile
          ? new THREE.Vector3(upstairsHostile.position.x, 3.55, upstairsHostile.position.z)
          : new THREE.Vector3(playerPos.x * 0.5, 3.55, Math.min(1.0, playerPos.z - 1.2));
        this.audio.playUpstairsFootsteps(stepPos);
      }
    }

    // 1.5 AMBIENT BEHIND-CLOSED-DOOR ROOM FOLEY (occluded until player cracks the door!)
    if (playerPos.z < 3.8 && this.audio.playRoomFoley) {
      this.roomFoleyTimer -= dt;
      if (this.roomFoleyTimer <= 0) {
        this.roomFoleyTimer = 5.5 + Math.random() * 3.0;
        const nearbyUnalert = this.enemies.find(
          (e) =>
            e.alive &&
            !e.alerted &&
            Math.abs(e.position.y - playerPos.y) < 1.8 &&
            e.position.distanceTo(playerPos) < 9.0
        );
        if (nearbyUnalert) {
          this.audio.playRoomFoley(nearbyUnalert.position.clone().add(new THREE.Vector3(0, 1.1, 0)));
        }
      }
    }

    // 2. ICONIC SCRIPTED 2F BEDROOM DOOR BLIND-FIRE AMBUSH!
    const bDoor = this.arena.bedroomDoor;
    if (
      bDoor &&
      (bDoor.state === 'CLOSED' || bDoor.state === 'PEEKED') &&
      !bDoor.ambushFired &&
      playerPos.y > 2.8 &&
      playerPos.y < 5.5 &&
      playerPos.z < -0.6
    ) {
      const ambusher = this.enemies.find((e) => e.alive && e.doorAmbusher && e.stunTimer <= 0);
      if (ambusher) {
        bDoor.ambushFired = true;
        ambusher.alerted = true;
        // Queue 4 rapid blind-fire rounds right through the closed wooden bedroom door!
        for (let r = 0; r < 4; r++) {
          this.ambushQueue.push({ delay: r * 0.13, enemy: ambusher, door: bDoor });
        }
        if (this.onDoorAmbush) this.onDoorAmbush(bDoor.center.clone());
      }
    }

    // Process queued blind-fire rounds
    for (let q = this.ambushQueue.length - 1; q >= 0; q--) {
      const item = this.ambushQueue[q];
      item.delay -= dt;
      if (item.delay <= 0) {
        this.ambushQueue.splice(q, 1);
        if (item.enemy.alive && item.enemy.stunTimer <= 0) {
          const holePos = item.door.center.clone().add(
            new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.5, 0.08)
          );
          item.enemy.root.rotation.y = Math.atan2(
            playerPos.x - item.enemy.position.x,
            playerPos.z - item.enemy.position.z
          );
          this.audio.playWoodSplinter(false, holePos);
          this._firePhysicalBolt(item.enemy, playerEye, diffCfg, item.door.mesh, 1.0);
          // Burst bright orange muzzle flash glow on the hallway side of the closed wooden door!
          this.enemyMuzzleLight.position.copy(holePos).add(new THREE.Vector3(0, 0, 0.35));
          this.enemyMuzzleLight.intensity = 16.0;
          this.enemyMuzzleLightTimer = 0.08;
          if (this.onDoorAmbushSplinter) this.onDoorAmbushSplinter(holePos);
        }
      }
    }

    // 3. UPDATE ALL CQB HOSTILES
    const playerLightLvl = this.arena.getLightLevelAt ? this.arena.getLightLevelAt(playerPos) : 0.6;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.root.visible = isFloorVisible(e.cqbFloor, e.cqbBehindBreach);

      if (!e.alive) {
        e.deathTimer -= dt;
        e.deathProgress = Math.min(1, e.deathProgress + dt * 3.8);

        // One-shot wall-slump probe so bodies hit behind a wall slump seated against baseboard!
        if (!e.wallSlumpChecked) {
          e.wallSlumpChecked = true;
          const backProbe = e.position.clone().addScaledVector(e.fallDir, 0.78);
          const origX = backProbe.x, origZ = backProbe.z;
          this.arena.resolveHorizontalCollision(backProbe, 0.28, e.position.y, 1.2);
          const pushed = Math.hypot(backProbe.x - origX, backProbe.z - origZ);
          if (pushed > 0.12) {
            e.wallSlump = true;
            e.fallPitchTarget = -0.36;
          }
        }

        e.deathVel.y -= 18.5 * dt;
        e.position.addScaledVector(e.deathVel, dt);
        // Resolve horizontal collision on pelvis AND projected torso/head so bodies never clip through walls!
        this.arena.resolveHorizontalCollision(e.position, 0.44, e.position.y, 1.4);
        if (!e.wallSlump) {
          const headProbe = e.position.clone().addScaledVector(e.fallDir, 0.92 * e.spec.scale);
          const headBeforeX = headProbe.x;
          const headBeforeZ = headProbe.z;
          this.arena.resolveHorizontalCollision(headProbe, 0.24, e.position.y, 0.8);
          e.position.x += (headProbe.x - headBeforeX);
          e.position.z += (headProbe.z - headBeforeZ);
          this.arena.resolveHorizontalCollision(e.position, 0.44, e.position.y, 1.4);
        }

        const { groundY } = this.arena.getGroundHeight(e.position.x, e.position.z, e.position.y);
        const restY = groundY + (e.wallSlump ? 0.02 : 0.14 * e.spec.scale);
        if (e.position.y <= restY) {
          e.position.y = restY;
          if (Math.abs(e.deathVel.y) > 1.4) {
            e.deathVel.y = -e.deathVel.y * 0.18;
            e.deathVel.x *= 0.35;
            e.deathVel.z *= 0.35;
          } else {
            e.deathVel.set(0, 0, 0);
            e.deathSettled = true;
          }
        }

        // Multi-Joint Articulated Death Collapse (Wall-Slump / HEAD_SNAP / CHEST_FOLD / KNEE_BUCKLE)!
        const dp = e.deathProgress;
        if (e.wallSlump) {
          e.root.rotation.x = THREE.MathUtils.lerp(e.root.rotation.x, -0.36, Math.min(1, dt * 6.5));
          e.root.rotation.z = THREE.MathUtils.lerp(e.root.rotation.z, e.fallRollTarget * 0.6, Math.min(1, dt * 5.0));
          e.pelvis.position.y = THREE.MathUtils.lerp(e.pelvis.position.y, 0.44, Math.min(1, dt * 6.0));
          e.upperBody.position.y = THREE.MathUtils.lerp(e.upperBody.position.y, 0.51, Math.min(1, dt * 6.0));
          e.upperBody.rotation.x = THREE.MathUtils.lerp(e.upperBody.rotation.x, 0.28, Math.min(1, dt * 6.0));
          if (e.headGroup) e.headGroup.rotation.x = THREE.MathUtils.lerp(e.headGroup.rotation.x, 0.45, Math.min(1, dt * 6.0));
          e.leftLegRig.hip.position.y = THREE.MathUtils.lerp(e.leftLegRig.hip.position.y, 0.42, Math.min(1, dt * 6.0));
          e.rightLegRig.hip.position.y = THREE.MathUtils.lerp(e.rightLegRig.hip.position.y, 0.42, Math.min(1, dt * 6.0));
          e.leftLegRig.hip.rotation.x = THREE.MathUtils.lerp(e.leftLegRig.hip.rotation.x, -1.15, Math.min(1, dt * 6.0));
          e.leftLegRig.knee.rotation.x = THREE.MathUtils.lerp(e.leftLegRig.knee.rotation.x, 1.35, Math.min(1, dt * 6.0));
          e.rightLegRig.hip.rotation.x = THREE.MathUtils.lerp(e.rightLegRig.hip.rotation.x, -0.95, Math.min(1, dt * 6.0));
          e.rightLegRig.knee.rotation.x = THREE.MathUtils.lerp(e.rightLegRig.knee.rotation.x, 1.12, Math.min(1, dt * 6.0));
        } else if (e.deathStyle === 'HEAD_SNAP') {
          const buckle = dp < 0.45 ? 1.0 : 0.25;
          e.root.rotation.x = THREE.MathUtils.lerp(e.root.rotation.x, dp < 0.35 ? -0.35 : e.fallPitchTarget, Math.min(1, dt * 8.5));
          e.root.rotation.z = THREE.MathUtils.lerp(e.root.rotation.z, e.fallRollTarget, Math.min(1, dt * 6.5));
          e.pelvis.position.y = THREE.MathUtils.lerp(e.pelvis.position.y, 0.89 - buckle * 0.24, Math.min(1, dt * 9));
          e.upperBody.position.y = THREE.MathUtils.lerp(e.upperBody.position.y, 0.96 - buckle * 0.24, Math.min(1, dt * 9));
          e.leftLegRig.hip.rotation.x = THREE.MathUtils.lerp(e.leftLegRig.hip.rotation.x, -0.58 * buckle, Math.min(1, dt * 8));
          e.leftLegRig.knee.rotation.x = THREE.MathUtils.lerp(e.leftLegRig.knee.rotation.x, 1.45 * buckle + 0.18, Math.min(1, dt * 8));
          e.rightLegRig.hip.rotation.x = THREE.MathUtils.lerp(e.rightLegRig.hip.rotation.x, -0.45 * buckle, Math.min(1, dt * 8));
          e.rightLegRig.knee.rotation.x = THREE.MathUtils.lerp(e.rightLegRig.knee.rotation.x, 1.25 * buckle + 0.15, Math.min(1, dt * 8));
          if (e.lArm) e.lArm.rotation.z = THREE.MathUtils.lerp(e.lArm.rotation.z, 0.92, Math.min(1, dt * 6));
          if (e.rArm) e.rArm.rotation.z = THREE.MathUtils.lerp(e.rArm.rotation.z, -0.88, Math.min(1, dt * 6));
        } else if (e.deathStyle === 'KNEE_BUCKLE') {
          e.root.rotation.y += (1 - dp) * dt * 1.4;
          e.root.rotation.x = THREE.MathUtils.lerp(e.root.rotation.x, e.fallPitchTarget, Math.min(1, dt * 7.5));
          e.root.rotation.z = THREE.MathUtils.lerp(e.root.rotation.z, 0.42, Math.min(1, dt * 6.5));
          e.leftLegRig.knee.rotation.x = THREE.MathUtils.lerp(e.leftLegRig.knee.rotation.x, 1.35, Math.min(1, dt * 8));
          e.rightLegRig.knee.rotation.x = THREE.MathUtils.lerp(e.rightLegRig.knee.rotation.x, 0.22, Math.min(1, dt * 6));
          e.pelvis.position.y = THREE.MathUtils.lerp(e.pelvis.position.y, 0.89, Math.min(1, dt * 7));
          e.upperBody.position.y = THREE.MathUtils.lerp(e.upperBody.position.y, 0.96, Math.min(1, dt * 7));
        } else {
          // CHEST_FOLD: brief forward hunch then roll onto side/back
          const hunch = dp < 0.35 ? 0.38 : 0.06;
          e.upperBody.rotation.x = THREE.MathUtils.lerp(e.upperBody.rotation.x, hunch, Math.min(1, dt * 9));
          e.root.rotation.x = THREE.MathUtils.lerp(e.root.rotation.x, dp < 0.3 ? -0.18 : e.fallPitchTarget, Math.min(1, dt * 7.8));
          e.root.rotation.z = THREE.MathUtils.lerp(e.root.rotation.z, e.fallRollTarget * 1.45, Math.min(1, dt * 6.5));
          e.pelvis.position.y = THREE.MathUtils.lerp(e.pelvis.position.y, 0.89, Math.min(1, dt * 7));
          e.upperBody.position.y = THREE.MathUtils.lerp(e.upperBody.position.y, 0.96, Math.min(1, dt * 7));
          e.leftLegRig.hip.rotation.x = THREE.MathUtils.lerp(e.leftLegRig.hip.rotation.x, -0.22, Math.min(1, dt * 6));
          e.leftLegRig.knee.rotation.x = THREE.MathUtils.lerp(e.leftLegRig.knee.rotation.x, 0.72, Math.min(1, dt * 6));
          e.rightLegRig.hip.rotation.x = THREE.MathUtils.lerp(e.rightLegRig.hip.rotation.x, 0.12, Math.min(1, dt * 6));
          e.rightLegRig.knee.rotation.x = THREE.MathUtils.lerp(e.rightLegRig.knee.rotation.x, 0.16, Math.min(1, dt * 6));
          if (e.lArm) e.lArm.rotation.z = THREE.MathUtils.lerp(e.lArm.rotation.z, 0.55, Math.min(1, dt * 5));
          if (e.rArm) e.rArm.rotation.z = THREE.MathUtils.lerp(e.rArm.rotation.z, -0.45, Math.min(1, dt * 5));
        }
        if (!e.wallSlump) {
          e.upperBody.position.x = THREE.MathUtils.lerp(e.upperBody.position.x, 0, Math.min(1, dt * 7));
          e.upperBody.rotation.z = THREE.MathUtils.lerp(e.upperBody.rotation.z, 0, Math.min(1, dt * 7));
          e.leftLegRig.hip.position.y = THREE.MathUtils.lerp(e.leftLegRig.hip.position.y, 0.85, Math.min(1, dt * 7));
          e.rightLegRig.hip.position.y = THREE.MathUtils.lerp(e.rightLegRig.hip.position.y, 0.85, Math.min(1, dt * 7));
        }

        if (e.poppedHelmet) {
          e.helmetVel.y -= 18 * dt;
          e.poppedHelmet.position.addScaledVector(e.helmetVel, dt);
          e.poppedHelmet.rotation.x += dt * 9;
          e.poppedHelmet.rotation.z += dt * 7;
          if (e.poppedHelmet.position.y < groundY + 0.10) {
            e.poppedHelmet.position.y = groundY + 0.10;
            e.helmetVel.y = -e.helmetVel.y * 0.32;
            e.helmetVel.x *= 0.52;
            e.helmetVel.z *= 0.52;
          }
        }

        // Release MI5 hostage permanently as soon as captor is neutralized!
        if (e.isHostageTaker && e.hostageCiv && e.hostageCiv.alive && e.hostageCiv.isHostage) {
          e.hostageCiv.isHostage = false;
          e.hostageCiv.triggerCower(6.0);
          e.hostageCiv = null;
          e.isHostageTaker = false;
          if (this.onHostageSaved) this.onHostageSaved();
        }

        if (e.deathTimer <= 0) {
          e.dispose();
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer <= 0) {
          e.armorMat.emissive.setHex(0x000000);
          e.armorMat.emissiveIntensity = 0;
        }
      }

      if (e.flinchTimer > 0) {
        e.flinchTimer -= dt;
        e.staggerPitch = THREE.MathUtils.lerp(e.staggerPitch, 0, Math.min(1, dt * 8));
        e.staggerYaw = THREE.MathUtils.lerp(e.staggerYaw, 0, Math.min(1, dt * 8));
        e.upperBody.rotation.x = e.staggerPitch;
        e.upperBody.rotation.y = e.staggerYaw;
      } else {
        e.staggerPitch = THREE.MathUtils.lerp(e.staggerPitch, 0, Math.min(1, dt * 12));
        e.staggerYaw = THREE.MathUtils.lerp(e.staggerYaw, 0, Math.min(1, dt * 12));
        e.upperBody.rotation.x = THREE.MathUtils.lerp(e.upperBody.rotation.x, e.crouchBlend * 0.10, Math.min(1, dt * 10));
      }

      if (e.muzzleTimer > 0) {
        e.muzzleTimer -= dt;
        if (e.muzzleTimer <= 0) e.muzzleFlash.visible = false;
      }

      // Delayed flashlight click-on when room suddenly goes dark!
      if (e.pendingLightSwitch > 0) {
        e.pendingLightSwitch -= dt;
        if (e.pendingLightSwitch <= 0) {
          e.setWeaponLight(true);
          if (this.audio.playEnemyFlashlightClick) {
            this.audio.playEnemyFlashlightClick(e.position);
          }
        }
      }

      // Surrendered hostile stays knelt with hands raised!
      if (e.surrendered) {
        e.applySurrenderPose(dt);
        continue;
      }

      // 3F Human-Shield Hostage Standoff: keep hostage positioned directly in front of captor until stunned/killed!
      if (e.isHostageTaker && e.hostageCiv && e.hostageCiv.alive && e.hostageCiv.isHostage) {
        if (e.stunTimer <= 0) {
          const sinR = Math.sin(e.root.rotation.y);
          const cosR = Math.cos(e.root.rotation.y);
          e.hostageCiv.position.set(e.position.x + sinR * 0.44, e.position.y, e.position.z + cosR * 0.44);
          e.hostageCiv.root.rotation.y = e.root.rotation.y;
          e.hostageCiv.state = 'HANDS_UP';
        } else {
          e.hostageCiv.isHostage = false;
          e.hostageCiv.triggerCower(6.0);
          e.hostageCiv = null;
          e.isHostageTaker = false;
          if (this.onHostageSaved) this.onHostageSaved();
        }
      }

      // Blinded & stumbling from M84 Flashbang!
      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.upperBody.rotation.y = Math.sin(performance.now() * 0.014 + i) * 0.55;
        e.upperBody.rotation.x = -0.24;
        e.animateStride(dt, 0, false, 0, 0);
        continue;
      } else {
        e.upperBody.rotation.y = THREE.MathUtils.lerp(e.upperBody.rotation.y, 0, Math.min(1, dt * 8));
      }

      // Hold room/floor until breached or player enters floor
      const breachLocked = e.cqbBehindBreach && this.arena.breachDoor && this.arena.breachDoor.state !== 'BREACHED';
      const sameFloor = Math.abs(playerPos.y - e.position.y) < 1.9;
      if (breachLocked || !sameFloor) {
        e.animateStride(dt, 0, false, e.preferCrouch ? 0.85 : 0, 0);
        continue;
      }

      const enemyLightLvl = this.arena.getLightLevelAt ? this.arena.getLightLevelAt(e.position) : 0.6;
      const isRoomDark = enemyLightLvl < 0.28;
      if (isRoomDark && !e.weaponLightOn && e.pendingLightSwitch <= 0) {
        e.pendingLightSwitch = 0.25 + Math.random() * 0.4;
      }

      // Brief startled hesitation right after power cut / shot-out light: sweep room with weapon light!
      if (e.darkReactTimer > 0) {
        e.darkReactTimer -= dt;
        e.sweepPhase += dt * 3.1;
        e.root.rotation.y = e.watchYaw + Math.sin(e.sweepPhase) * 0.72;
        e.headGroup.rotation.y = Math.sin(e.sweepPhase * 1.3) * 0.35;
        e.animateStride(dt, 0, false, e.preferCrouch ? 0.9 : 0.35, 0);
        continue;
      } else {
        e.headGroup.rotation.y = THREE.MathUtils.lerp(e.headGroup.rotation.y, 0, Math.min(1, dt * 8));
      }

      const toPlayer = this._tmpToPlayer.set(playerPos.x - e.position.x, 0, playerPos.z - e.position.z);
      const dist = toPlayer.length();
      const enemyEye = this._tmpEnemyEye.set(e.position.x, e.position.y + (1.46 - e.crouchBlend * 0.28) * e.spec.scale, e.position.z);

      // Real tactical darkness edge: insurgents without NVGs have reduced sight range & delayed acquisition in dark rooms
      // unless the player's white flashlight is ON, player is in a lit patch, or enemy sweeps their light beam onto player!
      const playerHiddenInDark = (isRoomDark || playerLightLvl < 0.28) && !playerFlashlightOn && !e.spec.isHVT;
      let effectiveSightRange = e.spec.range;
      if (playerHiddenInDark) {
        const enemyFwd = this._tmpEnemyFwd.set(Math.sin(e.root.rotation.y), 0, Math.cos(e.root.rotation.y));
        const toPlayerNorm = dist > 0.01 ? this._tmpNorm.copy(toPlayer).divideScalar(dist) : this._tmpNorm.set(0, 0, 1);
        const inEnemyBeam = e.weaponLightOn && enemyFwd.dot(toPlayerNorm) > 0.92;
        const stealthMult = playerSilentCrouch ? 0.38 : 0.48;
        effectiveSightRange = inEnemyBeam ? 11.5 : recentPlayerLoud ? 12.5 : Math.max(4.5, e.spec.range * stealthMult);
      }

      if (context.footfall) this.hearFootfall(e, enemyEye, playerEye, context.footfall, diffCfg);
      e.heardTimer = Math.max(0,e.heardTimer-dt);
      // True Suppressed-Stealth vs Loud Room Alerting!
      if (!e.alerted && !breachLocked && sameFloor) {
        if (recentPlayerLoud && lastLoudPos && e.position.distanceTo(lastLoudPos) < 12.5 * diffCfg.hearing) {
          e.watchYaw = Math.atan2(lastLoudPos.x - e.position.x, lastLoudPos.z - e.position.z);
          e.alerted = e.position.distanceTo(lastLoudPos) < 9.5 * diffCfg.hearing;
          e.acquireTimer = Math.max(e.acquireTimer, 0.38);
        } else if (recentSuppressedShot && lastShotPos && e.position.distanceTo(lastShotPos) < 5.2 * diffCfg.hearing && this._hasLineOfSight(enemyEye, lastShotPos)) {
          e.watchYaw = Math.atan2(lastShotPos.x - e.position.x, lastShotPos.z - e.position.z);
          e.alerted = true;
          e.acquireTimer = Math.max(e.acquireTimer, 0.45);
        }
      }

      const facing = Math.sin(e.root.rotation.y)*toPlayer.x + Math.cos(e.root.rotation.y)*toPlayer.z;
      const inView = e.alerted || dist < 1.25 || facing >= diffCfg.peripheral * dist;
      if (inView && dist < effectiveSightRange && !this._isInSmoke(e.position) && !this._isInSmoke(playerPos)) {
        if (e._cachedLOS === undefined || ((this._frameTick + i) % 3 === 0)) {
          e._cachedLOS = this._hasLineOfSight(enemyEye, playerEye);
        }
      } else {
        e._cachedLOS = false;
      }
      const hasLOS = !!e._cachedLOS;

      if (hasLOS) {
        if (!e.alerted) {
          e.alerted = true;
          e.acquireTimer = diffCfg.reaction + (playerHiddenInDark ? .46 : 0);
          if (e.isDeceiver && e.deceiveState === 'NONE') {
            e.deceiveState = 'FAKING';
            e.deceiveTimer = 1.42 + Math.random() * 0.36;
            if (this.onDeceiverSurrender) this.onDeceiverSurrender(e.position.clone());
          }
        }
      }
      if (!e.alerted) {
        // Hold crouched/corner guard angle and sweep room (broader flashlight search arc in dark rooms!)
        e.sweepPhase += dt * (isRoomDark ? 1.55 : 0.85);
        const sweepArc = isRoomDark ? 0.56 : 0.20;
        const yawError = e.watchYaw + Math.sin(e.sweepPhase)*sweepArc - e.root.rotation.y;
        e.root.rotation.y += Math.atan2(Math.sin(yawError),Math.cos(yawError)) *
          Math.min(1,dt*(e.heardTimer > 0 ? 7 : 3.5));
        e.applyDeceivePose(dt);
        e.animateStride(dt, 0, false, e.preferCrouch ? 0.9 : 0.15, e.preferCrouch ? e.leanDir * 0.25 : 0);
        continue;
      }

      // SureFire Tactical Flashlight Dazzle Check (blinds dark-adapted non-HVT insurgents briefly!)
      if (e.dazzleCooldown > 0) e.dazzleCooldown -= dt;
      if (e.dazzleTimer > 0) {
        e.dazzleTimer -= dt;
        e.applyDazzlePose(dt);
        e.animateStride(dt, 0, false, 0.25, 0);
        continue;
      } else {
        e.applyDazzlePose(dt);
        if (
          playerFlashlightOn &&
          isRoomDark &&
          !e.spec.isHVT &&
          hasLOS &&
          dist < 7.2 &&
          e.dazzleCooldown <= 0 &&
          context.playerForward
        ) {
          const toE = enemyEye.clone().sub(playerEye).normalize();
          if (context.playerForward.dot(toE) > 0.965) {
            e.triggerDazzle(0.85);
            continue;
          }
        }
      }

      // Clean House Deceiver State Machine: Fake Surrender -> Sudden Weapon Grab -> Fire!
      e.applyDeceivePose(dt);
      if (e.deceiveState === 'FAKING') {
        e.deceiveTimer -= dt;
        const targetYawF = Math.atan2(toPlayer.x, toPlayer.z);
        let dYawF = targetYawF - e.root.rotation.y;
        while (dYawF > Math.PI) dYawF -= Math.PI * 2;
        while (dYawF < -Math.PI) dYawF += Math.PI * 2;
        e.root.rotation.y += dYawF * Math.min(1, dt * 7);
        e.animateStride(dt, 0, false, 0.35, 0);
        if (e.deceiveTimer <= 0) {
          e.deceiveState = 'DRAWING';
          e.deceiveTimer = 0.58; // Fair, readable telegraph window before opening fire!
          if (this.onDeceiverSnapDraw) this.onDeceiverSnapDraw(e.position.clone());
        }
        continue;
      } else if (e.deceiveState === 'DRAWING') {
        e.deceiveTimer -= dt;
        e.upperBody.rotation.y = Math.sin(e.deceiveTimer * 32) * 0.14; // Clear visual twitch telegraph
        e.animateStride(dt, 0, false, 0.1, 0);
        if (e.deceiveTimer <= 0) {
          e.deceiveState = 'HOSTILE';
          e.fireTimer = 0.14;
          e.acquireTimer = 0;
        }
        continue;
      }

      // Track player direction (slightly sluggish when target is concealed in darkness!)
      if (hasLOS) e.lastSeenYaw = Math.atan2(toPlayer.x,toPlayer.z);
      const targetYaw = e.lastSeenYaw ?? e.watchYaw;
      let dYaw = targetYaw - e.root.rotation.y;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      e.root.rotation.y += dYaw * Math.min(1, dt * (playerHiddenInDark ? 4.8 : 9.2));

      // Tactical CQB Cover Angles & Peek Cadence (instead of arcade open-space strafing!)
      e.coverCycleTimer -= dt;
      if (e.coverCycleTimer <= 0) {
        e.inCoverMode = !e.inCoverMode;
        e.coverCycleTimer = e.inCoverMode ? (1.1 + Math.random() * 1.1) * diffCfg.regroup
          : (2.2 + Math.random() * 1.6) * diffCfg.exposure;
      }
      // Duck into cover briefly if hit recently OR wounded below 48% HP!
      const wounded = e.hp / e.maxHp < .48;
      if ((e.flinchTimer > 0 || (wounded && !e.recoveredInCover)) && e.spec.id !== 'RUSHER') {
        if (wounded) e.recoveredInCover = true;
        e.inCoverMode = true;
        e.coverCycleTimer = Math.max(e.coverCycleTimer, (e.hp / e.maxHp) < 0.48 ? 1.65 : 0.95);
      }
      // 3F HVT "Black Wolf" pops a tactical smoke screen below 60% HP to reposition!
      if (e.spec.isHVT && !e.smokeDeployed && (e.hp / e.maxHp) < 0.60) {
        e.smokeDeployed = true;
        e.inCoverMode = true;
        e.coverCycleTimer = 2.0;
        if (this.onHvtSmoke) this.onHvtSmoke(e.position.clone());
      }

      const anchorTarget = e.spec.id === 'RUSHER' && hasLOS && dist < 8.5 && dist > 3.0
        ? playerPos
        : (e.inCoverMode ? e.coverPos : e.peekPos);

      const moveDir = new THREE.Vector3(anchorTarget.x - e.position.x, 0, anchorTarget.z - e.position.z);
      const anchorDist = moveDir.length();
      if (anchorDist < 0.32) {
        moveDir.set(0, 0, 0);
      } else {
        moveDir.divideScalar(anchorDist);
      }

      // Avoid stacking onto fellow hostiles
      for (const other of this.enemies) {
        if (other === e || !other.alive || other.cqbFloor !== e.cqbFloor) continue;
        const dx = e.position.x - other.position.x;
        const dz = e.position.z - other.position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < 1.8 && dSq > 0.001) {
          const d = Math.sqrt(dSq);
          moveDir.x += (dx / d) * 0.85;
          moveDir.z += (dz / d) * 0.85;
        }
      }

      const wantCrouch = e.inCoverMode
        ? (e.preferCrouch ? 1.0 : 0.68)
        : (e.preferCrouch && !hasLOS ? 0.72 : e.preferCrouch ? 0.45 : 0.0);
      const wantLean = (!e.inCoverMode && hasLOS && anchorDist < 0.6) ? e.leanDir * 0.85 : 0;

      if (moveDir.lengthSq() > 0.05) {
        moveDir.normalize();
        const stepSpeed = e.spec.speed * (e.spec.id === 'RUSHER' ? 0.78 : 0.62);
        e.position.x += moveDir.x * stepSpeed * dt;
        e.position.z += moveDir.z * stepSpeed * dt;
        this.arena.resolveHorizontalCollision(e.position, 0.46, e.position.y, 1.85);
        const { groundY } = this.arena.getGroundHeight(e.position.x, e.position.z, e.position.y);
        if (Math.abs(groundY - e.position.y) < 0.8) {
          e.position.y = THREE.MathUtils.lerp(e.position.y, groundY, Math.min(1, dt * 12));
        }
        e.animateStride(dt, stepSpeed, true, wantCrouch * 0.55, 0);
      } else {
        e.animateStride(dt, 0, false, wantCrouch, wantLean);
      }

      // Tactical Burst Firing (penalized in darkness unless HVT or player uses bright white light!)
      if (hasLOS && !e.inCoverMode) {
        if (e.acquireTimer > 0) {
          e.acquireTimer -= dt;
        } else {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            // The three-frame sight cache must never authorize a shot through new cover.
            if (!this._hasLineOfSight(enemyEye,playerEye)) { e._cachedLOS = false; continue; }
            const darkSpreadMult = playerHiddenInDark ? 1.62 : 1.0;
            this._firePhysicalBolt(e, playerEye, diffCfg, null, darkSpreadMult);
            e.burstRemaining--;
            if (e.burstRemaining <= 0) {
              e.burstRemaining = e.spec.burstLen;
              e.fireTimer = (1.15 + Math.random() * 0.75) * diffCfg.fireDelayMult * (playerHiddenInDark ? 1.28 : 1.0);
              // Briefly duck back into cover after completing a burst
              if (e.spec.id !== 'RUSHER' && Math.random() < diffCfg.duck) {
                e.inCoverMode = true;
                e.coverCycleTimer = (.95 + Math.random() * .85) * diffCfg.regroup;
              }
            } else {
              e.fireTimer = e.spec.fireRate * diffCfg.fireDelayMult;
            }
          }
        }
      }
    }

    // 4. SIMULATE ENEMY TRACER BOLTS
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const stepDist = p.speed * dt;
      const prevPos = p.pos.clone();

      this.raycaster.set(prevPos, p.dir);
      this.raycaster.far = stepDist + 0.15;
      this._tmpProjBlockers.length = 0;
      const projOcc = this.arena.occluderMeshes || this.arena.worldMeshes;
      for (let b = 0; b < projOcc.length; b++) this._tmpProjBlockers.push(projOcc[b]);
      if (this.arena.doorMeshes) {
        for (let b = 0; b < this.arena.doorMeshes.length; b++) {
          const dm = this.arena.doorMeshes[b];
          if (dm === p.ignoreDoorMesh) continue;
          const st = dm.userData.door?.state;
          if (st === 'CLOSED' || st === 'PEEKED' || st === 'PLANTING') this._tmpProjBlockers.push(dm);
        }
      }
      const worldHits = this.raycaster.intersectObjects(this._tmpProjBlockers, false);
      if (worldHits.length > 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.pos.addScaledVector(p.dir, stepDist);

      const pCenter = playerPos.clone().add(new THREE.Vector3(0, player.isCrouching ? 0.72 : 1.12, 0));
      const hitRad = player.dashTimer > 0 ? 0.34 : player.isSliding ? 0.44 : 0.58;
      const distToPlayer = p.pos.distanceTo(pCenter);
      if (distToPlayer < hitRad) {
        if (this.onPlayerHit) this.onPlayerHit(p.damage, p.origin);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      } else if (!p.whizzed && distToPlayer < 2.4) {
        p.whizzed = true;
        if (this.onBulletNearMiss) this.onBulletNearMiss();
      }

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 5. UPDATE UNARMED CIVILIANS (ROE psychological tension — zero HUD markers!)
    for (const c of this.civilians) {
      c.root.visible = isFloorVisible(c.floor, c.floor === 3);
      if (c.alive && Math.abs(playerPos.y - c.position.y) < 1.9) {
        const d = c.position.distanceTo(playerPos);
        if (d < 10.5 && !c.spotted) {
          const civEye = c.position.clone().add(new THREE.Vector3(0, 1.38, 0));
          if (this._hasLineOfSight(civEye, playerEye)) {
            c.spotted = true;
            c.state = 'HANDS_UP';
            if (this.onCivilianSpotted) this.onCivilianSpotted(c);
          }
        }
        if (recentPlayerLoud && d < 9.5 && c.state !== 'COWERING') {
          c.triggerCower(3.8);
        }
      }
      c.update(dt, playerPos, this.arena);
    }
  }
}
