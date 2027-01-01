# Ari and the motion lab

Open a rigged character such as [Zanark / Detailed / Fit](https://zanark.github.io/ModelRoom/#trickroommodelzanark-fit).
The original Ari demo has been retired from the library, but its shared
motions remain available on installed and imported humanoids.
This is an original stylized character with a real weighted skin, not a row
of rigid meshes merely parented to bones.

## What is implemented

| Tool | Behavior |
|---|---|
| Five humanoid poses | Standing, T-pose, sitting, crouching and waving |
| Bind pose | Restores imported skin bind transforms, not the last played frame |
| Joint editing | Local XYZ Euler offsets relative to the bind quaternion |
| Skeleton / joint axes | Viewer-only overlays; excluded from downloads |
| Pose capture | Saves current transforms and morph weights as a constant clip |
| Six starter clips | Idle, walk, run, wave, jump and dance |
| Shared Ari library | Canonical Ari clips retargeted onto compatible imported humanoids |
| Local shelf | Switch imported assets without losing rig edits or clips |
| Animation transport | Clip selection, play/pause, rewind, 30 fps step, timeline |
| Playback settings | 0.25x-2x speed, repeat or one-shot, short playing-clip crossfade |
| External GLB | Retains embedded skeletal, object-transform and facial morph tracks |
| Humanoid mapping | Explicit bone-role selectors with uniqueness/hierarchy validation |
| Motion transfer | Samples one recognized source clip onto the current mapped rig |
| Export modes | Skin + all clips, or current posed skin with no clips |

Playback is opt-in. Files, edits and saved poses are not automatically persisted:
download the animated GLB to retain newly added clips. Reloading returns the
original source model. Imported shelf cards retain their roots, rig sessions,
mapping and paused timeline positions while this page stays open, but are
cleared on reload. The brief JSON is not a rig or animation archive.
All authored humans open in T-pose with no clip selected. This default does
not reset retained imports or impose a pose on an imported GLB.

## Standard facial controls on imported models

The collapsed **Face expressions** panel appears only for supported `TR_`
targets: `TR_Blink_L/R`, `TR_Jaw_Open`, `TR_Smile`, `TR_Brow_Up_L/R`,
`TR_Brow_Down_L/R`, and `TR_Look_Left/Right/Up/Down`. A named slider updates
every primitive carrying that target, not just the first matching mesh.
Weights and outputs reflect the retained live model; reset clears all supported
weights. Existing pose capture, bind reset, animation restoration and GLB export
continue to use the rig's morph-aware transform snapshots. Unrelated morph
targets are not presented as this facial contract.

Urban Beat / Expressions preserves the original Neck Clearance surfaces and
full PBR maps, adds only four brow triangles, and canonicalizes the existing
22-bone names without changing weights/rest transforms. Blink/gaze deform both
existing eyes and surrounding skin, so the openings close/move with the eyes
instead of remaining behind. Jaw and a small cheek smile deform existing skin. No mouth
mesh, mouth line or repainted mouth texture is introduced. The source preserves
normal-map tangents and exports facial deformation normals. This is preparation
for the older TrickRoom Python graphics path, not an exemption from its
geometry/material/buffer limits. The separate Godot path is described below.

## TrickRoom rehearsal

**Why can an avatar load and still twist a sleeve?** A shoulder, elbow and
wrist define two directions, but a perfectly straight chain does not define
a bend plane. In the original Studio demo's opening sample one upper arm
turned 180 degrees from bind while its opposite turned about 57. A small,
mirrored rest elbow offset gives the solver a signed plane. The new detailed
pair measured about 93 degrees on both sides in that same sample. These are
3D rotation differences, not elbow flexion or a physical range guarantee.

```mermaid
flowchart TD
  A[Selected rig and saved pose] --> B[Recover rest axes and lengths]
  B --> C[Studio demo vectors or a diagnostic exercise]
  C --> D{Raw targets?}
  D -->|Yes| R[Original reach and palm targets]
  D -->|No| N[Forearm-relative palm and stance-preserving leg pitch]
  R --> E[Convert world goals to parent-local rotations]
  N --> E
  E --> F[Apply each facial weight to all matching meshes]
  F --> G[Mask absent regions for this preview only]
  G --> H[Render through the existing viewer]
  H --> I[Restore edits and previous paused clip on exit]
```

*The preview changes joints, not the camera target of the performer. No
camera frames, Studio service or native installation are required in the page.*

The Studio demo in `src/rig/trickroom-motion.js` uses relative vectors in
world space and uncalibrated face signals. **Use raw Studio targets**
preserves the original comparison in [the stage checks](VERIFICATION.md#trickroom-godot-stage).
In that mode,
the arm solver divides the observed end distance by the sum of observed
segment lengths, scales by the rig's own two lengths, then bounds reach at
170 degrees flexion. It uses the cosine rule to locate the elbow. Orienting
each segment relative to the rest plane preserves twist; multiplying by the
inverse posed parent converts the result to the child's local frame. Do not
apply the rest rotation twice. A real stream can carry earlier near-straight
bend history; seeking here is deterministic and uses the rest fallback.

The default preview uses the same reach calculation but limits elbow
flexion to 145 degrees and gives straight arms mirrored fallback planes.
It rotates the resting forearm vector by the solved lower-arm delta. The
hand inherits that delta plus at most 20 degrees of additional swing.
The measured direction to a curved fingertip can differ by more than
20 degrees. These are demo choices, not universal joint constraints.
An imported palm need not lie along local Y. **Every mapped joint** uses
role-specific axes in the resting frame; **Individual joint sweep** still
lets you stress a chosen local axis deliberately.

The 22-joint skin includes a nondeforming identity `Root`. Its 21 driven
roles are `Hips > Spine > Chest > Neck > Head`, the two chains from Chest
through `Shoulder`, `UpperArm`, `LowerArm`, `Hand`, and from Hips through
`UpperLeg`, `LowerLeg`, `Foot`, `Toes`. Suffixes are `.L` and `.R`;
anatomical left is +X. The reference profile also accepts omitted shoulders
and toes and optional eye bones. These editions use morph gaze, not eye bones.
The GLB is upright, front +Z, Y up, in meters with the floor between the shoes.

**Try a change:** a face-only frame arrives. Can the entire body mesh stay
visible because it also contains the face? No. For each vertex, look up the
largest weight's *skin slot*, then its bone and mapped role. A triangle stays
only if all three roles are available. Model Room masks a temporary index
without cutting the original; Godot discards missing fragments in its region
shader. One missed neck corner can therefore remove a triangle at the jaw.
When the face disappears but pose remains, the face controls clear instead.

**Two ways to lift a knee.** The adjusted drill uses the pitch of each
synthetic segment, preserving the rig's lateral spacing. The thigh rotates
about the socket. Shin pitch is limited relative to thigh pitch so the knee
folds backwards, and the foot eases away from the shin angle as it rises.
Raw mode instead solves for the observed reach and foot target. The Godot step
test instead replaces four local rotations on the Studio demo. It alternates
legs over 1.6 seconds. At 0.4 seconds the left thigh swings -0.58 radians
and the shin +0.9 radians from rest. At 1.2 seconds the right does the same.
The axis is world +X expressed in each joint's own rest basis.

For the optional cloth response, the first single-surface cargo, jogger,
trouser or pants mesh must have dominant weights on both thighs and shins
and none outside those and Hips. A spring on each leg follows a point 30%
of the way from knee to ankle. It removes travel along the leg, caps the
offset at 25 mm and shears only a temporary garment skin. The hip and ankle
centers stay pinned. Playback substeps are at most 1/60 second. Seeks, wraps
and tracking loss reset history. A jump exceeding 0.3 m or a gap over 0.1 s
also discards the response. The fitted cargos are not collision-constrained.

**Hoodie cloth** is a separate browser spring for a named torso garment
with torso-only skin weights. It follows chest and elbow movement, flexes
the hem below a pinned upper plane and uses substeps of at most 1/90 s.
Separate temporary inverse binds keep the collar, sleeves, head and
other meshes on the original skin. The dropped hood outer, lining and
trim share a second shear. Its forward movement is bounded at the fitted
position on the back; the sweatshirt does not spring backward into it.
This is a directional stop in bind space, not mesh collision or cloth
self-collision. The two switches stay independent, including when a crop
leaves the torso tracked but not the legs. Disabling either spring restores
only that garment. Neither spring changes the exported rig or native actor.

This is a joint/shape rehearsal, not a file or sensor certification. It
does not reproduce live timing, calibration, inference noise, finger capture,
root travel, floor contact, or the native lighting and partial-body shader.
The additional range exercises are not Studio presets.
See [the worked example](book/01-trickroom/chapter.md) and
[the exact comparison](VERIFICATION.md#trickroom-godot-stage).

## Anatomy of a joint-fit copy

The six offline profiles in `scripts/joint_fit/body.py` are fitted by
family, not obtained by uniformly scaling the tallest character. On the
detailed Zanark the old pelvis and hips shared Y = 0.880 m. The fitted
pelvis is at 0.838 m, each thigh starts at (+/-0.113, 0.773, -0.009) m
and the knees are at (+/-0.177, 0.474, 0.018) m. Move the bind endpoints,
carry the original roll through the shortest rotation between segments,
then rebuild inverse binds and parent-local transforms from the same frames.
Changing joint translations alone would displace the skin even at rest.

Shape the back of the trousers around both sockets. Bias the center seam
and upper rear toward the pelvis, and blend separately into thigh and
shin. Around the arm, blend cloth across the elbow and let the forearm
carry the loose cuff. The detailed copies taper the old mitten into a
palm and add four curved fingers and an opposed thumb per hand. Those
digits move with Hand; they do not add channels to the 22-joint stage rig.
The chibi mittens and Signature's existing digits keep their own shapes.
The procedural Zanark studies retain their separate finger chains.

On the Ink copy a folded ring and a recessed lining replace the sleeve
end caps. The outlines turn inward too. Only the headset uses its new
atlas tile; recoloring shared dark texels would also change the beard and
shoe lines. A blink moves each lid along a parabola: center height rises
more than the ends. The edit changes the closed target, not the open dot.
[What to look for](USER-GUIDE.md#joint-fit).

## Build anatomy

`src/models/human.js` constructs Ari at approximately 1.827 m tall, Y up, front
+Z, with feet at Y=0 in bind pose. The 22-bone hierarchy has Root, Hips, Spine,
Chest, Neck, Head; bilateral shoulder/upper arm/lower arm/hand and upper leg/
lower leg/foot/toes chains. Hands are simplified mittens, not articulated fingers.
The face is geometry weighted to Head, not a facial-expression rig.

LatheGeometry shapes the shirt; capsules form limb segments; ellipsoids form
the head, joints, pelvis, hands and sneakers; a partial sphere makes the hair;
a small TubeGeometry curve draws the smile. Five MeshStandardMaterials name
skin, teal cloth, indigo cloth, cream sneakers and charcoal accents. No external
character mesh or texture is used for Ari.

Geometry is assembled in common bind-world coordinates. Four-component
`skinIndex`/`skinWeight` attributes assign primary ownership with secondary
blends near limb ends and torso/hips. Weights are normalized. One authored
SkinnedMesh merges the geometry; material groups consolidate to five draw
groups before export. Blender imports this as one mesh with five materials.
Three's GLTFLoader can split its material primitives into multiple skinned
meshes sharing the same joints; mesh/skin counts need not stay identical.

This is a teaching/workbench character, not production anatomical topology,
a watertight sculpt, certified contact simulation or deformation-polished
realistic human. Intersecting component surfaces are deliberate simplifications.

## Reference-led character variants

The clean-shaven and thin-bearded Zanark entries use `src/models/zanark.js`.
They are separate factory instances, not material toggles on a shared live rig.
The scale is an artistic 1.72 m convention, not a measurement inferred from the
reference sheets. Y is up, +Z is front; the origin is on the floor between the
shoes. The 22 body joints follow Ari's role names. Each hand adds five three-joint
finger chains, for **52 bones** total. Finger roots belong to their hand.

Nine semantic skinned parts share one skeleton within each instance: hoodie,
neck/ears, face, hair, headphones, cargo pants, left/right sleeves with hands,
and sneakers. Four-component normalized weights blend torso/hips, shoulders/
arms and upper/lower legs; face, hair and headphones follow Head. Finger
segments follow their corresponding finger bones. Each instance owns its
geometry, skeleton, thirteen materials and three generated image textures.
Temporary export clones follow the existing shared-resource ownership rules.

Chamfered cross-section lofts form the body, sleeves and relaxed trousers.
Angled rings break up uniform horizontal folds. Closed, ridged polygon locks
layer over a capped scalp; extruded panels form the hood opening and pockets.
Layered cups/band form the headphones; beveled blocks and small cylinders
describe sneaker uppers, soles and laces. These intersecting authored components
are neither a continuous retopologized sculpt nor a watertight manufacturing mesh.

The clean face and beard are generated color pixels, not private reference
images. The beard adds sparse jaw stubble and a subtle moustache. Two deterministic
nearest-filtered cloth maps add low-resolution surface variation. All three are
embedded in the GLB with standard metallic/roughness materials; no custom shader
or runtime image download is required.

Both variants support the existing five poses, six `Room / ...` starter motions,
joint edits and exports. Facial expressions, cloth/hair simulation, contact IK
and polished anatomical deformation are not implemented. The initial result was
rejected for visual mismatch; subsequent silhouette, fringe, hood, pocket,
shoe and palette revisions remain **unaccepted reference work**, not an exact
likeness certified by the technical checks.

## Supplied Urban Beat rig

The private installed derivative preserves the supplied mesh's 112,208
triangles, original bind positions, centered origin and approximately 1.900 m
height. Y is up and +Z is forward. It has the same 22 body role names/hierarchy
as Ari, authored offline in Blender rather than generated by the page.

Source-space joint landmarks are authored approximations in meters: hips at
Y=-0.12, chest at Y=0.16, neck at Y=0.395 and head at Y=0.51. Bilateral shoulders,
elbows and wrists lie at abs(X)=0.225/0.445/0.655, Y=0.325; knees are at Y=-0.48
and ankles at Y=-0.805. Shoulder and spine intermediates, hands, feet and toes
complete the chains. Root is nondeforming; rest transforms are retained for
posing and bind recovery. These landmarks are not anatomical measurements.

Bone-heat body weights are normalized/pruned to four influences. Hair,
headphones and face follow Head; shoe interiors follow their own foot/toes,
with shared cuff vertices retaining a body-weight blend. The native authoring
mesh remains one mesh. glTF material seams can produce ten skinned meshes
sharing the same 22 joints. The retained shelf entry owns its rig session,
geometry, ten PBR roles and one embedded 4K image.

The installed file stores the weighted bind T-pose with no clips. Existing
import mapping adds all six `Ari / ...` clips without playing or changing that
initial pose. The animated browser download and separate native animated
edition retain those six clips/actions. Reload returns to the installed source;
download any new poses or edits first.

This is a body deformation rig: no independent finger controls, facial rig,
cloth/hair simulation, contact IK or production retopology. Motion compatibility
does not certify every extreme joint pose or exact ground contact. Corrected
paint boundaries and actual deformation are distinct from aesthetic approval
or the unfinished procedural reference-likeness workstream.

## Pose and edit

Select a pose, then choose a joint. The three sliders show local offsets from
bind, in XYZ Euler order. Axes appear at that joint. Editing freezes the currently
displayed deformation before stopping the mixer, so unedited joints do not
silently snap back. Rotations use quaternions internally, but the sliders still
have Euler-order/gimbal limitations. There is no drag manipulator or IK solver.

**Save pose to model** captures all node transforms and morph weights in a
one-second constant clip. It does not create inverse-kinematics controls.
Choose animated export to keep that clip; current-pose export deliberately
contains no animation clips, while retaining the editable skin and skeleton.

## Imported rigs and mapping

Embedded clips do **not** require humanoid mapping. Open a self-contained core
GLB and select its own clip. Arbitrary names, fingers, morphs and object tracks
can play when they address nodes inside the imported hierarchy.

Generated poses and starter motion need the major human roles. Auto-mapping
recognizes the starter names and common Mixamo/Blender-style aliases; ambiguous
matches stay unassigned. Review or edit the selectors. Required roles are hips,
head, bilateral upper/lower arms/hands and upper/lower legs/feet. Optional spine,
chest, neck, shoulder and toes enrich the motion. One bone cannot fill two roles.
Pose presets and the direct starter generator require target arm/leg chains
to descend in anatomical order. Shared Ari motion and source-file transfer can
also bake independently parented major joints; a mapped bone cannot descend
from an anatomically conflicting role. The hip/head and
left/right leg positions define the anatomical frame; degenerate axes fail.

The included external CC0 RobotExpressive fixture has 14 valid embedded clips
and expression morph channels. Its thighs/feet use independent parenting.
Its original clips play and re-export, and it now receives all six Ari clips.
Pose presets/direct generation remain disabled for that hierarchy, not the
shared Ari library. See [fixture provenance](../tests/fixtures/README.md).

## Use Ari's animations on your model

Open the GLB and look for **Ari's motion library** in the inspector. If major
roles auto-map without conflicts, all six clips are added automatically:
`Ari / Idle`, `Ari / Walk`, `Ari / Run`, `Ari / Wave`, `Ari / Jump`, `Ari / Dance`.
Choose one in the animation player; playback still requires Play.
No separate export/import of Ari as a motion source is needed.

Unknown joint names require manual selectors in the mapping details. Then use
**Use Ari animations**. Reapplying regenerates the six reserved `Ari / ...`
names in place; other original clips and morph channels remain. Those names are
the library's namespace, not independent user-clip slots. A partial imported
library is completed on initial import. A complete library is retained as-is.
On the fitted chibi characters the usual right-arm arc would pass
behind the head. `wideWave` moves the elbow out and forward for the
generated Wave and Waving preset. The other five motions, original
editions and motion files chosen for transfer keep their existing behavior.
No weighted humanoid rig means no Ari skeletal animation: the visible message
explains that rigging must happen first, for example in Blender.

The shared library creates an original Ari source, builds the same six authored
motions used on Ari, retargets each onto temporary target clones, and releases
the source. It is not a generic oscillation applied directly to target axes.
All clips are prepared before replacing the library; failure preserves live
clips and pose. A pose-only imported GLB keeps its initial displayed pose until
the user selects a motion, even though its new library is available.

## Transfer a second file's motion

1. Load a humanoid target and review its mapping.
2. Expand **Humanoid mapping & motion transfer**.
3. Load a separate animation GLB, choose its source clip, then transfer.
4. Scrub/play the new `Transferred / ...` clip and review every important angle.
5. Download the animated target GLB to retain the transferred clip.

The source must have recognized major-joint names; source mapping is currently
automatic, not an additional editable source-mapping panel. A recognized source
may use independent foot parenting: its world-space joint motion can still be
sampled. Targets may also use independent major-joint parenting when the role
map is nonconflicting.

Transfer uses skeleton-aware temporary clones without changing live assets.
At 30 fps, source animated world rotation is compared with source bind rotation.
The anatomical frames align that rotational delta. Rest segment directions
calibrate differing T/A poses as well as local bone axes. Terminal hands inherit
their forearm-direction calibration when needed. Hip translation is aligned
and scaled by target/source hip-to-head distance.

Anatomical forward kinematics reconstructs target major-joint world positions
from target bind offsets and animated semantic parents (hip, shoulder, shin,
etc.), independently of the actual scene parenting. A foot parented elsewhere
therefore follows its animated shin, and independent thighs follow the hip.
Conversion in the actual hierarchy's parent-first order bakes both local
quaternion and position tracks. This preserves target segment proportions at
sampled frames instead of leaving independent feet behind. Tracks address
actual target UUIDs, not guessed duplicate names. Source clips must have a
positive duration no greater than 120 seconds.

Only mapped major-joint rotations/positions transfer. Source finger/morph/
object animation remains playable in the source but is not transplanted to
unmapped target features. There is no foot locking, contact IK, root-motion
extraction, terrain adaptation, universal skeleton conversion or semantic
inference for arbitrary nonhuman bones. Different proportions can slide or
intersect; inspect the result rather than treating an enabled button as approval.
Thirty-fps position tracks use linear interpolation: between baked frames,
independent-joint paths approximate rotational arcs. The human-derived test
fixture bounds midpoint foot deviation below 4 mm; that is a fixture-specific
measurement, not an arbitrary-rig accuracy guarantee. Nonuniform scales,
unusual axes, twist/auxiliary bones and extreme proportions need extra review.

Bind recovery accounts for mesh-world transforms and the mesh bind matrix,
not only inverse joint matrices. The robot's mesh uses 100x scaling and axis
conversion: ignoring that made the first transfer sideways and 100x too small
in skeletal coordinates despite finite tracks. Actual visual review caught
it; transformed-mesh regressions and upright external playback now cover it.

## Reproducible checks

`npm test` checks normalized weights, changing actual skin vertices, clone
independence, pose capture, transport, transformed armature parents, explicit
mapping errors, transformed mesh bind recovery, independent joint following,
scaled A-pose adaptation and motion transfer across differing local bind axes.
`npm run test:browser` checks actual UI/download/import behavior and the credited
external rig. The fixture is a repository test input, not a runtime CDN request.

Native Blender is opt-in, not required by the normal browser suite:

```powershell
& 'C:\path\to\blender.exe' --background --factory-startup --python-exit-code 1 `
  --python .\scripts\verify-blender-rig.py -- `
  .\.local\rig-evidence\ari-animated.glb .\.local\rig-evidence\blender
```

First download Ari's animated GLB to the input path. The script resets only its
own background Blender process, imports the file, checks the armature/weights/
actions and evaluated deformation, saves a private `.blend`, and exports clips
back to GLB. It excludes Blender-generated custom bone-shape helpers from
export. [Verification](VERIFICATION.md) records the actual executed environment
and distinguishes that result from arbitrary external-rig compatibility.
