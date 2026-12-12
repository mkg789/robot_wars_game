import type { SensorAvailabilityStatus } from "../../programming/types/sensor.types";
import type { ArenaConfig } from "./arena.types";
import type {
  DriverThermalRuntimeState,
  RuntimeElectricalState,
} from "./simulation.types";

/**
 * Lifecycle states for an interactive simulation world session.
 */
export type SimulationLifecycleStatus =
  | "ready"
  | "running"
  | "paused"
  | "error";

/**
 * High-level operational state driving arena perimeter status lighting.
 */
export type ArenaOperationalState =
  | "idle"
  | "armed"
  | "running"
  | "fault";

/**
 * Supported spatial sensor beam visualizations.
 */
export type SensorBeamKind =
  | "ultrasonic"
  | "tof-distance"
  | "ir-proximity";

/**
 * Spatial ray/cone telemetry for a mounted distance or proximity sensor.
 */
export interface SensorBeamSnapshot {
  readonly sensorId: string;
  readonly name: string;
  readonly kind: SensorBeamKind;
  readonly localOrigin: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  readonly localYawOffsetRadians: number;
  readonly coneHalfAngleRadians: number;
  readonly minRangeMeters: number;
  readonly maxRangeMeters: number;
  readonly measuredDistanceMeters: number | null;
  readonly thresholdMeters: number;
  readonly detected: boolean;
  readonly inRange: boolean;
  readonly availability: SensorAvailabilityStatus;
  readonly hitBarrierId: string | null;
}

/**
 * Per-wheel contact, slip, and speed telemetry used for tread/skid visualization and HUD inspection.
 */
export interface WheelContactTelemetry {
  readonly wheelId: string;
  readonly side: "left" | "right";
  readonly radiusM: number;
  readonly widthM: number;
  readonly localX: number;
  readonly localZ: number;
  readonly worldX: number;
  readonly worldZ: number;
  readonly slipRatio: number;
  readonly angularVelocityRadPerSec: number;
  readonly linearSurfaceSpeedMps: number;
  readonly normalLoadN: number;
}

export type BatteryHealthBand = "good" | "low" | "critical" | "cutoff";

/**
 * Compact status LED indicators mapped onto the 3D robot boards & chassis.
 */
export interface RobotDiegeticTelemetry {
  readonly batteryHealth: BatteryHealthBand;
  readonly autonomousMode: boolean;
  readonly motorStall: boolean;
  readonly wiringFault: boolean;
  readonly isStopped: boolean;
}

/**
 * 2D planar waypoint coordinate in arena X-Z space (meters).
 */
export interface SimulationWaypointMarker {
  readonly xMeters: number;
  readonly zMeters: number;
}

/**
 * Discrete collision impact impulse snapshot for directional sparks & camera shake.
 */
export interface SimulationImpactEvent {
  readonly stepCount: number;
  readonly timeSeconds: number;
  readonly worldX: number;
  readonly worldZ: number;
  readonly normalX: number;
  readonly normalZ: number;
  readonly normalImpulseNs: number;
  readonly barrierIds: readonly string[];
}

/**
 * Normalized directional drive control flags (WASD / Arrow keys / directional buttons).
 */
export interface SimulationDriveControls {
  readonly forward: boolean;
  readonly reverse: boolean;
  readonly left: boolean;
  readonly right: boolean;
}

/**
 * Read-only collision indicator snapshot derived from CollisionResponseResult.
 */
export interface SimulationCollisionSnapshot {
  readonly hasCollision: boolean;
  readonly contactCount: number;
  readonly collidedBarrierIds: readonly string[];
  readonly totalNormalImpulseNs: number;
  readonly maxPenetrationDepthM: number;
}

/**
 * Read-only live telemetry snapshot sourced strictly from simulation state and diagnostics.
 */
export interface SimulationTelemetrySnapshot {
  readonly lifecycleStatus: SimulationLifecycleStatus;
  readonly timeSeconds: number;
  readonly stepCount: number;
  readonly xMeters: number;
  readonly zMeters: number;
  readonly headingRadians: number;
  readonly headingDegrees: number;
  readonly longitudinalVelocityMps: number;
  readonly lateralVelocityMps: number;
  readonly yawRateRadPerSec: number;
  readonly yawRateDegPerSec: number;
  readonly longitudinalAccelerationMps2: number;
  readonly angularAccelerationRadPerSec2: number;
  readonly batteryTerminalVoltageV: number;
  readonly totalCurrentDrawA: number;
  readonly isBatteryCutoff: boolean;
  readonly electricalState?: RuntimeElectricalState;
  readonly collision: SimulationCollisionSnapshot;
}

/**
 * Lightweight planar pose & wheel speed snapshot consumed imperatively by the 3D viewport.
 */
export interface SimulationRenderPose {
  readonly xMeters: number;
  readonly zMeters: number;
  readonly headingRadians: number;
  readonly leftWheelAngularVelocityRadPerSec: number;
  readonly rightWheelAngularVelocityRadPerSec: number;
  readonly hasCollision: boolean;
  readonly collidedBarrierIds: readonly string[];
}

/**
 * Fixed-rate full simulation frame snapshot stored for timeline scrubbing, rewind, and ghost comparison.
 */
export interface SimulationFrameSnapshot {
  readonly frameIndex: number;
  readonly timeSeconds: number;
  readonly stepCount: number;
  readonly pose: SimulationRenderPose;
  readonly telemetry: SimulationTelemetrySnapshot;
  readonly leftWheelAngularVelocityRadPerSec: number;
  readonly rightWheelAngularVelocityRadPerSec: number;
  readonly leftWheelRpm: number;
  readonly rightWheelRpm: number;
  readonly wheelContacts: readonly WheelContactTelemetry[];
  readonly sensorBeams: readonly SensorBeamSnapshot[];
  readonly diegetic: RobotDiegeticTelemetry;
  readonly arenaOperationalState: ArenaOperationalState;
  readonly plannedWaypoints: readonly SimulationWaypointMarker[];
  readonly impactEvent: SimulationImpactEvent | null;
  readonly mAhConsumed: number;
  readonly usableCapacityMah: number | null;
  readonly remainingUsableMah: number | null;
  readonly rollingAverageCurrentA: number;
  readonly estimatedMinutesRemaining: number | null;
  readonly driverThermalStates: readonly DriverThermalRuntimeState[];
}

export type TestScenarioPresetId =
  | "slalom-course"
  | "wall-follow-stress-test"
  | "combat-box-1v1";

export type ScenarioPropKind =
  | "cone"
  | "push-block"
  | "ramp"
  | "low-grip-zone";

/**
 * Prebuilt test scenario layout combining validated ArenaConfig, suggested waypoints, and environment preset.
 */
export interface TestScenarioPreset {
  readonly id: TestScenarioPresetId;
  readonly name: string;
  readonly description: string;
  readonly suggestedWaypoints: readonly SimulationWaypointMarker[];
  readonly arena: ArenaConfig;
}
