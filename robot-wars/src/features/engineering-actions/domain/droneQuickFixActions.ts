import type { ElectricalConnection } from "../../electrical/electricalApi";
import {
  buildAutoWireQuadXPlan,
  evaluateDroneWiringSummary,
} from "../../electrical/logic/droneWiringBench";
import type { EngineeringFinding } from "../../engineering-guide/engineeringGuideApi";
import { hardwareRegistry } from "../../../hardware";
import {
  evaluateMultirotorPhysics,
  type MultirotorPhysicsProfile,
  type RobotPart,
} from "../../robot-builder/mechanicalApi";
import type {
  AffectedConnectionOutcome,
  ElectricalWiringRepairChange,
  EngineeringActionContext,
  EngineeringActionProposal,
  EngineeringPreviewMetric,
  MechanicalPositionChange,
} from "../types/engineeringActions.types";
import { computeAssemblyActionFingerprint } from "./stateFingerprint";

function buildDroneMetrics(profile: MultirotorPhysicsProfile): EngineeringPreviewMetric[] {
  const ft = profile.flightTime
    ? `${profile.flightTime.minMinutes.toFixed(1)}–${profile.flightTime.maxMinutes.toFixed(1)} min`
    : "N/A";
  return [
    { label: "AUW", value: `${(profile.mass.totalAuwKg * 1000).toFixed(0)} g` },
    { label: "TWR", value: `${profile.propulsion.thrustToWeightRatio.toFixed(2)}:1` },
    { label: "Hover Throttle", value: `${profile.propulsion.estimatedHoverThrottlePct.toFixed(1)}%` },
    { label: "Est. Flight Time", value: ft },
    { label: "CoM–CoT Offset", value: `${profile.comCotOffset.pctOfWheelbase.toFixed(1)}%` },
  ];
}

/**
 * Generates a previewable battery-recenter proposal for `drone-com-cot-offset`
 * reusing the existing `mechanical-adjust-position` action kind with Before/After
 * multirotor physics metrics.
 */
export function createDroneComRecenterProposal(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): EngineeringActionProposal | null {
  if (finding.code !== "drone-com-cot-offset" || !context.foundation) return null;
  const before = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: context.parts,
    connections: context.connections,
    electricalConnections: context.electricalConnections,
  });
  if (!before) return null;

  const battery = context.parts.find((p) => p.type === "Battery");
  if (!battery) return null;

  const shiftX = before.centerOfThrustM[0] - before.centerOfMassM[0];
  const shiftZ = before.centerOfThrustM[2] - before.centerOfMassM[2];
  const batMass = Math.max(0.01, battery.massKg ?? battery.mass ?? 0.01);
  const totalMass = Math.max(batMass, before.mass.partMassKg);
  const scale = totalMass / batMass;
  const nextX = Number((battery.position[0] + shiftX * scale).toFixed(4));
  const nextZ = Number((battery.position[2] + shiftZ * scale).toFixed(4));
  // Clamp inside central frame envelope to stay clear of prop sweeps
  const maxOffset = Math.max(0.04, before.wheelbaseM * 0.14);
  const clampedX = Math.max(-maxOffset, Math.min(maxOffset, nextX));
  const clampedZ = Math.max(-maxOffset, Math.min(maxOffset, nextZ));

  const afterPosition: [number, number, number] = [clampedX, battery.position[1], clampedZ];
  const clonedParts: RobotPart[] = context.parts.map((p) =>
    p.id === battery.id ? { ...p, position: afterPosition } : p
  );
  const after = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: clonedParts,
    connections: context.connections,
    electricalConnections: context.electricalConnections,
  });
  if (!after) return null;

  const fingerprint = computeAssemblyActionFingerprint(context);
  return {
    proposalId: `prop:drone-recenter:${battery.id}:${fingerprint.slice(0, 8)}`,
    actionId: `drone-recenter-battery:${battery.id}`,
    findingId: finding.id,
    findingCode: finding.code,
    domain: "mechanical",
    kind: "mechanical-adjust-position",
    title: `Re-center ${battery.name} toward CoT`,
    explanation: `Shift ${battery.name} from (${(battery.position[0] * 1000).toFixed(0)}, ${(battery.position[2] * 1000).toFixed(0)}) mm to (${(clampedX * 1000).toFixed(0)}, ${(clampedZ * 1000).toFixed(0)}) mm to reduce CoM–CoT offset from ${before.comCotOffset.pctOfWheelbase.toFixed(1)}% to ${after.comCotOffset.pctOfWheelbase.toFixed(1)}%.`,
    isApplicable: true,
    validation: {
      valid: true,
      issues: [],
      warnings:
        after.comCotOffset.pctOfWheelbase > 5
          ? ["Additional heavy payloads may still need shifting to bring offset below 5%."]
          : [],
    },
    stateFingerprint: fingerprint,
    affectedPartIds: [battery.id],
    affectedConnectionIds: [],
    changes: [
      {
        kind: "part-position",
        partId: battery.id,
        partName: battery.name,
        beforePosition: [...battery.position] as [number, number, number],
        afterPosition,
        parentPartId: battery.parentAttachmentId ?? null,
      },
    ],
    preview: {
      beforeSummary: buildDroneMetrics(before),
      afterSummary: buildDroneMetrics(after),
      warnings:
        after.comCotOffset.pctOfWheelbase > 5
          ? ["Battery clamped to center envelope; verify remaining asymmetric payloads."]
          : [],
      affectedConnections: [],
    },
    createdAtIso: new Date().toISOString(),
  };
}

