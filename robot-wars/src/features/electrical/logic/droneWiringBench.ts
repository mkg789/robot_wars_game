import { hardwareRegistry } from "../../../hardware/registry/hardwareRegistry";
import {
  computeQuadXMotorLayout,
  isMultirotorFoundation,
  resolveMultirotorFrameConfig,
} from "../../robot-builder/logic/multirotorFrame";
import type {
  FoundationConfig,
  RobotPart,
} from "../../robot-builder/types/robot.types";
import type {
  ElectricalConnection,
  ElectricalTerminationType,
} from "../types/electrical.types";

export type DroneWireStatus = "unwired" | "plugged" | "soldered";

export interface DroneCornerWiringStatus {
  readonly slotId: "m1" | "m2" | "m3" | "m4";
  readonly cornerLabel: string;
  readonly expectedSpin: "cw" | "ccw";
  readonly motorPart: RobotPart | null;
  readonly escPart: RobotPart | null;
  readonly is4in1: boolean;
  readonly phaseConnections: readonly ElectricalConnection[];
  readonly phaseStatus: DroneWireStatus;
  readonly phaseTermination: ElectricalTerminationType | null;
  readonly motorPhaseOrder: "abc" | "acb";
  readonly powerConnection: ElectricalConnection | null;
  readonly powerStatus: DroneWireStatus;
  readonly signalConnection: ElectricalConnection | null;
  readonly becConnection: ElectricalConnection | null;
  readonly signalStatus: DroneWireStatus;
  readonly becCut: boolean;
}

export interface DroneWiringSummary {
  readonly batteryPart: RobotPart | null;
  readonly pdbPart: RobotPart | null;
  readonly fcPart: RobotPart | null;
  readonly esc4in1Part: RobotPart | null;
  readonly batteryConnection: ElectricalConnection | null;
  readonly batteryStatus: DroneWireStatus;
  readonly corners: readonly DroneCornerWiringStatus[];
}

function getModuleId(part: RobotPart | null | undefined): string | null {
  if (!part) return null;
  return hardwareRegistry.resolveForPart(part)?.id ?? null;
}

function isBrushlessMotorPart(part: RobotPart): boolean {
  if (part.type !== "Motor") return false;
  const mod = hardwareRegistry.resolveForPart(part);
  return (
    mod?.id === "brushless-2212-outrunner" ||
    mod?.id === "brushless-2205-2300kv" ||
    mod?.subcategory === "brushless" ||
    mod?.specs.motorProfile?.kvRpmPerV !== undefined
  );
}

function isEsc4in1Part(part: RobotPart): boolean {
  return getModuleId(part) === "esc-4in1-35a";
}

function isIndividualEscPart(part: RobotPart): boolean {
  const id = getModuleId(part);
  return (
    id === "elec-esc-brushless-30a" ||
    id === "elec-esc-brushed-30a" ||
    (part.type === "Motor Driver" && !isEsc4in1Part(part))
  );
}

function isPdbPart(part: RobotPart): boolean {
  const mod = hardwareRegistry.resolveForPart(part);
  return (
    mod?.id === "elec-pdb-xt60" ||
    mod?.specs.powerModuleProfile?.powerRole === "pdb"
  );
}

function isFcPart(part: RobotPart): boolean {
  const mod = hardwareRegistry.resolveForPart(part);
  return (
    part.type === "Controller" &&
    (mod?.id === "fc-f405-stack" ||
      mod?.specs.workshopProfile?.mountCategory === "fc-stack" ||
      Boolean(mod))
  );
}

function connectionToStatus(
  conn: ElectricalConnection | null | undefined
): DroneWireStatus {
  if (!conn) return "unwired";
  if (conn.terminationType === "solder") return "soldered";
  return "plugged";
}

/**
 * Infers the most realistic default physical termination for a source -> target port pair.
 */
