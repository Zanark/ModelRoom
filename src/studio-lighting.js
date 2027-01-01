import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const defaults = {
  key: { label: 'KEY', position: [0.4, 0.6, 0.45], diffuser: 'softbox' },
  fill: { label: 'FILL', position: [-0.5, 0.275, 0.125], diffuser: 'umbrella' },
  rim: { label: 'RIM', position: [0.125, 0.375, -0.5], diffuser: 'bare' },
};
const softness = { bare: 0.5, softbox: 2, octabox: 2.5, umbrella: 3 };
const forward = new THREE.Vector3(0, 0, 1);

function standGeometry() {
  const pieces = [];
  function rod(a, b, radius) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const geometry = new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 6);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize()));
    geometry.translate(...start.add(end).multiplyScalar(0.5).toArray());
    pieces.push(geometry);
  }
  rod([0, 0.04, 0], [0, 1, 0], 0.009);
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    rod([0, 0.12, 0], [Math.cos(angle) * 0.12, 0, Math.sin(angle) * 0.12], 0.007);
  }
  const merged = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  return merged;
}

function labelTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 40;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The studio labels require browser Canvas 2D.');
  context.fillStyle = '#24272d';
  context.fillRect(0, 0, 128, 40);
  context.fillStyle = '#f4f0e8';
  context.font = 'bold 24px "Segoe UI", sans-serif';
  context.textAlign = 'center';
  context.fillText(text, 64, 29);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class StudioLighting {
  constructor(viewer) {
    this.viewer = viewer;
    this.enabled = true;
    this.ambient = true;
    this.visible = true;
    this.selected = 'key';
    this.mode = 'none';
    this.floor = -0.5;
    this.onChange = () => {};
    this.group = new THREE.Group();
    this.group.name = 'Viewer studio fixtures - not exported';
    viewer.lights.add(this.group);
    this.geometries = new Set();
    this.materials = new Set();
    this.textures = new Set();
    const geometry = (value) => { this.geometries.add(value); return value; };
    const material = (value) => { this.materials.add(value); return value; };
    const stand = geometry(standGeometry());
    this.shapes = {
      bare: [geometry(new THREE.CylinderGeometry(0.07, 0.035, 0.07, 10).rotateX(Math.PI / 2).translate(0, 0, -0.04)), geometry(new THREE.CircleGeometry(0.064, 10))],
      softbox: [geometry(new THREE.BoxGeometry(0.3, 0.36, 0.07).translate(0, 0, -0.04)), geometry(new THREE.PlaneGeometry(0.28, 0.34))],
      octabox: [geometry(new THREE.CylinderGeometry(0.2, 0.13, 0.07, 8).rotateX(Math.PI / 2).translate(0, 0, -0.04)), geometry(new THREE.CircleGeometry(0.19, 8))],
      umbrella: [geometry(new THREE.ConeGeometry(0.24, 0.12, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.06)), geometry(new THREE.ConeGeometry(0.23, 0.1, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.05))],
    };
    const dark = material(new THREE.MeshBasicMaterial({ color: '#87939e' }));
    this.sources = Object.fromEntries(Object.entries(defaults).map(([id, settings]) => {
      const light = viewer[id];
      light.position.fromArray(settings.position);
      light.shadow.radius = softness[settings.diffuser];
      const root = new THREE.Group();
      root.name = `Viewer ${settings.label} stand - not exported`;
      this.group.add(root);
      const support = new THREE.Mesh(stand, dark);
      const head = new THREE.Group();
      const housing = new THREE.Mesh(this.shapes[settings.diffuser][0], dark);
      const faceMaterial = material(new THREE.MeshBasicMaterial({ color: light.color, side: THREE.DoubleSide }));
      const face = new THREE.Mesh(this.shapes[settings.diffuser][1], faceMaterial);
      head.add(housing, face);
      root.add(support, head);
      const path = geometry(new THREE.BufferGeometry());
      path.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3));
      const guideMaterial = material(new THREE.LineBasicMaterial({ color: light.color, transparent: true, opacity: 0.55 }));
      const guide = new THREE.LineSegments(path, guideMaterial);
      root.add(guide);
      const texture = labelTexture(settings.label);
      this.textures.add(texture);
      const label = new THREE.Sprite(material(new THREE.SpriteMaterial({ map: texture, depthTest: false, toneMapped: false })));
      label.scale.set(0.28, 0.0875, 1);
      root.add(label);
      root.traverse((node) => { node.userData.studioLight = id; });
      return [id, { light, root, support, head, housing, face, guide, label, diffuser: settings.diffuser, enabled: true, strength: 1, intensity: light.intensity }];
    }));
    this.transform = new TransformControls(viewer.camera, viewer.renderer.domElement);
    this.transform.setMode('translate');
    this.transform.setSize(0.8);
    this.helper = this.transform.getHelper();
    this.helper.name = 'Viewer light positioning gizmo - not exported';
    viewer.scene.add(this.helper);
    this.transform.addEventListener('dragging-changed', (event) => {
      viewer.controls.enabled = !event.value;
      viewer.requestRender();
    });
    this.transform.addEventListener('change', () => viewer.requestRender());
    this.transform.addEventListener('objectChange', () => {
      const source = this.sources[this.selected];
      const object = this.mode === 'move' ? source.light : source.light.target;
      const previous = object.position.clone();
      object.position.clamp(new THREE.Vector3(-3, this.mode === 'move' ? this.floor + 0.12 : -3, -3), new THREE.Vector3(3, 3, 3));
      if (source.light.position.distanceToSquared(source.light.target.position) < 0.0001) {
        object.position.copy(this.lastPosition);
        viewer.onError(new Error('Keep the light and its aim point apart.'));
      }
      this.lastPosition.copy(object.position);
      if (!previous.equals(object.position)) object.updateMatrixWorld(true);
      this.update();
      viewer.invalidateShadows();
      this.onChange();
    });
    this.update();
  }

  update() {
    const scratch = new THREE.Vector3();
    for (const [id, source] of Object.entries(this.sources)) {
      const { light, support, head, guide, label, face } = source;
      light.visible = this.enabled && source.enabled && source.strength > 0;
      light.intensity = source.intensity * source.strength;
      support.position.set(light.position.x, this.floor, light.position.z);
      support.scale.y = Math.max(0.12, light.position.y - this.floor);
      head.position.copy(light.position);
      head.quaternion.setFromUnitVectors(forward, scratch.copy(light.target.position).sub(light.position).normalize());
      face.material.color.copy(light.color).multiplyScalar(light.visible ? 1 : 0.12);
      guide.material.color.set(id === this.selected ? '#d6f397' : light.color);
      guide.visible = light.visible;
      const target = light.target.position, size = 0.045;
      const positions = guide.geometry.attributes.position;
      positions.setXYZ(0, light.position.x, light.position.y, light.position.z);
      positions.setXYZ(1, target.x, target.y, target.z);
      positions.setXYZ(2, target.x - size, target.y, target.z);
      positions.setXYZ(3, target.x + size, target.y, target.z);
      positions.setXYZ(4, target.x, target.y - size, target.z);
      positions.setXYZ(5, target.x, target.y + size, target.z);
      positions.needsUpdate = true;
      guide.geometry.computeBoundingSphere();
      label.position.copy(light.position).add(scratch.set(0, 0.25, 0));
      label.material.opacity = id === this.selected ? 1 : 0.65;
    }
    this.viewer.hemisphere.visible = this.enabled && this.ambient;
    this.viewer.scene.environmentIntensity = this.enabled && this.ambient ? this.environmentIntensity ?? 0.42 : 0;
    this.group.visible = this.visible;
  }

  setBounds(center, span, floorY) {
    this.floor = (floorY - center.y) / span;
    for (const source of Object.values(this.sources)) source.light.position.y = Math.max(this.floor + 0.12, source.light.position.y);
    this.update();
    this.onChange();
  }

  setPreset(preset) {
    this.environmentIntensity = preset === 'detail' ? 0.28 : 0.42;
    for (const [id, source] of Object.entries(this.sources)) {
      source.intensity = id === 'key' ? (preset === 'detail' ? 3.8 : 3.2) : id === 'fill' ? (preset === 'detail' ? 0.65 : 1.2) : (preset === 'detail' ? 2 : 1.5);
    }
    this.update();
    this.onChange();
  }

  select(id, mode = this.mode) {
    if (!Object.hasOwn(this.sources, id) || !['none', 'move', 'aim'].includes(mode)) throw new Error('Unknown studio light or editing mode.');
    this.selected = id;
    this.mode = mode;
    this.transform.detach();
    this.viewer.controls.enabled = true;
    if (mode !== 'none' && this.visible) {
      const source = this.sources[id];
      const object = mode === 'move' ? source.light : source.light.target;
      this.lastPosition = object.position.clone();
      this.transform.attach(object);
    }
    this.update();
    this.onChange();
    this.viewer.requestRender();
  }

  setVisible(visible) {
    this.visible = visible;
    this.select(this.selected, 'none');
  }

  setPower(enabled, ambient = this.ambient) {
    this.enabled = enabled;
    this.ambient = ambient;
    this.update();
    this.onChange();
    this.viewer.invalidateShadows();
  }

  setSource({ enabled, strength, diffuser }) {
    const source = this.sources[this.selected];
    if (strength !== undefined && (!Number.isFinite(strength) || strength < 0 || strength > 2)) throw new Error('Light strength must be between 0 and 200%.');
    if (diffuser !== undefined && !Object.hasOwn(this.shapes, diffuser)) throw new Error('Unknown light diffuser.');
    if (enabled !== undefined) source.enabled = enabled;
    if (strength !== undefined) source.strength = strength;
    if (diffuser !== undefined) {
      source.diffuser = diffuser;
      [source.housing.geometry, source.face.geometry] = this.shapes[diffuser];
      source.light.shadow.radius = softness[diffuser];
    }
    this.update();
    this.onChange();
    this.viewer.invalidateShadows();
  }

  coordinates(mode) {
    const source = this.sources[this.selected];
    this.viewer.lights.updateMatrixWorld(true);
    return (mode === 'aim' ? source.light.target : source.light).getWorldPosition(new THREE.Vector3()).toArray();
  }

  setCoordinates(mode, values) {
    if (!['move', 'aim'].includes(mode) || values.length !== 3 || !values.every(Number.isFinite)) throw new Error('Light coordinates must be three finite meter values.');
    this.viewer.lights.updateMatrixWorld(true);
    const position = this.viewer.lights.worldToLocal(new THREE.Vector3(...values));
    if (Math.max(Math.abs(position.x), Math.abs(position.z)) > 3 || position.y > 3 || position.y < (mode === 'move' ? this.floor + 0.12 : -3)) throw new Error('Keep light coordinates within three model spans and the lamp above its stand.');
    const source = this.sources[this.selected];
    const object = mode === 'move' ? source.light : source.light.target;
    const other = mode === 'move' ? source.light.target : source.light;
    if (position.distanceToSquared(other.position) < 0.0001) throw new Error('Keep the light and its aim point apart.');
    object.position.copy(position);
    this.lastPosition?.copy(position);
    this.update();
    this.onChange();
    this.viewer.invalidateShadows();
  }

  reset() {
    for (const [id, settings] of Object.entries(defaults)) {
      this.sources[id].light.position.fromArray(settings.position);
      this.sources[id].light.target.position.set(0, 0, 0);
      this.selected = id;
      this.setSource({ enabled: true, strength: 1, diffuser: settings.diffuser });
    }
    this.setPower(true, true);
    this.select('key', 'none');
  }

  pick(raycaster, modelDistance = Infinity) {
    if (!this.visible || this.mode !== 'none') return false;
    this.viewer.lights.updateMatrixWorld(true);
    const hit = raycaster.intersectObject(this.group, true).find((candidate) => candidate.object.isMesh);
    if (!hit || hit.distance >= modelDistance) return false;
    this.select(hit.object.userData.studioLight);
    return true;
  }

  dispose() {
    this.transform.dispose();
    this.helper.removeFromParent();
    this.group.removeFromParent();
    for (const resource of [...this.geometries, ...this.materials, ...this.textures]) resource.dispose();
  }
}
