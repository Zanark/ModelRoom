import { expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inkHoods } from '../../src/shelf.js';

export const stageEditions = [
  ['Zanark-Signature', 'zanark-signature', false, 'Zanark / Signature'],
  ['TrickRoomModelZanark', 'trickroom-zanark', false, 'Zanark / Detailed'],
  ['TrickRoomModelZanark-Mouth', 'trickroom-zanark', true, 'Zanark / Detailed Mouth'],
  ['TrickRoomModelZanark-Retro', 'trickroom-zanark-retro', false, 'Zanark / Retro'],
  ['TrickRoomModelZanark-Retro-Mouth', 'trickroom-zanark-retro', true, 'Zanark / Retro Mouth'],
  ['Chibi-Cat', 'chibi-cat', true, 'Chibi Cat'],
  ['TrickRoomModelZanark-Chibi', 'trickroom-zanark-chibi', false, 'Zanark / Chibi Crayon'],
  ['TrickRoomModelZanark-Chibi-Ink', 'trickroom-zanark-chibi-ink', false, 'Zanark / Chibi Ink'],
].map(([stem, folder, mouth, title = stem]) => {
  return { stem, key: stem.toLowerCase(), mouth, title, file: join('.local', folder, `${stem}.glb`) };
});

export const fittedStages = stageEditions.map(({ stem, title, mouth, key }) => {
  const ink = key === 'trickroommodelzanark-chibi-ink';
  const name = ink ? 'Zanark-Ink-Cuffs' : `${stem}-Fit`;
  return {
    stem: name, source: key, key: name.toLowerCase(), mouth,
    title: ink ? 'Zanark / Ink Cuffs' : `${title} / Fit`, file: join('.local', 'joint-fit', `${name}.glb`),
  };
});
fittedStages.push({
  stem: 'Zanark-Ink-Final', key: 'zanark-ink-final', source: 'trickroommodelzanark-chibi-ink',
  title: 'Zanark / Ink Final', mouth: false, file: join('.local', 'zanark-ink-final', 'Zanark-Ink-Final.glb'),
}, {
  stem: 'Zanark-Ink-After-Hours', key: 'zanark-ink-after-hours', source: 'trickroommodelzanark-chibi-ink',
  title: 'Zanark / Ink After Hours', mouth: false, file: join('.local', 'zanark-ink-after-hours', 'Zanark-Ink-After-Hours.glb'),
}, {
  stem: 'Zanark-Ink-Parkside', key: 'zanark-ink-parkside', source: 'trickroommodelzanark-chibi-ink',
  title: 'Zanark / Ink Parkside', mouth: false, file: join('.local', 'zanark-ink-parkside', 'Zanark-Ink-Parkside.glb'),
}, {
  stem: 'TrickRoomModelZanark-Ink-Outline', key: 'trickroommodelzanark-ink-outline', source: 'trickroommodelzanark',
  title: 'Zanark / Detailed Ink Outline', mouth: false,
  file: join('.local', 'zanark-ink-outline', 'TrickRoomModelZanark-Ink-Outline.glb'),
});
fittedStages.push(...inkHoods.map(({ key, folder, stem, name: title }) => ({
  stem, key, title, source: 'trickroommodelzanark-chibi-ink', mouth: false,
  file: join('.local', folder, `${stem}.glb`),
})));

const catalog = JSON.parse(readFileSync(join('models', 'catalog.json'), 'utf8'));
const installed = catalog.files.filter((item) => item.path.endsWith('.glb'))
  .map((item) => join('.local', ...item.path.split('/')));
export const installedCount = 1 + installed.filter(existsSync).length;

export async function openInspector(page) {
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true');
  // Legacy interaction cases expose controls; settings.spec.mjs checks collapsed startup.
  await page.locator('.inspector > details').evaluateAll((panels) => {
    for (const panel of panels) panel.open = true;
  });
}
