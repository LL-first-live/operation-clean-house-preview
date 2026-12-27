import * as THREE from 'three';
import { GameRenderer } from '../engine/Renderer.js';
import { TextureLibrary } from '../engine/Textures.js';
import { AudioEngine } from '../engine/AudioEngine.js';
import { SafehouseArena } from '../world/SafehouseArena.js';
import { SquadmateManager } from '../ai/SquadmateManager.js';
import { LobbyScene } from '../cinematics/LobbyScene.js';
import { CinematicDirector } from '../cinematics/CinematicDirector.js';
import { VisorRainFX } from '../fx/VisorRainFX.js';
import { CinemaAtmosphere } from '../fx/CinemaAtmosphere.js';
import { PlayerController } from '../player/PlayerController.js';
import { WeaponViewmodel } from '../weapons/WeaponViewmodel.js';
import { WeaponSystem } from '../weapons/WeaponSystem.js';
import { WEAPONS } from '../weapons/WeaponData.js';
import { OPERATORS, WEAPON_CAMOS } from '../weapons/WeaponModels.js';
import { EnemyManager } from '../ai/EnemyManager.js';
import { HUD } from '../ui/HUD.js';

// Dedicated 100% Focused Campaign Engine: Operation Clean House (Camden, London)
export class Game {
  constructor(container) {
    this.container = container;
    this.state = 'INTRO_CG';
    this.difficulty = 'STANDARD';
    this.lobbyTab = 'PLAY';
    this.selectedWeaponIdx = 0;
    this.selectedCamo = 'OBSIDIAN';
    this.selectedOperator = 'GHOST';
    this.nvgActive = false;
    this._flashlightBeforeNvg = false;
    this.cantedMode = false;
    this.iedDisarmTimer = 0;
    this.iedCountdownTimer = -1;
    this.iedExploded = false;
    this.clue1Found = false;
    this.clue2Found = false;
    this.hostageStandoffTimer = -1;
    this.hostageRescued = false;
    this.hostageLost = false;
    this.tripwiresDisarmed = 0;
    this.surrendersCount = 0;
    this.heartbeatTimer = 0;
    this.lowArmorWarned = false;

    // Live 3D Briefing Lobby scrim (100% real-time in-engine rainy alley, zero fake static JPGs!)
    this.elLobbyBackdrop = document.getElementById('lobby-backdrop');
    this.elLobbyBgPlay = document.getElementById('lobby-bg-play');
    this.elLobbyBgOp = document.getElementById('lobby-bg-operator');
    this.deployTransTimer = 0;
    this.deployTransDuration = 0.72;
    this._deployStartPos = new THREE.Vector3();
    this._deployStartQuat = new THREE.Quaternion();
    this._deployEndPos = new THREE.Vector3();
    this._deployEndQuat = new THREE.Quaternion();
    this.killPulseTimer = 0;

    this.elCinemaFxCanvas = document.getElementById('cinema-fx-canvas');
    this.elVisorRainCanvas = document.getElementById('visor-rain-canvas');
    this.cinemaAtmo = new CinemaAtmosphere(this.elCinemaFxCanvas);
    this.visorRain = new VisorRainFX(this.elVisorRainCanvas);

    this.gameRenderer = new GameRenderer(container);
    this.textures = new TextureLibrary(this.gameRenderer.renderer);
    this.gameRenderer.setEnvironment(this.textures.envMap);

    this.audio = new AudioEngine();
    // ONLY load the handcrafted 3-Story Camden London Safehouse (zero legacy depot overhead!)
    this.safehouse = new SafehouseArena(this.gameRenderer.scene, this.textures);
    this._audioRaycaster = new THREE.Raycaster();
    this._audioBlockers = [];
    this._audioDir = new THREE.Vector3();
    this._tmpFwd = new THREE.Vector3();
    this.audio.setOcclusionEvaluator((fromPos, toPos) => {
      this._audioDir.subVectors(toPos, fromPos);
      const dist = this._audioDir.length();
      if (dist < 0.7) return 0;
      this._audioDir.divideScalar(dist);
      this._audioRaycaster.set(fromPos, this._audioDir);
      this._audioRaycaster.far = dist - 0.35;
      this._audioBlockers.length = 0;
      const occluders = this.safehouse.occluderMeshes || this.safehouse.worldMeshes;
      for (let i = 0; i < occluders.length; i++) this._audioBlockers.push(occluders[i]);
      if (this.safehouse.doorMeshes) {
        for (let i = 0; i < this.safehouse.doorMeshes.length; i++) {
          const dm = this.safehouse.doorMeshes[i];
          const st = dm.userData.door?.state;
          if (st === 'CLOSED' || st === 'PLANTING') this._audioBlockers.push(dm);
        }
      }
      const hits = this._audioRaycaster.intersectObjects(this._audioBlockers, false);
      return Math.min(3, hits.length);
    });
    this.squadmates = new SquadmateManager(this.gameRenderer.scene, this.audio, this.textures);
    this.lobbyScene = new LobbyScene(this.gameRenderer.scene, this.textures);

    this.player = new PlayerController(this.gameRenderer.camera, this.safehouse, this.audio);
    this.viewmodel = new WeaponViewmodel(this.gameRenderer.weaponScene, this.textures);
    this.weapons = new WeaponSystem(
      this.gameRenderer.scene,
      this.gameRenderer.camera,
      this.safehouse,
      this.audio,
      this.viewmodel
    );
    this.enemyManager = new EnemyManager(this.gameRenderer.scene, this.safehouse, this.audio, this.textures);
    this.hud = new HUD();
    this.cinematics = new CinematicDirector(
      this.gameRenderer.scene,
      this.gameRenderer.camera,
      this.audio,
      this.gameRenderer,
      this.lobbyScene,
      this.cinemaAtmo,
      this.squadmates
    );

    this.player.onLand = (impact) => this.viewmodel.triggerLandingDip(impact * 0.085);

    // Tactical Debrief Telemetry
    this.missionStartMs = 0;
    this.kills = 0;
    this.headshots = 0;
    this.wallbangKills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.lightsShotOut = 0;
    this.flashedHostiles = 0;
    this.civilianCasualties = 0;
    this.cqbFloor1Cleared = false;
    this.cqbFloor2Cleared = false;
    this.frontEntryBreached = false;
    this.currentInteract = null;
    this.intelDecryptTimer = 0;
    this.intelDecryptTick = 0;
    this.pauseFromMenu = false;

    this.isDraggingGunsmith = false;
    this.dragLastX = 0;
    this.dragLastY = 0;
    this.parallaxX = 0;
    this.parallaxY = 0;
    this.lastFrameTime = performance.now();

    this._wireCallbacks();
    this._bindInputsAndUI();
    this._updateGunsmithStatsUI(0);
    this._exposeDebugHandle();

    // Place Price & Gaz stacked outside the front porch so Opening CG Shot 1 shows them live in the rain!
    this.squadmates.spawnSquad();
    this.playOpeningCG();

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  // Silent SAS Mic-Click Cipher Comms (ZERO robotic browser TTS!)
  _radioComms(caller, text, cipherKind = 'CONFIRM', worldPos = null) {
    this.hud.showRadioComms(caller, text, 3.6);
    if (!this.audio.voiceEnabled || !cipherKind) return;
    let pos = worldPos;
    if (!pos && this.squadmates?.mates?.length >= 2) {
      if (caller.includes('普莱斯')) pos = this.squadmates.mates[0].position;
      else if (caller.includes('加兹')) pos = this.squadmates.mates[1].position;
    }
    this.audio.playMicCipher(cipherKind, pos);
  }

  playOpeningCG() {
    this.state = 'INTRO_CG';
    this.nvgActive = false;
    document.body.classList.remove('in-game');
    this.gameRenderer.setFOV(52);
    this.safehouse.setVisible(true);
    this.safehouse.reset();
    this.squadmates.spawnSquad();
    this.elLobbyBackdrop.classList.add('hidden');
    this.elCinemaFxCanvas.classList.remove('hidden');
    this.elVisorRainCanvas.classList.add('hidden');
    this.hud.showScreen('NONE');
    this.cinematics.startIntroCG(() => {
      this.enterLobby('PLAY');
    });
  }

  enterLobby(tab = 'PLAY') {
    this.state = 'MENU';
    this.nvgActive = false;
    this.weapons.setFiring(false);
    this.weapons.setADS(false);
    this.weapons.setFlashlight(false);
    this.weapons.irLaserDot.visible = false;
    this.weapons.muzzleBounceLight.intensity = 0;
    document.body.classList.remove('in-game');
    this.gameRenderer.setFOV(52);
    this.intelDecryptTimer = 0;
    this.iedDisarmTimer = 0;
    this.audio.setTimeScale(1.0);
    this._exitLock();
    this.elVisorRainCanvas.classList.add('hidden');
    this.hud.showScreen('MENU');
    this.setLobbyTab(tab);
  }

  setLobbyTab(tab) {
    this.lobbyTab = tab;
    document.querySelectorAll('.mw-tab[data-tab]').forEach((el) => {
      el.classList.toggle('active', el.dataset.tab === tab);
    });
    document.getElementById('tab-play').classList.toggle('hidden', tab !== 'PLAY');
    document.getElementById('tab-gunsmith').classList.toggle('hidden', tab !== 'GUNSMITH');
    document.getElementById('tab-operator').classList.toggle('hidden', tab !== 'OPERATOR');

    const isGunsmith = tab === 'GUNSMITH';
    this.elLobbyBackdrop.classList.toggle('hidden', isGunsmith);
    this.elCinemaFxCanvas.classList.toggle('hidden', isGunsmith);
    this.elLobbyBgPlay.classList.toggle('active', tab === 'PLAY');
    this.elLobbyBgOp.classList.toggle('active', tab === 'OPERATOR');

    // Cleanly isolate the Dark-Studio 3D Gunsmith from the Safehouse & GTAO pass!
    this.safehouse.setVisible(!isGunsmith);
    this.lobbyScene.setGunsmithVisible(isGunsmith);
    this.gameRenderer.setGtaoEnabled(!isGunsmith);
  }

  _updateGunsmithStatsUI(idx) {
    const w = WEAPONS[idx];
    if (!w) return;
    document.getElementById('gs-wpn-title').textContent = w.name;
    document.getElementById('gs-wpn-code').textContent = w.code;
    document.getElementById('gs-bar-dmg').style.width = `${Math.min(100, Math.round((w.damage * (w.pellets > 1 ? 3.8 : 1.5) / 115) * 100))}%`;
    document.getElementById('gs-bar-rpm').style.width = `${Math.min(100, Math.round((w.rpm / 1000) * 100))}%`;
    document.getElementById('gs-bar-rng').style.width = `${Math.min(100, Math.round((w.range / 125) * 100))}%`;
    document.getElementById('gs-bar-mob').style.width = `${Math.min(100, Math.round((w.moveSpeedMult / 1.18) * 100))}%`;

    const camoName = WEAPON_CAMOS[this.selectedCamo]?.name || '黑曜暗影';
    document.getElementById('nt-hero-loadout').textContent = `主武器: ${w.name} · ${camoName}`;
  }

  toggleNVG(forceState = null, silentVoice = false) {
    const next = forceState !== null ? forceState : !this.nvgActive;
    if (next === this.nvgActive) return;
    this.nvgActive = next;
    // Authentic SAS SOP: cut white weapon light when flipping GPNVG-18s down, and restore it when flipping back up!
    if (this.nvgActive) {
      this._flashlightBeforeNvg = this.weapons.flashlightOn;
      if (this.weapons.flashlightOn) {
        this.weapons.setFlashlight(false);
      }
    } else {
      if (this.weapons.irLaserDot) {
        this.weapons.irLaserDot.visible = false;
      }
      if (this._flashlightBeforeNvg && !silentVoice) {
        this.weapons.setFlashlight(true);
      }
      this._flashlightBeforeNvg = false;
    }
    this.audio.playNvgToggle(this.nvgActive);
    this.viewmodel.triggerNvgFlip(this.nvgActive);
    this.hud.setNvgOverlay(this.nvgActive);
    this.gameRenderer.pulseAberration(0.012);
    // Keep manual NVG toggle quiet & tactile (no chatty self-narration!)
  }

  _wireCallbacks() {
    this.weapons.callbacks = {
      onShotFired: () => { this.shotsFired++; },
      onHitEnemy: (enemy, dmg, isHead, killed, weaponName, isExtraPellet, isMelee = false, isWallbang = false) => {
        if (!isExtraPellet) {
          this.shotsHit++;
          this.audio.playHitmarker(isHead, killed);
        }
        this.hud.showHitmarker(isHead, killed);
        if (killed) this._registerKill(enemy, isHead, weaponName, isMelee, isWallbang);
      },
      onPlayerDamaged: (dmg, sourcePos) => this._damagePlayer(dmg, sourcePos),
      onExplosion: (dist) => {
        const kick = Math.max(0.004, Math.min(0.022, 0.18 / (dist + 3)));
        this.gameRenderer.pulseAberration(kick);
        if (dist < 9) this.gameRenderer.triggerShockwave(dist < 5 ? 1.0 : 0.65);
        if (dist < 14) this.visorRain.addCombatSplatter(false, 8);
      },
      onLightShotOut: (hitPos, customNote = null) => {
        this.lightsShotOut++;
        this.hud.pushTacticalNote(customNote || '照明已熄灭', false);
        this.enemyManager.onDarknessEvent(hitPos || null, false);
      },
      onDoorCrackRoll: () => {
        this.hud.pushTacticalNote('门缝低手滚雷', false);
      },
      onDoorLockShot: () => {
        this.hud.pushTacticalNote('门锁已击毁', false);
      },
      onTripwireDetonated: (pos) => {
        this.weapons.triggerExplosion(pos, 5.2, 65, this.player, this.enemyManager, '门户绊雷陷阱', false);
        this.hud.pushTacticalNote('⚠ 触发绊雷陷阱!', true);
        this._radioComms('[···] 普莱斯', '三响。绊雷爆了，留意门框下沿。', 'ALERT');
      },
      onExtinguisherBurst: () => {
        this.hud.pushTacticalNote('CO₂ 干冰烟雾掩护', false);
      },
      onHitCivilian: (civ, killed) => {
        if (this.state !== 'PLAYING') return;
        this.civilianCasualties += killed ? 1 : 0;
        if (killed && civ.isHostage && !this.hostageRescued) {
          this.hostageLost = true;
          this.hostageStandoffTimer = -1;
          this._radioComms('[···] 普莱斯', '线人倒下了！继续完成任务。', 'ALERT');
        }
        this.hud.showDamageFlash(0);
        this.gameRenderer.pulseAberration(0.018);
        this.hud.pushTacticalNote('⚠ 误伤平民 — 遵守交战规则!', true);
        this._radioComms('[···] 普莱斯', '停火。平民。', 'ALERT');
        if (this.civilianCasualties >= 2) {
          this._finishMatch(false, 'ROE');
        }
      },
      onFlashbang: (dist, stunned) => {
        if (dist < 6.5) this.hud.triggerFlashbangScreen(Math.max(0.18, 0.68 - dist * 0.08));
        if (stunned > 0) {
          this.flashedHostiles += stunned;
          this.hud.pushTacticalNote(`M84 致盲 ×${stunned}`, true);
          this._radioComms('[··] 加兹', `双响。${stunned} 目标致盲，进。`, 'MOVE');
        }
      },
    };

    this.enemyManager.onPlayerHit = (dmg, sourcePos) => {
      if (this.state !== 'PLAYING') return;
      this._damagePlayer(dmg, sourcePos);
    };

    this.enemyManager.onBulletNearMiss = () => {
      if (this.state !== 'PLAYING') return;
      this.audio.playBulletWhiz();
      this.gameRenderer.pulseSuppression(0.48);
    };

    // Scripted 2F Bedroom Blind-Fire Scare!
    this.enemyManager.onDoorAmbush = () => {
      this.player.addShake(0.22);
      this._radioComms('[···] 普莱斯', '三响。门后盲射，穿门压制。', 'ALERT');
      this.hud.pushTacticalNote('⚠ 门后盲射 — 可穿门反击!', true);
    };
    this.enemyManager.onDoorAmbushSplinter = (holePos) => {
      this.weapons.spawnSparks(holePos, new THREE.Vector3(0, 0.15, 1), 0xa87646, 12, 6.5, true);
      this.weapons.spawnFloorDebris(holePos, new THREE.Vector3(0, 0.15, 1), 'wood', 5, 4.2);
      this.weapons.spawnSmokePuff(holePos, new THREE.Vector3(0, 0.3, 1.2), 0x8f7a62, 0.42, 0.7, 0.38);
    };

    // ROE Psychological Tension: Unarmed Civilians, Act II Story Clue & Fake-Surrender Deceivers!
    this.enemyManager.onCivilianSpotted = (civ) => {
      if (civ.floor === 2 && civ.room.includes('卧室') && !this.clue2Found) {
        this.clue2Found = true;
        this.hud.pushTacticalNote('获得情报：3F 夹室关押 MI5 线人!', true);
        this.audio.playMicCipher('CONFIRM', civ.position);
        this._radioComms('惊恐住户', '“求别开枪！他们把军情五处的线人押在三楼夹室，黑狼拿着起爆器！”', 'ALERT');
      } else {
        this.hud.pushTacticalNote('平民！注意识别火力', false);
        this.audio.playMicCipher('CIVILIAN', civ.position);
        this._radioComms('[·] 普莱斯', '单响。非战斗人员。', null);
      }
    };
    this.enemyManager.onDeceiverSurrender = (pos) => {
      this.audio.playMicCipher('INSURGENT', pos);
    };
    this.enemyManager.onDeceiverSnapDraw = () => {
      this._radioComms('[···] 普莱斯', '假投降。开火。', 'ALERT');
    };
    this.enemyManager.onHvtSmoke = (pos) => {
      this.weapons.spawnSmokeScreen(pos);
      this.enemyManager.addSmokeZone(pos, 4.4, 7.0);
      this._radioComms('[···] 加兹', '三响。黑狼拉烟，切夜视。', 'ALERT', pos);
    };
    this.enemyManager.onHostageSaved = () => {
      if (this.hostageRescued || this.hostageLost) return;
      this.hostageRescued = true;
      this.hostageStandoffTimer = -1;
      this.hud.pushTacticalNote('MI5 线人安全获救！解密加速', true);
      this._radioComms('MI5 线人', '“密钥是 NIGHTFALL——黑狼在天台等你们！”', 'CONFIRM');
    };
  }

  _registerKill(enemy, isHead, weaponName, isMelee = false, isWallbang = false) {
    this.kills++;
    if (isHead) this.headshots++;
    if (isWallbang) this.wallbangKills++;

    // Modest adrenaline surge (zero free HP/armor lifesteal!) + micro hit-stop punch on crisp kills!
    this.player.onKillSiphon(isHead, isMelee);
    if (isHead || isWallbang || enemy.spec.id === 'JUGGERNAUT') {
      this.killPulseTimer = 0.055;
      this.gameRenderer.pulseAberration(0.011);
    }

    const tag = isWallbang
      ? '穿门击毙'
      : isMelee
      ? '军刀静默处决'
      : enemy.spec.id === 'JUGGERNAUT'
      ? '首领“黑狼”已确认击毙!'
      : isHead
      ? '⊕ 爆头确认'
      : null;
    if (tag) this.hud.pushTacticalNote(tag, isHead || isWallbang || enemy.spec.id === 'JUGGERNAUT');
    this.hud.pushKillfeed(weaponName, enemy.spec.name, isHead, isWallbang);
  }

  _damagePlayer(dmg, sourcePos) {
    const dx = sourcePos.x - this.player.position.x;
    const dz = sourcePos.z - this.player.position.z;
    const worldAngle = Math.atan2(dx, -dz);
    const deg = ((worldAngle + this.player.yaw) * 180) / Math.PI;
    this.hud.showDamageFlash(deg);
    this.gameRenderer.pulseAberration(0.012);
    this.visorRain.addCombatSplatter(true, 4);

    const prevArmor = this.player.armor;
    const died = this.player.takeDamage(dmg);
    if (prevArmor > 0 && this.player.armor <= 0 && !this.lowArmorWarned) {
      this.lowArmorWarned = true;
      this._radioComms('[···] 幽灵', '甲碎。掩体插板 [H]。', 'ALERT');
    }
    if (this.player.armor > 30) this.lowArmorWarned = false;
    if (died) this._finishMatch(false);
  }

  startCleanHouseMission() {
    const fromLiveLobby = this.state === 'MENU' && this.lobbyTab !== 'GUNSMITH';
    if (fromLiveLobby) {
      this._deployStartPos.copy(this.gameRenderer.camera.position);
      this._deployStartQuat.copy(this.gameRenderer.camera.quaternion);
      this.deployTransTimer = this.deployTransDuration;
    } else {
      this.deployTransTimer = 0;
    }
    this.killPulseTimer = 0;

    this.audio.init();
    this.audio.setTimeScale(1.0);
    this.enemyManager.setDifficulty(this.difficulty);

    this.missionStartMs = performance.now();
    this.kills = 0;
    this.headshots = 0;
    this.wallbangKills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.lightsShotOut = 0;
    this.flashedHostiles = 0;
    this.civilianCasualties = 0;
    this.cqbFloor1Cleared = false;
    this.cqbFloor2Cleared = false;
    this.frontEntryBreached = false;
    this.currentInteract = null;
    this.intelDecryptTimer = 0;
    this.iedDisarmTimer = 0;
    this.iedCountdownTimer = -1;
    this.iedExploded = false;
    this.clue1Found = false;
    this.clue2Found = false;
    this.hostageStandoffTimer = -1;
    this.hostageRescued = false;
    this.hostageLost = false;
    this._flashlightBeforeNvg = false;
    this.cantedMode = false;
    this.tripwiresDisarmed = 0;
    this.surrendersCount = 0;
    this.nvgActive = false;
    this.hud.toggleBriefing(false);
    this.hud.setIedCountdown(null);
    this.hud.setActiveObjectiveWhisper('断电潜入，或直接突入 #27 正门');
    this.gameRenderer.nvgBlend = 0;
    this.gameRenderer.shockwave = 0;
    this.gameRenderer.shockStrength = 0;
    this.hud.flashbangAlpha = 0;
    if (this.hud.elFlashbang) this.hud.elFlashbang.style.opacity = '0';
    if (this.hud.elRadioComms) this.hud.elRadioComms.classList.add('hidden');
    this.lowArmorWarned = false;

    this.safehouse.setVisible(true);
    this.safehouse.reset();
    this.lobbyScene.setGunsmithVisible(false);
    this.gameRenderer.setGtaoEnabled(true);

    this.player.reset(this.safehouse.playerSpawn);
    this.weapons.reset();
    this.weapons.setFlashlight(true); // Start with real-time shadow-casting SureFire weapon light ON!
    this.viewmodel.applyCamo(this.selectedCamo);
    this.viewmodel.applyOperator(this.selectedOperator);
    this.weapons.switchWeapon(this.selectedWeaponIdx);

    this.enemyManager.reset(this.safehouse.cqbEnemySpawns, this.safehouse.civilianSpawns);
    this.squadmates.spawnSquad();

    this.hud.clearKillfeed();
    this.hud.setInteractPrompt(null);
    this.hud.setNvgOverlay(false);
    this.elLobbyBackdrop.classList.add('hidden');
    this.elCinemaFxCanvas.classList.add('hidden');

    this.state = 'PLAYING';
    document.body.classList.add('in-game');
    this.elVisorRainCanvas.classList.remove('hidden');
    this.hud.showScreen('PLAYING');
    this.hud.showBanner('行动：净屋 // 03:42 HRS', '[E] 交互 · [L] 手电 · [N] 夜视 · [TAB] 战报', 2.6);
    this._radioComms('[·] 普莱斯', '单响。静默就位——断电，或直接切门。', 'CONFIRM');
    this.squadmates.triggerSignal(0, 'HOLD_FIST', 1.2);
    this._requestLock();
  }

  _finishMatch(isVictory, failReason = null) {
    this.state = 'GAMEOVER';
    document.body.classList.remove('in-game');
    this.nvgActive = false;
    this.intelDecryptTimer = 0;
    this.weapons.setFiring(false);
    this.weapons.setADS(false);
    this.weapons.irLaserDot.visible = false;
    this.weapons.muzzleBounceLight.intensity = 0;
    this.audio.setTimeScale(1.0);
    this.elVisorRainCanvas.classList.add('hidden');
    this._exitLock();

    const elapsedSec = (performance.now() - this.missionStartMs) / 1000;
    const acc = this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0;
    const hs = this.kills > 0 ? Math.round((this.headshots / this.kills) * 100) : 0;

    const iedDisarmed = !!this.safehouse.iedBomb?.disarmed;
    let grade = 'B';
    let title = '净屋行动完成';
    let narrative = '';
    if (isVictory) {
      if (this.safehouse.powerCut && this.hostageRescued && iedDisarmed && this.civilianCasualties === 0) {
        grade = 'S+';
        title = '完美净屋 · 幽灵传说';
        narrative = '整栋安全屋在黑暗中被悄无声息肃清。MI5 线人安然无恙，2F 炸弹成功解除，黑狼的伦敦联络网一夜瓦解——这就是 141 特遣队的教科书行动。';
      } else if (this.hostageLost || this.iedExploded) {
        grade = this.civilianCasualties > 0 ? 'B' : 'A-';
        title = '惨胜 · 线人牺牲';
        narrative = '情报最终到手，黑狼已被击毙，但行动过程中的迟疑付出了沉重代价。泰晤士河的雨没有冲刷掉这份档案上的红字。';
      } else if ((hs >= 25 || this.wallbangKills >= 1 || this.safehouse.powerCut) && this.civilianCasualties === 0) {
        grade = 'S';
        title = '干净清剿 // CLEAN HOUSE';
        narrative = '高效、克制、零平民误伤。伦敦总署在 04:00 前封存了全部证据，只留下雨巷里渐渐冷却的弹壳。';
      } else {
        grade = 'A';
        title = '净屋行动完成';
        narrative = '目标建筑已彻底控制，黑狼与加密终端尽数落网。但下一次，试着更果断地利用黑暗与线人情报。';
      }
    } else if (failReason === 'ROE') {
      grade = 'F';
      title = '交战违规 · 停职审查';
      narrative = '平民伤亡触及最高红线。141 特遣队被迫紧急终止行动，卡姆登 #27 成为一次惨痛的教训。';
    } else {
      grade = this.kills >= 8 ? 'B' : 'C';
      title = '特遣干员阵亡 // KIA';
      narrative = '你在雨夜的狭长走廊中倒下，无线电频道里只剩下普莱斯压低嗓音的呼叫。重新整队，再次突入。';
    }

    const badges = [
      { label: this.safehouse.powerCut ? '✓ 断电潜行' : '× 正面强攻', status: this.safehouse.powerCut ? 'ok' : '' },
      { label: iedDisarmed ? '✓ 拆弹成功' : this.iedExploded ? '× 炸弹引爆' : '◇ 未拆 IED', status: iedDisarmed ? 'ok' : this.iedExploded ? 'bad' : '' },
      { label: this.hostageRescued ? '✓ 线人获救' : this.hostageLost ? '× 线人牺牲' : '◇ 线人未知', status: this.hostageRescued ? 'ok' : this.hostageLost ? 'bad' : '' },
      { label: this.civilianCasualties === 0 ? '✓ 零平民误伤' : `× 误伤×${this.civilianCasualties}`, status: this.civilianCasualties === 0 ? 'ok' : 'bad' },
    ];

    const roeText = this.civilianCasualties === 0 ? '零误伤' : `误伤平民×${this.civilianCasualties}`;
    const darkText = this.safehouse.powerCut
      ? `断电·熄灯${this.lightsShotOut}·${roeText}`
      : `熄灯${this.lightsShotOut}·${roeText}`;

    this.hud.showAfterActionReport({
      title,
      subtitle: isVictory
        ? 'OPERATION CLEAN HOUSE — 档案已封存'
        : failReason === 'ROE'
        ? '平民伤亡超出底线 · 任务强制中止'
        : 'OPERATION CLEAN HOUSE — CAMDEN, LONDON',
      grade,
      narrative,
      badges,
      elapsedSec,
      kills: this.kills,
      totalHostiles: this.safehouse.cqbEnemySpawns.length,
      hsRate: hs,
      accRate: acc,
      wallbangs: this.wallbangKills,
      darkText,
    });
  }

  _triggerInteract(kicked = false) {
    if (!this.currentInteract) return;
    const { type, obj } = this.currentInteract;

    if (type === 'BREAKER') {
      if (this.safehouse.cutMainPower()) {
        this.audio.playPowerCut();
        this.viewmodel.triggerBreakerPull();
        this.player.suppressRightLean(0.30);
        this.weapons.spawnSparks(obj.position, new THREE.Vector3(0, 0, 1), 0x7ce8ff, 18, 5.5);
        this.enemyManager.onDarknessEvent(null, true);
        this.player.addShake(0.18);
        this.hud.showBanner('BRAVO SIX, GOING DARK', '总电源切断 · 夜视切入', 2.6);
        this.squadmates.triggerSignal(0, 'LOW_PALM', 1.2);
        this.toggleNVG(true, true);
        this._radioComms('[·] 普莱斯', 'Going dark。', 'CONFIRM');
      }
    } else if (type === 'DISARM_TRIPWIRE') {
      this.player.suppressRightLean(0.30);
      if (this.safehouse.disarmTripwire(obj)) {
        this.tripwiresDisarmed++;
        this.audio.playWireSnip(obj.center);
        this.viewmodel.triggerDoorPush();
        this.hud.pushTacticalNote('绊雷引线已安全拆除', true);
        this._radioComms('[·] 幽灵', '单响。绊雷已剪断。', 'CONFIRM');
      }
    } else if (type === 'CLUE_1F') {
      this.player.suppressRightLean(0.30);
      if (!obj.found) {
        obj.found = true;
        this.clue1Found = true;
        this.safehouse.clue1Found = true;
        obj.screenMat.color.setHex(0x38ff8c);
        obj.screenMat.emissive.setHex(0x18a858);
        obj.screenMat.emissiveIntensity = 0.6;
        this.audio.playIntelDownloadTick(0.8);
        this.hud.pushTacticalNote('获得情报：2F 工坊门框设有拌雷', true);
        this._radioComms('[·] 幽灵', '截获便条：二楼电台门框装有拌雷，引爆器已转移至三楼阁楼！', 'CONFIRM');
      }
    } else if (type === 'IED_BOMB') {
      this.player.suppressRightLean(0.30);
      if (this.iedDisarmTimer <= 0 && this.safehouse.iedBomb && !this.safehouse.iedBomb.disarmed) {
        this.iedDisarmTimer = 1.8;
        this.audio.playWireSnip(obj.position);
        this._radioComms('[·] 幽灵', '单响。正在拆除 IED。', 'CONFIRM');
      }
    } else if (type === 'DOOR') {
      this.player.suppressRightLean(0.30);
      const doorRes = this.safehouse.openDoor(obj, kicked);
      if (doorRes) {
        if (doorRes === 'TRIPWIRE_DETONATED') {
          this.weapons.triggerExplosion(obj.center.clone(), 5.2, 65, this.player, this.enemyManager, '门户绊雷陷阱', false);
          this.hud.pushTacticalNote('⚠ 触发绊雷陷阱!', true);
          this._radioComms('[···] 普莱斯', '三响。绊雷引爆。', 'ALERT');
        } else if (doorRes === 'PEEKED') {
          this.audio.playDoorCreak(obj.center);
          this.viewmodel.triggerDoorPush();
        } else if (doorRes === 'KICKED') {
          this.audio.playWoodSplinter(true, obj.center);
          this.player.addShake(0.28);
          this.weapons.spawnSparks(obj.center, new THREE.Vector3(0, 0, -1), 0x9c6e42, 14, 6.2, true);
          this.weapons.spawnFloorDebris(obj.center, new THREE.Vector3(0, 0.2, -1), 'wood', 10, 4.6);
        } else {
          this.audio.playDoorCreak(obj.center);
          this.viewmodel.triggerDoorPush();
        }

        // Sync Capt. Price & Sgt. Gaz entry push on 1F front door breach!
        if (obj === (this.safehouse.frontDoor || this.safehouse.doors[0]) && (doorRes === 'OPEN' || doorRes === 'KICKED') && !this.frontEntryBreached) {
          this.frontEntryBreached = true;
          this.squadmates.triggerBreachPush('1F');
          this._radioComms('[··] 普莱斯', '双响。切角，清一层。', 'MOVE');
        }
      }
    } else if (type === 'BREACH_C4') {
      this.player.suppressRightLean(0.30);
      if (this.safehouse.startC4Breach(obj)) {
        this.audio.playC4Plant();
        this.viewmodel.triggerC4Plant();
        this.squadmates.triggerSignal(0, 'COUNTDOWN', 1.35);
        this.squadmates.triggerSignal(1, 'COUNTDOWN', 1.35);
        this.hud.showBanner('C4 就位', '退后 · 3-2-1 破门', 1.4);
        this._radioComms('[···] 普莱斯', '三响。C4 就位，退后。', 'ALERT');
      }
    } else if (type === 'INTEL') {
      this.player.suppressRightLean(0.30);
      if (this.enemyManager.getFloorAliveCount(3) > 0) {
        this.hud.pushTacticalNote('先肃清 3F 残余目标', true);
        return;
      }
      if (this.intelDecryptTimer <= 0 && !this.safehouse.intelSecured) {
        this.intelDecryptTimer = this.hostageRescued ? 1.1 : 2.4;
        this._intelDecryptTotal = this.intelDecryptTimer;
        this.intelDecryptTick = 0;
        this._radioComms('[·] 幽灵', this.hostageRescued ? '单响。输入 NIGHTFALL，高速解密。' : '单响。接入终端。', 'CONFIRM');
      }
    }
  }

  _requestLock() {
    try {
      const el = this.gameRenderer.renderer.domElement;
      if (el.requestPointerLock) {
        const res = el.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch { /* ignore */ }
  }

  _exitLock() {
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  }

  _bindInputsAndUI() {
    const unlockOnce = () => {
      this.audio.init();
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);

    document.getElementById('cinema-overlay').addEventListener('click', () => {
      this.audio.init();
      this.cinematics.skip();
    });

    window.addEventListener('mousedown', (e) => {
      if (this.state === 'MENU' && this.lobbyTab === 'GUNSMITH' && e.target === this.gameRenderer.renderer.domElement) {
        this.isDraggingGunsmith = true;
        this.dragLastX = e.clientX;
        this.dragLastY = e.clientY;
        return;
      }
      if (this.state !== 'PLAYING') return;
      // First click to re-acquire pointer lock must NEVER fire bullets or trigger ADS!
      if (document.pointerLockElement !== this.gameRenderer.renderer.domElement) {
        this._requestLock();
        return;
      }
      if (e.button === 0) this.weapons.setFiring(true);
      if (e.button === 2) this.weapons.setADS(true);
    });

    window.addEventListener('mouseup', (e) => {
      this.isDraggingGunsmith = false;
      if (e.button === 0) this.weapons.setFiring(false);
      if (e.button === 2) this.weapons.setADS(false);
    });

    document.addEventListener('mousemove', (e) => {
      if (this.state === 'MENU' && this.lobbyTab !== 'GUNSMITH') {
        const nx = (e.clientX / window.innerWidth - 0.5) * 2;
        const ny = (e.clientY / window.innerHeight - 0.5) * 2;
        this.parallaxX = -nx * 14;
        this.parallaxY = -ny * 9;
      }

      if (this.isDraggingGunsmith && this.state === 'MENU' && this.lobbyTab === 'GUNSMITH') {
        this.lobbyScene.rotateGunsmith(e.clientX - this.dragLastX, e.clientY - this.dragLastY);
        this.dragLastX = e.clientX;
        this.dragLastY = e.clientY;
        return;
      }
      if (this.state !== 'PLAYING') return;
      if (document.pointerLockElement !== this.gameRenderer.renderer.domElement) return;
      this.player.handleMouseMove(e.movementX, e.movementY);
      this.viewmodel.addMouseSway(e.movementX, e.movementY);
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.gameRenderer.renderer.domElement;
      if (!locked && this.state === 'PLAYING') this.pauseGame(false);
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      if (this.state !== 'PLAYING') return;
      if (Math.abs(e.deltaY) > 6) this.weapons.cycleWeapon(e.deltaY > 0 ? 1 : -1);
    });

    window.addEventListener('keydown', (e) => {
      if (this.state === 'INTRO_CG') {
        if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
          this.audio.init();
          this.cinematics.skip();
        }
        return;
      }
      if (e.code === 'Escape') {
        if (this.state === 'PLAYING') this.pauseGame(false);
        else if (this.state === 'PAUSED') {
          if (this.pauseFromMenu) this.enterLobby(this.lobbyTab);
          else this.resumeGame();
        }
        return;
      }
      if (this.state !== 'PLAYING') return;

      if (e.code === 'Tab') {
        e.preventDefault();
        this.hud.toggleBriefing();
        return;
      }
      if (e.code === 'Digit1') this.weapons.switchWeapon(0);
      else if (e.code === 'Digit2') this.weapons.switchWeapon(1);
      else if (e.code === 'Digit3') this.weapons.switchWeapon(2);
      else if (e.code === 'Digit4') this.weapons.switchWeapon(3);
      else if (e.code === 'KeyN') this.toggleNVG();
      else if (e.code === 'KeyB') {
        this.cantedMode = !this.cantedMode;
        this.audio.playFlashlightClick();
        this.hud.pushTacticalNote(this.cantedMode ? '侧倾激光瞄准：开启' : '侧倾激光瞄准：关闭', false);
      } else if (e.code === 'KeyX') {
        this.audio.playComplianceChallenge();
        this.viewmodel.triggerSquadSignal('HOLD');
        const res = this.enemyManager.challengeCompliance(this.player.position, this.player.getForward(this._tmpFwd));
        if (res.surrenderedCount > 0) {
          this.surrendersCount += res.surrenderedCount;
          this.hud.pushTacticalNote(`缴械投降 ×${res.surrenderedCount}`, true);
          this._radioComms('[·] 普莱斯', '单响。目标丢枪，看紧。', 'CONFIRM');
        } else if (res.snapDrew) {
          this.hud.pushTacticalNote('⚠ 假投降反击!', true);
        }
      } else if (e.code === 'KeyL') {
        // If turning white flashlight ON while NVG is active, flip NVGs up cleanly!
        if (!this.weapons.flashlightOn && this.nvgActive) {
          this.toggleNVG(false, true);
        }
        const on = this.weapons.toggleFlashlight();
        this._flashlightBeforeNvg = on;
        this.hud.pushTacticalNote(on ? '枪载阴影手电：开启' : '枪载阴影手电：关闭', false);
      } else if (e.code === 'KeyE' && this.currentInteract) {
        this._triggerInteract(false);
      } else if (e.code === 'KeyZ') {
        if (this.currentInteract?.type === 'DOOR' && !this.currentInteract.obj.isBreachC4) {
          this.viewmodel.triggerSquadSignal('POINT');
          this.squadmates.commandDoorBreach(this.currentInteract.obj, this.safehouse, this.weapons);
          this._radioComms('[··] 幽灵', '双响——加兹破门，普莱斯补角。', 'MOVE');
          this.hud.pushTacticalNote('双响 · 队友破门突入', true);
        } else {
          const order = this.squadmates.toggleHoldOrder(this.player.position);
          this.viewmodel.triggerSquadSignal(order === 'HOLD' ? 'HOLD' : 'POINT');
          if (order === 'HOLD') {
            this._radioComms('[·] 幽灵', '单响——原地架枪。', 'CONFIRM');
            this.hud.pushTacticalNote('单响 · 队友原地架枪', false);
          } else {
            this._radioComms('[··] 幽灵', '双响——压上清角。', 'MOVE');
            this.hud.pushTacticalNote('双响 · 队友跟进清角', false);
          }
        }
      } else if (e.code === 'KeyR') {
        this.weapons.startReload();
      } else if (e.code === 'KeyT') this.weapons.triggerInspect();
      else if (e.code === 'KeyG') {
        if (this.weapons.grenades > 0 && !this.viewmodel.isBusyAction) {
          const peekedDoor = (this.currentInteract?.type === 'DOOR' && this.currentInteract.obj.state === 'PEEKED')
            ? this.currentInteract.obj
            : null;
          this.weapons.throwGrenade(this.player, peekedDoor);
          if (peekedDoor) {
            this._radioComms('[··] 幽灵', '双响——门缝滚闪。', 'MOVE');
          } else {
            this._radioComms('[·] 幽灵', '闪光弹。', 'CONFIRM');
          }
        }
      } else if (e.code === 'KeyF' || e.code === 'KeyV') {
        if (this.currentInteract?.type === 'DOOR') {
          this._triggerInteract(true);
        } else {
          this.weapons.triggerMelee(this.player, this.enemyManager);
        }
      } else if (e.code === 'KeyH') {
        if (this.player.startArmorPlate()) {
          this.weapons.isReloading = false;
          this.viewmodel.triggerArmorPlate();
        }
      } else if (e.code === 'AltLeft' || e.code === 'AltRight') {
        e.preventDefault();
        this.player.triggerDash();
      }
    });

    document.querySelectorAll('.mw-tab[data-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        this.audio.init();
        this.audio.playWeaponSwap();
        this.setLobbyTab(tabBtn.dataset.tab);
      });
    });