/**
 * Generates a previewable CW/CCW propeller swap proposal for `drone-prop-parity-mismatch`
 * with computed Before/After multirotor metrics.
 */
export function createDronePropParityProposal(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): EngineeringActionProposal | null {
  if (finding.code !== "drone-prop-parity-mismatch" || !context.foundation) return null;
  const before = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: context.parts,
    connections: context.connections,
    electricalConnections: context.electricalConnections,
  });
  if (!before) return null;

  const offending = before.parity.slots.find(
    (s) => s.propPartId && s.propSpin && s.propSpin !== s.expectedSpin
  );
  if (!offending || !offending.propPartId) return null;

  const propPart = context.parts.find((p) => p.id === offending.propPartId);
  if (!propPart) return null;
  const currentMod = hardwareRegistry.resolveForPart(propPart);
  if (!currentMod?.specs.propellerProfile) return null;

  const is1045 = currentMod.id.includes("1045");
  const is5045 = currentMod.id.includes("5045");
  const targetCatalogueId = is1045
    ? offending.expectedSpin === "cw"
      ? "prop-1045-cw"
      : "prop-1045-ccw"
    : is5045
      ? offending.expectedSpin === "cw"
        ? "prop-5045-cw"
        : "prop-5045-ccw"
      : null;
  if (!targetCatalogueId) return null;
  const targetMod = hardwareRegistry.get(targetCatalogueId);
  if (!targetMod) return null;

  const clonedParts: RobotPart[] = context.parts.map((p) =>
    p.id === propPart.id ? { ...p, wheelCatalogueId: targetCatalogueId, name: targetMod.name } : p
  );
  const after = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: clonedParts,
    connections: context.connections,
    electricalConnections: context.electricalConnections,
  });
  if (!after) return null;

  const fingerprint = computeAssemblyActionFingerprint(context);
  return {
    proposalId: `prop:drone-prop-swap:${propPart.id}:${fingerprint.slice(0, 8)}`,
    actionId: `drone-swap-prop:${propPart.id}:${targetCatalogueId}`,
    findingId: finding.id,
    findingCode: finding.code,
    domain: "mechanical",
    kind: "mechanical-replace-component",
    title: `Swap ${offending.slotId.toUpperCase()} prop to ${targetMod.name}`,
    explanation: `Corner ${offending.slotId.toUpperCase()} (${offending.corner}) requires a ${offending.expectedSpin.toUpperCase()} propeller per Betaflight Quad-X pilot perspective.`,
    isApplicable: true,
    validation: {
      valid: true,
      issues: [],
      warnings: ["Verify actual motor spin direction with propellers removed before arming."],
    },
    stateFingerprint: fingerprint,
    affectedPartIds: [propPart.id],
    affectedConnectionIds: [],
    changes: [
      {
        kind: "mechanical-component-replacement",
        replacementKind: "structural",
        targetPartIds: [propPart.id],
        targetNames: [propPart.name],
        beforeCatalogueId: currentMod.id,
        afterCatalogueId: targetCatalogueId,
        beforeTotalMassKg: before.mass.totalAuwKg,
        afterTotalMassKg: after.mass.totalAuwKg,
        beforePushToWeight: before.propulsion.thrustToWeightRatio,
        afterPushToWeight: after.propulsion.thrustToWeightRatio,
      },
    ],
    preview: {
      beforeSummary: [
        ...buildDroneMetrics(before),
        { label: "Prop Parity", value: `${before.parity.status} (${before.parity.cwCount} CW / ${before.parity.ccwCount} CCW)` },
      ],
      afterSummary: [
        ...buildDroneMetrics(after),
        { label: "Prop Parity", value: `${after.parity.status} (${after.parity.cwCount} CW / ${after.parity.ccwCount} CCW)` },
      ],
      warnings: ["Perform a props-off motor spin direction test after installing."],
      affectedConnections: [],
    },
    createdAtIso: new Date().toISOString(),
  };
}

