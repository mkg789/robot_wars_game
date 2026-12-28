import { computeAssemblyActionFingerprint } from "../../engineering-actions/engineeringActionsApi";
import {
  buildDroneCausalGroups,
  createLazyWholeRobotSnapshot,
  type EngineeringGuideInput,
} from "../../engineering-guide/engineeringGuideApi";
import type {
  BuildWholeRobotEngineeringContextOptions,
  WholeRobotEngineeringContext,
  WholeRobotVerificationSummary,
} from "../types/engineeringIntelligence.types";

function buildVerificationSummary(params: {
  readonly contextParts: Pick<
    WholeRobotEngineeringContext,
    | "assemblyReport"
    | "electricalReport"
    | "massResolution"
    | "stabilityProfile"
    | "inertiaProfile"
    | "sensors"
    | "simulationCompilation"
  >;
}): WholeRobotVerificationSummary {
  const {
    assemblyReport,
    electricalReport,
    massResolution,
    stabilityProfile,
    inertiaProfile,
    sensors,
    simulationCompilation,
  } = params.contextParts;

  const unverifiedPartIdSet = new Set<string>();
  const provenanceMethodSet = new Set<string>();
  let unverifiedDiagnosticCount = 0;

  for (const diag of assemblyReport.diagnostics) {
    if (diag.provenanceMethod) {
      provenanceMethodSet.add(diag.provenanceMethod);
    }
    if (diag.isUnknownAssumption) {
      unverifiedDiagnosticCount += 1;
      if (diag.partId) {
        unverifiedPartIdSet.add(diag.partId);
      }
    }
  }

  for (const diag of electricalReport.diagnostics) {
    if (diag.provenance?.method) {
      provenanceMethodSet.add(diag.provenance.method);
    }
    if (diag.severity === "unknown") {
      unverifiedDiagnosticCount += 1;
      if (diag.partId) {
        unverifiedPartIdSet.add(diag.partId);
      }
    }
  }

  for (const invalid of massResolution.invalidComponents) {
    if (invalid.partId) {
      unverifiedPartIdSet.add(invalid.partId);
    }
  }

  for (const sensor of sensors) {
    if (sensor.availability === "unavailable-unsupported") {
      unverifiedDiagnosticCount += 1;
      unverifiedPartIdSet.add(sensor.sensorId);
    }
  }

  const simulationAssumptions = simulationCompilation.assumptions;
  const hasUnverifiedAssumption = simulationAssumptions.some(
    (assumption) =>
      assumption.source === "catalogue-unverified" ||
      assumption.source === "derived-heuristic"
  );

  const hasUnverifiedSpecs =
    unverifiedPartIdSet.size > 0 ||
    unverifiedDiagnosticCount > 0 ||
    massResolution.invalidComponents.length > 0 ||
    hasUnverifiedAssumption;

  const verified =
    !hasUnverifiedSpecs &&
    stabilityProfile.validity === "valid" &&
    inertiaProfile.validity === "valid";

  return {
    verified,
    hasUnverifiedSpecs,
    unverifiedDiagnosticCount,
    unverifiedPartIds: Array.from(unverifiedPartIdSet).sort(),
    provenanceMethods: Array.from(provenanceMethodSet).sort(),
    simulationAssumptions,
  };
}

/**
 * Builds a consistent whole-robot engineering snapshot by reusing existing
 * deterministic domain APIs without duplicating canonical calculations.
 */
export function buildWholeRobotEngineeringContext(
  input: EngineeringGuideInput,
  options?: BuildWholeRobotEngineeringContextOptions
): WholeRobotEngineeringContext {
  const snapshot =
    input.precomputedSnapshot ?? createLazyWholeRobotSnapshot(input);
  const builtAtIso = (options?.now ?? (() => new Date().toISOString()))();

  const rawAssemblyReport = snapshot.getAssemblyReport();
  const electricalReport = snapshot.getElectricalReport();
  const assemblyReport = {
    ...rawAssemblyReport,
    electricalReport,
  };
  const massResolution = snapshot.getMassResolution();
  const stabilityProfile = snapshot.getStabilityProfile();
  const performanceProfile = snapshot.getPerformanceProfile();
  const inertiaProfile = snapshot.getInertiaProfile();
  const drivetrainValidation = snapshot.getDrivetrainValidation();
  const poweredWheelAssemblies = snapshot.getPoweredWheelAssemblies();
  const sensors = snapshot.getSensors();
  const simulationCompilation = snapshot.getSimulationConfig();

  const stateFingerprint = computeAssemblyActionFingerprint({
    parts: input.parts,
    connections: input.connections,
    electricalConnections: input.electricalConnections,
    foundation: input.foundation,
    drivetrain: input.drivetrain,
    visualProgram: input.visualProgram,
    selectedArenaId: input.selectedArenaId,
    stage: input.stage,
    projectRevision: input.projectRevision,
  });

  const verificationSummary = buildVerificationSummary({
    contextParts: {
      assemblyReport,
      electricalReport,
      massResolution,
      stabilityProfile,
      inertiaProfile,
      sensors,
      simulationCompilation,
    },
  });

  const normalizedInput: EngineeringGuideInput =
    input.precomputedSnapshot === snapshot
      ? input
      : {
          ...input,
          precomputedSnapshot: snapshot,
        };

  const causalGroups = assemblyReport.droneProfile
    ? buildDroneCausalGroups({
        droneProfile: assemblyReport.droneProfile,
        electricalReport,
      })
    : undefined;

  return {
    input: normalizedInput,
    snapshot,
    assemblyReport,
    electricalReport,
    powerAnalysis: electricalReport.powerAnalysis ?? null,
    ...(assemblyReport.droneProfile ? { droneProfile: assemblyReport.droneProfile } : {}),
    ...(causalGroups ? { causalGroups } : {}),
    massResolution,
    stabilityProfile,
    performanceProfile,
    inertiaProfile,
    drivetrainValidation,
    poweredWheelAssemblies,
    sensors,
    simulationCompilation,
    stateFingerprint,
    verificationSummary,
    builtAtIso,
  };
}
