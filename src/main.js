import './styles.css';
import { Viewer } from './viewer.js';
import { createBox, defaultRecipe, presets } from './models/box.js';
import { createPaperTextures } from './textures.js';
import { createHuman } from './models/human.js';
import { createZanark } from './models/zanark.js';
import { createRigUI } from './rig-ui.js';
import { createPaintUI } from './paint-ui.js';
import { createLightingUI } from './lighting-ui.js';
import { createGeometryUI } from './geometry-ui.js';
import { downloadBlob, exportGLB, importGLB, inspectModel, disposeModel, MAX_GLB_BYTES } from './model-io.js';
import { packageUnityGLB, unityFilename } from './unity-export.js';

const $ = (id) => document.getElementById(id);
let viewer;
let rigUI;
let paintUI;
let lightingUI;
let geometryUI;
let model;
let currentRecipe = defaultRecipe();
let filename = presets.kraft.file;
let importSequence = 0;
let busyExport = false;
let noticeTimer;
const references = [];
const localModels = [];
let localModelId = 0;
const urbanAvatarUrl = Object.values(import.meta.glob('/.local/urban-avatar/Urban-Beat-Avatar-rigged.glb', {
  eager: true, query: '?url', import: 'default',
}))[0];
const urbanStudioUrl = Object.values(import.meta.glob('/.local/urban-avatar/Urban-Beat-Studio.glb', {
  eager: true, query: '?url', import: 'default',
}))[0];
const urbanAssemblyUrl = Object.values(import.meta.glob('/.local/urban-assembly/Urban-Beat-Assembled.glb', {
  eager: true, query: '?url', import: 'default',
}))[0];
const urbanUpdatedHoodieUrl = Object.values(import.meta.glob('/.local/urban-assembly-updated-hoodie/Urban-Beat-Updated-Hoodie.glb', {
  eager: true, query: '?url', import: 'default',
}))[0];
const urbanSuppliedHeadphonesUrl = Object.values(import.meta.glob('/.local/urban-supplied-headphones/Urban-Beat-Supplied-Headphones.glb', {
  eager: true, query: '?url', import: 'default',
}))[0];
const urbanNeckClearanceUrl = Object.values(import.meta.glob('/.local/urban-neck-clearance/Urban-Beat-Neck-Clearance.glb', {
  eager: true, query: '?url', import: 'default',
}))[0];
const urbanPS1Url = Object.values(import.meta.glob('/.local/urban-ps1/Urban-Beat-PS1.glb', {
  eager: true, query: '?url', import: 'default',
}))[0];
const trickRoomDemoUrl = Object.values(import.meta.glob('/.local/urban-neck-trickroom/Urban-Beat-Neck-Clearance.glb', {
  eager: true, query: '?url', import: 'default',
}))[0];
const urbanExpressionsUrl = Object.values(import.meta.glob('/.local/urban-neck-expressions/Urban-Beat-Expressions.glb', {
  eager: true, query: '?url', import: 'default',
}))[0];
const stageModels = import.meta.glob([
  '/.local/zanark-signature/Zanark-Signature.glb',
  '/.local/trickroom-zanark/TrickRoomModelZanark.glb',
  '/.local/trickroom-zanark/TrickRoomModelZanark-Mouth.glb',
  '/.local/trickroom-zanark-retro/TrickRoomModelZanark-Retro.glb',
  '/.local/trickroom-zanark-retro/TrickRoomModelZanark-Retro-Mouth.glb',
  '/.local/chibi-cat/Chibi-Cat.glb',
  '/.local/trickroom-zanark-chibi/TrickRoomModelZanark-Chibi.glb',
  '/.local/trickroom-zanark-chibi-ink/TrickRoomModelZanark-Chibi-Ink.glb',
], { eager: true, query: '?url', import: 'default' });
const shelfPreviews = import.meta.glob('/.local/shelf-previews/*.png', {
  eager: true, query: '?url', import: 'default',
});
const boxPreviewUrl = Object.values(import.meta.glob('/docs/images/box-shelf.png', {
  eager: true, query: '?url', import: 'default',
}))[0];
const originals = [
  { key: 'urban-beat', url: urbanAvatarUrl, button: 'urban-avatar-model', name: 'Urban Beat', filename: 'urban-beat-avatar' },
  { key: 'urban-beat-studio', url: urbanStudioUrl, button: 'urban-studio-model', name: 'Urban Beat / Studio', filename: 'urban-beat-studio' },
  { key: 'urban-beat-assembled', url: urbanAssemblyUrl, button: 'urban-assembly-model', name: 'Urban Beat / Assembled', filename: 'urban-beat-assembled' },
  { key: 'urban-beat-updated-hoodie', url: urbanUpdatedHoodieUrl, button: 'urban-updated-hoodie-model', name: 'Urban Beat / Updated Hoodie', filename: 'urban-beat-updated-hoodie' },
  { key: 'urban-beat-supplied-headphones', url: urbanSuppliedHeadphonesUrl, button: 'urban-supplied-headphones-model', name: 'Urban Beat / Supplied Headphones', filename: 'urban-beat-supplied-headphones' },
  { key: 'urban-beat-neck-clearance', url: urbanNeckClearanceUrl, button: 'urban-neck-clearance-model', name: 'Urban Beat / Neck Clearance', filename: 'urban-beat-neck-clearance' },
  { key: 'urban-beat-ps1', url: urbanPS1Url, button: 'urban-ps1-model', name: 'Urban Beat / PS1', filename: 'urban-beat-ps1' },
  { key: 'trickroom-demomodelroom', url: trickRoomDemoUrl, button: 'trickroom-demo-model', name: 'TrickRoom-DemoModelRoom', filename: 'TrickRoom-DemoModelRoom' },
  { key: 'urban-beat-expressions', url: urbanExpressionsUrl, button: 'urban-expressions-model', name: 'Urban Beat / Expressions', filename: 'urban-beat-expressions' },
  { key: 'zanark-signature', name: 'Zanark / Signature', filename: 'Zanark-Signature', button: 'zanark-signature-model',
    url: stageModels['/.local/zanark-signature/Zanark-Signature.glb'], stage: true },
  { key: 'chibi-cat', name: 'Chibi Cat', filename: 'Chibi-Cat', button: 'chibi-cat-model',
    url: stageModels['/.local/chibi-cat/Chibi-Cat.glb'], stage: true },
  ...['', '-Mouth', '-Retro', '-Retro-Mouth', '-Chibi', '-Chibi-Ink'].map((suffix) => {
    const name = `TrickRoomModelZanark${suffix}`;
    const folder = `trickroom-zanark${suffix.replace('-Mouth', '').toLowerCase()}`;
    const url = stageModels[`/.local/${folder}/${name}.glb`];
    return { key: name.toLowerCase(), url, button: `trickroom-zanark${suffix.toLowerCase()}-model`,
      name, filename: name, stage: true };
  }),
];

