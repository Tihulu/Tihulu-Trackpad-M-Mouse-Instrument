// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_core/juce_core.h>
#include <functional>

namespace studio {
inline bool externalSongSource(const juce::String& value) {
    if (!value.startsWith("https://") || value.length() > 2048) return false;
    const auto remainder = value.substring(8);
    const auto boundary = remainder.indexOfAnyOf("/?#");
    const auto authority = boundary < 0 ? remainder : remainder.substring(0, boundary);
    if (authority.containsChar('@')) return false;
    const juce::URL url(value);
    const auto domain = url.getDomain().toLowerCase();
    if ((url.getPort() != 0 && url.getPort() != 443) || !domain.containsChar('.')
        || domain.containsOnly("0123456789.") || !domain.containsOnly("abcdefghijklmnopqrstuvwxyz0123456789.-")) return false;
    for (const auto& label : juce::StringArray::fromTokens(domain, ".", ""))
        if (label.isEmpty() || label.length() > 63 || label.startsWithChar('-') || label.endsWithChar('-')) return false;
    for (const char* local : {"localhost", "local", "internal", "test", "invalid"})
        if (domain == local || domain.endsWith("." + juce::String(local))) return false;
    return true;
}

inline bool songSourceRequest(const juce::var& request, const juce::String& token, bool active,
                              const std::function<void(const juce::String&)>& open) {
    const auto url = request["url"].toString();
    if (!active || request["token"].toString() != token || !externalSongSource(url)) return false;
    open(url);
    return true;
}

inline constexpr const char songSourceClickScript[] = R"TIHULUJS(
(() => {
  if (window !== window.top || !location.href.startsWith(__TIHULU_PREFIX__)) return;
  const clicked = event => {
    if (!event.isTrusted || event.defaultPrevented || (event.type === 'click' ? event.button !== 0 : event.button !== 1)) return;
    const link = event.target?.closest?.('a[href]');
    if (!link || link.hasAttribute('download')) return;
    let url;
    try { url = new URL(link.href, location.href); } catch { return; }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return;
    const backend = window.__JUCE__?.backend;
    if (!backend) return;
    event.preventDefault();
    backend.emitEvent('tihuluSongSource', {token: __TIHULU_TOKEN__, url: url.href});
  };
  document.addEventListener('click', clicked, true);
  document.addEventListener('auxclick', clicked, true);
})();
)TIHULUJS";
}

#if JUCE_WEB_BROWSER
#include <juce_gui_extra/juce_gui_extra.h>
namespace studio {
inline juce::WebBrowserComponent::Options songSourceLinkOptions(
    const juce::WebBrowserComponent::Options& options, const juce::String& prefix,
    std::function<bool()> active) {
    const auto token = juce::Uuid().toString();
    const auto script = juce::String::fromUTF8(songSourceClickScript)
        .replace("__TIHULU_PREFIX__", juce::JSON::toString(prefix, true))
        .replace("__TIHULU_TOKEN__", juce::JSON::toString(token, true));
    return options.withNativeIntegrationEnabled()
        .withEventListener("tihuluSongSource", [token, active = std::move(active)](juce::var request) {
            songSourceRequest(request, token, active(), [](const juce::String& url) { juce::URL(url).launchInDefaultBrowser(); });
        }).withUserScript(script);
}

// Hand and Pocket retain their local session while citations open externally.
class EmbeddedStudioView final : public juce::WebBrowserComponent {
public:
    explicit EmbeddedStudioView(const juce::String& address)
        : WebBrowserComponent(songSourceLinkOptions(Options{}, sessionPrefix(address), [this] { return active; })),
          prefix(sessionPrefix(address)), blob("blob:" + juce::URL(address).getOrigin() + "/") {}
    bool pageAboutToLoad(const juce::String& url) override {
        if (url.startsWith(prefix)) { active = true; return true; }
        if (url == "about:blank" || url.startsWith(blob)) { active = false; return true; }
        return false;
    }
    void newWindowAttemptingToLoad(const juce::String&) override {}
private:
    juce::String prefix, blob;
    bool active = false;
    static juce::String sessionPrefix(const juce::String& address) {
        return address.upToLastOccurrenceOf("/", false, false).upToLastOccurrenceOf("/", true, false);
    }
};
}
#endif
