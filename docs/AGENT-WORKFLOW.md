# The human + agent modeling loop

## 1. Turn the prompt into an observable contract

The human describes a subject and supplies references to their coding agent.
The optional site's brief export carries prompt text and reference filenames;
the original reference images must accompany it separately.

Record silhouette, intended style, dimensions, origin, up/front axes, material
roles, movable parts and export expectations. Distinguish user-supplied references
from reusable licensed source, and visual targets from measured dimensions.
Do not invent precision from a photo or claim approval from passing tests.

This is agent collaboration through project files, **not** a browser chat API,
background daemon or unrestricted execution bridge. No credentials in the page.

## 2. Author the object, not the room

Implement a self-contained factory under `src/models`. Use the same stack:
Three.js0.186.1, Canvas2D and ES modules. Start with the broad silhouette, then
cross-sections and thickness, then articulation, surface detail and labels.
Use primitive meshes for simple volumes, extruded outlines for manufactured
profiles, lathe geometry for rotational objects, custom indexed buffers for
parametric surfaces. Choose based on visible/picking requirements, not polygon
count. Small color-only text can be a decal; true recesses need topology.

The existing box factory returns:

```js
{ root, parts, setOpen, getRecipe }
```

`root` is only the portable object. `parts` are inspectable meshes/groups.
The box-specific `setOpen` is not a universal model API. New subjects should
expose their own documented parameter controls rather than pretend to be boxes.
Use the application `installModel(root, parts)` wrapper to preserve any outgoing
local shelf asset, then `renderParts`
plus inspector bindings in `src/main.js` to expose its actual properties.
Add an honest shelf entry and metadata, not a generic prompt-keyword switch.

The visible shelf has the everyday box and optional installed models. Original
weighted human Ari and the two reference-led Zanark factories remain available
through legacy direct links, not shelf cards. The latter remain in visual refinement;
their existence and functioning rigs do not establish an exact reference match.
Local GLBs add session-only shelf entries without source changes; new procedural
factories still require agent source changes and reload/HMR verification.
It is not a plugin loader or multi-agent job queue.

Browser regression downloads stay in the runner's output directory. Installing
a qualified animated delivery is an explicit authoring handoff, not a side effect
of re-running regression tests over existing assets.

## 3. Preserve a clear hierarchy

One unit is one meter; Y up, front +Z. The box rests on Y=0, centered in X/Z.
Each movable flap owns a pivot positioned at its physical crease. Child
geometry is offset away from that pivot. Articulation changes parent rotation,
not the vertices of unrelated parts. Positive scale preserves handedness.

Document default and extreme poses. Test finite vertices/normals, nonzero
bounds, part inventory, floor relation and complete articulated envelopes.
Bevels and decorative protrusions count in bounds; use measured geometry.

## 4. Design for interchange before tuning a beauty render

Unity exports use the same portable GLB inside a local ZIP targeting Unity6/URP;
see [Unity handoff](UNITY.md). Do not rename GLB to FBX, fabricate Unity metadata
or claim Humanoid/Animator compatibility merely because bones exist. Preserve
same-name face targets across carriers. Packaged Editor dependency setup is
explicit and must not overwrite project settings. Actual target execution is
separate from browser ZIP/GLB validation; record license/tooling blockers honestly.

Prefer `MeshStandardMaterial`, ordinary UVs, standard colors/roughness and
image-backed textures. Mark color images sRGB; non-color roughness/normal data
must remain non-color. A custom shader that looks good in WebGL does not
magically travel to Blender. Bake portable outputs or disclose the limitation.

Share materials/geometries intentionally. Discarded roots release unique
resources, but retained shelf entries must only detach/pause on switching.
Do not dispose an asset still owned by the shelf or share disposable clone
geometry across independent asset owners. Removal/unload releases it.
Keep studio lighting and meshes outside the export root. Export a cloned
hierarchy so asynchronous serialization does not reparent the live object.

## 5. Inspect in layers

Check front/back/left/right/top/bottom/three-quarter, including movement extremes.
Use neutral lighting first, then golden/cool presets and moving lights. Diagnose
normals, face orientation and spatial relationships before increasing exposure.
Switch wireframe to distinguish silhouette geometry from texture detail.

Full camera orbit is not a physics simulation. Fitting the entire object is not
proof that all parts are visible. Select meaningful surfaces and check actual
nearest-hit picking. Avoid colliding invisible interaction proxies.

## 6. Verify and hand off

Run syntax/docs checks, model tests, production build and focused browser cases.
Exercise actual controls and download the real GLB; parse and reimport it,
compare bounds/mesh counts/materials/images, and run a standards validator.
If Blender is installed, use its real importer and inspect object/material/
image results; otherwise disclose the missing environmental qualification.

Record actual failures, corrective changes and review scope in the workstream/
ledger. Keep the README visual and short; put deep explanations in linked docs.
Update only this base's private context and refresh Context Mesh. Do not
automatically commit, push or publicly deploy.

For skinned assets, follow [the rigging contract](RIGGING.md): real normalized
weights and bind transforms, skeleton-aware cloning, clip target rebinding,
explicit mapping compatibility and actual changing vertices. Do not equate
moving bone helpers with skin deformation. Standard joint animation transfers
to Blender; editor IK/driver systems do not transfer as full controls.
For imported rigs, account for mesh-world/bind-space transforms before interpreting
inverse binds as joint positions. Qualify actual upright deformation and
exported/reimported skin playback, not merely finite rotating joints.

For [joint-fit copies](USER-GUIDE.md#joint-fit), distinguish three inputs:
the installed neutral file, the adjusted Model Room rehearsal and the
original Studio signal. Use raw targets for exact sender comparisons.
Test **both** waving hands: TrickRoom raises the character's left, Ari
the right. Hold the camera still and hide only the mitten to check which
pixels it actually contributes. A moving hand hidden by hair can pass a
joint check. Use [fresh output folders](BLENDER.md#joint-fit-masters)
and leave the earlier files, thumbnails and shelf keys alone.

## Reusable brief

```text
Subject:
Style and silhouette:
Physical dimensions / what is estimated:
References and allowed use:
Separate parts and moving pivots:
Materials and visible detail:
Important viewing angles:
Export target: self-contained glTF2 GLB for Blender
Acceptance: geometry, visual inspection, interaction and export checks
```
