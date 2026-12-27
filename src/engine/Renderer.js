import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// In-composer depth-cleared weapon viewmodel pass so weapon shares Bloom, Filmic Grading, ADS DoF & GPNVG-18 NVG!
class WeaponOverlayPass extends Pass {
  constructor(weaponScene, weaponCamera) {
    super();
    this.weaponScene = weaponScene;
    this.weaponCamera = weaponCamera;
    this.showWeapon = true;
    this.needsSwap = false;
  }

  render(renderer, writeBuffer, readBuffer) {
    if (!this.showWeapon) return;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clearDepth();
    renderer.render(this.weaponScene, this.weaponCamera);
    renderer.autoClear = prevAutoClear;
  }
}

// Modern Warfare Cinematic Filmic Post-Processing Pass:
// Contrast S-curve color grading (cool shadows / warm amber highlights), dynamic chromatic aberration on impacts,
// ADS peripheral optical DoF, filmic vignette & subtle tactile film grain!
const FilmicWarzoneShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAberration: { value: 0.0003 },
    uVignette: { value: 0.30 },
    uGrain: { value: 0.010 },
    uNvg: { value: 0.0 },
    uSuppression: { value: 0.0 },
    uAds: { value: 0.0 },
    uShockwave: { value: 0.0 },
    uShockStrength: { value: 0.0 },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAberration;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uNvg;
    uniform float uSuppression;
    uniform float uAds;
    uniform float uShockwave;
    uniform float uShockStrength;
    uniform vec2 uTexel;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Radial C4 / Explosion Air-Compression Shockwave Refraction!
      vec2 sampleUv = vUv;
      float shockAb = 0.0;
      if (uShockwave > 0.005 && uShockStrength > 0.001) {
        float ringR = uShockwave * 0.92;
        float dRing = abs(dist - ringR);
        float band = (1.0 - smoothstep(0.0, 0.11, dRing)) * (1.0 - smoothstep(0.55, 1.0, uShockwave));
        vec2 dir = centered / max(0.001, dist);
        sampleUv = clamp(vUv + dir * band * uShockStrength * 0.032, vec2(0.001), vec2(0.999));
        shockAb = band * uShockStrength * 0.012;
      }

      // Dynamic lens chromatic aberration (spikes on blasts, damage, bullet-time & near-miss suppression!)
      float ab = uAberration + uSuppression * 0.0085 + uNvg * 0.0014 + shockAb;
      vec2 shift = centered * ab * (0.45 + dist * 1.5);
      float r = texture2D(tDiffuse, sampleUv + shift).r;
      float g = texture2D(tDiffuse, sampleUv).g;
      float b = texture2D(tDiffuse, sampleUv - shift).b;
      vec3 col = vec3(r, g, b);

      // ADS Peripheral Optical Depth-of-Field (keeps center sight & target razor-sharp!)
      if (uAds > 0.02) {
        float dofMask = smoothstep(0.18, 0.56, dist) * uAds * 0.65;
        vec2 d = uTexel * 2.2;
        vec3 b1 = texture2D(tDiffuse, sampleUv + vec2(d.x, d.y)).rgb;
        vec3 b2 = texture2D(tDiffuse, sampleUv + vec2(-d.x, d.y)).rgb;
        vec3 b3 = texture2D(tDiffuse, sampleUv + vec2(d.x, -d.y)).rgb;
        vec3 b4 = texture2D(tDiffuse, sampleUv + vec2(-d.x, -d.y)).rgb;
        vec3 blurred = (b1 + b2 + b3 + b4) * 0.25;
        col = mix(col, blurred, dofMask);
      }

      // Cinematic Modern Warfare (2019) Clean House color grading:
      // Deep obsidian blacks, crisp slate-teal cool shadows, warm tungsten highlights
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = vec3(0.89, 0.96, 1.09);
      vec3 midTint = vec3(0.99, 1.00, 1.01);
      vec3 highTint = vec3(1.08, 1.01, 0.92);
      vec3 gradeTint = mix(
        mix(shadowTint, midTint, smoothstep(0.05, 0.36, luma)),
        highTint,
        smoothstep(0.42, 0.82, luma)
      );
      col *= gradeTint;
      // Subtle Filmic S-curve contrast without crushing flashlight/lamp shadow read
      vec3 sCurve = col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0));
      col = mix(col, sCurve, 0.18);
      // Slight tactical desaturation in dark shadows for grounded photo-realism
      float satBoost = mix(0.86, 1.04, smoothstep(0.08, 0.55, luma));
      col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, satBoost);

      // Authentic GPNVG-18 High-Contrast Phosphor Night Vision ("Bravo Six, Going Dark"!)
      float nvgBreath = 0.0;
      if (uNvg > 0.01) {
        // Local 4-tap unsharp edge read so silhouettes, doorframes & hostiles pop crisply in the dark
        vec3 nU = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y * 1.4)).rgb;
        vec3 nD = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y * 1.4)).rgb;
        vec3 nL = texture2D(tDiffuse, vUv - vec2(uTexel.x * 1.4, 0.0)).rgb;
        vec3 nR = texture2D(tDiffuse, vUv + vec2(uTexel.x * 1.4, 0.0)).rgb;
        float blurLuma = dot((nU + nD + nL + nR) * 0.25, vec3(0.299, 0.587, 0.114));
        float sharpLuma = max(0.0, luma + (luma - blurLuma) * 0.72);

        // Autogating high-contrast phosphor curve (amplifies darkness, preserves bright IR strobes/lasers)
        float amp = clamp(sharpLuma * 2.85 + 0.025, 0.0, 1.35);
        float boosted = pow(clamp(amp, 0.0, 1.0), 0.78);
        boosted = mix(boosted, smoothstep(0.03, 0.96, boosted), 0.36);

        float scan = 0.96 + 0.04 * sin(vUv.y * 580.0 + uTime * 14.0);
        // Fine high-ISO intensifier scintillation grain (stronger in low-light areas)
        float scin = (hash(vUv * vec2(960.0, 540.0) + fract(uTime * 17.3)) - 0.5) * mix(0.095, 0.035, boosted);
        // Crisp P43/white-phosphor-tinged tactical green palette
        vec3 phosphor = vec3(boosted * 0.14, boosted * 1.08, boosted * 0.50) * scan
          + vec3(scin * 0.15, scin, scin * 0.45);
        // Bright highlights (IR strobes, PEQ-15 lasers, muzzle blasts) punch through as crisp hot white-green glints
        float hotMask = smoothstep(0.68, 1.15, max(max(col.r, col.g), col.b));
        phosphor += hotMask * vec3(0.55, 1.15, 0.78);

        // Subtle operator breathing vignette inside panoramic 4-tube housing
        nvgBreath = sin(uTime * 1.55) * 0.028 + sin(uTime * 3.1) * 0.008;
        vec2 tubeUv = vec2(centered.x * 0.88, centered.y * 1.12);
        float tubeDist = length(tubeUv);
        float tubeMask = 1.0 - smoothstep(0.36 + nvgBreath * 0.4, 0.68 + nvgBreath, tubeDist) * 0.62;
        phosphor *= tubeMask;

        col = mix(col, phosphor, uNvg);
      }

      // Optical lens vignette + suppression tunnel-vision + NVG subtle breathing pulse
      float vigAmt = uVignette + uSuppression * 0.54 + uNvg * (0.28 + nvgBreath);
      float vig = 1.0 - smoothstep(0.34, 1.02, dist * 1.34) * vigAmt;
      col *= vig;

      // Shadow-weighted 35mm cinematic film grain (clean highlights, tactile shadows)
      float grainWeight = mix(1.25, 0.45, smoothstep(0.06, 0.75, luma));
      float n = (hash(vUv * vec2(1280.0, 720.0) + fract(uTime * 1.37)) - 0.5) * (uGrain * grainWeight + uNvg * 0.028);
      col += n;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export class GameRenderer {
  constructor(container) {
    this.container = container;
    this.quality = 'HIGH';
    this.aberrationBoost = 0;
    this.suppression = 0;
    this.nvgBlend = 0;
    this.shockwave = 0;
    this.shockStrength = 0;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // EffectComposer renders offscreen; skip wasted MSAA FBO overhead
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.autoClear = false;
    container.appendChild(this.renderer.domElement);

    // Auto-Adaptive Dynamic Resolution Scaler (DRS) & Honest Raw-Time Frame Telemetry
    this.fps = 60;
    this.rawFrameMs = 16.7;
    this.p50FrameMs = 16.7;
    this.p95FrameMs = 16.7;
    this.p99FrameMs = 16.7;
    this._frameMsRing = [];
    this._over50msCount = 0;
    this._frameAccum = 0;
    this._frameCount = 0;
    this._lowFpsStreak = 0;
    this._highFpsStreak = 0;
    this._drsWarmup = 2.2; // Ignore initial shader-compile spike before triggering DRS!
    this._drsStage = 0;
    this.drsScale = 1.0;
    this.shadowCadence = 1;
    this._shadowFrame = 0;
    this.allowReflector = true;
    this.allowFlashlightShadow = true;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0f1824, 0.0165);
    this._fogOutColor = new THREE.Color(0x0f1824);
    this._fogInColor = new THREE.Color(0x05070a);

    this.camera = new THREE.PerspectiveCamera(82, window.innerWidth / window.innerHeight, 0.08, 280);

    // First-person weapon overlay scene
    this.weaponScene = new THREE.Scene();
    this.weaponCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.015, 18);

    // Dynamic World-Synced 3-Point PBR Lighting on Weapon Viewmodel
    this.wHemi = new THREE.HemisphereLight(0xb8dbf7, 0x3b3129, 1.45);
    this.weaponScene.add(this.wHemi);
    this.wKey = new THREE.DirectionalLight(0xffd6a6, 2.8);
    this.wKey.position.set(2.4, 4.2, 2.5);
    this.weaponScene.add(this.wKey);
    this.wRim = new THREE.DirectionalLight(0x4fc8ff, 2.1);
    this.wRim.position.set(-3.2, 1.8, -1.8);
    this.weaponScene.add(this.wRim);
    this.wBack = new THREE.DirectionalLight(0xff9b54, 1.0);
    this.wBack.position.set(0.4, -1.2, -3.0);
    this.weaponScene.add(this.wBack);
    this.wMuzzleLight = new THREE.PointLight(0xffb454, 0, 2.8, 1.6);
    this.wMuzzleLight.position.set(0.04, -0.02, -0.62);
    this.weaponScene.add(this.wMuzzleLight);

    // Target colors for smooth viewmodel lighting transitions
    this._wColTargetSky = new THREE.Color(0xb8dbf7);
    this._wColTargetGround = new THREE.Color(0x3b3129);
    this._wColTargetKey = new THREE.Color(0xffd6a6);
    this._wColTargetRim = new THREE.Color(0x4fc8ff);
    this._wColTargetBack = new THREE.Color(0xff9b54);

    // Post-processing Composer: RenderPass -> GTAOPass -> WeaponOverlayPass -> UnrealBloomPass -> FilmicWarzoneShader -> OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this._gtaoWanted = true;
    const gtaoScale = 0.5;
    this.gtaoPass = new GTAOPass(
      this.scene,
      this.camera,
      Math.max(256, Math.floor(window.innerWidth * gtaoScale)),
      Math.max(256, Math.floor(window.innerHeight * gtaoScale))
    );
    this.gtaoPass.enabled = false; // Opt-in on ULTRA only (Contact AO handles HIGH at zero cost!)
    this.gtaoPass.output = GTAOPass.OUTPUT.Default;
    this.gtaoPass.blendIntensity = 0.85;
    this.gtaoPass.updateGtaoMaterial({
      radius: 0.50,
      distanceExponent: 1.85,
      thickness: 0.85,
      scale: 1.12,
      samples: 6,
    });
    this.gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 5,
      radiusExponent: 2,
      rings: 2,
      samples: 4,
    });
    // Exclude non-solid, transparent, sky-dome, decal, laser, volumetric & sprite objects from GTAO G-buffer!
    this.gtaoPass.overrideVisibility = () => {
      const cache = this.gtaoPass._visibilityCache;
      this.scene.traverse((object) => {
        cache.set(object, object.visible);
        if (
          object.isPoints ||
          object.isLine ||
          object.isSprite ||
          object.isReflector ||
          (object.userData && object.userData.noAO) ||
          (object.isMesh &&
            object.material &&
            !Array.isArray(object.material) &&
            (object.material.transparent || object.material.side === THREE.BackSide))
        ) {
          object.visible = false;
        }
      });
    };
    this.composer.addPass(this.gtaoPass);

    // Weapon viewmodel composited BEFORE Bloom/Filmic/NVG so rifle joins full cinematic grading & NVG phosphor!
    this.weaponPass = new WeaponOverlayPass(this.weaponScene, this.weaponCamera);
    this.composer.addPass(this.weaponPass);

    // Half-resolution UnrealBloomPass (4x fewer bloom fillrate pixels, identical soft cinematic glow!)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(128, Math.floor(window.innerWidth * 0.5)),
        Math.max(128, Math.floor(window.innerHeight * 0.5))
      ),
      0.38,
      0.52,
      0.80
    );
    this.composer.addPass(this.bloomPass);

    this.filmicPass = new ShaderPass(FilmicWarzoneShader);
    this.filmicPass.uniforms.uTexel.value.set(1 / Math.max(1, window.innerWidth), 1 / Math.max(1, window.innerHeight));
    this.composer.addPass(this.filmicPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.bloomEnabled = true;

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  setEnvironment(envMap) {
    this.scene.environment = envMap;
    this.weaponScene.environment = envMap;
  }

  setIndoorAtmosphere(isIndoors, dt = 0.016) {
    if (!this.scene.fog) return;
    const t = Math.min(1, dt * 4.5);
    const targetDensity = isIndoors ? 0.0038 : 0.0165;
    this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, targetDensity, t);
    this.scene.fog.color.lerp(isIndoors ? this._fogInColor : this._fogOutColor, t);
  }

  setGtaoEnabled(enabled) {
    this._gtaoWanted = !!enabled;
    if (this.gtaoPass) {
      this.gtaoPass.enabled = this._gtaoWanted && this.quality === 'ULTRA';
    }
  }

  getPerfStats() {
    const rt = this.composer?.renderTarget1;
    const dom = this.renderer?.domElement;
    return {
      fps: this.fps,
      rawFrameMs: Number(this.rawFrameMs.toFixed(1)),
      p50FrameMs: Number(this.p50FrameMs.toFixed(1)),
      p95FrameMs: Number(this.p95FrameMs.toFixed(1)),
      p99FrameMs: Number(this.p99FrameMs.toFixed(1)),
      over50msFrames: this._over50msCount,
      canvasW: dom ? dom.width : 0,
      canvasH: dom ? dom.height : 0,
      composerW: rt ? rt.width : 0,
      composerH: rt ? rt.height : 0,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      pixelRatio: Number(this.renderer.getPixelRatio().toFixed(2)),
      drsScale: Number(this.drsScale.toFixed(2)),
      drsStage: this._drsStage,
      bloom: this.bloomPass.enabled,
      shadowCadence: this.shadowCadence,
      allowFlashlightShadow: this.allowFlashlightShadow,
      quality: this.quality,
      allowReflector: this.allowReflector,
    };
  }

  _applyDrsStage(stage) {
    this._drsStage = Math.max(0, Math.min(3, stage));
    if (this._drsStage === 0) {
      this.allowReflector = this.quality !== 'MEDIUM';
      if (this.gtaoPass) this.gtaoPass.enabled = this._gtaoWanted && this.quality === 'ULTRA';
      this.shadowCadence = 1;
      this.bloomPass.enabled = this.bloomEnabled;
      this.allowFlashlightShadow = true;
      this.drsScale = 1.0;
    } else if (this._drsStage === 1) {
      this.allowReflector = false;
      if (this.gtaoPass) this.gtaoPass.enabled = false;
      this.shadowCadence = 2;
      this.bloomPass.enabled = this.bloomEnabled;
      this.allowFlashlightShadow = true;
      this.drsScale = 1.0;
    } else if (this._drsStage === 2) {
      this.allowReflector = false;
      if (this.gtaoPass) this.gtaoPass.enabled = false;
      this.shadowCadence = 2;
      this.bloomPass.enabled = false;
      this.allowFlashlightShadow = true;
      this.drsScale = 0.85;
    } else {
      this.allowReflector = false;
      if (this.gtaoPass) this.gtaoPass.enabled = false;
      this.shadowCadence = 2;
      this.bloomPass.enabled = false;
      this.allowFlashlightShadow = false;
      this.drsScale = 0.72;
    }
    this.renderer.shadowMap.autoUpdate = this.shadowCadence === 1;
    this._applyRenderScale();
  }

  _basePixelRatio() {
    if (this.quality === 'ULTRA') return Math.min(window.devicePixelRatio || 1, 1.25);
    if (this.quality === 'HIGH') return Math.min(window.devicePixelRatio || 1, 1.0);
    return 0.85;
  }

  _applyRenderScale() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.max(0.6, this._basePixelRatio() * this.drsScale);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    // Critical r174 fix: EffectComposer caches its own _pixelRatio; sync it BEFORE setSize so renderTarget1/2 actually resize!
    if (typeof this.composer.setPixelRatio === 'function') {
      this.composer.setPixelRatio(pr);
    }
    this.composer.setSize(w, h);
    const cw = Math.max(1, Math.floor(w * pr));
    const ch = Math.max(1, Math.floor(h * pr));
    this.bloomPass.setSize(Math.max(128, Math.floor(cw * 0.5)), Math.max(128, Math.floor(ch * 0.5)));
    if (this.gtaoPass) {
      this.gtaoPass.setSize(Math.max(256, Math.floor(cw * 0.5)), Math.max(256, Math.floor(ch * 0.5)));
    }
    if (this.filmicPass?.uniforms?.uTexel) {
      this.filmicPass.uniforms.uTexel.value.set(1 / cw, 1 / ch);
    }
  }

  updateWeaponLighting({ lightLevel = 0.6, isOutdoors = false, nvgActive = false, flashlightOn = false, muzzleIntensity = 0, dt = 0.016 } = {}) {
    const l = Math.min(1, dt * 7.5);
    const lvl = THREE.MathUtils.clamp(lightLevel, 0.02, 1.0);
    let hemiI, keyI, rimI, backI;

    if (nvgActive) {
      this._wColTargetSky.setHex(0xb8e6c8);
      this._wColTargetGround.setHex(0x28382e);
      this._wColTargetKey.setHex(0xd6ffe6);
      this._wColTargetRim.setHex(0x88ffbb);
      this._wColTargetBack.setHex(0x5ea67a);
      hemiI = 1.05;
      keyI = 1.9;
      rimI = 1.5;
      backI = 0.65;
    } else if (isOutdoors) {
      this._wColTargetSky.setHex(0x7ca6d8);
      this._wColTargetGround.setHex(0x2a241f);
      this._wColTargetKey.setHex(0xc8dcf5);
      this._wColTargetRim.setHex(0xffb46e);
      this._wColTargetBack.setHex(0x648ab5);
      hemiI = 1.05 + lvl * 0.35;
      keyI = 1.75 + lvl * 0.65;
      rimI = 1.65;
      backI = 0.72;
    } else {
      // Interior: deep chiaroscuro silhouette in dark rooms with subtle rim + flashlight spillback!
      this._wColTargetSky.setHex(0x9fb8d4);
      this._wColTargetGround.setHex(0x3a2a1e);
      this._wColTargetKey.setHex(0xffcc8f);
      this._wColTargetRim.setHex(0x54b8f0);
      this._wColTargetBack.setHex(0xff944d);
      const flashSpill = flashlightOn ? 0.52 : 0.0;
      hemiI = 0.36 + lvl * 1.15 + flashSpill * 0.45;
      keyI = 0.45 + lvl * 2.45 + flashSpill * 1.15;
      rimI = 0.55 + lvl * 1.25 + flashSpill * 0.6;
      backI = 0.25 + lvl * 0.75;
    }

    this.wHemi.color.lerp(this._wColTargetSky, l);
    this.wHemi.groundColor.lerp(this._wColTargetGround, l);
    this.wKey.color.lerp(this._wColTargetKey, l);
    this.wRim.color.lerp(this._wColTargetRim, l);
    this.wBack.color.lerp(this._wColTargetBack, l);

    this.wHemi.intensity = THREE.MathUtils.lerp(this.wHemi.intensity, hemiI, l);
    this.wKey.intensity = THREE.MathUtils.lerp(this.wKey.intensity, keyI, l);
    this.wRim.intensity = THREE.MathUtils.lerp(this.wRim.intensity, rimI, l);
    this.wBack.intensity = THREE.MathUtils.lerp(this.wBack.intensity, backI, l);

    this.wMuzzleLight.intensity = muzzleIntensity * 1.4;
  }

  pulseAberration(amount = 0.012) {
    this.aberrationBoost = Math.min(0.024, this.aberrationBoost + amount);
  }

  pulseSuppression(amount = 0.55) {
    this.suppression = Math.min(1.0, this.suppression + amount);
  }

  triggerShockwave(strength = 1.0) {
    this.shockwave = 0.01;
    this.shockStrength = Math.max(this.shockStrength, strength);
  }

  setQuality(preset, sunLight) {
    this.quality = preset;
    this._drsStage = 0;
    this.drsScale = 1.0;
    this.shadowCadence = 1;
    this.allowFlashlightShadow = true;
    this.allowReflector = preset !== 'MEDIUM';
    this.renderer.shadowMap.autoUpdate = true;
    this._lowFpsStreak = 0;
    this._highFpsStreak = 0;
    if (preset === 'ULTRA') {
      this.bloomEnabled = true;
      this.bloomPass.strength = 0.42;
      if (this.gtaoPass) this.gtaoPass.enabled = this._gtaoWanted;
    } else if (preset === 'HIGH') {
      this.bloomEnabled = true;
      this.bloomPass.strength = 0.38;
      if (this.gtaoPass) this.gtaoPass.enabled = false;
    } else {
      this.bloomEnabled = false;
      if (this.gtaoPass) this.gtaoPass.enabled = false;
    }
    this.bloomPass.enabled = this.bloomEnabled;
    if (sunLight) sunLight.castShadow = false; // Midnight moonlight never needs a 1024/2048 shadow map!
    this._applyRenderScale();
  }

  setFOV(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  render(showWeapon = true, dt = 0.016, timeSec = 0, bulletTime = false, nvgActive = false, adsAmount = 0, rawDt = dt) {
    // Honest rolling 0.5s FPS monitor using UNCLAMPED wall-clock rawDt (ignores tab-resume freezes > 0.5s!)
    const validRaw = rawDt > 0 && rawDt < 0.5;
    if (validRaw) {
      const ms = rawDt * 1000;
      this.rawFrameMs = ms;
      if (ms > 50) this._over50msCount++;
      this._frameMsRing.push(ms);
      if (this._frameMsRing.length > 60) this._frameMsRing.shift();

      if (this._drsWarmup > 0) {
        this._drsWarmup -= rawDt;
      }
      this._frameAccum += rawDt;
      this._frameCount++;
      if (this._frameAccum >= 0.5) {
        this.fps = Math.min(240, Math.round(this._frameCount / this._frameAccum));
        const sorted = [...this._frameMsRing].sort((a, b) => a - b);
        this.p50FrameMs = sorted[Math.floor(sorted.length * .50)] || ms;
        this.p99FrameMs = sorted[Math.floor(sorted.length * .99)] || ms;
        this.p95FrameMs = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || ms;
        this._frameAccum = 0;
        this._frameCount = 0;

        if (this._drsWarmup > 0) {
          this._lowFpsStreak = 0;
        } else if (this.fps < 50) {
          this._lowFpsStreak++;
          this._highFpsStreak = 0;
          if (this._lowFpsStreak >= 3 && this._drsStage < 3) {
            this._lowFpsStreak = 0;
            this._applyDrsStage(this._drsStage + 1);
          }
        } else if (this.fps >= 57) {
          this._highFpsStreak++;
          this._lowFpsStreak = 0;
          if (this._highFpsStreak >= 2 && this._drsStage > 0) {
            this._highFpsStreak = 0;
            this._applyDrsStage(this._drsStage - 1);
          }
        } else {
          this._lowFpsStreak = 0;
          this._highFpsStreak = 0;
        }
      }
    }

    if (this.shadowCadence > 1) {
      this.renderer.shadowMap.autoUpdate = false;
      if ((this._shadowFrame++ % this.shadowCadence) === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    } else {
      this.renderer.shadowMap.autoUpdate = true;
    }

    this.aberrationBoost = Math.max(0, this.aberrationBoost - dt * 0.038);
    this.suppression = Math.max(0, this.suppression - dt * 1.8);
    this.nvgBlend = THREE.MathUtils.lerp(this.nvgBlend, nvgActive ? 1.0 : 0.0, Math.min(1, dt * 9));
    if (this.shockwave > 0) {
      this.shockwave += dt * 2.1;
      if (this.shockwave >= 1.0) {
        this.shockwave = 0;
        this.shockStrength = 0;
      }
    }

    this.weaponPass.showWeapon = showWeapon;
    this.filmicPass.uniforms.uTime.value = timeSec;
    this.filmicPass.uniforms.uAberration.value =
      0.0003 + this.aberrationBoost + (bulletTime ? 0.0038 : 0);
    this.filmicPass.uniforms.uNvg.value = this.nvgBlend;
    this.filmicPass.uniforms.uSuppression.value = this.suppression;
    this.filmicPass.uniforms.uAds.value = adsAmount;
    this.filmicPass.uniforms.uShockwave.value = this.shockwave;
    this.filmicPass.uniforms.uShockStrength.value = this.shockStrength;

    this.renderer.clear();
    this.bloomPass.enabled = this.bloomEnabled && this._drsStage < 2;
    this.composer.render();
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.weaponCamera.aspect = w / h;
    this.weaponCamera.updateProjectionMatrix();
    this._applyRenderScale();
  }
}
