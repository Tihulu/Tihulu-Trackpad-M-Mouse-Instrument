# Xbox Studio — visible mapping near each control

Parent verified Mac/browser #526 `3dc040d146eb076f849b207ceb86bf9a9026df6d`. Owner requested labels next to the controller controls, ready-made presets and custom assignment without searching a separate map.

Changes: shared read-only mapping projection for preset, prepared/running and custom views; all 18 controls keep selectable physical anchors, mapped controls get fixed side labels connected by lines, selected control shows full route details. Narrow windows fall back to the full assignment list. The quick preset picker shows a proposed map before explicit Prepare; it never replaces the draft or starts anything. The current prepared or running map remains a distinct view. Compact labels use real note names / GM drum names / helper names, and complete descriptions preserve channel, number, layering and pedal mode. Any attached helper channel override is applied only to the non-note presentation, matching the prior quick map. No routing or device lifecycle change. Five focused shared-core tests authored; exact Swift/CI, actual window geometry, VoiceOver and physical use still need verification. No hardware acceptance credit (17/44, physical 0/12, independent UX 0/53). Semantic/hybrid matrix NOT_RUN. #526/#525 verified Mac delivery pins remain unchanged.

Owner conversation: [archive](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/history/2026-12-03-play-setup-chat/history/2026-12-03/play-setup-chat).

Source review found one remaining custom-editor string use after switching the dictionary from String to Assignment. The follow-up reads `.detail` and allows wrapped text. No route changes. Initial CI belongs to 5dbb8476; the corrected head requires its own CI.
