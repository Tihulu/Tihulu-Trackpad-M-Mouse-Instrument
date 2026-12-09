// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "TouchRouting.h"
#include <chrono>

namespace tihulu::touch {
enum class Stroke { begin, move, end, cancel, unphased, momentum };

class SwipeGesture {
public:
    static constexpr int idleMillis = 220;
    static int64_t now() {
        return std::chrono::duration_cast<std::chrono::milliseconds>(
            std::chrono::steady_clock::now().time_since_epoch()).count();
    }

    // One new physical stroke starts from the saved virtual position. With
    // phase-less devices, quiet time separates strokes. No wheel momentum plays.
    template<class Send> void input(Stroke phase, float dx, float dy, int64_t ms, const Send& send) {
        tick(ms, send);
        if (phase == Stroke::end || phase == Stroke::cancel || phase == Stroke::momentum) {
            finish(send);
            return;
        }
        if (!std::isfinite(dx) || !std::isfinite(dy)) { finish(send); return; }
        if (phase == Stroke::begin) { finish(send); blockedUntil = 0; }
        if (phase == Stroke::move && !active) return;
        if (phase == Stroke::unphased && ms < blockedUntil) {
            blockedUntil = ms + idleMillis;
            return;
        }
        if (dx == 0.f && dy == 0.f && phase != Stroke::begin) return;
        // Approximately 240 precise AppKit scroll points span the MIDI surface.
        x = std::clamp(x + dx/240.f, 0.f, 1.f);
        y = std::clamp(y + dy/240.f, 0.f, 1.f);
        send(Event{active ? Phase::move : Phase::begin, 0, x, y});
        active = true;
        lastMotion = ms;
    }
    template<class Send> void tick(int64_t ms, const Send& send) {
        if (active && ms - lastMotion >= idleMillis) finish(send);
    }
    void disarm(int64_t ms) { active = false; blockedUntil = ms + idleMillis; }
private:
    bool active = false;
    float x = .5f, y = .5f;
    int64_t lastMotion = 0, blockedUntil = 0;
    template<class Send> void finish(const Send& send) {
        if (active) send(Event{Phase::end, 0});
        active = false;
    }
};
}
