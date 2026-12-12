/**
 * Canonical data contracts for dynamic drivetrain simulation in Robot Wars.
 *
 * NOTE: These are pure data contracts and interfaces for simulation configuration,
 * inputs, state representation, assumptions, and telemetry.
 * Completely decoupled from React, Three.js, DOM, and UI rendering.
 */

import type {
  DrivetrainSide,
  DrivetrainType,
} from "../../robot-builder/types/robot.types";
import type { ArenaConfig } from "./arena.types";
import type { CollisionDetectionOptions } from "./collision.types";
import type {
  CollisionResponseOptions,
  CollisionResponseResult,
} from "./collisionResponse.types";
import type { GroundSurface } from "./surface.types";
import type {
  BatteryCurrentWindowSample,
  SimulationAssumption,
  SimulationState,
} from "./simulationCore.types";

export * from "./surface.types";
export * from "./arena.types";
export * from "./collision.types";
export * from "./collisionResponse.types";
export * from "./simulationCore.types";

/**
 * Mechanical and electrical provenance metadata for a simulation component.
 */
export interface ComponentSimulationProvenance {
  readonly source: string;
  readonly verified: boolean;
  readonly notes?: string;
}

/**
 * Compiled simulation configuration for a drive motor.
 */
export interface MotorSimulationConfig {
  readonly motorId: string;
  readonly name: string;
  readonly side: DrivetrainSide;
  readonly slotIndex: number;
  /** Stall torque in canonical Newton-meters (N·m) */
  readonly stallTorqueNm: number;
  /** No-load rotational speed in revolutions per minute (RPM) */
  readonly noLoadRpm: number;
  /** No-load angular velocity in radians per second (rad/s) = (noLoadRpm * 2π) / 60 */
  readonly noLoadAngularVelocityRadPerSec: number;
  /** Nominal operating voltage in Volts (V), if specified */
  readonly nominalVoltageV?: number;
  /** Rated continuous current in Amperes (A), if specified */
  readonly ratedCurrentA?: number;
  /** Stall current in Amperes (A), if specified */
  readonly stallCurrentA?: number;
  /** No-load current in Amperes (A), if specified */
  readonly noLoadCurrentA?: number;
  /** Optional linked ElectricalComponentSpec or catalogue identifier */
  readonly electricalSpecId?: string;
  /** Provenance metadata describing specification source and verification */
  readonly provenance: ComponentSimulationProvenance;
}

/**
 * Compiled simulation configuration for a driven wheel.
 */
export interface WheelSimulationConfig {
  readonly wheelId: string;
  readonly name: string;
  readonly side: DrivetrainSide;
  readonly slotIndex: number;
  /** Outer rolling diameter in canonical meters (m) */
  readonly diameterM: number;
  /** Contact radius in canonical meters (m) = diameter / 2 */
  readonly radiusM: number;
  /** Axial width in canonical meters (m), if defined */
  readonly widthM?: number;
  /** Static tire friction coefficient against arena surface, if specified in engineering spec */
  readonly staticFrictionCoeff?: number;
  /** Estimated baseline static normal load in Newtons (N) from stability analysis */
  readonly normalLoadN?: number;
  /** Optional robot-frame planar position (x = forward, z = left) in canonical meters */
  readonly localPosition?: {
    readonly x: number;
    readonly z: number;
  };
  /** Provenance metadata describing geometric resolution source */
  readonly provenance: ComponentSimulationProvenance;
}

/**
 * Compiled simulation configuration for the robot battery power source.
 */
export interface BatterySimulationConfig {
  readonly batteryId: string;
  readonly name: string;
  readonly chemistry?: string;
  readonly cellCountS?: number;
  /** Nominal pack voltage in Volts (V) */
  readonly nominalVoltageV: number;
  /** Full charge pack voltage in Volts (V), if specified */
  readonly fullyChargedVoltageV?: number;
  /** Safe discharge floor cutoff voltage in Volts (V), if specified */
  readonly cutoffVoltageV?: number;
  /** Total pack capacity in milliampere-hours (mAh), if specified */
  readonly capacityMah?: number;
  /** Maximum continuous discharge current in Amperes (A), if specified */
  readonly maxContinuousDischargeA?: number;
  /** Peak/burst discharge current in Amperes (A), if specified */
  readonly peakDischargeA?: number;
  /** Internal pack resistance in Ohms (Ω), if specified */
  readonly internalResistanceOhm?: number;
  /** Provenance metadata describing battery data source */
  readonly provenance: ComponentSimulationProvenance;
}

