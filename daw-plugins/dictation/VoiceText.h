// SPDX-License-Identifier: AGPL-3.0-only
#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <string_view>

namespace tihulu::voice {

enum Vowel : std::uint8_t { a, e, dotlessI, i, o, umlautO, u, umlautU, schwa };
enum Attack : std::uint8_t { smooth, nasal, plosive, fricative };

struct Syllable {
    std::uint8_t vowel = schwa, attack = smooth, accent = 96;
};
struct Phrase {
    std::array<Syllable, 128> syllables {};
    std::size_t count = 0;
    bool truncated = false;
};

namespace detail {
inline char32_t nextCodepoint(std::string_view text, std::size_t& pos) {
    auto first = static_cast<unsigned char>(text[pos++]);
    if (first < 0x80) return first;
    unsigned extra = first >= 0xf0 && first <= 0xf4 ? 3 :
                     first >= 0xe0 && first <= 0xef ? 2 :
                     first >= 0xc2 && first <= 0xdf ? 1 : 0;
    if (extra == 0 || text.size() - pos < extra) return 0xfffd;
    char32_t value = first & (0x7f >> (extra + 1));
    for (unsigned j = 0; j < extra; ++j) {
        const auto next = static_cast<unsigned char>(text[pos + j]);
        if ((next & 0xc0) != 0x80) return 0xfffd;
        value = (value << 6) | (next & 0x3f);
    }
    pos += extra;
    if ((extra == 2 && value < 0x800) || (extra == 3 && value < 0x10000) ||
        (value >= 0xd800 && value <= 0xdfff) || value > 0x10ffff) return 0xfffd;
    return value;
}

inline char32_t foldLetter(char32_t c) {
    if (c == U'I') return U'ı';
    if (c >= U'A' && c <= U'Z') return c + 32;
    switch (c) {
        case U'İ': case U'î': case U'Î': return U'i';
        case U'Ö': return U'ö';
        case U'Ü': return U'ü';
        case U'Ş': return U'ş';
        case U'Ç': return U'ç';
        case U'Ğ': return U'ğ';
        case U'â': case U'Â': return U'a';
        case U'û': case U'Û': return U'u';
        default: return c;
    }
}
inline int vowelIndex(char32_t c) {
    constexpr std::u32string_view vowels = U"aeıioöuü";
    auto n = vowels.find(c);
    return n == vowels.npos ? -1 : static_cast<int>(n);
}
inline bool isLetter(char32_t c) {
    return (c >= U'a' && c <= U'z') || std::u32string_view(U"çşğöüı").find(c) != std::u32string_view::npos;
}
inline Attack consonant(char32_t c) {
    if (c == U'm' || c == U'n') return nasal;
    if (std::u32string_view(U"bcdgkptç").find(c) != std::u32string_view::npos) return plosive;
    if (std::u32string_view(U"fhsşvzjx").find(c) != std::u32string_view::npos) return fricative;
    return smooth;
}
}

// One vowel nucleus per written Turkish syllable. Consonant-only words get a
// single neutral nucleus. The caller keeps the original transcript separately.
inline Phrase makePhrase(std::string_view utf8) {
    Phrase result;
    std::size_t wordStart = 0;
    bool inWord = false;
    Attack nextAttack = smooth;
    const auto append = [&](int v) {
        if (result.count == result.syllables.size()) { result.truncated = true; return; }
        result.syllables[result.count++] = {static_cast<std::uint8_t>(v), nextAttack, 90};
    };
    const auto endWord = [&] {
        if (!inWord) return;
        if (wordStart == result.count) append(schwa);
        if (!result.truncated) result.syllables[result.count - 1].accent = 114;
        inWord = false;
        nextAttack = smooth;
    };

    for (std::size_t pos = 0; pos < utf8.size() && !result.truncated;) {
        const auto c = detail::foldLetter(detail::nextCodepoint(utf8, pos));
        // Ignore decomposed marks for base letters and the apostrophe within
        // Turkish proper names. Common Turkish decompositions are handled below.
        if (c == U'\'' || c == U'’' || (c >= 0x300 && c <= 0x36f)) continue;
        if (!detail::isLetter(c)) { endWord(); continue; }
        if (!inWord) { inWord = true; wordStart = result.count; }
        char32_t letter = c;
        if (pos < utf8.size() && static_cast<unsigned char>(utf8[pos]) >= 0xc0) {
            auto lookahead = pos;
            const auto mark = detail::nextCodepoint(utf8, lookahead);
            if (mark == 0x308 && (c == U'o' || c == U'u')) letter = c == U'o' ? U'ö' : U'ü';
            if (mark == 0x327 && (c == U'c' || c == U's')) letter = c == U'c' ? U'ç' : U'ş';
            if (mark == 0x306 && c == U'g') letter = U'ğ';
            if (mark == 0x307 && c == U'ı') letter = U'i';
            if (letter != c) pos = lookahead;
        }
        const int v = detail::vowelIndex(letter);
        if (v >= 0) { append(v); nextAttack = smooth; }
        else nextAttack = detail::consonant(letter);
    }
    endWord();
    return result;
}

// Monophonic source-filter voice. Vowel identity sets formants, written
// consonant classes colour the onset, and MIDI sets the glottal fundamental.
class Singer {
public:
    void reset(double newRate) noexcept {
        rate = std::isfinite(newRate) && newRate >= 8000 ? std::min(newRate, 768000.0) : 48000.0;
        attackStep = 1.0 - std::exp(-1.0 / (0.008 * rate));
        releaseStep = 1.0 - std::exp(-1.0 / (0.013 * rate));
        phase = 0; level = 0; target = 0; onset = 0; oldNoise = 0;
        seed = 0x5e21ad84;
        for (auto& f : filters) f = {};
        pitch(60);
    }

