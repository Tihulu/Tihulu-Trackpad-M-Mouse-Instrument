# Song data attribution

The musical note data in `kimseye-score.mjs` and the song-specific arrangement
data in `kimseye-arrangement.mjs` are distributed under the Creative Commons
Attribution-NonCommercial-ShareAlike 4.0 International license.

The reusable player, tuning editor and performance controls follow the
repository's downstream AGPL-3.0-only licensing policy. Original upstream
material retains its applicable MIT notice.

## Kimseye Etmem Şikâyet

Composition by Kemânî Sarkis Efendi (1885–1944).

The machine-readable melody is adapted from the SymbTr Turkish Makam Music
Symbolic Data Collection by M. Kemal Karaosmanoğlu and contributors, maintained
by the Music Technology Group at Universitat Pompeu Fabra. Cite M. K.
Karaosmanoğlu, “A Turkish Makam Music Symbolic Database for Music Information
Retrieval”, Proceedings of ISMIR, 2012.

The source revision is `246bbe362ef17cf9d200b5296e06473f29768be3`.
The original TXT SHA-256 is
`fa4f809bcfcb7af91b24198bd52b1f698af0932b046d208e89c39ed3451672d2`.

[Original transcription](https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/nihavent--sarki--kapali_curcuna--kimseye_etmem--kemani_sarkis_efendi.txt)

[SymbTr collection and license](https://github.com/MTG/SymbTr/tree/246bbe362ef17cf9d200b5296e06473f29768be3)

[CC BY-NC-SA 4.0 license](https://creativecommons.org/licenses/by-nc-sa/4.0/)

## Adaptations for Tihulu Instrument

Durations are converted from exact rational note values into integer ticks at
96 ticks per quarter. Repeats follow the expanded source. Source note identifiers,
spelling and 53-division pitch coordinates are retained. The source's three
unmeasured grace notes receive a configurable short duration borrowed from the
following note. The default is 12 ticks, preserving every measure boundary.

Lyrics are omitted. Structural phrase cues, accompaniment voicings, chord-bank
changes and practice annotations are authored for this implementation. The
three accompaniment styles are editorial performance arrangements. Their
voicings and transitions are editable.

The score-derived default uses the TXT pitch coordinates. This preserves the
one-comma-flat E and the B-flat grace note that a literal reading of the converted
MusicXML would misinterpret. The user's initial 49-division F-sharp proposal
is retained as a named comparison tuning. The score uses 48 divisions.

The song data license requires attribution, noncommercial use and share-alike
terms for adaptations of these data. Include this notice with redistributed
song data.
