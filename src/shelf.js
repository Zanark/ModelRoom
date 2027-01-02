export const inkCuffs = 'zanark-ink-cuffs';
export const inkFinal = 'zanark-ink-final';
export const afterHours = 'zanark-ink-after-hours';
export const parkside = 'zanark-ink-parkside';
export const detailedInk = 'trickroommodelzanark-ink-outline';
export const roundHood = 'zanark-ink-drape-round';
export const inkCardboard = 'zanark-ink-cardboard';
export const inkCardboardSketch = 'zanark-ink-cardboard-sketch';
export const inkHoods = [
  ['Zanark-Ink-Drape', 'Zanark / Ink Drape', 'Rounded hood down / headphones',
    'The oversized round hood rests against the sweatshirt. Orbit from above to see the rim and lining.'],
  ['Zanark-Ink-Hood-Up', 'Zanark / Ink Hood Up', 'Hood worn / ivory headset',
    'The hood sits over the black hair with fringe visible in the opening. The headset sits outside the cloth.'],
  ['Zanark-Ink-Drape-Ears', 'Zanark / Ink Gathered Hood', 'Gathered hood down / no headphones',
    'The gathered hood rests against the sweatshirt. The hair tucks around two ears seated where the headphones used to rest.'],
  ['Zanark-Ink-Drape-Round', 'Zanark / Ink Round Hood', 'Rounded hood down / no headphones',
    'The round, hollow hood rests against the sweatshirt. The side locks frame the ears instead of meeting a headset.'],
].map(([stem, name, detail, description]) => {
  const key = stem.toLowerCase();
  return { stem, key, folder: `ink-studies/${key}`, name, detail, description };
});

const inkSource = 'trickroommodelzanark-chibi-ink';
const ink = new Map([
  [inkCardboard, ['Zanark / Ink Cardboard', 'PS1-style KC carton / Chibi Ink headphones',
    'K and C are the eyes. Pause the Studio demo at 2 seconds to see both blink into dashes. Only the carton is pixelated; the headphones and outfit keep their Chibi Ink finish.']],
  [inkCardboardSketch, ['Zanark / Ink Cardboard Sketch', 'All-Ink KC carton / Chibi Ink headphones',
    'A soft, hand-drawn cardboard head with rounded corners, crayon edges and folded paper flaps. The K and C wink separately and close to dashes. The pixel carton is a separate model.']],
  [detailedInk, ['Zanark / Detailed Ink Outline', 'Fitted / black hair and graphite']],
  [parkside, ['Zanark / Ink Parkside', 'Open overshirt / olive cargos']],
  [afterHours, ['Zanark / Ink After Hours', 'Layered tee / black cargos']],
  [inkFinal, ['Zanark / Ink Final', 'Black hair / open cuffs']],
  [inkCuffs, ['Zanark / Ink Cuffs', 'Open cuffs / curved blink']],
]);
export const families = {
  ink: 'Zanark Ink',
  detailed: 'Zanark Detailed',
  crayon: 'Zanark Chibi Crayon',
  signature: 'Zanark Signature',
  cat: 'Chibi Cat',
  urban: 'Urban Beat',
};

export function modelFamilies(models) {
  return Object.entries(families).map(([key, name]) => ({
    key, name, models: models.filter((model) => model.family === key),
  })).filter((group) => group.models.length);
}

