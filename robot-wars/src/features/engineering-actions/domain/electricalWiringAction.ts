import {
  evaluateElectricalCompatibility,
  resolvePartElectricalSpec,
  validateElectricalAssembly,
  type ElectricalComponentSpec,
  type ElectricalConnection,
  type ElectricalInterfaceSpec,
} from "../../electrical/electricalApi";
import type { RobotPart } from "../../robot-builder/mechanicalApi";
import type {
  ActionValidationResult,
  AffectedConnectionOutcome,
  ElectricalWiringRepairChange,
  EngineeringActionApplyOutcome,
  EngineeringActionContext,
  EngineeringActionHandler,
  EngineeringActionMutationPort,
  EngineeringActionPreview,
  EngineeringActionProposal,
} from "../types/engineeringActions.types";
import {
  createDroneAutoWireProposal,
  createDroneBecCutProposal,
  createDronePhaseRestoreProposal,
} from "./droneQuickFixActions";
import { computeAssemblyActionFingerprint } from "./stateFingerprint";

const SUPPORTED_WIRING_CODES = new Set<string>([
  "missing-ground-reference",
  "missing-power-connection",
]);

const SUPPORTED_DRONE_WIRING_CODES = new Set<string>([
  "drone-multi-bec-contention",
  "drone-phase-reversed",
  "drone-motor-unwired",
  "flight-no-power",
]);

function connectionSignature(conn: {
  readonly sourcePartId: string;
  readonly sourceInterfaceId: string;
  readonly sourcePinId?: string;
  readonly targetPartId: string;
  readonly targetInterfaceId: string;
  readonly targetPinId?: string;
}): string {
  const a = `${conn.sourcePartId}:${conn.sourceInterfaceId}:${conn.sourcePinId ?? "*"}`;
  const b = `${conn.targetPartId}:${conn.targetInterfaceId}:${conn.targetPinId ?? "*"}`;
  return a < b ? `${a}--${b}` : `${b}--${a}`;
}

function findUnambiguousGroundAnchor(params: {
  readonly targetPart: RobotPart;
  readonly targetSpec: ElectricalComponentSpec;
  readonly parts: readonly RobotPart[];
  readonly specsByPartId: ReadonlyMap<string, ElectricalComponentSpec | null>;
  readonly connections: readonly ElectricalConnection[];
}): {
  readonly peerPart: RobotPart;
  readonly peerIface: ElectricalInterfaceSpec;
} | null {
  const { targetPart, parts, specsByPartId, connections } = params;
  const partsById = new Map(parts.map((p) => [p.id, p]));

  // 1. Prefer existing power supply peer connected to targetPart
  const powerPeerIds = new Set<string>();
  for (const conn of connections) {
    if (conn.connectionType !== "power") continue;
    if (conn.sourcePartId === targetPart.id) powerPeerIds.add(conn.targetPartId);
    if (conn.targetPartId === targetPart.id) powerPeerIds.add(conn.sourcePartId);
  }

  const powerPeerAnchors: Array<{
    readonly peerPart: RobotPart;
    readonly peerIface: ElectricalInterfaceSpec;
  }> = [];

  for (const peerId of powerPeerIds) {
    const peerPart = partsById.get(peerId);
    const peerSpec = specsByPartId.get(peerId);
    if (!peerPart || !peerSpec) continue;
    const groundIfaces = peerSpec.interfaces.filter((i) => i.role === "ground");
    if (groundIfaces.length === 1) {
      powerPeerAnchors.push({ peerPart, peerIface: groundIfaces[0] });
    } else if (groundIfaces.length > 1) {
      return null; // Ambiguous multiple ground terminals on power peer
    }
  }

  if (powerPeerAnchors.length === 1) {
    return powerPeerAnchors[0];
  }

  // 2. Fallback: single unambiguous PDB ground or single Battery ground in assembly
  const pdbGrounds: Array<{
    readonly peerPart: RobotPart;
    readonly peerIface: ElectricalInterfaceSpec;
  }> = [];
  const batteryGrounds: Array<{
    readonly peerPart: RobotPart;
    readonly peerIface: ElectricalInterfaceSpec;
  }> = [];

  for (const part of parts) {
    if (part.id === targetPart.id) continue;
    const spec = specsByPartId.get(part.id);
    if (!spec) continue;
    const groundIfaces = spec.interfaces.filter((i) => i.role === "ground");
    if (groundIfaces.length !== 1) continue;
    if (spec.componentType === "pdb") {
      pdbGrounds.push({ peerPart: part, peerIface: groundIfaces[0] });
    } else if (spec.componentType === "battery") {
      batteryGrounds.push({ peerPart: part, peerIface: groundIfaces[0] });
    }
  }

  if (pdbGrounds.length === 1) return pdbGrounds[0];
  if (pdbGrounds.length === 0 && batteryGrounds.length === 1) {
    return batteryGrounds[0];
  }

  return null;
}