const fitFiles = import.meta.glob([
  '/.local/joint-fit/TrickRoomModelZanark-Fit.glb',
  '/.local/joint-fit/TrickRoomModelZanark-Mouth-Fit.glb',
  '/.local/joint-fit/TrickRoomModelZanark-Retro-Fit.glb',
  '/.local/joint-fit/TrickRoomModelZanark-Retro-Mouth-Fit.glb',
  '/.local/joint-fit/Zanark-Ink-Cuffs.glb',
  '/.local/zanark-ink-final/Zanark-Ink-Final.glb',
  '/.local/joint-fit/TrickRoomModelZanark-Chibi-Fit.glb',
  '/.local/joint-fit/Chibi-Cat-Fit.glb',
  '/.local/joint-fit/Zanark-Signature-Fit.glb',
  '/.local/joint-fit/TrickRoom-DemoModelRoom-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Expressions-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Neck-Clearance-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Supplied-Headphones-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Updated-Hoodie-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Assembled-Fit.glb',
  '/.local/joint-fit/Urban-Beat-PS1-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Studio-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Fit.glb',
], { eager: true, query: '?url', import: 'default' });
const inkCuffs = 'zanark-ink-cuffs';
const inkFinal = 'zanark-ink-final';
const inkEditions = new Map([[inkFinal, 'Zanark / Ink Final'], [inkCuffs, 'Zanark / Ink Cuffs']]);
const fitOrder = [inkFinal, 'trickroommodelzanark-fit', inkCuffs, 'trickroommodelzanark-chibi-fit', 'chibi-cat-fit'];
const fitted = Object.entries(fitFiles).map(([path, url]) => {
  const filename = path.split('/').at(-1).slice(0, -4);
  const key = filename.toLowerCase();
  const source = inkEditions.has(key) ? 'trickroommodelzanark-chibi-ink' : key.slice(0, -4);
  const original = originals.find((asset) => asset.key === source);
  const name = inkEditions.get(key) ?? `${original.name} / Fit`;
  return { key, name, filename, source, url, button: `${key}-model`, stage: original.stage };
}).sort((a, b) => {
  const rank = ({ key }) => fitOrder.includes(key) ? fitOrder.indexOf(key) : fitOrder.length;
  return rank(a) - rank(b);
});
const installedModels = [...originals, ...fitted];
const lastFit = new Map();
let fitShelf = false;

function prepareFits() {
  $('edition-switch').hidden = !fitted.length;
  for (const asset of fitted) {
    const original = originals.find(({ key }) => key === asset.source);
    const card = $(original.button).cloneNode(true);
    card.id = asset.button;
    if (inkEditions.has(asset.key)) {
      card.querySelector('strong').textContent = asset.name;
      card.querySelector('small').textContent = asset.key === inkFinal ? 'Black hair / open cuffs' : 'Open cuffs / curved blink';
    } else if (asset.key === 'trickroommodelzanark-fit') {
      card.querySelector('small').textContent = 'Joint fit / detailed';
    } else if (asset.key === 'trickroommodelzanark-chibi-fit') {
      card.querySelector('small').textContent = 'Crayon / curved blink';
    }
    $('fit-models').append(card);
  }
}

