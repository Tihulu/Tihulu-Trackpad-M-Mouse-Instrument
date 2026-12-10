// SPDX-License-Identifier: AGPL-3.0-or-later
// Anchor pitches measured from the stable body of each recorded pluck (A4 = 440 Hz).
import {PIANO_SAMPLE_BANKS} from '../mobile-studio/scale-sounds.js';
const cached = new WeakMap();
export function loadKanun(context) {
  if (!cached.has(context)) {
    const ready = Promise.all(PIANO_SAMPLE_BANKS.kanun.map(async ({file,midi}) => {
      const response = await fetch(new URL('./' + file, import.meta.url));
      if (!response.ok) throw new Error('Could not load the recorded kanun.');
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      return {midi, buffer};
    })).catch(error => {cached.delete(context); throw error;});
    cached.set(context, ready);
  }
  return cached.get(context);
}
