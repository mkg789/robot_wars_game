import type {
  ElectricalPowerPathAnalysis,
  ElectricalValidationReport,
} from "../../electrical/electricalApi";
import type {
  DroneCausalGroup,
  EngineeringGuideInput,
  PrecomputedEngineeringSnapshot,
} from "../../engineering-guide/engineeringGuideApi";
import type { SensorDescriptor } from "../../programming/programmingApi";
import type {
  AssemblyMassResolution,
  AssemblyValidationReport,
  DrivetrainValidation,
  MultirotorPhysicsProfile,
  PoweredWheelAssembly,
  RobotInertiaProfile,
  RobotPerformanceProfile,
  RobotStabilityProfile,
} from "../../robot-builder/mechanicalApi";
import type { SimulationConfigCompilationResult } from "../../simulation/simulationApi";

export interface WholeRobotVerificationSummary {
  readonly verified: boolean;
  readonly hasUnverifiedSpecs: boolean;
  readonly unverifiedDiagnosticCount: number;
  readonly unverifiedPartIds: readonly string[];
  readonly provenanceMethods: readonly string[];
  readonly simulationAssumptions: SimulationConfigCompilationResult["assumptions"];
}

export interface WholeRobotEngineeringContext {
  readonly input: EngineeringGuideInput;
  readonly snapshot: PrecomputedEngineeringSnapshot;
  readonly assemblyReport: AssemblyValidationReport;
  readonly electricalReport: ElectricalValidationReport;
  readonly powerAnalysis: ElectricalPowerPathAnalysis | null;
  readonly droneProfile?: MultirotorPhysicsProfile;
  readonly causalGroups?: readonly DroneCausalGroup[];
  readonly massResolution: AssemblyMassResolution;
  readonly stabilityProfile: RobotStabilityProfile;
  readonly performanceProfile: RobotPerformanceProfile;
  readonly inertiaProfile: RobotInertiaProfile;
  readonly drivetrainValidation: DrivetrainValidation | null;
  readonly poweredWheelAssemblies: readonly PoweredWheelAssembly[];
  readonly sensors: readonly SensorDescriptor[];
  readonly simulationCompilation: SimulationConfigCompilationResult;
  readonly stateFingerprint: string;
  readonly verificationSummary: WholeRobotVerificationSummary;
  readonly builtAtIso: string;
}

export interface BuildWholeRobotEngineeringContextOptions {
  readonly now?: () => string;
}