    document.getElementById('btn-replay-cg').addEventListener('click', () => {
      this.audio.init();
      this.playOpeningCG();
    });

    const diffBtns = document.querySelectorAll('.diff-btn');
    diffBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        diffBtns.forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.difficulty = btn.dataset.diff;
      });
    });

    const gsBtns = document.querySelectorAll('.gs-wpn-btn');
    gsBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.init();
        this.audio.playWeaponSwap();
        gsBtns.forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.selectedWeaponIdx = parseInt(btn.dataset.idx, 10);
        this.lobbyScene.setWeaponShowcase(btn.dataset.wpn, this.selectedCamo);
        this._updateGunsmithStatsUI(this.selectedWeaponIdx);
      });
    });

    const camoBtns = document.querySelectorAll('.camo-btn');
    camoBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.init();
        this.audio.playRadioCallout();
        camoBtns.forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.selectedCamo = btn.dataset.camo;
        const wId = WEAPONS[this.selectedWeaponIdx].id;
        this.lobbyScene.setWeaponShowcase(wId, this.selectedCamo);
        this.viewmodel.applyCamo(this.selectedCamo);
        this._updateGunsmithStatsUI(this.selectedWeaponIdx);
      });
    });

    const opCards = document.querySelectorAll('.op-card');
    opCards.forEach((card) => {
      card.addEventListener('click', () => {
        this.audio.init();
        this.audio.playRadioCallout();
        opCards.forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedOperator = card.dataset.op;
        const op = OPERATORS[this.selectedOperator];
        this.viewmodel.applyOperator(this.selectedOperator);
        document.getElementById('op-bio-text').textContent = op.bio;
        document.getElementById('nt-hero-name').textContent = op.name;
        document.getElementById('lobby-op-badge').textContent = `141 // ${op.name}`;
      });
    });

    document.getElementById('btn-deploy').addEventListener('click', () => this.startCleanHouseMission());
    document.getElementById('btn-menu-settings').addEventListener('click', () => this.pauseGame(true));
    document.getElementById('btn-resume').addEventListener('click', () => {
      if (this.pauseFromMenu) this.enterLobby(this.lobbyTab);
      else this.resumeGame();
    });
    document.getElementById('btn-restart').addEventListener('click', () => this.startCleanHouseMission());
    document.getElementById('btn-mainmenu').addEventListener('click', () => this.enterLobby('PLAY'));
    document.getElementById('btn-redeploy').addEventListener('click', () => this.startCleanHouseMission());
    document.getElementById('btn-aar-menu').addEventListener('click', () => this.enterLobby('PLAY'));

    const optSens = document.getElementById('opt-sens');
    const lblSens = document.getElementById('lbl-sens');
    optSens.addEventListener('input', () => {
      this.player.sensitivity = parseFloat(optSens.value);
      lblSens.textContent = this.player.sensitivity.toFixed(2);
    });

    const optVol = document.getElementById('opt-vol');
    const lblVol = document.getElementById('lbl-vol');
    optVol.addEventListener('input', () => {
      const v = parseFloat(optVol.value);
      this.audio.setVolume(v);
      lblVol.textContent = `${Math.round(v * 100)}%`;
    });

    const optFov = document.getElementById('opt-fov');
    const lblFov = document.getElementById('lbl-fov');
    optFov.addEventListener('input', () => {
      const fov = parseInt(optFov.value, 10);
      this.player.baseFov = fov;
      this.gameRenderer.setFOV(fov);
      lblFov.textContent = `${fov}°`;
    });

    document.getElementById('opt-voice').addEventListener('change', (e) => {
      this.audio.voiceEnabled = e.target.checked;
    });

    document.getElementById('opt-invert').addEventListener('change', (e) => {
      this.player.invertY = e.target.checked;
    });

    const presetBtns = document.querySelectorAll('.preset-btn');
    presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        presetBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.gameRenderer.setQuality(btn.dataset.quality, this.safehouse.sunLight);
      });
    });
  }

  pauseGame(fromMenu = false) {
    this.pauseFromMenu = fromMenu;
    this.state = 'PAUSED';
    this.weapons.setFiring(false);
    this.weapons.setADS(false);
    document.getElementById('btn-resume').textContent = fromMenu ? '保存并返回' : '继续行动 // RESUME';
    document.getElementById('btn-restart').classList.toggle('hidden', fromMenu);
    document.getElementById('btn-mainmenu').classList.toggle('hidden', fromMenu);
    this.hud.showScreen('PAUSED');
    this._exitLock();
  }

  resumeGame() {
    this.state = 'PLAYING';
    this.hud.showScreen('PLAYING');
    this.hud.setNvgOverlay(this.nvgActive);
    this._requestLock();
  }

  _exposeDebugHandle() {
    window.__COD__ = {
      getState: () => ({
        state: this.state,
        lobbyTab: this.lobbyTab,
        nvgActive: this.nvgActive,
        powerCut: this.safehouse.powerCut,
        flashlightOn: this.weapons.flashlightOn,
      }),
      getPerf: () => this.gameRenderer.getPerfStats(),
    };
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    // Background-tab auto-pause: 0% GPU/CPU usage when tab is hidden!
    if (document.hidden) {
      this.lastFrameTime = now;
      return;
    }
    const realDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    const timeSec = now * 0.001;
    if (this.hud && this.hud.updateFps) this.hud.updateFps(this.gameRenderer.fps, this.gameRenderer.drsScale);

    // 1. REAL-TIME IN-ENGINE ONE-TAKE OPENING CG (zero fake JPGs!)
    if (this.state === 'INTRO_CG') {
      this.audio.setIndoorState(false);
      this.audio.updateListener(this.gameRenderer.camera);
      this.cinematics.update(realDt);
      this.cinemaAtmo.update(realDt, timeSec);
      this.safehouse.update(realDt, timeSec, null, null, null, this.gameRenderer.quality, this.gameRenderer.allowReflector);
      this.squadmates.updateLobbyIdle(realDt, timeSec);
      this.gameRenderer.render(false, realDt, timeSec, false, false);
      return;
    }

    // 2. LIVE 3D CAMDEN ALLEY BRIEFING LOBBY / 3D DARK-STUDIO GUNSMITH
    if (this.state === 'MENU' || this.state === 'GAMEOVER') {
      if (this.lobbyTab === 'GUNSMITH' && this.state === 'MENU') {
        this.gameRenderer.setIndoorAtmosphere(true, realDt);
        this.gameRenderer.camera.position.set(0.0, 30.18, 2.75);
        this.gameRenderer.camera.lookAt(0, 29.98, 0);
        this.lobbyScene.update(realDt, timeSec);
        this.gameRenderer.render(false, realDt, timeSec, false, false);
      } else {
        // Render LIVE rainy 3D Camden alley shifted right so left command stack sits in clean negative space!
        this.gameRenderer.setIndoorAtmosphere(false, realDt);
        this.cinemaAtmo.update(realDt);
        this.gameRenderer.setFOV(52);
        this.gameRenderer.camera.position.set(
          2.3 + this.parallaxX * 0.016 + Math.sin(timeSec * 0.25) * 0.08,
          1.58 + this.parallaxY * 0.010 + Math.cos(timeSec * 0.32) * 0.03,
          8.6
        );
        this.gameRenderer.camera.lookAt(-1.45, 1.85, 3.85);
        this.safehouse.update(realDt, timeSec, null, null, null, this.gameRenderer.quality, this.gameRenderer.allowReflector);
        this.squadmates.updateLobbyIdle(realDt, timeSec);
        this.gameRenderer.render(false, realDt, timeSec, false, false);
      }
      return;
    }

    if (this.state === 'PAUSED') {
      this.gameRenderer.render(!this.pauseFromMenu, realDt, timeSec, false, this.nvgActive);
      return;
    }

    // 3. ACTIVE 60FPS OPERATION CLEAN HOUSE CQB LOOP
    this.audio.updateAmbience(realDt);
    const inSlowMo = this.player.breachSlowMoTimer > 0;
    let timeScale = inSlowMo ? 0.30 : 1.0;
    if (this.killPulseTimer > 0) {
      this.killPulseTimer = Math.max(0, this.killPulseTimer - realDt);
      timeScale = Math.min(timeScale, 0.72);
    }
    this.audio.setTimeScale(inSlowMo ? 0.30 : 1.0);
    const dt = realDt * timeScale;

    if (this.player.health < 38 && this.player.health > 0) {
      this.heartbeatTimer -= realDt;
      if (this.heartbeatTimer <= 0) {
        this.audio.playHeartbeat();
        this.heartbeatTimer = 0.72 + (this.player.health / 38) * 0.45;
      }
    }

    const curWpn = this.weapons.currentWeapon;
    this.player.update(dt, realDt, {
      isADS: this.weapons.isADS && !this.weapons.isReloading && !this.viewmodel.isBusyAction,
      weaponSpeedMult: curWpn.moveSpeedMult,
      adsFov: curWpn.adsFov,
      hasInteract: !!this.currentInteract,
    });

    // Seamless One-Take Camera Swoop + Telephoto 52° -> Gameplay FOV transition!
    if (this.deployTransTimer > 0) {
      this.deployTransTimer = Math.max(0, this.deployTransTimer - realDt);
      const u = 1 - this.deployTransTimer / this.deployTransDuration;
      const ease = 1 - Math.pow(1 - u, 3);
      this._deployEndPos.copy(this.gameRenderer.camera.position);
      this._deployEndQuat.copy(this.gameRenderer.camera.quaternion);
      this.gameRenderer.camera.position.lerpVectors(this._deployStartPos, this._deployEndPos, ease);
      this.gameRenderer.camera.quaternion.slerpQuaternions(this._deployStartQuat, this._deployEndQuat, ease);
      this.gameRenderer.setFOV(THREE.MathUtils.lerp(52, this.player.baseFov, ease));
    }

    this.weapons.setFlashlightShadows(this.gameRenderer.allowFlashlightShadow);
    const weaponHudInfo = this.weapons.update(dt, realDt, this.player, this.enemyManager, this.nvgActive, this.cantedMode);
    this.audio.updateListener(this.gameRenderer.camera);
    this.enemyManager.update(dt, this.player, {
      playerFlashlightOn: this.weapons.flashlightOn,
      playerForward: this.player.getForward(this._tmpFwd),
      playerSilentCrouch: this.player.isCrouching,
      nvgActive: this.nvgActive,
      recentPlayerLoud: (timeSec - this.weapons.lastLoudShotTime) < 3.6,
      lastLoudPos: this.weapons.lastLoudPos,
      recentSuppressedShot: (timeSec - this.weapons.lastSuppressedShotTime) < 1.8,
      lastShotPos: this.weapons.lastShotPos,
    });

    this.safehouse.update(
      dt,
      timeSec,
      (breachPos) => {
        // C4 EXPLOSIVE BREACH -> AUTOMATIC 3.2-SECOND MODERN WARFARE SLOW-MO ENTRY + SHOCKWAVE + SQUAD BREACH PUSH!
        this.gameRenderer.triggerShockwave(1.0);
        this.weapons.triggerExplosion(breachPos, 6.2, 75, this.player, this.enemyManager, 'C4 破门爆破', true);
        this.enemyManager.stunRadius(breachPos, 8.8, 3.4);
        this.player.triggerBreachSlowMo(3.2);
        this.squadmates.triggerBreachPush('3F');
        this.hud.showBanner('破门突入', '慢动作清房 · 目标“黑狼”', 2.4);
        this._radioComms('[··] 加兹', '双响。突入顶楼，锁定黑狼。', 'MOVE');
      },
      () => {
        this.audio.playDistantThunder();
      },
      this.player.position,
      this.gameRenderer.quality,
      this.gameRenderer.allowReflector
    );

    this.squadmates.update(
      dt,
      this.player,
      this.safehouse,
      this.enemyManager,
      this.nvgActive,
      (callsign, enemy) => {
        this.hud.pushKillfeed(callsign, enemy.spec.name, false, false);
      },
      (caller, text, pos) => {
        this._radioComms(`[·] ${caller}`, text, 'CONFIRM', pos);
      }
    );

    // 3F Encrypted Intel Decryption Sequence!
    let intelDecryptFrac = 0;
    if (this.intelDecryptTimer > 0) {
      this.intelDecryptTimer -= realDt;
      const tot = this._intelDecryptTotal || 2.4;
      intelDecryptFrac = 1 - Math.max(0, this.intelDecryptTimer) / tot;
      if (this.safehouse.intelTerminal?.screenMat) {
        const colHex = intelDecryptFrac > 0.72 ? 0x38ff8c : 0xffaa2b;
        this.safehouse.intelTerminal.screenMat.color.setHex(colHex);
        this.safehouse.intelTerminal.screenMat.emissive.setHex(colHex);
        if (this.safehouse.intelTerminal.ringMat) this.safehouse.intelTerminal.ringMat.color.setHex(colHex);
      }
      this.intelDecryptTick -= realDt;
      if (this.intelDecryptTick <= 0) {
        this.intelDecryptTick = 0.22;
        this.audio.playIntelDownloadTick(intelDecryptFrac);
      }
      if (this.intelDecryptTimer <= 0) {
        this.safehouse.intelSecured = true;
        this.audio.playKillstreak(5);
        this.hud.showBanner('情报截获', 'OPERATION CLEAN HOUSE ACCOMPLISHED', 2.2);
        this._radioComms('[·] 普莱斯', '单响。情报到手，撤离。', 'CONFIRM');
        setTimeout(() => this._finishMatch(true), 1200);
      }
    }

    // Auto-sync 1F breach push even if player blasts open the front door with R870 buckshot!
    if (!this.frontEntryBreached && (this.safehouse.frontDoor || this.safehouse.doors[0])?.state === 'OPEN') {
      this.frontEntryBreached = true;
      this.squadmates.triggerBreachPush('1F');
      this._radioComms('[··] 普莱斯', '双响。切角，清一层。', 'MOVE');
    }

    // 2F Workshop IED Disarm + 60s Countdown Tension!
    if (
      this.player.position.y > 2.2 &&
      this.player.position.y < 5.5 &&
      !this.safehouse.iedBomb?.disarmed &&
      !this.iedExploded &&
      this.iedCountdownTimer < 0
    ) {
      this.iedCountdownTimer = 60.0;
      this.hud.pushTacticalNote('⚠ 2F 工坊 IED 已激活：60秒内拆除!', true);
      this._radioComms('[···] 普莱斯', '三响。二楼 IED 起爆倒计时启动，快拆！', 'ALERT');
    }
    if (this.iedCountdownTimer > 0 && !this.safehouse.iedBomb?.disarmed && !this.iedExploded) {
      this.iedCountdownTimer -= realDt;
      this.hud.setIedCountdown(this.iedCountdownTimer);
      if (this.iedCountdownTimer <= 0) {
        this.iedExploded = true;
        this.iedCountdownTimer = 0;
        this.hud.setIedCountdown(null);
        const bombPos = this.safehouse.iedBomb.position.clone();
        this.weapons.triggerExplosion(bombPos, 7.5, 55, this.player, this.enemyManager, '2F 工坊 IED 引爆', false);
        this.gameRenderer.triggerShockwave(0.95);
        this.hud.pushTacticalNote('⚠ 2F IED 引爆!', true);
        this._radioComms('[···] 普莱斯', '炸弹爆了！继续向顶楼推进！', 'ALERT');
      }
    } else {
      this.hud.setIedCountdown(null);
    }

    let iedDisarmFrac = 0;
    if (this.iedDisarmTimer > 0) {
      this.iedDisarmTimer -= realDt;
      iedDisarmFrac = 1 - Math.max(0, this.iedDisarmTimer) / 1.8;
      if (this.iedDisarmTimer <= 0 && this.safehouse.disarmIed()) {
        this.iedCountdownTimer = -1;
        this.hud.setIedCountdown(null);
        this.audio.playWireSnip(this.safehouse.iedBomb.position);
        this.hud.pushTacticalNote('2F IED 炸弹已拆除', true);
        this._radioComms('[·] 加兹', '单响。炸弹解除。', 'CONFIRM');
      }
    }

    // 3F Hostage Standoff 5.0-Second Dilemma!
    const annexDoor = this.safehouse.doors.find((d) => d.label && d.label.includes('人质夹室'));
    if (
      annexDoor &&
      annexDoor.state !== 'CLOSED' &&
      !this.hostageRescued &&
      !this.hostageLost &&
      this.hostageStandoffTimer < 0
    ) {
      const captor = this.enemyManager.enemies.find((e) => e.alive && e.isHostageTaker);
      const hostage = this.enemyManager.civilians.find((c) => c.alive && c.isHostage);
      if (captor && hostage) {
        this.hostageStandoffTimer = 5.0;
        this.hud.pushTacticalNote('⚠ 人质对峙：5秒内击倒劫持者!', true);
        this._radioComms('[···] 劫持者', '退后！再动一步我就崩了军情五处的线人！', 'ALERT', captor.position);
      }
    }
    if (this.hostageStandoffTimer > 0 && !this.hostageRescued && !this.hostageLost) {
      this.hostageStandoffTimer -= realDt;
      const captor = this.enemyManager.enemies.find((e) => e.alive && e.isHostageTaker);
      const hostage = this.enemyManager.civilians.find((c) => c.alive && c.isHostage);
      if (!captor) {
        this.hostageStandoffTimer = -1;
      } else if (this.hostageStandoffTimer <= 0 && hostage) {
        this.hostageStandoffTimer = -1;
        this.hostageLost = true;
        hostage.takeDamage(999, new THREE.Vector3(0, 0, 1));
        this.audio.playEnemyShot(this.player.position.distanceTo(captor.position), false, captor.position);
        this.hud.pushTacticalNote('× 人质牺牲！', true);
        this._radioComms('[···] 普莱斯', '太迟了……线人没能撑住。', 'ALERT');
      }
    }

    const b1 = this.enemyManager.getFloorAliveCount(0);
    const f1 = this.enemyManager.getFloorAliveCount(1);
    const f2 = this.enemyManager.getFloorAliveCount(2);
    const f3 = this.enemyManager.getFloorAliveCount(3);
    this.hud.updateCqbObjectives(this.safehouse.powerCut, f1, f2, f3, this.safehouse.intelSecured, !!this.safehouse.iedBomb?.disarmed, b1, {
      clue1Found: this.clue1Found,
      hostageRescued: this.hostageRescued,
      hostageLost: this.hostageLost,
      iedExploded: this.iedExploded,
    });

    // Dynamic 1-line active objective whisper
    if (this.hostageStandoffTimer > 0) {
      this.hud.setActiveObjectiveWhisper(`人质对峙 ${this.hostageStandoffTimer.toFixed(1)}s — 击倒劫持者！`, true);
    } else if (this.player.position.y > 5.5) {
      this.hud.setActiveObjectiveWhisper(f3 > 0 ? `肃清 3F 与天台 (${f3})` : '前往战情桌破解加密终端');
    } else if (this.player.position.y > 2.2) {
      this.hud.setActiveObjectiveWhisper(f2 > 0 ? `清剿 2F (${f2})${!this.safehouse.iedBomb?.disarmed && !this.iedExploded ? ' · 拆除 IED' : ''}` : '东侧楼梯上 3F · C4 破门');
    } else if (this.player.position.y < -1.2) {
      this.hud.setActiveObjectiveWhisper(b1 > 0 ? `肃清地下酒窖 (${b1})` : '西侧楼梯潜入 1F 后厨');
    } else if (this.player.position.z > 4.1) {
      this.hud.setActiveObjectiveWhisper(this.safehouse.powerCut ? '突入 #27 正门或东侧地窖' : '外墙断电潜入，或直接突入');
    } else {
      this.hud.setActiveObjectiveWhisper(f1 > 0 ? `肃清 1F (${f1})${!this.clue1Found ? ' · 检视厨房手机' : ''}` : '西侧楼梯上 2F');
    }

    if (f1 === 0 && !this.cqbFloor1Cleared) {
      this.cqbFloor1Cleared = true;
      this.hud.showBanner('1F 净空', '西侧楼梯上 2F', 2.2);
      this._radioComms('[·] 普莱斯', '单响。一层净空，上西楼梯。', 'CONFIRM');
    }
    if (f2 === 0 && !this.cqbFloor2Cleared) {
      this.cqbFloor2Cleared = true;
      this.hud.showBanner('2F 净空', '东侧楼梯上 3F · C4 破门', 2.4);
      this._radioComms('[·] 加兹', '单响。二层净空，东楼梯上顶楼。', 'CONFIRM');
    }

    // Contextual Interactive Prompt (Breaker / Tripwire / IED / Doors / C4 Breach / Intel)
    this.currentInteract = this.safehouse.getNearestInteractable(this.player.position, this.player.getEyePosition());
    if (this.currentInteract && this.intelDecryptTimer <= 0 && this.iedDisarmTimer <= 0) {
      if (this.currentInteract.type === 'BREAKER') {
        this.hud.setInteractPrompt('[E] 切断总电源（Going Dark）');
      } else if (this.currentInteract.type === 'CLUE_1F') {
        this.hud.setInteractPrompt('[E] 检视破损手机与加密便条');
      } else if (this.currentInteract.type === 'DISARM_TRIPWIRE') {
        this.hud.setInteractPrompt(`[E] 剪断门框绊雷引线  ·  [F] 强行踹门（危险！）`);
      } else if (this.currentInteract.type === 'IED_BOMB') {
        this.hud.setInteractPrompt('[E] 拆除 2F 工坊 IED 炸弹');
      } else if (this.currentInteract.type === 'DOOR') {
        const dObj = this.currentInteract.obj;
        const tripWarn = (this.clue1Found && dObj.hasTripwire && !dObj.tripwireDisarmed)
          ? '⚠ 情报预警：门后有绊雷，先 [E] 轻推再剪线！ · '
          : '';
        if (dObj.state === 'PEEKED') {
          this.hud.setInteractPrompt(`${tripWarn}[E] 推开${dObj.label}  ·  [F] 踹门  ·  [G] 门缝滚闪  ·  [Z] 队友破门`);
        } else {
          this.hud.setInteractPrompt(`${tripWarn}[E] 轻推门缝（${dObj.label}）  ·  [F] 踹门  ·  [Z] 令队友踹门`);
        }
      } else if (this.currentInteract.type === 'BREACH_C4') {
        this.hud.setInteractPrompt('[E] 安放 C4 破门炸药（触发慢动作突入）');
      } else if (this.currentInteract.type === 'INTEL') {
        this.hud.setInteractPrompt(f3 > 0 ? '先肃清 3F 与天台残余武装后再破解情报！' : '[E] 破解 3F 加密情报终端');
      }
    } else {
      this.hud.setInteractPrompt(null);
    }

    // Visor Raindrops, Indoor/Outdoor Acoustics, Dynamic Obsidian Fog & World-Synced Weapon Lighting!
    const isOutdoors = this.player.position.z > 4.05 || (this.player.position.y > 5.8 && this.player.position.z < -12.8);
    this.audio.setIndoorState(!isOutdoors);
    this.gameRenderer.setIndoorAtmosphere(!isOutdoors, realDt);
    this.audio.updateCombatAcoustics(realDt, this.player.health, this.hud.flashbangAlpha);
    this.visorRain.update(realDt, this.nvgActive, this.viewmodel.muzzleFlashTimer > 0, isOutdoors);
    this.gameRenderer.updateWeaponLighting({
      lightLevel: this.safehouse.getLightLevelAt(this.player.position),
      isOutdoors,
      nvgActive: this.nvgActive,
      flashlightOn: this.weapons.flashlightOn,
      muzzleIntensity: this.weapons.muzzleBounceLight.intensity,
      dt: realDt,
    });

    this.hud.update(realDt, {
      remainingEnemies: this.enemyManager.aliveCount,
      player: this.player,
      weapon: curWpn,
      weaponState: this.weapons.currentState,
      weaponIndex: this.weapons.currentIndex,
      grenades: this.weapons.grenades,
      flashlightOn: this.weapons.flashlightOn,
      nvgActive: this.nvgActive,
      isReloading: this.weapons.isReloading,
      reloadFrac: weaponHudInfo.reloadFrac,
      intelDecryptFrac: Math.max(intelDecryptFrac, iedDisarmFrac),
      isADS: this.weapons.isADS && !this.weapons.isReloading && !this.viewmodel.isBusyAction,
      crosshairSpread: weaponHudInfo.crosshairSpread,
    });

    this.gameRenderer.render(true, realDt, timeSec, inSlowMo, this.nvgActive, this.viewmodel.adsProgress);
  }
}
