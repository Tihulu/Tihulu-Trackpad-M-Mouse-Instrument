// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_audio_basics/juce_audio_basics.h>
#include <array>
#include <atomic>
#include <cstdint>

class StudioMidi
{
public:
    // prepareToPlay and processBlock use the audio side of the queue.
    void reset()
    {
        generated.ensureSize(49152);
        for (auto& ch : channels)
        {
            ch.host.fill(0);
            ch.upstream = Channel{}.upstream;
        }
        // A host may render its first block only after the user presses Test
        // note. There is no stale gesture to cancel on a fresh processor.
        if (prepared || written.load(std::memory_order_acquire) != consumed.load(std::memory_order_relaxed))
            invalidate();
        prepared = true;
    }

    // May be called from the host or the serialized editor transport producer.
    void invalidate() noexcept { generation.fetch_add(1, std::memory_order_acq_rel); }

    bool submit(const juce::uint8* bytes, int size) noexcept
    {
        if (bytes == nullptr || size < 2 || size > 3 || bytes[0] < 0x80 || bytes[0] >= 0xf0)
            return false;
        const auto type = bytes[0] & 0xf0;
        const int expected = type == 0xc0 || type == 0xd0 ? 2 : 3;
        if (size != expected || bytes[1] >= 128 || (size == 3 && bytes[2] >= 128))
            return false;
        const auto epoch = generation.load(std::memory_order_acquire);
        const auto write = written.load(std::memory_order_relaxed);
        if (write - consumed.load(std::memory_order_acquire) == capacity)
        {
            // A lost release must not leave an earlier attack sounding indefinitely.
            invalidate();
            return false;
        }
        queue[write % capacity] = {epoch, bytes[0], bytes[1], size == 3 ? bytes[2] : juce::uint8(0)};
        written.store(write + 1, std::memory_order_release);
        return true;
    }

    void process(juce::MidiBuffer& io, int samples, bool testNote, bool bypass)
    {
        if (samples <= 0)
            return;
        generated.clear();
        // At offset zero JUCE inserts new events after already-present events.
        for (const auto event : io)
        {
            if (event.samplePosition > 0) break;
            observeHost(event);
        }
        const bool changedBypass = bypass != bypassed;
        if (changedBypass) invalidate();
        // Snapshot the producer cursor first, so a valid event submitted in a
        // newer generation cannot be consumed as stale by an older snapshot.
        const auto end = written.load(std::memory_order_acquire);
        const auto epoch = generation.load(std::memory_order_acquire);
        if (epoch != playingGeneration)
        {
            release();
            playingGeneration = epoch;
            // A held test gesture is re-armed by releasing the button after a panic.
            testWasDown = testNote;
        }
        bypassed = bypass;
        auto read = consumed.load(std::memory_order_relaxed);
        int routed = 0;
        for (; read != end; ++read)
        {
            const auto& event = queue[read % capacity];
            if (bypass || event.epoch != epoch) continue;
            if (routed == 256) break;
            route(event);
            ++routed;
        }
        consumed.store(read, std::memory_order_release);
        if (!bypass && testNote != testWasDown)
        {
            if (testNote)
            {
                if (!channels[0].local[60] && !channels[0].host[60]) emit(0x90, 60, 96);
            }
            else if (!channels[0].local[60] && !channels[0].host[60]) emit(0x80, 60, 0);
            testPlaying = testNote;
        }
        testWasDown = testNote;
        for (const auto event : io)
            if (event.samplePosition > 0) observeHost(event);
        io.addEvents(generated, 0, -1, 0);
    }

private:
    // Unsigned subtraction remains valid across wraparound. A single producer
    // publishes completed slots. Only the audio thread advances consumed.
    static constexpr std::uint32_t capacity = 4096;
    struct Event { std::uint32_t epoch; juce::uint8 status, a, b; };
    std::array<Event, capacity> queue {};
    std::atomic<std::uint32_t> written {0}, consumed {0}, generation {1};
    std::uint32_t playingGeneration = 1;
    bool prepared = false, bypassed = false, testWasDown = false, testPlaying = false;
    juce::MidiBuffer generated;

