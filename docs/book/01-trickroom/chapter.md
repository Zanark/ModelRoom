# 01. Why a sleeve can twist on a rig that loads

Open a humanoid, pause its wave and look at the seam above the elbow.
The wrist can arrive in the right place while the sleeve turns inside out.
Which part of the system would you change?

This chapter follows one performance from a resting model to a displayed
frame and back. You need only the distinction between a **mesh**, the
surface you see, and a **joint**, a movable coordinate system. For the
buttons, follow [the stage walkthrough](../../USER-GUIDE.md#trickroom-godot-stage).
For a failing integration, jump to [isolating the layer](#isolating-the-layer)
or the [source register](#source-register).

```mermaid
flowchart TD
  A[Rest positions and parent axes] --> P{Which question?}
  P -->|Match Studio| R[Original solver targets]
  P -->|Inspect a gesture| N[Adjusted palm and leg motion]
  R --> B[Fit a synthetic observation to the rig]
  N --> B
  B --> C[Apply local rotations and facial controls]
  C --> D{Inputs tracked for that garment?}
  D -->|Yes| E[Advance its enabled spring]
  D -->|No| F[Restore its skin and mask unavailable regions]
  E --> G[View from any angle]
  F --> G
  G --> H[Exit and restore the paused model]
```

*MR01-F1. Only the rehearsal owns the changes between the resting rig and
the displayed frame. Moving the camera does not feed a new observation to
the performer. The stage download takes the original GLB instead of any
frame in this diagram.*

## From the wrist back to the shoulder

The **bind pose** is the reference that connects the skin to its skeleton.
An inverse bind matrix takes a point on the resting model into a joint's
space. Applying the joint's current world transform takes it back out, now
posed. A sleeve vertex near the elbow can mix the results of two joints.
That is why you must inspect the seam as well as the hand.

The arm on the model and the arm in a camera observation need not have the
same length. Model Room uses the observed wrist distance **as a fraction of
the observed arm length**. It applies this fraction to the authored lengths,
not to the vertex positions. That keeps a short stylized forearm short.

### MR01-W1. A measured reach

Consider an illustrative upper arm of 0.30 m and forearm of 0.25 m. The
observed hand is 80% of a fully extended arm away. The model should reach
`0.8 * (0.30 + 0.25) = 0.44 m`. The elbow lies on both a 0.30 m sphere
around the shoulder and a 0.25 m sphere around the wrist. Subtract the
two squared-distance equations. The elbow's distance **along** the reach
is `(0.30² - 0.25² + 0.44²) / (2 * 0.44) = 0.25125 m`. Its distance
**off** that line is `sqrt(0.30² - 0.25125²)`, about 0.164 m.

That still leaves a circle of solutions. The direction of the observed
bend selects a side. The solver uses an oriented plane to carry the upper
arm's twist, limits elbow flexion to 145 degrees in the adjusted preview
or 170 degrees with raw targets, and keeps joint translations from the
bind. There is no iterative search: two fixed-length segments take
constant work. A longer chain or a foot planted on a sloping floor would
be a different problem.

<a id="mr01-q1"></a>
**MR01-Q1.** Change the bind pose to a perfectly straight T. Can mirroring
the wrist targets alone guarantee mirrored sleeves? [Check your reasoning](#mr01-a1).

### MR01-W3. A correct answer to the wrong question

Open [the detailed fit](../../USER-GUIDE.md#joint-fit) and stop the demo
at 1.36 seconds. Switch **Use raw Studio targets** on and off. The wrist
reaches almost the same point. Why do the fingers change direction?

Call the wrist position `W`, the fingertip position `F` and the wave's
upward displacement `d`. Studio's scripted sample adds `d` to both
points. The new palm vector is `(F + d) - (W + d) = F - W`. It still
points down. A solver can match that vector perfectly while folding
the hand back across the raised arm.

For the adjusted exercise, take the resting vector from elbow to wrist,
rotate it by the solved forearm rotation, then add a small sideways
wave. Carry the hand's own resting orientation through
the same motion. This works even when local Y points out of a hand's
side. It also explains why relocating a wrist or adding fingers alone
would not fix the performance. The neutral model contains neither the
original observation nor the correction.

<a id="mr01-r3"></a>
**MR01-R3.** The hand now points up, but a chibi wave still shows only
fabric. How would you distinguish a sealed sleeve from a hand behind
the character's head? [Try changing one layer](#mr01-ar3).

## Who owns each motion?

The live stage receives parent-local rotations that already include rest.
The browser instead constructs world-space goals from synthetic vectors.
To reach the same result it applies the inverse of the **posed** parent's
world rotation to the desired child's world rotation, parent first. Applying
rest again would rotate some joints twice. The exact names, direct parents
and optional bones are listed in [the rig reference](../../RIGGING.md#trickroom-rehearsal).

A face control has another kind of ownership. A **morph** is a set of
changes to a mesh's resting vertices. A single name can identify changes
on several meshes. On the detailed pair the left blink has to move the
eye and the surrounding skin together. Looking up only the first hit leaves
an opening behind. A map from name to a list of mesh/target pairs makes
each update proportional to the number of bindings, not the vertex count.
The one-time check for empty targets does inspect vertex data.

Try **Studio demo** at **0.72 s**. The measured jaw and smile weights round
to **0.37** and **0.45** in the inspector. The mouthless model does not
acquire a line: its cheek and jaw are the visible result. On the mouth
edition, the extra surface follows those same two weights. Compare the
turned face, reset the expressions, then scrub again. Scrubbing samples
the exercise anew; it does not keyframe the manual correction.

### Why the outline moves with the hoodie

Compare [the two chibi finishes](../../USER-GUIDE.md#see-the-chibi-copies)
at the same instant. On the first Zanark the crayon strokes pass through
the fabric. On Ink the pocket interior is black; the grain belongs to its
grey edge. These are separate models, not two levels of scene brightness.

An outline around the outside and a seam across the middle need different
solutions. The outer edge is a slightly expanded copy of the surface with
the triangles facing inward. The camera sees the far side of that shell
only where it extends beyond the original. The sleeve carries its shell
on the same skin weights. Across the front, the pocket and shoulder lines
are painted into the garment's texture instead. A silhouette alone cannot
draw a pocket inside a solid shape.

The same distinction matters when recoloring one part. **Ink Final**
keeps the fitted Ink Cuffs model. The fringe and back of the hair have
their own color areas, but the crayon outline shares its pigment with
the trousers. Recoloring the dark pigment everywhere would change the
cargos too. The new copy moves only the hair outline's texture coordinates
to an unused strip and fills the hair black. The eyelid movement, joints
and sleeve openings do not need to be rebuilt.

### What to outline when the garment is already detailed

The [full-size Ink Outline](https://zanark.github.io/ModelRoom/#trickroommodelzanark-ink-outline)
starts with a textured fitted hoodie, not the chibi's black fill. A
reversed copy of every fold drew pale slivers where its triangles poked
through. Rebuilding the outline as a rounded, simplified shell left the
visible PBR cloth untouched. The shell follows nearby cloth weights.
Thin ribbons on the pocket, hem and neckline draw the seams that the
silhouette cannot reach.

<img src="../../images/gallery/detailed-ink-outline.png" width="420" alt="The same full-size Zanark in a wave and a close portrait with pencilled black locks.">

*MR01-F5. Two January 1 browser captures. On the right each grey mark
belongs to a lock or its edge. On the left the line across the pocket
is intentional; the flat area around it is not speckled.*

The drawn marks inside the hair are ribbons too. For each point on both
sides of a stroke, project from a chosen view to the nearest visible
hair triangle. Use the hit's triangle coordinates to blend its skin
weights and lift the mark just off the surface. Two consecutive points
can hit different locks, despite being close on the screen. An early
ribbon jumped the gap and drew a line across the forehead. Compare
depth across and along the proposed ribbon, then check its midpoint
against the hair. Break the line where it cannot stay on the surface.
Hold the camera fixed and hide just those ribbons: the interior marks
should go away while the silhouette and black hair remain.

<a id="mr01-r5"></a>
**MR01-R5.** Two cuts have 27 meshes. One reaches the native stage, the
other stops at a resource check. Would merging two draw calls or making
the gallery transfer smaller resolve it? [Trace the budget](#mr01-ar5).

### A different opening can have the same size

Orbit behind [Ink Round Hood](https://zanark.github.io/ModelRoom/#zanark-ink-drape-round)
and [Ink Gathered Hood](https://zanark.github.io/ModelRoom/#zanark-ink-drape-ears).
The round one has a broad oval lip; the gathered one pinches more toward
the bottom. Matching a bounding box did not reproduce the earlier outline.
Restoring its rounded cross-sections did. The opening still turns back
into a lining and the fit around the neck stays intact.

The headset shell and cushions are separate skinned surfaces that carry
their own crayon edges. Both need to go in the headset-free versions.
An ear that looks plausible from the front can still sit too far forward.
Compare the earpad and the ear from the same side view. The revised ear
uses the inner cushion's footprint, not its thickness. The side lock
and its graphite edge tuck inward together around that footprint. A
thin warm rim makes the ear readable against nearby skin without
repainting either the face or the atlas.

<img src="../../images/gallery/ink-earcup-fit.png" width="420" alt="Profile of an ear framed by the dark side lock, beside an elevated rear view of the same round hood on the headset-equipped Drape.">

*MR01-F6. Browser captures from the January 2 ear correction, before the
back fit. Compare the clear ear at the temple and the open lining.*

The ears, creases and hair follow the Head joint. The dropped hood uses
torso weights. In a head turn, the ears should turn with the hair while
the hood remains attached to the shoulders. Inspect the face from both
profiles: an ear hidden by a lock in one view is not proof that its mesh
is missing.

<a id="mr01-r6"></a>
**MR01-R6.** The ear is visible when viewed head-on, then disappears
when the character turns. What distinguishes hair occlusion from an
incorrect ear weight? [Check the attachment](#mr01-ar6).

### MR01-W4. Moving the hanging cloth without moving the collar

The round opening looked right from above, yet daylight still showed
through underneath. Rotating the entire hood would also rotate the
collar attachment. Moving the whole surface forward by one amount
would push the part that was already close through the sweatshirt.

<img src="../../images/gallery/ink-hood-contact.png" width="620" alt="Matched side views of the original floating round hood and the fitted hood sitting against the sweatshirt.">

*MR01-F7. Same view and pose in Edge, before and after the back fit.
The lip, heavy folds and ear stay; daylight under the fabric goes away.*

Take a horizontal slice through the triangles at 0.53 m. In the central
320 mm band, compare the rearmost sweatshirt depth with the part of
the hood closest to the back. Fit a small clearance instead of making
the two surfaces exactly coincident. Samples across the back give a
smooth forward shift that fades to zero at 0.784 m. Carry the hollow
shell and each outline, gather and seam by that same height-dependent
shift, and correct the normals. The vertices keep their height and
width. The model's existing joints and weights do not change.

Now play **Torso sway** once with **Hoodie cloth** off and again with it
on. The first run already has the new fit. In the second, a damped
offset lets the hem lag as the torso changes direction. The browser
composes a shear into temporary inverse binds; it does not drag Chest
and the head along with the fabric. The loose hood can lift away from
the fitted back but its spring cannot drive it forward beyond that
rest position. This bound is cheaper than triangle collisions and
does not guarantee contact at arbitrary poses.

<a id="mr01-r7"></a>
**MR01-R7.** Enable both garments, then seek to 3.25 s in **Tracking loss
and return**. Why does only one spring wait? If the stage download
opened with both switches off, should the old gap reappear?
[Separate tracking, preview and asset](#mr01-ar7).

### MR01-W5. How do two letters blink?

[Ink Cardboard](https://zanark.github.io/ModelRoom/#zanark-ink-cardboard)
wears a carton, but the two letters on its front are eyes. Try **Every
facial channel** at 0.5 s. The C closes, not the K: the character's
left is your right. At 1.5 s the K closes instead. Now pause **Studio
demo** at 2 s. Both eyes should be solid horizontal dashes, even though
the face is turned and other signals are active.

<img src="../../images/gallery/ink-cardboard.png" width="620" alt="A front view of Ink Cardboard and a close-up of the Chibi Ink band crossing the lid, beside a K wink and the two closed dashes.">

*MR01-F8. January 2 Edge captures. Left: open eyes. Center: the original
crayon outline and cushion beside the pixelated paper. Right: a wink
and a full blink. The carton itself never scrunches up.*

The first, smooth replacement headphones fit the measurements but lost
the Chibi Ink design. The original and the later fitted Ink headset
share triangle indices and positions, **not** their texture coordinates
or colors. Keep the original Chibi Ink texture and UVs for the cups,
padding and outlines. Rotate each sloped cup as a unit onto a flat wall.
Above the hinge, blend the change back into the curved arch. Apply the
same slight tilt to the carton and headset before binding both to Head.
The separate wardrobe map stays untouched. A nearest-neighbor sampler
belongs only to the paper, with a 32-cell grain under the fine marks.

Squash a C vertically and the result is still a little C. Instead, scan
each of the 15 rows of a letter. Give every uninterrupted run of ink a
quad. In the closed shape, that row becomes a 3 mm slice of a 230 mm
dash. If the row has two runs, give them adjoining 115 mm halves. If
it has one, give it the full width. The 15 slices meet to make a filled
45 mm bar. This takes one pass over the bitmap and two triangles per run.
The blink target stores just the move from each original corner to its
closed position. Gaze, brows, smile and jaw translate whole eyes so the
strips stay together when signals mix. The GLB carries the result, not
a special shader or an animation pasted over the viewer.

<a id="mr01-r8"></a>
**MR01-R8.** A neutral render is correct, but a head turn leaves the
headband behind. Would changing the sampler or the print targets fix
it? [Check which object owns the movement](#mr01-ar8).

### MR01-W6. Same headset, softer paper

Compare [Ink Cardboard Sketch](https://zanark.github.io/ModelRoom/#zanark-ink-cardboard-sketch)
with the pixel carton. Turning on linear texture filtering alone would
blur the squares but leave the stepped letter shapes and hard corners.
Instead, round the corners of each horizontal ring and shrink the corner
radii as the wall rolls into the lid. Keep the middle of each side flat:
that is where the headphone pad needs to sit.

<img src="../../images/gallery/ink-cardboard-sketch.png" width="620" alt="The all-Ink carton has hand-drawn arrows, torn tape, round corners and pen-shaped letters that blink into rounded dashes.">

*MR01-F9. Edge captures of the Sketch edition. The raised view shows
the light tape underneath the original headphone arch. In the two right
views the C closes first, then the K.*

The fill is quiet. A second, slightly larger, inward-facing shell draws
the outline; the wax texture breaks up the pencil marks rather than
covering the face. The first attempt looked right from the front but
showed a dark patch instead of tape when viewed from above. Connecting
every lid triangle to the same wavy corner had turned some triangles
outward. Joining the boundary edges to the center instead gives each
triangle an unambiguous inside. Check the direction of every cap triangle,
then look at the actual lid.

The two editions share expression names, not letter shapes. Sketch draws
round-tipped pen paths, samples their horizontal runs and joins adjacent
rows along the curve. When the eye closes, each strip narrows toward
the top and bottom of a round-ended dash.

<a id="mr01-r9"></a>
**MR01-R9.** The square-ended blink filled its whole bounding rectangle.
Should the new one pass that exact area test? [Allow for the end caps](#mr01-ar9).

### Why two sleeves need two edges

Open [Ink After Hours](https://zanark.github.io/ModelRoom/#zanark-ink-after-hours)
and look along the forearm. Repainting half a sleeve white would change
its colour. It would not give the grey tee an opening of its own.

<img src="../../images/gallery/after-hours.png" width="225" alt="The loose short charcoal sleeve ends above a narrower long white sleeve and a visible mitten.">

*MR01-F3. January 1, a paused browser rehearsal. Compare the two widths
on the lowered arm, then follow the raised arm to the wrist.*

The short sleeve turns inward near 418 mm from the centre. The white
layer starts inside it at 300 mm. The overlap matters: the elbow turns
at 408 mm, right beside the opening. Both layers blend onto the forearm
over the same interval. Their outline copies inherit the very same
weights, so the pencil edge follows the cloth instead of floating away.
The final white band turns back inside before the centre of the hand.

<img src="../../images/gallery/parkside.png" width="225" alt="Ink Parkside wearing a black button shirt with an opening that reveals the tucked-in white tee.">

*MR01-F4. Parkside in the January 1 browser rehearsal. Unlike the
short sleeve above, the opening continues from collar to hem.*

To cut this shirt, start each horizontal ring a little to the side of
the chest centre. Stop on the opposite side instead of closing the ring.
For a circular cross-section with half-width `r` and desired half-gap
`g`, the starting angle is `asin(g / r)`. At 618 mm the pattern uses
`r = 280` and `g = 77`, so the gap is 154 mm. Join each front edge to
its own lining. Connecting the two edges to each other would seal the
opening. The pockets use the same changing cross-section so their backs
follow the shirt. Hide the tee: the white centre should disappear, but
the black panels must not change colour.

<a id="mr01-r4"></a>
**MR01-R4.** The picture is right but the stage rejects the download.
The gallery fetches a smaller file than the one on your disk. Should
you change the sleeve mesh? [Check the boundary first](#mr01-ar4).

<a id="mr01-q3"></a>
**MR01-Q3.** The pocket looks grey in a front view. Is the black fill
wrong? Predict what happens if the sampled rectangle straddles its top
seam. [Compare the actual failure](#mr01-a3).

### The second motion at the knee

First watch the ordinary **Knee lifts and foot aim** drill from behind.
On the original detailed figure both thighs began at the same height as
the pelvis control. On the fitted copy the pivot is 107 mm lower than
that old hinge and 24 mm closer to the middle on each side. The center
seam stays with the pelvis as the thigh swings underneath. A stable
waist and moving knee are separate requirements. Check a patch at the
back of the trousers as well as the height of the knee.

The **Godot step test** changes the local thigh and shin angles. **Jogger cloth**
changes neither. It follows a point between knee and ankle, takes away
motion along the leg, then integrates a damped offset. A fold can keep
moving for a moment as the knee slows. A separate pair of inverse binds
per leg makes that offset strongest at the knee and zero at the hip and
ankle centers. The shoes keep the ordinary skeleton.

To see the difference, play from zero with cloth off and repeat with it on.
At 0.4 s the left knee reaches its peak; at 1.2 s the right does. Watch a
pocket edge near the reversal, not the height of the shoe. Scrubbing straight
to a time is not equivalent to playing up to it: a spring has a history.
The preview deliberately discards that history on seek rather than inventing
the missing movements.

<a id="mr01-r1"></a>
**MR01-R1.** A cropped shot still includes both thighs but loses the shins.
Should the previous cloth offset remain until tracking returns? What should
be visible after **Clips**? [Try the changed condition](#mr01-ar1).

## A new character, not a resized rig

Open [Zanark / Signature](../../USER-GUIDE.md#zanark-signature). Look
along the outside of one thigh and lift the knee. How can a pocket
follow every step and still be unattached?

A **skin weight** says which joint moves a point. It says nothing about
where that point started. The first pocket sat on a plane beside the leg.
From the front, it covered the right patch of trousers. From an angle
there was daylight between the layers. Giving that plane more accurate
thigh weights would only move the gap more faithfully.

```mermaid
flowchart TD
  A[Height and position around the leg] --> B[Evaluate the curved trouser section]
  B --> C[Leg surface]
  B --> D[Inset backing and raised pocket face]
  C --> E[Blend hip, thigh and shin weights]
  D --> E
  E --> F[Inspect from the side at rest and during a step]
```

*MR01-F2. Both layers use the same shape function before posing. The
back of the pocket enters the cloth slightly; its outer face and flap
stand proud. These are modeled layers, not a sewing simulation.*

### MR01-W2. Where two legs become one waist

A **ring** is an ordered circuit of points. To build a tube, connect
corresponding points on two rings, wrapping the last edge back to the
first. That costs one quad per edge per step. The number of edges has to
match. Now try connecting two 48-edge trouser legs to one 72-edge waist.

At the top of each leg, reserve 12 inner edges for the join between
the legs. The remaining 36 edges run from the front center around the
outside to the back center. Combine those two outer paths, reversing
one so the circuit continues around the body. The result has
`2 * (48 - 12) = 72` edges. The inner paths use the **same 13 vertex
IDs**, not two lists of coordinates that happen to coincide. One
vertex can only have one set of weights. That keeps the seam together
as the thighs rotate in opposite directions.

The head has a different fit problem. Its outer headset shell must
clear the hair, but each cushion needs contact. A triangle intersection
test between the *whole* headset and the head cannot distinguish the
two. Signature reserves a path between the front and rear locks, then
checks the rigid shell separately from the soft lining. Finally, rotate
Head and compare evaluated headset points to their expected rigid
positions. The contact test answers **where**; the rotation test answers
**what follows**.

<a id="mr01-r2"></a>
**MR01-R2.** Make each leg ring 56 edges without changing the 72-edge
waist. How many inner edges and shared vertex IDs are needed? What
should you check if the leg now looks right but the pocket drifts?
[Try the changed pattern](#mr01-ar2).

## Isolating the layer

First match the **file**. The original Expressions model, the detailed stage
pair and the Retro pair are different assets. A similarly named browser
export may include edits and six clips. For comparison, the downloaded
stage file and the native receipt must have the same SHA-256.

Then match the **time and input**. Turn on **Use raw Studio targets** to
compare with the sender. For the corrected movement use the matching
recorded take instead. Compare the joint rotations for the same
frame, remembering that a quaternion and its negative represent the same
rotation. If they agree, inspect the garment's actual inverse binds. If
those agree too, compare rendered views at the same angle with one variable
changed. A nonzero weight is not evidence that a target moved visible
pixels. A different camera is not evidence that it did.

<a id="mr01-q2"></a>
**MR01-Q2.** A blink slider reads 1. The eye closes, but a bright point
remains. What observation would distinguish a missed carrier from bad
lighting? [Compare an investigation](#mr01-a2).

## Explanations

<a id="mr01-a1"></a>
**MR01-A1.** No. Parallel resting segments have a zero cross product.
The solver needs a fallback plane, and the same world direction need not
mean the same anatomical side for mirrored arms. In the initial demo,
one upper arm rotated about 180 degrees from bind and the other about 57.
With small mirrored rest bends the detailed pair measured about 92.74
degrees on each side at the opening sample. That is a rotation difference,
not the elbow's flexion angle. Compare both sleeves under motion before
changing the weights. [Return to Q1](#mr01-q1).

<a id="mr01-ar1"></a>
**MR01-AR1.** No. Without the shins there is no measured segment for the
spring. Discard the temporary skin and its history. The mixed body surface
needs a finer decision than showing or hiding the entire mesh: look up
each corner's strongest skin slot, then its bone and role. Model Room keeps
a triangle only when all three corners qualify. Leaving the preview restores
the original geometry, skin and previous paused pose. [Return to R1](#mr01-r1).

<a id="mr01-a2"></a>
**MR01-A2.** Hold the lighting and view fixed. List every binding, inspect
each target's vertex displacement at 0 and 1, then compare the rendered
blink and the reset to neutral. A highlight mesh that remains stationary
while the eye shrinks is a geometry or binding problem. If every surface
moves correctly, repeat under a changed light to isolate a reflection.
Neither a slider value nor a single still decides that question.
[Return to Q2](#mr01-q2).

<a id="mr01-ar3"></a>
**MR01-AR3.** Hold the time and camera fixed. Render once with the
mittens and once without them. If removing a mitten changes no pixels,
it was not visible. Orbit or isolate the occluding surface to find out
why. Ink needed a real opening in both the fabric and its outline.
But in **Ari / Wave** even the open sleeve put the other hand behind
the head. Moving the elbow outward, not enlarging the opening again,
revealed it. Repeat at both extremes and check the **Waving** preset
as well. [Return to R3](#mr01-r3).

<a id="mr01-a3"></a>
**MR01-A3.** Grey can be correct at the boundary. In a first browser
measurement the rectangle included a row of the collar. Instead, project
two landmarks from the neutral rig: the pocket center at about 0.50 m and
its upper seam at 0.586 m. The first should be solid black. The second
should have multiple grey values with almost equal red, green and blue.
An entirely black image would pass only the first test. Turn the model to
check the outer shell separately. [Return to Q3](#mr01-q3).

<a id="mr01-ar2"></a>
**MR01-AR2.** Keep 36 outer edges on each leg. That leaves `56 - 36 = 20`
inner edges and 21 shared points including the two ends. This is a
design exercise, not a second exported model. Re-map the old section
indices as angles before evaluating the pocket; index 16 is not the
same fraction of a 56-point ring. Inspect the backing edge-on in bind
pose. If the gap appears only under motion, compare the weight fields
and check that the pocket participates in the garment's temporary
skin, not just the same skeleton. [Return to R2](#mr01-r2).

<a id="mr01-ar4"></a>
**MR01-AR4.** Compare the downloaded bytes to the GLB in the catalog,
not to the network transfer. The Pages viewer restores a bounded gzip
stream, checks length and SHA-256, then gives the same bytes to the
viewer and the stage download. Saving the compressed stream with a
`.glb` extension does not make a model. If the downloaded GLB matches,
look at the target's rig requirements instead. [Return to R4](#mr01-r4).

<a id="mr01-ar5"></a>
**MR01-AR5.** Neither necessarily changes the number of array elements
the stage has to read. It sums the **count** of every accessor, including
indices and morph targets. The first visually clean file had 6,558,335
samples against a limit of 6,000,000. Its ordinary six-clip export also
exceeded Model Room's separate 64 MiB input limit. Coarsening only the
new cargo, shoe and hoodie outlines brought the stage to 5,897,320
samples. The hair ribbons and the donor's 515,461 triangles did not
change. Compare the neutral download and the reimportable animated file
separately. [Return to R5](#mr01-r5).

<a id="mr01-ar6"></a>
**MR01-AR6.** Keep the head pose fixed and move the camera toward the
side. If the ear reappears in its expected place under the lock, it was
occluded. Then hold the view fixed and turn the head: the ear and its
inner lines should move with the Head joint, not slide or rotate with
the torso. Check the actual bind if they separate. [Return to R6](#mr01-r6).

<a id="mr01-ar7"></a>
**MR01-AR7.** The crop still drives the torso but removes the lower-leg
segment used by the jogger spring. At 4.25 s the face-only frame removes
the torso too. Scrubbing resets both springs; playing forward develops
new offsets only where there is tracking. The stage GLB has the new
resting vertices; neither temporary spring lives inside it.
[Return to R7](#mr01-r7).

<a id="mr01-ar8"></a>
**MR01-AR8.** No. A sampler defines how a texture looks, and a target
defines how the print changes within the face panel. Project a point
from each rigid part into Head space before and after the turn. If the
coordinates change, look at that part's bone slot and inverse bind.
If they agree but the band floats in both views, check its fit at rest.
[Return to R8](#mr01-r8).

<a id="mr01-ar9"></a>
**MR01-AR9.** No. A dash of height `h` and width `w` has a straight
middle of length `w - h`. Its two ends make one circle of diameter `h`.
Divide the resulting area by `w * h`: the filled fraction is
`1 - (1 - pi/4) * h/w`. For 228 by 44 mm, expect about 96%, not 100%.
Measure in the carton plane so a tilted head does not change the result.
[Return to R9](#mr01-r9).

## Source register

First teaching chapter, with garment updates through **2027-01-02**. IDs below are
local SHA-256 prefixes, not commit IDs. They identify the sources reviewed
for this chapter, not a frozen book edition. The [model archive](../../../models/README.md)
includes the current editions but not the raw references or motion captures.

| ID | Location and reviewed mechanism | Scope |
|---|---|---|
| MR01-S1 | [Authoring](../../../scripts/author-trickroom-zanark.py) `prepare`, `detailed`, `export` (`e228b9520b1a`) | Source identity, joint layout and separate copies |
| MR01-S2 | [Motion](../../../src/rig/trickroom-motion.js) `solveLimb`, `stagePose`, `demoFace` (`41ea7bf9e57c`) | MR01-W1, W3 and Q1; raw versus adjusted observations and the separate torso-sway drill |
| MR01-S3 | [Rehearsal](../../../src/rig/trickroom.js) `stageProfile`, `skinRegions`, `setRaw`, `apply`, `dispose` (`38a764b1149c`) | MR01-F1, R1, Q2 and R7; mapped roles, switching, temporary masks and independent garment lifetimes |
| MR01-S4 | [Joggers](../../../src/rig/trickroom-joggers.js) `step`, `simulate`, `bend` (`f32cbbe00393`) | R1; two damped offsets rather than a fabric simulation |
| MR01-S5 | [Native actor exercise](../../../tests/godot/rehearsal.gd) (`f87f1b46fc16`) and [browser comparison](../../../tests/browser/trickroom.spec.mjs) (`366230327a63`) | Raw rotation, bind and weight comparisons; posed seat, mitten visibility, blink, portrait, layered outfits, isolated graphite and reversible cloth checks |
| MR01-S6 | [Chibi copies](../../../scripts/author-trickroom-chibi.py) `zanark_copy`, `ink_copy` (`88f542589fdd`) | Distinct masters and the same refitted skeleton |
| MR01-S7 | [Illustration](../../../scripts/chibi_ink.py) `outline`, `hoodie_ink` (`836ae3ac3d64`) | Q3; physical contour and textured seams, not a screen effect |
| MR01-S8 | [Pattern](../../../scripts/signature/wardrobe.py) `trouser`, `patch_pocket`, `cargos` (`b373118c48cf`) and [surface](../../../scripts/signature/surface.py) `stitch` (`c9e4756353f3`) | F2, W2 and R2; the actual 48-point pattern and its shared seam |
| MR01-S9 | [Portrait](../../../scripts/signature/portrait.py) `band_slot`, `haircut`, `headset` (`0c963e8dd782`) and [builder](../../../scripts/author-zanark-signature.py) `skeleton`, `check_headset` (`ffcae26a0999`) | New rest rig and separate cushion and shell checks; [Signature evidence](../../VERIFICATION.md#zanark-signature) |
| MR01-S10 | [Rest frames](../../../scripts/joint_fit/asset.py) `set_binds` (`046c4f28d97f`), [trousers](../../../scripts/joint_fit/body.py) `seat`, `fit` (`26cf9cc108ea`) and [hands](../../../scripts/joint_fit/hands.py) `fingers` (`1dd77f5c2d7c`) | MR01-W3 and the knee; authored measurements, not population norms |
| MR01-S11 | [Cuffs](../../../scripts/author-zanark-ink-cuffs.py) `fit` (`e56abbcf270b`), [lids](../../../scripts/joint_fit/chibi.py) `curve_lids` (`f83cb09ce880`) and [Wave](../../../src/rig/humanoid.js) `motion` (`36db8890e8d8`) | MR01-R3; material opening versus an occluded pose |
| MR01-S12 | [Ink Final](../../../scripts/author-ink-final.py) `black_hair` (`d8ab0d3a324c`) | Separate the hair silhouette from the shared trouser pigment |
| MR01-S13 | [Layered cut](../../../scripts/author-ink-after-hours.py) `section`, `outfit` (`8c014b575057`) and [web decoder](../../../src/pages/unpack.js) `unpack` (`b869892f4dee`) | MR01-F3, R4; two fitted layers, one verified stage payload |
| MR01-S14 | [Open pattern](../../../scripts/joint_fit/parkside.py) `overshirt`, `fabric`, `front` (`58ffb1327dd6`) | MR01-F4; gap, plackets, collar, pockets and button positions |
| MR01-S15 | [Full-size ink](../../../scripts/author-detailed-ink.py) `outline`, `cargo`, `trace`, `build` (`8eda2fd0e433`) and [hoodie envelope](../../../scripts/ink-hood-envelope.py) `build` (`b1cafd47413e`) | MR01-F5 and R5; independent simplified outline, projected marks and stage sample budget |
| MR01-S16 | [Ink hood assets](../../../models/ink-studies) and [ear and shelf verification](../../VERIFICATION.md#model-families-and-ink-ear-fit---2027-01-02), January 2 | MR01-F6 and R6; earlier opening, seated head-only ears, matched crayon tuck and separate stage checks |
| MR01-S17 | [Hoodie spring](../../../src/rig/trickroom-hoodie.js) `bindHoodie`, `simulate`, `reset` (`13ded29f03f6`) and [contact verification](../../VERIFICATION.md#ink-hood-contact-and-cloth---2027-01-02) | MR01-F7, W4 and R7; measured rest fit and a bounded preview, not exported simulation |
| MR01-S18 | [Cardboard authoring](../../../scripts/author-ink-cardboard.py) `carton`, `lettering`, `expressions`, `fit_headset` (`4649e9b9765d`) and [browser regression](../../../tests/browser/ink-cardboard.spec.mjs) | MR01-F8, W5 and R8; original Ink headset, independent dash eyes, isolated paper sampling and rigid attachment |
| MR01-S19 | [Sketch geometry](../../../scripts/joint_fit/cardboard_sketch.py) `carton`, `flaps`, `letter_rows`, `eyes` (`65dc2ee0ce5d`) and [Sketch evidence](../../VERIFICATION.md#ink-cardboard-sketch---2027-01-02) | MR01-F9, W6 and R9; inward cap winding, soft pen paths and the two area checks |

[Verification and reproduction](../../VERIFICATION.md#trickroom-godot-stage)
distinguishes the actual Godot runs from this browser exercise. The next
question for a new model is not whether it opens, but which of those
observations still holds for its own proportions and surfaces.
