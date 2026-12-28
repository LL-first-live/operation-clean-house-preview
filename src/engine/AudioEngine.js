import * as THREE from 'three';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.lowpass = null;
    this.driveCurve = null;
    this.reverbSend = null;
    this.outdoorRevGain = null;
    this.indoorRevGain = null;
    this.rainCutoff = null;
    this.rainBrightGain = null;
    this.indoorPatterGain = null;
    this.windGain = null;
    this.noiseBuffer = null;
    this.volume = 0.78;
    this.timeScale = 1.0;
    this.ambientStarted = false;
    this.warzoneAmbTimer = 0;
    this.voiceEnabled = true;
    this.lastCommsTime = 0;
    this.isIndoors = false;
    this._indoorInitialized = false;
    this._occlusionEvaluator = null;
    this._listenerPos = new THREE.Vector3();
    this._listenerFwd = new THREE.Vector3(0, 0, -1);
    this._listenerUp = new THREE.Vector3(0, 1, 0);
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.volume;

    this.lowpass = this.ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = 20000;
    this.lowpass.Q.value = 0.7;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -11;
    this.compressor.knee.value = 10;
    this.compressor.ratio.value = 7;
    this.compressor.attack.value = 0.0015;
    this.compressor.release.value = 0.12;

    this.lowpass.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Warm analog soft-clipping WaveShaper curve for punchy physical gunshots & bass transients!
    this.driveCurve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 255 - 1;
      this.driveCurve[i] = Math.tanh(x * 2.4) / Math.tanh(2.4);
    }

    // 2.5s white noise buffer
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 2.5);
    this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    // 1. Outdoor Rainy Camden Alley Convolution Reverb (1.18s wider open wet tail)
    this.outdoorConvolver = this.ctx.createConvolver();
    const outLen = Math.floor(sampleRate * 1.18);
    const outBuf = this.ctx.createBuffer(2, outLen, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const chData = outBuf.getChannelData(ch);
      for (let i = 0; i < outLen; i++) {
        const decay = Math.pow(1 - i / outLen, 2.75);
        chData[i] = (Math.random() - 0.5) * 2 * decay * 0.40;
      }
    }
    this.outdoorConvolver.buffer = outBuf;

    // 2. Tight Georgian Indoor Room Convolution Reverb (0.46s crisp early reflections + hardwood room slap!)
    this.indoorConvolver = this.ctx.createConvolver();
    const inLen = Math.floor(sampleRate * 0.46);
    const inBuf = this.ctx.createBuffer(2, inLen, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const chData = inBuf.getChannelData(ch);
      for (let i = 0; i < inLen; i++) {
        const tFrac = i / inLen;
        const earlyBoost = i < sampleRate * 0.045 ? 1.55 : 0.85;
        const decay = Math.pow(1 - tFrac, 3.3);
        chData[i] = (Math.random() - 0.5) * 2 * decay * 0.46 * earlyBoost;
      }
    }
    this.indoorConvolver.buffer = inBuf;

    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 1.0;

    const outFilter = this.ctx.createBiquadFilter();
    outFilter.type = 'bandpass';
    outFilter.frequency.value = 780;
    outFilter.Q.value = 0.55;
    this.outdoorRevGain = this.ctx.createGain();
    this.outdoorRevGain.gain.value = 0.32;
    this.reverbSend.connect(this.outdoorConvolver);
    this.outdoorConvolver.connect(outFilter);
    outFilter.connect(this.outdoorRevGain);
    this.outdoorRevGain.connect(this.lowpass);

    const inFilter = this.ctx.createBiquadFilter();
    inFilter.type = 'lowpass';
    inFilter.frequency.value = 2650;
    inFilter.Q.value = 0.7;
    this.indoorRevGain = this.ctx.createGain();
    this.indoorRevGain.gain.value = 0.02;
    this.reverbSend.connect(this.indoorConvolver);
    this.indoorConvolver.connect(inFilter);
    inFilter.connect(this.indoorRevGain);
    this.indoorRevGain.connect(this.lowpass);

    this._startAmbient();
    this._indoorInitialized = false;
    this.setIndoorState(this.isIndoors);
  }

  updateListener(camera) {
    if (!this.ctx || !camera) return;
    camera.getWorldPosition(this._listenerPos);
    camera.getWorldDirection(this._listenerFwd);
    this._listenerUp.set(0, 1, 0).applyQuaternion(camera.quaternion);

    const l = this.ctx.listener;
    const now = this.ctx.currentTime;
    try {
      if (l.positionX) {
        l.positionX.setValueAtTime(this._listenerPos.x, now);
        l.positionY.setValueAtTime(this._listenerPos.y, now);
        l.positionZ.setValueAtTime(this._listenerPos.z, now);
        l.forwardX.setValueAtTime(this._listenerFwd.x, now);
        l.forwardY.setValueAtTime(this._listenerFwd.y, now);
        l.forwardZ.setValueAtTime(this._listenerFwd.z, now);
        l.upX.setValueAtTime(this._listenerUp.x, now);
        l.upY.setValueAtTime(this._listenerUp.y, now);
        l.upZ.setValueAtTime(this._listenerUp.z, now);
      } else if (l.setPosition) {
        l.setPosition(this._listenerPos.x, this._listenerPos.y, this._listenerPos.z);
        l.setOrientation(
          this._listenerFwd.x, this._listenerFwd.y, this._listenerFwd.z,
          this._listenerUp.x, this._listenerUp.y, this._listenerUp.z
        );
      }
    } catch { /* ignore unsupported listener params */ }
  }

  // Smoothly crossfade bright open Camden alley rain & alley reverb into muffled indoor rain patter + tight room reverb!
  setIndoorState(indoors) {
    const next = !!indoors;
    if (this._indoorInitialized && this.isIndoors === next) return;
    this.isIndoors = next;
    if (!this.ctx || !this.rainCutoff) return;
    this._indoorInitialized = true;

    const now = this.ctx.currentTime;
    const tc = 0.16;
    if (next) {
      this.rainCutoff.frequency.setTargetAtTime(520, now, tc);
      this.rainBrightGain.gain.setTargetAtTime(0.018, now, tc);
      this.indoorPatterGain.gain.setTargetAtTime(0.030, now, tc);
      this.windGain.gain.setTargetAtTime(0.014, now, tc);
      this.outdoorRevGain.gain.setTargetAtTime(0.03, now, tc);
      this.indoorRevGain.gain.setTargetAtTime(0.44, now, tc);
    } else {
      this.rainCutoff.frequency.setTargetAtTime(14500, now, tc);
      this.rainBrightGain.gain.setTargetAtTime(0.056, now, tc);
      this.indoorPatterGain.gain.setTargetAtTime(0.004, now, tc);
      this.windGain.gain.setTargetAtTime(0.040, now, tc);
      this.outdoorRevGain.gain.setTargetAtTime(0.34, now, tc);
      this.indoorRevGain.gain.setTargetAtTime(0.02, now, tc);
    }
  }

  setOcclusionEvaluator(fn) {
    this._occlusionEvaluator = fn;
  }

  _createPanner(worldPos, withReverb = true, refDistance = 2.4, maxDistance = 30, rolloffFactor = 1.35) {
    if (!this.ctx || !worldPos) return null;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDistance;
    panner.maxDistance = maxDistance;
    panner.rolloffFactor = rolloffFactor;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;
    const now = this.ctx.currentTime;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(worldPos.x, now);
      panner.positionY.setValueAtTime(worldPos.y, now);
      panner.positionZ.setValueAtTime(worldPos.z, now);
    } else if (panner.setPosition) {
      panner.setPosition(worldPos.x, worldPos.y, worldPos.z);
    }

    // Physical Acoustic Ray Occlusion 2.0: walls, closed doors & floors dynamically muffle audio
    // until player cracks the door open with [E]!
    let occLayers = this._occlusionEvaluator ? this._occlusionEvaluator(this._listenerPos, worldPos) : 0;
    if (Math.abs(worldPos.y - this._listenerPos.y) > 2.15) {
      occLayers += 1;
    }

    if (occLayers > 0) {
      const occ = this.ctx.createBiquadFilter();
      occ.type = 'lowpass';
      occ.frequency.value = occLayers >= 2 ? 620 : 1220;
      occ.Q.value = 0.72;
      const occGain = this.ctx.createGain();
      occGain.gain.value = occLayers >= 2 ? 0.48 : 0.72;
      panner.connect(occ);
      occ.connect(occGain);
      occGain.connect(this.lowpass);
      if (withReverb && this.reverbSend) occGain.connect(this.reverbSend);
    } else {
      panner.connect(this.lowpass);
      if (withReverb && this.reverbSend) panner.connect(this.reverbSend);
    }
    return panner;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setTimeScale(scale) {
    this.timeScale = scale;
    if (!this.ctx || !this.lowpass) return;
    const targetFreq = scale < 0.8 ? 1750 : 20000;
    this.lowpass.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.07);
  }

  // Dynamic Low-HP & Flashbang Concussion Lowpass Dip for visceral realism!
  updateCombatAcoustics(dt, health = 100, flashAlpha = 0) {
    if (!this.ctx || !this.lowpass || this.timeScale < 0.8) return;
    const hpDip = health < 32 ? (32 - health) / 32 : 0;
    const concDip = Math.min(1, flashAlpha * 1.4);
    const maxDip = Math.max(hpDip * 0.72, concDip);
    const targetFreq = 20000 - maxDip * 17600;
    this.lowpass.frequency.setTargetAtTime(Math.max(1650, targetFreq), this.ctx.currentTime, 0.11);
  }

  _startAmbient() {
    if (this.ambientStarted || !this.ctx) return;
    this.ambientStarted = true;

    // Layer 1: Low London storm wind & distant urban hum
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const wFilter = this.ctx.createBiquadFilter();
    wFilter.type = 'bandpass';
    wFilter.frequency.value = 165;
    wFilter.Q.value = 1.3;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.040;
    wind.connect(wFilter);
    wFilter.connect(this.windGain);
    this.windGain.connect(this.lowpass);
    wind.start();

    // Layer 2: Bright open Camden alley rainstorm (sweeps cleanly through rainCutoff lowpass when stepping indoors!)
    const rain = this.ctx.createBufferSource();
    rain.buffer = this.noiseBuffer;
    rain.loop = true;
    const rFilter = this.ctx.createBiquadFilter();
    rFilter.type = 'bandpass';
    rFilter.frequency.value = 3100;
    rFilter.Q.value = 0.42;
    this.rainCutoff = this.ctx.createBiquadFilter();
    this.rainCutoff.type = 'lowpass';
    this.rainCutoff.frequency.value = 14500;
    this.rainCutoff.Q.value = 0.65;
    this.rainBrightGain = this.ctx.createGain();
    this.rainBrightGain.gain.value = 0.056;
    rain.connect(rFilter);
    rFilter.connect(this.rainCutoff);
    this.rainCutoff.connect(this.rainBrightGain);
    this.rainBrightGain.connect(this.lowpass);
    rain.start();

    // Layer 3: Muffled rooftop & windowpane rain patter (comes up smoothly inside the Georgian townhouse!)
    const patter = this.ctx.createBufferSource();
    patter.buffer = this.noiseBuffer;
    patter.loop = true;
    const pFilter = this.ctx.createBiquadFilter();
    pFilter.type = 'lowpass';
    pFilter.frequency.value = 390;
    pFilter.Q.value = 0.85;
    this.indoorPatterGain = this.ctx.createGain();
    this.indoorPatterGain.gain.value = 0.004;
    patter.connect(pFilter);
    pFilter.connect(this.indoorPatterGain);
    this.indoorPatterGain.connect(this.lowpass);
    patter.start();
  }

  // Atmospheric London Midnight Rainstorm Soundscape: distant rolling thunder & faint muffled city sirens!
  updateAmbience(dt) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.warzoneAmbTimer -= dt;
    if (this.warzoneAmbTimer <= 0) {
      this.warzoneAmbTimer = 8.5 + Math.random() * 9.5;
      const now = this.ctx.currentTime;
      if (Math.random() < 0.65) {
        // Distant low midnight thunder rolling over London rooftops
        this._subThump(now, 58, 18, 1.1, 0.22);
        this._noiseBurst(now + 0.08, 160, 0.45, 1.4, 0.14, 'lowpass', true);
      } else {
        // Very faint distant muffled London police siren far across Camden
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(640, now);
        osc.frequency.setValueAtTime(510, now + 0.45);
        osc.frequency.setValueAtTime(640, now + 0.90);
        osc.frequency.setValueAtTime(510, now + 1.35);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.016, now + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 1.85);
        osc.connect(g);
        this._route(g, true);
        osc.start(now);
        osc.stop(now + 1.9);
      }
    }
  }

  // Authentic SAS Silent Mic-Click Cipher (ZERO robotic browser TTS!)
  // 'CONFIRM' = 1-click · | 'MOVE' = 2-click ·· | 'ALERT' = 3-click ··· | 'CIVILIAN' = panicked breath | 'INSURGENT' = AK sling/bolt clack
  playMicCipher(kind = 'CONFIRM', worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, kind === 'CIVILIAN' || kind === 'INSURGENT', 2.4, 22, 1.25);

    if (kind === 'CIVILIAN') {
      // Subtle 3D localized startled breath intake + quick shoe scuff on floorboards
      this._noiseBurst(now, 1080, 1.6, 0.22, 0.14, 'bandpass', true, dest);
      this._subThump(now + 0.05, 110, 46, 0.06, 0.12, dest);
      return;
    }
    if (kind === 'INSURGENT') {
      // Subtle 3D localized frantic AK sling/safety clack + boot pivot
      this._metalClick(now, 2350, 0.026, 0.22, dest);
      this._subThump(now + 0.04, 104, 42, 0.07, 0.16, dest);
      return;
    }

    if (kind === 'ALERT') {
      // Urgent 3-click SAS throat-mic cipher (···)
      [0, 0.075, 0.15].forEach((offset, idx) => {
        this._metalClick(now + offset, 1950 + idx * 90, 0.022, 0.24, dest);
      });
      this._noiseBurst(now + 0.02, 1800, 2.4, 0.19, 0.06, 'bandpass', false, dest);
    } else if (kind === 'MOVE') {
      // Crisp 2-click SAS push-to-talk double tap (··)
      this._metalClick(now, 1720, 0.020, 0.22, dest);
      this._metalClick(now + 0.11, 1880, 0.022, 0.23, dest);
      this._noiseBurst(now + 0.015, 2200, 2.6, 0.12, 0.045, 'bandpass', false, dest);
    } else {
      // Clean 1-click SAS confirmation tap (·)
      this._metalClick(now, 1680, 0.020, 0.19, dest);
      this._noiseBurst(now + 0.012, 2000, 2.8, 0.032, 0.04, 'bandpass', false, dest);
    }
  }

  // Silent-comms tactical cipher dispatcher (zero speechSynthesis robotic voices!)
  speakComms(text, priority = false, worldPos = null, voiceProfile = 'PRICE') {
    if (!this.voiceEnabled || !text) return;
    const nowMs = performance.now();
    if (!priority && nowMs - this.lastCommsTime < 1100) return;
    this.lastCommsTime = nowMs;

    if (voiceProfile === 'CIVILIAN') {
      this.playMicCipher('CIVILIAN', worldPos);
    } else if (voiceProfile === 'INSURGENT') {
      this.playMicCipher('INSURGENT', worldPos);
    } else if (voiceProfile === 'ALERT' || priority) {
      this.playMicCipher('ALERT', worldPos);
    } else if (voiceProfile === 'MOVE') {
      this.playMicCipher('MOVE', worldPos);
    } else {
      this.playMicCipher('CONFIRM', worldPos);
    }
  }

  // Iconic Modern Warfare GPNVG-18 Night Vision Flip-Down & High-Pitched Capacitor Whine!
  playNvgToggle(entering = true) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Helmet mount mechanical flip clack
    this._metalClick(now, 1800, 0.045, 0.34);
    this._subThump(now + 0.03, 180, 65, 0.07, 0.25);
    // Signature MW ascending high-voltage NVG tube whine!
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    if (entering) {
      osc.frequency.setValueAtTime(640, now + 0.04);
      osc.frequency.exponentialRampToValueAtTime(3650, now + 0.58);
      g.gain.setValueAtTime(0.001, now + 0.04);
      g.gain.linearRampToValueAtTime(0.15, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    } else {
      osc.frequency.setValueAtTime(2800, now + 0.02);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.32);
      g.gain.setValueAtTime(0.11, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    }
    osc.connect(g);
    this._route(g, false);
    osc.start(now + 0.02);
    osc.stop(now + 0.75);
  }

  // Adrenaline-spiking Supersonic Bullet Near-Miss Whiz + Crack!
  playBulletWhiz() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Sharp supersonic shockwave snap
    this._noiseBurst(now, 4400, 1.4, 0.038, 0.42, 'highpass', false);
    // Doppler pitch-drop zip past ear
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1650 + Math.random() * 450, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    this._route(g, false);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  // Surface-specific delayed metallic brass shell casing clink ('stone' | 'wood' | 'rug')!
  playShellClink(delay = 0.36, surface = 'wood') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay + Math.random() * 0.08;
    if (surface === 'rug') {
      // Heavily damped muted brass thud on Persian rug
      this._subThump(t, 380 + Math.random() * 80, 140, 0.025, 0.035);
      this._noiseBurst(t, 920 + Math.random() * 180, 1.8, 0.022, 0.028, 'bandpass', false);
    } else if (surface === 'stone') {
      // Crisp high-Q metallic double-ping on wet Camden alley stone
      const f = 5400 + Math.random() * 1400;
      this._metalClick(t, f, 0.022, 0.082);
      this._metalClick(t + 0.068, f * 1.14, 0.018, 0.052);
    } else {
      // Hollow resonant wooden oak floorboard bounce + shimmer
      const f = 4300 + Math.random() * 1200;
      this._subThump(t, 1380 + Math.random() * 240, 420, 0.028, 0.048);
      this._metalClick(t, f, 0.020, 0.062);
      this._metalClick(t + 0.082, f * 1.09, 0.016, 0.038);
    }
  }

  playLockSnap(worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 2.2, 22, 1.35);
    this._metalClick(now, 3200, 0.032, 0.44, dest);
    this._metalClick(now + 0.022, 1850, 0.045, 0.36, dest);
    this._noiseBurst(now, 2600, 1.4, 0.09, 0.38, 'highpass', true, dest);
    this._subThump(now + 0.015, 165, 52, 0.08, 0.34, dest);
  }

  playDistantThunder() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const atten = this.isIndoors ? 0.48 : 0.92;
    this._subThump(now, 74, 18, 1.65, 0.56 * atten);
    this._noiseBurst(now + 0.04, this.isIndoors ? 140 : 280, 0.55, 2.1, 0.42 * atten, 'lowpass', true);
    this._noiseBurst(now + 0.42, this.isIndoors ? 110 : 190, 0.48, 1.7, 0.28 * atten, 'lowpass', true);
  }

  // Deep Low-Health Pounding Heartbeat Thump!
  playHeartbeat() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._subThump(now, 68, 28, 0.14, 0.48);
    this._subThump(now + 0.18, 62, 26, 0.12, 0.34);
  }

  // Sniper Hold-Breath Steady Inhale!
  playBreathHold() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._noiseBurst(now, 920, 1.8, 0.36, 0.11, 'bandpass', false);
  }

  playFlashlightClick() {
    if (!this.ctx) return;
    this._metalClick(this.ctx.currentTime, 4100, 0.022, 0.22);
  }

  playEnemyFlashlightClick(worldPos = null) {
    if (!this.ctx) return;
    const dest = this._createPanner(worldPos, true, 1.8, 18, 1.4);
    const now = this.ctx.currentTime;
    this._metalClick(now, 3700, 0.025, 0.30, dest);
    this._noiseBurst(now + 0.01, 1800, 2.2, 0.03, 0.14, 'bandpass', false, dest);
  }

  // Subtle tense Georgian wooden door latch click & slow hinge creak for quiet [E] door peeks!
  playDoorCreak(worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 1.8, 18, 1.4);
    // Brass latch release click
    this._metalClick(now, 2450, 0.024, 0.22, dest);
    // Slow woody hinge creak
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now + 0.04);
    osc.frequency.linearRampToValueAtTime(215, now + 0.24);
    osc.frequency.linearRampToValueAtTime(132, now + 0.42);
    filt.type = 'bandpass';
    filt.frequency.value = 720;
    filt.Q.value = 4.2;
    g.gain.setValueAtTime(0.001, now + 0.04);
    g.gain.linearRampToValueAtTime(0.14, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(filt);
    filt.connect(g);
    this._route(g, true, dest);
    osc.start(now + 0.04);
    osc.stop(now + 0.46);
  }

  playGlassShatter(worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 2.4, 28, 1.3);
    this._noiseBurst(now, 5800, 1.4, 0.16, 0.52, 'highpass', true, dest);
    for (let i = 0; i < 5; i++) {
      this._metalClick(now + 0.02 + i * 0.035, 3600 + Math.random() * 3400, 0.028, 0.20, dest);
    }
  }

  playWoodSplinter(heavy = false, worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 2.6, 28, 1.3);
    this._subThump(now, heavy ? 140 : 190, 42, heavy ? 0.18 : 0.09, heavy ? 0.80 : 0.42, dest);
    this._noiseBurst(now, 1050, 0.9, heavy ? 0.22 : 0.11, heavy ? 0.68 : 0.38, 'bandpass', true, dest);
    this._metalClick(now + 0.02, 1400, 0.04, 0.26, dest);
  }

  playFlashbangDetonate(dist = 8, worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 3.8, 36, 1.15);
    const atten = dest ? 0.95 : Math.max(0.35, Math.min(1.0, 16 / (dist + 4)));
    this._subThump(now, 150, 26, 0.32, 0.95 * atten, dest);
    this._noiseBurst(now, 3200, 0.5, 0.42, 0.95 * atten, 'highpass', true, dest);
    // Subtle M84 concussion ring if close (always head-centered!)
    if (dist < 10) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 4600;
      g.gain.setValueAtTime(0.08 * Math.max(0.35, 1 - dist / 10), now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 1.6);
      osc.connect(g);
      this._route(g, false);
      osc.start(now);
      osc.stop(now + 1.65);
    }
  }

  playC4Plant() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._subThump(now, 180, 75, 0.09, 0.42);
    // Escalating C4 countdown beeps!
    [0.12, 0.52, 0.85, 1.12].forEach((d, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 1850 + idx * 240;
      g.gain.setValueAtTime(0.16, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.08);
      osc.connect(g);
      this._route(g, false);
      osc.start(now + d);
      osc.stop(now + d + 0.09);
    });
  }

  _route(node, withReverb = false, dest = null) {
    if (dest) {
      node.connect(dest);
      return;
    }
    node.connect(this.lowpass);
    if (withReverb && this.reverbSend) node.connect(this.reverbSend);
  }

  playPowerCut() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Heavy steel breaker switch throw CLUNK!
    this._subThump(now, 160, 48, 0.12, 0.78);
    this._metalClick(now + 0.01, 1450, 0.06, 0.55);
    // Electric spark crackle + house transformer hum winding down into total darkness!
    this._noiseBurst(now + 0.03, 4600, 1.8, 0.09, 0.34, 'highpass', false);
    const hum = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(120, now + 0.04);
    hum.frequency.exponentialRampToValueAtTime(28, now + 0.85);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    g.gain.setValueAtTime(0.24, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    hum.connect(lp);
    lp.connect(g);
    this._route(g, true);
    hum.start(now + 0.04);
    hum.stop(now + 0.92);
  }

  playUpstairsFootsteps(worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 3.0, 24, 1.15);
    const steps = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < steps; i++) {
      const t = now + i * (0.28 + Math.random() * 0.12);
      // Deep muffled wooden ceiling thump directly overhead in 3D HRTF space!
      this._subThump(t, 82 + Math.random() * 18, 28, 0.11, 0.36, dest);
      this._noiseBurst(t, 190 + Math.random() * 60, 0.9, 0.08, 0.22, 'lowpass', true, dest);
    }
  }

  playIntelDownloadTick(progress = 0.5) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._metalClick(now, 2400 + progress * 1600, 0.022, 0.14);
  }

  playSuppressedAllyShot(distance = 5, worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 2.5, 24, 1.35);
    const atten = dest ? 0.52 : Math.max(0.12, Math.min(0.45, 5 / (distance + 4)));
    this._subThump(now, 150, 52, 0.055, atten * 0.68, dest);
    this._noiseBurst(now, 2400, 1.3, 0.05, atten * 0.58, 'bandpass', true, dest);
    this._metalClick(now + 0.012, 3400, 0.02, atten * 0.42, dest);
  }

  playGunshot(weaponId) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const p = 0.72 + 0.28 * this.timeScale;

    if (weaponId === 'm4a1') {
      // Multi-stage warm-saturated SAS Suppressed MK18 + crisp bolt double-clack + indoor slap taps!
      this._subThump(now, 210 * p, 50 * p, 0.085, 0.76);
      this._noiseBurst(now, 1850 * p, 0.95, 0.072, 0.58, 'bandpass', true);
      this._noiseBurst(now, 4900 * p, 1.1, 0.034, 0.38, 'highpass', false);
      this._metalClick(now + 0.014, 3150 * p, 0.024, 0.32);
      this._metalClick(now + 0.038, 2550 * p, 0.018, 0.18);
      if (this.isIndoors) {
        this._noiseBurst(now + 0.019, 1250 * p, 1.2, 0.042, 0.22, 'bandpass', false);
        this._noiseBurst(now + 0.037, 920 * p, 1.0, 0.055, 0.14, 'lowpass', false);
      }
    } else if (weaponId === 'mp7') {
      // Whisper-tight integrally suppressed MP7A2-S CQB rapid snap + indoor reflection!
      this._subThump(now, 235 * p, 64 * p, 0.060, 0.56);
      this._noiseBurst(now, 2850 * p, 1.28, 0.054, 0.54, 'bandpass', true);
      this._metalClick(now + 0.012, 3950 * p, 0.020, 0.29);
      this._metalClick(now + 0.032, 3150 * p, 0.015, 0.15);
      if (this.isIndoors) {
        this._noiseBurst(now + 0.018, 1650 * p, 1.4, 0.032, 0.16, 'bandpass', false);
      }
    } else if (weaponId === 'r870') {
      // Unsuppressed 12-gauge indoor breacher blast + massive saturated chest punch + room slap!
      this._subThump(now, 145 * p, 22 * p, 0.32, 1.15);
      this._noiseBurst(now, 680 * p, 0.42, 0.36, 1.0, 'lowpass', true);
      this._noiseBurst(now, 2750 * p, 0.52, 0.18, 0.78, 'bandpass', true);
      if (this.isIndoors) {
        this._noiseBurst(now + 0.028, 1100 * p, 0.85, 0.14, 0.34, 'bandpass', true);
      }
      this.playPumpAction(0.26);
    } else if (weaponId === 'deagle') {
      // Sharp indoor tactical .50 sidearm crack + heavy slide snap + early wall slap
      this._subThump(now, 175 * p, 36 * p, 0.18, 0.94);
      this._noiseBurst(now, 1580 * p, 0.65, 0.16, 0.84, 'bandpass', true);
      this._metalClick(now + 0.016, 2600 * p, 0.04, 0.34);
      if (this.isIndoors) {
        this._noiseBurst(now + 0.022, 1280 * p, 1.1, 0.08, 0.24, 'bandpass', true);
      }
    }
  }

  playEnemyShot(distance = 18, isHeavy = false, worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 3.2, 34, 1.25);
    const atten = dest ? 0.72 : Math.max(0.05, Math.min(0.55, 10 / (distance + 6)));
    const p = 0.8 + 0.2 * this.timeScale;
    this._subThump(now, (isHeavy ? 110 : 165) * p, 42 * p, 0.09, atten * 0.65, dest);
    this._noiseBurst(now, (isHeavy ? 900 : 1450) * p, 0.85, 0.11, atten * 0.72, 'bandpass', true, dest);
  }

  playPumpAction(delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    this._metalClick(t, 1420, 0.06, 0.32);
    this._noiseBurst(t, 2100, 2.0, 0.06, 0.22, 'bandpass', false);
    this._metalClick(t + 0.13, 1920, 0.06, 0.34);
    this._noiseBurst(t + 0.13, 2750, 2.0, 0.055, 0.24, 'bandpass', false);
  }

  playBoltCycle(delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    this._metalClick(t, 2300, 0.045, 0.3);
    this._metalClick(t + 0.13, 1700, 0.06, 0.28);
    this._metalClick(t + 0.29, 2600, 0.05, 0.34);
  }

  playReload(duration = 1.6) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Mag catch & pull
    this._metalClick(now + 0.08, 1950, 0.04, 0.28);
    this._noiseBurst(now + 0.14, 1150, 1.5, 0.09, 0.18, 'bandpass', false);
    // Mag slam in
    const mid = duration * 0.52;
    this._subThump(now + mid, 260, 92, 0.06, 0.36);
    this._metalClick(now + mid + 0.025, 1650, 0.05, 0.36);
    // Bolt release slap!
    const end = duration * 0.80;
    this._metalClick(now + end, 2650, 0.05, 0.38);
    this._metalClick(now + end + 0.065, 3250, 0.04, 0.30);
  }

  playArmorPlate() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Velcro rip + ceramic plate slide + solid vest lock thump!
    this._noiseBurst(now + 0.06, 2600, 1.2, 0.14, 0.22, 'bandpass', false);
    this._noiseBurst(now + 0.38, 1300, 1.4, 0.18, 0.26, 'bandpass', false);
    this._subThump(now + 0.58, 220, 62, 0.12, 0.52);
    this._metalClick(now + 0.60, 1100, 0.05, 0.32);
  }

  playKnifeSlash(hit = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Razor steel unsheathe + fast air whoosh!
    this._metalClick(now, 4400, 0.05, 0.26);
    this._noiseBurst(now + 0.02, 1600, 0.8, 0.15, 0.42, 'bandpass', false);
    if (hit) {
      this._subThump(now + 0.06, 175, 42, 0.14, 0.72);
      this._noiseBurst(now + 0.06, 2400, 1.2, 0.09, 0.48, 'bandpass', false);
    }
  }

  playInspect() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._noiseBurst(now, 1500, 1.5, 0.08, 0.12, 'bandpass', false);
    this._metalClick(now + 0.14, 2400, 0.03, 0.16);
    this._metalClick(now + 1.05, 2900, 0.03, 0.14);
  }

  playDash() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._subThump(now, 180, 55, 0.12, 0.38);
    this._noiseBurst(now, 1100, 0.7, 0.18, 0.30, 'bandpass', false);
  }

  playLand(intensity = 0.6) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._subThump(now, 95, 32, 0.09, 0.32 * intensity);
    this._noiseBurst(now, 380, 1.1, 0.06, 0.2 * intensity, 'lowpass', false);
  }

  playDryFire() {
    if (!this.ctx) return;
    this._metalClick(this.ctx.currentTime, 3600, 0.025, 0.24);
  }

  playWeaponSwap() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._noiseBurst(now, 1400, 1.4, 0.09, 0.15, 'bandpass', false);
    this._metalClick(now + 0.07, 2450, 0.035, 0.20);
  }

  playHitmarker(isHeadshot = false, isKill = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Iconic COD crisp double-tick hitmarker!
    this._noiseBurst(now, isHeadshot ? 5800 : 3800, 2.8, 0.024, 0.42, 'bandpass', false);
    this._noiseBurst(now + 0.022, 4600, 2.4, 0.02, 0.25, 'bandpass', false);

    if (isHeadshot) {
      // Unmistakable Modern Warfare helmet CRACK + metallic DING!
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(2180, now);
      osc.frequency.exponentialRampToValueAtTime(1620, now + 0.15);
      osc2.frequency.setValueAtTime(3240, now);
      osc2.frequency.exponentialRampToValueAtTime(2380, now + 0.14);
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
      osc.connect(g);
      osc2.connect(g);
      this._route(g, false);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.21);
      osc2.stop(now + 0.21);
    }

    if (isKill) {
      // Satisfying COD kill confirmation sub-thud + crisp chime
      this._subThump(now + 0.015, 290, 74, 0.11, 0.48);
    }
  }

  playKillstreak(tier = 2) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Heavy MW-style guitar/synth power chord stinger!
    const base = 360 + Math.min(tier, 5) * 58;
    [1, 1.25, 1.5].forEach((mult, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2100;
      const t = now + idx * 0.068;
      osc.frequency.setValueAtTime(base * mult, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(filter);
      filter.connect(g);
      this._route(g, true);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  playRoomFoley(worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 1.8, 16, 1.45);
    if (Math.random() < 0.52) {
      // Quiet AK safety/bolt rack behind closed door
      this._metalClick(now, 2150 + Math.random() * 450, 0.028, 0.22, dest);
      this._metalClick(now + 0.09, 1780 + Math.random() * 300, 0.034, 0.18, dest);
    } else {
      // Muffled oak floorboard weight shift + low breath
      this._subThump(now, 96 + Math.random() * 18, 36, 0.09, 0.24, dest);
      this._noiseBurst(now + 0.04, 420, 1.4, 0.12, 0.12, 'bandpass', true, dest);
    }
  }

  playRadioCallout(worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, false, 3.5, 24, 0.85);
    // Quiet tactile single PRC-152 PTT key-click (no cheesy double-beep melody)
    this._metalClick(now, 1680, 0.018, 0.16, dest);
    this._noiseBurst(now + 0.012, 2100, 2.6, 0.032, 0.06, 'bandpass', false, dest);
  }

  playUavPing() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1320, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.22);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    this._route(g, true);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playJetFlyby() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Screaming twin-jet Doppler sweep + A-10 BRRRRRRT cannon!
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 1.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.62, now + 0.55);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
    src.connect(filter);
    filter.connect(g);
    this._route(g, true);
    src.start(now);
    src.stop(now + 1.95);

    // Signature A-10 GAU-8 BRRRRRRT sawtooth rumble!
    const brrt = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    brrt.type = 'sawtooth';
    brrt.frequency.setValueAtTime(64, now + 0.35);
    bg.gain.setValueAtTime(0.001, now + 0.35);
    bg.gain.linearRampToValueAtTime(0.32, now + 0.42);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    brrt.connect(bg);
    this._route(bg, true);
    brrt.start(now + 0.35);
    brrt.stop(now + 1.2);
  }

  playChopperBurst() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Rapid gunship minigun burst
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.055;
      this._subThump(t, 125, 36, 0.05, 0.32);
      this._noiseBurst(t, 1200, 0.9, 0.05, 0.32, 'bandpass', true);
    }
  }

  playExplosion(distance = 10, worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 4.5, 42, 1.05);
    const atten = dest ? 1.0 : Math.max(0.28, Math.min(1.0, 26 / (distance + 8)));
    this._subThump(now, 108, 16, 0.72, 1.0 * atten, dest);
    this._noiseBurst(now, 410, 0.5, 0.85, 0.96 * atten, 'lowpass', true, dest);
    this._noiseBurst(now, 2150, 0.65, 0.28, 0.6 * atten, 'bandpass', true, dest);
  }

  playGrenadePin() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._metalClick(now, 3300, 0.032, 0.32);
    this._metalClick(now + 0.09, 4300, 0.028, 0.28);
  }

  playGrenadeBounce(intensity = 0.5, worldPos = null) {
    if (!this.ctx) return;
    const dest = this._createPanner(worldPos, true, 2.0, 20, 1.4);
    this._metalClick(this.ctx.currentTime, 1550 + Math.random() * 400, 0.03, 0.30 * intensity, dest);
  }

  playFootstep(sprinting = false, isWoodIndoor = false, level = 1) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const vol = (sprinting ? 0.18 : 0.105) * level;
    if (isWoodIndoor) {
      // Hollow Georgian wooden floorboard thump + occasional subtle timber creak!
      this._subThump(now, 118 + Math.random() * 24, 38, 0.065, vol * 1.15);
      this._noiseBurst(now, 480 + Math.random() * 140, 1.8, 0.045, vol * 0.65, 'bandpass', true);
      if (Math.random() < 0.28) {
        const creak = this.ctx.createOscillator();
        const cg = this.ctx.createGain();
        creak.type = 'sawtooth';
        creak.frequency.setValueAtTime(240 + Math.random() * 90, now + 0.02);
        creak.frequency.linearRampToValueAtTime(175, now + 0.11);
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 650;
        f.Q.value = 3.5;
        cg.gain.setValueAtTime(vol * 0.28, now + 0.02);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        creak.connect(f);
        f.connect(cg);
        this._route(cg, false);
        creak.start(now + 0.02);
        creak.stop(now + 0.13);
      }
    } else {
      // Outdoor wet London rain puddle splash + cobblestone grit!
      this._subThump(now, 96 + Math.random() * 20, 36, 0.04, vol * 0.75);
      this._noiseBurst(now, 2400 + Math.random() * 700, 0.8, 0.065, vol * 0.85, 'highpass', false);
    }
  }

  playSlide() {
    if (!this.ctx) return;
    this._noiseBurst(this.ctx.currentTime, 940, 0.85, 0.42, 0.26, 'bandpass', false);
  }

  playDamageTaken() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._subThump(now, 130, 38, 0.13, 0.48);
    this._noiseBurst(now, 680, 0.9, 0.09, 0.28, 'lowpass', false);
  }

  playPickup(isHeal = true) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const f1 = isHeal ? 580 : 440;
    const f2 = isHeal ? 880 : 660;
    [f1, f2].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      this._route(g, false);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playBulletTimeToggle(entering = true) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(entering ? 330 : 85, now);
    osc.frequency.exponentialRampToValueAtTime(entering ? 52 : 340, now + 0.34);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(g);
    this._route(g, true);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playWaveAlert() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [110, 165].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, now);
      filter.frequency.linearRampToValueAtTime(1150, now + 0.32);
      filter.frequency.exponentialRampToValueAtTime(240, now + 1.05);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      osc.connect(filter);
      filter.connect(g);
      this._route(g, true);
      osc.start(now);
      osc.stop(now + 1.15);
    });
  }

  // Hans Zimmer / Modern Warfare deep cinematic brass BWAAAM drop!
  playCinemaBwaam(duration = 2.6, baseFreq = 55) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [baseFreq, baseFreq * 1.5, baseFreq * 2.005].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + duration);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(180, now);
      filter.frequency.linearRampToValueAtTime(i === 0 ? 520 : 1200, now + 0.35);
      filter.frequency.exponentialRampToValueAtTime(140, now + duration);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.24 : 0.12, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(filter);
      filter.connect(g);
      this._route(g, true);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    });
    this._subThump(now, 88, 24, 0.75, 0.65);
  }

  playThunder() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._subThump(now, 92, 22, 0.85, 0.65);
    this._noiseBurst(now, 240, 0.45, 1.55, 0.55, 'lowpass', true);
  }

  playTypeTick() {
    if (!this.ctx) return;
    this._metalClick(this.ctx.currentTime, 3100 + Math.random() * 500, 0.016, 0.075);
  }

  playChopperRotorPulse() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._subThump(now, 74, 34, 0.09, 0.26);
    this._noiseBurst(now, 260, 0.8, 0.08, 0.16, 'lowpass', false);
  }

  _subThump(startTime, fStart, fEnd, duration, gainVal, dest = null) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(15, fEnd), startTime + duration);
    g.gain.setValueAtTime(gainVal, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    if (this.driveCurve && gainVal > 0.35) {
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = this.driveCurve;
      osc.connect(shaper);
      shaper.connect(g);
    } else {
      osc.connect(g);
    }
    this._route(g, false, dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  _noiseBurst(startTime, freq, q, duration, gainVal, filterType = 'bandpass', withReverb = false, dest = null) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(filter);
    filter.connect(g);
    this._route(g, withReverb, dest);
    src.start(startTime, Math.random() * 0.8, duration + 0.02);
  }

  _metalClick(startTime, freq, duration, gainVal, dest = null) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.48, startTime + duration);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 3.0;
    g.gain.setValueAtTime(gainVal, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(filter);
    filter.connect(g);
    this._route(g, false, dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  playWireSnip(worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, false, 1.5, 16, 1.4);
    this._metalClick(now, 4600, 0.032, 0.42, dest);
    this._metalClick(now + 0.04, 3100, 0.04, 0.28, dest);
  }

  playExtinguisherBurst(worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, true, 2.5, 24, 1.3);
    this._metalClick(now, 1480, 0.08, 0.45, dest);
    this._noiseBurst(now + 0.01, 2400, 0.65, 2.2, 0.36, 'bandpass', true, dest);
  }

  playComplianceChallenge() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Crisp weapon-light strobe click + double mic-tap challenge
    this._metalClick(now, 2850, 0.025, 0.26);
    this._metalClick(now + 0.09, 2150, 0.03, 0.22);
    this._subThump(now + 0.02, 160, 75, 0.08, 0.24);
  }

  playHelicopterPass(worldPos = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this._createPanner(worldPos, false, 6, 40, 1.0);
    for (let i = 0; i < 6; i++) {
      this._subThump(now + i * 0.14, 62, 34, 0.09, 0.16, dest);
    }
  }
}
