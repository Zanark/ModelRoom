# Architecture: a model, a viewer, a conversation

```mermaid
flowchart TD
  H[Human prompt and references] --> A[Coding agent in this repository]
  A --> M[Original ES-module model factory]
  M --> R[Portable named object root]
  R --> V[Static Three.js inspection workspace]
  V --> F[Human inspection and feedback]
  F --> A
  R --> G[Binary glTF export]
  G --> B[Blender import]
  G --> Z[Local Unity ZIP]
  Z --> U[Unity 6 URP / explicit glTFast setup]
  H --> Q[Optional local brief JSON]
  Q --> A
```

The arrows describe file/feedback flow, not automatic AI execution. There is
no application backend. Vite is development/build tooling; production consists
only of static files. `base: './'` makes the output work under a hosted subpath.
No sibling source, context, repository credentials or reference image is an
application build input.
The [model catalog](../models/catalog.json) controls which files the
startup restore can copy to `.local`. It skips a matching Git LFS pointer,
rejects changed archive bytes and never overwrites an existing local
copy. The exact Vite URL globs in `src/local-shelf.js` select the installed GLBs.
Ignoring local assets in Git does not exclude them from the production
build. Publishing such a build requires separate asset clearance.

## Public library

The Pages build substitutes `src/pages/gallery.js` for the local shelf
adapter before Vite resolves its imports. Both use the same shelf identities.
`scripts/pages-library.mjs` joins the published catalog by **relative path**,
not basename: the smooth demo and the full-size original share a filename.
It maps every extra clip or study explicitly and rejects missing or ambiguous
entries. `scripts/build-pages.mjs` verifies lengths and SHA-256 before
packing each self-contained GLB as an independent gzip stream. Files have
content-versioned URLs and the `.bin` suffix so transport encoding and
application decompression remain separate.

```mermaid
flowchart TD
  C[Published catalog and LFS models] --> V[Verify file and GLB manifest]
  V --> B[One compressed file per GLB]
  G[Gallery: metadata and thumbnails] -->|Select one| F[Fetch one file]
  B --> F
  F --> D[Decode into a bounded buffer and verify SHA-256]
  D --> R[Import into a separate editable session]
  D -->|Eligible rigs| S[Original stage download]
```

Only the selected GLB reaches the viewer. A superseding selection aborts
the transfer; a late parse is discarded. Retained models keep their own
edits. For stage characters, a blob URL owns the exact neutral bytes,
not the compressed file or the edited scene. Non-cached page exit releases
those URLs. The static site does not send local files, briefs or edits
to a backend. `library.json` identifies the build and its decoded assets.

## Ownership

| Module | Responsibility |
|---|---|
| `src/models/box.js` | Validated construction recipe, real panels/creases, articulation |
| `src/models/human.js` | Original 22-bone Ari, weighted geometry and five materials |
| `src/models/zanark.js` | Independent 52-bone reference variants, semantic parts and embedded generated color maps |
| `src/rig/asset.js` | Skeleton-aware clone/rebinding, bind recovery and resource ownership |
| `src/rig/humanoid.js` | Explicit roles, anatomical frame, sampled poses/motions and retargeting |
| `src/rig/ari-motions.js` | Constructs canonical Ari motion and adapts all six clips to a target |
| `src/rig/session.js` | Mixer transport, freeze/edit/capture and sampled motion envelope |
| `src/rig/trickroom-motion.js` | World-space demo vectors, raw and adjusted limb motion, joint-specific exercises and signed facial signals |
| `src/rig/trickroom.js` | Rest-aware stage profile, per-mesh channels, reversible motion and visibility masks |
| `src/rig/trickroom-joggers.js` | Optional four-joint step test and private garment skin for damped knee motion |
| `src/rig/skin-bounds.js` | Cached bone-space influence envelopes and conservative current-pose skin bounds |
| `src/rig-ui.js` | Bone/mapping/pose/clip controls and separate motion-source import |
| `src/surface-paint.js` | Root-owned UV rasterization, canvas color maps and tiled pixel history |
| `src/paint-ui.js` | Captured brush gestures, material fills and visible paint lifecycle |
| `src/geometry-edit.js` | Root-owned compact triangle removal, connectivity, posed caches and bounded geometry history |
| `src/geometry-ui.js` | Gold previews, pointer/keyboard selection, mutation and paint/light isolation |
| `src/textures.js` | Deterministic paper grain and original printed label |
| `src/viewer.js` | Camera, orbit, lights, floor/grid, selection, render scheduling |
| `src/studio-lighting.js` | Viewer-only minimal fixtures, shared diffusers, light power/aim/position and transform handles |
| `src/lighting-ui.js` | Photo-studio controls, finite world-meter edits and painting/editing isolation |
| `src/model-io.js` | Model bounds/statistics, binary import/export, downloads/disposal |
| `src/unity-export.js` | Bounded self-contained GLB ZIP, dependency reference, export inventory and Unity instructions |
| `src/unity/*.cs` | Packaged opt-in Unity Editor setup and name-union blend-shape controls |
| `src/main.js` | DOM/recipe integration, retained local-model shelf, brief/reference UX |
| `src/shelf.js` | Original paths, stable keys, fit pairing and preview identity |
| `src/pages/` | Public gallery, model selection, progress and bounded lossless decoding |
| `src/styles.css` | Responsive workspace, light/dark theme, reduced-motion policy |
| `public/logo.svg` | Original open-room/cube mark and lime possibility spark |

