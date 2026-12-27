import * as THREE from 'three';

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function seededNoise(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Convert a grayscale height canvas into a true RGB Tangent-Space Normal Map using a 3x3 Sobel filter!
function heightToNormalCanvas(heightCanvas, strength = 2.6) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = createCanvas(w, h);
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = (x + w) % w;
    const wy = (y + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t  = sample(x,     y - 1);
      const tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y);
      const r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b  = sample(x,     y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1.0 / Math.sqrt(dX * dX + dY * dY + dZ * dZ);

      const idx = (y * w + x) * 4;
      dst[idx]     = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function makeTex(canvas, rx = 1, ry = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class TextureLibrary {
  constructor(renderer) {
    this.renderer = renderer;
    this.cache = {};
    this.envMap = this._createEnvironmentMap();
    this._generateAll();
  }

  _createEnvironmentMap() {
    // High-contrast Cinematic Rainstorm Twilight HDR-like Environment Map
    // Makes brushed gunmetal, wet puddles, chrome, and tactical optics gleam realistically!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envCanvas = createCanvas(1024, 512);
    const ctx = envCanvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#040812');
    grad.addColorStop(0.26, '#0d1b2f');
    grad.addColorStop(0.45, '#1d324c');
    grad.addColorStop(0.50, '#d86e2c');
    grad.addColorStop(0.54, '#5a3224');
    grad.addColorStop(0.68, '#101722');
    grad.addColorStop(1.0, '#05080d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Intense warm sunset break through storm clouds
    const sunGrad = ctx.createRadialGradient(260, 236, 4, 260, 236, 120);
    sunGrad.addColorStop(0.0, 'rgba(255, 240, 200, 1.0)');
    sunGrad.addColorStop(0.25, 'rgba(255, 160, 72, 0.85)');
    sunGrad.addColorStop(1.0, 'rgba(255, 95, 25, 0.0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(100, 100, 320, 260);

    // Bright overhead industrial floodlight reflection strips (essential for weapon specular!)
    const strips = [
      [480, 95, 160, 24, 'rgba(130, 225, 255, 0.85)'],
      [740, 115, 175, 22, 'rgba(255, 195, 115, 0.80)'],
      [80, 130, 130, 20, 'rgba(145, 225, 255, 0.72)'],
      [340, 70, 120, 18, 'rgba(255, 255, 255, 0.70)'],
    ];
    for (const [x, y, w, h, col] of strips) {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    }

    const equirect = new THREE.CanvasTexture(envCanvas);
    equirect.mapping = THREE.EquirectangularReflectionMapping;
    equirect.colorSpace = THREE.SRGBColorSpace;
    const envRT = pmrem.fromEquirectangular(equirect);
    equirect.dispose();
    pmrem.dispose();
    return envRT.texture;
  }

  _generateAll() {
    this.cache.asphalt = this._createWetAsphalt();
    this.cache.gunmetal = this._createBrushedGunmetal();
    this.cache.polymer = this._createStippledPolymer();
    this.cache.carbon = this._createCarbonFiber();
    this.cache.fabric = this._createTacticalFabric();
    this.cache.smokeParticle = this._createSoftSmokeTexture();
    this.cache.woodFloor = this._createWoodPlanks('#483424', '#261a11', 6);
    this.cache.woodDoor = this._createGeorgianDoor();
    this.cache.plasterWall = this._createPlasterWall();
    this.cache.ceilingPlaster = this._createCeilingPlaster();
    this.cache.brickWall = this._createBrickFacade();
    this.cache.persianRug = this._createPersianRug();
    this.cache.oilPainting = this._createOilPainting();
    this.cache.oilPainting2 = this._createOilPaintingPortrait();
    this.cache.oilPainting3 = this._createOilPaintingStreet();
    this.cache.curtainFabric = this._createPleatedCurtain();
    this.cache.aoShadow = this._createContactAO();
    this.cache.aoStrip = this._createWallSeamAO();
    this.cache.flashlightGobo = this._createFlashlightGobo();
    this.cache.evidenceBoard = this._createEvidenceBoard();
    this.cache.houseNumber = this._createHouseNumber();
    this.cache.tvScreen = this._createTvBroadcast();
    this.cache.intelMap = this._createTacticalMapTexture();
    this.cache.limestone = this._createLimestone();
    this.cache.georgianWindowLit = this._createGeorgianWindow(true);
    this.cache.georgianWindowDark = this._createGeorgianWindow(false);
    this.cache.basementBrick = this._createBasementMasonry();

    // Normalize structural PBR sets to 1×1 RepeatWrapping so world-meter BoxGeometry UVs stay razor crisp!
    for (const key of ['asphalt', 'brickWall', 'basementBrick', 'limestone', 'plasterWall', 'woodFloor', 'ceilingPlaster']) {
      const set = this.cache[key];
      if (!set) continue;
      for (const ch of ['map', 'normalMap', 'roughnessMap']) {
        if (set[ch]) {
          set[ch].wrapS = THREE.RepeatWrapping;
          set[ch].wrapT = THREE.RepeatWrapping;
          set[ch].repeat.set(1, 1);
          set[ch].needsUpdate = true;
        }
      }
    }
  }

  _createWetAsphalt() {
    const size = 512;
    const cCanvas = createCanvas(size, size);
    const rCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const rCtx = rCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rand = seededNoise(404);

    cCtx.fillStyle = '#1b2128';
    cCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#a8a8a8';
    rCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);

    // Fine aggregate gravel + asphalt micro-roughness
    for (let i = 0; i < 24000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = Math.floor(20 + rand() * 34);
      const sz = 1 + rand() * 2.0;
      cCtx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
      cCtx.fillRect(x, y, sz, sz);
      const hv = Math.floor(90 + rand() * 75);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x, y, sz, sz);
    }

    // Subtle cracks in asphalt
    cCtx.strokeStyle = 'rgba(7, 9, 13, 0.72)';
    hCtx.strokeStyle = '#202020';
    for (let k = 0; k < 7; k++) {
      let cx = rand() * size;
      let cy = rand() * size;
      cCtx.lineWidth = 1.4;
      hCtx.lineWidth = 2.0;
      cCtx.beginPath();
      hCtx.beginPath();
      cCtx.moveTo(cx, cy);
      hCtx.moveTo(cx, cy);
      for (let s = 0; s < 14; s++) {
        cx += (rand() - 0.5) * 34;
        cy += (rand() - 0.5) * 34;
        cCtx.lineTo(cx, cy);
        hCtx.lineTo(cx, cy);
      }
      cCtx.stroke();
      hCtx.stroke();
    }

    // Organic rain-soaked reflective puddles (smooth glossy mirror patches!)
    for (let i = 0; i < 14; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 52 + rand() * 115;
      const rg = rCtx.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0.0, 'rgba(26, 26, 26, 0.78)');
      rg.addColorStop(0.5, 'rgba(60, 60, 60, 0.35)');
      rg.addColorStop(1.0, 'rgba(168, 168, 168, 0)');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.arc(x, y, rad, 0, Math.PI * 2);
      rCtx.fill();

      // Flatten height inside puddles so water surface looks glass-smooth!
      const hg = hCtx.createRadialGradient(x, y, 0, x, y, rad * 0.72);
      hg.addColorStop(0.0, 'rgba(128, 128, 128, 0.85)');
      hg.addColorStop(1.0, 'rgba(128, 128, 128, 0)');
      hCtx.fillStyle = hg;
      hCtx.beginPath();
      hCtx.arc(x, y, rad * 0.72, 0, Math.PI * 2);
      hCtx.fill();

      const cg = cCtx.createRadialGradient(x, y, 0, x, y, rad);
      cg.addColorStop(0.0, 'rgba(9, 13, 19, 0.34)');
      cg.addColorStop(1.0, 'rgba(9, 13, 19, 0)');
      cCtx.fillStyle = cg;
      cCtx.beginPath();
      cCtx.arc(x, y, rad, 0, Math.PI * 2);
      cCtx.fill();
    }

    // Concrete slab expansion seams
    cCtx.strokeStyle = 'rgba(10, 14, 19, 0.42)';
    cCtx.lineWidth = 2;
    hCtx.strokeStyle = '#3a3a3a';
    hCtx.lineWidth = 2.5;
    for (let p = 0; p < size; p += 256) {
      cCtx.beginPath();
      cCtx.moveTo(p, 0); cCtx.lineTo(p, size);
      cCtx.moveTo(0, p); cCtx.lineTo(size, p);
      cCtx.stroke();
      hCtx.beginPath();
      hCtx.moveTo(p, 0); hCtx.lineTo(p, size);
      hCtx.moveTo(0, p); hCtx.lineTo(size, p);
      hCtx.stroke();
    }

    const nCanvas = heightToNormalCanvas(hCanvas, 2.2);
    return {
      map: makeTex(cCanvas, 10, 10, true),
      roughnessMap: makeTex(rCanvas, 10, 10, false),
      normalMap: makeTex(nCanvas, 10, 10, false),
    };
  }

  _createConcreteWall() {
    const size = 512;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const rCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rCtx = rCanvas.getContext('2d');
    const rand = seededNoise(209);

    cCtx.fillStyle = '#363f4a';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#888888';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#cfcfcf';
    rCtx.fillRect(0, 0, size, size);

    const panelH = 128;
    const panelW = 256;
    for (let y = 0; y < size; y += panelH) {
      for (let x = 0; x < size; x += panelW) {
        const shade = Math.floor(48 + rand() * 16);
        cCtx.fillStyle = `rgb(${shade},${shade + 6},${shade + 13})`;
        cCtx.fillRect(x + 3, y + 3, panelW - 6, panelH - 6);

        // Recessed tie-rod dimples + vertical rain water streak beneath each hole!
        const holes = [
          [x + 40, y + 38], [x + panelW - 40, y + 38],
          [x + 40, y + panelH - 38], [x + panelW - 40, y + panelH - 38],
        ];
        for (const [hx, hy] of holes) {
          const streak = cCtx.createLinearGradient(hx, hy, hx, hy + 54);
          streak.addColorStop(0, 'rgba(12, 16, 22, 0.45)');
          streak.addColorStop(1, 'rgba(12, 16, 22, 0)');
          cCtx.fillStyle = streak;
          cCtx.fillRect(hx - 4, hy, 8, 54);

          cCtx.fillStyle = '#181e26';
          hCtx.fillStyle = '#202020';
          cCtx.beginPath(); cCtx.arc(hx, hy, 5, 0, Math.PI * 2); cCtx.fill();
          hCtx.beginPath(); hCtx.arc(hx, hy, 5, 0, Math.PI * 2); hCtx.fill();
        }
      }
    }

    // Porous concrete aggregate pitting
    for (let i = 0; i < 12000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const a = rand() * 0.16;
      cCtx.fillStyle = rand() > 0.5 ? `rgba(14,18,24,${a})` : `rgba(140,155,172,${a * 0.7})`;
      cCtx.fillRect(x, y, 2, 2);
      const hv = Math.floor(110 + (rand() - 0.5) * 44);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x, y, 2, 2);
    }

    // Damp bottom splash grime (darker + glossier wet concrete base)
    const grime = cCtx.createLinearGradient(0, size - 130, 0, size);
    grime.addColorStop(0, 'rgba(8,11,15,0)');
    grime.addColorStop(1, 'rgba(8,11,15,0.58)');
    cCtx.fillStyle = grime;
    cCtx.fillRect(0, size - 130, size, 130);

    const wetBase = rCtx.createLinearGradient(0, size - 120, 0, size);
    wetBase.addColorStop(0, 'rgba(70,70,70,0)');
    wetBase.addColorStop(1, 'rgba(55,55,55,0.75)');
    rCtx.fillStyle = wetBase;
    rCtx.fillRect(0, size - 120, size, 120);

    // Deep bevel seams
    cCtx.strokeStyle = 'rgba(12, 16, 22, 0.85)';
    hCtx.strokeStyle = '#242424';
    cCtx.lineWidth = 4;
    hCtx.lineWidth = 5;
    for (let y = 0; y <= size; y += panelH) {
      cCtx.beginPath(); cCtx.moveTo(0, y); cCtx.lineTo(size, y); cCtx.stroke();
      hCtx.beginPath(); hCtx.moveTo(0, y); hCtx.lineTo(size, y); hCtx.stroke();
    }
    for (let x = 0; x <= size; x += panelW) {
      cCtx.beginPath(); cCtx.moveTo(x, 0); cCtx.lineTo(x, size); cCtx.stroke();
      hCtx.beginPath(); hCtx.moveTo(x, 0); hCtx.lineTo(x, size); hCtx.stroke();
    }

    const nCanvas = heightToNormalCanvas(hCanvas, 2.8);
    return {
      map: makeTex(cCanvas, 2, 1, true),
      normalMap: makeTex(nCanvas, 2, 1, false),
      roughnessMap: makeTex(rCanvas, 2, 1, false),
    };
  }

  _createCorrugatedCrate(baseHex, darkHex, stencil) {
    const size = 512;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const rCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rCtx = rCanvas.getContext('2d');
    const rand = seededNoise(stencil.charCodeAt(0) * 53);

    cCtx.fillStyle = baseHex;
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#707070';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#909090';
    rCtx.fillRect(0, 0, size, size);

    // Deep trapezoidal corrugated shipping container ribs!
    for (let x = 36; x < size - 36; x += 36) {
      const g = hCtx.createLinearGradient(x, 0, x + 36, 0);
      g.addColorStop(0.0, '#404040');
      g.addColorStop(0.25, '#e8e8e8');
      g.addColorStop(0.55, '#e8e8e8');
      g.addColorStop(0.8, '#404040');
      g.addColorStop(1.0, '#404040');
      hCtx.fillStyle = g;
      hCtx.fillRect(x, 34, 36, size - 68);

      cCtx.fillStyle = 'rgba(255,255,255,0.07)';
      cCtx.fillRect(x + 7, 34, 14, size - 68);
      cCtx.fillStyle = 'rgba(0,0,0,0.24)';
      cCtx.fillRect(x + 22, 34, 12, size - 68);
    }

    // Heavy welded structural outer beam frame + corner castings + rivets
    cCtx.strokeStyle = darkHex;
    cCtx.lineWidth = 30;
    cCtx.strokeRect(15, 15, size - 30, size - 30);
    hCtx.strokeStyle = '#f0f0f0';
    hCtx.lineWidth = 28;
    hCtx.strokeRect(15, 15, size - 30, size - 30);

    // Rust drips along top weld seam & bottom frame
    for (let i = 0; i < 45; i++) {
      const rx = 20 + rand() * (size - 40);
      const ry = rand() > 0.5 ? 24 : size - 55;
      const rw = 8 + rand() * 24;
      const rh = 14 + rand() * 44;
      const rust = cCtx.createLinearGradient(rx, ry, rx, ry + rh);
      rust.addColorStop(0, 'rgba(128, 56, 24, 0.55)');
      rust.addColorStop(1, 'rgba(128, 56, 24, 0)');
      cCtx.fillStyle = rust;
      cCtx.fillRect(rx, ry, rw, rh);
      rCtx.fillStyle = 'rgba(230,230,230,0.5)';
      rCtx.fillRect(rx, ry, rw, rh * 0.7);
    }

    // Crisp military stencil & hazard bar
    cCtx.fillStyle = 'rgba(240, 244, 248, 0.82)';
    cCtx.font = 'bold 40px monospace';
    cCtx.fillText(stencil, 54, 112);
    cCtx.fillStyle = 'rgba(255, 168, 36, 0.9)';
    cCtx.fillRect(54, 126, 170, 9);

    // Bare-metal chipped edge scratches
    for (let i = 0; i < 120; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const dx = (rand() - 0.5) * 44;
      const dy = (rand() - 0.5) * 20;
      cCtx.strokeStyle = `rgba(205, 220, 236, ${0.08 + rand() * 0.16})`;
      cCtx.lineWidth = 1.4;
      cCtx.beginPath(); cCtx.moveTo(sx, sy); cCtx.lineTo(sx + dx, sy + dy); cCtx.stroke();
      rCtx.strokeStyle = 'rgba(40,40,40,0.6)';
      rCtx.beginPath(); rCtx.moveTo(sx, sy); rCtx.lineTo(sx + dx, sy + dy); rCtx.stroke();
    }

    const nCanvas = heightToNormalCanvas(hCanvas, 3.2);
    return {
      map: makeTex(cCanvas, 1, 1, true),
      normalMap: makeTex(nCanvas, 1, 1, false),
      roughnessMap: makeTex(rCanvas, 1, 1, false),
    };
  }

  _createMetalTreadplate() {
    const size = 256;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');

    cCtx.fillStyle = '#252f3a';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#606060';
    hCtx.fillRect(0, 0, size, size);

    for (let y = 16; y < size; y += 32) {
      for (let x = 16; x < size; x += 32) {
        const ang = ((x + y) / 32) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;
        [cCtx, hCtx].forEach((ctx, isH) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          ctx.fillStyle = isH ? '#e0e0e0' : 'rgba(185, 205, 225, 0.22)';
          ctx.fillRect(-8, -2.5, 16, 5);
          ctx.restore();
        });
      }
    }
    const nCanvas = heightToNormalCanvas(hCanvas, 3.0);
    return {
      map: makeTex(cCanvas, 4, 2, true),
      normalMap: makeTex(nCanvas, 4, 2, false),
    };
  }

  _createHazardStripes() {
    const size = 256;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#eba41f';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#15191f';
    for (let i = -size; i < size * 2; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i + 24, 0);
      ctx.lineTo(i - size + 24, size); ctx.lineTo(i - size, size);
      ctx.closePath(); ctx.fill();
    }
    return makeTex(canvas, 3, 1, true);
  }

  _createBrushedGunmetal() {
    const size = 512;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const rCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rCtx = rCanvas.getContext('2d');
    const rand = seededNoise(999);

    cCtx.fillStyle = '#2e3540';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#585858';
    rCtx.fillRect(0, 0, size, size);

    // Fine CNC horizontal brushed metal grain
    for (let y = 0; y < size; y++) {
      const v = 38 + Math.floor(rand() * 22);
      cCtx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
      cCtx.fillRect(0, y, size, 1);
      const hv = 112 + Math.floor(rand() * 32);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(0, y, size, 1);
      const rv = 70 + Math.floor(rand() * 35);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(0, y, size, 1);
    }

    // Subtle battle-worn edge micro-scratches
    for (let i = 0; i < 80; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      cCtx.strokeStyle = `rgba(180, 198, 218, ${0.07 + rand() * 0.14})`;
      cCtx.beginPath(); cCtx.moveTo(sx, sy); cCtx.lineTo(sx + (rand() - 0.5) * 40, sy + (rand() - 0.5) * 10); cCtx.stroke();
    }

    const nCanvas = heightToNormalCanvas(hCanvas, 1.5);
    return {
      map: makeTex(cCanvas, 2, 2, true),
      normalMap: makeTex(nCanvas, 2, 2, false),
      roughnessMap: makeTex(rCanvas, 2, 2, false),
    };
  }

  _createStippledPolymer() {
    const size = 256;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rand = seededNoise(777);

    cCtx.fillStyle = '#1e232a';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#707070';
    hCtx.fillRect(0, 0, size, size);

    // Tactile Magpul/Glock grip stippling dimples
    for (let i = 0; i < 6500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const hv = rand() > 0.5 ? 195 : 45;
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x, y, 2, 2);
      const cv = 24 + Math.floor(rand() * 18);
      cCtx.fillStyle = `rgb(${cv},${cv + 2},${cv + 5})`;
      cCtx.fillRect(x, y, 2, 2);
    }
    const nCanvas = heightToNormalCanvas(hCanvas, 2.5);
    return {
      map: makeTex(cCanvas, 3, 3, true),
      normalMap: makeTex(nCanvas, 3, 3, false),
    };
  }

  _createCarbonFiber() {
    const size = 128;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');

    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        const shift = ((x + y) / 8) % 2 === 0;
        cCtx.fillStyle = shift ? '#272e3a' : '#161b22';
        cCtx.fillRect(x, y, 7, 7);
        hCtx.fillStyle = shift ? '#b8b8b8' : '#585858';
        hCtx.fillRect(x, y, 7, 7);
      }
    }
    const nCanvas = heightToNormalCanvas(hCanvas, 2.0);
    return {
      map: makeTex(cCanvas, 4, 4, true),
      normalMap: makeTex(nCanvas, 4, 4, false),
    };
  }

  _createTacticalFabric() {
    // Dark urban multicam / ripstop combat sleeve weave with normal map!
    const size = 256;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rand = seededNoise(313);

    cCtx.fillStyle = '#252d36';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);

    // Subtle dark urban digital/multicam blotches
    const tones = ['#1c222a', '#2e3842', '#353d38', '#171c22'];
    for (let i = 0; i < 65; i++) {
      cCtx.fillStyle = tones[Math.floor(rand() * tones.length)];
      cCtx.beginPath();
      cCtx.ellipse(rand() * size, rand() * size, 12 + rand() * 28, 8 + rand() * 18, rand() * 3, 0, Math.PI * 2);
      cCtx.fill();
    }

    // Ripstop woven grid lines
    hCtx.strokeStyle = '#a8a8a8';
    hCtx.lineWidth = 1;
    cCtx.strokeStyle = 'rgba(255,255,255,0.035)';
    for (let p = 0; p < size; p += 8) {
      hCtx.beginPath(); hCtx.moveTo(p, 0); hCtx.lineTo(p, size); hCtx.moveTo(0, p); hCtx.lineTo(size, p); hCtx.stroke();
      cCtx.beginPath(); cCtx.moveTo(p, 0); cCtx.lineTo(p, size); cCtx.moveTo(0, p); cCtx.lineTo(size, p); cCtx.stroke();
    }

    const nCanvas = heightToNormalCanvas(hCanvas, 2.0);
    return {
      map: makeTex(cCanvas, 2, 2, true),
      normalMap: makeTex(nCanvas, 2, 2, false),
    };
  }

  _createSandbagCanvas() {
    const size = 256;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rand = seededNoise(612);

    cCtx.fillStyle = '#73654e';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);

    // Burlap woven grain
    for (let p = 0; p < size; p += 4) {
      const a = 0.08 + rand() * 0.08;
      cCtx.strokeStyle = `rgba(35, 28, 18, ${a})`;
      cCtx.beginPath(); cCtx.moveTo(p, 0); cCtx.lineTo(p, size); cCtx.moveTo(0, p); cCtx.lineTo(size, p); cCtx.stroke();
      hCtx.strokeStyle = p % 8 === 0 ? '#a8a8a8' : '#606060';
      hCtx.beginPath(); hCtx.moveTo(p, 0); hCtx.lineTo(p, size); hCtx.moveTo(0, p); hCtx.lineTo(size, p); hCtx.stroke();
    }
    const nCanvas = heightToNormalCanvas(hCanvas, 2.2);
    return {
      map: makeTex(cCanvas, 2, 2, true),
      normalMap: makeTex(nCanvas, 2, 2, false),
    };
  }

  _createExplosiveBarrel() {
    const size = 256;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#bd231c';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#731410';
    ctx.fillRect(0, 66, size, 16);
    ctx.fillRect(0, 174, size, 16);
    ctx.fillStyle = '#f5b81e';
    ctx.fillRect(0, 96, size, 64);
    ctx.fillStyle = '#151515';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('FLAMMABLE // C4', 8, 137);
    return makeTex(canvas, 1, 1, true);
  }

  _createSoftSmokeTexture() {
    const size = 128;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
    g.addColorStop(0.38, 'rgba(235, 240, 245, 0.55)');
    g.addColorStop(0.75, 'rgba(180, 195, 210, 0.16)');
    g.addColorStop(1.0, 'rgba(120, 140, 160, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  _createWoodPlanks(baseHex, darkHex, planks = 6) {
    const size = 512;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const rCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rCtx = rCanvas.getContext('2d');
    const rand = seededNoise(811);

    cCtx.fillStyle = baseHex;
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#909090';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#929292'; // Semi-satin aged varnished oak
    rCtx.fillRect(0, 0, size, size);

    const ph = size / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      // Subtle per-plank gloss variation (worn satin lanes vs duller corners)
      const baseR = 116 + Math.floor(rand() * 48);
      rCtx.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
      rCtx.fillRect(0, y, size, ph);
      // Wood grain fibers
      for (let g = 0; g < 36; g++) {
        const gy = y + rand() * ph;
        const gh = 1 + rand() * 2.5;
        cCtx.fillStyle = g % 2 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,210,160,0.04)';
        cCtx.fillRect(0, gy, size, gh);
        const gr = g % 2 === 0 ? baseR + 28 : baseR - 22;
        rCtx.fillStyle = `rgb(${gr},${gr},${gr})`;
        rCtx.fillRect(0, gy, size, gh);
      }
      // Plank groove seam (rough matte recesses!)
      cCtx.fillStyle = darkHex;
      cCtx.fillRect(0, y, size, 3);
      hCtx.fillStyle = '#202020';
      hCtx.fillRect(0, y, size, 4);
      rCtx.fillStyle = '#eaeaea';
      rCtx.fillRect(0, y, size, 4);
      // Cross joint
      const jx = ((i * 193) % 400) + 40;
      cCtx.fillRect(jx, y, 3, ph);
      hCtx.fillRect(jx, y, 4, ph);
      rCtx.fillRect(jx, y, 4, ph);
    }

    const nCanvas = heightToNormalCanvas(hCanvas, 2.4);
    return {
      map: makeTex(cCanvas, 3, 3, true),
      normalMap: makeTex(nCanvas, 3, 3, false),
      roughnessMap: makeTex(rCanvas, 3, 3, false),
    };
  }

  _createGeorgianDoor() {
    // Authentic 6-panel molded British Georgian mahogany interior door + deep Sobel normal map!
    const w = 512, h = 512;
    const cCanvas = createCanvas(w, h);
    const hCanvas = createCanvas(w, h);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rand = seededNoise(902);

    cCtx.fillStyle = '#4c3220';
    cCtx.fillRect(0, 0, w, h);
    hCtx.fillStyle = '#909090';
    hCtx.fillRect(0, 0, w, h);

    // Fine vertical wood grain fibers
    for (let x = 0; x < w; x += 2) {
      const a = 0.04 + rand() * 0.08;
      cCtx.fillStyle = rand() > 0.5 ? `rgba(18,10,5,${a})` : `rgba(140,95,55,${a * 0.5})`;
      cCtx.fillRect(x, 0, 2, h);
    }

    // 6 beveled recessed Victorian rectangular panels (2 columns x 3 rows)
    const cols = [[48, 178], [286, 178]];
    const rows = [[34, 118], [180, 146], [354, 116]];
    for (const [px, pw] of cols) {
      for (const [py, ph] of rows) {
        // Outer recessed bevel molding
        cCtx.strokeStyle = '#24160c';
        cCtx.lineWidth = 8;
        cCtx.strokeRect(px, py, pw, ph);
        hCtx.strokeStyle = '#262626';
        hCtx.lineWidth = 10;
        hCtx.strokeRect(px, py, pw, ph);

        // Raised inner beveled panel face
        cCtx.fillStyle = '#563924';
        cCtx.fillRect(px + 10, py + 10, pw - 20, ph - 20);
        cCtx.strokeStyle = 'rgba(215, 165, 115, 0.16)';
        cCtx.lineWidth = 3;
        cCtx.strokeRect(px + 12, py + 12, pw - 24, ph - 24);
        hCtx.fillStyle = '#c4c4c4';
        hCtx.fillRect(px + 10, py + 10, pw - 20, ph - 20);
      }
    }

    // Bottom brushed brass kickplate wear strip
    cCtx.fillStyle = 'rgba(22, 14, 8, 0.35)';
    cCtx.fillRect(0, h - 22, w, 22);

    const nCanvas = heightToNormalCanvas(hCanvas, 3.2);
    return {
      map: makeTex(cCanvas, 1, 1, true),
      normalMap: makeTex(nCanvas, 1, 1, false),
    };
  }

  _createCeilingPlaster() {
    const size = 512;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rand = seededNoise(731);

    cCtx.fillStyle = '#2c2d2e';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);

    // Subtle aged stucco stipple & damp London ceiling mottling
    for (let i = 0; i < 12000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const a = rand() * 0.08;
      cCtx.fillStyle = rand() > 0.5 ? `rgba(14,15,18,${a})` : `rgba(110,112,106,${a * 0.6})`;
      cCtx.fillRect(x, y, 3, 3);
      const hv = 110 + Math.floor(rand() * 34);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x, y, 2, 2);
    }
    const nCanvas = heightToNormalCanvas(hCanvas, 1.5);
    return {
      map: makeTex(cCanvas, 4, 4, true),
      normalMap: makeTex(nCanvas, 4, 4, false),
    };
  }

  _createPlasterWall() {
    const size = 512;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const rCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rCtx = rCanvas.getContext('2d');
    const rand = seededNoise(515);

    // Moody aged British Georgian sage-charcoal striped wallpaper!
    cCtx.fillStyle = '#3a403e';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d4d4d4';
    rCtx.fillRect(0, 0, size, size);

    // Subtle vertical Georgian damask stripes (slight satin sheen contrast on raised velvet stripes!)
    for (let x = 0; x < size; x += 32) {
      cCtx.fillStyle = 'rgba(22, 26, 25, 0.24)';
      cCtx.fillRect(x, 0, 14, size);
      cCtx.fillStyle = 'rgba(180, 188, 175, 0.04)';
      cCtx.fillRect(x + 15, 0, 2, size);
      hCtx.fillStyle = '#929292';
      hCtx.fillRect(x, 0, 14, size);
      rCtx.fillStyle = '#aeaeae';
      rCtx.fillRect(x, 0, 14, size);
    }

    // Fine damp plaster weathering, age mottling & subtle vertical water streaks
    for (let i = 0; i < 11000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const a = rand() * 0.09;
      cCtx.fillStyle = rand() > 0.5 ? `rgba(16,18,20,${a})` : `rgba(175,180,170,${a * 0.45})`;
      cCtx.fillRect(x, y, 3, 3);
      const hv = 114 + Math.floor(rand() * 28);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x, y, 2, 2);
    }
    for (let s = 0; s < 14; s++) {
      const sx = rand() * size;
      const sw = 18 + rand() * 30;
      const g = cCtx.createLinearGradient(sx, 0, sx, size);
      g.addColorStop(0, 'rgba(12, 14, 15, 0.22)');
      g.addColorStop(0.5, 'rgba(12, 14, 15, 0.03)');
      g.addColorStop(1, 'rgba(12, 14, 15, 0.28)');
      cCtx.fillStyle = g;
      cCtx.fillRect(sx, 0, sw, size);
      // Damp sheen streak in roughness map
      const rg = rCtx.createLinearGradient(sx, 0, sx, size);
      rg.addColorStop(0, 'rgba(95, 95, 95, 0.45)');
      rg.addColorStop(0.5, 'rgba(200, 200, 200, 0.0)');
      rg.addColorStop(1, 'rgba(85, 85, 85, 0.52)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(sx, 0, sw, size);
    }

    const nCanvas = heightToNormalCanvas(hCanvas, 1.8);
    return {
      map: makeTex(cCanvas, 2, 1, true),
      normalMap: makeTex(nCanvas, 2, 1, false),
      roughnessMap: makeTex(rCanvas, 2, 1, false),
    };
  }

  _createOilPainting() {
    // Rich moody classical oil landscape painting (Stormy London Thames at dusk!)
    const w = 256, h = 192;
    const c = createCanvas(w, h);
    const ctx = c.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, '#18212d');
    sky.addColorStop(0.55, '#3b4a59');
    sky.addColorStop(1, '#9c7852');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Storm clouds & amber sun break
    ctx.fillStyle = 'rgba(225, 175, 108, 0.45)';
    ctx.beginPath(); ctx.arc(178, 86, 36, 0, Math.PI * 2); ctx.fill();
    // Distant silhouetted London bridge & spires
    ctx.fillStyle = '#1b1d22';
    ctx.fillRect(0, 114, w, 16);
    ctx.fillRect(42, 76, 14, 42);
    ctx.fillRect(120, 82, 18, 38);
    ctx.beginPath(); ctx.moveTo(49, 54); ctx.lineTo(40, 78); ctx.lineTo(58, 78); ctx.fill();
    // Dark Thames water reflection
    const water = ctx.createLinearGradient(0, 124, 0, h);
    water.addColorStop(0, '#2a3038');
    water.addColorStop(1, '#12161c');
    ctx.fillStyle = water;
    ctx.fillRect(0, 124, w, h - 124);
    ctx.fillStyle = 'rgba(218, 166, 98, 0.35)';
    for (let y = 130; y < 180; y += 6) {
      ctx.fillRect(156 - (y - 130) * 0.2, y, 42 - (y - 130) * 0.4, 2.5);
    }
    return makeTex(c, 1, 1, true);
  }

  _createTvBroadcast() {
    // Flickering midnight UK News / CRT scanline screen!
    const w = 256, h = 144;
    const c = createCanvas(w, h);
    const ctx = c.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#122c4c');
    bg.addColorStop(1, '#2a5f94');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // News desk silhouette + glowing globe graphic
    ctx.strokeStyle = 'rgba(130, 215, 255, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(64, 58, 32, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#0e1926';
    ctx.beginPath(); ctx.arc(166, 46, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(140, 66, 52, 46);
    // Red BBC-style Breaking News chyron ticker!
    ctx.fillStyle = '#c41e22';
    ctx.fillRect(0, 112, w, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('LIVE // LONDON ALERT 03:42', 14, 128);
    // CRT scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    return makeTex(c, 1, 1, true);
  }

  _createBrickFacade() {
    const size = 512;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const rCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rCtx = rCanvas.getContext('2d');
    const rand = seededNoise(606);

    cCtx.fillStyle = '#242224';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#303030';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#efefef'; // Dry matte recessed mortar
    rCtx.fillRect(0, 0, size, size);

    const bh = 32;
    const bw = 80;
    for (let row = 0; row < size / bh; row++) {
      const y = row * bh;
      const offset = (row % 2) * (bw / 2);
      for (let x = -bw; x < size + bw; x += bw) {
        const pick = rand();
        const r = pick < 0.14 ? 46 + Math.floor(rand() * 14) : 64 + Math.floor(rand() * 34);
        const g = pick < 0.14 ? 32 + Math.floor(rand() * 10) : 39 + Math.floor(rand() * 20);
        const b = pick < 0.14 ? 30 + Math.floor(rand() * 10) : 33 + Math.floor(rand() * 16);
        cCtx.fillStyle = `rgb(${r},${g},${b})`;
        cCtx.fillRect(x + offset + 3, y + 3, bw - 6, bh - 6);
        hCtx.fillStyle = `rgb(${190 + Math.floor(rand() * 32)},${190 + Math.floor(rand() * 32)},${190 + Math.floor(rand() * 32)})`;
        hCtx.fillRect(x + offset + 3, y + 3, bw - 6, bh - 6);
        const br = 112 + Math.floor(rand() * 82);
        rCtx.fillStyle = `rgb(${br},${br},${br})`;
        rCtx.fillRect(x + offset + 3, y + 3, bw - 6, bh - 6);
      }
    }
    // Weathered damp/dry macro patches breaking uniform wet sheen (authentic London terrace brick!)
    for (let p = 0; p < 8; p++) {
      const px = rand() * size;
      const py = rand() * size;
      const rad = 75 + rand() * 110;
      const isDry = p % 2 === 0;
      const mg = rCtx.createRadialGradient(px, py, 10, px, py, rad);
      mg.addColorStop(0.0, isDry ? 'rgba(220, 220, 220, 0.52)' : 'rgba(62, 62, 62, 0.42)');
      mg.addColorStop(1.0, 'rgba(128, 128, 128, 0.0)');
      rCtx.fillStyle = mg;
      rCtx.beginPath();
      rCtx.arc(px, py, rad, 0, Math.PI * 2);
      rCtx.fill();

      const cg = cCtx.createRadialGradient(px, py, 10, px, py, rad);
      cg.addColorStop(0.0, isDry ? 'rgba(110, 92, 76, 0.14)' : 'rgba(10, 12, 16, 0.24)');
      cg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      cCtx.fillStyle = cg;
      cCtx.beginPath();
      cCtx.arc(px, py, rad, 0, Math.PI * 2);
      cCtx.fill();
    }
    // Rain-soaked vertical streaks & mortar soot near upper/lower edges
    for (let s = 0; s < 16; s++) {
      const sx = rand() * size;
      const sw = 10 + rand() * 24;
      const rg = rCtx.createLinearGradient(sx, 0, sx, size);
      rg.addColorStop(0.0, 'rgba(85, 85, 85, 0.28)');
      rg.addColorStop(0.45, 'rgba(120, 120, 120, 0.08)');
      rg.addColorStop(1.0, 'rgba(54, 54, 54, 0.58)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(sx, 0, sw, size);
      const cg = cCtx.createLinearGradient(sx, 0, sx, size);
      cg.addColorStop(0.0, 'rgba(8, 8, 12, 0.16)');
      cg.addColorStop(1.0, 'rgba(8, 8, 12, 0.34)');
      cCtx.fillStyle = cg;
      cCtx.fillRect(sx, 0, sw, size);
    }

    const nCanvas = heightToNormalCanvas(hCanvas, 2.2);
    return {
      map: makeTex(cCanvas, 3, 2, true),
      normalMap: makeTex(nCanvas, 3, 2, false),
      roughnessMap: makeTex(rCanvas, 3, 2, false),
    };
  }

  _createPersianRug() {
    const size = 256;
    const c = createCanvas(size, size);
    const h = createCanvas(size, size);
    const ctx = c.getContext('2d');
    const hCtx = h.getContext('2d');
    const rand = seededNoise(918);

    ctx.fillStyle = '#4e1d1c';
    ctx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#9c7d48';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, size - 28, size - 28);
    hCtx.strokeStyle = '#b4b4b4';
    hCtx.lineWidth = 10;
    hCtx.strokeRect(14, 14, size - 28, size - 28);

    ctx.strokeStyle = '#243542';
    ctx.lineWidth = 6;
    ctx.strokeRect(30, 30, size - 60, size - 60);
    // Ornamental center medallion
    ctx.fillStyle = '#20303b';
    ctx.beginPath();
    ctx.moveTo(128, 56); ctx.lineTo(186, 128); ctx.lineTo(128, 200); ctx.lineTo(70, 128);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#b59254';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Fine woven wool pile micro-texture for tactile grazing flashlight relief
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const hv = 108 + Math.floor(rand() * 44);
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(x, y, 2, 1);
      }
    }
    const nCanvas = heightToNormalCanvas(h, 2.2);
    return {
      map: makeTex(c, 1, 1, true),
      normalMap: makeTex(nCanvas, 1, 1, false),
    };
  }

  _createEvidenceBoard() {
    // Authentic Cork/Slate Tactical Conspiracy & Surveillance Board for 3F War Room!
    const w = 512, h = 320;
    const c = createCanvas(w, h);
    const ctx = c.getContext('2d');
    const rand = seededNoise(141);

    ctx.fillStyle = '#3b2d21';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6500; i++) {
      const a = 0.08 + rand() * 0.14;
      ctx.fillStyle = rand() > 0.5 ? `rgba(22,16,10,${a})` : `rgba(128,96,68,${a * 0.7})`;
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }

    // Pinned surveillance photos, London map clipping & target dossiers
    const cards = [
      [34, 34, 118, 92, '#1d2630', 'CAMDEN #27'],
      [196, 26, 110, 128, '#c8bfa8', 'HVT DOSSIER'],
      [352, 42, 122, 88, '#1a232b', 'THAMES DOCK'],
      [62, 168, 124, 108, '#c4ba9f', '03:42 HRS'],
      [230, 192, 104, 88, '#20262c', 'FREQ 446.1'],
      [368, 164, 110, 116, '#bfb69e', 'EXFIL ROUTE'],
    ];
    for (const [cx, cy, cw, ch, bg, lbl] of cards) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(cx + 4, cy + 5, cw, ch);
      ctx.fillStyle = bg;
      ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = 'rgba(20,18,16,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, cy, cw, ch);
      ctx.fillStyle = bg.startsWith('#1') || bg.startsWith('#2') ? '#6aa0bd' : '#26201a';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(lbl, cx + 10, cy + 20);
      // Silhouette lines or mugshot box
      ctx.fillStyle = bg.startsWith('#1') || bg.startsWith('#2') ? '#344858' : '#736858';
      ctx.fillRect(cx + 12, cy + 32, cw - 24, ch - 46);
    }

    // Crimson tactical connection yarn strings
    const pins = [[93, 44], [251, 36], [413, 52], [124, 178], [282, 202], [423, 174]];
    ctx.strokeStyle = 'rgba(208, 42, 42, 0.85)';
    ctx.lineWidth = 2.2;
    const links = [[0, 1], [1, 2], [1, 3], [1, 4], [2, 5], [3, 4], [4, 5]];
    for (const [a, b] of links) {
      ctx.beginPath();
      ctx.moveTo(pins[a][0], pins[a][1]);
      ctx.quadraticCurveTo(
        (pins[a][0] + pins[b][0]) * 0.5,
        Math.max(pins[a][1], pins[b][1]) + 16,
        pins[b][0], pins[b][1]
      );
      ctx.stroke();
    }
    for (const [px, py] of pins) {
      ctx.fillStyle = '#e63333';
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb8b8';
      ctx.beginPath(); ctx.arc(px - 1.5, py - 1.5, 1.5, 0, Math.PI * 2); ctx.fill();
    }
    return makeTex(c, 1, 1, true);
  }

  _createHouseNumber() {
    const c = createCanvas(128, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#181410';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = '#c8a04b';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 120, 56);
    ctx.fillStyle = '#e0b860';
    ctx.font = 'bold 38px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('27', 64, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  _createTacticalMapTexture() {
    const size = 512;
    const c = createCanvas(size, size);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#101820';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(70, 175, 220, 0.25)';
    ctx.lineWidth = 1;
    for (let i = 0; i < size; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
    }
    // Red target circles & London sector schematic lines
    ctx.strokeStyle = '#ff3842';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(256, 240, 74, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(256, 240, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ff5050';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('TARGET: CAMDEN SAFEHOUSE', 84, 72);
    ctx.fillStyle = '#58ff9a';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('141 INFIL // 03:42 HRS', 84, 456);
    return makeTex(c, 1, 1, true);
  }

  _createOilPaintingPortrait() {
    // Moody 19th-century chiaroscuro English portrait oil canvas for 2F/3F variety
    const w = 192, h = 256;
    const c = createCanvas(w, h);
    const ctx = c.getContext('2d');
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.36, 12, w * 0.5, h * 0.45, 150);
    bg.addColorStop(0, '#46382b');
    bg.addColorStop(0.55, '#221b17');
    bg.addColorStop(1, '#0d0c0d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Silhouetted Victorian coat & collar
    ctx.fillStyle = '#151519';
    ctx.beginPath();
    ctx.moveTo(28, h);
    ctx.quadraticCurveTo(42, 148, 96, 138);
    ctx.quadraticCurveTo(150, 148, 164, h);
    ctx.closePath();
    ctx.fill();

    // Warm ivory cravat
    ctx.fillStyle = '#b9a68a';
    ctx.beginPath();
    ctx.moveTo(82, 142); ctx.lineTo(110, 142); ctx.lineTo(96, 186);
    ctx.closePath(); ctx.fill();

    // Chiaroscuro painted face
    const face = ctx.createRadialGradient(88, 92, 5, 96, 98, 36);
    face.addColorStop(0, '#c89d76');
    face.addColorStop(0.6, '#7c583e');
    face.addColorStop(1, '#2a1d16');
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.ellipse(96, 98, 28, 36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fine aged oil varnish crackle
    ctx.strokeStyle = 'rgba(15, 10, 8, 0.22)';
    ctx.lineWidth = 1;
    for (let y = 12; y < h; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.35, y + 6, w * 0.65, y - 5, w, y + 3);
      ctx.stroke();
    }
    return makeTex(c, 1, 1, true);
  }

  _createOilPaintingStreet() {
    // Foggy sepia-slate Camden London architectural etching for hallways & war room
    const w = 256, h = 192;
    const c = createCanvas(w, h);
    const ctx = c.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a3034');
    bg.addColorStop(0.55, '#59554a');
    bg.addColorStop(1, '#23201d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Row of misty Georgian townhouse silhouettes
    ctx.fillStyle = '#1e1d1c';
    ctx.fillRect(10, 48, 56, 104);
    ctx.fillRect(68, 36, 62, 116);
    ctx.fillRect(132, 54, 54, 98);
    ctx.fillRect(188, 42, 58, 110);

    // Faint warm window panes
    ctx.fillStyle = 'rgba(214, 174, 114, 0.48)';
    for (const bx of [22, 42, 82, 104, 148, 204, 224]) {
      for (const by of [66, 94, 122]) {
        ctx.fillRect(bx, by, 10, 16);
      }
    }
    // Misty streetlamp glow & wet cobblestone perspective sheen
    const lamp = ctx.createRadialGradient(130, 112, 2, 130, 112, 34);
    lamp.addColorStop(0, 'rgba(255, 222, 155, 0.72)');
    lamp.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(92, 76, 76, 76);

    ctx.fillStyle = 'rgba(18, 17, 16, 0.65)';
    ctx.fillRect(0, 152, w, 40);
    return makeTex(c, 1, 1, true);
  }

  _createPleatedCurtain() {
    // Heavy blackout wool/velvet pleated curtains with deep vertical fold normal map!
    const size = 256;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rand = seededNoise(419);

    for (let x = 0; x < size; x++) {
      const wave = Math.sin((x / size) * Math.PI * 10);
      const shade = Math.floor(30 + (wave * 0.5 + 0.5) * 24);
      cCtx.fillStyle = `rgb(${shade + 2},${shade + 4},${shade + 9})`;
      cCtx.fillRect(x, 0, 1, size);
      const hv = Math.floor(50 + (wave * 0.5 + 0.5) * 165);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x, 0, 1, size);
    }
    // Fine woven cloth texture noise
    for (let i = 0; i < 4500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      cCtx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(180,190,205,0.05)';
      cCtx.fillRect(x, y, 2, 2);
    }
    const nCanvas = heightToNormalCanvas(hCanvas, 3.4);
    return {
      map: makeTex(cCanvas, 1, 1, true),
      normalMap: makeTex(nCanvas, 1, 1, false),
    };
  }

  _createContactAO() {
    // Soft grounded radial/squircle contact shadow decal for furniture & characters
    const size = 256;
    const c = createCanvas(size, size);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.49);
    g.addColorStop(0.0, 'rgba(0, 0, 0, 0.92)');
    g.addColorStop(0.46, 'rgba(0, 0, 0, 0.72)');
    g.addColorStop(0.78, 'rgba(0, 0, 0, 0.24)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  _createWallSeamAO() {
    // Linear gradient floor-wall contact AO strip (dark right at baseboard seam, smoothly fading into room)
    const w = 64, h = 128;
    const c = createCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, 'rgba(0, 0, 0, 0.88)');
    g.addColorStop(0.28, 'rgba(0, 0, 0, 0.42)');
    g.addColorStop(0.68, 'rgba(0, 0, 0, 0.10)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  _createFlashlightGobo() {
    // Authentic SureFire M600 Scout TIR Optic Beam Cookie:
    // Tight punchy warm-white central hotspot + realistic smooth spill + crisp outer corona bezel ring!
    const size = 512;
    const c = createCanvas(size, size);
    const ctx = c.getContext('2d');
    const half = size / 2;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);

    // Wide soft outer flood spill (smooth feathered edge, zero harsh ring artifact)
    const spill = ctx.createRadialGradient(half, half, 0, half, half, half * 0.96);
    spill.addColorStop(0.0, 'rgba(255, 249, 236, 0.60)');
    spill.addColorStop(0.36, 'rgba(246, 236, 218, 0.36)');
    spill.addColorStop(0.68, 'rgba(220, 215, 206, 0.16)');
    spill.addColorStop(0.88, 'rgba(195, 198, 208, 0.04)');
    spill.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = spill;
    ctx.fillRect(0, 0, size, size);

    // Tight intense central SureFire hotspot
    const hot = ctx.createRadialGradient(half, half, 0, half, half, half * 0.36);
    hot.addColorStop(0.0, 'rgba(255, 253, 246, 1.0)');
    hot.addColorStop(0.42, 'rgba(255, 248, 232, 0.90)');
    hot.addColorStop(0.74, 'rgba(255, 236, 202, 0.32)');
    hot.addColorStop(1.0, 'rgba(255, 230, 190, 0.0)');
    ctx.fillStyle = hot;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  _createLimestone() {
    // Weathered London Portland limestone for Georgian portico, sills, lintels & cornices
    const size = 256;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const rCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rCtx = rCanvas.getContext('2d');
    const rand = seededNoise(827);

    cCtx.fillStyle = '#8b877c';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#909090';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d8d8d8';
    rCtx.fillRect(0, 0, size, size);

    // Ashlar stone blocks
    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      const off = (row % 2) * 64;
      for (let x = -64; x < size + 64; x += 128) {
        const v = 122 + Math.floor(rand() * 24);
        cCtx.fillStyle = `rgb(${v},${v - 3},${v - 10})`;
        cCtx.fillRect(x + off + 2, y + 2, 124, 60);
        cCtx.strokeStyle = 'rgba(42, 40, 36, 0.55)';
        cCtx.lineWidth = 3;
        cCtx.strokeRect(x + off + 1, y + 1, 126, 62);
        hCtx.strokeStyle = '#383838';
        hCtx.lineWidth = 4;
        hCtx.strokeRect(x + off + 1, y + 1, 126, 62);
      }
    }
    // Fine limestone grain + rainwater soot streaks
    for (let i = 0; i < 6000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const a = rand() * 0.11;
      cCtx.fillStyle = rand() > 0.5 ? `rgba(30,28,24,${a})` : `rgba(210,206,195,${a * 0.7})`;
      cCtx.fillRect(x, y, 2, 2);
      const hv = 118 + Math.floor(rand() * 34);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x, y, 2, 2);
    }
    for (let s = 0; s < 10; s++) {
      const sx = rand() * size;
      const g = cCtx.createLinearGradient(sx, 0, sx, size * 0.7);
      g.addColorStop(0, 'rgba(38, 42, 34, 0.28)');
      g.addColorStop(1, 'rgba(38, 42, 34, 0)');
      cCtx.fillStyle = g;
      cCtx.fillRect(sx, 0, 8 + rand() * 16, size * 0.7);
    }
    const nCanvas = heightToNormalCanvas(hCanvas, 2.2);
    return {
      map: makeTex(cCanvas, 2, 1, true),
      normalMap: makeTex(nCanvas, 2, 1, false),
      roughnessMap: makeTex(rCanvas, 2, 1, false),
    };
  }

  _createGeorgianWindow(lit = true) {
    // Authentic 6-pane Georgian sash window with interior depth, velvet drapes, rain streaks & real glow falloff
    const w = 256, h = 384;
    const c = createCanvas(w, h);
    const ctx = c.getContext('2d');
    const rand = seededNoise(lit ? 313 : 617);

    // Deep dark room background
    ctx.fillStyle = lit ? '#0c0b0d' : '#080d14';
    ctx.fillRect(0, 0, w, h);

    if (lit) {
      // Soft realistic tungsten room interior glow (falls off into deep shadow near top/edges — NO flat yellow square!)
      const g1 = ctx.createRadialGradient(w * 0.56, h * 0.64, 10, w * 0.54, h * 0.58, w * 0.76);
      g1.addColorStop(0.0, 'rgba(255, 224, 165, 0.96)');
      g1.addColorStop(0.28, 'rgba(218, 152, 78, 0.72)');
      g1.addColorStop(0.62, 'rgba(92, 58, 30, 0.42)');
      g1.addColorStop(1.0, 'rgba(14, 12, 16, 0.92)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural interior shadows (bookshelf/lamp shade edge, ceiling drop shadow)
      ctx.fillStyle = 'rgba(18, 14, 12, 0.52)';
      ctx.fillRect(0, 0, w * 0.24, h);
      const topShadow = ctx.createLinearGradient(0, 0, 0, h * 0.42);
      topShadow.addColorStop(0, 'rgba(8, 8, 10, 0.88)');
      topShadow.addColorStop(1, 'rgba(8, 8, 10, 0)');
      ctx.fillStyle = topShadow;
      ctx.fillRect(0, 0, w, h * 0.42);

      // Soft warm table-lamp glow cone inside room
      const lamp = ctx.createRadialGradient(w * 0.62, h * 0.52, 4, w * 0.62, h * 0.52, 58);
      lamp.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
      lamp.addColorStop(0.35, 'rgba(255, 198, 112, 0.55)');
      lamp.addColorStop(1, 'rgba(255, 160, 60, 0)');
      ctx.fillStyle = lamp;
      ctx.fillRect(0, 0, w, h);
    } else {
      // Cold midnight blue wet glass reflection + subtle interior Venetian blinds (never flat dead grey!)
      const rg = ctx.createLinearGradient(0, 0, w, h);
      rg.addColorStop(0.0, 'rgba(34, 58, 88, 0.72)');
      rg.addColorStop(0.38, 'rgba(11, 18, 28, 0.88)');
      rg.addColorStop(0.72, 'rgba(18, 30, 46, 0.78)');
      rg.addColorStop(1.0, 'rgba(8, 12, 18, 0.92)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);

      // Subtle diagonal moonlit sky reflection band
      ctx.fillStyle = 'rgba(110, 155, 205, 0.09)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.14); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.24); ctx.lineTo(0, h * 0.44);
      ctx.closePath();
      ctx.fill();

      // Subtle darkened horizontal Venetian blind slats inside upper 68%
      for (let by = 18; by < h * 0.68; by += 11) {
        ctx.fillStyle = by % 22 === 0 ? 'rgba(6, 9, 14, 0.56)' : 'rgba(54, 72, 94, 0.14)';
        ctx.fillRect(0, by, w, 4);
      }
      // Very faint silhouette depth behind lower blinds
      const lowFade = ctx.createLinearGradient(0, h * 0.66, 0, h);
      lowFade.addColorStop(0, 'rgba(4, 6, 10, 0.1)');
      lowFade.addColorStop(1, 'rgba(4, 6, 10, 0.72)');
      ctx.fillStyle = lowFade;
      ctx.fillRect(0, h * 0.66, w, h * 0.34);
    }

    // Drawn pleated heavy velvet drapes along both inner edges
    for (const side of [0, 1]) {
      const xStart = side === 0 ? 0 : w - 48;
      const dg = ctx.createLinearGradient(xStart, 0, xStart + 48, 0);
      if (side === 0) {
        dg.addColorStop(0, 'rgba(12, 12, 16, 0.95)');
        dg.addColorStop(0.55, lit ? 'rgba(42, 34, 28, 0.92)' : 'rgba(16, 20, 26, 0.94)');
        dg.addColorStop(1, 'rgba(10, 10, 14, 0.85)');
      } else {
        dg.addColorStop(0, 'rgba(10, 10, 14, 0.85)');
        dg.addColorStop(0.45, lit ? 'rgba(42, 34, 28, 0.92)' : 'rgba(16, 20, 26, 0.94)');
        dg.addColorStop(1, 'rgba(12, 12, 16, 0.95)');
      }
      ctx.fillStyle = dg;
      ctx.fillRect(xStart, 0, 48, h);
      // Soft vertical drape fold highlights
      ctx.fillStyle = lit ? 'rgba(160, 118, 72, 0.16)' : 'rgba(90, 115, 145, 0.08)';
      ctx.fillRect(xStart + 14, 0, 6, h);
      ctx.fillRect(xStart + 30, 0, 5, h);
    }

    // Subtle rain streaks & droplets running diagonally down window glass
    ctx.strokeStyle = lit ? 'rgba(255, 240, 210, 0.18)' : 'rgba(155, 195, 235, 0.16)';
    ctx.lineWidth = 1.2;
    for (let r = 0; r < 28; r++) {
      const rx = rand() * w;
      const ry = rand() * h;
      const rl = 22 + rand() * 58;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + rl);
      ctx.stroke();
    }

    // Crisp dark timber Georgian 6-pane sash muntin frame
    ctx.strokeStyle = '#1b1d20';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#232528';
    ctx.fillRect(w * 0.5 - 5, 0, 10, h);
    ctx.fillRect(0, h * 0.34 - 5, w, 10);
    ctx.fillRect(0, h * 0.68 - 5, w, 10);
    // Meeting rail thicker middle bar
    ctx.fillStyle = '#16181b';
    ctx.fillRect(0, h * 0.5 - 8, w, 16);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  _createBasementMasonry() {
    // Damp soot-stained Victorian basement brick & stone for B1 Cellar & Boiler Room
    const size = 512;
    const cCanvas = createCanvas(size, size);
    const hCanvas = createCanvas(size, size);
    const rCanvas = createCanvas(size, size);
    const cCtx = cCanvas.getContext('2d');
    const hCtx = hCanvas.getContext('2d');
    const rCtx = rCanvas.getContext('2d');
    const rand = seededNoise(991);

    cCtx.fillStyle = '#202224';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#2c2c2c';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#e0e0e0';
    rCtx.fillRect(0, 0, size, size);

    const bh = 42, bw = 96;
    for (let row = 0; row < size / bh + 1; row++) {
      const y = row * bh;
      const off = (row % 2) * (bw / 2);
      for (let x = -bw; x < size + bw; x += bw) {
        const v = 38 + Math.floor(rand() * 28);
        cCtx.fillStyle = `rgb(${v + 4},${v + 2},${v})`;
        cCtx.fillRect(x + off + 3, y + 3, bw - 6, bh - 6);
        hCtx.fillStyle = `rgb(${175 + Math.floor(rand() * 45)},${175 + Math.floor(rand() * 45)},${175 + Math.floor(rand() * 45)})`;
        hCtx.fillRect(x + off + 3, y + 3, bw - 6, bh - 6);
        const rv = 90 + Math.floor(rand() * 90);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x + off + 3, y + 3, bw - 6, bh - 6);
      }
    }
    // Damp moss/seepage at lower wall edge
    const seep = cCtx.createLinearGradient(0, size - 150, 0, size);
    seep.addColorStop(0, 'rgba(12, 16, 14, 0)');
    seep.addColorStop(1, 'rgba(8, 12, 10, 0.72)');
    cCtx.fillStyle = seep;
    cCtx.fillRect(0, size - 150, size, 150);

    const wetSeep = rCtx.createLinearGradient(0, size - 150, 0, size);
    wetSeep.addColorStop(0, 'rgba(55, 55, 55, 0)');
    wetSeep.addColorStop(1, 'rgba(42, 42, 42, 0.85)');
    rCtx.fillStyle = wetSeep;
    rCtx.fillRect(0, size - 150, size, 150);

    const nCanvas = heightToNormalCanvas(hCanvas, 2.8);
    return {
      map: makeTex(cCanvas, 3, 2, true),
      normalMap: makeTex(nCanvas, 3, 2, false),
      roughnessMap: makeTex(rCanvas, 3, 2, false),
    };
  }
}
