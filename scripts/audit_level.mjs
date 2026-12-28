import * as THREE from 'three';
import { SafehouseArena } from '../src/world/SafehouseArena.js';

// Minimal mock textures so SafehouseArena builds 100% real Three.js geometry, colliders, ramps & doors in Node
const tex = new THREE.Texture();
const matPair = { map: tex, normalMap: tex, roughnessMap: tex };
const mockTextures = {
  cache: {
    asphalt: matPair,
    brickWall: matPair,
    basementBrick: matPair,
    limestone: matPair,
    georgianWindowLit: tex,
    georgianWindowDark: tex,
    plasterWall: matPair,
    woodFloor: matPair,
    woodDoor: matPair,
    gunmetal: matPair,
    polymer: matPair,
    fabric: matPair,
    curtainFabric: matPair,
    aoShadow: tex,
    aoStrip: tex,
    persianRug: matPair,
    evidenceBoard: tex,
    intelMap: tex,
    ceilingPlaster: matPair,
    oilPainting: tex,
    oilPainting2: tex,
    oilPainting3: tex,
    houseNumber: tex,
    tvScreen: tex,
    smokeParticle: tex,
  },
};

const scene = new THREE.Scene();
const arena = new SafehouseArena(scene, mockTextures);

const failures = [];
const note = (msg) => console.log(`[OK] ${msg}`);
const fail = (msg) => { console.error(`[FAIL] ${msg}`); failures.push(msg); };

// 1. Check all enemy & civilian spawns (zero collider overlap + grounded!)
const checkPoint = (label, p, radius = 0.44, expectedY = p.y) => {
  const probe = p.clone();
  arena.resolveHorizontalCollision(probe, radius, expectedY, 1.80);
  const drift = Math.hypot(probe.x - p.x, probe.z - p.z);
  if (drift > 0.03) {
    fail(`${label} clips collider at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}) — pushed ${drift.toFixed(2)}m to (${probe.x.toFixed(2)}, ${probe.z.toFixed(2)})`);
  }
  const { groundY } = arena.getGroundHeight(p.x, p.z, expectedY);
  if (Math.abs(groundY - expectedY) > 0.08) {
    fail(`${label} ground mismatch at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}) — groundY=${groundY.toFixed(2)}`);
  }
};

arena.cqbEnemySpawns.forEach((sp, i) => {
  checkPoint(`Enemy[${i}] ${sp.room} pos`, sp.pos, 0.44, sp.pos.y);
  if (sp.coverPos) checkPoint(`Enemy[${i}] ${sp.room} coverPos`, sp.coverPos, 0.44, sp.pos.y);
  if (sp.peekPos) checkPoint(`Enemy[${i}] ${sp.room} peekPos`, sp.peekPos, 0.44, sp.pos.y);
});
arena.civilianSpawns.forEach((sp, i) => {
  checkPoint(`Civilian[${i}] ${sp.room}`, sp.pos, 0.40, sp.pos.y);
});
note(`Checked ${arena.cqbEnemySpawns.length} enemy spawns (+cover/peek) & ${arena.civilianSpawns.length} civilian spawns.`);

// 2. Check grounding of ceiling lights, wall extinguishers, and 4-legged tables
for (const l of arena.auditLights) {
  if (!l.isInterior) continue;
  const expectedCeil = l.ceilingY < 0 ? -0.12 : l.ceilingY < 4 ? 3.21 : l.ceilingY < 7 ? 6.66 : 10.05;
  if (Math.abs(l.ceilingY - expectedCeil) > 0.1) {
    fail(`Ceiling light at (${l.x}, ${l.ceilingY}, ${l.z}) not flush to ceiling ${expectedCeil}`);
  }
}
note(`Checked ${arena.auditLights.length} ceiling-flush lights.`);

for (const ext of arena.auditExtinguishers) {
  const hit = arena.colliders.some((c) =>
    ext.wallX >= c.minX - 0.18 && ext.wallX <= c.maxX + 0.18 &&
    ext.wallZ >= c.minZ - 0.18 && ext.wallZ <= c.maxZ + 0.18 &&
    ext.y >= c.minY && ext.y <= c.maxY
  );
  if (!hit) fail(`Extinguisher at (${ext.x}, ${ext.y}, ${ext.z}) has NO supporting wall collider at (${ext.wallX}, ${ext.wallZ})!`);
}
note(`Checked ${arena.auditExtinguishers.length} wall-mounted extinguishers.`);

for (const tb of arena.auditTables) {
  if (tb.legs !== 4) fail(`Table at (${tb.x}, ${tb.yFloor}, ${tb.z}) missing legs`);
}
note(`Checked ${arena.auditTables.length} 4-legged grounded tables.`);

// 2b. Check zero overlapping interior wall props (windows, paintings, radiators!)
let propOverlaps = 0;
for (let i = 0; i < arena.auditWallProps.length; i++) {
  const a = arena.auditWallProps[i];
  for (let j = i + 1; j < arena.auditWallProps.length; j++) {
    const b = arena.auditWallProps[j];
    const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
    const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
    const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
    if (ox > 0.01 && oy > 0.01 && oz > 0.01) {
      propOverlaps++;
      fail(`WALL PROP OVERLAP: ${a.label} intersects ${b.label}`);
    }
  }
}
if (propOverlaps === 0) note(`Checked ${arena.auditWallProps.length} interior wall props — 0 overlaps!`);

