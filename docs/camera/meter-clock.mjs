// SPDX-License-Identifier: AGPL-3.0-or-later
import {ChordClock} from './chord-timing.99b13c45041cd18f1176ae1427871b983fe142b2.mjs';
import {barSteps, groupSteps, isCommonTime, normalizeMeter} from './meter.99b13c45041cd18f1176ae1427871b983fe142b2.mjs';
export {transitionSettings} from './chord-timing.99b13c45041cd18f1176ae1427871b983fe142b2.mjs';

export const STRIDE = Object.freeze({'1/4':4, '1/8':2, '1/16':1});
export const EPSILON = 1e-7;

// The transport always counts sixteenths at quarter-note BPM. Only the bar
// boundaries, beat accents and pattern positions depend on the meter.
export class MeterClock extends ChordClock {
  constructor(meter) {
    super();
    this._installMeter(normalizeMeter(meter));
  }
  _installMeter(meter) {
    this.meter = meter;
    this.barSteps = barSteps(meter);
    this.beatStride = 16 / meter.denominator;
    this.accents = new Set(groupSteps(meter));
    this.commonTime = isCommonTime(meter);
  }
  setMeter(value) {
    const next = normalizeMeter(value);
    if (this.performanceLoop && this.performanceLoop.state !== 'idle') return false;
    if (next.numerator === this.meter.numerator && next.denominator === this.meter.denominator &&
        next.groups.join() === this.meter.groups.join()) return false;
    this._installMeter(next);
    if (this.running && this.origin !== null) {
      // Preserve the continuous tick counter (including pending chord changes)
      // and never re-attack the pulse that just sounded in the previous meter.
      if (this.metronome) this._joinBeat();
      for (const part of this.parts) if (this._ready(part)) {
        this._join(part);
        if (part.nextTick === part.lastTick) part.nextTick += this._pulseLength(part,part.nextTick);
      }
      this._pump();
    }
    this.performanceLoop?.meterChanged();
    return true;
  }
  _joinBeat() {
    const stride = this.beatStride;
    this.nextBeatTick = Math.ceil((this._phase(this.clock()) - EPSILON) / stride) * stride;
    if (this.nextBeatTick === this.lastBeatTick) this.nextBeatTick += stride;
  }
  setMetronome(enabled) {
    const next = Boolean(enabled);
    if (this.metronome === next) return false;
    this.metronome = next;
    if (next) this._joinBeat();
    this._pump();
    return true;
  }
  _beat(phase) {
    if (this.nextBeatTick > phase + EPSILON) return;
    const tick = Math.floor((phase + EPSILON) / this.beatStride) * this.beatStride;
    this.nextBeatTick = tick + this.beatStride;
    // A delayed callback just before the next beat must not click twice.
    if (phase - tick <= Math.min(.5, 80 / this._tickMs())) {
      this.lastBeatTick = tick;
      const offset = tick % this.barSteps;
      this.onBeat(offset / this.beatStride, this.commonTime ? offset === 0 : this.accents.has(offset));
    }
  }
  _join(part) {
    const phase = this.inputTick ?? this._phase(this.pendingInputTime ?? this.clock());
    const stride = STRIDE[part.config.rate], start = Math.floor(phase / this.barSteps) * this.barSteps;
    const offset = Math.ceil((phase - start - EPSILON) / stride) * stride;
    part.nextTick = start + Math.min(this.barSteps, offset);
  }
  _latestPulse(part, phase) {
    const stride = STRIDE[part.config.rate], now = phase + EPSILON;
    const start = Math.floor(now / this.barSteps) * this.barSteps;
    return start + Math.floor((now - start) / stride) * stride;
  }
  _pulseLength(part, tick) {
    // A quarter pattern in 9/8 has four full pulses and one short pulse.
    // Clip the final gate to that half-quarter and start the next bar on time.
    return Math.min(STRIDE[part.config.rate], this.barSteps - tick % this.barSteps);
  }
  _patternStep(part, tick) {
    // The original 4/4 arpeggio continues through multiple bars. A nonstandard
    // meter needs a new pattern downbeat, even for a partial final pulse.
    const position = this.commonTime ? tick : tick % this.barSteps;
    return position / STRIDE[part.config.rate];
  }
  _accentVelocity(tick, velocity) {
    if (this.commonTime) return velocity;
    const offset = tick % this.barSteps;
    const weight = offset === 0 ? 1.1 : this.accents.has(offset) ? 1 : .83;
    return Math.min(127, Math.round(velocity * weight));
  }
}