## Inspector layout

The clip mixer and TrickRoom rehearsal share the viewer's single animation
clock and transport. Rehearsal snapshots the displayed transforms, pauses
the existing action and starts from bind. It owns temporary masked geometry,
optional garment inverse binds and playback state. Clip selection, export and shelf/geometry
changes must see the retained model, not a crop. The separate stage download
links to the exact installed URL and never serializes the displayed pose.
`prepareFits` builds the **Joint fit** list from an explicit Vite allowlist.
Each fitted key points to an original shelf key, including the special
Ink Cuffs / Ink pair. `switchShelf` loads the matching file when available;
otherwise it changes the visible list. The box and picker imports stay in
both lists. Multiple Ink fits share an original, so `lastFit` remembers the
most recently selected counterpart. The installed roots never share a rig
session or paint history. The switch is hidden when there are no fitted
files. Eight original and eleven fitted public editions have stage downloads.
Only the selected GLB is fetched. Local root startup
still prefers original Neck Clearance. A local static build **includes**
installed GLBs and previews, not their Blender masters or motion takes.

`TrickRoomRehearsal` starts in adjusted mode. `setRaw` re-evaluates the
same time through the original solver, pausing and resetting garment history.
Neither path edits the file or Studio. The chibi fits' `wideWave` is a
separate clip-generation choice on their retained `RigSession`; a new Ari
source is sampled with the extra clearance before motion transfer.
The `zanark-signature` entry is the independent full-body rig. Its offline
builder needs no earlier model. Only its finished GLB and static thumbnail
are Vite inputs, not the editable master, review sheets or Python environment.
The three chibi entries are authored offline, not material switches. Each has
its own GLB, native source and shelf session. For oversized heads the **Face**
button measures the posed surfaces driven entirely by Head, including the
headset or ears. It fits their width and height from the nearest depth.
Ordinary rigs retain the existing torso-relative view.

The step test overrides just four local rotations after solving the demo.
Cloth changes the garment's inverse bind matrices, not the shared bones.
`SkinBounds` transforms its cached envelopes by the change in bind before
computing posed bounds. Reset, missing leg tracking and exit discard the
private skin. No garment copy or extra action survives in the retained model.

The desktop workspace is bounded to the dynamic viewport below the header.
Each column owns its scrolling; the inspector contains wheel overscroll and
reserves scrollbar space. Short-screen canvas height is capped to the available
space. At 940px and below, ordinary stacked document scrolling remains.
Inspector sections use native closed `details`/`summary`, retaining all control
IDs and applicable hidden groups without a new JavaScript accordion lifecycle.
Long descriptions/limits are optional nested help; live status/error content is
not globally hidden. Focus scroll margins/padding keep bottom controls visible.

## Geometry and units

The closed outer body is width X, height Y, depth Z in meters, front +Z.
Default 320/240/260 mm. Board thickness is 4 mm; rounded panel edges use a
0.65 mm visual radius. RoundedBoxGeometry keeps local symmetry. Bottom and
four side walls are separate solids. Side dimensions avoid duplicate corner
volume. Four movable flap groups are located at their crease lines.

