import { resolveWorldConnectorAnchor } from "../../electrical/logic/connectorAnchors";
import { resolvePartElectricalSpec } from "../../electrical/logic/electricalComponentAdapters";
import {
  buildWireControlPoints,
  resolveWireRadiusM,
  type WireDeckBounds,
} from "../../electrical/logic/wireRouting";
import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import type { PropellerSpec } from "../../../hardware/contracts";
import { hardwareRegistry } from "../../../hardware/registry/hardwareRegistry";
import {
  computeQuadXMotorLayout,
  isMultirotorFoundation,
  resolveMultirotorFrameConfig,
} from "./multirotorFrame";
import type { FoundationConfig, RobotConnection, RobotPart } from "../types/robot.types";

const GRAVITY_MPS2 = 9.80665;
const DEFAULT_HARNESS_ALLOWANCE_KG = 0.035; // zip-ties, battery strap, XT60/phase pigtail allowance (estimated)
const DEFAULT_ELECTRONICS_IDLE_A = 0.4; // FC + RX + GPS/baro idle draw when not wired
const DEFAULT_USABLE_SOC_FRACTION = 0.8; // 80% safe LiPo depth of discharge
const XT60_CONTINUOUS_LIMIT_A = 60;
const XT60_PEAK_LIMIT_A = 90;

/** Approximate free-air continuous ampacity guidelines for silicone hobby wire gauges. */
const AWG_CONTINUOUS_LIMIT_A: ReadonlyArray<{ readonly maxAwg: number; readonly amps: number }> = [
  { maxAwg: 10, amps: 110 },
  { maxAwg: 12, amps: 80 },
  { maxAwg: 14, amps: 55 },
  { maxAwg: 16, amps: 35 },
  { maxAwg: 18, amps: 22 },
  { maxAwg: 20, amps: 15 },
  { maxAwg: 22, amps: 9 },
  { maxAwg: 24, amps: 5 },
  { maxAwg: 26, amps: 3 },
  { maxAwg: 28, amps: 1.5 },
  { maxAwg: 32, amps: 0.8 },
];

export type DroneFlightClass = "underpowered" | "trainer" | "sport" | "agile";

export type DroneDiagnosticCode =
  | "drone-low-twr"
  | "drone-com-cot-offset"
  | "drone-prop-parity-mismatch"
  | "drone-phase-reversed"
  | "drone-motor-unwired"
  | "drone-prop-size-mismatch"
  | "drone-prop-collision"
  | "drone-wire-in-prop-sweep"
  | "drone-current-headroom-exceeded"
  | "drone-voltage-kv-mismatch"
  | "drone-multi-bec-contention"
  | "drone-missing-capacitor"
  | "drone-emi-proximity"
  | "drone-fc-isolation";

export interface DroneDiagnosticCandidate {
  readonly id: string;
  readonly code: DroneDiagnosticCode;
  readonly severity: "error" | "warning" | "info";
  readonly subsystem: "foundation" | "structural" | "motors" | "wheelsAndDrivetrain" | "compatibility";
  readonly partId?: string;
  readonly relatedPartId?: string;
  readonly affectedPartIds?: readonly string[];
  readonly title: string;
  readonly message: string;
  readonly reason: string;
  readonly conditionEvaluated: string;
  readonly correctiveAction: string;
  readonly isUnknownAssumption?: boolean;
}

export interface DroneRotorSlotReport {
  readonly slotId: "m1" | "m2" | "m3" | "m4";
  readonly corner: "rear-right" | "front-right" | "rear-left" | "front-left";
  readonly expectedSpin: "cw" | "ccw";
  readonly motorPartId: string | null;
  readonly propPartId: string | null;
  readonly propSpin: "cw" | "ccw" | null;
  readonly propDiameterIn: number | null;
  readonly propPitchIn: number | null;
  readonly maxThrustN: number;
  readonly maxCurrentA: number;
  readonly usedApproxThrust: boolean;
}

export interface MultirotorPhysicsProfile {
  readonly archetype: "multirotor";
  readonly wheelbaseM: number;
  readonly mass: {
    readonly totalAuwKg: number;
    readonly partMassKg: number;
    readonly estimatedHarnessAllowanceKg: number;
    readonly isHarnessEstimated: boolean;
  };
  readonly centerOfMassM: readonly [number, number, number];
  readonly centerOfThrustM: readonly [number, number, number];
  readonly comCotOffset: {
    readonly dxM: number;
    readonly dzM: number;
    readonly horizontalM: number;
    readonly pctOfWheelbase: number;
    readonly hoverThrottleBiasPct: number;
  };
  readonly propulsion: {
    readonly totalMaxThrustN: number;
    readonly weightN: number;
    readonly thrustToWeightRatio: number;
    readonly estimatedHoverThrottlePct: number;
    readonly estimatedHoverCurrentA: number;
    readonly electronicsIdleCurrentA: number;
    readonly flightClass: DroneFlightClass;
    readonly rotorCountWithProps: number;
    readonly usedApproxFallback: boolean;
  };
  readonly flightTime: {
    readonly minMinutes: number;
    readonly maxMinutes: number;
    readonly usableEnergyWh: number;
    readonly nominalVoltageV: number;
    readonly capacityMah: number;
    readonly assumptions: readonly string[];
  } | null;
  readonly parity: {
    readonly status: "ok" | "mismatch" | "incomplete";
    readonly cwCount: number;
    readonly ccwCount: number;
    readonly slots: readonly DroneRotorSlotReport[];
  };
  readonly clearance: {
    readonly minPropTipGapM: number;
    readonly wireInPropSweepIds: readonly string[];
    readonly frameCollisionPartIds: readonly string[];
  };
  readonly electrical: {
    readonly batteryPartId: string | null;
    readonly batteryVoltageV: number;
    readonly batteryCellsS: number | null;
    readonly batteryContDischargeA: number | null;
    readonly batteryPeakDischargeA: number | null;
    readonly batteryContIsEstimated: boolean;
    readonly motorTotalContA: number;
    readonly motorTotalBurstA: number;
    readonly xt60LimitA: number;
    readonly pdbPartId: string | null;
    readonly pdbContA: number | null;
    readonly pdbPeakA: number | null;
    readonly maxWireAwgLimitedA: number | null;
    readonly becSourcePartIds: readonly string[];
    readonly becContentionDetected: boolean;
    readonly becCutCount: number;
    readonly unwiredMotorPartIds: readonly string[];
    readonly reversedPhaseMotorPartIds: readonly string[];
  };
  readonly vibrationEmi: {
    readonly fcSoftMounted: boolean | null;
    readonly gpsClearanceMm: number | null;
    readonly rxAntennaNotes: readonly string[];
  };
  readonly assumptions: readonly string[];
  readonly diagnostics: readonly DroneDiagnosticCandidate[];
}

function getPartMassKg(part: RobotPart): number {
  const raw =
    typeof part.massKg === "number" && Number.isFinite(part.massKg)
      ? part.massKg
      : typeof part.mass === "number" && Number.isFinite(part.mass)
        ? part.mass
        : 0;
  return Math.max(0, raw);
}

function lookupAwgContinuousLimitA(awg: number): number {
  for (const row of AWG_CONTINUOUS_LIMIT_A) {
    if (awg <= row.maxAwg) return row.amps;
  }
  return 0.5;
}

function interpolateThrustCurveAtRpm(
  curve: NonNullable<PropellerSpec["thrustCurve"]>,
  targetRpm: number
): { thrustN: number; currentA: number; usedExtrapolation: boolean } {
  const sorted = [...curve].sort((a, b) => a.rpm - b.rpm);
  if (sorted.length === 0) {
    return { thrustN: 0, currentA: 0, usedExtrapolation: true };
  }
  if (sorted.length === 1) {
    const p = sorted[0];
    const ratio = p.rpm > 0 ? Math.max(0, targetRpm / p.rpm) : 0;
    return {
      thrustN: p.thrustN * ratio * ratio,
      currentA: (p.currentA ?? 0) * Math.pow(ratio, 3),
      usedExtrapolation: true,
    };
  }
  if (targetRpm <= sorted[0].rpm) {
    const ratio = sorted[0].rpm > 0 ? Math.max(0, targetRpm / sorted[0].rpm) : 0;
    return {
      thrustN: sorted[0].thrustN * ratio * ratio,
      currentA: (sorted[0].currentA ?? 0) * Math.pow(ratio, 2.2),
      usedExtrapolation: targetRpm < sorted[0].rpm * 0.9,
    };
  }
  const last = sorted[sorted.length - 1];
  if (targetRpm >= last.rpm) {
    const ratio = last.rpm > 0 ? targetRpm / last.rpm : 1;
    const clampedRatio = Math.min(1.35, ratio);
    return {
      thrustN: last.thrustN * clampedRatio * clampedRatio,
      currentA: (last.currentA ?? 0) * Math.pow(clampedRatio, 2.3),
      usedExtrapolation: targetRpm > last.rpm * 1.05,
    };
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (targetRpm >= a.rpm && targetRpm <= b.rpm) {
      const span = Math.max(1e-6, b.rpm - a.rpm);
      const t = (targetRpm - a.rpm) / span;
      return {
        thrustN: a.thrustN + (b.thrustN - a.thrustN) * t,
        currentA: (a.currentA ?? 0) + ((b.currentA ?? 0) - (a.currentA ?? 0)) * t,
        usedExtrapolation: false,
      };
    }
  }
  return { thrustN: last.thrustN, currentA: last.currentA ?? 0, usedExtrapolation: true };
}

