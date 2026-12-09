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

    auto view = tihulu::makeMacGamepadView(url);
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

    // Loading the real boot route grants a fresh lease, like opening another
    // editor. The original heartbeat receives 409 and must retire its own page.
    const auto lease = evaluate(*view, R"JS((() => {
        window.addEventListener('pagehide', () => { window.name = 'old-gamepad-released'; }, {once:true});
        void fetch(new URL('../boot.js', location.href), {cache:'no-store'});
        return 'requested';
    })())JS");
    if (lease != "requested") throw std::runtime_error("Could not request the replacement editor lease");

    awaitPage(*view, R"JS((() => {
        const heading = document.querySelector('main h1')?.textContent;
        const ended = heading === 'Studio session ended' || heading === 'Stüdyo oturumu sona erdi';
        const clean = location.protocol === 'blob:' && window.name === 'old-gamepad-released'
            && !window.tihuluEmbeddedGamepad && !window.TihuluFX && !document.querySelector('#rumble')
            && !Object.hasOwn(navigator, 'getGamepads');
        return ended && clean ? 'ready' : JSON.stringify({url:location.href, heading, name:window.name, clean});
    })())JS", "Original Gamepad editor was not retired");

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
            std::cout << "PASS packaged macOS Gamepad editor: WK native frames, vibration controls, lease retirement and stopped native polling\n";
        } catch (const std::exception& e) {
            std::cerr << "FAIL " << e.what() << '\n';
            return 1;
        }
    }
}
