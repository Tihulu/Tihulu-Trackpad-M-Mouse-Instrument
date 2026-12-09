// SPDX-License-Identifier: AGPL-3.0-only
#include "VoiceText.h"
#include <cstdlib>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

using namespace tihulu::voice;
namespace {
int checked = 0;
void check(bool good, const char* message) {
    ++checked;
    if (!good) { std::cerr << "FAIL: " << message << '\n'; std::exit(1); }
}
std::vector<float> sing(Syllable cue, double pitch, double sampleRate) {
    Singer singer;
    singer.reset(sampleRate);
    singer.start(cue, pitch);
    std::vector<float> out(static_cast<std::size_t>(0.2 * sampleRate));
    for (auto& sample : out) sample = singer.sample();
    return out;
}
double spectralPower(const std::vector<float>& audio, double hz) {
    constexpr double tau = 6.283185307179586;
    double re = 0, im = 0;
    for (std::size_t n = audio.size() / 2; n < audio.size(); ++n) {
        const double phase = tau * hz * n / 48000;
        re += std::cos(phase) * audio[n];
        im += std::sin(phase) * audio[n];
    }
    return re * re + im * im;
}
}
int main() {
    check(makePhrase(" 42 \n—🙂").count == 0, "punctuation/digits alone do not sing");
    const auto lyrics = makePhrase("Kimseye etmem şikâyet");
    check(lyrics.count == 8, "eight written Turkish syllables");
    check(lyrics.syllables[0].vowel == i && lyrics.syllables[0].attack == plosive, "Ki onset and vowel");
    check(lyrics.syllables[1].vowel == e && lyrics.syllables[1].attack == fricative, "se onset and vowel");
    check(lyrics.syllables[2].accent > lyrics.syllables[0].accent, "word-end stress");
    const auto vowels = makePhrase("A E I İ O Ö U Ü");
    check(vowels.count == 8, "eight vowels in upper case");
    for (int j = 0; j < 8; ++j) check(vowels.syllables[j].vowel == j, "distinct Turkish vowel");
    const auto decomposed = makePhrase(u8"I\u0307zmir, gu\u0308zel");
    const auto composed = makePhrase("İzmir, güzel");
    check(decomposed.count == composed.count, "decomposed input length");
    for (unsigned j = 0; j < composed.count; ++j)
        check(decomposed.syllables[j].vowel == composed.syllables[j].vowel, "decomposed vowel");
    check(makePhrase("hmm").count == 1, "consonant-only word receives a cue");
    check(makePhrase("Işık’ta").count == 3, "apostrophe inside a word");
    check(makePhrase(std::string("\xc0\xfe", 2)).count == 0, "malformed UTF-8 produces no cue");
    auto limit = makePhrase(std::string(128, 'a') + " !!");
    check(limit.count == 128 && !limit.truncated, "exact capacity");
    limit = makePhrase(std::string(129, 'a'));
    check(limit.count == 128 && limit.truncated, "overflow reported");
    limit = makePhrase(std::string(128, 'a') + " hmm");
    check(limit.count == 128 && limit.truncated, "consonant-only overflow reported");

    double maxAmplitude = 0, minAmplitude = 1;
    for (double rate : {8000., 44100., 48000., 96000.}) {
        for (auto v : {a, e, dotlessI, i, o, umlautO, u, umlautU}) {
            const auto buffer = sing({v, smooth, 100}, 60, rate);
            double peak = 0;
            for (float sample : buffer) {
                if (!std::isfinite(sample)) { std::cerr << "Nonfinite sample"; return 1; }
                peak = std::max(peak, std::abs(static_cast<double>(sample)));
            }
            minAmplitude = std::min(minAmplitude, peak);
            maxAmplitude = std::max(maxAmplitude, peak);
        }
    }
    check(maxAmplitude <= 0.801 && minAmplitude > 0.003, "audible and bounded at four rates");
    const auto low = sing({a, smooth, 100}, 57, 48000);
    const auto high = sing({a, smooth, 100}, 69, 48000);
    check(spectralPower(low, 220) > 10 * spectralPower(low, 205), "A3 periodic component");
    check(spectralPower(high, 440) > 10 * spectralPower(high, 220), "A4 moves the fundamental");
    auto sharp = sing({a, smooth, 100}, 69.5, 48000);
    check(spectralPower(sharp, 452.89) > 10 * spectralPower(sharp, 425), "fractional pitch");
    const auto bright = sing({i, smooth, 100}, 57, 48000);
    check(spectralPower(bright, 2200) > spectralPower(low, 2200), "vowel changes the formant spectrum");
    Singer singer;
    singer.reset(std::numeric_limits<double>::quiet_NaN());
    check(singer.sample() == 0, "initial silence after invalid sample rate");
    singer.start({a, plosive, 127}, 60);
    for (int frame = 0; frame < 10000; ++frame) singer.sample();
    singer.stop();
    for (int frame = 0; frame < 16000; ++frame) singer.sample();
    check(singer.sample() == 0, "release terminates in silence");
    singer.start({255, 255, 255}, std::numeric_limits<double>::infinity(), 0);
    check(singer.sample() == 0, "zero velocity stays silent");
    std::cout << checked << " voice text checks passed\n";
}