function switchShelf(fit) {
  if (fit === fitShelf) return;
  const current = localModels.find((entry) => entry.root === viewer.root)?.installed;
  const twin = fit ? lastFit.get(current) ?? fitted.find((asset) => asset.source === current)
    : originals.find((asset) => asset.key === fitted.find((copy) => copy.key === current)?.source);
  if (twin?.url) {
    loadUrbanAvatar(twin).catch(report);
    return;
  }
  importSequence++;
  fitShelf = fit;
  renderShelf();
}

function installModel(root, parts, session = null) {
  rigUI.leaveRehearsal();
  geometryUI.deactivate();
  paintUI.finish();
  viewer.studio.select(viewer.studio.selected, 'none');
  const info = viewer.setModel(root, parts, {
    retainPrevious: localModels.some((entry) => entry.root === viewer.root),
    session,
  });
  paintUI.install();
  geometryUI.install();
  return info;
}
function renderShelf() {
  $('export-stage').hidden = true;
  $('fit-models').hidden = !fitShelf;
  setPressed($('shelf-original'), !fitShelf);
  setPressed($('shelf-fit'), fitShelf);
  for (const asset of installedModels) {
    const image = $(asset.button).querySelector('.shelf-preview');
    const preview = shelfPreviews[`/.local/shelf-previews/${asset.key}.png`];
    image.hidden = !preview;
    if (preview && Boolean(asset.source) === fitShelf) image.src = preview;
    const selected = localModels.some((entry) => entry.installed === asset.key && viewer.root === entry.root);
    if (selected && asset.stage) {
      $('export-stage').hidden = false;
      $('export-stage').href = asset.url;
      $('export-stage').download = `${asset.filename}.glb`;
    }
    $(asset.button).hidden = !asset.url || Boolean(asset.source) !== fitShelf;
    $(asset.button).classList.toggle('active', selected);
    setPressed($(asset.button), selected);
  }
  const boxImage = document.querySelector('[data-preset="kraft"] .shelf-preview');
  boxImage.hidden = !boxPreviewUrl;
  if (boxPreviewUrl) boxImage.src = boxPreviewUrl;
  const imports = localModels.filter((entry) => !entry.installed);
  const count = 1 + (fitShelf ? fitted : originals).filter((asset) => asset.url).length + imports.length;
  $('shelf-count').textContent = `${count} ${count === 1 ? 'model' : 'models'}`;
  $('local-models').replaceChildren(...imports.map((entry) => {
    const row = document.createElement('div');
    row.className = 'local-model-entry';
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'model-card local-model-card';
    button.dataset.localModel = String(entry.id);
    button.title = entry.name;
    const selected = viewer.root === entry.root;
    button.classList.toggle('active', selected); setPressed(button, selected);
    const icon = document.createElement(entry.thumbnail ? 'img' : 'span');
    icon.className = 'local-model-icon'; icon.setAttribute('aria-hidden', 'true');
    if (entry.thumbnail) { icon.src = entry.thumbnail; icon.alt = ''; }
    else { icon.textContent = '!'; icon.title = 'Preview unavailable'; }
    const copy = document.createElement('span');
    const title = document.createElement('strong'); title.textContent = entry.name;
    const detail = document.createElement('small'); detail.textContent = entry.rig?.bones.length ? 'Local GLB / rigged' : 'Local GLB / model';
    copy.append(title, detail); button.append(icon, copy);
    button.addEventListener('click', () => { if (viewer.root !== entry.root) loadLocalModel(entry); });
    const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'remove-local-model'; remove.textContent = '\u00d7';
    remove.setAttribute('aria-label', `Remove local model ${entry.name}`);
    remove.addEventListener('click', () => {
      importSequence++;
      if (viewer.root === entry.root) loadBox(defaultRecipe());
      entry.rig?.dispose(); disposeModel(entry.root);
      localModels.splice(localModels.indexOf(entry), 1); renderShelf();
    });
    row.append(button, remove); return row;
  }));
}

