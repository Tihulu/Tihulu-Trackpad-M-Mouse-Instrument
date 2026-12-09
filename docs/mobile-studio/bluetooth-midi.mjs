// SPDX-License-Identifier: AGPL-3.0-or-later
export const SERVICE='03b80e5a-ede8-4b33-a751-6ce34ec4c700';
const IO='7772e5db-3868-4112-a1a9-f2669d106bf3';
export const BLE_ID='bluetooth-midi';

export function encodeMidi(bytes, time=performance.now()) {
  const ms=Math.floor(time)&8191;
  return Uint8Array.of(0x80 | (ms>>7), 0x80 | (ms&127), ...bytes);
}
// Channel voice messages, with explicit timestamps and optional running status.
// System-exclusive transfers and system messages are outside the Pocket receiver protocol.
export function decodeMidi(view) {
  const bytes=new Uint8Array(view.buffer,view.byteOffset,view.byteLength);
  const out=[];
  if(bytes.length<3 || (bytes[0]&192)!==128)return out;
  let i=1, status=0;
  while(i<bytes.length) {
    if(bytes[i]&128) {
      i++; // timestamp low
      if(i>=bytes.length)break;
      if(bytes[i]&128)status=bytes[i++];
    }
    if(status<128 || status>=240)break;
    const size=(status&224)===192 ? 1 : 2;
    if(i+size>bytes.length)break;
    const data=bytes.slice(i,i+size);
    if(data.some(byte=>byte>=128))break;
    out.push([status,...data]); i+=size;
  }
  return out;
}

export class BluetoothMidi {
  constructor({bluetooth,onOpen,onClose,onData}) {
    Object.assign(this,{bluetooth,onOpen,onClose,onData});
    this.device=null; this.io=null; this.generation=0; this.queue=[]; this.writing=false;
    this.disconnected=()=>this.close();
    this.notify=event=>{for(const bytes of decodeMidi(event.target.value))this.onData(bytes);};
  }
  async connect() {
    this.close();
    const generation=this.generation;
    const device=await this.bluetooth.requestDevice({filters:[{services:[SERVICE]}]});
    if(generation!==this.generation)return;
    this.device=device; device.addEventListener('gattserverdisconnected',this.disconnected);
    try {
      const server=await device.gatt.connect();
      if(generation!==this.generation){device.gatt.disconnect();return;}
      const service=await server.getPrimaryService(SERVICE);
      const io=await service.getCharacteristic(IO);
      if(generation!==this.generation)return;
      this.io=io;
      if(io.properties.notify || io.properties.indicate) {
        io.addEventListener('characteristicvaluechanged',this.notify);
        await io.startNotifications();
      }
      if(generation===this.generation)this.onOpen(device.name || 'BLE MIDI',Boolean(io.properties.writeWithoutResponse || io.properties.write));
    } catch(error) {if(generation===this.generation)this.close();throw error;}
  }
  send(bytes) {
    if(!this.io)throw Error('Disconnected');
    if(this.queue.length>=256){this.close();throw Error('Bluetooth MIDI queue full');}
    this.queue.push(encodeMidi(bytes));
    if(!this.writing)this.currentWrite=this.drain();
  }
  async drain() {
    if(this.writing)return;
    const generation=this.generation, io=this.io;
    this.writing=true;
    try {
      while(this.queue.length && generation===this.generation) {
        const packet=this.queue.shift();
        if(io.properties.writeWithoutResponse)await io.writeValueWithoutResponse(packet);
        else await io.writeValueWithResponse(packet);
      }
    } catch { if(generation===this.generation)this.close(); }
    finally {if(generation===this.generation)this.writing=false;}
  }
  async finishAndClose() {
    const generation=this.generation;
    let timer;
    try {
      await Promise.race([this.currentWrite, new Promise(resolve=>{timer=setTimeout(resolve,1500);})]);
    } finally {
      clearTimeout(timer);
      if(generation===this.generation)this.close();
    }
  }
  close() {
    this.generation++;
    const device=this.device;
    this.io?.removeEventListener('characteristicvaluechanged',this.notify);
    device?.removeEventListener('gattserverdisconnected',this.disconnected);
    this.device=null;this.io=null;this.writing=false;this.queue=[];this.currentWrite=undefined;
    if(device?.gatt.connected)device.gatt.disconnect();
    if(device)this.onClose();
  }
}
