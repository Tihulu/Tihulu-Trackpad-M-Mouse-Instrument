// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_events/juce_events.h>
#include <deque>

// JUCE 8 maintains its legacy MIDI endpoint cache on the message thread.
// Only discovery/open/hotplug use this dispatch. MIDI packets stay on the
// existing worker/input threads. A host closing on the message thread can
// cancel the waiting HTTP workers without waiting for itself.
class PocketDeviceRequests final : private juce::AsyncUpdater {
    struct Request {
        std::function<studio::Reply()> perform;
        studio::Reply result {409, "{}"};
        std::atomic<bool> cancelled {false};
        juce::WaitableEvent done;
    };
    juce::CriticalSection queueLock, processing;
    std::deque<std::shared_ptr<Request>> queued;
    void handleAsyncUpdate() override {
        const juce::ScopedLock executing(processing);
        std::deque<std::shared_ptr<Request>> pending;
        { const juce::ScopedLock lock(queueLock); pending.swap(queued); }
        for (auto& request : pending) {
            if (!request->cancelled.load()) request->result = request->perform();
            request->done.signal();
        }
    }
public:
    ~PocketDeviceRequests() override { cancel(); }
    void cancel() {
        cancelPendingUpdate();
        const juce::ScopedLock executing(processing);
        const juce::ScopedLock lock(queueLock);
        for (auto& request : queued) { request->cancelled = true; request->done.signal(); }
        queued.clear();
    }
    studio::Reply run(std::function<studio::Reply()> perform) {
        auto request = std::make_shared<Request>();
        request->perform = std::move(perform);
        {
            const juce::ScopedLock lock(queueLock);
            if (queued.size() >= 8) return {409,"{}"};
            queued.push_back(request);
        }
        triggerAsyncUpdate();
        auto* job = juce::ThreadPoolJob::getCurrentThreadPoolJob();
        for (int wait = 0; wait < 60; ++wait) {
            if (request->done.wait(40)) return request->result;
            if (job != nullptr && job->shouldExit()) break;
        }
        request->cancelled = true;
        return {409,"{}"};
    }
};
