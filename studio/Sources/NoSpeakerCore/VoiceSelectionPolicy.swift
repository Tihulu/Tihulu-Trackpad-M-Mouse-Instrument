/// Preserve an explicit available selection; otherwise prefer native speech.
public enum VoiceSelectionPolicy {
    public static func preferredID(availableIDs: [String], selectedID: String, preferYelda: Bool) -> String {
        if !selectedID.isEmpty, availableIDs.contains(selectedID) { return selectedID }
        if preferYelda, availableIDs.contains("say:Yelda") { return "say:Yelda" }
        return availableIDs.first(where: { $0.hasPrefix("say:") || $0.hasPrefix("av:") })
            ?? availableIDs.first ?? ""
    }
}
