import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import { hardwareRegistry } from "../../../hardware/registry/hardwareRegistry";
import {
  evaluateMultirotorPhysics,
  type MultirotorPhysicsProfile,
} from "./dronePhysics";
import {
  computeQuadXMotorLayout,
  isMultirotorFoundation,
  resolveMultirotorFrameConfig,
} from "./multirotorFrame";
import type {
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../types/robot.types";

export type MultirotorSlotStatus =
  | "matched"
  | "spin-mismatch"
  | "missing-prop"
  | "missing-motor";

export interface MultirotorSlotMappingRow {
  readonly id: "m1" | "m2" | "m3" | "m4";
  readonly index: 1 | 2 | 3 | 4;
  readonly label: string;
  readonly cornerCode: "RR" | "FR" | "RL" | "FL";
  readonly cornerLabel: string;
  readonly expectedSpin: "cw" | "ccw";
  readonly motorPartId: string | null;
  readonly motorName: string | null;
  readonly propPartId: string | null;
  readonly propName: string | null;
  readonly propSpin: "cw" | "ccw" | null;
  readonly status: MultirotorSlotStatus;
  readonly badgeText: string;
}

export interface MultirotorLaunchReadiness {
  readonly canLaunch: boolean;
  readonly isFullyAssigned: boolean;
  readonly hasWarnings: boolean;
  readonly placedMotorCount: number;
  readonly placedPropCount: number;
  readonly matchedSpinCount: number;
  readonly status: "ready" | "warning" | "blocked";
  readonly statusLabel: string;
  readonly blockers: readonly string[];
  readonly warnings: readonly string[];
  readonly slots: readonly MultirotorSlotMappingRow[];
  readonly droneProfile: MultirotorPhysicsProfile | null;
}

const CORNER_METADATA: Readonly<
  Record<
    "rear-right" | "front-right" | "rear-left" | "front-left",
    { readonly code: "RR" | "FR" | "RL" | "FL"; readonly label: string }
  >
> = {
  "rear-right": { code: "RR", label: "Rear-Right" },
  "front-right": { code: "FR", label: "Front-Right" },
  "rear-left": { code: "RL", label: "Rear-Left" },
  "front-left": { code: "FL", label: "Front-Left" },
};

function isPropellerPart(part: RobotPart): boolean {
  const mod = hardwareRegistry.resolveForPart(part);
  return Boolean(mod?.specs.propellerProfile);
}

/**
 * Evaluates Betaflight Quad-X pilot-perspective motor/mixer mapping and launch readiness.
 *
 * Hard blockers are reserved strictly for unbuildable/empty frames (missing foundation
 * or zero motors). Incomplete motor/prop counts and wrong-spin propellers produce
 * non-blocking warnings so users can still run hover & fault tests to observe and diagnose
 * crashes directly in the simulator.
 */
export function evaluateMultirotorLaunchReadiness(params: {
  readonly foundation: FoundationConfig | null | undefined;
  readonly parts: readonly RobotPart[];
  readonly connections?: readonly RobotConnection[];
  readonly electricalConnections?: readonly ElectricalConnection[];
}): MultirotorLaunchReadiness {
  const {
    foundation,
    parts,
    connections = [],
    electricalConnections = [],
  } = params;

  if (!foundation || !isMultirotorFoundation(foundation)) {
    return {
      canLaunch: false,
      isFullyAssigned: false,
      hasWarnings: false,
      placedMotorCount: 0,
      placedPropCount: 0,
      matchedSpinCount: 0,
      status: "blocked",
      statusLabel: "No multirotor frame",
      blockers: ["No multirotor foundation frame is configured."],
      warnings: [],
      slots: [],
      droneProfile: null,
    };
  }

  const droneProfile = evaluateMultirotorPhysics({
    foundation,
    parts,
    connections,
    electricalConnections,
  });

  const cfg = resolveMultirotorFrameConfig(foundation);
  const layoutSlots = computeQuadXMotorLayout(cfg);
  const partMap = new Map(parts.map((p) => [p.id, p]));

  const slots: MultirotorSlotMappingRow[] = layoutSlots.map((layout, idx) => {
    const reportSlot = droneProfile?.parity.slots[idx];
    const cornerMeta = CORNER_METADATA[layout.corner];
    const motorPart = reportSlot?.motorPartId
      ? partMap.get(reportSlot.motorPartId) ?? null
      : null;
    const propPart = reportSlot?.propPartId
      ? partMap.get(reportSlot.propPartId) ?? null
      : null;
    const propSpin = reportSlot?.propSpin ?? null;

    let status: MultirotorSlotStatus;
    let badgeText: string;
    if (!motorPart) {
      status = "missing-motor";
      badgeText = "Missing motor";
    } else if (!propPart || !propSpin) {
      status = "missing-prop";
      badgeText = "Missing prop";
    } else if (propSpin !== layout.spinDirection) {
      status = "spin-mismatch";
      badgeText = `Wrong spin (${propSpin.toUpperCase()})`;
    } else {
      status = "matched";
      badgeText = "Spin match";
    }

    return {
      id: layout.id,
      index: layout.index,
      label: `M${layout.index}`,
      cornerCode: cornerMeta.code,
      cornerLabel: cornerMeta.label,
      expectedSpin: layout.spinDirection,
      motorPartId: motorPart?.id ?? null,
      motorName: motorPart?.name ?? null,
      propPartId: propPart?.id ?? null,
      propName: propPart?.name ?? null,
      propSpin,
      status,
      badgeText,
    };
  });

  const totalMotorParts = parts.filter(
    (p) => p.type === "Motor" && !isPropellerPart(p)
  ).length;
  const slotMotorCount = slots.filter((s) => s.motorPartId !== null).length;
  const placedMotorCount = Math.max(slotMotorCount, totalMotorParts);
  const placedPropCount = slots.filter((s) => s.propPartId !== null).length;
  const matchedSpinCount = slots.filter((s) => s.status === "matched").length;
  const mismatchedSlots = slots.filter((s) => s.status === "spin-mismatch");

  const blockers: string[] = [];
  if (placedMotorCount === 0) {
    blockers.push(
      "Mount at least 1 motor on the Quad-X frame before completing the build or launching flight simulation."
    );
  }

  const warnings: string[] = [];
  if (placedMotorCount > 0 && slotMotorCount < 4) {
    warnings.push(
      `Only ${slotMotorCount}/4 Quad-X motor slots (M1–M4) are populated.`
    );
  }
  if (placedMotorCount > 0 && placedPropCount < 4) {
    warnings.push(
      `Only ${placedPropCount}/4 propellers are mounted. Mount matching CW/CCW props on all arms or run hover test to inspect thrust loss.`
    );
  }
  for (const s of mismatchedSlots) {
    warnings.push(
      `${s.label} (${s.cornerCode}) expects ${s.expectedSpin.toUpperCase()} prop, found ${s.propSpin?.toUpperCase() ?? "unknown"}. Hover test remains unlocked so you can simulate and diagnose the fault.`
    );
  }

  if (droneProfile) {
    for (const d of droneProfile.diagnostics) {
      if (d.code === "drone-prop-parity-mismatch") continue;
      if (d.severity === "error" || d.severity === "warning") {
        warnings.push(`${d.title}: ${d.message}`);
      }
    }
  }

  const canLaunch = blockers.length === 0;
  const isFullyAssigned = slotMotorCount === 4 && placedPropCount === 4;
  const hasWarnings = warnings.length > 0;

  let status: MultirotorLaunchReadiness["status"];
  let statusLabel: string;
  if (!canLaunch) {
    status = "blocked";
    statusLabel = "Frame incomplete — mount at least 1 motor";
  } else if (isFullyAssigned && mismatchedSlots.length === 0 && !hasWarnings) {
    status = "ready";
    statusLabel = "Quad-X ready (4/4 motors · 4/4 props matched)";
  } else if (isFullyAssigned && mismatchedSlots.length === 0) {
    status = "warning";
    statusLabel = "Quad-X assigned (4/4) · review warnings";
  } else {
    status = "warning";
    statusLabel =
      mismatchedSlots.length > 0
        ? `Fault detected (${mismatchedSlots.length} spin mismatch) — flight test unlocked`
        : `Incomplete (${slotMotorCount}/4 motors · ${placedPropCount}/4 props) — flight test unlocked`;
  }

  return {
    canLaunch,
    isFullyAssigned,
    hasWarnings,
    placedMotorCount,
    placedPropCount,
    matchedSpinCount,
    status,
    statusLabel,
    blockers,
    warnings,
    slots,
    droneProfile,
  };
}
