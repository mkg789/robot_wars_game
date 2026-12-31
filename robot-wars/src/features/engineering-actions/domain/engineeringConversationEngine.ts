import { resolvePartElectricalSpec } from "../../electrical/electricalApi";
import type {
  EngineeringFinding,
  EngineeringGuideReport,
} from "../../engineering-guide/engineeringGuideApi";
import {
  evaluateMultirotorPhysics,
  type RobotPart,
} from "../../robot-builder/mechanicalApi";
import type { MultirotorHoverTestSummary } from "../../simulation/simulationApi";
import { hardwareRegistry } from "../../../hardware";
import type {
  EngineeringAction,
  EngineeringActionContext,
  EngineeringActionProposal,
  EngineeringConversationContextProvider,
  EngineeringConversationContextSnapshot,
  EngineeringConversationIntent,
  EngineeringConversationMessage,
  EngineeringConversationRequest,
  EngineeringConversationResponse,
  EngineeringConversationResponseProvider,
  EngineeringConversationState,
  EngineeringFindingSolution,
  EngineeringSolutionAlternative,
} from "../types/engineeringActions.types";
import {
  defaultEngineeringActionRegistry,
  type EngineeringActionRegistry,
} from "./actionRegistry";
import { computeAssemblyActionFingerprint } from "./stateFingerprint";
import { suggestFindingSolution } from "./suggestFindingSolution";

