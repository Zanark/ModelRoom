export const inkCuffs = 'zanark-ink-cuffs';
export const inkFinal = 'zanark-ink-final';
export const afterHours = 'zanark-ink-after-hours';
export const parkside = 'zanark-ink-parkside';
export const detailedInk = 'trickroommodelzanark-ink-outline';
const inkSource = 'trickroommodelzanark-chibi-ink';
const ink = new Map([
  [detailedInk, ['TrickRoomModelZanark / Ink Outline', 'Full-size / black hair and graphite']],
  [parkside, ['Zanark / Ink Parkside', 'Open overshirt / olive cargos']],
  [afterHours, ['Zanark / Ink After Hours', 'Layered tee / black cargos']],
  [inkFinal, ['Zanark / Ink Final', 'Black hair / open cuffs']],
  [inkCuffs, ['Zanark / Ink Cuffs', 'Open cuffs / curved blink']],
]);
const order = [parkside, afterHours, inkFinal, 'trickroommodelzanark-fit', detailedInk, inkCuffs, 'trickroommodelzanark-chibi-fit', 'chibi-cat-fit'];

const originals = [
  ['urban-beat', 'urban-avatar', 'Urban Beat', 'urban-avatar/Urban-Beat-Avatar-rigged', 'urban-beat-avatar'],
  ['urban-beat-studio', 'urban-studio', 'Urban Beat / Studio', 'urban-avatar/Urban-Beat-Studio'],
  ['urban-beat-assembled', 'urban-assembly', 'Urban Beat / Assembled', 'urban-assembly/Urban-Beat-Assembled'],
  ['urban-beat-updated-hoodie', 'urban-updated-hoodie', 'Urban Beat / Updated Hoodie', 'urban-assembly-updated-hoodie/Urban-Beat-Updated-Hoodie'],
  ['urban-beat-supplied-headphones', 'urban-supplied-headphones', 'Urban Beat / Supplied Headphones', 'urban-supplied-headphones/Urban-Beat-Supplied-Headphones'],
  ['urban-beat-neck-clearance', 'urban-neck-clearance', 'Urban Beat / Neck Clearance', 'urban-neck-clearance/Urban-Beat-Neck-Clearance'],
  ['urban-beat-ps1', 'urban-ps1', 'Urban Beat / PS1', 'urban-ps1/Urban-Beat-PS1'],
  ['trickroom-demomodelroom', 'trickroom-demo', 'TrickRoom-DemoModelRoom', 'urban-neck-trickroom/Urban-Beat-Neck-Clearance', 'TrickRoom-DemoModelRoom'],
  ['urban-beat-expressions', 'urban-expressions', 'Urban Beat / Expressions', 'urban-neck-expressions/Urban-Beat-Expressions'],
].map(([key, button, name, stem, filename = key]) => ({ key, name, filename, button: `${button}-model`, path: `${stem}.glb` }));

for (const [folder, filename, name = filename] of [
  ['zanark-signature', 'Zanark-Signature', 'Zanark / Signature'],
  ['chibi-cat', 'Chibi-Cat', 'Chibi Cat'],
  ...['', '-Mouth', '-Retro', '-Retro-Mouth', '-Chibi', '-Chibi-Ink'].map((suffix) =>
    [`trickroom-zanark${suffix.replace('-Mouth', '').toLowerCase()}`, `TrickRoomModelZanark${suffix}`]),
]) {
  const key = filename.toLowerCase();
  originals.push({ key, name, filename, stage: true, path: `${folder}/${filename}.glb`,
    button: `${key.replace('trickroommodelzanark', 'trickroom-zanark')}-model` });
}

export function createShelf(files) {
  const urls = new Map(files.map((file) => [file.path, file]));
  const preview = (key) => urls.get(`shelf-previews/${key}.png`)?.url;
  const fitted = files.filter((file) => file.edition === 'joint-fit' && file.path.endsWith('.glb')).map((file) => {
    const filename = file.path.split('/').at(-1).slice(0, -4);
    const key = filename.toLowerCase();
    const source = key === detailedInk ? 'trickroommodelzanark'
      : ink.has(key) || file.study ? inkSource : key.slice(0, -4);
    const original = originals.find((asset) => asset.key === source);
    if (!original) throw new Error(`Unknown fitted model: ${filename}`);
    const [name, detail] = ink.get(key) ?? [file.study?.name ?? `${original.name} / Fit`, file.study?.detail];
    return { ...file, key, name, detail, filename, source, preview: preview(key), button: `${key}-model`, stage: original.stage };
  });
  const rank = ({ key }) => order.includes(key) ? order.indexOf(key) : order.length;
  fitted.sort((a, b) => rank(a) - rank(b));
  return {
    originals: originals.map((asset) => ({ ...asset, ...urls.get(asset.path), preview: preview(asset.key) })),
    fitted,
  };
}
