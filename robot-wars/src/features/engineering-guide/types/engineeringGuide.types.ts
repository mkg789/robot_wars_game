import type { ElectricalConnection } from "../../electrical/electricalApi";
import type {
  RobotProgramControllerState,
  VisualRobotProgram,
} from "../../programming/programmingApi";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  MultirotorPhysicsProfile,
  RobotConnection,
  RobotPart,
} from "../../robot-builder/mechanicalApi";
import type { DroneCausalGroup } from "../domain/droneCausalGraph";
import type {
  MultirotorHoverTestSummary,
  SimulationLifecycleStatus,
  SimulationTelemetrySnapshot,
} from "../../simulation/simulationApi";
import type { PrecomputedEngineeringSnapshot } from "../domain/wholeRobotSnapshot";

export type EngineeringFindingDomain =
  | "mechanical"
  | "electrical"
  | "programming"
  | "simulation";

export type EngineeringFindingKind =
  | "error"
  | "warning"
  | "suggestion"
  | "info"
  | "passed";

export type EngineeringVerificationStatus = "verified" | "unverified";

export type EngineeringFindingOrigin = "configuration" | "runtime";

export interface SimulationMotorProtectionObservation {
  readonly motorId: string;
  readonly isCurrentLimited: boolean;
  readonly faultReason?: string;
}

export interface SimulationRuntimeObservation {
  readonly sessionId: string;
  readonly lifecycleStatus: SimulationLifecycleStatus;
  readonly lastError?: string | null;
  readonly stepCount: number;
  readonly timeSeconds: number;
  readonly batteryNominalVoltageV?: number;
  readonly telemetry: SimulationTelemetrySnapshot;
  readonly leftSlipRatio?: number;
  readonly rightSlipRatio?: number;
  readonly controlState?: RobotProgramControllerState | null;
  readonly collisionSampleCount?: number;
  readonly collisionTransitionCount?: number;
  readonly maxObservedPenetrationM?: number;
  readonly maxObservedImpulseNs?: number;
  readonly lastCollidedBarrierIds?: readonly string[];
  readonly highSlipSampleCount?: number;
  readonly maxObservedSlipRatio?: number;
  readonly maxObservedLateralSpeedMps?: number;
  readonly batteryCutoffObserved?: boolean;
  readonly dischargeLimitedSampleCount?: number;
  readonly minObservedVoltageV?: number;
  readonly trippedFuseIds?: readonly string[];
  readonly activeElectricalFaults?: readonly string[];
  readonly motorProtectionFaults?: readonly SimulationMotorProtectionObservation[];
  readonly multirotorFlightTest?: MultirotorHoverTestSummary | null;
}

export interface EngineeringFindingTarget {
  readonly partId?: string;
  readonly relatedPartId?: string;
  readonly affectedPartIds?: readonly string[];
  readonly connectionId?: string;
  readonly interfaceId?: string;
  readonly pinId?: string;
  readonly instructionId?: string;
  readonly sensorId?: string;
  readonly subsystem?: string;
}

export interface EngineeringFinding {
  readonly id: string;
  readonly code: string;
  readonly domain: EngineeringFindingDomain;
  readonly kind: EngineeringFindingKind;
  readonly verificationStatus: EngineeringVerificationStatus;
  readonly origin?: EngineeringFindingOrigin;
  readonly category?: string;
  readonly title: string;
  readonly explanation: string;
  readonly consequence?: string;
  readonly correctiveAction?: string;
  readonly conditionEvaluated?: string;
  readonly sourceId?: string;
  readonly provenance?: string;
  readonly target?: EngineeringFindingTarget;
  readonly metrics?: Readonly<Record<string, number | string | boolean>>;
}

export interface EngineeringGuideInput {
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly foundation: FoundationConfig | null;
  readonly drivetrain: DrivetrainConfiguration | null;
  readonly visualProgram: VisualRobotProgram | null;
  readonly selectedArenaId?: string;
  readonly trippedFuseIds?: readonly string[];
  readonly isBatteryCutoff?: boolean;
  readonly stage?: string;
  readonly projectRevision?: number;
  readonly simulationRuntime?: SimulationRuntimeObservation | null;
  readonly latestFlightTest?: MultirotorHoverTestSummary | null;
  readonly precomputedSnapshot?: PrecomputedEngineeringSnapshot;
}

export interface EngineeringGuideAdapterError {
  readonly adapterId: string;
  readonly domain: EngineeringFindingDomain;
  readonly message: string;
}

export interface EngineeringGuideCounts {
  readonly total: number;
  readonly error: number;
  readonly warning: number;
  readonly suggestion: number;
  readonly info: number;
  readonly passed: number;
  readonly unverified: number;
}

export type EngineeringGuideOverallStatus =
  | "errors"
  | "incomplete"
  | "warnings"
  | "unverified"
  | "healthy";

export interface EngineeringGuideReport {
  readonly findings: readonly EngineeringFinding[];
  readonly counts: EngineeringGuideCounts;
  readonly countsByDomain: Readonly<Record<EngineeringFindingDomain, number>>;
  readonly overallStatus: EngineeringGuideOverallStatus;
  readonly isIncomplete: boolean;
  readonly incompleteDomains: readonly EngineeringFindingDomain[];
  readonly adapterErrors: readonly EngineeringGuideAdapterError[];
  readonly analyzedDomains: readonly EngineeringFindingDomain[];
  readonly generatedAtIso: string;
  readonly revision?: number;
  readonly droneProfile?: MultirotorPhysicsProfile;
  readonly causalGroups?: readonly DroneCausalGroup[];
}

export interface EngineeringDomainAnalyzerPort {
  readonly id: string;
  readonly domain: EngineeringFindingDomain;
  analyze(input: EngineeringGuideInput): readonly EngineeringFinding[];
}
