# Tihulu Touch Instrument and MIDI Helper

Insert either plug-in in a Logic Pro software instrument track’s **MIDI FX** slot. Put a piano or synth in **Instrument**. In REAPER, place the VST3 before the instrument and monitor the MIDI input. Touch Instrument and MIDI Helper both send MIDI. To drive the trackpad actuator, route their output into **Tihulu Vocal Haptics** and enable hardware there.

- **Touch Instrument** plays eight frets across a major scale. With **Lowest** set to MIDI 60, the notes are C, D, E, F, G, A, B and high C. Slide horizontally to change notes. Choose a **Y axis** destination to control pitch bend, modulation, expression, filter, wah or sustain while playing. Multiple trackpad contacts can play a chord. A continuous control affects the chosen channel, and the most recently moved contact takes control.
- **MIDI Helper** passes the notes from a keyboard or existing MIDI part through to the instrument. Choose its MIDI channel under **Channel** and map X or Y under **Axis**. The first movement sends the current control position. Lifting the last contact restores the incoming keyboard’s latest value, or the default if the keyboard has not sent that control.
- **Hold sustain** sends CC64 while pressed. **Lock sustain** toggles the pedal. An incoming keyboard pedal can hold sustain independently. **Release all** releases the plug-in’s local notes and controls.
- Choose **Türkçe** in the top-right menu for the Turkish editor. Language, channel, control and root or axis are saved with the DAW project.

| Input | How to play |
| --- | --- |
| **Pointer / click-drag** | Press and drag on the editor surface using the trackpad, Magic Mouse or a standard mouse. This is the default when opening the editor. |
| **Trackpad finger contacts** (macOS) | Select the mode, bring the plug-in window forward and park the pointer over the playing surface. Lift your fingers and touch again. The focused AppKit view reads normalized finger positions when macOS supplies indirect contacts. Position corresponds to the trackpad itself. |
| **Magic Mouse swipe** (macOS) | Park the pointer over the playing surface, keep the mouse body still, then slide one finger across its top. A precise scroll gesture moves a virtual point relative to the last position. It starts at the center when entering the mode. Movement follows the Mac’s scrolling direction. Lifting the finger, cancellation, or 220 ms without movement ends the gesture. Momentum is ignored. The same mode can receive precise scrolling from a trackpad. |

**Physical acceptance.** Monitor the MIDI after the effect. Compare click-drag, two-finger trackpad notes and a one-finger Magic Mouse swipe. On a Magic Mouse, hold the body still and confirm that scrolling moves the point. Check horizontal note changes, vertical CC11, end-of-swipe release and silence during inertia. While holding notes, try remapping the channel, switching modes, bypassing the effect, moving focus away and reopening the editor. Verify that only the locally owned performance ends. Sound, latency, host forwarding, AppKit touch delivery and the physical actuator each require a check on the actual setup.

**Automated tests.** The portable `touch_routing` test covers multi-contact note ownership, overlap with an external MIDI keyboard, most recent upstream controller restoration, pitch-bend range, sustain ownership, channel changes, relative swipes, inertia and idle cancellation. `TihuluTouchInstrumentEditorTest` and `TihuluTouchHelperEditorTest` drive the actual JUCE editor pad, inspect the MIDI message bytes and sample offsets, and exercise bypass, state recall, audio stream restart and editor destruction.

## Türkçe

Logic’te bir yazılım enstrümanı kanalında **MIDI FX** yuvasına **Tihulu Touch Instrument** veya **Tihulu MIDI Helper** ekle. **Instrument** yuvasında bir piyano ya da synth aç. REAPER’da VST3 efektini ses üreten enstrümanın önüne yerleştir. Üst sağdan **Türkçe**’yi seç.

Touch Instrument’ta sekiz bölge sol baştaki notadan başlayarak majör diziyi çalar. Yatayda notayı, **Y ekseni** menüsünden seçersen dikeyde bükmeyi ya da kontrolü değiştirirsin. MIDI Helper’da klavyeni çalarken **Kanal**, **Eksen** ve **Kontrol** ile klavyenin kullandığı kanala ifade, modülasyon, filtre, wah, sustain ya da perde bükme gönderebilirsin. **Sustain basılı** düğmesini tuttuğun sürece pedal aktiftir. **Sustain kilidi** ikinci tıklamada kapanır.

- **İşaretçi / tıkla-sürükle** ile eklentideki alana tıkla ve sürükle.
- Mac’te **Trackpad parmak temasları** ile eklenti penceresini etkin tut. İşaretçiyi çalım alanında bırak, parmaklarını kaldır ve yeniden dokun. Trackpad üzerinde aynı anda birkaç notaya basabilirsin.
- **Magic Mouse kaydırma** ile işaretçiyi çalım alanında bırak. Fareyi yerinden oynatmadan üst yüzeyinde parmağını kaydır. Ekrandaki nokta son konumundan hareket eder. Parmak kalkınca veya 220 ms hareket gelmeyince üretilen nota bırakılır. Eylemsizlik kaydırması yeni nota üretmez.
