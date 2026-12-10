// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_core/juce_core.h>
#if JUCE_WINDOWS
 // JUCE's MIDI endpoints use std::min and std::max after these platform headers.
 #ifndef NOMINMAX
  #define NOMINMAX
 #endif
 #include <winsock2.h>
 #include <windows.h>
#else
 #include <dlfcn.h>
 #include <sys/socket.h>
#endif
#include <array>
#include <functional>
#include <string>

namespace studio {
inline juce::File resourceArchive() {
   #if JUCE_WINDOWS
    static const char moduleAnchor = 0;
    HMODULE module = nullptr;
    if (!GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
                            reinterpret_cast<LPCWSTR>(&moduleAnchor), &module)) return {};
    std::array<wchar_t, 32768> path {};
    const auto length = GetModuleFileNameW(module, path.data(), static_cast<DWORD>(path.size()));
    if (length == 0 || length >= path.size()) return {};
    juce::File binary(juce::String(path.data()));
   #else
    Dl_info info {};
    if (dladdr(reinterpret_cast<const void*>(&resourceArchive), &info) == 0 || info.dli_fname == nullptr) return {};
    juce::File binary(juce::String::fromUTF8(info.dli_fname));
   #endif
    return binary.getParentDirectory().getParentDirectory()
        .getChildFile("Resources/tihulu-editor.zip");
}
inline juce::var object() { return juce::var(new juce::DynamicObject()); }
inline juce::String json(const juce::var& value) { return juce::JSON::toString(value, true); }
struct Reply {
    int code;
    juce::String body;
};

class Server final : private juce::Thread {
public:
    using Boot = std::function<juce::var()>;
    using Event = std::function<Reply(const juce::var&)>;
    Server(juce::File file, juce::String app, Boot bootHandler, Event handler, std::function<void()> tickHandler)
      : Thread("Tihulu studio listener"), archive(std::move(file)), appPath(std::move(app)),
        boot(std::move(bootHandler)), event(std::move(handler)), tick(std::move(tickHandler)) {}

    juce::String start() {
        if (!archive.existsAsFile() || !socket.createListener(0, "127.0.0.1")) return {};
        host = "127.0.0.1:" + juce::String(socket.getBoundPort());
        origin = "http://" + host;
        prefix = "/" + juce::Uuid().toString() + "/";
        if (!startThread()) return {};
        return origin + prefix + appPath + "/index.html";
    }
    ~Server() override {
        signalThreadShouldExit();
        socket.close();
        waitForThreadToExit(-1);
        workers.removeAllJobs(true, -1);
    }
private:
    juce::File archive;
    juce::String appPath, host, origin, prefix;
    Boot boot;
    Event event;
    std::function<void()> tick;
    juce::StreamingSocket socket;
    juce::ThreadPool workers {4};

