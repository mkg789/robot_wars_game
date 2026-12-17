import type {
  DifferentialDriveOdometryState,
  LocalizationDiagnostics,
  LocalizationFusionOptions,
  LocalizationStatus,
  OdometryPose,
  OdometryStatus,
  SensorFusionLocalizationState,
} from "../types/control.types";
import type {
  ImuData,
  SensorAvailabilityStatus,
  SensorDescriptor,
  SensorReadResult,
} from "../types/sensor.types";

const RAD_TO_DEG = 180 / Math.PI;
const TWO_PI = 2 * Math.PI;
const SMALL_ANGLE_THRESHOLD_RAD = 1e-6;
const DEFAULT_COMPLEMENTARY_TIME_CONSTANT_SEC = 0.12;
const DEFAULT_IMU_YAW_RATE_WEIGHT = 0.65;

export interface LocalizationBaseline {
  readonly initialized: boolean;
  readonly odometryUpdateCount: number;
  readonly imuInitialized: boolean;
  readonly lastCompensatedImuHeadingRadians: number;
  readonly imuContinuousHeadingRadians: number;
}

export interface LocalizationStepInput {
  readonly odometry: DifferentialDriveOdometryState;
  readonly imu?: SensorReadResult<ImuData> | null;
  readonly descriptors?: readonly SensorDescriptor[];
  readonly imuDescriptor?: SensorDescriptor | null;
  readonly timestampSeconds?: number;
  readonly dtSeconds?: number;
  /** Optional explicit incremental translation override for standalone deterministic unit testing. */
  readonly deltaLinearMetersOverride?: number;
  /** Optional explicit incremental encoder yaw override for standalone deterministic unit testing. */
  readonly deltaEncoderHeadingRadiansOverride?: number;
}

interface ResolvedFusionConfig {
  readonly isValid: boolean;
  readonly complementaryTimeConstantSeconds: number;
  readonly imuHeadingWeight?: number;
  readonly imuYawRateWeight: number;
  readonly requireImu: boolean;
  readonly explicitMountYawOffsetRadians?: number;
  readonly error?: string;
}

interface EvaluatedImuReading {
  readonly usable: boolean;
  readonly imuStatus: SensorAvailabilityStatus | "invalid-readings";
  readonly sensorId: string | null;
  readonly sensorName: string | null;
  readonly rawHeadingRadians: number | null;
  readonly compensatedHeadingRadians: number | null;
  readonly mountYawOffsetRadians: number;
  readonly yawRateRadPerSec: number | null;
  readonly warning?: string;
  readonly error?: string;
}

function cleanZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

export function normalizeLocalizationHeading(radians: number): number {
  if (!Number.isFinite(radians)) return 0;
  let angle = radians % TWO_PI;
  if (angle > Math.PI) {
    angle -= TWO_PI;
  } else if (angle <= -Math.PI) {
    angle += TWO_PI;
  }
  return cleanZero(angle);
}

function normalizePose(
  pose?: Partial<Pick<OdometryPose, "xMeters" | "zMeters" | "headingRadians">>
): OdometryPose {
  const xMeters =
    pose?.xMeters !== undefined && Number.isFinite(pose.xMeters) ? pose.xMeters : 0;
  const zMeters =
    pose?.zMeters !== undefined && Number.isFinite(pose.zMeters) ? pose.zMeters : 0;
  const headingRadians =
    pose?.headingRadians !== undefined && Number.isFinite(pose.headingRadians)
      ? normalizeLocalizationHeading(pose.headingRadians)
      : 0;
  return {
    xMeters: cleanZero(xMeters),
    zMeters: cleanZero(zMeters),
    headingRadians,
    headingDegrees: cleanZero(headingRadians * RAD_TO_DEG),
  };
}

function resolveFusionConfig(options?: LocalizationFusionOptions): ResolvedFusionConfig {
  const tau =
    options?.complementaryTimeConstantSeconds ??
    DEFAULT_COMPLEMENTARY_TIME_CONSTANT_SEC;
  if (!Number.isFinite(tau) || tau < 0) {
    return {
      isValid: false,
      complementaryTimeConstantSeconds: DEFAULT_COMPLEMENTARY_TIME_CONSTANT_SEC,
      imuYawRateWeight: DEFAULT_IMU_YAW_RATE_WEIGHT,
      requireImu: Boolean(options?.requireImu),
      error: "complementaryTimeConstantSeconds must be non-negative and finite.",
    };
  }

  let imuHeadingWeight: number | undefined = undefined;
  if (options?.imuHeadingWeight !== undefined) {
    if (
      !Number.isFinite(options.imuHeadingWeight) ||
      options.imuHeadingWeight < 0 ||
      options.imuHeadingWeight > 1
    ) {
      return {
        isValid: false,
        complementaryTimeConstantSeconds: tau,
        imuYawRateWeight: DEFAULT_IMU_YAW_RATE_WEIGHT,
        requireImu: Boolean(options?.requireImu),
        error: "imuHeadingWeight must be a finite number in [0, 1].",
      };
    }
    imuHeadingWeight = options.imuHeadingWeight;
  }

  const imuYawRateWeight =
    options?.imuYawRateWeight ?? DEFAULT_IMU_YAW_RATE_WEIGHT;
  if (
    !Number.isFinite(imuYawRateWeight) ||
    imuYawRateWeight < 0 ||
    imuYawRateWeight > 1
  ) {
    return {
      isValid: false,
      complementaryTimeConstantSeconds: tau,
      imuHeadingWeight,
      imuYawRateWeight: DEFAULT_IMU_YAW_RATE_WEIGHT,
      requireImu: Boolean(options?.requireImu),
      error: "imuYawRateWeight must be a finite number in [0, 1].",
    };
  }

  if (
    options?.imuMountYawOffsetRadians !== undefined &&
    !Number.isFinite(options.imuMountYawOffsetRadians)
  ) {
    return {
      isValid: false,
      complementaryTimeConstantSeconds: tau,
      imuHeadingWeight,
      imuYawRateWeight,
      requireImu: Boolean(options?.requireImu),
      error: "imuMountYawOffsetRadians must be finite.",
    };
  }

  return {
    isValid: true,
    complementaryTimeConstantSeconds: tau,
    imuHeadingWeight,
    imuYawRateWeight,
    requireImu: Boolean(options?.requireImu),
    explicitMountYawOffsetRadians: options?.imuMountYawOffsetRadians,
  };
}

