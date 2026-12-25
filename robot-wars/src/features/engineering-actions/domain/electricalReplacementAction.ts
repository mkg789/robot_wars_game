import {
  evaluateElectricalCompatibility,
  getElectricalCatalogueItem,
  resolvePartElectricalSpec,
  validateElectricalAssembly,
  type ElectricalComponentSpec,
  type ElectricalConnection,
} from "../../electrical/electricalApi";
import { getElectricalCatalogue } from "../../../hardware";
import type { ElectricalCatalogueItem } from "../../electrical/types/electrical.types";
import { electricalGuideAdapter } from "../../engineering-guide/engineeringGuideApi";
import type { RobotPart } from "../../robot-builder/mechanicalApi";
import type {
  ActionValidationResult,
  AffectedConnectionOutcome,
  ElectricalComponentReplacementChange,
  EngineeringActionApplyOutcome,
  EngineeringActionContext,
  EngineeringActionHandler,
  EngineeringActionMutationPort,
  EngineeringActionPreview,
  EngineeringActionProposal,
} from "../types/engineeringActions.types";
import { computeAssemblyActionFingerprint } from "./stateFingerprint";

const SUPPORTED_ELECTRICAL_CODES = new Set<string>([
  "voltage-mismatch",
  "current-limit-exceeded",
  "rail-current-exceeded",
  "breadboard-high-current-load",
  "driver-peak-current-exceeded",
  "rail-peak-current-demand",
  "rail-current-headroom-tight",
]);

function isDistributionHardwareItem(item: ElectricalCatalogueItem): boolean {
  const role = item.electricalSpecTemplate.driverOrRegulatorSpec?.powerRole;
  return (
    item.componentType === "pdb" || role === "pass-through" || role === "pdb"
  );
}

interface ExplicitInterfaceTargetMapping {
  readonly targetInterfaceId: string;
  readonly pinMap?: Readonly<Record<string, string>>;
}

/**
 * Verified 1-to-1 terminal remapping table for drop-in equivalent electrical
 * catalogue families whose interface IDs incorporate catalogue ID prefixes.
 * Any replacement outside verbatim interface matching or this verified table
 * MUST NOT invent terminal mappings.
 */
const EXPLICIT_CATALOGUE_INTERFACE_REMAPPINGS: Readonly<
  Record<string, Readonly<Record<string, ExplicitInterfaceTargetMapping>>>