export function inferDefaultTermination(params: {
  readonly sourcePart: RobotPart | null | undefined;
  readonly sourceInterfaceId: string;
  readonly targetPart: RobotPart | null | undefined;
  readonly targetInterfaceId: string;
}): ElectricalTerminationType {
  const srcModId = getModuleId(params.sourcePart);
  const dstModId = getModuleId(params.targetPart);
  const ifaces = `${params.sourceInterfaceId} ${params.targetInterfaceId}`.toLowerCase();

  if (
    srcModId === "standard-lipo" ||
    dstModId === "standard-lipo" ||
    params.sourcePart?.type === "Battery" ||
    params.targetPart?.type === "Battery"
  ) {
    if (ifaces.includes("bat-power-out") || ifaces.includes("bat-in") || ifaces.includes("pdb-pwr-in")) {
      return "xt60";
    }
  }
  if (ifaces.includes("motor-drive-input") || ifaces.includes("motor-out") || ifaces.includes("-m1-out") || ifaces.includes("-m2-out") || ifaces.includes("-m3-out") || ifaces.includes("-m4-out")) {
    return "bullet-35";
  }
  if (ifaces.includes("pdb-bus-out") || ifaces.includes("pdb-gnd")) {
    return "solder";
  }
  if (ifaces.includes("esc4-sig-in") || ifaces.includes("fc-esc-sh") || ifaces.includes("gps-")) {
    return "jst-sh";
  }
  if (
    ifaces.includes("pwm") ||
    ifaces.includes("bec") ||
    ifaces.includes("uart") ||
    ifaces.includes("sig") ||
    ifaces.includes("gpio") ||
    ifaces.includes("ctrl-")
  ) {
    return "dupont";
  }
  return "direct";
}

export function buildBatteryXt60Connection(params: {
  readonly batteryPart: RobotPart;
  readonly targetPart: RobotPart;
}): Omit<ElectricalConnection, "id"> {
  const { batteryPart, targetPart } = params;
  const targetModId = getModuleId(targetPart);
  const targetInterfaceId =
    targetModId === "elec-pdb-xt60"
      ? "pdb-pwr-in"
      : targetModId === "esc-4in1-35a"
        ? "esc4-bat-in"
        : "bl-esc-bat-in";
  return {
    sourcePartId: batteryPart.id,
    sourceInterfaceId: "bat-power-out",
    targetPartId: targetPart.id,
    targetInterfaceId,
    connectionType: "power",
    terminationType: "xt60",
    wireMetadata: { wireGaugeAwg: 14, color: "#dc2626" },
    provenance: { method: "user-supplied" },
  };
}

export function buildEscPowerConnection(params: {
  readonly supplyPart: RobotPart;
  readonly escPart: RobotPart;
  readonly terminationType?: ElectricalTerminationType;
}): Omit<ElectricalConnection, "id"> {
  const { supplyPart, escPart, terminationType = "solder" } = params;
  const supplyModId = getModuleId(supplyPart);
  const sourceInterfaceId =
    supplyModId === "elec-pdb-xt60" ? "pdb-bus-out" : "bat-power-out";
  return {
    sourcePartId: supplyPart.id,
    sourceInterfaceId,
    targetPartId: escPart.id,
    targetInterfaceId: "bl-esc-bat-in",
    connectionType: "power",
    terminationType,
    wireMetadata: { wireGaugeAwg: 16, color: "#dc2626" },
    provenance: { method: "user-supplied" },
  };
}

export function buildPhaseConnections(params: {
  readonly escPart: RobotPart;
  readonly motorPart: RobotPart;
  readonly slotId: "m1" | "m2" | "m3" | "m4";
  readonly terminationType: "solder" | "bullet-35";
  readonly motorPhaseOrder?: "abc" | "acb";
}): Array<Omit<ElectricalConnection, "id">> {
  const {
    escPart,
    motorPart,
    slotId,
    terminationType,
    motorPhaseOrder = "abc",
  } = params;
  const is4in1 = isEsc4in1Part(escPart);
  const srcIface = is4in1 ? `esc4-${slotId}-out` : "bl-esc-motor-out";
  const srcPins = is4in1
    ? [`esc4-${slotId}-u`, `esc4-${slotId}-v`, `esc4-${slotId}-w`]
    : ["bl-esc-out-u", "bl-esc-out-v", "bl-esc-out-w"];
  const dstPins =
    motorPhaseOrder === "acb"
      ? ["pin-bl-phase-u", "pin-bl-phase-w", "pin-bl-phase-v"]
      : ["pin-bl-phase-u", "pin-bl-phase-v", "pin-bl-phase-w"];
  const phaseColors = ["#18181b", "#2563eb", "#eab308"] as const;

  return srcPins.map((srcPin, i) => ({
    sourcePartId: escPart.id,
    sourceInterfaceId: srcIface,
    sourcePinId: srcPin,
    targetPartId: motorPart.id,
    targetInterfaceId: "bl-motor-drive-input",
    targetPinId: dstPins[i],
    connectionType: "pwm" as const,
    terminationType,
    motorPhaseOrder,
    wireMetadata: { wireGaugeAwg: 18, color: phaseColors[i] },
    provenance: { method: "user-supplied" as const },
  }));
}