function dedupeStrings(items: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function formatProposalPreviewMetrics(
  proposal: EngineeringActionProposal
): string | null {
  const { beforeSummary, afterSummary } = proposal.preview;
  if (beforeSummary.length === 0 && afterSummary.length === 0) return null;

  const pairs: string[] = [];
  const count = Math.min(beforeSummary.length, afterSummary.length);
  for (let i = 0; i < count; i += 1) {
    const before = beforeSummary[i];
    const after = afterSummary[i];
    if (before.label === after.label && before.value !== after.value) {
      pairs.push(`${before.label}: ${before.value} -> ${after.value}`);
    } else {
      pairs.push(`${after.label}: ${after.value}`);
    }
  }
  if (pairs.length === 0 && afterSummary.length > 0) {
    return afterSummary.map((m) => `${m.label}: ${m.value}`).join("; ");
  }
  return pairs.join("; ");
}

function collectTargetParts(
  finding: EngineeringFinding,
  actionContext: EngineeringActionContext
): {
  readonly targetParts: readonly RobotPart[];
  readonly missingPartIds: readonly string[];
} {
  const requestedIds = Array.from(
    new Set(
      [
        finding.target?.partId,
        finding.target?.relatedPartId,
        ...(finding.target?.affectedPartIds ?? []),
      ].filter((id): id is string => Boolean(id))
    )
  );

  const byId = new Map(actionContext.parts.map((p) => [p.id, p]));
  const targetParts: RobotPart[] = [];
  const missingPartIds: string[] = [];
  for (const id of requestedIds) {
    const part = byId.get(id);
    if (part) {
      targetParts.push(part);
    } else {
      missingPartIds.push(id);
    }
  }
  return { targetParts, missingPartIds };
}

function formatFindingMetrics(finding: EngineeringFinding): readonly string[] {
  if (!finding.metrics) return [];
  return Object.entries(finding.metrics).map(
    ([key, value]) => `${key}: ${String(value)}`
  );
}

/**
 * Retrieves deterministic engineering context for a finding directly from
 * existing Engineering Guide, EA-1/EA-2 registry, and electrical/mechanical specs.
 * Does not duplicate calculations or mutate store state.
 */
export function retrieveEngineeringConversationContext(params: {
  readonly finding: EngineeringFinding | null;
  readonly actionContext: EngineeringActionContext | null;
  readonly report?: EngineeringGuideReport | null;
  readonly latestFlightTest?: MultirotorHoverTestSummary | null;
  readonly allowAutomaticActions?: boolean;
  readonly registry?: EngineeringActionRegistry;
}): EngineeringConversationContextSnapshot {
  const {
    finding,
    actionContext,
    report = null,
    latestFlightTest = null,
    allowAutomaticActions = true,
    registry = defaultEngineeringActionRegistry,
  } = params;

  const missingContextReasons: string[] = [];
  if (!finding) {
    missingContextReasons.push("No Engineering Guide finding is selected.");
  }
  if (!actionContext) {
    missingContextReasons.push(
      "Current robot assembly and electrical context is unavailable."
    );
  }
  if (!report) {
    missingContextReasons.push(
      "Full Engineering Guide report snapshot was not supplied; cross-domain checks may be partial."
    );
  } else if (report.isIncomplete) {
    missingContextReasons.push(
      `Engineering analysis is incomplete for domains: ${report.incompleteDomains.join(", ")}.`
    );
  }

  const stateFingerprint = actionContext
    ? computeAssemblyActionFingerprint(actionContext)
    : "missing-context";

  if (!finding || !actionContext) {
    return {
      finding,
      solution: null,
      stateFingerprint,
      allowAutomaticActions,
      report,
      actionContext,
      latestFlightTest,
      availableActions: [],
      proposals: [],
      targetParts: [],
      verifiedFacts: [],
      assumptions: [],
      unavailableDetails: dedupeStrings(missingContextReasons),
      missingContextReasons: dedupeStrings(missingContextReasons),
    };
  }

  const solution = suggestFindingSolution({
    finding,
    context: actionContext,
    registry,
    allowAutomaticActions,
  });

  const proposals: readonly EngineeringActionProposal[] =
    allowAutomaticActions && finding.kind !== "passed"
      ? registry.resolveProposalsForFinding(finding, actionContext)
      : [];

  const availableActions = proposals.map<EngineeringAction>((proposal) => ({
    actionId: proposal.actionId,
    findingId: proposal.findingId,
    findingCode: proposal.findingCode,
    domain: proposal.domain,
    kind: proposal.kind,
    title: proposal.title,
    explanation: proposal.explanation,
    isApplicable: proposal.isApplicable,
    inapplicabilityReason: proposal.validation.blockingReason,
    affectedPartIds: proposal.affectedPartIds,
    affectedConnectionIds: proposal.affectedConnectionIds,
    validationStatus: proposal.validation.valid ? "valid" : "invalid",
  }));

  const { targetParts, missingPartIds } = collectTargetParts(
    finding,
    actionContext
  );
  if (missingPartIds.length > 0) {
    missingContextReasons.push(
      `Referenced part ID(s) not present in current assembly: ${missingPartIds.join(", ")}.`
    );
  }

  const verifiedFacts: string[] = [];
  const assumptions: string[] = [];
  const unavailableDetails: string[] = [];

  if (finding.verificationStatus === "verified") {
    verifiedFacts.push(
      `Diagnostic "${finding.title}" (${finding.domain}/${finding.kind}) is verified from active engineering checks.`
    );
  } else {
    unavailableDetails.push(
      `Finding "${finding.title}" is marked UNVERIFIED${finding.provenance ? ` (${finding.provenance})` : ""}; underlying parameters may be incomplete.`
    );
  }

  if (finding.conditionEvaluated) {
    verifiedFacts.push(`Condition evaluated: ${finding.conditionEvaluated}`);
  }
  const metrics = formatFindingMetrics(finding);
  if (metrics.length > 0) {
    verifiedFacts.push(`Measured metrics: ${metrics.join(", ")}.`);
  }
  if (finding.origin === "runtime") {
    verifiedFacts.push("Origin: observed during active Simulation runtime.");
  }

  for (const part of targetParts) {
    const partProvenance = part.engineeringSpec?.generalProvenance;
    if (partProvenance) {
      if (partProvenance.method === "estimated") {
        assumptions.push(
          `${part.name} mechanical properties are estimated${partProvenance.basis ? ` (${partProvenance.basis})` : ""}.`
        );
      } else if (partProvenance.method === "unknown") {
        unavailableDetails.push(
          `${part.name} mechanical provenance is unknown.`
        );
      } else {
        verifiedFacts.push(
          `${part.name}: mass ${part.mass} kg (provenance: ${partProvenance.method}).`
        );
      }
    }

    const elecSpec = resolvePartElectricalSpec(part);
    if (elecSpec) {
      if (elecSpec.provenance.method === "estimated") {
        assumptions.push(
          `${part.name} electrical spec is estimated (${elecSpec.provenance.basis}).`
        );
      } else if (elecSpec.provenance.method === "unknown") {
        unavailableDetails.push(
          `${part.name} lacks verified electrical catalogue specifications.`
        );
      } else {
        verifiedFacts.push(
          `${part.name} electrical spec verified via ${elecSpec.provenance.method}.`
        );
      }
      for (const assumption of elecSpec.assumptions) {
        assumptions.push(`${part.name}: ${assumption}`);
      }
      for (const unknown of elecSpec.unknownFields) {
        unavailableDetails.push(`${part.name} unknown field: ${unknown}`);
      }
    }
  }

  if (!allowAutomaticActions) {
    assumptions.push(
      "Simulation mode enforces read-only engineering inspection; hardware changes must be previewed and applied in Workshop or Electrical."
    );
  }

  for (const proposal of proposals) {
    for (const w of proposal.preview.warnings) {
      assumptions.push(`Action "${proposal.title}": ${w}`);
    }
  }

  if (report?.isIncomplete) {
    unavailableDetails.push(
      `Partial report: ${report.incompleteDomains.join(", ")} advisor(s) did not complete.`
    );
  }

  return {
    finding,
    solution,
    stateFingerprint,
    allowAutomaticActions,
    report,
    actionContext,
    latestFlightTest,
    availableActions,
    proposals,
    targetParts,
    verifiedFacts: dedupeStrings(verifiedFacts),
    assumptions: dedupeStrings(assumptions),
    unavailableDetails: dedupeStrings([
      ...unavailableDetails,
      ...missingContextReasons,
    ]),
    missingContextReasons: dedupeStrings(missingContextReasons),
  };
}

export const defaultEngineeringConversationContextProvider: EngineeringConversationContextProvider =
  {
    retrieveContext: (params) => retrieveEngineeringConversationContext(params),
  };

/**
 * Classifies user questions into bounded deterministic intents.
 * Unknown or unanswerable queries return `"unsupported"` rather than guessing.
 */
export function classifyEngineeringConversationIntent(
  question: string
): EngineeringConversationIntent {
  const q = question.trim().toLowerCase();
  if (!q) return "unsupported";

  // Detect explicit action/fix execution requests before general "how to fix manually"
  if (
    /\b(what[- ]?if|swap to|switch to|try 4s|try 5045|try 1045|heavy-duty-lipo|compact-lipo|standard-lipo|esc-4in1-35a|compare with)\b/.test(
      q
    )
  ) {
    return "drone-what-if";
  }

  if (
    /\b(explain crash|why did it crash|flight test|hover test|flip on takeoff|yaw spin|pid oscillation|crash trace|fix crash)\b/.test(
      q
    )
  ) {
    return "drone-flight-crash";
  }

  if (
    /\b(how long will it fly|flight time|hover time|battery life|hover throttle|twr|thrust[- ]to[- ]weight)\b/.test(
      q
    )
  ) {
    return "drone-flight-time";
  }

  if (
    /\b(lift off|safe to fly|pre[- ]?flight|flight ready|readiness|can it fly|will it fly|imbalanced|balance)\b/.test(
      q
    )
  ) {
    return "drone-readiness";
  }

  if (
    /\b(pdb|overloaded|bec|c[- ]rating|voltage sag|brownout|wiring safety|current headroom)\b/.test(
      q
    )
  ) {
    return "drone-power-safety";
  }

  if (
    /\b(manual|manually|by hand|step[- ]by[- ]step|steps|without auto|walkthrough|how do i fix|how can i fix|how to fix)\b/.test(
      q
    )
  ) {
    return "manual-fix";
  }

  if (
    /\b(alternative|alternatives|other ways?|other options?|options?|trade[- ]?offs?|compare|what else|instead|another way)\b/.test(
      q
    )
  ) {
    return "alternatives";
  }

  if (
    /\b(fix this|fix it|fix the issue|apply fix|apply a fix|auto[- ]?fix|repair this|repair it|solve this|solve it|open preview|generate proposal|make a proposal)\b/.test(
      q
    )
  ) {
    return "request-fix";
  }

  if (
    /\b(impact|consequence|consequences|affect|effect|effects|happen if|risk|danger|hurt|degrade|problem for the robot)\b/.test(
      q
    )
  ) {
    return "robot-impact";
  }

  if (
    /\b(why|cause|caused|root cause|happening|occurred|occur|triggered|reason)\b/.test(
      q
    )
  ) {
    return "why-occurred";
  }

  if (
    /\b(summary|summarize|overview|what is wrong|what's wrong|explain this|status)\b/.test(
      q
    )
  ) {
    return "summary";
  }

  return "unsupported";
}

function buildManualAlternativesForFinding(params: {
  readonly finding: EngineeringFinding;
  readonly solution: EngineeringFindingSolution;
  readonly proposals: readonly EngineeringActionProposal[];
  readonly targetParts: readonly RobotPart[];
}): readonly EngineeringSolutionAlternative[] {
  const { finding, solution, proposals, targetParts } = params;
  const alternatives: EngineeringSolutionAlternative[] = [];

  // 1) All verified automatic proposals from EngineeringActionRegistry
  for (const proposal of proposals) {
    const metricsSummary = formatProposalPreviewMetrics(proposal);
    const affectedLabels =
      proposal.affectedPartIds.length > 0
        ? proposal.affectedPartIds.map(
            (id) => targetParts.find((p) => p.id === id)?.name ?? id
          )
        : solution.affectedTargets;
    const tradeOffs: string[] = [
      ...proposal.preview.warnings,
      ...(proposal.affectedConnectionIds.length > 0
        ? [
            `Updates or verifies ${proposal.affectedConnectionIds.length} connection(s); check before/after wire outcomes in preview.`,
          ]
        : []),
      "Requires reviewing the Before/After preview and clicking Approve & Apply.",
    ];

    alternatives.push({
      id: `alt-auto:${proposal.actionId}`,
      title: proposal.title,
      kind: "automatic-action",
      description: metricsSummary
        ? `${proposal.explanation} (${metricsSummary})`
        : proposal.explanation,
      advantages: [
        "Deterministic EA validation runs before any state change.",
        "Atomic application with full Undo/Redo and post-apply verification.",
      ],
      tradeOffs,
      affectedTargets: affectedLabels,
      actionId: proposal.actionId,
      epistemicBasis: "verified-data",
    });
  }

  // 2) Reliable manual domain alternatives (grounded in existing findings, never inventing part specs)
  if (finding.domain === "mechanical") {
    if (
      finding.code === "high-center-of-mass" ||
      finding.code === "off-center-com-bias" ||
      finding.code === "lateral-weight-imbalance" ||
      finding.code.includes("stability")
    ) {
      alternatives.push({
        id: "alt-manual:mech-reposition",
        title: "Manually reposition heavy assemblies in Workshop",
        kind: "manual",
        description:
          "Lower or shift heavy batteries, controllers, or payloads closer to the chassis centerline using the Part Inspector.",
        advantages: [
          "Full fine-grained coordinate control including drivetrain-carrying mounts.",
          "Preserves existing component weights and inventory.",
        ],
        tradeOffs: [
          "Requires checking mechanical clearance and attachment interfaces manually.",
          "May alter packaging space for other components.",
        ],
        affectedTargets: solution.affectedTargets,
        epistemicBasis: "verified-data",
      });
      alternatives.push({
        id: "alt-manual:mech-stance",
        title: "Adjust chassis foundation or wheel stance",
        kind: "manual",
        description:
          "Widen wheelbase/track or reduce mounted payload mass when components are already mounted as low as clearance allows.",
        advantages: [
          "Improves static and dynamic tipping margin without crowding upper mounts.",
        ],
        tradeOffs: [
          "Increases overall chassis footprint or requires rethinking component mass budget.",
        ],
        affectedTargets: solution.affectedTargets,
        epistemicBasis: "assumption",
      });
    } else {
      alternatives.push({
        id: "alt-manual:mech-inspect",
        title: `Manual Workshop inspection (${solution.recommendedWorkspace})`,
        kind: "manual",
        description:
          finding.correctiveAction ??
          "Adjust attachment parent, coordinate transforms, or part choice manually in Workshop Inspector.",
        advantages: [
          "Handles locked foundation/drivetrain parts and custom spatial trade-offs.",
        ],
        tradeOffs: ["Manual verification required after editing."],
        affectedTargets: solution.affectedTargets,
        epistemicBasis: "verified-data",
      });
    }
  } else if (finding.domain === "electrical") {
    if (
      finding.code === "voltage-mismatch" ||
      finding.code === "current-limit-exceeded" ||
      finding.code === "rail-current-exceeded" ||
      finding.code === "driver-peak-current-exceeded" ||
      finding.code === "rail-peak-current-demand" ||
      finding.code === "rail-current-headroom-tight"
    ) {
      alternatives.push({
        id: "alt-manual:elec-rebalance-rail",
        title: "Re-wire or split loads across compatible rails in Electrical",
        kind: "manual",
        description:
          "Move downstream consumers to a compatible regulated rail or dedicate separate regulators/drivers to parallel loads.",
        advantages: [
          "Can keep existing components if an alternate compatible supply interface is available.",
        ],
        tradeOffs: [
          "Adds wiring paths and requires checking wire polarity/ground reference.",
        ],
        affectedTargets: solution.affectedTargets,
        epistemicBasis: "verified-data",
      });
      alternatives.push({
        id: "alt-manual:elec-catalogue-swap",
        title: "Select an alternate Electrical Catalogue component manually",
        kind: "manual",
        description:
          "Choose a catalogue battery, regulator, or motor driver rated for the load and re-wire affected interfaces.",
        advantages: [
          "Supports upgrades even when multi-terminal remapping is not 1-to-1.",
        ],
        tradeOffs: [
          "Non-drop-in replacements require manually re-connecting changed interfaces/pins.",
        ],
        affectedTargets: solution.affectedTargets,
        epistemicBasis: "assumption",
      });
    } else {
      alternatives.push({
        id: "alt-manual:elec-wiring",
        title: "Update wiring or pin assignments in Electrical Workspace",
        kind: "manual",
        description:
          finding.correctiveAction ??
          "Inspect power, ground, and signal pins manually and wire explicit return paths.",
        advantages: [
          "Resolves ambiguous multi-supply buses or non-catalogue interfaces accurately.",
        ],
        tradeOffs: ["Requires verifying continuity and pin compatibility by hand."],
        affectedTargets: solution.affectedTargets,
        epistemicBasis: "verified-data",
      });
    }
  } else if (finding.domain === "programming") {
    alternatives.push({
      id: "alt-manual:prog-refactor",
      title: "Refactor instruction block sequence in Program Builder",
      kind: "manual",
      description:
        finding.correctiveAction ??
        "Update control-flow structure, loop bounds, or motor/sensor block configuration in Program Builder.",
      advantages: [
        "Adapts autonomy behavior directly without changing physical hardware.",
      ],
      tradeOffs: ["Must match physically installed and wired sensors/motors."],
      affectedTargets: solution.affectedTargets,
      epistemicBasis: "verified-data",
    });
    alternatives.push({
      id: "alt-manual:prog-hardware",
      title: "Add or wire referenced hardware sensors/drivers",
      kind: "manual",
      description:
        "If instructions reference uninstalled hardware, install the sensor in Workshop and wire signal/power in Electrical.",
      advantages: ["Preserves your intended autonomous logic as written."],
      tradeOffs: ["Adds hardware cost, mass, and power draw."],
      affectedTargets: solution.affectedTargets,
      epistemicBasis: "assumption",
    });
  } else {
    alternatives.push({
      id: "alt-manual:sim-adjust",
      title: `Resolve root cause in ${solution.recommendedWorkspace}`,
      kind: "manual",
      description:
        finding.correctiveAction ??
        "Address the physical, electrical, or program fault in the build workspaces, then reset and re-run Simulation.",
      advantages: ["Addresses the root cause reflected in physics telemetry."],
      tradeOffs: ["Simulation remains read-only; apply edits outside Simulation."],
      affectedTargets: solution.affectedTargets,
      epistemicBasis: "verified-data",
    });
  }

  return alternatives;
}

/**
 * Computes grounded solution alternatives (automatic actions paired with manual
 * engineering alternatives) without inventing component specs or metrics.
 */
export function buildFindingAlternatives(
  context: EngineeringConversationContextSnapshot
): readonly EngineeringSolutionAlternative[] {
  if (!context.finding || !context.solution) return [];
  if (context.finding.kind === "passed") return [];
  return buildManualAlternativesForFinding({
    finding: context.finding,
    solution: context.solution,
    proposals: context.proposals,
    targetParts: context.targetParts,
  });
}

function buildContextSections(
  context: EngineeringConversationContextSnapshot
): {
  readonly verifiedData?: readonly string[];
  readonly assumptions?: readonly string[];
  readonly unavailableInfo?: readonly string[];
} {
  return {
    ...(context.verifiedFacts.length > 0
      ? { verifiedData: context.verifiedFacts }
      : {}),
    ...(context.assumptions.length > 0
      ? { assumptions: context.assumptions }
      : {}),
    ...(context.unavailableDetails.length > 0
      ? { unavailableInfo: context.unavailableDetails }
      : {}),
  };
}

function buildDroneWhatIfResponse(
  question: string,
  context: EngineeringConversationContextSnapshot,
  sections: ReturnType<typeof buildContextSections>
): EngineeringConversationResponse | null {
  const actionCtx = context.actionContext;
  if (!actionCtx?.foundation) return null;
  const before =
    context.report?.droneProfile ??
    evaluateMultirotorPhysics({
      foundation: actionCtx.foundation,
      parts: actionCtx.parts,
      connections: actionCtx.connections,
      electricalConnections: actionCtx.electricalConnections,
    });
  if (!before) return null;

  const q = question.toLowerCase();
  let label = "";
  const clonedParts: RobotPart[] = actionCtx.parts.map((p) => ({
    ...p,
    position: [...p.position] as [number, number, number],
    rotation: [...p.rotation] as [number, number, number],
    size: [...p.size] as [number, number, number],
  }));

  if (q.includes("5045")) {
    label = "Swap propellers to 5×4.5\" tri-blade (prop-5045)";
    for (const part of clonedParts) {
      const mod = hardwareRegistry.resolveForPart(part);
      if (mod?.specs.propellerProfile) {
        const nextId =
          mod.specs.propellerProfile.spinDirection === "cw"
            ? "prop-5045-cw"
            : "prop-5045-ccw";
        const nextMod = hardwareRegistry.get(nextId);
        if (nextMod) {
          part.wheelCatalogueId = nextId;
          part.name = nextMod.name;
          part.mass = nextMod.specs.massKg;
          part.massKg = nextMod.specs.massKg;
          part.size = [
            nextMod.specs.dimensions.length,
            nextMod.specs.dimensions.height,
            nextMod.specs.dimensions.width,
          ];
        }
      }
    }
  } else if (q.includes("heavy-duty-lipo") || /\b4s\b/.test(q)) {
    label = "Swap battery to 4S 5000mAh LiPo (heavy-duty-lipo)";
    const bat = clonedParts.find((p) => p.type === "Battery");
    const nextMod = hardwareRegistry.get("heavy-duty-lipo");
    if (bat && nextMod) {
      bat.batteryCatalogueId = "heavy-duty-lipo";
      bat.name = nextMod.name;
      bat.mass = nextMod.specs.massKg;
      bat.massKg = nextMod.specs.massKg;
      bat.size = [
        nextMod.specs.dimensions.length,
        nextMod.specs.dimensions.height,
        nextMod.specs.dimensions.width,
      ];
    }
  } else if (q.includes("compact-lipo") || /\b2s\b/.test(q)) {
    label = "Swap battery to 2S compact LiPo (compact-lipo)";
    const bat = clonedParts.find((p) => p.type === "Battery");
    const nextMod = hardwareRegistry.get("compact-lipo");
    if (bat && nextMod) {
      bat.batteryCatalogueId = "compact-lipo";
      bat.name = nextMod.name;
      bat.mass = nextMod.specs.massKg;
      bat.massKg = nextMod.specs.massKg;
      bat.size = [
        nextMod.specs.dimensions.length,
        nextMod.specs.dimensions.height,
        nextMod.specs.dimensions.width,
      ];
    }
  } else if (q.includes("esc-4in1-35a") || q.includes("4-in-1")) {
    label = "Upgrade PDB to 35A 4-in-1 Brushless ESC (esc-4in1-35a)";
    const pdbIdx = clonedParts.findIndex(
      (p) => hardwareRegistry.resolveForPart(p)?.id === "elec-pdb-xt60"
    );
    const nextMod = hardwareRegistry.get("esc-4in1-35a");
    if (pdbIdx >= 0 && nextMod) {
      const target = clonedParts[pdbIdx];
      clonedParts[pdbIdx] = {
        ...target,
        type: "Motor Driver",
        name: nextMod.name,
        powerModuleCatalogueId: undefined,
        electricalCatalogueId: undefined,
        motorDriverCatalogueId: "esc-4in1-35a",
        mass: nextMod.specs.massKg,
        massKg: nextMod.specs.massKg,
        size: [
          nextMod.specs.dimensions.length,
          nextMod.specs.dimensions.height,
          nextMod.specs.dimensions.width,
        ],
      };
    }
  } else {
    return null;
  }

  const after = evaluateMultirotorPhysics({
    foundation: actionCtx.foundation,
    parts: clonedParts,
    connections: actionCtx.connections,
    electricalConnections: actionCtx.electricalConnections,
  });
  if (!after) return null;

  const ftBefore = before.flightTime
    ? `${before.flightTime.minMinutes.toFixed(1)}–${before.flightTime.maxMinutes.toFixed(1)} min`
    : "N/A";
  const ftAfter = after.flightTime
    ? `${after.flightTime.minMinutes.toFixed(1)}–${after.flightTime.maxMinutes.toFixed(1)} min`
    : "N/A";
  const newWarnings = after.diagnostics.filter(
    (d) => d.severity === "error" || d.severity === "warning"
  );
  const beforeWarnCount = before.diagnostics.filter(
    (d) => d.severity === "error" || d.severity === "warning"
  ).length;

  return {
    intent: "drone-what-if",
    text: `What-If (${label}) — simulated in memory (no changes made): AUW ${(before.mass.totalAuwKg * 1000).toFixed(0)} g -> ${(after.mass.totalAuwKg * 1000).toFixed(0)} g; TWR ${before.propulsion.thrustToWeightRatio.toFixed(2)}:1 -> ${after.propulsion.thrustToWeightRatio.toFixed(2)}:1; Hover throttle ${before.propulsion.estimatedHoverThrottlePct.toFixed(1)}% -> ${after.propulsion.estimatedHoverThrottlePct.toFixed(1)}%; Est. hover time ${ftBefore} -> ${ftAfter}; Warnings/errors ${beforeWarnCount} -> ${newWarnings.length}.`,
    sections: {
      ...sections,
      verifiedData: [
        ...(sections.verifiedData ?? []),
        `AUW: ${(before.mass.totalAuwKg * 1000).toFixed(0)} g -> ${(after.mass.totalAuwKg * 1000).toFixed(0)} g`,
        `TWR: ${before.propulsion.thrustToWeightRatio.toFixed(2)}:1 -> ${after.propulsion.thrustToWeightRatio.toFixed(2)}:1`,
        `Hover throttle: ${before.propulsion.estimatedHoverThrottlePct.toFixed(1)}% -> ${after.propulsion.estimatedHoverThrottlePct.toFixed(1)}%`,
        `Flight time: ${ftBefore} -> ${ftAfter}`,
        ...(newWarnings.slice(0, 3).map((d) => `After [${d.severity.toUpperCase()}]: ${d.title}`)),
      ],
    },
  };
}

/**
 * Deterministic conversation response provider adhering to the future LLM-ready
 * `EngineeringConversationResponseProvider` contract.
 */
export const deterministicEngineeringConversationProvider: EngineeringConversationResponseProvider =
  {
    id: "deterministic-engineering-provider",
    kind: "deterministic",
    respond(request: EngineeringConversationRequest): EngineeringConversationResponse {
      const { question, context } = request;
      const intent = classifyEngineeringConversationIntent(question);
      const sections = buildContextSections(context);

      // Grounded multirotor intents (use live droneProfile + causalGroups directly)
      const droneProfile =
        context.report?.droneProfile ??
        (context.actionContext?.foundation
          ? evaluateMultirotorPhysics({
              foundation: context.actionContext.foundation,
              parts: context.actionContext.parts,
              connections: context.actionContext.connections,
              electricalConnections: context.actionContext.electricalConnections,
            })
          : null);

      if (intent === "drone-flight-crash" && context.latestFlightTest) {
        const ft = context.latestFlightTest;
        const causalSummary =
          context.report?.causalGroups && context.report.causalGroups.length > 0
            ? ` Active root-cause group(s): ${context.report.causalGroups.map((g) => g.title).join("; ")}.`
            : "";
        const failureLines =
          ft.failures.length > 0
            ? ft.failures.map(
                (f) =>
                  `[${f.code}] ${f.title}: ${f.message} Fix: ${f.rootCauseHint}`
              )
            : [];
        const dpLine = droneProfile
          ? `Build profile: AUW ${(droneProfile.mass.totalAuwKg * 1000).toFixed(0)} g, TWR ${droneProfile.propulsion.thrustToWeightRatio.toFixed(2)}:1, CoM–CoT ${droneProfile.comCotOffset.pctOfWheelbase.toFixed(1)}%, parity ${droneProfile.parity.status}.`
          : `Build mass ${ft.massKg.toFixed(3)} kg, TWR ${ft.twr.toFixed(2)}:1.`;

        const lead =
          ft.failures.length > 0
            ? `6-DoF hover test outcome: ${ft.outcome.toUpperCase()} (${ft.failures.length} failure code(s): ${ft.failureCodes.join(", ")}). Peak roll ${ft.peakRollDeg.toFixed(1)}°, pitch ${ft.peakPitchDeg.toFixed(1)}°, yaw rate ${ft.peakYawRateDegS.toFixed(1)}°/s; min pack voltage ${ft.minPackVoltageV.toFixed(2)} V (${ft.minCellVoltageV.toFixed(2)} V/cell); max motor throttle ${ft.maxMotorThrottlePct.toFixed(0)}% (saturation ${ft.saturationPct.toFixed(1)}%). ${ft.failures.map((f) => f.rootCauseHint).join(" ")}${causalSummary}`
            : `6-DoF hover test outcome: ${ft.outcome.toUpperCase()} — held ${ft.finalAltitudeM.toFixed(2)} m (target ${ft.targetAltitudeM.toFixed(1)} m), peak tilt ${ft.peakTiltDeg.toFixed(1)}°, min voltage ${ft.minPackVoltageV.toFixed(2)} V, max motor ${ft.maxMotorThrottlePct.toFixed(0)}%.${causalSummary}`;

        return {
          intent,
          text: lead,
          sections: {
            ...sections,
            verifiedData: [
              ...(sections.verifiedData ?? []),
              `Outcome: ${ft.outcome} (PID: ${ft.pidPreset}, fault: ${ft.faultPreset}, target ${ft.targetAltitudeM.toFixed(1)} m for ${ft.durationS.toFixed(1)} s)`,
              `Peak attitude: roll ${ft.peakRollDeg.toFixed(1)}°, pitch ${ft.peakPitchDeg.toFixed(1)}°, yaw ${ft.peakYawDeg.toFixed(1)}°, yaw rate ${ft.peakYawRateDegS.toFixed(1)}°/s`,
              `Power & saturation: min ${ft.minPackVoltageV.toFixed(2)} V (${ft.minCellVoltageV.toFixed(2)} V/cell), max motor ${ft.maxMotorThrottlePct.toFixed(1)}%, sat ${ft.saturationPct.toFixed(1)}% (${ft.saturationEvents} events)`,
              dpLine,
              ...failureLines,
            ],
          },
        };
      }

      if (droneProfile) {
        if (intent === "drone-what-if") {
          const whatIf = buildDroneWhatIfResponse(question, context, sections);
          if (whatIf) return whatIf;
        }
        if (intent === "drone-readiness") {
          const blocking = droneProfile.diagnostics.filter((d) => d.severity === "error");
          const warnings = droneProfile.diagnostics.filter((d) => d.severity === "warning");
          const statusLead =
            blocking.length > 0
              ? `NOT safe to fly yet (${blocking.length} error(s), ${warnings.length} warning(s)).`
              : warnings.length > 0
                ? `Flyable with caution (${warnings.length} warning(s)).`
                : "Pre-flight checks look healthy (still verify motor spins props-off before first hover).";
          const topIssues = [...blocking, ...warnings]
            .slice(0, 3)
            .map((d) => d.title)
            .join("; ");
          return {
            intent,
            text: `${statusLead} AUW ${(droneProfile.mass.totalAuwKg * 1000).toFixed(0)} g, TWR ${droneProfile.propulsion.thrustToWeightRatio.toFixed(2)}:1 (${droneProfile.propulsion.flightClass}), CoM–CoT offset ${(droneProfile.comCotOffset.horizontalM * 1000).toFixed(1)} mm (${droneProfile.comCotOffset.pctOfWheelbase.toFixed(1)}%), props ${droneProfile.parity.status}.${topIssues ? ` Top items: ${topIssues}.` : ""}`,
            sections,
          };
        }
        if (intent === "drone-flight-time") {
          const ftText = droneProfile.flightTime
            ? `${droneProfile.flightTime.minMinutes.toFixed(1)}–${droneProfile.flightTime.maxMinutes.toFixed(1)} min (${droneProfile.flightTime.usableEnergyWh.toFixed(2)} Wh usable @ 80% DoD)`
            : "unavailable (requires battery pack and 4 mounted propellers)";
          return {
            intent,
            text: `Estimated hover flight time: ${ftText}. TWR is ${droneProfile.propulsion.thrustToWeightRatio.toFixed(2)}:1 with ~${droneProfile.propulsion.estimatedHoverThrottlePct.toFixed(1)}% ideal hover throttle drawing ~${droneProfile.propulsion.estimatedHoverCurrentA.toFixed(1)} A total.`,
            sections,
          };
        }
        if (intent === "drone-power-safety") {
          const e = droneProfile.electrical;
          const issues: string[] = [];
          if (e.pdbContA !== null && (e.motorTotalContA > e.pdbContA || (e.pdbPeakA !== null && e.motorTotalBurstA > e.pdbPeakA))) {
            issues.push(`PDB (${e.pdbContA} A/${e.pdbPeakA ?? "?"} A) overloaded by ${e.motorTotalContA.toFixed(0)} A/${e.motorTotalBurstA.toFixed(0)} A motors`);
          }
          if (e.becContentionDetected) {
            issues.push(`Multi-BEC contention across ${e.becSourcePartIds.length} ESCs`);
          }
          const voltDiags = droneProfile.diagnostics.filter((d) => d.code === "drone-voltage-kv-mismatch");
          if (voltDiags.length > 0) issues.push(voltDiags[0].title);
          return {
            intent,
            text: `Power-chain status: ${e.motorTotalContA.toFixed(0)} A cont / ${e.motorTotalBurstA.toFixed(0)} A burst motor demand, battery ${e.batteryContDischargeA?.toFixed(0) ?? "?"} A cont / ${e.batteryPeakDischargeA?.toFixed(0) ?? "?"} A peak, XT60 guideline ${e.xt60LimitA} A, BEC contention ${e.becContentionDetected ? "DETECTED" : "none"}.${issues.length > 0 ? ` Hazards: ${issues.join("; ")}.` : " No active power-chain faults."}`,
            sections,
          };
        }
      }

      // Missing finding or assembly context guard
      if (!context.finding || !context.solution) {
        return {
          intent,
          text:
            "Required engineering context is missing, so I cannot provide grounded advice for this finding yet. Select an active Engineering Guide finding while the robot configuration is loaded.",
          sections,
          clarificationPrompt:
            "Select a finding in Engineering Guide and ask why it occurred, its robot impact, alternatives, manual steps, or to preview a fix.",
        };
      }

      const { finding, solution, availableActions, proposals } = context;

      if (finding.kind === "passed") {
        if (intent === "request-fix") {
          return {
            intent,
            text: `No fix is needed: "${finding.title}" is a passed verification check. ${solution.impactOnRobot}`,
            sections,
          };
        }
        if (intent === "unsupported") {
          return {
            intent: "unsupported",
            text: `I cannot answer "${question.trim()}" from deterministic diagnostics on passed check "${finding.title}". I can explain what condition passed or summarize its verified status.`,
            sections,
            clarificationPrompt:
              "Try asking: \"What passed?\" or \"Why did this check pass?\"",
          };
        }
        return {
          intent,
          text: `Passed check: "${finding.title}". ${finding.explanation} ${solution.whyItIsHappening}`,
          sections,
        };
      }

      if (intent === "why-occurred") {
        const lines = [
          `Root cause for "${finding.title}": ${finding.explanation}`,
          solution.whyItIsHappening,
        ];
        if (context.missingContextReasons.length > 0) {
          lines.push(
            `Context caveat: ${context.missingContextReasons.join(" ")}`
          );
        }
        return {
          intent,
          text: lines.join(" "),
          sections,
        };
      }

      if (intent === "robot-impact") {
        const impactLine =
          finding.consequence ?? solution.impactOnRobot;
        const severityNote =
          finding.kind === "error"
            ? "This is a blocking Error that should be resolved before trusting simulation or combat readiness."
            : finding.kind === "warning"
              ? "This is a Warning that can degrade performance, margin, or reliability under load."
              : "This is an informational optimization suggestion.";
        return {
          intent,
          text: `Impact on robot: ${impactLine} ${severityNote}`,
          sections,
        };
      }

      if (intent === "alternatives") {
        const alternatives = buildFindingAlternatives(context);
        const autoCount = alternatives.filter(
          (a) => a.kind === "automatic-action"
        ).length;
        const manualCount = alternatives.filter(
          (a) => a.kind === "manual"
        ).length;
        const primaryActionId = availableActions[0]?.actionId;

        const lead =
          autoCount > 0
            ? `Found ${autoCount} automatic Quick Fix option(s) and ${manualCount} manual alternative(s) for "${finding.title}". Automatic fixes open a Before/After preview requiring your approval.`
            : `No automatic Quick Fix action is safely available for "${finding.title}" (${solution.unavailabilityReason ?? "see constraints"}). Here are ${manualCount} manual engineering alternative(s) grounded in verified diagnostics:`;

        return {
          intent,
          text: lead,
          sections,
          alternatives,
          ...(primaryActionId ? { recommendedActionId: primaryActionId } : {}),
        };
      }

      if (intent === "manual-fix") {
        const stepsText =
          solution.manualSteps.length > 0
            ? solution.manualSteps
                .map((s, idx) => `${idx + 1}. ${s}`)
                .join(" ")
            : solution.recommendedCorrection;
        const targetText =
          solution.affectedTargets.length > 0
            ? ` Affected target(s): ${solution.affectedTargets.join(", ")}.`
            : "";
        return {
          intent,
          text: `Manual correction (${solution.recommendedWorkspace}): ${stepsText}${targetText}`,
          sections,
        };
      }

      if (intent === "request-fix") {
        if (!context.allowAutomaticActions) {
          return {
            intent,
            text: `Automatic modifications are disabled in Simulation view so live physics state stays read-only. ${solution.unavailabilityReason ?? `Switch to ${solution.recommendedWorkspace} to preview/apply changes.`}`,
            sections,
          };
        }

        if (availableActions.length > 0 && proposals.length > 0) {
          const primaryProposal = proposals[0];
          const previewMetrics = formatProposalPreviewMetrics(primaryProposal);
          return {
            intent,
            text: `Prepared an immutable fix proposal: "${primaryProposal.title}"${previewMetrics ? ` (${previewMetrics})` : ""}. Review the Before/After preview card and click "Approve & Apply" to commit it — nothing has been modified yet.`,
            sections,
            recommendedActionId: primaryProposal.actionId,
            openFixPreviewActionId: primaryProposal.actionId,
          };
        }

        return {
          intent,
          text: `Automatic fix is unavailable for "${finding.title}": ${solution.unavailabilityReason ?? "No safe automatic handler applies."} Recommended manual workflow in ${solution.recommendedWorkspace}: ${solution.manualSteps[0] ?? solution.recommendedCorrection}`,
          sections,
        };
      }

      if (intent === "summary") {
        return {
          intent,
          text: `${solution.summary}. ${solution.whatIsWrong}: ${solution.whyItIsHappening} Recommended correction: ${solution.recommendedCorrection}`,
          sections,
          ...(availableActions[0]
            ? { recommendedActionId: availableActions[0].actionId }
            : {}),
        };
      }

      // Unsupported / ambiguous / out-of-scope question: never pretend or hallucinate
      return {
        intent: "unsupported",
        text: `I cannot reliably answer "${question.trim()}" from the current deterministic engineering diagnostics and component specifications. To avoid guessing unverified behavior, I only answer questions grounded in "${finding.title}" (${finding.domain}) and the EA-1/EA-2 action registry.`,
        sections,
        clarificationPrompt:
          'Could you rephrase using one of the supported engineering questions? You can ask: "Why did this happen?", "What impact does this have on the robot?", "What are the alternatives?", "How do I fix this manually?", or "Fix this issue".',
      };
    },
  };

export interface EngineeringConversationEngine {
  readonly contextProvider: EngineeringConversationContextProvider;
  readonly responseProvider: EngineeringConversationResponseProvider;
  readonly createConversation: (params: {
    readonly finding: EngineeringFinding;
    readonly actionContext: EngineeringActionContext;
    readonly report?: EngineeringGuideReport | null;
    readonly latestFlightTest?: MultirotorHoverTestSummary | null;
    readonly allowAutomaticActions?: boolean;
  }) => EngineeringConversationState;
  readonly sendMessage: (params: {
    readonly conversation: EngineeringConversationState;
    readonly question: string;
    readonly finding: EngineeringFinding;
    readonly actionContext: EngineeringActionContext;
    readonly report?: EngineeringGuideReport | null;
    readonly latestFlightTest?: MultirotorHoverTestSummary | null;
    readonly allowAutomaticActions?: boolean;
  }) => {
    readonly conversation: EngineeringConversationState;
    readonly assistantMessage: EngineeringConversationMessage;
    readonly openFixPreviewActionId?: string;
    readonly wasStaleBeforeTurn: boolean;
  };
  readonly refreshContext: (params: {
    readonly conversation: EngineeringConversationState;
    readonly finding: EngineeringFinding;
    readonly actionContext: EngineeringActionContext;
    readonly report?: EngineeringGuideReport | null;
    readonly latestFlightTest?: MultirotorHoverTestSummary | null;
    readonly allowAutomaticActions?: boolean;
  }) => EngineeringConversationState;
}

let conversationTurnSeq = 0;
function nextMessageId(prefix: string): string {
  conversationTurnSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${conversationTurnSeq}`;
}

/**
 * Creates a conversation engine coordinating context retrieval, deterministic
 * or future LLM response providers, staleness checks, and finding scoping.
 */
export function createEngineeringConversationEngine(options?: {
  readonly contextProvider?: EngineeringConversationContextProvider;
  readonly responseProvider?: EngineeringConversationResponseProvider;
}): EngineeringConversationEngine {
  const contextProvider =
    options?.contextProvider ?? defaultEngineeringConversationContextProvider;
  const responseProvider =
    options?.responseProvider ?? deterministicEngineeringConversationProvider;

  return {
    contextProvider,
    responseProvider,

    createConversation({
      finding,
      actionContext,
      report = null,
      latestFlightTest = null,
      allowAutomaticActions = true,
    }) {
      const snapshot = contextProvider.retrieveContext({
        finding,
        actionContext,
        report,
        latestFlightTest,
        allowAutomaticActions,
      });

      const introQuestion =
        latestFlightTest &&
        (finding.code.startsWith("flight-") || latestFlightTest.failures.length > 0)
          ? "Explain crash & fix"
          : "summary";
      const introResponse = responseProvider.respond({
        question: introQuestion,
        finding,
        history: [],
        context: snapshot,
      });

      const nowIso = new Date().toISOString();
      const introMessage: EngineeringConversationMessage = {
        id: nextMessageId("eng-msg"),
        role: "assistant",
        intent: introResponse.intent,
        text: introResponse.text,
        createdAtIso: nowIso,
        contextFingerprint: snapshot.stateFingerprint,
        sections: introResponse.sections,
        alternatives: introResponse.alternatives,
        recommendedActionId: introResponse.recommendedActionId,
        clarificationPrompt: introResponse.clarificationPrompt,
      };

      return {
        conversationId: nextMessageId(`conv-${finding.id}`),
        findingId: finding.id,
        findingCode: finding.code,
        findingTitle: finding.title,
        contextFingerprint: snapshot.stateFingerprint,
        openedAtIso: nowIso,
        messages: [introMessage],
        isStale: false,
      };
    },

    sendMessage({
      conversation,
      question,
      finding,
      actionContext,
      report = null,
      latestFlightTest = null,
      allowAutomaticActions = true,
    }) {
      const trimmedQuestion = question.trim();
      const snapshot = contextProvider.retrieveContext({
        finding,
        actionContext,
        report,
        latestFlightTest,
        allowAutomaticActions,
      });

      const wasStaleBeforeTurn =
        conversation.isStale ||
        conversation.contextFingerprint !== snapshot.stateFingerprint ||
        conversation.findingId !== finding.id;

      const userIntent = classifyEngineeringConversationIntent(trimmedQuestion);
      const userNowIso = new Date().toISOString();
      const userMessage: EngineeringConversationMessage = {
        id: nextMessageId("eng-user"),
        role: "user",
        intent: userIntent,
        text: trimmedQuestion,
        createdAtIso: userNowIso,
        contextFingerprint: snapshot.stateFingerprint,
      };

      const staleNoticeMessage: EngineeringConversationMessage | null =
        wasStaleBeforeTurn
          ? {
              id: nextMessageId("eng-stale"),
              role: "assistant",
              intent: "summary",
              text: "Robot configuration changed since earlier messages; prior recommendations were invalidated and this reply was generated from the updated assembly state.",
              createdAtIso: userNowIso,
              contextFingerprint: snapshot.stateFingerprint,
            }
          : null;

      const historyForProvider = [
        ...conversation.messages,
        ...(staleNoticeMessage ? [staleNoticeMessage] : []),
        userMessage,
      ];

      const response = responseProvider.respond({
        question: trimmedQuestion,
        finding,
        history: historyForProvider,
        context: snapshot,
      });

      const assistantMessage: EngineeringConversationMessage = {
        id: nextMessageId("eng-asst"),
        role: "assistant",
        intent: response.intent,
        text: response.text,
        createdAtIso: new Date().toISOString(),
        contextFingerprint: snapshot.stateFingerprint,
        sections: response.sections,
        alternatives: response.alternatives,
        recommendedActionId: response.recommendedActionId,
        openFixPreviewActionId: response.openFixPreviewActionId,
        clarificationPrompt: response.clarificationPrompt,
      };

      const updatedConversation: EngineeringConversationState = {
        ...conversation,
        findingId: finding.id,
        findingCode: finding.code,
        findingTitle: finding.title,
        contextFingerprint: snapshot.stateFingerprint,
        messages: [...historyForProvider, assistantMessage],
        isStale: false,
      };

      return {
        conversation: updatedConversation,
        assistantMessage,
        openFixPreviewActionId: response.openFixPreviewActionId,
        wasStaleBeforeTurn,
      };
    },

    refreshContext({
      conversation,
      finding,
      actionContext,
      report = null,
      latestFlightTest = null,
      allowAutomaticActions = true,
    }) {
      const snapshot = contextProvider.retrieveContext({
        finding,
        actionContext,
        report,
        latestFlightTest,
        allowAutomaticActions,
      });

      const summary = responseProvider.respond({
        question: "summary",
        finding,
        history: conversation.messages,
        context: snapshot,
      });

      const refreshMessage: EngineeringConversationMessage = {
        id: nextMessageId("eng-refresh"),
        role: "assistant",
        intent: summary.intent,
        text: `Context refreshed for current assembly: ${summary.text}`,
        createdAtIso: new Date().toISOString(),
        contextFingerprint: snapshot.stateFingerprint,
        sections: summary.sections,
        recommendedActionId: summary.recommendedActionId,
      };

      return {
        ...conversation,
        findingId: finding.id,
        findingCode: finding.code,
        findingTitle: finding.title,
        contextFingerprint: snapshot.stateFingerprint,
        messages: [...conversation.messages, refreshMessage],
        isStale: false,
      };
    },
  };
}

export const defaultEngineeringConversationEngine =
  createEngineeringConversationEngine();

/**
 * Invokes an async LLM-capable provider when available, falling back automatically
 * to the deterministic response provider on errors, abort, or invalid payloads.
 */
export async function askEngineeringConversationAsync(params: {
  readonly request: EngineeringConversationRequest;
  readonly provider?: EngineeringConversationResponseProvider;
  readonly signal?: AbortSignal;
}): Promise<{
  readonly response: EngineeringConversationResponse;
  readonly usedFallback: boolean;
}> {
  const {
    request,
    provider = deterministicEngineeringConversationProvider,
    signal,
  } = params;

  if (provider.respondAsync) {
    try {
      const response = await provider.respondAsync(request, signal);
      return { response, usedFallback: false };
    } catch {
      return {
        response: deterministicEngineeringConversationProvider.respond(request),
        usedFallback: true,
      };
    }
  }
  return {
    response: provider.respond(request),
    usedFallback: provider.kind === "llm",
  };
}
