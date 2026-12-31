/**
 * Types for the Phase 5 pure 6-DoF multirotor (Quad-X) flight simulation plant,
 * cascaded PID stabilization controller, fault-injection testing, and flight diagnosis.
 *
 * Coordinate convention (right-handed Y-up, pilot perspective looking forward along +X):
 *   +X = Forward (nose)   — rotation around +X is Roll  (+roll  = right wing down)
 *   +Y = Up (thrust axis) — rotation around +Y is Yaw   (+yaw   = CCW from above / nose left)
 *   +Z = Right            — rotation around +Z is Pitch (+pitch = nose up)
 *   -Z = Left
 *
 * Betaflight Quad-X (Props-In):
 *   M1 Rear-Right  (-X, +Z)  CCW rotor -> -Y reaction yaw torque on body
 *   M2 Front-Right (+X, +Z)  CW  rotor -> +Y reaction yaw torque on body
 *   M3 Rear-Left   (-X, -Z)  CW  rotor -> +Y reaction yaw torque on body
 *   M4 Front-Left  (+X, -Z)  CCW rotor -> -Y reaction yaw torque on body
 */

export type MultirotorMotorId = "m1" | "m2" | "m3" | "m4";
export type MultirotorSpinDirection = "cw" | "ccw";
export type MultirotorManeuverId =
  | "hover"
  | "step-pitch-fwd"
  | "step-roll-right"
  | "yaw-90";

export interface MultirotorSensorSuiteFlags {
  readonly hasBarometer: boolean;
  readonly hasDownwardUltrasonic: boolean;
  readonly hasExternalMpu6050: boolean;
  readonly hasGpsMast: boolean;
}

export type Vec3 = readonly [number, number, number];
export type QuatWxyz = readonly [number, number, number, number];

export type MultirotorPidPresetId = "calm" | "default" | "aggressive";

export interface PidAxisGains {
  readonly kp: number;
  readonly ki: number;
  readonly kd: number;
  readonly integralLimit?: number;
  readonly outputLimit?: number;
}

export interface MultirotorPidConfig {
  readonly altitude: PidAxisGains;
  readonly roll: PidAxisGains;
  readonly pitch: PidAxisGains;
  readonly yaw: PidAxisGains;
  readonly maxTiltSetpointRad?: number;
  readonly maxYawRateRadS?: number;
  readonly baseHoverThrottle?: number;
}

export type MultirotorFaultPresetId =
  | "none"
  | "swap-m1-prop-cw"
  | "fc-yaw-90"
  | "heavy-sag";

export interface MultirotorFaultInjectionConfig {
  /** FC mounting yaw offset in degrees around +Y (e.g., 90 or 180 deg). */
  readonly fcYawOffsetDeg?: number;
  /** Permute motor command outputs [for M1, for M2, for M3, for M4] by source index 0..3. */
  readonly swappedMotorOrder?: readonly [0 | 1 | 2 | 3, 0 | 1 | 2 | 3, 0 | 1 | 2 | 3, 0 | 1 | 2 | 3];
  /** Override mounted propeller spin directions per motor slot (true physical blade parity). */
  readonly overridePropSpins?: Partial<Readonly<Record<MultirotorMotorId, MultirotorSpinDirection>>>;
  /** Per-motor thrust multiplier (0 = dead motor / dropout, 1 = healthy). */
  readonly motorThrustScale?: Partial<Readonly<Record<MultirotorMotorId, number>>>;
  /** Override battery internal resistance in ohms (for sag/brownout tests). */
  readonly batteryInternalResistanceOhmOverride?: number;
  /** Extra constant current draw in amps (e.g., shorted payload or high load). */
  readonly extraLoadCurrentA?: number;
  /** Optional battery voltage ceiling/brownout test limit (V). */
  readonly batterySagLimitV?: number;
  /** Override FC soft-mount state (false injects rigid-frame vibration gyro noise). */
  readonly fcSoftMountedOverride?: boolean;
  /** Extra gyro noise std-dev in rad/s (added to soft/rigid baseline). */
  readonly extraGyroNoiseRadS?: number;
  /** Force CoM offset shift in meters [dx, dy, dz] relative to computed CoM. */
  readonly comOffsetShiftM?: Vec3;
}