function notify(message, error = false) {
  clearTimeout(noticeTimer);
  const status = $('status');
  status.textContent = message;
  status.dataset.error = String(error);
  status.hidden = false;
  status.setAttribute('role', error ? 'alert' : 'status');
  if (!error) noticeTimer = setTimeout(() => { status.hidden = true; }, 6500);
}
function report(error) { console.error(error); notify(error.message || 'An unexpected error occurred.', true); }
function setPressed(button, value) { button.setAttribute('aria-pressed', String(value)); }
function syncStats() {
  const info = inspectModel(viewer.root, { allowEmpty: true });
  $('triangles').textContent = info.triangles.toLocaleString();
  $('meshes').textContent = String(info.meshes);
  $('bounds').textContent = info.empty ? 'No remaining surfaces' : `${Math.round(info.size.x * 1000)} x ${Math.round(info.size.y * 1000)} x ${Math.round(info.size.z * 1000)} mm`;
  $('export-glb').disabled = busyExport || info.empty;
  $('export-unity').disabled = busyExport || info.empty;
  viewer.updateBounds(info);
}
function renderParts(parts) {
  $('parts').replaceChildren(...parts.map((part) => {
    const button = document.createElement('button');
    button.textContent = part.name || 'Unnamed mesh';
    button.type = 'button';
    button.addEventListener('click', () => viewer.select(part));
    button.dataset.part = part.uuid;
    if (part.isMesh && part.geometry.attributes.position.count === 0) { button.disabled = true; button.textContent += ' (removed)'; }
    button.setAttribute('aria-pressed', 'false');
    return button;
  }));
  $('part-count').textContent = `(${parts.length})`;
}
function syncRecipeControls() {
  for (const key of ['width', 'height', 'depth']) $(key).value = String(Math.round(currentRecipe[key] * 1000));
  $('openness').value = String(Math.round(currentRecipe.openness * 100));
  $('openness-value').textContent = `${Math.round(currentRecipe.openness * 100)}%`;
  $('paper-color').value = currentRecipe.color;
}
function loadBox(recipe, fit = true) {
  importSequence++;
  const next = createBox(recipe, createPaperTextures());
  const oldCamera = viewer.camera.position.clone();
  const oldTarget = viewer.controls.target.clone();
  installModel(next.root, next.parts);
  rigUI.install();
  model = next;
  currentRecipe = next.getRecipe();
  filename = presets[recipe.preset].file;
  $('document-name').textContent = filename;
  $('model-title').textContent = presets[recipe.preset].title;
  $('model-description').textContent = presets[recipe.preset].description;
  $('material-tag').textContent = presets[recipe.preset].material;
  $('origin-tag').textContent = 'PROCEDURAL';
  $('model-caption').replaceChildren();
  $('model-caption').append('An ordinary object.', document.createElement('br'));
  const strong = document.createElement('strong');
  strong.textContent = 'A thousand little details.';
  $('model-caption').append(strong);
  $('box-controls').hidden = false;
  $('export-recipe').disabled = false;
  $('export-glb').disabled = false;
  $('ready-badge').replaceChildren();
  const dot = document.createElement('span');
  dot.className = 'live-dot';
  $('ready-badge').append(dot, ' Ready to explore');
  document.querySelectorAll('[data-preset]').forEach((button) => {
    const selected = button.dataset.preset === recipe.preset;
    setPressed(button, selected);
    button.classList.toggle('active', selected);
  });
  syncRecipeControls();
  renderParts(next.parts);
  syncStats();
  viewer.setWireframe($('wireframe').getAttribute('aria-pressed') === 'true');
  renderShelf();
  if (!fit) {
    viewer.camera.position.copy(oldCamera);
    viewer.controls.target.copy(oldTarget);
    viewer.controls.update();
  }
}

function loadHuman(character = 'ari', jointFit = false) {
  importSequence++;
  const isAri = character === 'ari', beard = character === 'bearded';
  const next = isAri ? createHuman({ jointFit }) : createZanark({ beard, jointFit });
  installModel(next.root, next.parts);
  viewer.rig.addHumanoidClips();
  model = null; filename = isAri ? 'ari-rigged-human' : `zanark-${character}`;
  if (jointFit) filename += '-fit';
  fitShelf = jointFit && Boolean(fitted.length);
  $('document-name').textContent = filename;
  $('model-title').textContent = isAri ? 'Meet Ari' : `Zanark / ${beard ? 'thin beard' : 'clean shaven'}`;
  if (jointFit) $('model-title').textContent += ' / Fit';
  $('model-description').textContent = isAri
    ? 'An original stylized human with a real weighted skeleton. Pose the joints, play a motion, or take the rig into Blender.'
    : 'A reference-led faceted character: swept hair, ivory headphones, charcoal hoodie, olive cargos and layered sneakers. A 52-bone rig includes editable fingers. No facial control rig; reference likeness awaits your review.';
  $('material-tag').textContent = 'SKINNED HUMAN';
  $('origin-tag').textContent = 'PROCEDURAL';
  $('ready-badge').textContent = 'Ready to pose';
  $('model-caption').textContent = isAri ? 'A little character. A whole range of motion.' : 'Your reference. A character you can move.';
  $('box-controls').hidden = true; $('export-recipe').disabled = true; $('export-glb').disabled = false;
  document.querySelectorAll('[data-preset]').forEach((button) => { setPressed(button, false); button.classList.remove('active'); });
  renderParts(next.parts); rigUI.install({ pose: 'T-pose' }); syncStats(); viewer.fit('iso');
  viewer.setWireframe($('wireframe').getAttribute('aria-pressed') === 'true');
  renderShelf();
}

