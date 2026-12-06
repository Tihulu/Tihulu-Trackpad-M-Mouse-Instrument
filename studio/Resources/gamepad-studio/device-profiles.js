// SPDX-License-Identifier: AGPL-3.0-or-later
import { sanitizeInputProfile } from './input-map.js';
import { sanitizeCalibrationDraft } from './calibration.js';

const recordVersion = 2;
const emptyRecord = () => ({ profile: null, draft: null });
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function profileForDevice(raw, device, allowEmpty = false) {
  if (!isObject(raw) || (!isObject(raw.buttons) && !isObject(raw.axes))) return null;
  const profile = sanitizeInputProfile(raw);
  for (const bindings of [profile.buttons, profile.axes]) {
    for (const [control, binding] of Object.entries(bindings)) {
      const count = binding.kind === 'button' ? device.buttonCount : device.axisCount;
      if (binding.index >= count) delete bindings[control];
    }
  }
  if (Object.keys(profile.buttons).length || Object.keys(profile.axes).length) return profile;
  const explicitlyEmpty = isObject(raw.buttons) && isObject(raw.axes) &&
    !Object.keys(raw.buttons).length && !Object.keys(raw.axes).length;
  return allowEmpty && explicitlyEmpty ? profile : null;
}

function draftForDevice(raw, device) {
  if (!isObject(raw?.profile?.buttons) || !isObject(raw?.profile?.axes)) return null;
  const profile = profileForDevice(raw.profile, device, true);
  if (!profile) return null;
  const draft = sanitizeCalibrationDraft({ ...raw, profile });
  if (!draft) return null;
  // Even valid logical controls must reference a physical input present in this layout.
  // An empty draft can represent the beginning of learning a nonstandard controller.
  draft.history = draft.history.map(entry => ({
    step: entry.step,
    profile: profileForDevice(entry.profile, device, true),
  })).filter(entry => entry.profile !== null);
  return draft;
}

function readRecord(storage, device) {
  try {
    const raw = JSON.parse(storage?.getItem(device.key) || 'null');
    if (!isObject(raw)) return emptyRecord();
    if (raw.recordVersion === recordVersion) {
      return { profile: profileForDevice(raw.profile, device), draft: draftForDevice(raw.draft, device) };
    }
    // A v1 key held a bare {buttons, axes} profile. Reading it is enough to migrate
    // in memory; the next successful edit atomically replaces it with one record.
    if (raw.recordVersion === undefined) return { profile: profileForDevice(raw, device), draft: null };
  } catch { /* Invalid saved JSON or unavailable browser storage. */ }
  return emptyRecord();
}

// Applied physical mappings and wizard progress belong to the same controller.
// Storing both in one item prevents an interrupted Apply from reviving an old draft.
export class DeviceProfiles {
  constructor(storage) {
    this.storage = storage;
    this.memory = new Map();
    this.devices = new Map();
  }

  connect(slot, gamepad) {
    const { id, index, mapping } = gamepad;
    const buttonCount = gamepad.buttons.length, axisCount = gamepad.axes.length;
    const layout = JSON.stringify([id, mapping, buttonCount, axisCount]);
    const taken = new Set();
    for (const [otherSlot, attached] of this.devices) {
      if (otherSlot !== slot && attached.layout === layout) taken.add(attached.ordinal);
    }
    let ordinal = 1;
    while (taken.has(ordinal)) ordinal++;
    const key = 'tihulu-input-v1:' + layout + ':' + ordinal;
    const device = { id, index, mapping, buttonCount, axisCount, layout, ordinal, key };
    if (!this.memory.has(key)) this.memory.set(key, readRecord(this.storage, device));
    Object.assign(device, structuredClone(this.memory.get(key)));
    this.devices.set(slot, device);
    return device;
  }

  disconnect(slot, expectedDevice) {
    if (expectedDevice && this.devices.get(slot) !== expectedDevice) return;
    this.devices.delete(slot);
  }

  _write(device, record) {
    this.memory.set(device.key, record);
    Object.assign(device, structuredClone(record));
    try {
      if (!this.storage) return false;
      if (record.profile || record.draft) {
        this.storage.setItem(device.key, JSON.stringify({ recordVersion, ...record }));
      } else {
        this.storage.removeItem(device.key);
      }
      return true;
    } catch {
      // The tab can continue and retry; a failed localStorage write leaves its old item intact.
      return false;
    }
  }

  save(slot, device, profile) {
    if (!device || this.devices.get(slot) !== device) return false;
    const applied = profileForDevice(profile, device);
    if (profile !== null && !applied) return false;
    return this._write(device, { profile: applied, draft: null });
  }

  saveDraft(slot, device, rawDraft) {
    if (!device || this.devices.get(slot) !== device) return false;
    const draft = draftForDevice(rawDraft, device);
    if (rawDraft !== null && !draft) return false;
    const { profile } = this.memory.get(device.key);
    return this._write(device, { profile, draft });
  }
}
