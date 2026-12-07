// SPDX-License-Identifier: AGPL-3.0-or-later
// Published descriptor: github.com/wassgha/macbookduo/blob/main/components/lidSensorHid.ts.
const hinge = {vendorId:0x05ac, productId:0x8104, usagePage:0x20, usage:0x8a};
const angleUsage = (hinge.usagePage << 16) | 0x047f;
const angleReportId = 1;

function isHinge(device) {
  if (device.vendorId !== hinge.vendorId || device.productId !== hinge.productId) return false;
  return device.collections.some(collection => {
    if (collection.usagePage !== hinge.usagePage || collection.usage !== hinge.usage) return false;
    const report = collection.inputReports.find(item => item.reportId === angleReportId);
    const field = report?.items[0];
    return field?.usages?.includes(angleUsage) && !field.isConstant && field.isAbsolute === true && !field.isArray &&
      field.reportSize === 9 && field.reportCount === 1 && field.logicalMaximum === 360;
  });
}

export function createWebHIDLid({hid = globalThis.navigator?.hid, onAngle, onState}) {
  const supported = typeof hid?.requestDevice === 'function';
  let state = supported ? 'closed' : 'unsupported';
  let current = null;
  // Requests open the chooser synchronously. Device opens and closes run in order,
  // including when the musician disconnects/reconnects during an outstanding open.
  let io = Promise.resolve();
  function enqueue(work) {
    const next = io.then(work);
    io = next.catch(() => {});
    return next;
  }
  function changeState(next) {
    if (state === next) return;
    state = next;
    onState?.(state);
  }
  function end(next) {
    const session = current;
    current = null;
    if (session) {
      hid.removeEventListener('disconnect', session.unplugged);
      session.device?.removeEventListener('inputreport', session.input);
    }
    const closed = enqueue(async () => {
      if (session?.ownsHandle && session.device.opened) {
        // Unplugging can make the underlying handle invalid before close completes.
        try { await session.device.close(); } catch {}
      }
    });
    changeState(next);
    return closed;
  }
  async function connect() {
    if (!supported || current) return;
    const session = {device:null, ownsHandle:false};
    current = session;
    session.input = event => {
      if (current !== session || event.device !== session.device || event.reportId !== angleReportId) return;
      const data = event.data;
      // The WebHID event separates reportId from the payload; the 9-bit angle
      // is the first little-endian field. Use the native pedal's accepted range.
      const degrees = data?.byteLength >= 2 ? data.getUint16(0, true) & 0x01ff : NaN;
      if (!(degrees >= 5 && degrees <= 175)) {
        changeState('stale');
        return;
      }
      changeState('live');
      if (current === session) onAngle?.(degrees);
    };
    session.unplugged = event => {
      if (current === session && session.device === event.device) void end('closed');
    };
    hid.addEventListener('disconnect', session.unplugged);
    changeState('requesting');
    try {
      if (current !== session) return;
      const devices = await hid.requestDevice({filters:[{...hinge}]});
      if (current !== session) return;
      // Some Apple interfaces share the same VID/PID. A vendor-specific sibling
      // and a granted HID device with no known angle field are both unsuitable.
      session.device = devices.find(isHinge);
      if (!session.device) { await end('unavailable'); return; }
      await enqueue(async () => {
        if (current !== session) return;
        if (!session.device.opened) {
          await session.device.open();
          session.ownsHandle = true;
        }
        if (current !== session) return;
        session.device.addEventListener('inputreport', session.input);
        changeState('waiting');
        // These are pushed readings. A quiet device can simply be stationary.
      });
    } catch (error) {
      if (current !== session) return;
      const denied = ['NotAllowedError','SecurityError'].includes(error?.name);
      await end(denied ? 'denied' : error?.name === 'NotFoundError' ? 'unavailable' : 'error');
    }
  }
  return {
    get state() { return state; },
    get supported() { return supported; },
    connect,
    disconnect: () => end(supported ? 'closed' : 'unsupported'),
  };
}
