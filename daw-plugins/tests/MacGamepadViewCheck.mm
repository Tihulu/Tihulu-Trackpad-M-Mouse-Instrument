// SPDX-License-Identifier: AGPL-3.0-only
#import <AppKit/AppKit.h>
#include <juce_audio_processors/juce_audio_processors.h>
#include "../studios/StudioSession.h"
#include "../studios/gamepad/MacGamepadView.h"
#include <iostream>
#include <memory>
#include <optional>
#include <stdexcept>

namespace {
void dispatchFor(double seconds) {
    @autoreleasepool {
        [[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:seconds]];
    }
}

juce::String evaluate(juce::WebBrowserComponent& view, const juce::String& script) {
    // WebKit can deliver a completion after a navigation or timeout.
    auto answer = std::make_shared<std::optional<juce::String>>();
    view.evaluateJavascript(script, [answer](auto result) {
        if (const auto* value = result.getResult()) *answer = value->toString();
        else if (const auto* error = result.getError()) *answer = error->message;
    });
    const auto deadline = juce::Time::getMillisecondCounterHiRes() + 2000;
    while (!answer->has_value() && juce::Time::getMillisecondCounterHiRes() < deadline) dispatchFor(0.01);
    return answer->value_or("JavaScript evaluation timed out");
}

void awaitPage(juce::WebBrowserComponent& view, const juce::String& check, const char* stage) {
    const auto deadline = juce::Time::getMillisecondCounterHiRes() + 25000;
    juce::String observed;
    do {
        observed = evaluate(view, check);
        if (observed == "ready") return;
        dispatchFor(0.08);
    } while (juce::Time::getMillisecondCounterHiRes() < deadline);
    throw std::runtime_error((juce::String(stage) + ": " + observed).toStdString());
}

void run(const juce::File& archive) {
    if (!archive.existsAsFile()) throw std::runtime_error("Missing Gamepad VST3 editor archive");
    std::unique_ptr<juce::AudioProcessor> processor(createPluginFilter());
    auto& studio = dynamic_cast<StudioSession&>(*processor);
    processor->prepareToPlay(48000, 512);
    const auto url = studio.openStudioForArchive(archive);
    if (url.isEmpty()) throw std::runtime_error("Gamepad processor did not open its packaged studio");

    // Keep the witness outside WebKit. window.name can be cleared when the
    // old document is replaced, even after its pagehide listener ran.
    auto pagehide = std::make_shared<std::optional<juce::var>>();
    const auto probe = juce::WebBrowserComponent::Options{}.withEventListener(
        "tihuluFixturePagehide", [pagehide](juce::var report) { *pagehide = std::move(report); });
    auto view = tihulu::makeMacGamepadView(url, probe);
    juce::DocumentWindow host("Gamepad Studio test", juce::Colours::black, 0);
    host.setUsingNativeTitleBar(true);
    view->setSize(900, 620);
    host.setContentNonOwned(view.get(), true);
    host.centreWithSize(900, 620);
    host.setVisible(true);
    view->goToURL(url);

    // The adapter begins with no entries. Only a frame from the native view
    // produces four slots, including four nulls on a machine without controllers.
    awaitPage(*view, R"JS((() => {
        const panel = document.querySelector('#rumble');
        const status = {
            href: location.href,
            adapter: window.tihuluEmbeddedGamepad === true && Object.hasOwn(navigator, 'getGamepads'),
            slots: navigator.getGamepads?.().length,
            ready: !!window.TihuluFX?.attachRumbleReturn,
            enabledByDefault: panel?.querySelector('[name="enabled"]')?.checked,
            recipients: panel?.querySelectorAll('[name="slot"]').length,
            returnControl: !!panel?.querySelector('[name="listen"]'),
            start: !!document.querySelector('#start-button')
        };
        return status.adapter && status.slots === 4 && status.ready && status.enabledByDefault === false
            && status.recipients === 4 && status.returnControl && status.start ? 'ready' : JSON.stringify(status);
    })())JS", "Packaged Gamepad Studio or its native adapter did not start");

    // Capture the actual output before replacing the lease. The adapter's
    // pagehide listener runs first, so the native witness sees its cleared
    // gamepads and the bridge's disconnected MIDI port on the original page.
    const auto armed = evaluate(*view, R"JS((() => {
        window.fixtureLeaseProbeArmed = false;
        navigator.requestMIDIAccess().then(access => {
            const port = access.outputs.get(window.TihuluFX.outputId);
            const sourceURL = location.href;
            if (!port) return;
            window.addEventListener('pagehide', () => {
                window.__JUCE__.backend.emitEvent('tihuluFixturePagehide', {
                    url: sourceURL,
                    pads: navigator.getGamepads().length,
                    midiState: port.state,
                    midiConnection: port.connection
                });
            }, {once:true});
            window.fixtureLeaseProbeArmed = true;
        });
        return 'arming';
    })())JS");
    if (armed != "arming") throw std::runtime_error("Could not arm the native cleanup witness");
    awaitPage(*view, "window.fixtureLeaseProbeArmed === true ? 'ready' : 'waiting'",
              "Could not capture the original Gamepad MIDI output");

    // Loading the real boot route grants a fresh lease, like opening another
    // editor. The original heartbeat receives 409 and must retire its own page.
    const auto lease = evaluate(*view, R"JS((() => {
        void fetch(new URL('../boot.js', location.href), {cache:'no-store'});
        return 'requested';
    })())JS");
    if (lease != "requested") throw std::runtime_error("Could not request the replacement editor lease");

    awaitPage(*view, R"JS((() => {
        const heading = document.querySelector('main h1')?.textContent;
        const ended = heading === 'Studio session ended' || heading === 'Stüdyo oturumu sona erdi';
        const status = {
            url: location.href, heading,
            blob: location.protocol === 'blob:',
            adapterRemoved: !window.tihuluEmbeddedGamepad,
            bridgeRemoved: !window.TihuluFX,
            rumbleRemoved: !document.querySelector('#rumble'),
            gamepadsRemoved: !Object.hasOwn(navigator, 'getGamepads')
        };
        return ended && status.blob && status.adapterRemoved && status.bridgeRemoved
            && status.rumbleRemoved && status.gamepadsRemoved ? 'ready' : JSON.stringify(status);
    })())JS", "Original Gamepad editor was not retired");

    const auto witnessDeadline = juce::Time::getMillisecondCounterHiRes() + 2000;
    while (!pagehide->has_value() && juce::Time::getMillisecondCounterHiRes() < witnessDeadline) dispatchFor(0.01);
    if (!pagehide->has_value()) throw std::runtime_error("Original Gamepad pagehide did not reach the native witness");
    const auto& report = pagehide->value();
    const auto pads = report["pads"];
    const bool padsCleared = (pads.isInt() || pads.isInt64() || pads.isDouble()) && double(pads) == 0.0;
    if (report["url"].toString() != url || !padsCleared
        || report["midiState"].toString() != "disconnected" || report["midiConnection"].toString() != "closed")
        throw std::runtime_error(("Original Gamepad pagehide cleanup failed: " + juce::JSON::toString(report,true)).toStdString());

    // The replacement remains visible. Even an empty native controller frame
    // would be sent every 500 ms if the revoked document's polling stayed active.
    const auto observer = evaluate(*view, R"JS((() => {
        window.retiredFrames = 0;
        window.__JUCE__.backend.addEventListener('tihuluControllerFrame', () => ++window.retiredFrames);
        return 'listening';
    })())JS");
    if (observer != "listening") throw std::runtime_error("Could not observe the retirement document");
    dispatchFor(1.3);
    if (evaluate(*view, "String(window.retiredFrames)") != "0")
        throw std::runtime_error("Native gamepad frames continued after retirement");
    host.clearContentComponent();
    studio.stopStudio();
    processor->releaseResources();
}
}

int main(int argc, char** argv) {
    @autoreleasepool {
        try {
            if (argc != 2) throw std::runtime_error("Pass the archive embedded inside the Gamepad VST3");
            [NSApplication sharedApplication];
            [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
            juce::ScopedJuceInitialiser_GUI gui;
            [NSApp finishLaunching];
            run(juce::File::getCurrentWorkingDirectory().getChildFile(juce::String::fromUTF8(argv[1])));
            std::cout << "PASS packaged macOS Gamepad editor: native pagehide witness, MIDI and adapter cleanup, lease retirement and stopped native polling\n";
        } catch (const std::exception& e) {
            std::cerr << "FAIL " << e.what() << '\n';
            return 1;
        }
    }
}
