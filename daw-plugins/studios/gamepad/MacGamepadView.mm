// SPDX-License-Identifier: AGPL-3.0-only
#include "MacGamepadView.h"
#include "../SongSourceLinks.h"
#import <GameController/GameController.h>
#import <CoreHaptics/CoreHaptics.h>
#include <array>
#include <cmath>

namespace {
struct Slot {
    GCController* controller = nil;
    NSMutableDictionary<NSString*, CHHapticEngine*>* engines = nil;
    NSMutableDictionary<NSString*, id<CHHapticPatternPlayer>>* players = nil;
    juce::String identity;
    void stop() {
        for (id<CHHapticPatternPlayer> player in players.allValues)
            [player stopAtTime:CHHapticTimeImmediate error:nil];
        [players removeAllObjects];
        for (CHHapticEngine* engine in engines.allValues)
            [engine stopWithCompletionHandler:nil];
        [engines removeAllObjects];
    }
    void assign(GCController* next) {
        stop();
        controller = next;
        identity = next == nil ? juce::String{} : juce::Uuid().toString();
        engines = next == nil ? nil : [NSMutableDictionary dictionary];
        players = next == nil ? nil : [NSMutableDictionary dictionary];
    }
    bool pulse(GCHapticsLocality locality, double intensity, double sharpness, double seconds) {
        auto old = players[locality];
        if (old != nil) {
            [old stopAtTime:CHHapticTimeImmediate error:nil];
            [players removeObjectForKey:locality];
        }
        if (intensity <= 0.0) return true;
        NSError* error = nil;
        auto engine = engines[locality];
        if (engine == nil) {
            engine = [controller.haptics createEngineWithLocality:locality];
            if (engine == nil || ![engine startAndReturnError:&error]) return false;
            engines[locality] = engine;
        }
        NSArray* params = @[
            [[CHHapticEventParameter alloc] initWithParameterID:CHHapticEventParameterIDHapticIntensity value:float(intensity)],
            [[CHHapticEventParameter alloc] initWithParameterID:CHHapticEventParameterIDHapticSharpness value:float(sharpness)]
        ];
        auto event = [[CHHapticEvent alloc] initWithEventType:CHHapticEventTypeHapticContinuous parameters:params relativeTime:0 duration:seconds];
        auto pattern = [[CHHapticPattern alloc] initWithEvents:@[event] parameters:@[] error:&error];
        if (pattern == nil) return false;
        id<CHHapticPatternPlayer> player = [engine createPlayerWithPattern:pattern error:&error];
        if (player == nil || ![player startAtTime:CHHapticTimeImmediate error:&error]) return false;
        players[locality] = player;
        return true;
    }
    bool drive(double strong, double weak, double ms) {
        const auto localities = controller.haptics.supportedLocalities;
        if (localities.count == 0) return false;
        const double seconds = ms / 1000.0;
        const bool ok = [localities containsObject:GCHapticsLocalityLeftHandle] && [localities containsObject:GCHapticsLocalityRightHandle]
            ? pulse(GCHapticsLocalityLeftHandle,strong,0.1,seconds) && pulse(GCHapticsLocalityRightHandle,weak,0.8,seconds)
            : pulse(GCHapticsLocalityDefault,std::max(strong,weak),weak > strong ? 0.8 : 0.1,seconds);
        if (!ok) stop();
        return ok;
    }
};

// Only this instance's authenticated, bundled gamepad document can use the native bridge.
class MacGamepadView final : public juce::WebBrowserComponent, private juce::Timer {
public:
    MacGamepadView(const juce::String& url, const Options& options)
        : WebBrowserComponent(studio::songSourceLinkOptions(options, url, [this] { return active; })
            .withEventListener("tihuluMotorRequest",[this](juce::var msg) { motor(msg); })
            .withUserScript("if(window===window.top && location.href===" + juce::JSON::toString(url, true)
                            + ") window.tihuluEmbeddedGamepad=true;")), allowed(url) {
        startTimer(200);
    }
    ~MacGamepadView() override {
        stopTimer();
        for (auto& s : slots) s.stop();
    }
    bool pageAboutToLoad(const juce::String& url) override {
        if (url.upToFirstOccurrenceOf("#",false,false) == allowed) {
            active = true;
            startTimer(12);
            return true;
        }
        const juce::URL source(allowed);
        const auto localBlob = "blob:http://" + source.getDomain() + ":" + juce::String(source.getPort()) + "/";
        if (url != "about:blank" && !url.startsWith(localBlob)) return false;
        // The studio retires an expired lease by navigating to a local status document.
        // Release this document's motor identities before the replacement can run any script.
        active = false;
        stopTimer();
        for (auto& s : slots) s.assign(nil);
        lastReport.clear();
        return true;
    }
    void newWindowAttemptingToLoad(const juce::String&) override {}
private:
    juce::String allowed, lastReport;
    bool active = false;
    std::array<Slot,4> slots {};
    juce::uint32 lastDelivery = 0, lastScan = 0;
    void discover() {
        auto connected = GCController.controllers;
        std::array<bool,4> removed {};
        for (size_t i = 0; i < slots.size(); ++i)
            if (slots[i].controller != nil && [connected indexOfObjectIdenticalTo:slots[i].controller] == NSNotFound) {
                slots[i].assign(nil);
                removed[i] = true;
            }
        for (GCController* device in connected) {
            if (device.extendedGamepad == nil) continue;
            const auto found = std::any_of(slots.begin(),slots.end(),[&](const Slot& s){ return s.controller == device; });
            if (found) continue;
            for (size_t i = 0; i < slots.size(); ++i)
                if (slots[i].controller == nil && !removed[i]) { slots[i].assign(device); break; }
        }
    }
    void timerCallback() override {
        if (!active) return;
        const auto now = juce::Time::getMillisecondCounter();
        if (lastScan == 0 || now - lastScan >= 180) { discover(); lastScan = now; }
        juce::Array<juce::var> reports;
        bool any = false;
        for (const auto& slot : slots) {
            auto profile = slot.controller.extendedGamepad;
            if (profile == nil) { reports.add(juce::var()); continue; }
            any = true;
            juce::Array<juce::var> buttons, axes;
            GCControllerButtonInput* inputs[] = {profile.buttonA,profile.buttonB,profile.buttonX,profile.buttonY,
                profile.leftShoulder,profile.rightShoulder,profile.leftTrigger,profile.rightTrigger,
                profile.buttonOptions,profile.buttonMenu,profile.leftThumbstickButton,profile.rightThumbstickButton,
                profile.dpad.up,profile.dpad.down,profile.dpad.left,profile.dpad.right};
            for (auto input : inputs) buttons.add(double(input.value));
            for (auto v : {profile.leftThumbstick.xAxis.value,-profile.leftThumbstick.yAxis.value,
                           profile.rightThumbstick.xAxis.value,-profile.rightThumbstick.yAxis.value}) axes.add(double(v));
            auto data = new juce::DynamicObject;
            data->setProperty("name", juce::String::fromUTF8(slot.controller.vendorName.UTF8String ?: "Mac gamepad"));
            data->setProperty("identity",slot.identity);
            data->setProperty("motor",slot.controller.haptics.supportedLocalities.count > 0);
            data->setProperty("buttons",buttons); data->setProperty("axes",axes);
            reports.add(juce::var(data));
        }
        const int interval = any ? 12 : 200;
        if (getTimerInterval() != interval) startTimer(interval);
        const auto encoded = juce::JSON::toString(juce::var(reports),true);
        if (encoded == lastReport && now - lastDelivery < (any ? 100u : 500u)) return;
        lastReport = encoded;
        lastDelivery = now;
        emitEventIfBrowserIsVisible("tihuluControllerFrame",juce::var(reports));
    }
    static bool inRange(const juce::var& value, double lo, double hi) {
        if (!value.isDouble() && !value.isInt() && !value.isInt64()) return false;
        const auto n = double(value); return std::isfinite(n) && n >= lo && n <= hi;
    }
    void motor(const juce::var& msg) {
        if (!active) return;
        const juce::var index = msg.getProperty("index",{}), serial = msg.getProperty("request",{});
        // WebKit can bridge integral JavaScript numbers as NSNumber doubles.
        if (!inRange(index,0,double(slots.size() - 1)) || double(index) != std::trunc(double(index))
            || !inRange(serial,1,2147483647) || double(serial) != std::trunc(double(serial))) return;
        auto& slot = slots[size_t(int(index))];
        bool ok = false;
        if (slot.controller != nil && slot.identity == msg["identity"].toString()
            && [GCController.controllers indexOfObjectIdenticalTo:slot.controller] != NSNotFound) {
            if (msg["action"].toString() == "reset") { slot.stop(); ok = true; }
            else if (msg["action"].toString() == "play" && inRange(msg["strong"],0,1) && inRange(msg["weak"],0,1)
                     && inRange(msg["duration"],1,250))
                ok = slot.drive(double(msg["strong"]),double(msg["weak"]),double(msg["duration"]));
        }
        auto receipt = new juce::DynamicObject;
        receipt->setProperty("request",int(serial));
        receipt->setProperty("ok",ok);
        emitEventIfBrowserIsVisible("tihuluMotorReply",juce::var(receipt));
    }
};
}
std::unique_ptr<juce::WebBrowserComponent> tihulu::makeMacGamepadView(
    const juce::String& editorURL, const juce::WebBrowserComponent::Options& options) {
    return std::make_unique<MacGamepadView>(editorURL, options);
}
