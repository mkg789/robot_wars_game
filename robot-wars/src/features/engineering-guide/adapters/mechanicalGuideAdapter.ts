import {
  compileRobotInertiaProfile,
  compileRobotPerformanceProfile,
  compileRobotStabilityProfile,
  resolveAssemblyMass,
  validateDrivetrain,
  validateRobotAssembly,
} from "../../robot-builder/mechanicalApi";
import { resolveDroneAdviceMetadata } from "../domain/droneAdvisorRules";
import {
  evaluateMechanicalMassAdvice,
  evaluateMechanicalMountingAdvice,
  evaluateMechanicalPerformanceAdvice,
  evaluateMechanicalStabilityAdvice,
  resolveDiagnosticAdviceMetadata,
} from "../domain/mechanicalAdvisorRules";
import type {
  EngineeringDomainAnalyzerPort,
  EngineeringFinding,
  EngineeringFindingKind,
  EngineeringGuideInput,
  EngineeringVerificationStatus,
} from "../types/engineeringGuide.types";

function mapDiagnosticKind(
  severity: "error" | "warning" | "info"
): EngineeringFindingKind {
  if (severity === "error") return "error";
  if (severity === "warning") return "warning";
  return "info";
}

export class MechanicalGuideAdapter implements EngineeringDomainAnalyzerPort {
  readonly id = "mechanical-guide-adapter";
  readonly domain = "mechanical" as const;

