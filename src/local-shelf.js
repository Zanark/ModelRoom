import { createShelf } from './shelf.js';

// Never walk the authoring tree for models. Some workspaces have only a subset.
const urls = import.meta.glob([
  '/.local/urban-avatar/Urban-Beat-Avatar-rigged.glb',
  '/.local/urban-avatar/Urban-Beat-Studio.glb',
  '/.local/urban-assembly/Urban-Beat-Assembled.glb',
  '/.local/urban-assembly-updated-hoodie/Urban-Beat-Updated-Hoodie.glb',
  '/.local/urban-supplied-headphones/Urban-Beat-Supplied-Headphones.glb',
  '/.local/urban-neck-clearance/Urban-Beat-Neck-Clearance.glb',
  '/.local/urban-ps1/Urban-Beat-PS1.glb',
  '/.local/urban-neck-trickroom/Urban-Beat-Neck-Clearance.glb',
  '/.local/urban-neck-expressions/Urban-Beat-Expressions.glb',
  '/.local/zanark-signature/Zanark-Signature.glb',
  '/.local/trickroom-zanark/TrickRoomModelZanark.glb',
  '/.local/trickroom-zanark/TrickRoomModelZanark-Mouth.glb',
  '/.local/trickroom-zanark-retro/TrickRoomModelZanark-Retro.glb',
  '/.local/trickroom-zanark-retro/TrickRoomModelZanark-Retro-Mouth.glb',
  '/.local/chibi-cat/Chibi-Cat.glb',
  '/.local/trickroom-zanark-chibi/TrickRoomModelZanark-Chibi.glb',
  '/.local/trickroom-zanark-chibi-ink/TrickRoomModelZanark-Chibi-Ink.glb',
  '/.local/joint-fit/TrickRoomModelZanark-Fit.glb',
  '/.local/zanark-ink-outline/TrickRoomModelZanark-Ink-Outline.glb',
  '/.local/joint-fit/TrickRoomModelZanark-Mouth-Fit.glb',
  '/.local/joint-fit/TrickRoomModelZanark-Retro-Fit.glb',
  '/.local/joint-fit/TrickRoomModelZanark-Retro-Mouth-Fit.glb',
  '/.local/joint-fit/Zanark-Ink-Cuffs.glb',
  '/.local/zanark-ink-final/Zanark-Ink-Final.glb',
  '/.local/zanark-ink-after-hours/Zanark-Ink-After-Hours.glb',
  '/.local/zanark-ink-parkside/Zanark-Ink-Parkside.glb',
  '/.local/zanark-ink-cardboard/Zanark-Ink-Cardboard.glb',
  '/.local/zanark-ink-cardboard-sketch/Zanark-Ink-Cardboard-Sketch.glb',
  '/.local/ink-studies/zanark-ink-drape/Zanark-Ink-Drape.glb',
  '/.local/ink-studies/zanark-ink-hood-up/Zanark-Ink-Hood-Up.glb',
  '/.local/ink-studies/zanark-ink-drape-ears/Zanark-Ink-Drape-Ears.glb',
  '/.local/ink-studies/zanark-ink-drape-round/Zanark-Ink-Drape-Round.glb',
  '/.local/joint-fit/TrickRoomModelZanark-Chibi-Fit.glb',
  '/.local/joint-fit/Chibi-Cat-Fit.glb',
  '/.local/joint-fit/Zanark-Signature-Fit.glb',
  '/.local/joint-fit/TrickRoom-DemoModelRoom-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Expressions-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Neck-Clearance-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Supplied-Headphones-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Updated-Hoodie-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Assembled-Fit.glb',
  '/.local/joint-fit/Urban-Beat-PS1-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Studio-Fit.glb',
  '/.local/joint-fit/Urban-Beat-Fit.glb',
  '/.local/urban-avatar/Urban-Beat-Avatar-rigged-animated.glb',
  '/.local/urban-avatar/Urban-Beat-Studio-animated.glb',
  '/.local/urban-assembly/Urban-Beat-Assembled-animated.glb',
  '/.local/urban-assembly-updated-hoodie/Urban-Beat-Updated-Hoodie-animated.glb',
  '/.local/urban-supplied-headphones/Urban-Beat-Supplied-Headphones-animated.glb',
  '/.local/urban-neck-clearance/Urban-Beat-Neck-Clearance-animated.glb',
  '/.local/urban-ps1/Urban-Beat-PS1-animated.glb',
  '/.local/urban-neck-trickroom/Urban-Beat-Neck-Clearance-animated.glb',
  '/.local/urban-neck-expressions/Urban-Beat-Expressions-animated.glb',
  '/.local/shelf-previews/*.png',
], { eager: true, query: '?url', import: 'default' });
const files = Object.entries(urls).map(([file, url]) => {
  const path = file.slice('/.local/'.length);
  return { path, url, edition: /^(joint-fit\/|zanark-ink-|ink-studies\/)/.test(path) ? 'joint-fit' : 'delivered' };
});

if (import.meta.env.DEV) {
  const cards = import.meta.glob('/.local/ink-studies/*/card.json', { eager: true, import: 'default' });
  for (const [path, study] of Object.entries(cards)) {
    const key = path.split('/').at(-2);
    if (key === 'zanark-ink-drape-no-headphones' ||
        !/^Zanark-Ink-[A-Za-z0-9-]+$/.test(study.stem) || study.stem.toLowerCase() !== key ||
        files.some((file) => file.path.endsWith(`/${study.stem}.glb`))) continue;
    const base = path.slice(0, -'card.json'.length);
    files.push({ path: `${study.stem}.glb`, url: `${base}${study.stem}.glb`, edition: 'joint-fit', study },
      { path: `shelf-previews/${key}.png`, url: `${base}preview.png` });
  }
}
export const { originals, fitted, extras } = createShelf(files);
export const gallery = null;