/**
 * Computes a guided upgrade comparison when `elec-pdb-xt60` is overloaded by 4× motors,
 * recommending `esc-4in1-35a`.
 *
 * Intentionally remains a manual/guided recommendation rather than an auto-mutating
 * action because replacing a passive PDB + 4 individual arm ESCs with a single 4-in-1
 * ESC requires multi-part removal, arm-channel re-routing, and 1-to-1 pin remapping.
 */
export function createDronePdbUpgradeRecommendation(
  context: EngineeringActionContext
): {
  readonly recommendedCatalogueId: "esc-4in1-35a";
  readonly summary: string;
  readonly steps: readonly string[];
  readonly beforeSummary: readonly EngineeringPreviewMetric[];
  readonly afterSummary: readonly EngineeringPreviewMetric[];
} | null {
  if (!context.foundation) return null;
  const pdb = context.parts.find(
    (p) => hardwareRegistry.resolveForPart(p)?.id === "elec-pdb-xt60"
  );
  if (!pdb) return null;
  const before = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: context.parts,
    connections: context.connections,
    electricalConnections: context.electricalConnections,
  });
  if (!before) return null;

  return {
    recommendedCatalogueId: "esc-4in1-35a",
    summary: `Upgrade ${pdb.name} (${before.electrical.pdbContA ?? 40} A cont / ${before.electrical.pdbPeakA ?? 60} A peak) to 35A 4-in-1 Brushless ESC (esc-4in1-35a, 100 A / 140 A total bus) to safely cover ${before.electrical.motorTotalContA.toFixed(0)} A cont / ${before.electrical.motorTotalBurstA.toFixed(0)} A burst motor load.`,
    steps: [
      "Replace elec-pdb-xt60 (and any individual arm ESCs) with esc-4in1-35a on the 30.5×30.5 mm central stack.",
      "Solder M1–M4 3-phase U/V/W leads to the matching arm solder banks on the 4-in-1 ESC.",
      "Connect the 8-pin JST-SH ribbon between esc-4in1-35a and fc-f405-stack (carries VBAT, GND, current sense, and M1–M4 signals).",
      "Add the included low-ESR electrolytic filter capacitor across the main XT60 pads.",
    ],
    beforeSummary: [
      { label: "PDB Limit", value: `${before.electrical.pdbContA ?? 40} A / ${before.electrical.pdbPeakA ?? 60} A` },
      { label: "4× Motor Load", value: `${before.electrical.motorTotalContA.toFixed(0)} A / ${before.electrical.motorTotalBurstA.toFixed(0)} A` },
    ],
    afterSummary: [
      { label: "4-in-1 ESC Bus", value: "100 A / 140 A (35 A/ch)" },
      { label: "4× Motor Load", value: `${before.electrical.motorTotalContA.toFixed(0)} A / ${before.electrical.motorTotalBurstA.toFixed(0)} A` },
    ],
  };
}