> = {
  "elec-reg-7805->elec-buck-5v": {
    "elec-reg-7805-pwr-in": {
      targetInterfaceId: "elec-buck-5v-pwr-in",
      pinMap: { "elec-reg-7805-vin-pin": "elec-buck-5v-vin-pin" },
    },
    "elec-reg-7805-pwr-out": {
      targetInterfaceId: "elec-buck-5v-pwr-out",
      pinMap: { "elec-reg-7805-vout-pin": "elec-buck-5v-vout-pin" },
    },
    "elec-reg-7805-gnd": {
      targetInterfaceId: "elec-buck-5v-gnd",
      pinMap: { "elec-reg-7805-gnd-pin": "elec-buck-5v-gnd-pin" },
    },
  },
  "elec-buck-5v->elec-reg-7805": {
    "elec-buck-5v-pwr-in": {
      targetInterfaceId: "elec-reg-7805-pwr-in",
      pinMap: { "elec-buck-5v-vin-pin": "elec-reg-7805-vin-pin" },
    },
    "elec-buck-5v-pwr-out": {
      targetInterfaceId: "elec-reg-7805-pwr-out",
      pinMap: { "elec-buck-5v-vout-pin": "elec-reg-7805-vout-pin" },
    },
    "elec-buck-5v-gnd": {
      targetInterfaceId: "elec-reg-7805-gnd",
      pinMap: { "elec-buck-5v-gnd-pin": "elec-reg-7805-gnd-pin" },
    },
  },
  "elec-breadboard-400->elec-pdb-xt60": {
    "bb400-pwr-in": {
      targetInterfaceId: "pdb-pwr-in",
      pinMap: { "bb400-rail-in": "pdb-vin" },
    },
    "bb400-pwr-out": {
      targetInterfaceId: "pdb-bus-out",
      pinMap: {
        "bb400-rail-out-1": "pdb-vout-1",
        "bb400-rail-out-2": "pdb-vout-2",
      },
    },
    "bb400-gnd": {
      targetInterfaceId: "pdb-gnd",
      pinMap: {
        "bb400-gnd-1": "pdb-gnd-a",
        "bb400-gnd-2": "pdb-gnd-b",
      },
    },
  },
  "elec-breadboard-400->elec-terminal-block": {
    "bb400-pwr-in": {
      targetInterfaceId: "tb-pwr-in",
      pinMap: { "bb400-rail-in": "tb-vin" },
    },
    "bb400-pwr-out": {
      targetInterfaceId: "tb-pwr-out",
      pinMap: {
        "bb400-rail-out-1": "tb-vout-1",
        "bb400-rail-out-2": "tb-vout-2",
      },
    },
    "bb400-gnd": {
      targetInterfaceId: "tb-gnd-bus",
      pinMap: {
        "bb400-gnd-1": "tb-g1",
        "bb400-gnd-2": "tb-g2",
      },
    },
  },
  "elec-breadboard-170->elec-pdb-xt60": {
    "bb170-pwr-in": {
      targetInterfaceId: "pdb-pwr-in",
      pinMap: { "bb170-bus-in": "pdb-vin" },
    },
    "bb170-pwr-out": {
      targetInterfaceId: "pdb-bus-out",
      pinMap: {
        "bb170-bus-out-1": "pdb-vout-1",
        "bb170-bus-out-2": "pdb-vout-2",
      },
    },
    "bb170-gnd": {
      targetInterfaceId: "pdb-gnd",
      pinMap: {
        "bb170-gnd-1": "pdb-gnd-a",
        "bb170-gnd-2": "pdb-gnd-b",
      },
    },
  },
  "elec-breadboard-170->elec-terminal-block": {
    "bb170-pwr-in": {
      targetInterfaceId: "tb-pwr-in",
      pinMap: { "bb170-bus-in": "tb-vin" },
    },
    "bb170-pwr-out": {
      targetInterfaceId: "tb-pwr-out",
      pinMap: {
        "bb170-bus-out-1": "tb-vout-1",
        "bb170-bus-out-2": "tb-vout-2",
      },
    },
    "bb170-gnd": {
      targetInterfaceId: "tb-gnd-bus",
      pinMap: {
        "bb170-gnd-1": "tb-g1",
        "bb170-gnd-2": "tb-g2",
      },
    },
  },
};

function buildCandidatePartAndSpec(
  existingPart: RobotPart,
  catalogueId: string
): { readonly part: RobotPart; readonly spec: ElectricalComponentSpec } | null {
  const item = getElectricalCatalogueItem(catalogueId);
  if (!item) return null;

  const newSpec: ElectricalComponentSpec = {
    specId: `elec-${existingPart.id}`,
    partId: existingPart.id,
    ...structuredClone(item.electricalSpecTemplate),
  };

  const nextPart: RobotPart = {
    ...existingPart,
    name: item.name,
    type: item.partType,
    electricalCatalogueId: item.id,
    batteryCatalogueId: undefined,
    controllerCatalogueId: undefined,
    motorCatalogueId: undefined,
    size: [
      item.dimensions.length,
      item.dimensions.height,
      item.dimensions.width,
    ],
    color: item.color,
    mass: item.massKg,
    massKg: item.massKg,
    geometry: {
      shape: "box",
      length: item.dimensions.length,
      height: item.dimensions.height,
      width: item.dimensions.width,
    },
    electricalSpec: newSpec,
  };

  return { part: nextPart, spec: newSpec };
}

