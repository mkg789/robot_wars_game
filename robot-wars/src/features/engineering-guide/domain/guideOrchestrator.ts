import { electricalGuideAdapter } from "../adapters/electricalGuideAdapter";
import { mechanicalGuideAdapter } from "../adapters/mechanicalGuideAdapter";
import { programmingGuideAdapter } from "../adapters/programmingGuideAdapter";
import { simulationGuideAdapter } from "../adapters/simulationGuideAdapter";
import type {
  EngineeringDomainAnalyzerPort,
  EngineeringFinding,
  EngineeringFindingDomain,
  EngineeringGuideAdapterError,
  EngineeringGuideCounts,
  EngineeringGuideInput,
  EngineeringGuideOverallStatus,
  EngineeringGuideReport,
} from "../types/engineeringGuide.types";
import { buildDroneCausalGroups } from "./droneCausalGraph";
import {
  buildFindingDeduplicationKey,
  compareEngineeringFindings,
  normalizeEngineeringFinding,
} from "./findingNormalizer";
import {
  createLazyWholeRobotSnapshot,
  type PrecomputedEngineeringSnapshot,
} from "./wholeRobotSnapshot";

export const DEFAULT_ENGINEERING_GUIDE_ADAPTERS: readonly EngineeringDomainAnalyzerPort[] =
  [
    mechanicalGuideAdapter,
    electricalGuideAdapter,
    programmingGuideAdapter,
    simulationGuideAdapter,
  ];

export interface AnalyzeRobotEngineeringOptions {
  readonly adapters?: readonly EngineeringDomainAnalyzerPort[];
  readonly now?: () => string;
  readonly precomputedSnapshot?: PrecomputedEngineeringSnapshot;
}

function computeCounts(
  findings: readonly EngineeringFinding[]
): EngineeringGuideCounts {
  let error = 0;
  let warning = 0;
  let suggestion = 0;
  let info = 0;
  let passed = 0;
  let unverified = 0;

  for (const finding of findings) {
    if (finding.kind === "error") error += 1;
    else if (finding.kind === "warning") warning += 1;
    else if (finding.kind === "suggestion") suggestion += 1;
    else if (finding.kind === "info") info += 1;
    else if (finding.kind === "passed") passed += 1;

    if (finding.verificationStatus === "unverified") {
      unverified += 1;
    }
  }

  return {
    total: findings.length,
    error,
    warning,
    suggestion,
    info,
    passed,
    unverified,
  };
}

function computeCountsByDomain(
  findings: readonly EngineeringFinding[]
): Record<EngineeringFindingDomain, number> {
  const counts: Record<EngineeringFindingDomain, number> = {
    mechanical: 0,
    electrical: 0,
    programming: 0,
    simulation: 0,
  };
  for (const finding of findings) {
    counts[finding.domain] += 1;
  }
  return counts;
}

function resolveOverallStatus(
  counts: EngineeringGuideCounts,
  isIncomplete: boolean
): EngineeringGuideOverallStatus {
  if (counts.error > 0) return "errors";
  if (isIncomplete) return "incomplete";
  if (counts.warning > 0) return "warnings";
  if (counts.unverified > 0) return "unverified";
  return "healthy";
}

export function analyzeRobotEngineering(
  input: EngineeringGuideInput,
  options?: AnalyzeRobotEngineeringOptions
): EngineeringGuideReport {
  const adapters = options?.adapters ?? DEFAULT_ENGINEERING_GUIDE_ADAPTERS;
  const generatedAtIso = (options?.now ?? (() => new Date().toISOString()))();
  const sharedSnapshot =
    options?.precomputedSnapshot ??
    input.precomputedSnapshot ??
    createLazyWholeRobotSnapshot(input);
  const effectiveInput: EngineeringGuideInput =
    input.precomputedSnapshot === sharedSnapshot
      ? input
      : {
          ...input,
          precomputedSnapshot: sharedSnapshot,
        };

  const dedupedByKey = new Map<string, EngineeringFinding>();
  const analyzedDomainSet = new Set<EngineeringFindingDomain>();
  const incompleteDomainSet = new Set<EngineeringFindingDomain>();
  const adapterErrors: EngineeringGuideAdapterError[] = [];

  for (const adapter of adapters) {
    try {
      const rawFindings = adapter.analyze(effectiveInput);
      analyzedDomainSet.add(adapter.domain);
      for (const rawFinding of rawFindings) {
        const normalized = normalizeEngineeringFinding(rawFinding);
        const dedupKey = buildFindingDeduplicationKey(normalized);
        if (!dedupedByKey.has(dedupKey)) {
          dedupedByKey.set(dedupKey, normalized);
        }
      }
    } catch (error) {
      incompleteDomainSet.add(adapter.domain);
      adapterErrors.push({
        adapterId: adapter.id,
        domain: adapter.domain,
        message:
          error instanceof Error ? error.message : String(error),
      });
    }
  }

  const findings = Array.from(dedupedByKey.values()).sort(
    compareEngineeringFindings
  );
  const counts = computeCounts(findings);
  const countsByDomain = computeCountsByDomain(findings);
  const isIncomplete = adapterErrors.length > 0;

  const assemblyReport = sharedSnapshot.getAssemblyReport();
  const droneProfile = assemblyReport.droneProfile;
  const causalGroups = droneProfile
    ? buildDroneCausalGroups({
        droneProfile,
        electricalReport: sharedSnapshot.getElectricalReport(),
      })
    : undefined;

  return {
    findings,
    counts,
    countsByDomain,
    overallStatus: resolveOverallStatus(counts, isIncomplete),
    isIncomplete,
    incompleteDomains: Array.from(incompleteDomainSet),
    adapterErrors,
    analyzedDomains: Array.from(analyzedDomainSet),
    generatedAtIso,
    ...(droneProfile ? { droneProfile } : {}),
    ...(causalGroups && causalGroups.length > 0 ? { causalGroups } : {}),
    ...(input.projectRevision !== undefined
      ? { revision: input.projectRevision }
      : {}),
  };
}
