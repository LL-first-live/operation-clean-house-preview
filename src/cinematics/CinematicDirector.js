import * as THREE from 'three';

const INTEL_LINES = [
  '03:42 HRS // CAMDEN, LONDON',
  'TARGET // 27 CAMDEN TERRACE — 3 FLOORS',
  'COMMS // SILENT MIC-CLICK CIPHER ONLY',
];

// 100% Real-Time In-Engine 3D One-Take Opening CG (ZERO fake static JPGs, ZERO robotic TTS!):
// Shot 1 (0.0s -> 2.5s): Low puddle-skimming push-in mirroring sodium light & live 2F window silhouettes.
// Shot 2 (2.5s -> 4.9s): Lateral arc past exterior breaker box toward Door 27 as Price gives live 3D hand signals.
// Shot 3 (4.9s -> 6.8s): Smooth pullback straight into the EXACT Live 3D Briefing Lobby vantage!
export class CinematicDirector {
  constructor(scene, camera, audio, renderer, lobbyScene, cinemaAtmo, squadmates = null) {
    this.scene = scene;
    this.camera = camera;
    this.audio = audio;
    this.gameRenderer = renderer;
    this.lobbyScene = lobbyScene;
    this.cinemaAtmo = cinemaAtmo;
    this.squadmates = squadmates;

    this.active = false;
    this.time = 0;
    this.firedTriggers = new Set();
    this.onFinish = null;

    this.elOverlay = document.getElementById('cinema-overlay');
    this.elStillGhost = document.getElementById('cg-still-ghost');
    this.elStillLobby = document.getElementById('cg-still-lobby');
    this.elStudio = document.getElementById('cg-studio');
    this.elIntel = document.getElementById('cg-intel');
    this.elSubtitle = document.getElementById('cg-subtitle');
    this.elTitleSlam = document.getElementById('cg-title-slam');
    this.elSkipHint = document.getElementById('cg-skip-hint');
    this.elFade = document.getElementById('cg-fade-black');
    this._lookTarget = new THREE.Vector3();
  }

  startIntroCG(onFinish) {
    this.active = true;
    this.time = 0;
    this.firedTriggers.clear();
    this.onFinish = onFinish;

    this.lobbyScene.setGunsmithVisible(false);

    this.elOverlay.classList.remove('hidden');
    this.elOverlay.classList.add('letterbox-on');
    if (this.elStillGhost) this.elStillGhost.classList.remove('active');
    if (this.elStillLobby) this.elStillLobby.classList.remove('active');
    this.elStudio.classList.remove('hidden');
    this.elTitleSlam.classList.add('hidden');
    this.elIntel.innerHTML = '';
    this.elIntel.dataset.len = '0';
    this.elSubtitle.textContent = '';
    this.elSkipHint.textContent = '按 [SPACE] 或点击跳过实机镜头';
    this.elFade.style.opacity = '1';

    this.audio.playCinemaBwaam(2.2, 48);
  }

  skip() {
    if (!this.active) return;
    this._finish();
  }

  _finish() {
    const done = this.onFinish;
    this.active = false;
    this.onFinish = null;
    if (this.elStillGhost) this.elStillGhost.classList.remove('active');
    if (this.elStillLobby) this.elStillLobby.classList.remove('active');
    this.elOverlay.classList.remove('letterbox-on');
    this.elOverlay.classList.add('hidden');
    this.elStudio.classList.add('hidden');
    this.elTitleSlam.classList.add('hidden');
    this.elFade.style.opacity = '0';
    if (done) done();
  }

  _once(key, fn) {
    if (!this.firedTriggers.has(key)) {
      this.firedTriggers.add(key);
      fn();
    }
  }