/**
 * Summary of drivetrain configuration for simulation.
 */
export interface DrivetrainSimulationSummary {
  readonly type: DrivetrainType;
  readonly drivenWheelCount: number;
  readonly leftSlotCount: number;
  readonly rightSlotCount: number;
}

/**
 * Static normal load distribution baseline for simulation tire friction limits.
 */
export interface NormalLoadBaseline {
  readonly totalNormalForceN: number;
  readonly leftSideNormalForceN: number;
  readonly rightSideNormalForceN: number;
  readonly perWheelLoads: readonly {
    readonly wheelId: string;
    readonly normalForceN: number;
    readonly isDriven: boolean;
  }[];
}

/**
 * Compiled hardware switch state & downstream impact map for runtime simulation.
 */
export interface CompiledElectricalSwitch {
  readonly partId: string;
  readonly name: string;
  readonly defaultClosed: boolean;
  readonly affectsBatteryMain: boolean;
  readonly downstreamMotorIds: readonly string[];
  readonly downstreamPartIds: readonly string[];
}

/**
 * Compiled protection fuse metadata & downstream impact map for runtime overcurrent tripping.
 */
export interface CompiledElectricalFuse {
  readonly partId: string;
  readonly name: string;
  readonly ratedCurrentA: number;
  readonly initialTripped: boolean;
  readonly affectsBatteryMain: boolean;
  readonly downstreamMotorIds: readonly string[];
  readonly downstreamPartIds: readonly string[];
}

/**
 * Compiled voltage regulator / ESC BEC behavior for runtime dropout & current conservation.
 */
export interface CompiledElectricalRegulator {
  readonly partId: string;
  readonly name: string;
  readonly powerRole: "buck" | "boost" | "linear" | "bec";
  readonly outputNominalV: number;
  readonly inputMinV?: number;
  readonly inputMaxV?: number;
  readonly dropoutVoltageV?: number;
  readonly efficiency?: number;
  readonly maxOutputCurrentA?: number;
  readonly quiescentCurrentA: number;
  readonly seriesSwitchIds: readonly string[];
  readonly seriesFuseIds: readonly string[];
  readonly hasCompileFault: boolean;
}

/**
 * Compiled per-motor power-path descriptor bridging electrical topology into drivetrain physics.
 */
export interface CompiledMotorElectricalPath {
  readonly motorId: string;
  readonly hasElectricalPath: boolean;
  readonly canEnergize: boolean;
  readonly hasCompileFault: boolean;
  readonly faultReason?: string;
  readonly supplyKind: "unregulated-battery" | "regulated-rail" | "unpowered";
  readonly regulatedVoltageV?: number;
  readonly regulatorPartId?: string;
  readonly driverPartId?: string;
  readonly driverContinuousCurrentA?: number;
  readonly driverPeakCurrentA?: number;
  readonly seriesSwitchIds: readonly string[];
  readonly seriesFuseIds: readonly string[];
  readonly hasGroundReturn: boolean;
}

/**
 * Compiled steady non-motor load (controller, sensor, servo, etc.) on battery or regulated rail.
 */
export interface CompiledAuxiliaryLoad {
  readonly partId: string;
  readonly name: string;
  readonly nominalCurrentA: number;
  readonly supplyKind: "unregulated-battery" | "regulated-rail";
  readonly regulatedVoltageV?: number;
  readonly regulatorPartId?: string;
  readonly seriesSwitchIds: readonly string[];
  readonly seriesFuseIds: readonly string[];
}

/**
 * Compiled electrical system integration profile derived once from ElectricalConnection topology.
 */