export interface MultirotorMotorPlantSpec {
  readonly id: MultirotorMotorId;
  readonly index: 1 | 2 | 3 | 4;
  readonly positionFromComM: Vec3;
  readonly expectedSpin: MultirotorSpinDirection;
  readonly mountedSpin: MultirotorSpinDirection;
  /** Thrust coefficient kT in N at normalized speed omega = 1 (nominal pack voltage). */
  readonly kT: number;
  /** Reaction drag torque coefficient kQ in N*m at normalized speed omega = 1. */
  readonly kQ: number;
  /** Max motor current at omega = 1 in amps. */
  readonly maxCurrentA: number;
  /** First-order spin-up time constant in seconds. */
  readonly tauS: number;
  /** Fault multiplier (0..1, or negative when reversed phases oppose prop blade pitch). */
  readonly thrustScale: number;
  /** False when electricalConnections are supplied and this motor has no ESC phase lead. */
  readonly wired?: boolean;
  /** True when motorPhaseOrder === "acb" swaps two phase leads to reverse electrical rotation. */
  readonly phaseReversed?: boolean;
}

export interface MultirotorBatteryPlantSpec {
  readonly nominalVoltageV: number;
  readonly openCircuitVoltageV: number;
  readonly cutoffVoltageV: number;
  readonly brownoutCellVoltageV: number;
  readonly cellCountS: number;
  readonly capacityAh: number;
  readonly internalResistanceOhm: number;
  readonly continuousDischargeA: number;
  readonly peakDischargeA: number;
  readonly extraLoadCurrentA: number;
  readonly sagLimitV: number | null;
}

export interface MultirotorPlantConfig {
  readonly massKg: number;
  /** Diagonal body inertia moments [Ixx (roll), Iyy (yaw), Izz (pitch)] in kg*m^2. */
  readonly inertiaKgM2: Vec3;
  readonly motors: readonly [
    MultirotorMotorPlantSpec,
    MultirotorMotorPlantSpec,
    MultirotorMotorPlantSpec,
    MultirotorMotorPlantSpec,
  ];
  readonly battery: MultirotorBatteryPlantSpec;
  readonly linearDragCoeff: number;
  readonly angularDragCoeff: number;
  readonly gravityMps2: number;
  readonly fcSoftMounted: boolean;
  readonly gyroNoiseStdRadS: number;
  readonly fcYawOffsetRad: number;
  readonly motorOutputOrder: readonly [0 | 1 | 2 | 3, 0 | 1 | 2 | 3, 0 | 1 | 2 | 3, 0 | 1 | 2 | 3];
  readonly idleCurrentA: number;
  readonly seed: number;
  readonly comCotOffsetPct: number;
  readonly twr: number;
  readonly totalMaxThrustN: number;
  /** Electrical coupling state (defaults to true when electricalConnections is omitted). */
  readonly hasBatteryPower?: boolean;
  readonly hasFlightController?: boolean;
  readonly becContentionDetected?: boolean;
  readonly unwiredMotorIds?: readonly MultirotorMotorId[];
  readonly reversedPhaseMotorIds?: readonly MultirotorMotorId[];
  /** Optional disturbance / initial SoC / sensor-fidelity parameters (default off). */
  readonly windVectorMps?: readonly [number, number];
  readonly gustStrengthMps?: number;
  readonly initialSocPct?: number;
  readonly sensors?: MultirotorSensorSuiteFlags;
}

export interface MultirotorSimState {
  timeS: number;
  positionM: [number, number, number];
  velocityMps: [number, number, number];
  quaternionWxyz: [number, number, number, number];
  angularVelocityRadS: [number, number, number];
  motorSpeeds: [number, number, number, number];
  motorCommands: [number, number, number, number];
  batterySoc: number;
  packVoltageV: number;
  totalCurrentA: number;
  grounded: boolean;
  saturatedCount: number;
  totalMotorCommandSamples: number;
  /** Derived Euler telemetry (radians) */
  rollRad: number;
  pitchRad: number;
  yawRad: number;
  /** Seeded PRNG state (avoid Math.random) */
  rngState: number;
  /** Optional deterministic gust state [gx, gz] (m/s) when gustStrengthMps > 0. */
  gustVelMps?: [number, number];
  /** Optional filtered barometer altitude state when baro-bmp280 is active. */
  baroAltM?: number;
}

