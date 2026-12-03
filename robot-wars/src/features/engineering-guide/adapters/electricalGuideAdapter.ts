import { validateElectricalAssembly } from "../../electrical/electricalApi";
import {
  evaluateBatterySupplyAdvice,
  evaluateMotorAndDriverCompatibilityAdvice,
  evaluatePowerDistributionAdvice,
  resolveElectricalDiagnosticMetadata,
} from "../domain/electricalAdvisorRules";
import type {
  EngineeringDomainAnalyzerPort,
  EngineeringFinding,
  EngineeringFindingKind,
  EngineeringGuideInput,
  EngineeringVerificationStatus,
} from "../types/engineeringGuide.types";

function mapElectricalDiagnostic(diag: {
  readonly severity: "error" | "warning" | "info" | "unknown";
}): {
  readonly kind: EngineeringFindingKind;
  readonly verificationStatus: EngineeringVerificationStatus;
} {
  if (diag.severity === "error") {
    return { kind: "error", verificationStatus: "verified" };
  }
  if (diag.severity === "warning") {
    return { kind: "warning", verificationStatus: "verified" };
  }
  if (diag.severity === "unknown") {
    return { kind: "info", verificationStatus: "unverified" };
  }
  return { kind: "info", verificationStatus: "verified" };
}

export class ElectricalGuideAdapter implements EngineeringDomainAnalyzerPort {
  readonly id = "electrical-guide-adapter";
  readonly domain = "electrical" as const;

  analyze(input: EngineeringGuideInput): readonly EngineeringFinding[] {
    const findings: EngineeringFinding[] = [];
    const report =
      input.precomputedSnapshot?.getElectricalReport() ??
      validateElectricalAssembly({
        parts: input.parts,
        electricalConnections: input.electricalConnections,
        trippedFuseIds: input.trippedFuseIds,
      });

    for (const diag of report.diagnostics) {
      const mapped = mapElectricalDiagnostic(diag);
      const metadata = resolveElectricalDiagnosticMetadata(diag);
      findings.push({
        id: `elec:${diag.id}`,
        code: diag.code,
        domain: "electrical",
        kind: mapped.kind,
        verificationStatus: mapped.verificationStatus,
        category: metadata.category,
        title: diag.title,
        explanation: diag.reason,
        consequence: metadata.consequence,
        correctiveAction: diag.correctiveAction,
        conditionEvaluated: diag.conditionEvaluated,
        sourceId: diag.id,
        provenance: diag.provenance?.method,
        target: {
          partId: diag.partId,
          relatedPartId: diag.relatedPartId,
          connectionId: diag.connectionId,
          interfaceId: diag.interfaceId,
          pinId: diag.pinId,
        },
      });
    }

    if (input.parts.length > 0 && input.electricalConnections.length === 0) {
      findings.push({
        id: "elec:unwired-assembly",
        code: "electrical-wiring-missing",
        domain: "electrical",
        kind: "info",
        verificationStatus: "unverified",
        category: "Wiring & Grounding",
        title: "Electrical wiring not configured yet",
        explanation:
          "No electrical connections have been added; power distribution and pin compatibility cannot be verified as passing.",
        consequence:
          "Motors, sensors, and controllers remain unpowered until wiring connections are defined.",
        correctiveAction:
          "Open the Electrical workspace to wire battery, switch/fuse, controller, and motors.",
      });
      return findings;
    }

    // EG-3 Deterministic Electrical Engineering Advisor rules
    const advisorFindings = [
      ...evaluatePowerDistributionAdvice({
        parts: input.parts,
        electricalConnections: input.electricalConnections,
        report,
      }),
      ...evaluateBatterySupplyAdvice({
        parts: input.parts,
        electricalConnections: input.electricalConnections,
        report,
      }),
      ...evaluateMotorAndDriverCompatibilityAdvice({
        parts: input.parts,
        electricalConnections: input.electricalConnections,
        report,
      }),
    ];
    findings.push(...advisorFindings);

    const hasAdvisorRisk = advisorFindings.some(
      (f) => f.kind === "error" || f.kind === "warning"
    );

    if (
      input.electricalConnections.length > 0 &&
      report.isValid &&
      report.errorCount === 0 &&
      report.warningCount === 0 &&
      report.unknownCount === 0 &&
      !hasAdvisorRisk
    ) {
      findings.push({
        id: "elec:topology-passed",
        code: "electrical-topology-verified",
        domain: "electrical",
        kind: "passed",
        verificationStatus: "verified",
        category: "Electrical Compatibility",
        title: "Electrical wiring & compatibility verified",
        explanation: `Validated ${input.electricalConnections.length} electrical connection(s) with zero errors, warnings, or unverified specs.`,
        metrics: {
          connectionCount: input.electricalConnections.length,
        },
      });
    }

    const powerAnalysis = report.powerAnalysis;
    const hasPowerAdvisorRisk = advisorFindings.some(
      (f) =>
        (f.kind === "error" || f.kind === "warning") &&
        (f.category === "Power Distribution" || f.category === "Battery & Supply")
    );
    const hasUnverifiedBattery = advisorFindings.some(
      (f) => f.code === "battery-discharge-unverified"
    );

    if (
      powerAnalysis &&
      powerAnalysis.powerPathsCount > 0 &&
      powerAnalysis.ungroundedConsumerCount === 0 &&
      report.unknownCount === 0 &&
      !hasPowerAdvisorRisk &&
      !hasUnverifiedBattery &&
      powerAnalysis.rails.every(
        (rail) =>
          rail.status === "healthy" &&
          rail.groundVerified &&
          !rail.hasUnknownLoadCurrent
      )
    ) {
      findings.push({
        id: "elec:power-distribution-passed",
        code: "power-distribution-verified",
        domain: "electrical",
        kind: "passed",
        verificationStatus: "verified",
        category: "Power Distribution",
        title: "Power rails and ground return verified",
        explanation: `Verified ${powerAnalysis.powerPathsCount} active power path(s) across ${powerAnalysis.rails.length} rail(s) within current ratings.`,
        metrics: {
          powerPathsCount: powerAnalysis.powerPathsCount,
          railCount: powerAnalysis.rails.length,
        },
      });
    }

    return findings;
  }
}

export const electricalGuideAdapter = new ElectricalGuideAdapter();