/**
 * Resolves the highest-priority yaw-capable inertial sensor descriptor (`imu` preferred
 * over `gyroscope`). Never selects an accelerometer-only sensor for yaw fusion.
 */
export function selectYawInertialDescriptor(
  descriptors: readonly SensorDescriptor[],
  preferredSensorId?: string | null
): SensorDescriptor | null {
  if (preferredSensorId) {
    const exact = descriptors.find((d) => d.sensorId === preferredSensorId);
    if (exact && (exact.sensorKind === "imu" || exact.sensorKind === "gyroscope")) {
      return exact;
    }
  }
  const readyImu = descriptors.find(
    (d) => d.sensorKind === "imu" && d.availability === "ready"
  );
  if (readyImu) return readyImu;

  const readyGyro = descriptors.find(
    (d) => d.sensorKind === "gyroscope" && d.availability === "ready"
  );
  if (readyGyro) return readyGyro;

  return (
    descriptors.find((d) => d.sensorKind === "imu") ??
    descriptors.find((d) => d.sensorKind === "gyroscope") ??
    descriptors.find((d) => d.sensorKind === "accelerometer") ??
    null
  );
}

function evaluateImuMeasurement(params: {
  readonly imu?: SensorReadResult<ImuData> | null;
  readonly descriptors?: readonly SensorDescriptor[];
  readonly imuDescriptor?: SensorDescriptor | null;
  readonly config: ResolvedFusionConfig;
}): EvaluatedImuReading {
  const { imu, descriptors = [], imuDescriptor, config } = params;
  const resolvedDesc =
    imuDescriptor ??
    selectYawInertialDescriptor(descriptors, imu?.sensorId ?? null);

  const rawMountOffset =
    config.explicitMountYawOffsetRadians ??
    resolvedDesc?.mountYawOffsetRadians ??
    0;

  if (!Number.isFinite(rawMountOffset)) {
    return {
      usable: false,
      imuStatus: "invalid-readings",
      sensorId: resolvedDesc?.sensorId ?? imu?.sensorId ?? null,
      sensorName: resolvedDesc?.name ?? imu?.sensorName ?? null,
      rawHeadingRadians: null,
      compensatedHeadingRadians: null,
      mountYawOffsetRadians: 0,
      yawRateRadPerSec: null,
      error: "IMU mounting yaw offset metadata is non-finite.",
    };
  }
  const mountOffset = normalizeLocalizationHeading(rawMountOffset);

  if (!imu) {
    const status = resolvedDesc?.availability ?? "not-installed";
    const reason =
      resolvedDesc?.sensorKind === "accelerometer"
        ? "Accelerometer-only sensor does not provide yaw heading or angular rate for localization."
        : resolvedDesc?.availabilityReason ??
          "No IMU installed; running encoder-only localization fallback.";
    return {
      usable: false,
      imuStatus:
        resolvedDesc?.sensorKind === "accelerometer"
          ? "unavailable-unsupported"
          : status,
      sensorId: resolvedDesc?.sensorId ?? null,
      sensorName: resolvedDesc?.name ?? null,
      rawHeadingRadians: null,
      compensatedHeadingRadians: null,
      mountYawOffsetRadians: mountOffset,
      yawRateRadPerSec: null,
      warning: reason,
      error: reason,
    };
  }

  if (imu.sensorKind === "accelerometer") {
    const reason =
      "Accelerometer-only sensor does not provide yaw heading or yaw rate for localization.";
    return {
      usable: false,
      imuStatus: "unavailable-unsupported",
      sensorId: imu.sensorId,
      sensorName: imu.sensorName,
      rawHeadingRadians: null,
      compensatedHeadingRadians: null,
      mountYawOffsetRadians: mountOffset,
      yawRateRadPerSec: null,
      warning: reason,
      error: reason,
    };
  }

  if (!imu.ok || imu.status !== "ready") {
    const reason =
      imu.reason ?? `IMU unavailable (${imu.status}); fallback to encoder-only heading.`;
    return {
      usable: false,
      imuStatus: imu.status,
      sensorId: imu.sensorId,
      sensorName: imu.sensorName,
      rawHeadingRadians: null,
      compensatedHeadingRadians: null,
      mountYawOffsetRadians: mountOffset,
      yawRateRadPerSec: null,
      warning: reason,
      error: reason,
    };
  }

  if (
    !imu.data ||
    !Number.isFinite(imu.data.headingRadians) ||
    !Number.isFinite(imu.data.yawRateRadPerSec)
  ) {
    const reason = "IMU returned missing or non-finite yaw heading/rate readings.";
    return {
      usable: false,
      imuStatus: "invalid-readings",
      sensorId: imu.sensorId,
      sensorName: imu.sensorName,
      rawHeadingRadians: null,
      compensatedHeadingRadians: null,
      mountYawOffsetRadians: mountOffset,
      yawRateRadPerSec: null,
      warning: reason,
      error: reason,
    };
  }

  const rawHeading = normalizeLocalizationHeading(imu.data.headingRadians);
  const compensatedHeading = normalizeLocalizationHeading(rawHeading - mountOffset);

  return {
    usable: true,
    imuStatus: "ready",
    sensorId: imu.sensorId,
    sensorName: imu.sensorName,
    rawHeadingRadians: rawHeading,
    compensatedHeadingRadians: compensatedHeading,
    mountYawOffsetRadians: mountOffset,
    yawRateRadPerSec: cleanZero(imu.data.yawRateRadPerSec),
  };
}

