import assert from 'node:assert/strict';
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Raycaster, Vector3 } from 'three';

export function headphoneContact(bytes) {
  const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  const binary = 28 + bytes.readUInt32LE(12);
  function values(index) {
    const accessor = doc.accessors[index], view = doc.bufferViews[accessor.bufferView];
    const width = accessor.type === 'VEC3' ? 3 : 1;
    const size = { 5123: 2, 5125: 4, 5126: 4 }[accessor.componentType];
    assert(size, 'Supported contact geometry component type');
    const read = accessor.componentType === 5126 ? 'readFloatLE' : accessor.componentType === 5123 ? 'readUInt16LE' : 'readUInt32LE';
    return Array.from({ length: accessor.count * width }, (_, i) => bytes[read](
      binary + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
      + Math.floor(i / width) * (view.byteStride ?? width * size) + i % width * size));
  }
  const parents = new Map();
  doc.nodes.forEach((node, index) => node.children?.forEach((child) => parents.set(child, index)));
  function world(index) {
    const node = doc.nodes[index], matrix = new Matrix4();
    if (node.matrix) matrix.fromArray(node.matrix);
    else {
      const { translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] } = node;
      matrix.compose(new Vector3(...translation), new Quaternion(...rotation), new Vector3(...scale));
    }
    return parents.has(index) ? world(parents.get(index)).multiply(matrix) : matrix;
  }
  const heads = [], pads = [], band = [], material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    doc.meshes.forEach((entry, index) => {
      for (const primitive of entry.primitives) {
        const role = doc.materials[primitive.material].name;
        if (!/^(Body|Hair|Headphones -)/.test(role)) continue;
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(values(primitive.attributes.POSITION)), 3));
        if (primitive.indices !== undefined) geometry.setIndex(values(primitive.indices));
        geometry.applyMatrix4(world(doc.nodes.findIndex((node) => node.mesh === index)));
        assert([...geometry.getAttribute('position').array].every(Number.isFinite), 'Actual contact geometry is finite');
        if (role === 'Headphones - dark cushions') {
          const position = geometry.getAttribute('position');
          for (let i = 0; i < position.count; i++) pads.push(new Vector3().fromBufferAttribute(position, i));
          geometry.dispose();
        } else if (role === 'Headphones - cream shell') {
          const position = geometry.getAttribute('position'), indices = geometry.getIndex();
          const count = indices?.count ?? position.count;
          for (let i = 0; i < count; i += 3) {
            const triangle = [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(position, indices ? indices.getX(i + j) : i + j));
            if (triangle.some((point) => point.y <= 1.74)) continue;
            band.push(...triangle, triangle.reduce((center, point) => center.add(point), new Vector3()).divideScalar(3));
          }
          geometry.dispose();
        } else heads.push(new Mesh(geometry, material));
      }
    });
    assert.equal(heads.length, 2, 'Both actual body and hair surfaces are exercised');
    const rays = new Raycaster(), contacts = [new Map(), new Map()];
    let bandSamples = 0;
    for (const point of band) {
      const sign = Math.sign(point.x);
      if (!sign) continue;
      rays.set(new Vector3(sign * .6, point.y, point.z), new Vector3(-sign, 0, 0));
      const hit = rays.intersectObjects(heads, false).find((entry) => Math.sign(entry.point.x) === sign);
      if (!hit) continue;
      assert(Math.abs(point.x) - Math.abs(hit.point.x) >= -.001, 'Hair does not bleed through the visible cream band');
      bandSamples++;
    }
    assert(bandSamples >= 8, 'Actual upper headband/head clearance is exercised');
    for (const point of pads) {
      // Side-facing cup rims, excluding the narrow headband's front/back edges.
      if (point.y < 1.44 || point.y > 1.67 || Math.abs(point.z + .035) < .036) continue;
      const sign = Math.sign(point.x);
      rays.set(new Vector3(sign * .6, point.y, point.z), new Vector3(-sign, 0, 0));
      const hit = rays.intersectObjects(heads, false).find((entry) => Math.sign(entry.point.x) === sign);
      if (!hit) continue;
      const gap = Math.abs(point.x) - Math.abs(hit.point.x);
      if (gap >= -.005 && gap <= .005) {
        contacts[sign < 0 ? 0 : 1].set(`${point.y.toFixed(5)},${point.z.toFixed(5)}`, { y: point.y, z: point.z, gap });
      }
    }
    return contacts.map((entries, side) => {
      const points = [...entries.values()];
      assert(points.length >= 8, `Cushion ${side} has multiple actual head contacts, not just Head weights`);
      const heightSpan = Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y));
      const depthSpan = Math.max(...points.map((p) => p.z)) - Math.min(...points.map((p) => p.z));
      assert(heightSpan > .09 && depthSpan > .1, `Cushion ${side} contacts upper/lower and front/back regions`);
      return { side, contacts: points.length, heightSpan, depthSpan, maxGapMeters: Math.max(...points.map((p) => p.gap)), headbandSamples: bandSamples };
    });
  } finally {
    heads.forEach((mesh) => mesh.geometry.dispose());
    material.dispose();
  }
}
