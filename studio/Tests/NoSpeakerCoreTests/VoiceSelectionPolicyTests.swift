import Testing
@testable import NoSpeakerCore

@Test func voiceDefaultPrefersNativeButPreservesExplicitSelection() {
    let p = VoiceSelectionPolicy.preferredID
    #expect(p(["piper:a.onnx", "av:tr"], "", true) == "av:tr")
    #expect(p(["piper:a.onnx", "say:Other", "say:Yelda"], "", true) == "say:Yelda")
    #expect(p(["piper:a.onnx", "say:Other", "say:Yelda"], "piper:a.onnx", true) == "piper:a.onnx")
    #expect(p(["piper:de_DE/a.onnx", "av:de"], "missing", false) == "av:de")
    #expect(p(["piper:ja_JP/a.onnx"], "", false) == "piper:ja_JP/a.onnx")
    #expect(p([], "say:Yelda", true) == "")
    #expect(p(["av:en", "say:Yelda"], "", false) == "av:en")
    #expect(p(["say:Other", "av:tr", "say:Yelda"], "av:tr", true) == "av:tr")
    #expect(p(["piper:a.onnx", "say:Other"], "piper:missing.onnx", true) == "say:Other")
}
