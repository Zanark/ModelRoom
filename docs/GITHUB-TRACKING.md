# Workstream tracking

Workstream 31 uses [issue 29](https://github.com/Zanark/ModelRoom/issues/29)
for Ink After Hours. Workstream 32 uses
[issue 30](https://github.com/Zanark/ModelRoom/issues/30) for the public site.
Both reuse the existing Model Room Project 11.
Workstream 33 uses [issue 31](https://github.com/Zanark/ModelRoom/issues/31)
and its own Project 11 item for the independent Ink Parkside delivery.
Workstream 34 uses [issue 32](https://github.com/Zanark/ModelRoom/issues/32)
and one Project 11 item for the full-size Detailed Ink Outline.
The same issue and item independently read back Closed/Completed and Done
after the live gallery and stage download were verified.
Workstream 35 uses [issue 33](https://github.com/Zanark/ModelRoom/issues/33)
and one Project 11 item for the four finished Ink hood editions.
The same issue and item independently read back Closed/Completed and Done
after all four live stage and Blender downloads matched.
Workstream 36 uses [issue 34](https://github.com/Zanark/ModelRoom/issues/34)
and one Project 11 item for the unified shelf, catalog retirement and
three revised Ink variants. The same issue and item read back
Closed/Completed and Done after the live shelf and downloads were verified.
Workstream 37 uses [issue 35](https://github.com/Zanark/ModelRoom/issues/35)
and one Project 11 item for the dropped hood back fit and separate cloth
previews. The same issue and item read back Closed/Completed and Done after
the new models and browser controls were verified on Pages.
Workstream 38 uses [issue 36](https://github.com/Zanark/ModelRoom/issues/36)
and one Project 11 item for the separate Ink Cardboard chibi. The same
issue and item read back Closed/Completed and Done after the revised
headset and blink shapes were verified on the live card.
Workstream 39 uses [issue 37](https://github.com/Zanark/ModelRoom/issues/37)
and one Project 11 item for the separate Ink Cardboard Sketch. The same
issue and item read back Closed/Completed and Done after both cardboard
editions and their individual stage downloads were verified on Pages.

## GitHub Pages

The [Pages workflow](../.github/workflows/pages.yml) publishes
<https://zanark.github.io/ModelRoom/> on relevant pushes to `main` and
supports manual runs on `main` only. No pull-request code, personal token,
Project synchronization or repository writes are involved. The build job
has read-only contents access and does not persist checkout credentials.
It pulls only the public GLBs, checks the repo, builds the catalog and
opens the result in Chrome under `/ModelRoom/`. Only `dist/pages` is
uploaded. The separate `github-pages` environment job needs Pages write
and OIDC token issuance, using GitHub's job credentials. Releases serialize
without canceling the active deployment.

For a local rehearsal, fetch `models/**/*.glb` with Git LFS, run `npm ci`,
`npm run build:pages` and `npm run test:pages`. Add `-- --all` to the last
command to open every GLB sequentially. The public build does not run the
local shelf restore. A missing payload, failed check or oversized site
blocks upload. Fix the source or retry a confirmed transient failure
against the same revision. Never upload the checkout, `dist` as a whole,
or a fallback site. Compare the successful run's `headSha` with
`library.json` on the site, not a later documentation-only commit.

First delivery: [run 53152119569](https://github.com/Zanark/ModelRoom/actions/runs/53152119569)
completed both jobs for `4b2ae332c44344e697d68c47904d9b70cc9f4cd3`.
The `github-pages` deployment `9006510438` reported success at
`2027-01-01T14:32:51Z`. [Live checks](VERIFICATION.md#after-hours-and-the-static-gallery---2027-01-01)
covered all 50 model routes. The subsequent verification record does
not change the app or trigger a new deployment.

The [Parkside run](https://github.com/Zanark/ModelRoom/actions/runs/53156398769)
then deployed `dc170690b880710a29a0d5f8239579d13b24e17f` in deployment
`9007013928`. The environment reported success at `2027-01-01T15:10:57Z`.
[Parkside readback](VERIFICATION.md#ink-parkside---2027-01-01) distinguishes
the 51-entry inventory from the browser cases rerun for this outfit.

The [Ink Outline run](https://github.com/Zanark/ModelRoom/actions/runs/53169012387)
deployed `878f081af0e0eebf0d885e90975578968c46da37` in deployment
`9008509326`. The environment reported success at `2027-01-01T16:56:22Z`.
[Live readback](VERIFICATION.md#detailed-ink-outline---2027-01-01) matched
the new stage file and all 51 earlier manifest rows.

The [Ink hood run](https://github.com/Zanark/ModelRoom/actions/runs/53183879726)
deployed `50c7c067d3271354557d9da0d6654d32fcda24a5` in deployment
`9010308565`. The environment reported success at `2027-01-01T18:58:34Z`.
[Live readback](VERIFICATION.md#ink-hood-library---2027-01-02) matched the
four new stage files and all 52 earlier rows.

The [model family run](https://github.com/Zanark/ModelRoom/actions/runs/53197762840)
deployed `5e6aac208b4742b81af577131219683e4e727f51` in deployment
`9011959470` at `2027-01-01T20:54:04Z`.
[Live readback](VERIFICATION.md#model-families-and-ink-ear-fit---2027-01-02)
verified the reworked shelf, revised hood files and five retired URLs.

The [hood contact run](https://github.com/Zanark/ModelRoom/actions/runs/53206798451)
deployed `19992add9761fa21f247ce7fa4c6acd8ca8e828d` in deployment
`9013029915` at `2027-01-01T22:10:05Z`.
[Live readback](VERIFICATION.md#ink-hood-contact-and-cloth---2027-01-02)
verified both garment controls, the 51-model library and the revised downloads.

The [Ink Cardboard correction](https://github.com/Zanark/ModelRoom/actions/runs/53309411715)
deployed `9620c08c9ba6dab196bcc0c8526cff17ef314c84` in deployment
`9025345963` at `2027-01-02T14:21:31Z`. It supersedes the first cut
from run 53302663544 without adding a second card.
[Live readback](VERIFICATION.md#ink-cardboard---2027-01-02) covered the
new headset, both independent dash eyes, reset and the exact downloads.

The [Ink Cardboard Sketch run](https://github.com/Zanark/ModelRoom/actions/runs/53313575953)
deployed `5e24ddb8c12ba49c6f4cebe29a72858a5c12f330` in deployment
`9025856210` at `2027-01-02T14:59:08Z`.
[Live readback](VERIFICATION.md#ink-cardboard-sketch---2027-01-02)
confirmed the distinct stage downloads and all 52 earlier model entries.

## Earlier workstreams

Workstream 23 uses [issue 27](https://github.com/Zanark/ModelRoom/issues/27)
for the current-release archive, cleanup and animated README. The January 1
retention choice supersedes historical publication. Workstream 30 uses
[issue 28](https://github.com/Zanark/ModelRoom/issues/28) for Ink Final.
Both issues and their original Project 11 items were independently read
back Closed/Completed and Done after publication. The two generated
pre-publication notices were replaced only after checking the complete
issue bodies against the reviewed versions. The final managed descriptions
match the workstreams without backlink lines. [Verification](VERIFICATION.md#ink-final-and-the-model-library---2027-01-01)
records what was downloaded and what was checked by object ID.

Workstream 29 uses [issue 26](https://github.com/Zanark/ModelRoom/issues/26)
and its own Project 11 item for joint-fit copies, rehearsal corrections and
the related chibi changes. Keep original-edition records separate. Only
the public-safe workstream text is mirrored, not the local motion takes.

Workstream 28 uses [issue 25](https://github.com/Zanark/ModelRoom/issues/25)
and its own Project 11 item for the independent full-body Signature model.
This is not a reopening of the earlier reference study or the chibi item.

Workstream 27 uses [issue 24](https://github.com/Zanark/ModelRoom/issues/24)
and one Project 11 item. Chibi Cat, the all-over crayon copy and the outlined
copy belong to this same workstream. Its identity stayed `modelroom-27`
through the title and file rename.

Workstreams 25 and 26 reuse [issue 22](https://github.com/Zanark/ModelRoom/issues/22)
and [issue 23](https://github.com/Zanark/ModelRoom/issues/23) respectively.
The two detailed copies and their separate Retro studies are one character
workstream. Playback, including the later jogger exercise, belongs to the
existing rehearsal item. Only the public-safe workstreams are mirrored;
the local study files, reference images and native captures stay private.

Workstream24 (Unity6/URP ZIP) registered issue21 and one Project11 item
`PVTI_lAHOAe2wCs4BqpKDzhHB0MU`, issue ID `I_kwDOVmgPW88AAAABdhEw8Q`.
Same managed body/identity and OPEN/In Progress lifecycle independently read
back. Implementation/browser/C# qualification are recorded; actual native
Unity import/render remains blocked by unactivated Editor license. Keep this
issue open rather than equating successful ZIP download with native rendering.
No duplicate card, private qualification-project/log or owner credentials
published. Initial ordinary gh session lacked Project access; established
credential runner succeeded without exposing its credential.

Workstream22 discovered no prior stable-marker issue and registered issue20
(`I_kwDOVmgPW88AAAABdgNu2A`) with one Project11 item
`PVTI_lAHOAe2wCs4BqpKDzhHA6D4`. Independent GraphQL reads guarded the exact
issue/number, managed digest and single unarchived In Progress item before
final completion sync. Same issue/item and managed body independently read back
CLOSED/COMPLETED/Done at `2026-11-09T01:27:29.597097+05:30`, digest
`241f586975bd51059bf71d15cedd6eee8c7c60176df9f985fabcaa65fc65266c`.
Workstream21 remains separately pending discovery/remote settlement;
do not infer that all project tracking is complete.

Workstreams19/20 discovered no existing stable-marker issues and created
issues18/19 respectively. Exact issue IDs `I_kwDOVmgPW88AAAABdenAPA` and
`I_kwDOVmgPW88AAAABdenFJA` map to single Project11 items
`PVTI_lAHOAe2wCs4BqpKDzhG_RrE` and `PVTI_lAHOAe2wCs4BqpKDzhG_RwI`.
Independent GraphQL reads guard both mapped identities, managed digests and
Open/In Progress states before final completion writes to the same objects.
Final lifecycle/content/Project readback is retained in the sync receipts.
Both issues independently read back CLOSED/COMPLETED and their same items Done:
19 at `2026-11-08T22:22:44.269089+05:30`, managed SHA256
`f492690114e8b20bc7ba888589307247639ee24d51cdb8183bcabb038a9bdee9`;
20 at `2026-11-08T22:22:53.128399+05:30`, managed SHA256
`bab89e9465f60421d90d2d4cc62de996ce3515be81aceb1e838051218365a09d`.
Only public-safe workstream descriptions are mirrored, not local asset paths,
references or private continuity.

Workstream18's stable marker had no pre-existing issue. Created issue17
(`I_kwDOVmgPW88AAAABdeUTaw`) and a single Project11 item
`PVTI_lAHOAe2wCs4BqpKDzhG-_ec`; independently preverified their identity and
managed digest before updating the same objects. Final managed content and
CLOSED/COMPLETED/Done independently read back at
`2026-11-08T21:47:24.074851+05:30`, SHA256
`6c69053ffdae53a67ef64c69ec0616616df750a59d32f1d94e98a6f2df0755c5`.
The rejected replacement-head experiment did not acquire a separate identity.
No private inputs/references/context or duplicate card were published.

Workstream17 reuses issue16 (`I_kwDOVmgPW88AAAABddUjSw`) and Project11 item
`PVTI_lAHOAe2wCs4BqpKDzhG-BHY`. Managed text/lifecycle/item are independently
read back CLOSED/COMPLETED/Done at2026-11-08T20:38:46.815895+05:30; a separate
GraphQL read confirms the same issue-to-item identity and status. Managed SHA256:
`c318ad70835d62ec6d718ee0f1da6514431ef10f4635fd69ec54f75d6e623862`.
No private inputs/references/context are mirrored and no duplicate card minted.

One numbered finite workstream maps to one actual repository issue and one
issue-containing Project item. Local `.todo` files own the managed description
and lifecycle; remote human edits must be reconciled before replacement.
Index00 and perpetual ledger02 are excluded. All eight required fields remain.

## This repository's adoption

- Repository: public `Zanark/ModelRoom`; mirror only public-safe workstream text.
- TODO directory: `TODO`; finite workstreams 01 and 03-39, excluding index 00
  and ledger 02. Workstream 21 remains separately unsettled.
- Actual issues: foundation [#1](https://github.com/Zanark/ModelRoom/issues/1),
  rigging [#2](https://github.com/Zanark/ModelRoom/issues/2), local shelf/shared
  motion [#3](https://github.com/Zanark/ModelRoom/issues/3), reference character
  [#4](https://github.com/Zanark/ModelRoom/issues/4), supplied-avatar finishing
  and private installed shelf [#5](https://github.com/Zanark/ModelRoom/issues/5),
  subsequent supplied-avatar rig/paint repair
  [#6](https://github.com/Zanark/ModelRoom/issues/6), owner surface painting and
  independent Studio edition [#7](https://github.com/Zanark/ModelRoom/issues/7),
  modular assembled character/default shelf
  [#8](https://github.com/Zanark/ModelRoom/issues/8), closed hoodie sleeve repair
  [#9](https://github.com/Zanark/ModelRoom/issues/9), separate updated hoodie
  and verified source preservation [#10](https://github.com/Zanark/ModelRoom/issues/10),
  Updated Hoodie waistband fit and head-bound headphones
  [#11](https://github.com/Zanark/ModelRoom/issues/11), high-detail viewer
  performance [#12](https://github.com/Zanark/ModelRoom/issues/12), movable
  photographic lighting [#13](https://github.com/Zanark/ModelRoom/issues/13),
  undoable geometry removal [#14](https://github.com/Zanark/ModelRoom/issues/14),
  compact independently scrolling settings [#15](https://github.com/Zanark/ModelRoom/issues/15),
  independent supplied-headphone edition [#16](https://github.com/Zanark/ModelRoom/issues/16),
  slight original-neck copy and actual installed previews
  [#17](https://github.com/Zanark/ModelRoom/issues/17), separate PS1-inspired
  copy [#18](https://github.com/Zanark/ModelRoom/issues/18), TrickRoom-compatible
  derivative [#19](https://github.com/Zanark/ModelRoom/issues/19), independent
  full-detail original expression copy [#20](https://github.com/Zanark/ModelRoom/issues/20),
  Unity ZIP [#21](https://github.com/Zanark/ModelRoom/issues/21),
  Godot stage character editions [#22](https://github.com/Zanark/ModelRoom/issues/22),
  rehearsal [#23](https://github.com/Zanark/ModelRoom/issues/23),
  chibi shelf [#24](https://github.com/Zanark/ModelRoom/issues/24),
  Zanark Signature [#25](https://github.com/Zanark/ModelRoom/issues/25),
  joint fit [#26](https://github.com/Zanark/ModelRoom/issues/26),
  publication [#27](https://github.com/Zanark/ModelRoom/issues/27),
  Ink Final [#28](https://github.com/Zanark/ModelRoom/issues/28),
  After Hours [#29](https://github.com/Zanark/ModelRoom/issues/29)
  the static site [#30](https://github.com/Zanark/ModelRoom/issues/30)
  Ink Parkside [#31](https://github.com/Zanark/ModelRoom/issues/31)
  Detailed Ink Outline [#32](https://github.com/Zanark/ModelRoom/issues/32)
  the Ink hood library [#33](https://github.com/Zanark/ModelRoom/issues/33)
  the grouped shelf and Ink corrections [#34](https://github.com/Zanark/ModelRoom/issues/34)
  the Ink hood contact and cloth previews [#35](https://github.com/Zanark/ModelRoom/issues/35)
  Ink Cardboard [#36](https://github.com/Zanark/ModelRoom/issues/36)
  and Ink Cardboard Sketch [#37](https://github.com/Zanark/ModelRoom/issues/37).
  Reference likeness remains in progress despite completed rig/export checks;
  the supplied-mesh finish and subsequent rig/paint repair are separate
  completed workstreams.
- Dedicated owner Project: [Model Room /11](https://github.com/users/Zanark/projects/11),
  actually linked to the repository.
- Exact discovered issue/item/field/option IDs: `TODO/.github-tracking.json`.
- Status mapping: `NOT_STARTED` -> open / `Todo`; `IN_PROGRESS` -> open /
  `In Progress`; `DONE` -> closed/completed / `Done`. Any other vocabulary
  requires explicit mapping, not substring inference.
- Local TODOs own managed descriptions/lifecycle. Human body text outside the
  managed section and all issue comments are preserved.
- Tracking trigger: explicit manual updates during work. The Pages workflow
  does not synchronize issues or write backlinks.
- Backlinks are local source changes; they are not automatically committed.
- Retained last verified remote lifecycle/status/managed-content digest:
  `TODO/github-sync-state.json` after successful readback.

Workstream16's stable marker discovered issue15 (`I_kwDOVmgPW88AAAABddPjfg`)
and Project11 item (`PVTI_lAHOAe2wCs4BqpKDzhG98rM`). Managed description,
issue lifecycle and item status independently read back CLOSED/COMPLETED/Done
at `2026-11-08T19:41:56.184861+05:30`. Final managed SHA256:
`b766351f47f2d40bf04879239cc5dae2b2027540235b3a61669bda570ada7ed3`.
Backlinks are excluded from the managed projection. No duplicate, unrelated
workstream update, private asset publication or deployment.

Creation inventory was actually read before writing: repository had zero
issues and no linked Project, and the owner's existing Projects had no Model
Room board. `gh project list` returned `unknown owner type`; exact GraphQL
owner/project discovery worked. No project/issue was duplicated to work around
that CLI path. The stable identity markers are `modelroom:workstream:modelroom-01` and
`modelroom:workstream:modelroom-03`, `modelroom:workstream:modelroom-04` and
`modelroom:workstream:modelroom-05`, plus `modelroom:workstream:modelroom-06`
and `modelroom:workstream:modelroom-07`, plus `modelroom:workstream:modelroom-08`
and `modelroom:workstream:modelroom-09`, plus `modelroom:workstream:modelroom-10`
and `modelroom:workstream:modelroom-11`, plus `modelroom:workstream:modelroom-12`
and `modelroom:workstream:modelroom-13`, plus `modelroom:workstream:modelroom-14`
and `modelroom:workstream:modelroom-15`, plus `modelroom:workstream:modelroom-16`
and `modelroom:workstream:modelroom-17`, plus `modelroom:workstream:modelroom-18`,
`modelroom:workstream:modelroom-19` and `modelroom:workstream:modelroom-20`.

Workstream11's same discovered issue10/Project11 item was independently
read back closed/completed/Done on 2026-11-08. Its local backlinks and managed
description digest are retained; workstream05 remains open.
The requested three-card shelf cleanup updates existing workstream04/issue3,
not a new issue. Its same issue/Project item and updated managed description
were independently read back closed/completed/Done on 2026-11-08.
The multiple-file picker extension also reuses workstream04/issue3 and its
existing Project item; reopening/closing does not mint another shelf identity.
The final managed description and same issue/item independently read back
Closed/Completed/Done at `2026-11-08T18:32:53.045651+05:30`.

Cached imported-model previews reuse that same workstream04/issue3 and item
`PVTI_lAHOAe2wCs4BqpKDzhG2pWg`. Exact identity, managed body and
CLOSED/COMPLETED/Done independently verified at
`2026-11-08T20:58:46.450531+05:30`; final managed SHA256:
`6ee280a1715f4899aa0b78b821a065fb35163634d5e5f9ec8ba936d2888d6aae`.
The earlier multiple-import receipt is historical; no duplicate or private
preview/input/context publication.

Workstream12's newly discovered issue11 and single Project11 item were first
verified In Progress, then the same objects/body/lifecycle/status were
independently read back closed/completed/Done on 2026-11-08. Actual identities,
local backlinks and completion digest remain in the tracking receipts;
workstream05 and historical workstream11 were not reopened or overwritten.
The owner's floating-earcup report subsequently reopened the same issue11 and
Project11 item. After installing the reference-led physical-contact correction,
the same managed body/issue/item/lifecycle/status independently read back
closed/completed/Done at `2026-11-08T17:45:22.740237+05:30`. No duplicate card
or overwrite of another workstream; the final digest is retained in the receipt.

Workstream13's new issue12/Project11 item were first independently verified
Open/In Progress, then the same objects and managed body were verified
Closed/Completed/Done at `2026-11-08T18:14:40.005670+05:30`.
The final managed digest and exact IDs are retained in the tracking receipts.
This bounded performance delivery did not reopen reference workstream05 or
change another model workstream, publish private assets or deploy the website.

Workstream14's discovered issue13 (`I_kwDOVmgPW88AAAABdcxUWw`) and Project11
item (`PVTI_lAHOAe2wCs4BqpKDzhG9d5M`) were independently verified Open/In Progress,
then the same managed body/lifecycle/item/status read back Closed/Completed/Done
at `2026-11-08T18:54:04.022934+05:30`. Final managed SHA256:
`e1750ac1f47b246e7d3af3af64c1638e159f067a0f69e04d4e1c14188e7a0dda`.
No duplicate, reference05 update or public deployment.

The toolbar stand-visibility extension reuses that same workstream14/issue13
and Project item. Managed body and CLOSED/COMPLETED/Done independently read back
at `2026-11-08T21:05:12.978228+05:30`; current managed SHA256:
`5e7972e0675f777f556366bb8aeca17e6d4a92decef1c2569851ca4d4f9e04a7`.

Workstream15's same discovered issue14 (`I_kwDOVmgPW88AAAABdc8_Zg`) and Project11
item (`PVTI_lAHOAe2wCs4BqpKDzhG9pII`) were independently read back
Closed/Completed/Done at `2026-11-08T19:29:04.674022+05:30`.
Final managed SHA256:
`2533351bb9b68c3f9976f0e72a76a3f4745d7e432adc0e30155474b1bb77cd13`.
The local workstream links the issue/Project. No duplicate, managed-human-edit
overwrite, reference05 change, private asset publication or website deployment.

Use the reviewed shared credential runner from the development-documentation
manual when applying authorized GitHub operations; never read its credential
file, print environment variables or persist a token in this project.
No scheduler/background synchronizer or two-way writer is installed.

Before any later update: read the actual issue and Project item, verify stable
identity/managed content against local retained tracking state, preserve human
content outside managed markers, update only the intended workstream, then
independently read back issue body/lifecycle/item/status and local backlink.
If a write is uncertain, discover the existing object before creating anything.
Do not convert failed reads into an empty remote inventory.

## Guarded manual update

1. Read the actual issue body/state and Project membership/status using the
   exact mapping IDs. Normalize only line endings before hashing.
2. Verify exactly one identity marker and managed start/end pair. Compare the
   current managed-content SHA256 to the last verified digest. Unexpected edits
   inside it are a conflict; stop rather than overwrite.
3. Generate the managed section from the local workstream, excluding the
   issue/Project backlink lines (which are metadata). Keep outside text exactly.
   The initial outside notice says source is local; remove/change that only
   after a separately authorized verified publication.
4. Apply issue body from a reviewed local file, close/reopen with the correct
   completion reason, then set the actual Project Status using its exact option.
   Partial failure is pending work, not permission to create another issue.
5. Independently fetch again; compare managed content to the local projection,
   issue state/reason and Project item/status. Only then record the new digest/
   lifecycle/status/timestamp in the retained receipt.

This is a concrete per-workstream adoption, not a generic sync engine.
Future workstreams must be deliberately added with their own stable identity,
actual issue/backlink/Project item and receipt.
