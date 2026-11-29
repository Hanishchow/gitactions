/**
 * Video-sign extractor: input and output types (task T6).
 *
 * Everything here is plain data so the extractor can be tested without a
 * camera: the browser code that runs MediaPipe turns each video frame into one
 * FrameSample, and `extractSigns` turns the whole event into one SignReport.
 */

/** true / false / unknown. `null` means unknown and must contribute nothing. */
export type Tri = true | false | null;

/** One video frame, already reduced to the numbers we use. Missing = not measured. */
export interface FrameSample {
  /** Seconds from the start of the event. */
  t: number;
  /** FaceLandmarker blendshape scores, 0..1 (1 = eye fully closed). */
  eyeBlinkL?: number;
  eyeBlinkR?: number;
  /** Head yaw in degrees (from the face transformation matrix). */
  yaw?: number;
  /** PoseLandmarker image coordinates, normalised 0..1. */
  wristL?: [number, number];
  wristR?: [number, number];
  ankleL?: [number, number];
  ankleR?: [number, number];
  /** Tracker confidence, 0..1. Below the configured minimum the group is ignored. */
  faceConfidence?: number;
  poseConfidence?: number;
}

/** Sign ids match `engine/ledger.js`. */
export interface SignObservations {
  eyes_closed: Tri;
  side_to_side_head_movement: Tri;
  asynchronous_movements: Tri;
  long_duration: Tri;
  fluctuating_course: Tri;
}

export interface SignReport {
  observations: SignObservations;
  /** Seconds of limb movement (first to last frame above the motion threshold). */
  durationSeconds: number;
  /** 0..1 strength of rhythmic limb movement between 1 and 8 Hz. Report only. */
  rhythmScore: number | null;
  /** One line per sign that is null (or needs a warning), saying why. */
  notes: string[];
}
