import { hardwareRegistry } from "../../../hardware";
import {
  computeDistanceSensorReading,
  computeEncoderReading,
  computeImuReading,
  computeIrProximityReading,
  computeLineSensorReading,
  DEFAULT_ENCODER_TICKS_PER_REV,
  DEFAULT_IR_THRESHOLD_METERS,
  makeSensorUnavailableResult,
  raycastNearestObstacle,
  resolveSensorWorldPose,
} from "../../../hardware/shared/sensorMath";
import type { ArenaConfig } from "../../simulation/types/arena.types";
import type { SimulationRobotConfig, SimulationState } from "../../simulation/types/simulation.types";
import type { DistanceSensorObservation } from "../types/control.types";
import type {
  EncoderAccumulatorState,
  EncoderData,
  ImuData,
  IrProximityData,
  LineSensorData,
  RobotSensorsSnapshot,
  SensorDescriptor,
  SensorReadResult,
  SupportedSensorKind,
  UltrasonicDistanceData,
} from "../types/sensor.types";

export { raycastNearestObstacle, resolveSensorWorldPose };

function findSensorByKindOrId(
  descriptors: readonly SensorDescriptor[],
  kinds: readonly SupportedSensorKind[],
  sensorId?: string
): { descriptor: SensorDescriptor | null; error?: string } {
  if (sensorId) {
    const match = descriptors.find((d) => d.sensorId === sensorId);
    if (!match) {
      return {
        descriptor: null,
        error: `Sensor "${sensorId}" is not installed on this robot.`,
      };
    }
    if (!kinds.includes(match.sensorKind)) {
      return {
        descriptor: match,
        error: `Sensor "${match.name}" (${match.sensorKind}) does not match requested sensor type (${kinds.join("/")}).`,
      };
    }
    return { descriptor: match };
  }

  const firstReady = descriptors.find(
    (d) => kinds.includes(d.sensorKind) && d.availability === "ready"
  );
  const firstAny = firstReady ?? descriptors.find((d) => kinds.includes(d.sensorKind));
  if (!firstAny) {
    return {
      descriptor: null,
      error: `No installed sensor of type ${kinds.join("/")} found on robot.`,
    };
  }
  return { descriptor: firstAny };
}

export function simulateDistanceSensor(params: {
  readonly descriptors: readonly SensorDescriptor[];
  readonly simState: SimulationState;
  readonly arena: ArenaConfig;
  readonly sensorId?: string;
}): SensorReadResult<UltrasonicDistanceData> {
  const { descriptors, simState, arena, sensorId } = params;
  const { descriptor, error } = findSensorByKindOrId(
    descriptors,
    ["ultrasonic", "tof-distance"],
    sensorId
  );

  if (!descriptor || error) {
    return makeSensorUnavailableResult({
      sensorKind: descriptor?.sensorKind ?? "ultrasonic",
      descriptor,
      timestampSeconds: simState.timeSeconds,
      reason: error ?? "No distance sensor installed.",
    });
  }

  if (descriptor.availability !== "ready") {
    return makeSensorUnavailableResult({
      sensorKind: descriptor.sensorKind,
      descriptor,
      timestampSeconds: simState.timeSeconds,
      reason:
        descriptor.availabilityReason ??
        `Sensor unavailable (${descriptor.availability}).`,
    });
  }

  const mod = descriptor.catalogueId
    ? hardwareRegistry.get(descriptor.catalogueId)
    : undefined;
  if (mod?.logic.sensorBehavior?.simulateDistance) {
    return mod.logic.sensorBehavior.simulateDistance({
      descriptor,
      simState,
      arena,
    });
  }

  const isTof = descriptor.sensorKind === "tof-distance";
  return computeDistanceSensorReading({
    descriptor,
    simState,
    arena,
    minRangeMeters: isTof ? 0.03 : 0.02,
    maxRangeMeters: isTof ? 2.0 : 4.0,
  });
}

