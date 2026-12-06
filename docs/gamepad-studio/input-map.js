// SPDX-License-Identifier: AGPL-3.0-or-later
/** Translate one browser report into Xbox controls before any musical mapping. */
const sticks = ['lx', 'ly', 'rx', 'ry'];
const triggers = ['lt', 'rt'];
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function standardInputProfile() {
  const buttons = Object.fromEntries(Array.from({length: 16}, (_, index) => [index, {kind: 'button', index}]));
  const axes = Object.fromEntries(sticks.map((id, index) => [id, {kind: 'axis', index, rest: 0, end: 1, negativeEnd: -1}]));
  axes.lt = {...buttons[6]};
  axes.rt = {...buttons[7]};
  return {buttons, axes};
}

function sanitizeBinding(raw, bipolar) {
  if (!raw || !Number.isInteger(raw.index) || raw.index < 0 || raw.index > 255) return null;
  if (!['axis', 'button', 'hat'].includes(raw.kind)) return null;
  const {kind, index} = raw;
  const min = kind === 'button' ? 0 : -1;
  if (kind === 'hat') {
    if (bipolar || !inRange(raw.end, -1, 1)) return null;
    if (Number.isFinite(raw.rest) && Math.abs(raw.end - raw.rest) < 0.06) return null;
    // USB hats can expose discrete directions on one axis and a neutral value outside [-1, 1].
    const directions = Array.isArray(raw.values) ? raw.values.filter(value => inRange(value, -1, 1)).slice(0, 8) : [];
    const binding = {kind, index, end: raw.end, values: [...new Set([raw.end, ...directions])]};
    if (Number.isFinite(raw.rest)) binding.rest = raw.rest;
    return binding;
  }
  const rest = raw.rest === undefined ? 0 : raw.rest;
  const end = raw.end === undefined ? 1 : raw.end;
  if (!inRange(rest, min, 1) || !inRange(end, min, 1) || Math.abs(end - rest) < 0.075) return null;
  const binding = {kind, index, rest, end};
  if (bipolar) {
    // A raw button cannot describe the two directions of a stick axis.
    if (kind !== 'axis') return null;
    const negativeEnd = raw.negativeEnd === undefined ? (end > rest ? -1 : 1) : raw.negativeEnd;
    if (!inRange(negativeEnd, min, 1) || Math.abs(negativeEnd - rest) < 0.075 || (negativeEnd - rest) * (end - rest) >= 0) return null;
    binding.negativeEnd = negativeEnd;
  }
  return binding;
}

export function sanitizeInputProfile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const buttons = {}, axes = {};
  for (let index = 0; index < 16; index++) {
    const binding = sanitizeBinding(raw.buttons?.[index], false);
    if (binding) buttons[index] = binding;
  }
  for (const id of [...sticks, ...triggers]) {
    const binding = sanitizeBinding(raw.axes?.[id], sticks.includes(id));
    if (binding) axes[id] = binding;
  }
  // Trigger button and continuous travel describe the same physical control.
  for (const [offset, id] of triggers.entries()) {
    const binding = buttons[6 + offset] || axes[id];
    if (binding) { buttons[6 + offset] = {...binding}; axes[id] = {...binding}; }
  }
  return {buttons, axes};
}

export function readRawFrame(pad, index) {
  const buttons = Array.from(pad.buttons || [], button => {
    if (typeof button === 'number') return Number.isFinite(button) ? clamp(button, 0, 1) : 0;
    return Number.isFinite(button?.value) ? clamp(button.value, 0, 1) : Number(Boolean(button?.pressed));
  });
  // Preserve the HID hat's out-of-range neutral value for calibration and diagnostics.
  const axes = Array.from(pad.axes || [], value => Number.isFinite(value) ? value : 0);
  return {buttons, axes, index, id: String(pad.id || ''), mapping: String(pad.mapping || '')};
}

const standard = sanitizeInputProfile(standardInputProfile());
function valueFor(frame, binding, bipolar = false) {
  if (!binding) return 0;
  const source = binding.kind === 'button' ? frame.buttons : frame.axes;
  const raw = source[binding.index];
  if (!Number.isFinite(raw)) return 0;
  if (binding.kind === 'hat') {
    if (Number.isFinite(binding.rest) && Math.abs(raw - binding.rest) < 0.06) return 0;
    const directions = binding.values ?? [binding.end];
    return Number(directions.some(direction => Math.abs(raw - direction) < 0.06));
  }
  const rest = binding.rest ?? 0;
  const end = binding.end ?? 1;
  const travel = raw - rest;
  if (end === rest) return 0;
  const positive = travel / (end - rest);
  if (positive >= 0 || !bipolar) return clamp(positive, 0, 1);
  const negativeEnd = binding.negativeEnd ?? (end > rest ? -1 : 1);
  return negativeEnd === rest ? 0 : -clamp(travel / (negativeEnd - rest), 0, 1);
}

export function translateRawFrame(frame, profile, deadzone = 0) {
  const layout = profile || (frame.mapping === 'standard' ? standard : null);
  const buttons = Array.from({length: 16}, (_, index) => {
    const binding = layout?.buttons?.[index] ?? (index === 6 || index === 7 ? layout?.axes?.[triggers[index - 6]] : null);
    return valueFor(frame, binding);
  });
  const axes = {lt: buttons[6], rt: buttons[7]};
  for (const id of sticks) {
    const value = valueFor(frame, layout?.axes?.[id], true);
    const magnitude = Math.abs(value);
    axes[id] = magnitude <= deadzone ? 0 : Math.sign(value) * (magnitude - deadzone) / (1 - deadzone);
  }
  return {buttons, axes};
}