For openness `u` in [0,1], hinge angle is `sign * (-pi/2 + 2.35*u)` on the
appropriate X or Z axis. Side hinges are lower than the long hinges so closed
flaps layer rather than sharing a plane. This is a stylized kinematic model,
not finite-thickness folding/contact or structural cardboard simulation.
Small cut-edge strips communicate layered paper; they aren't a resolved
corrugated manufacturing cross-section.

The input recipe is whitelisted into a new object; unknown properties do not
become model code. Invalid numeric, openness, color and study inputs throw.

## Undoable geometry ownership

Geometry sessions are WeakMap-owned by the retained model root. Mesh objects,
materials, transforms, moving pivots, bones and animation bindings survive cuts;
the session replaces only BufferGeometry. It retains original geometries and
immutable before/after operations. Multi-mesh deletion validates and builds every
replacement before assigning any; partial failures dispose candidates and report
explicitly. Undo/redo restores references, new deletion releases abandoned redo,
and Reset restores originals without clearing paint/rig state. Root disposal
restores originals before ordinary cleanup and disposes edited/cache resources.
History targets twelve operations/64 MiB of edited geometry, keeps at least one
operation, and excludes original/current/cache overhead from a total-memory promise.

Removal validates complete triangle indices, draw ranges, matching attributes and
nonoverlapping material groups before allocation. Compaction copies raw typed-array
components, preserving normalized/interleaved attributes, UVs, normals, tangents,
skin weights/indices, morph attributes and relative-morph mode. Unsupported half-float
or GPU-buffer attributes reject explicitly. Empty geometry has zero-length attributes,
an empty box and finite zero-radius sphere. Internal inspection permits an editable
empty root; imports/exports remain strict. Export clones omit empty mesh payloads
without dropping child/bone hierarchy, filter deleted morph-weight tracks and retain
remaining clips. Visibility is not deletion. A box recipe cannot reproduce cuts.

Positional welding reconnects UV-split shared edges; smart traversal stops at
non-manifold edges, material boundaries when enabled, and both neighbor/seed normal
angles. Islands ignore angle/material stops. Grow/shrink use adjacency; invert is
the chosen mesh's complement, not a whole-model operation. No semantic recognition,
new triangle subdivision, hole capping or automatic rerigging is implemented.

Selection pauses pose/autorotation and excludes painting/light manipulation.
Lazy regular-Mesh proxies snapshot posed world-space vertices once; mirrored roots
reverse proxy winding and correct brush facing tests. Cached face AABBs prune brush
distance checks. A brush is a surface sphere, not exact visibility selection.
Gold helpers live outside the authored root and reuse fixed-capacity index buffers;
clear/deactivate disposes helpers, model/pose changes clear caches, and camera-only
orbit does no picking rebuild or shadow invalidation. Original conservative skin
envelopes remain safe for retained vertex subsets, though potentially oversized.

## Color and light

Color textures are explicitly sRGB; Three's working lighting space is linear.
Standard PBR materials use nonmetallic matte paper. The renderer outputs sRGB,
uses ACES filmic tone mapping and a moderate studio exposure; environment
illumination is generated locally using RoomEnvironment and PMREM.
Directional key/fill/rim lighting plus hemisphere fill keep the object legible.
Light direction rotates their group around the measured object center.

`StudioLighting` adds three labeled direction markers to that group, never the
authored root: each owns one merged six-sided-cylinder tripod/pole, two diffuser
meshes, one six-vertex line guide and one locally generated label sprite.
Four shared geometry pairs are allocated once; swapping shapes reuses them.
Defaults contain 372 fixture mesh triangles, nine meshes and 15 additional draw
calls including labels/guides. Fixtures use unlit materials and never cast or
receive shadows. Hidden fixtures draw nothing. No per-frame vertex rebuild,
new shadow light, downloaded texture, volumetric pass or runtime CDN is added.

TransformControls translates either a directional light or its actual target.
The diffuser quaternion and guide follow that source-to-target direction.
World-meter fields transform through the centered/scaled/rotated lighting group;
finite/range/coincidence validation happens before changes. Drags clamp bounds.
The camera is disabled only while dragging a handle; Escape, painting, model
switching and hidden fixtures detach editing. Passive fixture picking ignores
labels/guides and respects a nearer model intersection, so invisible lines do
not steal model selections. Normal fit excludes props; Frame lights explicitly
unions their bounds. PNG captures include visible fixtures; root-only GLB never does.

