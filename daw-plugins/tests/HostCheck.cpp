// Load the actual distributable bundles. No MIDI port, audio device, or Mac sensor is opened.
#include <juce_audio_processors_headless/juce_audio_processors_headless.h>
#include <algorithm>
#include <cmath>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <vector>

void checkStudioMidi();

namespace
{
constexpr double sampleRate = 48000.0;
constexpr int blockSize = 512;
using Instance = juce::AudioPluginInstance;

void require(bool condition, const juce::String& detail)
{
    if (!condition)
        throw std::runtime_error(detail.toStdString());
}

class Host
{
public:
    Host() { formats.addFormat(std::make_unique<juce::VST3PluginFormatHeadless>()); }

    std::unique_ptr<Instance> open(const juce::String& path, const juce::String& expectedName)
    {
        const auto file = juce::File::getCurrentWorkingDirectory().getChildFile(path);
        require(file.exists(), "Cannot find VST3: " + file.getFullPathName());
        juce::OwnedArray<juce::PluginDescription> types;
        formats.getFormat(0)->findAllTypesForFile(types, file.getFullPathName());
        require(types.size() == 1, "Expected one VST3 class in " + file.getFileName());
        const auto& type = *types.getFirst();
        require(type.name == expectedName, "Unexpected scanned class: " + type.name);
        juce::String error;
        auto instance = formats.createPluginInstance(type, sampleRate, blockSize, error);
        require(instance != nullptr, "Could not instantiate " + expectedName + ": " + error);
        instance->setRateAndBufferSizeDetails(sampleRate, blockSize);
        instance->prepareToPlay(sampleRate, blockSize);
        return instance;
    }

private:
    juce::AudioPluginFormatManager formats;
};

juce::AudioProcessorParameter& parameter(Instance& instance, const juce::String& name)
{
    for (auto* item : instance.getParameters())
        if (item->getName(128) == name)
            return *item;
    throw std::runtime_error(("Missing host parameter " + name + " in " + instance.getName()).toStdString());
}

void choose(Instance& instance, const juce::String& name, const juce::String& option)
{
    auto& param = parameter(instance, name);
    const int count = param.getNumSteps();
    require(count >= 2 && count <= 512, name + " is not a bounded choice parameter");
    for (int i = 0; i < count; ++i)
    {
        const float value = static_cast<float>(i) / static_cast<float>(count - 1);
        if (param.getText(value, 256).containsIgnoreCase(option))
        {
            param.setValueNotifyingHost(value);
            return;
        }
    }
    throw std::runtime_error(("Missing " + option + " in host parameter " + name).toStdString());
}

juce::AudioBuffer<float> emptyBlock(const Instance& instance)
{
    auto channels = std::max(instance.getTotalNumInputChannels(), instance.getTotalNumOutputChannels());
    juce::AudioBuffer<float> audio(channels, blockSize);
    audio.clear();
    return audio;
}

std::vector<float> render(Instance& instance, int blocks, juce::MidiBuffer messages = {})
{
    std::vector<float> samples;
    auto audio = emptyBlock(instance);
    require(audio.getNumChannels() >= 1, "Scale instrument has no audio output");
    for (int i = 0; i < blocks; ++i)
    {
        audio.clear();
        instance.processBlock(audio, messages);
        const auto* first = audio.getReadPointer(0);
        samples.insert(samples.end(), first, first + blockSize);
        messages.clear();
    }
    return samples;
}

juce::MidiBuffer oneMessage(const juce::MidiMessage& message, int offset = 0)
{
    juce::MidiBuffer result;
    result.addEvent(message, offset);
    return result;
}

float peak(const std::vector<float>& signal)
{
    float value = 0;
    for (float sample : signal)
    {
        require(std::isfinite(sample), "Nonfinite audio sample");
        value = std::max(value, std::abs(sample));
    }
    return value;
}

// Windowed fundamental magnitude; long observation separates a Hicaz comma from 12-TET.
double magnitude(const std::vector<float>& samples, double hz)
{
    double real = 0, imaginary = 0;
    constexpr double twoPi = juce::MathConstants<double>::twoPi;
    const size_t skip = 2048;
    for (size_t i = skip; i < samples.size(); ++i)
    {
        const double window = 0.5 - 0.5 * std::cos(twoPi * static_cast<double>(i - skip)
                                                   / static_cast<double>(samples.size() - skip - 1));
        const double phase = twoPi * hz * static_cast<double>(i) / sampleRate;
        real += samples[i] * window * std::cos(phase);
        imaginary += samples[i] * window * std::sin(phase);
    }
    return std::hypot(real, imaginary);
}

void checkScale(Host& host, const juce::String& path)
{
    auto player = host.open(path, "Tihulu Scale Piano");
    auto& instrument = parameter(*player, "Instrument");
    auto& expansion = parameter(*player, "Expansion");
    require(instrument.getNumSteps() == 50 && expansion.getNumSteps() == 47 && expansion.getValue() == 0.0f &&
            player->getNumPrograms() == instrument.getNumSteps() + expansion.getNumSteps() - 1,
            "Scale Piano's full sound bank is not exposed to the VST3 host");
    require(peak(render(*player, 1)) < 1.0e-6f, "Piano should start silent");
    const auto attack = juce::MidiMessage::noteOn(1, 60, static_cast<juce::uint8>(100));
    const auto first = render(*player, 4, oneMessage(attack, 97));
    for (int i = 0; i < 97; ++i)
        require(std::abs(first[static_cast<size_t>(i)]) < 1.0e-6f, "Piano note preceded the host event offset");
    require(peak(first) > 0.001f, "Host note produced no piano audio");
    render(*player, 160, oneMessage(juce::MidiMessage::noteOff(1, 60)));
    require(peak(render(*player, 1)) < 1.0e-5f, "Piano failed to release its note");

    choose(*player, "Scale", juce::String::fromUTF8("Hicaz · variant A"));
    const auto tuning = parameter(*player, "Scale").getValue();
    auto cSharp = juce::MidiMessage::noteOn(1, 61, static_cast<juce::uint8>(100));
    const auto tuned = render(*player, 150, oneMessage(cSharp));
    const double c4 = 440.0 * std::exp2(-9.0 / 12.0);
    const double hicaz = c4 * std::exp2(5.0 / 53.0);
    const double tempered = c4 * std::exp2(1.0 / 12.0);
    require(magnitude(tuned, hicaz) > 2.0 * magnitude(tuned, tempered), "Hicaz did not produce its 53-EDO second");

    choose(*player, "Instrument", "recorded");
    const auto selectedSound = instrument.getValue();
    juce::MemoryBlock state;
    player->getStateInformation(state);
    require(state.getSize() > 0, "Piano did not provide recall state");
    auto recalled = host.open(path, "Tihulu Scale Piano");
    recalled->setStateInformation(state.getData(), static_cast<int>(state.getSize()));
    require(std::abs(parameter(*recalled, "Scale").getValue() - tuning) < 1.0e-5f, "Scale changed on project reload");
    require(std::abs(parameter(*recalled, "Instrument").getValue() - selectedSound) < 1.0e-5f,
            "Instrument changed independently of the scale on project reload");
    require(peak(render(*recalled, 1)) < 1.0e-6f, "Reload replayed a live note");
    const auto recorded = render(*recalled, 48, oneMessage(cSharp));
    require(peak(recorded) > 0.001f, "The distributed VST3 lacks its recorded-kanun audio");
    render(*recalled, 96, oneMessage(juce::MidiMessage::allSoundOff(1)));

    choose(*recalled, "Expansion", "Zurna");
    const auto chosenExpansion = parameter(*recalled, "Expansion").getValue();
    const auto expanded = render(*recalled, 48, oneMessage(cSharp));
    require(chosenExpansion > 0 && peak(expanded) > 0.001f && expanded != recorded,
            "The expanded instrument did not replace the recorded Kanun");
    render(*recalled, 96, oneMessage(juce::MidiMessage::allSoundOff(1)));
    juce::MemoryBlock expandedState;
    recalled->getStateInformation(expandedState);
    choose(*recalled, "Expansion", "Use Instrument");
    recalled->setStateInformation(expandedState.getData(), static_cast<int>(expandedState.getSize()));
    require(std::abs(parameter(*recalled, "Expansion").getValue() - chosenExpansion) < 1.0e-5f &&
            std::abs(parameter(*recalled, "Instrument").getValue() - selectedSound) < 1.0e-5f,
            "Expansion recall lost a sound parameter");
    choose(*recalled, "Expansion", "Use Instrument");

    // Test incoming tuning on a sustained, unpaired sound; the separately
    // checked recording has its own naturally finite recorded duration.
    choose(*recalled, "Instrument", "Drawbar");
    parameter(*recalled, "Pitch source").setValueNotifyingHost(1.0f);
    const auto incoming = render(*recalled, 150, oneMessage(cSharp));
    require(magnitude(incoming, tempered) > 2.0 * magnitude(incoming, hicaz),
            "Incoming MIDI tuning was quantised by the scale a second time");
    recalled->releaseResources();
    player->releaseResources();
    std::cout << "PASS Scale Piano: VST3 scan, sound programs, recorded kanun, note offsets, release, Hicaz intonation, independent sound/scale recall and incoming tuning\n";
}

bool contains(const juce::MidiBuffer& midi, const juce::MidiMessage& wanted, int offset = -1)
{
    for (const auto event : midi)
    {
        const auto msg = event.getMessage();
        if ((offset < 0 || event.samplePosition == offset)
            && msg.getRawDataSize() == wanted.getRawDataSize()
            && std::equal(msg.getRawData(), msg.getRawData() + msg.getRawDataSize(), wanted.getRawData()))
            return true;
    }
    return false;
}

void checkController(Host& host, const juce::String& path, const juce::String& name, int cc)
{
    auto input = host.open(path, name);
    auto audio = emptyBlock(*input);
    require(input->getTotalNumInputChannels() == 2 && input->getTotalNumOutputChannels() == 2,
            name + " did not expose its stereo VST3 pass-through bus");
    juce::MidiBuffer midi;
    input->processBlock(audio, midi);
    require(midi.isEmpty(), name + " sent an event merely by loading");

    for (int ch = 0; ch < input->getTotalNumInputChannels(); ++ch)
        for (int i = 0; i < blockSize; ++i)
            audio.setSample(ch, i, 0.125f);
    const auto on = juce::MidiMessage::noteOn(3, 64, static_cast<juce::uint8>(87));
    const auto off = juce::MidiMessage::noteOff(3, 64);
    midi.addEvent(on, 37);
    midi.addEvent(off, 251);
    input->processBlock(audio, midi);
    require(contains(midi, on, 37) && contains(midi, off, 251), name + " lost routed notes, channel, or timing");
    for (int ch = 0; ch < std::min(input->getTotalNumInputChannels(), input->getTotalNumOutputChannels()); ++ch)
        for (int i = 0; i < blockSize; ++i)
            require(std::abs(audio.getSample(ch, i) - 0.125f) < 1.0e-6f, name + " modified track audio");

    auto& position = parameter(*input, "Position");
    position.setValueNotifyingHost(0.75f);
    midi.clear();
    input->processBlock(audio, midi);
    require(contains(midi, juce::MidiMessage::controllerEvent(1, cc, 95)), name + " did not emit automated position");
    position.setValueNotifyingHost(0.25f);
    midi.clear();
    input->processBlock(audio, midi);
    require(contains(midi, juce::MidiMessage::controllerEvent(1, cc, 32)), name + " did not update its CC");

    choose(*input, "Controller", "Filter");
    auto& channel = parameter(*input, "Output channel");
    channel.setValueNotifyingHost(4.0f / 15.0f);
    midi.clear();
    input->processBlock(audio, midi);
    juce::MemoryBlock state;
    input->getStateInformation(state);
    require(state.getSize() > 0, name + " returned no project state");
    auto recalled = host.open(path, name);
    recalled->setStateInformation(state.getData(), static_cast<int>(state.getSize()));
    midi.clear();
    recalled->processBlock(audio, midi);
    require(midi.isEmpty(), name + " replayed an event on project reload");
    auto& restoredPosition = parameter(*recalled, "Position");
    require(std::abs(restoredPosition.getValue() - 0.25f) < 1.0e-5f, name + " lost its saved position");
    restoredPosition.setValueNotifyingHost(0.5f);
    recalled->processBlock(audio, midi);
    require(contains(midi, juce::MidiMessage::controllerEvent(5, 74, 64)),
            name + " lost its output channel or mapping on project reload");
    recalled->releaseResources();
    input->releaseResources();
    std::cout << "PASS " << name << ": VST3 scan, stereo pass-through, idle silence, routed notes, automated CC"
              << cc << " and project recall\n";
}

// The test button plays through the host even when no browser or hardware is attached.
void checkStudioFX(Host& host, const juce::String& path, const juce::String& title)
{
    auto fx = host.open(path, title);
    auto audio = emptyBlock(*fx);
    require(fx->getTotalNumInputChannels() == 2 && fx->getTotalNumOutputChannels() == 2,
            title + " has no stereo pass-through bus");
    juce::MidiBuffer events;
    fx->processBlock(audio, events);
    require(events.isEmpty(), title + " sent unsolicited MIDI at startup");

    const auto on = juce::MidiMessage::noteOn(7, 68, static_cast<juce::uint8>(73));
    const auto off = juce::MidiMessage::noteOff(7, 68);
    events.addEvent(on, 53);
    events.addEvent(off, 420);
    audio.setSample(0, 153, -0.25f);
    audio.setSample(1, 16, 0.75f);
    fx->processBlock(audio, events);
    require(events.getNumEvents() == 2 && contains(events, on, 53) && contains(events, off, 420),
            title + " changed incoming MIDI, its channel or its sample position");
    require(audio.getSample(0, 153) == -0.25f && audio.getSample(1, 16) == 0.75f,
            title + " changed the track audio");

    auto& testNote = parameter(*fx, "Test note");
    testNote.setValueNotifyingHost(1.0f);
    events.clear();
    fx->processBlock(audio, events);
    const auto isMiddleC = [](const juce::MidiBuffer& midi, bool pressed) {
        for (const auto event : midi)
        {
            const auto msg = event.getMessage();
            if ((pressed ? msg.isNoteOn() : msg.isNoteOff())
                && msg.isForChannel(1) && msg.getNoteNumber() == 60)
                return true;
        }
        return false;
    };
    require(isMiddleC(events, true), title + " did not generate middle C on channel 1");
    events.clear();
    fx->processBlock(audio, events);
    require(events.isEmpty(), title + " retriggered a held test note");

    // Capture state during a gesture to catch accidental note replay on reopening.
    juce::MemoryBlock state;
    fx->getStateInformation(state);
    require(state.getSize() > 0, title + " provided no DAW project state");
    testNote.setValueNotifyingHost(0.0f);
    fx->processBlock(audio, events);
    require(isMiddleC(events, false), title + " failed to release the test note");
    auto recalled = host.open(path, title);
    recalled->setStateInformation(state.getData(), static_cast<int>(state.getSize()));
    events.clear();
    recalled->processBlock(audio, events);
    require(!isMiddleC(events, true), title + " replayed a live note on project reload");
    fx->releaseResources();
    recalled->releaseResources();
    std::cout << "PASS " << title << ": VST3 scan, pass-through, silent startup, test note, release and recall\n";
}

void rehearseTouchAndVoice(Host& host, const juce::String& surfacePath,
                           const juce::String& helperPath, const juce::String& voicePath)
{
    auto surface = host.open(surfacePath, "Tihulu Touch Instrument");
    auto helper = host.open(helperPath, "Tihulu MIDI Helper");
    auto voice = host.open(voicePath, "Tihulu Vocal Haptics");
    const auto on = juce::MidiMessage::noteOn(4, 67, static_cast<juce::uint8>(91));
    const auto off = juce::MidiMessage::noteOff(4, 67);
    auto through = [&](juce::MidiBuffer& midi) {
        for (auto* controller : {surface.get(), helper.get()})
        {
            auto audio = emptyBlock(*controller);
            controller->processBlock(audio, midi);
        }
    };
    juce::MidiBuffer events;
    through(events);
    require(events.isEmpty(), "Touch controllers emitted MIDI before any input");
    require(peak(render(*voice, 2)) < 1.0e-6f, "Vocal instrument sounded before any input");
    events.addEvent(on, 123);
    through(events);
    require(events.getNumEvents() == 1 && contains(events, on, 123),
            "Touch/Helper chain lost the keyboard note, channel, velocity or offset");
    const auto voiceAudio = render(*voice, 8, events);
    require(std::all_of(voiceAudio.begin(), voiceAudio.begin() + 123,
                        [](float sample) { return std::abs(sample) < 1.0e-6f; }),
            "Vocal synth sounded before the incoming MIDI note");
    require(peak(voiceAudio) > 0.001f, "Keyboard through Touch and Helper did not sound");
    auto expression = [&](int channel, int value) {
        auto controller = oneMessage(juce::MidiMessage::controllerEvent(channel, 11, value), 47);
        through(controller);
        render(*voice, 12, controller);
        return peak(render(*voice, 2));
    };
    require(expression(3, 0) > 0.001f, "An unrelated channel muted the held vocal note");
    require(expression(4, 0) < 1.0e-5f, "Helper expression could not mute the held vocal note");
    require(expression(4, 127) > 0.001f, "Restoring expression did not recover the same held note");
    events = oneMessage(off, 59);
    through(events);
    require(contains(events, off, 59), "Keyboard release did not reach Vocal Haptics");
    render(*voice, 120, events);
    require(peak(render(*voice, 2)) < 1.0e-5f, "Vocal note did not release");

    for (auto* instance : {surface.get(), helper.get(), voice.get()})
    {
        juce::MemoryBlock state;
        instance->getStateInformation(state);
        require(state.getSize() > 0, instance->getName() + " provided no project state");
        instance->setStateInformation(state.getData(), static_cast<int>(state.getSize()));
        instance->releaseResources();
    }
    std::cout << "PASS keyboard through Touch Instrument and MIDI Helper to Vocal Haptics: "
                 "idle, event timing, audible synthesis, release, state and teardown\n";
}

void rehearseThreePlugins(Host& host, const juce::String& pianoPath,
                          const juce::String& touchPath, const juce::String& lidPath)
{
    auto piano = host.open(pianoPath, "Tihulu Scale Piano");
    auto touch = host.open(touchPath, "Tihulu Touch Bar");
    auto lid = host.open(lidPath, "Tihulu Lid Pedal");
    auto touchAudio = emptyBlock(*touch);
    auto lidAudio = emptyBlock(*lid);
    auto pianoAudio = emptyBlock(*piano);
    auto block = [&](juce::MidiBuffer incoming) {
        touch->processBlock(touchAudio, incoming);
        lid->processBlock(lidAudio, incoming);
        piano->processBlock(pianoAudio, incoming);
        return pianoAudio.getMagnitude(0, 0, blockSize);
    };
    block({});
    require(block(oneMessage(juce::MidiMessage::noteOn(1, 60, static_cast<juce::uint8>(100)))) > 0.001f,
            "Routed Touch Bar note did not sound on Scale Piano");
    auto& lidPosition = parameter(*lid, "Position");
    lidPosition.setValueNotifyingHost(0.5f);
    block({});
    lidPosition.setValueNotifyingHost(0.0f);
    block({});
    require(block({}) < 1.0e-5f, "Lid expression failed to silence the sounding note");
    lidPosition.setValueNotifyingHost(1.0f);
    block({});
    require(block({}) > 0.001f, "Lid expression failed to restore the sounding note");
    choose(*lid, "Controller", "Sustain");
    lidPosition.setValueNotifyingHost(0.0f);
    block({});
    lidPosition.setValueNotifyingHost(1.0f);
    block({});
    block(oneMessage(juce::MidiMessage::noteOff(1, 60)));
    for (int i = 0; i < 150; ++i)
        block({});
    require(block({}) > 0.001f, "Lid sustain failed to hold the routed note");
    lidPosition.setValueNotifyingHost(0.0f);
    for (int i = 0; i < 150; ++i)
        block({});
    require(block({}) < 1.0e-5f, "Lid sustain release left a stuck note");
    touch->releaseResources();
    lid->releaseResources();
    piano->releaseResources();
    std::cout << "PASS three-VST3 chain: Touch Bar MIDI to Scale Piano with Lid expression, sustain and release\n";
}

}

