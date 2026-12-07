// SPDX-License-Identifier: AGPL-3.0-or-later
// Expose the companion's endpoints through the same port interface used by Web MIDI.
export class CoreMidiAccess {
  constructor(send) {
    this.send = send;
    this.inputs = new Map();
    this.outputs = new Map();
    this.onstatechange = null;
    this.inputID = '';
  }

  refresh(ports, descriptions, type) {
    const present = new Set();
    for (const description of descriptions) {
      const id = description?.id;
      if (typeof id !== 'string' || !id || present.has(id)) continue;
      present.add(id);
      let port = ports.get(id);
      if (!port) {
        port = {id, type, state:'connected', connection:'open', manufacturer:'CoreMIDI'};
        if (type === 'output') port.send = bytes => this.send({type:'midi', port:id, bytes:Array.from(bytes)});
        else {
          let handler = null;
          Object.defineProperty(port, 'onmidimessage', {
            get: () => handler,
            set: next => {
              handler = next;
              if (next) this.inputID = id;
              else if (this.inputID === id) this.inputID = '';
              else return;
              this.send({type:'midiInput', port:this.inputID});
            },
          });
        }
        ports.set(id, port);
      }
      port.name = typeof description.name === 'string' && description.name ? description.name : id;
    }
    for (const [id, port] of ports) {
      if (present.has(id)) continue;
      port.state = 'disconnected';
      ports.delete(id);
    }
  }

  receive(message) {
    if (message?.type === 'ports' && Array.isArray(message.inputs) && Array.isArray(message.outputs)) {
      this.refresh(this.inputs, message.inputs, 'input');
      this.refresh(this.outputs, message.outputs, 'output');
      this.onstatechange?.();
      return true;
    }
    if (message?.type !== 'midiIn' || !this.inputID || (message.port && message.port !== this.inputID)) return false;
    const input = this.inputs.get(this.inputID), bytes = message.bytes;
    if (!input?.onmidimessage || !Array.isArray(bytes) || bytes.length < 2 || bytes.length > 3) return false;
    const status = bytes[0];
    if (!Number.isInteger(status) || status < 0x80 || status > 0xef ||
        bytes.length !== ([0xc0,0xd0].includes(status & 0xf0) ? 2 : 3) ||
        !bytes.slice(1).every(n => Number.isInteger(n) && n >= 0 && n < 128)) return false;
    input.onmidimessage({data:bytes});
    return true;
  }
}