function validateWiringRepairChange(
  change: ElectricalWiringRepairChange,
  context: EngineeringActionContext
): ActionValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  const partsById = new Map(context.parts.map((p) => [p.id, p]));
  const existingSignatures = new Set(
    context.electricalConnections.map(connectionSignature)
  );

  const updatedConns = change.updatedConnections ?? [];
  if (
    change.addedConnections.length === 0 &&
    updatedConns.length === 0 &&
    change.removedConnectionIds.length === 0
  ) {
    issues.push("Wiring proposal contains no connection changes.");
  }

  const updatedById = new Map(updatedConns.map((c) => [c.id, c]));
  const candidateConnections: ElectricalConnection[] =
    context.electricalConnections
      .filter((c) => !change.removedConnectionIds.includes(c.id))
      .map((c) => updatedById.get(c.id) ?? c);

  for (let i = 0; i < change.addedConnections.length; i += 1) {
    const conn = change.addedConnections[i];
    const srcPart = partsById.get(conn.sourcePartId);
    const dstPart = partsById.get(conn.targetPartId);
    if (!srcPart || !dstPart) {
      issues.push("Proposed wiring endpoint component no longer exists.");
      continue;
    }

    if (conn.sourcePartId === conn.targetPartId) {
      issues.push("Cannot connect a component directly to itself.");
      continue;
    }

    const srcSpec = resolvePartElectricalSpec(srcPart);
    const dstSpec = resolvePartElectricalSpec(dstPart);
    const srcIf = srcSpec?.interfaces.find(
      (iface) => iface.interfaceId === conn.sourceInterfaceId
    );
    const dstIf = dstSpec?.interfaces.find(
      (iface) => iface.interfaceId === conn.targetInterfaceId
    );

    if (!srcSpec || !dstSpec || !srcIf || !dstIf) {
      issues.push(
        `Proposed interface missing on ${!srcIf ? srcPart.name : dstPart.name}.`
      );
      continue;
    }

    const srcPin = conn.sourcePinId
      ? srcSpec.pins.find((p) => p.pinId === conn.sourcePinId)
      : undefined;
    const dstPin = conn.targetPinId
      ? dstSpec.pins.find((p) => p.pinId === conn.targetPinId)
      : undefined;

    if (conn.sourcePinId && !srcPin) {
      issues.push(`Pin "${conn.sourcePinId}" missing on ${srcPart.name}.`);
    }
    if (conn.targetPinId && !dstPin) {
      issues.push(`Pin "${conn.targetPinId}" missing on ${dstPart.name}.`);
    }

    const sig = connectionSignature(conn);
    if (existingSignatures.has(sig)) {
      issues.push(
        `Connection between ${srcPart.name} (${srcIf.name}) and ${dstPart.name} (${dstIf.name}) already exists.`
      );
      continue;
    }
    existingSignatures.add(sig);

    const compat = evaluateElectricalCompatibility({
      sourceComponent: srcSpec,
      sourceInterface: srcIf,
      sourcePin: srcPin,
      targetComponent: dstSpec,
      targetInterface: dstIf,
      targetPin: dstPin,
    });
    if (compat.status === "incompatible") {
      issues.push(compat.reason);
    } else if (compat.status === "unknown") {
      issues.push(
        `Compatibility between ${srcPart.name} and ${dstPart.name} is unverified: ${compat.reason}`
      );
    } else if (compat.status === "compatible-with-warnings") {
      warnings.push(compat.reason);
    }

    candidateConnections.push({
      ...conn,
      id: conn.id ?? `ea2-preview-${i}`,
    });
  }

  const preReport = validateElectricalAssembly({
    parts: context.parts,
    electricalConnections: context.electricalConnections,
  });
  const postReport = validateElectricalAssembly({
    parts: context.parts,
    electricalConnections: candidateConnections,
  });

  if (postReport.errorCount > preReport.errorCount) {
    const newErr = postReport.diagnostics.find(
      (d) =>
        d.severity === "error" &&
        !preReport.diagnostics.some((p) => p.code === d.code && p.partId === d.partId)
    );
    issues.push(
      newErr?.reason ??
        `Proposed wiring introduces new electrical errors (${preReport.errorCount} → ${postReport.errorCount}).`
    );
  }

  const newOvercurrent = postReport.diagnostics.some(
    (d) =>
      d.code === "rail-current-exceeded" &&
      !preReport.diagnostics.some((p) => p.id === d.id)
  );
  if (newOvercurrent) {
    issues.push("Proposed power connection overloads the upstream supply rail.");
  }

  return {
    valid: issues.length === 0,
    issues,
    warnings,
    blockingReason: issues[0],
  };
}