export function buildEscSignalConnections(params: {
  readonly escPart: RobotPart;
  readonly fcPart: RobotPart;
  readonly becCut?: boolean;
  readonly includeBecWire?: boolean;
}): Array<Omit<ElectricalConnection, "id">> {
  const { escPart, fcPart, becCut = false, includeBecWire = true } = params;
  const fcModId = getModuleId(fcPart);

  if (isEsc4in1Part(escPart)) {
    return [
      {
        sourcePartId: escPart.id,
        sourceInterfaceId: "esc4-sig-in",
        targetPartId: fcPart.id,
        targetInterfaceId: fcModId === "fc-f405-stack" ? "fc-esc-sh" : "ctrl-gpio-signals",
        connectionType: "signal",
        signalProtocol: "pwm",
        terminationType: "jst-sh",
        wireMetadata: { wireGaugeAwg: 28, color: "#38bdf8" },
        provenance: { method: "user-supplied" },
      },
    ];
  }

  const fcSigIface =
    fcModId === "fc-f405-stack" ? "fc-esc-sh" : "ctrl-gpio-signals";
  const fcPwrIface =
    fcModId === "fc-f405-stack" ? "fc-bec-5v" : "ctrl-power-in";
  const list: Array<Omit<ElectricalConnection, "id">> = [
    {
      sourcePartId: fcPart.id,
      sourceInterfaceId: fcSigIface,
      targetPartId: escPart.id,
      targetInterfaceId: "bl-esc-pwm-in",
      connectionType: "pwm",
      signalProtocol: "pwm",
      terminationType: "dupont",
      wireMetadata: { wireGaugeAwg: 26, color: "#f8fafc" },
      provenance: { method: "user-supplied" },
    },
  ];
  if (includeBecWire) {
    list.push({
      sourcePartId: escPart.id,
      sourceInterfaceId: "bl-esc-bec-out",
      targetPartId: fcPart.id,
      targetInterfaceId: fcPwrIface,
      connectionType: "power",
      terminationType: "dupont",
      becCut,
      wireMetadata: { wireGaugeAwg: 24, color: becCut ? "#94a3b8" : "#dc2626" },
      provenance: { method: "user-supplied" },
    });
  }
  return list;
}

function matchPartsToQuadXSlots(params: {
  readonly foundation: FoundationConfig;
  readonly parts: readonly RobotPart[];
}) {
  const { foundation, parts } = params;
  const cfg = resolveMultirotorFrameConfig(foundation);
  const layoutSlots = computeQuadXMotorLayout(cfg);
  const motors = parts.filter(isBrushlessMotorPart);
  const indivEscs = parts.filter(isIndividualEscPart);
  const esc4in1 = parts.find(isEsc4in1Part) ?? null;

  const usedMotors = new Set<string>();
  const usedEscs = new Set<string>();

  return layoutSlots.map((slot) => {
    let bestMotor: RobotPart | null = null;
    let bestMotorDist = cfg.wheelbaseM * 0.45;
    for (const m of motors) {
      if (usedMotors.has(m.id)) continue;
      const d = Math.hypot(m.position[0] - slot.tipX, m.position[2] - slot.tipZ);
      if (d < bestMotorDist) {
        bestMotorDist = d;
        bestMotor = m;
      }
    }
    if (bestMotor) usedMotors.add(bestMotor.id);

    let bestEsc: RobotPart | null = esc4in1;
    if (!bestEsc && indivEscs.length > 0) {
      let bestEscDist = cfg.wheelbaseM * 0.45;
      for (const e of indivEscs) {
        if (usedEscs.has(e.id)) continue;
        const d = Math.hypot(e.position[0] - slot.zipX, e.position[2] - slot.zipZ);
        if (d < bestEscDist) {
          bestEscDist = d;
          bestEsc = e;
        }
      }
      if (bestEsc) usedEscs.add(bestEsc.id);
    }

    return {
      slot,
      motor: bestMotor,
      esc: bestEsc,
      is4in1: Boolean(esc4in1 && bestEsc?.id === esc4in1.id),
    };
  });
}

