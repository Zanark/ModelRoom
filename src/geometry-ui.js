import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Triangle, Vector2, Vector3 } from 'three';
import { faceCount, connectedFaces, geometrySession } from './geometry-edit.js';

const $ = (id) => document.getElementById(id);

export function createGeometryUI(viewer, { report, notify, paintUI, onChange }) {
  const abort = new AbortController(), options = { signal: abort.signal };
  const canvas = viewer.renderer.domElement, overlay = new Group();
  const helpers = new Map();
  overlay.name = 'Viewer geometry selection - not exported';
  const material = new MeshBasicMaterial({ color: '#ffbf47', transparent: true, opacity: 0.6, side: DoubleSide,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  viewer.scene.add(overlay);
  const cursor = document.createElement('div');
  cursor.className = 'geometry-brush'; cursor.hidden = true; viewer.container.append(cursor);
  let session, active = false, pointer = null, pending = null, frame = null, strokeMesh = null, operation = 'add';
  function clearOverlay() {
    for (const mesh of [...overlay.children]) { overlay.remove(mesh); mesh.geometry.dispose(); }
    helpers.clear();
  }
  function updateOverlay() {
    for (const [source, helper] of helpers) if (!active || !session.selection.has(source) ||
      helper.geometry.attributes.position !== session.cache(source).geometry.attributes.position) {
      overlay.remove(helper); helper.geometry.dispose(); helpers.delete(source);
    }
    if (active) for (const [mesh, faces] of session.selection) {
      if (!helpers.has(mesh)) {
        const geometry = new BufferGeometry().setAttribute('position', session.cache(mesh).geometry.attributes.position);
        geometry.setIndex(new BufferAttribute(new Uint32Array(faceCount(mesh.geometry) * 3), 1));
        const helper = new Mesh(geometry, material);
        helper.frustumCulled = false; helper.renderOrder = 2; overlay.add(helper); helpers.set(mesh, helper);
      }
      const geometry = helpers.get(mesh).geometry, index = mesh.geometry.index;
      let cursor = 0;
      for (const face of faces) for (let j = 0; j < 3; j++) geometry.index.array[cursor++] = index ? index.getX(face * 3 + j) : face * 3 + j;
      geometry.setDrawRange(0, cursor);
      geometry.index.clearUpdateRanges(); geometry.index.addUpdateRange(0, cursor); geometry.index.needsUpdate = true;
    }
    viewer.requestRender();
  }
  function sync() {
    $('geometry-toggle').setAttribute('aria-pressed', String(active));
    canvas.classList.toggle('geometry-editing', active);
    $('geometry-count').textContent = `${(session?.selectedCount ?? 0).toLocaleString()} selected`;
    $('geometry-delete').disabled = !session?.selectedCount;
    $('geometry-undo').disabled = !session?.undoStack.length;
    $('geometry-redo').disabled = !session?.redoStack.length;
    $('geometry-reset').disabled = !session?.edited;
    for (const id of ['geometry-grow', 'geometry-shrink']) $(id).disabled = !session?.selectedCount;
    $('geometry-angle-value').textContent = `${$('geometry-angle').value} deg`;
    $('geometry-radius-value').textContent = `${$('geometry-radius').value}px`;
    $('geometry-state').textContent = active
      ? 'Select in gold, review from every angle, then Delete selected. Shift adds, Ctrl/Cmd subtracts. Alt-drag or arrows orbit; right-drag pans. Escape finishes. Animation is paused.'
      : 'Choose a whole part or turn on selection for individual triangles, a surface brush or a smart connected patch. Geometry undo/reset belongs to this model.';
  }
  function pause() {
    viewer.rig?.pause(); viewer.controls.autoRotate = false;
    $('rotate').setAttribute('aria-pressed', 'false');
    paintUI.deactivate(); viewer.studio.select(viewer.studio.selected, 'none');
  }
  function activate() {
    if (active) return;
    pause(); viewer.updateScene(); active = true; session.clearCaches();
    updateOverlay(); sync();
  }
  function deactivate() {
    finish(); active = false; clearOverlay(); session?.clearCaches();
    cursor.hidden = true; sync(); viewer.requestRender();
  }
  function change(action, geometryChanged = false) {
    try {
      pause();
      if (action() === false) return false;
      if (geometryChanged) { viewer.clearSelection(); onChange(); }
      updateOverlay(); sync();
      return true;
    } catch (error) { report(error); return false; }
  }
  function hitAt(event) {
    const rect = canvas.getBoundingClientRect();
    viewer.raycaster.setFromCamera(new Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
      -(event.clientY - rect.top) / rect.height * 2 + 1), viewer.camera);
    let closest = null;
    for (const mesh of strokeMesh ? [strokeMesh] : session.meshes) {
      if (!mesh.visible || !faceCount(mesh.geometry)) continue;
      let visible = true;
      for (let parent = mesh.parent; parent && parent !== viewer.root.parent; parent = parent.parent) visible &&= parent.visible;
      if (!visible) continue;
      const hit = viewer.raycaster.intersectObject(session.cache(mesh).proxy, false)[0];
      if (hit && (!closest || hit.distance < closest.distance)) closest = { ...hit, object: mesh };
    }
    return closest;
  }
  function selectAt(event) {
    const hit = hitAt(event);
    if (!hit) return;
    const mesh = hit.object, tool = $('geometry-tool').value;
    $('geometry-part').value = String(session.meshes.indexOf(mesh));
    let faces;
    if (tool === 'part') faces = new Set(Array.from({ length: faceCount(mesh.geometry) }, (_, i) => i));
    else if (tool === 'triangle') faces = new Set([hit.faceIndex]);
    else if (tool === 'smart' || tool === 'island') faces = connectedFaces(session.topology(mesh), hit.faceIndex, {
      angle: Number($('geometry-angle').value), materialBoundary: $('geometry-material').checked, island: tool === 'island',
    });
    else {
      strokeMesh ??= mesh;
      const cache = session.cache(mesh), positions = cache.geometry.attributes.position, index = mesh.geometry.index;
      const radius = 2 * hit.distance * Math.tan(viewer.camera.fov * Math.PI / 360) * Number($('geometry-radius').value) / canvas.getBoundingClientRect().height;
      const triangle = new Triangle(), point = new Vector3(), normal = new Vector3(), direction = new Vector3();
      const center = hit.point.toArray(), bounds = cache.faceBounds ??= (() => {
        const result = new Float32Array(faceCount(mesh.geometry) * 6);
        for (let face = 0; face < faceCount(mesh.geometry); face++) {
          const a = index ? index.getX(face * 3) : face * 3, b = index ? index.getX(face * 3 + 1) : face * 3 + 1, c = index ? index.getX(face * 3 + 2) : face * 3 + 2;
          for (let axis = 0; axis < 3; axis++) {
            const x = positions.getComponent(a, axis), y = positions.getComponent(b, axis), z = positions.getComponent(c, axis);
            result[face * 6 + axis] = Math.min(x, y, z); result[face * 6 + axis + 3] = Math.max(x, y, z);
          }
        }
        return result;
      })();
      faces = new Set([hit.faceIndex]);
      for (let face = 0; face < faceCount(mesh.geometry); face++) {
        let outside = false;
        for (let axis = 0; axis < 3; axis++) if (bounds[face * 6 + axis] > center[axis] + radius || bounds[face * 6 + axis + 3] < center[axis] - radius) { outside = true; break; }
        if (outside) continue;
        triangle.setFromAttributeAndIndices(positions, index ? index.getX(face * 3) : face * 3,
          index ? index.getX(face * 3 + 1) : face * 3 + 1, index ? index.getX(face * 3 + 2) : face * 3 + 2);
        triangle.getNormal(normal); direction.copy(viewer.camera.position).sub(triangle.a);
        if (!$('geometry-backfaces').checked && normal.dot(direction) * (cache.reflected ? -1 : 1) <= 0) continue;
        triangle.closestPointToPoint(hit.point, point);
        if (point.distanceToSquared(hit.point) <= radius * radius) faces.add(face);
      }
    }
    session.select(mesh, faces, operation); updateOverlay(); sync();
  }
  function flush() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    if (!pending) return;
    const event = pending; pending = null;
    try { selectAt(event); } catch (error) { report(error); }
  }
  function finish() {
    flush();
    const id = pointer; pointer = null; strokeMesh = null;
    if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function deleteSelection() {
    finish();
    const count = session.selectedCount;
    if (change(() => session.deleteSelection(), true)) notify(`${count.toLocaleString()} triangles removed. Undo restores them; your original file is untouched.`);
  }
  $('geometry-toggle').addEventListener('click', () => change(() => active ? deactivate() : activate()), options);
  $('geometry-select-part').addEventListener('click', () => change(() => {
    activate(); session.all(session.meshes[Number($('geometry-part').value)]);
  }), options);
  $('geometry-select-all').addEventListener('click', () => change(() => { activate(); session.all(); }), options);
  $('geometry-clear').addEventListener('click', () => change(() => session.selection.clear()), options);
  $('geometry-invert').addEventListener('click', () => change(() => {
    activate();
    const mesh = session.meshes[Number($('geometry-part').value)], selected = session.selection.get(mesh) ?? new Set();
    session.select(mesh, new Set(Array.from({ length: faceCount(mesh.geometry) }, (_, i) => i).filter((face) => !selected.has(face))));
  }), options);
  $('geometry-delete').addEventListener('click', deleteSelection, options);
  for (const [id, redo] of [['geometry-undo', false], ['geometry-redo', true]]) $(id).addEventListener('click', () => {
    finish(); change(() => session.undo(redo), true);
  }, options);
  $('geometry-reset').addEventListener('click', () => {
    finish();
    if (change(() => session.reset(), true)) notify('Loaded geometry restored. Geometry history cleared; colors, rig and source file are unchanged.');
  }, options);
  for (const [id, shrink] of [['geometry-grow', false], ['geometry-shrink', true]]) $(id).addEventListener('click', () => change(() => {
    activate(); session.expand(shrink);
  }), options);
  for (const id of ['geometry-radius', 'geometry-angle']) $(id).addEventListener('input', sync, options);
  $('geometry-tool').addEventListener('change', () => { finish(); cursor.hidden = true; sync(); }, options);
  canvas.addEventListener('pointerdown', (event) => {
    if (!active || event.button !== 0 || event.altKey || pointer !== null) return;
    event.preventDefault(); event.stopImmediatePropagation();
    viewer.container.focus({ preventScroll: true });
    pointer = event.pointerId; canvas.setPointerCapture(pointer);
    operation = event.ctrlKey || event.metaKey ? 'subtract' : 'add';
    if (!event.shiftKey && operation === 'add') session.selection.clear();
    pending = event; flush();
  }, { ...options, capture: true });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect(), radius = Number($('geometry-radius').value);
    cursor.hidden = !active || $('geometry-tool').value !== 'brush';
    cursor.style.width = cursor.style.height = `${radius * 2}px`;
    cursor.style.left = `${event.clientX - rect.left}px`; cursor.style.top = `${event.clientY - rect.top}px`;
    if (event.pointerId !== pointer || $('geometry-tool').value !== 'brush') return;
    event.preventDefault(); event.stopImmediatePropagation();
    pending = event;
    if (frame === null) frame = requestAnimationFrame(flush);
  }, { ...options, capture: true });
  canvas.addEventListener('pointerleave', () => { cursor.hidden = true; }, options);
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(kind, (event) => {
    if (event.pointerId !== pointer) return;
    event.stopImmediatePropagation(); finish();
  }, { ...options, capture: true });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active) { deactivate(); return; }
    if (!active || !viewer.container.contains(document.activeElement)) return;
    const key = event.key.toLowerCase();
    if (key === 'delete' || key === 'backspace') { event.preventDefault(); event.stopImmediatePropagation(); deleteSelection(); }
    else if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(key)) {
      event.preventDefault(); event.stopImmediatePropagation();
      finish();
      change(() => session.undo(key === 'y' || event.shiftKey), true);
    }
  }, { ...options, capture: true });
  for (const kind of ['click', 'input', 'change']) document.addEventListener(kind, (event) => {
    if (active && event.target.closest?.('#paint-panel, #lighting-controls, #light-frame, #rig-controls, #animation-panel, #ari-motion-panel, #rotate, #box-controls')) deactivate();
  }, { ...options, capture: true });
  return {
    install() {
      deactivate(); session = geometrySession(viewer.root);
      $('geometry-part').replaceChildren(...session.meshes.map((mesh, i) => {
        const option = document.createElement('option'); option.value = String(i); option.textContent = mesh.name || `Mesh ${i + 1}`; return option;
      }));
      sync();
    },
    finish, deactivate,
    snapshot: () => ({ active, selected: session?.selectedCount ?? 0, edited: session?.edited ?? false,
      revision: session?.revision ?? 0, undo: session?.undoStack.length ?? 0, redo: session?.redoStack.length ?? 0 }),
    dispose() { deactivate(); abort.abort(); overlay.removeFromParent(); material.dispose(); cursor.remove(); },
  };
}
