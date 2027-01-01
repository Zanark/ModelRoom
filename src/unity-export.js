import { zip, strToU8 } from 'fflate';
import { readGLBManifest } from './model-io.js';
import setup from './unity/ModelRoomUnitySetup.cs?raw';
import expressions from './unity/ModelRoomExpressions.cs?raw';

export const UNITY_IMPORTER_VERSION = '6.19.0';

export function unityFilename(name) {
  const stem = String(name).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  if (/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(stem)) return `model-${stem}`;
  return stem || 'model-room-model';
}

export async function packageUnityGLB(buffer, name) {
  const doc = readGLBManifest(buffer);
  const stem = unityFilename(name);
  const assetPath = `Assets/ModelRoom/${stem}/${stem}.glb`;
  const shapes = [...new Set((doc.meshes ?? []).flatMap((mesh) => mesh.extras?.targetNames ?? []))];
  const report = {
    schemaVersion: 1, model: stem, target: 'Unity 6 / URP',
    importer: { name: 'com.unity.cloud.gltfast', version: UNITY_IMPORTER_VERSION },
    assetPath, units: 'meters', coordinateConversion: 'glTFast converts glTF axes and handedness; do not mirror or rescale manually.',
    modelBytes: buffer.byteLength,
    meshes: doc.meshes?.length ?? 0,
    triangles: (doc.meshes ?? []).reduce((total, mesh) => total + mesh.primitives.reduce((sum, primitive) =>
      sum + (doc.accessors[primitive.indices ?? primitive.attributes.POSITION].count / 3), 0), 0),
    embeddedImages: doc.images?.length ?? 0,
    jointsPerSkin: (doc.skins ?? []).map((skin) => skin.joints.length),
    animations: (doc.animations ?? []).map((clip, index) => clip.name || `Clip ${index + 1}`),
    blendShapes: shapes,
    boundaries: ['Model-only export; no viewer lights, floor or camera.', 'No automatic Humanoid Avatar, Animator Controller, colliders, gameplay or LODs.',
      'Material lighting and target-platform performance need Unity verification.', 'No model-specific Unity validation is implied by this download.'],
  };
  const instructions = `MODEL ROOM - UNITY 6 / URP

1. Create/open a Unity 6 Universal 3D (URP) project.
2. Extract this ZIP somewhere outside your project, then copy its Assets folder
   into your project's Assets folder. Merge folders; do NOT replace your Assets.
   The ModelRoomTools scripts have a shared path so later exports do not add
   duplicate classes. Unity creates .meta files and native imported subassets.
3. In Unity choose Tools > Model Room > Set up Unity 6 URP import.
   Confirm installation of com.unity.cloud.gltfast@${UNITY_IMPORTER_VERSION} if missing.
   This is an official Unity Package Manager dependency; internet is needed
   for initial installation. The ZIP does not include Unity or third-party code.
   An installed glTFast 6.x is retained, not downgraded. No existing project
   manifest, URP settings or packages are overwritten.
4. Wait for compilation/import. If needed use Tools > Model Room >
   Reimport exported models. Check the Unity Console for actual import errors.
5. Drag ${assetPath} from the Project window into your scene.
   Expand the GLB asset to see meshes, materials, embedded textures and clips.

TEXTURES / RIG / EXPRESSIONS
All texture images are embedded in the GLB; no companion texture files are
missing. glTFast creates Unity PBR materials, skins and blend shapes.
Keep its material shaders: glTF metallic/roughness channels are not Unity's
standard metallic/smoothness layout. Do not just swap to URP/Lit.
Let the importer convert coordinate handedness; one source unit is one meter.

This export contains ${report.animations.length} clip(s) and ${shapes.length} named
blend-shape control(s). It respects Model Room's all-clips/current-pose option.
Use glTFast's imported legacy Animation path for included clips, or configure
Mecanim yourself. A Humanoid Avatar/Animator Controller is NOT generated.

For manual face controls, add ModelRoomExpressions to the scene instance root.
Its Inspector exposes 0..1 controls and maps each name to ALL matching skinned
meshes, converting to Unity's 0..100 blend-shape weights. This preserves coupled
body/eye blink and gaze when present. Refresh controls after changing hierarchy.
It adds no geometry or mouth. Disable it when animation should drive morphs:
its LateUpdate otherwise deliberately overrides those shape weights.

BEFORE SHIPPING
Inspect materials, proportions, animation and expressions in Unity. Detailed
models may be expensive; this export does not decimate, create LODs or certify
mobile/WebGL performance. Studio lighting, camera, colliders and gameplay are
not part of the model. Include the imported prefab/materials in your scene/build.
Runtime GLB loading is a different workflow: follow glTFast shader-variant
inclusion guidance and test a player build to prevent missing/pink materials.
If another package owns .glb import, resolve the importer conflict rather than
uninstalling or overwriting it automatically.

Official importer:
https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.19/manual/ImportEditor.html
https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.19/manual/ProjectSetup.html
`;
  const entries = {
    [assetPath]: new Uint8Array(buffer),
    [`Assets/ModelRoom/${stem}/model-room-export.json`]: strToU8(JSON.stringify(report, null, 2)),
    'Assets/ModelRoomTools/Editor/ModelRoomUnitySetup.cs': strToU8(setup),
    'Assets/ModelRoomTools/ModelRoomExpressions.cs': strToU8(expressions),
    'README-UNITY.txt': strToU8(instructions),
    'unity-packages.json': strToU8(JSON.stringify({ target: report.target, dependencies: { [report.importer.name]: UNITY_IMPORTER_VERSION },
      note: 'Dependency reference only. Do not replace your Packages/manifest.json with this file.' }, null, 2)),
  };
  return new Promise((resolve, reject) => {
    zip(entries, { level: 0 }, (error, bytes) => {
      if (error) reject(error);
      else resolve(new Blob([bytes], { type: 'application/zip' }));
    });
  });
}