export function evaluateDroneWiringSummary(params: {
  readonly foundation: FoundationConfig | null | undefined;
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
}): DroneWiringSummary | null {
  const { foundation, parts, electricalConnections } = params;
  if (!foundation || !isMultirotorFoundation(foundation)) {
    return null;
  }

  const batteryPart = parts.find((p) => p.type === "Battery") ?? null;
  const pdbPart = parts.find(isPdbPart) ?? null;
  const fcPart = parts.find(isFcPart) ?? null;
  const esc4in1Part = parts.find(isEsc4in1Part) ?? null;

  const batteryConnection = batteryPart
    ? electricalConnections.find(
        (c) =>
          (c.sourcePartId === batteryPart.id && c.sourceInterfaceId === "bat-power-out") ||
          (c.targetPartId === batteryPart.id && c.targetInterfaceId === "bat-power-out")
      ) ?? null
    : null;

  const slotMatches = matchPartsToQuadXSlots({ foundation, parts });
  const corners: DroneCornerWiringStatus[] = slotMatches.map(
    ({ slot, motor, esc, is4in1 }) => {
      const phaseConnections =
        motor && esc
          ? electricalConnections.filter(
              (c) =>
                (c.sourcePartId === esc.id && c.targetPartId === motor.id) ||
                (c.targetPartId === esc.id && c.sourcePartId === motor.id)
            )
          : [];
      const phaseStatus: DroneWireStatus =
        phaseConnections.length === 0
          ? "unwired"
          : phaseConnections.some((c) => c.terminationType === "solder")
            ? "soldered"
            : "plugged";
      const phaseTermination = phaseConnections[0]?.terminationType ?? null;
      const motorPhaseOrder: "abc" | "acb" = phaseConnections.some(
        (c) => c.motorPhaseOrder === "acb"
      )
        ? "acb"
        : "abc";

      const powerConnection =
        esc && !is4in1
          ? electricalConnections.find(
              (c) =>
                c.targetPartId === esc.id &&
                c.targetInterfaceId === "bl-esc-bat-in"
            ) ?? null
          : batteryConnection;

      const signalConnection =
        esc && fcPart
          ? electricalConnections.find((c) =>
              is4in1
                ? (c.sourcePartId === esc.id && c.targetPartId === fcPart.id && c.sourceInterfaceId === "esc4-sig-in") ||
                  (c.targetPartId === esc.id && c.sourcePartId === fcPart.id && c.targetInterfaceId === "esc4-sig-in")
                : (c.targetPartId === esc.id && c.targetInterfaceId === "bl-esc-pwm-in") ||
                  (c.sourcePartId === esc.id && c.sourceInterfaceId === "bl-esc-pwm-in")
            ) ?? null
          : null;

      const becConnection =
        esc && !is4in1
          ? electricalConnections.find(
              (c) =>
                (c.sourcePartId === esc.id && c.sourceInterfaceId === "bl-esc-bec-out") ||
                (c.targetPartId === esc.id && c.targetInterfaceId === "bl-esc-bec-out")
            ) ?? null
          : null;

      const becCut = Boolean(becConnection?.becCut);

      return {
        slotId: slot.id,
        cornerLabel: slot.label,
        expectedSpin: slot.spinDirection,
        motorPart: motor,
        escPart: esc,
        is4in1,
        phaseConnections,
        phaseStatus,
        phaseTermination,
        motorPhaseOrder,
        powerConnection,
        powerStatus: connectionToStatus(powerConnection),
        signalConnection,
        becConnection,
        signalStatus: connectionToStatus(signalConnection),
        becCut,
      };
    }
  );

  return {
    batteryPart,
    pdbPart,
    fcPart,
    esc4in1Part,
    batteryConnection,
    batteryStatus: connectionToStatus(batteryConnection),
    corners,
  };
}

