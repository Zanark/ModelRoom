import { createHash } from 'node:crypto';
import { access, constants, copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const catalog = JSON.parse(await readFile(join('models', 'catalog.json'), 'utf8'));
if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.files)) {
  throw new Error('Unsupported published model catalog.');
}
let restored = 0;
let pointers = 0;
for (const file of catalog.files.filter((entry) => entry.shelf || entry.path.endsWith('-animated.glb'))) {
  if (!/^(?:[\w-]+\/)*[\w.-]+\.(glb|png)$/.test(file.path) ||
      !/^[a-f0-9]{64}$/.test(file.sha256) || !Number.isSafeInteger(file.bytes) || file.bytes <= 0) {
    throw new Error('Invalid published shelf entry.');
  }
  const destination = join('.local', ...file.path.split('/'));
  try {
    await access(destination, constants.F_OK);
    continue;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const source = join('models', ...file.path.split('/'));
  const bytes = await readFile(source);
  if (bytes.length < 256 && bytes.toString('utf8').replaceAll('\r\n', '\n') ===
      `version https://git-lfs.github.com/spec/v1\noid sha256:${file.sha256}\nsize ${file.bytes}\n`) {
    pointers++;
    continue;
  }
  if (bytes.length !== file.bytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256) {
    throw new Error(`Published model is missing, changed or still a Git LFS pointer: ${source}. Run git lfs pull.`);
  }
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(source, destination, constants.COPYFILE_EXCL);
  restored++;
}
console.log(`Published shelf: restored ${restored} missing assets; existing local authoring files preserved.`);
if (pointers) console.warn(`${pointers} optional shelf models are Git LFS pointers. Pull the wanted GLBs with Git LFS and restart to use them.`);
