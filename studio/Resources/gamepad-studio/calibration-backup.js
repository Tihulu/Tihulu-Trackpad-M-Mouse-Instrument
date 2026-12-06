// SPDX-License-Identifier: AGPL-3.0-or-later
import { sanitizeInputProfile } from './input-map.js';

const format = 'tihulu-controller-calibration';
const controlAxes = ['lx', 'ly', 'rx', 'ry', 'lt', 'rt'];
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function createCalibrationBackup(device) {
  if (!device?.profile) return null;
  const {id, mapping, buttonCount, axisCount, profile} = device;
  return {format, version:1, device:{id, mapping, buttonCount, axisCount}, profile};
}

export function readCalibrationBackup(data, device) {
  if (data?.format !== format || data.version !== 1 || !record(data.device) ||
      typeof data.device.id !== 'string' || !record(data.profile?.buttons) || !record(data.profile?.axes)) {
    throw new Error('file');
  }
  for (const key of ['mapping', 'buttonCount', 'axisCount']) {
    if (device[key] !== data.device[key]) throw new Error('layout');
  }
  const profile = sanitizeInputProfile(data.profile);
  const controls = [...Object.entries(data.profile.buttons), ...Object.entries(data.profile.axes)];
  if (!controls.length) throw new Error('file');
  for (const [key, raw] of Object.entries(data.profile.buttons)) {
    if (!/^(?:[0-9]|1[0-5])$/.test(key) || !profile.buttons[key] || !record(raw)) throw new Error('file');
  }
  for (const [key, raw] of Object.entries(data.profile.axes)) {
    if (!controlAxes.includes(key) || !profile.axes[key] || !record(raw)) throw new Error('file');
  }
  for (const [, raw] of controls) {
    const limit = raw.kind === 'button' ? device.buttonCount : device.axisCount;
    if (!['button','axis','hat'].includes(raw.kind) || !Number.isInteger(raw.index) || raw.index < 0 || raw.index >= limit) throw new Error('file');
  }
  return {profile, name:data.device.id, count:Object.keys(profile.buttons).length +
    ['lx','ly','rx','ry'].filter(axis => profile.axes[axis]).length};
}