export const electricalWiringActionHandler: EngineeringActionHandler = {
  kind: "electrical-repair-wiring",
  domain: "electrical",

  supportsFinding(finding) {
    if (SUPPORTED_DRONE_WIRING_CODES.has(finding.code)) {
      return (
        finding.domain === "mechanical" ||
        finding.domain === "electrical" ||
        (finding.code === "flight-no-power" && finding.domain === "simulation")
      );
    }
    return (
      finding.domain === "electrical" &&
      SUPPORTED_WIRING_CODES.has(finding.code) &&
      Boolean(finding.target?.partId)
    );
  },

  createProposal(finding, context) {
    if (finding.code === "drone-multi-bec-contention") {
      return createDroneBecCutProposal(finding, context);
    }
    if (finding.code === "drone-phase-reversed") {
      return createDronePhaseRestoreProposal(finding, context);
    }
    if (
      finding.code === "drone-motor-unwired" ||
      finding.code === "flight-no-power"
    ) {
      return createDroneAutoWireProposal(finding, context);
    }
    const targetPartId = finding.target?.partId;
    if (!targetPartId) return null;

    const targetPart = context.parts.find((p) => p.id === targetPartId);
    if (!targetPart) return null;

    const targetSpec = resolvePartElectricalSpec(targetPart);
    if (!targetSpec) return null;

    const specsByPartId = new Map(
      context.parts.map((p) => [p.id, resolvePartElectricalSpec(p)])
    );

    if (finding.code === "missing-ground-reference") {
      const targetGrounds = targetSpec.interfaces.filter(
        (i) => i.role === "ground"
      );
      if (targetGrounds.length !== 1) {
        return null;
      }
      const targetGroundIface = targetGrounds[0];
      const anchor = findUnambiguousGroundAnchor({
        targetPart,
        targetSpec,
        parts: context.parts,
        specsByPartId,
        connections: context.electricalConnections,
      });
      if (!anchor) return null;

      const addedConn: Omit<ElectricalConnection, "id"> & { id?: string } = {
        sourcePartId: targetPart.id,
        sourceInterfaceId: targetGroundIface.interfaceId,
        sourcePinId: targetGroundIface.pinIds[0],
        targetPartId: anchor.peerPart.id,
        targetInterfaceId: anchor.peerIface.interfaceId,
        targetPinId: anchor.peerIface.pinIds[0],
        connectionType: "ground",
        provenance: {
          method: "estimated",
          basis: "EA-2 unambiguous circuit ground-return completion",
        },
      };

      const affected: AffectedConnectionOutcome[] = [
        {
          connectionId: `new-gnd-${targetPart.id}`,
          peerPartId: anchor.peerPart.id,
          peerName: anchor.peerPart.name,
          outcome: "added",
          detail: `Adds ground wire (${targetGroundIface.name} ↔ ${anchor.peerIface.name}).`,
        },
      ];

      const change: ElectricalWiringRepairChange = {
        kind: "electrical-wiring-repair",
        targetPartId: targetPart.id,
        targetPartName: targetPart.name,
        addedConnections: [addedConn],
        removedConnectionIds: [],
        affectedConnections: affected,
      };

      const validation = validateWiringRepairChange(change, context);
      if (!validation.valid) return null;

      const actionId = `action:elec-gnd:${targetPart.id}:${anchor.peerPart.id}`;
      const preview: EngineeringActionPreview = {
        beforeSummary: [
          { label: "Component", value: targetPart.name },
          { label: "Ground Return", value: "Missing ground connection" },
        ],
        afterSummary: [
          { label: "Ground Reference", value: anchor.peerPart.name },
          {
            label: "Proposed Wire",
            value: `${targetGroundIface.name} ↔ ${anchor.peerIface.name}`,
          },
        ],
        warnings: validation.warnings,
        affectedConnections: affected,
      };

      return {
        proposalId: `proposal:${actionId}:${Date.now()}`,
        actionId,
        findingId: finding.id,
        findingCode: finding.code,
        domain: "electrical",
        kind: "electrical-repair-wiring",
        title: `Connect ${targetPart.name} ground to ${anchor.peerPart.name}`,
        explanation: `Completes the missing circuit ground reference between ${targetPart.name} and ${anchor.peerPart.name} (${anchor.peerIface.name}).`,
        stateFingerprint: computeAssemblyActionFingerprint(context),
        changes: [change],
        affectedPartIds: [targetPart.id, anchor.peerPart.id],
        affectedConnectionIds: [],
        validation,
        isApplicable: validation.valid,
        preview,
        createdAtIso: new Date().toISOString(),
      };
    }

    if (finding.code === "missing-power-connection") {
      const powerInputs = targetSpec.interfaces.filter(
        (i) => i.role === "power-input"
      );
      if (powerInputs.length !== 1) {
        return null; // Reject ambiguous multi-input components
      }
      const targetPowerIface = powerInputs[0];
      const targetPin = targetPowerIface.pinIds[0]
        ? targetSpec.pins.find((p) => p.pinId === targetPowerIface.pinIds[0])
        : undefined;

      const validSupplyCandidates: Array<{
        readonly supplyPart: RobotPart;
        readonly supplySpec: ElectricalComponentSpec;
        readonly supplyIface: ElectricalInterfaceSpec;
      }> = [];

      for (const candidatePart of context.parts) {
        if (candidatePart.id === targetPart.id) continue;
        const supplySpec = specsByPartId.get(candidatePart.id);
        if (!supplySpec) continue;
        if (
          supplySpec.componentType !== "battery" &&
          supplySpec.componentType !== "pdb" &&
          supplySpec.componentType !== "voltage-regulator" &&
          supplySpec.componentType !== "controller"
        ) {
          continue;
        }

        const outIfaces = supplySpec.interfaces.filter(
          (i) => i.role === "power-output"
        );
        for (const supplyIf of outIfaces) {
          const supplyPin = supplyIf.pinIds[0]
            ? supplySpec.pins.find((p) => p.pinId === supplyIf.pinIds[0])
            : undefined;
          const compat = evaluateElectricalCompatibility({
            sourceComponent: supplySpec,
            sourceInterface: supplyIf,
            sourcePin: supplyPin,
            targetComponent: targetSpec,
            targetInterface: targetPowerIface,
            targetPin,
          });
          if (compat.status !== "compatible") continue;

          // Dry-run candidate wire to ensure zero new validation errors / rail overload
          const dryChange: ElectricalWiringRepairChange = {
            kind: "electrical-wiring-repair",
            targetPartId: targetPart.id,
            targetPartName: targetPart.name,
            addedConnections: [
              {
                sourcePartId: candidatePart.id,
                sourceInterfaceId: supplyIf.interfaceId,
                sourcePinId: supplyIf.pinIds[0],
                targetPartId: targetPart.id,
                targetInterfaceId: targetPowerIface.interfaceId,
                targetPinId: targetPowerIface.pinIds[0],
                connectionType: "power",
                provenance: {
                  method: "estimated",
                  basis: "EA-2 unambiguous compatible power-supply wiring",
                },
              },
            ],
            removedConnectionIds: [],
            affectedConnections: [],
          };
          const dryValidation = validateWiringRepairChange(dryChange, context);
          if (dryValidation.valid) {
            validSupplyCandidates.push({
              supplyPart: candidatePart,
              supplySpec,
              supplyIface: supplyIf,
            });
          }
        }
      }

      // Ambiguity protection: require a single unambiguous compatible supply
      if (validSupplyCandidates.length !== 1) {
        return null;
      }

      const chosen = validSupplyCandidates[0];
      const addedConnections: Array<
        Omit<ElectricalConnection, "id"> & { id?: string }
      > = [
        {
          sourcePartId: chosen.supplyPart.id,
          sourceInterfaceId: chosen.supplyIface.interfaceId,
          sourcePinId: chosen.supplyIface.pinIds[0],
          targetPartId: targetPart.id,
          targetInterfaceId: targetPowerIface.interfaceId,
          targetPinId: targetPowerIface.pinIds[0],
          connectionType: "power",
          provenance: {
            method: "estimated",
            basis: "EA-2 unambiguous compatible power-supply wiring",
          },
        },
      ];
      const affected: AffectedConnectionOutcome[] = [
        {
          connectionId: `new-pwr-${targetPart.id}`,
          peerPartId: chosen.supplyPart.id,
          peerName: chosen.supplyPart.name,
          outcome: "added",
          detail: `Adds power wire (${chosen.supplyIface.name} → ${targetPowerIface.name}).`,
        },
      ];

      // Also complete ground return atomically if target currently has no ground wire
      const hasGroundAlready = context.electricalConnections.some(
        (c) =>
          c.connectionType === "ground" &&
          (c.sourcePartId === targetPart.id || c.targetPartId === targetPart.id)
      );
      const targetGrounds = targetSpec.interfaces.filter(
        (i) => i.role === "ground"
      );
      const supplyGrounds = chosen.supplySpec.interfaces.filter(
        (i) => i.role === "ground"
      );
      if (
        !hasGroundAlready &&
        targetGrounds.length === 1 &&
        supplyGrounds.length === 1
      ) {
        const gndCandidate: Omit<ElectricalConnection, "id"> & { id?: string } = {
          sourcePartId: targetPart.id,
          sourceInterfaceId: targetGrounds[0].interfaceId,
          sourcePinId: targetGrounds[0].pinIds[0],
          targetPartId: chosen.supplyPart.id,
          targetInterfaceId: supplyGrounds[0].interfaceId,
          targetPinId: supplyGrounds[0].pinIds[0],
          connectionType: "ground",
          provenance: {
            method: "estimated",
            basis: "EA-2 paired ground return with supply connection",
          },
        };
        addedConnections.push(gndCandidate);
        affected.push({
          connectionId: `new-gnd-${targetPart.id}`,
          peerPartId: chosen.supplyPart.id,
          peerName: chosen.supplyPart.name,
          outcome: "added",
          detail: `Adds paired ground wire (${targetGrounds[0].name} ↔ ${supplyGrounds[0].name}).`,
        });
      }

      const change: ElectricalWiringRepairChange = {
        kind: "electrical-wiring-repair",
        targetPartId: targetPart.id,
        targetPartName: targetPart.name,
        addedConnections,
        removedConnectionIds: [],
        affectedConnections: affected,
      };

      const validation = validateWiringRepairChange(change, context);
      if (!validation.valid) return null;

      const actionId = `action:elec-pwr:${targetPart.id}:${chosen.supplyPart.id}`;
      const preview: EngineeringActionPreview = {
        beforeSummary: [
          { label: "Component", value: targetPart.name },
          { label: "Power Input", value: `${targetPowerIface.name} (unwired)` },
        ],
        afterSummary: [
          { label: "Supply Source", value: chosen.supplyPart.name },
          {
            label: "Connections Added",
            value: `${addedConnections.length} verified wire(s)`,
          },
        ],
        warnings: validation.warnings,
        affectedConnections: affected,
      };

      const proposal: EngineeringActionProposal = {
        proposalId: `proposal:${actionId}:${Date.now()}`,
        actionId,
        findingId: finding.id,
        findingCode: finding.code,
        domain: "electrical",
        kind: "electrical-repair-wiring",
        title: `Wire ${targetPart.name} power to ${chosen.supplyPart.name}`,
        explanation: `Connects ${targetPart.name} (${targetPowerIface.name}) to voltage-compatible ${chosen.supplyPart.name} (${chosen.supplyIface.name})${addedConnections.length > 1 ? " with matching ground return" : ""}.`,
        stateFingerprint: computeAssemblyActionFingerprint(context),
        changes: [change],
        affectedPartIds: [targetPart.id, chosen.supplyPart.id],
        affectedConnectionIds: [],
        validation,
        isApplicable: validation.valid,
        preview,
        createdAtIso: new Date().toISOString(),
      };

      return proposal;
    }

    return null;
  },

  validateProposal(proposal, context) {
    const change = proposal.changes.find(
      (c): c is ElectricalWiringRepairChange =>
        c.kind === "electrical-wiring-repair"
    );
    if (!change) {
      return {
        valid: false,
        issues: ["Proposal contains no electrical wiring repair."],
        warnings: [],
        blockingReason: "Malformed electrical wiring proposal.",
      };
    }
    return validateWiringRepairChange(change, context);
  },

  applyProposal(
    proposal: EngineeringActionProposal,
    port: EngineeringActionMutationPort
  ): EngineeringActionApplyOutcome {
    const change = proposal.changes.find(
      (c): c is ElectricalWiringRepairChange =>
        c.kind === "electrical-wiring-repair"
    );
    if (!change) {
      return {
        success: false,
        error: "Proposal missing electrical wiring repair details.",
      };
    }

    return port.applyElectricalTransaction({
      addedConnections: change.addedConnections,
      updatedConnections: change.updatedConnections,
      removedConnectionIds: change.removedConnectionIds,
    });
  },
};