const originals = [
  ['urban-beat', 'urban-avatar', 'Urban Beat / Rigged', 'urban-avatar/Urban-Beat-Avatar-rigged', 'urban-beat-avatar'],
  ['urban-beat-studio', 'urban-studio', 'Urban Beat / Studio', 'urban-avatar/Urban-Beat-Studio'],
  ['urban-beat-assembled', 'urban-assembly', 'Urban Beat / Assembled', 'urban-assembly/Urban-Beat-Assembled'],
  ['urban-beat-updated-hoodie', 'urban-updated-hoodie', 'Urban Beat / Updated Hoodie', 'urban-assembly-updated-hoodie/Urban-Beat-Updated-Hoodie'],
  ['urban-beat-supplied-headphones', 'urban-supplied-headphones', 'Urban Beat / Supplied Headphones', 'urban-supplied-headphones/Urban-Beat-Supplied-Headphones'],
  ['urban-beat-neck-clearance', 'urban-neck-clearance', 'Urban Beat / Neck Clearance', 'urban-neck-clearance/Urban-Beat-Neck-Clearance'],
  ['urban-beat-ps1', 'urban-ps1', 'Urban Beat / PS1', 'urban-ps1/Urban-Beat-PS1'],
  ['trickroom-demomodelroom', 'trickroom-demo', 'Urban Beat / Lightweight Demo', 'urban-neck-trickroom/Urban-Beat-Neck-Clearance', 'TrickRoom-DemoModelRoom'],
  ['urban-beat-expressions', 'urban-expressions', 'Urban Beat / Expressions', 'urban-neck-expressions/Urban-Beat-Expressions'],
].map(([key, button, name, stem, filename = key]) => ({
  key, name, filename, family: 'urban', detail: 'Original', button: `${button}-model`, path: `${stem}.glb`,
}));

for (const [folder, filename, name, family] of [
  ['zanark-signature', 'Zanark-Signature', 'Zanark / Signature', 'signature'],
  ['chibi-cat', 'Chibi-Cat', 'Chibi Cat', 'cat'],
  ['trickroom-zanark', 'TrickRoomModelZanark', 'Zanark / Detailed', 'detailed'],
  ['trickroom-zanark', 'TrickRoomModelZanark-Mouth', 'Zanark / Detailed Mouth', 'detailed'],
  ['trickroom-zanark-retro', 'TrickRoomModelZanark-Retro', 'Zanark / Retro', 'detailed'],
  ['trickroom-zanark-retro', 'TrickRoomModelZanark-Retro-Mouth', 'Zanark / Retro Mouth', 'detailed'],
  ['trickroom-zanark-chibi', 'TrickRoomModelZanark-Chibi', 'Zanark / Chibi Crayon', 'crayon'],
  ['trickroom-zanark-chibi-ink', 'TrickRoomModelZanark-Chibi-Ink', 'Zanark / Chibi Ink', 'ink'],
]) {
  const key = filename.toLowerCase();
  originals.push({ key, name, filename, family, detail: 'Original', stage: true, path: `${folder}/${filename}.glb`,
    button: `${key.replace('trickroommodelzanark', 'trickroom-zanark')}-model` });
}

export function createShelf(files) {
  const urls = new Map(files.map((file) => [file.path, file]));
  const preview = (key) => urls.get(`shelf-previews/${key}.png`)?.url;
  const fitted = files.filter((file) => file.edition === 'joint-fit' && file.path.endsWith('.glb')).map((file) => {
    const filename = file.path.split('/').at(-1).slice(0, -4);
    const key = filename.toLowerCase();
    const hood = inkHoods.find((edition) => edition.key === key);
    const source = key === detailedInk ? 'trickroommodelzanark'
      : ink.has(key) || hood || file.study ? inkSource : key.slice(0, -4);
    const original = originals.find((asset) => asset.key === source);
    if (!original) throw new Error(`Unknown fitted model: ${filename}`);
    const [name, detail, description] = ink.get(key) ?? [hood?.name ?? file.study?.name ?? `${original.name} / Fit`,
      hood?.detail ?? file.study?.detail ?? 'Joint fit', hood?.description ?? file.study?.description];
    return { ...file, key, name, detail, description,
      filename, source, family: original.family, preview: preview(key), button: `${key}-model`, stage: original.stage };
  });
  const base = originals.map((asset) => ({ ...asset, ...urls.get(asset.path), preview: preview(asset.key) }));
  const extras = files.filter(({ path }) => path.endsWith('-animated.glb')).map((file) => {
    const parent = base.find((item) => item.path.replace(/\.glb$/, '-animated.glb') === file.path);
    if (!parent) throw new Error(`Unknown animated model: ${file.path}`);
    const key = `animated-${parent.key}`;
    return { ...file, key, name: `${parent.name} / Animated`, filename: `${parent.filename}-animated`,
      family: parent.family, detail: 'Animated / six clips', preview: parent.preview, button: `${key}-model`,
      description: 'Includes six embedded animation clips. Choose a clip in Bring it to life.' };
  });
  return { originals: base, fitted, extras };
}
