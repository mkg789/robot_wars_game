import type {
  EngineeringFinding,
  EngineeringFindingDomain,
  EngineeringFindingKind,
  EngineeringFindingTarget,
  EngineeringVerificationStatus,
} from "../types/engineeringGuide.types";

export const ENGINEERING_FINDING_KIND_ORDER: Readonly<
  Record<EngineeringFindingKind, number>
> = {
  error: 0,
  warning: 1,
  suggestion: 2,
  info: 3,
  passed: 4,
};

export const ENGINEERING_DOMAIN_ORDER: Readonly<
  Record<EngineeringFindingDomain, number>
> = {
  mechanical: 0,
  electrical: 1,
  programming: 2,
  simulation: 3,
};

function normalizeOptionalText(value: string | undefined): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeTarget(
  target: EngineeringFindingTarget | undefined
): EngineeringFindingTarget | undefined {
  if (!target) {
    return undefined;
  }

  const affectedPartIds = target.affectedPartIds
    ? Array.from(
        new Set(
          target.affectedPartIds
            .map((id) => normalizeOptionalText(id))
            .filter((id): id is string => Boolean(id))
        )
      )
    : undefined;

  const normalized: EngineeringFindingTarget = {
    ...(normalizeOptionalText(target.partId)
      ? { partId: normalizeOptionalText(target.partId) }
      : {}),
    ...(normalizeOptionalText(target.relatedPartId)
      ? { relatedPartId: normalizeOptionalText(target.relatedPartId) }
      : {}),
    ...(affectedPartIds && affectedPartIds.length > 0
      ? { affectedPartIds }
      : {}),
    ...(normalizeOptionalText(target.connectionId)
      ? { connectionId: normalizeOptionalText(target.connectionId) }
      : {}),
    ...(normalizeOptionalText(target.interfaceId)
      ? { interfaceId: normalizeOptionalText(target.interfaceId) }
      : {}),
    ...(normalizeOptionalText(target.pinId)
      ? { pinId: normalizeOptionalText(target.pinId) }
      : {}),
    ...(normalizeOptionalText(target.instructionId)
      ? { instructionId: normalizeOptionalText(target.instructionId) }
      : {}),
    ...(normalizeOptionalText(target.sensorId)
      ? { sensorId: normalizeOptionalText(target.sensorId) }
      : {}),
    ...(normalizeOptionalText(target.subsystem)
      ? { subsystem: normalizeOptionalText(target.subsystem) }
      : {}),
  };

  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

/**
 * Ensures unverified findings are never represented as "passed" checks and trims text fields.
 */
export function normalizeEngineeringFinding(
  finding: EngineeringFinding
): EngineeringFinding {
  const verificationStatus: EngineeringVerificationStatus =
    finding.verificationStatus === "unverified" ? "unverified" : "verified";

  const kind: EngineeringFindingKind =
    verificationStatus === "unverified" && finding.kind === "passed"
      ? "info"
      : finding.kind;

  const category = normalizeOptionalText(finding.category);
  const origin =
    finding.origin === "configuration" || finding.origin === "runtime"
      ? finding.origin
      : undefined;
  const title = normalizeOptionalText(finding.title) ?? finding.code;
  const explanation = normalizeOptionalText(finding.explanation) ?? title;
  const consequence = normalizeOptionalText(finding.consequence);
  const correctiveAction = normalizeOptionalText(finding.correctiveAction);
  const conditionEvaluated = normalizeOptionalText(finding.conditionEvaluated);
  const sourceId = normalizeOptionalText(finding.sourceId);
  const provenance = normalizeOptionalText(finding.provenance);
  const target = normalizeTarget(finding.target);

  return {
    id: normalizeOptionalText(finding.id) ?? `${finding.domain}:${finding.code}`,
    code: normalizeOptionalText(finding.code) ?? "unspecified",
    domain: finding.domain,
    kind,
    verificationStatus,
    ...(origin ? { origin } : {}),
    ...(category ? { category } : {}),
    title,
    explanation,
    ...(consequence ? { consequence } : {}),
    ...(correctiveAction ? { correctiveAction } : {}),
    ...(conditionEvaluated ? { conditionEvaluated } : {}),
    ...(sourceId ? { sourceId } : {}),
    ...(provenance ? { provenance } : {}),
    ...(target ? { target } : {}),
    ...(finding.metrics ? { metrics: { ...finding.metrics } } : {}),
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Normalizes a finding's raw source diagnostic ID into a canonical semantic check ID
 * by stripping instance-specific target IDs and adapter wrapper prefixes while keeping
 * genuinely distinct checks separate.
 */
export function normalizeSemanticCheckId(finding: EngineeringFinding): string {
  const rawSource = finding.sourceId?.trim();
  if (!rawSource) {
    return finding.code.trim().toLowerCase();
  }

  let normalized = rawSource.toLowerCase();

  // Strip wrapper prefixes emitted by assembly/electrical diagnostics
  normalized = normalized.replace(
    /^compat-(?:warn-|unk-)?(?:(?:conn|connection|attach|c)-[a-z0-9]+-)?/,
    ""
  );
  normalized = normalized.replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
    ""
  );

  // Strip specific target entity IDs when embedded as suffixes or prefixes
  const entityIds = [
    finding.target?.connectionId,
    finding.target?.partId,
    finding.target?.relatedPartId,
    finding.target?.interfaceId,
    finding.target?.pinId,
    finding.target?.instructionId,
    finding.target?.sensorId,
  ]
    .filter((id): id is string => Boolean(id && id.trim().length > 0))
    .map((id) => id.trim().toLowerCase())
    .sort((a, b) => b.length - a.length);

  for (const entityId of entityIds) {
    const escaped = escapeRegExp(entityId);
    normalized = normalized.replace(new RegExp(`(^|[-:])${escaped}(?=$|[-:])`, "g"), "");
  }

  normalized = normalized.replace(/[-:]{2,}/g, "-").replace(/^[-:]+|[-:]+$/g, "");
  return normalized || finding.code.trim().toLowerCase();
}

export function buildFindingDeduplicationKey(finding: EngineeringFinding): string {
  const targetKey = [
    finding.target?.partId ?? "",
    finding.target?.relatedPartId ?? "",
    finding.target?.connectionId ?? "",
    finding.target?.interfaceId ?? "",
    finding.target?.pinId ?? "",
    finding.target?.instructionId ?? "",
    finding.target?.sensorId ?? "",
    finding.target?.subsystem ?? "",
  ].join("|");

  const semanticCheckId = normalizeSemanticCheckId(finding);
  const titleDisambiguator = finding.sourceId ? "" : finding.title.trim().toLowerCase();

  return [
    finding.domain,
    finding.kind,
    finding.verificationStatus,
    finding.code,
    semanticCheckId,
    titleDisambiguator,
    targetKey,
  ].join("::");
}

export function compareEngineeringFindings(
  a: EngineeringFinding,
  b: EngineeringFinding
): number {
  const kindDiff =
    ENGINEERING_FINDING_KIND_ORDER[a.kind] -
    ENGINEERING_FINDING_KIND_ORDER[b.kind];
  if (kindDiff !== 0) {
    return kindDiff;
  }

  // Within the same kind, surface unverified conditions ahead of verified info.
  if (a.verificationStatus !== b.verificationStatus) {
    return a.verificationStatus === "unverified" ? -1 : 1;
  }

  const domainDiff =
    ENGINEERING_DOMAIN_ORDER[a.domain] - ENGINEERING_DOMAIN_ORDER[b.domain];
  if (domainDiff !== 0) {
    return domainDiff;
  }

  const codeDiff = a.code.localeCompare(b.code);
  if (codeDiff !== 0) {
    return codeDiff;
  }

  const titleDiff = a.title.localeCompare(b.title);
  if (titleDiff !== 0) {
    return titleDiff;
  }

  return a.id.localeCompare(b.id);
}