function mapOdometryFailureToLocalizationStatus(
  status: OdometryStatus
): Exclude<LocalizationStatus, "fused" | "encoder-only" | "uninitialized"> {
  switch (status) {
    case "invalid-geometry":
      return "invalid-geometry";
    case "unavailable-electrical-fault":
      return "unavailable-electrical-fault";
    case "unavailable-unpowered":
      return "unavailable-unpowered";
    default:
      return "unavailable-encoders";
  }
}

function mapImuFailureToLocalizationStatus(
  status: SensorAvailabilityStatus | "invalid-readings"
): Exclude<LocalizationStatus, "fused" | "encoder-only" | "uninitialized"> {
  switch (status) {
    case "invalid-readings":
      return "invalid-readings";
    case "unavailable-electrical-fault":
      return "unavailable-electrical-fault";
    case "unavailable-unpowered":
      return "unavailable-unpowered";
    default:
      return "unavailable-imu";
  }
}

function buildDiagnostics(params: {
  readonly encoderHeadingRadians: number;
  readonly rawImuHeadingRadians?: number | null;
  readonly compensatedImuHeadingRadians?: number | null;
  readonly imuMountYawOffsetRadians?: number;
  readonly headingCorrectionRadians?: number;
  readonly appliedImuAlpha?: number;
  readonly appliedYawRateWeight?: number;
  readonly imuYawRateRadPerSec?: number | null;
  readonly encoderAngularVelocityRadPerSec?: number;
}): LocalizationDiagnostics {
  return {
    encoderHeadingRadians: cleanZero(params.encoderHeadingRadians),
    rawImuHeadingRadians: params.rawImuHeadingRadians ?? null,
    compensatedImuHeadingRadians: params.compensatedImuHeadingRadians ?? null,
    imuMountYawOffsetRadians: cleanZero(params.imuMountYawOffsetRadians ?? 0),
    headingCorrectionRadians: cleanZero(params.headingCorrectionRadians ?? 0),
    appliedImuAlpha: cleanZero(params.appliedImuAlpha ?? 0),
    appliedYawRateWeight: cleanZero(params.appliedYawRateWeight ?? 0),
    imuYawRateRadPerSec: params.imuYawRateRadPerSec ?? null,
    encoderAngularVelocityRadPerSec: cleanZero(
      params.encoderAngularVelocityRadPerSec ?? 0
    ),
  };
}

function computeComplementaryAlpha(
  dtSeconds: number,
  config: ResolvedFusionConfig
): number {
  if (config.imuHeadingWeight !== undefined) {
    return config.imuHeadingWeight;
  }
  if (config.complementaryTimeConstantSeconds <= 1e-9) {
    return 1.0;
  }
  if (dtSeconds <= 0) {
    return 0;
  }
  return Math.max(
    0,
    Math.min(1, 1 - Math.exp(-dtSeconds / config.complementaryTimeConstantSeconds))
  );
}

/**
 * Integrates planar translation `deltaLinearMeters` along the heading arc starting at
 * `continuousHeadingBefore` and ending at `continuousHeadingBefore + deltaHeadingRadians`.
 */
function integrateFusedPoseStep(params: {
  readonly pose: OdometryPose;
  readonly continuousHeadingBefore: number;
  readonly deltaLinearMeters: number;
  readonly deltaHeadingRadians: number;
}): {
  readonly pose: OdometryPose;
  readonly continuousHeadingRadians: number;
} {
  const { pose, continuousHeadingBefore, deltaLinearMeters, deltaHeadingRadians } =
    params;
  const halfDelta = deltaHeadingRadians * 0.5;
  const sincHalf =
    Math.abs(deltaHeadingRadians) >= SMALL_ANGLE_THRESHOLD_RAD
      ? Math.sin(halfDelta) / halfDelta
      : 1 - (halfDelta * halfDelta) / 6;

  const midHeading = continuousHeadingBefore + halfDelta;
  const effectiveChord = deltaLinearMeters * sincHalf;
  const nextX = pose.xMeters + effectiveChord * Math.cos(midHeading);
  const nextZ = pose.zMeters + effectiveChord * Math.sin(midHeading);
  const nextContinuous = cleanZero(continuousHeadingBefore + deltaHeadingRadians);
  const nextWrapped = normalizeLocalizationHeading(nextContinuous);

  return {
    pose: {
      xMeters: cleanZero(nextX),
      zMeters: cleanZero(nextZ),
      headingRadians: nextWrapped,
      headingDegrees: cleanZero(nextWrapped * RAD_TO_DEG),
    },
    continuousHeadingRadians: nextContinuous,
  };
}

