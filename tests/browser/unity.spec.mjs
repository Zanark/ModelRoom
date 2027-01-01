import { test, expect } from '@playwright/test';
import { unzipSync, strFromU8 } from 'fflate';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { validateBytes } from 'gltf-validator';
import { openInspector } from './inspector.mjs';

async function downloadUnity(page, stem) {
  const pending = page.waitForEvent('download');
  await page.locator('#export-unity').click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(`${stem}-unity.zip`);
  const output = resolve(`.local\\unity-export\\${stem}-unity.zip`);
  await download.saveAs(output);
  const files = unzipSync(await readFile(output));
  const assetPath = `Assets/ModelRoom/${stem}/${stem}.glb`;
  expect(Object.keys(files).sort()).toEqual([
    assetPath, `Assets/ModelRoom/${stem}/model-room-export.json`,
    'Assets/ModelRoomTools/Editor/ModelRoomUnitySetup.cs', 'Assets/ModelRoomTools/ModelRoomExpressions.cs',
    'README-UNITY.txt', 'unity-packages.json',
  ].sort());
  const report = JSON.parse(strFromU8(files[`Assets/ModelRoom/${stem}/model-room-export.json`]));
  expect(report).toMatchObject({ target: 'Unity 6 / URP', model: stem, assetPath });
  expect(strFromU8(files['README-UNITY.txt'])).toContain('do NOT replace your Assets');
  expect(Object.keys(files).some((name) => /manifest\.json$|ProjectSettings|\.local|\.blend/.test(name))).toBe(false);
  const bytes = files[assetPath];
  const validation = await validateBytes(bytes);
  expect(validation.issues.numErrors, JSON.stringify(validation.issues.messages)).toBe(0);
  const jsonLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true);
  const doc = JSON.parse(strFromU8(bytes.subarray(20, 20 + jsonLength)));
  expect([...(doc.images ?? []), ...(doc.buffers ?? [])].every((item) => !item.uri)).toBe(true);
  expect(doc.nodes.some((node) => /camera|light|floor|selection/i.test(node.name ?? ''))).toBe(false);
  for (const [path, data] of Object.entries(files)) {
    if (!path.startsWith('Assets/')) continue;
    const target = resolve('.local\\unity-export\\extracted', ...path.split('/'));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  }
  return { report, doc, files };
}

test('Unity ZIP downloads the edited box with embedded textures and import setup', async ({ page }) => {
  const external = [], errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4174/')) external.push(request.url());
  });
  await page.goto('/#box');
  await openInspector(page);
  const guards = await page.evaluate(async () => {
    const { unityFilename, packageUnityGLB } = await import('/src/unity-export.js');
    let failure;
    try { await packageUnityGLB(new ArrayBuffer(20), 'bad'); }
    catch (error) { failure = error.message; }
    return { paths: [unityFilename('../../'), unityFilename('CON'), unityFilename('../my model')], failure };
  });
  expect(guards.paths).toEqual(['model-room-model', 'model-CON', 'my-model']);
  expect(guards.failure).toContain('Not a valid glTF');
  await page.locator('#width').fill('450');
  await page.locator('#width').press('Tab');
  const before = await page.evaluate(() => window.modelRoom.snapshot());
  const { report } = await downloadUnity(page, 'everyday-box');
  expect(report).toMatchObject({ meshes: 22, triangles: before.triangles, animations: [], blendShapes: [] });
  expect(report.embeddedImages).toBeGreaterThan(0);
  const after = await page.evaluate(() => window.modelRoom.snapshot());
  expect(after.recipe).toEqual(before.recipe);
  await expect(page.locator('#export-glb')).toBeEnabled();
  await expect(page.locator('#export-unity')).toBeEnabled();
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('full-detail Unity ZIP preserves rig, clips, PBR and all expression carriers; pose mode omits clips', async ({ page }) => {
  test.skip(!existsSync('.local\\urban-neck-expressions\\Urban-Beat-Expressions.glb'), 'Expression delivery not installed.');
  test.setTimeout(240_000);
  await page.goto('/#urban-beat-expressions');
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Expressions');
  await openInspector(page);
  await page.locator('#expression-panel').evaluate((panel) => { panel.open = true; });
  await page.locator('[data-expression="TR_Smile"]').fill('0.35');
  const { report, doc } = await downloadUnity(page, 'urban-beat-expressions');
  expect(report).toMatchObject({ triangles: 514243, meshes: 13, embeddedImages: 6 });
  expect(report.jointsPerSkin.length).toBeGreaterThan(0);
  expect(report.jointsPerSkin.every((count) => count === 22)).toBe(true);
  expect(report.animations).toHaveLength(6);
  expect(report.blendShapes).toHaveLength(12);
  expect(doc.materials.filter((material) => material.normalTexture && material.pbrMetallicRoughness?.metallicRoughnessTexture)).toHaveLength(12);
  for (const name of ['TR_Blink_L', 'TR_Look_Left'])
    expect(doc.meshes.filter((mesh) => mesh.extras?.targetNames?.includes(name))).toHaveLength(2);
  const body = doc.meshes.find((mesh) => mesh.extras?.targetNames?.includes('TR_Smile'));
  expect(body.weights[body.extras.targetNames.indexOf('TR_Smile')]).toBeCloseTo(0.35);
  await page.locator('#export-mode').selectOption('pose');
  const pending = page.waitForEvent('download');
  await page.locator('#export-unity').click();
  const output = resolve('.local\\unity-export\\expressions-pose.zip');
  await (await pending).saveAs(output);
  const files = unzipSync(await readFile(output));
  const pose = JSON.parse(strFromU8(files['Assets/ModelRoom/urban-beat-expressions/model-room-export.json']));
  expect(pose.animations).toEqual([]);
  expect(pose.jointsPerSkin.every((count) => count === 22)).toBe(true);
  expect(pose.blendShapes).toHaveLength(12);
});
