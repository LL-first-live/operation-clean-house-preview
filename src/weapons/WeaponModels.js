import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGroupMeshes } from '../engine/MeshMerge.js';

// Helper: Extrude a 2D side-profile (in Z-Y plane, mapped so profile X = -Z forward, profile Y = +Y up)
// into a chamfered hard-surface 3D CAD part centered on X=0!
function extrudeSideProfile(points2D, thickness, bevel = 0.003) {
  const shape = new THREE.Shape();
  shape.moveTo(points2D[0][0], points2D[0][1]);
  for (let i = 1; i < points2D.length; i++) {
    shape.lineTo(points2D[i][0], points2D[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Center along extrusion Z then rotate so extrusion axis becomes X, shape X becomes -Z (forward)
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Helper: Lathe a circular machined profile along weapon forward axis (-Z)
// profilePairs = [[radius, zOffset], ...]
function latheAlongZ(profilePairs, segments = 22) {
  const pts = profilePairs.map(([r, z]) => new THREE.Vector2(Math.max(0.0005, r), -z));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

// Build anatomically sculpted gloved hand with individual curled fingers + thumb + Oakley knuckle guard!
function buildSculptedHand(mats, isLeft = false) {
  const hand = new THREE.Group();
  const side = isLeft ? -1 : 1;

  // Sculpted tapered palm
  addMesh(hand, new RoundedBoxGeometry(0.062, 0.056, 0.088, 3, 0.012), mats.glove, 0, 0, 0);
  // Molded carbon-fiber tactical knuckle armor across back of hand
  addMesh(hand, new RoundedBoxGeometry(0.066, 0.016, 0.036, 3, 0.005), mats.carbon, 0, 0.025, -0.022);
  // Knuckle domes
  for (let k = -1.5; k <= 1.5; k += 1) {
    addMesh(hand, new THREE.SphereGeometry(0.0075, 10, 8), mats.darkMetal, k * 0.014, 0.031, -0.024);
  }
  // Leather reinforcement palm pad
  addMesh(hand, new RoundedBoxGeometry(0.056, 0.014, 0.064, 2, 0.004), mats.polymer, 0, -0.024, -0.005);

  // 4 individually sculpted curled fingers (index, middle, ring, pinky)
  const fingerLen = [0.044, 0.048, 0.044, 0.036];
  for (let i = 0; i < 4; i++) {
    const fx = (i - 1.5) * 0.0145 * -side;
    const fGroup = new THREE.Group();
    fGroup.position.set(fx, 0.005, -0.044);
    // Proximal phalanx
    addMesh(fGroup, new THREE.CapsuleGeometry(0.0068, fingerLen[i] * 0.45, 5, 8), mats.glove, 0, -0.006, -0.014, 1.15);
    // Distal curled phalanx wrapping grip/handguard
    addMesh(fGroup, new THREE.CapsuleGeometry(0.0062, fingerLen[i] * 0.42, 5, 8), mats.glove, 0, -0.024, -0.022, 2.25);
    hand.add(fGroup);
  }

  // Sculpted opposable thumb!
  const thumb = new THREE.Group();
  thumb.position.set(-side * 0.034, 0.008, -0.015);
  addMesh(thumb, new THREE.CapsuleGeometry(0.008, 0.034, 5, 8), mats.glove, -side * 0.006, 0.004, -0.018, 1.2, 0, side * 0.5);
  hand.add(thumb);

  // Wrist strap + Multicam ripstop tapered combat forearm sleeve!
  addMesh(hand, new THREE.CylinderGeometry(0.034, 0.036, 0.042, 14), mats.darkMetal, 0, -0.004, 0.054, Math.PI / 2);
  const sleeve = addMesh(
    hand,
    new THREE.CylinderGeometry(0.038, 0.056, 0.34, 16),
    mats.sleeve,
    side * 0.038,
    -0.048,
    0.21,
    Math.PI / 2 - 0.22,
    0,
    side * 0.22
  );
  // Cloth sleeve cuff fold rings
  addMesh(sleeve, new THREE.TorusGeometry(0.040, 0.006, 8, 18), mats.sleeve, 0, -0.13, 0, Math.PI / 2);
  addMesh(sleeve, new THREE.TorusGeometry(0.044, 0.005, 8, 18), mats.sleeve, 0, -0.06, 0, Math.PI / 2);

  // Left wrist slim matte tactical watch strap (clean minimal military detail, no bright toy block!)
  if (isLeft) {
    const watch = new THREE.Group();
    watch.position.set(-0.008, 0.030, 0.056);
    addMesh(watch, new RoundedBoxGeometry(0.024, 0.008, 0.028, 2, 0.002), mats.darkMetal);
    addMesh(watch, new THREE.PlaneGeometry(0.015, 0.018), mats.opticGlass, 0, 0.0045, 0, -Math.PI / 2);
    hand.add(watch);
  }

  mergeGroupMeshes(hand);
  return hand;
}

export const WEAPON_CAMOS = {
  OBSIDIAN: {
    name: '黑曜暗影',
    metalColor: 0x525d6d,
    tanColor: 0x9b8362,
    darkColor: 0x202630,
    metalness: 0.88,
    roughness: 0.34,
    emissive: 0x000000,
  },
  DESERT: {
    name: '沙漠风暴',
    metalColor: 0xb59c74,
    tanColor: 0x7a6345,
    darkColor: 0x3b3328,
    metalness: 0.45,
    roughness: 0.52,
    emissive: 0x000000,
  },
  GOLD: {
    name: '24K 黄金典藏',
    metalColor: 0xf0be44,
    tanColor: 0x252a32,
    darkColor: 0xd49c28,
    metalness: 0.96,
    roughness: 0.16,
    emissive: 0x221500,
  },
  CYBER: {
    name: '赛博蓝焰',
    metalColor: 0x243b54,
    tanColor: 0x16a8e8,
    darkColor: 0x121c2a,
    metalness: 0.86,
    roughness: 0.24,
    emissive: 0x082a42,
  },
};

export const OPERATORS = {
  GHOST: {
    id: 'GHOST',
    name: '幽灵 // GHOST',
    callsign: 'LT. SIMON "GHOST" RILEY',
    bio: '141 特遣队王牌侦察与渗透指挥官，标志性骷髅面罩与四目全景夜视仪，擅长夜间突袭与精确斩首。',
    sleeveColor: 0x3f4956,
    gloveColor: 0x2a313c,
    nvgColor: 0x36ff9a,
    skullMask: true,
    armorColor: 0x20262f,
  },
  PRICE: {
    id: 'PRICE',
    name: '普莱斯 // PRICE',
    callsign: 'CAPT. JOHN PRICE',
    bio: '141 特遣队传奇指挥官，"Bravo Six, Going Dark"——精通全域战术调度与空中火力协调。',
    sleeveColor: 0x454f3d,
    gloveColor: 0x3c3329,
    nvgColor: 0x2ee6ff,
    skullMask: false,
    armorColor: 0x2c362a,
  },
  SOAP: {
    id: 'SOAP',
    name: '肥皂 // SOAP',
    callsign: 'SGT. JOHNNY "SOAP" MACTAVISH',
    bio: '爆破与近距突击专家，极速滑铲与近战军刀处决大师，正面破点撕裂敌阵的尖刀。',
    sleeveColor: 0x2d3c4e,
    gloveColor: 0x252c36,
    nvgColor: 0xff9a2e,
    skullMask: false,
    armorColor: 0x26313e,
  },
};

export function applyCamoToWeaponMaterials(mats, camoKey) {
  const c = WEAPON_CAMOS[camoKey] || WEAPON_CAMOS.OBSIDIAN;
  mats.metal.color.setHex(c.metalColor);
  mats.metal.metalness = c.metalness;
  mats.metal.roughness = c.roughness;
  mats.metal.emissive.setHex(c.emissive);
  mats.tanAnodized.color.setHex(c.tanColor);
  mats.darkMetal.color.setHex(c.darkColor);
  mats.darkMetal.metalness = c.metalness;
  mats.darkMetal.roughness = c.roughness;
}

export function applyOperatorToWeaponMaterials(mats, opKey) {
  const op = OPERATORS[opKey] || OPERATORS.GHOST;
  mats.sleeve.color.setHex(op.sleeveColor);
  mats.glove.color.setHex(op.gloveColor);
  mats.glowCyan.color.setHex(op.nvgColor);
}

export function buildCADWeaponById(id, mats, withHands = true) {
  let res;
  if (id === 'mp7') res = buildCAD_MP7(mats);
  else if (id === 'r870') res = buildCAD_R870(mats);
  else if (id === 'ax50') res = buildCAD_AX50(mats);
  else if (id === 'deagle') res = buildCAD_Deagle(mats);
  else res = buildCAD_M4A1(mats);

  if (!withHands && res.arms) {
    res.arms.lHand.visible = false;
    res.arms.rHand.visible = false;
  }
  return res;
}

export function createWeaponMaterials(textures) {
  const gm = textures.cache.gunmetal;
  const poly = textures.cache.polymer;
  const carb = textures.cache.carbon;
  const fab = textures.cache.fabric;

  return {
    metal: new THREE.MeshStandardMaterial({
      map: gm.map,
      normalMap: gm.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: gm.roughnessMap,
      color: 0x525d6d,
      roughness: 0.34,
      metalness: 0.88,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      map: gm.map,
      normalMap: gm.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: gm.roughnessMap,
      color: 0x202630,
      roughness: 0.36,
      metalness: 0.86,
    }),
    tanAnodized: new THREE.MeshStandardMaterial({
      map: gm.map,
      normalMap: gm.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      color: 0x9b8362,
      roughness: 0.48,
      metalness: 0.42,
    }),
    polymer: new THREE.MeshStandardMaterial({
      map: poly.map,
      normalMap: poly.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: 0x262c34,
      roughness: 0.78,
      metalness: 0.14,
    }),
    carbon: new THREE.MeshStandardMaterial({
      map: carb.map,
      normalMap: carb.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      color: 0x2e3642,
      roughness: 0.42,
      metalness: 0.48,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      roughness: 0.12,
      metalness: 0.98,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xdca842,
      roughness: 0.22,
      metalness: 0.92,
    }),
    glove: new THREE.MeshStandardMaterial({
      map: poly.map,
      normalMap: poly.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      color: 0x363e4a,
      roughness: 0.66,
      metalness: 0.16,
    }),
    sleeve: new THREE.MeshStandardMaterial({
      map: fab.map,
      normalMap: fab.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      color: 0x4a5564,
      roughness: 0.90,
      metalness: 0.04,
    }),
    opticGlass: new THREE.MeshPhysicalMaterial({
      color: 0x55d8ff,
      transparent: true,
      opacity: 0.18,
      roughness: 0.05,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
    glowRed: new THREE.MeshBasicMaterial({ color: 0xff2b38 }),
    glowCyan: new THREE.MeshBasicMaterial({ color: 0x2eeeff }),
    glowGreen: new THREE.MeshBasicMaterial({ color: 0x36ff88 }),
    glowAmber: new THREE.MeshBasicMaterial({ color: 0xffaa2b }),
  };
}

function createHoloOpticMaterial(colorHex = 0xff3338, hasRing = true) {
  // True optical-infinity parallax holographic reticle shader (zero GLSL inverse(), valid edge0<edge1 smoothsteps!)
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uHasRing: { value: hasRing ? 1.0 : 0.0 },
      uParallax: { value: 0.42 },
      uBrightness: { value: 1.65 },
      uNvgMode: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vRight;
      varying vec3 vUp;
      varying vec3 vFwd;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        mat3 m3 = mat3(modelMatrix);
        vRight = normalize(m3 * vec3(1.0, 0.0, 0.0));
        vUp = normalize(m3 * vec3(0.0, 1.0, 0.0));
        vFwd = normalize(m3 * vec3(0.0, 0.0, 1.0));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uHasRing;
      uniform float uParallax;
      uniform float uBrightness;
      uniform float uNvgMode;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vRight;
      varying vec3 vUp;
      varying vec3 vFwd;

      void main() {
        vec2 uvC = (vUv - 0.5) * 2.0;
        float glassR = length(uvC);
        float glassMask = 1.0 - smoothstep(0.90, 0.99, glassR);

        // Project camera sightline into optic local plane so reticle stays locked at optical infinity!
        vec3 toCam = normalize(cameraPosition - vWorldPos);
        vec2 shift = vec2(dot(toCam, vRight), dot(toCam, vUp)) / max(0.25, abs(dot(toCam, vFwd)));
        vec2 p = uvC - shift * uParallax;

        float d = length(p);
        float dotCore = 1.0 - smoothstep(0.032, 0.082, d);
        float dotHalo = (1.0 - smoothstep(0.03, 0.22, d)) * 0.28;

        float ringMask = 0.0;
        if (uHasRing > 0.5) {
          float ring = 1.0 - smoothstep(0.018, 0.048, abs(d - 0.46));
          float tickV = (1.0 - smoothstep(0.014, 0.034, abs(p.x)))
                      * smoothstep(0.43, 0.45, abs(p.y))
                      * (1.0 - smoothstep(0.56, 0.60, abs(p.y)));
          float tickH = (1.0 - smoothstep(0.014, 0.034, abs(p.y)))
                      * smoothstep(0.43, 0.45, abs(p.x))
                      * (1.0 - smoothstep(0.56, 0.60, abs(p.x)));
          ringMask = clamp(ring * 0.92 + tickV * 0.85 + tickH * 0.85, 0.0, 1.0);
          float ringHalo = (1.0 - smoothstep(0.02, 0.14, abs(d - 0.46))) * 0.18;
          ringMask = max(ringMask, ringHalo);
        }

        float ret = clamp(dotCore + dotHalo + ringMask, 0.0, 1.0) * glassMask;

        // Multi-coated emerald-cyan anti-reflective lens sheen + subtle edge tint
        // Low-glare authentic NV-compatible reticle color shift when wearing GPNVG-18s!
        vec3 coat = vec3(0.06, 0.24, 0.28) * (0.14 + 0.24 * glassR * glassR);
        vec3 reticleCol = mix(uColor, vec3(0.42, 1.0, 0.68), uNvgMode);
        float bright = mix(uBrightness, 1.15, uNvgMode);
        float alpha = clamp(0.13 + ret * 0.87, 0.0, 1.0) * glassMask;
        vec3 col = coat + reticleCol * ret * bright;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function addMuzzleRig(group, zPos) {
  const flashGroup = new THREE.Group();
  flashGroup.position.set(0, 0.032, zPos);
  flashGroup.visible = false;

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd56b,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (let i = 0; i < 4; i++) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.058), flashMat);
    plane.rotation.z = (i * Math.PI) / 4;
    flashGroup.add(plane);
  }
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.20, 8), coreMat);
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = -0.08;
  flashGroup.add(cone);

  group.add(flashGroup);
  return flashGroup;
}

function attachHands(group, mats, lPos, rPos, lRot = [0.1, 0.3, 0.25], rRot = [0.22, 0, -0.08]) {
  const lHand = buildSculptedHand(mats, true);
  lHand.position.set(...lPos);
  lHand.rotation.set(...lRot);
  group.add(lHand);

  const rHand = buildSculptedHand(mats, false);
  rHand.position.set(...rPos);
  rHand.rotation.set(...rRot);
  group.add(rHand);

  return {
    lHand,
    lBasePos: lHand.position.clone(),
    lBaseRot: lHand.rotation.clone(),
    rHand,
  };
}

// =========================================================================
// 1. M4A1 SOPMOD II — 90+ Part Hard-Surface CAD Assault Carbine
// =========================================================================
export function buildCAD_M4A1(mats) {
  const g = new THREE.Group();

  // Beveled Extruded AR-15 Upper + Lower Receiver Profile!
  const receiverGeo = extrudeSideProfile([
    [-0.12, 0.058], [0.14, 0.058], [0.145, 0.008], [0.105, -0.005],
    [0.085, -0.042], [-0.01, -0.042], [-0.025, -0.052], [-0.095, -0.052],
    [-0.115, 0.004], [-0.125, 0.03],
  ], 0.044, 0.0035);
  addMesh(g, receiverGeo, mats.metal);

  // Brass deflector, forward assist plunger, ejection port dust cover & selector switch
  addMesh(g, new RoundedBoxGeometry(0.014, 0.016, 0.026, 2, 0.003), mats.darkMetal, 0.026, 0.032, 0.055);
  addMesh(g, new THREE.CylinderGeometry(0.007, 0.008, 0.034, 10), mats.darkMetal, 0.028, 0.018, 0.088, 1.35, 0, -0.35);
  addMesh(g, new RoundedBoxGeometry(0.006, 0.014, 0.068, 2, 0.0015), mats.darkMetal, 0.027, 0.006, -0.005, 0, 0, 0.35);
  addMesh(g, new RoundedBoxGeometry(0.010, 0.006, 0.020, 2, 0.001), mats.chrome, -0.026, -0.012, 0.062, 0, 0, 0.4);
  // T-Charging Handle latch at rear of upper receiver
  addMesh(g, new RoundedBoxGeometry(0.046, 0.010, 0.016, 2, 0.002), mats.tanAnodized, 0, 0.050, 0.142);

  // Free-Float Octagonal M-LOK Handguard with machined vent slots + Tan rail covers!
  addMesh(g, new THREE.CylinderGeometry(0.031, 0.031, 0.27, 8), mats.darkMetal, 0, 0.028, -0.26, Math.PI / 2, Math.PI / 8);
  for (let i = 0; i < 5; i++) {
    const z = -0.16 - i * 0.045;
    addMesh(g, new RoundedBoxGeometry(0.060, 0.010, 0.028, 2, 0.002), mats.tanAnodized, 0, 0.028, z);
    addMesh(g, new RoundedBoxGeometry(0.063, 0.005, 0.022, 1, 0.001), mats.polymer, 0, 0.012, z);
  }
  // Low-profile precision Picatinny top rail (sleek machined slots, zero chunky Lego teeth!)
  addMesh(g, new RoundedBoxGeometry(0.024, 0.006, 0.50, 2, 0.0015), mats.darkMetal, 0, 0.060, -0.12);
  for (let z = -0.35; z <= 0.11; z += 0.018) {
    addMesh(g, new RoundedBoxGeometry(0.027, 0.0036, 0.009, 1, 0.0008), mats.darkMetal, 0, 0.0638, z);
  }

  // Smooth Lathe-Machined Fluted Barrel + SureFire SOCOM556-RC2 Tactical Suppressor (thermal-glow capable!)
  const suppressorMat = mats.darkMetal.clone();
  suppressorMat.map = null; // Keep normalMap + roughnessMap without double-darkening camo color!
  const barrelGeo = latheAlongZ([
    [0.0125, -0.36], [0.0118, -0.425], [0.018, -0.436], [0.0225, -0.452],
    [0.0205, -0.464], [0.0215, -0.480], [0.0215, -0.618], [0.019, -0.635], [0.010, -0.635],
  ], 24);
  addMesh(g, barrelGeo, suppressorMat, 0, 0.030, 0);
  // Suppressor QD locking collar + slim machined heat-dissipation flutes
  addMesh(g, new THREE.CylinderGeometry(0.0238, 0.0228, 0.022, 20), mats.tanAnodized, 0, 0.030, -0.456, Math.PI / 2);
  addMesh(g, new THREE.CylinderGeometry(0.0220, 0.0220, 0.008, 20), mats.metal, 0, 0.030, -0.616, Math.PI / 2);
  for (let vz = -0.49; vz >= -0.595; vz -= 0.026) {
    addMesh(g, new THREE.TorusGeometry(0.0214, 0.0011, 8, 22), mats.polymer, 0, 0.030, vz);
  }
  // Left-Rail Mounted SureFire M600 Tactical Scout Flashlight!
  const wLight = new THREE.Group();
  wLight.position.set(-0.038, 0.028, -0.31);
  addMesh(wLight, new THREE.CylinderGeometry(0.011, 0.011, 0.11, 14), mats.darkMetal, 0, 0, 0, Math.PI / 2);
  addMesh(wLight, new THREE.CylinderGeometry(0.0155, 0.0125, 0.032, 16), mats.darkMetal, 0, 0, -0.068, Math.PI / 2);
  addMesh(wLight, new THREE.CircleGeometry(0.013, 14), mats.opticGlass, 0, 0, -0.085, 0, Math.PI);
  g.add(wLight);

  // Extruded Contoured Ergonomic Pistol Grip + Trigger Guard + Curved Trigger
  const gripGeo = extrudeSideProfile([
    [0.048, -0.038], [0.092, -0.038], [0.118, -0.128], [0.072, -0.135],
    [0.065, -0.095], [0.058, -0.070],
  ], 0.030, 0.004);
  addMesh(g, gripGeo, mats.polymer);
  // Trigger guard & curved trigger
  addMesh(g, new RoundedBoxGeometry(0.016, 0.006, 0.056, 2, 0.0015), mats.darkMetal, 0, -0.064, 0.025);
  addMesh(g, new THREE.CapsuleGeometry(0.003, 0.018, 4, 6), mats.chrome, 0, -0.048, 0.036, 0.35);

  // Sculpted Crane Buttstock + Buffer Tube
  addMesh(g, new THREE.CylinderGeometry(0.019, 0.019, 0.22, 16), mats.darkMetal, 0, 0.028, 0.23, Math.PI / 2);
  const stockGeo = extrudeSideProfile([
    [0.18, 0.052], [0.33, 0.054], [0.34, -0.064], [0.29, -0.062], [0.17, 0.005],
  ], 0.042, 0.005);
  addMesh(g, stockGeo, mats.tanAnodized);

  // Angled Tactical Foregrip (Magpul AFG)
  const afgGeo = extrudeSideProfile([
    [-0.19, -0.004], [-0.29, -0.004], [-0.30, -0.036], [-0.23, -0.044], [-0.18, -0.020],
  ], 0.032, 0.0035);
  addMesh(g, afgGeo, mats.tanAnodized);

  // Precision Chamfered-Arch EOTech EXPS3 Holographic Sight (sleek curved hood, side buttons, multi-coated lens!)
  const optic = new THREE.Group();
  optic.position.set(0, 0.102, -0.01);
  addMesh(optic, new RoundedBoxGeometry(0.048, 0.016, 0.088, 3, 0.004), mats.tanAnodized, 0, -0.026, 0);
  // Sleek arched hood frame via Torus arch + chamfered lower pillars
  addMesh(optic, new THREE.TorusGeometry(0.025, 0.0052, 12, 24, Math.PI), mats.tanAnodized, 0, 0.015, 0);
  addMesh(optic, new THREE.TorusGeometry(0.025, 0.0046, 10, 24, Math.PI), mats.darkMetal, 0, 0.015, -0.022);
  addMesh(optic, new RoundedBoxGeometry(0.009, 0.036, 0.056, 3, 0.003), mats.darkMetal, -0.024, -0.002, -0.006);
  addMesh(optic, new RoundedBoxGeometry(0.009, 0.036, 0.056, 3, 0.003), mats.darkMetal, 0.024, -0.002, -0.006);
  addMesh(optic, new RoundedBoxGeometry(0.044, 0.007, 0.046, 2, 0.003), mats.tanAnodized, 0, 0.041, -0.010);
  // Front battery housing + side brightness tactile buttons
  addMesh(optic, new THREE.CylinderGeometry(0.011, 0.011, 0.038, 16), mats.tanAnodized, 0, -0.014, -0.044, 0, 0, Math.PI / 2);
  addMesh(optic, new THREE.CylinderGeometry(0.004, 0.004, 0.006, 10), mats.chrome, -0.028, -0.006, 0.012, 0, 0, Math.PI / 2);
  // True Parallax Optical-Infinity Holographic EOTech EXPS3 Lens!
  const holoMat = createHoloOpticMaterial(0xff3338, true);
  addMesh(optic, new THREE.CircleGeometry(0.0225, 28), holoMat, 0, 0.012, -0.004);
  g.add(optic);

  // Side PEQ-15 Tactical Laser Illuminator + Visible IR Laser Beam (blazes vividly in NVG mode!)
  const peq = new THREE.Group();
  peq.position.set(0.036, 0.038, -0.29);
  addMesh(peq, new RoundedBoxGeometry(0.032, 0.026, 0.088, 3, 0.004), mats.tanAnodized);
  addMesh(peq, new THREE.CylinderGeometry(0.006, 0.006, 0.018, 12), mats.darkMetal, 0.006, 0.003, -0.046, Math.PI / 2);
  addMesh(peq, new THREE.SphereGeometry(0.0032, 8, 8), mats.glowGreen, 0.008, 0.008, 0.044);
  const laserMat = new THREE.MeshBasicMaterial({
    color: 0x6dffaa,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const irLaser = addMesh(peq, new THREE.CylinderGeometry(0.0011, 0.0013, 3.2, 6), laserMat, 0.006, 0.003, -1.65, Math.PI / 2);
  g.add(peq);

  // Animated Chrome Bolt Carrier
  const bolt = addMesh(g, new RoundedBoxGeometry(0.010, 0.020, 0.072, 2, 0.002), mats.chrome, 0.024, 0.028, -0.005);

  // Curved Windowed PMAG Magazine with visible brass cartridges inside!
  const mag = new THREE.Group();
  mag.position.set(0, -0.105, -0.055);
  const magGeo = extrudeSideProfile([
    [-0.032, 0.075], [0.030, 0.075], [0.022, -0.01], [0.006, -0.075],
    [-0.054, -0.068], [-0.038, -0.005],
  ], 0.026, 0.003);
  addMesh(mag, magGeo, mats.tanAnodized);
  // Ammo window showing golden 5.56 brass rounds (depletes dynamically as rounds are fired!)
  addMesh(mag, new RoundedBoxGeometry(0.028, 0.046, 0.016, 1, 0.001), mats.darkMetal, 0, -0.012, -0.004, -0.18);
  const magBullets = [];
  for (let b = 0; b < 4; b++) {
    const bulletMesh = addMesh(mag, new THREE.CylinderGeometry(0.0035, 0.0035, 0.029, 8), mats.brass, 0, -0.028 + b * 0.010, -0.006, 0, 0, Math.PI / 2);
    magBullets.push(bulletMesh);
  }
  addMesh(mag, new RoundedBoxGeometry(0.032, 0.018, 0.066, 2, 0.003), mats.darkMetal, 0, -0.076, -0.022, -0.18);
  g.add(mag);

  // Clear tactical C-clamp left hand grip cradling handguard (knuckle guard + watch visible in 1st person!)
  const arms = attachHands(g, mats, [-0.026, -0.002, -0.255], [0.012, -0.088, 0.085], [0.06, 0.18, 0.58], [0.22, 0, -0.08]);
  const flash = addMuzzleRig(g, -0.64);
  mergeGroupMeshes(g, new Set([bolt, mag, flash, arms.lHand, arms.rHand, irLaser]));
  mergeGroupMeshes(mag, new Set(magBullets));

  return { group: g, mag, magBasePos: mag.position.clone(), magBullets, bolt, boltBaseZ: bolt.position.z, suppressorMat, holoMat, flash, arms, irLaser, ejectPos: new THREE.Vector3(0.046, 0.03, -0.01) };
}

// =========================================================================
// 2. MP7A2 "GHOST" — High-Detail Compact Tactical PDW/SMG
// =========================================================================
export function buildCAD_MP7(mats) {
  const g = new THREE.Group();

  const bodyGeo = extrudeSideProfile([
    [-0.16, 0.062], [0.12, 0.062], [0.13, 0.005], [0.09, -0.022],
    [-0.14, -0.022], [-0.165, 0.012],
  ], 0.042, 0.004);
  addMesh(g, bodyGeo, mats.polymer);
  addMesh(g, new RoundedBoxGeometry(0.048, 0.028, 0.27, 3, 0.004), mats.metal, 0, 0.048, -0.02);
  // Subtle machined side rail detail (grounded realism — no neon strip)
  addMesh(g, new RoundedBoxGeometry(0.050, 0.006, 0.13, 1, 0.001), mats.darkMetal, 0, 0.046, -0.03);

  // Compact side-rail PEQ-15 IR laser for MP7A2-S night raids
  const peqMp7 = new THREE.Group();
  peqMp7.position.set(0.028, 0.036, -0.10);
  addMesh(peqMp7, new RoundedBoxGeometry(0.022, 0.020, 0.068, 2, 0.003), mats.darkMetal);
  const mp7LaserMat = new THREE.MeshBasicMaterial({
    color: 0x6dffaa,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const irLaser = addMesh(peqMp7, new THREE.CylinderGeometry(0.0011, 0.0013, 3.0, 6), mp7LaserMat, 0.004, 0.002, -1.55, Math.PI / 2);
  g.add(peqMp7);

  // Picatinny rail teeth
  for (let z = -0.16; z <= 0.10; z += 0.022) {
    addMesh(g, new RoundedBoxGeometry(0.026, 0.006, 0.011, 1, 0.001), mats.darkMetal, 0, 0.066, z);
  }

  // Machined Tactical Suppressor (LatheGeometry with knurled locking ring, thermal-glow capable!)
  const suppressorMat = mats.darkMetal.clone();
  suppressorMat.map = null; // Keep normalMap + roughnessMap without double-darkening camo color!
  const suppGeo = latheAlongZ([
    [0.015, -0.16], [0.020, -0.17], [0.020, -0.19], [0.018, -0.195],
    [0.018, -0.36], [0.015, -0.37], [0.008, -0.37],
  ], 22);
  addMesh(g, suppGeo, suppressorMat, 0, 0.024, 0);

  // Pistol grip & fold-down vertical foregrip
  const gripGeo = extrudeSideProfile([
    [0.02, -0.018], [0.07, -0.018], [0.088, -0.125], [0.040, -0.125],
  ], 0.030, 0.004);
  addMesh(g, gripGeo, mats.polymer);
  addMesh(g, new THREE.CylinderGeometry(0.015, 0.013, 0.095, 14), mats.polymer, 0, -0.062, -0.135, -0.14);

  // Compact Reflex Sight with beveled curved hood & cyan reticle
  const optic = new THREE.Group();
  optic.position.set(0, 0.104, -0.01);
  addMesh(optic, new RoundedBoxGeometry(0.042, 0.014, 0.062, 3, 0.003), mats.darkMetal, 0, -0.026, 0);
  addMesh(optic, new THREE.TorusGeometry(0.021, 0.0042, 10, 24, Math.PI * 1.15), mats.darkMetal, 0, 0.004, 0, 0, 0, -0.24);
  const holoMat = createHoloOpticMaterial(0x2eeeff, false);
  addMesh(optic, new THREE.CircleGeometry(0.0205, 24), holoMat, 0, 0.004, 0);
  g.add(optic);

  const bolt = addMesh(g, new RoundedBoxGeometry(0.010, 0.018, 0.054, 2, 0.002), mats.chrome, 0.024, 0.048, -0.03);
  const mag = new THREE.Group();
  mag.position.set(0, -0.12, 0.055);
  addMesh(mag, new RoundedBoxGeometry(0.024, 0.16, 0.036, 2, 0.003), mats.darkMetal, 0, 0, 0, 0.15);
  g.add(mag);

  const arms = attachHands(g, mats, [-0.028, -0.055, -0.145], [0.012, -0.080, 0.065]);
  const flash = addMuzzleRig(g, -0.40);
  mergeGroupMeshes(g, new Set([bolt, mag, flash, arms.lHand, arms.rHand, irLaser]));
  return { group: g, mag, magBasePos: mag.position.clone(), bolt, boltBaseZ: bolt.position.z, suppressorMat, holoMat, flash, arms, irLaser, ejectPos: new THREE.Vector3(0.04, 0.046, -0.02) };
}

// =========================================================================
// 3. R870 "DRAGONBREATH" — Heavy Tactical Pump Shotgun
// =========================================================================
export function buildCAD_R870(mats) {
  const g = new THREE.Group();

  // Beveled Heavy Steel Receiver
  const recGeo = extrudeSideProfile([
    [-0.12, 0.058], [0.12, 0.058], [0.13, 0.002], [0.09, -0.028], [-0.11, -0.028], [-0.125, 0.010],
  ], 0.048, 0.005);
  addMesh(g, recGeo, mats.metal);

  // Heavy 12-Gauge Barrel + Breacher Choke + Underbarrel Tube Magazine (LatheGeometry!)
  const barrelGeo = latheAlongZ([
    [0.018, -0.11], [0.017, -0.52], [0.022, -0.53], [0.022, -0.59], [0.014, -0.59],
  ], 22);
  addMesh(g, barrelGeo, mats.darkMetal, 0, 0.040, 0);
  addMesh(g, new THREE.CylinderGeometry(0.015, 0.015, 0.43, 18), mats.metal, 0, 0.004, -0.32, Math.PI / 2);
  // Perforated Barrel Heat Shield
  addMesh(g, new THREE.CylinderGeometry(0.022, 0.022, 0.28, 16, 1, true, -Math.PI * 0.65, Math.PI * 1.3), mats.darkMetal, 0, 0.041, -0.28, Math.PI / 2);

  // Side Saddle Carrier with 5 Glowing Dragonbreath 12-Gauge Shells + Brass Heads!
  const shellRed = new THREE.MeshStandardMaterial({ color: 0xc92a1e, emissive: 0x450d00, roughness: 0.35 });
  addMesh(g, new RoundedBoxGeometry(0.010, 0.036, 0.145, 2, 0.002), mats.polymer, -0.029, 0.016, -0.01);
  for (let i = 0; i < 5; i++) {
    const sz = -0.064 + i * 0.027;
    addMesh(g, new THREE.CylinderGeometry(0.009, 0.009, 0.044, 12), shellRed, -0.036, 0.016, sz);
    addMesh(g, new THREE.CylinderGeometry(0.0095, 0.0095, 0.013, 12), mats.brass, -0.036, -0.006, sz);
  }

  // Ghost Ring Tritium Sight + Front Fiber Blade
  addMesh(g, new THREE.TorusGeometry(0.014, 0.0028, 10, 20), mats.darkMetal, 0, 0.088, 0.03);
  addMesh(g, new THREE.SphereGeometry(0.0038, 10, 10), mats.glowAmber, 0, 0.088, -0.55);

  // Ergonomic Tactical Stock & Grip
  const stockGeo = extrudeSideProfile([
    [0.10, 0.044], [0.32, 0.025], [0.33, -0.085], [0.27, -0.082], [0.11, -0.025],
  ], 0.040, 0.005);
  addMesh(g, stockGeo, mats.polymer);
  const gripGeo = extrudeSideProfile([
    [0.05, -0.022], [0.095, -0.022], [0.125, -0.125], [0.075, -0.130],
  ], 0.032, 0.004);
  addMesh(g, gripGeo, mats.polymer);

  // Ribbed Pump Forend (animates back & forth with left hand!)
  const pump = new THREE.Group();
  pump.position.set(0, 0.002, -0.27);
  addMesh(pump, new THREE.CylinderGeometry(0.028, 0.028, 0.18, 16), mats.polymer, 0, 0, 0, Math.PI / 2);
  for (let rz = -0.065; rz <= 0.065; rz += 0.022) {
    addMesh(pump, new THREE.TorusGeometry(0.028, 0.0035, 8, 16), mats.darkMetal, 0, 0, rz);
  }
  g.add(pump);

  const bolt = addMesh(g, new RoundedBoxGeometry(0.010, 0.026, 0.082, 2, 0.002), mats.chrome, 0.026, 0.024, -0.01);
  const mag = new THREE.Group();
  mag.position.set(0, -0.055, -0.04);
  g.add(mag);

  const arms = attachHands(g, mats, [-0.026, -0.045, -0.27], [0.014, -0.082, 0.09]);
  const flash = addMuzzleRig(g, -0.61);
  mergeGroupMeshes(g, new Set([bolt, mag, pump, flash, arms.lHand, arms.rHand]));
  mergeGroupMeshes(pump);
  return { group: g, mag, magBasePos: mag.position.clone(), bolt, boltBaseZ: bolt.position.z, pump, pumpBaseZ: pump.position.z, flash, arms, ejectPos: new THREE.Vector3(0.048, 0.026, -0.01) };
}

// =========================================================================
// 4. AX-50 "REAPER" — Anti-Materiel .50 BMG Precision Sniper Rifle
// =========================================================================
export function buildCAD_AX50(mats) {
  const g = new THREE.Group();

  // Machined Precision Chassis (Tan Anodized Aluminum)
  const chassisGeo = extrudeSideProfile([
    [-0.28, 0.046], [0.14, 0.046], [0.15, -0.022], [-0.26, -0.022], [-0.29, 0.012],
  ], 0.046, 0.004);
  addMesh(g, chassisGeo, mats.tanAnodized);
  addMesh(g, new RoundedBoxGeometry(0.044, 0.036, 0.34, 3, 0.004), mats.darkMetal, 0, 0.050, -0.04);

  // Heavy Lathe-Turned Free-Float Barrel + Giant Tank-Style .50 BMG Muzzle Brake!
  const barrelGeo = latheAlongZ([
    [0.020, -0.20], [0.017, -0.45], [0.015, -0.74], [0.019, -0.745],
  ], 24);
  addMesh(g, barrelGeo, mats.darkMetal, 0, 0.044, 0);
  // Multi-chamber rectangular .50 BMG muzzle brake
  addMesh(g, new RoundedBoxGeometry(0.048, 0.038, 0.105, 3, 0.004), mats.metal, 0, 0.044, -0.79);
  for (let bz = -0.76; bz >= -0.82; bz -= 0.028) {
    addMesh(g, new THREE.BoxGeometry(0.052, 0.022, 0.014), mats.polymer, 0, 0.044, bz);
  }

  // High-Magnification Precision Sniper Scope (LatheGeometry stepped tube + dual rings + elevation/windage turrets!)
  const scopeGeo = latheAlongZ([
    [0.025, 0.11], [0.025, 0.05], [0.018, 0.03], [0.018, -0.14],
    [0.028, -0.19], [0.031, -0.26], [0.027, -0.26],
  ], 24);
  addMesh(g, scopeGeo, mats.darkMetal, 0, 0.112, 0);
  // Scope mounting rings + adjustment turrets
  addMesh(g, new THREE.CylinderGeometry(0.022, 0.022, 0.024, 16), mats.metal, 0, 0.112, -0.10, Math.PI / 2);
  addMesh(g, new THREE.CylinderGeometry(0.022, 0.022, 0.024, 16), mats.metal, 0, 0.112, 0.01, Math.PI / 2);
  addMesh(g, new THREE.CylinderGeometry(0.011, 0.011, 0.022, 14), mats.tanAnodized, 0, 0.138, -0.045);
  addMesh(g, new THREE.CylinderGeometry(0.010, 0.010, 0.022, 14), mats.tanAnodized, 0.025, 0.112, -0.045, 0, 0, Math.PI / 2);
  addMesh(g, new THREE.CircleGeometry(0.023, 20), mats.opticGlass, 0, 0.112, 0.112);

  // Skeletonized Precision Sniper Stock + Cheek Riser
  const stockGeo = extrudeSideProfile([
    [0.14, 0.048], [0.35, 0.048], [0.36, -0.070], [0.31, -0.070], [0.27, -0.020], [0.14, -0.020],
  ], 0.036, 0.004);
  addMesh(g, stockGeo, mats.tanAnodized);
  addMesh(g, new RoundedBoxGeometry(0.042, 0.020, 0.11, 3, 0.006), mats.polymer, 0, 0.058, 0.24);
  // Folded heavy bipod legs
  for (const bx of [-0.036, 0.036]) {
    addMesh(g, new THREE.CylinderGeometry(0.008, 0.008, 0.24, 10), mats.darkMetal, bx, -0.008, -0.35, Math.PI / 2);
  }
  const gripGeo = extrudeSideProfile([
    [0.05, -0.022], [0.095, -0.022], [0.118, -0.125], [0.070, -0.128],
  ], 0.032, 0.004);
  addMesh(g, gripGeo, mats.polymer);

  // Oversized Tactical Bolt Handle + Ball Knob
  const bolt = new THREE.Group();
  bolt.position.set(0.034, 0.048, 0.035);
  addMesh(bolt, new THREE.CylinderGeometry(0.0055, 0.0055, 0.048, 10), mats.chrome, 0.014, 0, 0, 0, 0, Math.PI / 2);
  addMesh(bolt, new THREE.SphereGeometry(0.011, 12, 10), mats.darkMetal, 0.038, -0.006, 0);
  g.add(bolt);

  const mag = new THREE.Group();
  mag.position.set(0, -0.072, -0.055);
  addMesh(mag, new RoundedBoxGeometry(0.036, 0.115, 0.092, 2, 0.003), mats.darkMetal);
  g.add(mag);

  const arms = attachHands(g, mats, [-0.032, -0.052, -0.25], [0.014, -0.082, 0.09]);
  const flash = addMuzzleRig(g, -0.86);
  mergeGroupMeshes(g, new Set([bolt, mag, flash, arms.lHand, arms.rHand]));
  mergeGroupMeshes(bolt);
  return { group: g, mag, magBasePos: mag.position.clone(), bolt, boltBaseZ: bolt.position.z, flash, arms, ejectPos: new THREE.Vector3(0.052, 0.05, 0.01) };
}

// =========================================================================
// 5. DESERT EAGLE .50 AE — Brushed Chrome Iconic Hand Cannon
// =========================================================================
export function buildCAD_Deagle(mats) {
  const g = new THREE.Group();

  // Iconic Angled Frame + Ergonomic Gripped Lower
  const frameGeo = extrudeSideProfile([
    [-0.17, 0.028], [0.075, 0.028], [0.088, -0.018], [0.058, -0.118],
    [0.008, -0.115], [0.022, -0.022], [-0.04, -0.022], [-0.17, 0.002],
  ], 0.032, 0.0035);
  addMesh(g, frameGeo, mats.darkMetal);
  // Rubberized Hogue side grip panels
  addMesh(g, new RoundedBoxGeometry(0.038, 0.082, 0.048, 3, 0.006), mats.polymer, 0, -0.068, 0.044, 0.26);

  // Iconic Triangular Fixed Barrel Shroud (Polished Chrome!)
  const barrelGeo = extrudeSideProfile([
    [-0.185, 0.066], [-0.05, 0.066], [-0.05, 0.026], [-0.185, 0.026],
  ], 0.034, 0.004);
  addMesh(g, barrelGeo, mats.chrome);
  // Top Picatinny weaver rail on barrel
  for (let z = -0.17; z <= -0.07; z += 0.022) {
    addMesh(g, new RoundedBoxGeometry(0.020, 0.005, 0.010, 1, 0.001), mats.darkMetal, 0, 0.070, z);
  }
  // Muzzle bore opening
  addMesh(g, new THREE.CylinderGeometry(0.009, 0.009, 0.012, 14), mats.polymer, 0, 0.046, -0.188, Math.PI / 2);

  // Heavy Blowback Chrome Slide + Rear Serrations + Glowing Tritium 3-Dot Iron Sights!
  const slide = new THREE.Group();
  slide.position.set(0, 0.046, 0.008);
  addMesh(slide, new RoundedBoxGeometry(0.040, 0.042, 0.145, 3, 0.004), mats.chrome);
  for (let sz = 0.03; sz <= 0.062; sz += 0.008) {
    addMesh(slide, new THREE.BoxGeometry(0.042, 0.026, 0.003), mats.darkMetal, 0, 0, sz);
  }
  // Glowing tritium night sights!
  addMesh(slide, new THREE.SphereGeometry(0.0032, 8, 8), mats.glowGreen, -0.010, 0.025, 0.068);
  addMesh(slide, new THREE.SphereGeometry(0.0032, 8, 8), mats.glowGreen, 0.010, 0.025, 0.068);
  addMesh(g, new THREE.SphereGeometry(0.0036, 8, 8), mats.glowAmber, 0, 0.073, -0.175);
  g.add(slide);

  const mag = new THREE.Group();
  mag.position.set(0, -0.072, 0.045);
  addMesh(mag, new RoundedBoxGeometry(0.024, 0.105, 0.040, 2, 0.003), mats.chrome, 0, 0, 0, 0.25);
  g.add(mag);

  const arms = attachHands(g, mats, [-0.024, -0.068, 0.032], [0.020, -0.068, 0.045], [0.18, 0.25, 0.18], [0.22, -0.15, -0.1]);
  const flash = addMuzzleRig(g, -0.22);
  mergeGroupMeshes(g, new Set([slide, mag, flash, arms.lHand, arms.rHand]));
  mergeGroupMeshes(slide);
  return { group: g, mag, magBasePos: mag.position.clone(), bolt: slide, boltBaseZ: slide.position.z, flash, arms, ejectPos: new THREE.Vector3(0.036, 0.06, -0.01) };
}

// =========================================================================
// HIGH-DETAIL ACTION PROPS (Tactical Tanto Knife, M67 Grenade, SAPI Armor Plate!)
// =========================================================================
export function buildCAD_ActionProps(mats) {
  // 1. Sculpted Tanto Combat Knife + Articulated Right Hand + Kinetic Arc
  const knifeRig = new THREE.Group();
  knifeRig.visible = false;
  const kHand = buildSculptedHand(mats, false);
  knifeRig.add(kHand);
  // Paracord handle + finger guard + beveled Tanto serrated blade!
  addMesh(kHand, new RoundedBoxGeometry(0.022, 0.030, 0.105, 3, 0.005), mats.polymer, 0, 0.008, -0.03);
  addMesh(kHand, new RoundedBoxGeometry(0.046, 0.010, 0.014, 2, 0.002), mats.darkMetal, 0, 0.010, -0.086);
  const bladeGeo = extrudeSideProfile([
    [-0.088, 0.030], [-0.285, 0.032], [-0.335, 0.006], [-0.280, -0.008], [-0.088, -0.004],
  ], 0.005, 0.0018);
  addMesh(kHand, bladeGeo, mats.chrome, 0, 0.004, 0);
  addMesh(kHand, new THREE.BoxGeometry(0.006, 0.005, 0.20), mats.darkMetal, 0, -0.003, -0.195);
  const knifeArc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.08),
    new THREE.MeshBasicMaterial({
      color: 0xdce6f2,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  knifeArc.position.set(-0.08, 0.02, -0.25);
  knifeArc.rotation.y = 0.4;
  kHand.add(knifeArc);

  // 2. Lathe-Sculpted M67 Ribbed Fragmentation Grenade + Lever Spoon + Cotter Ring + Left Hand
  const grenadeRig = new THREE.Group();
  grenadeRig.visible = false;
  const gHand = buildSculptedHand(mats, true);
  gHand.position.set(0, -0.035, 0.03);
  grenadeRig.add(gHand);
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x3b4d37, roughness: 0.55, metalness: 0.35 });
  addMesh(grenadeRig, new THREE.SphereGeometry(0.046, 18, 14), oliveMat, 0, 0.028, -0.01);
  // Fuse neck + spoon handle
  addMesh(grenadeRig, new THREE.CylinderGeometry(0.014, 0.017, 0.032, 14), mats.darkMetal, 0, 0.076, -0.01);
  addMesh(grenadeRig, new RoundedBoxGeometry(0.014, 0.068, 0.010, 2, 0.002), mats.tanAnodized, -0.044, 0.046, -0.01, 0, 0, 0.38);
  const grenadePin = addMesh(grenadeRig, new THREE.TorusGeometry(0.018, 0.0032, 10, 20), mats.chrome, 0.026, 0.082, -0.01);
  addMesh(grenadeRig, new THREE.SphereGeometry(0.007, 10, 10), mats.glowRed, 0, 0.056, -0.048);

  // 3. Beveled Hexagonal SAPI Ceramic Ballistic Armor Plate + Left Hand!
  const plateRig = new THREE.Group();
  plateRig.visible = false;
  const plateShape = new THREE.Shape();
  plateShape.moveTo(-0.072, 0.132);
  plateShape.lineTo(0.072, 0.132);
  plateShape.lineTo(0.112, 0.076);
  plateShape.lineTo(0.112, -0.132);
  plateShape.lineTo(-0.112, -0.132);
  plateShape.lineTo(-0.112, 0.076);
  plateShape.closePath();
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.020,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  plateGeo.translate(0, 0, -0.01);
  addMesh(plateRig, plateGeo, mats.polymer);
  // Subtle matte white stencil stripes on ceramic SAPI plate (no sci-fi cyan glow!)
  addMesh(plateRig, new RoundedBoxGeometry(0.14, 0.012, 0.026, 2, 0.002), mats.tanAnodized, 0, 0.058, 0);
  addMesh(plateRig, new RoundedBoxGeometry(0.085, 0.009, 0.026, 2, 0.002), mats.darkMetal, 0, 0.028, 0);
  const pHand = buildSculptedHand(mats, true);
  pHand.position.set(-0.095, 0.095, 0.032);
  pHand.rotation.set(0.25, 0.35, -0.35);
  plateRig.add(pHand);

  // 4. Hands-On C4 Breach Satchel Charge + Blinking Red Detonator LED + Left Hand!
  const c4Rig = new THREE.Group();
  c4Rig.visible = false;
  const c4Body = new THREE.MeshStandardMaterial({ color: 0x4b5145, roughness: 0.78, metalness: 0.12 });
  addMesh(c4Rig, new RoundedBoxGeometry(0.14, 0.062, 0.095, 3, 0.008), c4Body, 0, 0, 0);
  addMesh(c4Rig, new RoundedBoxGeometry(0.048, 0.022, 0.052, 2, 0.004), mats.darkMetal, 0.025, 0.036, 0.0);
  const c4Led = addMesh(c4Rig, new THREE.SphereGeometry(0.008, 8, 8), mats.glowRed, 0.032, 0.049, 0.012);
  addMesh(c4Rig, new THREE.CylinderGeometry(0.004, 0.004, 0.09, 6), mats.tanAnodized, -0.035, 0.036, -0.01, 0, 0, Math.PI / 2);
  const c4Hand = buildSculptedHand(mats, true);
  c4Hand.position.set(-0.065, -0.012, 0.055);
  c4Hand.rotation.set(0.2, 0.25, -0.18);
  c4Rig.add(c4Hand);

  // 5. Left Tactile Gloved Interaction Hand (NVG Flip-Down, Door Peek Nudge & Breaker Throw!)
  const interactHandRig = new THREE.Group();
  interactHandRig.visible = false;
  const iHand = buildSculptedHand(mats, true);
  interactHandRig.add(iHand);

  return { knifeRig, knifeArc, grenadeRig, grenadePin, plateRig, c4Rig, c4Led, interactHandRig };
}