/**
 * Generates a previewable BEC-cut proposal for `drone-multi-bec-contention`,
 * keeping M1 (or the first active BEC source) energized and setting `becCut: true`
 * on the remaining arm ESCs (M2–M4).
 */
export function createDroneBecCutProposal(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): EngineeringActionProposal | null {
  if (finding.code !== "drone-multi-bec-contention" || !context.foundation) {
    return null;
  }
  const before = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: context.parts,
    connections: context.connections,
    electricalConnections: context.electricalConnections,
  });
  if (!before || !before.electrical.becContentionDetected) return null;

  const contendingEscIds = before.electrical.becSourcePartIds;
  if (contendingEscIds.length < 2) return null;

  const wiringSummary = evaluateDroneWiringSummary({
    foundation: context.foundation,
    parts: context.parts,
    electricalConnections: context.electricalConnections,
  });
  const m1EscId = wiringSummary?.corners.find((c) => c.slotId === "m1")?.escPart?.id;
  const keepEscId =
    m1EscId && contendingEscIds.includes(m1EscId)
      ? m1EscId
      : [...contendingEscIds].sort()[0];
  const cutEscIds = new Set(contendingEscIds.filter((id) => id !== keepEscId));

  const updatedConnections: ElectricalConnection[] = [];
  const affectedConnections: AffectedConnectionOutcome[] = [];
  const partsById = new Map(context.parts.map((p) => [p.id, p]));

  for (const conn of context.electricalConnections) {
    if (conn.connectionType === "ground" || conn.becCut === true) continue;
    const isSrcCut =
      cutEscIds.has(conn.sourcePartId) &&
      conn.sourceInterfaceId.toLowerCase().includes("bec");
    const isDstCut =
      cutEscIds.has(conn.targetPartId) &&
      conn.targetInterfaceId.toLowerCase().includes("bec");
    if (!isSrcCut && !isDstCut) continue;

    const cutEscId = isSrcCut ? conn.sourcePartId : conn.targetPartId;
    const escName = partsById.get(cutEscId)?.name ?? cutEscId;
    updatedConnections.push({
      ...structuredClone(conn),
      becCut: true,
      wireMetadata: {
        ...conn.wireMetadata,
        color: "#94a3b8",
      },
    });
    affectedConnections.push({
      connectionId: conn.id,
      peerPartId: cutEscId,
      peerName: escName,
      outcome: "modified",
      detail: `Sets becCut: true on ${escName} 5 V BEC lead.`,
    });
  }

  if (updatedConnections.length === 0) return null;

  const updatedById = new Map(updatedConnections.map((c) => [c.id, c]));
  const nextConns = context.electricalConnections.map(
    (c) => updatedById.get(c.id) ?? c
  );
  const after = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: context.parts,
    connections: context.connections,
    electricalConnections: nextConns,
  });
  if (!after || after.electrical.becContentionDetected) return null;

  const keepEscName = partsById.get(keepEscId)?.name ?? keepEscId;
  const change: ElectricalWiringRepairChange = {
    kind: "electrical-wiring-repair",
    targetPartId: keepEscId,
    targetPartName: keepEscName,
    addedConnections: [],
    updatedConnections,
    removedConnectionIds: [],
    affectedConnections,
  };
  const fingerprint = computeAssemblyActionFingerprint(context);

  return {
    proposalId: `prop:drone-bec-cut:${keepEscId}:${fingerprint.slice(0, 8)}`,
    actionId: `drone-cut-bec:${keepEscId}`,
    findingId: finding.id,
    findingCode: finding.code,
    domain: "electrical",
    kind: "electrical-repair-wiring",
    title: `Isolate 5 V BEC rail (keep ${keepEscName} active)`,
    explanation: `Cuts the red 5 V BEC lead (becCut: true) on ${updatedConnections.length} secondary arm ESC(s) so only ${keepEscName} supplies 5 V, eliminating multi-BEC contention.`,
    stateFingerprint: fingerprint,
    changes: [change],
    affectedPartIds: Array.from(new Set([keepEscId, ...cutEscIds])),
    affectedConnectionIds: updatedConnections.map((c) => c.id),
    validation: {
      valid: true,
      issues: [],
      warnings: ["Verify the single remaining BEC can supply FC + RX + GPS current draw."],
    },
    isApplicable: true,
    preview: {
      beforeSummary: [
        { label: "Active 5 V BECs", value: `${contendingEscIds.length}` },
        { label: "BEC Status", value: "Contention detected" },
      ],
      afterSummary: [
        { label: "Active 5 V BECs", value: "1" },
        { label: "Primary Source", value: keepEscName },
        { label: "BEC Status", value: "Isolated (contention cleared)" },
      ],
      warnings: ["Insulate cut red 5 V leads with heat-shrink on hardware builds."],
      affectedConnections,
    },
    createdAtIso: new Date().toISOString(),
  };
}

