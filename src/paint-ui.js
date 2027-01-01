import { Matrix3, Vector2 } from 'three';
import { paintSession } from './surface-paint.js';

const $ = (id) => document.getElementById(id);
export function createPaintUI(viewer, { report, notify }) {
  let session, active = false, pointer = null, pending = null, frame = null;
  let startedMaterial = null;
  let lastPoint = null;
  const abort = new AbortController();
  const canvas = viewer.renderer.domElement;
  const options = { signal: abort.signal, capture: true };
  function update() {
    $('paint-toggle').setAttribute('aria-pressed', String(active));
    canvas.classList.toggle('painting', active);
    $('paint-undo').disabled = !session?.undoStack.length;
    $('paint-redo').disabled = !session?.redoStack.length;
    $('paint-reset').disabled = !session?.maps.size;
    let available = false;
    session?.root.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry.attributes.position.count) return;
      available ||= (Array.isArray(mesh.material) ? mesh.material : [mesh.material])
        .some((m) => m.map?.image && !m.vertexColors && m.color?.r === 1 && m.color.g === 1 && m.color.b === 1);
    });
    $('paint-toggle').disabled = !available;
    $('paint-fill').disabled = !available;
    $('paint-state').textContent = !available
      ? 'Painting needs an untinted UV color image. Use material controls or a supported textured GLB.'
      : active
      ? 'Alt-drag orbits; right-drag pans. Painting pauses animation.'
      : 'Paint small areas or recolor a material. Download before reload.';
    $('paint-size-value').textContent = `${$('paint-size').value}%`;
    $('paint-opacity-value').textContent = `${$('paint-opacity').value}%`;
    $('paint-count').textContent = `${session?.undoStack.length ?? 0} undo`;
  }
  function hitAt(event) {
    const rect = canvas.getBoundingClientRect();
    viewer.root.updateMatrixWorld(true);
    viewer.raycaster.setFromCamera(new Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1), viewer.camera);
    return viewer.raycaster.intersectObject(viewer.root, true)[0];
  }
  function dab(event) {
    const hit = hitAt(event);
    if (!hit?.uv) { lastPoint = null; return; }
    const material = Array.isArray(hit.object.material) ? hit.object.material[hit.face.materialIndex] : hit.object.material;
    if (!session.stroke) {
      session.begin(material);
      startedMaterial = material;
      $('paint-material').value = String(session.materials.indexOf(material));
    }
    if (material !== startedMaterial) { lastPoint = null; return; }
    const color = $('paint-color').value.match(/[a-f0-9]{2}/gi).map((v) => parseInt(v, 16));
    const radius = viewer.info.size.length() * Number($('paint-size').value) / 100;
    const distance = lastPoint?.distanceTo(hit.point) ?? 0;
    const steps = distance < radius * 8 ? Math.max(1, Math.ceil(distance / (radius * 0.5))) : 1;
    for (let i = 1; i <= steps; i++) session.dab({
      center: lastPoint && steps > 1 ? lastPoint.clone().lerp(hit.point, i / steps).toArray() : hit.point.toArray(),
      normal: hit.face.normal.clone().applyMatrix3(new Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize(),
      radius, opacity: Number($('paint-opacity').value) / 100, color,
    });
    lastPoint = hit.point.clone();
    viewer.requestRender();
  }
  function flush() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    if (!pending) return;
    const event = pending; pending = null;
    try { dab(event); }
    catch (error) { session.end(true); report(error); active = false; update(); }
  }
  function finish() {
    flush();
    session?.end();
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null; startedMaterial = null; lastPoint = null;
    update();
  }
  function install() {
    finish();
    active = false;
    session = paintSession(viewer.root);
    const choices = session.materials.map((material, i) => {
      const option = document.createElement('option');
      option.value = String(i); option.textContent = material.name || `Material ${i + 1}`;
      return option;
    });
    $('paint-material').replaceChildren(...choices);
    update();
  }
  $('paint-toggle').addEventListener('click', () => {
    finish(); active = !active;
    if (active) {
      viewer.rig?.pause(); viewer.controls.autoRotate = false;
      $('rotate').setAttribute('aria-pressed', 'false');
    }
    update(); viewer.requestRender();
  }, { signal: abort.signal });
  $('paint-fill').addEventListener('click', () => {
    finish();
    try {
      session.begin(session.materials[Number($('paint-material').value)], false);
      session.dab({ color: $('paint-color').value.match(/[a-f0-9]{2}/gi).map((v) => parseInt(v, 16)), opacity: 1 });
      session.end(); viewer.requestRender(); update();
      notify('Selected material UVs recolored; shared/mirrored UVs can change together. Surface detail maps are unchanged.');
    } catch (error) { session.end(true); report(error); }
  }, { signal: abort.signal });
  for (const [id, redo] of [['paint-undo', false], ['paint-redo', true]]) {
    $(id).addEventListener('click', () => { finish(); session.undo(redo); viewer.requestRender(); update(); }, { signal: abort.signal });
  }
  $('paint-reset').addEventListener('click', () => {
    finish(); session.reset(); viewer.requestRender(); update();
    notify('Loaded colors restored for this model. Its paint history was cleared.');
  }, { signal: abort.signal });
  for (const id of ['paint-size', 'paint-opacity']) $(id).addEventListener('input', update, { signal: abort.signal });
  canvas.addEventListener('pointerdown', (event) => {
    if (!active || event.button !== 0 || event.altKey || pointer !== null) return;
    event.preventDefault(); event.stopImmediatePropagation();
    viewer.rig?.pause();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    pending = event; flush();
  }, options);
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    event.preventDefault(); event.stopImmediatePropagation();
    pending = event;
    if (frame === null) frame = requestAnimationFrame(flush);
  }, options);
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(kind, (event) => {
    if (event.pointerId !== pointer) return;
    event.stopImmediatePropagation(); finish();
  }, options);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active) { finish(); active = false; update(); }
  }, { signal: abort.signal });
  for (const kind of ['click', 'input', 'change']) document.addEventListener(kind, (event) => {
    if (!active || !event.target.closest?.('#rig-controls, #animation-panel, #ari-motion-panel, #rotate, #lighting-controls, #light-frame, #geometry-panel')) return;
    finish(); active = false; update();
  }, { signal: abort.signal, capture: true });
  return {
    install, finish, refresh: update,
    deactivate: () => { finish(); active = false; update(); },
    snapshot: () => ({ active, revision: session?.revision ?? 0, undo: session?.undoStack.length ?? 0, redo: session?.redoStack.length ?? 0 }),
    dispose: () => { finish(); abort.abort(); },
  };
}
