#if os(macOS)
import Foundation
import Testing
@testable import NoSpeakerStudio

@Test @MainActor func backgroundControllersRestorePriorStateOnlyAfterTheirLastOwnerStops() {
    for original in [false, true] {
        for nativeStopsFirst in [false, true] {
            var setting = original
            var writes: [Bool] = []
            let monitor = StudioGamepadBackgroundMonitoring(read: { setting }, write: {
                setting = $0
                writes.append($0)
            })
            let native = UUID(), studioWindow = UUID()
            monitor.acquire(native)
            monitor.acquire(studioWindow)
            monitor.acquire(native)
            #expect(setting && writes == [true])
            let first = nativeStopsFirst ? native : studioWindow
            let last = nativeStopsFirst ? studioWindow : native
            monitor.release(first)
            monitor.release(first)
            #expect(setting && writes == [true])
            monitor.release(last)
            #expect(setting == original)
            #expect(writes == [true, original])

            // A later, independent run samples the then-current setting.
            setting = !original
            monitor.acquire(studioWindow)
            monitor.release(studioWindow)
            #expect(setting == !original)
        }
    }
}
#endif