Master-off disables all three direct lights, hemisphere fill and scene environment
intensity, even after mood changes. Individual power/strength and ambient state
are retained independently. Unlit helpers and emissive model surfaces are not
illumination. Diffusers are illustrative geometry: the key's PCF shadow filter
radius varies, but no physical finite-area/cloth diffusion or distance attenuation
is simulated. Owned sets dispose shared fixture geometries/materials/textures;
TransformControls owns/disposes its helper separately before viewer teardown.

Viewer-only tone mapping/lighting isn't baked into the GLB. The theme changes
the interface/background, not the model's paper color.
The HTML starts dark, with its matching sun control and browser theme color.
Authored-human installation explicitly selects T-pose after creating its rig;
imported and restored sessions retain their distinct existing behavior.

## Inspection and scheduling

The camera orbits instead of rotating the authored root. Perspective fit uses
the complete model's bounding-sphere radius and the smaller horizontal/vertical
half-FOV. Articulated bounds are recomputed when flaps move; the floor and
light/shadow envelopes follow. Browser resize updates aspect and refits on
large aspect changes. Plane/grid aren't part of the measured object.

Frames are requested on changes; damping keeps requesting until settled and
automatic orbit is explicitly opt-in. Hidden tabs stop scheduling. Pixel
ratio is capped at2, shadow map1024. This is a resource budget, not a guarantee
of a particular frame rate on every machine.

Rig playback also keeps frames alive. Resuming playback/visibility resets the
clock; long frame deltas are capped. Pausing stops mixer advancement. Skin
bounding boxes/spheres refresh only when the pose changes, for rendering/picking.
`SkinBounds` builds a bind-space AABB per influencing bone once per retained mesh.
At pose changes it transforms those boxes with current bone matrices and the
mesh inverse bind, then unions them. Nonnegative normalized skin blends are
convex combinations, so their vertices stay inside that union. A small margin
covers floating-point weight/transform error, including translated mesh frames.
This replaces O(vertices x influences) CPU skinning each frame with O(used bones)
box transforms. Morph positions or non-convex/non-normalized weights use exact
current deformed-vertex boxes instead; they are not silently given unsafe bounds.
Precise geometry measurement still drives dimensions, fit and export validation.
A sampled
16-interval clip envelope with margin drives explicit camera fitting; the
bind-pose floor stays stable rather than following jumping hips. This is a
sampled envelope, not an analytical extremum/contact guarantee.

Picking uses pointer coordinates relative to the actual WebGL canvas and the
nearest ray intersection. The hit walks toward a declared inspectable owner;
selection draws a separate bounding helper, never changing exported material.
Initial part selection measures exact bounds once; pose changes update the
helper from conservative bounds. Camera-only changes do not scan its vertices.
The animated helper can be slightly larger than the precise surface envelope.
Arrow keys operate only when the viewer region is focused, not while typing.

Directional shadow depth is cached during camera-only inspection. Model changes,
poses/playback/scrubbing, light direction and wireframe explicitly invalidate it.
Animated frames still render fresh full-resolution shadows. Color-only lighting
changes reuse depth while updating illumination. No mesh decimation, map resizing,
pixel-ratio reduction or removal of PBR lighting/shadows implements this fix.

## Import/export boundary

GLB input must have a valid v2 header/length/JSON chunk, <=64 MiB, embedded
buffers/images and no required extensions. The loader decodes that binary
locally. No external URI is permitted. The previous root is replaced only
after a valid mesh/bounds result; out-of-order imports dispose stale results.
The local picker snapshots and clears its multiple-file selection, then decodes
files sequentially through the same per-file gate. Each successful file is
installed and retained as a distinct shelf entry; the last success stays active.
Only the batch's synchronous installation refreshes its expected import sequence.
An external selection/new batch cancels unfinished work, including stale decoded
roots, but not completed cards. Per-file errors use the visible report path;
the final batch status preserves every failed filename/reason rather than hiding
rejections behind a later success. Files are not merged or uploaded.

After successful local installation, `Viewer.thumbnail()` renders a96x96
model-only isometric snapshot with the existing renderer and independent light.
A temporary half-float target and standard OutputPass preserve the viewer's
ACES/sRGB conversion before RGBA8 readback and Canvas2D PNG encoding. The root
returns to its original scene/child order; camera/controls, render target and
shadow/clear state are preserved, and temporary targets/pass are disposed.
The retained entry owns the data URL, not exported root metadata. Shelf rebuilds
and switches reuse it without another renderer, animation loop or export capture.
Preview errors retain valid imports and use the aggregate visible warning path.

