import {
  validateElectricalAssembly,
  type ElectricalValidationReport,
} from "../../electrical/electricalApi";
import {
  resolveRobotSensors,
  type SensorDescriptor,
} from "../../programming/programmingApi";
import {
  compileRobotInertiaProfile,
  compileRobotPerformanceProfile,
  compileRobotStabilityProfile,
  getPoweredWheelAssemblies,
  resolveAssemblyMass,
  validateDrivetrain,
  validateRobotAssembly,
  type AssemblyMassResolution,
  type AssemblyValidationReport,
  type DrivetrainValidation,
  type PoweredWheelAssembly,
  type RobotInertiaProfile,
  type RobotPerformanceProfile,
  type RobotStabilityProfile,
} from "../../robot-builder/mechanicalApi";
import {
  compileSimulationConfig,
  type SimulationConfigCompilationResult,
} from "../../simulation/simulationApi";
import type { EngineeringGuideInput } from "../types/engineeringGuide.types";

/**
 * Shared lazy-memoized snapshot of canonical engineering computations for a single
 * robot analysis pass. Avoids circular dependencies with engineering-intelligence while
 * ensuring each canonical calculation runs at most once per snapshot.
 */
export interface PrecomputedEngineeringSnapshot {
  getAssemblyReport(): AssemblyValidationReport;
  getElectricalReport(): ElectricalValidationReport;
  getMassResolution(): AssemblyMassResolution;
  getStabilityProfile(): RobotStabilityProfile;
  getPerformanceProfile(): RobotPerformanceProfile;
  getInertiaProfile(): RobotInertiaProfile;
  getDrivetrainValidation(): DrivetrainValidation | null;
  getPoweredWheelAssemblies(): readonly PoweredWheelAssembly[];
  getSensors(): readonly SensorDescriptor[];
  getSimulationConfig(): SimulationConfigCompilationResult;
}

export function createLazyWholeRobotSnapshot(
  input: Pick<
    EngineeringGuideInput,
    | "parts"
    | "connections"
    | "electricalConnections"
    | "foundation"
    | "drivetrain"
    | "trippedFuseIds"
    | "isBatteryCutoff"
  >
): PrecomputedEngineeringSnapshot {
  let assemblyReport: AssemblyValidationReport | undefined;
  let electricalReport: ElectricalValidationReport | undefined;
  let massResolution: AssemblyMassResolution | undefined;
  let stabilityProfile: RobotStabilityProfile | undefined;
  let performanceProfile: RobotPerformanceProfile | undefined;
  let inertiaProfile: RobotInertiaProfile | undefined;
  let drivetrainValidation: DrivetrainValidation | null | undefined;
  let poweredWheelAssemblies: readonly PoweredWheelAssembly[] | undefined;
  let sensors: readonly SensorDescriptor[] | undefined;
  let simulationConfig: SimulationConfigCompilationResult | undefined;

  const getMutableParts = () => [...input.parts];
  const getMutableConnections = () => [...input.connections];

  const snapshot: PrecomputedEngineeringSnapshot = {
    getAssemblyReport() {
      if (!assemblyReport) {
        assemblyReport = validateRobotAssembly({
          parts: getMutableParts(),
          connections: getMutableConnections(),
          electricalConnections: input.electricalConnections,
          foundation: input.foundation,
          drivetrain: input.drivetrain,
          precomputedElectricalReport: null,
          precomputedDrivetrainValidation: input.drivetrain
            ? snapshot.getDrivetrainValidation()
            : undefined,
        });
      }
      return assemblyReport;
    },

    getElectricalReport() {
      if (!electricalReport) {
        electricalReport = validateElectricalAssembly({
          parts: input.parts,
          electricalConnections: input.electricalConnections,
          trippedFuseIds: input.trippedFuseIds,
        });
      }
      return electricalReport;
    },

    getMassResolution() {
      if (!massResolution) {
        massResolution = resolveAssemblyMass(input.parts);
      }
      return massResolution;
    },

    getStabilityProfile() {
      if (!stabilityProfile) {
        stabilityProfile = compileRobotStabilityProfile(
          getMutableParts(),
          getMutableConnections(),
          input.drivetrain,
          input.foundation
        );
      }
      return stabilityProfile;
    },

    getPerformanceProfile() {
      if (!performanceProfile) {
        const stability = snapshot.getStabilityProfile();
        const massResolution = snapshot.getMassResolution();
        performanceProfile = compileRobotPerformanceProfile(
          getMutableParts(),
          getMutableConnections(),
          input.drivetrain,
          stability,
          massResolution
        );
      }
      return performanceProfile;
    },

    getInertiaProfile() {
      if (!inertiaProfile) {
        const stability = snapshot.getStabilityProfile();
        inertiaProfile = compileRobotInertiaProfile(
          getMutableParts(),
          input.drivetrain,
          stability.centerOfMass
        );
      }
      return inertiaProfile;
    },

    getDrivetrainValidation() {
      if (drivetrainValidation === undefined) {
        drivetrainValidation = input.drivetrain
          ? validateDrivetrain(
              input.drivetrain,
              getMutableParts(),
              getMutableConnections(),
              input.foundation,
              snapshot.getPoweredWheelAssemblies()
            )
          : null;
      }
      return drivetrainValidation;
    },

    getPoweredWheelAssemblies() {
      if (!poweredWheelAssemblies) {
        poweredWheelAssemblies = getPoweredWheelAssemblies(
          getMutableParts(),
          getMutableConnections(),
          input.foundation
        );
      }
      return poweredWheelAssemblies;
    },

    getSensors() {
      if (!sensors) {
        sensors = resolveRobotSensors({
          parts: input.parts,
          electricalConnections: input.electricalConnections,
          trippedFuseIds: input.trippedFuseIds,
          isBatteryCutoff: input.isBatteryCutoff,
          electricalReport:
            input.electricalConnections.length > 0
              ? snapshot.getElectricalReport()
              : undefined,
        });
      }
      return sensors;
    },

    getSimulationConfig() {
      if (!simulationConfig) {
        if (!input.drivetrain) {
          simulationConfig = compileSimulationConfig({
            parts: input.parts,
            connections: input.connections,
            drivetrain: null,
            foundation: input.foundation,
            electricalConnections: input.electricalConnections,
          });
        } else {
          simulationConfig = compileSimulationConfig({
            parts: input.parts,
            connections: input.connections,
            drivetrain: input.drivetrain,
            foundation: input.foundation,
            electricalConnections: input.electricalConnections,
            stabilityProfile: snapshot.getStabilityProfile(),
            inertiaProfile: snapshot.getInertiaProfile(),
            assemblyMass: snapshot.getMassResolution(),
            drivetrainValidation: snapshot.getDrivetrainValidation() ?? undefined,
            electricalReport:
              input.electricalConnections.length > 0
                ? snapshot.getElectricalReport()
                : undefined,
          });
        }
      }
      return simulationConfig;
    },
  };

  return snapshot;
}
