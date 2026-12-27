import * as THREE from 'three';

// Restrained 7.5-second Real-Time In-Engine Cold Open (ZERO studio cards, ZERO giant title slam!)
// 0.0–2.4s: Intimate slow push past wet #27 brass plaque & warm window glow (zero text).
// 2.4–5.4s: Slow dolly past Price & Gaz with ONE grounded human motivation line (works muted or with audio!).
// 5.4–7.5s: Minimalist cold-white location stamp settling seamlessly into exact Lobby camera framing.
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
    this.elStudio.classList.add('hidden'); // Cold open: no studio logo card!
    this.elTitleSlam.classList.add('hidden');
    this.elIntel.innerHTML = '';
    this.elSubtitle.textContent = '';
    this.elSkipHint.textContent = '按 [SPACE] 或点击跳过开场';
    this.elFade.style.opacity = '1';

    // Safe audio call: works silently if browser autoplay blocks AudioContext before user gesture
    if (this.audio?.ctx?.state === 'running' && this.audio.playCinemaBwaam) {
      this.audio.playCinemaBwaam(1.8, 46);
    }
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
    this.elSubtitle.textContent = '';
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

    if (t < 0.85) this.elFade.style.opacity = `${Math.max(0, 1 - t / 0.82)}`;
    else this.elFade.style.opacity = '0';

    // === BEAT 1 (0.0s -> 2.4s): Intimate wet plaque #27 & warm interior window push-in (pure silence/rain) ===
    if (t < 2.4) {
      const u = t / 2.4;
      const ease = u * u * (3 - 2 * u);
      this.camera.position.set(
        THREE.MathUtils.lerp(-1.95, 0.35, ease),
        THREE.MathUtils.lerp(1.72, 1.62, ease),
        THREE.MathUtils.lerp(7.9, 6.45, ease)
      );
      this._lookTarget.set(
        THREE.MathUtils.lerp(0.65, 0.95, ease),
        THREE.MathUtils.lerp(1.88, 1.82, ease),
        4.15
      );
      this.camera.lookAt(this._lookTarget);
    }
    // === BEAT 2 (2.4s -> 5.4s): Slow dolly past Price & Gaz — single human motivation line ===
    else if (t < 5.4) {
      this._once('cold_line', () => {
        if (this.squadmates) {
          this.squadmates.triggerSignal(0, 'LOW_PALM', 1.5);
          this.squadmates.triggerSignal(1, 'HOLD_FIST', 1.5);
        }
        if (this.audio?.ctx?.state === 'running' && this.audio.playMicCipher) {
          this.audio.playMicCipher('CONFIRM');
        }
        this.elSubtitle.textContent = '普莱斯：“屋里有房东莎拉和她妹妹，还有失联的军情五处线人米勒。先确认目标，再扣扳机。”';
      });
      const u = (t - 2.4) / 3.0;
      const ease = u * u * (3 - 2 * u);
      this.camera.position.set(
        THREE.MathUtils.lerp(0.35, 2.75, ease),
        THREE.MathUtils.lerp(1.62, 1.56, ease),
        THREE.MathUtils.lerp(6.45, 8.15, ease)
      );
      this._lookTarget.set(
        THREE.MathUtils.lerp(0.95, -0.55, ease),
        THREE.MathUtils.lerp(1.82, 1.68, ease),
        THREE.MathUtils.lerp(4.15, 4.10, ease)
      );
      this.camera.lookAt(this._lookTarget);
    }
    // === BEAT 3 (5.4s -> 7.5s): Quiet cold-white location stamp settling directly into Lobby camera ===
    else if (t < 7.5) {
      this._once('cold_stamp', () => {
        this.elSubtitle.textContent = '';
        this.elTitleSlam.classList.remove('hidden');
      });
      const u = (t - 5.4) / 2.1;
      const ease = 1 - Math.pow(1 - u, 2.4);
      this.camera.position.set(
        THREE.MathUtils.lerp(2.75, 2.3, ease),
        THREE.MathUtils.lerp(1.56, 1.58, ease),
        THREE.MathUtils.lerp(8.15, 8.6, ease)
      );
      this._lookTarget.set(
        THREE.MathUtils.lerp(-0.55, -1.45, ease),
        THREE.MathUtils.lerp(1.68, 1.85, ease),
        THREE.MathUtils.lerp(4.10, 3.85, ease)
      );
      this.camera.lookAt(this._lookTarget);
    } else {
      this._finish();
      return false;
    }

    return true;
  }
}
