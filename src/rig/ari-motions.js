import { createHuman } from '../models/human.js';
import { disposeModel } from '../model-io.js';
import { autoMap, humanoidClips, retargetMotion } from './humanoid.js';

export function ariMotions(target, map, options) {
  const { root: source } = createHuman();
  try {
    source.animations = humanoidClips(source, autoMap(source), options);
    return source.animations.map((clip) => {
      const transferred = retargetMotion(source, clip, target, map);
      transferred.name = clip.name.replace(/^Room \//, 'Ari /');
      return transferred;
    });
  } finally { disposeModel(source); }
}
