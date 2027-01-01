import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { disposeModel, inspectModel } from './model-io.js';
import { RigSession } from './rig/session.js';
import { bonesOf } from './rig/asset.js';
import { SkinBounds } from './rig/skin-bounds.js';
import { TR_SHAPES } from './rig/trickroom-motion.js';
import { StudioLighting } from './studio-lighting.js';

const directions = {
  iso: [1, 0.75, 1.15], front: [0, 0, 1], back: [0, 0, -1],
  right: [1, 0, 0], left: [-1, 0, 0], top: [0, 1, 0.0001], bottom: [0, -1, 0.0001],
};

export class Viewer {
  constructor(container, onSelect, onError) {
    this.container = container;
    this.onSelect = onSelect;
    this.onError = onError;
    this.frame = null;
    this.lastTime = 0;
    this.disposed = false;
    this.suspended = false;
    this.skinBoundsCache = new WeakMap();
    this.skinBounds = [];
    this.poseDirty = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.001, 100);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.domElement.setAttribute('aria-label', 'Rendered 3D model');
    container.append(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.autoRotateSpeed = 1;
    this.controls.minPolarAngle = 0.001;
    this.controls.maxPolarAngle = Math.PI - 0.001;
    this.controls.addEventListener('change', () => this.requestRender());
    this.controls.addEventListener('start', () => this.requestRender());
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environment = this.pmrem.fromScene(room, 0.04);
    disposeModel(room);
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.42;
    this.lights = new THREE.Group();
    this.scene.add(this.lights);
    this.key = new THREE.DirectionalLight('#fff8e9', 3.2);
    this.key.position.set(1.6, 2.4, 1.8);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.normalBias = 0.0005;
    this.key.shadow.bias = -0.0001;
    this.fill = new THREE.DirectionalLight('#d8e2ff', 1.2);
    this.fill.position.set(-2, 1.1, 0.5);
    this.rim = new THREE.DirectionalLight('#ffffff', 1.5);
    this.rim.position.set(0.5, 1.5, -2);
    this.lights.add(this.key, this.key.target, this.fill, this.fill.target, this.rim, this.rim.target);
    this.hemisphere = new THREE.HemisphereLight('#fff9ec', '#8e8a9e', 0.8);
    this.scene.add(this.hemisphere);
    this.studio = new StudioLighting(this);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: '#484039', opacity: 0.16 }));
    this.ground.name = 'Viewer ground - not exported';
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.grid = new THREE.GridHelper(1, 20, '#a5a095', '#bfb9ae');
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.24;
    this.scene.add(this.ground, this.grid);
    this.selectionBox = new THREE.Box3Helper(new THREE.Box3(), '#8a6bec');
    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);
    this.raycaster = new THREE.Raycaster();
    this.abort = new AbortController();
    const options = { signal: this.abort.signal };
    container.addEventListener('keydown', (event) => this.onKey(event), options);
    this.renderer.domElement.addEventListener('pointerdown', (event) => { this.pointerStart = { x: event.clientX, y: event.clientY, button: event.button }; }, options);
    this.renderer.domElement.addEventListener('pointerup', (event) => this.pick(event), options);
    this.renderer.domElement.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.suspended = true;
      this.onError(new Error('The graphics context was lost. Reload the page to restore the workspace; downloaded files are safe.'));
    }, options);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.frame !== null) { cancelAnimationFrame(this.frame); this.frame = null; }
      if (!document.hidden) { this.lastTime = 0; this.requestRender(); }
    }, options);
    this.resize();
  }

  get player() { return this.rehearsal ?? this.rig; }

  requestRender() {
    if (this.frame !== null || this.disposed || this.suspended || document.hidden) return;
    this.frame = requestAnimationFrame((time) => {
      this.frame = null;
      const delta = this.lastTime ? Math.min((time - this.lastTime) / 1000, 0.05) : 0;
      this.lastTime = time;
      const changed = this.controls.update(delta);
      if (this.player?.tick(delta)) this.invalidatePose();
      this.updateScene();
      this.renderer.render(this.scene, this.camera);
      if (changed || this.controls.autoRotate || this.player?.playing) this.requestRender();
    });
  }

  invalidateShadows() {
    this.renderer.shadowMap.needsUpdate = true;
    this.requestRender();
  }

  invalidatePose() {
    this.poseDirty = true;
    this.invalidateShadows();
  }

  updateScene() {
    this.root?.updateMatrixWorld(true);
    if (this.poseDirty) {
      for (const bounds of this.skinBounds) bounds.update();
      if (this.selected) this.selectionBox.box.setFromObject(this.selected);
      this.poseDirty = false;
    }
    if (this.bone) {
      this.bone.getWorldPosition(this.jointAxes.position);
      this.bone.getWorldQuaternion(this.jointAxes.quaternion);
    }
  }

  resize() {
    const { width, height } = this.container.getBoundingClientRect();
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.root && this.previousAspect && Math.abs(this.previousAspect - this.camera.aspect) > 0.4) this.fit();
    this.previousAspect = this.camera.aspect;
    this.requestRender();
  }

  setModel(root, parts, { retainPrevious = false, session = null } = {}) {
    if (session && session.root !== root) throw new Error('The retained rig belongs to a different model.');
    const info = inspectModel(root, { allowEmpty: true });
    const hasFace = parts.some((part) => Object.keys(part.morphTargetDictionary ?? {}).some((name) => TR_SHAPES.includes(name)));
    const rig = session ?? (bonesOf(root).length || root.animations.length || hasFace ? new RigSession(root) : null);
    const skinBounds = [];
    root.traverse((node) => {
      if (!node.isSkinnedMesh) return;
      if (!this.skinBoundsCache.has(node)) this.skinBoundsCache.set(node, new SkinBounds(node));
      skinBounds.push(this.skinBoundsCache.get(node));
    });
    const previous = this.root;
    if (retainPrevious && this.rig) {
      this.rig.pause();
      this.rig.onChange = () => {};
    } else this.rig?.dispose();
    if (this.skeletonHelper) disposeModel(this.skeletonHelper);
    if (this.jointAxes) disposeModel(this.jointAxes);
    this.bone = null;
    this.rig = rig;
    if (rig) {
      this.skeletonHelper = new THREE.SkeletonHelper(root);
      this.skeletonHelper.name = 'Viewer skeleton - not exported';
      this.skeletonHelper.material.depthTest = false;
      this.skeletonHelper.material.transparent = true;
      this.skeletonHelper.material.opacity = 0.75;
      this.skeletonHelper.visible = false;
      this.jointAxes = new THREE.AxesHelper(info.size.length() * 0.08);
      this.jointAxes.name = 'Viewer joint axes - not exported';
      this.jointAxes.visible = false;
      this.scene.add(this.skeletonHelper, this.jointAxes);
    } else { this.skeletonHelper = null; this.jointAxes = null; }
    this.clearSelection();
    this.root = root;
    this.skinBounds = skinBounds;
    this.parts = parts;
    this.scene.add(root);
    this.updateBounds(info);
    this.fit('iso');
    if (previous) {
      if (retainPrevious) previous.removeFromParent();
      else disposeModel(previous);
    }
    return info;
  }

  updateBounds(info = inspectModel(this.root, { allowEmpty: true })) {
    this.info = info;
    const radius = info.size.length() / 2;
    const center = info.box.getCenter(new THREE.Vector3());
    this.ground.scale.setScalar(radius * 12);
    this.ground.position.set(center.x, (this.rig?.floorY ?? info.box.min.y) - radius * 0.008, center.z);
    this.grid.scale.setScalar(radius * 8);
    this.grid.position.copy(this.ground.position);
    this.grid.position.y += radius * 0.001;
    this.lights.position.copy(center);
    this.lights.scale.setScalar(radius * 2);
    this.studio.setBounds(center, radius * 2, this.ground.position.y);
    Object.assign(this.key.shadow.camera, { left: -radius * 3, right: radius * 3, top: radius * 3, bottom: -radius * 3, near: Math.max(0.001, radius * 0.05), far: radius * 15 });
    this.key.shadow.camera.updateProjectionMatrix();
    this.key.shadow.normalBias = radius * 0.003;
    this.invalidatePose();
    return info;
  }

  fit(view, { studio = false } = {}) {
    if (!this.root) return;
    const measured = inspectModel(this.root, { allowEmpty: true });
    const box = (this.rehearsal ? measured.box : this.rig?.motionBounds ?? measured.box).clone();
    if (studio) box.union(new THREE.Box3().setFromObject(this.studio.group));
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const direction = view ? new THREE.Vector3(...directions[view]) : this.camera.position.clone().sub(this.controls.target);
    if (!direction.lengthSq()) direction.set(1, 0.75, 1);
    const radius = size.length() / 2;
    const vertical = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const halfAngle = Math.min(vertical, Math.atan(Math.tan(vertical) * this.camera.aspect));
    const distance = radius / Math.sin(halfAngle) * 1.13;
    this.camera.position.copy(center).add(direction.normalize().multiplyScalar(distance));
    this.camera.near = Math.max(radius / 1000, 0.00001);
    this.camera.far = Math.max(distance + radius * 80, 10);
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(center);
    this.controls.minDistance = radius * 0.12;
    this.controls.maxDistance = radius * 35;
    this.controls.update();
    this.requestRender();
  }

  select(part) {
    if (part?.isMesh && !part.geometry.attributes.position.count) part = null;
    this.selected = part;
    this.selectionBox.visible = Boolean(part);
    if (part) this.selectionBox.box.setFromObject(part, true);
    this.onSelect(part);
    this.requestRender();
  }

  clearSelection() { this.select(null); }

  selectBone(bone) {
    this.bone = bone;
    if (this.jointAxes) this.jointAxes.visible = Boolean(bone);
    this.requestRender();
  }

  pick(event) {
    if (!this.root || this.pointerStart?.button !== 0 || Math.hypot(event.clientX - this.pointerStart.x, event.clientY - this.pointerStart.y) > 5) return;
    if (this.studio.mode !== 'none') return;
    this.updateScene();
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1), this.camera);
    const hit = this.raycaster.intersectObject(this.root, true).find(({ object }) => object.visible);
    if (this.studio.pick(this.raycaster, hit?.distance)) return;
    let part = hit?.object;
    while (part && !this.parts.includes(part)) part = part.parent;
    this.select(part ?? null);
  }

  setWireframe(enabled) {
    this.root?.traverse((node) => {
      if (!node.isMesh) return;
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) material.wireframe = enabled;
    });
    this.invalidateShadows();
  }

  setLight(preset) {
    const colors = { studio: ['#fff8e9', '#d8e2ff', 1.15], warm: ['#ffd4a2', '#f4e3cd', 1.1], cool: ['#d4e5ff', '#e3dcff', 1.15], detail: ['#fff3df', '#c4d2ec', 1] }[preset];
    if (!colors) throw new Error('Unknown studio lighting preset.');
    this.key.color.set(colors[0]);
    this.fill.color.set(colors[1]);
    this.renderer.toneMappingExposure = colors[2];
    this.studio.setPreset(preset);
    this.requestRender();
  }

  onKey(event) {
    if (event.target !== this.container) return;
    const step = Math.PI / 24;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    const actions = {
      ArrowLeft: () => { spherical.theta -= step; }, ArrowRight: () => { spherical.theta += step; },
      ArrowUp: () => { spherical.phi -= step; }, ArrowDown: () => { spherical.phi += step; },
      '+': () => { spherical.radius *= 0.88; }, '=': () => { spherical.radius *= 0.88; },
      '-': () => { spherical.radius *= 1.14; },
    };
    if (event.key.toLowerCase() === 'f') { event.preventDefault(); this.fit(); return; }
    if (!Object.hasOwn(actions, event.key)) return;
    event.preventDefault();
    actions[event.key]();
    spherical.makeSafe();
    spherical.radius = THREE.MathUtils.clamp(spherical.radius, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
    this.controls.update();
    this.requestRender();
  }

  thumbnail() {
    if (!this.root || this.info.empty || this.suspended) throw new Error('The model preview could not be rendered.');
    this.updateScene();
    const size = 96;
    const root = this.root;
    const parent = root.parent;
    if (parent !== this.scene) throw new Error('The preview model must belong to the viewer scene.');
    const index = parent.children.indexOf(root);
    const previousTarget = this.renderer.getRenderTarget();
    const autoClear = this.renderer.autoClear;
    const shadowUpdate = this.renderer.shadowMap.needsUpdate;
    const linear = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType });
    const output = new THREE.WebGLRenderTarget(size, size);
    const pass = new OutputPass();
    const scene = new THREE.Scene();
    scene.environment = this.environment.texture;
    scene.environmentIntensity = 0.42;
    const center = this.info.box.getCenter(new THREE.Vector3());
    const radius = this.info.size.length() / 2;
    const camera = new THREE.PerspectiveCamera(38, 1, Math.max(radius / 1000, 0.00001), Math.max(radius * 100, 10));
    camera.position.copy(center).add(new THREE.Vector3(...directions.iso).normalize()
      .multiplyScalar(radius / Math.sin(THREE.MathUtils.degToRad(19)) * 1.08));
    camera.lookAt(center);
    const key = new THREE.DirectionalLight('#fff8e9', 3.2);
    key.position.copy(center).add(new THREE.Vector3(1.6, 2.4, 1.8).multiplyScalar(radius));
    key.target.position.copy(center);
    scene.add(key, key.target, new THREE.HemisphereLight('#fff9ec', '#8e8a9e', 0.8));
    try {
      scene.add(root);
      this.renderer.autoClear = true;
      this.renderer.setRenderTarget(linear);
      this.renderer.render(scene, camera);
      pass.render(this.renderer, output, linear);
      const pixels = new Uint8Array(size * size * 4);
      this.renderer.readRenderTargetPixels(output, 0, 0, size, size, pixels);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('The model preview canvas is unavailable.');
      const image = context.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        image.data.set(pixels.subarray(y * size * 4, (y + 1) * size * 4), (size - y - 1) * size * 4);
      }
      context.putImageData(image, 0, 0);
      return canvas.toDataURL('image/png');
    } finally {
      parent.add(root);
      parent.children.splice(parent.children.indexOf(root), 1);
      parent.children.splice(index, 0, root);
      root.updateMatrixWorld(true);
      this.renderer.setRenderTarget(previousTarget);
      this.renderer.autoClear = autoClear;
      this.renderer.shadowMap.needsUpdate = shadowUpdate;
      linear.dispose(); output.dispose(); pass.dispose();
    }
  }

  async capture() {
    this.updateScene();
    this.renderer.render(this.scene, this.camera);
    const blob = await new Promise((resolve) => this.renderer.domElement.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The viewport could not be captured.');
    return blob;
  }

  dispose() {
    this.disposed = true;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.studio.dispose();
    this.rig?.dispose();
    if (this.root) disposeModel(this.root);
    disposeModel(this.scene);
    this.environment.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