export interface ElectricalSimulationProfile {
  readonly mode: "mechanical-only" | "electrical-connected";
  readonly auxiliaryLoadA: number;
  readonly hasUnknownAuxiliaryLoad: boolean;
  readonly auxiliaryLoads: readonly CompiledAuxiliaryLoad[];
  readonly switches: readonly CompiledElectricalSwitch[];
  readonly fuses: readonly CompiledElectricalFuse[];
  readonly regulators: readonly CompiledElectricalRegulator[];
  readonly motorPaths: readonly CompiledMotorElectricalPath[];
  readonly unmappedWarnings: readonly string[];
}

/**
 * Per-motor electrical telemetry & torque scaling override resolved each physics substep.
 */
export interface MotorRuntimeElectricalState {
  readonly motorId: string;
  readonly isPowered: boolean;
  readonly operatingVoltageV: number;
  readonly demandedCurrentA: number;
  readonly currentDrawA: number;
  readonly torqueScaleFactor: number;
  readonly isCurrentLimited: boolean;
  readonly faultReason?: string;
}

export interface DriverThermalRuntimeState {
  readonly driverPartId: string;
  readonly continuousCurrentA: number;
  readonly peakCurrentA?: number;
  readonly instantaneousCurrentA: number;
  /** Normalized I^2 * R thermal accumulation ratio (1.0 = steady continuous rating). */
  readonly thermalRatio: number;
  readonly estimatedTempC: number;
  readonly derateScaleFactor: number;
  readonly status: "normal" | "warning" | "derated";
}

/**
 * Runtime electrical snapshot stored in SimulationRunnerState & telemetry.
 */
export interface RuntimeElectricalState {
  readonly switchStates: Readonly<Record<string, boolean>>;
  readonly trippedFuseIds: readonly string[];
  readonly totalMotorCurrentA: number;
  readonly totalAuxiliaryCurrentA: number;
  readonly isBatteryDischargeLimited: boolean;
  readonly activeFaults: readonly string[];
  readonly motorStates: readonly MotorRuntimeElectricalState[];
  readonly driverThermalStates?: readonly DriverThermalRuntimeState[];
}

/**
 * Immutable compiled configuration of a robot ready for dynamic simulation.
 */
export interface SimulationRobotConfig {
  /** Total assembly mass in canonical kilograms (kg) */
  readonly totalMassKg: number;
  /** Center of mass coordinates in robot frame (m) */
  readonly centerOfMass: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  /** Body-frame yaw rotational moment of inertia (Iyy about vertical axis) in kg·m² */
  readonly yawInertiaKgM2: number;
  /** Lateral wheel track width between left and right driven wheel centers in meters (m) */
  readonly trackWidthM: number;
  /** Longitudinal wheelbase between front and rear axle centers in meters (m). Null for single-axle 2WD */
  readonly wheelbaseM: number | null;
  /** Drivetrain layout summary */
  readonly drivetrain: DrivetrainSimulationSummary;
  /** Compiled powered motor configurations */
  readonly motors: readonly MotorSimulationConfig[];
  /** Compiled driven wheel configurations */
  readonly wheels: readonly WheelSimulationConfig[];
  /** Primary battery specification */
  readonly battery: BatterySimulationConfig | null;
  /** Compiled electrical integration profile (optional; null/omitted in legacy mechanical-only runs) */
  readonly electrical?: ElectricalSimulationProfile | null;
  /** Baseline normal ground reactions from static stability analysis */
  readonly normalLoads: NormalLoadBaseline | null;
  /** Explicit simulation assumptions applied during compilation */
  readonly assumptions: readonly SimulationAssumption[];
  /** Overall validity of the compiled simulation configuration */
  readonly validity: "valid" | "marginal" | "invalid";
  /** Compilation warnings that did not prevent configuration creation */
  readonly warnings: readonly string[];
}

/**
 * Normalized driver throttle input for a 2D differential drive robot.
 */
export interface DrivetrainInput {
  /** Left drive group normalized command in range [-1.0 (reverse) to +1.0 (forward)] */
  readonly leftThrottle: number;
  /** Right drive group normalized command in range [-1.0 (reverse) to +1.0 (forward)] */
  readonly rightThrottle: number;
}

/**
 * Telemetry snapshot for UI recording, plotting, or logging.
 */