/**
 * Generates a previewable phase-order restore proposal for `drone-phase-reversed`,
 * flipping `motorPhaseOrder` from `"acb"` back to `"abc"` (and unswapping V/W pins).
 */
export function createDronePhaseRestoreProposal(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): EngineeringActionProposal | null {
  if (finding.code !== "drone-phase-reversed" || !context.foundation) {
    return null;
  }
  const before = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: context.parts,
    connections: context.connections,
    electricalConnections: context.electricalConnections,
  });
  if (!before) return null;

  const targetIds = new Set(
    [finding.target?.partId, ...(finding.target?.affectedPartIds ?? [])].filter(
      (id): id is string => Boolean(id)
    )
  );
  const allReversed = context.electricalConnections.filter(
    (c) => c.motorPhaseOrder === "acb"
  );
  const matched =
    targetIds.size > 0
      ? allReversed.filter(
          (c) => targetIds.has(c.sourcePartId) || targetIds.has(c.targetPartId)
        )
      : allReversed;
  const toRestore = matched.length > 0 ? matched : allReversed;
  if (toRestore.length === 0) return null;

  const partsById = new Map(context.parts.map((p) => [p.id, p]));
  const updatedConnections: ElectricalConnection[] = [];
  const affectedConnections: AffectedConnectionOutcome[] = [];
  const touchedPartIds = new Set<string>();

  for (const conn of toRestore) {
    const nextTargetPin =
      conn.targetPinId === "pin-bl-phase-v"
        ? "pin-bl-phase-w"
        : conn.targetPinId === "pin-bl-phase-w"
          ? "pin-bl-phase-v"
          : conn.targetPinId;
    updatedConnections.push({
      ...structuredClone(conn),
      motorPhaseOrder: "abc",
      ...(nextTargetPin ? { targetPinId: nextTargetPin } : {}),
    });
    touchedPartIds.add(conn.sourcePartId);
    touchedPartIds.add(conn.targetPartId);
    const dstName = partsById.get(conn.targetPartId)?.name ?? conn.targetPartId;
    affectedConnections.push({
      connectionId: conn.id,
      peerPartId: conn.targetPartId,
      peerName: dstName,
      outcome: "modified",
      detail: `Restores motorPhaseOrder: "acb" → "abc" on ${dstName}.`,
    });
  }

  const updatedById = new Map(updatedConnections.map((c) => [c.id, c]));
  const nextConns = context.electricalConnections.map(
    (c) => updatedById.get(c.id) ?? c
  );
  const after = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: context.parts,
    connections: context.connections,
    electricalConnections: nextConns,
  });
  if (!after) return null;

  const primaryPartId =
    finding.target?.partId ?? updatedConnections[0].targetPartId;
  const primaryPartName = partsById.get(primaryPartId)?.name ?? primaryPartId;
  const change: ElectricalWiringRepairChange = {
    kind: "electrical-wiring-repair",
    targetPartId: primaryPartId,
    targetPartName: primaryPartName,
    addedConnections: [],
    updatedConnections,
    removedConnectionIds: [],
    affectedConnections,
  };
  const fingerprint = computeAssemblyActionFingerprint(context);

  return {
    proposalId: `prop:drone-phase-restore:${primaryPartId}:${fingerprint.slice(0, 8)}`,
    actionId: `drone-restore-phase:${primaryPartId}`,
    findingId: finding.id,
    findingCode: finding.code,
    domain: "electrical",
    kind: "electrical-repair-wiring",
    title: `Restore phase order (ACB → ABC) on ${primaryPartName}`,
    explanation: `Un-swaps two brushless phase leads on ${updatedConnections.length} wire(s) so electrical rotation matches the expected Betaflight Quad-X spin parity.`,
    stateFingerprint: fingerprint,
    changes: [change],
    affectedPartIds: Array.from(touchedPartIds),
    affectedConnectionIds: updatedConnections.map((c) => c.id),
    validation: {
      valid: true,
      issues: [],
      warnings: ["Always perform a props-off motor spin check after swapping phase leads."],
    },
    isApplicable: true,
    preview: {
      beforeSummary: [
        { label: "Phase Order", value: "ACB (reversed)" },
        { label: "Prop Parity", value: before.parity.status },
      ],
      afterSummary: [
        { label: "Phase Order", value: "ABC (normal)" },
        { label: "Prop Parity", value: after.parity.status },
      ],
      warnings: ["Confirm physical prop direction matches M1–M4 before arming."],
      affectedConnections,
    },
    createdAtIso: new Date().toISOString(),
  };
}