Import retains clips and validates bindings/skin containment before replacing
the previous root. A separate motion-source path permits animation-only GLBs.
Export uses SkeletonUtils.clone and explicit animation-target UUID rebinding,
not Object3D.clone for skinned hierarchy interchange. It writes binary/TRS.
Canvas images become embedded image payloads, with a 4096-pixel-per-side export
cap. This preserves the installed avatar's 4K map; larger inputs are resized.
Stage geometry never enters
that root. The selected export mode includes all clips or the current posed
skin without clips; JavaScript generation code is not serialized.
No Draco/KTX/Meshopt decoder, sculpting, scene
hierarchy editor or parametric Blender modifier conversion is included.

Built-in root replacement disposes unique geometries, materials and texture
resources, including imported image bitmaps. Local imports instead belong to
the application shelf: Viewer detaches their roots, pauses their mixers and
releases only viewer overlays. Their retained RigSession keeps edits, clips,
mapping and transport state. Reinstalling reuses that session without selecting
another clip or restoring bind. Inactive sessions cannot update the live UI.
Removal disposes the owned rig/asset once; active removal first switches to the box.
At pagehide, the shelf releases inactive assets and Viewer releases the active
one, with no shared-geometry clone used as a retained shelf entry.

The installed Urban Beat card uses that same retained-root ownership. It loads
the optional bundled URL lazily, checks the response and passes bytes through
the existing GLB gate. The shared import sequence discards/disposes a result
superseded by another selection. Loading failures use the ordinary visible
error path and preserve the current model. A cached installed entry is excluded
from removable file-picker rows; the count includes its one installed card
even before loading. Startup `#urban-beat` reloads the file, not browser storage.
There is no filesystem watcher, upload or general hashchange router.

The installed list also includes independent Studio, Assembled, Updated
Hoodie and Supplied Headphones entries, each with its own optional URL, retained root and session.
An empty startup fragment prefers Neck Clearance, Supplied Headphones, then Updated Hoodie,
then Assembled, when present,
loading asynchronously after installing
the usable box baseline. Explicit built-in or installed fragments take
precedence. Box selection writes `#box`, distinguishing intentional box
reload from root-default loading. Absent the assemblies/headset edition leaves root startup as the
box; a failed fetch reports an error without replacing the baseline.
Changing only a fragment on an already-open page does not route; shelf
buttons or a fresh navigation/reload perform selection. Installed asset
URLs are narrow optional globs; archived original inputs are not runtime imports.

Assembly fitting, full-body heat weights, garment weights and texture baking
are offline operations. Runtime receives ten standard PBR skinned surfaces
for Assembled, or twelve for the current Updated Hoodie,
and one 22-bone skeleton. The native master's hidden complete-body guide,
inspection camera and lights are deliberately outside the exported asset.
Removing covered body faces is dressed-model preparation, not runtime
visibility masking or a promise of collision-free cloth.
The updated hoodie preserves its already-horizontal sleeves: offline scale/
translation fits the source, then shared rig weights and portable maps are
built in a separate directory. Crease-aware face-graph propagation labels its
drawstrings rather than the rejected overlapping coordinate masks. Supplied
inputs are byte-verified private archive copies; earlier deliveries are not
overwritten by edition authoring or qualification.
The later waistband/headphone correction starts from a preserved native master.
It shrinks only the concealed upper cargo envelope, refreshes its normals,
and blends upper-thigh/waist weights to Hips so the running leg does not push
through the hem. Lower cargo geometry remains unchanged. Headphones have two
separate UV roles, a packed 2K/1K atlas and rigid Head skinning; their cap faces
are triangulated before explicit tangent export. A separate candidate is
qualified before deliberately replacing current deliveries. Recovery
directories were kept during fitting. Superseded builds were retired
after the latest named editions were checked against the release manifest.
Physical fit is a separate invariant from rigid Head following: both cushion
rims ray-trace the actual Body/Hair surface with 1.5mm compression. The shell
uses tilted planar chamfered caps; the widened segmented arch clears hair
without changing the supplied hair mesh. Browser regression independently
checks actual source/download contact and samples upper-band clearance;
native BVH checks complete upper cream-band/hair triangle intersections.
Animated contact rays restrict Body/Hair using bind-space head triangles,
excluding raised arms while still using the evaluated moving head surface.

