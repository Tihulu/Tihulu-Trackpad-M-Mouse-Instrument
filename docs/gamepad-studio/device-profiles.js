// SPDX-License-Identifier: AGPL-3.0-or-later
import { sanitizeInputProfile } from './core.js';

// Music sessions describe instruments. Physical input profiles describe the hardware
// reporting to this browser and survive changing a player's instrument or MIDI route.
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
    const taken = new Set([...this.devices.values()].filter(device => device.layout === layout).map(device => device.ordinal));
    let ordinal = 1;
    while (taken.has(ordinal)) ordinal++;
    const key = 'tihulu-input-v1:' + layout + ':' + ordinal;
    if (!this.memory.has(key)) {
      try {
        const value = JSON.parse(this.storage?.getItem(key) || 'null');
        this.memory.set(key, value ? sanitizeInputProfile(value) : null);
      } catch { this.memory.set(key, null); }
    }
    const device = { id, index, mapping, buttonCount, axisCount, layout, ordinal, key, profile: this.memory.get(key) };
    this.devices.set(slot, device);
    return device;
  }

  disconnect(slot) {
    this.devices.delete(slot);
  }

  save(slot, device, profile) {
    if (this.devices.get(slot) !== device) return false;
    device.profile = profile ? sanitizeInputProfile(profile) : null;
    this.memory.set(device.key, device.profile);
    try {
      if (!this.storage) return false;
      if (device.profile) this.storage.setItem(device.key, JSON.stringify(device.profile));
      else this.storage.removeItem(device.key);
      return true;
    } catch { return false; }
  }
}