    void pitch(double note) noexcept {
        if (!std::isfinite(note)) note = 60;
        const double hz = 440.0 * std::exp2((std::clamp(note, 0.0, 127.0) - 69) / 12.0);
        phaseStep = std::min(hz / rate, 0.4);
    }

    void start(const Syllable& cue, double note, float velocity = 1) noexcept {
        constexpr std::array<std::array<int, 3>, 9> formants {{
            {{730, 1240, 2600}}, {{520, 1950, 2650}}, {{370, 1410, 2450}},
            {{300, 2280, 3000}}, {{500, 930, 2430}}, {{460, 1620, 2400}},
            {{335, 820, 2220}}, {{310, 1700, 2200}}, {{500, 1500, 2500}}
        }};
        constexpr std::array<double, 3> bandwidths {90, 130, 180};
        const auto& centres = formants[std::min<std::size_t>(cue.vowel, schwa)];
        for (std::size_t j = 0; j < filters.size(); ++j) {
            auto& f = filters[j];
            const double frequency = std::min(centres[j] * 1.0, rate * 0.45);
            const double radius = std::exp(-pi * bandwidths[j] / rate);
            const double angle = 2 * pi * frequency / rate;
            f.c1 = 2 * radius * std::cos(angle);
            f.c2 = -radius * radius;
            f.gain = 2 * (1 - radius) * std::sin(angle);
        }
        onset = 1;
        articulation = cue.attack;
        onsetDecay = std::exp(-1.0 / (rate * (articulation == fricative ? 0.034 : 0.019)));
        const float strength = std::isfinite(velocity) ? std::clamp(velocity, 0.0f, 1.0f) : 0;
        target = strength * (0.5 + 0.5 * std::min<int>(cue.accent, 127) / 127.0);
        pitch(note);
    }

    void stop() noexcept { target = 0; }

    float sample() noexcept {
        if (target == 0 && level < 0.00001) {
            if (level != 0) {
                level = 0;
                for (auto& f : filters) f.x1 = f.x2 = 0;
            }
            return 0;
        }
        level += (target - level) * (target > level ? attackStep : releaseStep);
        phase += phaseStep;
        if (phase >= 1) phase -= 1;
        // A periodic glottal flow derivative excites vowel resonances.
        const double excitation = phase < 0.4 ? 1.0 - 5.0 * phase :
                                  phase < 0.6 ? -1.0 + 5.0 * (phase - 0.4) : 0.0;
        constexpr std::array<double, 3> weights {1.0, 0.68, 0.33};
        double resonant = 0;
        for (std::size_t j = 0; j < filters.size(); ++j)
            resonant += weights[j] * filters[j].feed(excitation);
        double unvoiced = 0;
        if (onset > 0.0001) {
            seed = 1664525u * seed + 1013904223u;
            const double noise = static_cast<double>(seed) / 2147483648.0 - 1.0;
            if (articulation == fricative || articulation == plosive)
                unvoiced = (articulation == fricative ? 0.18 : 0.08) * (noise - oldNoise) * onset;
            oldNoise = noise;
            if (articulation != smooth) resonant *= 1.0 - 0.60 * onset;
            onset *= onsetDecay;
        }
        return static_cast<float>(std::clamp((unvoiced + 1.8 * resonant) * level, -0.8, 0.8));
    }

private:
    struct Resonator {
        double x1 = 0, x2 = 0, c1 = 0, c2 = 0, gain = 0;
        double feed(double x) noexcept {
            const double y = gain * x + c1 * x1 + c2 * x2;
            x2 = x1; x1 = y;
            return y;
        }
    };
    static constexpr double pi = 3.14159265358979323846;
    std::array<Resonator, 3> filters {};
    double rate = 48000, phase = 0, phaseStep = 0, level = 0, target = 0;
    double attackStep = 0.003, releaseStep = 0.002, onset = 0, onsetDecay = 0.999;
    double oldNoise = 0;
    std::uint32_t seed = 0x5e21ad84;
    std::uint8_t articulation = smooth;
};

} // namespace tihulu::voice
