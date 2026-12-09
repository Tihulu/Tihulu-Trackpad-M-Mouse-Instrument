// The player keeps the displayed camera at its original size. The model consumes
// a bounded copy with the same aspect ratio; normalized landmarks still match the preview.
import {createPairedHandDetector} from "./music.1de19df2a2f44e424c84b2eabfa65215efaeace7.mjs";

function newCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function waitForLoad(promise, signal, timeoutMs) {
  let onAbort, timer;
  const interrupted = new Promise((_, reject) => {
    onAbort = () => reject(new DOMException("Hand tracking cancelled", "AbortError"));
    if (signal?.aborted) { onAbort(); return; }
    signal?.addEventListener("abort", onAbort, {once:true});
    timer = setTimeout(() => reject(new Error("Hand tracking model timed out.")), timeoutMs);
  });
  return Promise.race([promise, interrupted]).finally(() => {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  });
}

async function mainThreadTracker(numHands, signal) {
  const {loadHands} = await import("./hand-tracker.1de19df2a2f44e424c84b2eabfa65215efaeace7.mjs");
  if (signal?.aborted) throw new DOMException("Hand tracking cancelled", "AbortError");
  const loading = loadHands({numHands});
  let detector;
  try {
    detector = await waitForLoad(loading, signal, 60000);
  } catch (error) {
    // The WASM API does not accept an AbortSignal. Dispose a late native result.
    loading.then(late => late.close()).catch(() => {});
    throw error;
  }
  try {
    const blank = newCanvas(320, 240);
    blank.getContext("2d").fillRect(0,0,320,240);
    detector.detect(blank,0);
    return detector;
  } catch (error) {
    detector.close();
    throw error;
  }
}

export async function loadPlayerTracker({numHands=2, signal} = {}) {
  if (numHands !== 1 && numHands !== 2) throw new RangeError("Choose one or two hands.");
  if (signal?.aborted) throw new DOMException("Hand tracking cancelled", "AbortError");
  const canvas = newCanvas(1,1);
  const context = canvas.getContext("2d", {alpha:false});
  if (!context) throw new Error("The browser could not prepare the camera picture.");

  let detector, longestSide = 480;
  if (typeof Worker === "function" && typeof createImageBitmap === "function" &&
      typeof OffscreenCanvas === "function") {
    let worker;
    try {
      worker = createPairedHandDetector(numHands);
      await waitForLoad(worker.ready, signal, 30000);
      // Some browsers expose the worker and bitmap APIs but cannot transfer this
      // canvas to the inference worker. Verify that path before processing any user frame.
      const probe = newCanvas(160,120);
      probe.getContext("2d").fillRect(0,0,160,120);
      await waitForLoad(worker.detect(probe,1), signal, 10000);
      detector = worker;
    } catch (error) {
      worker?.close();
      if (signal?.aborted) throw error;
    }
  }
  if (!detector) {
    longestSide = 320;
    detector = await mainThreadTracker(numHands, signal);
  }

  let closed=false, pending=false, slowFrames=0;
  function close() {
    if (closed) return;
    closed=true;
    signal?.removeEventListener("abort", close);
    detector.close();
    canvas.width=1;canvas.height=1;
  }
  if (signal?.aborted) {close();throw new DOMException("Hand tracking cancelled", "AbortError");}
  signal?.addEventListener("abort", close, {once:true});

  return {
    async detect(frame, timeMs) {
      if (closed || pending) throw new Error("Hand tracker stopped or busy.");
      const w=frame.videoWidth || frame.width, h=frame.videoHeight || frame.height;
      if (!(w>0 && h>0)) throw new Error("Camera frame has no dimensions.");
      pending=true;
      try {
        const started = performance.now();
        const factor = Math.min(1,longestSide / Math.max(w,h));
        const width = Math.max(1,Math.round(w*factor)), height = Math.max(1,Math.round(h*factor));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width=width;canvas.height=height;
        }
        context.drawImage(frame,0,0,width,height);
        const result = await detector.detect(canvas,timeMs);
        if (closed) throw new Error("Hand tracker stopped.");
        // Leave time for capture, landmark mapping and the receiver before the
        // player's 150 ms live-output deadline. Isolated slow frames do not resize.
        slowFrames = performance.now() - started > 90 ? slowFrames + 1 : 0;
        if (slowFrames >= 3 && longestSide > 256) {
          longestSide = longestSide > 320 ? 320 : 256;
          slowFrames=0;
        }
        return result;
      } finally { pending=false; }
    },
    close
  };
}