int main(int argc, char** argv)
{
    try
    {
        if (argc == 2 && juce::String(argv[1]) == "--test-midi")
        {
            checkStudioMidi();
            return 0;
        }
        if (argc == 3 && juce::String(argv[1]) == "--scale")
        {
            juce::ScopedJuceInitialiser_GUI messages;
            Host host;
            checkScale(host, argv[2]);
            return 0;
        }
        if (argc == 5 && juce::String(argv[1]) == "--pocket" && juce::String(argv[3]) == "--gamepad")
        {
            juce::ScopedJuceInitialiser_GUI messages;
            Host host;
            checkStudioFX(host, argv[2], "Tihulu Pocket Studio FX");
            checkStudioFX(host, argv[4], "Tihulu Gamepad Studio FX");
            return 0;
        }
        if (argc == 5 && juce::String(argv[1]) == "--touch-vocal")
        {
            juce::ScopedJuceInitialiser_GUI messages;
            Host host;
            rehearseTouchAndVoice(host, argv[2], argv[3], argv[4]);
            return 0;
        }
        require(argc == 13 && juce::String(argv[1]) == "--scale" && juce::String(argv[3]) == "--touch"
                && juce::String(argv[5]) == "--lid" && juce::String(argv[7]) == "--hand"
                && juce::String(argv[9]) == "--pocket" && juce::String(argv[11]) == "--gamepad",
                "Expected --scale BUNDLE --touch BUNDLE --lid BUNDLE --hand BUNDLE --pocket BUNDLE --gamepad BUNDLE");
        juce::ScopedJuceInitialiser_GUI messages;
        Host host;
        checkScale(host, argv[2]);
        checkController(host, argv[4], "Tihulu Touch Bar", 1);
        checkController(host, argv[6], "Tihulu Lid Pedal", 11);
        checkStudioFX(host, argv[8], "Tihulu Hand Studio FX");
        checkStudioFX(host, argv[10], "Tihulu Pocket Studio FX");
        checkStudioFX(host, argv[12], "Tihulu Gamepad Studio FX");
        rehearseThreePlugins(host, argv[2], argv[4], argv[6]);
        return 0;
    }
    catch (const std::exception& error)
    {
        std::cerr << "FAIL " << error.what() << '\n';
        return 1;
    }
}
