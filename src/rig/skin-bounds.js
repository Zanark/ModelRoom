import { Box3, Matrix4, Sphere, Vector3 } from 'three';

export class SkinBounds {
  constructor(mesh) {
    this.mesh = mesh;
    this.original = mesh.skeleton;
    this.envelopes = null;
    this.matrix = new Matrix4();
    this.box = new Box3();
    if (mesh.geometry.morphAttributes.position?.length) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const envelopes = mesh.skeleton.bones.map((bone, slot) => ({ bone, slot, box: new Box3() }));
    const point = new Vector3();
    for (let i = 0; i < position.count; i++) {
      let total = 0;
      for (let j = 0; j < 4; j++) {
        const weight = skinWeight.getComponent(i, j);
        if (!Number.isFinite(weight) || weight < 0) return;
        total += weight;
      }
      if (Math.abs(total - 1) > 1e-6) return;
      for (let j = 0; j < 4; j++) {
        if (!skinWeight.getComponent(i, j)) continue;
        const index = skinIndex.getComponent(i, j);
        if (!Number.isInteger(index) || !envelopes[index]) throw new Error('A skin influence references an unknown bone.');
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[index]);
        envelopes[index].box.expandByPoint(point);
      }
    }
    this.envelopes = envelopes.filter(({ box }) => !box.isEmpty());
  }

  update() {
    const mesh = this.mesh;
    if (this.envelopes) {
      mesh.boundingBox ??= new Box3();
      mesh.boundingBox.makeEmpty();
      // Nonnegative normalized blends stay inside the union of their bone-space envelopes.
      for (const { bone, slot, box } of this.envelopes) {
        this.matrix.multiplyMatrices(mesh.bindMatrixInverse, bone.matrixWorld);
        // The garment preview can change an inverse bind, not the shared joint.
        if (mesh.skeleton !== this.original) {
          this.matrix.multiply(mesh.skeleton.boneInverses[slot]).multiply(this.original.boneInverses[slot].clone().invert());
        }
        mesh.boundingBox.union(this.box.copy(box).applyMatrix4(this.matrix));
      }
      const { min, max } = mesh.boundingBox;
      const inverse = mesh.bindMatrixInverse.elements;
      const magnitude = Math.max(1, ...min.toArray().map(Math.abs), ...max.toArray().map(Math.abs));
      const translation = Math.max(Math.abs(inverse[12]), Math.abs(inverse[13]), Math.abs(inverse[14]));
      mesh.boundingBox.expandByScalar((magnitude + translation) * 1e-5);
    } else {
      // Morph targets and non-normalized blends retain exact deformed-vertex bounds.
      mesh.computeBoundingBox();
    }
    mesh.boundingSphere ??= new Sphere();
    mesh.boundingBox.getBoundingSphere(mesh.boundingSphere);
  }
}
