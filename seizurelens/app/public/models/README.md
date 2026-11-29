# MediaPipe model files (not in git)

The video steps (upload a clip, live camera) need two model files from Google's MediaPipe project (Apache-2.0 licence). They are binary, so they are **not** stored in the repository. The built-in demo case does not need them.

Put them in this folder, with exactly these names:

| File | Used for | Where to download it (paste into a browser with the usual web prefix) |
|---|---|---|
| `face_landmarker.task` | eye blink scores and head yaw | storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task |
| `pose_landmarker_lite.task` | wrist and ankle positions | storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task |

Download them once, on a machine with internet, then copy them here. The app loads them from its own folder and never from a CDN.

Also run `npm run mediapipe:copy` once after `npm install`: it copies MediaPipe's WebAssembly files from `node_modules` into `public/mediapipe/wasm`, where the app looks for them.

These two download links were written from MediaPipe's published layout and were **not tested** from this build environment (no network access to Google storage was used). If a link is dead, the model pages in the MediaPipe documentation list the current ones.

Check: open the app, choose "Upload a clip", pick a short video. If the files are missing, the status line says so instead of failing silently.
