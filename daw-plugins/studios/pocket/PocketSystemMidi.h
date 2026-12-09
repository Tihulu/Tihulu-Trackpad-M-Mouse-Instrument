// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_audio_devices/juce_audio_devices.h>
#include <bitset>

// The instance's HTTP workers serialise device selection and output. Only the
// native MIDI input callback shares the bounded packet queue with those workers.
class PocketSystemMidi final : private juce::MidiInputCallback {
public:
    ~PocketSystemMidi() override { close(); }

    void resetOutput() {
        if (!output) return;
        for (size_t ch = 0; ch < channels.size(); ++ch) {
            auto& owned = channels[ch];
            const int n = int(ch) + 1;
            if (owned.sustain) output->sendMessageNow(juce::MidiMessage::controllerEvent(n, 64, 0));
            for (size_t key = 0; key < owned.notes.size(); ++key)
                if (owned.notes[key]) output->sendMessageNow(juce::MidiMessage::noteOff(n, int(key)));
            if (owned.bend) output->sendMessageNow(juce::MidiMessage::pitchWheel(n, 8192));
            if (owned.pressure) output->sendMessageNow(juce::MidiMessage::channelPressureChange(n, 0));
            owned = {};
        }
    }

    void close() {
        if (input) input->stop();
        input.reset();
        resetOutput();
        output.reset();
        inputID.clear(); outputID.clear(); token.clear();
        const juce::ScopedLock lock(queueLock);
        count = 0; overflow = false;
    }

    studio::Reply handle(const juce::var& req) {
        const auto op = req.getProperty("op", {}).toString();
        auto answer = studio::object();
        auto* body = answer.getDynamicObject();
        body->setProperty("ok", true);
        if (op == "list") {
            body->setProperty("inputs", describe(juce::MidiInput::getAvailableDevices()));
            body->setProperty("outputs", describe(juce::MidiOutput::getAvailableDevices()));
        } else if (op == "open") {
            if (token.isNotEmpty()) return {409, "{}"};
            const auto in = req.getProperty("input", {}).toString(), out = req.getProperty("output", {}).toString();
            if ((in.isEmpty() && out.isEmpty()) || in.length() > 1024 || out.length() > 1024) return {400, "{}"};
            if (in.isNotEmpty()) input = juce::MidiInput::openDevice(in, this);
            if (out.isNotEmpty()) output = juce::MidiOutput::openDevice(out);
            if ((in.isNotEmpty() && !input) || (out.isNotEmpty() && !output)) {
                close();
                return {200, "{\"ok\":false,\"error\":\"unavailable\"}"};
            }
            inputID = in; outputID = out;
            token = juce::Uuid().toString();
            lastPoll = juce::Time::getMillisecondCounter();
            if (input) input->start();
            body->setProperty("token", token);
        } else {
            if (token.isEmpty() || req.getProperty("token", {}).toString() != token) return {409, "{}"};
            if (op == "close") close();
            else if (op == "exchange") {
                if (req.getProperty("resetOutput", false)) resetOutput();
                if (req.hasProperty("messages") && !send(req["messages"])) return {400, "{}"};
                if (req.getProperty("check", false)) {
                    const auto present = [] (const auto& devices, const juce::String& id) {
                        return id.isEmpty() || std::any_of(devices.begin(), devices.end(),
                            [&] (const auto& device) { return device.identifier == id; });
                    };
                    if (!present(juce::MidiInput::getAvailableDevices(), inputID)
                        || !present(juce::MidiOutput::getAvailableDevices(), outputID)) {
                        close();
                        return {200, "{\"ok\":false,\"error\":\"disconnected\"}"};
                    }
                }
                std::array<Packet, capacity> packets;
                int available;
                bool reset;
                {
                    const juce::ScopedLock lock(queueLock);
                    available = count; reset = overflow;
                    std::copy_n(queue.begin(), available, packets.begin());
                    count = 0; overflow = false;
                }
                juce::Array<juce::var> incoming;
                for (int i = 0; i < available; ++i) {
                    const auto& p = packets[static_cast<size_t>(i)];
                    juce::Array<juce::var> bytes;
                    for (int j = 0; j < p.size; ++j) bytes.add(int(p.bytes[j]));
                    incoming.add(juce::var(bytes));
                }
                body->setProperty("messages", juce::var(incoming));
                body->setProperty("reset", reset);
                lastPoll = juce::Time::getMillisecondCounter();
            } else return {400, "{}"};
        }
        return {200, studio::json(answer)};
    }

