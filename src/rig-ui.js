import { Box3, MathUtils, Vector3 } from 'three';
import { importGLB, disposeModel, MAX_GLB_BYTES } from './model-io.js';
import { checkMapping, checkRetargetMapping, ROLE_ALIASES } from './rig/humanoid.js';
import { expressionGroups, jointName, TrickRoomRehearsal } from './rig/trickroom.js';
import { TR_SHAPES } from './rig/trickroom-motion.js';

const $ = (id) => document.getElementById(id);
function options(select, choices) {
  select.replaceChildren(...choices.map(([value, name]) => {
    const option = document.createElement('option');
    option.value = value; option.textContent = name; return option;
  }));
}

export function createRigUI(viewer, { report, notify, syncStats }) {
  let clipSignature = '';
  let lastUpdate = 0;
  let source = null;
  let sourceSequence = 0;
  let ariError = '';
  let expressions = [];
  let restoreStands = false;
  const bone = () => viewer.rig?.bones.find((node) => node.uuid === $('bone-select').value);
  function installExpressions() {
    const groups = expressionGroups(viewer.root);
    expressions = [];
    $('expression-panel').hidden = !groups.size;
    $('expression-panel').open = false;
    $('expression-sliders').replaceChildren();
    for (const [name, targets] of groups) {
      const label = document.createElement('label');
      label.className = 'range-label';
      label.textContent = name.replace(/^TR_/, '').replaceAll('_', ' ');
      const output = document.createElement('output');
      label.append(output);
      const input = document.createElement('input');
      input.type = 'range'; input.min = '0'; input.max = '1'; input.step = '0.01';
      input.id = `expression-${name}`; input.dataset.expression = name;
      input.setAttribute('aria-label', `Expression ${name}`); label.htmlFor = input.id;
      input.addEventListener('input', () => attempt(() => {
        const value = Number(input.value);
        if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error('Expression weights must be between zero and one.');
        viewer.rehearsal?.pause();
        for (const { mesh, index } of targets) mesh.morphTargetInfluences[index] = value;
        viewer.invalidatePose();
      }));
      expressions.push({ input, output, targets });
      $('expression-sliders').append(label, input);
    }
  }
  function update(force = false) {
    const rig = viewer.rig;
    if (!force && performance.now() - lastUpdate < 80) return;
    lastUpdate = performance.now();
    for (const { input, output, targets } of expressions) {
      const { mesh, index } = targets[0], value = mesh.morphTargetInfluences[index];
      input.value = String(value); output.value = value.toFixed(2);
    }
    if (!rig) return;
    const signature = rig.clips.map((clip) => clip.uuid).join();
    if (signature !== clipSignature || !signature) {
      options($('animation-clip'), [['', 'Choose an animation'], ...rig.clips.map((clip, index) => [String(index), `${clip.name || 'Unnamed'} (${clip.duration.toFixed(2)} s)`])]);
      clipSignature = signature;
    }
    $('animation-clip').value = rig.index < 0 ? '' : String(rig.index);
    const player = viewer.player;
    $('animation-play').textContent = player.playing ? 'Pause' : 'Play';
    $('animation-play').setAttribute('aria-label', player.playing ? 'Pause animation' : 'Play animation');
    $('animation-play').disabled = !viewer.rehearsal && !rig.clips.length;
    for (const id of ['animation-time', 'animation-step', 'animation-rewind']) $(id).disabled = !viewer.rehearsal && !rig.action;
    $('animation-time').max = String(player.duration || 1);
    $('animation-time').value = String(player.time);
    $('animation-time-label').textContent = `${player.time.toFixed(2)} / ${player.duration.toFixed(2)} s`;
    $('rig-summary').textContent = viewer.rehearsal ? 'Synthetic preview' : `${rig.bones.length} bones / ${rig.clips.length} clips`;
    if (viewer.rehearsal) {
      $('trickroom-signal').textContent = player.label;
      if (player.cloth) $('trickroom-cloth-state').textContent = !player.legsTracked
        ? 'Waiting for legs' : player.playing ? 'Legs tracked' : 'Play or step to see motion';
      if (player.hoodieCloth) $('trickroom-hoodie-state').textContent = !player.torsoTracked
        ? 'Waiting for torso' : player.playing ? 'Torso tracked' : 'Play or step to see motion';
    }
    const selected = bone();
    if (selected) {
      const angles = rig.rotationOffset(selected);
      for (const axis of ['x', 'y', 'z']) {
        const value = Math.round(MathUtils.radToDeg(angles[axis]));
        $(`bone-${axis}`).value = String(value); $(`bone-${axis}-value`).textContent = `${value}\u00b0`;
      }
    }
  }
  function mappingState() {
    const rig = viewer.rig;
    $('ari-motions').disabled = true;
    $('ari-motion-status').dataset.error = String(Boolean(ariError));
    if (!rig?.bones.length) {
      $('ari-motion-status').textContent = 'This model has no skeleton. Ari and TrickRoom body motions need a weighted humanoid rig; rig the model in Blender and export a GLB first. This page does not auto-rig meshes.';
      $('transfer-motion').disabled = true; return;
    }
    let ready = false;
    try { checkMapping(viewer.root, viewer.rig.map); ready = true; $('mapping-status').textContent = 'Humanoid map ready. Review the joints before transferring motion.'; }
    catch (error) { $('mapping-status').textContent = error.message; }
    $('pose-preset').disabled = !ready;
    $('generate-motion').disabled = !ready;
    let transferable = false;
    try {
      checkRetargetMapping(viewer.root, rig.map);
      transferable = true;
      const available = rig.clips.filter((clip) => /^Ari \/ (Idle|Walk|Run|Wave|Jump|Dance)$/.test(clip.name)).length;
      $('ari-motion-status').textContent = ariError || (available === 6
        ? 'Ari motions are ready: choose Ari / Idle, Walk, Run, Wave, Jump or Dance in the animation player. Play starts only when you choose it.'
        : 'Humanoid mapped. Use Ari animations to adapt all six motions to this rig. Review joint placement and foot contact.');
      if (!ready) $('mapping-status').textContent += ' Ari animations and motion transfer support independent joints; the pose presets require chained limbs.';
    } catch (error) {
      $('ari-motion-status').textContent = `${error.message} Open Humanoid mapping & motion transfer below, then choose Use Ari animations. Embedded clips still play without mapping.`;
    }
    $('ari-motions').disabled = !transferable;
    $('transfer-motion').disabled = !transferable || !source;
    return transferable;
  }
  function install({ restore = false, imported = false, pose = null } = {}) {
    const rig = viewer.rig;
    installExpressions();
    ariError = '';
    $('ari-motion-panel').hidden = !imported;
    for (const id of ['animation-panel', 'rig-controls', 'export-mode-label']) $(id).hidden = !rig;
    if (!rig) { clipSignature = ''; mappingState(); update(true); return; }
    const originalClipCount = rig.clips.length;
    $('trickroom-mode').disabled = !rig.bones.length && !expressions.length;
    clipSignature = '';
    document.querySelector('.humanoid-mapping').open = false;
    $('show-skeleton').checked = false; $('animation-loop').checked = rig.loop; $('animation-speed').value = String(rig.speed);
    $('pose-preset').value = ''; $('pose-name').value = ''; $('export-mode').value = 'animated';
    $('rig-controls').hidden = !rig.bones.length;
    options($('bone-select'), rig.bones.map((node) => [node.uuid, node.name || 'Unnamed bone']));
    viewer.selectBone(bone());
    $('bone-mapping').replaceChildren(...Object.keys(ROLE_ALIASES).map((role) => {
      const label = document.createElement('label');
      label.textContent = role.replace(/([A-Z])/g, ' $1');
      const select = document.createElement('select');
      select.dataset.role = role; select.setAttribute('aria-label', `Map ${role}`);
      options(select, [['', 'Not mapped'], ...rig.bones.map((node) => [node.uuid, node.name || 'Unnamed bone'])]);
      select.value = rig.map[role]?.uuid ?? '';
      select.addEventListener('change', () => {
        ariError = '';
        const selected = rig.bones.find((node) => node.uuid === select.value);
        if (selected) rig.map[role] = selected; else delete rig.map[role];
        mappingState();
      });
      label.append(select); return label;
    }));
    let wasPlaying = false;
    rig.onChange = () => {
      if (rig.playing && !wasPlaying) viewer.lastTime = 0;
      wasPlaying = rig.playing;
      update(); viewer.invalidatePose();
    };
    if (!restore && imported && mappingState() && !['Idle', 'Walk', 'Run', 'Wave', 'Jump', 'Dance'].every((name) => rig.clips.some((clip) => clip.name === `Ari / ${name}`))) {
      try { rig.addAriClips(); }
      catch (error) { ariError = `Ari motions could not be prepared: ${error.message}`; }
    }
    if (!restore && pose) { rig.setPose(pose); $('pose-preset').value = pose; }
    else if (!restore && originalClipCount) rig.selectClip(0);
    mappingState(); update(true);
  }
  const attempt = (fn) => { try { fn(); update(true); viewer.requestRender(); } catch (error) { report(error); } };
  function modeUI(active) {
    $('clip-mode').setAttribute('aria-pressed', String(!active));
    $('trickroom-mode').setAttribute('aria-pressed', String(active));
    for (const id of ['clip-label', 'animation-clip', 'clip-note']) $(id).hidden = active;
    $('trickroom-panel').hidden = $('trickroom-checks').hidden = !active;
    $('trickroom-checks').open = false;
    $('save-pose').disabled = active;
    $('animation-loop').checked = viewer.player.loop;
    $('animation-speed').value = String(viewer.player.speed);
    update(true);
    viewer.invalidatePose();
  }
  function leaveRehearsal() {
    const preview = viewer.rehearsal;
    if (!preview) return;
    preview.dispose();
    viewer.rehearsal = null;
    if (restoreStands) viewer.studio.setVisible(true);
    restoreStands = false;
    viewer.skeletonHelper.visible = $('show-skeleton').checked;
    viewer.selectBone(bone() ?? null);
    modeUI(false);
  }
  function list(id, labels) {
    $(id).replaceChildren(...labels.map(([text, warning]) => {
      const row = document.createElement('li');
      row.textContent = text;
      if (warning) row.className = 'unmatched';
      return row;
    }));
  }
  function selectMotion() {
    const preview = viewer.rehearsal;
    preview.select($('trickroom-motion').value);
    const single = preview.id === 'joint';
    $('trickroom-joints').hidden = !single && !(preview.id === 'joints' && preview.raw);
    $('trickroom-joint').hidden = !single;
    viewer.selectBone(single ? preview.joint : null);
    if (single) $('trickroom-joint').value = preview.joint.uuid;
    update(true);
  }
  function enterRehearsal() {
    if (viewer.rehearsal) return;
    const preview = new TrickRoomRehearsal(viewer.rig);
    viewer.rehearsal = preview;
    restoreStands = viewer.studio.visible;
    viewer.studio.setVisible(false);
    viewer.clearSelection();
    const { rows, rest, groups, shapes, problems } = preview.profile;
    $('trickroom-raw').checked = preview.raw;
    $('trickroom-raw').disabled = !preview.profile.body;
    $('trickroom-summary').textContent = `${Object.keys(rest).length} joints · ${shapes.length}/12 expressions · ${problems.length ? 'Check mapping' : 'Canonical layout'}`;
    $('trickroom-summary').classList.toggle('unmatched', Boolean(problems.length));
    $('trickroom-warnings').textContent = problems.join(' · ');
    list('trickroom-bones', rows.map(({ name, parent, bone, issue }) => [
      `${name} ← ${parent || 'identity'}${issue ? ` · ${issue}` : ''}${bone && jointName(bone) !== name ? ` (${jointName(bone)})` : ''}`,
      issue && issue !== 'Optional',
    ]));
    list('trickroom-shapes', TR_SHAPES.map((name) => [
      `${name} · ${shapes.includes(name) ? `${groups.get(name).length} bound` : 'Missing or empty'}`, !shapes.includes(name),
    ]));
    options($('trickroom-motion'), preview.motions.map(([id, [title]]) => [id, title]));
    options($('trickroom-joint'), viewer.rig.bones.map((joint) => [joint.uuid, jointName(joint)]));
    $('trickroom-range').value = String(preview.degrees);
    $('trickroom-degrees').value = `${preview.degrees}°`;
    $('trickroom-axis').value = preview.axis.toUpperCase();
    $('trickroom-face').disabled = !rest.head;
    $('trickroom-skeleton').disabled = !viewer.rig.bones.length;
    $('trickroom-skeleton').setAttribute('aria-pressed', String($('show-skeleton').checked));
    $('trickroom-cloth').hidden = !preview.joggers;
    $('trickroom-hoodie').hidden = !preview.hoodie;
    $('trickroom-cloth-note').textContent = [
      preview.joggers ? 'Godot J: step test. Godot C: jogger cloth.' : '',
      preview.hoodie?.dropped ? 'The dropped hood can lift away from its fitted back position, not swing forward through it.' : '',
      preview.joggers || preview.hoodie
        ? 'Play or step to see the springs. Scrubbing resets them. Cloth settings here are preview-only and are not exported.'
        : 'Cloth physics needs supported separately weighted joggers or a hoodie.',
    ].filter(Boolean).join(' ');
    showCloth(preview);
    let wasPlaying = false;
    preview.onChange = () => {
      if (preview.playing && !wasPlaying) viewer.lastTime = 0;
      wasPlaying = preview.playing;
      viewer.skeletonHelper.visible = preview.region === 'all' && $('show-skeleton').checked;
      if (preview.region !== 'all') {
        if (viewer.selected) viewer.clearSelection();
        if (viewer.bone) viewer.selectBone(null);
      }
      update(!preview.playing);
      viewer.invalidatePose();
    };
    modeUI(true);
    selectMotion();
  }
  $('trickroom-mode').addEventListener('click', () => attempt(enterRehearsal));
  $('clip-mode').addEventListener('click', leaveRehearsal);
  $('trickroom-raw').addEventListener('change', () => attempt(() => {
    viewer.rehearsal.setRaw($('trickroom-raw').checked);
    if (viewer.rehearsal.id === 'joints') $('trickroom-joints').hidden = !viewer.rehearsal.raw;
  }));
  $('trickroom-motion').addEventListener('change', () => attempt(selectMotion));
  function sweepSettings() {
    const preview = viewer.rehearsal;
    preview.joint = viewer.rig.bones.find((joint) => joint.uuid === $('trickroom-joint').value);
    preview.axis = $('trickroom-axis').value.toLowerCase();
    preview.degrees = Number($('trickroom-range').value);
    $('trickroom-degrees').value = `${preview.degrees}°`;
    if (preview.id === 'joint') viewer.selectBone(preview.joint);
    preview.seek(preview.time);
  }
  for (const id of ['trickroom-joint', 'trickroom-axis']) $(id).addEventListener('change', () => attempt(sweepSettings));
  $('trickroom-range').addEventListener('input', () => attempt(sweepSettings));
  $('trickroom-body').addEventListener('click', () => viewer.fit('front'));
  function showCloth(preview) {
    $('trickroom-cloth').setAttribute('aria-pressed', String(preview.cloth));
    $('trickroom-cloth').textContent = preview.cloth ? 'Jogger cloth on' : 'Jogger cloth off';
    $('trickroom-garment').hidden = !preview.cloth;
    $('trickroom-strength').value = String(preview.strength);
    $('trickroom-strength-value').value = preview.strength.toFixed(2);
    $('trickroom-hoodie').setAttribute('aria-pressed', String(preview.hoodieCloth));
    $('trickroom-hoodie').textContent = preview.hoodieCloth ? 'Hoodie cloth on' : 'Hoodie cloth off';
    $('trickroom-hoodie-garment').hidden = !preview.hoodieCloth;
    $('trickroom-hoodie-strength').value = String(preview.hoodieStrength);
    $('trickroom-hoodie-strength-value').value = preview.hoodieStrength.toFixed(2);
  }
  $('trickroom-cloth').addEventListener('click', () => attempt(() => {
    const preview = viewer.rehearsal;
    preview.setCloth(!preview.cloth);
    showCloth(preview);
  }));
  $('trickroom-strength').addEventListener('input', () => attempt(() => {
    const preview = viewer.rehearsal;
    preview.setCloth(true, Number($('trickroom-strength').value));
    showCloth(preview);
  }));
  $('trickroom-hoodie').addEventListener('click', () => attempt(() => {
    const preview = viewer.rehearsal;
    preview.setHoodieCloth(!preview.hoodieCloth);
    showCloth(preview);
  }));
  $('trickroom-hoodie-strength').addEventListener('input', () => attempt(() => {
    const preview = viewer.rehearsal;
    preview.setHoodieCloth(true, Number($('trickroom-hoodie-strength').value));
    showCloth(preview);
  }));
  $('trickroom-face').addEventListener('click', () => {
    const { rest: { head, hips }, surfaces } = viewer.rehearsal.profile;
    const height = hips ? head.point.distanceTo(hips.point) : viewer.info.size.y / 3;
    const bounds = new Box3();
    for (const { mesh, used } of surfaces) {
      if (used.size === 1 && used.has('head')) bounds.expandByObject(mesh, true);
    }
    const size = bounds.getSize(new Vector3());
    // Torso length alone crops oversized heads. Fit the actual posed ears,
    // hair and headphones when they exceed the ordinary portrait framing.
    if (size.y > height || size.x > height * 1.25) {
      bounds.getCenter(viewer.controls.target);
      viewer.camera.position.copy(viewer.controls.target);
      const span = Math.max(size.y, size.x / viewer.camera.aspect);
      viewer.camera.position.z = bounds.max.z + .55 * span / Math.tan(MathUtils.degToRad(viewer.camera.fov) / 2);
    } else {
      viewer.controls.target.copy(head.point);
      viewer.controls.target.y += height * .26;
      viewer.camera.position.copy(viewer.controls.target);
      viewer.camera.position.z += height * 2.13 / Math.min(1, viewer.camera.aspect);
    }
    viewer.controls.update();
    viewer.requestRender();
  });
  $('trickroom-skeleton').addEventListener('click', () => $('show-skeleton').click());
  // End temporary masks and transforms before any operation can retain them.
  const edits = '#paint-panel, #geometry-panel, #ari-motion-panel, .humanoid-mapping, #bind-pose, #pose-preset';
  for (const kind of ['click', 'input', 'change']) document.addEventListener(kind, (event) => {
    if (!viewer.rehearsal) return;
    if (event.target.closest?.('#light-stands, #light-visibility, #light-frame, #light-reset')) restoreStands = false;
    if (event.target.closest?.(edits)) leaveRehearsal();
  }, true);
  $('reset-expressions').addEventListener('click', () => attempt(() => {
    viewer.rehearsal?.pause();
    for (const { targets } of expressions) {
      for (const { mesh, index } of targets) mesh.morphTargetInfluences[index] = 0;
    }
    viewer.invalidatePose();
  }));
  $('animation-clip').addEventListener('change', () => attempt(() => {
    if ($('animation-clip').value !== '') viewer.rig.selectClip(Number($('animation-clip').value), viewer.rig.playing);
    else viewer.rig.bindPose();
    viewer.fit();
  }));
  $('animation-play').addEventListener('click', () => attempt(() => viewer.player.playing ? viewer.player.pause() : viewer.player.play()));
  $('animation-rewind').addEventListener('click', () => attempt(() => viewer.player.seek(0)));
  $('animation-step').addEventListener('click', () => attempt(() => {
    if (viewer.rehearsal) viewer.rehearsal.step();
    else viewer.rig.seek(viewer.rig.time + 1 / 30);
  }));
  $('animation-time').addEventListener('input', () => attempt(() => viewer.player.seek(Number($('animation-time').value))));
  $('animation-speed').addEventListener('change', () => { if (viewer.player) viewer.player.speed = Number($('animation-speed').value); });
  $('animation-loop').addEventListener('change', () => viewer.player?.setLoop($('animation-loop').checked));
  $('show-skeleton').addEventListener('change', () => {
    const show = $('show-skeleton').checked;
    viewer.skeletonHelper.visible = show && (!viewer.rehearsal || viewer.rehearsal.region === 'all');
    $('trickroom-skeleton').setAttribute('aria-pressed', String(show));
    viewer.requestRender();
  });
  $('bone-select').addEventListener('change', () => { viewer.selectBone(bone()); update(true); });
  for (const axis of ['x', 'y', 'z']) $(`bone-${axis}`).addEventListener('input', () => attempt(() => {
    viewer.rehearsal?.pause();
    viewer.rig.editBone(bone(), axis, Number($(`bone-${axis}`).value), Boolean(viewer.rehearsal));
    if (!viewer.rehearsal) syncStats();
  }));
  $('bind-pose').addEventListener('click', () => attempt(() => { viewer.rig.bindPose(); $('pose-preset').value = ''; syncStats(); viewer.fit(); }));
  $('pose-preset').addEventListener('change', () => attempt(() => {
    if (!$('pose-preset').value) return;
    viewer.rig.setPose($('pose-preset').value); syncStats(); viewer.fit();
  }));
  $('save-pose').addEventListener('click', () => attempt(() => {
    const index = viewer.rig.savePose($('pose-name').value);
    viewer.rig.selectClip(index); notify('Pose stored as a clip. Download the animated GLB to keep it.');
  }));
  $('generate-motion').addEventListener('click', () => attempt(() => {
    viewer.rig.addHumanoidClips(); viewer.rig.selectClip(viewer.rig.clips.findIndex((clip) => clip.name === 'Room / Walk'));
    viewer.fit(); notify('Six mapped starter clips added. Review deformation and foot placement.');
  }));
  $('ari-motions').addEventListener('click', () => attempt(() => {
    viewer.rig.addAriClips(); ariError = '';
    viewer.rig.selectClip(viewer.rig.clips.findIndex((clip) => clip.name === 'Ari / Walk'));
    mappingState(); viewer.fit(); notify('Ari motions adapted to this rig. Original clips remain; review the result before export.');
  }));
  $('motion-file').addEventListener('change', async (event) => {
    const file = event.target.files[0]; event.target.value = ''; if (!file) return;
    const sequence = ++sourceSequence;
    try {
      if (!/\.glb$/i.test(file.name) || file.size > MAX_GLB_BYTES) throw new Error(`Choose a self-contained animation GLB no larger than ${MAX_GLB_BYTES / 1024 / 1024} MiB.`);
      const next = await importGLB(await file.arrayBuffer(), { motionOnly: true });
      if (sequence !== sourceSequence) { disposeModel(next); return; }
      if (source) disposeModel(source);
      source = next;
      options($('motion-source-clip'), source.animations.map((clip, index) => [String(index), clip.name || 'Unnamed animation']));
      $('motion-source-clip').disabled = false; mappingState();
      notify(`Motion source loaded: ${file.name}. Choose a clip, then transfer.`);
    } catch (error) { report(error); }
  });
  $('transfer-motion').addEventListener('click', () => attempt(() => {
    const index = viewer.rig.addMotion(source, source.animations[Number($('motion-source-clip').value)]);
    viewer.rig.selectClip(index); viewer.fit(); notify('Motion transferred. Review it before export; this is not universal retargeting or foot IK.');
  }));
  return { install, enterRehearsal, leaveRehearsal, dispose: () => { sourceSequence++; if (source) disposeModel(source); } };
}