function validateOdometryReadingsFinite(
  odometry: DifferentialDriveOdometryState
): boolean {
  return (
    Number.isFinite(odometry.pose.xMeters) &&
    Number.isFinite(odometry.pose.zMeters) &&
    Number.isFinite(odometry.pose.headingRadians) &&
    Number.isFinite(odometry.velocity.linearVelocityMps) &&
    Number.isFinite(odometry.velocity.angularVelocityRadPerSec) &&
    Number.isFinite(odometry.lastStep.linearMeters) &&
    Number.isFinite(odometry.lastStep.angularRadians)
  );
}

/**
 * Creates a clean initial sensor-fusion localization session and anchored baselines.
 */
export function createInitialLocalizationSession(options?: {
  readonly initialPose?: Partial<
    Pick<OdometryPose, "xMeters" | "zMeters" | "headingRadians">
  >;
  readonly odometry?: DifferentialDriveOdometryState;
  readonly imu?: SensorReadResult<ImuData> | null;
  readonly descriptors?: readonly SensorDescriptor[];
  readonly imuDescriptor?: SensorDescriptor | null;
  readonly fusionOptions?: LocalizationFusionOptions;
  readonly timestampSeconds?: number;
}): {
  readonly state: SensorFusionLocalizationState;
  readonly baseline: LocalizationBaseline;
} {
  const pose = normalizePose(options?.initialPose ?? options?.odometry?.pose);
  const timestamp =
    options?.timestampSeconds !== undefined &&
    Number.isFinite(options.timestampSeconds)
      ? options.timestampSeconds
      : options?.odometry?.timestampSeconds ?? 0;

  const config = resolveFusionConfig(options?.fusionOptions);
  if (!config.isValid) {
    return {
      state: {
        isValid: false,
        status: "invalid-readings",
        imuStatus: "not-installed",
        imuUsed: false,
        imuSensorId: null,
        imuSensorName: null,
        pose,
        continuousHeadingRadians: pose.headingRadians,
        velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
        traveledDistanceMeters: 0,
        diagnostics: buildDiagnostics({
          encoderHeadingRadians: options?.odometry?.pose.headingRadians ?? 0,
        }),
        updateCount: 0,
        timestampSeconds: timestamp,
        warnings: [],
        error: config.error,
      },
      baseline: {
        initialized: false,
        odometryUpdateCount: 0,
        imuInitialized: false,
        lastCompensatedImuHeadingRadians: 0,
        imuContinuousHeadingRadians: pose.headingRadians,
      },
    };
  }

  const imuEval = evaluateImuMeasurement({
    imu: options?.imu,
    descriptors: options?.descriptors,
    imuDescriptor: options?.imuDescriptor,
    config,
  });

  if (options?.odometry) {
    if (!options.odometry.isValid) {
      const failStatus = mapOdometryFailureToLocalizationStatus(
        options.odometry.status
      );
      return {
        state: {
          isValid: false,
          status: failStatus,
          imuStatus: imuEval.imuStatus,
          imuUsed: false,
          imuSensorId: imuEval.sensorId,
          imuSensorName: imuEval.sensorName,
          pose,
          continuousHeadingRadians: pose.headingRadians,
          velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
          traveledDistanceMeters: 0,
          diagnostics: buildDiagnostics({
            encoderHeadingRadians: options.odometry.pose.headingRadians,
            rawImuHeadingRadians: imuEval.rawHeadingRadians,
            compensatedImuHeadingRadians: imuEval.compensatedHeadingRadians,
            imuMountYawOffsetRadians: imuEval.mountYawOffsetRadians,
            imuYawRateRadPerSec: imuEval.yawRateRadPerSec,
          }),
          updateCount: 0,
          timestampSeconds: timestamp,
          warnings: imuEval.warning ? [imuEval.warning] : [],
          error:
            options.odometry.error ??
            `Encoder odometry unavailable (${options.odometry.status}).`,
        },
        baseline: {
          initialized: false,
          odometryUpdateCount: options.odometry.updateCount,
          imuInitialized: imuEval.usable,
          lastCompensatedImuHeadingRadians: imuEval.compensatedHeadingRadians ?? 0,
          imuContinuousHeadingRadians: pose.headingRadians,
        },
      };
    }

    if (!imuEval.usable && config.requireImu) {
      const failStatus = mapImuFailureToLocalizationStatus(imuEval.imuStatus);
      return {
        state: {
          isValid: false,
          status: failStatus,
          imuStatus: imuEval.imuStatus,
          imuUsed: false,
          imuSensorId: imuEval.sensorId,
          imuSensorName: imuEval.sensorName,
          pose,
          continuousHeadingRadians: pose.headingRadians,
          velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
          traveledDistanceMeters: 0,
          diagnostics: buildDiagnostics({
            encoderHeadingRadians: options.odometry.pose.headingRadians,
            imuMountYawOffsetRadians: imuEval.mountYawOffsetRadians,
          }),
          updateCount: 0,
          timestampSeconds: timestamp,
          warnings: imuEval.warning ? [imuEval.warning] : [],
          error: imuEval.error ?? "Required IMU is unavailable for localization.",
        },
        baseline: {
          initialized: true,
          odometryUpdateCount: options.odometry.updateCount,
          imuInitialized: false,
          lastCompensatedImuHeadingRadians: 0,
          imuContinuousHeadingRadians: pose.headingRadians,
        },
      };
    }

    const warnings: string[] = [];
    if (!imuEval.usable && imuEval.warning) {
      warnings.push(imuEval.warning);
    }

    return {
      state: {
        isValid: true,
        status: imuEval.usable ? "fused" : "encoder-only",
        imuStatus: imuEval.imuStatus,
        imuUsed: imuEval.usable,
        imuSensorId: imuEval.sensorId,
        imuSensorName: imuEval.sensorName,
        pose,
        continuousHeadingRadians: pose.headingRadians,
        velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
        traveledDistanceMeters: 0,
        diagnostics: buildDiagnostics({
          encoderHeadingRadians: options.odometry.pose.headingRadians,
          rawImuHeadingRadians: imuEval.rawHeadingRadians,
          compensatedImuHeadingRadians: imuEval.compensatedHeadingRadians,
          imuMountYawOffsetRadians: imuEval.mountYawOffsetRadians,
          imuYawRateRadPerSec: imuEval.yawRateRadPerSec,
        }),
        updateCount: 0,
        timestampSeconds: timestamp,
        warnings,
      },
      baseline: {
        initialized: true,
        odometryUpdateCount: options.odometry.updateCount,
        imuInitialized: imuEval.usable,
        lastCompensatedImuHeadingRadians: imuEval.compensatedHeadingRadians ?? 0,
        imuContinuousHeadingRadians: pose.headingRadians,
      },
    };
  }

  return {
    state: {
      isValid: true,
      status: "uninitialized",
      imuStatus: imuEval.imuStatus,
      imuUsed: false,
      imuSensorId: imuEval.sensorId,
      imuSensorName: imuEval.sensorName,
      pose,
      continuousHeadingRadians: pose.headingRadians,
      velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
      traveledDistanceMeters: 0,
      diagnostics: buildDiagnostics({
        encoderHeadingRadians: pose.headingRadians,
        rawImuHeadingRadians: imuEval.rawHeadingRadians,
        compensatedImuHeadingRadians: imuEval.compensatedHeadingRadians,
        imuMountYawOffsetRadians: imuEval.mountYawOffsetRadians,
        imuYawRateRadPerSec: imuEval.yawRateRadPerSec,
      }),
      updateCount: 0,
      timestampSeconds: timestamp,
      warnings: imuEval.warning ? [imuEval.warning] : [],
    },
    baseline: {
      initialized: false,
      odometryUpdateCount: 0,
      imuInitialized: imuEval.usable,
      lastCompensatedImuHeadingRadians: imuEval.compensatedHeadingRadians ?? 0,
      imuContinuousHeadingRadians: pose.headingRadians,
    },
  };
}

