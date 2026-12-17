// MediaPipe runs on this device. Its module, WASM and model are served from the player.
import {FilesetResolver, HandLandmarker} from "./vendor/vision_bundle.mjs";

export async function loadHands({numHands = 2} = {}) {
  if (numHands !== 1 && numHands !== 2) throw new RangeError("Choose one or two hands.");
  const wasm = new URL("./vendor/wasm", import.meta.url);
  const model = new URL("./vendor/hand_landmarker.task", import.meta.url);
  const files = await FilesetResolver.forVisionTasks(wasm.href);
  const detector = await HandLandmarker.createFromOptions(files, {
    baseOptions: {modelAssetPath: model.href, delegate: "CPU"},
    runningMode: "VIDEO",
    numHands,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5
  });

  return {
    // Results contain 21 normalized XYZ landmarks per hand and a handedness score.
    // Supply the unmirrored video/canvas and a monotonically increasing timestamp in ms.
    detect(frame, timeMs) {
      return detector.detectForVideo(frame, timeMs);
    },
    close() {
      detector.close();
    }
  };
}
