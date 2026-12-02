# Append-only archive protocol

For every coherent checkpoint in this Instrument project, preserve the following:

1. Date, timezone where actually known, source scope, agent/session identifier, and owner's requirements (technical paraphrase for the public copy; exact transcript only in a private export).
2. Decisions, alternatives rejected, reasoning stated to the owner, and requirements that remain unresolved. Keep prior decisions visible when superseded.
3. UI mockups, diagrams, layouts and plans as editable SVG, Mermaid, HTML or Markdown. Retain the original version before making a new revision. Distinguish a proposal, a reconstruction and an actual screenshot.
4. Commit/branch/PR references, exact CI run and artifact references, tests and failures. Record the actual result separately for source, portable/core, native synthetic, live geometry, physical device, DAW receipt and audible acceptance. Never infer one from another.
5. The three recurring review perspectives: first-time/Basic user, working musician, UI/UX designer. Record regressions and action items, not just successes.
6. Keep the public history sanitized. Original screenshots, messages, uploaded files and raw chat exports stay private/local; preserve filenames and hashes in a private manifest. Do not copy other project histories into this repository.
7. Update the index and append a note to #172 when a checkpoint is recorded. Do not rewrite old logs, force-push, modify stable branches, or publish a release as part of history maintenance. Coordinate active claims before editing a shared archive branch. A documentation-only record may be staged in a draft PR. 
8. If new evidence is unavailable, state that fact; do not synthesize missing transcripts or claim an automated archival process captured every conversation.

Suggested structure for new dated folders:

- session.md (conversation digest and chronology)
- decisions.md (when a session has many decisions)
- ui-*.svg / *.html (editable visual sources)
- routing.md / *.mmd (diagram sources)
- acceptance.md (test/physical evidence and remaining work)
- sources.md (provenance and coverage limitations when needed)

Every entry should say what is newly recorded versus inherited. Report full project percentages only against the audited acceptance inventory; CI job fractions are not product completion. Maintain an offline private copy for complete personal chat history and original attachments.