// 3. 3D BFS Flood-Fill Reachability Audit (with all doors open!)
function runBFS(start, opts = {}) {
  const { closeFrontDoor = false } = opts;
  const saved = arena.doors.map((d) => d.collider.enabled);
  for (const d of arena.doors) {
    d.collider.enabled = (closeFrontDoor && d === arena.frontDoor);
  }

  const STEP = 0.40;
  const R = 0.48;
  const floorBin = (y) => Math.round(y / 0.35);
  const key = (ix, iy, iz) => `${ix},${iy},${iz}`;
  const sx = Math.round(start.x / STEP);
  const sz = Math.round(start.z / STEP);
  const sg = arena.getGroundHeight(sx * STEP, sz * STEP, start.y).groundY;
  const visited = new Map();
  const q = [{ x: sx * STEP, y: sg, z: sz * STEP }];
  visited.set(key(sx, floorBin(sg), sz), { x: sx * STEP, y: sg, z: sz * STEP });

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    for (const [dx, dz] of dirs) {
      const nx = Math.round((cur.x + dx * STEP) / STEP) * STEP;
      const nz = Math.round((cur.z + dz * STEP) / STEP) * STEP;
      if (nx < -12 || nx > 12 || nz < -16.8 || nz > 16.8) continue;

      const probe = new THREE.Vector3(nx, cur.y, nz);
      arena.resolveHorizontalCollision(probe, R, cur.y, 1.80);
      if (Math.hypot(probe.x - nx, probe.z - nz) > 0.10) continue;

      const ng = arena.getGroundHeight(nx, nz, cur.y).groundY;
      // Allow stepping up/down gentle ramps & stairs (<= 0.65m per 0.4m horizontal step)
      if (Math.abs(ng - cur.y) > 0.65) continue;

      const k = key(Math.round(nx / STEP), floorBin(ng), Math.round(nz / STEP));
      if (!visited.has(k)) {
        visited.set(k, { x: nx, y: ng, z: nz });
        q.push({ x: nx, y: ng, z: nz });
      }
    }
  }

  arena.doors.forEach((d, i) => { d.collider.enabled = saved[i]; });
  return Array.from(visited.values());
}

const isReached = (nodes, target, maxH = 1.6, maxD = 1.0) =>
  nodes.some((n) => Math.abs(n.y - target.y) < maxH && Math.hypot(n.x - target.x, n.z - target.z) < maxD);

const allNodes = runBFS(arena.playerSpawn, { closeFrontDoor: false });
note(`Full BFS explored ${allNodes.length} walkable nodes across all 5 zones.`);

let reachEnemies = 0;
arena.cqbEnemySpawns.forEach((sp, i) => {
  if (isReached(allNodes, sp.pos, 0.7, 0.9)) {
    reachEnemies++;
  } else {
    fail(`UNREACHABLE Enemy[${i}] ${sp.room} at (${sp.pos.x}, ${sp.pos.y}, ${sp.pos.z})`);
  }
});
note(`Reachable enemies: ${reachEnemies} / ${arena.cqbEnemySpawns.length}`);

let reachCivs = 0;
arena.civilianSpawns.forEach((sp, i) => {
  if (isReached(allNodes, sp.pos, 0.7, 0.9)) {
    reachCivs++;
  } else {
    fail(`UNREACHABLE Civilian[${i}] ${sp.room} at (${sp.pos.x}, ${sp.pos.y}, ${sp.pos.z})`);
  }
});
note(`Reachable civilians: ${reachCivs} / ${arena.civilianSpawns.length}`);

const checks = [
  ['B1 ledger', {...arena.ledger.position,y:-3.20},1.18],
  ['2F study case', {...arena.studyCase.position,y:3.45},1.18],
  ['Exterior Breaker', { x: arena.breakerBox.position.x, y: 0, z: arena.breakerBox.position.z }, 1.6],
  ['B1 Breaker', { x: arena.b1BreakerBox.position.x, y: -3.20, z: arena.b1BreakerBox.position.z }, 1.6],
  ['1F Story Clue', { x: arena.storyClue1F.position.x, y: 0, z: arena.storyClue1F.position.z }, 2.0],
  ['2F IED Bomb', { x: arena.iedBomb.position.x, y: 3.45, z: arena.iedBomb.position.z }, 2.0],
  ['3F C4 Breach Door', { x: arena.breachDoor.center.x, y: 6.90, z: arena.breachDoor.center.z }, 1.5],
  ['3F Intel Laptop', { x: arena.intelTerminal.position.x, y: 6.90, z: arena.intelTerminal.position.z }, 2.2],
  ['3F Rooftop Center', { x: 1.5, y: 6.90, z: -15.4 }, 1.2],
];
for (const [label, pt, rad] of checks) {
  if (isReached(allNodes, pt, 0.8, rad)) note(`Interactable reachable: ${label}`);
  else fail(`UNREACHABLE Interactable: ${label} at (${pt.x}, ${pt.y}, ${pt.z})`);
}

// Verify Route B (Cellar Areaway -> B1 -> West Stairs -> 1F) works EVEN when Front Door #27 stays CLOSED!
const routeBNodes = runBFS(arena.playerSpawn, { closeFrontDoor: true });
if (isReached(routeBNodes, { x: -2.0, y: 0, z: -9.0 }, 0.6, 1.2)) {
  note('Route B (Exterior Cellar Areaway -> B1 -> West Stairs -> 1F Pantry) VERIFIED PASSABLE!');
} else {
  fail('Route B (Cellar Areaway -> B1 -> 1F) is BLOCKED!');
}

console.log(`\nAUDIT RESULT: ${failures.length === 0 ? 'ALL CHECKS PASSED (0 failures)' : `${failures.length} FAILURE(S)`}`);
process.exit(failures.length === 0 ? 0 : 1);
