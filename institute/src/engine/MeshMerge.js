import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Merges static non-excluded meshes inside `container` into one mesh per
 * (material, castShadow, receiveShadow, renderOrder, noAO) bucket, expressed in
 * `container`'s local coordinate space.
 *
 * Traversal stops immediately upon hitting any node in `excludeSet`, preserving
 * animated subtrees (heads, arms, bolts, magazines, flashes, etc.) intact.
 */
export function mergeGroupMeshes(container, excludeSet = null, options = {}) {
  const { allowTransparent = false, onlyFlag = null } = options;
  if (!container) return 0;

  container.updateMatrixWorld(true);
  const invContainer = container.matrixWorld.clone().invert();
  const buckets = new Map();

  const walk = (node) => {
    if (node !== container && excludeSet && excludeSet.has(node)) return;

    if (node !== container && node.isMesh && !Array.isArray(node.material)) {
      const mat = node.material;
      const geo = node.geometry;
      const flagOk = !onlyFlag || (node.userData && node.userData[onlyFlag]);
      const transOk = allowTransparent || !mat.transparent;
      const attrsOk = geo && geo.attributes && geo.attributes.position && geo.attributes.normal && geo.attributes.uv;

      if (flagOk && transOk && attrsOk) {
        const noAO = node.userData && node.userData.noAO ? 1 : 0;
        const key = `${mat.uuid}|${node.castShadow ? 1 : 0}|${node.receiveShadow ? 1 : 0}|${node.renderOrder || 0}|${noAO}`;
        if (!buckets.has(key)) {
          buckets.set(key, {
            mat,
            castShadow: node.castShadow,
            receiveShadow: node.receiveShadow,
            renderOrder: node.renderOrder || 0,
            noAO: !!noAO,
            meshes: [],
          });
        }
        buckets.get(key).meshes.push(node);
      }
    }

    const children = node.children;
    for (let i = 0; i < children.length; i++) {
      walk(children[i]);
    }
  };

  walk(container);

  let mergedCount = 0;
  const relMat = new THREE.Matrix4();

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    const geos = [];
    for (let i = 0; i < bucket.meshes.length; i++) {
      const m = bucket.meshes[i];
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
          g.deleteAttribute(attr);
        }
      }
      relMat.multiplyMatrices(invContainer, m.matrixWorld);
      g.applyMatrix4(relMat);
      geos.push(g);
    }

    const merged = mergeGeometries(geos, false);
    for (let i = 0; i < geos.length; i++) geos[i].dispose();
    if (!merged) continue;

    const batched = new THREE.Mesh(merged, bucket.mat);
    batched.castShadow = bucket.castShadow;
    batched.receiveShadow = bucket.receiveShadow;
    batched.renderOrder = bucket.renderOrder;
    if (bucket.noAO) batched.userData.noAO = true;
    container.add(batched);

    for (let i = 0; i < bucket.meshes.length; i++) {
      const m = bucket.meshes[i];
      if (m.parent) m.parent.remove(m);
    }
    mergedCount += bucket.meshes.length;
  }

  return mergedCount;
}
