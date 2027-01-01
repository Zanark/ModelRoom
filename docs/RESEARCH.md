# Modeling research and adopted decisions

## Where the limb bends - 2027-01-01

The reference was the detailed character, not a measured body. These
anatomy sources informed which parts move together, **not** the numerical
dimensions, rotation limits or shapes of the stylized characters.

| Source reviewed | Consequence for this rig |
|---|---|
| [AAOS, hip anatomy](https://www.orthoinfo.org/bodypart/hip-thigh/hip-fractures/) | The femoral head turns inside the pelvis. Separate the two thigh sockets from the central pelvis control and from the waistband. |
| [Gluteal region, superficial muscles](https://teachmeanatomy.info/lower-limb/muscles/gluteal-region/) | Posterior volume spans pelvis and proximal thigh. Shape the seat behind the sockets; blend the cloth progressively onto each thigh. |
| [AAOS, knee anatomy](https://www.orthoinfo.org/bodypart/kneelower-leg/common-knee-injuries/) | Distinguish femur and shin. Check the knee moving forward with the shin folding back during the lift, not just the final shoe position. |
| [AAOS, elbow anatomy](https://www.orthoinfo.org/bodypart/elbow/elbow-dislocation/) and [wrist movements](https://teachmeanatomy.info/upper-limb/joints/wrist-joint/) | Forearm rotation and wrist deviation are different movements. Carry the palm with the solved forearm before adding the wave; never infer a palm axis from the bone's name. |

On this synthetic wave the wrist and fingertips translate together.
Subtracting the two positions cancels the lift. The resulting vector still
points down. Moving the wrist pivot alone cannot fix the instruction.
Keep the [original and adjusted signals](RIGGING.md#trickroom-rehearsal)
available at the same time. This is a rehearsal model, not an anatomical
simulation, individual muscle model or medical range-of-motion reference.

## Supplied headset fitting

Wearable contact is separate from bone attachment. The supplied headset is one
connected mesh:75,664vertices/151,340triangles, with no UVs, materials or images.
Reference-led finish therefore needs an authored atlas. Alternating over-under
yarn crowns and grain generate matched color, tangent-normal and roughness
detail for dark cushions, using portable standard PBR.

Conforming every cushion vertex to protruding hair initially distorted the pads
and created intersections. The bounded edition keeps reduced source earcups
rigid, fits the arch and tucks contact-region hair instead. Measure the crown
at the actual band depth, not the tallest front spike; band-only queries must
not mistakenly hit cup tops. Preserve protected front spikes and quantify the
meaningful93.09mm maximum local tuck instead of calling the hair unchanged.
Complete native BVHs, seating distances, moving attachment and actual browser
views qualify different invariants. See [verification](VERIFICATION.md).

Research performed 2026-11-08 for this implementation. The older BowserBoy
handbook is prior project evidence, not newly authored history or a claim that
every one of its 328 pages was re-reviewed for this task.

## Prior work actually reviewed

Read the handbook entry, standalone agent handoff and relevant chapters:
01toolchain,04geometry,17camera/inspection,29color/light and33lifecycle.
The handbook pins its implementation to BowserBoy commit
`1e4ef518d6943ab1af39cef3b4d558f209a17891`. Its model factories construct
geometry, rather than importing a completed Blender/GLTF asset.

Transferred techniques: named factories and parts, explicit coordinate frames,
real thickness/recesses where silhouette requires them, local pivot ownership,
complete articulated bounds, separate color/emission/light/exposure diagnosis,
layered tests and explicit resource disposal. Did not copy its models/assets,
scene-scale assumptions, emulator behavior, private media or unusual exposure.

Method reference:
[original public handbook](https://github.com/Zanark/BowserBoy/tree/c61346594396c115a0eec29d656866a0c57ece57/docs/modeling-book).

## Primary research receipts

| Source actually read | Supported decision | Limit |
|---|---|---|
| [Three GLTFExporter](https://threejs.org/docs/pages/GLTFExporter.html) | `parseAsync`, binary GLB, TRS and embedded-image texture size budget | Current docs checked against installed0.186.1 during implementation; not CAD/modifier export |
| [Blender4.5 glTF manual](https://docs.blender.org/manual/en/4.5/addons/import_export/scene_gltf2.html) | Blender import menu, editable meshes/hierarchy and metallic/roughness PBR/material-node mapping | Official format capability is not execution of Blender on this machine |
| [OrbitControls](https://threejs.org/docs/pages/OrbitControls.html) | Camera orbit/pan/dolly, damping updates, touch and time-based auto-rotation | Does not author geometry or simulate object physics |
| [RoundedBoxGeometry](https://threejs.org/docs/pages/RoundedBoxGeometry.html) | Beveled solids with explicitly bounded radius and segmentation | Rounded cards are a visual model, not corrugation/contact analysis |
| [Color management](https://threejs.org/manual/pages/color-management.html) | sRGB image inputs/output, linear lighting, no double-conversion | Does not make Blender's view transform pixel-identical |
| [Cleanup](https://threejs.org/manual/pages/cleanup.html) | Explicit resource disposal, shared-resource enumeration | JS garbage collection alone does not release WebGL allocations |
| [Render on demand](https://threejs.org/manual/pages/rendering-on-demand.html) | Dirty scheduling, damping update/request separation, idle power budget | Needs ongoing frames when actual animation is enabled |

Two guessed latest Blender URLs and the older `/manual/en/` Three color URL
returned404. Those failures did not supply evidence. Followed source discovery
to the working versioned Blender and current Three manual URLs above.

## Modeling decisions and deeper reasoning

### High-detail viewer performance - 2026-11-08

The reported roughly 10 FPS was independently reproduced, rather than explained
from bundle size or model triangle count. An owned headed Edge page used the
actual default Updated Hoodie with hardware-backed WebGL, 1920x1150 page,
1243x745 physical canvas and DPR1. CPU profiles and timed methods separated
renderer submission, skin bounds and selection work. No user tab was instrumented.

| Matching sustained condition | Before median / p95 frame interval | After median / p95 |
|---|---|---|
| Automatic camera orbit, paused model | 133.6 / 150.3 ms | 16.7 / 16.8 ms |
| Orbit with hoodie selected | 166.9 / 167.0 ms | 16.7 / 16.8 ms |
| Walking with hoodie selected | 166.9 / 183.7 ms | 16.7 / 16.8 ms |

Each condition was warmed, then sampled for about 6.5 seconds. These are actual
animation-frame/submitted-render cadence measurements, not synchronous GPU
completion timers or a promise about other devices. The GPU is hardware-backed,
not SwiftShader; graphics-driver changes were not required.

The 467153 skinned vertices were CPU-skinned again for bounding spheres on
every frame, even during paused camera orbit: approximately130ms/frame.
Selected-hoodie precise bounds added approximately32ms/frame. Renderer submission
was approximately0.6-0.7ms; that alone is not GPU time. Reducing texture quality
or decimating the model would not address this measured CPU cause.

Sources actually read:

- [SkinnedMesh](https://threejs.org/docs/pages/SkinnedMesh.html), checked against
  installed0.186.1 `computeBoundingSphere`, `computeBoundingBox`,
  `getVertexPosition` and `applyBoneTransform`: bounds must remain current for
  animation. Removing updates without a replacement can break culling/picking.
- [Rendering on demand](https://threejs.org/manual/pages/rendering-on-demand.html):
  redraw on actual changes; damping and active animation still need frames.
  The old `/manual/en/` URL returned404 and did not supply evidence.
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html), checked
  against installed `WebGLShadowMap.render`: `autoUpdate=false` and explicit
  `needsUpdate` avoid unchanged shadow passes. Camera orbit does not move the
  directional light or posed model; animation and light direction must invalidate.

Adopted cached per-bone influence AABBs, transformed and unioned per pose.
For normalized nonnegative weights, every blended vertex is inside that convex
envelope. Exact deformed boxes remain the correctness path for morph targets
and non-convex/non-normalized weights. Current dimensions, camera fitting and
export validation still use precise geometry. Culling is not disabled.
Independent checks cover every current-model vertex through thirty samples
across six motions, plus transformed roots, morph offsets and negative weights.

Pose/selection bounds no longer update on camera-only frames. In the matched
measurement, all twelve animated mesh-bound updates together average about0.08ms
per frame. The unchanged static shadow pass is skipped: submitted triangles
fall from973488to486745during orbit, but walking still submits973488with fresh
shadows. Authored486743triangles, full maps, materials and all asset bytes remain.
Settled idle renders zero frames. Startup/clip-envelope sampling and individual
paint/export operations can still be expensive; this is a continuous-frame fix,
not a universal latency or frame-rate guarantee.

### Representation follows the question

For a cardboard box, the key observations are hollow interior, panel thickness,
folded/unfolded silhouette, closed layering and separable parts in Blender.
A solid cube with a dark top texture cannot satisfy those observations.
Nine primary solids and four crease parents can. Subdivision sculpting or
implicit remeshing would add complexity without improving these requirements.

For organic future models, use a smooth parametric surface or lathe where
appropriate. Preserve intentional normals and indexed adjacency rather than
turning every surface into disconnected flat triangles. Geometry/UV
discontinuities increase exported vertex count; triangle count is not a full
measure of visual quality or memory cost.

### Hinge space is a data model

A panel's geometry is displaced from its crease parent, not centered at its
rotation origin. Moving that parent through an angle preserves attachment.
Keeping the object root fixed separates authoring transforms from inspection
camera motion and prevents world lighting from rotating with mouse input.
Current-pose GLB includes those local TRS relationships; it does not invent a
Blender rig or procedural animation system.

### Design the portable subset early

glTF is an asset transmission format, not a source-editor archive. Ordinary
standard materials, explicit UVs and embedded PNG textures are much more
portable than `onBeforeCompile`, renderer-specific shader uniforms or DOM
textures. Real geometry remains editable after import; construction logic
belongs in this repository and its JSON parameter recipe.

A binary file avoids fragile neighboring texture paths. This first version
rejects external image/buffer URIs on import and unsupported required
extensions, rather than quietly fetching content or dropping features.
Export/import checks must ensure our own output fits that supported subset.

### Separate material from the viewing instrument

A neutral environment and measured camera envelope expose construction.
They must not be baked into the object or used to disguise broken topology.
Explicit color-space tagging prevents treating color as linear data twice.
The studio light rig rotates independently so the human can inspect grazing
highlights and thickness without rebuilding anything.

### Quality means several different tests

Finite geometry and stable part dimensions are deterministic model checks.
Real UI manipulation verifies event binding and resource lifecycle.
A downloaded GLB roundtrip checks the file actually delivered to the human,
not just a serializer return type. Standards validation checks asset structure.
A native Blender importer is a separate environmental qualification.
Finally, human aesthetic approval is not implied by any of those results.

### A coworking space need not expose an execution server

The agent can already write source in this repository. A static viewer plus
brief/feedback loop accomplishes the requested initial workflow without
putting a broad filesystem/execution bridge or API credential in a webpage.
Future API-powered creation would be a separate architecture with explicit
authentication, data-handling, authorization and failure contracts.

## Deferred, not secretly implemented

Multiple agents/job queues, AI inference inside the website, collaborative
network state, arbitrary model generation, sculpt/paint tools, animation
editing, CAD/boolean assembly, rigging, texture uploads and public hosting.
No benchmark, physical measurement or user aesthetic approval was performed
merely by reading these references. Actual executed checks live in
[VERIFICATION.md](VERIFICATION.md).
