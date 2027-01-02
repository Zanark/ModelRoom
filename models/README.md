# Model library

The [online library](https://zanark.github.io/ModelRoom/) opens **53 GLBs**: 17 original, 27 fitted and nine animated editions. One shelf groups them by family: Zanark Ink, Zanark Detailed, Zanark Chibi Crayon, Zanark Signature, Chibi Cat and Urban Beat. Switching editions never requires replacing a file.

| Start here | GLB | Editable Blender file |
| --- | --- | --- |
| [Ink Cardboard Sketch](https://zanark.github.io/ModelRoom/#zanark-ink-cardboard-sketch) · soft all-Ink paper, curved KC eyes and drawn folds | [Model](zanark-ink-cardboard-sketch/Zanark-Ink-Cardboard-Sketch.glb) | [Master](zanark-ink-cardboard-sketch/Zanark-Ink-Cardboard-Sketch.blend) |
| [Ink Cardboard](https://zanark.github.io/ModelRoom/#zanark-ink-cardboard) · PS1-style carton, blinking KC eyes and the Chibi Ink headset | [Model](zanark-ink-cardboard/Zanark-Ink-Cardboard.glb) | [Master](zanark-ink-cardboard/Zanark-Ink-Cardboard.blend) |
| [Ink Round Hood](https://zanark.github.io/ModelRoom/#zanark-ink-drape-round) · round hollow hood, visible ears, no headset | [Model](ink-studies/zanark-ink-drape-round/Zanark-Ink-Drape-Round.glb) | [Master](ink-studies/zanark-ink-drape-round/Zanark-Ink-Drape-Round.blend) |
| [Ink Gathered Hood](https://zanark.github.io/ModelRoom/#zanark-ink-drape-ears) · gathered rear hood, visible ears, no headset | [Model](ink-studies/zanark-ink-drape-ears/Zanark-Ink-Drape-Ears.glb) | [Master](ink-studies/zanark-ink-drape-ears/Zanark-Ink-Drape-Ears.blend) |
| [Ink Drape](https://zanark.github.io/ModelRoom/#zanark-ink-drape) · rounded hood down, ivory headset | [Model](ink-studies/zanark-ink-drape/Zanark-Ink-Drape.glb) | [Master](ink-studies/zanark-ink-drape/Zanark-Ink-Drape.blend) |
| [Ink Hood Up](https://zanark.github.io/ModelRoom/#zanark-ink-hood-up) · hood worn over the black hair, headset outside | [Model](ink-studies/zanark-ink-hood-up/Zanark-Ink-Hood-Up.glb) | [Master](ink-studies/zanark-ink-hood-up/Zanark-Ink-Hood-Up.blend) |
| [Detailed Ink Outline](https://zanark.github.io/ModelRoom/#trickroommodelzanark-ink-outline) · black locks with graphite strokes, clean charcoal hoodie | [Model](zanark-ink-outline/TrickRoomModelZanark-Ink-Outline.glb) | [Master](zanark-ink-outline/TrickRoomModelZanark-Ink-Outline.blend) |
| [Ink Parkside](https://zanark.github.io/ModelRoom/#zanark-ink-parkside) · open black overshirt, white tee and olive cargos | [Model](zanark-ink-parkside/Zanark-Ink-Parkside.glb) | [Master](zanark-ink-parkside/Zanark-Ink-Parkside.blend) |
| [Ink After Hours](https://zanark.github.io/ModelRoom/#zanark-ink-after-hours) · charcoal tee over white sleeves | [Model](zanark-ink-after-hours/Zanark-Ink-After-Hours.glb) | [Master](zanark-ink-after-hours/Zanark-Ink-After-Hours.blend) |
| Ink Final · black hair, warm headset, open cuffs | [Model](zanark-ink-final/Zanark-Ink-Final.glb) | [Master](zanark-ink-final/Zanark-Ink-Final.blend) |
| Ink Cuffs · chestnut hair, open cuffs | [Model](joint-fit/Zanark-Ink-Cuffs.glb) | [Master](joint-fit/Zanark-Ink-Cuffs.blend) |
| Crayon · full-surface wax texture | [Model](joint-fit/TrickRoomModelZanark-Chibi-Fit.glb) | [Master](joint-fit/TrickRoomModelZanark-Chibi-Fit.blend) |
| Chibi Cat · glasses, tail and expressive face | [Model](joint-fit/Chibi-Cat-Fit.glb) | [Master](joint-fit/Chibi-Cat-Fit.blend) |
| Detailed Zanark · no drawn mouth | [Model](joint-fit/TrickRoomModelZanark-Fit.glb) | [Master](joint-fit/TrickRoomModelZanark-Fit.blend) |
| Detailed Zanark · moving mouth | [Model](joint-fit/TrickRoomModelZanark-Mouth-Fit.glb) | [Master](joint-fit/TrickRoomModelZanark-Mouth-Fit.blend) |

The [catalog](catalog.json) gives each delivery's path, role, size and digest. Current variants retain their existing filenames and deep links even when their display names change. Everyday Box, Ari's old preview model, the early clean-shaven and bearded Zanark studies, and the early chibi study are retired from the current library. Ari's shared motions are still available.

## Smaller checkout

The archive uses **Git LFS** for 53 GLBs and 53 Blender files. The 44 still editions each have a thumbnail; animated editions share their parent's thumbnail. To try just Ink Round Hood and the ordinary detailed fit, start in PowerShell with Git LFS installed:

```powershell
$env:GIT_LFS_SKIP_SMUDGE = '1'
git clone https://github.com/Zanark/ModelRoom.git
Remove-Item Env:\GIT_LFS_SKIP_SMUDGE
cd ModelRoom
git lfs pull --include="models/ink-studies/zanark-ink-drape-round/Zanark-Ink-Drape-Round.glb,models/joint-fit/TrickRoomModelZanark-Fit.glb"
npm ci
npm run dev
```

Open [Ink Round Hood](http://127.0.0.1:4173/#zanark-ink-drape-round) or [the detailed fit](http://127.0.0.1:4173/#trickroommodelzanark-fit). For all GLBs without the Blender files, run `git lfs pull --include="models/**/*.glb"`. For everything, run `git lfs pull`. Restart the local server after pulling.

`npm run models:restore` runs before dev, build and browser tests. It checks each missing shelf file against the catalog, skips matching LFS pointers and copies materialized assets into the ignored `.local` workspace. It never overwrites existing authoring files. A wrong digest is an error, not permission to replace a local file. Without character downloads, the workbench starts empty and can open a local GLB.

## What the files contain

The shelf GLBs are neutral models. **Download model** can add the viewer's six motions; **TrickRoom stage** on a supported character downloads its original neutral GLB. Current animated deliveries are separate files. A recording is not embedded in the neutral model. [Rig and playback guide](../docs/USER-GUIDE.md#joint-fit).

The public Blender files keep their geometry, rigs, actions and packed images. Machine-specific directory and file fields were made relative in the publication copies. Their published hashes therefore differ from the original working masters. The [offline packaging script](../scripts/package-models.mjs) is for the full authoring workspace, not a necessary step after cloning. Some historical builders require their exact original input hashes and private intermediate receipts.

Urban Beat and its derivatives use supplied geometry. They are not wholly procedural creations. Publishing the models does not grant a new license or imply CC0. Raw inputs, reference pictures, private recordings, test downloads and local project history are not part of the archive.