    // Only momentary controls with a defined release value are reset. Incoming
    // DAW controller values are remembered so release restores their last value.
    static constexpr std::array<int, 7> controllers {1, 2, 4, 11, 64, 66, 69};
    static constexpr std::size_t pitch = controllers.size(), pressure = pitch + 1;
    struct Channel
    {
        std::array<bool, 128> local {};
        std::array<unsigned, 128> host {};
        std::array<int, pressure + 1> upstream {0, 0, 0, 127, 0, 0, 0, 8192, 0};
        std::array<bool, pressure + 1> owned {};
    };
    std::array<Channel, 16> channels {};

    static int control(int type, int number)
    {
        if (type == 0xe0) return static_cast<int>(pitch);
        if (type == 0xd0) return static_cast<int>(pressure);
        if (type == 0xb0)
            for (std::size_t i = 0; i < controllers.size(); ++i)
                if (number == controllers[i]) return static_cast<int>(i);
        return -1;
    }

    void observeHost(const juce::MidiMessageMetadata& event)
    {
        if (event.numBytes < 2) return;
        const auto* bytes = event.data;
        const int type = bytes[0] & 0xf0;
        if (type < 0x80 || type >= 0xf0 || bytes[1] >= 128) return;
        const int a = bytes[1], b = event.numBytes >= 3 ? bytes[2] : 0;
        auto& ch = channels[bytes[0] & 15];
        if (type == 0x90 && b != 0) ++ch.host[a];
        else if (type == 0x80 || type == 0x90) { if (ch.host[a]) --ch.host[a]; }
        else if (type == 0xb0 && (a == 120 || a == 123)) ch.host.fill(0);
        const int id = control(type, a);
        if (id >= 0)
        {
            ch.upstream[id] = type == 0xe0 ? a + (b << 7) : type == 0xd0 ? a : b;
            ch.owned[id] = false;
        }
    }

    void emit(int status, int a, int b)
    {
        const juce::uint8 bytes[] {static_cast<juce::uint8>(status), static_cast<juce::uint8>(a),
                                   static_cast<juce::uint8>(b)};
        const int type = status & 0xf0;
        generated.addEvent(bytes, type == 0xc0 || type == 0xd0 ? 2 : 3, 0);
    }

    void releaseNotes(int channel)
    {
        auto& ch = channels[channel];
        for (int note = 0; note < 128; ++note)
        {
            const bool testing = testPlaying && channel == 0 && note == 60;
            if ((ch.local[note] || testing) && !ch.host[note]) emit(0x80 | channel, note, 0);
            ch.local[note] = false;
        }
        if (channel == 0) testPlaying = false;
    }

    void release()
    {
        for (int channel = 0; channel < 16; ++channel)
        {
            releaseNotes(channel);
            auto& ch = channels[channel];
            for (std::size_t i = 0; i < ch.owned.size(); ++i)
            {
                if (!ch.owned[i]) continue;
                const int value = ch.upstream[i];
                if (i == pitch) emit(0xe0 | channel, value & 127, value >> 7);
                else if (i == pressure) emit(0xd0 | channel, value, 0);
                else emit(0xb0 | channel, controllers[i], value);
                ch.owned[i] = false;
            }
        }
    }

    void route(const Event& e)
    {
        const int channel = e.status & 15, type = e.status & 0xf0;
        auto& ch = channels[channel];
        const bool testing = testPlaying && channel == 0 && e.a == 60;
        if (type == 0x90 && e.b != 0)
        {
            // Each source pitch owns one voice. Retrigger explicitly before the
            // new attack so a stream of repeated notes can always be released.
            if (ch.local[e.a] && !testing && !ch.host[e.a]) emit(0x80 | channel, e.a, 0);
            ch.local[e.a] = true;
            if (testing || ch.host[e.a]) return;
        }
        else if (type == 0x80 || type == 0x90)
        {
            if (!ch.local[e.a]) return;
            ch.local[e.a] = false;
            if (testing || ch.host[e.a]) return;
        }
        else if (type == 0xb0 && (e.a == 120 || e.a == 123))
        {
            // A browser panic is scoped to this editor's notes on a shared track.
            releaseNotes(channel);
            return;
        }
        const int id = control(type, e.a);
        if (id >= 0)
        {
            const int value = type == 0xe0 ? e.a + (e.b << 7) : type == 0xd0 ? e.a : e.b;
            ch.owned[id] = value != ch.upstream[id];
        }
        emit(e.status, e.a, e.b);
    }
};
