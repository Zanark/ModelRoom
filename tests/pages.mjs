import { chromium, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { preview } from 'vite';
import { afterHours, parkside, detailedInk, families, inkCardboard, inkCardboardSketch, inkHoods, roundHood } from '../src/shelf.js';

const hosted = process.argv.includes('--hosted');
const all = process.argv.includes('--all');
const base = hosted ? 'https://zanark.github.io/ModelRoom/' : 'http://127.0.0.1:4181/ModelRoom/';
const site = hosted ? null : await preview({
  configFile: false, envDir: false, base: '/ModelRoom/', build: { outDir: 'dist/pages' },
  preview: { host: '127.0.0.1', port: 4181, strictPort: true },
});
let browser;
try {
  const manifest = await (await fetch(new URL('library.json', base))).json();
  const catalog = JSON.parse(await readFile(new URL('../models/catalog.json', import.meta.url)));
  const models = catalog.files.filter((file) => file.path.endsWith('.glb'));
  expect(manifest.models.map((item) => item.sha256).sort()).toEqual(models.map((item) => item.sha256).sort());
  const hoodKeys = new Set(inkHoods.map(({ key }) => key));
  expect(manifest.models.filter(({ key }) => hoodKeys.has(key))).toHaveLength(hoodKeys.size);
  expect(manifest.models.every(({ family }) => Object.hasOwn(families, family))).toBe(true);
  if (process.env.GITHUB_SHA) expect(manifest.revision).toBe(process.env.GITHUB_SHA);
  const ink = manifest.models.find((item) => item.key === afterHours);
  browser = await chromium.launch({
    channel: process.platform === 'win32' ? 'msedge' : 'chrome',
    args: process.platform === 'linux' ? ['--use-angle=swiftshader'] : [],
  });
  const errors = [];
  function observe(page) {
    const requests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (!/^https?:$/.test(url.protocol)) return;
      if (!request.url().startsWith(base)) errors.push(url.pathname);
      if (url.pathname.endsWith('.bin')) requests.push(request.url());
    });
    return requests;
  }
  async function opened(page, item, requests) {
    await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true', { timeout: 75000 });
    await expect(page.locator('#model-title')).toHaveText(item.name, { timeout: 75000 });
    expect(requests).toEqual([new URL(item.url, base).href]);
    expect(await page.evaluate(() => window.modelRoom.snapshot().triangles)).toBeGreaterThan(0);
    expect(new URL(page.url()).hash).toBe(`#${item.key}`);
    expect(errors).toEqual([]);
  }
  async function stageDownload(page, item) {
    if (!await page.locator('#export-controls').evaluate((panel) => panel.open)) {
      await page.locator('#export-controls > summary').click();
    }
    const stage = page.locator('#export-stage');
    await expect(stage).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), stage.click()]);
    expect(download.suggestedFilename()).toBe(item.path.split('/').at(-1));
    const bytes = await readFile(await download.path());
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(item.sha256);
    return bytes;
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const requests = observe(page);
  await page.goto(base);
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#model-title')).toHaveText('Choose a model');
  await expect(page.locator('#shelf-count')).toHaveText(`${models.length} models`);
  await expect(page.locator('.shelf-family')).toHaveCount(Object.keys(families).length);
  await expect(page.locator('#edition-switch, [data-preset], [data-model-key^="study-"]')).toHaveCount(0);
  const detailed = page.locator('[data-family="detailed"]');
  await expect(detailed.locator('[data-model-key="trickroommodelzanark"]')).toHaveCount(1);
  await expect(detailed.locator('[data-model-key="trickroommodelzanark-fit"]')).toHaveCount(1);
  const heading = detailed.locator('summary');
  await heading.press('Enter');
  await expect(detailed.locator('[data-model-key="trickroommodelzanark"]')).toBeVisible();
  await expect(detailed.locator('[data-model-key="trickroommodelzanark-fit"]')).toBeVisible();
  await heading.press('Enter');
  const search = page.locator('#shelf-search');
  await search.fill('Ink Round Hood');
  await expect(page.locator('#shelf-count')).toHaveText('2 models');
  await search.fill('Ink Round Hood no headphones');
  await expect(page.locator('#shelf-count')).toHaveText('1 model');
  await expect(page.locator(`[data-family="ink"] [data-model-key="${roundHood}"]`)).toBeVisible();
  await search.fill('everyday box');
  await expect(page.locator('#shelf-empty')).toBeVisible();
  await search.clear();
  expect(requests).toEqual([]);
  await page.locator('#browse-models').click();
  await expect(page.locator('#gallery')).toBeVisible({ timeout: 30000 });
  const cards = page.locator('#collection-grid button');
  await expect(cards).toHaveCount(models.length);
  await page.locator('#gallery img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
  expect(requests).toEqual([]);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator('#gallery').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.locator('#collection-search').fill('Ink After');
  await expect(page.locator('#collection-grid button:visible')).toHaveCount(1);
  await page.locator('#collection-search').clear();
  await page.locator('#feature-open').click();
  await opened(page, ink, requests);
  await expect(page.locator('#trickroom-mode')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#light-visibility')).toHaveAttribute('aria-pressed', 'false');
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    await expect.poll(() => page.evaluate(() => {
      const view = document.querySelector('#viewport canvas').getBoundingClientRect();
      return view.height > 0 && view.bottom <= document.querySelector('.viewport-toolbar').getBoundingClientRect().top;
    })).toBe(true);
  }
  await stageDownload(page, ink);
  await page.locator('#browse-models').click();
  await page.locator('#collection-filter').getByText('Urban Beat', { exact: true }).click();
  const animated = manifest.models.find((item) => item.key === 'animated-trickroom-demomodelroom');
  requests.length = 0;
  await page.locator(`[data-model="${animated.key}"]`).click();
  await opened(page, animated, requests);
  expect(await page.evaluate(() => window.modelRoom.snapshot().rig.clips.length)).toBeGreaterThanOrEqual(6);
  const outlined = manifest.models.find((item) => item.key === detailedInk);
  expect(outlined).toBeDefined();
  await page.locator('#browse-models').click();
  await page.locator('#collection-filter').getByText('Zanark Detailed', { exact: true }).click();
  await page.locator('#collection-search').fill('Ink Outline');
  const match = page.locator('#collection-grid button:visible');
  await expect(match).toHaveCount(1);
  requests.length = 0;
  await match.click();
  await opened(page, outlined, requests);
  await stageDownload(page, outlined);
  const round = manifest.models.find((item) => item.key === roundHood);
  await search.fill('Ink Round Hood no headphones');
  requests.length = 0;
  await page.locator(`[data-model-key="${roundHood}"]`).click();
  await opened(page, round, requests);
  await page.locator('#trickroom-motion').selectOption('hoodie');
  const hoodieCloth = page.getByRole('button', { name: 'Hoodie cloth' });
  const joggerCloth = page.getByRole('button', { name: 'Jogger cloth' });
  await hoodieCloth.click();
  await expect(hoodieCloth).toHaveAttribute('aria-pressed', 'true');
  await expect(joggerCloth).toHaveAttribute('aria-pressed', 'false');
  await joggerCloth.click();
  await page.locator('#animation-step').click();
  const roundBytes = await stageDownload(page, round);
  const imported = 'round-hood-local.glb';
  await page.locator('#model-file').setInputFiles({ name: imported, mimeType: 'model/gltf-binary', buffer: roundBytes });
  await expect(page.locator('#model-title')).toHaveText(imported, { timeout: 45000 });
  await expect(search).toHaveValue('');
  await page.getByRole('button', { name: `Remove local model ${imported}` }).click();
  await expect(page.locator('#model-title')).toHaveText('Choose a model');
  await expect(page.locator('#export-glb')).toBeDisabled();
  await page.close();
  const checks = all ? manifest.models.filter((item) => item !== ink && item !== animated)
    : manifest.models.filter((item) => hoodKeys.has(item.key) ||
      ['trickroommodelzanark-chibi-fit', parkside, detailedInk, inkCardboard, inkCardboardSketch].includes(item.key));
  for (const item of checks) {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 840 } });
    const urls = observe(tab);
    await tab.goto(`${base}#${item.key}`, { waitUntil: 'commit' });
    await opened(tab, item, urls);
    if (item.key === inkCardboard || item.key === inkCardboardSketch) {
      await expect(tab.locator(`[data-family="ink"] [data-model-key="${item.key}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(tab.locator('#trickroom-summary')).toContainText('21 joints · 12/12 expressions · Canonical layout');
      await stageDownload(tab, item);
    }
    if (hoodKeys.has(item.key)) {
      const bytes = item.key === roundHood ? roundBytes : await stageDownload(tab, item);
      const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
      const names = doc.nodes.filter((node) => node.mesh !== undefined).map(({ name }) => name ?? '');
      const bare = item.key === roundHood || item.key === 'zanark-ink-drape-ears';
      expect(names.some((name) => /headphones/i.test(name))).toBe(!bare);
      if (bare) {
        for (const side of ['Left', 'Right']) {
          const ear = doc.nodes.find(({ name }) => name === `${side} ear - soft outer shape`);
          expect(ear).toBeDefined();
          const p = doc.accessors[doc.meshes[ear.mesh].primitives[0].attributes.POSITION];
          expect(p.max[2]).toBeLessThan(.08);
          expect(p.min[2]).toBeLessThan(-.10);
        }
      }
    }
    const retired = await browser.newPage();
    const retiredRequests = observe(retired);
    await retired.goto(`${base}#box`);
    await expect(retired.locator('#viewport')).toHaveAttribute('data-ready', 'true');
    await expect(retired.locator('#model-title')).toHaveText('Choose a model');
    expect(retiredRequests).toEqual([]);
    await retired.close();
    await tab.close();
    console.log(`Opened ${item.key}`);
  }
  console.log(`${manifest.revision}: ${models.length} cards, ${checks.length + 2} distinct models, verified stage downloads.`);
} finally {
  await browser?.close();
  await site?.close();
}