function evaluateAffectedConnections(params: {
  readonly targetPart: RobotPart;
  readonly beforeCatalogueId?: string;
  readonly afterCatalogueId: string;
  readonly candidatePart: RobotPart;
  readonly candidateSpec: ElectricalComponentSpec;
  readonly allParts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
}): {
  readonly outcomes: readonly AffectedConnectionOutcome[];
  readonly remappedConnections: readonly ElectricalConnection[];
  readonly nextConnections: readonly ElectricalConnection[];
  readonly disconnectedCount: number;
  readonly incompatibleCount: number;
  readonly warnings: readonly string[];
} {
  const {
    targetPart,
    beforeCatalogueId,
    afterCatalogueId,
    candidatePart,
    candidateSpec,
    allParts,
    electricalConnections,
  } = params;

  const partsById = new Map(
    allParts.map((p) => [p.id, p.id === targetPart.id ? candidatePart : p])
  );
  const validIfaceById = new Map(
    candidateSpec.interfaces.map((i) => [i.interfaceId, i])
  );
  const validPinById = new Map(candidateSpec.pins.map((p) => [p.pinId, p]));

  const explicitMappingTable = beforeCatalogueId
    ? EXPLICIT_CATALOGUE_INTERFACE_REMAPPINGS[
        `${beforeCatalogueId}->${afterCatalogueId}`
      ]
    : undefined;

  const outcomes: AffectedConnectionOutcome[] = [];
  const remappedConnections: ElectricalConnection[] = [];
  const nextConnections: ElectricalConnection[] = [];
  const warnings: string[] = [];
  let disconnectedCount = 0;
  let incompatibleCount = 0;

  for (const conn of electricalConnections) {
    const isSource = conn.sourcePartId === targetPart.id;
    const isTarget = conn.targetPartId === targetPart.id;
    if (!isSource && !isTarget) {
      nextConnections.push(conn);
      continue;
    }

    const peerPartId = isSource ? conn.targetPartId : conn.sourcePartId;
    const peerPart = partsById.get(peerPartId);
    const peerName = peerPart?.name ?? peerPartId;

    const oldIfaceId = isSource
      ? conn.sourceInterfaceId
      : conn.targetInterfaceId;
    const oldPinId = isSource ? conn.sourcePinId : conn.targetPinId;

    let resolvedIfaceId = oldIfaceId;
    let resolvedPinId = oldPinId;
    let wasExplicitlyRemapped = false;

    if (!validIfaceById.has(oldIfaceId)) {
      const explicitTarget = explicitMappingTable?.[oldIfaceId];
      if (!explicitTarget || !validIfaceById.has(explicitTarget.targetInterfaceId)) {
        disconnectedCount += 1;
        nextConnections.push(conn);
        outcomes.push({
          connectionId: conn.id,
          peerPartId,
          peerName,
          outcome: "disconnected",
          detail: `Interface "${oldIfaceId}" has no compatible drop-in match or verified mapping on ${candidatePart.name}.`,
        });
        continue;
      }

      resolvedIfaceId = explicitTarget.targetInterfaceId;
      wasExplicitlyRemapped = true;

      if (oldPinId) {
        const mappedPin = explicitTarget.pinMap?.[oldPinId];
        if (!mappedPin || !validPinById.has(mappedPin)) {
          disconnectedCount += 1;
          nextConnections.push(conn);
          outcomes.push({
            connectionId: conn.id,
            peerPartId,
            peerName,
            outcome: "disconnected",
            detail: `Pin "${oldPinId}" has no verified mapping on ${candidatePart.name}.`,
          });
          continue;
        }
        resolvedPinId = mappedPin;
      }
    } else if (oldPinId && !validPinById.has(oldPinId)) {
      const explicitTarget = explicitMappingTable?.[oldIfaceId];
      const mappedPin = explicitTarget?.pinMap?.[oldPinId];
      if (!mappedPin || !validPinById.has(mappedPin)) {
        disconnectedCount += 1;
        nextConnections.push(conn);
        outcomes.push({
          connectionId: conn.id,
          peerPartId,
          peerName,
          outcome: "disconnected",
          detail: `Pin "${oldPinId}" does not exist on ${candidatePart.name}.`,
        });
        continue;
      }
      resolvedPinId = mappedPin;
      wasExplicitlyRemapped = true;
    }

    const nextIface = validIfaceById.get(resolvedIfaceId);
    const nextPin = resolvedPinId ? validPinById.get(resolvedPinId) : undefined;

    const peerSpec = peerPart ? resolvePartElectricalSpec(peerPart) : null;
    const peerIfaceId = isSource
      ? conn.targetInterfaceId
      : conn.sourceInterfaceId;
    const peerPinId = isSource ? conn.targetPinId : conn.sourcePinId;
    const peerIface = peerSpec?.interfaces.find(
      (i) => i.interfaceId === peerIfaceId
    );
    const peerPin = peerPinId
      ? peerSpec?.pins.find((p) => p.pinId === peerPinId)
      : undefined;

    if (!nextIface || !peerSpec || !peerIface) {
      disconnectedCount += 1;
      nextConnections.push(conn);
      outcomes.push({
        connectionId: conn.id,
        peerPartId,
        peerName,
        outcome: "disconnected",
        detail: `Peer endpoint on ${peerName} could not be resolved.`,
      });
      continue;
    }

    const srcComp = isSource ? candidateSpec : peerSpec;
    const dstComp = isSource ? peerSpec : candidateSpec;
    const srcIf = isSource ? nextIface : peerIface;
    const dstIf = isSource ? peerIface : nextIface;
    const srcPin = isSource ? nextPin : peerPin;
    const dstPin = isSource ? peerPin : nextPin;

    const compat = evaluateElectricalCompatibility({
      sourceComponent: srcComp,
      sourceInterface: srcIf,
      sourcePin: srcPin,
      targetComponent: dstComp,
      targetInterface: dstIf,
      targetPin: dstPin,
    });

    const updatedConn: ElectricalConnection = wasExplicitlyRemapped
      ? {
          ...conn,
          sourceInterfaceId: isSource ? resolvedIfaceId : conn.sourceInterfaceId,
          sourcePinId: isSource ? resolvedPinId : conn.sourcePinId,
          targetInterfaceId: !isSource ? resolvedIfaceId : conn.targetInterfaceId,
          targetPinId: !isSource ? resolvedPinId : conn.targetPinId,
        }
      : conn;

    nextConnections.push(updatedConn);
    if (wasExplicitlyRemapped) {
      remappedConnections.push(updatedConn);
    }

    if (compat.status === "incompatible") {
      incompatibleCount += 1;
      outcomes.push({
        connectionId: conn.id,
        peerPartId,
        peerName,
        outcome: "incompatible",
        detail: compat.reason,
      });
    } else {
      if (
        compat.status === "compatible-with-warnings" ||
        compat.status === "unknown"
      ) {
        warnings.push(`${peerName}: ${compat.reason}`);
      }
      outcomes.push({
        connectionId: conn.id,
        peerPartId,
        peerName,
        outcome: wasExplicitlyRemapped ? "modified" : "preserved",
        detail: wasExplicitlyRemapped
          ? `Remapped ${oldIfaceId} → ${resolvedIfaceId} (${srcIf.name} → ${dstIf.name}).`
          : `Compatible with ${peerName} (${srcIf.name} → ${dstIf.name}).`,
      });
    }
  }

  return {
    outcomes,
    remappedConnections,
    nextConnections,
    disconnectedCount,
    incompatibleCount,
    warnings,
  };
}

