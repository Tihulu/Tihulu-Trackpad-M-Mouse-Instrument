# One Preview for the Xbox map and mobile kit

3 December 2026, Europe/Berlin. This session combined independently owned drafts and investigated a reproducible installation failure. Source, portable tests and remote CI are recorded separately from real-device evidence.

[Integration #529](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/529) `f6434901b55e23795752db82725a470208d67b0c` has two exact parents: #528 `46f7c681b71e3571d0a94968efb04a69eb6fc8db` and #527 `0552a217e7f98153daa72f85e465e96b59a7c9f5`. Both previously branched from #526. The production diffs were disjoint; no competing routing or editing engine was introduced. The only new file beyond the parents is [a cross-device regression](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/f6434901b55e23795752db82725a470208d67b0c/studio/Tests/NoSpeakerCoreTests/CombinedControllerKitTests.swift). It builds a two-controller patch, assigns different notes, channels and velocities to the same pad slot on the phone and tablet, remaps controller two and reloads the archive. It checks both controllers and both mobile routes. Local merged tree and remote tree matched. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076539708) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076539882).

### Player review

- First-time player: inspect the proposed Xbox map before Prepare; choose Phone or Tablet before editing the selected drum. The [editable example](example.html) reconstructs the test data.
- Working musician: a pad number shared by two devices can serve different parts. The combined regression verifies the first controller retains its own assignments after the second is edited.
- UI/UX designer: device, note, channel and velocity must be read together. A visual map is descriptive. Actual VoiceOver, hit targets on a device and sounds on the selected receiver require local observation.

### Recovering a successful package hidden by the API filter

Using #527 as a real test case, both direct HTTPS and the repository connector returned only the retrieval job from the exact-head PR workflow list with the success filter. The matching list without the status filter included completed, successful product run 47070829467. The original installer attempted to take the maximum of an empty list. [Installer draft #530](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/530), `cb54af7ac03f90b660d493d6fd7f8551d1524e05`, keeps the exact-head PR query and filters the response by workflow name, head, event, status and conclusion. All previous gate, checksum and provenance checks still apply. The test rejected five types of newer ineligible records, selected the latest qualifying record, and refused an empty eligible set. Red on parent, green on candidate. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076916647) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47076916345).

```mermaid
flowchart TD
  A[Fetch exact-head PR runs] --> B{Matching completed product success?}
  B -->|No| C[Stop with explanation]
  B -->|Yes| D[Select latest eligible run]
  D --> E[Verify artifact and source tree]
```

With the new selector and actual GitHub data, the downloaded #527 Mac image matched artifact 15702538105, SHA-256 `86f788d83e86cd66b9f54ed4e490e49dd0715398194be56ce274e7af49fedc5b`. The original #528 installer independently selected its published image (15703146515, SHA-256 `93462e21c905757e4df5d07a46eb2456347f8b8b6b9a0572382dfb32d0e073dd`). The candidate must still independently select and verify its own product artifact. See the later package receipt for that outcome.

At #529, 251 browser controller tests, three actual Chromium layout tests and the portable World live receiver suite passed locally. The source change has no measured physical or audible outcome. The local lexical matrix hit 9/10 at eight results; the Turkish browser query still missed. Optional semantic and hybrid were not measured. Product 17/44, physical/DAW/first sound 0/12, independent UX closures 0/53. The established physical queue and earlier installer pins retain their existing owners.
