// SPDX-License-Identifier: AGPL-3.0-only
#include "ScalePanelPresets.h"
#include <cstdlib>
#include <iostream>

using namespace tihulu::scale::panelPresets;
static int checks = 0;
static void check(bool result, const char* reason) {
    ++checks; if (!result) { std::cerr << reason << '\n'; std::exit(1); }
}
static juce::var preset() {
    return juce::JSON::parse(R"({"id":"preset-a","name":"Warm strings","group":"strings","cc":3,"pitchMode":"spring","range":{"low":48,"high":84},"values":{"bowPressure":51,"expression":114}})");
}
static juce::var with(const char* key, const juce::var& value) {
    auto item = preset(); item.getDynamicObject()->setProperty(key,value); return item;
}
int main() {
    auto clean = normalize(preset());
    check(!clean.isVoid(),"valid shared web preset rejected");
    juce::Array<juce::var> records; records.add(preset()); juce::Array<juce::var> output;
    check(decode(encode(records),output) && output.size()==1 && static_cast<int>(output[0]["values"]["bowPressure"])==51,
          "portable bank round trip");
    for (const auto& control : controls) {
        auto item = preset(); auto* values = new juce::DynamicObject(); values->setProperty(control.action,control.cc < 0 ? -8192 : 127);
        item.getDynamicObject()->setProperty("values",juce::var(values)); item.getDynamicObject()->setProperty("pitchMode","keep");
        check(!normalize(item).isVoid(),"web control missing from native portable allowlist");
    }
    for (const auto* group : groups) check(!normalize(with("group",group)).isVoid(),"web control bank rejected");
    for (const int cc : customCCs) check(!normalize(with("cc",cc)).isVoid(),"assignable CC rejected");
    for (const auto* action : {"sustain","cc:64","cc:120","cc:123","cc:0","cc:6","cc:98","cc:100","program","output","__proto__","unknown"}) {
        auto* values = new juce::DynamicObject(); values->setProperty(action,127);
        check(normalize(with("values",juce::var(values))).isVoid(),"unsafe/unknown MIDI action accepted");
    }
    for (const auto* text : {R"({"pitch":8192})",R"({"modulation":128})",R"({"modulation":0.5})",R"({"modulation":"64"})"})
        check(normalize(with("values",juce::JSON::parse(text))).isVoid(),"bad raw MIDI value accepted");
    auto spring = normalize(with("values",juce::JSON::parse(R"({"pitch":8191,"brightness":73})")));
    check(!spring["values"].hasProperty("pitch") && static_cast<int>(spring["values"]["brightness"])==73,"spring preset retained transient bend");
    auto kept = with("values",juce::JSON::parse(R"({"pitch":-8192})"));kept.getDynamicObject()->setProperty("pitchMode","keep");
    check(static_cast<int>(normalize(kept)["values"]["pitch"])==-8192,"kept signed 14-bit bend lost");
    check(normalize(with("range",juce::var()))["range"].isVoid(),"automatic note range rejected");
    for (const auto* text : {R"({"low":65,"high":64})",R"({"low":-1,"high":127})",R"({"low":0.5,"high":127})",R"([0,127])"})
        check(normalize(with("range",juce::JSON::parse(text))).isVoid(),"invalid note range accepted");
    auto missingRange = preset();missingRange.getDynamicObject()->removeProperty("range");
    check(normalize(missingRange).isVoid(),"missing range field must be rejected");
    check(normalize(with("cc",64)).isVoid() && normalize(with("group","unknown")).isVoid(),"bank selectors bypassed schema");
    check(normalize(with("name","line\nfeed")).isVoid() && normalize(with("id","../bad")).isVoid(),"invalid name or ID accepted");
    check(normalize(with("name",juce::String::repeatedString("a",65))).isVoid(),"name length overflow");
    const auto face = juce::String::fromUTF8("\xf0\x9f\x8e\xb9");
    check(normalize(with("name",juce::String::repeatedString(face,33))).isVoid(),"UTF16 name limit differs from web schema");
    auto alias = normalize(with("values",juce::JSON::parse(R"({"cc:14":72})")));
    check(static_cast<int>(alias["values"]["tapeFlute"])==72 && !alias["values"].hasProperty("cc:14"),"legacy CC alias not canonicalized");
    check(normalize(with("values",juce::JSON::parse(R"({"cc:14":72,"tapeFlute":44})"))).isVoid(),"ambiguous alias values accepted");
    auto routed = preset();routed.getDynamicObject()->setProperty("route","private-port");
    check(!normalize(routed).hasProperty("route"),"routing leaked into reusable preset");
    auto invalidFile = encode(records).replace("\"version\": 1","\"version\": 2");
    check(!decode(invalidFile,output) && output.size()==1,"invalid file changed existing bank");
    records.add(preset());check(!decode(encode(records),output),"duplicate bank IDs accepted");
    check(!decode(juce::String::repeatedString(" ",maxBytes+1),output),"oversize file accepted");
    records.removeLast();juce::Array<juce::var> merged;
    check(merge(records,records,merged) && merged.size()==2 && merged[0]["id"]!=merged[1]["id"] &&
          merged[1]["name"]=="Warm strings (2)" && records[0]["name"]=="Warm strings",
          "import overwrote existing preset instead of making a copy");
    juce::Array<juce::var> unicode;unicode.add(with("name",juce::String::repeatedString(face,32)));
    check(merge(unicode,unicode,merged) && utf16Length(merged[1]["name"].toString())<=64,
          "import suffix exceeded shared Unicode name limit");
    juce::Array<juce::var> full;
    for(int i=0;i<50;++i)full.add(with("id","p"+juce::String(i)));
    check(!merge(full,records,merged),"bank limit was bypassed by import");
    std::cout << checks << " shared/native preset schema, bounds, alias, import and transient-state checks pass\n";
}
