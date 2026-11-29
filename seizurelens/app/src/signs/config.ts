/**
 * Every threshold of the video-sign extractor lives here, so the team can tune
 * them on the acted clips (task T8) without touching the logic.
 *
 * IMPORTANT: apart from the three values the brief fixed (eyeClosedThreshold
 * 0.5, eye agreement 0.7, minYawReversals 6 per 10 s), these defaults are
 * engineering placeholders that make the synthetic tests behave. None of them
 * is a clinical number. Do not quote them as evidence; tune them on the clips
 * and say plainly that they were tuned on acted clips.
 */
export interface SignConfig {
  // ---- input quality ----
  /** Frames with faceConfidence below this are treated as "no face". */
  faceConfidenceMin: number;
  /** Frames with poseConfidence below this are treated as "no body". */
  poseConfidenceMin: number;
  /** Uniform grid the series are resampled onto (frames per second). */
  resampleHz: number;
  /** Do not interpolate across a hole in the data longer than this (seconds). */
  maxGapSeconds: number;
  /** Moving-average window for speeds and yaw (seconds). */
  smoothSeconds: number;

  // ---- eyes_closed ----
  /** Blink score above this = eye closed (brief: 0.5). */
  eyeClosedThreshold: number;
  /** Share of face frames that must agree to answer true or false (brief: 0.7). */
  eyeAgreementFraction: number;
  /** Share of ALL frames that must contain a face, else the answer is unknown. */
  minFaceCoverage: number;
  /** Fewest face frames that can support an answer. */
  minFaceFrames: number;

  // ---- side_to_side_head_movement ----
  /** Yaw direction changes per 10 s at or above which the sign is true (brief: 6). */
  minYawReversals: number;
  /** Direction changes per 10 s at or below which the sign is false. In between: unknown. */
  stillYawReversals: number;
  /** A direction change only counts after the head has swung this far back (degrees). */
  yawMinSwingDegrees: number;
  /** Seconds of usable yaw needed before answering at all. */
  minYawSeconds: number;

  // ---- limbs (asynchrony, motion, rhythm) ----
  /** Limb speed (frame widths per second) below which a limb counts as still. */
  minLimbSpeed: number;
  /** Seconds of usable left-right data needed to judge synchrony or motion. */
  minLimbSeconds: number;
  /** Left-right speed correlation below this = asynchronous (true). */
  asyncCorrelationBelow: number;
  /** Left-right speed correlation at or above this = synchronous (false). In between: unknown. */
  syncCorrelationAtLeast: number;

  // ---- duration ----
  /** Mean limb speed above this counts as movement. */
  motionSpeedThreshold: number;
  /** Median window for the movement signal (seconds); ignores one-frame glitches. */
  motionSmoothSeconds: number;
  /**
   * Seconds above which an event counts as "long". Deliberately null: the
   * team has no cited clinical cutoff, so long_duration stays unknown until a
   * sourced number is put here.
   */
  longDurationSeconds: number | null;

  // ---- fluctuating_course ----
  /** Shortest movement span that can be judged for fluctuation (seconds). */
  minFluctuationSeconds: number;
  /** Smoothing that turns jerks into bursts (seconds). */
  burstSmoothSeconds: number;
  /** A burst is "on" at this share of the peak movement or more. */
  burstHighRatio: number;
  /** ... and "off" at this share of the peak or less. */
  burstLowRatio: number;
  /** On-off-on returns needed to call the course fluctuating. */
  minBurstCycles: number;

  // ---- rhythm (report only) ----
  rhythmMinHz: number;
  rhythmMaxHz: number;
  /** Window removed as slow drift before looking for rhythm (seconds). */
  rhythmDetrendSeconds: number;
  /** Smallest swing (frame widths, standard deviation) that can carry a rhythm. */
  minRhythmAmplitude: number;
  minRhythmSeconds: number;
}

export const DEFAULT_CONFIG: Readonly<SignConfig> = Object.freeze({
  faceConfidenceMin: 0.5,
  poseConfidenceMin: 0.5,
  resampleHz: 30,
  maxGapSeconds: 0.2,
  smoothSeconds: 0.1,

  eyeClosedThreshold: 0.5,
  eyeAgreementFraction: 0.7,
  minFaceCoverage: 0.5,
  minFaceFrames: 15,

  minYawReversals: 6,
  stillYawReversals: 2,
  yawMinSwingDegrees: 5,
  minYawSeconds: 5,

  minLimbSpeed: 0.1,
  minLimbSeconds: 3,
  asyncCorrelationBelow: 0.3,
  syncCorrelationAtLeast: 0.6,

  motionSpeedThreshold: 0.15,
  motionSmoothSeconds: 0.3,
  longDurationSeconds: null,

  minFluctuationSeconds: 10,
  burstSmoothSeconds: 1,
  burstHighRatio: 0.5,
  burstLowRatio: 0.2,
  minBurstCycles: 2,

  rhythmMinHz: 1,
  rhythmMaxHz: 8,
  rhythmDetrendSeconds: 2,
  minRhythmAmplitude: 0.01,
  minRhythmSeconds: 3,
});