    void run() override {
        while (!threadShouldExit()) {
            tick();
            if (socket.waitUntilReady(true, 150) != 1) continue;
            std::shared_ptr<juce::StreamingSocket> peer(socket.waitForNextConnection());
            if (peer && workers.getNumJobs() < 20)
                workers.addJob([this, peer] { handle(*peer); });
        }
    }
    static bool writeAll(juce::StreamingSocket& peer, const void* buffer, size_t length) {
        auto* p = static_cast<const char*>(buffer);
        while (length > 0) {
            if (peer.waitUntilReady(false, 1500) != 1) return false;
            const auto n = peer.write(p, static_cast<int>(juce::jmin<size_t>(length, 32768)));
            if (n <= 0) return false;
            p += n;
            length -= static_cast<size_t>(n);
        }
        return true;
    }
    static void send(juce::StreamingSocket& peer, int code, const juce::String& type, const void* data, size_t size) {
        auto reason = code == 200 ? "OK" : code == 409 ? "Conflict" : code == 403 ? "Forbidden" : code == 404 ? "Not Found" : "Bad Request";
        auto head = "HTTP/1.1 " + juce::String(code) + " " + reason
            + "\r\nConnection: close\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nContent-Type: "
            + type + "\r\nContent-Length: " + juce::String(static_cast<juce::int64>(size)) + "\r\n\r\n";
        if (writeAll(peer, head.toRawUTF8(), head.getNumBytesAsUTF8())) writeAll(peer, data, size);
    }
    static void text(juce::StreamingSocket& peer, int code, const juce::String& body, const juce::String& type = "application/json") {
        send(peer, code, type, body.toRawUTF8(), body.getNumBytesAsUTF8());
    }
    static juce::String mime(const juce::String& name) {
        if (name.endsWith(".html")) return "text/html; charset=utf-8";
        if (name.endsWith(".js") || name.endsWith(".mjs")) return "text/javascript; charset=utf-8";
        if (name.endsWith(".css")) return "text/css; charset=utf-8";
        if (name.endsWith(".wasm")) return "application/wasm";
        if (name.endsWith(".json")) return "application/json";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }
    void handle(juce::StreamingSocket& peer) {
       #if JUCE_WINDOWS
        const DWORD timeoutMs = 1500;
        setsockopt(static_cast<SOCKET>(peer.getRawSocketHandle()), SOL_SOCKET, SO_SNDTIMEO,
                   reinterpret_cast<const char*>(&timeoutMs), sizeof(timeoutMs));
       #else
        timeval sendTimeout {1, 500000};
        setsockopt(peer.getRawSocketHandle(), SOL_SOCKET, SO_SNDTIMEO, &sendTimeout, sizeof(sendTimeout));
       #endif
        const auto until = juce::Time::getMillisecondCounterHiRes() + 5000;
        std::string raw;
        std::array<char, 8192> chunk;
        auto readMore = [&] {
            while (!threadShouldExit() && juce::Time::getMillisecondCounterHiRes() < until) {
                const int ready = peer.waitUntilReady(true, 120);
                if (ready < 0) return false;
                if (ready == 0) continue;
                const int n = peer.read(chunk.data(), static_cast<int>(chunk.size()), false);
                if (n <= 0) return false;
                raw.append(chunk.data(), static_cast<size_t>(n));
                return true;
            }
            return false;
        };
        size_t end;
        while ((end = raw.find("\r\n\r\n")) == std::string::npos) {
            if (raw.size() > 16384 || !readMore()) return;
        }
        if (end > 16384) return;
        auto lines = juce::StringArray::fromLines(juce::String::fromUTF8(raw.data(), static_cast<int>(end)));
        auto first = juce::StringArray::fromTokens(lines[0], " ", "");
        if (first.size() != 3) return;
        juce::StringPairArray headers(true);
        for (int i = 1; i < lines.size(); ++i) {
            const auto k = lines[i].upToFirstOccurrenceOf(":", false, false);
            headers.set(k.trim(), lines[i].fromFirstOccurrenceOf(":", false, false).trim());
        }
        auto path = first[1].upToFirstOccurrenceOf("?", false, false);
        if (headers["Host"] != host || !path.startsWith(prefix)) { text(peer, 403, "{}"); return; }
        auto name = path.substring(prefix.length());
        if (name.isEmpty() || name.contains("..") || name.containsAnyOf("\\%") || name.startsWith("/")) { text(peer, 404, "{}"); return; }
        if (first[0] == "GET" && name == "boot.js") {
            text(peer, 200, "window.__TihuluBoot=" + json(boot()) + ";", "text/javascript; charset=utf-8");
            return;
        }
        if (first[0] == "POST" && name == "event") {
            if (headers["Origin"] != origin) { text(peer, 403, "{}"); return; }
            const auto length = headers["Content-Length"];
            const auto bytes = length.getLargeIntValue();
            if (!length.containsOnly("0123456789") || bytes < 2 || bytes > 5 * 1024 * 1024) { text(peer, 400, "{}"); return; }
            const size_t offset = end + 4;
            while (raw.size() - offset < static_cast<size_t>(bytes)) if (!readMore()) return;
            juce::var data;
            if (juce::JSON::parse(juce::String::fromUTF8(raw.data() + offset, static_cast<int>(bytes)), data).failed()) { text(peer, 400, "{}"); return; }
            auto reply = event(data);
            text(peer, reply.code, reply.body);
            return;
        }
        if (first[0] != "GET" || name == "event") { text(peer, 404, "{}"); return; }
        juce::ZipFile zip(archive);
        const auto index = zip.getIndexOfFileName(name);
        if (index < 0) { text(peer, 404, "{}"); return; }
        std::unique_ptr<juce::InputStream> stream(zip.createStreamForEntry(index));
        if (!stream) { text(peer, 404, "{}"); return; }
        juce::MemoryBlock data;
        stream->readIntoMemoryBlock(data);
        send(peer, 200, mime(name), data.getData(), data.getSize());
    }
};
}
