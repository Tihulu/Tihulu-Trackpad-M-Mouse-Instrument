// SPDX-License-Identifier: AGPL-3.0-or-later
// Anchor pitches measured from the stable body of each recorded pluck (A4 = 440 Hz).
const anchors = [[53, 52.92297], [55, 55.00331], [57, 56.98787], [59, 59.12307], [61, 60.95373], [63, 62.95932], [65, 64.94646], [67, 67.01767], [69, 69.1267], [71, 71.15557], [73, 72.83428], [75, 74.99143], [77, 76.98484], [79, 78.9884], [81, 81.10974], [83, 83.20625], [85, 85.03408], [87, 86.75316]];
const cached = new WeakMap();
export function loadKanun(context) {
  if (!cached.has(context)) {
    const ready = Promise.all(anchors.map(async ([key, midi]) => {
      const response = await fetch(new URL('./samples/kanun-' + key + '.flac', import.meta.url));
      if (!response.ok) throw new Error('Could not load the recorded kanun.');
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      return {midi, buffer};
    })).catch(error => {cached.delete(context); throw error;});
    cached.set(context, ready);
  }
  return cached.get(context);
}
