import { win32 } from 'node:path';

// Only the uncompressed, 64-bit little-endian Blender 4.5 files in this archive.
// Block code, DNA index, block size -> offset of a reviewed fixed-width path.
const paths = new Map([
  ['DATA:822:2088', 96], // File browser directory
  ['DATA:17:1092', 0], // Previously opened project
  ['DATA:240:1056', 32], // Packed image
  ['IM:244:1576', 232], // Image
  ['SC:743:6760', 1028], // Render output
]);

export function prepareBlenderCopy(data) {
  if (data.toString('ascii', 0, 12) !== 'BLENDER-v405') throw new Error('Unreviewed Blender format');
  let start = 12;
  while (start + 24 <= data.length) {
    const code = data.toString('ascii', start, start + 4).replace(/\0+$/, '');
    const size = data.readUInt32LE(start + 4);
    const type = data.readUInt32LE(start + 16);
    const offset = paths.get(`${code}:${type}:${size}`);
    start += 24;
    const end = start + size;
    if (end > data.length) throw new Error('Incomplete Blender block');
    if (offset !== undefined) {
      const field = data.subarray(start + offset, end);
      const stop = field.indexOf(0);
      if (stop < 0) throw new Error('Unterminated Blender path');
      const value = field.toString('utf8', 0, stop);
      if (/^[A-Za-z]:[\\/]/.test(value)) {
        const name = type === 822 ? '' : win32.basename(value);
        if (name && !/^[\w .-]+\.(png|blend)$/i.test(name)) throw new Error('Unreviewed Blender path');
        const relative = `//${name}`;
        if (relative.length > stop) throw new Error('Blender path exceeds field');
        field.fill(0, 0, stop);
        field.write(relative);
      }
    }
    start = end;
    if (code === 'ENDB') break;
  }
  if (start !== data.length || data.includes(':\\Users\\') || data.includes(':\\devdesk\\')) {
    throw new Error('Review the remaining Blender data before publication');
  }
}
