// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "../controllers/ControllerRouting.h"
#include <cmath>

namespace tihulu::touch {
enum class Phase { begin, move, end, hold, lock };
struct Event {
    Phase phase;
    int slot;
    float x = 0.f, y = 0.f; // left→right, bottom→top
};
struct Mapping {
    int channel = 0, root = 60, controller = -1; // -1 = no controller
    bool notes = true, vertical = true;
};

class Routing {
public:
    static constexpr int maxContacts = 10;

    template<class Send> void configure(Mapping next, const Send& send) {
        next.channel = std::clamp(next.channel, 0, 15);
        next.root = std::clamp(next.root, 0, 115);
        next.controller = std::clamp(next.controller, -1, 5);
        if (next.channel == mapping.channel && next.root == mapping.root
            && next.notes == mapping.notes && next.controller == mapping.controller
            && next.vertical == mapping.vertical) return;
        release(send);
        mapping = next;
        wire.configure(next.channel, std::max(0, next.controller), next.root, send);
    }

    template<class Send> void apply(Event e, const Send& send) {
        if (e.phase == Phase::hold || e.phase == Phase::lock) {
            wire.pedal(e.phase == Phase::hold ? 1u : 2u, e.slot != 0, send);
            return;
        }
        if (e.slot < 0 || e.slot >= maxContacts) return;
        auto& contact = contacts[static_cast<size_t>(e.slot)];
        if (e.phase == Phase::end) {
            if (!contact.active) return;
            if (mapping.notes) wire.key(contact.key, false, send);
            contact = {};
            if (driver == e.slot) {
                driver = -1;
                for (int i = 0; i < maxContacts; ++i) {
                    if (contacts[static_cast<size_t>(i)].active) { driver = i; break; }
                }
                if (driver >= 0) setAxis(contacts[static_cast<size_t>(driver)], send);
                else wire.release(send, Release::strip); // Restore host CC/bend. Keep held/latching pedal.
            }
            return;
        }
        if (!std::isfinite(e.x) || !std::isfinite(e.y)) {
            apply(Event {Phase::end, e.slot}, send);
            return;
        }
        if ((e.phase == Phase::move) != contact.active) return;
        const float x = std::clamp(e.x, 0.f, 1.f);
        const int key = std::min(7, static_cast<int>(x * 8.f));
        if (mapping.notes && (!contact.active || contact.key != key)) {
            if (contact.active) wire.key(contact.key, false, send);
            wire.key(key, true, send);
        }
        contact = {true, key, mapping.vertical ? std::clamp(e.y, 0.f, 1.f) : x};
        driver = e.slot;
        setAxis(contact, send);
    }

    template<class Send> void release(const Send& send) {
        contacts = {};
        driver = -1;
        wire.release(send);
    }
    void resetUpstream() { wire.resetUpstream(); }

    template<class Send> bool host(const uint8_t* data, int length, const Send& send) {
        // The channel's incoming panic invalidates live touches. A later move
        // cannot resurrect a note until a new contact begins.
        if (length == 3 && data[0] == (0xb0 | mapping.channel)
            && (data[1] == 120 || data[1] == 121 || data[1] == 123)) release(send);
        return wire.host(data, length);
    }

private:
    struct Contact { bool active = false; int key = 0; float axis = 0; };
    Mapping mapping {};
    ControllerRouting wire;
    std::array<Contact, maxContacts> contacts {};
    int driver = -1;
    template<class Send> void setAxis(const Contact& c, const Send& send) {
        if (mapping.controller >= 0) wire.position(c.axis, send, true);
    }
};
}