export function simulateIrProximitySensor(params: {
  readonly descriptors: readonly SensorDescriptor[];
  readonly simState: SimulationState;
  readonly arena: ArenaConfig;
  readonly sensorId?: string;
}): SensorReadResult<IrProximityData> {
  const { descriptors, simState, arena, sensorId } = params;
  const { descriptor, error } = findSensorByKindOrId(
    descriptors,
    ["ir-proximity"],
    sensorId
  );

  if (!descriptor || error) {
    return makeSensorUnavailableResult({
      sensorKind: "ir-proximity",
      descriptor,
      timestampSeconds: simState.timeSeconds,
      reason: error ?? "No IR proximity sensor installed.",
    });
  }

  if (descriptor.availability !== "ready") {
    return makeSensorUnavailableResult({
      sensorKind: "ir-proximity",
      descriptor,
      timestampSeconds: simState.timeSeconds,
      reason:
        descriptor.availabilityReason ??
        `IR sensor unavailable (${descriptor.availability}).`,
    });
  }

  const mod = descriptor.catalogueId
    ? hardwareRegistry.get(descriptor.catalogueId)
    : undefined;
  if (mod?.logic.sensorBehavior?.simulateIr) {
    return mod.logic.sensorBehavior.simulateIr({
      descriptor,
      simState,
      arena,
    });
  }

  return computeIrProximityReading({
    descriptor,
    simState,
    arena,
    thresholdMeters: DEFAULT_IR_THRESHOLD_METERS,
  });
}

export function simulateLineSensor(params: {
  readonly descriptors: readonly SensorDescriptor[];
  readonly simState: SimulationState;
  readonly arena: ArenaConfig;
  readonly sensorId?: string;
}): SensorReadResult<LineSensorData> {
  const { descriptors, simState, arena, sensorId } = params;
  const { descriptor, error } = findSensorByKindOrId(
    descriptors,
    ["line-sensor"],
    sensorId
  );

  if (!descriptor || error) {
    return makeSensorUnavailableResult({
      sensorKind: "line-sensor",
      descriptor,
      timestampSeconds: simState.timeSeconds,
      reason: error ?? "No line sensor installed.",
    });
  }

  if (descriptor.availability !== "ready") {
    return makeSensorUnavailableResult({
      sensorKind: "line-sensor",
      descriptor,
      timestampSeconds: simState.timeSeconds,
      reason:
        descriptor.availabilityReason ??
        `Line sensor unavailable (${descriptor.availability}).`,
    });
  }

  const mod = descriptor.catalogueId
    ? hardwareRegistry.get(descriptor.catalogueId)
    : undefined;
  if (mod?.logic.sensorBehavior?.simulateLine) {
    return mod.logic.sensorBehavior.simulateLine({
      descriptor,
      simState,
      arena,
    });
  }

  return computeLineSensorReading({
    descriptor,
    simState,
    arena,
    channelCount: 5,
  });
}

export function simulateImuSensor(params: {
  readonly descriptors: readonly SensorDescriptor[];
  readonly simState: SimulationState;
  readonly sensorId?: string;
}): SensorReadResult<ImuData> {
  const { descriptors, simState, sensorId } = params;
  const { descriptor, error } = findSensorByKindOrId(
    descriptors,
    ["imu", "accelerometer", "gyroscope"],
    sensorId
  );

  if (!descriptor || error) {
    return makeSensorUnavailableResult({
      sensorKind: descriptor?.sensorKind ?? "imu",
      descriptor,
      timestampSeconds: simState.timeSeconds,
      reason: error ?? "No IMU / inertial sensor installed.",
    });
  }

  if (descriptor.availability !== "ready") {
    return makeSensorUnavailableResult({
      sensorKind: descriptor.sensorKind,
      descriptor,
      timestampSeconds: simState.timeSeconds,
      reason:
        descriptor.availabilityReason ??
        `IMU unavailable (${descriptor.availability}).`,
    });
  }

  const mod = descriptor.catalogueId
    ? hardwareRegistry.get(descriptor.catalogueId)
    : undefined;
  if (mod?.logic.sensorBehavior?.simulateImu) {
    return mod.logic.sensorBehavior.simulateImu({
      descriptor,
      simState,
    });
  }

  return computeImuReading({ descriptor, simState });
}

