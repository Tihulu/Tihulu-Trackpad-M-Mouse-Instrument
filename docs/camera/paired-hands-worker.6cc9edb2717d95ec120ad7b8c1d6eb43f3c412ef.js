// Only this device's worker receives the frames. The paired transport receives mapped controls.
let detector;
self.onmessage = async ({data}) => {
  try {
    if (data.kind === "load") {
      const {loadHands} = await import("./hand-tracker.6cc9edb2717d95ec120ad7b8c1d6eb43f3c412ef.mjs");
      detector = await loadHands({numHands:data.hands});
      // Initialize the cold inference graph before the paired camera starts its frame deadlines.
      const blank = new OffscreenCanvas(640,480);
      const context = blank.getContext("2d");
      context.fillRect(0,0,blank.width,blank.height);
      detector.detect(blank,0);
      self.postMessage({kind:"ready"});
    } else if (data.kind === "frame" && detector) {
      const result = detector.detect(data.bitmap, data.timestamp);
      self.postMessage({kind:"pose", result:{landmarks:result.landmarks, handedness:result.handedness}});
    }
  } catch {
    self.postMessage({kind:"error"});
  } finally {
    data.bitmap?.close();
  }
};