function validateReplacementChange(
  change: ElectricalComponentReplacementChange,
  context: EngineeringActionContext
): ActionValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  const existingPart = context.parts.find((p) => p.id === change.partId);
  if (!existingPart) {
    return {
      valid: false,
      issues: [`Component "${change.beforeName}" (${change.partId}) no longer exists.`],
      warnings: [],
      blockingReason: "Target electrical component was removed.",
    };
  }

  if (existingPart.id === "foundation-chassis" || existingPart.id.startsWith("foundation-")) {
    return {
      valid: false,
      issues: ["Structural foundation parts cannot be replaced as electrical items."],
      warnings: [],
      blockingReason: "Target component is a locked structural foundation element.",
    };
  }

  if (!existingPart.electricalCatalogueId) {
    return {
      valid: false,
      issues: [
        `"${existingPart.name}" was not installed from the Electrical Catalogue; drop-in electrical replacement is not supported.`,
      ],
      warnings: [],
      blockingReason: "Component lacks an electrical catalogue ID for safe replacement.",
    };
  }

  const nextItem = getElectricalCatalogueItem(change.afterCatalogueId);
  if (!nextItem) {
    return {
      valid: false,
      issues: [`Replacement catalogue item "${change.afterCatalogueId}" was not found.`],
      warnings: [],
      blockingReason: "Replacement catalogue item does not exist.",
    };
  }

  if (nextItem.provenance.method === "unknown") {
    issues.push(
      `Replacement "${nextItem.name}" has unverified (unknown) electrical specifications.`
    );
  } else if (nextItem.provenance.method === "estimated") {
    warnings.push(`Replacement "${nextItem.name}" uses estimated electrical specs.`);
  }

  const candidateBuilt = buildCandidatePartAndSpec(existingPart, nextItem.id);
  if (!candidateBuilt) {
    return {
      valid: false,
      issues: ["Failed to resolve replacement electrical specification."],
      warnings: [],
      blockingReason: "Failed to build candidate specification.",
    };
  }

  const wireCheck = evaluateAffectedConnections({
    targetPart: existingPart,
    beforeCatalogueId: existingPart.electricalCatalogueId,
    afterCatalogueId: nextItem.id,
    candidatePart: candidateBuilt.part,
    candidateSpec: candidateBuilt.spec,
    allParts: context.parts,
    electricalConnections: context.electricalConnections,
  });

  if (wireCheck.disconnectedCount > 0) {
    issues.push(
      `Replacing "${existingPart.name}" with "${nextItem.name}" would disconnect ${wireCheck.disconnectedCount} existing wire(s).`
    );
  }
  if (wireCheck.incompatibleCount > 0) {
    issues.push(
      `Replacing "${existingPart.name}" with "${nextItem.name}" leaves ${wireCheck.incompatibleCount} incompatible connection(s).`
    );
  }
  warnings.push(...wireCheck.warnings);

  const candidateParts = context.parts.map((p) =>
    p.id === existingPart.id ? candidateBuilt.part : p
  );
  const postElecReport = validateElectricalAssembly({
    parts: candidateParts,
    electricalConnections: wireCheck.nextConnections,
  });
  const preElecReport = validateElectricalAssembly({
    parts: context.parts,
    electricalConnections: context.electricalConnections,
  });
  if (postElecReport.errorCount > preElecReport.errorCount) {
    issues.push(
      `Replacement increases assembly electrical errors (${preElecReport.errorCount} → ${postElecReport.errorCount}).`
    );
  }

  return {
    valid: issues.length === 0,
    issues,
    warnings,
    blockingReason: issues[0],
  };
}

