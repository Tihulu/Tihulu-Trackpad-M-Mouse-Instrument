#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Build Studio plucks from the bundled CC BY 4.0 single notes.

Requires NumPy, SciPy and FFmpeg. Run the web asset refreshers afterwards.
Recording credits and edits are in docs/shared/samples-pro/saz-TURKISH.md.
"""
from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from scipy.signal import butter, sosfiltfilt

SHARED = Path(__file__).resolve().parents[1] / 'docs/shared'
PACKS = SHARED / 'samples-pro'
MAP = SHARED / 'studio-map.mjs'
RATE = 32000
# Offset, size, measured MIDI pitch. Keep using the unmodified original packets
# on subsequent runs, even once the player points to the new instruments.
SOURCES = {
    'cumbus': ('cumbus-2f27b4cc03a92f.bin', [
        (47456, 48527, 52.0041), (95983, 47238, 53.4104), (197170, 50310, 56.8896)]),
    'turkish-oud': ('oud-860de3e8fa4642.bin', [
        (0, 42113, 48.1452), (42113, 41974, 51.4071), (251210, 43839, 64.9128),
        (295049, 43837, 66.6799)]),
}


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def ffmpeg(data, *args):
    return subprocess.run(['ffmpeg', '-v', 'error', '-y', *args],
                          input=data, stdout=subprocess.PIPE, check=True).stdout


@lru_cache(maxsize=4)
def analyse(name, index):
    packet, sources = SOURCES[name]
    offset, size, midi = sources[index]
    data = (PACKS / packet).read_bytes()[offset:offset + size]
    raw = ffmpeg(data, '-i', '-', '-ar', str(RATE), '-f', 'f32le', '-')
    x = np.frombuffer(raw, '<f4').astype(float)
    t = np.arange(len(x)) / RATE
    # Isolate each harmonic by shifting it to DC. Its complex envelope retains
    # the attack, beating and changing phase independently of the new carrier.
    filt = butter(4, min(75, .38 * hz(midi)), fs=RATE, output='sos')
    modes, residual = [], x.copy()
    for k in range(1, 25):
        wave = np.exp(2j * np.pi * hz(midi) * k * t)
        envelope = 2 * sosfiltfilt(filt, x * wave.conj())
        residual -= (envelope * wave).real
        modes.append(envelope)
    # Keep the original unpitched pick contact and body impact at their own
    # frequencies. Fade out room spill before the string settles.
    return modes, residual * np.exp(-t / .034), t


def render(name, midi, hard):
    metal = name == 'cumbus'
    if metal:
        index = 0 if midi <= 51 else 1 if midi == 54 else 2
    else:
        index = 0 if midi <= 48 else 1 if midi <= 57 else 2 if midi <= 66 else 3
    modes, impact, t = analyse(name, index)
    f = hz(midi)
    x = impact * (1.05 if hard else .56)
    # Maintain body and pick definition across registers. A second, slightly
    # delayed string moves the upper partials without bending the fundamental.
    delay = (.00069 if metal else .00094) * (1 if hard else 1.21)
    spread = min(1.1, f * (.0018 if metal else .00105))
    for k, envelope in enumerate(modes, 1):
        if k * f > .44 * RATE:
            break
        weight = 1.
        if k == 1:
            weight = [2.2, 2.0, 1.45][index] if metal else 1.05
        elif k == 2 and metal:
            weight = .83
        elif k >= 3:
            weight = (1.24 if metal else 1.14) if hard else .78
            weight *= np.exp(-t * (k - 2) * (.24 if metal else .53))
        if not hard:
            weight *= 1 / np.sqrt(1 + (k * f / (4500 if metal else 3100)) ** 4)
        primary = envelope * np.exp(2j * np.pi * k * f * t)
        if k > 1:
            twin = np.roll(primary, round(delay * RATE))
            twin[:round(delay * RATE)] = 0
            twin *= np.exp(2j * np.pi * k * spread * t)
            primary += (.29 if metal else .22) * twin
        x += weight * primary.real
    # Additional short-lived bridge modes, excited by a firm plectrum strike.
    # Their energy decays faster than that of the sounding strings.
    for k in range(2, 17):
        partial = f * k * np.sqrt(1 + (k*k - 1) * (2.9e-5 if metal else 9e-6))
        if partial > RATE * .43:
            break
        colour = np.sin(np.pi * k * (.137 if metal else .18))
        amplitude = (.18 if metal else .125) * (1 if hard else .47)
        x += (amplitude * colour / k * np.sin(2*np.pi*partial*t)
              * np.exp(-t * (4 + k * (1.05 if metal else 1.65))))
    x *= np.minimum(1, t / .001) * np.clip((t[-1] - t) / .16, 0, 1)
    x *= np.exp(-t * max(0, midi - 60) * (.025 if metal else .04))
    # Match the onset RMS across samples, leaving headroom for polyphony.
    level = np.sqrt(np.mean(x[:RATE // 6] ** 2))
    x *= min(.78 / np.max(abs(x)), (.164 if hard else .15) / level)
    return np.rint(x * 32767).astype('<i2').tobytes()


def build(name, path):
    zones = []
    for layer in (0, 1):
        packet = bytearray()
        for midi in range(45, 85, 3):
            pcm = render(name, midi, layer)
            ffmpeg(pcm, '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                   '-compression_level', '10', '-bitexact', '-metadata_header_padding', '0', str(path))
            data = path.read_bytes()
            zones.append(dict(offset=len(packet), size=len(data), layer=layer, midi=midi))
            packet.extend(data)
        filename = f'{name}-{sha256(packet).hexdigest()[:14]}.bin'
        (PACKS / filename).write_bytes(packet)
        for zone in zones:
            zone.setdefault('file', filename)
        print(filename, len(packet))
    return dict(release=.3 if name == 'cumbus' else .205, zones=zones)


if __name__ == '__main__':
    header, content = MAP.read_text().split('export const banks=')
    banks = json.loads(content.strip().rstrip(';'))
    with TemporaryDirectory() as folder:
        for name in SOURCES:
            banks[name] = build(name, Path(folder) / 'note.flac')
    MAP.write_text(header + 'export const banks=' + json.dumps(banks, separators=(',', ':')) + ';\n')