export interface MultirotorStepResult {
  readonly forcesWorldN: Vec3;
  readonly torquesBodyNm: Vec3;
  readonly motorThrustsN: readonly [number, number, number, number];
  readonly motorYawTorquesNm: readonly [number, number, number, number];
  readonly motorCommands: readonly [number, number, number, number];
  readonly collectiveThrottle: number;
  readonly anyMotorSaturated: boolean;
  readonly gyroSampleRadS: Vec3;
}

export type MultirotorFlightOutcome =
  | "stable-hover"
  | "degraded-hover"
  | "crashed"
  | "no-liftoff";

export type MultirotorFlightFailureCode =
  | "flight-flip-on-takeoff"
  | "flight-yaw-spin"
  | "flight-com-drift-tilt"
  | "flight-pid-oscillation"
  | "flight-voltage-sag-brownout"
  | "flight-insufficient-thrust"
  | "flight-motor-unwired"
  | "flight-no-power"
  | "flight-no-fc";

export interface MultirotorFlightFailure {
  readonly code: MultirotorFlightFailureCode;
  readonly severity: "error" | "warning";
  readonly title: string;
  readonly message: string;
  readonly rootCauseHint: string;
  readonly triggerTimeS: number | null;
  readonly metricValue?: number;
}

export interface MultirotorTelemetrySample {
  readonly tS: number;
  readonly xM: number;
  readonly yM: number;
  readonly zM: number;
  readonly vyMps: number;
  readonly rollDeg: number;
  readonly pitchDeg: number;
  readonly yawDeg: number;
  readonly rollRateDegS: number;
  readonly pitchRateDegS: number;
  readonly yawRateDegS: number;
  readonly motorThrottlePct: readonly [number, number, number, number];
  readonly packVoltageV: number;
  readonly totalCurrentA: number;
  readonly saturated: boolean;
  readonly grounded: boolean;
}

export interface MultirotorHoverTestSummary {
  readonly outcome: MultirotorFlightOutcome;
  readonly targetAltitudeM: number;
  readonly durationS: number;
  readonly dtS: number;
  readonly pidPreset: MultirotorPidPresetId;
  readonly faultPreset: MultirotorFaultPresetId;
  readonly twr: number;
  readonly massKg: number;
  readonly maxAltitudeM: number;
  readonly finalAltitudeM: number;
  readonly altitudeErrorM: number;
  readonly peakRollDeg: number;
  readonly peakPitchDeg: number;
  readonly peakTiltDeg: number;
  readonly peakYawDeg: number;
  readonly peakYawRateDegS: number;
  readonly minPackVoltageV: number;
  readonly minCellVoltageV: number;
  readonly nominalPackVoltageV: number;
  readonly maxMotorThrottlePct: number;
  readonly maxMotorThrottlePerSlotPct: readonly [number, number, number, number];
  readonly saturationPct: number;
  readonly saturationEvents: number;
  readonly rollSignReversals: number;
  readonly pitchSignReversals: number;
  readonly crashedAtS: number | null;
  readonly airborneTimeS: number;
  readonly failures: readonly MultirotorFlightFailure[];
  readonly failureCodes: readonly MultirotorFlightFailureCode[];
  readonly samples: readonly MultirotorTelemetrySample[];
  readonly becContentionDetected?: boolean;
  readonly unwiredMotorIds?: readonly MultirotorMotorId[];
  readonly reversedPhaseMotorIds?: readonly MultirotorMotorId[];
  readonly maneuver?: MultirotorManeuverId;
  readonly windVectorMps?: readonly [number, number];
  readonly gustStrengthMps?: number;
  readonly initialSocPct?: number;
  readonly sensorNotes?: readonly string[];
  readonly buildFingerprint?: string;
}
