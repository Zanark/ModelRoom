# Download for Unity

Choose **Export model > Download for Unity**. The browser downloads
`<model>-unity.zip`, targeting **Unity 6 / Universal Render Pipeline (URP)**.
The existing GLB download remains available.

## Open the ZIP

1. Create/open a Unity 6 **Universal 3D** project.
2. Extract the ZIP outside your project. Merge its `Assets` folder into your
   project's `Assets`; do not replace existing assets.
3. Choose **Tools > Model Room > Set up Unity 6 URP import** in Unity.
   Confirm installing official `com.unity.cloud.gltfast@6.19.0` if missing.
   Wait for package installation, compilation and import.
4. Drag the model GLB under `Assets/ModelRoom/<model>` into your scene.
   Expand the GLB asset to inspect its native meshes, materials, textures and clips.

The setup is opt-in. Initial Unity package installation needs internet; exporting
the ZIP itself makes no remote requests. Installed glTFast 6.x versions are
retained. The helper does not replace your package manifest, rendering settings
or another importer. Resolve Console errors/importer conflicts explicitly.
**Reimport exported models** is available in the same menu.

## What is included

The ZIP contains a self-contained GLB, dependency reference, export inventory,
instructions, Editor setup and an optional `ModelRoomExpressions` component.
Texture images are embedded, including portable base-color/normal/MR maps.
Unity's importer generates `.meta` files and native prefab/subassets; they are
not fabricated by the website. Shared helper paths avoid duplicate C# classes
when merging multiple ZIPs. Unity and third-party importer code are not bundled.

Current paint, geometry edits, skeleton, blend shapes and the existing
**all clips / current pose only** choice use the same model-only export path.
No viewer floor, lights, camera, handles or selection helpers are included.
One unit remains one meter; let glTFast handle coordinate handedness.
Keep imported PBR shaders: glTF metallic/roughness packing is not Unity's ordinary
metallic/smoothness packing. Changing to URP/Lit without conversion loses fidelity.

## Face and animation

Add **ModelRoomExpressions** to the scene instance root for manual face controls.
Its Inspector uses 0..1 values and applies Unity's 0..100 weights to every
same-name blend shape, including both body/eye blink and gaze carriers.
Refresh controls after hierarchy changes. It creates no mouth or geometry.
Disable the component if clip animation should control morph weights instead:
its LateUpdate deliberately overrides those weights while enabled.

glTFast supports legacy Animation and can import Mecanim-compatible clips with
further setup. The ZIP does not create a Humanoid Avatar, Animator Controller,
retargeting, gameplay, colliders or LODs. A generic skeleton is not automatically
a valid Unity Humanoid Avatar. Preserve authored bone lengths and anatomy.

## Qualification and limits

Browser regressions inspect actual ZIP contents and validate their GLB. Native
qualification is recorded separately in [Verification](VERIFICATION.md).
Do not equate an export with model-specific Unity validation, player-build
qualification, mobile/WebGL performance or user aesthetic approval.

Detailed characters retain their polygon/image cost. Lighting/color management
will differ from Model Room. Inspect expressions, materials and motion in Unity.
When using runtime loading rather than Editor-imported prefab references, include
required shader variants and test a player build to avoid missing/pink materials.

References: [official installation](https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.19/manual/installation.html),
[Editor import](https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.19/manual/ImportEditor.html),
[features](https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.19/manual/features.html),
[project/shader setup](https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.19/manual/ProjectSetup.html).