function estimateHoverCurrentFromCurve(
  curve: NonNullable<PropellerSpec["thrustCurve"]>,
  hoverThrustN: number
): number {
  const sorted = [...curve].sort((a, b) => a.thrustN - b.thrustN);
  if (sorted.length === 0) return 0;
  if (hoverThrustN <= sorted[0].thrustN) {
    const ratio =
      sorted[0].thrustN > 0 ? Math.max(0, hoverThrustN / sorted[0].thrustN) : 0;
    return (sorted[0].currentA ?? 0) * Math.pow(ratio, 1.35);
  }
  const last = sorted[sorted.length - 1];
  if (hoverThrustN >= last.thrustN) {
    const ratio = last.thrustN > 0 ? hoverThrustN / last.thrustN : 1;
    return (last.currentA ?? 0) * Math.pow(ratio, 1.45);
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (hoverThrustN >= a.thrustN && hoverThrustN <= b.thrustN) {
      const t = (hoverThrustN - a.thrustN) / Math.max(1e-6, b.thrustN - a.thrustN);
      return (a.currentA ?? 0) + ((b.currentA ?? 0) - (a.currentA ?? 0)) * t;
    }
  }
  return last.currentA ?? 0;
}

function classifyFlightClass(twr: number): DroneFlightClass {
  if (twr < 1.8) return "underpowered";
  if (twr < 2.5) return "trainer";
  if (twr <= 3.5) return "sport";
  return "agile";
}

function isPropellerPart(part: RobotPart): boolean {
  const mod = hardwareRegistry.resolveForPart(part);
  return Boolean(mod?.specs.propellerProfile);
}

function isBrushlessOrDroneMotorPart(part: RobotPart): boolean {
  if (part.type !== "Motor") return false;
  const mod = hardwareRegistry.resolveForPart(part);
  if (!mod) return false;
  return (
    mod.subcategory === "brushless" ||
    mod.specs.motorProfile?.kvRpmPerV !== undefined ||
    (mod.specs.engineeringSpec?.category === "motor" &&
      Boolean(mod.specs.engineeringSpec.technology?.includes("brushless")))
  );
}

function inferCellsFromVoltage(nominalV: number): number {
  if (nominalV <= 4.5) return 1;
  return Math.max(1, Math.round(nominalV / 3.7));
}

function buildWireSweepDeckBounds(
  foundation: FoundationConfig,
  parts: readonly RobotPart[],
  propSweepFloorY: number
): WireDeckBounds {
  const cfg = resolveMultirotorFrameConfig(foundation);
  const slots = computeQuadXMotorLayout(cfg);
  const armPart = parts.find((p) => p.id.startsWith("foundation-member-arm-"));
  const topPlate = parts.find((p) => p.id === "foundation-member-quad-top-plate");
  const bottomPlate = parts.find((p) => p.id === "foundation-member-quad-bottom-plate");
  const armTopWorldY = armPart
    ? armPart.position[1] + armPart.size[1] * 0.5
    : cfg.includeLandingSkids
      ? cfg.landingSkidHeightM + 0.003 + cfg.armThicknessM
      : 0.003 + cfg.armThicknessM;
  const plate = topPlate ?? bottomPlate;
  return {
    deckWorldY: plate ? plate.position[1] + plate.size[1] * 0.5 : foundation.height,
    halfSpanU: plate ? plate.size[0] * 0.5 : 0.06,
    halfSpanV: plate ? plate.size[2] * 0.5 : 0.06,
    centerX: plate ? plate.position[0] : 0,
    centerZ: plate ? plate.position[2] : 0,
    includeTopPlate: Boolean(topPlate),
    multirotorArmRouting: {
      armTopWorldY,
      propSweepFloorY,
      armTips: slots.map((s) => ({ tipX: s.tipX, tipZ: s.tipZ })),
    },
  };
}

function samplePolyline(
  controlPts: ReadonlyArray<readonly [number, number, number]>,
  stepsPerSegment = 6
): Array<readonly [number, number, number]> {
  const sampled: Array<readonly [number, number, number]> = [];
  for (let i = 0; i < controlPts.length - 1; i++) {
    const a = controlPts[i];
    const b = controlPts[i + 1];
    for (let s = 0; s <= stepsPerSegment; s++) {
      if (i > 0 && s === 0) continue;
      const t = s / stepsPerSegment;
      sampled.push([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ]);
    }
  }
  return sampled;
}

/**
 * Pure deterministic physics & coupled engineering validation for multirotor (Quad-X) builds.
 * Returns `null` when `foundation` is not a multirotor archetype so rover builds stay untouched.
 */
