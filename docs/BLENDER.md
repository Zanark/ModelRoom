# Model Room to Blender

1. In Model Room, finish the shape, color and flap pose.
2. Click **Download model**. Save the `.glb` file.
3. In Blender, choose **File > Import > glTF 2.0 (.glb/.gltf)**.
4. Choose the downloaded file. Select the imported hierarchy and use Frame
   Selected (numpad decimal) if necessary.
5. Switch to **Material Preview** for paper color and the label. Save your own
   `.blend` after editing.

Blender's glTF importer is normally enabled by default. See the
[official Blender 4.5 manual](https://docs.blender.org/manual/en/4.5/addons/import_export/scene_gltf2.html)
if the import entry is absent.

## What survives

Real triangulated meshes, named object hierarchy, panel thickness, current flap
transforms, metallic/roughness PBR material parameters, UVs and embedded paper/
label images. Coordinates use glTF's meter convention with Y up; Blender's
importer converts axes. A default body is 0.32 x 0.24 x 0.26 meters before
including open flaps. Check scale before using it as a manufacturing reference.

## What is deliberately absent

Viewer camera, grid, selection outline, floor, lights, environment and UI.
The room's lighting and Blender's color management are different; do not expect
pixel-identical rendering. GLB transports assets, not a rendered lighting result.

JavaScript construction functions do **not** become Blender Geometry Nodes,
modifiers, parametric CAD history or constraints. The meshes are editable, but
regenerating them from the recipe happens in Model Room's source.
The box's hinges are real parent transforms, not animated/rigged Blender controls.
Rigged imports retain their supported animation clips and skin weights.
This isn't a watertight manufacturing mesh or CAD/3D-print certification.

## Joint fit masters

The first 17 neutral fitted GLBs and packed `.blend` counterparts are in
[joint-fit](../models/joint-fit). Start with
`TrickRoomModelZanark-Fit.blend` or `Zanark-Ink-Cuffs.blend`. These are
editable imports of the final fitted surfaces, not the original builders'
hidden guides, procedural histories or animations. Do not replace a
stage file with a fresh Blender export without requalifying its rig.
The eighteenth fit, [Ink Final](../models/zanark-ink-final), starts from
the exact fitted Ink Cuffs GLB. To make a fresh black-haired copy, restore
that GLB and run `python -B scripts\author-ink-final.py --output .local\ink-new`.
Pass `.local\ink-new` as the folder to the master step below.

[After Hours](../models/zanark-ink-after-hours) is a separate cut of
Ink Final. With the exact Ink Final GLB restored, run
`python -B scripts\author-ink-after-hours.py --output .local\layered-new`
and give that folder to `save-joint-fit-masters.py`. The loose tee,
crew binding, inner collar, short sleeves, long sleeves and open wrist
bands are distinct weighted parts. The editable master includes the
packed illustration, not the reference photograph.

For [Parkside](../models/zanark-ink-parkside), use the same Ink Final
source with `python -B scripts\author-ink-after-hours.py --parkside --output .local\parkside-new`.
The shirt has an actual opening and separate collar, pocket and button
meshes. Hide the white tee in Blender to inspect the inside of the shirt.
The earlier command without `--parkside` still builds After Hours.

[The four Ink hood masters](../models/README.md#model-library) keep the
hood, lining and rim as named skinned parts. The two dropped apertures
are separate shapes: the round one restores the earlier 1.5x hood,
while the gathered version stays selectable. The headset-free masters
add left and right ear parts with head weights, including their warm
contours and inner folds. The clothed body, binds and facial shape data
are preserved. The published masters pack the art and do not contain
the reference screenshot or former study files.

[Detailed Ink Outline](../models/zanark-ink-outline) starts from the exact
`TrickRoomModelZanark-Fit.glb`. The original hoodie is still PBR. Its
reversed outline shell, marked seams and the projected strokes on the
black hair are editable skinned geometry with embedded pigment, not a
viewport effect. The cargo outline shares the original cargo primitive
so the optional step-test cloth motion also moves its edge. Name the
different carriers when editing instead of replacing all charcoal materials.
In glTF coordinates the bind model spans about 1.480 x 1.979 x 0.611 m
(X/Y/Z), with the root between the shoes on the floor. The added meshes
use the detailed fit's 22-joint hierarchy, not another armature.
To regenerate these two files in fresh local directories:

```powershell
python -B scripts\author-detailed-ink.py --output .local\outline-new
& .local\zanark-bpy\Scripts\python.exe -B scripts\save-joint-fit-masters.py --folder .local\outline-new --output .local\outline-master-new
```

The authoring command uses NumPy, SciPy, Pillow and standalone Blender
4.5.14 for the hoodie shell. It checks the source hash and the stage's
six-million-accessor-element limit before writing the GLB. The ordinary
animated download is a separate file with a separate 64 MiB limit on
reimport; check both outputs if you change the carriers.

To rebuild the first 17 in **new** local folders, use the installed neutral files,
the unchanged Ink master, the prepared standalone Blender 4.5.14 `bpy`
environment and Python with NumPy, SciPy and Pillow. The cuff cutting
step checks the private author's exact input, not the path-normalized
public master. Opening the published models does not require a rebuild.

```powershell
$bpy = '.local\zanark-bpy\Scripts\python.exe'
& $bpy -B scripts\author-zanark-ink-cuffs.py --output .local\ink-cuff-review\new-cut
python -B scripts\author-joint-fits.py --cuffs .local\ink-cuff-review\new-cut --output .local\new-fits
& $bpy -B scripts\save-joint-fit-masters.py --folder .local\new-fits --output .local\new-masters
```

The first file is an intermediate sleeve cut, not the final colored
edition. The second step fits the bind and clothing, shapes the hands and
changes only the chibi blink targets and Ink headset for those face and
color requests. `--only TrickRoomModelZanark-Fit` selects a single output
stem on that step. The last step saves and reopens each packed master and
checks its pivots, images, triangles and shape bindings. None of these
commands promotes a candidate to the shelf. See [verification](VERIFICATION.md#joint-fit)
and [the stage handoff](USER-GUIDE.md#joint-fit).

## Zanark Signature

[Signature](USER-GUIDE.md#zanark-signature) starts from an empty Blender
scene. The editable master contains the armature and 28 named skinned
meshes, not the room, a camera or a hidden source character. In Material
Preview, select the face, eyes or brows to edit their shape keys. A blink
or gaze control has a key on **both** the face and the eye mesh. Hands
have modeled fingers but one joint per hand. No finger tracking or cloth
solver is embedded.

The authoring path uses the standalone Blender 4.5.14 `bpy` module with
NumPy. From the repository root, give it a **new** output directory:

```powershell
.\.local\zanark-bpy\Scripts\python.exe -B .\scripts\author-zanark-signature.py --output .local\signature-review\rebuild-01
```

It refuses an existing folder or one outside `.local`. A factory reset
removes startup objects before construction. The drawing coordinates are
millimeters, Y up and +Z forward; `world` maps `(x, y, z)` to Blender
meters `(x, -z, y) / 1000`. Origin is the floor between the shoes.
In the exported GLB the elbow centers are at X = +/-0.413 m and the knees
at X = +/-0.169 m. The headset and hair follow Head. The ribbed hem
follows Hips; the pants blend through the thighs and shins. The shoe
fronts blend into Toes. The surface colors use a seeded 2048-square
packed atlas with linear filtering, not a postprocessing filter.

The builder creates the master, the neutral GLB and `authoring.json`
with source and output digests. It does not install the result. Compare
the new GLB through **Open local .glb files** before assigning any new
shelf entry or preview. Keep earlier editions and their links intact.
[How to check the fit](VERIFICATION.md#zanark-signature).

## Rigged supplied avatar

The optional Urban Beat shelf asset is a colored/reshaded supplied mesh, not
procedurally authored replacement geometry. Its editable `.blend`
packs the corrected 4096x4096 color image. The GLB embeds that image with ten named PBR
materials and UVs; the browser download preserves all 4K pixels. Export caps
larger textures at 4096 pixels per side.

Original triangle positions, approximately 1.900 m height, centered origin and
T-pose remain. UV/normal seams can increase exported vertices, and material
primitives can reimport as ten mesh objects rather than one: neither indicates
remeshing. The current derivative adds a 22-bone armature and up to four
normalized influences per vertex. Hair/headphones follow Head; clothing and
limbs deform with the skeleton. Hands have one body joint each, not independent
finger controls. The installed GLB contains the rig in bind T-pose. The viewer
adds six Ari clips; its **Rig + all animation clips** download includes them.
The separate animated native edition contains the six imported actions; select
an action on its armature in the Action Editor. Both native editions open in
bind T-pose, not midway through a motion.
The native inspection camera is excluded from all GLB exports. See the
[model library](../models/README.md) for the published file boundary.

## Studio materials and painted downloads

The separate Studio edition has 102,580 triangles, ten material roles and the
same 22-bone body rig. Its native authoring file packs 4096x4096 base color and
2048x2048 normal/roughness images; the GLB embeds them as standard metallic/
roughness PBR. Planar cleanup, crease/weighted normals and triangulation are
baked geometry, not an editable modifier stack promised by GLB. Explicit
tangents provide the normal-map basis. The native inspection stage is excluded
from the GLB. Detail viewer lighting is not an exported light rig.

Color corrections modify only the embedded base-color image. Downloading
**Rig + all animation clips** retains the current painted colors, weights,
detail maps and all six adapted motions; **current pose only** omits clips.
Material recoloring replaces base-color variation, not normal/roughness detail.
Shared/mirrored UV pixels remain shared in Blender. Undo history and paint-tool
settings are page-local, not serialized. Download before reload.

## Assembled character master and animation

The independent assembled edition contains 425,749 dressed triangles, ten
named skinned surfaces and one 22-bone armature. It combines only the left
hoodie copy with the body, cargos and both shoes. All weighted vertices have
at most four normalized influences. The native authoring master packs 4K
base color and 2K normal/roughness images; the GLB has explicit tangents and
standard PBR, not procedural shader dependencies.

Its origin is between the shoes at floor level; height is approximately
1.917 m. The rig's hips, shoulders, knees and ankles are around 0.88, 1.29,
0.50 and 0.17 m respectively. The hierarchy uses the same Ari joint roles,
with separate upper/lower limbs, feet and toes. Sleeves were warped to the
body's T-pose. Hanging underarm wings were subsequently cut off, with closed
rounded armpits and elliptical sleeve undersides, then normals, weights and
texture maps rebuilt. Garment weights follow those joints, not a cloth solver.

The **authoring** `.blend` additionally preserves the complete 41,772-vertex
weighted body as `SOURCE GUIDE - complete weighted body (hidden)`. It is hidden
from viewport/render by default and intentionally excluded from the dressed
GLB. Exposed-body export has 26,899 vertices before UV/normal seam splitting;
covered anatomy was culled to prevent protrusion, not lost from the master.
Unhide the guide deliberately for body-only editing; do not export it together
with the dressed surfaces or they will overlap.

The installed GLB contains the bind rig without clips. Its actual browser
download and separate **animated** `.blend` contain all six Ari clips/actions;
the animated native file was saved/reopened in bind T-pose. That dressed
animation edition does not contain the hidden full-body authoring guide.
All six native actions deform evaluated geometry; hoodie, cargos and sneaker
parts also move during exercised walking/running frames. This does not certify
arbitrary extreme poses, cloth contact, individual fingers or a facial rig.
Viewer lights and the native inspection stage are absent from GLB.

## Updated hoodie edition

The separate updated-hoodie master uses the complete 73,448-vertex,
146,932-triangle supplied hoodie, scaled to the existing T-pose body. It does
not reuse the older sleeve warp or Boolean cuts. The dressed character has
486,743 triangles, twelve material roles and the same 22-bone hierarchy.
It retains packed garment/body 4K color/2K normal/roughness, maximum four normalized weights,
and the hidden full-body guide in its authoring native file only.
The 592-triangle faceted headphones use packed 2K color/1K detail and rigid
Head weights. New cap faces are explicitly triangulated before tangent export.
The supplied headset sheet guides ivory rectangular beveled caps, charcoal
weave and the segmented padded arch. Both cushion rims trace actual Body/Hair
surfaces with 1.5mm compression. Native qualification checks head contact in
bind pose and thirty motion samples, plus zero hair/upper-cream-band triangle
intersections in reopened assets. Motion rays use bind-space head triangles
so a raised arm cannot masquerade as the head surface.
The cargo waistband fits inside the hoodie; upper-thigh weights blend into
Hips from 0.67m to 0.83m while geometry below 0.80m stays unchanged.

Deliveries are in [the Updated Hoodie folder](../models/urban-assembly-updated-hoodie):
`Urban-Beat-Updated-Hoodie.glb` and `.blend` are the bind master; the separately
downloaded `Urban-Beat-Updated-Hoodie-animated.glb` and reopened
`Urban-Beat-Updated-Hoodie-animated.blend` contain the six actions. Older
Assembled deliveries remain unchanged. Qualification checks actual garment
deformation and thirty sampled lower-torso waist clearances, not universal
collision-free cloth or user aesthetic approval. Relaxed sleeve/trouser
contacts are recorded separately. The superseded fitting and floating-cup
builds are no longer included. Their findings remain in the verification
record, not in a second set of downloadable files.

## Rig and animation in both directions

The original 22-bone Ari remains at the legacy `/#human` link, not on the shelf.
**Rig + all animation clips**
exports its skin, hierarchy and six starter motions, plus saved poses/transferred
clips. **Rig + current pose only** keeps the skeleton and weights but deliberately
omits animations. Viewer skeleton/axes are not part of either file.

In Blender, import the GLB and select the armature in Pose Mode. Inspect imported
actions/NLA tracks; save a `.blend` as the editable master. Core glTF carries
deforming joints, weights, materials, transforms and keyframes, **not** Blender
Rigify/IK editor controls, constraints, drivers or procedural authoring history.

To return, export **glTF 2.0**, format **GLB**, skinning and animations enabled.
Bake/sample evaluated motion when constraints or drivers contribute. Export
actions/NLA tracks deliberately; unrelated helpers/cameras/lights should not
be selected. Avoid compression and required extensions unsupported by this
viewer. Use **Open a local .glb**, select an imported clip, then Play.
Direct `.blend`, FBX and BVH import are not implemented.

The local GLB also joins the session shelf. Compatible mapped humanoids gain
Ari's six motions, or use **Use Ari animations** after manual mapping. Download
**Rig + all animation clips** to carry those baked quaternion/position tracks
into Blender alongside the original clips. Merely switching shelf entries
does not save a file; reload clears the in-memory collection. These approximate
humanoid motions do not add Blender IK controls or fix foot contact.

[The rigging guide](RIGGING.md) explains mapping, major-joint transfer, saved poses
and the distinction between editable deforming skeletons and full editor rigs.

## Other downloads

- `.recipe.json`: box construction parameters, not a Blender-importable asset.
- `.png`: rendered viewport image, not editable geometry.
- `model-room-brief.json`: prompt/reference metadata for an agent, not a model.

## Qualification

See [VERIFICATION.md](VERIFICATION.md) for what was actually executed in this
workspace. The file format's documented Blender support is not, by itself,
evidence that a native Blender import was executed here. The rigging workstream
did execute Blender **4.5.14 LTS**: one armature, 22 bones, one weighted mesh,
22 vertex groups, five materials and six actions. Evaluated walk deformation
changed vertices; the resulting six-clip GLB was imported and played back in
Model Room. Its validator reports zero errors and one parented-skin-node warning.
This qualifies Ari's exercised path, not every possible Blender rig.

Both reference-character variants were also imported using the same native
Blender version: one armature, 52 bones, nine weighted meshes, 52 vertex groups
per mesh, thirteen materials and six actions each. Evaluated walking vertices
change by approximately 0.650 m. Actual returned GLBs retain their six `Room /`
clips and deform when scrubbed/played in Model Room; compatible import also adds
six `Ari /` motions. Each returned file validates with zero errors and nine
`NODE_SKINNED_MESH_NON_ROOT` warnings. This qualifies the exercised deforming
rig/animation path, not reference fidelity or preservation of Blender editor
controls. Private native reports and `.blend` files are not application inputs.