The subsequent Supplied Headphones edition is independent, not a replacement
of that older master. Offline preparation reduces the supplied connected mesh,
keeps earcups rigid, fits the arch and tucks only contact-region hair. Nine
original roles retain exact geometry/weights/material fingerprints; their and
the hair's UVs and packed images match the preceding native master. Hair changes
are explicit: 2,855/22,454 vertices, maximum 93.09mm, protected front spikes
unchanged. The headset has two named PBR roles, embedded 2K/1K/512px atlases,
explicit tangents and rigid Head weights. Runtime still receives 12 surfaces,
one 22-bone rig and no fitting solver. Full Body-head/Hair BVHs check both
headset roles, not just sparse rays or bone following. Native reopen scopes
model meshes by their armature ownership, excluding Blender-created bone-display
helpers. That edition's actual browser animation export remains under the
then-50 MiB gate. The current 64 MiB boundary also accommodates the separate
full-detail facial edition without stripping tangents or deformation normals.

The optional installed file is now the weighted rigged derivative, not the
earlier unrigged colored edition. Its 22 named joints use the existing humanoid
mapping and receive the same six Ari clips as other compatible imports.
Because the installed file contains no clips, initial installation preserves
its source bind T-pose; cached reinstallation preserves the retained session.
Rigging and texture baking happen offline, not through an app-side auto-rigger.
Crease-weighted geodesic surface labels and interpolated winning-role fields
correct the earlier overlapping coordinate masks. Only the baked 4K image and
standard PBR materials enter runtime; no custom shader or semantic bake fields
are required by the GLB.

Final disposal also stops frame
requests, aborts event handlers, disconnects resize observation and releases
environment/render resources. Context loss surfaces a visible reload notice.

Non-retained rig replacement stops/uncaches its mixer and disposes deduplicated skeleton
bone textures. Temporary skeleton-aware clones share geometry/materials but
own skeleton state: release only clone skeleton resources, never the live
asset's shared geometry. [Rigging](RIGGING.md) specifies deformation, mapping
and retargeting mechanisms and limitations.

Bind recovery reconstructs joint world matrices as
`mesh.matrixWorld * inverse(mesh.bindMatrix) * inverse(boneInverse)`, then
converts parent-first to local TRS. An inverse bind alone is not necessarily a
world transform: GLBs may carry mesh-level unit/axis conversion, as the external
robot does. This distinction also preserves transformed model roots.

## Privacy and persistence

Surface paint sessions live in a WeakMap keyed by the exact authored/imported
root. The first edit clones its color image into an independent canvas and
TextureSource; materials sharing an atlas within that root share one edited
canvas. Other retained models do not. UV orientation follows the map's flipY.
Normal, roughness and alpha data are not repainted. Export embeds the current
canvas through the existing GLB path, never paint/history objects in userData.

At stroke start, posed world-space triangle positions are sampled. Barycentric
UV rasterization clips texels to triangles, a brush sphere and a facing filter,
with the stroke fixed to its starting material. Material fills rasterize only
that role's UV triangles. Shared texels remain shared; there is no per-texel
occlusion ray or geodesic guarantee. RAF-coalesced input and interpolation limit
event overhead. Capture-phase handlers prevent paint from also orbiting/picking.
Rig changes exit paint first; export/switch finishes a pending stroke.

History snapshots only touched 128-pixel tiles, with 12-operation/32-MiB limits
and at least one retained operation. Cancel rolls back; a new edit invalidates
redo; reset restores loaded colors. Root disposal signals release paint
canvases/history before ordinary texture disposal. Retained detachment does not.

Both optional installed editions have exact independent keys and retained roots.
Studio's offline planar cleanup/weighted normals and baked color/normal/
roughness images do not add a runtime shader, remesher or auto-rigger. Explicit
tangents accompany its normal map. Detail lighting is an opt-in viewer preset;
other presets restore their own light/exposure/environment values.

Reference previews are object URLs, not uploads; removing/unloading releases
them. The brief JSON contains image metadata only. Prompt/reference state,
theme and edits are session-only. Downloads are the explicit persistence path.
Model download errors and invalid inputs report visible messages.

The preview renderer parses local files; it is not a malicious-file sandbox.
The 64 MiB cap is not a decoded GPU-memory guarantee. Only open trusted models.