function loadLocalModel(entry) {
  importSequence++;
  const restore = Boolean(entry.rig);
  installModel(entry.root, entry.parts, entry.rig);
  entry.rig = viewer.rig;
  if (!restore && entry.rig) {
    entry.rig.wideWave = fitted.some(({ source, filename }) => source.includes('chibi') &&
      (entry.installed === filename.toLowerCase() || entry.root.children.some((node) => node.userData.edition === filename)));
  }
  if (entry.installed) fitShelf = Boolean(entry.source);
  if (entry.source) lastFit.set(entry.source, fitted.find((asset) => asset.key === entry.installed));
  model = null; filename = entry.filename;
  $('model-title').textContent = entry.name; $('document-name').textContent = filename;
  $('model-description').textContent = entry.installed === inkFinal
    ? 'Ink Cuffs with jet-black hair and charcoal crayon strokes. The warm headset, curved blink and folded sleeve openings are unchanged.'
    : entry.installed === inkCuffs
    ? 'A separate Ink copy with hollow folded cuffs, ivory and charcoal headphones and curved closed eyes. Try the wave and the blink in TrickRoom.'
    : entry.source
    ? `Joint-fit copy of ${originals.find(({ key }) => key === entry.source).name}. Try the wave, then Knee lifts and foot aim. Originals keeps the earlier model and its edits separate.`
    : entry.installed === 'zanark-signature'
    ? 'A full-body Zanark built from scratch. Swept dark hair, ivory headphones, a black hoodie, olive cargos and cream lace-ups. Try a head turn or a knee lift in TrickRoom.'
    : entry.installed === 'chibi-cat'
    ? 'Chibi Cat in a sunshine hoodie, with a star clip, amber eyes and round glasses. Try a wink or a smile in Face expressions.'
    : entry.installed === 'trickroommodelzanark-chibi'
    ? 'Zanark in crayon, with black dot eyes, ivory headphones, a charcoal hoodie and olive cargos. The jaw and cheeks move without drawing a mouth.'
    : entry.installed === 'trickroommodelzanark-chibi-ink'
    ? 'Solid color fills and thick crayon edges. Grey lines trace the oversized black hoodie, hood, cuffs and pocket. This mouthless copy keeps the black dot eyes.'
    : entry.stage
    ? `${entry.name.includes('Retro') ? 'Faceted Retro' : 'Detailed Expressions'} copy for the TrickRoom Godot stage. ${entry.name.endsWith('Mouth') ? 'The mouth opens and smiles with the face.' : 'Jaw and cheek movement without a drawn mouth.'} Try TrickRoom in Bring it to life.`
    : entry.installed === 'urban-beat-supplied-headphones'
    ? 'Your supplied headset, ivory shells and woven cushions. Rigid earcups, a fitted padded band and contact-only hair tuck; the shared rig, six motions and older editions stay available.'
    : entry.installed === 'urban-beat-updated-hoodie'
    ? 'A separate edition using your updated T-pose hoodie, with the original body, cargos and sneakers. Charcoal cotton, ecru drawstrings, a shared humanoid rig and six motions; older editions stay intact.'
    : entry.installed === 'urban-beat-assembled'
    ? 'Your separate body, left/front hoodie, cargos and paired sneakers fitted together, colored and weighted to one humanoid skeleton. Starts paused in T-pose; editable surfaces and six shared motions.'
    : entry.installed === 'urban-beat-studio'
    ? 'A separate reference-led finish: cleaner planar facets, baked cotton and canvas weave, suede grain, ivory shells and portable normal/roughness maps. Original body rig and T-pose; not an exact reference reconstruction.'
    : entry.installed
    ? 'Your supplied avatar with a weighted 22-bone humanoid rig and corrected embedded 4K colors. Starts in its original T-pose; choose an Ari motion or edit a joint.'
    : 'Your local model. Switch away and back without losing edits or clips. Download a GLB to keep your work after reloading.';
  $('material-tag').textContent = entry.installed ? 'RIGGED GLB' : 'LOCAL GLB';
  $('ready-badge').textContent = entry.installed ? 'Ready to pose' : 'Local model ready';
  $('origin-tag').textContent = entry.source ? 'JOINT FIT' : entry.installed ? 'LOCAL ASSET' : 'IMPORTED';
  $('box-controls').hidden = true; $('export-recipe').disabled = true;
  $('model-caption').textContent = 'Your model. Your next possibility.';
  document.querySelectorAll('[data-preset]').forEach((button) => { setPressed(button, false); button.classList.remove('active'); });
  renderParts(entry.parts); rigUI.install({ restore, imported: true }); syncStats(); viewer.fit('iso');
  if (entry.stage || entry.source) { viewer.fit('front'); $('view-name').textContent = '/ FRONT VIEW'; }
  viewer.setWireframe($('wireframe').getAttribute('aria-pressed') === 'true');
  history.replaceState(null, '', location.pathname + location.search + (entry.installed ? `#${entry.installed}` : ''));
  renderShelf();
}

