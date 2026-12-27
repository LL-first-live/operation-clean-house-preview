import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGroupMeshes } from '../engine/MeshMerge.js';

// =========================================================================
// OPERATION CLEAN HOUSE — AIRTIGHT 5-ZONE LONDON GEORGIAN COMPOUND
// =========================================================================
// Shell (always visible): Outer 3-story brick walls, Front Door #27, Cellar Gate
// Zones (cullable):       OUTDOORS (street, neighbor facades, cellar areaway, rain)
//                         B1       (cellar, boiler room, smuggling vault, backup breaker)
//                         F1       (foyer, parlor living, dining, kitchen & pantry)
//                         F2       (corridor, study, bedroom + ambush, bath, radio/IED)
//                         F3       (C4 armored war room, hostage annex, stormy rooftop)
export class SafehouseArena {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;

    this.group = new THREE.Group();
    this.group.visible = true;
    this.scene.add(this.group);

    // Outer building shell & primary entry doors NEVER vanish during zone culling!
    this.shellGroup = new THREE.Group();
    this.group.add(this.shellGroup);

    this.zoneGroups = {
      OUTDOORS: new THREE.Group(),
      B1: new THREE.Group(),
      F1: new THREE.Group(),
      F2: new THREE.Group(),
      F3: new THREE.Group(),
    };
    for (const zg of Object.values(this.zoneGroups)) this.group.add(zg);

    this.colliders = [];
    this.ramps = [];
    this.worldMeshes = [];
    this.occluderMeshes = [];
    this.doorMeshes = [];
    this.lightMeshes = [];
    this.glassMeshes = [];
    this.breakableMeshes = [];
    this.barrels = [];
    this.barrelMeshes = [];
    this.pickups = [];
    this.radarBlocks = [];

    // Audit metadata for automated grounding / wall-mount / overlap verification
    this.auditLights = [];
    this.auditExtinguishers = [];
    this.auditTables = [];
    this.auditWallProps = [];

    // Reusable raycaster for LOS-checked interactable prompts
    this._interactRay = new THREE.Raycaster();
    this._interactDir = new THREE.Vector3();
    this._interactBlockers = [];

    // Fixed 6-PointLight Dynamic Pool
    this.virtualLights = [];
    this.lightPool = [];
    for (let i = 0; i < 6; i++) {
      const pl = new THREE.PointLight(0xffcf94, 0, 14, 1.45);
      pl.castShadow = false;
      this.group.add(pl);
      this.lightPool.push(pl);
    }
    this._reflFrame = 0;
    this._reflHasRendered = false;

    this.doors = [];
    this.shootableLights = [];
    this.glassPanes = [];
    this.facadeWindows = [];
    this.extinguishers = [];
    this.breakableProps = [];
    this.tvLight = null;
    this.tvScreenMat = null;
    this.tvAlive = true;
    this.tvScreenMesh = null;
    this.flickerTube = null;
    this.intelTerminal = null;
    this.intelSecured = false;
    this.storyClue1F = null;
    this.clue1Found = false;
    this.iedBomb = null;
    this.breachDoor = null;
    this.bedroomDoor = null;
    this.breakerBox = null;
    this.b1BreakerBox = null;
    this.powerCut = false;
    this.lobbyRimLight = null;
    this.boilerLight = null;
    this.boilerEmberMat = null;
    this.fireplaceLight = null;
    this.fireplaceEmberMat = null;
    this.backupRedLight = null;
    this.heliPivot = null;
    this.heliBeamMat = null;

    this.playerSpawn = new THREE.Vector3(0, 0, 11.4);

    // 20 Hand-Placed CQB Hostiles across B1 (2), 1F (5), 2F (6), 3F/Rooftop (7)
    // Every pos, coverPos, peekPos mathematically audited with >= 0.55m clearance!
    this.cqbEnemySpawns = [
      // B1 Sub-Level Cellar & Boiler Room (floor: 0, y = -3.20)
      {
        floor: 0, type: 'STRIKER', pos: new THREE.Vector3(3.4, -3.20, -4.6), room: 'B1 锅炉房',
        coverPos: new THREE.Vector3(3.4, -3.20, -5.2), peekPos: new THREE.Vector3(2.2, -3.20, -3.8),
        watchYaw: 0.25, preferCrouch: true, leanDir: -1,
      },
      {
        floor: 0, type: 'RUSHER', pos: new THREE.Vector3(-2.8, -3.20, -7.8), room: 'B1 走私仓库',
        coverPos: new THREE.Vector3(-3.2, -3.20, -8.2), peekPos: new THREE.Vector3(-2.0, -3.20, -7.0),
        watchYaw: 0.85, preferCrouch: false, leanDir: 1,
      },

      // 1F Ground Floor — Living Room, Dining Room & Kitchen (floor: 1, y = 0.0)
      {
        floor: 1, type: 'STRIKER', pos: new THREE.Vector3(-2.4, 0, -0.8), room: '1F 客厅沙发',
        coverPos: new THREE.Vector3(-2.8, 0, -0.9), peekPos: new THREE.Vector3(-1.8, 0, -1.6),
        watchYaw: 0.35, preferCrouch: true, leanDir: 1,
      },
      {
        floor: 1, type: 'RUSHER', pos: new THREE.Vector3(5.6, 0, -2.8), room: '1F 东侧餐厅',
        coverPos: new THREE.Vector3(6.2, 0, -2.8), peekPos: new THREE.Vector3(4.5, 0, -2.6),
        watchYaw: -1.15, preferCrouch: false, leanDir: -1,
      },
      {
        floor: 1, type: 'STRIKER', pos: new THREE.Vector3(2.8, 0, -10.2), room: '1F 厨房中岛',
        coverPos: new THREE.Vector3(3.2, 0, -10.4), peekPos: new THREE.Vector3(1.6, 0, -9.8),
        watchYaw: -0.18, preferCrouch: true, leanDir: -1,
      },
      {
        floor: 1, type: 'RUSHER', pos: new THREE.Vector3(-2.2, 0, -9.4), room: '1F 后厨暗角',
        deceiver: true,
        coverPos: new THREE.Vector3(-2.8, 0, -9.6), peekPos: new THREE.Vector3(-1.4, 0, -8.8),
        watchYaw: 0.65, preferCrouch: true, leanDir: 1,
      },
      {
        floor: 1, type: 'STRIKER', pos: new THREE.Vector3(-0.4, 0, -10.4), room: '1F 贮藏室',
        coverPos: new THREE.Vector3(-0.8, 0, -10.5), peekPos: new THREE.Vector3(0.4, 0, -9.6),
        watchYaw: 0.1, preferCrouch: true, leanDir: 1,
      },

      // 2F Second Floor — Study, Corridor, Bedroom, Bathroom & Radio/IED Workshop (floor: 2, y = 3.45)
      {
        floor: 2, type: 'STRIKER', pos: new THREE.Vector3(-1.4, 3.45, 2.4), room: '2F 书房',
        coverPos: new THREE.Vector3(-1.2, 3.45, 2.6), peekPos: new THREE.Vector3(-2.0, 3.45, 1.9),
        watchYaw: 2.8, preferCrouch: true, leanDir: 1,
      },
      {
        floor: 2, type: 'STRIKER', pos: new THREE.Vector3(1.8, 3.45, -1.8), room: '2F 走廊',
        coverPos: new THREE.Vector3(2.2, 3.45, -2.0), peekPos: new THREE.Vector3(0.8, 3.45, -1.6),
        watchYaw: -1.2, preferCrouch: false, leanDir: -1,
      },
      {
        floor: 2, type: 'RUSHER', pos: new THREE.Vector3(-2.6, 3.45, -6.9), room: '2F 卧室门后埋伏',
        doorAmbusher: true,
        coverPos: new THREE.Vector3(-3.0, 3.45, -7.1), peekPos: new THREE.Vector3(-2.2, 3.45, -6.6),
        watchYaw: 0.1, preferCrouch: false, leanDir: 1,
      },
      {
        floor: 2, type: 'STRIKER', pos: new THREE.Vector3(-6.2, 3.45, -10.6), room: '2F 浴室暗角',
        coverPos: new THREE.Vector3(-6.4, 3.45, -10.4), peekPos: new THREE.Vector3(-5.8, 3.45, -10.9),
        watchYaw: 1.4, preferCrouch: true, leanDir: -1,
      },
      {
        floor: 2, type: 'ENFORCER', pos: new THREE.Vector3(2.6, 3.45, -8.2), room: '2F 电台工坊',
        coverPos: new THREE.Vector3(2.4, 3.45, -8.5), peekPos: new THREE.Vector3(2.6, 3.45, -7.2),
        watchYaw: -0.1, preferCrouch: true, leanDir: -1,
      },
      {
        floor: 2, type: 'STRIKER', pos: new THREE.Vector3(5.6, 3.45, -8.4), room: '2F IED 守卫',
        deceiver: true,
        coverPos: new THREE.Vector3(6.2, 3.45, -8.4), peekPos: new THREE.Vector3(4.8, 3.45, -8.2),
        watchYaw: -0.8, preferCrouch: true, leanDir: -1,
      },

      // 3F Penthouse War Room, Hostage Annex & Stormy Rooftop Terrace (floor: 3, y = 6.90)
      {
        floor: 3, type: 'STRIKER', pos: new THREE.Vector3(-0.4, 6.90, -2.0), room: '3F 破门正前',
        behindBreach: true,
        coverPos: new THREE.Vector3(-0.7, 6.90, -2.2), peekPos: new THREE.Vector3(0.0, 6.90, -1.8),
        watchYaw: Math.PI * 0.5, preferCrouch: true, leanDir: 1,
      },
      {
        floor: 3, type: 'RUSHER', pos: new THREE.Vector3(-4.8, 6.90, 1.4), room: '3F 左侧书架',
        behindBreach: true,
        coverPos: new THREE.Vector3(-5.2, 6.90, 1.6), peekPos: new THREE.Vector3(-4.0, 6.90, 0.8),
        watchYaw: 2.0, preferCrouch: true, leanDir: -1,
      },
      {
        floor: 3, type: 'STRIKER', pos: new THREE.Vector3(-1.4, 6.90, 1.4), room: '3F 地图桌旁',
        behindBreach: true,
        coverPos: new THREE.Vector3(-1.8, 6.90, 1.6), peekPos: new THREE.Vector3(-1.0, 6.90, 0.8),
        watchYaw: 2.1, preferCrouch: true, leanDir: 1,
      },
      {
        floor: 3, type: 'ENFORCER', pos: new THREE.Vector3(-4.6, 6.90, -11.0), room: '3F 人质夹室',
        behindBreach: true, hostageTaker: true,
        coverPos: new THREE.Vector3(-4.6, 6.90, -11.2), peekPos: new THREE.Vector3(-4.6, 6.90, -10.6),
        watchYaw: 0.0, preferCrouch: false, leanDir: 1,
      },
      {
        floor: 3, type: 'STRIKER', pos: new THREE.Vector3(0.5, 6.90, -10.8), room: '3F 天台入口',
        behindBreach: true,
        coverPos: new THREE.Vector3(0.8, 6.90, -11.0), peekPos: new THREE.Vector3(0.2, 6.90, -10.2),
        watchYaw: 0.3, preferCrouch: true, leanDir: -1,
      },
      {
        floor: 3, type: 'ENFORCER', pos: new THREE.Vector3(4.6, 6.90, -16.0), room: '3F 暴雨天台东翼',
        behindBreach: true,
        coverPos: new THREE.Vector3(4.9, 6.90, -16.1), peekPos: new THREE.Vector3(3.6, 6.90, -16.0),
        watchYaw: -0.9, preferCrouch: true, leanDir: -1,
      },
      {
        floor: 3, type: 'JUGGERNAUT', pos: new THREE.Vector3(1.2, 6.90, -15.6), room: '3F 天台首领“黑狼”',
        behindBreach: true,
        coverPos: new THREE.Vector3(1.4, 6.90, -15.9), peekPos: new THREE.Vector3(1.0, 6.90, -14.8),
        watchYaw: 0.15, preferCrouch: false, leanDir: -1,
      },
    ];

    // 5 Unarmed Civilians & Hostage (ZERO floating HUD markers!)
    this.civilianSpawns = [
      { floor: 1, pos: new THREE.Vector3(-4.0, 0, -2.0), yaw: 0.9, room: '1F 客厅角落', shirtColor: 0xc2b8a8 },
      { floor: 2, pos: new THREE.Vector3(-4.0, 3.45, 2.2), yaw: -2.2, room: '2F 书房', shirtColor: 0x9fa9b3 },
      { floor: 2, pos: new THREE.Vector3(-4.4, 3.45, -7.8), yaw: 0.6, room: '2F 卧室窗角', shirtColor: 0x8a959e },
      { floor: 3, pos: new THREE.Vector3(-6.2, 6.90, -0.2), yaw: 1.4, room: '3F 指挥室', shirtColor: 0xa89482 },
      { floor: 3, pos: new THREE.Vector3(-4.6, 6.90, -10.55), yaw: 0.0, room: '3F 被挟持人质', shirtColor: 0xd0c6b2, isHostage: true },
    ];

    this.rainLines = null;
    this.rainPos = null;
    this.alleyReflector = null;
    this.rainRippleMat = null;
    this.interiorDust = null;
    this.breachFlyingDoor = null;
    this.breachDoorVel = new THREE.Vector3();
    this.breachDoorRotVel = new THREE.Vector3();
    this.breachDoorSettled = true;
    this.lightningTimer = 11 + Math.random() * 9;
    this.lightningFlash = 0;
    this.pendingThunderDelay = -1;
    this._baseSunColor = new THREE.Color(0x6d92bd);
    this._boltSunColor = new THREE.Color(0xcce6ff);

