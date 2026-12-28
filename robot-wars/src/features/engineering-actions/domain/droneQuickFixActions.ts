import type { EngineeringFinding } from "../../engineering-guide/engineeringGuideApi";
import { hardwareRegistry } from "../../../hardware";
import {
  evaluateMultirotorPhysics,
  type MultirotorPhysicsProfile,
  type RobotPart,
} from "../../robot-builder/mechanicalApi";
import type {
  EngineeringActionContext,
  EngineeringActionProposal,
  EngineeringPreviewMetric,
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
  const scale = Math.min(1, totalMass / batMass);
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
 * Computes an advisory upgrade comparison when `elec-pdb-xt60` is overloaded by 4× motors,
 * recommending `esc-4in1-35a` (with clear manual remap steps where pin mapping differs).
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
