# Your first room

Open [Model Room on GitHub Pages](https://zanark.github.io/ModelRoom/)
in a current browser with WebGL2. Open a family in the left pane or
enter a name in **Find a model**. Select a card to load the real model.
**All models** is an optional grid of the same families; opening it
doesn't discard edits. Share the address after a model opens;
the link opens the original file, not your current edits.

The library has 51 files. Original, fitted and animated models sit
together under their character family. The retired box and early studies
are not selectable. Sizes in the grid describe the decoded GLBs, not the
smaller network transfers. Website stage models
open in a paused rehearsal. Choose **Clips** to leave it. Stands and the
grid start hidden online and can be turned on from the toolbar.

Use [the setup steps](../README.md#open-the-room) for the complete
workbench or [the smaller checkout](../models/README.md#smaller-checkout)
to select individual characters. The model paths below refer to the
authoring workspace. In a clone, find editable files under `models`
at the paths in the [catalog](../models/catalog.json), not in `.local`.
Motion recordings, reference inputs and authoring receipts are not bundled.

## Take a model into Unity

Open **Export model > Download for Unity** for a Unity 6 / URP ZIP. Extract it,
merge its Assets folder into your Unity project, then choose
**Tools > Model Room > Set up Unity 6 URP import**. Confirm the official
glTFast dependency if missing. Drag the imported GLB prefab into your scene.
The ZIP includes textures, supported bones/clips/blend shapes and optional face
controls; it does not invent Humanoid retargeting or gameplay.
See [Unity guide](UNITY.md) for setup and qualification boundaries.

## Inspect a character

Open the loopback address printed by `npm run dev`. The center is a real WebGL
viewport. Drag to orbit; right-drag to pan; scroll to zoom. On touchscreens one
finger orbits and two fingers pan/pinch. Focus the viewport with Tab or click
its region, then use arrow keys, `+`/`-`, or `F` to fit.

The small T/F/R/B/L/U/3D controls select top/front/right/back/left/underside/
three-quarter views. They are **perspective** views, not orthographic engineering
drawings. Fit measures the entire articulated model, not just its closed body.
Bottom view turns off ground and grid so they cannot obscure the underside.

The toolbar toggles automatic camera orbit, reference grid and wireframe.
Automatic rotation is off at startup, including for reduced-motion users.
Capture saves the actual viewport as a PNG, not a vector or 3D file.
The interface starts in dark theme. The sun/moon control changes the current
page's theme; reloading returns to dark.
On the local server, Urban Beat / Neck Clearance is the default when
installed. Otherwise the first available model opens. An empty checkout
shows instructions to open a local GLB. The public homepage waits for
you to pick a model before downloading its mesh.

Large skinned models now reuse safe pose bounds and unchanged shadows while you
orbit. Full geometry, textures and animation are retained. The purple selection
box follows animated parts using a conservative envelope, so it may be slightly
larger than the surface. Paused scenes stop rendering after camera damping settles.
If performance remains poor, report the browser, viewport size and whether the
problem happens during orbit, animation or a paint stroke; the recorded local
60 FPS result is not a hardware-independent guarantee.

## TrickRoom Godot stage

### Joint fit

Open [the detailed fit](http://127.0.0.1:4173/#trickroommodelzanark-fit)
in a fresh tab. It is the fitted version of **Zanark / Detailed**, not Signature.
You can choose either edition inside **Zanark Detailed** on the shelf.
Each keeps its own edits while the page is open.
Switching ends the rehearsal. Open **Face expressions** again for the
new model's sliders. Download edits before reloading.

Imported GLBs are listed separately below the built-in families. An
import is not duplicated or automatically re-rigged.

1. Choose **Bring it to life > TrickRoom**. At **1.36 s** the palm should
   follow the forearm. Toggle **Joint map & face checks > Use raw Studio
   targets** to see why the old wave folded down. This pauses at the same
   time. Turn it off to go back to the adjusted motion.
2. Choose **Knee lifts and foot aim**. Compare **0 s** (right knee) with
   **3 s** (left knee). Orbit to the side and behind. The thigh should
   move under the waistband, not drag the back of the trousers up with it.
3. On [Ink Cuffs](http://127.0.0.1:4173/#zanark-ink-cuffs), check the hand
   inside the grey-edged opening from slightly above at **0.72 s** in the
   demo. Turn to the side for the cream shells, tan sliders and dark pads.
   At **2 s**, choose **Face** to see both eyes arch. Compare the
   [crayon](http://127.0.0.1:4173/#trickroommodelzanark-chibi-fit) and
   [cat](http://127.0.0.1:4173/#chibi-cat-fit) copies. **Clips > Ari / Wave**
   raises the other hand; the fitted chibis keep that elbow farther out.
4. Select [Ink Final](http://127.0.0.1:4173/#zanark-ink-final) for black
   hair with charcoal crayon strokes. It keeps the Ink Cuffs rig, headset
   and curves. [After Hours](https://zanark.github.io/ModelRoom/#zanark-ink-after-hours)
   keeps the black hair but replaces the hoodie with a loose charcoal tee
   over white sleeves. [Parkside](https://zanark.github.io/ModelRoom/#zanark-ink-parkside)
   wears an open black overshirt over a tucked white tee, olive cargos and
   white sneakers. They sit alongside Chibi Ink in the **Zanark Ink**
   family; select the edition you want.
5. On [Zanark / Detailed Ink Outline](https://zanark.github.io/ModelRoom/#trickroommodelzanark-ink-outline),
   choose **Face** at **2 s** in the demo. Turn around to see the graphite
   lines on the front and back locks. In **Full body**, the hoodie keeps its
   charcoal fill and only the edges and seams are sketched. This full-size
   copy pairs with the original detailed Zanark, not Chibi Ink.
6. On [Ink Round Hood](https://zanark.github.io/ModelRoom/#zanark-ink-drape-round),
   rotate behind the character and slightly above it to see the round opening
   and lining. Turn to either side to see how the hair frames the ear.
   [Ink Gathered Hood](https://zanark.github.io/ModelRoom/#zanark-ink-drape-ears)
   keeps the more gathered opening; [Ink Drape](https://zanark.github.io/ModelRoom/#zanark-ink-drape)
   has the rounded hood and keeps the headset. [Ink Hood Up](https://zanark.github.io/ModelRoom/#zanark-ink-hood-up)
   wears the hood rather than draping it. These are separate fitted copies
   of Chibi Ink, not switchable hood positions on the same actor.
   The three dropped hoods sit close against the sweatshirt even with the
   cloth preview off.
7. Open [Ink Cardboard](https://zanark.github.io/ModelRoom/#zanark-ink-cardboard)
   for a chibi whose **K and C are the eyes**. The original Chibi Ink
   headphones wrap over the lid and sit against the two sidewalls.
   Only the cardboard is pixelated. The outfit and cloth switches are
   unchanged. In **TrickRoom > Studio demo**, pause at **2 s** for `- -`.
   In **Every facial channel**, **0.5 s** shows `K -` and **1.5 s** shows
   `- C`. The left and right blink controls refer to the character's
   own sides. Rewind to open both eyes again.
8. For the same outfit and headphones with **no pixel finish**, choose
   [Ink Cardboard Sketch](https://zanark.github.io/ModelRoom/#zanark-ink-cardboard-sketch).
   Orbit above the rounded lid to see the tape and crayon edges. Try
   the same winks and blink: the letters and the tips of the dashes are
   rounded. Search **Ink Cardboard** to find both models in **Zanark Ink**.
   They keep separate edits and downloads.

**In the separate Godot app (authoring workspace only):** the neutral GLB cannot change Studio's
incoming targets. The fitted wave and knee exercise are also available
as local, scripted motion takes. They are separate from the GLB and
from the six Ari clips. To replay one:

1. Start the fitted stage GLB as described [below](#rehearse-and-download).
2. From `C:\devdesk\homedesk\ModelRoom\.local\joint-fit\Takes`, copy the
   matching **folder**, including `Motion.trtake`, into
   `C:\devdesk\homedesk\TrickRoom\.local\godot-recordings\Takes` without
   replacing any existing recording. For example, use
   `Joint fit - Detailed - Wave` for either detailed fit. The other
   labels are `Retro`, `Chibi Zanark` (Crayon or Ink Cuffs), `Chibi Cat`
   and `Signature`. Each has a `Wave` and a `Knees` take.
3. Press **O** on the stage, select the take and press **P**. **B**
   returns to the sender, including its original wave if the demo is
   running. A different rig needs its own recording. No camera is needed.

### Zanark Signature

Open [Zanark / Signature](http://127.0.0.1:4173/#zanark-signature) in a
fresh tab or choose its card. The full-body model starts with arms out.
Click **Stands** to hide the fixtures, or **Bring it to life > TrickRoom**
to lower the arms and try the demo. Pause at **0.72 s**, select **Face**
and orbit past the headphones. Switch to **Full body > Godot step test**
to watch the cargo pockets move with each knee.

The upright dark eyes, short stubble and uncovered chin follow the
turnaround. The jaw and cheeks move without a drawn mouth. This is a
new rig and wardrobe, not a changed copy of Expressions, Retro or Chibi.

- Editable master: `C:\devdesk\homedesk\ModelRoom\.local\zanark-signature\Zanark-Signature.blend`
- Stage model: `C:\devdesk\homedesk\ModelRoom\.local\zanark-signature\Zanark-Signature.glb`
- Turnaround: `C:\devdesk\homedesk\ModelRoom\.local\zanark-signature\Zanark-Signature.png`

The six Ari motions come from Model Room. To take them into Blender,
choose **Rig + all animation clips** and **Download model** instead of
the unedited stage file. [Construction and fit](BLENDER.md#zanark-signature).

### See the chibi copies

The three chibi cards are different models.
Select a card to switch without reloading, or open a link in a fresh tab.
Use **Stands** to hide the lighting fixtures without turning the lights off.

| Card | What to look for |
|---|---|
| [Zanark / Ink](http://127.0.0.1:4173/#trickroommodelzanark-chibi-ink) | Oversized solid black hoodie. Grey crayon follows the hood, drawstrings, shoulder seams, folded cuffs, pocket and hem. Turn around to see the back of the hood. |
| [Zanark / Chibi](http://127.0.0.1:4173/#trickroommodelzanark-chibi) | The earlier crayon texture runs through the whole figure, not just the outlines. |
| [Chibi Cat](http://127.0.0.1:4173/#chibi-cat) | Orange bob, glasses, amber eyes, sunshine hoodie and moving mouth. |

Try **Bring it to life > TrickRoom > Face**. The portrait includes the ears
or headphones. Use **Jaw, smile and wink** to compare: both Zanarks have
black dot eyes, no blush and no mouth. Their jaw and cheeks still deform.
The Ink edition uses an embedded emissive illustration so its flat fills
remain visible with the studio lights off. It is not a light-dependent
fabric material or a brush preset. Use the editable master for that artwork.

### Detailed and Retro copies

Start with [Zanark](http://127.0.0.1:4173/#trickroommodelzanark) or
[Zanark with a mouth](http://127.0.0.1:4173/#trickroommodelzanark-mouth).
These keep the detailed Expressions hair, headset and clothing. The two
[Retro](http://127.0.0.1:4173/#trickroommodelzanark-retro) and
[Retro Mouth](http://127.0.0.1:4173/#trickroommodelzanark-retro-mouth)
cards have a more angular silhouette. All four are independent local files.

### Rehearse and download

1. Choose **Bring it to life > TrickRoom** below the viewport. The Studio
   wave starts paused. Play, step at 1/30 second, slow down, loop or scrub.
   **Full body**, **Face** and **Skeleton** change your view, not the input.
2. Check turns, reach, wrist aim, knee lifts and foot aim. **Every mapped
   joint** cycles the mapped bones; **Individual joint sweep** lets you choose
   a joint, local axis and angle. These range exercises are not tracked clips.
3. On a stage-ready card, select
   **Godot step test** and press Play.
   Toggle **Jogger cloth** and compare from the side. Start at strength 1.
   Watch the pockets when a knee slows. This is the stage's **J** exercise
   and **C** spring, not the general knee-lift drill or a walking clip.
   Scrubbing resets the spring; use Play or Step to build up motion again.
   Missing legs suspend it. These controls require separate pants driven by
   both leg chains. The effect does not simulate fabric collisions.
   On the Ink hood models, choose **Torso sway** and turn on **Hoodie cloth**
   to see the torso fabric and dropped hood follow the body a little late.
   Each switch has its own strength. Turn them on separately or together.
   Cropped legs do not stop the hoodie, but losing the torso does. Neither
   effect is exported; the closer resting hood is already in the GLB.
4. Run **Every facial channel** or isolate a named control. Try **Jaw, smile
   and wink**. Without a mouth, the jaw and cheeks still move. Adjust the
   inspector's **Face expressions** or joint angles to pause on a combination.
   Playing or seeking samples the exercise again.
5. Try **Tracking loss and return**. Missing regions disappear; stale input
   intentionally hides the actor. **Clips** restores the previous paused pose.
   Switching models, editing surfaces, or exporting edits also ends the rehearsal.
   No test clip is added to your GLB.

Open **Joint map & face checks** for expected parents, alias-only matches,
missing channels and the number of meshes sharing a control. Other weighted
humanoids can use **Pose & rig > Humanoid mapping & motion transfer** to try
a preview. This does not rename, bind, or repair their bones. Unmapped rigs
can still exercise individual joints. A file with just a moving `TR_` shape
can rehearse that expression, but an unrigged object cannot play a body test.

On any of these cards, **Export model > TrickRoom stage** gives you
the clean, unedited GLB. Drop it on
`C:\devdesk\homedesk\TrickRoom\Start-Godot.cmd`, not the Studio Avatar picker.
Use **Download model** instead to keep edits or clips;
the stage ignores clips and edits can invalidate its contract. No camera is
needed for the built-in demo. [Rig details](RIGGING.md#trickroom-rehearsal)
and [qualification limits](VERIFICATION.md#trickroom-godot-stage).

## Load the TrickRoom Python-renderer character

Choose **TrickRoom-DemoModelRoom** on the shelf, or open
`http://127.0.0.1:4173/#trickroom-demomodelroom`.
In TrickRoom, load
`C:\devdesk\homedesk\ModelRoom\.local\urban-neck-trickroom\Urban-Beat-Neck-Clearance.glb`
with its default Profile 1; no mapping file is needed. Use
`C:\devdesk\homedesk\ModelRoom\.local\urban-neck-trickroom\Urban-Beat-Neck-Clearance-animated.glb`
for the version with six embedded Ari clips.

This is a separate 8814-triangle copy derived directly from the original
Neck Clearance master, not from PS1 and not a replacement of the original.
The original shelf entry and default still load the unchanged 514239-triangle model.
The copy uses smooth normals, canonical limb names, four-influence skinning,
two embedded 256px full-color linear-filtered textures, and real blink, gaze,
jaw, smile and brow targets. Its necessary geometry simplification does not
preserve every original polygon. The facial controls are simple deformations, not a
production facial-performance guarantee.

The original rejection concerns the embedded buffer's integer bound, not a
universal 1 MB file limit. Current inspected TrickRoom code caps that integer
at 10000000; the supplied screenshot reports 1000000. Prepared source/animated
buffers are 734240/961600 bytes, satisfying both. The documented 64 MiB
file budget does not bypass the implemented integer check.

Load the prepared GLB for interchange. The companion `.blend` is editable,
but arbitrary Blender re-export can recreate redundant texture records;
the preparation pipeline deduplicates those records explicitly.
Both prepared assets load in the actual target; owned Studio bind and scripted
demo output were inspected without opening a camera or modifying TrickRoom.

The separate **Urban Beat / PS1** shelf card retains the same character with
3968 triangles and pixel textures. Neither copy changes the earlier editions
or promises console-exact rasterization. Download edits before reloading.

## Use the original-detail expression copy

Choose **Urban Beat / Expressions**, or open
`http://127.0.0.1:4173/#urban-beat-expressions`.
This independent copy retains the original Neck Clearance body, hair, clothing,
headset, texture detail and neck fit. Only two small eyebrows are added:
four triangles, with no drawn mouth or mouth overlay.

Open **Face expressions** in the right settings panel. The twelve sliders
control separate blinks, four gaze directions, each eyebrow up/down, jaw opening
and a subtle cheek smile. Jaw/smile deform the existing skin; they do not draw a
mouth. **Reset expressions** clears these weights. Bind pose also restores the
rig's captured rest state. Shelf switching retains edits; downloading a GLB
preserves expression weights and the canonical 22-bone skeleton. These are
simple controls, not a production facial-performance or camera-tracking rig.

Source:
`C:\devdesk\homedesk\ModelRoom\.local\urban-neck-expressions\Urban-Beat-Expressions.glb`.
The source contains 514243 triangles and the six original full-resolution
embedded PBR images, including normal-map tangent frames. The **Studio Python
graphics importer** still rejects it on resource and material limits. The
separate Godot pose reader can read its rig, but reading a rig does not check
how the sleeves bend. Use the [stage copies](#trickroom-godot-stage) for the
revised fit. The original/default, simplified demo and PS1 are unchanged.

## Open and close settings

Settings headings start collapsed, including **Export model**. Click a heading,
or focus it with Tab and press Enter/Space, to open or close it. Desktop settings
have their own scrollbar; scrolling them does not move the model viewport.
The shelf and center also scroll independently to keep lower content reachable.
On tablet/phone widths, the settings stack below the viewer in normal page flow.
**About this model** and tool help contain the longer descriptions and limits;
active tool status and errors remain available with the relevant controls.

Removing the active imported model clears the workbench. The studio,
golden, cool and detail presets, light direction, ground, grid and theme
belong to the viewer, not the export. Click a visible surface or choose a
named part in **Explore the parts**. The purple bounds are an inspection
helper. **Clear selection** removes them.

## Move the photo-studio lights

Click **Frame lights** in the viewport toolbar to see the model and all three
labeled tripod stands. **Key** is the main light, **Fill** the softer front light,
and **Rim** the rear edge light. Thin lines show where each lamp aims.
Click a stand or choose it in **Photo studio / Light stand**.

Choose **Move lamp / stand** under Position controls, then drag an X/Y/Z arrow
or a plane handle. Choose **Aim diffuser** to move its target instead; the
diffuser turns to face it. The three fields edit world-space meter coordinates.
Lamps stay above the floor and coordinates are bounded to three model spans;
empty/nonfinite, out-of-range or coincident lamp/target values are rejected
visibly. Drag elsewhere to orbit. Escape returns to normal inspection.
Painting or switching models also ends light editing.

Each lamp offers a bare reflector, rectangular softbox, octagonal softbox or
umbrella, an individual power switch and 0-200% strength. **Rotate whole studio**
moves the entire arrangement around the model. The four existing moods change
colors/exposure without undoing individual power, positions or master-off.
**Reset stands & power** restores positions, targets, diffuser choices, strength,
power and the 35-degree whole-studio angle, not the selected mood.

Uncheck **All lights on** for complete direct/ambient/environment illumination
shutoff. **Ambient fill & reflections** separately controls surrounding room
illumination, not a fourth physical stand. Helper faces/labels and an imported
model's emissive materials can remain visible without lighting the model.
**Show stands & aim lines** hides only the markers; the actual lamps keep working.
The **Stands** toggle beside **Frame lights** does the same without opening
settings. Both controls stay synchronized; **Frame lights** shows the stands again.

These are minimal direction markers, not physically simulated cloth, area-light
diffusion or volumetric beams. The lamps remain efficient directional lights:
distance does not attenuate brightness, and diffuser choices adjust only the
key light's shadow filter radius. Fill/rim do not cast shadows.
Stands, guides and handles never enter model statistics, paint or GLB downloads.
PNG Capture includes visible markers; hide them for a clean model picture.
Studio changes are page-local and reset on reload.

## Bring an idea

Describe the subject, style, physical dimensions and movable parts in the brief.
Add up to six PNG/JPEG/WebP references, at most 10 MB each. They are browser-local
previews; removing one releases its object URL. **Save brief** downloads JSON:
your prompt, image metadata and current recipe. The original image bytes are
not included. Give the brief and original images to your coding agent.

Nothing is submitted to an AI or uploaded to a server. Reloading clears briefs,
references, imported files and edits. Download anything you want to retain.
The site does not watch your filesystem, send prompts to another session or
run arbitrary code pasted into a form.

## Remove model geometry

**Remove geometry** edits the active loaded model, including supported skinned
models. Choose a **Named mesh / part**, then **Select this whole part**, or use
**Select entire model**. Gold is a selection preview, not a deletion: inspect it
from several angles before **Delete selected triangles**.

For finer work, turn on **Select geometry on model** and choose a tool:

| Tool | What it selects |
|---|---|
| Whole part | The clicked mesh, including its disconnected pieces |
| Triangle | One existing triangle |
| Brush radius | A surface patch around the hit, with adjustable pixel radius |
| Smart patch / angle + material | Shared-edge neighbors within the angle threshold, optionally stopping at material boundaries |
| Connected island | The connected component, ignoring angle and material stops |

Ordinary clicking starts a new selection; **Shift adds**, **Ctrl/Cmd subtracts**.
Brush strokes stay on their starting mesh. Grow/Shrink add/remove one adjacency
layer without the smart angle/material filters. **Invert in this part** replaces
the selection with its complement in the chosen mesh, not the entire model.
Clear only clears the selection. Alt-drag or the viewport arrow keys orbit;
right-drag pans. Selection pauses animation and automatic rotation and ends
paint/light editing. Escape finishes selection; switching models preserves each
model's edits but clears its temporary posed picking cache.

With the viewport focused during selection, Delete/Backspace removes the selected
triangles. Ctrl/Cmd-Z undoes; Ctrl/Cmd-Shift-Z or Ctrl/Cmd-Y redoes. The buttons also
work outside viewport focus. **Reset loaded geometry** restores the geometry
originally loaded into this session and clears geometry history, without resetting
paint or rig state. Undo targets up to twelve deletion operations and 64 MiB of
edited history, retaining at least the newest operation even if it exceeds that
target. Original/current geometry and picking caches require additional memory.
Removing an entire model leaves an editable empty workspace with Undo/Reset;
Download model stays disabled until surfaces are restored.

Deletion really compacts vertices and faces in the edited GLB, not just visibility.
Remaining UVs, material roles, skin weights, bones and compatible animation/morph
attributes are retained. Empty mesh payloads are omitted from export without
removing their child transforms/bones. The gold overlay and studio are not exported.
Box construction-recipe export is disabled while cuts exist because its parameters
cannot reproduce them. Originals on disk are never rewritten; shelf switches retain
in-memory edits, but **download before reload** to keep them.

**Limits:** the smallest unit is an existing triangle, not a new arbitrary cut.
Smart selection is geometric, not semantic recognition of clothing/anatomy.
UV-split edges can reconnect, but disconnected or ambiguous non-manifold boundaries
do not bridge. A brush uses a world-space surface radius approximated from pixels,
not an exact screen-visible/X-ray mask; nearby hidden folds can be included.
Back-facing-neighbor selection is off by default; review from other views.
Cuts can leave open holes: no subdivision, sculpting, caps, automatic rerigging or
watertight reconstruction is implied. Unsupported geometry formats fail explicitly.
Large models incur a first-selection posed-cache cost; orbit does not rebuild it.

## Open a model

Choose **Open local .glb files**, then select one or several files in the picker
(Ctrl/Shift-click on desktop). Each file is a separate shelf model, not an
assembled scene; the last successfully opened file becomes active.
The limit is 64 MiB **per file**, including animation-source files. This allows
the full-detail expression edition's own animated download to be reloaded
without reducing texture or normal detail. Models requiring extensions/compression or external textures/
buffers are rejected explicitly. An import error leaves the previous model
usable; choosing a starter study returns to the procedural box.

Each successful import adds its own **On the shelf** card, including separate
imports with identical filenames. Click a card to return to that model without
losing its edits, saved/added clips, joint mapping, speed, loop setting or paused
timeline position. Switching away pauses playback; it does not resume by itself.
The small remove button frees that imported asset; removing the active one
returns to the box. A failed file does not stop other selected files; the status
identifies every rejected filename and reason. Choosing another shelf model,
starter or new file batch stops unfinished imports, while completed cards remain.
Failed or superseded imports do not add cards. Files are decoded one at a time;
large collections still consume memory for every retained model.

The image beside each imported filename is a model-only snapshot taken once
when it opens. Previews use independent lighting, even with all studio lights
off. They stay cached during switching, painting and animation, rather than
running another viewer. A preview failure shows **Preview unavailable** and a
visible warning without discarding the successfully opened model.

File-picker shelf entries live only in this page's memory, not IndexedDB or a filesystem
watcher. Reload clears them. Download each edited GLB you want to keep.

Imported models show their mesh parts. Box-specific controls and recipe export
are disabled. Supported embedded clips and morph animation are retained: choose
a clip in **Bring it to life**, then Play. Pause, scrub, step, change speed,
rewind or disable Loop for one-shot playback. Blender constraints/simulations
must be baked to portable animation first.

## The installed Urban Beat avatar

When its rigged asset is installed, **Urban Beat** appears above the
built-in studies. Select the card or open `/#urban-beat` directly. Switching
away and back retains its loaded root; reloading loads the installed file again.
It is not a removable file-picker import. Download before reload to retain edits.

The supplied mesh has charcoal clothing, olive trousers, brown hair, ivory
headphones and cream/taupe shoes, baked into one embedded 4096x4096 color image
with ten named PBR material roles. Recalculated smooth/sharp normals improve
shading without decimation, remeshing or moving the original vertices.
Its approximately 1.509 x 1.900 x 0.563 m bounds, centered source origin and
bind T-pose are preserved. Its 22-bone weighted humanoid now supports joint
editing and all six Ari motions: choose an `Ari / ...` clip, then Play.
It starts paused in the source T-pose. Hair/headphones follow Head; arms,
trousers and shoes follow the body rig. Hands move as a unit, without separate
finger or facial controls. Download **Rig + all animation clips** to retain
the six motions; the installed source itself stores the rig, not those clips.
Geometry-aware surface labels replace the earlier overlapping paint masks at
the headphones/hair, cargo cuffs/shoes and back hair/hood boundaries.
This is a finish of supplied geometry, not an exact-reference recreation.

The startup restore copies a missing shelf file from `models` into `.local`.
A direct Urban Beat URL without that asset reports an error and leaves the
ordinary workspace usable. Local production builds made with the asset
installed include it: do not publish those builds without separate permission.

### The independent Studio edition

The optional **Urban Beat / Studio** card (`/#urban-beat-studio`) is a separate
copy, not a replacement or a switch that mutates Urban Beat. It reduces
112,208 triangles to 102,580 using restrained planar cleanup, preserves the
22-bone body rig and adds baked 4K base color plus 2K normal/roughness maps.
Cotton/canvas weave, suede grain, matte ivory and rubber use portable standard
PBR materials. Geometry comes from the supplied model, not newly tailored
reference clothing. It starts paused in T-pose with the same six motions.
Choose **Detail** under Set the mood for a warm key/cool fill inspection setup;
that lighting remains in the viewer. The two editions retain independent paint
and pose state. Either or both cards can be absent on a selective checkout.

## The assembled character

**Urban Beat / Assembled** (`/#urban-beat-assembled`) combines four supplied
models rather than modifying either earlier Urban Beat edition: the body,
only the left/front hoodie, cargos and the pair of sneakers. Sleeves are
reshaped into T-pose, and garments are independently fitted to the body.
The hanging triangular underarm webs have been cut away and replaced with
closed rounded sleeve undersides. Colors/detail and rig weights were rebuilt;
the repair does not leave open mesh holes.
Covered body surfaces are omitted from the dressed export to prevent skin
and original boots protruding. The native authoring file retains the complete
weighted body as a hidden source guide; it is not missing from that master.

Ten named roles distinguish tan skin, chestnut hair, dark eyes, charcoal
cotton/cords, olive canvas and suede/rubber/laces/collar. A unique atlas embeds
4K color and 2K normal/roughness detail. Paint corrections and material fills
work as on the other textured editions. One 22-bone rig drives the exposed
body and all garments, with normalized weights and at most four influences.
The installed file starts paused in T-pose; the viewer adds six Ari motions.
Download **Rig + all animation clips** to retain those motions.

The character is approximately 1.917 m tall, in meters with Y up, front +Z
and the origin between the shoes on the floor. This is fitted source clothing,
not newly tailored topology or an exact reference reconstruction. Sleeves
remain baggy; there is no individual finger/facial rig, cloth simulation or
contact IK. Extreme poses may intersect. No headphones were supplied for
this four-part assembly, so none were added.

Open this model directly with `/#urban-beat-assembled` or choose it inside
**Urban Beat**. File-picker edits still require downloading before reload.
An unavailable model link leaves the workbench empty rather than
substituting a different character.

## The updated hoodie edition

**Urban Beat / Updated Hoodie** (`/#urban-beat-updated-hoodie`) keeps the older
Assembled model intact. It uses the complete new T-pose hoodie, fitted by scale
and translation without the old sleeve warp/cutters, with the same body,
cargos and sneakers. Charcoal cotton and ecru drawstrings are distinct roles;
surface-connected, crease-aware labels prevent the rejected mask's jagged
drawstring coloring. Standard embedded color/normal/roughness maps retain the
sculpted pocket, sleeve folds and cuffs.

This edition has its own paint/pose session, 22-bone rig and six Ari motions.
The cargo waistband is fitted inside the hoodie; a smooth upper-thigh weight
transition prevents the running leg from pushing through the hem. Geometry
below 0.80m is unchanged. Faceted cream headphones are adapted from the retained
authored design and supplied Cream Headphones Model Sheet, not a separately
supplied headphone GLB. Chamfered rectangular ivory caps, charcoal woven
cushions and a segmented padded band replace the earlier shape and finish.
Both cushion seat rims follow the actual head surface, with slight compression
instead of floating beside it; the visible cream band clears the hair. Their
shell and dark cushions follow Head and have separate paint roles:
**Headphones - cream shell** and **Headphones - dark cushions**.
The updated model has twelve surfaces. Garment/body maps remain 4K color/2K
detail; the smaller headphone atlas uses 2K color/1K detail.

It starts paused in T-pose and supports
the same color corrections and downloads. Explicit older links still win.
All six supplied original GLBs are copied unchanged to
`C:\devdesk\homedesk\ModelRoom\.local\source-models`; the adjacent source receipt
records actual paths, sizes and SHA256 values. These are ignored private files,
not repository assets or permission to publish them. Downloads stay untouched.
The same finger/facial/cloth/contact-IK and extreme-pose limits apply.
Lower-torso waistband clearance was measured in thirty samples across the six
motions, not certified for every frame or arbitrary pose. Relaxed sleeves can
still contact the trousers. The library keeps the current build of each
named shelf model, not the intermediate fit attempts.

## The supplied headphone edition

**Urban Beat / Supplied Headphones** (`/#urban-beat-supplied-headphones`) is a
separate character using the replacement headset mesh, not the preceding
authored headset. It is the root fallback when Neck Clearance is absent; older cards
and explicit links remain available.

The supplied earcups keep their rigid shape. The padded arch is fitted behind
the front spikes, with cushions seated against the sides and crown rather than
suspended beside the head. Only hair beneath contact areas is tucked inward:
2,855 of 22,454 vertices, with a maximum 93.09mm displacement on long concealed
spikes. This is a meaningful local hair adjustment, not an unchanged hairstyle.
The protected front spikes, hair topology/weights/UVs/maps and nine body, eye,
garment and shoe roles are retained.

**Supplied headphones - ivory shell** and **Supplied headphones - woven cushions**
are separate paintable surfaces. Embedded 2K color, 1K normal and 512px roughness
maps describe ivory shells and dark over-under fabric yarns. There is no custom
shader or runtime cloth simulation. The 12 surfaces retain one 22-bone rig and
six motions, starting paused in T-pose. Use **Rig + all animation clips** for
an animated GLB; all the existing paint, pose, inspection and export controls work.

Files are in
`C:\devdesk\homedesk\ModelRoom\.local\urban-supplied-headphones`.
The untouched replacement headset and four references are archived in
`C:\devdesk\homedesk\ModelRoom\.local\source-models\headphones`.
Native/source/export contact and sampled animation checks are technical evidence,
not exact reference likeness, every-frame collision certification or owner approval.
The existing facial/finger/cloth/contact-IK limits remain.

## The slightly extended-neck copy

**Urban Beat / Neck Clearance** (`/#urban-beat-neck-clearance`) copies the
existing Supplied Headphones edition, not the rejected supplied-head candidate.
Its existing neck is extended by **25 mm**, revealing a small neckline above
the hoodie. The original face, eyes, hair, ivory shells, woven cushions and
relative headset arrangement remain. Clothes and shoes are not reshaped.

It opens first at the root when installed; the previous Supplied Headphones
card and dedicated link still open the unchanged previous edition. The copy
has twelve surfaces, the same 22-bone rig and six available motions. Normal
painting, geometry tools and model-only exports work as on its source edition.
Download edits before reload.

The current native, neutral and animated interchange files are in
[the Neck Clearance folder](../models/urban-neck-clearance).
The rejected replacement-head card and its generated derivative files were
removed. Supplied originals remain archived, not deleted or publicly published.
Actual front/side inspection and thirty motion samples are technical evidence,
not owner aesthetic approval or an arbitrary-pose collision guarantee.

Every installed card now uses a pre-rendered 96x96 model image instead of a
star or music-note icon. The box has a real preview too. Images do not animate
or load other high-detail models. Imported cards retain their existing cached
live-model capture. Generate an installed preview when adding another edition;
do not create a runtime thumbnail renderer or preload every shelf model.

## Correct surface colors

On a supported textured model, open **Color corrections**, choose a brush
color, radius and opacity, then enable **Paint on model**. Left-drag paints the
hit surface rather than orbiting or selecting. The radius is a percentage of
the model's measured size. Alt-drag or right-drag and the wheel still navigate;
Esc exits painting. Painting pauses animation and automatic orbit. Changing
pose, clip or animation controls exits paint mode first.

For a broad change, choose **Material to recolor**, then **Recolor this
material**. This fills the role's UV triangles with the chosen color, at full
opacity. It replaces that base-color detail; normal and roughness maps remain.
Undo/Redo restores exact edited pixels. History keeps up to 12 operations and
32 MiB, retaining at least one operation even if it exceeds the budget.
**Reset paint & history** restores the image originally loaded for this model
and clears history; it is not undoable and does not restore a later download.

Edits/history survive switching shelf entries but **not reload**. Download the
GLB to keep its embedded painted image, rig and selected export mode. Reopening
that download makes its colors the new loaded baseline. There is no autosave,
upload or direct write back to the installed file.

Only untinted embedded UV0 base-color images up to 4096 pixels per side are
supported. Vertex colors, alternative UV channels, tiled/transformed UVs and
missing/mismatched/out-of-range UVs are unsupported; unsupported actions show
an explanation or error. Untextured models retain their ordinary controls.
Strokes stay in their starting material and restrict paint by posed surface
distance/facing, not a simple circle across the entire atlas. **Shared,
overlapping or mirrored UVs still share pixels**, including across roles.
Nearby same-role layers can also receive a stroke: this is not per-pixel
visibility or geodesic isolation. Use small strokes and Undo around seams.

## Pose and animate a character

Choose an installed character or open a rigged GLB. The original 22-bone Ari and
52-bone Zanark rigs are retained through their legacy direct links, not shelf
cards. Authored humans open paused in
**T-pose**, with no animation selected. Imported models keep their own initial
pose/clip behavior; returning to a retained import preserves its paused state.
Try the five pose
presets, enable the skeleton overlay, or select a joint and edit local XYZ
rotation offsets. Editing freezes the current pose. Name and save a pose to
append it as a constant animation clip. Download the animated GLB to retain it.

The six starter clips are idle, walk, run, wave, jump and dance. Nothing
auto-plays. A compatible imported humanoid receives Ari's six adapted motions
automatically, alongside its original clips. Choose `Ari / Walk`, for example.
The visible **Use Ari animations** button can reapply that library after you
review/change its joint mapping. Reapplying replaces the six reserved `Ari / ...`
entries rather than duplicating them; differently named original clips remain.

Unknown bone names need the selectors under **Humanoid mapping & motion transfer**,
then **Use Ari animations**. A model without a weighted skeleton needs rigging
in Blender first; this page does not auto-rig it. Independent major-joint
parenting is supported for shared motion; the older pose presets/direct starter
generator still require chained arms and legs. The same panel can transfer a
selected clip from another recognized humanoid GLB.
Missing/duplicate joints or conflicting target parenting are reported explicitly;
embedded original clips remain playable without mapping.

See [Rigging](RIGGING.md) for precise compatibility and transfer limits.
There is no foot IK, arbitrary-skeleton retargeting or facial control rig.
Zanark's finger joints can be edited locally, but the shared body motions do
not transfer finger animation from another rig.

## Take it into Blender

Use Download model, not Save construction recipe. See [the Blender guide](BLENDER.md).
The GLB preserves the current box pose, paper color, separate parts, embedded
textures and original authoring transforms. It doesn't include the room.
Browser export preserves textures up to 4096 pixels per side; larger images
are resized to that limit. The installed avatar retains its full 4K color map.

## Troubleshooting

- Graphics unavailable: use a current WebGL2-capable browser with graphics
  acceleration. A WebGL context loss is surfaced; reload to restore it.
- Port busy: choose another explicit loopback port or stop only your own server.
  The command does not silently take over another service.
- A model is black in Blender: switch to Material Preview or provide your own
  lights. Model Room intentionally does not export its studio.
- Underneath is hidden: use bottom view or disable ground and grid.
- Invalid dimension: enter 100-600 mm. Rejected edits restore the existing value.
- Imported model unsupported: export a plain, self-contained GLB without
  compression/required extensions first. Do not upload sensitive assets elsewhere
  to convert them unless you explicitly intend that disclosure.
