// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Performance.h"
#if JUCE_MAC
#include <dlfcn.h>
#endif

namespace tihulu::vocal {
class Motor final : private juce::Thread {
public:
    enum Status { off, starting, ready, missingLibrary, unavailable, reserved, interrupted };
    Motor() : Thread("Tihulu Vocal Haptics output") {}
    ~Motor() override {
        disarm();
        signalThreadShouldExit();
        notify();
        stopThread(-1);
    }
    void arm() { // Editor/message thread only.
       #if JUCE_MAC
        if (!isThreadRunning()) startThread();
        clear();
        state.store(starting);
        wanted.store(true);
        notify();
       #endif
    }
    void disarm() {
        wanted.store(false);
        session.fetch_add(1);
        clear();
        notify();
    }
    void clear() { continuous.store(0); attack.store(0); }
    void publish(std::uint32_t cue, std::uint32_t newAttack) {
        if (!wanted.load(std::memory_order_relaxed)) return;
        const auto now = std::uint64_t(juce::Time::getMillisecondCounter()) << 32;
        continuous.store(now | cue);
        if (newAttack) attack.store(now | newAttack);
    }
    Status status() const { return state.load(); }
    bool requested() const { return wanted.load(); }
private:
    std::atomic<bool> wanted {false};
    std::atomic<unsigned> session {0};
    std::atomic<Status> state {off};
    std::atomic<std::uint64_t> continuous {0}, attack {0};
    static_assert(std::atomic<std::uint64_t>::is_always_lock_free, "64-bit cue publication must be lock-free");
   #if JUCE_MAC
    static juce::File libraryFile() {
        Dl_info info {};
        if (!dladdr(reinterpret_cast<const void*>(&libraryFile), &info) || !info.dli_fname) return {};
        return juce::File(juce::String::fromUTF8(info.dli_fname)).getParentDirectory().getParentDirectory()
            .getChildFile("Frameworks/libTihuluVocalMotor.dylib");
    }
   #endif
    void run() override {
       #if JUCE_MAC
        using Open = std::int32_t(*)(void**);
        using Render = std::int32_t(*)(void*,double,double,double,double,double);
        using Close = void(*)(void*);
        // Swift modules register metadata with the process runtime. Pin the image
        // after its first load; the driver and its hardware lease still close.
        void* library = nullptr;
        while (!threadShouldExit()) {
            if (!wanted.load()) {
                if (state.load() == ready || state.load() == starting) state.store(off);
                wait(-1);
                continue;
            }
            const auto token = session.load();
            if (!library) library = dlopen(libraryFile().getFullPathName().toRawUTF8(), RTLD_NOW | RTLD_LOCAL | RTLD_NODELETE);
            if (!library) {
                wanted.store(false); state.store(missingLibrary); continue;
            }
            const auto open = reinterpret_cast<Open>(dlsym(library, "tihulu_vocal_motor_open"));
            const auto render = reinterpret_cast<Render>(dlsym(library, "tihulu_vocal_motor_frame"));
            const auto close = reinterpret_cast<Close>(dlsym(library, "tihulu_vocal_motor_close"));
            if (!open || !render || !close) { wanted.store(false); state.store(missingLibrary); continue; }
            void* driver = nullptr;
            const auto outcome = open(&driver);
            if (!driver) { wanted.store(false); state.store(outcome < 0 ? reserved : unavailable); continue; }
            state.store(ready);
            // The producer only publishes the current frame and latest transient.
            // A sleeping or suspended DAW cannot leave the motor buzzing indefinitely.
            std::uint64_t lastAttack = 0;
            while (wanted.load() && token == session.load() && !threadShouldExit()) {
                const auto now = juce::Time::getMillisecondCounter();
                const auto held = continuous.load();
                const auto hit = attack.load();
                const auto fresh = [now](std::uint64_t word, unsigned age) {
                    return std::uint32_t(word) != 0 && now - std::uint32_t(word >> 32) <= age;
                };
                std::uint32_t cue = fresh(held, 100) ? std::uint32_t(held) : 0;
                if (hit != lastAttack && fresh(hit, 35)) cue = std::uint32_t(hit);
                lastAttack = hit;
                if (cue && wanted.load() && token == session.load()) {
                    auto f = Frame::from(Cue::unpack(cue));
                    if (!render(driver, f.carrier, f.overtone, f.mix, f.level, f.durationMs)) {
                        wanted.store(false); state.store(interrupted); break;
                    }
                }
                wait(30);
            }
            close(driver);
            if (state.load() == ready) state.store(off);
        }
        if (library) dlclose(library);
       #endif
    }
};
}
