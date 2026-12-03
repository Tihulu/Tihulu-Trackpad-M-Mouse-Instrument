#if os(macOS)
import SwiftUI

/// Keep the same focusable control as recovery gives way to pairing.
struct BuilderPairingAction: View {
    let recoveryNotice: String?
    let retry: () -> Void
    let pair: () -> Void

    var body: some View {
        Button(recoveryNotice == nil ? "Set up browser pairing" : "Retry Builder output release",
               action: recoveryNotice == nil ? pair : retry)
            .accessibilityHint(recoveryNotice ?? "Prepare the selected device for a browser connection check.")
    }
}
#endif