async function loadUrbanAvatar(asset = installedModels[0]) {
  const existing = localModels.find((entry) => entry.installed === asset.key);
  if (existing) { loadLocalModel(existing); return; }
  if (!asset.url) throw new Error(`The private ${asset.name} avatar is not installed in this checkout.`);
  const sequence = ++importSequence;
  const button = $(asset.button);
  button.disabled = true; button.setAttribute('aria-busy', 'true');
  try {
    const response = await fetch(asset.url);
    if (!response.ok) throw new Error(`Could not open ${asset.name} (${response.status}).`);
    const root = await importGLB(await response.arrayBuffer());
    if (sequence !== importSequence) { disposeModel(root); return; }
    const parts = [];
    root.traverse((node) => { if (node.isMesh) parts.push(node); });
    const entry = {
      id: ++localModelId, name: asset.name, root, parts, rig: null,
      filename: asset.filename, installed: asset.key, stage: asset.stage, source: asset.source,
    };
    try { loadLocalModel(entry); }
    catch (error) { if (viewer.root !== root) disposeModel(root); throw error; }
    localModels.push(entry); renderShelf();
  } finally {
    button.disabled = false; button.removeAttribute('aria-busy');
  }
}

function bindUI() {
  prepareFits();
  $('shelf-original').addEventListener('click', () => switchShelf(false));
  $('shelf-fit').addEventListener('click', () => switchShelf(true));
  for (const asset of installedModels) $(asset.button).addEventListener('click', () => { loadUrbanAvatar(asset).catch(report); });
  document.querySelectorAll('[data-preset]').forEach((button) => button.addEventListener('click', () => {
    importSequence++;
    loadBox(defaultRecipe(button.dataset.preset));
    history.replaceState(null, '', location.pathname + location.search + '#box');
  }));
  $('openness').addEventListener('input', () => {
    if (!model) return;
    model.setOpen(Number($('openness').value) / 100);
    currentRecipe = model.getRecipe();
    $('openness-value').textContent = `${$('openness').value}%`;
    syncStats();
    viewer.fit();
  });
  for (const key of ['width', 'height', 'depth']) $(key).addEventListener('change', () => {
    try { loadBox({ ...currentRecipe, [key]: Number($(key).value) / 1000 }); }
    catch (error) { syncRecipeControls(); report(error); }
  });
  $('paper-color').addEventListener('change', () => {
    try { loadBox({ ...currentRecipe, color: $('paper-color').value }, false); }
    catch (error) { report(error); }
  });
  $('reset-model').addEventListener('click', () => loadBox(defaultRecipe(currentRecipe.preset)));
  $('fit').addEventListener('click', () => viewer.fit());
  $('rotate').addEventListener('click', () => {
    viewer.controls.autoRotate = !viewer.controls.autoRotate;
    setPressed($('rotate'), viewer.controls.autoRotate);
    viewer.requestRender();
  });
  for (const id of ['grid', 'wireframe']) $(id).addEventListener('click', () => {
    const enabled = $(id).getAttribute('aria-pressed') !== 'true';
    setPressed($(id), enabled);
    if (id === 'grid') viewer.grid.visible = enabled;
    else viewer.setWireframe(enabled);
    viewer.requestRender();
  });
  $('floor').addEventListener('change', () => { viewer.ground.visible = $('floor').checked; viewer.requestRender(); });
  document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
    viewer.controls.autoRotate = false;
    setPressed($('rotate'), false);
    if (button.dataset.view === 'bottom') {
      $('floor').checked = false;
      viewer.ground.visible = false;
      viewer.grid.visible = false;
      setPressed($('grid'), false);
    }
    viewer.fit(button.dataset.view);
    $('view-name').textContent = `/ ${button.title.toUpperCase()}`;
  }));
  document.querySelectorAll('[data-light]').forEach((button) => button.addEventListener('click', () => {
    viewer.setLight(button.dataset.light);
    document.querySelectorAll('[data-light]').forEach((other) => setPressed(other, other === button));
  }));
  $('light-angle').addEventListener('input', () => {
    const angle = Number($('light-angle').value);
    viewer.lights.rotation.y = angle * Math.PI / 180;
    $('light-angle-value').textContent = `${angle}\u00b0`;
    lightingUI.sync();
    viewer.invalidateShadows();
  });
  viewer.lights.rotation.y = 35 * Math.PI / 180;
  $('clear-selection').addEventListener('click', () => viewer.clearSelection());
  $('snapshot').addEventListener('click', async () => {
    try { downloadBlob(await viewer.capture(), `${filename}-view.png`); notify('Viewport saved as a PNG.'); }
    catch (error) { report(error); }
  });
  async function downloadModel(unity = false) {
    if (busyExport) return;
    rigUI.leaveRehearsal();
    busyExport = true;
    $('export-glb').disabled = true;
    $('export-unity').disabled = true;
    const exportName = filename;
    const root = viewer.root;
    const includeAnimations = $('export-mode').value !== 'pose' || !viewer.rig;
    try {
      paintUI.finish();
      geometryUI.finish();
      const buffer = await exportGLB(root, { includeAnimations });
      if (unity) {
        downloadBlob(await packageUnityGLB(buffer, exportName), `${unityFilename(exportName)}-unity.zip`);
        notify('Unity ZIP downloaded. Read README-UNITY.txt, then run its Unity import setup.');
      } else {
        downloadBlob(new Blob([buffer], { type: 'model/gltf-binary' }), `${exportName}.glb`);
        notify('Model downloaded. In Blender: File > Import > glTF 2.0.');
      }
    } catch (error) { report(error); }
    finally { busyExport = false; syncStats(); }
  }
  $('export-glb').addEventListener('click', () => downloadModel());
  $('export-unity').addEventListener('click', () => downloadModel(true));
  $('export-recipe').addEventListener('click', () => {
    if (!model) return;
    downloadBlob(new Blob([JSON.stringify(model.getRecipe(), null, 2)], { type: 'application/json' }), `${filename}.recipe.json`);
    notify('Construction recipe saved. This JSON is not a Blender model; use GLB for Blender.');
  });
  $('model-file').addEventListener('change', async (event) => {
    const files = [...event.target.files];
    event.target.value = '';
    if (!files.length) return;
    let sequence = ++importSequence;
    let opened = 0;
    const failures = [];
    for (const file of files) {
      if (sequence !== importSequence) return;
      try {
        if (!/\.glb$/i.test(file.name)) throw new Error('Choose a self-contained .glb model.');
        if (file.size > MAX_GLB_BYTES) throw new Error(`Please use a GLB no larger than ${MAX_GLB_BYTES / 1024 / 1024} MiB.`);
        const buffer = await file.arrayBuffer();
        if (sequence !== importSequence) return;
        const root = await importGLB(buffer);
        if (sequence !== importSequence) { disposeModel(root); return; }
        const parts = [];
        root.traverse((node) => { if (node.isMesh) parts.push(node); });
        const entry = {
          id: ++localModelId, name: file.name, root, parts, rig: null,
          filename: file.name.replace(/\.glb$/i, '').replace(/[^a-z0-9._-]/gi, '-').slice(0, 100) || 'local-model',
        };
        try { loadLocalModel(entry); }
        catch (error) { if (viewer.root !== root) disposeModel(root); throw error; }
        finally { sequence = importSequence; }
        localModels.push(entry);
        try { entry.thumbnail = viewer.thumbnail(); }
        catch (error) {
          const message = `${file.name}: Preview unavailable: ${error.message || 'An unexpected error occurred.'}`;
          failures.push(message); report(new Error(message));
        }
        renderShelf();
        opened++;
      } catch (error) {
        if (sequence !== importSequence) return;
        const message = `${file.name}: ${error.message || 'An unexpected error occurred.'}`;
        failures.push(message);
        report(new Error(message));
      }
    }
    const message = files.length === 1 && !failures.length
      ? `Opened ${files[0].name}. No file was uploaded.`
      : `Opened ${opened} of ${files.length} models. No files were uploaded.`;
    notify([message, ...failures].join(' '), failures.length > 0);
  });
}