export interface TelemetryFrame {
  readonly timestamp: number;
  readonly timeSeconds: number;
  readonly x: number;
  readonly z: number;
  readonly headingDeg: number;
  readonly speedMps: number;
  readonly speedKmh: number;
  readonly yawRateDegPerSec: number;
  readonly accelerationG: number;
  readonly batteryVoltageV: number;
  readonly currentA: number;
  readonly powerWatts: number;
  readonly leftSlip: number;
  readonly rightSlip: number;
}

/**
 * Result contract returned by compileSimulationConfig.
 */
export interface SimulationConfigCompilationResult {
  readonly success: boolean;
  readonly config: SimulationRobotConfig | null;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly assumptions: readonly SimulationAssumption[];
}

/**
 * Diagnostic metrics for a single driven wheel during a simulation timestep.
 */
export interface WheelDynamicsDiagnostic {
  readonly wheelId: string;
  readonly side: DrivetrainSide;
  readonly slotIndex: number;
  readonly motorId: string;
  readonly motorTorqueNm: number;
  readonly motorAngularVelocityRadPerSec: number;
  readonly wheelAngularVelocityRadPerSec: number;
  readonly surfaceSpeedMps: number;
  readonly groundContactSpeedMps: number;
  readonly slipRatio: number;
  readonly normalForceN: number;
  readonly tractionLimitN: number;
  readonly groundForceN: number;
  readonly isTractionLimited: boolean;
  /** Resolved ground surface ID sampled at the wheel contact point */
  readonly surfaceId?: string;
  /** Effective static friction coefficient applied for this wheel */
  readonly effectiveFrictionCoeff?: number;
  /** World X-Z coordinates of the wheel contact point used for surface sampling */
  readonly contactWorldPosition?: {
    readonly x: number;
    readonly z: number;
  };
  /** Applied electrical supply voltage at this motor in Volts (V) */
  readonly operatingVoltageV?: number;
  /** Electrical current drawn by this motor in Amperes (A) */
  readonly electricalCurrentA?: number;
  /** Whether motor branch is electrically powered */
  readonly isElectricalPowered?: boolean;
  /** Whether motor torque/current is constrained by an upstream driver or battery discharge limit */
  readonly isCurrentLimited?: boolean;
  /** Explicit fault or interruption reason when motor lacks electrical power */
  readonly electricalFaultReason?: string;
}

/**
 * Diagnostic metrics output from the 2D drivetrain dynamics engine for a timestep.
 */
export interface DrivetrainDynamicsDiagnostics {
  readonly timestepSeconds: number;
  readonly leftDriveForceN: number;
  readonly rightDriveForceN: number;
  readonly netLongitudinalForceN: number;
  readonly netYawTorqueNm: number;
  readonly linearAccelerationMps2: number;
  readonly angularAccelerationRadPerSec2: number;
  readonly wheels: readonly WheelDynamicsDiagnostic[];
  readonly isTractionLimited: boolean;
  readonly leftThrottle: number;
  readonly rightThrottle: number;
  readonly slopeRadians?: number;
  readonly gradeForceN?: number;
}

/**
 * Result of a single dynamics simulation step.
 */
export interface DynamicsStepResult {
  readonly state: SimulationState;
  readonly diagnostics: DrivetrainDynamicsDiagnostics;
  readonly collisionResponse?: CollisionResponseResult;
}

/**
 * Configurable simulation options for battery dynamics.
 */
export interface BatterySimulationOptions {
  /**
   * Internal resistance of the battery pack in Ohms (Ω).
   * Default assumption for multi-cell LiPo packs: 0.025 Ω (25 mΩ).
   */
  readonly internalResistanceOhm?: number;
  /**
   * Open circuit voltage in Volts (V). If omitted, defaults to fullyChargedVoltageV or nominalVoltageV.
   */
  readonly openCircuitVoltageV?: number;
  /**
   * Cutoff voltage threshold in Volts (V). If omitted, defaults to battery.cutoffVoltageV or 0.8 * nominalVoltageV.
   */
  readonly cutoffVoltageV?: number;
  /**
   * Whether low-voltage cutoff is enabled (default: true).
   */
  readonly enableCutoff?: boolean;
  /**
   * Usable depth-of-discharge fraction of nominal battery capacity in (0, 1] (default: 0.80).
   */
  readonly usableDoDFactor?: number;
}

