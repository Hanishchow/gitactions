/**
 * From a video (uploaded clip or live camera) to FrameSample[] for extractSigns().
 *
 * Everything runs in the browser; nothing is uploaded. MediaPipe Tasks Vision
 * is loaded only when someone picks "upload a clip" or "live camera", from the
 * local files described in public/models/README.md. The demo case never loads
 * it. The small conversion helpers are plain functions so they are tested
 * without a camera.
 */
import type { FrameSample } from './signs/index.ts';

// ---- pure helpers (tested) ---------------------------------------------------------------

export interface Category {
  categoryName: string;
  score: number;
}

/** FaceLandmarker blendshape scores for the two eyes, 0..1 (1 = closed). */
export function eyeScores(categories: Category[]): { eyeBlinkL?: number; eyeBlinkR?: number } {
  const out: { eyeBlinkL?: number; eyeBlinkR?: number } = {};
  for (const c of categories) {
    if (c.categoryName === 'eyeBlinkLeft') out.eyeBlinkL = c.score;
    else if (c.categoryName === 'eyeBlinkRight') out.eyeBlinkR = c.score;
  }
  return out;
}

/**
 * Head yaw in degrees from the 4x4 facial transformation matrix (column-major,
 * as MediaPipe returns it). Only the sign changes of yaw are used downstream,
 * so the direction convention does not matter, but the magnitude does.
 */
export function yawDegrees(m: ArrayLike<number>): number | undefined {
  if (m.length < 16) return undefined;
  // column-major: element (row r, column c) = m[c * 4 + r]; rotation about the vertical axis puts sin(yaw) in (0,2) and cos(yaw) in (2,2)
  const r02 = m[2 * 4 + 0];
  const r22 = m[2 * 4 + 2];
  if (r02 === undefined || r22 === undefined || !Number.isFinite(r02) || !Number.isFinite(r22)) return undefined;
  return (Math.atan2(r02, r22) * 180) / Math.PI;
}

export interface Landmark {
  x: number;
  y: number;
  visibility?: number;
}

/** PoseLandmarker indices: 15 left wrist, 16 right wrist, 27 left ankle, 28 right ankle. */
export const POSE_INDEX = { wristL: 15, wristR: 16, ankleL: 27, ankleR: 28 } as const;

/** The four limb positions and the mean visibility of those four landmarks as the pose confidence. */
export function limbsFromPose(landmarks: Landmark[]): Pick<FrameSample, 'wristL' | 'wristR' | 'ankleL' | 'ankleR' | 'poseConfidence'> {
  const out: Pick<FrameSample, 'wristL' | 'wristR' | 'ankleL' | 'ankleR' | 'poseConfidence'> = {};
  let sum = 0;
  let n = 0;
  for (const [name, index] of Object.entries(POSE_INDEX) as [keyof typeof POSE_INDEX, number][]) {
    const lm = landmarks[index];
    if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.y)) continue;
    out[name] = [lm.x, lm.y];
    sum += lm.visibility ?? 1;
    n += 1;
  }
  if (n > 0) out.poseConfidence = sum / n;
  return out;
}

export type Detection = Omit<FrameSample, 't'>;

/** One frame in, the numbers the extractor uses out. */
export interface FrameDetector {
  detect(video: HTMLVideoElement, timestampMs: number): Detection;
  close(): void;
}

export const MODEL_PATHS = {
  wasm: './mediapipe/wasm',
  face: './models/face_landmarker.task',
  pose: './models/pose_landmarker_lite.task',
};

// ---- MediaPipe (not exercised by the tests: needs a browser, a video and the .task files) -------

export async function createMediaPipeDetector(paths = MODEL_PATHS): Promise<FrameDetector> {
  const { FilesetResolver, FaceLandmarker, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const vision = await FilesetResolver.forVisionTasks(paths.wasm);
  const face = await FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: paths.face },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
  });
  const pose = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: paths.pose },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  return {
    detect(video, timestampMs) {
      const out: Detection = {};
      const f = face.detectForVideo(video, timestampMs);
      if (f.faceLandmarks.length > 0) {
        out.faceConfidence = 1; // the model returns a face or nothing; "nothing" leaves the fields out
        const shapes = f.faceBlendshapes[0];
        if (shapes) Object.assign(out, eyeScores(shapes.categories));
        const matrix = f.facialTransformationMatrixes?.[0];
        if (matrix) {
          const yaw = yawDegrees(matrix.data);
          if (yaw !== undefined) out.yaw = yaw;
        }
      }
      const p = pose.detectForVideo(video, timestampMs);
      const body = p.landmarks[0];
      if (body) Object.assign(out, limbsFromPose(body));
      return out;
    },
    close() {
      face.close();
      pose.close();
    },
  };
}

// ---- sampling loops ---------------------------------------------------------------------------

function seekTo(video: HTMLVideoElement, seconds: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      video.removeEventListener('seeked', done);
      resolve();
    };
    video.addEventListener('seeked', done);
    video.currentTime = seconds;
  });
}

/** Step through an uploaded clip at `fps` frames per second and collect one sample per step. */
export async function sampleClip(
  video: HTMLVideoElement,
  detector: FrameDetector,
  opts: { fps?: number; onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<FrameSample[]> {
  const fps = opts.fps ?? 15;
  const duration = video.duration;
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('The clip has no readable duration.');
  const total = Math.floor(duration * fps);
  const samples: FrameSample[] = [];
  for (let i = 0; i <= total; i++) {
    if (opts.signal?.aborted) break;
    const t = i / fps;
    await seekTo(video, Math.min(t, duration));
    samples.push({ t, ...detector.detect(video, Math.round(t * 1000)) });
    if (i % 10 === 0) opts.onProgress?.(i, total);
  }
  opts.onProgress?.(total, total);
  return samples;
}

/** Live camera: collect samples while `running()` is true. Returns when it turns false. */
export async function sampleLive(
  video: HTMLVideoElement,
  detector: FrameDetector,
  running: () => boolean,
  onSample?: (s: FrameSample) => void,
): Promise<FrameSample[]> {
  const samples: FrameSample[] = [];
  const start = performance.now();
  let lastMs = -1;
  await new Promise<void>((resolve) => {
    const step = () => {
      if (!running()) return resolve();
      const ms = Math.round(performance.now() - start);
      if (ms > lastMs) {
        // MediaPipe needs strictly increasing timestamps
        lastMs = ms;
        const s: FrameSample = { t: ms / 1000, ...detector.detect(video, ms) };
        samples.push(s);
        onSample?.(s);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  return samples;
}
