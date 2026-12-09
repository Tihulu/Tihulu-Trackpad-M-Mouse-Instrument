// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_core/juce_core.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <iterator>
#include <set>

namespace tihulu::scale::panelPresets {
// Version 1 mirrors mobile-studio/panel-presets.js. Unsupported sound controls
// are retained in portable presets but never presented as working native knobs.
inline constexpr int maxBytes = 262144, maxPresets = 50;
struct Control { const char* action; int cc; };
inline constexpr Control controls[] = {
    {"pitch", -1}, {"modulation",1}, {"brightness",74}, {"resonance",71}, {"expression",11},
    {"volume",7}, {"pan",10}, {"attack",73}, {"decay",75}, {"release",72}, {"vibratoRate",76},
    {"vibratoDepth",77}, {"vibratoDelay",78}, {"reverb",91}, {"chorus",93}, {"portamento",65}, {"glideTime",5},
    {"tapeFlute",14}, {"tapeStrings",15}, {"tapeChoir",16}, {"tapeWow",17}, {"tapeFlutter",18}, {"tapeNoise",19},
    {"tineMix",20}, {"bellTone",21}, {"hammerNoise",22}, {"keyBody",23}, {"pluckHarmonics",24},
    {"pickNoise",25}, {"pluckDamping",26}, {"stringResonance",27}, {"brassBody",28}, {"brassMute",29},
    {"brassGrowl",30}, {"lipAttack",31}, {"bowPressure",103}, {"bowPosition",104}, {"bowNoise",105},
    {"ensemble",106}, {"tremolo",107}, {"breath",2}, {"airNoise",108}, {"embouchure",109},
    {"overblow",110}, {"flutter",111}, {"tongue",112}, {"subOsc",113}, {"unison",114},
    {"filterEnvelope",115}, {"filterLfo",116}, {"filterLfoRate",117}, {"pulseMix",118}
};
inline constexpr const char* groups[] = {
    "follow","play","mellotron","keys","plucked","brass","strings","winds","synth",
    "tone","mix","envelope","vibrato","effects","glide","custom"
};
inline constexpr int customCCs[] = {3,9,80,81,82,83,85,86,87,88,89,90,102,119};
inline bool integer(const juce::var& value, int lo, int hi) {
    if (!(value.isInt() || value.isInt64() || value.isDouble())) return false;
    const auto number = static_cast<double>(value);
    return std::isfinite(number) && number == std::floor(number) && number >= lo && number <= hi;
}
inline int utf16Length(const juce::String& value) {
    int length = 0;
    for (auto cursor = value.getCharPointer(); !cursor.isEmpty();) length += cursor.getAndAdvance() > 0xffff ? 2 : 1;
    return length;
}
inline juce::String namePrefix(const juce::String& value, int maxUnits) {
    int units = 0, characters = 0;
    for (auto cursor = value.getCharPointer(); !cursor.isEmpty();) {
        units += cursor.getAndAdvance() > 0xffff ? 2 : 1;
        if (units > maxUnits) break;
        ++characters;
    }
    return value.substring(0,characters);
}
inline bool validName(const juce::String& value) {
    if (value.trim().isEmpty() || utf16Length(value.trim()) > 64) return false;
    for (auto cursor = value.getCharPointer(); !cursor.isEmpty();) {
        const auto character = cursor.getAndAdvance();
        if (character < 32 || character == 127) return false;
    }
    return true;
}
inline juce::String canonicalAction(const juce::String& input) {
    for (const auto& control : controls) if (input == control.action) return input;
    if (!input.startsWith("cc:")) return {};
    const auto tail = input.substring(3);
    const int cc = tail.getIntValue();
    if (tail != juce::String(cc)) return {};
    const bool legacy = cc == 3 || cc == 9 || (cc >= 14 && cc <= 31) || (cc >= 80 && cc <= 83) ||
                        (cc >= 85 && cc <= 90) || (cc >= 102 && cc <= 119);
    if (!legacy) return {};
    for (const auto& control : controls) if (control.cc == cc) return control.action;
    return input;
}
inline juce::var normalize(const juce::var& item) {
    if (!item.getDynamicObject() || !item["id"].isString() || !item["name"].isString()) return {};
    const auto id = item["id"].toString(), name = item["name"].toString().trim();
    if (id.isEmpty() || id.length() > 80 || !id.containsOnly("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-") ||
        !validName(item["name"].toString())) return {};
    const auto mode = item["pitchMode"].toString(), group = item["group"].toString();
    if (!item["pitchMode"].isString() || (mode != "spring" && mode != "keep") || !item["group"].isString() ||
        !std::any_of(std::begin(groups), std::end(groups), [&group](const char* value) { return group == value; }) ||
        !integer(item["cc"],0,127) || std::find(std::begin(customCCs),std::end(customCCs),static_cast<int>(item["cc"])) == std::end(customCCs))
        return {};
    if (!item.hasProperty("range")) return {};
    const auto range = item["range"];
    juce::var cleanRange;
    if (!range.isVoid()) {
        if (!range.getDynamicObject() || !integer(range["low"],0,127) || !integer(range["high"],0,127) ||
            static_cast<int>(range["low"]) > static_cast<int>(range["high"])) return {};
        auto* values = new juce::DynamicObject();
        values->setProperty("low",static_cast<int>(range["low"])); values->setProperty("high",static_cast<int>(range["high"]));
        cleanRange = juce::var(values);
    }
    const auto* values = item["values"].getDynamicObject();
    if (!values || values->getProperties().size() > 80) return {};
    juce::DynamicObject::Ptr cleanValues = new juce::DynamicObject();
    for (int i = 0; i < values->getProperties().size(); ++i) {
        const auto action = canonicalAction(values->getProperties().getName(i).toString());
        const auto value = values->getProperties().getValueAt(i);
        if (action.isEmpty() || !integer(value,action == "pitch" ? -8192 : 0,action == "pitch" ? 8191 : 127)) return {};
        if (action == "pitch" && mode == "spring") continue;
        const juce::Identifier key(action);
        if (cleanValues->hasProperty(key) && cleanValues->getProperty(key) != value) return {};
        cleanValues->setProperty(key,static_cast<int>(value));
    }
    auto* out = new juce::DynamicObject();
    out->setProperty("id",id); out->setProperty("name",name); out->setProperty("group",group);
    out->setProperty("cc",static_cast<int>(item["cc"])); out->setProperty("pitchMode",mode);
    out->setProperty("range",cleanRange); out->setProperty("values",juce::var(cleanValues.get()));
    return juce::var(out);
}
inline bool decode(const juce::String& json, juce::Array<juce::var>& output) {
    if (json.getNumBytesAsUTF8() > maxBytes) return false;
    const auto root = juce::JSON::parse(json);
    const auto* list = root["presets"].getArray();
    if (root["format"] != "tihulu-midi-panel" || !integer(root["version"],1,1) || !list || list->size() > maxPresets) return false;
    juce::Array<juce::var> next;
    std::set<juce::String> ids;
    for (const auto& item : *list) {
        const auto clean = normalize(item);
        if (clean.isVoid() || !ids.insert(clean["id"].toString()).second) return false;
        next.add(clean);
    }
    output = std::move(next); return true;
}
inline juce::String encode(const juce::Array<juce::var>& bank) {
    auto* root = new juce::DynamicObject();
    root->setProperty("format","tihulu-midi-panel"); root->setProperty("version",1);
    root->setProperty("presets",juce::var(bank)); return juce::JSON::toString(juce::var(root),true);
}
inline bool merge(const juce::Array<juce::var>& existing, const juce::Array<juce::var>& incoming, juce::Array<juce::var>& output) {
    if (existing.size() + incoming.size() > maxPresets) return false;
    juce::Array<juce::var> next;
    std::set<juce::String> ids,names;
    for (const auto& item : existing) {
        auto clean = normalize(item); if (clean.isVoid()) return false;
        ids.insert(clean["id"].toString()); names.insert(clean["name"].toString().toLowerCase()); next.add(clean);
    }
    for (const auto& item : incoming) {
        auto clean = normalize(item); if (clean.isVoid()) return false;
        auto id = clean["id"].toString(), name = clean["name"].toString();
        while (ids.count(id)) id = juce::Uuid().toString();
        for (int suffix = 2; names.count(name.toLowerCase()); ++suffix) {
            const auto ending = " (" + juce::String(suffix) + ")";
            name = namePrefix(clean["name"].toString(),64 - ending.length()) + ending;
        }
        clean.getDynamicObject()->setProperty("id",id); clean.getDynamicObject()->setProperty("name",name);
        ids.insert(id); names.insert(name.toLowerCase()); next.add(clean);
    }
    output = std::move(next); return true;
}
}