/**
 * Diagnostics output for battery dynamics during a simulation step.
 */
export interface BatteryDynamicsDiagnostics {
  readonly openCircuitVoltageV: number;
  readonly terminalVoltageV: number;
  readonly voltageSagV: number;
  readonly currentDrawA: number;
  readonly internalResistanceOhm: number;
  readonly isCutoff: boolean;
  readonly cutoffVoltageV: number;
  readonly nominalVoltageV: number;
  readonly totalMotorCurrentA?: number;
  readonly totalAuxiliaryCurrentA?: number;
  readonly isBatteryDischargeLimited?: boolean;
  readonly perMotorStates?: readonly MotorRuntimeElectricalState[];
  readonly trippedFuseIds?: readonly string[];
  readonly activeElectricalFaults?: readonly string[];
  readonly driverThermalStates?: readonly DriverThermalRuntimeState[];
  readonly assumptions: readonly SimulationAssumption[];
}

/**
 * Configuration options for the deterministic simulation runner.
 */
export interface SimulationRunnerOptions {
  /**
   * Fixed physics timestep in seconds.
   * Default: 1 / 120 s (~0.008333 s).
   */
  readonly fixedTimestepSeconds?: number;
  /**
   * Maximum physics sub-steps permitted in a single advance call to prevent spiral of death.
   * Default: 120 steps.
   */
  readonly maxSubSteps?: number;
  /**
   * Battery simulation options.
   */
  readonly battery?: BatterySimulationOptions;
  /**
   * Environmental ground surface for simulation.
   * Defaults to DEFAULT_GROUND_SURFACE (Standard Arena Steel Floor, μs = 0.85).
   */
  readonly surface?: GroundSurface;
  /**
   * Optional arena geometry for planar collision detection and contact resolution.
   * When omitted, collision detection and response are skipped.
   */
  readonly arena?: ArenaConfig;
  /**
   * Optional robot OBB collision footprint dimension overrides in meters.
   */
  readonly robotFootprint?: {
    readonly lengthM?: number;
    readonly widthM?: number;
  };
  /**
   * Optional collision detection query configuration.
   */
  readonly collisionDetection?: CollisionDetectionOptions;
  /**
   * Optional planar collision response and contact resolution configuration.
   */
  readonly collisionResponse?: CollisionResponseOptions;
  /**
   * Optional terrain pitch/ramp angle in radians (positive = climbing uphill along +X). Default: 0.
   */
  readonly slopeRadians?: number;
}

/**
 * Persistent state of the simulation runner across advance requests.
 */
export interface SimulationRunnerState {
  readonly simulationState: SimulationState;
  /** Remainder time in seconds accumulated from non-exact timestep requests */
  readonly accumulatorSeconds: number;
  /** Whether the battery has triggered low-voltage cutoff */
  readonly isCutoff: boolean;
  /** Cumulative simulated time advanced in seconds */
  readonly totalSimulatedTimeSeconds: number;
  /** Total physics integration steps executed by the runner */
  readonly totalPhysicsSteps: number;
  /** Sliding-window current samples over the most recent 30s for rolling runtime prediction */
  readonly rollingCurrentSamples?: readonly BatteryCurrentWindowSample[];
  /** Runtime electrical switch/fuse/current/fault tracking across physics steps */
  readonly electricalState?: RuntimeElectricalState;
}

/**
 * Result returned by advanceSimulation.
 */
export interface SimulationAdvanceResult {
  readonly runnerState: SimulationRunnerState;
  readonly durationRequestedSeconds: number;
  readonly timeAdvancedSeconds: number;
  readonly stepsExecuted: number;
  readonly fixedTimestepSeconds: number;
  readonly accumulatorRemainderSeconds: number;
  readonly batteryDiagnostics: BatteryDynamicsDiagnostics;
  readonly stepDiagnostics: readonly DynamicsStepResult[];
}

