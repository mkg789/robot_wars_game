/**
 * Pure telemetry interpolation and playback helpers for 3D multirotor flight replay.
 * Strictly read-only — never mutates source RobotPart transforms or simulation samples.
 */

import type {
  MultirotorMotorId,
  MultirotorSpinDirection,
  MultirotorTelemetrySample,
} from "../types/simulationMultirotor.types";

const DEG_TO_RAD = Math.PI / 180;

export interface MultirotorReplayPose {
  readonly tS: number;
  readonly positionM: readonly [number, number, number];
  readonly rollDeg: number;
  readonly pitchDeg: number;
  readonly yawDeg: number;
  readonly rollRad: number;
  readonly pitchRad: number;
  readonly yawRad: number;
  readonly motorThrottlePct: readonly [number, number, number, number];
  readonly packVoltageV: number;
  readonly totalCurrentA: number;
  readonly saturated: boolean;
  readonly grounded: boolean;
}

/**
 * Shortest signed angular delta in degrees wrapped into (-180, 180].
 */
export function wrapAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  let delta = ((toDeg - fromDeg) % 360 + 540) % 360 - 180;
  if (delta <= -180) delta += 360;
  return delta;
}

/**
 * Interpolates a single pilot-perspective pose at `timeS` from sorted 20 Hz telemetry samples.
 * Returns exact values at sample timestamps and shortest-path wrapped yaw mid-frame.
 */
export function interpolateMultirotorSample(
  samples: readonly MultirotorTelemetrySample[],
  timeS: number
): MultirotorReplayPose | null {
  if (samples.length === 0) return null;

  const first = samples[0];
  const last = samples[samples.length - 1];

  const toPose = (s: MultirotorTelemetrySample): MultirotorReplayPose => ({
    tS: s.tS,
    positionM: [s.xM, s.yM, s.zM],
    rollDeg: s.rollDeg,
    pitchDeg: s.pitchDeg,
    yawDeg: s.yawDeg,
    rollRad: s.rollDeg * DEG_TO_RAD,
    pitchRad: s.pitchDeg * DEG_TO_RAD,
    yawRad: s.yawDeg * DEG_TO_RAD,
    motorThrottlePct: [
      s.motorThrottlePct[0],
      s.motorThrottlePct[1],
      s.motorThrottlePct[2],
      s.motorThrottlePct[3],
    ],
    packVoltageV: s.packVoltageV,
    totalCurrentA: s.totalCurrentA,
    saturated: s.saturated,
    grounded: s.grounded,
  });

  if (samples.length === 1 || timeS <= first.tS) {
    return toPose(first);
  }
  if (timeS >= last.tS) {
    return toPose(last);
  }

  // Binary search for bracket [samples[lo], samples[lo + 1]]
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].tS <= timeS) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a = samples[lo];
  const b = samples[hi];
  if (Math.abs(timeS - a.tS) <= 1e-9) return toPose(a);
  if (Math.abs(timeS - b.tS) <= 1e-9) return toPose(b);

  const span = Math.max(1e-9, b.tS - a.tS);
  const alpha = Math.max(0, Math.min(1, (timeS - a.tS) / span));
  const lerp = (u: number, v: number) => u + (v - u) * alpha;

  const rollDeg = a.rollDeg + wrapAngleDeltaDeg(a.rollDeg, b.rollDeg) * alpha;
  const pitchDeg = a.pitchDeg + wrapAngleDeltaDeg(a.pitchDeg, b.pitchDeg) * alpha;
  const yawDeg = a.yawDeg + wrapAngleDeltaDeg(a.yawDeg, b.yawDeg) * alpha;

  return {
    tS: timeS,
    positionM: [lerp(a.xM, b.xM), lerp(a.yM, b.yM), lerp(a.zM, b.zM)],
    rollDeg,
    pitchDeg,
    yawDeg,
    rollRad: rollDeg * DEG_TO_RAD,
    pitchRad: pitchDeg * DEG_TO_RAD,
    yawRad: yawDeg * DEG_TO_RAD,
    motorThrottlePct: [
      lerp(a.motorThrottlePct[0], b.motorThrottlePct[0]),
      lerp(a.motorThrottlePct[1], b.motorThrottlePct[1]),
      lerp(a.motorThrottlePct[2], b.motorThrottlePct[2]),
      lerp(a.motorThrottlePct[3], b.motorThrottlePct[3]),
    ],
    packVoltageV: lerp(a.packVoltageV, b.packVoltageV),
    totalCurrentA: lerp(a.totalCurrentA, b.totalCurrentA),
    saturated: alpha < 0.5 ? a.saturated : b.saturated,
    grounded: alpha < 0.5 ? a.grounded : b.grounded,
  };
}

/**
 * Returns the visual rotor spin sign around +Y for replay animation:
 * CCW = +1 (right-hand rule around +Y), CW = -1. Flips when motorPhaseOrder is "acb".
 */
export function computeEffectiveMotorSpinSign(
  expectedSpin: MultirotorSpinDirection,
  phaseReversed: boolean
): 1 | -1 {
  const base: 1 | -1 = expectedSpin === "ccw" ? 1 : -1;
  return phaseReversed ? (base === 1 ? -1 : 1) : base;
}

/**
 * Builds the flat [x, y, z, ...] trail vertex buffer from samples up to `upToTimeS`.
 */
export function buildReplayTrailPositions(
  samples: readonly MultirotorTelemetrySample[],
  upToTimeS: number
): Float32Array {
  const coords: number[] = [];
  for (const s of samples) {
    if (s.tS > upToTimeS) break;
    coords.push(s.xM, s.yM, s.zM);
  }
  const interp = interpolateMultirotorSample(samples, upToTimeS);
  if (interp) {
    coords.push(interp.positionM[0], interp.positionM[1], interp.positionM[2]);
  }
  return new Float32Array(coords);
}

export function isMotorSlotUnwired(
  slotId: MultirotorMotorId,
  unwiredMotorIds?: readonly MultirotorMotorId[]
): boolean {
  return Boolean(unwiredMotorIds?.includes(slotId));
}
