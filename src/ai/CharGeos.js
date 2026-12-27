import * as THREE from 'three';

let _cache = null;

/**
 * Shared sculpted tactical character geometries (allocated once, reused by all characters
 * before per-joint mergeGroupMeshes). Gives beveled organic silhouettes at minimal tris!
 */
export function getCharGeos() {
  if (_cache) return _cache;

  // Chamfered hexagonal SAPI ballistic plate carrier shell
  const plateShape = new THREE.Shape();
  plateShape.moveTo(-0.145, 0.17);
  plateShape.lineTo(0.145, 0.17);
  plateShape.lineTo(0.175, 0.08);
  plateShape.lineTo(0.175, -0.17);
  plateShape.lineTo(-0.175, -0.17);
  plateShape.lineTo(-0.175, 0.08);
  plateShape.closePath();

  const plateCarrier = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.018,
    bevelSegments: 1,
  });
  plateCarrier.translate(0, 0, -0.12);
  plateCarrier.computeVertexNormals();

  // Sloped tactical combat boot
  const bootShape = new THREE.Shape();
  bootShape.moveTo(-0.055, -0.045);
  bootShape.lineTo(0.055, -0.045);
  bootShape.lineTo(0.052, 0.042);
  bootShape.lineTo(-0.045, 0.048);
  bootShape.closePath();
  const boot = new THREE.ExtrudeGeometry(bootShape, {
    depth: 0.21,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 1,
  });
  boot.translate(0, 0, -0.105);
  boot.computeVertexNormals();

  // Curved AK/PMAG banana magazine
  const magShape = new THREE.Shape();
  magShape.moveTo(-0.026, 0.075);
  magShape.lineTo(0.026, 0.075);
  magShape.lineTo(0.018, -0.015);
  magShape.lineTo(-0.014, -0.085);
  magShape.lineTo(-0.056, -0.072);
  magShape.lineTo(-0.028, 0.005);
  magShape.closePath();
  const curvedMag = new THREE.ExtrudeGeometry(magShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 1,
  });
  curvedMag.translate(0, 0, -0.016);
  curvedMag.rotateY(Math.PI / 2);
  curvedMag.computeVertexNormals();

  // Sculpted rounded Peltor ComTac earcup
  const earcup = new THREE.CylinderGeometry(0.036, 0.036, 0.034, 10);
  earcup.rotateZ(Math.PI / 2);

  // Rounded kneepads
  const kneepad = new THREE.SphereGeometry(0.056, 8, 6);
  kneepad.scale(0.88, 0.92, 0.62);

  // Rounded pouch
  const pouch = new THREE.CapsuleGeometry(0.034, 0.075, 3, 6);

  _cache = {
    plateCarrier,
    boot,
    curvedMag,
    earcup,
    kneepad,
    pouch,
    pelvisBelt: new THREE.CylinderGeometry(0.185, 0.192, 0.19, 10),
    neck: new THREE.CylinderGeometry(0.058, 0.074, 0.12, 10),
    beard: new THREE.SphereGeometry(0.095, 10, 8),
  };
  return _cache;
}