/**
 * Pure deterministic sensor-fusion update combining encoder-based translational
 * displacement & heading deltas with IMU yaw heading/rate via a complementary filter
 * over continuous unwrapped headings. Never reads ground-truth simulation pose.
 */
export function stepSensorFusionLocalization(params: {
  readonly state: SensorFusionLocalizationState;
  readonly baseline: LocalizationBaseline;
  readonly input: LocalizationStepInput;
  readonly options?: LocalizationFusionOptions;
}): {
  readonly state: SensorFusionLocalizationState;
  readonly baseline: LocalizationBaseline;
} {
  const { state, baseline, input, options } = params;
  const safeTimestamp =
    input.timestampSeconds !== undefined && Number.isFinite(input.timestampSeconds)
      ? input.timestampSeconds
      : Number.isFinite(input.odometry.timestampSeconds)
        ? input.odometry.timestampSeconds
        : state.timestampSeconds;

  const config = resolveFusionConfig(options);
  if (!config.isValid) {
    return {
      state: {
        ...state,
        isValid: false,
        status: "invalid-readings",
        imuUsed: false,
        velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
        timestampSeconds: safeTimestamp,
        error: config.error,
      },
      baseline,
    };
  }

  const imuEval = evaluateImuMeasurement({
    imu: input.imu,
    descriptors: input.descriptors,
    imuDescriptor: input.imuDescriptor,
    config,
  });

  if (!validateOdometryReadingsFinite(input.odometry)) {
    return {
      state: {
        ...state,
        isValid: false,
        status: "invalid-readings",
        imuStatus: imuEval.imuStatus,
        imuUsed: false,
        imuSensorId: imuEval.sensorId,
        imuSensorName: imuEval.sensorName,
        velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
        timestampSeconds: safeTimestamp,
        error: "Encoder odometry contains non-finite values.",
      },
      baseline,
    };
  }

  if (!input.odometry.isValid || input.odometry.status === "uninitialized") {
    const status: LocalizationStatus =
      input.odometry.status === "uninitialized"
        ? "uninitialized"
        : mapOdometryFailureToLocalizationStatus(input.odometry.status);
    return {
      state: {
        ...state,
        isValid: status === "uninitialized",
        status,
        imuStatus: imuEval.imuStatus,
        imuUsed: false,
        imuSensorId: imuEval.sensorId,
        imuSensorName: imuEval.sensorName,
        velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
        timestampSeconds: safeTimestamp,
        warnings: imuEval.warning ? [imuEval.warning] : [],
        error:
          status === "uninitialized"
            ? undefined
            : input.odometry.error ??
              `Encoder odometry unavailable (${input.odometry.status}).`,
      },
      baseline,
    };
  }

  if (
    (input.deltaLinearMetersOverride !== undefined &&
      !Number.isFinite(input.deltaLinearMetersOverride)) ||
    (input.deltaEncoderHeadingRadiansOverride !== undefined &&
      !Number.isFinite(input.deltaEncoderHeadingRadiansOverride)) ||
    (input.dtSeconds !== undefined &&
      (!Number.isFinite(input.dtSeconds) || input.dtSeconds < 0))
  ) {
    return {
      state: {
        ...state,
        isValid: false,
        status: "invalid-readings",
        imuStatus: imuEval.imuStatus,
        imuUsed: false,
        velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
        timestampSeconds: safeTimestamp,
        error: "Non-finite step override or timestep supplied to localization.",
      },
      baseline,
    };
  }

  if (!imuEval.usable && config.requireImu) {
    const failStatus = mapImuFailureToLocalizationStatus(imuEval.imuStatus);
    return {
      state: {
        ...state,
        isValid: false,
        status: failStatus,
        imuStatus: imuEval.imuStatus,
        imuUsed: false,
        imuSensorId: imuEval.sensorId,
        imuSensorName: imuEval.sensorName,
        velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
        timestampSeconds: safeTimestamp,
        warnings: imuEval.warning ? [imuEval.warning] : [],
        error:
          imuEval.error ??
          `Required IMU unavailable (${imuEval.imuStatus}) for localization.`,
      },
      baseline,
    };
  }

  // First valid initialization anchors baselines without fabricating motion
  if (!baseline.initialized) {
    const warnings: string[] = [];
    if (!imuEval.usable && imuEval.warning) {
      warnings.push(imuEval.warning);
    }
    return {
      state: {
        ...state,
        isValid: true,
        status: imuEval.usable ? "fused" : "encoder-only",
        imuStatus: imuEval.imuStatus,
        imuUsed: imuEval.usable,
        imuSensorId: imuEval.sensorId,
        imuSensorName: imuEval.sensorName,
        velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
        diagnostics: buildDiagnostics({
          encoderHeadingRadians: input.odometry.pose.headingRadians,
          rawImuHeadingRadians: imuEval.rawHeadingRadians,
          compensatedImuHeadingRadians: imuEval.compensatedHeadingRadians,
          imuMountYawOffsetRadians: imuEval.mountYawOffsetRadians,
          imuYawRateRadPerSec: imuEval.yawRateRadPerSec,
          encoderAngularVelocityRadPerSec:
            input.odometry.velocity.angularVelocityRadPerSec,
        }),
        timestampSeconds: safeTimestamp,
        warnings,
        error: undefined,
      },
      baseline: {
        initialized: true,
        odometryUpdateCount: input.odometry.updateCount,
        imuInitialized: imuEval.usable,
        lastCompensatedImuHeadingRadians: imuEval.compensatedHeadingRadians ?? 0,
        imuContinuousHeadingRadians: state.continuousHeadingRadians,
      },
    };
  }

  const hasExplicitOverrides =
    input.deltaLinearMetersOverride !== undefined ||
    input.deltaEncoderHeadingRadiansOverride !== undefined;
  const hasNewOdometryStep =
    hasExplicitOverrides || input.odometry.updateCount > baseline.odometryUpdateCount;

  const resolvedDt =
    input.dtSeconds !== undefined
      ? input.dtSeconds
      : hasNewOdometryStep && input.odometry.lastStep.dtSeconds > 0
        ? input.odometry.lastStep.dtSeconds
        : Math.max(0, safeTimestamp - state.timestampSeconds);

  const deltaLinearMeters =
    input.deltaLinearMetersOverride ??
    (hasNewOdometryStep ? input.odometry.lastStep.linearMeters : 0);
  const deltaEncoderHeading =
    input.deltaEncoderHeadingRadiansOverride ??
    (hasNewOdometryStep ? input.odometry.lastStep.angularRadians : 0);

  // If called at identical timestamp with zero displacement (e.g. hardware switch update),
  // refresh availability diagnostics & status cleanly without fabricating velocity or duplicate steps.
  if (resolvedDt <= 1e-9 && !hasNewOdometryStep) {
    const warnings: string[] = [];
    if (!imuEval.usable && imuEval.warning) {
      warnings.push(imuEval.warning);
    }
    const nextImuInit = baseline.imuInitialized || imuEval.usable;
    const nextLastImu = imuEval.usable
      ? imuEval.compensatedHeadingRadians!
      : baseline.lastCompensatedImuHeadingRadians;
    const nextImuCont = baseline.imuInitialized
      ? baseline.imuContinuousHeadingRadians
      : state.continuousHeadingRadians;

    return {
      state: {
        ...state,
        isValid: true,
        status: imuEval.usable ? "fused" : "encoder-only",
        imuStatus: imuEval.imuStatus,
        imuUsed: imuEval.usable,
        imuSensorId: imuEval.sensorId,
        imuSensorName: imuEval.sensorName,
        diagnostics: buildDiagnostics({
          encoderHeadingRadians: input.odometry.pose.headingRadians,
          rawImuHeadingRadians: imuEval.rawHeadingRadians,
          compensatedImuHeadingRadians: imuEval.compensatedHeadingRadians,
          imuMountYawOffsetRadians: imuEval.mountYawOffsetRadians,
          headingCorrectionRadians: state.diagnostics.headingCorrectionRadians,
          appliedImuAlpha: imuEval.usable
            ? state.diagnostics.appliedImuAlpha
            : 0,
          appliedYawRateWeight: imuEval.usable ? config.imuYawRateWeight : 0,
          imuYawRateRadPerSec: imuEval.yawRateRadPerSec,
          encoderAngularVelocityRadPerSec:
            input.odometry.velocity.angularVelocityRadPerSec,
        }),
        timestampSeconds: safeTimestamp,
        warnings,
        error: undefined,
      },
      baseline: {
        initialized: true,
        odometryUpdateCount: Math.max(
          baseline.odometryUpdateCount,
          input.odometry.updateCount
        ),
        imuInitialized: nextImuInit,
        lastCompensatedImuHeadingRadians: nextLastImu,
        imuContinuousHeadingRadians: nextImuCont,
      },
    };
  }

  let nextContinuousHeading = state.continuousHeadingRadians;
  let fusedAngularVel = input.odometry.velocity.angularVelocityRadPerSec;
  let appliedAlpha = 0;
  let appliedYawRateWeight = 0;
  let nextImuBaseline = baseline;
  const warnings: string[] = [];

  if (imuEval.usable && imuEval.compensatedHeadingRadians !== null) {
    const compImuHeading = imuEval.compensatedHeadingRadians;
    const imuYawRate = imuEval.yawRateRadPerSec ?? 0;

    if (!baseline.imuInitialized) {
      // First valid IMU observation anchors IMU heading frame cleanly
      nextContinuousHeading = state.continuousHeadingRadians + deltaEncoderHeading;
      nextImuBaseline = {
        initialized: true,
        odometryUpdateCount: Math.max(
          baseline.odometryUpdateCount,
          input.odometry.updateCount
        ),
        imuInitialized: true,
        lastCompensatedImuHeadingRadians: compImuHeading,
        imuContinuousHeadingRadians: nextContinuousHeading,
      };
    } else {
      const deltaImu = normalizeLocalizationHeading(
        compImuHeading - baseline.lastCompensatedImuHeadingRadians
      );
      const nextImuContinuous = baseline.imuContinuousHeadingRadians + deltaImu;

      appliedAlpha = computeComplementaryAlpha(resolvedDt, config);
      appliedYawRateWeight = config.imuYawRateWeight;

      const yawRateDelta =
        resolvedDt > 1e-9 ? imuYawRate * resolvedDt : deltaEncoderHeading;
      const predictedDelta =
        (1 - appliedYawRateWeight) * deltaEncoderHeading +
        appliedYawRateWeight * yawRateDelta;
      const predictedHeading = state.continuousHeadingRadians + predictedDelta;

      nextContinuousHeading =
        (1 - appliedAlpha) * predictedHeading + appliedAlpha * nextImuContinuous;

      const blendedPredictionRate =
        (1 - appliedYawRateWeight) *
          input.odometry.velocity.angularVelocityRadPerSec +
        appliedYawRateWeight * imuYawRate;
      fusedAngularVel =
        resolvedDt > 1e-9
          ? (1 - appliedAlpha) * blendedPredictionRate + appliedAlpha * imuYawRate
          : 0;

      nextImuBaseline = {
        initialized: true,
        odometryUpdateCount: Math.max(
          baseline.odometryUpdateCount,
          input.odometry.updateCount
        ),
        imuInitialized: true,
        lastCompensatedImuHeadingRadians: compImuHeading,
        imuContinuousHeadingRadians: nextImuContinuous,
      };
    }
  } else {
    if (imuEval.warning) {
      warnings.push(imuEval.warning);
    }
    nextContinuousHeading = state.continuousHeadingRadians + deltaEncoderHeading;
    fusedAngularVel =
      resolvedDt > 1e-9 ? input.odometry.velocity.angularVelocityRadPerSec : 0;
    nextImuBaseline = {
      ...baseline,
      initialized: true,
      imuInitialized: false,
      odometryUpdateCount: Math.max(
        baseline.odometryUpdateCount,
        input.odometry.updateCount
      ),
    };
  }

  const deltaHeadingFused = nextContinuousHeading - state.continuousHeadingRadians;
  const integrated = integrateFusedPoseStep({
    pose: state.pose,
    continuousHeadingBefore: state.continuousHeadingRadians,
    deltaLinearMeters,
    deltaHeadingRadians: deltaHeadingFused,
  });

  const linearVelMps =
    resolvedDt > 1e-9
      ? input.deltaLinearMetersOverride !== undefined
        ? deltaLinearMeters / resolvedDt
        : input.odometry.velocity.linearVelocityMps
      : 0;

  const headingCorrectionRadians = normalizeLocalizationHeading(
    integrated.pose.headingRadians - input.odometry.pose.headingRadians
  );

  return {
    state: {
      isValid: true,
      status: imuEval.usable ? "fused" : "encoder-only",
      imuStatus: imuEval.imuStatus,
      imuUsed: imuEval.usable,
      imuSensorId: imuEval.sensorId,
      imuSensorName: imuEval.sensorName,
      pose: integrated.pose,
      continuousHeadingRadians: integrated.continuousHeadingRadians,
      velocity: {
        linearVelocityMps: cleanZero(linearVelMps),
        angularVelocityRadPerSec: cleanZero(fusedAngularVel),
      },
      traveledDistanceMeters: cleanZero(
        state.traveledDistanceMeters + Math.abs(deltaLinearMeters)
      ),
      diagnostics: buildDiagnostics({
        encoderHeadingRadians: input.odometry.pose.headingRadians,
        rawImuHeadingRadians: imuEval.rawHeadingRadians,
        compensatedImuHeadingRadians: imuEval.compensatedHeadingRadians,
        imuMountYawOffsetRadians: imuEval.mountYawOffsetRadians,
        headingCorrectionRadians,
        appliedImuAlpha: appliedAlpha,
        appliedYawRateWeight,
        imuYawRateRadPerSec: imuEval.yawRateRadPerSec,
        encoderAngularVelocityRadPerSec:
          input.odometry.velocity.angularVelocityRadPerSec,
      }),
      updateCount: state.updateCount + 1,
      timestampSeconds: safeTimestamp,
      warnings,
    },
    baseline: nextImuBaseline,
  };
}

