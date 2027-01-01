const $ = (id) => document.getElementById(id);

export function createLightingUI(viewer, { report }) {
  const studio = viewer.studio;
  const abort = new AbortController();
  const options = { signal: abort.signal };
  function sync() {
    const source = studio.sources[studio.selected];
    $('lights-enabled').checked = studio.enabled;
    $('light-ambient').checked = studio.ambient;
    $('light-stands').checked = studio.visible;
    $('light-visibility').setAttribute('aria-pressed', String(studio.visible));
    $('light-visibility').title = `${studio.visible ? 'Hide' : 'Show'} light stands and aim lines`;
    $('light-source').value = studio.selected;
    $('light-enabled').checked = source.enabled;
    $('light-strength').value = String(source.strength * 100);
    $('light-strength-value').textContent = `${Math.round(source.strength * 100)}%`;
    $('light-diffuser').value = source.diffuser;
    $('light-edit').value = studio.mode;
    const mode = studio.mode === 'aim' ? 'aim' : 'move';
    const position = studio.coordinates(mode);
    ['x', 'y', 'z'].forEach((axis, index) => { $(`light-${axis}`).value = position[index].toFixed(3); });
    $('light-coordinates').textContent = mode === 'aim' ? 'Aim point / meters' : 'Lamp position / meters';
    $('light-state').textContent = !studio.enabled
      ? 'All lights are off. Helpers and emissive model materials may remain visible.'
      : studio.mode === 'none'
      ? 'Aim lines show light direction. Frame lights to see all stands.'
      : studio.mode === 'move'
      ? 'Drag the arrows to move the stand. Escape finishes editing.'
      : 'Drag the arrows to aim the diffuser. Escape finishes editing.';
    $('light-edit').disabled = !studio.visible;
    viewer.container.setAttribute('aria-label', studio.mode === 'none'
      ? 'Interactive 3D model. Drag to orbit, right-drag to pan, scroll to zoom. Arrow keys orbit, plus and minus zoom, F fits.'
      : 'Interactive studio light. Drag the axis arrows to move or aim the selected light; Escape finishes editing. Drag elsewhere to orbit.');
  }
  function change(action) {
    try { action(); }
    catch (error) { sync(); report(error); }
  }
  studio.onChange = sync;
  $('lights-enabled').addEventListener('change', () => studio.setPower($('lights-enabled').checked), options);
  $('light-ambient').addEventListener('change', () => studio.setPower(studio.enabled, $('light-ambient').checked), options);
  $('light-stands').addEventListener('change', () => studio.setVisible($('light-stands').checked), options);
  $('light-visibility').addEventListener('click', () => studio.setVisible(!studio.visible), options);
  $('light-source').addEventListener('change', () => studio.select($('light-source').value), options);
  $('light-edit').addEventListener('change', () => studio.select(studio.selected, $('light-edit').value), options);
  $('light-enabled').addEventListener('change', () => studio.setSource({ enabled: $('light-enabled').checked }), options);
  $('light-strength').addEventListener('input', () => change(() => studio.setSource({ strength: Number($('light-strength').value) / 100 })), options);
  $('light-diffuser').addEventListener('change', () => change(() => studio.setSource({ diffuser: $('light-diffuser').value })), options);
  for (const axis of ['x', 'y', 'z']) $(`light-${axis}`).addEventListener('change', () => change(() => {
    const values = ['x', 'y', 'z'].map((name) => $(`light-${name}`).value.trim() ? Number($(`light-${name}`).value) : NaN);
    studio.setCoordinates(studio.mode === 'aim' ? 'aim' : 'move', values);
  }), options);
  $('light-reset').addEventListener('click', () => {
    viewer.lights.rotation.y = 35 * Math.PI / 180;
    $('light-angle').value = '35';
    $('light-angle-value').textContent = '35\u00b0';
    studio.reset();
  }, options);
  $('light-frame').addEventListener('click', () => {
    studio.setVisible(true);
    viewer.fit('iso', { studio: true });
  }, options);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') studio.select(studio.selected, 'none');
  }, options);
  document.addEventListener('click', (event) => {
    if (event.target.closest?.('#paint-toggle, #geometry-panel')) studio.select(studio.selected, 'none');
  }, { ...options, capture: true });
  sync();
  return { sync, dispose: () => { abort.abort(); studio.onChange = () => {}; } };
}