$('theme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('theme-icon').textContent = dark ? '\u2600' : '\u263d';
  $('theme').setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
  viewer?.requestRender();
});
$('help-open').addEventListener('click', () => $('help-dialog').showModal());
$('blender-help').addEventListener('click', (event) => { event.preventDefault(); $('help-dialog').showModal(); });
$('references').addEventListener('change', (event) => {
  for (const file of event.target.files) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      report(new Error(`${file.name}: use a PNG, JPEG or WebP under 10 MB.`));
      continue;
    }
    if (references.length >= 6) { report(new Error('Use up to six reference images per brief.')); break; }
    references.push({ file, url: URL.createObjectURL(file) });
  }
  event.target.value = '';
  renderReferences();
});
function renderReferences() {
  $('reference-list').replaceChildren(...references.map((reference, index) => {
    const chip = document.createElement('div');
    const image = document.createElement('img');
    image.src = reference.url;
    image.alt = reference.file.name;
    const name = document.createElement('span');
    name.textContent = reference.file.name;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '\u00d7';
    remove.setAttribute('aria-label', `Remove ${reference.file.name}`);
    remove.addEventListener('click', () => { URL.revokeObjectURL(reference.url); references.splice(index, 1); renderReferences(); });
    chip.append(image, name, remove);
    return chip;
  }));
}
$('brief-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const prompt = $('prompt').value.trim();
  if (!prompt) { report(new Error('Write an idea before saving a brief.')); return; }
  const brief = {
    schemaVersion: 1, kind: 'model-room-brief', prompt,
    references: references.map(({ file }) => ({ name: file.name, size: file.size, type: file.type })),
    currentModel: model?.getRecipe() ?? { kind: viewer.root.userData.kind ?? ($('origin-tag').textContent === 'IMPORTED' ? 'imported-glb' : 'authored-human'), filename },
    instructions: 'Give this brief and the original reference images to your coding agent in ModelRoom. This file contains image metadata only, not image bytes. The static viewer does not run an AI.',
  };
  downloadBlob(new Blob([JSON.stringify(brief, null, 2)], { type: 'application/json' }), 'model-room-brief.json');
  notify('Brief saved. Give it and your original reference images to your agent.');
});

