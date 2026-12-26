// MediaPipe runs on this device. Its module, WASM and model are served from the player.
import {FilesetResolver, HandLandmarker} from "./vendor/vision_bundle.mjs";

export async function loadHands({numHands = 2} = {}) {
  if (numHands !== 1 && numHands !== 2) throw new RangeError("Choose one or two hands.");
  const wasm = new URL("./vendor/wasm", import.meta.url);
  const model = new URL("./vendor/hand_landmarker.task", import.meta.url);
  const files = await FilesetResolver.forVisionTasks(wasm.href);
  const create = delegate => HandLandmarker.createFromOptions(files, {
    baseOptions: {modelAssetPath: model.href, delegate},
    runningMode: "VIDEO", numHands,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5
  });
  let detector, closed = false, switching = false, failure;
  let backend = "GPU";
  function dispose(instance) {
    try { instance?.close(); } catch { /* Lost contexts may already be invalid. */ }
  }
  try {
    detector = await create("GPU");
    // Exercise shader compilation before the caller's timestamp-zero warmup.
    const blank = typeof document === "undefined"
      ? new OffscreenCanvas(64, 64) : document.createElement("canvas");
    blank.width = blank.height = 64;
    blank.getContext("2d").fillRect(0, 0, 64, 64);
    detector.detectForVideo(blank, 0);
  } catch {
    dispose(detector);
    backend = "CPU";
    detector = await create("CPU");
  }
  async function recover() {
    switching = true;
    backend = "CPU";
    dispose(detector);
    detector = null;
    try {
      const cpu = await create("CPU");
      if (closed) dispose(cpu);
      else detector = cpu;
    } catch (error) {
      failure = error || new Error("CPU tracking unavailable");
    } finally { switching = false; }
  }
  return {
    get backend() { return backend; },
    detect(frame, timeMs) {
      if (closed) throw new Error("Hand tracker stopped.");
      if (failure) throw failure;
      if (!switching) {
        try {
          return detector.detectForVideo(frame, timeMs + 1);
        } catch (error) {
          if (backend === "CPU") throw error;
          void recover();
        }
      }
      // Keep the synchronous worker contract. Never replay a stale pinch.
      return {landmarks: [], worldLandmarks: [], handedness: [], handednesses: []};
    },
    close() {
      if (closed) return;
      closed = true;
      dispose(detector);
    }
  };
}
