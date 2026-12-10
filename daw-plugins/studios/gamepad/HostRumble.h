// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <array>
#include <atomic>
#include <cstdint>

// One audio producer and one serialized editor transport consumer. The audio
// callback only copies note attacks. Nothing here sends MIDI or runs a motor.
class HostRumble
{
public:
    using Word = std::uint32_t;
    static_assert(std::atomic<Word>::is_always_lock_free);
    static constexpr Word capacity = 128;
    static constexpr Word maxAgeMs = 150;
    struct Attack { Word generation, time; std::uint8_t status, note, velocity; };

    void setChannels(int drum, int bass) noexcept
    {
        const auto mask = drum && bass ? (1u << (drum - 1)) | (1u << (bass - 1)) : 0u;
        auto old = route.load(std::memory_order_relaxed);
        while ((old & 0xffffu) != mask
               && !route.compare_exchange_weak(old, ((old + 0x10000u) & 0xffff0000u) | mask,
                                               std::memory_order_release, std::memory_order_relaxed)) {}
    }
    void invalidate() noexcept { route.fetch_add(0x10000u, std::memory_order_release); }
    Word current() const noexcept { return route.load(std::memory_order_acquire); }

    void push(Word generation, Word now, const std::uint8_t* b, int size) noexcept
    {
        if (size != 3 || (b[0] & 0xf0) != 0x90 || b[1] >= 128 || b[2] == 0 || b[2] >= 128
            || !(generation & (1u << (b[0] & 15)))) return;
        const auto end = wrote.load(std::memory_order_relaxed);
        if (end - read.load(std::memory_order_acquire) >= capacity) return;
        notes[end % capacity] = {generation, now, b[0], b[1], b[2]};
        wrote.store(end + 1, std::memory_order_release);
    }

    template<class Receive> void drain(Word now, Receive receive)
    {
        const auto active = current();
        const auto end = wrote.load(std::memory_order_acquire);
        auto start = read.load(std::memory_order_relaxed);
        for (; start != end; ++start) {
            const auto& note = notes[start % capacity];
            if (note.generation == active && now - note.time <= maxAgeMs) receive(note);
        }
        read.store(end, std::memory_order_release);
    }
private:
    std::array<Attack, capacity> notes{};
    std::atomic<Word> route{0}, wrote{0}, read{0};
};