/**
 * Projects fused SensorFusionLocalizationState onto the DifferentialDriveOdometryState
 * shape consumed by closed-loop motion, waypoint navigation, and obstacle avoidance
 * controllers without altering the underlying raw encoder odometry tracker.
 */
export function projectLocalizationAsOdometryFeedback(
  odometry: DifferentialDriveOdometryState,
  localization: SensorFusionLocalizationState
): DifferentialDriveOdometryState {
  if (!localization.isValid) {
    const mappedStatus: OdometryStatus =
      localization.status === "invalid-geometry"
        ? "invalid-geometry"
        : localization.status === "unavailable-electrical-fault"
          ? "unavailable-electrical-fault"
          : localization.status === "unavailable-unpowered"
            ? "unavailable-unpowered"
            : "unavailable-encoders";
    return {
      ...odometry,
      isValid: false,
      status: mappedStatus,
      velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
      warnings: Array.from(new Set([...odometry.warnings, ...localization.warnings])),
      error: localization.error ?? odometry.error,
    };
  }

  if (localization.status === "uninitialized" || !odometry.isValid) {
    return odometry;
  }

  return {
    ...odometry,
    pose: localization.pose,
    velocity: localization.velocity,
    warnings: Array.from(new Set([...odometry.warnings, ...localization.warnings])),
  };
}

