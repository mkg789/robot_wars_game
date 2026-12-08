import { resolveSurfaceAtPoint } from "../../features/simulation/logic/arenaModel";
import { DEFAULT_GROUND_SURFACE } from "../../features/simulation/logic/surfaceModel";
import type { ArenaBarrier, ArenaConfig } from "../../features/simulation/types/arena.types";
import type { SimulationRobotConfig, SimulationState } from "../../features/simulation/types/simulation.types";
import type {
  EncoderAccumulatorState,
  EncoderData,
  ImuData,
  IrProximityData,
  LineSensorData,
  SensorDescriptor,
  SensorReadResult,
  SupportedSensorKind,
} from "../../features/programming/types/sensor.types";

export const RAD_TO_DEG = 180 / Math.PI;
export const TWO_PI = Math.PI * 2;
export const DEFAULT_ENCODER_TICKS_PER_REV = 360;
export const DEFAULT_IR_THRESHOLD_METERS = 0.35;

export function intersectRayWithBarrier(
  originX: number,
  originZ: number,
  dirX: number,
  dirZ: number,
  barrier: ArenaBarrier
): number | null {
  const rot = barrier.rotationRadians ?? 0;
  const cos = Math.cos(-rot);
  const sin = Math.sin(-rot);

  const relX = originX - barrier.position.x;
  const relZ = originZ - barrier.position.z;

  const localOx = relX * cos - relZ * sin;
  const localOz = relX * sin + relZ * cos;
  const localDx = dirX * cos - dirZ * sin;
  const localDz = dirX * sin + dirZ * cos;

  const halfX = barrier.sizeX / 2;
  const halfZ = barrier.sizeZ / 2;

  let tMin = 0;
  let tMax = Number.POSITIVE_INFINITY;

  if (Math.abs(localDx) < 1e-12) {
    if (localOx < -halfX || localOx > halfX) return null;
  } else {
    const inv = 1 / localDx;
    let t1 = (-halfX - localOx) * inv;
    let t2 = (halfX - localOx) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(localDz) < 1e-12) {
    if (localOz < -halfZ || localOz > halfZ) return null;
  } else {
    const inv = 1 / localDz;
    let t1 = (-halfZ - localOz) * inv;
    let t2 = (halfZ - localOz) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 ? tMin : null;
}

export function resolveSensorWorldPose(
  sensor: SensorDescriptor,
  simState: SimulationState
): {
  readonly worldX: number;
  readonly worldZ: number;
  readonly dirX: number;
  readonly dirZ: number;
} {
  const cosH = Math.cos(simState.headingRadians);
  const sinH = Math.sin(simState.headingRadians);
  const worldX =
    simState.xMeters +
    sensor.localMountOffset.x * cosH -
    sensor.localMountOffset.z * sinH;
  const worldZ =
    simState.zMeters +
    sensor.localMountOffset.x * sinH +
    sensor.localMountOffset.z * cosH;

  const worldYaw = simState.headingRadians + sensor.mountYawOffsetRadians;
  return {
    worldX,
    worldZ,
    dirX: Math.cos(worldYaw),
    dirZ: Math.sin(worldYaw),
  };
}

export function raycastNearestObstacle(params: {
  readonly originX: number;
  readonly originZ: number;
  readonly dirX: number;
  readonly dirZ: number;
  readonly arena: ArenaConfig;
  readonly maxRangeMeters: number;
}): { readonly distanceMeters: number | null; readonly hitBarrierId: string | null } {
  const { originX, originZ, dirX, dirZ, arena, maxRangeMeters } = params;
  const obstacles: readonly ArenaBarrier[] = [
    ...arena.barriers,
    ...arena.boundary.perimeterWalls,
  ];

  let nearestDist: number | null = null;
  let nearestId: string | null = null;

  for (const barrier of obstacles) {
    const hitT = intersectRayWithBarrier(originX, originZ, dirX, dirZ, barrier);
    if (
      hitT !== null &&
      hitT <= maxRangeMeters &&
      (nearestDist === null || hitT < nearestDist)
    ) {
      nearestDist = hitT;
      nearestId = barrier.id;
    }
  }

  return {
    distanceMeters: nearestDist,
    hitBarrierId: nearestId,
  };
}

export function makeSensorUnavailableResult<T>(params: {
  readonly sensorKind: SupportedSensorKind;
  readonly descriptor: SensorDescriptor | null;
  readonly timestampSeconds: number;
  readonly reason: string;
}): SensorReadResult<T> {
  return {
    ok: false,
    status: params.descriptor?.availability ?? "not-installed",
    sensorId: params.descriptor?.sensorId ?? null,
    sensorName: params.descriptor?.name ?? null,
    sensorKind: params.sensorKind,
    timestampSeconds: params.timestampSeconds,
    reason: params.reason,
    assumptions: params.descriptor?.assumptions ?? [],
    data: null,
  };
}

export function computeDistanceSensorReading(params: {
  readonly descriptor: SensorDescriptor;
  readonly simState: SimulationState;
  readonly arena: ArenaConfig;
  readonly minRangeMeters: number;
  readonly maxRangeMeters: number;
}) {
  const { descriptor, simState, arena, minRangeMeters, maxRangeMeters } = params;
  const pose = resolveSensorWorldPose(descriptor, simState);
  const ray = raycastNearestObstacle({
    originX: pose.worldX,
    originZ: pose.worldZ,
    dirX: pose.dirX,
    dirZ: pose.dirZ,
    arena,
    maxRangeMeters,
  });

  const measuredMeters =
    ray.distanceMeters !== null
      ? Math.max(minRangeMeters, Number(ray.distanceMeters.toFixed(4)))
      : maxRangeMeters;

  return {
    ok: true,
    status: "ready" as const,
    sensorId: descriptor.sensorId,
    sensorName: descriptor.name,
    sensorKind: descriptor.sensorKind,
    timestampSeconds: simState.timeSeconds,
    assumptions: [
      ...descriptor.assumptions,
      `Ideal thin-ray 2D X-Z projection (${minRangeMeters * 100}cm–${maxRangeMeters}m range); beam cone dispersion and acoustic surface absorption omitted.`,
    ],
    data: {
      distanceMeters: measuredMeters,
      distanceCm: Number((measuredMeters * 100).toFixed(2)),
      inRange: ray.distanceMeters !== null,
      minRangeMeters,
      maxRangeMeters,
      hitBarrierId: ray.hitBarrierId,
    },
  };
}

export function computeIrProximityReading(params: {
  readonly descriptor: SensorDescriptor;
  readonly simState: SimulationState;
  readonly arena: ArenaConfig;
  readonly thresholdMeters?: number;
}): SensorReadResult<IrProximityData> {
  const {
    descriptor,
    simState,
    arena,
    thresholdMeters = DEFAULT_IR_THRESHOLD_METERS,
  } = params;
  const pose = resolveSensorWorldPose(descriptor, simState);
  const ray = raycastNearestObstacle({
    originX: pose.worldX,
    originZ: pose.worldZ,
    dirX: pose.dirX,
    dirZ: pose.dirZ,
    arena,
    maxRangeMeters: thresholdMeters,
  });

  const detected = ray.distanceMeters !== null;
  const normalizedStrength =
    ray.distanceMeters !== null
      ? Number(
          Math.max(0, Math.min(1, 1 - ray.distanceMeters / thresholdMeters)).toFixed(3)
        )
      : 0;

  return {
    ok: true,
    status: "ready",
    sensorId: descriptor.sensorId,
    sensorName: descriptor.name,
    sensorKind: "ir-proximity",
    timestampSeconds: simState.timeSeconds,
    assumptions: [
      ...descriptor.assumptions,
      `Simplified IR proximity threshold assumed at ${(thresholdMeters * 100).toFixed(0)} cm; ambient IR interference and target albedo omitted.`,
    ],
    data: {
      detected,
      distanceMeters:
        ray.distanceMeters !== null ? Number(ray.distanceMeters.toFixed(4)) : null,
      thresholdMeters,
      normalizedStrength,
      hitBarrierId: ray.hitBarrierId,
    },
  };
}

function isSurfaceDarkOrLineZone(
  surfaceId: string,
  surfaceName: string,
  fallbackId: string
): boolean {
  const lower = `${surfaceId} ${surfaceName}`.toLowerCase();
  if (
    lower.includes("line") ||
    lower.includes("track") ||
    lower.includes("tape") ||
    lower.includes("marking")
  ) {
    return true;
  }
  return surfaceId !== fallbackId;
}

export function computeLineSensorReading(params: {
  readonly descriptor: SensorDescriptor;
  readonly simState: SimulationState;
  readonly arena: ArenaConfig;
  readonly channelCount?: number;
}): SensorReadResult<LineSensorData> {
  const { descriptor, simState, arena, channelCount = 5 } = params;
  const cosH = Math.cos(simState.headingRadians);
  const sinH = Math.sin(simState.headingRadians);
  const sensorYaw = simState.headingRadians + descriptor.mountYawOffsetRadians;
  const cosS = Math.cos(sensorYaw);
  const sinS = Math.sin(sensorYaw);
  const fallbackSurfaceId =
    typeof arena.fallbackSurface === "string"
      ? arena.fallbackSurface
      : arena.fallbackSurface?.id ?? DEFAULT_GROUND_SURFACE.id;

  const centerX =
    simState.xMeters +
    descriptor.localMountOffset.x * cosH -
    descriptor.localMountOffset.z * sinH;
  const centerZ =
    simState.zMeters +
    descriptor.localMountOffset.x * sinH +
    descriptor.localMountOffset.z * cosH;

  const halfSpan = Math.min(0.12, descriptor.spanWidthMeters) * 0.5;
  const channels: boolean[] = [];
  const activePositions: number[] = [];

  for (let i = 0; i < channelCount; i++) {
    const frac = 1 - (2 * i) / (channelCount - 1);
    const offset = frac * halfSpan;
    const sampleX = centerX - offset * sinS;
    const sampleZ = centerZ + offset * cosS;
    const surf = resolveSurfaceAtPoint(arena, sampleX, sampleZ);
    const hit = isSurfaceDarkOrLineZone(surf.id, surf.name, fallbackSurfaceId);
    channels.push(hit);
    if (hit) activePositions.push(frac);
  }

  const centerSurface = resolveSurfaceAtPoint(arena, centerX, centerZ);
  const detected = channels.some(Boolean);
  const lineOffsetNormalized =
    activePositions.length > 0
      ? Number(
          (
            activePositions.reduce((a, b) => a + b, 0) / activePositions.length
          ).toFixed(3)
        )
      : null;

  return {
    ok: true,
    status: "ready",
    sensorId: descriptor.sensorId,
    sensorName: descriptor.name,
    sensorKind: "line-sensor",
    timestampSeconds: simState.timeSeconds,
    assumptions: [
      ...descriptor.assumptions,
      "Minimal deterministic line model queries arena surface zones across 5 lateral sensor offsets; line detection triggers on distinct non-fallback zones or named line/track/marking zones.",
    ],
    data: {
      detected,
      surfaceId: centerSurface.id,
      surfaceName: centerSurface.name,
      channels,
      lineOffsetNormalized,
    },
  };
}

export function computeImuReading(params: {
  readonly descriptor: SensorDescriptor;
  readonly simState: SimulationState;
}): SensorReadResult<ImuData> {
  const { descriptor, simState } = params;
  const isGyroOnly = descriptor.sensorKind === "gyroscope";
  const isAccelOnly = descriptor.sensorKind === "accelerometer";
  const centripetalLatAccel =
    simState.longitudinalVelocityMps * simState.yawRateRadPerSec;

  const rawHeading = simState.headingRadians + descriptor.mountYawOffsetRadians;
  let wrappedHeading = rawHeading % TWO_PI;
  if (wrappedHeading > Math.PI) {
    wrappedHeading -= TWO_PI;
  } else if (wrappedHeading <= -Math.PI) {
    wrappedHeading += TWO_PI;
  }
  if (Object.is(wrappedHeading, -0)) {
    wrappedHeading = 0;
  }
  const headingRadians = isAccelOnly ? 0 : wrappedHeading;

  return {
    ok: true,
    status: "ready",
    sensorId: descriptor.sensorId,
    sensorName: descriptor.name,
    sensorKind: descriptor.sensorKind,
    timestampSeconds: simState.timeSeconds,
    assumptions: [
      ...descriptor.assumptions,
      "Planar 2D X-Z IMU model derives noise-free yaw (incorporating mounting yaw offset), yaw-rate, longitudinal acceleration, and centripetal lateral acceleration from SimulationState (pitch/roll fixed at 0).",
    ],
    data: {
      headingRadians,
      headingDegrees: headingRadians * RAD_TO_DEG,
      yawRateRadPerSec: isAccelOnly ? 0 : simState.yawRateRadPerSec,
      yawRateDegPerSec: isAccelOnly ? 0 : simState.yawRateRadPerSec * RAD_TO_DEG,
      longitudinalAccelerationMps2: isGyroOnly
        ? 0
        : simState.longitudinalAccelerationMps2,
      lateralAccelerationMps2: isGyroOnly ? 0 : Number(centripetalLatAccel.toFixed(4)),
      angularAccelerationRadPerSec2: isAccelOnly
        ? 0
        : simState.angularAccelerationRadPerSec2,
    },
  };
}

export function computeEncoderReading(params: {
  readonly descriptor: SensorDescriptor;
  readonly robotConfig: SimulationRobotConfig;
  readonly simState: SimulationState;
  readonly accumulator: EncoderAccumulatorState;
  readonly side: "left" | "right" | "average";
  readonly ticksPerRevolution?: number;
}): SensorReadResult<EncoderData> {
  const {
    descriptor,
    simState,
    accumulator,
    side,
    ticksPerRevolution = DEFAULT_ENCODER_TICKS_PER_REV,
  } = params;

  const radians =
    side === "left"
      ? accumulator.leftRadians
      : side === "right"
        ? accumulator.rightRadians
        : (accumulator.leftRadians + accumulator.rightRadians) * 0.5;
  const omega =
    side === "left"
      ? simState.leftWheelAngularVelocityRadPerSec
      : side === "right"
        ? simState.rightWheelAngularVelocityRadPerSec
        : (simState.leftWheelAngularVelocityRadPerSec +
            simState.rightWheelAngularVelocityRadPerSec) *
          0.5;
  const linearSpeedMps =
    side === "left"
      ? simState.leftWheelLinearSurfaceSpeedMps
      : side === "right"
        ? simState.rightWheelLinearSurfaceSpeedMps
        : (simState.leftWheelLinearSurfaceSpeedMps +
            simState.rightWheelLinearSurfaceSpeedMps) *
          0.5;
  const distanceMeters =
    side === "left"
      ? accumulator.leftDistanceMeters
      : side === "right"
        ? accumulator.rightDistanceMeters
        : (accumulator.leftDistanceMeters + accumulator.rightDistanceMeters) * 0.5;

  const revolutions = radians / TWO_PI;
  const ticks = Math.round(revolutions * ticksPerRevolution);

  return {
    ok: true,
    status: "ready",
    sensorId: descriptor.sensorId,
    sensorName: descriptor.name,
    sensorKind: "encoder",
    timestampSeconds: simState.timeSeconds,
    assumptions: [
      ...descriptor.assumptions,
      `Nominal quadrature encoder resolution assumed at ${ticksPerRevolution} ticks per wheel revolution driven directly by drivetrain wheel kinematics.`,
    ],
    data: {
      side,
      ticks,
      revolutions: Number(revolutions.toFixed(4)),
      angularVelocityRadPerSec: Number(omega.toFixed(4)),
      linearSpeedMps: Number(linearSpeedMps.toFixed(4)),
      distanceMeters: Number(distanceMeters.toFixed(4)),
      ticksPerRevolution,
    },
  };
}
