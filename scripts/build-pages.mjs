import { copyFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { build } from 'vite';
import { digest, pack, publicationFiles, publicLibrary } from './pages-library.mjs';

const output = join('dist', 'pages');
const catalog = await readFile(join('models', 'catalog.json'));
const files = publicationFiles(JSON.parse(catalog));
const library = publicLibrary(files);
const models = [...library.fitted, ...library.originals, ...library.extras];

// Replace the entire local adapter, not just the startup choice. The public
// module graph never evaluates the development globs or the restore script.
await build({
  configFile: false, envDir: false, base: './', mode: 'pages',
  resolve: { alias: { './local-shelf.js': resolve('src', 'pages', 'gallery.js') } },
  define: { __ROOM_LIBRARY__: JSON.stringify(library) },
  build: { outDir: output, copyPublicDir: false },
});
await copyFile(join('public', 'logo.svg'), join(output, 'logo.svg'));
const sizes = new Map();
for (const file of files) {
  const bytes = pack(file, await readFile(join('models', file.path)));
  const dest = join(output, file.url);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, bytes, { flag: 'wx' });
  sizes.set(file.url, bytes.length);
}
for (const id of ['box', 'ari', 'clean', 'beard', 'early']) {
  const source = id === 'box' ? join('docs', 'images', 'box-shelf.png') : join('docs', 'images', 'gallery', `${id}.png`);
  await copyFile(source, join(output, 'library', `${id}.png`));
}
const manifest = {
  revision: process.env.GITHUB_SHA ?? 'local',
  catalog: digest(catalog),
  models: models.map(({ key, name, path, url, preview, sha256, bytes }) =>
    ({ key, name, path, url, preview, sha256, bytes, transfer: sizes.get(url) })),
};
await writeFile(join(output, 'library.json'), JSON.stringify(manifest, null, 2) + '\n');
const allowed = new Set([...files.map((file) => file.url), ...models.map((model) => model.preview)]);
let total = 0;
for (const entry of await readdir(output, { recursive: true, withFileTypes: true })) {
  if (entry.isDirectory()) continue;
  const file = join(entry.parentPath, entry.name);
  const path = file.slice(output.length + 1).replaceAll('\\', '/');
  if (!entry.isFile() || (!allowed.delete(path) && !/^(index\.html|library\.json|logo\.svg|assets\/[\w-]+\.(js|css|png))$/.test(path))) {
    throw new Error(`Unexpected Pages output: ${path}`);
  }
  total += (await stat(file)).size;
}
if (allowed.size || total >= 1_000_000_000) throw new Error(`Incomplete or oversized Pages build (${total} bytes).`);
console.log(`Pages: ${models.length} models, ${total} bytes, catalog ${manifest.catalog}.`);