export function simulateEncoderSensor(params: {
  readonly descriptors: readonly SensorDescriptor[];
  readonly robotConfig: SimulationRobotConfig;
  readonly simState: SimulationState;
  readonly accumulator: EncoderAccumulatorState;
  readonly sideOrSensorId?: "left" | "right" | "average" | string;
}): SensorReadResult<EncoderData> {
  const {
    descriptors,
    robotConfig,
    simState,
    accumulator,
    sideOrSensorId = "average",
  } = params;

  const isSideKeyword =
    sideOrSensorId === "left" ||
    sideOrSensorId === "right" ||
    sideOrSensorId === "average";

  const { descriptor, error } = findSensorByKindOrId(
    descriptors,
    ["encoder"],
    isSideKeyword ? undefined : sideOrSensorId
  );

  let resolvedDescriptor = descriptor;
  if (isSideKeyword && sideOrSensorId !== "average") {
    const encoderList = descriptors.filter((d) => d.sensorKind === "encoder");
    const sideMatch = encoderList.find((d) =>
      sideOrSensorId === "left"
        ? d.localMountOffset.z >= 0
        : d.localMountOffset.z < 0
    );
    if (sideMatch) {
      resolvedDescriptor = sideMatch;
    }
  }

  if (!resolvedDescriptor || error) {
    return makeSensorUnavailableResult({
      sensorKind: "encoder",
      descriptor: resolvedDescriptor,
      timestampSeconds: simState.timeSeconds,
      reason: error ?? "No wheel encoder installed.",
    });
  }

  if (resolvedDescriptor.availability !== "ready") {
    return makeSensorUnavailableResult({
      sensorKind: "encoder",
      descriptor: resolvedDescriptor,
      timestampSeconds: simState.timeSeconds,
      reason:
        resolvedDescriptor.availabilityReason ??
        `Encoder unavailable (${resolvedDescriptor.availability}).`,
    });
  }

  const resolvedSide: "left" | "right" | "average" = isSideKeyword
    ? sideOrSensorId
    : resolvedDescriptor.localMountOffset.z > 0.01
      ? "left"
      : resolvedDescriptor.localMountOffset.z < -0.01
        ? "right"
        : "average";

  const mod = resolvedDescriptor.catalogueId
    ? hardwareRegistry.get(resolvedDescriptor.catalogueId)
    : undefined;
  if (mod?.logic.sensorBehavior?.simulateEncoder) {
    return mod.logic.sensorBehavior.simulateEncoder({
      descriptor: resolvedDescriptor,
      robotConfig,
      simState,
      accumulator,
      side: resolvedSide,
    });
  }

  return computeEncoderReading({
    descriptor: resolvedDescriptor,
    robotConfig,
    simState,
    accumulator,
    side: resolvedSide,
    ticksPerRevolution: DEFAULT_ENCODER_TICKS_PER_REV,
  });
}

export function buildRobotSensorsSnapshot(params: {
  readonly descriptors: readonly SensorDescriptor[];
  readonly robotConfig: SimulationRobotConfig;
  readonly simState: SimulationState;
  readonly arena: ArenaConfig;
  readonly accumulator: EncoderAccumulatorState;
}): RobotSensorsSnapshot {
  const { descriptors, robotConfig, simState, arena, accumulator } = params;
  return {
    installedSensors: descriptors,
    ultrasonic: simulateDistanceSensor({ descriptors, simState, arena }),
    proximity: simulateIrProximitySensor({ descriptors, simState, arena }),
    lineSensor: simulateLineSensor({ descriptors, simState, arena }),
    imu: simulateImuSensor({ descriptors, simState }),
    leftEncoder: simulateEncoderSensor({
      descriptors,
      robotConfig,
      simState,
      accumulator,
      sideOrSensorId: "left",
    }),
    rightEncoder: simulateEncoderSensor({
      descriptors,
      robotConfig,
      simState,
      accumulator,
      sideOrSensorId: "right",
    }),
  };
}

/**
 * Reads all installed ultrasonic and ToF distance sensors through simulateDistanceSensor,
 * preserving mount offsets, facing yaw, electrical readiness, and individual sensor status.
 */
export function readAllDistanceSensors(params: {
  readonly descriptors: readonly SensorDescriptor[];
  readonly simState: SimulationState;
  readonly arena: ArenaConfig;
}): readonly DistanceSensorObservation[] {
  const { descriptors, simState, arena } = params;
  const observations: DistanceSensorObservation[] = [];

  for (const descriptor of descriptors) {
    if (
      descriptor.sensorKind !== "ultrasonic" &&
      descriptor.sensorKind !== "tof-distance"
    ) {
      continue;
    }
    observations.push({
      sensorId: descriptor.sensorId,
      sensorName: descriptor.name,
      sensorKind: descriptor.sensorKind,
      localMountOffset: descriptor.localMountOffset,
      mountYawOffsetRadians: descriptor.mountYawOffsetRadians,
      reading: simulateDistanceSensor({
        descriptors,
        simState,
        arena,
        sensorId: descriptor.sensorId,
      }),
    });
  }

  return observations;
}