  analyze(input: EngineeringGuideInput): readonly EngineeringFinding[] {
    const parts = [...input.parts];
    const connections = [...input.connections];
    const findings: EngineeringFinding[] = [];

    const snapshot = input.precomputedSnapshot;

    const assemblyReport =
      snapshot?.getAssemblyReport() ??
      validateRobotAssembly({
        parts,
        connections,
        foundation: input.foundation,
        drivetrain: input.drivetrain,
        precomputedElectricalReport: null,
      });

    for (const diag of assemblyReport.diagnostics) {
      const verificationStatus: EngineeringVerificationStatus =
        diag.isUnknownAssumption ? "unverified" : "verified";
      const droneMeta = resolveDroneAdviceMetadata(diag.code);
      const metadata = droneMeta
        ? {
            category: droneMeta.category,
            consequence: `${droneMeta.consequence} In flight: ${droneMeta.realFlightSymptom}`,
          }
        : resolveDiagnosticAdviceMetadata(diag);

      findings.push({
        id: `mech:${diag.id}`,
        code: diag.code,
        domain: "mechanical",
        kind: mapDiagnosticKind(diag.severity),
        verificationStatus,
        category: metadata.category,
        title: diag.title ?? diag.message,
        explanation: diag.reason ?? diag.message,
        consequence: metadata.consequence,
        correctiveAction: diag.correctiveAction,
        conditionEvaluated: diag.conditionEvaluated,
        sourceId: diag.id,
        provenance: diag.provenanceMethod,
        target: {
          partId: diag.partId,
          relatedPartId: diag.relatedPartId,
          affectedPartIds: diag.affectedPartIds,
          subsystem: diag.subsystem,
        },
      });
    }

    const hasAssemblyDrivetrainDiagnostic = assemblyReport.diagnostics.some(
      (diag) => diag.code === "drivetrain-invalid"
    );
    if (input.drivetrain && !hasAssemblyDrivetrainDiagnostic) {
      const drivetrainValidation =
        snapshot?.getDrivetrainValidation() ??
        validateDrivetrain(
          input.drivetrain,
          parts,
          connections,
          input.foundation
        );
      for (let i = 0; i < drivetrainValidation.errors.length; i += 1) {
        const errorMsg = drivetrainValidation.errors[i];
        findings.push({
          id: `mech:drivetrain-error:${i}`,
          code: "drivetrain-invalid",
          domain: "mechanical",
          kind: "warning",
          verificationStatus: "verified",
          category: "Performance",
          title: "Drivetrain configuration incomplete",
          explanation: errorMsg,
          consequence:
            "Incomplete left/right drivetrain assignments prevent reliable differential steering and simulation compilation.",
          correctiveAction:
            "Assign valid left and right powered motor-wheel pairs in the Drivetrain step.",
          target: { subsystem: "wheelsAndDrivetrain" },
        });
      }
    }

    const massResolution = snapshot?.getMassResolution() ?? resolveAssemblyMass(parts);
    for (const invalid of massResolution.invalidComponents) {
      findings.push({
        id: `mech:invalid-mass:${invalid.partId ?? invalid.partName ?? "unknown"}`,
        code: `mass-${invalid.failureReason ?? "invalid"}`,
        domain: "mechanical",
        kind: "warning",
        verificationStatus: "unverified",
        category: "Mass & CoM",
        title: `Missing or invalid mass on ${invalid.partName ?? invalid.partId ?? "component"}`,
        explanation:
          invalid.warning ??
          "Component does not specify a valid positive mass in kilograms.",
        consequence:
          "Unverified component mass causes center of mass, stability margins, inertia, and acceleration estimates to omit or misrepresent this part.",
        correctiveAction:
          "Specify a positive finite massKg value for accurate mass, CoM, and inertia calculations.",
        target: invalid.partId ? { partId: invalid.partId } : undefined,
      });
    }

    const stabilityProfile =
      snapshot?.getStabilityProfile() ??
      compileRobotStabilityProfile(parts, connections, input.drivetrain, input.foundation);
    const performanceProfile =
      snapshot?.getPerformanceProfile() ??
      compileRobotPerformanceProfile(
        parts,
        connections,
        input.drivetrain,
        stabilityProfile
      );
    const inertiaProfile =
      snapshot?.getInertiaProfile() ??
      compileRobotInertiaProfile(
        parts,
        input.drivetrain,
        stabilityProfile.centerOfMass
      );

    if (parts.length > 0) {
      for (const subsystem of assemblyReport.subsystems) {
        if (subsystem.status === "healthy" && subsystem.unknownCount === 0) {
          findings.push({
            id: `mech:subsystem-passed:${subsystem.key}`,
            code: "subsystem-healthy",
            domain: "mechanical",
            kind: "passed",
            verificationStatus: "verified",
            category: "Assembly Validation",
            title: `${subsystem.label} checks passed`,
            explanation: subsystem.summary,
            target: { subsystem: subsystem.key },
          });
        } else if (subsystem.status === "unknown") {
          findings.push({
            id: `mech:subsystem-unknown:${subsystem.key}`,
            code: "subsystem-unverified",
            domain: "mechanical",
            kind: "info",
            verificationStatus: "unverified",
            category: "Assembly Validation",
            title: `${subsystem.label} verification incomplete`,
            explanation: subsystem.summary,
            target: { subsystem: subsystem.key },
          });
        }
      }

      if (
        massResolution.invalidComponents.length === 0 &&
        massResolution.totalMassKg > 0
      ) {
        findings.push({
          id: "mech:mass-verified",
          code: "assembly-mass-verified",
          domain: "mechanical",
          kind: "passed",
          verificationStatus: "verified",
          category: "Mass & CoM",
          title: "Assembly mass resolved",
          explanation: `Resolved valid positive mass across ${massResolution.validComponents.length} component(s) (total ${massResolution.totalMassKg.toFixed(2)} kg).`,
          metrics: {
            totalMassKg: Number(massResolution.totalMassKg.toFixed(3)),
            validComponentCount: massResolution.validComponents.length,
          },
        });
      }

      if (stabilityProfile.stabilityStatus === "unstable") {
        findings.push({
          id: "mech:stability-unstable",
          code: "static-stability-unstable",
          domain: "mechanical",
          kind: "error",
          verificationStatus: "verified",
          category: "Stability",
          title: "Robot is statically unstable",
          explanation:
            stabilityProfile.warnings[0] ??
            "Projected center of mass falls outside the support polygon or creates negative wheel normal loads.",
          consequence:
            "Robot will tip at rest or lift wheels off the arena floor under static weight.",
          correctiveAction:
            "Widen wheel track/wheelbase or move heavy components closer to the support polygon center.",
          target: { subsystem: "wheelsAndDrivetrain" },
        });
      } else if (stabilityProfile.stabilityStatus === "marginal") {
        findings.push({
          id: "mech:stability-marginal",
          code: "static-stability-marginal",
          domain: "mechanical",
          kind: "warning",
          verificationStatus: "verified",
          category: "Stability",
          title: "Static stability margin is marginal",
          explanation:
            stabilityProfile.warnings[0] ??
            "Center of mass sits close to a support polygon boundary.",
          consequence:
            "Margin under 50 mm leaves minimal resistance against tipping during braking, turning, or ramp transitions.",
          correctiveAction:
            "Increase track width or wheelbase, or shift heavy parts away from tipping edges.",
          metrics:
            stabilityProfile.minimumStabilityMarginM !== undefined
              ? {
                  minimumStabilityMarginM: Number(
                    stabilityProfile.minimumStabilityMarginM.toFixed(4)
                  ),
                }
              : undefined,
        });
      } else if (stabilityProfile.stabilityStatus === "unsupported") {
        findings.push({
          id: "mech:stability-unverified",
          code: "static-stability-unverified",
          domain: "mechanical",
          kind: "info",
          verificationStatus: "unverified",
          category: "Stability",
          title: "Static stability unverified",
          explanation:
            stabilityProfile.warnings[0] ??
            "Complete grounded wheel placement and mass properties to evaluate static stability.",
        });
      } else if (
        stabilityProfile.stabilityStatus === "stable" &&
        stabilityProfile.validity === "valid" &&
        massResolution.invalidComponents.length === 0
      ) {
        findings.push({
          id: "mech:stability-passed",
          code: "static-stability-verified",
          domain: "mechanical",
          kind: "passed",
          verificationStatus: "verified",
          category: "Stability",
          title: "Static stability checks passed",
          explanation:
            stabilityProfile.minTipAngleDeg !== undefined
              ? `Center of mass sits inside the support polygon (minimum tipping angle ${stabilityProfile.minTipAngleDeg.toFixed(1)} deg).`
              : "Center of mass sits inside the support polygon with positive wheel loads.",
          metrics:
            stabilityProfile.minTipAngleDeg !== undefined
              ? {
                  minTipAngleDeg: Number(
                    stabilityProfile.minTipAngleDeg.toFixed(2)
                  ),
                }
              : undefined,
        });
      }

      const hasApproximatedInertia = inertiaProfile.componentInertias.some(
        (c) => c.isApproximated
      );
      if (inertiaProfile.validity === "valid" && !hasApproximatedInertia) {
        findings.push({
          id: "mech:inertia-verified",
          code: "inertia-profile-verified",
          domain: "mechanical",
          kind: "passed",
          verificationStatus: "verified",
          category: "Performance",
          title: "Rigid-body inertia profile resolved",
          explanation: `Computed 3D inertia tensor around assembly CoM (Iyy = ${inertiaProfile.bodyMomentsOfInertia.iyy.toFixed(4)} kg*m^2).`,
          metrics: {
            iyyKgM2: Number(inertiaProfile.bodyMomentsOfInertia.iyy.toFixed(4)),
          },
        });
      } else {
        findings.push({
          id: "mech:inertia-unverified",
          code: "inertia-profile-unverified",
          domain: "mechanical",
          kind: "info",
          verificationStatus: "unverified",
          category: "Performance",
          title:
            inertiaProfile.validity === "unsupported"
              ? "Inertia profile unverified"
              : "Inertia profile includes approximated geometry",
          explanation:
            inertiaProfile.warnings[0] ??
            "One or more components rely on approximated bounding-box inertia.",
        });
      }

      const hasFullKinematicMetrics =
        massResolution.invalidComponents.length === 0 &&
        performanceProfile.topSpeedMps !== undefined &&
        performanceProfile.motorLimitedPushForceN !== undefined &&
        performanceProfile.tractionLimitedPushForceN !== undefined &&
        performanceProfile.pushToWeightRatio !== undefined;

      if (hasFullKinematicMetrics) {
        const tractionAssumed =
          performanceProfile.pushForceLimiter === "tire-traction" &&
          stabilityProfile.wheelLoadDistribution.validity !== "valid";
        findings.push({
          id: "mech:kinematics-summary",
          code: "drivetrain-kinematics-summary",
          domain: "mechanical",
          kind: "info",
          verificationStatus: tractionAssumed ? "unverified" : "verified",
          category: "Performance",
          title: "Theoretical drivetrain performance resolved",
          explanation: `Estimated top speed ${performanceProfile.topSpeedMps!.toFixed(2)} m/s, push-to-weight ratio ${performanceProfile.pushToWeightRatio!.toFixed(2)} (limiter: ${performanceProfile.pushForceLimiter ?? "none"}).`,
          metrics: {
            topSpeedMps: Number(performanceProfile.topSpeedMps!.toFixed(2)),
            pushToWeightRatio: Number(
              performanceProfile.pushToWeightRatio!.toFixed(2)
            ),
          },
        });
      }

      // EG-2 Deterministic Mechanical Engineering Advisor rules
      findings.push(
        ...evaluateMechanicalStabilityAdvice({
          parts,
          stabilityProfile,
          performanceProfile,
        }),
        ...evaluateMechanicalMassAdvice({
          parts,
          massResolution,
          stabilityProfile,
          performanceProfile,
        }),
        ...evaluateMechanicalMountingAdvice({
          parts,
          connections,
          foundation: input.foundation,
          drivetrain: input.drivetrain,
          assemblyDiagnostics: assemblyReport.diagnostics,
          poweredAssemblies: snapshot?.getPoweredWheelAssemblies(),
        }),
        ...evaluateMechanicalPerformanceAdvice({
          parts,
          massResolution,
          stabilityProfile,
          performanceProfile,
          inertiaProfile,
        })
      );
    }

    return findings;
  }
}

export const mechanicalGuideAdapter = new MechanicalGuideAdapter();