/**
 * Generates a previewable Quad-X auto-wire proposal for `drone-motor-unwired`
 * or `flight-no-power` using `buildAutoWireQuadXPlan`, never mutating the store
 * until explicitly approved.
 */
export function createDroneAutoWireProposal(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): EngineeringActionProposal | null {
  if (
    (finding.code !== "drone-motor-unwired" &&
      finding.code !== "flight-no-power") ||
    !context.foundation
  ) {
    return null;
  }
  const fullPlan = buildAutoWireQuadXPlan({
    foundation: context.foundation,
    parts: context.parts,
    existingConnections: context.electricalConnections,
    phaseTermination: "solder",
  });
  if (fullPlan.length === 0) return null;

  let selectedPlan = fullPlan;
  if (finding.code === "drone-motor-unwired") {
    const unwiredIds = new Set(
      [finding.target?.partId, ...(finding.target?.affectedPartIds ?? [])].filter(
        (id): id is string => Boolean(id)
      )
    );
    if (unwiredIds.size > 0) {
      const motorOnly = fullPlan.filter(
        (c) => unwiredIds.has(c.sourcePartId) || unwiredIds.has(c.targetPartId)
      );
      if (motorOnly.length > 0) {
        selectedPlan = motorOnly;
      }
    }
  } else if (finding.code === "flight-no-power") {
    const powerOnly = fullPlan.filter(
      (c) => c.connectionType === "power" || c.terminationType === "xt60"
    );
    if (powerOnly.length > 0) {
      selectedPlan = powerOnly;
    }
  }

  const partsById = new Map(context.parts.map((p) => [p.id, p]));
  const addedConnections = selectedPlan.map((c, idx) => ({
    ...c,
    id: `auto-fix-${finding.code}-${idx}`,
  }));
  const affectedConnections: AffectedConnectionOutcome[] = addedConnections.map(
    (c) => {
      const srcName = partsById.get(c.sourcePartId)?.name ?? c.sourcePartId;
      const dstName = partsById.get(c.targetPartId)?.name ?? c.targetPartId;
      const term = c.terminationType ?? "direct";
      return {
        connectionId: c.id,
        peerPartId: c.targetPartId,
        peerName: dstName,
        outcome: "added",
        detail: `${srcName} → ${dstName} (${term})`,
      };
    }
  );
  const terminationCounts = new Map<string, number>();
  for (const c of addedConnections) {
    const key = c.terminationType ?? "direct";
    terminationCounts.set(key, (terminationCounts.get(key) ?? 0) + 1);
  }
  const termSummary = Array.from(terminationCounts.entries())
    .map(([k, n]) => `${n}× ${k}`)
    .join(", ");

  const targetPartId =
    finding.target?.partId ?? addedConnections[0].targetPartId;
  const targetPartName = partsById.get(targetPartId)?.name ?? targetPartId;
  const touchedPartIds = Array.from(
    new Set(addedConnections.flatMap((c) => [c.sourcePartId, c.targetPartId]))
  );
  const change: ElectricalWiringRepairChange = {
    kind: "electrical-wiring-repair",
    targetPartId,
    targetPartName,
    addedConnections,
    removedConnectionIds: [],
    affectedConnections,
  };
  const fingerprint = computeAssemblyActionFingerprint(context);

  const isPowerFix = finding.code === "flight-no-power";
  return {
    proposalId: `prop:drone-autowire:${finding.code}:${fingerprint.slice(0, 8)}`,
    actionId: `drone-autowire:${finding.code}`,
    findingId: finding.id,
    findingCode: finding.code,
    domain: "electrical",
    kind: "electrical-repair-wiring",
    title: isPowerFix
      ? "Plug Battery XT60 & Power Feed"
      : `Wire missing ${addedConnections.length} Quad-X lead(s)`,
    explanation: isPowerFix
      ? `Adds ${addedConnections.length} missing power connection(s) (${termSummary}) using the Quad-X wiring plan so battery power reaches the propulsion bus.`
      : `Adds ${addedConnections.length} missing connection(s) (${termSummary}) via buildAutoWireQuadXPlan to connect the unwired motor corner(s).`,
    stateFingerprint: fingerprint,
    changes: [change],
    affectedPartIds: touchedPartIds,
    affectedConnectionIds: [],
    validation: {
      valid: true,
      issues: [],
      warnings: [],
    },
    isApplicable: true,
    preview: {
      beforeSummary: [
        { label: "Existing Wires", value: `${context.electricalConnections.length}` },
        { label: "Issue", value: isPowerFix ? "No battery XT60 feed" : "Unwired motor(s)" },
      ],
      afterSummary: [
        {
          label: "Total Wires",
          value: `${context.electricalConnections.length + addedConnections.length}`,
        },
        { label: "Terminations Added", value: termSummary },
      ],
      warnings: [],
      affectedConnections,
    },
    createdAtIso: new Date().toISOString(),
  };
}