export function evaluateMultirotorPhysics(params: {
  readonly foundation: FoundationConfig | null | undefined;
  readonly parts: readonly RobotPart[];
  readonly connections?: readonly RobotConnection[];
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly includeHarnessAllowance?: boolean;
}): MultirotorPhysicsProfile | null {
  const {
    foundation,
    parts,
    connections = [],
    electricalConnections = [],
    includeHarnessAllowance = true,
  } = params;

  if (!foundation || !isMultirotorFoundation(foundation)) {
    return null;
  }

  const cfg = resolveMultirotorFrameConfig(foundation);
  const quadSlots = computeQuadXMotorLayout(cfg);
  const partMap = new Map(parts.map((p) => [p.id, p]));
  const assumptions: string[] = [];
  const diagnostics: DroneDiagnosticCandidate[] = [];

  // 1. Mass & All-Up Weight (AUW) + 3D Center of Mass (CoM)
  let partMassKg = 0;
  let weightedX = 0;
  let weightedY = 0;
  let weightedZ = 0;
  for (const part of parts) {
    const m = getPartMassKg(part);
    partMassKg += m;
    weightedX += m * part.position[0];
    weightedY += m * part.position[1];
    weightedZ += m * part.position[2];
  }

  const estimatedHarnessAllowanceKg = includeHarnessAllowance
    ? DEFAULT_HARNESS_ALLOWANCE_KG
    : 0;
  const totalAuwKg = partMassKg + estimatedHarnessAllowanceKg;
  if (includeHarnessAllowance) {
    assumptions.push(
      `Includes estimated ${(DEFAULT_HARNESS_ALLOWANCE_KG * 1000).toFixed(0)} g wire/strap/fastener allowance.`
    );
  }
  const safePartMass = partMassKg > 1e-6 ? partMassKg : 1;
  const centerOfMassM: readonly [number, number, number] = [
    weightedX / safePartMass,
    weightedY / safePartMass,
    weightedZ / safePartMass,
  ];

  // 2. Match placed motors & coaxially mounted propellers to Betaflight Quad-X M1–M4 slots
  const motorParts = parts.filter(
    (p) => isBrushlessOrDroneMotorPart(p) || (p.type === "Motor" && !isPropellerPart(p))
  );
  const propParts = parts.filter(isPropellerPart);

  // Map motorId -> coaxially mounted propeller (via connection, parentAttachmentId, or close XY proximity)
  const propByMotorId = new Map<string, RobotPart>();
  for (const prop of propParts) {
    const mechConn = connections.find(
      (c) =>
        (c.childId === prop.id || c.targetId === prop.id) &&
        (c.parentMountPointId === "prop-shaft" || partMap.get(c.parentId ?? c.sourceId)?.type === "Motor")
    );
    const parentId = mechConn?.parentId ?? mechConn?.sourceId ?? prop.parentAttachmentId;
    if (parentId && motorParts.some((m) => m.id === parentId)) {
      propByMotorId.set(parentId, prop);
      continue;
    }
    let nearestMotor: RobotPart | null = null;
    let nearestDist = 0.04;
    for (const m of motorParts) {
      const d = Math.hypot(prop.position[0] - m.position[0], prop.position[2] - m.position[2]);
      if (d < nearestDist) {
        nearestDist = d;
        nearestMotor = m;
      }
    }
    if (nearestMotor && !propByMotorId.has(nearestMotor.id)) {
      propByMotorId.set(nearestMotor.id, prop);
    }
  }

  // Assign motors to nearest Quad-X M1–M4 slot (each slot gets at most one motor)
  const motorBySlot = new Map<"m1" | "m2" | "m3" | "m4", RobotPart>();
  const usedMotorIds = new Set<string>();
  for (const slot of quadSlots) {
    let bestMotor: RobotPart | null = null;
    let bestDist = cfg.wheelbaseM * 0.45;
    for (const m of motorParts) {
      if (usedMotorIds.has(m.id)) continue;
      const d = Math.hypot(m.position[0] - slot.tipX, m.position[2] - slot.tipZ);
      if (d < bestDist) {
        bestDist = d;
        bestMotor = m;
      }
    }
    if (bestMotor) {
      motorBySlot.set(slot.id, bestMotor);
      usedMotorIds.add(bestMotor.id);
    }
  }

  // 3. Center of Thrust (CoT) vs. CoM
  const cotPoints =
    motorParts.length >= 4
      ? motorParts.slice(0, 4).map((m) => m.position)
      : quadSlots.map((s) => [s.tipX, 0.08, s.tipZ] as const);
  const centerOfThrustM: readonly [number, number, number] = [
    cotPoints.reduce((acc, p) => acc + p[0], 0) / cotPoints.length,
    cotPoints.reduce((acc, p) => acc + p[1], 0) / cotPoints.length,
    cotPoints.reduce((acc, p) => acc + p[2], 0) / cotPoints.length,
  ];
  const dxM = centerOfMassM[0] - centerOfThrustM[0];
  const dzM = centerOfMassM[2] - centerOfThrustM[2];
  const horizontalM = Math.hypot(dxM, dzM);
  const pctOfWheelbase = cfg.wheelbaseM > 1e-4 ? (horizontalM / cfg.wheelbaseM) * 100 : 0;
  // Rough differential throttle trim estimate across opposing arms
  const hoverThrottleBiasPct = Math.min(45, pctOfWheelbase * 1.6);

  if (pctOfWheelbase > 5) {
    const isError = pctOfWheelbase > 12;
    diagnostics.push({
      id: "drone-com-cot-offset",
      code: "drone-com-cot-offset",
      severity: isError ? "error" : "warning",
      subsystem: "foundation",
      partId: "foundation-chassis",
      title: isError
        ? "Severe Center-of-Mass to Center-of-Thrust offset"
        : "Center-of-Mass offset from Center-of-Thrust",
      message: `CoM is offset ${(horizontalM * 1000).toFixed(1)} mm (${pctOfWheelbase.toFixed(1)}% of wheelbase) from CoT (~${hoverThrottleBiasPct.toFixed(1)}% hover trim bias).`,
      reason:
        "Off-center mass forces opposing motors to run significantly hotter and saturates pitch/roll authority during punch-outs.",
      conditionEvaluated: "Compared 3D mass centroid (CoM) against motor geometric centroid (CoT).",
      correctiveAction: "Center the battery pack and heavy payloads near the Quad-X stack center.",
    });
  }

  // 4. Battery & Pack Electrical Baseline
  const batteryPart = parts.find((p) => p.type === "Battery") ?? null;
  const batteryMod = batteryPart ? hardwareRegistry.resolveForPart(batteryPart) : undefined;
  const batteryEng =
    batteryMod?.specs.engineeringSpec?.category === "battery"
      ? batteryMod.specs.engineeringSpec
      : undefined;
  const batteryElecSpec = batteryPart ? resolvePartElectricalSpec(batteryPart)?.batterySpec : undefined;
  const batteryVoltageV =
    batteryEng?.electrical?.nominalVoltageV ??
    batteryMod?.specs.batteryProfile?.voltage ??
    batteryElecSpec?.nominalVoltageV ??
    11.1;
  const batteryMaxV =
    batteryEng?.electrical?.fullyChargedVoltageV ??
    batteryElecSpec?.maxVoltageV ??
    batteryVoltageV * 1.135;
  const batteryCellsS =
    batteryEng?.cellCountS ??
    batteryElecSpec?.cellCountS ??
    (batteryPart ? inferCellsFromVoltage(batteryVoltageV) : null);
  const batteryCapacityMah =
    batteryEng?.electrical?.capacityMah ??
    batteryMod?.specs.batteryProfile?.capacityMah ??
    batteryElecSpec?.capacityMah ??
    0;

  let batteryContDischargeA: number | null = null;
  let batteryPeakDischargeA: number | null = null;
  let batteryContIsEstimated = false;
  if (batteryPart && batteryCapacityMah > 0) {
    const capAh = batteryCapacityMah / 1000;
    if (batteryEng?.electrical?.continuousDischargeC !== undefined) {
      batteryContDischargeA = capAh * batteryEng.electrical.continuousDischargeC;
    } else if (batteryElecSpec?.maxContinuousDischargeA !== undefined) {
      batteryContDischargeA = batteryElecSpec.maxContinuousDischargeA;
    } else if (batteryMod?.specs.batteryProfile?.cRating !== undefined) {
      batteryContDischargeA = capAh * batteryMod.specs.batteryProfile.cRating * 0.5;
      batteryContIsEstimated = true;
    }
    if (batteryElecSpec?.peakDischargeA !== undefined) {
      batteryPeakDischargeA = batteryElecSpec.peakDischargeA;
    } else if (batteryEng?.electrical?.burstDischargeC !== undefined) {
      batteryPeakDischargeA = capAh * batteryEng.electrical.burstDischargeC;
    } else if (batteryMod?.specs.batteryProfile?.cRating !== undefined) {
      batteryPeakDischargeA = capAh * batteryMod.specs.batteryProfile.cRating;
    }
  }
  if (!batteryPart) {
    assumptions.push("No battery installed; propulsion thrust evaluated using nominal 3S (11.1 V) baseline.");
  }

  // 5. Evaluate Propulsion (Thrust, TWR, Hover Current) & Motor/Prop Parity
  let totalMaxThrustN = 0;
  let totalHoverCurrentA = 0;
  let motorTotalContA = 0;
  let motorTotalBurstA = 0;
  let usedApproxFallback = false;
  let rotorCountWithProps = 0;
  let cwCount = 0;
  let ccwCount = 0;

  const weightN = totalAuwKg * GRAVITY_MPS2;
  const hoverThrustPerMotorN = weightN / 4;
  const slotReports: DroneRotorSlotReport[] = [];
  const diameterSet = new Set<number>();
  const pitchSet = new Set<number>();
  const parityIssues: string[] = [];

  for (const slot of quadSlots) {
    const motor = motorBySlot.get(slot.id) ?? null;
    const prop = motor ? propByMotorId.get(motor.id) ?? null : null;
    const motorMod = motor ? hardwareRegistry.resolveForPart(motor) : undefined;
    const propMod = prop ? hardwareRegistry.resolveForPart(prop) : undefined;
    const partMotorEng =
      motor?.engineeringSpec?.category === "motor"
        ? motor.engineeringSpec
        : undefined;
    const motorEng =
      motorMod?.specs.engineeringSpec?.category === "motor"
        ? motorMod.specs.engineeringSpec
        : undefined;
    const propProfile = propMod?.specs.propellerProfile;
    const propSpec = propProfile?.propSpec;

    const motorContA =
      partMotorEng?.electrical?.ratedCurrentA ?? motorEng?.electrical?.ratedCurrentA ?? 12;
    const motorBurstA =
      partMotorEng?.electrical?.stallCurrentA ??
      motorEng?.electrical?.stallCurrentA ??
      motorContA * 1.5;
    if (motor) {
      motorTotalContA += motorContA;
      motorTotalBurstA += motorBurstA;
    }

    let slotMaxThrustN = 0;
    let slotMaxCurrentA = motorContA;
    let slotUsedApprox = false;

    if (motor && prop && propSpec) {
      rotorCountWithProps += 1;
      diameterSet.add(propSpec.diameterIn);
      pitchSet.add(propSpec.pitchIn);

      // Factor swapped brushless phase leads (motorPhaseOrder === "acb") into effective rotation.
      const motorPhasesSwapped = electricalConnections.some(
        (c) =>
          (c.sourcePartId === motor.id || c.targetPartId === motor.id) &&
          c.motorPhaseOrder === "acb"
      );
      const effectiveSpin: "cw" | "ccw" = motorPhasesSwapped
        ? propProfile.spinDirection === "cw"
          ? "ccw"
          : "cw"
        : propProfile.spinDirection;

      if (effectiveSpin === "cw") cwCount += 1;
      else ccwCount += 1;

      if (effectiveSpin !== slot.spinDirection) {
        parityIssues.push(
          motorPhasesSwapped
            ? `${slot.id.toUpperCase()} (${slot.corner}) expects ${slot.spinDirection.toUpperCase()}, effective ${effectiveSpin.toUpperCase()} (swapped U/V/W phases)`
            : `${slot.id.toUpperCase()} (${slot.corner}) expects ${slot.spinDirection.toUpperCase()} prop, found ${propProfile.spinDirection.toUpperCase()}`
        );
      }

      const partNoLoadRpm = partMotorEng?.mechanical?.noLoadSpeedRpm;
      const partNomV = partMotorEng?.electrical?.nominalVoltageV;
      const kv =
        partNoLoadRpm !== undefined && partNomV !== undefined && partNomV > 0
          ? partNoLoadRpm / partNomV
          : motorMod?.specs.motorProfile?.kvRpmPerV ?? 1000;
      const estimatedLoadedRpm = Math.min(propSpec.maxRpm, batteryVoltageV * kv * 0.8);
      if (propSpec.thrustCurve && propSpec.thrustCurve.length > 0) {
        const peakPt = interpolateThrustCurveAtRpm(propSpec.thrustCurve, estimatedLoadedRpm);
        slotMaxThrustN = peakPt.thrustN;
        slotMaxCurrentA = peakPt.currentA > 0 ? peakPt.currentA : motorContA;
        slotUsedApprox = peakPt.usedExtrapolation;
        const hoverI = estimateHoverCurrentFromCurve(propSpec.thrustCurve, hoverThrustPerMotorN);
        totalHoverCurrentA += hoverI;
      } else {
        slotUsedApprox = true;
        // Fallback momentum-disk estimate when a prop lacks a thrust curve
        const diaM = propSpec.diameterIn * 0.0254;
        slotMaxThrustN = Math.max(0.5, diaM * diaM * 125 * (batteryVoltageV / 11.1));
        totalHoverCurrentA += Math.max(1.0, (hoverThrustPerMotorN / Math.max(0.5, slotMaxThrustN)) * motorContA * 0.7);
      }
      if (slotUsedApprox) usedApproxFallback = true;

      // Voltage / KV / Prop mismatch checks
      const motorMaxV = motorEng?.electrical?.maxVoltageV;
      if (batteryPart && motorMaxV !== undefined && batteryMaxV > motorMaxV + 0.4) {
        diagnostics.push({
          id: `drone-voltage-motor-${motor.id}`,
          code: "drone-voltage-kv-mismatch",
          severity: "error",
          subsystem: "compatibility",
          partId: motor.id,
          relatedPartId: batteryPart.id,
          title: "Battery voltage exceeds motor rating",
          message: `${batteryPart.name} (${batteryMaxV.toFixed(1)} V max / ${batteryCellsS ?? "?"}S) exceeds ${motor.name} max rating (${motorMaxV.toFixed(1)} V).`,
          reason: "Over-volting a brushless motor spikes RPM, iron loss, and winding current past safe thermal limits.",
          conditionEvaluated: "Compared pack fully charged voltage against motor engineeringSpec.electrical.maxVoltageV.",
          correctiveAction: "Switch to a compatible cell count (e.g., 2S–3S for 2212 1000KV) or higher-voltage motor class.",
        });
      }
      if (kv >= 1800 && propSpec.diameterIn >= 7) {
        diagnostics.push({
          id: `drone-kv-prop-${motor.id}`,
          code: "drone-voltage-kv-mismatch",
          severity: "warning",
          subsystem: "compatibility",
          partId: motor.id,
          relatedPartId: prop.id,
          title: "High-KV motor paired with oversized propeller",
          message: `${kv} KV motor on a ${propSpec.diameterIn}" propeller risks severe ESC/motor over-current.`,
          reason: "Tip speed and aerodynamic drag scale steeply with KV × voltage × diameter^4.",
          conditionEvaluated: "Checked motor KV >= 1800 combined with prop diameter >= 7 in.",
          correctiveAction: "Use smaller 5\" props for high-KV motors or lower KV (~900–1100 KV) for 9–10\" props.",
        });
      }
    } else if (motor) {
      usedApproxFallback = true;
      slotUsedApprox = true;
    }

    totalMaxThrustN += slotMaxThrustN;
    slotReports.push({
      slotId: slot.id,
      corner: slot.corner,
      expectedSpin: slot.spinDirection,
      motorPartId: motor?.id ?? null,
      propPartId: prop?.id ?? null,
      propSpin: propProfile?.spinDirection ?? null,
      propDiameterIn: propSpec?.diameterIn ?? null,
      propPitchIn: propSpec?.pitchIn ?? null,
      maxThrustN: Number(slotMaxThrustN.toFixed(3)),
      maxCurrentA: Number(slotMaxCurrentA.toFixed(2)),
      usedApproxThrust: slotUsedApprox,
    });
  }

  // Parity & prop size diagnostics
  const parityStatus: MultirotorPhysicsProfile["parity"]["status"] =
    parityIssues.length > 0 || (rotorCountWithProps >= 2 && cwCount !== ccwCount && rotorCountWithProps === 4)
      ? "mismatch"
      : rotorCountWithProps === 4
        ? "ok"
        : "incomplete";

  if (parityIssues.length > 0 || (rotorCountWithProps === 4 && cwCount !== 2)) {
    diagnostics.push({
      id: "drone-prop-parity-mismatch",
      code: "drone-prop-parity-mismatch",
      severity: "error",
      subsystem: "motors",
      partId: "foundation-chassis",
      title: "Propeller spin parity mismatch (Betaflight Quad-X)",
      message:
        parityIssues.length > 0
          ? parityIssues.join("; ")
          : `Expected 2 CW and 2 CCW props diagonally; found ${cwCount} CW / ${ccwCount} CCW.`,
      reason: "Mismatched CW/CCW prop corners create uncontrollable yaw torque or downward thrust on takeoff.",
      conditionEvaluated: "Verified pilot-perspective Quad-X (+X front, +Z right): M1 RR CCW, M2 FR CW, M3 RL CW, M4 FL CCW.",
      correctiveAction: "Swap mismatched CW/CCW propellers to match their diagonal Quad-X corner spin.",
    });
  }

  if (diameterSet.size > 1 || pitchSet.size > 1) {
    diagnostics.push({
      id: "drone-prop-size-mismatch",
      code: "drone-prop-size-mismatch",
      severity: diameterSet.size > 1 ? "error" : "warning",
      subsystem: "motors",
      partId: "foundation-chassis",
      title: "Mismatched propeller sizes across corners",
      message: `Detected mixed diameters ([${[...diameterSet].join(", ")}"]) or pitches ([${[...pitchSet].join(", ")}"]) across mounted props.`,
      reason: "Different blade discs produce unequal thrust and transient response across corners.",
      conditionEvaluated: "Compared diameterIn and pitchIn across all mounted propellers.",
      correctiveAction: "Mount 4 matched propellers of the same diameter and pitch.",
    });
  }

  // 6. TWR, Hover Throttle & Flight-Time Range
  const thrustToWeightRatio = weightN > 1e-6 ? totalMaxThrustN / weightN : 0;
  // Ideal quadratic momentum/RPM model: thrust ~ RPM^2 => hover throttle ~= sqrt(weight / maxThrust).
  // Example: at TWR = 3.70:1, sqrt(1 / 3.70) = 52.0% hover throttle.
  const estimatedHoverThrottlePct =
    totalMaxThrustN > 1e-6
      ? Math.min(100, Math.max(0, Math.sqrt(Math.min(1.5, weightN / totalMaxThrustN)) * 100))
      : 100;
  const flightClass = classifyFlightClass(thrustToWeightRatio);

  if (rotorCountWithProps === 4) {
    if (thrustToWeightRatio < 1.3) {
      diagnostics.push({
        id: "drone-low-twr",
        code: "drone-low-twr",
        severity: "error",
        subsystem: "motors",
        partId: "foundation-chassis",
        title: "Insufficient thrust-to-weight ratio",
        message: `Estimated TWR is ${thrustToWeightRatio.toFixed(2)}:1 (${totalMaxThrustN.toFixed(1)} N thrust vs. ${weightN.toFixed(1)} N weight).`,
        reason: "Multirotors below 1.3:1 cannot safely climb or recover from gusts.",
        conditionEvaluated: "Evaluated total static thrust at pack nominal voltage divided by AUW * 9.81.",
        correctiveAction: "Reduce AUW, fit larger/higher-pitch props (if clearance allows), or upgrade motors/pack.",
      });
    } else if (thrustToWeightRatio < 1.8) {
      diagnostics.push({
        id: "drone-low-twr",
        code: "drone-low-twr",
        severity: "warning",
        subsystem: "motors",
        partId: "foundation-chassis",
        title: "Marginal thrust-to-weight ratio",
        message: `Estimated TWR is ${thrustToWeightRatio.toFixed(2)}:1 (recommended >= 1.8:1 for trainer, >= 2.5:1 for sport).`,
        reason: "Hover throttle exceeds ~70%, leaving limited control headroom.",
        conditionEvaluated: "Evaluated total static thrust / AUW weight against 1.8:1 minimum margin.",
        correctiveAction: "Trim payload mass or upgrade propulsion for healthier authority.",
      });
    }
  }

  let electronicsIdleCurrentA = 0;
  for (const part of parts) {
    if (part.type === "Controller" || part.type === "Sensor" || part.type === "Communication Module") {
      const spec = resolvePartElectricalSpec(part);
      const iface = spec?.interfaces.find((i) => i.role === "power-input");
      electronicsIdleCurrentA += iface?.currentSpec?.nominalA ?? 0.08;
    }
  }
  if (electronicsIdleCurrentA < 0.1) electronicsIdleCurrentA = DEFAULT_ELECTRONICS_IDLE_A;
  const estimatedHoverCurrentA = totalHoverCurrentA + electronicsIdleCurrentA;

  let flightTime: MultirotorPhysicsProfile["flightTime"] = null;
  if (batteryPart && batteryCapacityMah > 0 && rotorCountWithProps === 4 && estimatedHoverCurrentA > 0.2) {
    const usableEnergyWh = (batteryCapacityMah / 1000) * DEFAULT_USABLE_SOC_FRACTION * batteryVoltageV;
    const nominalHoverPowerW = estimatedHoverCurrentA * batteryVoltageV;
    const nominalMinutes = (usableEnergyWh / nominalHoverPowerW) * 60;
    const ftAssumptions = [
      `Uses ${Math.round(DEFAULT_USABLE_SOC_FRACTION * 100)}% usable pack capacity (${batteryCapacityMah} mAh @ ${batteryVoltageV.toFixed(1)} V nominal).`,
      "Range (0.85x–1.05x) reflects mild wind/maneuvering and battery age vs. calm static hover.",
      "Includes estimated electronics idle draw; real flight time decreases sharply with aggressive throttle.",
    ];
    flightTime = {
      minMinutes: Number((nominalMinutes * 0.85).toFixed(1)),
      maxMinutes: Number((nominalMinutes * 1.05).toFixed(1)),
      usableEnergyWh: Number(usableEnergyWh.toFixed(2)),
      nominalVoltageV: batteryVoltageV,
      capacityMah: batteryCapacityMah,
      assumptions: ftAssumptions,
    };
    if (usedApproxFallback) {
      assumptions.push("One or more rotors relied on curve extrapolation or approximate thrust fallback.");
    }
  }

  // 7. Prop Clearance & Wire-in-Prop-Sweep Intrusion
  let minPropTipGapM = Infinity;
  const frameCollisionPartIds: string[] = [];
  const mountedPropSweeps: Array<{
    readonly propId: string;
    readonly motorId: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly radiusM: number;
  }> = [];

  for (const slot of slotReports) {
    if (!slot.propPartId || !slot.motorPartId || slot.propDiameterIn === null) continue;
    const propPart = partMap.get(slot.propPartId);
    const motorPart = partMap.get(slot.motorPartId);
    if (!propPart || !motorPart) continue;
    const radiusM = (slot.propDiameterIn * 0.0254) * 0.5;
    mountedPropSweeps.push({
      propId: propPart.id,
      motorId: motorPart.id,
      x: motorPart.position[0],
      y: propPart.position[1],
      z: motorPart.position[2],
      radiusM,
    });
  }

  for (let i = 0; i < mountedPropSweeps.length; i++) {
    for (let j = i + 1; j < mountedPropSweeps.length; j++) {
      const a = mountedPropSweeps[i];
      const b = mountedPropSweeps[j];
      const gap = Math.hypot(a.x - b.x, a.z - b.z) - (a.radiusM + b.radiusM);
      if (gap < minPropTipGapM) minPropTipGapM = gap;
      if (gap < 0.005) {
        diagnostics.push({
          id: `drone-prop-collision-${a.propId}-${b.propId}`,
          code: "drone-prop-collision",
          severity: "error",
          subsystem: "structural",
          partId: a.propId,
          relatedPartId: b.propId,
          affectedPartIds: [a.propId, b.propId],
          title: "Propeller blade collision risk",
          message: `Mounted props overlap or clear by only ${(gap * 1000).toFixed(1)} mm (needs >= 5 mm).`,
          reason: "Blade flex during flight causes strikes when tip-to-tip clearance is below 5 mm.",
          conditionEvaluated: "Computed horizontal distance between mounted prop hubs minus sum of blade radii.",
          correctiveAction: "Increase wheelbaseM or switch to smaller diameter propellers.",
        });
      }
    }
  }
  if (!Number.isFinite(minPropTipGapM)) {
    const adjacentSpacingM =
      quadSlots.length === 4
        ? Math.hypot(quadSlots[1].tipX - quadSlots[0].tipX, quadSlots[1].tipZ - quadSlots[0].tipZ)
        : cfg.wheelbaseM / Math.SQRT2;
    minPropTipGapM = adjacentSpacingM - cfg.propClearanceRadiusM * 2;
  }

  // Check prop intrusion into tall center parts (e.g., battery, top plate, GPS mast)
  for (const part of parts) {
    if (
      part.id.startsWith("foundation-member-arm-") ||
      part.id.startsWith("foundation-member-motor-pad-") ||
      part.id.startsWith("foundation-member-skid-") ||
      part.id === "foundation-chassis" ||
      part.type === "Motor" ||
      isPropellerPart(part)
    ) {
      continue;
    }
    const halfX = part.size[0] * 0.5;
    const halfY = part.size[1] * 0.5;
    const halfZ = part.size[2] * 0.5;
    for (const sweep of mountedPropSweeps) {
      const partMinY = part.position[1] - halfY;
      const partMaxY = part.position[1] + halfY;
      if (partMaxY < sweep.y - 0.01 || partMinY > sweep.y + 0.02) continue;
      // Closest point on part XZ rectangle to prop hub
      const cx = Math.max(part.position[0] - halfX, Math.min(sweep.x, part.position[0] + halfX));
      const cz = Math.max(part.position[2] - halfZ, Math.min(sweep.z, part.position[2] + halfZ));
      const dist = Math.hypot(sweep.x - cx, sweep.z - cz);
      if (dist < sweep.radiusM) {
        frameCollisionPartIds.push(part.id);
        diagnostics.push({
          id: `drone-prop-frame-hit-${part.id}-${sweep.propId}`,
          code: "drone-prop-collision",
          severity: "error",
          subsystem: "structural",
          partId: part.id,
          relatedPartId: sweep.propId,
          title: "Component intrudes into propeller sweep",
          message: `${part.name} overlaps the swept disk of ${sweep.propId} (${((sweep.radiusM - dist) * 1000).toFixed(1)} mm intrusion).`,
          reason: "Any solid frame plate, battery, or mast entering the rotor plane will be struck by spinning blades.",
          conditionEvaluated: "Checked part XZ bounding box and Y band against mounted propeller sweep cylinder.",
          correctiveAction: "Move the component inward/lower or increase wheelbaseM / prop clearance.",
        });
        break;
      }
    }
  }

  // Sample routed wire harness control points from wireRouting.ts for prop-sweep intrusion
  const wireInPropSweepIds: string[] = [];
  const propSweepFloorY =
    mountedPropSweeps.length > 0
      ? Math.min(...mountedPropSweeps.map((s) => s.y)) - 0.008
      : foundation.height + 0.04;
  const deckBounds = buildWireSweepDeckBounds(foundation, parts, propSweepFloorY);

  const pairCounts = new Map<string, number>();
  const pairSeen = new Map<string, number>();
  for (const conn of electricalConnections) {
    const key = [conn.sourcePartId, conn.targetPartId].sort().join("::");
    pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
  }
  for (const conn of electricalConnections) {
    const src = partMap.get(conn.sourcePartId);
    const dst = partMap.get(conn.targetPartId);
    if (!src || !dst || mountedPropSweeps.length === 0) continue;
    const key = [conn.sourcePartId, conn.targetPartId].sort().join("::");
    const bundleIndex = pairSeen.get(key) ?? 0;
    pairSeen.set(key, bundleIndex + 1);
    const startAnchor = resolveWorldConnectorAnchor(src, conn.sourceInterfaceId, conn.sourcePinId, dst);
    const endAnchor = resolveWorldConnectorAnchor(dst, conn.targetInterfaceId, conn.targetPinId, src);
    const pts = buildWireControlPoints({
      start: startAnchor.position,
      startNormal: startAnchor.exitNormal,
      end: endAnchor.position,
      endNormal: endAnchor.exitNormal,
      radiusM: resolveWireRadiusM(conn),
      bundleIndex,
      bundleCount: pairCounts.get(key) ?? 1,
      deckBounds,
    });
    const sampled = samplePolyline(pts, 6);
    const hitSweep = mountedPropSweeps.find((sweep) =>
      sampled.some(([wx, wy, wz]) => {
        const horiz = Math.hypot(wx - sweep.x, wz - sweep.z);
        if (horiz >= sweep.radiusM) return false;
        // Ignore the motor's own hub exit beneath the bell
        if (horiz < 0.018 && wy < sweep.y - 0.008) return false;
        return wy >= sweep.y - 0.015 && wy <= sweep.y + 0.025;
      })
    );
    if (hitSweep) {
      wireInPropSweepIds.push(conn.id);
      diagnostics.push({
        id: `drone-wire-sweep-${conn.id}`,
        code: "drone-wire-in-prop-sweep",
        severity: "error",
        subsystem: "structural",
        partId: conn.sourcePartId,
        relatedPartId: hitSweep.propId,
        affectedPartIds: [conn.sourcePartId, conn.targetPartId, hitSweep.propId],
        title: "Wire loop enters propeller sweep",
        message: `Connection ${conn.id} passes through the swept blade cylinder of ${hitSweep.propId}.`,
        reason: "Loose or elevated wires inside the prop arc can be severed mid-flight, causing instant loss of power or control.",
        conditionEvaluated: "Sampled routed wire control points from wireRouting.ts against mounted prop cylinders.",
        correctiveAction: "Zip-tie leads tightly below the arm deck or reroute away from the rotor sweep plane.",
      });
    }
  }

  // 8. Electrical Current Headroom (Motors vs. Battery / XT60 / PDB / Wire AWG) & ESC/FC Voltage
  const pdbPart =
    parts.find((p) => {
      const m = hardwareRegistry.resolveForPart(p);
      return m?.id === "elec-pdb-xt60" || m?.specs.powerModuleProfile?.powerRole === "pdb";
    }) ?? null;
  const pdbMod = pdbPart ? hardwareRegistry.resolveForPart(pdbPart) : undefined;
  const pdbContA = pdbMod?.specs.powerModuleProfile?.continuousCurrentA ?? null;
  const pdbPeakA = pdbMod?.specs.powerModuleProfile?.peakCurrentA ?? null;

  let maxWireAwgLimitedA: number | null = null;
  for (const conn of electricalConnections) {
    if (conn.connectionType !== "power" && conn.connectionType !== "ground") continue;
    const awg = conn.wireMetadata?.wireGaugeAwg;
    if (typeof awg === "number" && Number.isFinite(awg)) {
      const lim = lookupAwgContinuousLimitA(awg);
      if (maxWireAwgLimitedA === null || lim < maxWireAwgLimitedA) {
        maxWireAwgLimitedA = lim;
      }
    }
  }

  if (motorTotalContA > 0) {
    // Battery burst/continuous limits
    if (batteryPeakDischargeA !== null && motorTotalBurstA > batteryPeakDischargeA) {
      diagnostics.push({
        id: "drone-battery-burst-exceeded",
        code: "drone-current-headroom-exceeded",
        severity: "error",
        subsystem: "compatibility",
        partId: batteryPart?.id,
        title: "Motor burst draw exceeds battery peak rating",
        message: `Combined motor burst (${motorTotalBurstA.toFixed(0)} A) exceeds ${batteryPart?.name ?? "battery"} peak (${batteryPeakDischargeA.toFixed(0)} A).`,
        reason: "Excessive burst current risks voltage sag brownout, pack puffing, or thermal runaway.",
        conditionEvaluated: "Compared aggregate motor burst current against battery peakDischargeA / burst C-rating.",
        correctiveAction: "Use a higher-C or higher-capacity battery pack.",
      });
    } else if (batteryContDischargeA !== null && motorTotalContA > batteryContDischargeA) {
      diagnostics.push({
        id: "drone-battery-cont-exceeded",
        code: "drone-current-headroom-exceeded",
        severity: "warning",
        subsystem: "compatibility",
        partId: batteryPart?.id,
        title: "Motor continuous draw exceeds battery continuous rating",
        message: `Combined motor rated draw (${motorTotalContA.toFixed(0)} A) exceeds ${batteryPart?.name ?? "battery"} continuous (${batteryContDischargeA.toFixed(0)} A${batteryContIsEstimated ? ", est." : ""}).`,
        reason: "Sustained over-discharge accelerates cell degradation and causes severe voltage sag.",
        conditionEvaluated: "Compared aggregate motor rated current against battery continuous discharge rating.",
        correctiveAction: "Select a battery with higher continuous C-rating or capacity.",
        isUnknownAssumption: batteryContIsEstimated,
      });
    }

    // PDB continuous / peak limit (e.g., 4x A2212 = 48 A / 72 A vs. elec-pdb-xt60 40 A / 60 A)
    if (pdbPart && pdbContA !== null) {
      if (motorTotalContA > pdbContA || (pdbPeakA !== null && motorTotalBurstA > pdbPeakA)) {
        diagnostics.push({
          id: `drone-pdb-overload-${pdbPart.id}`,
          code: "drone-current-headroom-exceeded",
          severity: "warning",
          subsystem: "compatibility",
          partId: pdbPart.id,
          title: "PDB current rating exceeded by 4× motor load",
          message: `Combined motors draw ${motorTotalContA.toFixed(0)} A cont / ${motorTotalBurstA.toFixed(0)} A burst, exceeding ${pdbPart.name} (${pdbContA} A cont${pdbPeakA !== null ? ` / ${pdbPeakA} A peak` : ""}).`,
          reason: "Overloading PDB copper traces heats solder joints and can lift traces or trip the battery lead.",
          conditionEvaluated: "Compared 4× motor rated/burst current against PDB continuous/peak ratings.",
          correctiveAction: "Replace the PDB with a higher-current drone PDB or a 4-in-1 ESC (e.g. esc-4in1-35a).",
        });
      }
    }

    // XT60 main-lead continuous guideline
    if (batteryPart && motorTotalContA > XT60_CONTINUOUS_LIMIT_A) {
      diagnostics.push({
        id: "drone-xt60-headroom",
        code: "drone-current-headroom-exceeded",
        severity: motorTotalBurstA > XT60_PEAK_LIMIT_A ? "error" : "warning",
        subsystem: "compatibility",
        partId: batteryPart.id,
        title: "XT60 connector current guideline exceeded",
        message: `Combined continuous draw (${motorTotalContA.toFixed(0)} A) exceeds ~${XT60_CONTINUOUS_LIMIT_A} A XT60 continuous guideline.`,
        reason: "High current through XT60 contacts heats the housing and degrades spring tension.",
        conditionEvaluated: "Compared aggregate motor continuous current against 60 A XT60 guideline.",
        correctiveAction: "Upgrade main battery connector to XT90 for sustained high-current rigs.",
      });
    }

    // Main-bus AWG wire gauge check (when explicitly tagged)
    if (maxWireAwgLimitedA !== null && motorTotalContA > maxWireAwgLimitedA) {
      diagnostics.push({
        id: "drone-awg-headroom",
        code: "drone-current-headroom-exceeded",
        severity: "warning",
        subsystem: "compatibility",
        title: "Power wire gauge undersized for full motor load",
        message: `Thin power wire limits continuous draw to ~${maxWireAwgLimitedA.toFixed(1)} A vs. ${motorTotalContA.toFixed(0)} A combined motors.`,
        reason: "Undersized conductors overheat insulation and cause large IR voltage drops under punch-out.",
        conditionEvaluated: "Checked minimum wireGaugeAwg ampacity on power/ground connections against aggregate motor draw.",
        correctiveAction: "Use thicker silicone leads (12–14 AWG main battery, 16–18 AWG ESC arms).",
      });
    }
  }

    // Low-ESR capacitor advisory on 4S/6S builds without cap-low-esr-1000uf
    if (batteryPart && batteryCellsS !== null && batteryCellsS >= 4) {
      const hasCap = parts.some(
        (p) =>
          hardwareRegistry.resolveForPart(p)?.id === "cap-low-esr-1000uf" ||
          p.electricalCatalogueId === "cap-low-esr-1000uf" ||
          p.electricalCatalogueId === "elec-cap-1000uf"
      );
      if (!hasCap) {
        diagnostics.push({
          id: `drone-missing-cap-${batteryPart.id}`,
          code: "drone-missing-capacitor",
          severity: "warning",
          subsystem: "compatibility",
          partId: batteryPart.id,
          title: `Add a low-ESR capacitor for ${batteryCellsS}S LiPo`,
          message: `${batteryPart.name} (${batteryCellsS}S) is installed without a 35 V 1000 µF low-ESR smoothing capacitor across the XT60/ESC pads.`,
          reason: "Active braking and switching spikes on 4S–6S packs can exceed ESC/FC voltage ratings and inject gyro noise without bulk capacitance.",
          conditionEvaluated: "Checked for cap-low-esr-1000uf when battery cellCountS >= 4.",
          correctiveAction: "Mount cap-low-esr-1000uf directly across the main battery XT60/ESC pads with short leads.",
        });
      }
    }

  // ESC & FC voltage check
  if (batteryPart) {
    for (const part of parts) {
      if (part.type !== "Motor Driver" && part.type !== "Controller") continue;
      const mod = hardwareRegistry.resolveForPart(part);
      const maxV =
        part.type === "Motor Driver"
          ? mod?.specs.motorDriverProfile?.maxSupplyVoltageV
          : mod?.specs.controllerProfile?.workshopElectrical.maxVoltageV;
      if (maxV !== undefined && batteryMaxV > maxV + 0.4) {
        diagnostics.push({
          id: `drone-voltage-board-${part.id}`,
          code: "drone-voltage-kv-mismatch",
          severity: "error",
          subsystem: "compatibility",
          partId: part.id,
          relatedPartId: batteryPart.id,
          title: `Battery voltage exceeds ${part.type.toLowerCase()} rating`,
          message: `${batteryPart.name} (${batteryMaxV.toFixed(1)} V max) exceeds ${part.name} (${maxV.toFixed(1)} V max).`,
          reason: "Over-voltage destroys MOSFETs, voltage regulators, and gate drivers immediately on plug-in.",
          conditionEvaluated: "Compared fully charged pack voltage against board maxSupplyVoltageV/maxVoltageV.",
          correctiveAction: "Use a compatible battery cell count or higher-voltage ESC/FC board.",
        });
      }
    }
  }

  // 9. Multi-BEC Contention Detection (2+ ESC 5V BEC outputs connected to same rail/net)
  const becCutCount = electricalConnections.filter((c) => c.becCut === true).length;
  const unwiredMotorPartIds: string[] = [];
  const reversedPhaseMotorPartIds: string[] = [];
  if (electricalConnections.length > 0) {
    for (const slot of slotReports) {
      if (!slot.motorPartId) continue;
      const motorConns = electricalConnections.filter(
        (c) =>
          c.sourcePartId === slot.motorPartId || c.targetPartId === slot.motorPartId
      );
      if (motorConns.length === 0) {
        unwiredMotorPartIds.push(slot.motorPartId);
      } else if (motorConns.some((c) => c.motorPhaseOrder === "acb")) {
        reversedPhaseMotorPartIds.push(slot.motorPartId);
      }
    }
  }
  if (unwiredMotorPartIds.length > 0) {
    diagnostics.push({
      id: "drone-motor-unwired",
      code: "drone-motor-unwired",
      severity: "warning",
      subsystem: "motors",
      partId: unwiredMotorPartIds[0],
      affectedPartIds: unwiredMotorPartIds,
      title: "Unwired brushless motor(s) detected",
      message: `${unwiredMotorPartIds.length} motor(s) lack ESC 3-phase wiring and will produce 0 thrust in flight simulation.`,
      reason: "A brushless outrunner requires all 3 phase leads (U/V/W) soldered or bullet-plugged to an ESC channel.",
      conditionEvaluated: "Checked electricalConnections touching each mounted Quad-X motor.",
      correctiveAction: "Use Auto-Wire & Solder All (Quad-X) or solder U/V/W leads in the Drone Wiring Bench.",
    });
  }
  if (reversedPhaseMotorPartIds.length > 0) {
    diagnostics.push({
      id: "drone-phase-reversed",
      code: "drone-phase-reversed",
      severity: "warning",
      subsystem: "motors",
      partId: reversedPhaseMotorPartIds[0],
      affectedPartIds: reversedPhaseMotorPartIds,
      title: "Swapped motor phase order (ACB)",
      message: `${reversedPhaseMotorPartIds.length} motor(s) use swapped phase order (ACB), reversing electrical rotation relative to the prop.`,
      reason: "Swapping any two brushless phase leads reverses motor spin and yaw reaction torque.",
      conditionEvaluated: "Inspected motorPhaseOrder on ESC-to-motor electricalConnections.",
      correctiveAction: "Toggle Swap 2 Phases back to ABC in the Drone Wiring Bench or match the mounted propeller spin.",
    });
  }

  const becNodes = new Map<string, string>(); // `${partId}::${ifaceId}` -> partId
  for (const part of parts) {
    if (part.type !== "Motor Driver") continue;
    const spec = resolvePartElectricalSpec(part);
    if (!spec) continue;
    for (const iface of spec.interfaces) {
      if (iface.role === "power-output" && iface.interfaceId.toLowerCase().includes("bec")) {
        becNodes.set(`${part.id}::${iface.interfaceId}`, part.id);
      }
    }
  }
  const adj = new Map<string, Set<string>>();
  const linkNodes = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  };
  for (const conn of electricalConnections) {
    if (conn.connectionType === "ground") continue;
    // Skip ESC 5V BEC leads explicitly cut by the builder to eliminate multi-BEC contention.
    if (conn.becCut === true) continue;
    const a = `${conn.sourcePartId}::${conn.sourceInterfaceId}`;
    const b = `${conn.targetPartId}::${conn.targetInterfaceId}`;
    linkNodes(a, b);
    // Also bridge same target part if multiple BECs feed the same non-driver 5V rail
    if (becNodes.has(a)) linkNodes(a, `part::${conn.targetPartId}`);
    if (becNodes.has(b)) linkNodes(b, `part::${conn.sourcePartId}`);
  }
  const becSourcePartIdSet = new Set<string>();
  const visitedBec = new Set<string>();
  for (const [startNode, startPartId] of becNodes) {
    if (visitedBec.has(startNode)) continue;
    const componentBecs = new Set<string>([startPartId]);
    const queue = [startNode];
    visitedBec.add(startNode);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nxt of adj.get(cur) ?? []) {
        if (visitedBec.has(nxt)) continue;
        visitedBec.add(nxt);
        const nxtPart = becNodes.get(nxt);
        if (nxtPart) componentBecs.add(nxtPart);
        queue.push(nxt);
      }
    }
    if (componentBecs.size >= 2) {
      for (const id of componentBecs) becSourcePartIdSet.add(id);
    }
  }
  const becSourcePartIds = [...becSourcePartIdSet];
  const becContentionDetected = becSourcePartIds.length >= 2;
  if (becContentionDetected) {
    diagnostics.push({
      id: "drone-multi-bec-contention",
      code: "drone-multi-bec-contention",
      severity: "warning",
      subsystem: "compatibility",
      partId: becSourcePartIds[0],
      affectedPartIds: becSourcePartIds,
      title: "Multiple ESC 5V BECs tied together",
      message: `${becSourcePartIds.length} ESC 5V BEC outputs share the same power net (${becSourcePartIds.join(", ")}).`,
      reason: "Linear/switching BECs rarely share load evenly; slight voltage deltas cause backfeed, overheating, and brownouts.",
      conditionEvaluated: "Traced electrical connectivity graph across ESC BEC power-output interfaces.",
      correctiveAction: "Disconnect (pull) the red 5V wire from all but one ESC servo plug, or use a dedicated FC 5V BEC.",
    });
  }

  // 10. Vibration Isolation, GPS/Compass EMI Clearance & RX Antenna Notes
  const fcPart =
    parts.find((p) => {
      const m = hardwareRegistry.resolveForPart(p);
      return m?.id === "fc-f405-stack" || m?.specs.workshopProfile?.mountCategory === "fc-stack" && p.type === "Controller";
    }) ?? parts.find((p) => p.type === "Controller") ?? null;
  let fcSoftMounted: boolean | null = null;
  if (fcPart) {
    const fcMod = hardwareRegistry.resolveForPart(fcPart);
    fcSoftMounted = fcMod?.id === "fc-f405-stack";
    if (!fcSoftMounted) {
      diagnostics.push({
        id: `drone-fc-isolation-${fcPart.id}`,
        code: "drone-fc-isolation",
        severity: "info",
        subsystem: "structural",
        partId: fcPart.id,
        title: "Rigidly mounted flight controller",
        message: `${fcPart.name} lacks integrated soft-mount silicone grommets (unlike fc-f405-stack).`,
        reason: "Unfiltered motor/prop vibration saturates gyroscopes and drives hot motors / flyaway oscillations.",
        conditionEvaluated: "Checked controller mount isolation hardware against fc-f405-stack soft-mount grommets.",
        correctiveAction: "Add silicone O-rings, gel foam, or switch to a soft-mounted flight controller stack.",
      });
    }
  }

  const gpsPart =
    parts.find((p) => {
      const m = hardwareRegistry.resolveForPart(p);
      return m?.id === "gps-m8n-mast" || m?.subcategory === "navigation";
    }) ?? null;
  let gpsClearanceMm: number | null = null;
  if (gpsPart) {
    const highCurrentParts = parts.filter((p) => {
      if (p.id === gpsPart.id) return false;
      const m = hardwareRegistry.resolveForPart(p);
      return (
        p.type === "Battery" ||
        p.type === "Motor Driver" ||
        m?.id === "elec-pdb-xt60" ||
        m?.specs.powerModuleProfile?.powerRole === "pdb"
      );
    });
    if (highCurrentParts.length > 0) {
      const puckTopY = gpsPart.position[1] + gpsPart.size[1] * 0.5;
      let minVertClearanceM = Infinity;
      for (const hc of highCurrentParts) {
        const horiz = Math.hypot(gpsPart.position[0] - hc.position[0], gpsPart.position[2] - hc.position[2]);
        if (horiz <= 0.14) {
          const hcTopY = hc.position[1] + hc.size[1] * 0.5;
          minVertClearanceM = Math.min(minVertClearanceM, puckTopY - hcTopY);
        }
      }
      if (Number.isFinite(minVertClearanceM)) {
        gpsClearanceMm = Number((minVertClearanceM * 1000).toFixed(1));
        if (minVertClearanceM < 0.06) {
          diagnostics.push({
            id: `drone-emi-gps-${gpsPart.id}`,
            code: "drone-emi-proximity",
            severity: "warning",
            subsystem: "compatibility",
            partId: gpsPart.id,
            title: "GPS/compass mounted close to high-current EMI zone",
            message: `Compass puck sits only ${gpsClearanceMm.toFixed(0)} mm above high-current power hardware (recommend >= 60–80 mm).`,
            reason: "Battery/PDB/ESC DC currents create strong magnetic fields that cause compass heading drift and toilet-bowling.",
            conditionEvaluated: "Measured vertical clearance from GPS puck top to nearby Battery/PDB/ESC tops (within 140 mm XZ).",
            correctiveAction: "Elevate the GPS puck on a taller mast away from PDB and battery leads.",
          });
        }
      }
    }
  }

  const rxAntennaNotes: string[] = [];
  const rxPart = parts.find((p) => hardwareRegistry.resolveForPart(p)?.id === "rc-rx-elrs-24g");
  if (rxPart) {
    rxAntennaNotes.push(
      "Keep ELRS 2.4 GHz T-dipole elements clear of carbon-fiber plates and parallel battery leads."
    );
    const batClose =
      batteryPart &&
      Math.hypot(rxPart.position[0] - batteryPart.position[0], rxPart.position[2] - batteryPart.position[2]) < 0.035 &&
      Math.abs(rxPart.position[1] - batteryPart.position[1]) < 0.025;
    if (batClose) {
      diagnostics.push({
        id: `drone-emi-rx-${rxPart.id}`,
        code: "drone-emi-proximity",
        severity: "info",
        subsystem: "compatibility",
        partId: rxPart.id,
        relatedPartId: batteryPart!.id,
        title: "RC receiver sits close to battery pack",
        message: `${rxPart.name} is positioned very close to ${batteryPart!.name}, which may shadow 2.4 GHz RF signal.`,
        reason: "Dense LiPo foil pouches attenuate 2.4 GHz line-of-sight reception behind the pack.",
        conditionEvaluated: "Checked horizontal/vertical proximity between ELRS receiver and battery pack.",
        correctiveAction: "Mount the RX T-antenna orthogonally on the rear arm or under-nose stand away from the battery.",
      });
    }
  }

  return {
    archetype: "multirotor",
    wheelbaseM: cfg.wheelbaseM,
    mass: {
      totalAuwKg: Number(totalAuwKg.toFixed(4)),
      partMassKg: Number(partMassKg.toFixed(4)),
      estimatedHarnessAllowanceKg,
      isHarnessEstimated: includeHarnessAllowance,
    },
    centerOfMassM,
    centerOfThrustM,
    comCotOffset: {
      dxM: Number(dxM.toFixed(4)),
      dzM: Number(dzM.toFixed(4)),
      horizontalM: Number(horizontalM.toFixed(4)),
      pctOfWheelbase: Number(pctOfWheelbase.toFixed(2)),
      hoverThrottleBiasPct: Number(hoverThrottleBiasPct.toFixed(1)),
    },
    propulsion: {
      totalMaxThrustN: Number(totalMaxThrustN.toFixed(2)),
      weightN: Number(weightN.toFixed(2)),
      thrustToWeightRatio: Number(thrustToWeightRatio.toFixed(2)),
      estimatedHoverThrottlePct: Number(estimatedHoverThrottlePct.toFixed(1)),
      estimatedHoverCurrentA: Number(estimatedHoverCurrentA.toFixed(2)),
      electronicsIdleCurrentA: Number(electronicsIdleCurrentA.toFixed(2)),
      flightClass,
      rotorCountWithProps,
      usedApproxFallback,
    },
    flightTime,
    parity: {
      status: parityStatus,
      cwCount,
      ccwCount,
      slots: slotReports,
    },
    clearance: {
      minPropTipGapM: Number(minPropTipGapM.toFixed(4)),
      wireInPropSweepIds,
      frameCollisionPartIds,
    },
    electrical: {
      batteryPartId: batteryPart?.id ?? null,
      batteryVoltageV,
      batteryCellsS,
      batteryContDischargeA: batteryContDischargeA !== null ? Number(batteryContDischargeA.toFixed(1)) : null,
      batteryPeakDischargeA: batteryPeakDischargeA !== null ? Number(batteryPeakDischargeA.toFixed(1)) : null,
      batteryContIsEstimated,
      motorTotalContA: Number(motorTotalContA.toFixed(1)),
      motorTotalBurstA: Number(motorTotalBurstA.toFixed(1)),
      xt60LimitA: XT60_CONTINUOUS_LIMIT_A,
      pdbPartId: pdbPart?.id ?? null,
      pdbContA,
      pdbPeakA,
      maxWireAwgLimitedA,
      becSourcePartIds,
      becContentionDetected,
      becCutCount,
      unwiredMotorPartIds,
      reversedPhaseMotorPartIds,
    },
    vibrationEmi: {
      fcSoftMounted,
      gpsClearanceMm,
      rxAntennaNotes,
    },
    assumptions,
    diagnostics,
  };
}
