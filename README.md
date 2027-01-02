<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/model-room.png">
  <img src="docs/showcase/model-room.gif" width="100%" alt="Model Room — a 3D workbench. Detailed Zanark waves beside black-haired Ink Final and Chibi Cat.">
</picture>

<p align="center">
  <a href="https://zanark.github.io/ModelRoom/"><strong>Open the 3D library</strong></a> &nbsp; · &nbsp;
  <a href="#open-the-room">Run locally</a> &nbsp; · &nbsp;
  <a href="models/README.md">Model library</a> &nbsp; · &nbsp;
  <a href="docs/USER-GUIDE.md">User guide</a> &nbsp; · &nbsp;
  <a href="docs/BLENDER.md">Blender</a> &nbsp; · &nbsp;
  <a href="docs/UNITY.md">Unity</a>
</p>

**Model Room** is a 3D workbench for inspecting, posing and editing models in your browser. [Browse 53 models by family](https://zanark.github.io/ModelRoom/) or jump into [Zanark / Ink Cardboard Sketch](https://zanark.github.io/ModelRoom/#zanark-ink-cardboard-sketch). One shelf keeps related editions together. Only the model you open loads in 3D. Your imports and edits stay in your tab.

*On the cover: three separate WebGL captures composited together. The workbench opens one model at a time.*

## Open the room

The [website](https://zanark.github.io/ModelRoom/) needs only a current WebGL2 browser. To run your own copy, use **Node.js 22.12+**, npm and Git LFS. The full archive is about **4.2 GiB**. [Start with just a few models](models/README.md#smaller-checkout) if you want a smaller download.

```sh
git clone https://github.com/Zanark/ModelRoom.git
cd ModelRoom
npm ci
npm run dev
```

Open **[Model Room](http://127.0.0.1:4173/)** or jump straight to **[Ink Final](http://127.0.0.1:4173/#zanark-ink-final)**. These links open your local server. If the shelf is empty, [fetch the GLBs](models/README.md#smaller-checkout) and restart the server, or open a local GLB.

## See how a character moves

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/workbench.png">
  <img src="docs/showcase/workbench.gif" width="100%" alt="The Model Room interface showing a knee lift from changing angles, with the character shelf, timeline and expression controls.">
</picture>

*A workbench capture of a knee lift on [Zanark / Detailed / Fit](https://zanark.github.io/ModelRoom/#trickroommodelzanark-fit). Orbit to see whether the thigh moves under the waistband.*

Choose **Bring it to life → TrickRoom**. Pause the wave at **1.36 s**, or select **Knee lifts and foot aim** and compare **0 s** with **3 s**. Open the two editions in the same **Zanark Detailed** group without sharing edits. The rehearsal uses synthetic motion, not a camera.

## One blink, three finishes

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/expressions.png">
  <img src="docs/showcase/expressions.gif" width="100%" alt="Three animated portraits: textured Crayon, black-haired Ink Final with charcoal outlines, and Chibi Cat in round glasses wink and blink.">
</picture>

*The same facial controls on [Crayon](https://zanark.github.io/ModelRoom/#trickroommodelzanark-chibi-fit), [Ink Final](https://zanark.github.io/ModelRoom/#zanark-ink-final) and [Chibi Cat](https://zanark.github.io/ModelRoom/#chibi-cat-fit). Watch the dots become arches. The two Zanarks have no drawn mouth.*

Try **Face** at **2 s** in the demo. Compare [original Ink](https://zanark.github.io/ModelRoom/#trickroommodelzanark-chibi-ink) with [Ink Cuffs](https://zanark.github.io/ModelRoom/#zanark-ink-cuffs) and Ink Final. The fitted versions keep the mittens visible when the oversized sleeves lift.

## Full-size Zanark, drawn in crayon

<a href="https://zanark.github.io/ModelRoom/#trickroommodelzanark-ink-outline"><img src="docs/images/gallery/detailed-ink-outline.png" width="720" alt="The full-size Zanark waves in a charcoal hoodie. The close-up shows grey crayon marks on individual black locks, separate from the outline around the head."></a>

*Two browser captures of [Ink Outline](https://zanark.github.io/ModelRoom/#trickroommodelzanark-ink-outline): a wave and a close-up. The graphite follows the hair, pocket and seams without covering the hoodie fill. The [ordinary detailed fit](https://zanark.github.io/ModelRoom/#trickroommodelzanark-fit) is still separate.*

## Four ways to wear the Ink hoodie

<a href="https://zanark.github.io/ModelRoom/#zanark-ink-drape-round"><img src="docs/images/gallery/ink-earcup-fit.png" width="720" alt="A profile shows the tucked hair around the ear on Ink Round Hood; a rear view of Ink Drape shows the round lining with the headset still on."></a>

*Left: [Ink Round Hood](https://zanark.github.io/ModelRoom/#zanark-ink-drape-round), with the hair tucked around the ear. Right: [Ink Drape](https://zanark.github.io/ModelRoom/#zanark-ink-drape), with the same round lining and the headset. [Ink Gathered Hood](https://zanark.github.io/ModelRoom/#zanark-ink-drape-ears) and [Ink Hood Up](https://zanark.github.io/ModelRoom/#zanark-ink-hood-up) stay separate.*

The three dropped hoods now rest close to the back. In **Bring it to life > TrickRoom**, try **Torso sway** with **Hoodie cloth**, or **Godot step test** with **Jogger cloth**. Both switches are independent. The fitted hood is part of the download; spring motion is preview-only.

## Ink Cardboard

<a href="https://zanark.github.io/ModelRoom/#zanark-ink-cardboard-sketch"><img src="docs/images/gallery/ink-cardboard-sketch.png" width="720" alt="A chibi wearing a honey-colored carton with curved ink edges, hand-drawn handling arrows and soft KC eyes, including a wink and a blink."></a>

*[Ink Cardboard Sketch](https://zanark.github.io/ModelRoom/#zanark-ink-cardboard-sketch) carries the Chibi Ink finish onto the box itself. The lid rolls over the corners, the paper folds have pencil edges, and each eye closes into a round-ended dash.*

<a href="https://zanark.github.io/ModelRoom/#zanark-ink-cardboard"><img src="docs/images/gallery/ink-cardboard.png" width="720" alt="Ink chibi wearing a pixelated KC carton and the original sketched headphones. The K winks into a dash, then both eyes close."></a>

*In [Ink Cardboard](https://zanark.github.io/ModelRoom/#zanark-ink-cardboard), K and C are the eyes. The close-up shows the Chibi Ink headset fitted over the lid. On the right, a wink and a full blink turn each letter into a dash. Only the carton has the PS1-style finish.*

## Two outfits, one Ink rig

<p align="center">
  <a href="https://zanark.github.io/ModelRoom/#zanark-ink-parkside"><img src="docs/images/gallery/parkside.png" height="280" alt="Ink Parkside in an open black overshirt, white tee and olive cargo pants."></a>
  &nbsp; &nbsp;
  <a href="https://zanark.github.io/ModelRoom/#zanark-ink-after-hours"><img src="docs/images/gallery/after-hours.png" height="280" alt="Black-haired Ink waving in a charcoal tee with long white sleeves, black cargos and white sneakers."></a>
</p>

*Left: [Ink Parkside](https://zanark.github.io/ModelRoom/#zanark-ink-parkside). Look between the button rows and folded collar to see the tucked white tee. Right: [Ink After Hours](https://zanark.github.io/ModelRoom/#zanark-ink-after-hours). Turn it sideways to see the short charcoal sleeve hanging over the white layer.*

## Make it yours

| Task | Where to start |
| --- | --- |
| Inspect the surface | Drag to orbit, right-drag to pan, scroll to zoom. Press **F** to frame. **Stands** hides the fixtures without turning off the lights. |
| Edit a model | [Paint a surface](docs/USER-GUIDE.md#correct-surface-colors), recolor a material or [select and remove triangles](docs/USER-GUIDE.md#remove-model-geometry). Undo and reset are per model. |
| Animate your own GLB | [Map a weighted humanoid](docs/RIGGING.md#use-aris-animations-on-your-model) to try Ari's idle, walk, run, wave, jump and dance. |
| Take it elsewhere | Download the posed rig or all clips for [Blender](docs/BLENDER.md), prepare a [Unity 6 URP ZIP](docs/UNITY.md), or get the unedited [TrickRoom stage model](docs/USER-GUIDE.md#rehearse-and-download). |

**Download edits before reloading.** Imports and edits live only in the current tab. Saving a brief records your idea and reference filenames for your agent; it does not generate a mesh.

## For contributors

[Modeling workflow](docs/AGENT-WORKFLOW.md) · [Architecture](docs/ARCHITECTURE.md) · [Why a sleeve can twist](docs/book/01-trickroom/chapter.md) · [Research](docs/RESEARCH.md) · [Verification](docs/VERIFICATION.md) · [Workstreams](TODO/00_INDEX.todo) · [Development ledger](TODO/02_DEVELOPMENT_LEDGER.todo) · [Contributing](AGENTS.md)

```sh
npm run check
npm test
npm run test:browser
npm run build
```

Browser tests use Edge on an isolated loopback server. `npm run build` includes installed shelf files, including local replacements. **Never deploy that directory.** The [Pages workflow](.github/workflows/pages.yml) runs `npm run build:pages` and `npm run test:pages` against the public catalog instead. [Deployment and verification](docs/GITHUB-TRACKING.md#github-pages).