  update(dt) {
    if (!this.active) return false;
    this.time += dt;
    const t = this.time;

    if (t < 0.75) this.elFade.style.opacity = `${Math.max(0, 1 - t / 0.72)}`;
    else this.elFade.style.opacity = '0';

    this.elStudio.classList.toggle('hidden', t > 1.5);

    // Terse cold SAS green intel typewriter
    if (t >= 0.45 && t <= 4.7) {
      const charCount = Math.floor((t - 0.45) * 34);
      let rem = charCount;
      let html = '';
      for (const line of INTEL_LINES) {
        if (rem <= 0) break;
        const slice = line.slice(0, rem);
        html += `<div class="intel-line">${slice}</div>`;
        rem -= line.length;
      }
      if (this.elIntel.dataset.len !== String(charCount)) {
        this.elIntel.dataset.len = String(charCount);
        this.elIntel.innerHTML = html;
        if (charCount % 5 === 0 && rem > -10) this.audio.playTypeTick();
      }
    }

    // === SHOT 1 (0.0s -> 2.4s): Low puddle-skimming telephoto push-in past parked SAS van ===
    if (t < 2.4) {
      const u = t / 2.4;
      const ease = u * u * (3 - 2 * u);
      this.camera.position.set(
        THREE.MathUtils.lerp(-4.8, -1.6, ease),
        THREE.MathUtils.lerp(0.68, 1.38, ease),
        THREE.MathUtils.lerp(13.8, 9.8, ease)
      );
      this._lookTarget.set(THREE.MathUtils.lerp(-0.4, 0.0, ease), THREE.MathUtils.lerp(2.4, 2.25, ease), 4.0);
      this.camera.lookAt(this._lookTarget);
    }
    // === SHOT 2 (2.4s -> 4.9s): Lateral arc past Georgian #27 Portico & squad hand signals ===
    else if (t < 4.9) {
      this._once('shot2_signal', () => {
        if (this.squadmates) {
          this.squadmates.triggerSignal(0, 'HOLD_FIST', 1.15);
          this.squadmates.triggerSignal(1, 'LOW_PALM', 1.15);
        }
        if (this.audio.playMicCipher) this.audio.playMicCipher('CONFIRM');
        this.elSubtitle.textContent = '[·] 普莱斯：静默推进。左墙断电，或走东侧地窖铁门。';
      });
      if (t > 3.65) {
        this._once('shot2_point', () => {
          if (this.squadmates) this.squadmates.triggerSignal(0, 'POINT_FORWARD', 1.25);
        });
      }
      const u = (t - 2.4) / 2.5;
      const ease = u * u * (3 - 2 * u);
      this.camera.position.set(
        THREE.MathUtils.lerp(-1.6, 3.2, ease),
        THREE.MathUtils.lerp(1.38, 1.62, ease),
        THREE.MathUtils.lerp(9.8, 7.6, ease)
      );
      this._lookTarget.set(
        THREE.MathUtils.lerp(0.0, -0.25, ease),
        THREE.MathUtils.lerp(2.25, 1.55, ease),
        THREE.MathUtils.lerp(4.0, 4.3, ease)
      );
      this.camera.lookAt(this._lookTarget);
    }
    // === SHOT 3 (4.9s -> 6.8s): Settle cleanly into 52° telephoto Live 3D Lobby hero frame! ===
    else if (t < 6.8) {
      this._once('shot3_slam', () => {
        this.elSubtitle.textContent = '';
        this.elIntel.innerHTML = '';
        this.elTitleSlam.classList.remove('hidden');
        this.audio.playCinemaBwaam(1.9, 44);
      });
      const u = (t - 4.9) / 1.9;
      const ease = 1 - Math.pow(1 - u, 2.2);
      this.camera.position.set(
        THREE.MathUtils.lerp(3.2, 2.3, ease),
        THREE.MathUtils.lerp(1.62, 1.58, ease),
        THREE.MathUtils.lerp(7.6, 8.6, ease)
      );
      this._lookTarget.set(
        THREE.MathUtils.lerp(-0.25, -1.45, ease),
        THREE.MathUtils.lerp(1.55, 1.85, ease),
        THREE.MathUtils.lerp(4.3, 3.85, ease)
      );
      this.camera.lookAt(this._lookTarget);
    } else {
      this._finish();
      return false;
    }

    return true;
  }
}