/**
 * Stateful deterministic complementary IMU + encoder localization tracker.
 */
export class SensorFusionLocalizationTracker {
  private state: SensorFusionLocalizationState;
  private baseline: LocalizationBaseline;
  private options?: LocalizationFusionOptions;

  constructor(
    initial?: Parameters<typeof createInitialLocalizationSession>[0]
  ) {
    this.options = initial?.fusionOptions;
    const session = createInitialLocalizationSession(initial);
    this.state = session.state;
    this.baseline = session.baseline;
  }

  getState(): SensorFusionLocalizationState {
    return this.state;
  }

  captureSnapshot(): {
    readonly state: SensorFusionLocalizationState;
    readonly baseline: LocalizationBaseline;
  } {
    return {
      state: structuredClone(this.state),
      baseline: structuredClone(this.baseline),
    };
  }

  restoreSnapshot(snapshot: {
    readonly state: SensorFusionLocalizationState;
    readonly baseline: LocalizationBaseline;
  }): void {
    this.state = structuredClone(snapshot.state);
    this.baseline = structuredClone(snapshot.baseline);
  }

  getOptions(): LocalizationFusionOptions | undefined {
    return this.options;
  }

  configure(options?: LocalizationFusionOptions): SensorFusionLocalizationState {
    this.options = options;
    const validation = resolveFusionConfig(options);
    if (!validation.isValid) {
      this.state = {
        ...this.state,
        isValid: false,
        status: "invalid-readings",
        error: validation.error,
      };
    }
    return this.state;
  }

  reset(
    options?: Parameters<typeof createInitialLocalizationSession>[0]
  ): SensorFusionLocalizationState {
    if (options && "fusionOptions" in options) {
      this.options = options.fusionOptions;
    }
    const session = createInitialLocalizationSession({
      ...options,
      fusionOptions: options?.fusionOptions ?? this.options,
    });
    this.state = session.state;
    this.baseline = session.baseline;
    return this.state;
  }

  update(
    input: LocalizationStepInput,
    optionsOverride?: LocalizationFusionOptions
  ): SensorFusionLocalizationState {
    const res = stepSensorFusionLocalization({
      state: this.state,
      baseline: this.baseline,
      input,
      options: optionsOverride ?? this.options,
    });
    this.state = res.state;
    this.baseline = res.baseline;
    return this.state;
  }
}