    void expireInactive() {
        if (token.isNotEmpty() && juce::Time::getMillisecondCounter() - lastPoll > 8000u) close();
    }

private:
    struct Packet { juce::uint8 bytes[3] {}; int size = 0; };
    static constexpr int capacity = 256;
    struct Channel { std::bitset<128> notes; bool sustain = false, bend = false, pressure = false; };
    std::array<Channel, 16> channels;
    std::unique_ptr<juce::MidiInput> input;
    std::unique_ptr<juce::MidiOutput> output;
    juce::String token, inputID, outputID;
    juce::CriticalSection queueLock;
    std::array<Packet, capacity> queue {};
    int count = 0;
    bool overflow = false;
    juce::uint32 lastPoll = 0;

    static juce::var describe(const juce::Array<juce::MidiDeviceInfo>& devices) {
        juce::Array<juce::var> result;
        for (const auto& device : devices) {
            auto item = studio::object();
            item.getDynamicObject()->setProperty("id", device.identifier);
            item.getDynamicObject()->setProperty("name", device.name);
            result.add(item);
        }
        return juce::var(result);
    }

    void handleIncomingMidiMessage(juce::MidiInput*, const juce::MidiMessage& msg) override {
        const auto* data = msg.getRawData();
        const auto size = msg.getRawDataSize();
        if (size < 2 || size > 3 || data[0] < 0x80 || data[0] >= 0xf0) return;
        const juce::ScopedLock lock(queueLock);
        if (count == capacity) { count = 0; overflow = true; }
        auto& next = queue[static_cast<size_t>(count++)];
        std::copy_n(data, size, next.bytes); next.size = size;
    }

    bool send(const juce::var& batch) {
        const auto* list = batch.getArray();
        if (!list || list->size() > 128 || (!output && !list->isEmpty())) return false;
        std::array<Packet, 128> packets {};
        for (int i = 0; i < list->size(); ++i) {
            const auto* bytes = (*list)[i].getArray();
            if (!bytes || bytes->size() < 2 || bytes->size() > 3) return false;
            auto& p = packets[static_cast<size_t>(i)];
            p.size = bytes->size();
            for (int j = 0; j < p.size; ++j) {
                const auto& value = (*bytes)[j];
                const int v = int(value);
                if (!value.isInt() || v < (j == 0 ? 128 : 0) || v > (j == 0 ? 239 : 127)) return false;
                p.bytes[j] = static_cast<juce::uint8>(v);
            }
            const auto kind = p.bytes[0] >> 4;
            if (p.size != (kind == 12 || kind == 13 ? 2 : 3)) return false;
        }
        for (int i = 0; i < list->size(); ++i) {
            const auto& p = packets[static_cast<size_t>(i)];
            const auto kind = p.bytes[0] >> 4, ch = p.bytes[0] & 15;
            auto& owned = channels[static_cast<size_t>(ch)];
            const auto a = p.bytes[1], b = p.bytes[2];
            if (kind == 11 && (a == 120 || a == 123)) {
                // A shared physical port may also have notes from another track.
                for (size_t key = 0; key < owned.notes.size(); ++key)
                    if (owned.notes[key]) output->sendMessageNow(juce::MidiMessage::noteOff(ch + 1, int(key)));
                owned.notes.reset();
                continue;
            }
            if (kind == 8 || kind == 9) owned.notes.set(a, kind == 9 && b > 0);
            if (kind == 11 && a == 64) owned.sustain = b != 0;
            if (kind == 14) owned.bend = (a != 0 || b != 64);
            if (kind == 13) owned.pressure = a != 0;
            output->sendMessageNow(juce::MidiMessage(p.bytes, p.size, 0.));
        }
        return true;
    }
};
