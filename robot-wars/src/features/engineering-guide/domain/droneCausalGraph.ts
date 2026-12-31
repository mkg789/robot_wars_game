import type { ElectricalValidationReport } from "../../electrical/electricalApi";
import type { MultirotorPhysicsProfile } from "../../robot-builder/mechanicalApi";

export type DroneCausalGroupId =
  | "heavy-offcenter-battery"
  | "overloaded-pdb-power-chain"
  | "prop-arm-geometry"
  | "power-bec-voltage";

export interface DroneCausalGroup {
  readonly id: DroneCausalGroupId;
  readonly severity: "error" | "warning" | "info";
  readonly title: string;
  readonly rootCause: string;
  readonly safetyCallout?: string;
  readonly recommendedAction: string;
  readonly linkedCodes: readonly string[];
  readonly affectedPartIds: readonly string[];
  readonly evidenceSummary: readonly string[];
}

/**
 * Clusters cascading multirotor findings into concise causal root-cause narratives
 * so builders see why multiple warnings appeared together instead of noisy duplicate cards.
 */
export function buildDroneCausalGroups(params: {
  readonly droneProfile: MultirotorPhysicsProfile | null | undefined;
  readonly electricalReport?: ElectricalValidationReport | null;
}): readonly DroneCausalGroup[] {
  const { droneProfile, electricalReport } = params;
  if (!droneProfile) return [];

  const groups: DroneCausalGroup[] = [];
  const dDiags = droneProfile.diagnostics;
  const eDiags = electricalReport?.diagnostics ?? [];

  const maxSeverity = (
    items: ReadonlyArray<{ readonly severity: string }>
  ): "error" | "warning" | "info" => {
    if (items.some((d) => d.severity === "error")) return "error";
    if (items.some((d) => d.severity === "warning")) return "warning";
    return "info";
  };

  // 1. Heavy / off-center battery root cause
  const batteryLinked = dDiags.filter(
    (d) =>
      d.code === "drone-low-twr" ||
      d.code === "drone-com-cot-offset" ||
      d.id === "drone-battery-cont-exceeded" ||
      d.id === "drone-battery-burst-exceeded"
  );
  if (
    batteryLinked.length >= 2 ||
    batteryLinked.some((d) => d.code === "drone-com-cot-offset")
  ) {
    const affected = new Set<string>();
    if (droneProfile.electrical.batteryPartId) {
      affected.add(droneProfile.electrical.batteryPartId);
    }
    for (const d of batteryLinked) {
      if (d.partId) affected.add(d.partId);
    }
    const evidence: string[] = [
      `AUW: ${(droneProfile.mass.totalAuwKg * 1000).toFixed(0)} g, TWR: ${droneProfile.propulsion.thrustToWeightRatio.toFixed(2)}:1`,
      `Hover throttle: ${droneProfile.propulsion.estimatedHoverThrottlePct.toFixed(1)}%`,
      `CoM–CoT offset: ${(droneProfile.comCotOffset.horizontalM * 1000).toFixed(1)} mm (${droneProfile.comCotOffset.pctOfWheelbase.toFixed(1)}% of wheelbase)`,
    ];
    if (droneProfile.flightTime) {
      evidence.push(
        `Est. hover time: ${droneProfile.flightTime.minMinutes.toFixed(1)}–${droneProfile.flightTime.maxMinutes.toFixed(1)} min`
      );
    }
    groups.push({
      id: "heavy-offcenter-battery",
      severity: maxSeverity(batteryLinked),
      title: "Battery Weight / Placement Imbalance",
      rootCause:
        "Battery mass or off-center placement is driving low thrust headroom, elevated hover throttle, and uneven arm load.",
      recommendedAction:
        "Re-center the battery toward the Quad-X CoT or switch to a lighter pack with adequate C-rating.",
      linkedCodes: Array.from(new Set(batteryLinked.map((d) => d.code))),
      affectedPartIds: Array.from(affected),
      evidenceSummary: evidence,
    });
  }

  // 2. Overloaded PDB / power-chain root cause
  const pdbDroneDiags = dDiags.filter(
    (d) =>
      d.code === "drone-current-headroom-exceeded" &&
      d.id !== "drone-battery-cont-exceeded" &&
      d.id !== "drone-battery-burst-exceeded"
  );
  const pdbElecDiags = eDiags.filter(
    (d) => d.code === "rail-current-exceeded" || d.code === "current-limit-exceeded"
  );
  if (pdbDroneDiags.length > 0 || pdbElecDiags.length > 0) {
    const allPower = [...pdbDroneDiags, ...pdbElecDiags];
    const affected = new Set<string>();
    if (droneProfile.electrical.pdbPartId) affected.add(droneProfile.electrical.pdbPartId);
    for (const d of allPower) {
      if (d.partId) affected.add(d.partId);
    }
    const evidence: string[] = [
      `Combined motors: ${droneProfile.electrical.motorTotalContA.toFixed(0)} A cont / ${droneProfile.electrical.motorTotalBurstA.toFixed(0)} A burst`,
    ];
    if (droneProfile.electrical.pdbContA !== null) {
      evidence.push(
        `PDB rating: ${droneProfile.electrical.pdbContA} A cont${
          droneProfile.electrical.pdbPeakA !== null
            ? ` / ${droneProfile.electrical.pdbPeakA} A peak`
            : ""
        }`
      );
    }
    if (droneProfile.electrical.maxWireAwgLimitedA !== null) {
      evidence.push(`Thinnest power wire limit: ~${droneProfile.electrical.maxWireAwgLimitedA.toFixed(1)} A`);
    }
    groups.push({
      id: "overloaded-pdb-power-chain",
      severity: maxSeverity(allPower),
      title: "Overloaded Power Distribution Chain",
      rootCause:
        "Combined 4× motor current exceeds the continuous or peak capacity of your PDB, XT60 connector, or main power leads.",
      recommendedAction:
        "Upgrade distribution from elec-pdb-xt60 to esc-4in1-35a (or a higher-current drone PDB) and use 12–14 AWG main leads.",
      linkedCodes: Array.from(new Set(allPower.map((d) => d.code))),
      affectedPartIds: Array.from(affected),
      evidenceSummary: evidence,
    });
  }

  // 3. Prop / arm geometry safety group
  const propGeomDiags = dDiags.filter(
    (d) =>
      d.code === "drone-prop-parity-mismatch" ||
      d.code === "drone-phase-reversed" ||
      d.code === "drone-motor-unwired" ||
      d.code === "drone-prop-size-mismatch" ||
      d.code === "drone-prop-collision" ||
      d.code === "drone-wire-in-prop-sweep"
  );
  if (propGeomDiags.length > 0) {
    const affected = new Set<string>();
    for (const d of propGeomDiags) {
      if (d.partId) affected.add(d.partId);
      for (const id of d.affectedPartIds ?? []) affected.add(id);
    }
    groups.push({
      id: "prop-arm-geometry",
      severity: maxSeverity(propGeomDiags),
      title: "Propeller Parity / Clearance Hazard",
      rootCause:
        "One or more mounted propellers have incorrect CW/CCW corner spin, mixed size, blade clearance collision, or a wire loop entering the swept arc.",
      safetyCallout: "DO NOT ARM — perform a props-off spin & clearance bench check first.",
      recommendedAction:
        "Match pilot-perspective Quad-X spin parity (M1 RR CCW, M2 FR CW, M3 RL CW, M4 FL CCW), use 4 identical props, and secure leads below the arm plane.",
      linkedCodes: Array.from(new Set(propGeomDiags.map((d) => d.code))),
      affectedPartIds: Array.from(affected),
      evidenceSummary: propGeomDiags.map((d) => d.message),
    });
  }

  // 4. Power / BEC / Voltage compatibility group
  const becVoltDiags = dDiags.filter(
    (d) =>
      d.code === "drone-voltage-kv-mismatch" ||
      d.code === "drone-multi-bec-contention"
  );
  if (becVoltDiags.length > 0) {
    const affected = new Set<string>();
    for (const d of becVoltDiags) {
      if (d.partId) affected.add(d.partId);
      for (const id of d.affectedPartIds ?? []) affected.add(id);
    }
    groups.push({
      id: "power-bec-voltage",
      severity: maxSeverity(becVoltDiags),
      title: "Voltage / KV / BEC Contention Risk",
      rootCause:
        "Pack cell count, motor KV/prop load, or paralleled ESC 5 V BEC outputs create over-voltage or regulator backfeed hazards.",
      recommendedAction:
        "Match pack voltage to motor/ESC/FC ratings and disconnect extra red 5 V BEC wires so only one regulator feeds the 5 V rail.",
      linkedCodes: Array.from(new Set(becVoltDiags.map((d) => d.code))),
      affectedPartIds: Array.from(affected),
      evidenceSummary: becVoltDiags.map((d) => d.message),
    });
  }

  return groups;
}
