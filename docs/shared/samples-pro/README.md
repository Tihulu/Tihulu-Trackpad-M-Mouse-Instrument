# TIHULU Studio recordings

Studio is the default for new sessions. The Studio / Classic switch chooses the recording or the original synthesis where both are available. It does not change note messages, pitch bends, velocity or saved instrument IDs. The recorded Kanun remains a separate choice in Scale Piano.

## Recordings and licenses

The audio assets retain their own licenses. The credits include the original contributors and a description of the edits.

- [Alexander Holm’s Salamander Grand Piano](piano-grand-CREDITS.md) · Yamaha C5, 29 recorded keys with soft, medium and hard takes, stereo.
- [Bağlama notes by fcerim](saz-BAGLAMA.md) · 30 separate plucks.
- [Ud, ney, tanbur, yaylı tanbur and cümbüş](saz-TURKISH.md).
- [Kemençe, zurna, kaval and duduk](extra-MORE-RECORDINGS.md).
- [Kanun recordings](../../scale-piano/samples/CREDITS.md).
- [Orchestral and acoustic instruments](acoustic-CREDITS.md) · guitar, bass, organ, woodwinds, strings, brass and mallets.
- [Acoustic drums and percussion](../drum-samples/CREDITS.md) and [strike sources](../drum-samples/SOURCES.tsv).

## Format

The files next to this document contain independently decodable, concatenated FLAC streams. The byte ranges, measured MIDI roots, optional loop times (seconds), dynamics layers (zero based) and gain trims are in [studio-map.mjs](../studio-map.mjs). Each filename includes the first 14 hexadecimal digits of its SHA-256 digest. The original filenames mentioned in the credits refer to the unbundled streams.

The renderer chooses recordings at the requested dynamic and pitch. Neighboring keys share the closest anchor. Some variations, including felt and bright piano, use filtering on a related recording. All other instruments without recordings use synthesis. Playback starts immediately from the nearest loaded sample or a model during loading. Late downloads never replay a released note. Each player caches decoded audio within a memory budget.

Switching to Classic retains the old acoustic models, and the original synth programs also remain directly selectable. Electronic drum machines keep their electronic sounds.
