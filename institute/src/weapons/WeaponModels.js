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
  // True optical-infinity parallax holographic reticle shader (zero matrix inversion, valid edge0<edge1 smoothsteps!)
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

  // These profiles specify signed local Z, whereas the shared helper consumes -Z.
  const m4Profile = (points, width, bevel) => {
    const geo = extrudeSideProfile(points.map(([z,y]) => [-z,y]), width, bevel);
    // Keep brushing and polymer grain in physical scale on both face and bevel.
    const {position, normal, uv} = geo.attributes;
    for (let i=0; i<position.count; i++) {
      const x = Math.abs(normal.getX(i)), y = Math.abs(normal.getY(i)), z = Math.abs(normal.getZ(i));
      const u = z > Math.max(x,y) ? position.getX(i) : position.getZ(i);
      const v = y > Math.max(x,z) ? position.getX(i) : position.getY(i);
      uv.setXY(i, u * 4.6, v * 4.6);
    }
    return geo;
  };
  const finish = new THREE.MeshStandardMaterial({ color:0x494e51, metalness:.54, roughness:.44 });
  const rubber = new THREE.MeshStandardMaterial({
    color:0x262c30, roughness:.74, normalMap:mats.polymer.normalMap, normalScale:new THREE.Vector2(.13,.13),
  });

  // Beveled Extruded AR-15 Upper + Lower Receiver Profile!
  const receiverGeo = m4Profile([
    [-0.12, 0.058], [0.14, 0.058], [0.145, 0.008], [0.105, -0.005],
    [0.085, -0.042], [-0.01, -0.042], [-0.025, -0.052], [-0.095, -0.052],
    [-0.115, 0.004], [-0.125, 0.03],
  ], 0.044, 0.0035);
  addMesh(g, receiverGeo, mats.metal);
  // Recessed left-side identity plate. All markings are original.
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle='#1e2326';
    ctx.fillRect(0,0,384,128);
    ctx.fillStyle='#aaa995';
    ctx.font='bold 38px monospace';
    ctx.fillText('MK 04   /   27',14,53);
    ctx.font='24px monospace';
    ctx.fillText('CW  0317   •   04-B',14,101);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.MeshStandardMaterial({map, roughness:.64});
    addMesh(g,new THREE.PlaneGeometry(.074,.0247),label,-.0257,.009,-.012,0,-Math.PI/2);
  }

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
  const gripGeo = m4Profile([
    [0.048, -0.038], [0.092, -0.038], [0.118, -0.128], [0.072, -0.135],
    [0.065, -0.095], [0.058, -0.070],
  ], 0.030, 0.004);
  addMesh(g, gripGeo, rubber);
  // Trigger guard & curved trigger
  addMesh(g, new RoundedBoxGeometry(0.016, 0.006, 0.056, 2, 0.0015), mats.darkMetal, 0, -0.064, 0.025);
  addMesh(g, new THREE.CapsuleGeometry(0.003, 0.018, 4, 6), mats.chrome, 0, -0.048, 0.036, 0.35);

  // Sculpted Crane Buttstock + Buffer Tube
  addMesh(g, new THREE.CylinderGeometry(0.019, 0.019, 0.22, 16), mats.darkMetal, 0, 0.028, 0.23, Math.PI / 2);
  const stockGeo = m4Profile([
    [0.18, 0.052], [0.33, 0.054], [0.34, -0.064], [0.29, -0.062], [0.17, 0.005],
  ], 0.042, 0.005);
  addMesh(g, stockGeo, rubber);
  addMesh(g, new RoundedBoxGeometry(.050,.028,.126,2,.008), rubber,0,.041,.252);
  for(const side of [-1,1]) {
    addMesh(g, new RoundedBoxGeometry(.006,.027,.091,1,.002), finish,side*.022,.006,.271);
    for(let i=0;i<5;i++)
      addMesh(g,new RoundedBoxGeometry(.004,.022,.006,1,.001),rubber,side*.025,.006,.246+i*.014,-.28);
  }

  // Angled Tactical Foregrip (Magpul AFG)
  const afgGeo = m4Profile([
    [-0.19, -0.004], [-0.29, -0.004], [-0.30, -0.036], [-0.23, -0.044], [-0.18, -0.020],
  ], 0.032, 0.0035);
  addMesh(g, afgGeo, rubber);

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
  // Recessed side adjuster, protective battery cap, twin locking screws.
  addMesh(optic,new RoundedBoxGeometry(.007,.026,.048,2,.003),finish,-.029,-.002,-.006);
  for (const z of [-.020,.007]) {
    addMesh(optic,new THREE.CylinderGeometry(.0055,.0055,.004,12),mats.darkMetal,-.033,-.002,z,0,0,Math.PI/2);
    addMesh(optic,new THREE.BoxGeometry(.001,.0013,.007),finish,-.035,-.002,z,.5);
  }
  for (const x of [-.013,.013]) {
    addMesh(optic,new THREE.CylinderGeometry(.0045,.0045,.005,12),finish,x,-.026,.044,Math.PI/2);
    addMesh(optic,new THREE.BoxGeometry(.006,.0013,.001),mats.darkMetal,x,-.026,.047,0,0,.77);
  }
  addMesh(g,new RoundedBoxGeometry(.008,.013,.184,2,.002),finish,-.023,.034,.014);
  for(let i=0;i<9;i++) {
    addMesh(g,new THREE.BoxGeometry(.003,.011,.003),mats.darkMetal,-.027,.034,.09-i*.007);
  }
  for(const z of [.098,-.085]) {
    addMesh(g,new THREE.CylinderGeometry(.0058,.0058,.006,12),finish,-.025,-.002,z,0,0,Math.PI/2);
  }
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
  const magGeo = m4Profile([
    [-0.032, 0.075], [0.030, 0.075], [0.022, -0.01], [0.006, -0.075],
    [-0.054, -0.068], [-0.038, -0.005],
  ], 0.026, 0.003);
  addMesh(mag, magGeo, rubber);
  for(const side of [-1,1]) {
    for(const z of [-.033,.009])
      addMesh(mag,new RoundedBoxGeometry(.004,.11,.006,1,.001),rubber,side*.016,-.008,z,.21);
    for(const y of [-.055,-.033,.024])
      addMesh(mag,new RoundedBoxGeometry(.005,.005,.054,1,.001),finish,side*.016,y,-.011+y*.21);
  }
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

  const supportWrist = new THREE.Vector3(-.084,-.034,-.222);
  const firingWrist = new THREE.Vector3(.034,-.090,.158);
  return { group: g, supportWrist, firingWrist, mag, magBasePos: mag.position.clone(), magBullets, bolt, boltBaseZ: bolt.position.z, suppressorMat, holoMat, flash, arms, irLaser, ejectPos: new THREE.Vector3(0.046, 0.03, -0.01) };
}