function summarizeComponentSpec(
  itemName: string,
  spec: ElectricalComponentSpec | null
): string {
  if (!spec) return itemName;
  if (spec.batterySpec) {
    return `${itemName} (${spec.batterySpec.nominalVoltageV}V, ${spec.batterySpec.maxContinuousDischargeA ?? "?"}A max)`;
  }
  if (spec.controllerSpec) {
    const v = spec.controllerSpec.inputVoltageRangeV;
    const vinText = v ? `${v.minV ?? "?"}–${v.maxV ?? "?"}V VIN, ` : "";
    return `${itemName} (${vinText}${spec.controllerSpec.logicLevelV}V logic)`;
  }
  if (spec.driverOrRegulatorSpec) {
    const v = spec.driverOrRegulatorSpec.inputVoltageRangeV;
    const c = spec.driverOrRegulatorSpec.continuousCurrentPerChannelA;
    const vText = v ? `${v.minV ?? "?"}–${v.maxV ?? "?"}V in` : "";
    const cText = c !== undefined ? `${c}A cont` : "";
    const details = [vText, cText].filter(Boolean).join(", ");
    return details ? `${itemName} (${details})` : itemName;
  }
  return itemName;
}

export const electricalReplacementActionHandler: EngineeringActionHandler = {
  kind: "electrical-replace-component",
  domain: "electrical",

  supportsFinding(finding) {
    return (
      finding.domain === "electrical" &&
      SUPPORTED_ELECTRICAL_CODES.has(finding.code) &&
      Boolean(finding.target?.partId || finding.target?.relatedPartId)
    );
  },

  createProposal(finding, context) {
    const candidateTargetIds = Array.from(
      new Set(
        [finding.target?.partId, finding.target?.relatedPartId].filter(
          (id): id is string => Boolean(id)
        )
      )
    );
    if (candidateTargetIds.length === 0) return null;

    const preReport = electricalGuideAdapter.analyze({
      parts: context.parts,
      connections: context.connections,
      electricalConnections: context.electricalConnections,
      foundation: context.foundation,
      drivetrain: context.drivetrain,
      visualProgram: context.visualProgram ?? null,
    });
    const preErrorCount = preReport.filter((f) => f.kind === "error").length;

    let bestChoice: {
      readonly existingPart: RobotPart;
      readonly nextCatalogueItem: ElectricalCatalogueItem;
      readonly change: ElectricalComponentReplacementChange;
      readonly validation: ActionValidationResult;
      readonly postErrorCount: number;
      readonly postProblemCount: number;
    } | null = null;

    for (const partId of candidateTargetIds) {
      const part = context.parts.find((p) => p.id === partId);
      if (!part || !part.electricalCatalogueId) continue;

      const currentItem = getElectricalCatalogueItem(part.electricalCatalogueId);
      if (!currentItem) continue;

      const allowCrossPartTypeDistribution = isDistributionHardwareItem(currentItem);
      const alternatives = getElectricalCatalogue().filter(
        (item) =>
          item.id !== currentItem.id &&
          item.componentType === currentItem.componentType &&
          (item.partType === currentItem.partType ||
            (allowCrossPartTypeDistribution &&
              isDistributionHardwareItem(item))) &&
          item.provenance.method !== "unknown"
      );

      for (const candidateItem of alternatives) {
        const built = buildCandidatePartAndSpec(part, candidateItem.id);
        if (!built) continue;

        const wireCheck = evaluateAffectedConnections({
          targetPart: part,
          beforeCatalogueId: currentItem.id,
          afterCatalogueId: candidateItem.id,
          candidatePart: built.part,
          candidateSpec: built.spec,
          allParts: context.parts,
          electricalConnections: context.electricalConnections,
        });

        const change: ElectricalComponentReplacementChange = {
          kind: "electrical-component-replacement",
          partId: part.id,
          partName: part.name,
          beforeCatalogueId: currentItem.id,
          beforeName: part.name,
          afterCatalogueId: candidateItem.id,
          afterName: candidateItem.name,
          remappedConnections: wireCheck.remappedConnections,
          affectedConnections: wireCheck.outcomes,
        };

        const validation = validateReplacementChange(change, context);
        if (!validation.valid) continue;

        const candidateParts = context.parts.map((p) =>
          p.id === part.id ? built.part : p
        );
        const postReport = electricalGuideAdapter.analyze({
          parts: candidateParts,
          connections: context.connections,
          electricalConnections: wireCheck.nextConnections,
          foundation: context.foundation,
          drivetrain: context.drivetrain,
          visualProgram: context.visualProgram ?? null,
        });

        const resolvedTarget = !postReport.some(
          (f) =>
            f.code === finding.code &&
            (f.id === finding.id ||
              (f.target?.connectionId
                ? f.target.connectionId === finding.target?.connectionId
                : f.target?.partId === part.id)) &&
            (f.kind === "error" || f.kind === "warning")
        );
        if (!resolvedTarget) continue;

        const postErrorCount = postReport.filter(
          (f) => f.kind === "error"
        ).length;
        const postProblemCount = postReport.filter(
          (f) => f.kind === "error" || f.kind === "warning"
        ).length;

        if (postErrorCount > preErrorCount) continue;

        if (
          !bestChoice ||
          postErrorCount < bestChoice.postErrorCount ||
          (postErrorCount === bestChoice.postErrorCount &&
            postProblemCount < bestChoice.postProblemCount) ||
          (postErrorCount === bestChoice.postErrorCount &&
            postProblemCount === bestChoice.postProblemCount &&
            candidateItem.provenance.method === "datasheet" &&
            bestChoice.nextCatalogueItem.provenance.method !== "datasheet")
        ) {
          bestChoice = {
            existingPart: part,
            nextCatalogueItem: candidateItem,
            change,
            validation,
            postErrorCount,
            postProblemCount,
          };
        }
      }
    }

    if (!bestChoice || bestChoice.postErrorCount > preErrorCount) {
      return null;
    }

    const { existingPart, nextCatalogueItem, change, validation } = bestChoice;
    const beforeSpec = resolvePartElectricalSpec(existingPart);
    const afterSpec =
      buildCandidatePartAndSpec(existingPart, nextCatalogueItem.id)?.spec ??
      null;

    const actionId = `action:elec-replace:${existingPart.id}:${nextCatalogueItem.id}`;
    const preservedCount = change.affectedConnections.filter(
      (c) => c.outcome === "preserved"
    ).length;
    const modifiedCount = change.affectedConnections.filter(
      (c) => c.outcome === "modified"
    ).length;

    const wiringSummary =
      change.affectedConnections.length === 0
        ? "No attached wires"
        : modifiedCount > 0
          ? `${preservedCount} preserved, ${modifiedCount} remapped`
          : `Preserves all ${preservedCount} connected wire(s)`;

    const preview: EngineeringActionPreview = {
      beforeSummary: [
        {
          label: "Target Component",
          value: summarizeComponentSpec(existingPart.name, beforeSpec),
        },
        {
          label: "Catalogue ID",
          value: existingPart.electricalCatalogueId ?? "none",
        },
      ],
      afterSummary: [
        {
          label: "Replacement Component",
          value: summarizeComponentSpec(nextCatalogueItem.name, afterSpec),
        },
        { label: "Catalogue ID", value: nextCatalogueItem.id },
        { label: "Wiring Impact", value: wiringSummary },
      ],
      warnings: validation.warnings,
      affectedConnections: change.affectedConnections,
    };

    const proposal: EngineeringActionProposal = {
      proposalId: `proposal:${actionId}:${Date.now()}`,
      actionId,
      findingId: finding.id,
      findingCode: finding.code,
      domain: "electrical",
      kind: "electrical-replace-component",
      title: `Replace ${existingPart.name} with ${nextCatalogueItem.name}`,
      explanation:
        modifiedCount > 0
          ? `Swaps ${existingPart.name} for ${nextCatalogueItem.name} and applies verified terminal remapping across ${modifiedCount} wire(s) in one atomic step.`
          : `Swaps ${existingPart.name} for drop-in compatible ${nextCatalogueItem.name} while keeping existing terminal interfaces and pin compatibility intact.`,
      stateFingerprint: computeAssemblyActionFingerprint(context),
      changes: [change],
      affectedPartIds: [existingPart.id],
      affectedConnectionIds: change.affectedConnections.map(
        (c) => c.connectionId
      ),
      validation,
      isApplicable: validation.valid,
      preview,
      createdAtIso: new Date().toISOString(),
    };

    return proposal;
  },

  validateProposal(proposal, context) {
    const change = proposal.changes.find(
      (c): c is ElectricalComponentReplacementChange =>
        c.kind === "electrical-component-replacement"
    );
    if (!change) {
      return {
        valid: false,
        issues: ["Proposal contains no electrical component replacement."],
        warnings: [],
        blockingReason: "Malformed electrical replacement proposal.",
      };
    }
    return validateReplacementChange(change, context);
  },

  applyProposal(
    proposal: EngineeringActionProposal,
    port: EngineeringActionMutationPort
  ): EngineeringActionApplyOutcome {
    const change = proposal.changes.find(
      (c): c is ElectricalComponentReplacementChange =>
        c.kind === "electrical-component-replacement"
    );
    if (!change) {
      return {
        success: false,
        error: "Proposal missing electrical replacement details.",
      };
    }

    if (change.remappedConnections && change.remappedConnections.length > 0) {
      return port.applyElectricalTransaction({
        replacement: {
          partId: change.partId,
          catalogueId: change.afterCatalogueId,
        },
        updatedConnections: change.remappedConnections,
      });
    }

    return port.replaceElectricalComponent(
      change.partId,
      change.afterCatalogueId
    );
  },
};