try {
  viewer = new Viewer($('viewport'), (part) => {
    $('selection').textContent = part ? `Selected: ${part.name || 'Unnamed mesh'}` : 'Click a part to inspect it.';
    document.querySelectorAll('[data-part]').forEach((button) => setPressed(button, button.dataset.part === part?.uuid));
  }, report);
  rigUI = createRigUI(viewer, { report, notify, syncStats });
  paintUI = createPaintUI(viewer, { report, notify });
  lightingUI = createLightingUI(viewer, { report });
  geometryUI = createGeometryUI(viewer, { report, notify, paintUI, onChange: () => {
    syncStats(); renderParts(viewer.parts); paintUI.refresh();
    $('export-recipe').disabled = !model || geometryUI.snapshot().edited;
  } });
  bindUI();
  const legacyKey = location.hash.replace(/-fit$/, '');
  if (legacyKey === '#human') loadHuman('ari', legacyKey !== location.hash);
  else if (['#zanark-clean', '#zanark-bearded'].includes(legacyKey)) loadHuman(legacyKey.slice(8), legacyKey !== location.hash);
  else loadBox(currentRecipe);
  const startupAsset = installedModels.find((asset) => (asset.stage ? location.hash.toLowerCase() : location.hash) === `#${asset.key}`)
    ?? (!location.hash ? installedModels.find((asset) => asset.url && asset.key === 'urban-beat-neck-clearance')
      ?? installedModels.find((asset) => asset.url && asset.key === 'urban-beat-supplied-headphones')
      ?? installedModels.find((asset) => asset.url && asset.key === 'urban-beat-updated-hoodie')
      ?? installedModels.find((asset) => asset.url && asset.key === 'urban-beat-assembled') : null);
  if (startupAsset) loadUrbanAvatar(startupAsset).catch(report);
  $('viewport-loading').remove();
  $('viewport').dataset.ready = 'true';
  window.modelRoom = Object.freeze({
    snapshot: () => ({
      camera: viewer.camera.position.toArray(), target: viewer.controls.target.toArray(),
      recipe: model?.getRecipe() ?? null, triangles: viewer.info.triangles,
      meshes: viewer.info.meshes, selected: viewer.selected?.name ?? null,
      authoredVariant: viewer.root.userData.variant ?? null,
      renderCalls: viewer.renderer.info.render.calls,
      paint: paintUI.snapshot(),
      geometry: geometryUI.snapshot(),
      localModels: localModels.map((entry) => ({ id: entry.id, name: entry.name, active: entry.root === viewer.root })),
      rig: viewer.rig ? {
        bones: viewer.rig.bones.map((bone) => ({ name: bone.name, uuid: bone.uuid, position: bone.position.toArray(), quaternion: bone.quaternion.toArray(), worldPosition: bone.getWorldPosition(bone.position.clone()).toArray() })),
        clips: viewer.rig.clips.map((clip) => ({ name: clip.name, duration: clip.duration })),
        time: viewer.player.time, playing: viewer.player.playing, index: viewer.rehearsal ? -1 : viewer.rig.index,
        rehearsal: viewer.rehearsal?.id ?? null,
        skeletonVisible: viewer.skeletonHelper.visible,
        skinVertices: viewer.parts.filter((part) => part.isSkinnedMesh).flatMap((part) => {
          const count = part.geometry.attributes.position.count;
          const samples = Math.min(count, 12);
          return Array.from({ length: samples }, (_, index) => part.getVertexPosition(Math.floor(index * count / samples), part.position.clone()).toArray()).flat();
        }),
      } : null,
    }),
  });
} catch (error) {
  $('viewport-loading').textContent = 'The 3D workspace could not start. A WebGL2-capable browser is required. Reload after resolving the error below.';
  $('ready-badge').textContent = 'Graphics unavailable';
  report(error);
}
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  rigUI?.leaveRehearsal();
  references.forEach((reference) => URL.revokeObjectURL(reference.url));
  paintUI?.dispose();
  geometryUI?.dispose();
  lightingUI?.dispose();
  rigUI?.dispose();
  for (const entry of localModels) if (entry.root !== viewer?.root) { entry.rig?.dispose(); disposeModel(entry.root); }
  viewer?.dispose();
});