/**
 * Generates a complete, conflict-free Quad-X wiring plan:
 * - Battery XT60 -> PDB / 4-in-1 ESC / individual ESCs
 * - PDB -> individual arm ESCs (soldered 16 AWG)
 * - 3-phase U/V/W leads between each arm ESC (or 4-in-1 bank) and corner motor
 * - FC signal harness (with M2–M4 red 5V BEC wires automatically cut on 4-ESC builds)
 */
export function buildAutoWireQuadXPlan(params: {
  readonly foundation: FoundationConfig | null | undefined;
  readonly parts: readonly RobotPart[];
  readonly existingConnections?: readonly ElectricalConnection[];
  readonly phaseTermination?: "solder" | "bullet-35";
}): Array<Omit<ElectricalConnection, "id">> {
  const {
    foundation,
    parts,
    existingConnections = [],
    phaseTermination = "solder",
  } = params;
  if (!foundation || !isMultirotorFoundation(foundation)) {
    return [];
  }

  const batteryPart = parts.find((p) => p.type === "Battery") ?? null;
  const pdbPart = parts.find(isPdbPart) ?? null;
  const fcPart = parts.find(isFcPart) ?? null;
  const esc4in1Part = parts.find(isEsc4in1Part) ?? null;
  const matches = matchPartsToQuadXSlots({ foundation, parts });

  const planned: Array<Omit<ElectricalConnection, "id">> = [];
  const existsKey = new Set<string>(
    existingConnections.map(
      (c) =>
        `${c.sourcePartId}::${c.sourceInterfaceId}::${c.sourcePinId ?? ""}->${c.targetPartId}::${c.targetInterfaceId}::${c.targetPinId ?? ""}`
    )
  );
  const addIfNew = (conn: Omit<ElectricalConnection, "id">) => {
    const k = `${conn.sourcePartId}::${conn.sourceInterfaceId}::${conn.sourcePinId ?? ""}->${conn.targetPartId}::${conn.targetInterfaceId}::${conn.targetPinId ?? ""}`;
    const rev = `${conn.targetPartId}::${conn.targetInterfaceId}::${conn.targetPinId ?? ""}->${conn.sourcePartId}::${conn.sourceInterfaceId}::${conn.sourcePinId ?? ""}`;
    if (existsKey.has(k) || existsKey.has(rev)) return;
    existsKey.add(k);
    planned.push(conn);
  };

  // 1. Battery XT60 main feed
  const primaryPowerTarget = pdbPart ?? esc4in1Part ?? null;
  if (batteryPart && primaryPowerTarget) {
    addIfNew(
      buildBatteryXt60Connection({
        batteryPart,
        targetPart: primaryPowerTarget,
      })
    );
  }

  // 2. Per-corner ESC power, 3-phase U/V/W, and FC signal (with single-BEC isolation)
  const powerSupplyForIndivEsc = pdbPart ?? batteryPart;
  let sig4in1Added = false;
  for (const { slot, motor, esc, is4in1 } of matches) {
    if (!esc) continue;
    if (!is4in1 && powerSupplyForIndivEsc) {
      addIfNew(
        buildEscPowerConnection({
          supplyPart: powerSupplyForIndivEsc,
          escPart: esc,
          terminationType: pdbPart ? "solder" : "xt60",
        })
      );
    }
    if (motor) {
      for (const phaseConn of buildPhaseConnections({
        escPart: esc,
        motorPart: motor,
        slotId: slot.id,
        terminationType: phaseTermination,
      })) {
        addIfNew(phaseConn);
      }
    }
    if (fcPart) {
      if (is4in1) {
        if (!sig4in1Added) {
          sig4in1Added = true;
          for (const sigConn of buildEscSignalConnections({
            escPart: esc,
            fcPart,
          })) {
            addIfNew(sigConn);
          }
        }
      } else {
        // Single-BEC rule: only M1 powers the FC 5V rail; M2–M4 red 5V BEC leads are cut.
        const isPrimaryBec = slot.id === "m1";
        for (const sigConn of buildEscSignalConnections({
          escPart: esc,
          fcPart,
          becCut: !isPrimaryBec,
          includeBecWire: true,
        })) {
          addIfNew(sigConn);
        }
      }
    }
  }

  return planned;
}