    this._initMaterials();
    this._buildSkyAndMoonlight();
    this._buildBuildingShell();
    this._buildExteriorStreetscape();
    this._buildBasementB1();
    this._buildFloor1();
    this._buildFloor2();
    this._buildArchive();
    this._buildFloor3AndRooftop();
    this._buildAlleyRainAndDust();
    this._mergeAllZones();
    this._updateLightPool(this.playerSpawn);
  }

  _initMaterials() {
    const t = this.textures.cache;
    this.matAsphalt = new THREE.MeshStandardMaterial({
      map: t.asphalt.map,
      normalMap: t.asphalt.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: t.asphalt.roughnessMap,
      roughness: 0.78,
      metalness: 0.34,
    });
    this.matBrick = new THREE.MeshStandardMaterial({
      map: t.brickWall.map,
      normalMap: t.brickWall.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: t.brickWall.roughnessMap,
      roughness: 0.90,
      metalness: 0.14,
    });
    this.matBasement = new THREE.MeshStandardMaterial({
      map: t.basementBrick.map,
      normalMap: t.basementBrick.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: t.basementBrick.roughnessMap,
      roughness: 0.85,
      metalness: 0.18,
    });
    this.matLimestone = new THREE.MeshStandardMaterial({
      map: t.limestone.map,
      normalMap: t.limestone.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: t.limestone.roughnessMap,
      roughness: 0.90,
      metalness: 0.06,
    });
    this.matWinLit = new THREE.MeshStandardMaterial({
      map: t.georgianWindowLit,
      emissive: 0xffbf70,
      emissiveMap: t.georgianWindowLit,
      emissiveIntensity: 0.95,
      roughness: 0.14,
      metalness: 0.32,
    });
    this.matWinDark = new THREE.MeshStandardMaterial({
      map: t.georgianWindowDark,
      roughness: 0.12,
      metalness: 0.55,
    });
    this.matPlaster = new THREE.MeshStandardMaterial({
      map: t.plasterWall.map,
      normalMap: t.plasterWall.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: t.plasterWall.roughnessMap,
      roughness: 0.88,
      metalness: 0.06,
    });
    this.matWoodFloor = new THREE.MeshStandardMaterial({
      map: t.woodFloor.map,
      normalMap: t.woodFloor.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: t.woodFloor.roughnessMap,
      roughness: 0.66,
      metalness: 0.16,
    });
    this.matWoodDoor = new THREE.MeshStandardMaterial({
      map: t.woodDoor.map,
      normalMap: t.woodDoor.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.60,
      metalness: 0.12,
    });
    this.matTrimWood = new THREE.MeshStandardMaterial({
      color: 0x261a12,
      roughness: 0.56,
      metalness: 0.12,
    });
    this.matReinforcedDoor = new THREE.MeshStandardMaterial({
      map: t.gunmetal.map,
      normalMap: t.gunmetal.normalMap,
      color: 0x3b444f,
      roughness: 0.38,
      metalness: 0.82,
    });
    this.matDarkSteel = new THREE.MeshStandardMaterial({
      map: t.gunmetal.map,
      normalMap: t.gunmetal.normalMap,
      color: 0x1e242c,
      roughness: 0.40,
      metalness: 0.80,
    });
    this.matCopperPipe = new THREE.MeshStandardMaterial({
      color: 0x8f5534,
      roughness: 0.34,
      metalness: 0.88,
    });
    this.matFurniture = new THREE.MeshStandardMaterial({
      map: t.woodFloor.map,
      normalMap: t.woodFloor.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: 0x4b3a2e,
      roughness: 0.72,
      metalness: 0.08,
    });
    this.matLeather = new THREE.MeshStandardMaterial({
      normalMap: t.polymer.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: 0x3b261d,
      roughness: 0.52,
      metalness: 0.12,
    });
    this.matFabric = new THREE.MeshStandardMaterial({
      map: t.fabric.map,
      normalMap: t.fabric.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      color: 0x414f5e,
      roughness: 0.94,
      metalness: 0.03,
    });
    this.matCurtain = new THREE.MeshStandardMaterial({
      map: t.curtainFabric.map,
      normalMap: t.curtainFabric.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      color: 0x3a3f48,
      roughness: 0.95,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    this.matContactAO = new THREE.MeshBasicMaterial({
      map: t.aoShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.matWallSeamAO = new THREE.MeshBasicMaterial({
      map: t.aoStrip,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.matPaper = new THREE.MeshStandardMaterial({ color: 0xc8c0ae, roughness: 0.92, metalness: 0.02 });
    this.matBottle = new THREE.MeshStandardMaterial({ color: 0x24462e, roughness: 0.18, metalness: 0.12, transparent: true, opacity: 0.84 });
    this.matPorcelain = new THREE.MeshStandardMaterial({ color: 0xc2c4be, roughness: 0.36, metalness: 0.05 });
    this.matCastIron = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.50, metalness: 0.72 });
    this.matChrome = new THREE.MeshStandardMaterial({ color: 0xc8d2de, roughness: 0.18, metalness: 0.94 });
    this.matCord = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.88, metalness: 0.08 });
    this.matRedPaint = new THREE.MeshStandardMaterial({ color: 0xb8201b, roughness: 0.34, metalness: 0.35 });
    this.matSlateRoof = new THREE.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.48, metalness: 0.25 });
    this.matRug = new THREE.MeshStandardMaterial({
      map: t.persianRug.map,
      normalMap: t.persianRug.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.95,
      metalness: 0.02,
    });
    this.matEvidenceBoard = new THREE.MeshStandardMaterial({ map: t.evidenceBoard, roughness: 0.82, metalness: 0.04 });
    this.matIntelMap = new THREE.MeshStandardMaterial({ map: t.intelMap, emissive: 0x153042, emissiveIntensity: 0.9, roughness: 0.45 });
    this.matGlass = new THREE.MeshStandardMaterial({
      color: 0x182634,
      transparent: true,
      opacity: 0.14,
      roughness: 0.24,
      metalness: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.matCeiling = new THREE.MeshStandardMaterial({
      map: t.ceilingPlaster.map,
      normalMap: t.ceilingPlaster.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      color: 0x323438,
      roughness: 0.94,
      metalness: 0.03,
    });
    this.matFloorSlab = [
      this.matTrimWood,
      this.matTrimWood,
      this.matWoodFloor,
      this.matCeiling,
      this.matTrimWood,
      this.matTrimWood,
    ];
    this.matOilPainting = new THREE.MeshStandardMaterial({ map: t.oilPainting, roughness: 0.52, metalness: 0.06 });
    this.matOilPainting2 = new THREE.MeshStandardMaterial({ map: t.oilPainting2, roughness: 0.56, metalness: 0.05 });
    this.matOilPainting3 = new THREE.MeshStandardMaterial({ map: t.oilPainting3, roughness: 0.62, metalness: 0.04 });
    this.matBrass = new THREE.MeshStandardMaterial({ color: 0xc9a04c, roughness: 0.25, metalness: 0.9 });
    this.matBooks = [0x5e2524, 0x263b4d, 0x3b4a33, 0x6b532f, 0x2a252e].map(
      (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, metalness: 0.04 })
    );
    this.matRadiator = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.48, metalness: 0.65 });
  }

  _buildSkyAndMoonlight() {
    const skyGeo = new THREE.SphereGeometry(160, 28, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color(0x03060d) },
        uHorizon: { value: new THREE.Color(0x162436) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.52, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.userData.noAO = true;
    this.group.add(skyMesh);

    this.hemiLight = new THREE.HemisphereLight(0x3a5678, 0x130f0c, 0.24);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0x6d92bd, 0.36);
    this.sunLight.position.set(-18, 28, 22);
    this.sunLight.castShadow = false;
    this.group.add(this.sunLight);
  }

  setVisible(v) {
    this.group.visible = v;
  }

  // ===== CORE CAD & GROUNDING HELPERS =====

  _makeTiledBoxGeo(w, h, d, tileSize = 1.65) {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (!tileSize || tileSize <= 0) return geo;
    const uv = geo.attributes.uv;
    if (!uv || uv.count !== 24) return geo;
    // Face order in Three.js BoxGeometry: +X, -X, +Y, -Y, +Z, -Z (4 verts each)
    const scales = [
      [d / tileSize, h / tileSize], // +X
      [d / tileSize, h / tileSize], // -X
      [w / tileSize, d / tileSize], // +Y
      [w / tileSize, d / tileSize], // -Y
      [w / tileSize, h / tileSize], // +Z
      [w / tileSize, h / tileSize], // -Z
    ];
    for (let f = 0; f < 6; f++) {
      const [su, sv] = scales[f];
      for (let v = 0; v < 4; v++) {
        const idx = f * 4 + v;
        uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
      }
    }
    uv.needsUpdate = true;
    return geo;
  }

  _addBox(parent, x, y, z, w, h, d, mat, opts = {}) {
    const { collide = true, castShadow = true, receiveShadow = true, merge = false, tileSize = 1.65 } = opts;
    const geo = tileSize > 0 ? this._makeTiledBoxGeo(w, h, d, tileSize) : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    if (merge) mesh.userData.mergeStatic = true;
    parent.add(mesh);
    if (collide) {
      this.occluderMeshes.push(mesh);
      this.worldMeshes.push(mesh);
      this.colliders.push({
        minX: x - w / 2, maxX: x + w / 2,
        minY: y - h / 2, maxY: y + h / 2,
        minZ: z - d / 2, maxZ: z + d / 2,
      });
    } else if (!merge) {
      this.worldMeshes.push(mesh);
    }
    return mesh;
  }

  _addProp(parent, x, y, z, w, h, d, mat, opts = {}) {
    return this._addBox(parent, x, y, z, w, h, d, mat, { collide: false, castShadow: false, merge: true, tileSize: 0, ...opts });
  }

  /**
   * Parametric wall along 'x' or 'z' with an exact door opening & automatic Door placement.
   * Zero overlap, zero gap between wall segments and door jamb!
   */
  _addWallWithDoor(parent, axis, fixedCoord, start, end, yFloor, wallH, thickness, mat, doorCenter, doorOpts = {}) {
    const doorW = 1.48;
    const doorH = 2.42;
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    const leftLen = (doorCenter - doorW / 2) - lo;
    const rightLen = hi - (doorCenter + doorW / 2);
    const lintelH = wallH - doorH;

    if (axis === 'x') {
      if (leftLen > 0.04) this._addBox(parent, lo + leftLen / 2, yFloor + wallH / 2, fixedCoord, leftLen, wallH, thickness, mat);
      if (rightLen > 0.04) this._addBox(parent, doorCenter + doorW / 2 + rightLen / 2, yFloor + wallH / 2, fixedCoord, rightLen, wallH, thickness, mat);
      if (lintelH > 0.04) this._addBox(parent, doorCenter, yFloor + doorH + lintelH / 2, fixedCoord, doorW, lintelH, thickness, mat);
      return this._addDoor(parent, doorCenter, yFloor, fixedCoord, 'x', !!doorOpts.isBreachC4, doorOpts.label || '木门', doorOpts);
    } else {
      if (leftLen > 0.04) this._addBox(parent, fixedCoord, yFloor + wallH / 2, lo + leftLen / 2, thickness, wallH, leftLen, mat);
      if (rightLen > 0.04) this._addBox(parent, fixedCoord, yFloor + wallH / 2, doorCenter + doorW / 2 + rightLen / 2, thickness, wallH, rightLen, mat);
      if (lintelH > 0.04) this._addBox(parent, fixedCoord, yFloor + doorH + lintelH / 2, doorCenter, thickness, lintelH, doorW, mat);
      return this._addDoor(parent, fixedCoord, yFloor, doorCenter, 'z', !!doorOpts.isBreachC4, doorOpts.label || '木门', doorOpts);
    }
  }

  /**
   * Parametric wall with an open archway or pass-through cutout.
   */
  _addWallWithOpening(parent, axis, fixedCoord, start, end, yFloor, wallH, thickness, mat, openCenter, openW, openH) {
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    const leftLen = (openCenter - openW / 2) - lo;
    const rightLen = hi - (openCenter + openW / 2);
    const lintelH = wallH - openH;

    if (axis === 'x') {
      if (leftLen > 0.04) this._addBox(parent, lo + leftLen / 2, yFloor + wallH / 2, fixedCoord, leftLen, wallH, thickness, mat);
      if (rightLen > 0.04) this._addBox(parent, openCenter + openW / 2 + rightLen / 2, yFloor + wallH / 2, fixedCoord, rightLen, wallH, thickness, mat);
      if (lintelH > 0.04) this._addBox(parent, openCenter, yFloor + openH + lintelH / 2, fixedCoord, openW, lintelH, thickness, mat);
    } else {
      if (leftLen > 0.04) this._addBox(parent, fixedCoord, yFloor + wallH / 2, lo + leftLen / 2, thickness, wallH, leftLen, mat);
      if (rightLen > 0.04) this._addBox(parent, fixedCoord, yFloor + wallH / 2, openCenter + openW / 2 + rightLen / 2, thickness, wallH, rightLen, mat);
      if (lintelH > 0.04) this._addBox(parent, fixedCoord, yFloor + openH + lintelH / 2, openCenter, thickness, lintelH, openW, mat);
    }
  }

  /**
   * Grounded table with 4 solid legs reaching strictly down to yFloor!
   */
  _addTable(parent, x, yFloor, z, w, h, d, topMat, legMat = this.matTrimWood, topThick = 0.07) {
    const legH = h - topThick;
    const legW = Math.min(0.08, w * 0.10, d * 0.10);
    const topY = yFloor + legH + topThick / 2;
    this._addProp(parent, x, topY, z, w, topThick, d, topMat);
    const lxOff = w / 2 - legW * 0.9;
    const lzOff = d / 2 - legW * 0.9;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        this._addProp(parent, x + sx * lxOff, yFloor + legH / 2, z + sz * lzOff, legW, legH, legW, legMat);
      }
    }
    this._addContactAO(parent, x, yFloor, z, w + 0.36, d + 0.36);
    this.colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: yFloor, maxY: yFloor + h,
      minZ: z - d / 2, maxZ: z + d / 2,
    });
    this.auditTables.push({ x, yFloor, z, w, h, d, legs: 4 });
  }

  /**
   * Grounded dining/desk chair with 4 legs flush on yFloor, seat & backrest!
   */
  _addChair(parent, x, yFloor, z, rotY = 0, mat = this.matTrimWood) {
    const g = new THREE.Group();
    g.position.set(x, yFloor, z);
    g.rotation.y = rotY;
    const add = (px, py, pz, w, h, d) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(px, py, pz);
      m.receiveShadow = true;
      m.userData.mergeStatic = true;
      g.add(m);
    };
    add(0, 0.45, 0, 0.44, 0.05, 0.44); // Seat
    add(0, 0.72, -0.20, 0.44, 0.48, 0.045); // Backrest
    for (const sx of [-0.19, 0.19]) {
      for (const sz of [-0.19, 0.19]) {
        add(sx, 0.22, sz, 0.045, 0.44, 0.045); // Legs flush on yFloor
      }
    }
    parent.add(g);
  }

  /**
   * Wall-mounted fire extinguisher with steel mounting bracket flush against wall!
   */
  _addWallExtinguisher(parent, x, yBottom, z, normalX = 0, normalZ = 1) {
    const g = new THREE.Group();
    g.position.set(x, yBottom + 0.28, z);

    // Steel mounting bracket flush against adjacent wall surface
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(
      normalX !== 0 ? 0.04 : 0.18,
      0.34,
      normalZ !== 0 ? 0.04 : 0.18
    ), this.matCastIron);
    bracket.position.set(-normalX * 0.11, 0.02, -normalZ * 0.11);
    g.add(bracket);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.56, 12), this.matRedPaint);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), this.matRedPaint);
    cap.position.y = 0.28;
    const valve = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.08), this.matCastIron);
    valve.position.y = 0.39;
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.036, 0.20, 8), this.matCastIron);
    horn.position.set(normalZ !== 0 ? 0.10 : 0, 0.18, normalX !== 0 ? 0.10 : 0);
    horn.rotation.z = -0.35;
    g.add(body, cap, valve, horn);

    const extObj = { group: g, alive: true, pos: new THREE.Vector3(x, yBottom + 0.28, z) };
    body.userData = { fireExtinguisher: extObj };
    cap.userData = { fireExtinguisher: extObj };
    this.extinguishers.push(extObj);
    this.breakableMeshes.push(body, cap);
    this.auditExtinguishers.push({ x, y: yBottom + 0.28, z, wallX: x - normalX * 0.13, wallZ: z - normalZ * 0.13 });
    this.auditWallProps.push({
      label: `Extinguisher(${x.toFixed(1)},${yBottom.toFixed(1)},${z.toFixed(1)})`,
      minX: x - 0.14, maxX: x + 0.14,
      minY: yBottom, maxY: yBottom + 0.62,
      minZ: z - 0.14, maxZ: z + 0.14,
    });
    parent.add(g);
    return extObj;
  }

  _addContactAO(parent, x, yFloor, z, w, d) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.matContactAO);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, yFloor + 0.008, z);
    mesh.renderOrder = 1;
    mesh.userData.noAO = true;
    mesh.userData.mergeAO = true;
    parent.add(mesh);
    return mesh;
  }

  _addWallSeamAO(parent, x, yFloor, z, length, rotY = 0, width = 0.46) {
    const holder = new THREE.Group();
    holder.position.set(x, yFloor + 0.007, z);
    holder.rotation.y = rotY;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(length, width), this.matWallSeamAO);
    plane.rotation.x = -Math.PI / 2;
    plane.position.z = width * 0.5;
    plane.renderOrder = 1;
    plane.userData.noAO = true;
    plane.userData.mergeAO = true;
    holder.add(plane);
    parent.add(holder);
    return holder;
  }

  _addGuardrail(parent, x1, z1, x2, z2, yFloor, mat = this.matTrimWood) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const midX = (x1 + x2) / 2;
    const midZ = (z1 + z2) / 2;
    const rotY = Math.atan2(dx, dz);
    const railH = 0.96;

    const g = new THREE.Group();
    g.position.set(midX, yFloor, midZ);
    g.rotation.y = rotY;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, len), mat);
    topRail.position.y = railH;
    topRail.userData.mergeStatic = true;
    g.add(topRail);
    const posts = Math.max(2, Math.round(len / 0.85) + 1);
    for (let i = 0; i < posts; i++) {
      const f = i / (posts - 1) - 0.5;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, railH, 0.055), mat);
      post.position.set(0, railH / 2, f * len);
      post.userData.mergeStatic = true;
      g.add(post);
    }
    parent.add(g);

    const minX = Math.min(x1, x2) - 0.06;
    const maxX = Math.max(x1, x2) + 0.06;
    const minZ = Math.min(z1, z2) - 0.06;
    const maxZ = Math.max(z1, z2) + 0.06;
    this.colliders.push({ minX, maxX, minY: yFloor, maxY: yFloor + railH, minZ, maxZ });
  }

  _addGeorgianWindowBay(parent, x, y, z, w, h, lit = true, registerSwitchable = false) {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    // Solid opaque dark backing recess placed cleanly forward of brick surface (ZERO brick bleed!)
    const recess = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.09), this.matCastIron);
    recess.position.z = 0.01;
    recess.userData.mergeStatic = true;
    g.add(recess);

    const glassMat = lit ? this.matWinLit.clone() : this.matWinDark;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), glassMat);
    pane.position.z = 0.062;
    g.add(pane);
    if (registerSwitchable && lit) {
      this.facadeWindows.push({ mesh: pane, litMat: glassMat });
    }

    // Crisp off-white painted timber 6-pane Georgian sash muntin bars in front of glass
    const sashMat = this.matLimestone;
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, h - 0.02, 0.028), sashMat);
    vBar.position.set(0, 0, 0.072);
    vBar.userData.mergeStatic = true;
    const hBar1 = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.034, 0.028), sashMat);
    hBar1.position.set(0, h * 0.16, 0.072);
    hBar1.userData.mergeStatic = true;
    const hBar2 = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.046, 0.034), sashMat); // Meeting rail
    hBar2.position.set(0, -0.01, 0.074);
    hBar2.userData.mergeStatic = true;
    const hBar3 = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.034, 0.028), sashMat);
    hBar3.position.set(0, -h * 0.22, 0.072);
    hBar3.userData.mergeStatic = true;
    g.add(vBar, hBar1, hBar2, hBar3);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.30, 0.13, 0.24), this.matLimestone);
    sill.position.set(0, -h * 0.5 - 0.06, 0.09);
    sill.userData.mergeStatic = true;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.20, 0.18), this.matLimestone);
    lintel.position.set(0, h * 0.5 + 0.10, 0.07);
    lintel.userData.mergeStatic = true;
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.22), this.matLimestone);
    keystone.position.set(0, h * 0.5 + 0.12, 0.09);
    keystone.userData.mergeStatic = true;
    g.add(sill, lintel, keystone);

    for (const sx of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.11, h + 0.04, 0.16), this.matLimestone);
      jamb.position.set(sx * (w * 0.5 + 0.04), 0, 0.06);
      jamb.userData.mergeStatic = true;
      g.add(jamb);
    }

    const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.035, 0.12), this.matCastIron);
    rail.position.set(0, -h * 0.36, 0.13);
    rail.userData.mergeStatic = true;
    g.add(rail);

    parent.add(g);
    return g;
  }

  _addPleatedCurtains(parent, x, yFloor, z, winW = 1.65, winH = 2.05, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, yFloor, z);
    g.rotation.y = rotY;
    const recess = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.14, winH + 0.14, 0.08), this.matTrimWood);
    recess.position.set(0, 1.72, 0.02);
    recess.userData.mergeStatic = true;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(winW * 0.88, winH * 0.88), this.matWinDark);
    pane.position.set(0, 1.72, 0.066);
    const rodW = winW + 0.72;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, rodW, 10), this.matBrass);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 2.86, 0.16);
    rod.userData.mergeStatic = true;
    g.add(recess, pane, rod);
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(winW * 0.42, 2.66, 0.11), this.matCurtain);
      panel.position.set(side * (winW * 0.42), 1.33, 0.16); // Flush with yFloor!
      panel.receiveShadow = true;
      panel.userData.mergeStatic = true;
      g.add(panel);
    }
    parent.add(g);
  }

  _addCord(parent, points, radius = 0.011) {
    const vecs = points.map(([px, py, pz]) => new THREE.Vector3(px, py, pz));
    const curve = new THREE.CatmullRomCurve3(vecs);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, vecs.length * 4), radius, 6, false), this.matCord);
    mesh.userData.mergeStatic = true;
    parent.add(mesh);
  }

  _addBottle(parent, x, yBase, z, height = 0.26, scaleR = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, yBase, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * scaleR, 0.038 * scaleR, height * 0.66, 10), this.matBottle);
    body.position.y = height * 0.33;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * scaleR, 0.028 * scaleR, height * 0.34, 10), this.matBottle);
    neck.position.y = height * 0.82;
    g.add(body, neck);
    const propObj = { group: g, alive: true, kind: 'glass', pos: new THREE.Vector3(x, yBase + height * 0.4, z) };
    body.userData = { breakableProp: propObj };
    neck.userData = { breakableProp: propObj };
    this.breakableProps.push(propObj);
    this.breakableMeshes.push(body, neck);
    parent.add(g);
  }

  _addMug(parent, x, yBase, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, yBase, z);
    g.rotation.y = rotY;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.098, 12), this.matPorcelain);
    cup.position.y = 0.049;
    g.add(cup);
    const propObj = { group: g, alive: true, kind: 'porcelain', pos: new THREE.Vector3(x, yBase + 0.05, z) };
    cup.userData = { breakableProp: propObj };
    this.breakableProps.push(propObj);
    this.breakableMeshes.push(cup);
    parent.add(g);
  }

  _addScatteredPapers(parent, x, ySurface, z, count = 4, spread = 0.42, seed = 1) {
    for (let i = 0; i < count; i++) {
      const ang = (i * 1.97 + seed * 0.73) % (Math.PI * 2);
      const r = ((i * 37 + seed * 19) % 100) / 100 * spread;
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.004, 0.28), this.matPaper);
      sheet.position.set(x + Math.cos(ang) * r, ySurface + 0.003 + i * 0.002, z + Math.sin(ang) * r);
      sheet.rotation.y = ang * 1.4;
      sheet.userData.mergeStatic = true;
      parent.add(sheet);
    }
  }

  _addBookshelf(parent, x, yFloor, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, yFloor, z);
    g.rotation.y = rotY;
    const add = (gx, gy, gz, w, h, d, m) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(gx, gy, gz);
      mesh.receiveShadow = true;
      mesh.userData.mergeStatic = true;
      g.add(mesh);
    };
    add(0, 1.05, 0, 1.5, 2.1, 0.36, this.matTrimWood);
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = 0.35 + shelf * 0.45;
      add(0, sy - 0.14, 0.04, 1.4, 0.04, 0.32, this.matFurniture);
      for (let b = 0; b < 9; b++) {
        const bh = 0.22 + ((b * 7 + shelf * 3) % 4) * 0.03;
        add(-0.56 + b * 0.14, sy + bh * 0.5 - 0.12, 0.05, 0.08, bh, 0.22, this.matBooks[(b + shelf) % this.matBooks.length]);
      }
    }
    parent.add(g);
    const isRotated = Math.abs(Math.sin(rotY)) > 0.5;
    this._addContactAO(parent, x, yFloor, z, isRotated ? 0.62 : 1.76, isRotated ? 1.76 : 0.62);
    this.colliders.push({
      minX: x - (isRotated ? 0.22 : 0.78), maxX: x + (isRotated ? 0.22 : 0.78),
      minY: yFloor, maxY: yFloor + 2.1,
      minZ: z - (isRotated ? 0.78 : 0.22), maxZ: z + (isRotated ? 0.78 : 0.22),
    });
  }

  _addFramedArt(parent, x, y, z, w, h, rotY = 0, variant = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.10, h + 0.10, 0.045), this.matTrimWood);
    frame.userData.mergeStatic = true;
    const goldInner = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.048), this.matBrass);
    goldInner.userData.mergeStatic = true;
    const artMat = variant === 1 ? this.matOilPainting2 : variant === 2 ? this.matOilPainting3 : this.matOilPainting;
    const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artMat);
    art.position.z = 0.026;
    art.userData.mergeStatic = true;
    g.add(frame, goldInner, art);
    parent.add(g);
    const isRot = Math.abs(Math.sin(rotY)) > 0.5;
    const hw = (isRot ? 0.08 : w + 0.10) * 0.5;
    const hd = (isRot ? w + 0.10 : 0.08) * 0.5;
    this.auditWallProps.push({
      label: `FramedArt(${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)})`,
      minX: x - hw, maxX: x + hw,
      minY: y - (h + 0.10) * 0.5, maxY: y + (h + 0.10) * 0.5,
      minZ: z - hd, maxZ: z + hd,
    });
  }

  _addRadiator(parent, x, yFloor, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, yFloor, z);
    g.rotation.y = rotY;
    for (let i = 0; i < 11; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.62, 0.13), this.matRadiator);
      fin.position.set(-0.6 + i * 0.12, 0.31, 0); // Flush with yFloor!
      fin.userData.mergeStatic = true;
      g.add(fin);
    }
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.32, 10), this.matRadiator);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, 0.56, 0);
    pipe.userData.mergeStatic = true;
    g.add(pipe);
    parent.add(g);
    this.auditWallProps.push({
      label: `Radiator(${x.toFixed(1)},${yFloor.toFixed(1)},${z.toFixed(1)})`,
      minX: x - 0.66, maxX: x + 0.66,
      minY: yFloor, maxY: yFloor + 0.64,
      minZ: z - 0.08, maxZ: z + 0.08,
    });
  }

  _registerVirtualLight(position, colorHex, intensity, distance, decay = 1.45, isInterior = true, floorNum = null) {
    const fn = floorNum !== null
      ? floorNum
      : position.y < -0.2 ? 0 : position.y < 3.4 ? 1 : position.y < 6.8 ? 2 : 3;
    const vl = {
      position: position.clone(),
      color: new THREE.Color(colorHex),
      intensity,
      distance,
      decay,
      isInterior,
      floorNum: fn,
    };
    this.virtualLights.push(vl);
    return vl;
  }

  _updateLightPool(playerPos) {
    if (this.lightPool.length === 0) return;
    const px = playerPos ? playerPos.x : 0;
    const py = playerPos ? playerPos.y : 0;
    const pz = playerPos ? playerPos.z : 11.4;
    const pFloor = py < -1.2 ? 0 : py > 5.5 ? 3 : py > 2.2 ? 2 : 1;
    const pOut = pz > 4.2 && py > -0.5;

    const ranked = [];
    for (let i = 0; i < this.virtualLights.length; i++) {
      const vl = this.virtualLights[i];
      if (vl.intensity <= 0.05) continue;
      const dx = vl.position.x - px;
      const dy = Math.abs(vl.position.y - (py + 1.4));
      const dz = vl.position.z - pz;
      const sameFloor = !pOut && vl.isInterior && vl.floorNum === pFloor;
      let score = dx * dx + dz * dz + (sameFloor ? 0 : dy * dy * 4.0) - vl.intensity * 1.4;
      if (pOut && !vl.isInterior) score -= 50;
      else if (sameFloor) score -= 35;
      else if (!pOut && vl.floorNum !== pFloor) score += 85;
      ranked.push({ vl, score });
    }
    ranked.sort((a, b) => a.score - b.score);

    for (let i = 0; i < this.lightPool.length; i++) {
      const pl = this.lightPool[i];
      if (i < ranked.length) {
        const vl = ranked[i].vl;
        pl.position.copy(vl.position);
        pl.color.copy(vl.color);
        pl.intensity = vl.intensity;
        pl.distance = vl.distance;
        pl.decay = vl.decay;
      } else {
        pl.intensity = 0;
      }
    }
  }

  /**
   * Ceiling-flush shootable light fixture: top of fixture sits strictly flush at `ceilingY`!
   */
  _addShootableLight(parent, x, ceilingY, z, colorHex = 0xffcf94, intensity = 12, dist = 13, isTube = false, isInterior = true, mounted = true) {
    const group = new THREE.Group();
    group.position.set(x, ceilingY, z);
    const fixH = isTube ? 0.08 : 0.16;
    const fixture = new THREE.Mesh(
      isTube ? new THREE.BoxGeometry(1.18, fixH, 0.16) : new THREE.CylinderGeometry(0.14, 0.24, fixH, 12),
      this.matDarkSteel
    );
    fixture.position.y = -fixH / 2; // Strictly flush to ceilingY!
    fixture.userData.mergeStatic = true;
    const bulbMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 3.2,
      roughness: 0.15,
    });
    const bulb = new THREE.Mesh(
      isTube ? new THREE.BoxGeometry(1.06, 0.055, 0.10) : new THREE.SphereGeometry(0.11, 10, 8),
      bulbMat
    );
    bulb.position.y = isTube ? -(fixH + 0.028) : -fixH;
    group.add(fixture, bulb);
    parent.add(group);

    const vLight = this._registerVirtualLight(new THREE.Vector3(x, ceilingY - 0.36, z), colorHex, intensity, dist, 1.45, isInterior);
    const lightObj = {
      group,
      bulb,
      bulbMat,
      light: vLight,
      baseIntensity: intensity,
      baseEmissive: 3.2,
      alive: true,
      isTube,
      isInterior,
      position: new THREE.Vector3(x, ceilingY - 0.14, z),
    };
    bulb.userData = { shootableLight: lightObj };
    this.shootableLights.push(lightObj);
    this.lightMeshes.push(bulb);
    if (mounted) this.auditLights.push({ x, ceilingY, z, isInterior });
    return lightObj;
  }

  _addTableLamp(parent, x, yBase, z) {
    const g = new THREE.Group();
    g.position.set(x, yBase, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.05, 12), this.matBrass);
    base.position.y = 0.025;
    base.userData.mergeStatic = true;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.30, 10), this.matBrass);
    stem.position.y = 0.18;
    stem.userData.mergeStatic = true;
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xe2c294,
      emissive: 0xffa64d,
      emissiveIntensity: 1.12,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.21, 0.24, 14, 1, true), shadeMat);
    shade.position.y = 0.38;
    g.add(base, stem, shade);
    parent.add(g);

    const vLight = this._registerVirtualLight(new THREE.Vector3(x, yBase + 0.36, z), 0xffb45e, 5.8, 8.8, 1.55, true);
    const lightObj = {
      group: g,
      bulb: shade,
      bulbMat: shadeMat,
      light: vLight,
      baseIntensity: 5.8,
      baseEmissive: 1.12,
      alive: true,
      isTube: false,
      isInterior: true,
      position: new THREE.Vector3(x, yBase + 0.38, z),
    };
    shade.userData = { shootableLight: lightObj };
    this.shootableLights.push(lightObj);
    this.lightMeshes.push(shade);
    return lightObj;
  }

  _addVolumetricShaft(parent, x, y, z, rTop, rBot, height, colorHex, opacity, rx = 0, ry = 0, rz = 0) {
    const geo = new THREE.CylinderGeometry(rTop, rBot, height, 18, 1, true);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float botFade = smoothstep(0.0, 0.55, vUv.y);
          float topFade = 1.0 - smoothstep(0.65, 1.0, vUv.y);
          float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.2);
          float alpha = botFade * topFade * fresnel * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.userData.noAO = true;
    parent.add(mesh);
    return mesh;
  }

  _addShatterGlass(parent, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.matGlass);
    mesh.position.set(x, y, z);
    mesh.userData.noAO = true;
    parent.add(mesh);
    const pane = { mesh, alive: true, position: new THREE.Vector3(x, y, z) };
    mesh.userData = { glassPane: pane, noAO: true };
    this.glassPanes.push(pane);
    this.glassMeshes.push(mesh);
    return pane;
  }

  _addStaircase(parent, xCenter, width, zStart, zEnd, yStart, yEnd, opts = {}) {
    const { isStone = false, withRail = true, railSide = 'inner' } = opts;
    const dz = zEnd - zStart;
    const dy = yEnd - yStart;
    const steps = 15;
    const stepD = Math.abs(dz) / steps;
    const stepH = Math.abs(dy) / steps;
    const mat = isStone ? this.matLimestone : this.matWoodFloor;

    for (let i = 0; i < steps; i++) {
      const frac = (i + 0.5) / steps;
      const sz = zStart + dz * frac;
      const sy = yStart + dy * frac;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(width, stepH + 0.08, stepD + 0.06), mat);
      tread.position.set(xCenter, sy - stepH * 0.5, sz);
      tread.receiveShadow = true;
      parent.add(tread);
      this.occluderMeshes.push(tread);
      this.worldMeshes.push(tread);

      if (!isStone) {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, 0.015, stepD + 0.02), this.matRug);
        runner.position.set(xCenter, sy + 0.035, sz);
        runner.userData.mergeStatic = true;
        parent.add(runner);
      }
    }

    if (withRail) {
      const len = Math.hypot(dz, dy);
      // Correct Three.js X-rotation aligning BoxGeometry(+Z) strictly along (0, dy, dz)!
      const angle = dz >= 0 ? -Math.atan2(dy, dz) : Math.atan2(dy, -dz);
      const sideSign = railSide === 'inner' ? (xCenter < 0 ? 1 : -1) : (xCenter < 0 ? -1 : 1);
      const railX = xCenter + sideSign * (width / 2 - 0.08);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, len), isStone ? this.matCastIron : this.matTrimWood);
      rail.position.set(railX, (yStart + yEnd) / 2 + 0.94, (zStart + zEnd) / 2);
      rail.rotation.x = angle;
      rail.userData.mergeStatic = true;
      parent.add(rail);
      for (let p = 0; p < 6; p++) {
        const f = (p + 0.5) / 6;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.94, 8), isStone ? this.matCastIron : this.matTrimWood);
        post.position.set(railX, yStart + dy * f + 0.47, zStart + dz * f);
        post.userData.mergeStatic = true;
        parent.add(post);
      }
    }

    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);
    this.ramps.push({
      minX: xCenter - width / 2,
      maxX: xCenter + width / 2,
      minZ,
      maxZ,
      yAtMinZ: zStart < zEnd ? yStart : yEnd,
      yAtMaxZ: zStart < zEnd ? yEnd : yStart,
      axis: 'z',
    });
  }

  _addDoor(parent, x, yFloor, z, axis = 'x', isBreachC4 = false, label = '木门', opts = {}) {
    const { hasTripwire = false, isIronGate = false } = opts;
    const doorW = 1.48;
    const doorH = 2.42;
    const doorT = 0.10;
    const frameThick = 0.09;

    if (axis === 'x') {
      this._addProp(parent, x - doorW / 2 - 0.04, yFloor + doorH / 2, z, frameThick, doorH + 0.06, 0.28, this.matTrimWood);
      this._addProp(parent, x + doorW / 2 + 0.04, yFloor + doorH / 2, z, frameThick, doorH + 0.06, 0.28, this.matTrimWood);
      this._addProp(parent, x, yFloor + doorH + 0.04, z, doorW + 0.18, frameThick, 0.30, this.matTrimWood);
    } else {
      this._addProp(parent, x, yFloor + doorH / 2, z - doorW / 2 - 0.04, 0.28, doorH + 0.06, frameThick, this.matTrimWood);
      this._addProp(parent, x, yFloor + doorH / 2, z + doorW / 2 + 0.04, 0.28, doorH + 0.06, frameThick, this.matTrimWood);
      this._addProp(parent, x, yFloor + doorH + 0.04, z, 0.30, frameThick, doorW + 0.18, this.matTrimWood);
    }

    const pivot = new THREE.Group();
    if (axis === 'x') pivot.position.set(x - doorW / 2, yFloor, z);
    else pivot.position.set(x, yFloor, z - doorW / 2);
    parent.add(pivot);

    const doorMat = isBreachC4 ? this.matReinforcedDoor : isIronGate ? this.matCastIron : this.matWoodDoor;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(axis === 'x' ? doorW : doorT, doorH, axis === 'x' ? doorT : doorW),
      doorMat
    );
    mesh.position.set(axis === 'x' ? doorW / 2 : 0, doorH / 2, axis === 'x' ? 0 : doorW / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    pivot.add(mesh);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), this.matBrass);
    knob.position.set(axis === 'x' ? doorW - 0.18 : 0.08, 1.05, axis === 'x' ? 0.07 : doorW - 0.18);
    pivot.add(knob);
    const knobBack = knob.clone();
    knobBack.position.set(axis === 'x' ? doorW - 0.18 : -0.08, 1.05, axis === 'x' ? -0.07 : doorW - 0.18);
    pivot.add(knobBack);

    let c4Visual = null;
    if (isBreachC4) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.56, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.45 })
      );
      strip.position.set(0.05, 1.25, doorW * 0.5);
      pivot.add(strip);
      c4Visual = strip;
    }

    let tripwireGroup = null;
    let tripwireLed = null;
    if (hasTripwire) {
      tripwireGroup = new THREE.Group();
      tripwireGroup.position.set(x, yFloor + 0.28, z);
      const wire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, doorW - 0.08, 6),
        new THREE.MeshBasicMaterial({ color: 0xd8d0c0 })
      );
      wire.rotation.z = Math.PI / 2;
      if (axis === 'z') wire.rotation.y = Math.PI / 2;
      const grenade = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.11, 8), this.matDarkSteel);
      grenade.position.set(axis === 'x' ? -doorW * 0.44 : 0.10, 0, axis === 'x' ? 0.10 : -doorW * 0.44);
      tripwireLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff2b22 })
      );
      tripwireLed.position.copy(grenade.position).add(new THREE.Vector3(0, 0.065, 0));
      tripwireGroup.add(wire, grenade, tripwireLed);
      parent.add(tripwireGroup);
    }

    const collider = {
      minX: x - (axis === 'x' ? doorW / 2 : 0.12),
      maxX: x + (axis === 'x' ? doorW / 2 : 0.12),
      minY: yFloor,
      maxY: yFloor + doorH,
      minZ: z - (axis === 'x' ? 0.12 : doorW / 2),
      maxZ: z + (axis === 'x' ? 0.12 : doorW / 2),
      enabled: true,
    };
    this.colliders.push(collider);

    const doorObj = {
      id: `door_${this.doors.length}`,
      label,
      pivot,
      mesh,
      knobMesh: knob,
      c4Visual,
      tripwireGroup,
      tripwireLed,
      hasTripwire,
      tripwireDisarmed: false,
      center: new THREE.Vector3(x, yFloor + 1.2, z),
      axis,
      isBreachC4,
      state: 'CLOSED',
      targetAngle: 0,
      openSpeed: 8.5,
      hp: isBreachC4 ? 999 : isIronGate ? 999 : 65,
      collider,
      breachTimer: 0,
      ambushFired: false,
      lockShot: false,
    };
    mesh.userData = { door: doorObj };
    this.doors.push(doorObj);
    this.doorMeshes.push(mesh);
    if (isBreachC4) this.breachDoor = doorObj;
    return doorObj;
  }

  // ===== ALWAYS-VISIBLE OUTER 3-STORY BRICK SHELL =====
  _buildBuildingShell() {
    const sg = this.shellGroup;

    // Outer West / East / North structural walls spanning B1 (-3.2) -> 3F ceiling (10.2)
    this._addBox(sg, -8.5, 3.5, -4.5, 0.36, 13.6, 17.2, this.matBrick);
    this._addBox(sg, 8.5, 3.5, -4.5, 0.36, 13.6, 17.2, this.matBrick);
    // North wall split for 3F rooftop open doorway (x: -0.4..+1.4, y: 6.90..9.32)
    this._addBox(sg, 0, 1.85, -13.0, 17.3, 10.1, 0.36, this.matBrick); // B1..2F solid north wall
    this._addBox(sg, -4.45, 8.6, -13.0, 8.1, 3.4, 0.36, this.matBrick);
    this._addBox(sg, 4.95, 8.6, -13.0, 7.1, 3.4, 0.36, this.matBrick);
    this._addBox(sg, 0.5, 9.81, -13.0, 1.8, 0.98, 0.36, this.matBrick);

    // Front South Facade (z = 4.0) with exact Front Door #27 (x=0, y=0.0) & B1 Areaway Gate (x=6.5, y=-3.20)
    // Lower B1 level south wall (-3.2..0.0) with exact cutout at x=6.5 for Cellar Iron Gate
    this._addWallWithDoor(sg, 'x', 4.0, -8.6, 8.6, -3.20, 3.20, 0.36, this.matBasement, 6.5, {
      label: 'B1 地窖铁栅门',
      isIronGate: true,
    });
    // 1F level south wall (0.0..3.20) with exact cutout at x=0.0 for Front Door #27 (flush to floor y=0!)
    this.frontDoor = this._addWallWithDoor(sg, 'x', 4.0, -8.6, 8.6, 0.0, 3.20, 0.36, this.matBrick, 0.0, {
      label: '1F 安全屋正门',
    });
    // Upper 2F–3F solid south facade (3.20..10.4)
    this._addBox(sg, 0, 6.8, 4.0, 17.3, 7.2, 0.36, this.matBrick);
  }

  // ===== ZONE: OUTDOORS (CAMDEN STREETSCAPE, PORTICO & EXTERIOR CELLAR AREAWAY) =====
  _buildExteriorStreetscape() {
    const zg = this.zoneGroups.OUTDOORS;

    // Street ground leaving clean cutout for East Exterior Basement Areaway (x:5.4..7.6, z:4.0..9.2)
    this._addBox(zg, -8.8, -0.06, 11.0, 28.4, 0.12, 14.4, this.matAsphalt, { castShadow: false });
    this._addBox(zg, 15.3, -0.06, 11.0, 15.4, 0.12, 14.4, this.matAsphalt, { castShadow: false });
    this._addBox(zg, 6.5, -0.06, 13.7, 2.2, 0.12, 9.0, this.matAsphalt, { castShadow: false });

    // Alley perimeter walls
    this._addBox(zg, 0, 0.55, 17.5, 27, 1.2, 0.6, this.matBrick);
    this._addBox(zg, -13.4, 5.2, 11.2, 0.6, 10.4, 13.0, this.matBrick);
    this._addBox(zg, 13.4, 5.2, 11.2, 0.6, 10.4, 13.0, this.matBrick);

    // Exterior Basement Areaway (completely OUTSIDE house so 1F dining room floor stays 100% solid!)
    this._addBox(zg, 5.3, -1.6, 6.6, 0.24, 3.2, 5.2, this.matBasement);
    this._addBox(zg, 7.7, -1.6, 6.6, 0.24, 3.2, 5.2, this.matBasement);
    this._addStaircase(zg, 6.5, 2.1, 9.0, 4.9, 0.0, -3.20, { isStone: true, withRail: true, railSide: 'inner' });
    this._addBox(zg, 6.5, -3.30, 4.5, 2.4, 0.20, 1.0, this.matBasement, { castShadow: false }); // Bottom landing!
    // Street-level wrought-iron safety guardrails around the areaway pit (north/west/east sides)
    this._addGuardrail(zg, 5.2, 4.2, 5.2, 9.2, 0.0, this.matCastIron);
    this._addGuardrail(zg, 7.8, 4.2, 7.8, 9.2, 0.0, this.matCastIron);

    // Horizontal Portland Limestone Belt Courses, Roof Cornice & Mansard Slate Parapet
    this._addProp(zg, 0, 3.35, 4.22, 17.4, 0.24, 0.16, this.matLimestone);
    this._addProp(zg, 0, 6.80, 4.22, 17.4, 0.22, 0.16, this.matLimestone);
    this._addProp(zg, 0, 10.22, 4.28, 17.6, 0.34, 0.32, this.matLimestone);
    this._addProp(zg, 0, 10.75, 3.92, 17.4, 0.76, 0.32, this.matSlateRoof);
    for (const dx of [-8.32, 8.32]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 10.2, 8), this.matCastIron);
      pipe.position.set(dx, 5.1, 4.24);
      pipe.userData.mergeStatic = true;
      zg.add(pipe);
    }

    // Authentic Recessed 6-Pane Georgian Sash Windows (seated strictly forward of outer brick face!)
    for (const wx of [-4.6, 0.0, 4.6]) {
      this._addGeorgianWindowBay(zg, wx, 5.05, 4.21, 1.38, 1.98, wx !== 4.6, true);
      this._addGeorgianWindowBay(zg, wx, 8.45, 4.21, 1.32, 1.72, wx === -4.6, true);
    }
    this._addGeorgianWindowBay(zg, -4.6, 1.65, 4.21, 1.42, 1.88, true, true);
    this._addGeorgianWindowBay(zg, 3.6, 1.65, 4.21, 1.42, 1.88, false, false);

    // Grand #27 Georgian Portico (flush step threshold, pilasters, canopy & flush porch lantern!)
    this._addProp(zg, 0, 0.02, 4.55, 2.52, 0.04, 0.85, this.matLimestone);
    for (const px of [-0.94, 0.94]) {
      this._addProp(zg, px, 1.50, 4.28, 0.24, 3.00, 0.24, this.matLimestone);
      this._addProp(zg, px, 0.10, 4.28, 0.30, 0.20, 0.30, this.matLimestone);
      this._addProp(zg, px, 2.94, 4.28, 0.32, 0.16, 0.32, this.matLimestone);
    }
    this._addProp(zg, 0, 3.08, 4.38, 2.36, 0.20, 0.62, this.matLimestone); // Canopy bottom = y=2.98!
    this._addProp(zg, 0, 2.66, 4.20, 1.44, 0.42, 0.05, this.matWinLit);
    const porchLamp = this._addShootableLight(zg, 0, 2.98, 4.55, 0xffc478, 7.2, 10, false, false, false); // Softened moody #27 portico lantern!
    if (porchLamp) {
      porchLamp.baseEmissive = 1.6;
      porchLamp.bulbMat.emissiveIntensity = 1.6;
    }

    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.16, 0.03),
      new THREE.MeshStandardMaterial({ map: this.textures.cache.houseNumber, roughness: 0.35, metalness: 0.65 })
    );
    plaque.position.set(1.26, 1.92, 4.22);
    plaque.userData.mergeStatic = true;
    zg.add(plaque);

    // Flanking Georgian Neighbor Townhouses
    for (const side of [-1, 1]) {
      const nx = side * 11.0;
      this._addBox(zg, nx, 5.2, 4.25, 5.0, 10.4, 0.5, this.matBrick);
      this._addProp(zg, nx, 3.35, 4.54, 5.1, 0.22, 0.14, this.matLimestone);
      this._addProp(zg, nx, 6.80, 4.54, 5.1, 0.20, 0.14, this.matLimestone);
      this._addProp(zg, nx, 10.22, 4.56, 5.2, 0.30, 0.26, this.matLimestone);
      for (const wy of [1.75, 5.05, 8.45]) {
        this._addGeorgianWindowBay(zg, nx - 1.15, wy, 4.50, 1.24, 1.82, false, false);
        this._addGeorgianWindowBay(zg, nx + 1.15, wy, 4.50, 1.24, 1.82, false, false);
      }
      this._addProp(zg, nx + side * 0.8, 11.4, 3.8, 1.1, 2.2, 0.75, this.matBrick);
    }

    // Wrought-Iron Street Railings (curb strictly flush with y = 0!)
    for (const side of [-1, 1]) {
      const startX = side < 0 ? -8.2 : 2.1;
      const endX = side < 0 ? -2.1 : 5.0;
      this._addProp(zg, (startX + endX) / 2, 1.16, 6.95, Math.abs(endX - startX), 0.05, 0.05, this.matCastIron);
      this._addProp(zg, (startX + endX) / 2, 0.09, 6.95, Math.abs(endX - startX), 0.18, 0.14, this.matLimestone);
      for (let fx = startX; fx <= endX + 0.01; fx += 0.38) {
        this._addProp(zg, fx, 0.66, 6.95, 0.032, 0.98, 0.032, this.matCastIron);
      }
    }
    this._addWallSeamAO(zg, 0, 0, 4.20, 17.5, 0, 0.72);

    // Matte-Black Unmarked SAS Extraction Van (wheels strictly flush at y = 0!)
    const van = new THREE.Group();
    van.position.set(-5.8, 0, 12.2);
    const vanBody = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.65, 1.85), this.matDarkSteel);
    vanBody.position.y = 1.18;
    vanBody.castShadow = true;
    vanBody.userData.mergeStatic = true;
    const vanCab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 1.72), this.matDarkSteel);
    vanCab.position.set(2.45, 0.88, 0);
    vanCab.userData.mergeStatic = true;
    van.add(vanBody, vanCab);
    for (const wx of [-1.35, 1.85]) {
      for (const wz of [-0.90, 0.90]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), this.matCastIron);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.36, wz);
        wheel.userData.mergeStatic = true;
        van.add(wheel);
      }
    }
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xcc2218 });
    for (const tz of [-0.66, 0.66]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.14), tailMat);
      tl.position.set(-2.22, 0.92, tz);
      tl.userData.mergeStatic = true;
      van.add(tl);
    }
    zg.add(van);
    this._addContactAO(zg, -5.6, 0, 12.2, 5.4, 2.55);
    this.colliders.push({ minX: -8.1, maxX: -2.8, minY: 0, maxY: 2.1, minZ: 11.2, maxZ: 13.2 });

    // Exterior British Industrial Metal Fuse Box (weathered matte steel + conduit pipes + tiny 14mm LED!)
    const fuseMat = new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.72, metalness: 0.45 });
    const breakerGroup = new THREE.Group();
    breakerGroup.position.set(-2.35, 1.45, 4.27);
    const bBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.16), fuseMat);
    const bDoorBevel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.02), this.matCastIron);
    bDoorBevel.position.set(0, 0, 0.082);
    const bConduitDown = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 1.24, 8), fuseMat);
    bConduitDown.position.set(-0.08, -0.86, -0.02);
    const bConduitUp = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.15, 8), fuseMat);
    bConduitUp.position.set(0.08, 0.84, -0.02);
    const bLed = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), new THREE.MeshBasicMaterial({ color: 0x38d878 }));
    bLed.position.set(0.12, 0.16, 0.096);
    breakerGroup.add(bBox, bDoorBevel, bConduitDown, bConduitUp, bLed);
    zg.add(breakerGroup);
    this.breakerBox = this._buildBreakerSwitch(breakerGroup, bLed, 0);

    // Sodium Streetlamp with Horizontal Cantilevered Arm connecting pole to lamp head!
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 10), this.matDarkSteel);
    pole.position.set(-5.6, 3.1, 9.2);
    pole.userData.mergeStatic = true;
    zg.add(pole);
    this._addProp(zg, -5.28, 6.18, 9.2, 0.72, 0.09, 0.09, this.matDarkSteel); // Solid arm!
    this._addShootableLight(zg, -4.95, 6.14, 9.2, 0xffab4d, 20, 24, false, false, false);
    this._addVolumetricShaft(zg, -4.95, 3.05, 9.2, 0.22, 2.7, 5.8, 0xffb35a, 0.048);
    this.lobbyRimLight = this._registerVirtualLight(new THREE.Vector3(0.5, 2.5, 6.6), 0x8db8e6, 7.2, 10, 1.5, false, 1);
  }

  // ===== ZONE: B1 SUB-LEVEL CELLAR & BOILER ROOM (y = -3.20) =====
  _buildBasementB1() {
    const zg = this.zoneGroups.B1;
    const yb = -3.20;

    // Solid Masonry Floor Slab (maxY = -3.20)
    this._addBox(zg, 0, yb - 0.10, -4.5, 17.4, 0.20, 17.4, this.matBasement, { castShadow: false });

    // Central dividing wall at x = 0.0 with exact Boiler Room door at z = -2.5
    this._addWallWithDoor(zg, 'z', 0.0, -12.82, 3.82, yb, 3.14, 0.24, this.matBasement, -2.5, {
      label: 'B1 锅炉房木门',
    });

    // Cast-Iron Furnace Boiler + Warm Ember Grate + Overhead Copper Steam Pipes
    this._addBox(zg, 5.6, yb + 1.15, -7.8, 2.0, 2.3, 1.6, this.matCastIron);
    this._addContactAO(zg, 5.6, yb, -7.8, 2.6, 2.2);
    this.boilerEmberMat = new THREE.MeshStandardMaterial({ color: 0x3b1208, emissive: 0xff5a18, emissiveIntensity: 2.2 });
    this._addProp(zg, 4.58, yb + 0.72, -7.8, 0.08, 0.45, 0.75, this.boilerEmberMat);
    this.boilerLight = this._registerVirtualLight(new THREE.Vector3(3.9, yb + 0.9, -7.8), 0xff6b28, 7.5, 9.5, 1.5, true, 0);

    for (const py of [yb + 2.82, yb + 2.98]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 16.0, 8), this.matCopperPipe);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(1.2, py, -4.5);
      pipe.userData.mergeStatic = true;
      zg.add(pipe);
    }

    // Smuggling Weapon Crates & Timber Support Pillars
    for (const [cx, cz] of [[-4.2, -4.2], [-3.4, -10.4], [2.4, -10.2], [6.0, -11.4]]) {
      this._addBox(zg, cx, yb + 0.45, cz, 1.4, 0.9, 0.95, this.matFurniture);
      this._addContactAO(zg, cx, yb, cz, 1.8, 1.35);
    }
    this._addBox(zg, 2.4, yb + 1.55, -7.2, 0.32, 3.1, 0.32, this.matTrimWood);

    // B1 Secondary Electrical Panel mounted flush on west face of x=0 wall!
    const b1Br = new THREE.Group();
    b1Br.position.set(-0.20, yb + 1.45, -5.2);
    const bBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.46), this.matDarkSteel);
    const bLed = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), new THREE.MeshBasicMaterial({ color: 0x38ff8c }));
    bLed.position.set(-0.10, 0.18, 0.14);
    b1Br.add(bBox, bLed);
    zg.add(b1Br);
    this.b1BreakerBox = this._buildBreakerSwitch(b1Br, bLed, -Math.PI / 2);

    // B1 Extinguisher mounted flush on east face of x=0 wall!
    this._addWallExtinguisher(zg, 0.24, yb + 1.0, -4.6, 1, 0);

    // Ceiling-flush B1 lighting (B1 ceiling = -0.12)
    this._addShootableLight(zg, 3.4, -0.12, -5.6, 0xffb86a, 11.0, 12, true, true);
    this._addShootableLight(zg, -3.4, -0.12, -7.8, 0xc8def5, 9.5, 11, true, true);

    // West B1 -> 1F Rear Pantry Stairs (clear bottom & top landings!)
    this._addStaircase(zg, -7.05, 2.1, -11.2, -6.8, yb, 0.0, { isStone: false, withRail: true, railSide: 'inner' });
  }

  // ===== ZONE: 1F PARLOR LIVING, EAST DINING & KITCHEN (y = 0.00) =====
  _buildFloor1() {
    const zg = this.zoneGroups.F1;

    // 1F Floor Slabs (100% solid East side; exact flush NW cutout for West B1->1F stairs at x:-8.5..-5.8, z:-11.2..-6.8)
    this._addBox(zg, 1.35, -0.06, -4.5, 14.3, 0.12, 17.0, this.matWoodFloor, { castShadow: false });
    this._addBox(zg, -7.15, -0.06, -1.4, 2.7, 0.12, 10.8, this.matWoodFloor, { castShadow: false });
    this._addBox(zg, -7.15, -0.06, -12.1, 2.7, 0.12, 1.8, this.matWoodFloor, { castShadow: false });
    // Guardrail protecting NW B1 stair opening
    this._addGuardrail(zg, -5.8, -11.2, -5.8, -6.9, 0.0, this.matTrimWood);

    // Timber Ceiling Beams (flush with 1F ceiling y = 3.21)
    for (const bz of [1.2, -4.5, -8.8]) {
      this._addProp(zg, 0.8, 3.14, bz, 15.0, 0.14, 0.20, this.matTrimWood);
    }

    // West 1F->2F stair partition wall (leaves wide z:1.0..3.8 entry!)
    this._addBox(zg, -5.8, 1.61, -1.75, 0.22, 3.22, 5.5, this.matPlaster);
    // East Dining Partition with wide 2.2m archway at z = -0.5
    this._addWallWithOpening(zg, 'z', 2.8, -4.5, 3.82, 0.0, 3.22, 0.22, this.matPlaster, -0.5, 2.2, 2.5);
    // Kitchen Partition at z = -4.5 with framed pass-through window (x:-3.25..-1.65) + exact Kitchen Door at x = 1.4
    this._addBox(zg, -5.785, 1.61, -4.5, 5.07, 3.22, 0.22, this.matPlaster);
    this._addBox(zg, -0.495, 1.61, -4.5, 2.31, 3.22, 0.22, this.matPlaster);
    this._addBox(zg, -2.45, 0.55, -4.5, 1.60, 1.10, 0.22, this.matPlaster);
    this._addBox(zg, -2.45, 2.76, -4.5, 1.60, 0.92, 0.22, this.matPlaster);
    this._addWallWithDoor(zg, 'x', -4.5, 0.66, 8.32, 0.0, 3.22, 0.22, this.matPlaster, 1.4, {
      label: '1F 厨房木门',
    });
    // Proper mahogany window casing & cross muntins framing the dark architectural glass pane
    this._addProp(zg, -2.45, 1.10, -4.5, 1.72, 0.06, 0.30, this.matTrimWood); // Sill
    this._addProp(zg, -2.45, 2.30, -4.5, 1.72, 0.06, 0.28, this.matTrimWood); // Header
    this._addProp(zg, -3.25, 1.70, -4.5, 0.07, 1.24, 0.28, this.matTrimWood); // Left jamb
    this._addProp(zg, -1.65, 1.70, -4.5, 0.07, 1.24, 0.28, this.matTrimWood); // Right jamb
    this._addProp(zg, -2.45, 1.70, -4.5, 0.04, 1.18, 0.05, this.matTrimWood); // Center vertical muntin
    this._addProp(zg, -2.45, 1.70, -4.5, 1.56, 0.04, 0.05, this.matTrimWood); // Center horizontal muntin
    this._addShatterGlass(zg, -2.45, 1.70, -4.5, 1.54, 1.14, 0.03);
    this.auditWallProps.push({
      label: 'KitchenPassThroughWindow',
      minX: -3.29, maxX: -1.61,
      minY: 1.07, maxY: 2.33,
      minZ: -4.65, maxZ: -4.35,
    });

    // Baseboards, Crown Molding & Wall Seam AO
    this._addProp(zg, 0.0, 0.09, -12.78, 16.8, 0.18, 0.05, this.matTrimWood);
    this._addProp(zg, -2.2, 3.16, -4.36, 12.2, 0.10, 0.08, this.matTrimWood);
    this._addProp(zg, 2.2, 3.16, -4.64, 12.2, 0.10, 0.08, this.matTrimWood);
    this._addWallSeamAO(zg, 0, 0, -4.36, 14.0, 0, 0.48);
    this._addWallSeamAO(zg, 0, 0, -4.64, 14.0, Math.PI, 0.48);
    this._addWallSeamAO(zg, -5.66, 0, -1.75, 5.5, Math.PI / 2, 0.46);
    this._addWallSeamAO(zg, 8.30, 0, -4.5, 16.6, -Math.PI / 2, 0.48);

    // 1F Parlor Living Room: Rug, Sofa, 4-Legged Coffee Table, Fireplace, CRT TV + Pedestal, Sideboard + Lamp
    const rug1 = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.8), this.matRug);
    rug1.rotation.x = -Math.PI / 2;
    rug1.position.set(-1.3, 0.015, 0.2);
    rug1.receiveShadow = true;
    zg.add(rug1);

    this._addBox(zg, -2.0, 0.38, 1.2, 2.4, 0.76, 0.96, this.matLeather);
    this._addBox(zg, -2.0, 0.85, 1.62, 2.4, 0.62, 0.22, this.matLeather);
    this._addContactAO(zg, -2.0, 0, 1.24, 2.9, 1.44);

    // Grounded 4-Legged Coffee Table!
    this._addTable(zg, -0.8, 0.0, -0.4, 1.5, 0.46, 0.86, this.matFurniture);
    this._addMug(zg, -0.4, 0.46, -0.35, 0.4);
    this._addBottle(zg, -1.1, 0.46, -0.48, 0.25, 0.95);
    this._addScatteredPapers(zg, -0.8, 0.46, -0.36, 3, 0.22, 11);

    // Fireplace Hearth flush against x = -5.8 parlor wall
    this._addProp(zg, -5.52, 0.56, -0.5, 0.34, 1.12, 1.35, this.matCastIron);
    this._addProp(zg, -5.48, 1.15, -0.5, 0.44, 0.10, 1.56, this.matTrimWood);
    this.fireplaceEmberMat = new THREE.MeshStandardMaterial({ color: 0x3b150a, emissive: 0xff5a18, emissiveIntensity: 2.1 });
    this._addProp(zg, -5.44, 0.18, -0.5, 0.24, 0.14, 0.62, this.fireplaceEmberMat);
    this.fireplaceLight = this._registerVirtualLight(new THREE.Vector3(-4.9, 0.4, -0.5), 0xff6b28, 3.8, 6.0, 1.6, true, 1);

    // Sideboard + Table Lamp + Oil Painting (cleanly separated 0.59m from kitchen window!)
    this._addBox(zg, -0.45, 0.44, -4.08, 1.65, 0.88, 0.54, this.matTrimWood, { tileSize: 0 });
    this._addContactAO(zg, -0.45, 0, -4.08, 2.05, 0.90);
    this._addTableLamp(zg, 0.12, 0.88, -4.08);
    this._addFramedArt(zg, -0.45, 1.82, -4.37, 1.12, 0.80, 0, 0);
    this._addRadiator(zg, -2.45, 0, -4.30, 0);

    // CRT TV + Solid Pedestal Stand flush on cabinet top!
    this._addBox(zg, 2.32, 0.36, -2.5, 0.58, 0.72, 1.9, this.matTrimWood);
    this._addProp(zg, 2.40, 0.79, -2.5, 0.26, 0.14, 0.56, this.matDarkSteel); // TV Pedestal!
    this._addProp(zg, 2.46, 1.30, -2.5, 0.12, 0.92, 1.56, this.matDarkSteel);
    this.tvScreenMat = new THREE.MeshBasicMaterial({ map: this.textures.cache.tvScreen, color: 0xcce8ff });
    const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.80), this.tvScreenMat);
    tvScreen.rotation.y = -Math.PI / 2;
    tvScreen.position.set(2.39, 1.30, -2.5);
    tvScreen.userData = { breakableTV: true };
    this.tvScreenMesh = tvScreen;
    this.breakableMeshes.push(tvScreen);
    zg.add(tvScreen);
    this.tvLight = this._registerVirtualLight(new THREE.Vector3(1.8, 1.30, -2.5), 0x4ea8ff, 5.8, 8.5, 1.7, true, 1);

    // East Dining Room: Grounded 4-Legged Dining Table + 4 Grounded Chairs!
    this._addTable(zg, 5.4, 0.0, -0.8, 2.1, 0.78, 1.15, this.matFurniture);
    this._addChair(zg, 4.8, 0.0, -1.65, 0);
    this._addChair(zg, 6.0, 0.0, -1.65, 0);
    this._addChair(zg, 4.8, 0.0, 0.05, Math.PI);
    this._addChair(zg, 6.0, 0.0, 0.05, Math.PI);
    this._addFramedArt(zg, 8.29, 1.85, -0.8, 1.25, 0.84, -Math.PI / 2, 2);
    this._addBookshelf(zg, 4.4, 0, -4.18, 0);

    // Rear Kitchen & Pantry: Island + Range Hood with Ceiling Exhaust Chimney Duct!
    this._addBox(zg, 2.6, 0.52, -8.4, 3.2, 1.04, 1.1, this.matDarkSteel);
    this._addContactAO(zg, 2.6, 0, -8.4, 3.7, 1.6);
    this._addProp(zg, 2.6, 2.48, -8.4, 2.4, 0.42, 0.9, this.matDarkSteel);
    this._addProp(zg, 2.6, 2.95, -8.4, 0.55, 0.54, 0.45, this.matDarkSteel); // Duct flush to ceiling y=3.21!
    this._addBox(zg, 7.6, 1.05, -11.6, 0.95, 2.1, 0.95, this.matReinforcedDoor);
    this._addBox(zg, -1.4, 0.52, -12.2, 3.8, 1.04, 0.9, this.matFurniture);
    this._addWallExtinguisher(zg, 4.6, 1.0, -4.74, 0, -1); // Flush on north face of kitchen wall!
    this._addBottle(zg, 3.6, 1.04, -8.4, 0.28, 1.0);
    this._addMug(zg, 1.8, 1.04, -8.2, 1.1);

    // Interactive Act I Story Clue: cracked burner phone + handwritten tripwire note on kitchen island
    const clueGroup = new THREE.Group();
    clueGroup.position.set(2.6, 1.055, -8.2);
    const noteSheet = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.008, 0.34), this.matPaper);
    noteSheet.rotation.y = 0.22;
    const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.016, 0.16), this.matCastIron);
    phoneBody.position.set(0.11, 0.010, -0.04);
    phoneBody.rotation.y = -0.35;
    const phoneScrMat = new THREE.MeshStandardMaterial({ color: 0xffaa44, emissive: 0xff8c22, emissiveIntensity: 1.65, roughness: 0.2 });
    const phoneScr = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.125), phoneScrMat);
    phoneScr.rotation.x = -Math.PI / 2;
    phoneScr.rotation.z = -0.35;
    phoneScr.position.set(0.11, 0.020, -0.04);
    clueGroup.add(noteSheet, phoneBody, phoneScr);
    zg.add(clueGroup);
    this.storyClue1F = {
      group: clueGroup,
      screenMat: phoneScrMat,
      position: clueGroup.position.clone(),
      found: false,
    };

    // Ceiling-flush 1F lighting (1F ceiling = 3.21)
    this._addShootableLight(zg, 0.2, 3.21, -0.6, 0xffbe76, 10.5, 12.0, false, true);
    this._addShootableLight(zg, 5.4, 3.21, -0.8, 0xffb86a, 8.8, 10.0, false, true);
    this._addShootableLight(zg, 1.6, 3.21, -8.4, 0xd8ecff, 10.5, 12.0, true, true);

    // West 1F -> 2F Staircase
    this._addStaircase(zg, -7.05, 2.1, 2.2, -2.4, 0.0, 3.45, { railSide: 'inner' });
  }

  // ===== ZONE: 2F CORRIDOR, STUDY, BEDROOM, BATH & RADIO/IED WORKSHOP (y = 3.45) =====
  _buildArchive() {
    const cover = new THREE.MeshStandardMaterial({color:0x63241d, roughness:.71});
    const gilt = new THREE.MeshStandardMaterial({color:0xc69347,metalness:.42,roughness:.38,emissive:0x311802});
    const body = new THREE.MeshStandardMaterial({color:0x22433d,roughness:.54,metalness:.23});
    const part = (p,w,h,d,x,y,z,mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
      m.position.set(x,y,z);
      p.add(m);
      return m;
    };
    // Red dispatch ledger sits on the western crate, outside the navigation space.
    const book = new THREE.Group();
    book.position.set(-4.2,-3.20+.90,-4.2);
    book.rotation.y = -.27;
    this.zoneGroups.B1.add(book);
    part(book,.30,.038,.39,0,.022,0,this.matPaper);
    for (const h of [.003,.043]) part(book,.318,.006,.404,0,h,0,cover);
    part(book,.022,.05,.405,-.15,.025,0,cover);
    part(book,.155,.004,.075,0,.047,-.05,gilt);
    for(const z of [-.16,.16]) part(book,.311,.002,.006,0,.047,z,gilt);
    part(book,.028,.002,.092,.083,.048,.16,this.matRedPaint);
    mergeGroupMeshes(book);
    this.ledger = {position:book.position.clone().setY(book.position.y+.05), found:false};

    const box = new THREE.Group();
    box.position.set(-2.94,3.45+.84,3.08);
    this.zoneGroups.F2.add(box);
    part(box,.44,.104,.30,0,.052,0,body);
    for(const x of [-.186,.186]) part(box,.018,.105,.304,x,.053,0,gilt);
    part(box,.31,.004,.214,0,.106,0,this.matPaper);
    part(box,.044,.006,.202,.076,.109,0,cover);
    const lid = new THREE.Group();
    lid.position.set(0,.116,.15);
    box.add(lid);
    part(lid,.444,.022,.303,0,.006,-.15,body);
    part(lid,.14,.009,.065,0,.021,-.14,gilt);
    for (const x of [-.186,.186]) part(lid,.018,.024,.309,x,.007,-.15,gilt);
    for (let i=0;i<4;i++) part(box,.017,.038,.018,i*.026-.039,.073,-.154,gilt);
    mergeGroupMeshes(box,new Set([lid]));
    mergeGroupMeshes(lid);
    this.studyCase = {position:box.position.clone().setY(box.position.y+.12), lid, found:false};
  }

  _buildFloor2() {
    const zg = this.zoneGroups.F2;
    const y2 = 3.45;

    // 2F Floor Slabs (East side 100% SOLID! Exact flush West 1F->2F stair cutout at x:-8.5..-5.8, z:-2.4..+2.2)
    this._addBox(zg, 1.35, y2 - 0.12, -4.5, 14.3, 0.24, 17.0, this.matFloorSlab);
    this._addBox(zg, -7.15, y2 - 0.12, -7.7, 2.7, 0.24, 10.6, this.matFloorSlab);
    this._addBox(zg, -7.15, y2 - 0.12, 3.1, 2.7, 0.24, 1.8, this.matFloorSlab);
    this._addGuardrail(zg, -5.8, -2.4, -5.8, 2.2, y2, this.matTrimWood);

    // South Study (x:-5.6..+0.4, z:+0.8..+3.8) — exact parametric door at x = -2.4
    this._addBox(zg, -5.6, y2 + 1.6, 2.3, 0.22, 3.2, 3.0, this.matPlaster);
    this._addBox(zg, 0.4, y2 + 1.6, 2.3, 0.22, 3.2, 3.0, this.matPlaster);
    this._addWallWithDoor(zg, 'x', 0.8, -5.6, 0.4, y2, 3.2, 0.22, this.matPlaster, -2.4, {
      label: '2F 书房木门',
    });

    // North Wall along z = -5.0 with EXACT Bedroom Ambush Door (-2.6) & Workshop Tripwire Door (+3.2)!
    this._addWallWithDoor(zg, 'x', -5.0, -8.32, 0.4, y2, 3.2, 0.22, this.matPlaster, -2.6, {
      label: '2F 卧室木门',
    });
    this.bedroomDoor = this.doors[this.doors.length - 1];
    this._addWallWithDoor(zg, 'x', -5.0, 0.4, 8.32, y2, 3.2, 0.22, this.matPlaster, 3.2, {
      label: '2F 电台工坊门',
      hasTripwire: true,
    });
    // Dividing wall between Bedroom & Radio Workshop
    this._addBox(zg, 0.4, y2 + 1.6, -8.9, 0.22, 3.2, 7.8, this.matPlaster);

    // En-suite bathroom inside NW bedroom corner (x:-8.3..-4.6, z:-12.8..-9.2)
    this._addBox(zg, -6.46, y2 + 1.6, -9.2, 3.72, 3.2, 0.20, this.matPlaster);
    this._addWallWithDoor(zg, 'z', -4.6, -12.82, -9.2, y2, 3.2, 0.20, this.matPlaster, -11.0, {
      label: '2F 浴室木门',
    });

    // Corridor Runner Rug & Art
    const rug2 = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.9), this.matRug);
    rug2.rotation.x = -Math.PI / 2;
    rug2.position.set(0.2, y2 + 0.015, -2.0);
    zg.add(rug2);
    this._addWallSeamAO(zg, 0, y2, -4.86, 15.0, 0, 0.44);
    this._addFramedArt(zg, 0.2, y2 + 1.85, -4.84, 0.88, 1.05, 0, 1);

    // 2F Study Furniture
    this._addBookshelf(zg, -5.0, y2, 2.4, Math.PI / 2);
    this._addTable(zg, -2.6, y2, 3.1, 1.6, 0.84, 0.72, this.matFurniture);
    this._addTableLamp(zg, -2.1, y2 + 0.84, 3.1);

    // 2F Master Bedroom + Bathroom (bed & nightstand shifted East to keep bathroom doorway at x=-4.6, z=-11.0 wide open!)
    this._addPleatedCurtains(zg, -2.4, y2, -12.78, 1.75, 2.05, 0);
    this._addBox(zg, -1.70, y2 + 0.34, -10.8, 2.1, 0.68, 2.4, this.matFabric);
    this._addContactAO(zg, -1.70, y2, -10.8, 2.55, 2.85);
    this._addBox(zg, -0.10, y2 + 0.36, -11.4, 0.6, 0.72, 0.6, this.matTrimWood);
    this._addContactAO(zg, -0.10, y2, -11.4, 0.9, 0.9);
    this._addTableLamp(zg, -0.10, y2 + 0.72, -11.4);
    this._addRadiator(zg, -2.4, y2, -12.6, 0);
    this._addBox(zg, -7.2, y2 + 0.45, -12.0, 0.9, 0.9, 0.6, this.matPorcelain);

    // 2F Radio & IED Bomb Workshop
    this._addPleatedCurtains(zg, 3.4, y2, -12.78, 1.65, 2.05, 0);
    this._addBox(zg, 7.2, y2 + 1.05, -10.8, 1.1, 2.1, 0.9, this.matDarkSteel);
    this._addTable(zg, 4.2, y2, -10.8, 2.0, 0.88, 0.95, this.matFurniture);
    this._addCord(zg, [[7.0, y2 + 0.8, -10.4], [5.5, y2 + 0.3, -10.6], [4.6, y2 + 0.88, -10.8]]);

    // Disarmable IED Bomb Workbench Objective (flush on workbench top y2 + 0.88!)
    const iedGroup = new THREE.Group();
    iedGroup.position.set(4.2, y2 + 0.98, -10.8);
    const iedBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, 0.34), this.matDarkSteel);
    const iedCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 10), this.matRedPaint);
    iedCyl.rotation.z = Math.PI / 2;
    iedCyl.position.set(0, 0.14, 0.04);
    const iedLedMat = new THREE.MeshBasicMaterial({ color: 0xff2b22 });
    const iedLed = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), iedLedMat);
    iedLed.position.set(0.14, 0.14, -0.10);
    iedGroup.add(iedBody, iedCyl, iedLed);
    zg.add(iedGroup);
    this.iedBomb = { group: iedGroup, led: iedLed, ledMat: iedLedMat, disarmed: false, position: iedGroup.position.clone() };

    // Ceiling-flush 2F lighting (2F ceiling = 6.66)
    this.flickerTube = this._addShootableLight(zg, 0.0, 6.66, -2.0, 0xd8eeff, 11, 13, true, true);
    this._addShootableLight(zg, -2.4, 6.66, -9.2, 0xffbe72, 10, 11, false, true);
    this._addShootableLight(zg, 3.6, 6.66, -9.2, 0x8ad8ff, 10, 11, true, true);

    this.backupRedLight = this._registerVirtualLight(new THREE.Vector3(7.6, y2 + 2.35, -8.8), 0xff2e22, 3.6, 9.5, 1.5, true, 2);

    // East 2F -> 3F Staircase (2.6m clear bottom landing!)
    this._addStaircase(zg, 7.05, 2.1, -2.4, 2.2, y2, 6.90, { railSide: 'inner' });
  }

  // ===== ZONE: 3F PENTHOUSE WAR ROOM, HOSTAGE ANNEX & STORMY ROOFTOP (y = 6.90) =====
  _buildFloor3AndRooftop() {
    const zg = this.zoneGroups.F3;
    const y3 = 6.90;

    // 3F Floor Slabs (exact flush East 2F->3F stair cutout at x:+5.8..+8.5, z:-2.4..+2.2)
    this._addBox(zg, -1.35, y3 - 0.12, -4.5, 14.3, 0.24, 17.0, this.matFloorSlab);
    this._addBox(zg, 7.15, y3 - 0.12, -7.7, 2.7, 0.24, 10.6, this.matFloorSlab);
    this._addBox(zg, 7.15, y3 - 0.12, 3.1, 2.7, 0.24, 1.8, this.matFloorSlab);
    this._addBox(zg, 0, y3 + 3.3, -4.5, 17.3, 0.3, 17.3, this.matCeiling);
    this._addGuardrail(zg, 5.8, -2.4, 5.8, 2.2, y3, this.matTrimWood);

    // Armored C4 Breach Wall along x = 2.6 with exact C4 door at z = -2.0
    this._addWallWithDoor(zg, 'z', 2.6, -12.82, 3.82, y3, 3.2, 0.28, this.matPlaster, -2.0, {
      label: '3F 顶楼指挥室装甲门 [C4 破门]',
      isBreachC4: true,
    });

    // 3F Hostage Annex (x:-8.3..-1.6, z:-12.8..-8.2) — wide 4.2m rooftop corridor x:-1.6..+2.6!
    this._addWallWithDoor(zg, 'x', -8.2, -8.32, -1.6, y3, 3.2, 0.22, this.matPlaster, -4.6, {
      label: '3F 人质夹室门',
      hasTripwire: true,
    });
    this._addBox(zg, -1.6, y3 + 1.6, -10.5, 0.22, 3.2, 4.6, this.matPlaster);

    // Central Grounded War Map Table & Evidence Board (clear of C4 door!)
    const rug3 = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 6.2), this.matRug);
    rug3.rotation.x = -Math.PI / 2;
    rug3.position.set(-3.4, y3 + 0.015, -3.5);
    zg.add(rug3);
    this._addTable(zg, -3.4, y3, -3.5, 2.1, 0.92, 4.0, this.matDarkSteel, this.matCastIron, 0.12);
    const mapPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 2.1), this.matIntelMap);
    mapPlane.rotation.x = -Math.PI / 2;
    mapPlane.position.set(-3.4, y3 + 0.925, -4.3);
    zg.add(mapPlane);

    const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 1.32), this.matEvidenceBoard);
    boardFace.position.set(2.44, y3 + 1.82, -5.6);
    boardFace.rotation.y = -Math.PI / 2;
    zg.add(boardFace);

    this._addBookshelf(zg, -7.8, y3, -4.4, Math.PI / 2);
    this._addBookshelf(zg, -7.8, y3, -1.4, Math.PI / 2);
    this._addWallExtinguisher(zg, -2.2, y3 + 1.0, -7.96, 0, 1); // Flush on south face of Annex wall!

    // 3F Encrypted Intel Laptop (flush on War Table top y3 + 0.92!)
    const laptop = new THREE.Group();
    laptop.position.set(-3.4, y3 + 0.94, -2.4);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.38), this.matDarkSteel);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(.52,.34,.03),this.matCastIron);
    shell.position.set(0,.18,-.17);
    shell.rotation.x = -.2;
    let map = null;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width=512; canvas.height=320;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#080f14'; ctx.fillRect(0,0,512,320);
      ctx.font='bold 22px monospace'; ctx.fillStyle='#d9f8f7';
      ctx.fillText('NIGHTFALL   /   27',22,40);
      ctx.font='15px monospace'; ctx.fillStyle='#7a969e';
      ctx.fillText('CAMDEN    /    SECURE TRANSFER',22,69);
      ctx.fillStyle='#739998'; ctx.fillRect(22,84,468,2);
      for(let k=0;k<6;k++){
        const y=108+k*24;
        ctx.fillStyle='#b7e6e3';
        ctx.fillText('M-'+(1246+k*2),24,y+6);
        ctx.fillRect(126,y,88+(k*59)%90,5);
        ctx.fillStyle='#39545e';
        ctx.fillRect(322,y-4,155,13);
      }
      ctx.fillStyle='#e6fcff'; ctx.font='bold 17px monospace';
      ctx.fillText('12 RECORDS    /    ENCRYPTED',22,287);
      map=new THREE.CanvasTexture(canvas);
      map.colorSpace=THREE.SRGBColorSpace;
    }
    const scrMat = new THREE.MeshBasicMaterial({color:0x9decff,map});
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(.483,.304),scrMat);
    screen.position.z=.016;
    shell.add(screen);
    const keyboard=new THREE.Group();
    for(let y=0;y<5;y++) for(let x=0;x<13;x++) {
      const cap=new THREE.Mesh(new THREE.BoxGeometry(.029,.005,.023),this.matCastIron);
      cap.position.set((x-6)*.033,.023,-.101+y*.027);
      keyboard.add(cap);
    }
    mergeGroupMeshes(keyboard);
    const light = new THREE.Mesh(new THREE.BoxGeometry(.063,.003,.012),new THREE.MeshBasicMaterial({color:0x60eddf}));
    light.position.set(.202,.022,.158);
    laptop.add(base,shell,keyboard,light);
    zg.add(laptop);
    this.intelTerminal = {group:laptop, screenMat:scrMat, indicator:light, position:laptop.position.clone()};

    // Ceiling-flush 3F lighting (3F ceiling = 10.05)
    this._addShootableLight(zg, -3.0, 10.05, -3.5, 0xffaa62, 13.5, 14, true, true);
    this._addShootableLight(zg, -4.6, 10.05, -10.8, 0xffb878, 9.5, 10, false, true);
    this._addShootableLight(zg, 4.4, 10.05, -2.0, 0xff3b3b, 9.0, 9, false, true);

    // === 3F STORMY ROOFTOP TERRACE (x: -2.4..6.2, z: -17.4..-12.8) ===
    this._addBox(zg, 1.9, y3 - 0.12, -15.2, 8.8, 0.24, 4.8, this.matSlateRoof, { castShadow: false });
    this._addBox(zg, -2.4, y3 + 0.55, -15.2, 0.32, 1.1, 4.8, this.matBrick);
    this._addBox(zg, 6.3, y3 + 0.55, -15.2, 0.32, 1.1, 4.8, this.matBrick);
    this._addBox(zg, 1.9, y3 + 0.55, -17.5, 8.8, 1.1, 0.32, this.matBrick);
    this._addBox(zg, 3.6, y3 + 0.55, -14.8, 1.4, 1.1, 1.2, this.matDarkSteel);
    this._addBox(zg, -0.8, y3 + 0.8, -16.4, 1.2, 1.6, 0.9, this.matBrick);
    // Rooftop wall-mounted sconce flush on exterior north face of building!
    this._addShootableLight(zg, 1.8, y3 + 2.5, -13.28, 0xffb466, 9, 12, false, false, false);

    // Circling SAS Helicopter Searchlight Volumetric Cone overhead on Stormy Rooftop
    this.heliPivot = new THREE.Group();
    this.heliPivot.position.set(2.0, y3 + 12.0, -15.2);
    const beamGeo = new THREE.ConeGeometry(3.2, 14.0, 22, 1, true);
    beamGeo.translate(0, -7.0, 0);
    this.heliBeamMat = new THREE.MeshBasicMaterial({
      color: 0xc8e4ff,
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hBeam = new THREE.Mesh(beamGeo, this.heliBeamMat);
    hBeam.rotation.x = 0.32;
    hBeam.userData.noAO = true;
    this.heliPivot.add(hBeam);
    zg.add(this.heliPivot);
  }

  _buildAlleyRainAndDust() {
    const zg = this.zoneGroups.OUTDOORS;
    const count = 480;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 24;
      const y = Math.random() * 11;
      const z = 4.3 + Math.random() * 12;
      const idx = i * 6;
      pos[idx] = x; pos[idx + 1] = y; pos[idx + 2] = z;
      pos[idx + 3] = x + 0.05; pos[idx + 4] = y - 0.52; pos[idx + 5] = z + 0.03;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainPos = pos;
    this.rainLines = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x9acaff, transparent: true, opacity: 0.24, depthWrite: false })
    );
    this.rainLines.userData.noAO = true;
    zg.add(this.rainLines);

    const WetAlleyReflectorShader = {
      name: 'WetAlleyReflectorShader',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uTime: { value: 0 },
        uCamPos: { value: new THREE.Vector3(0, 1.8, 10.8) },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 vProjUv;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vProjUv = textureMatrix * vec4(position, 1.0);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 color;
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform vec3 uCamPos;
        varying vec4 vProjUv;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        vec3 rippleLayer(vec2 uv, float scale, float speed, float offset) {
          vec2 gv = uv * scale + offset;
          vec2 id = floor(gv);
          vec2 f = fract(gv) - 0.5;
          float h = hash21(id);
          float t = fract(uTime * speed + h);
          vec2 jitter = (vec2(hash21(id + 1.3), hash21(id + 7.9)) - 0.5) * 0.44;
          vec2 diff = f - jitter;
          float d = length(diff);
          float radius = t * 0.28;
          float ring = 1.0 - smoothstep(0.0, 0.032, abs(d - radius));
          float env = (1.0 - t) * smoothstep(0.0, 0.14, t);
          vec2 dir = diff / max(0.001, d);
          return vec3(dir * ring * env, ring * env);
        }

        void main() {
          float n1 = sin(vUv.x * 9.5 + 0.4) * cos(vUv.y * 7.2 - 0.6);
          float n2 = sin(vUv.x * 19.0 - vUv.y * 14.0) * 0.40;
          float puddleCore = smoothstep(-0.18, 0.58, n1 + n2 + 0.28);
          float edgeFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y))
                         * smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
          float puddle = puddleCore * edgeFade;

          vec3 r1 = rippleLayer(vUv, 44.0, 1.25, 0.0);
          vec3 r2 = rippleLayer(vUv, 66.0, 1.55, 3.7) * 0.65;
          vec2 grad = r1.xy + r2.xy;
          float r = r1.z + r2.z;

          vec4 pUv = vProjUv;
          pUv.xy += grad * 0.014 * pUv.w;
          vec3 refl = texture2DProj(tDiffuse, pUv).rgb * color;

          vec3 V = normalize(uCamPos - vWorldPos);
          float fresnel = 0.22 + 0.68 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);

          vec3 specRing = vec3(0.55, 0.72, 0.90) * r * puddle * 0.075;
          vec3 finalCol = refl * fresnel * puddle * 0.92 + specRing;
          float alpha = clamp(puddle * fresnel * 0.78 + r * puddle * 0.08, 0.0, 0.86);
          gl_FragColor = vec4(finalCol, alpha);
        }
      `,
    };
    this.alleyReflector = new Reflector(new THREE.PlaneGeometry(17.0, 11.5), {
      color: 0xffffff,
      textureWidth: 256,
      textureHeight: 256,
      clipBias: 0.003,
      multisample: 0,
      shader: WetAlleyReflectorShader,
    });
    const origOnBeforeRender = this.alleyReflector.onBeforeRender;
    this.alleyReflector.onBeforeRender = (...args) => {
      this._reflFrame = (this._reflFrame + 1) % 2;
      if (this._reflFrame !== 0 && this._reflHasRendered) return;
      this._reflHasRendered = true;
      origOnBeforeRender.apply(this.alleyReflector, args);
    };
    this.alleyReflector.rotation.x = -Math.PI / 2;
    this.alleyReflector.position.set(-3.4, 0.008, 10.6); // Clear of East cellar pit cutout!
    this.alleyReflector.material.transparent = true;
    this.alleyReflector.material.depthWrite = false;
    this.alleyReflector.userData.noAO = true;
    this.rainRippleMat = this.alleyReflector.material;
    zg.add(this.alleyReflector);

    const dCount = 150;
    const dPos = new Float32Array(dCount * 3);
    for (let i = 0; i < dCount; i++) {
      dPos[i * 3] = (Math.random() - 0.5) * 16;
      dPos[i * 3 + 1] = -2.8 + Math.random() * 12.6;
      dPos[i * 3 + 2] = -12.5 + Math.random() * 16;
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    this.interiorDust = new THREE.Points(
      dGeo,
      new THREE.PointsMaterial({
        map: this.textures.cache.smokeParticle,
        color: 0xffe8c2,
        size: 0.028,
        transparent: true,
        opacity: 0.055,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.interiorDust.userData.noAO = true;
    this.group.add(this.interiorDust);
  }

  _mergeAllZones() {
    const exclude = new Set([
      ...this.occluderMeshes,
      ...this.doorMeshes,
      ...this.lightMeshes,
      ...this.glassMeshes,
      ...this.breakableMeshes,
    ]);
    for (const zg of Object.values(this.zoneGroups)) {
      mergeGroupMeshes(zg, exclude, { allowTransparent: false, onlyFlag: 'mergeStatic' });
      mergeGroupMeshes(zg, exclude, { allowTransparent: true, onlyFlag: 'mergeAO' });
    }
  }

  reset() {
    this.ledger.found = this.studyCase.found = false;
    this.studyCase.lid.rotation.x = 0;
    this.intelSecured = false;
    this.clue1Found = false;
    if (this.storyClue1F) {
      this.storyClue1F.found = false;
      this.storyClue1F.screenMat.color.setHex(0xffaa44);
      this.storyClue1F.screenMat.emissive.setHex(0xff8c22);
      this.storyClue1F.screenMat.emissiveIntensity = 1.65;
    }
    this.powerCut = false;
    for (const box of [this.breakerBox, this.b1BreakerBox]) {
      if (!box) continue;
      box.led.material.color.setHex(0x38ff8c);
      this.setBreakerTravel(box, 0);
    }
    for (const d of this.doors) {
      d.state = 'CLOSED';
      d.targetAngle = 0;
      d.openSpeed = 8.5;
      d.pivot.rotation.y = 0;
      d.mesh.visible = true;
      d.hp = d.isBreachC4 ? 999 : 65;
      d.collider.enabled = true;
      d.breachTimer = 0;
      d.ambushFired = false;
      d.lockShot = false;
      d.tripwireDisarmed = false;
      if (d.tripwireGroup) d.tripwireGroup.visible = !!d.hasTripwire;
      if (d.knobMesh) d.knobMesh.visible = true;
      if (d.c4Visual) {
        d.c4Visual.visible = true;
        d.c4Visual.material.color.setHex(0xff9a2e);
      }
    }
    if (this.iedBomb) {
      this.iedBomb.disarmed = false;
      this.iedBomb.ledMat.color.setHex(0xff2b22);
    }
    if (this.intelTerminal) {
      this.intelTerminal.screenMat.color.setHex(0x9decff);
      this.intelTerminal.indicator.material.color.setHex(0x60eddf);
    }
    for (const l of this.shootableLights) {
      l.alive = true;
      l.bulb.visible = true;
      l.bulbMat.emissiveIntensity = l.baseEmissive;
      l.light.intensity = l.baseIntensity;
    }
    for (const g of this.glassPanes) {
      g.alive = true;
      g.mesh.visible = true;
    }
    for (const fw of this.facadeWindows) {
      fw.mesh.material = fw.litMat;
    }
    for (const ext of this.extinguishers) {
      ext.alive = true;
      ext.group.visible = true;
    }
    for (const bp of this.breakableProps) {
      bp.alive = true;
      bp.group.visible = true;
    }
    if (this.breachFlyingDoor) {
      this.zoneGroups.F3.remove(this.breachFlyingDoor);
      this.breachFlyingDoor = null;
    }
    this.breachDoorSettled = true;
    this.tvAlive = true;
    if (this.tvLight) this.tvLight.intensity = 5.8;
    if (this.tvScreenMat) {
      this.tvScreenMat.map = this.textures.cache.tvScreen;
      this.tvScreenMat.color.setHex(0xcce8ff);
      this.tvScreenMat.needsUpdate = true;
    }
    this.lightningTimer = 11 + Math.random() * 9;
    this.lightningFlash = 0;
    this.pendingThunderDelay = -1;
  }

  _buildBreakerSwitch(group, led, yaw) {
    const face = new THREE.Group();
    face.rotation.y = yaw;
    group.add(face);
    const enamel = new THREE.MeshStandardMaterial({color: 0x47505a, metalness: .24, roughness: .58});
    const brass = new THREE.MeshStandardMaterial({color: 0xe2ad53, metalness: .32, roughness: .42, emissive: 0x342006});
    const part = (parent, geo, mat, x,y,z) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x,y,z);
      parent.add(mesh);
      return mesh;
    };
    const plate = (p, w,h,d,m,x,y,z) => part(p,new THREE.BoxGeometry(w,h,d),m,x,y,z);
    plate(face,.268,.337,.014,enamel,0,-.014,.099);
    plate(face,.18,.234,.012,this.matDarkSteel,0,0,.112);
    for (const side of [-1,1]) {
      plate(face,.016,.20,.018,this.matCastIron,side*.079,0,.12);
      plate(face,.047,.006,.005,brass,0,side*.095,.122);
      for (const y of [-.15,.125]) {
        part(face,new THREE.CylinderGeometry(.008,.008,.007,8),this.matDarkSteel,side*.114,y,.11).rotation.x = Math.PI/2;
      }
    }
    // High-visibility enamel and two physical stops. The centre of this spindle
    // remains the unique interaction reference even while the handle swings.
    const handle = new THREE.Group();
    face.add(handle);
    handle.position.z = .137;
    part(handle,new THREE.CylinderGeometry(.021,.021,.164,16),enamel,0,0,0).rotation.z = Math.PI/2;
    for(const sx of [-.059,.059]) plate(handle,.014,.019,.109,this.matDarkSteel,sx,0,.05);
    const grip = new THREE.Group();
    grip.position.z=.106;
    handle.add(grip);
    part(grip,new THREE.CylinderGeometry(.016,.016,.154,16),brass,0,0,0).rotation.z = Math.PI/2;
    for (const x of [-.075,.075]) {
      part(grip,new THREE.CylinderGeometry(.018,.018,.009,14),this.matCastIron,x,0,0).rotation.z=Math.PI/2;
    }
    mergeGroupMeshes(handle, new Set([grip]));
    mergeGroupMeshes(grip);
    mergeGroupMeshes(face, new Set([handle]));
    const box = {group, led, handle, grip, position:group.position.clone()};
    this.setBreakerTravel(box,0);
    box.rest = grip.getWorldPosition(new THREE.Vector3());
    return box;
  }

  setBreakerTravel(box, fraction) {
    box.handle.rotation.x = THREE.MathUtils.lerp(-.82,.82,fraction);
  }

  cutMainPower() {
    if (this.powerCut) return false;
    this.powerCut = true;
    for (const box of [this.breakerBox, this.b1BreakerBox]) {
      if (!box) continue;
      box.led.material.color.setHex(0xff2b2b);
      this.setBreakerTravel(box, 1);
    }
    for (const l of this.shootableLights) {
      if (l.isInterior) {
        l.alive = false;
        l.bulbMat.emissiveIntensity = 0;
        l.light.intensity = 0;
      }
    }
    for (const fw of this.facadeWindows) {
      fw.mesh.material = this.matWinDark;
    }
    if (this.tvLight) this.tvLight.intensity = 0;
    if (this.tvScreenMat) this.tvScreenMat.color.setHex(0x0a0d12);
    return true;
  }

  disarmTripwire(door) {
    if (!door || !door.hasTripwire || door.tripwireDisarmed) return false;
    door.tripwireDisarmed = true;
    if (door.tripwireGroup) door.tripwireGroup.visible = false;
    return true;
  }

  disarmIed() {
    if (!this.iedBomb || this.iedBomb.disarmed) return false;
    this.iedBomb.disarmed = true;
    this.iedBomb.ledMat.color.setHex(0x38ff8c);
    return true;
  }

  ruptureExtinguisher(extObj) {
    if (!extObj || !extObj.alive) return false;
    extObj.alive = false;
    extObj.group.visible = false;
    return true;
  }

  shatterTV() {
    if (!this.tvAlive) return false;
    this.tvAlive = false;
    if (this.tvLight) this.tvLight.intensity = 0;
    if (this.tvScreenMat) {
      this.tvScreenMat.map = null;
      this.tvScreenMat.color.setHex(0x0a0d12);
      this.tvScreenMat.needsUpdate = true;
    }
    return true;
  }

  shatterProp(propObj) {
    if (!propObj || !propObj.alive) return false;
    propObj.alive = false;
    propObj.group.visible = false;
    return true;
  }

  shootLight(lightObj) {
    if (!lightObj || !lightObj.alive) return false;
    lightObj.alive = false;
    lightObj.bulb.visible = false;
    lightObj.light.intensity = 0;
    return true;
  }

  shatterGlass(pane) {
    if (!pane || !pane.alive) return false;
    pane.alive = false;
    pane.mesh.visible = false;
    return true;
  }

  getLightLevelAt(pos) {
    if (pos.z > 4.2 && pos.y > -0.5) return 0.72;
    if (pos.y > 6.5 && pos.z < -12.8) return 0.58;
    let level = this.powerCut ? 0.03 : 0.16;
    for (const l of this.shootableLights) {
      if (!l.alive || !l.isInterior) continue;
      if (Math.abs(l.position.y - (pos.y + 1.4)) > 2.4) continue;
      const dist = pos.distanceTo(l.position);
      const reach = l.light.distance || 10;
      if (dist < reach) level += Math.pow(1 - dist / reach, 1.35) * (l.baseIntensity / 9.5);
    }
    if (!this.powerCut && this.tvLight && this.tvLight.intensity > 0.5 && Math.abs(pos.y) < 1.8) {
      const td = pos.distanceTo(this.tvLight.position);
      if (td < 7.5) level += (1 - td / 7.5) * 0.42;
    }
    return Math.min(1.0, level);
  }

  openDoor(door, kicked = false) {
    if (!door || door.isBreachC4) return false;
    if (door.state === 'OPEN' || door.state === 'BREACHED') return false;
    if (kicked) {
      door.state = 'OPEN';
      door.targetAngle = -Math.PI * 0.66;
      door.openSpeed = 14.5;
      door.collider.enabled = false;
      if (door.hasTripwire && !door.tripwireDisarmed) {
        door.tripwireDisarmed = true;
        if (door.tripwireGroup) door.tripwireGroup.visible = false;
        return 'TRIPWIRE_DETONATED';
      }
      return 'KICKED';
    }
    if (door.state === 'CLOSED') {
      door.state = 'PEEKED';
      door.targetAngle = -0.44;
      door.openSpeed = 3.2;
      door.collider.enabled = true;
      return 'PEEKED';
    }
    if (door.state === 'PEEKED') {
      door.state = 'OPEN';
      door.targetAngle = -Math.PI * 0.56;
      door.openSpeed = 5.4;
      door.collider.enabled = false;
      if (door.hasTripwire && !door.tripwireDisarmed) {
        door.tripwireDisarmed = true;
        if (door.tripwireGroup) door.tripwireGroup.visible = false;
        return 'TRIPWIRE_DETONATED';
      }
      return 'OPEN';
    }
    return false;
  }

  startC4Breach(door) {
    if (!door || !door.isBreachC4 || door.state !== 'CLOSED') return false;
    door.state = 'PLANTING';
    door.breachTimer = 1.35;
    if (door.c4Visual) door.c4Visual.material.color.setHex(0xff2222);
    return true;
  }

  isNearDoorLock(door, worldPoint) {
    if (!door || door.isBreachC4 || !door.knobMesh || door.lockShot) return false;
    const knobPos = new THREE.Vector3();
    door.knobMesh.getWorldPosition(knobPos);
    return knobPos.distanceTo(worldPoint) < 0.34;
  }

  shootDoorLock(door, kickWide = false) {
    if (!door || door.isBreachC4 || door.lockShot) return false;
    door.lockShot = true;
    if (door.knobMesh) door.knobMesh.visible = false;
    return this.openDoor(door, kickWide);
  }

  getFloorSurface(x, z, feetY) {
    if (z > 4.15 || feetY < -1.0 || (feetY > 5.8 && z < -12.8)) return 'stone';
    if (feetY < 1.2 && x > -3.9 && x < 1.3 && z > -1.7 && z < 2.1) return 'rug';
    if (feetY > 2.6 && feetY < 4.8 && x > -3.9 && x < 4.3 && z > -3.0 && z < -1.0) return 'rug';
    if (feetY > 5.8 && x > -5.8 && x < -1.0 && z > -6.6 && z < -0.4) return 'rug';
    return 'wood';
  }

  completeBreach(door) {
    door.state = 'BREACHED';
    door.mesh.visible = false;
    door.collider.enabled = false;
    if (door.c4Visual) door.c4Visual.visible = false;

    if (door.isBreachC4 && !this.breachFlyingDoor) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.42, 1.48), this.matReinforcedDoor);
      slab.position.copy(door.center);
      slab.castShadow = true;
      this.zoneGroups.F3.add(slab);
      this.breachFlyingDoor = slab;
      this.breachDoorVel.set(-7.5, 2.2, (Math.random() - 0.5) * 1.8);
      this.breachDoorRotVel.set(1.8, 3.2, 5.4);
      this.breachDoorSettled = false;
    }
  }

  _hasInteractLOS(eyePos, targetPos, ignoreDoorMesh = null) {
    this._interactDir.subVectors(targetPos, eyePos);
    const dist = this._interactDir.length();
    if (dist < 0.35) return true;
    this._interactDir.divideScalar(dist);
    this._interactRay.set(eyePos, this._interactDir);
    this._interactRay.far = Math.max(0.1, dist - 0.24);
    this._interactBlockers.length = 0;
    const occ = this.occluderMeshes || this.worldMeshes;
    for (let i = 0; i < occ.length; i++) this._interactBlockers.push(occ[i]);
    if (this.doorMeshes) {
      for (let i = 0; i < this.doorMeshes.length; i++) {
        const dm = this.doorMeshes[i];
        if (dm === ignoreDoorMesh) continue;
        const st = dm.userData.door?.state;
        if (st === 'CLOSED' || st === 'PLANTING') this._interactBlockers.push(dm);
      }
    }
    return this._interactRay.intersectObjects(this._interactBlockers, false).length === 0;
  }

  getNearestInteractable(playerPos, playerEye, playerFwd = null) {
    const candidates = [];
    const consider = (type, obj, targetPos, maxDist, priority, ignoreDoorMesh = null) => {
      const dist = playerEye.distanceTo(targetPos);
      if (dist > maxDist) return;
      if (!this._hasInteractLOS(playerEye, targetPos, ignoreDoorMesh)) return;
      let aimDot = 1.0;
      if (playerFwd) {
        this._interactDir.subVectors(targetPos, playerEye).normalize();
        aimDot = playerFwd.dot(this._interactDir);
        if (aimDot < 0.10) return; // Never prompt items behind the player's back!
      }
      const score = dist - priority * 0.45 - aimDot * 0.55;
      candidates.push({ type, obj, score });
    };

    if (!this.powerCut) {
      if (this.breakerBox && playerPos.z > 4.0) {
        consider('BREAKER', this.breakerBox, this.breakerBox.position, 2.0, 1.0);
      }
      if (this.b1BreakerBox && playerPos.y < -1.5) {
        consider('BREAKER', this.b1BreakerBox, this.b1BreakerBox.position, 2.1, 1.0);
      }
    }
    if (!this.ledger.found) consider('LEDGER',this.ledger,this.ledger.position,1.72,1.25);
    if (!this.studyCase.found) consider('CASE',this.studyCase,this.studyCase.position,1.72,1.25);
    if (this.storyClue1F && !this.storyClue1F.found) {
      consider('CLUE_1F', this.storyClue1F, this.storyClue1F.position, 2.3, 1.1);
    }
    if (this.iedBomb && !this.iedBomb.disarmed) {
      consider('IED_BOMB', this.iedBomb, this.iedBomb.position, 2.45, 1.25);
    }
    if (!this.intelSecured && this.intelTerminal) {
      consider('INTEL', this.intelTerminal, this.intelTerminal.position, 2.65, 1.2);
    }
    for (const d of this.doors) {
      if (d.state !== 'CLOSED' && d.state !== 'PEEKED') continue;
      if (Math.abs(d.center.y - playerEye.y) > 1.7) continue;
      const dist2D = playerPos.distanceTo(new THREE.Vector3(d.center.x, playerPos.y, d.center.z));
      if (dist2D > 2.85) continue;
      if (d.hasTripwire && !d.tripwireDisarmed && d.state === 'PEEKED') {
        consider('DISARM_TRIPWIRE', d, d.center, 3.0, 1.35, d.mesh);
      } else {
        consider(d.isBreachC4 ? 'BREACH_C4' : 'DOOR', d, d.center, 3.0, 0.85, d.mesh);
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.score - b.score);
    return { type: candidates[0].type, obj: candidates[0].obj };
  }

  getGroundHeight(x, z, feetY) {
    const isOutdoors = z > 4.15;
    let groundY = (isOutdoors && !(x > 5.3 && x < 7.7 && z < 9.2)) ? 0 : -3.20;

    for (const r of this.ramps) {
      if (x >= r.minX - 0.15 && x <= r.maxX + 0.15 && z >= r.minZ - 0.25 && z <= r.maxZ + 0.25) {
        const t = Math.max(0, Math.min(1, (z - r.minZ) / Math.max(0.01, r.maxZ - r.minZ)));
        const ry = r.yAtMinZ + t * (r.yAtMaxZ - r.yAtMinZ);
        if (ry <= feetY + 0.78 && ry > groundY) groundY = ry;
      }
    }

    for (const c of this.colliders) {
      if (c.enabled === false) continue;
      if (x >= c.minX - 0.16 && x <= c.maxX + 0.16 && z >= c.minZ - 0.16 && z <= c.maxZ + 0.16) {
        if (c.maxY <= feetY + 0.62 && c.maxY > groundY) groundY = c.maxY;
      }
    }
    return { groundY, onMetal: !isOutdoors && groundY > -0.2 };
  }

  resolveHorizontalCollision(pos, radius, feetY, height) {
    pos.x = Math.max(-12.5, Math.min(12.5, pos.x));
    pos.z = Math.max(-16.9, Math.min(17.0, pos.z));

    // 3-iteration solver so corner/furniture pushout NEVER forces player through an adjacent wall!
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const c of this.colliders) {
        if (c.enabled === false) continue;
        if (c.maxY <= feetY + 0.58 || c.minY >= feetY + height - 0.12) continue;

        const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          moved = true;
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const ov = radius - dist;
            pos.x += (dx / dist) * ov;
            pos.z += (dz / dist) * ov;
          } else {
            const dL = Math.abs(pos.x - c.minX), dR = Math.abs(c.maxX - pos.x);
            const dB = Math.abs(pos.z - c.minZ), dF = Math.abs(c.maxZ - pos.z);
            const m = Math.min(dL, dR, dB, dF);
            if (m === dL) pos.x = c.minX - radius;
            else if (m === dR) pos.x = c.maxX + radius;
            else if (m === dB) pos.z = c.minZ - radius;
            else pos.z = c.maxZ + radius;
          }
        }
      }
      if (!moved) break;
    }
  }

  updateDynamicShadowLights(playerPos) {
    this._updateLightPool(playerPos);
  }

  update(dt, timeSec, onBreachDetonate, onThunder, playerPos = null, quality = 'HIGH', allowReflector = true) {
    if (!this.group.visible) return;

    // ShellGroup is ALWAYS visible (zero vanishing front wall!). Cull only interior/exterior detail zones.
    if (!playerPos) {
      this.zoneGroups.OUTDOORS.visible = true;
      this.zoneGroups.B1.visible = false;
      this.zoneGroups.F1.visible = true;
      this.zoneGroups.F2.visible = false;
      this.zoneGroups.F3.visible = false;
    } else {
      const py = playerPos.y;
      const pz = playerPos.z;
      this.zoneGroups.OUTDOORS.visible = pz > 1.2 || py > 5.8 || (playerPos.x > 4.2 && py < 0.8);
      this.zoneGroups.B1.visible = py < 0.8 || (playerPos.x < -4.2 && pz < -5.2) || (playerPos.x > 4.2 && pz > 3.2);
      this.zoneGroups.F1.visible = py > -3.5 && py < 4.5;
      this.zoneGroups.F2.visible = py > 1.2 && py < 7.8;
      this.zoneGroups.F3.visible = py > 4.2;
    }

    if (!this.powerCut) {
      if (this.tvAlive && this.tvLight) {
        this.tvLight.intensity = 6.0 + Math.sin(timeSec * 14) * 1.3 + Math.sin(timeSec * 37) * 0.9;
      }
      if (this.flickerTube && this.flickerTube.alive) {
        const f = Math.sin(timeSec * 23) * Math.sin(timeSec * 7.3) > -0.65 ? 1.0 : 0.14;
        this.flickerTube.light.intensity = this.flickerTube.baseIntensity * f;
      }
    }

    this._updateLightPool(playerPos);

    const blinkFast = Math.floor(timeSec * 7) % 2 === 0;
    for (const d of this.doors) {
      if (d.tripwireLed && d.hasTripwire && !d.tripwireDisarmed) {
        d.tripwireLed.visible = blinkFast;
      }
    }
    if (this.iedBomb && !this.iedBomb.disarmed) {
      this.iedBomb.led.visible = Math.floor(timeSec * 4) % 2 === 0;
    }

    if (this.heliPivot && this.zoneGroups.F3.visible) {
      this.heliPivot.rotation.y = Math.sin(timeSec * 0.42) * 1.05;
      this.heliPivot.position.x = 2.0 + Math.cos(timeSec * 0.31) * 3.8;
    }

    if (this.breachFlyingDoor && !this.breachDoorSettled) {
      this.breachDoorVel.y -= 17.5 * dt;
      this.breachFlyingDoor.position.addScaledVector(this.breachDoorVel, dt);
      this.breachFlyingDoor.rotation.x += this.breachDoorRotVel.x * dt;
      this.breachFlyingDoor.rotation.y += this.breachDoorRotVel.y * dt;
      this.breachFlyingDoor.rotation.z += this.breachDoorRotVel.z * dt;
      if (this.breachFlyingDoor.position.y <= 6.96) {
        this.breachFlyingDoor.position.y = 6.96;
        if (Math.abs(this.breachDoorVel.y) > 1.3) {
          this.breachDoorVel.y *= -0.28;
          this.breachDoorVel.x *= 0.48;
        } else {
          this.breachDoorSettled = true;
          this.breachDoorVel.set(0, 0, 0);
          this.breachFlyingDoor.rotation.z = Math.PI / 2;
        }
      }
    }

    if (this.fireplaceLight && this.fireplaceEmberMat) {
      const ff = 0.85 + Math.sin(timeSec * 9.5) * 0.18;
      this.fireplaceLight.intensity = 3.6 * ff;
      this.fireplaceEmberMat.emissiveIntensity = 1.9 * ff;
    }
    if (this.boilerLight && this.boilerEmberMat) {
      const bf = 0.85 + Math.sin(timeSec * 6.8) * 0.16;
      this.boilerLight.intensity = 7.5 * bf;
      this.boilerEmberMat.emissiveIntensity = 2.2 * bf;
    }

    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 14 + Math.random() * 14;
      this.lightningFlash = 1.0;
      this.pendingThunderDelay = 0.65 + Math.random() * 0.6;
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
      const env = Math.max(0, Math.sin(this.lightningFlash * Math.PI * 2.6)) * this.lightningFlash;
      this.sunLight.intensity = 0.36 + env * 2.5;
      this.sunLight.color.lerpColors(this._baseSunColor, this._boltSunColor, Math.min(1, env * 1.4));
    } else if (this.sunLight.intensity !== 0.36) {
      this.sunLight.intensity = 0.36;
      this.sunLight.color.copy(this._baseSunColor);
    }
    if (this.pendingThunderDelay > 0) {
      this.pendingThunderDelay -= dt;
      if (this.pendingThunderDelay <= 0) {
        this.pendingThunderDelay = -1;
        if (onThunder) onThunder();
      }
    }

    if (this.studyCase.found) this.studyCase.lid.rotation.x = Math.min(1.46,this.studyCase.lid.rotation.x + dt*3.9);
    if (this.intelTerminal && !this.intelSecured) {
      this.intelTerminal.indicator.scale.x = .9 + Math.sin(timeSec*3)*.1;
    }

    for (const d of this.doors) {
      if (d.state === 'OPEN' || d.state === 'PEEKED') {
        const spd = d.openSpeed || 8.5;
        d.pivot.rotation.y = THREE.MathUtils.lerp(d.pivot.rotation.y, d.targetAngle, Math.min(1, dt * spd));
      } else if (d.state === 'PLANTING') {
        d.breachTimer -= dt;
        if (d.c4Visual) d.c4Visual.visible = Math.floor(d.breachTimer * 14) % 2 === 0;
        if (d.breachTimer <= 0) {
          this.completeBreach(d);
          if (onBreachDetonate) onBreachDetonate(d.center.clone());
        }
      }
    }

    if (this.storyClue1F && !this.storyClue1F.found) {
      this.storyClue1F.screenMat.emissiveIntensity = 1.2 + Math.sin(timeSec * 3.8) * 0.55;
    }

    if (this.rainLines) {
      const showRain = !playerPos || playerPos.z > 3.6 || (playerPos.y > 5.8 && playerPos.z < -12.6);
      this.rainLines.visible = showRain;
      if (showRain) {
        for (let i = 0; i < 480; i++) {
          const idx = i * 6;
          this.rainPos[idx + 1] -= 22 * dt;
          if (this.rainPos[idx + 1] < 0) this.rainPos[idx + 1] = 10.5;
          this.rainPos[idx + 4] = this.rainPos[idx + 1] - 0.52;
        }
        this.rainLines.geometry.attributes.position.needsUpdate = true;
      }
    }

    if (this.alleyReflector) {
      this.alleyReflector.visible = allowReflector && quality !== 'MEDIUM' && (!playerPos || (playerPos.z > 3.2 && playerPos.y > -0.6 && playerPos.y < 2.2));
      this.rainRippleMat.uniforms.uTime.value = timeSec;
      if (playerPos) {
        this.rainRippleMat.uniforms.uCamPos.value.set(playerPos.x, playerPos.y + 1.66, playerPos.z);
      }
    }

    if (this.interiorDust) {
      this.interiorDust.rotation.y = Math.sin(timeSec * 0.08) * 0.04;
    }
  }
}