/**
 * Generates a previewable GPS mast raise proposal for `drone-emi-proximity`,
 * reusing `mechanical-adjust-position` to elevate `gps-m8n-mast` cleanly above
 * the 60 mm high-current EMI zone (target >= 80 mm).
 */
export function createDroneGpsRaiseProposal(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): EngineeringActionProposal | null {
  if (finding.code !== "drone-emi-proximity" || !context.foundation) {
    return null;
  }
  const gpsPart = context.parts.find((p) => {
    if (finding.target?.partId && p.id !== finding.target.partId) return false;
    const mod = hardwareRegistry.resolveForPart(p);
    return mod?.id === "gps-m8n-mast" || mod?.subcategory === "navigation";
  });
  if (!gpsPart) return null;

  const highCurrentParts = context.parts.filter((p) => {
    if (p.id === gpsPart.id) return false;
    const m = hardwareRegistry.resolveForPart(p);
    return (
      p.type === "Battery" ||
      p.type === "Motor Driver" ||
      m?.id === "elec-pdb-xt60" ||
      m?.specs.powerModuleProfile?.powerRole === "pdb"
    );
  });
  if (highCurrentParts.length === 0) return null;

  const puckTopY = gpsPart.position[1] + gpsPart.size[1] * 0.5;
  let minVertClearanceM = Infinity;
  for (const hc of highCurrentParts) {
    const horiz = Math.hypot(
      gpsPart.position[0] - hc.position[0],
      gpsPart.position[2] - hc.position[2]
    );
    if (horiz <= 0.14) {
      const hcTopY = hc.position[1] + hc.size[1] * 0.5;
      minVertClearanceM = Math.min(minVertClearanceM, puckTopY - hcTopY);
    }
  }
  if (!Number.isFinite(minVertClearanceM) || minVertClearanceM >= 0.06) {
    return null;
  }

  const targetClearanceM = 0.08; // 80 mm cleanly above the 60 mm EMI threshold
  const deltaY = Math.max(0.01, targetClearanceM - minVertClearanceM);
  const afterPosition: [number, number, number] = [
    gpsPart.position[0],
    Number((gpsPart.position[1] + deltaY).toFixed(4)),
    gpsPart.position[2],
  ];
  const afterClearanceMm = (minVertClearanceM + (afterPosition[1] - gpsPart.position[1])) * 1000;
  const beforeClearanceMm = minVertClearanceM * 1000;

  const clonedParts: RobotPart[] = context.parts.map((p) =>
    p.id === gpsPart.id ? { ...p, position: afterPosition } : p
  );
  const after = evaluateMultirotorPhysics({
    foundation: context.foundation,
    parts: clonedParts,
    connections: context.connections,
    electricalConnections: context.electricalConnections,
  });
  if (!after) return null;
  const stillEmi = after.diagnostics.some(
    (d) => d.code === "drone-emi-proximity" && d.partId === gpsPart.id
  );
  if (stillEmi) return null;

  const parentConn = context.connections.find(
    (c) => (c.childId ?? c.targetId) === gpsPart.id && c.type !== "Motor-Wheel"
  );
  const change: MechanicalPositionChange = {
    kind: "part-position",
    partId: gpsPart.id,
    partName: gpsPart.name,
    beforePosition: [...gpsPart.position] as [number, number, number],
    afterPosition,
    parentPartId: parentConn ? (parentConn.parentId ?? parentConn.sourceId) : null,
    connectionId: parentConn?.id ?? null,
  };
  const fingerprint = computeAssemblyActionFingerprint(context);

  return {
    proposalId: `prop:drone-gps-raise:${gpsPart.id}:${fingerprint.slice(0, 8)}`,
    actionId: `drone-raise-gps:${gpsPart.id}`,
    findingId: finding.id,
    findingCode: finding.code,
    domain: "mechanical",
    kind: "mechanical-adjust-position",
    title: `Raise ${gpsPart.name} above EMI zone`,
    explanation: `Elevates ${gpsPart.name} by ${((afterPosition[1] - gpsPart.position[1]) * 1000).toFixed(0)} mm so compass vertical clearance increases from ${beforeClearanceMm.toFixed(0)} mm to ${afterClearanceMm.toFixed(0)} mm (above the 60 mm high-current EMI zone).`,
    stateFingerprint: fingerprint,
    changes: [change],
    affectedPartIds: [gpsPart.id],
    affectedConnectionIds: parentConn ? [parentConn.id] : [],
    validation: {
      valid: true,
      issues: [],
      warnings: ["Ensure the raised mast clears any spinning propeller arcs."],
    },
    isApplicable: true,
    preview: {
      beforeSummary: [
        { label: "EMI Clearance", value: `${beforeClearanceMm.toFixed(0)} mm` },
        { label: "GPS Y Height", value: `${(gpsPart.position[1] * 1000).toFixed(0)} mm` },
      ],
      afterSummary: [
        { label: "EMI Clearance", value: `${afterClearanceMm.toFixed(0)} mm` },
        { label: "GPS Y Height", value: `${(afterPosition[1] * 1000).toFixed(0)} mm` },
      ],
      warnings: ["Confirm mast stays rigid against vibration after raising."],
      affectedConnections: [],
    },
    createdAtIso: new Date().toISOString(),
  };
}
