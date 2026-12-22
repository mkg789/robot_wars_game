import type { RobotPart } from "../../robot-builder/types/robot.types";
import { resolvePartElectricalSpec } from "./electricalComponentAdapters";
import { resolveDirectedPowerEndpoints } from "./electricalCompatibility";
import type {
  BatteryElectricalDomainSpec,
  ElectricalComponentSpec,
  ElectricalConnection,
  ElectricalDiagnostic,
  ElectricalInterfaceSpec,
  ElectricalPowerPathAnalysis,
  ElectricalPowerRailConsumerState,
  ElectricalPowerRailSummary,
  ElectricalProvenance,
  ElectricalVoltageRange,
} from "../types/electrical.types";

/**
 * Estimates usable robot runtime in minutes from battery capacity (mAh),
 * usable depth-of-discharge factor (default 0.80), and average load current (A).
 * Returns `null` when capacity or current draw is missing or non-positive.
 */
export function estimateRuntimeMinutes(
  battery:
    | Pick<BatteryElectricalDomainSpec, "capacityMah">
    | { readonly capacityMah?: number }
    | null
    | undefined,
  averageCurrentA: number,
  usableDoD = 0.8
): number | null {
  const capacityMah = battery?.capacityMah;
  if (
    capacityMah === undefined ||
    !Number.isFinite(capacityMah) ||
    capacityMah <= 0 ||
    !Number.isFinite(usableDoD) ||
    usableDoD <= 0 ||
    usableDoD > 1 ||
    !Number.isFinite(averageCurrentA) ||
    averageCurrentA <= 1e-4
  ) {
    return null;
  }
  const usableAh = (capacityMah / 1000) * usableDoD;
  return (usableAh / averageCurrentA) * 60;
}

function resolveBatteryMaxSafeCurrentA(
  part: RobotPart,
  spec: ElectricalComponentSpec
): number | undefined {
  if (spec.batterySpec?.maxContinuousDischargeA !== undefined) {
    return spec.batterySpec.maxContinuousDischargeA;
  }
  const outIf = spec.interfaces.find(
    (i) => i.role === "power-output" || i.role === "power-bidirectional"
  );
  if (outIf?.currentSpec?.maxContinuousA !== undefined) {
    return outIf.currentSpec.maxContinuousA;
  }
  if (part.engineeringSpec?.category === "battery") {
    const eng = part.engineeringSpec.electrical;
    if (
      eng?.capacityMah !== undefined &&
      eng.continuousDischargeC !== undefined &&
      eng.capacityMah > 0 &&
      eng.continuousDischargeC > 0
    ) {
      return (eng.capacityMah / 1000) * eng.continuousDischargeC;
    }
  }
  return undefined;
}

interface VoltageEnvelope {
  readonly nominalV?: number;
  readonly minV: number;
  readonly maxV: number;
  readonly isRegulated: boolean;
  readonly provenance: ElectricalProvenance;
}

interface PowerOutputNode {
  readonly part: RobotPart;
  readonly spec: ElectricalComponentSpec;
  readonly iface: ElectricalInterfaceSpec;
}

function getInterfaceVoltageBounds(
  spec: ElectricalComponentSpec,
  iface: ElectricalInterfaceSpec
): ElectricalVoltageRange | undefined {
  if (iface.voltageSpec) return iface.voltageSpec;
  const firstPin = iface.pinIds[0]
    ? spec.pins.find((p) => p.pinId === iface.pinIds[0])
    : undefined;
  return firstPin?.supportedVoltage;
}

function isPassThroughComponent(spec: ElectricalComponentSpec): boolean {
  const role = spec.driverOrRegulatorSpec?.powerRole;
  return (
    spec.componentType === "pdb" ||
    spec.componentType === "switch" ||
    spec.componentType === "passive" ||
    role === "pdb" ||
    role === "switch" ||
    role === "fuse" ||
    role === "pass-through"
  );
}

function isRegulatorComponent(spec: ElectricalComponentSpec): boolean {
  const role = spec.driverOrRegulatorSpec?.powerRole;
  return (
    spec.componentType === "voltage-regulator" ||
    role === "buck" ||
    role === "boost" ||
    role === "linear"
  );
}

function getPowerRoleLabel(spec: ElectricalComponentSpec): string {
  const role = spec.driverOrRegulatorSpec?.powerRole;
  if (role === "buck") return "Buck Regulator";
  if (role === "boost") return "Boost Regulator";
  if (role === "linear") return "Linear Regulator";
  if (role === "pdb" || spec.componentType === "pdb") return "PDB";
  if (role === "switch" || spec.componentType === "switch") return "Power Switch";
  if (role === "fuse") return "Inline Fuse";
  if (spec.componentType === "battery") return "Battery Bus";
  if (spec.componentType === "controller") return "Controller Logic Rail";
  if (spec.componentType === "motor-driver") return "Driver/BEC Output";
  return "Power Branch";
}

function isSwitchPart(spec: ElectricalComponentSpec): boolean {
  return (
    spec.componentType === "switch" ||
    spec.driverOrRegulatorSpec?.powerRole === "switch"
  );
}

function isFusePart(spec: ElectricalComponentSpec): boolean {
  return (
    spec.driverOrRegulatorSpec?.powerRole === "fuse" ||
    spec.interfaces.some((iface) => iface.interfaceId.includes("fuse"))
  );
}

function isBranchInterrupted(
  part: RobotPart | undefined,
  spec: ElectricalComponentSpec,
  trippedFuseSet: ReadonlySet<string>
): { readonly interrupted: boolean; readonly reason?: "switch-open" | "fuse-tripped" } {
  if (part && isSwitchPart(spec) && part.electricalState?.switchClosed === false) {
    return { interrupted: true, reason: "switch-open" };
  }
  if (
    isFusePart(spec) &&
    (Boolean(part?.electricalState?.fuseTripped) || (part ? trippedFuseSet.has(part.id) : false))
  ) {
    return { interrupted: true, reason: "fuse-tripped" };
  }
  return { interrupted: false };
}

function combineEnvelopes(envelopes: readonly VoltageEnvelope[]): VoltageEnvelope | null {
  if (envelopes.length === 0) return null;
  let minV = Number.POSITIVE_INFINITY;
  let maxV = Number.NEGATIVE_INFINITY;
  let sumNom = 0;
  let nomCount = 0;
  let isRegulated = true;
  let hasUnknown = false;

  for (const env of envelopes) {
    minV = Math.min(minV, env.minV);
    maxV = Math.max(maxV, env.maxV);
    if (env.nominalV !== undefined) {
      sumNom += env.nominalV;
      nomCount += 1;
    }
    if (!env.isRegulated) isRegulated = false;
    if (env.provenance.method === "unknown") hasUnknown = true;
  }

  return {
    minV,
    maxV,
    nominalV: nomCount > 0 ? Number((sumNom / nomCount).toFixed(2)) : undefined,
    isRegulated,
    provenance: hasUnknown
      ? { method: "unknown", notes: "Combined upstream rails include unknown specs." }
      : envelopes[0].provenance,
  };
}

/**
 * Resolves functional power-path propagation, regulator input/output constraints,
 * pass-through voltage forwarding (PDB/switch/fuse), downstream load aggregation,
 * and common ground connectivity across connected RobotPart assemblies.
 * Missing ratings remain explicit unknown flags rather than fabricated guesses.
 */
export function analyzePowerDistribution(params: {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly trippedFuseIds?: readonly string[];
  readonly externalErrorFaults?: readonly { readonly partId: string; readonly title: string }[];
}): {
  readonly analysis: ElectricalPowerPathAnalysis;
  readonly diagnostics: readonly ElectricalDiagnostic[];
} {
  const {
    parts,
    electricalConnections,
    trippedFuseIds = [],
    externalErrorFaults = [],
  } = params;
  const trippedFuseSet = new Set(trippedFuseIds);
  const diagnostics: ElectricalDiagnostic[] = [];
  const emittedDiagIds = new Set<string>();
  const pushDiag = (diag: ElectricalDiagnostic) => {
    if (emittedDiagIds.has(diag.id)) return;
    emittedDiagIds.add(diag.id);
    diagnostics.push(diag);
  };

  const partsById = new Map(parts.map((p) => [p.id, p]));
  const specsByPartId = new Map<string, ElectricalComponentSpec>();
  for (const p of parts) {
    const spec = resolvePartElectricalSpec(p);
    if (spec) specsByPartId.set(p.id, spec);
  }

  const powerConns = electricalConnections.filter((c) => {
    if (c.connectionType === "power") return true;
    const srcIface = specsByPartId
      .get(c.sourcePartId)
      ?.interfaces.find((i) => i.interfaceId === c.sourceInterfaceId);
    const dstIface = specsByPartId
      .get(c.targetPartId)
      ?.interfaces.find((i) => i.interfaceId === c.targetInterfaceId);
    return Boolean(
      srcIface?.role.startsWith("power") && dstIface?.role.startsWith("power")
    );
  });

  // Build ground connectivity components (undirected over ground connections)
  const groundAdj = new Map<string, Set<string>>();
  for (const c of electricalConnections) {
    const srcIface = specsByPartId
      .get(c.sourcePartId)
      ?.interfaces.find((i) => i.interfaceId === c.sourceInterfaceId);
    const dstIface = specsByPartId
      .get(c.targetPartId)
      ?.interfaces.find((i) => i.interfaceId === c.targetInterfaceId);
    if (
      c.connectionType === "ground" ||
      srcIface?.role === "ground" ||
      dstIface?.role === "ground"
    ) {
      (groundAdj.get(c.sourcePartId) ?? (() => {
        const s = new Set<string>();
        groundAdj.set(c.sourcePartId, s);
        return s;
      })()).add(c.targetPartId);
      (groundAdj.get(c.targetPartId) ?? (() => {
        const s = new Set<string>();
        groundAdj.set(c.targetPartId, s);
        return s;
      })()).add(c.sourcePartId);
    }
  }

  const getGroundGroup = (startPartId: string): Set<string> => {
    const visited = new Set<string>([startPartId]);
    const queue = [startPartId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nxt of groundAdj.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    return visited;
  };

  // Directed power adjacency: upstream output part -> incoming power connections to targets
  const incomingPowerByTargetPart = new Map<string, ElectricalConnection[]>();
  const outgoingPowerBySourceKey = new Map<string, ElectricalConnection[]>();
  for (const c of powerConns) {
    const srcSpec = specsByPartId.get(c.sourcePartId);
    const dstSpec = specsByPartId.get(c.targetPartId);
    if (!srcSpec || !dstSpec) continue;
    const srcIface = srcSpec.interfaces.find((i) => i.interfaceId === c.sourceInterfaceId);
    const dstIface = dstSpec.interfaces.find((i) => i.interfaceId === c.targetInterfaceId);
    if (!srcIface || !dstIface) continue;

    const directed = resolveDirectedPowerEndpoints({
      connection: c,
      sourceComponent: srcSpec,
      sourceInterface: srcIface,
      targetComponent: dstSpec,
      targetInterface: dstIface,
    });
    if (!directed) continue;

    const normalizedConn: ElectricalConnection = directed.wasReversed
      ? {
          ...c,
          sourcePartId: directed.sourcePartId,
          sourceInterfaceId: directed.sourceInterfaceId,
          sourcePinId: directed.sourcePinId,
          targetPartId: directed.targetPartId,
          targetInterfaceId: directed.targetInterfaceId,
          targetPinId: directed.targetPinId,
        }
      : c;

    (incomingPowerByTargetPart.get(normalizedConn.targetPartId) ?? (() => {
      const arr: ElectricalConnection[] = [];
      incomingPowerByTargetPart.set(normalizedConn.targetPartId, arr);
      return arr;
    })()).push(normalizedConn);

    const srcKey = `${normalizedConn.sourcePartId}:${normalizedConn.sourceInterfaceId}`;
    (outgoingPowerBySourceKey.get(srcKey) ?? (() => {
      const arr: ElectricalConnection[] = [];
      outgoingPowerBySourceKey.set(srcKey, arr);
      return arr;
    })()).push(normalizedConn);
  }

  // Forward iterative propagation across power graph (handles arbitrary series PDB -> Switch -> Fuse -> Buck -> Load)
  const outputEnvelopeByKey = new Map<string, VoltageEnvelope>();
  const inputEnvelopeByKey = new Map<string, VoltageEnvelope>();
  const inputEnvelopeByPartId = new Map<string, VoltageEnvelope>();
  const upstreamSourceIdsByPartId = new Map<string, Set<string>>();

  const isLogicPowerInputInterface = (iface: ElectricalInterfaceSpec): boolean => {
    const label = `${iface.interfaceId} ${iface.name}`.toLowerCase();
    const looksLikeLogic = /\b(vcc|logic|vdd|3v3|5v)\b/.test(label);
    const looksLikeMotor = /\b(vm|vmot|vbat|motor|pwr)\b/.test(label);
    return looksLikeLogic && !looksLikeMotor;
  };

  const resolveMotorSupplyInputInterfaces = (
    spec: ElectricalComponentSpec
  ): ElectricalInterfaceSpec[] => {
    const powerInputs = spec.interfaces.filter((i) => i.role === "power-input");
    if (powerInputs.length <= 1) return powerInputs;
    const motorInputs = powerInputs.filter((i) => !isLogicPowerInputInterface(i));
    return motorInputs.length > 0 ? motorInputs : powerInputs;
  };

  // Seed independent batteries
  for (const [partId, spec] of specsByPartId.entries()) {
    if (spec.componentType !== "battery") continue;
    for (const iface of spec.interfaces) {
      if (iface.role !== "power-output" && iface.role !== "power-bidirectional") continue;
      const vSpec = getInterfaceVoltageBounds(spec, iface);
      const minV = vSpec?.minV ?? vSpec?.nominalV;
      const maxV = vSpec?.maxV ?? vSpec?.nominalV;
      if (minV !== undefined && maxV !== undefined) {
        outputEnvelopeByKey.set(`${partId}:${iface.interfaceId}`, {
          minV,
          maxV,
          nominalV: vSpec?.nominalV,
          isRegulated: false,
          provenance: iface.provenance,
        });
      }
      upstreamSourceIdsByPartId.set(partId, new Set([partId]));
    }
  }

  // Topological relaxation (up to parts.length + 2 passes to avoid infinite cycles)
  const maxPasses = Math.max(2, parts.length + 2);
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;

    for (const [partId, spec] of specsByPartId.entries()) {
      if (spec.componentType === "battery") continue;

      const incoming = incomingPowerByTargetPart.get(partId) ?? [];
      const incomingEnvelopes: VoltageEnvelope[] = [];
      const incomingEnvelopesByIface = new Map<string, VoltageEnvelope[]>();
      const sourceSet = new Set<string>();

      for (const conn of incoming) {
        const upstreamKey = `${conn.sourcePartId}:${conn.sourceInterfaceId}`;
        const upEnv = outputEnvelopeByKey.get(upstreamKey);
        if (upEnv) {
          incomingEnvelopes.push(upEnv);
          const list = incomingEnvelopesByIface.get(conn.targetInterfaceId);
          if (list) list.push(upEnv);
          else incomingEnvelopesByIface.set(conn.targetInterfaceId, [upEnv]);

          const prevSources = upstreamSourceIdsByPartId.get(conn.sourcePartId);
          if (prevSources) {
            for (const s of prevSources) sourceSet.add(s);
          } else {
            sourceSet.add(conn.sourcePartId);
          }
        }
      }

      if (sourceSet.size > 0) {
        const existingSet = upstreamSourceIdsByPartId.get(partId);
        if (!existingSet || existingSet.size !== sourceSet.size) {
          upstreamSourceIdsByPartId.set(partId, sourceSet);
          changed = true;
        }
      }

      for (const [ifaceId, envs] of incomingEnvelopesByIface.entries()) {
        const ifaceCombined = combineEnvelopes(envs);
        if (ifaceCombined) {
          const ifaceKey = `${partId}:${ifaceId}`;
          const prevIfaceIn = inputEnvelopeByKey.get(ifaceKey);
          if (
            !prevIfaceIn ||
            prevIfaceIn.minV !== ifaceCombined.minV ||
            prevIfaceIn.maxV !== ifaceCombined.maxV ||
            prevIfaceIn.nominalV !== ifaceCombined.nominalV
          ) {
            inputEnvelopeByKey.set(ifaceKey, ifaceCombined);
            changed = true;
          }
        }
      }

      const combinedIn = combineEnvelopes(incomingEnvelopes);
      if (combinedIn) {
        const prevIn = inputEnvelopeByPartId.get(partId);
        if (
          !prevIn ||
          prevIn.minV !== combinedIn.minV ||
          prevIn.maxV !== combinedIn.maxV ||
          prevIn.nominalV !== combinedIn.nominalV
        ) {
          inputEnvelopeByPartId.set(partId, combinedIn);
          changed = true;
        }
      }

      const motorSupplyIn =
        spec.componentType === "motor-driver"
          ? combineEnvelopes(
              resolveMotorSupplyInputInterfaces(spec)
                .map((i) => inputEnvelopeByKey.get(`${partId}:${i.interfaceId}`))
                .filter((env): env is VoltageEnvelope => Boolean(env))
            )
          : combinedIn;

      // Compute outgoing voltage envelopes produced by this node
      for (const outIface of spec.interfaces) {
        if (outIface.role !== "power-output" && outIface.role !== "power-bidirectional") {
          continue;
        }
        const outKey = `${partId}:${outIface.interfaceId}`;

        if (isPassThroughComponent(spec)) {
          // Pass-through components forward upstream voltage only when fed and neither switched open nor fuse-tripped
          const part = partsById.get(partId);
          const interruption = isBranchInterrupted(part, spec, trippedFuseSet);
          if (combinedIn && !interruption.interrupted) {
            const prevOut = outputEnvelopeByKey.get(outKey);
            if (
              !prevOut ||
              prevOut.minV !== combinedIn.minV ||
              prevOut.maxV !== combinedIn.maxV
            ) {
              outputEnvelopeByKey.set(outKey, combinedIn);
              changed = true;
            }
          }
        } else if (
          spec.componentType === "motor-driver" &&
          !outIface.interfaceId.includes("bec")
        ) {
          // Unregulated motor-driver output stages forward upstream VM bus voltage when energized
          if (motorSupplyIn) {
            const prevOut = outputEnvelopeByKey.get(outKey);
            if (
              !prevOut ||
              prevOut.minV !== motorSupplyIn.minV ||
              prevOut.maxV !== motorSupplyIn.maxV
            ) {
              outputEnvelopeByKey.set(outKey, {
                ...motorSupplyIn,
                isRegulated: false,
              });
              changed = true;
            }
          }
        } else {
          // Regulator, BEC, or Controller regulated logic rail
          // Note: only produces downstream rail if incoming power is fed (or if standalone source without power-input interface)
          const requiresInput = spec.interfaces.some((i) => i.role === "power-input");
          if (requiresInput && !combinedIn) continue;

          const outV = getInterfaceVoltageBounds(spec, outIface);
          const minV = outV?.minV ?? outV?.nominalV;
          const maxV = outV?.maxV ?? outV?.nominalV;
          if (minV !== undefined && maxV !== undefined) {
            const regEnv: VoltageEnvelope = {
              minV,
              maxV,
              nominalV: outV?.nominalV,
              isRegulated:
                isRegulatorComponent(spec) ||
                spec.componentType === "controller" ||
                outIface.interfaceId.includes("bec"),
              provenance: outIface.provenance,
            };
            const prevOut = outputEnvelopeByKey.get(outKey);
            if (!prevOut || prevOut.minV !== regEnv.minV || prevOut.maxV !== regEnv.maxV) {
              outputEnvelopeByKey.set(outKey, regEnv);
              changed = true;
            }
          }
        }
      }
    }

    if (!changed) break;
  }

  // Evaluate pass-through / regulator constraints + end-to-end propagated consumer voltage faults
  for (const [partId, spec] of specsByPartId.entries()) {
    const part = partsById.get(partId)!;
    const incoming = incomingPowerByTargetPart.get(partId) ?? [];
    const inEnv = inputEnvelopeByPartId.get(partId);

    // Emit switch-open / fuse-tripped interruption diagnostics on series protection/control components
    const interruption = isBranchInterrupted(part, spec, trippedFuseSet);
    if (interruption.reason === "switch-open") {
      const outIface = spec.interfaces.find((i) => i.role === "power-output");
      pushDiag({
        id: `pwr-switch-open-${partId}`,
        severity: "warning",
        code: "switch-open",
        title: `Power switch ${part.name} is OPEN`,
        reason: `${part.name} is currently open, interrupting downstream power delivery until closed.`,
        partId,
        interfaceId: outIface?.interfaceId,
        pinId: outIface?.pinIds[0],
        conditionEvaluated: "Evaluated switchClosed hardware state during power propagation.",
        correctiveAction: `Close ${part.name} to energize downstream branch loads.`,
        provenance: spec.provenance,
      });
    } else if (interruption.reason === "fuse-tripped") {
      const outIface = spec.interfaces.find((i) => i.role === "power-output");
      pushDiag({
        id: `pwr-fuse-tripped-${partId}`,
        severity: "error",
        code: "fuse-tripped",
        title: `Fuse ${part.name} has TRIPPED`,
        reason: `${part.name} tripped due to overcurrent and has isolated all downstream loads on this branch.`,
        partId,
        interfaceId: outIface?.interfaceId,
        pinId: outIface?.pinIds[0],
        conditionEvaluated: "Evaluated fuse state vs downstream overcurrent trip status.",
        correctiveAction: `Reduce branch current below fuse rating and reset ${part.name}.`,
        provenance: spec.provenance,
      });
    }

    // Check regulators & pass-throughs that have outgoing consumers but NO live upstream supply
    const hasOutConsumers = spec.interfaces.some(
      (i) =>
        (i.role === "power-output" || i.role === "power-bidirectional") &&
        (outgoingPowerBySourceKey.get(`${partId}:${i.interfaceId}`)?.length ?? 0) > 0
    );
    const powerInputIfaces = spec.interfaces.filter((i) => i.role === "power-input");
    const requiresIn = powerInputIfaces.length > 0;
    const hasMotorOutConsumers =
      spec.componentType === "motor-driver" &&
      spec.interfaces.some(
        (i) =>
          (i.role === "power-output" || i.role === "power-bidirectional") &&
          !i.interfaceId.includes("bec") &&
          (outgoingPowerBySourceKey.get(`${partId}:${i.interfaceId}`)?.length ?? 0) > 0
      );
    const motorInputs =
      spec.componentType === "motor-driver"
        ? resolveMotorSupplyInputInterfaces(spec)
        : powerInputIfaces;
    const missingMotorSupply =
      hasMotorOutConsumers &&
      motorInputs.length > 0 &&
      !motorInputs.some((i) => inputEnvelopeByKey.has(`${partId}:${i.interfaceId}`));
    if (
      spec.componentType !== "battery" &&
      requiresIn &&
      hasOutConsumers &&
      (!inEnv || missingMotorSupply)
    ) {
      const inIface = missingMotorSupply ? motorInputs[0] : powerInputIfaces[0];
      pushDiag({
        id: `pwr-nosource-${partId}`,
        severity: "warning",
        code: "missing-upstream-source",
        title: `${part.name} power branch is unfed`,
        reason: `${part.name} supplies downstream loads without an active upstream power source (battery/bus) feeding its input.`,
        partId,
        interfaceId: inIface?.interfaceId,
        pinId: inIface?.pinIds[0],
        conditionEvaluated: "Traced energized upstream power path from battery/source to distribution node.",
        correctiveAction: `Wire a compatible battery or live power rail into ${part.name}'s input terminal.`,
        provenance: spec.provenance,
      });
    }

    // Regulator input / topology checks (Buck dropout, Boost polarity, Linear dropout)
    if (isRegulatorComponent(spec) && inEnv) {
      const drv = spec.driverOrRegulatorSpec;
      const role = drv?.powerRole;
      const inIface = powerInputIfaces.find((i) =>
        inputEnvelopeByKey.has(`${partId}:${i.interfaceId}`)
      ) ?? powerInputIfaces[0];
      const regInEnv =
        (inIface ? inputEnvelopeByKey.get(`${partId}:${inIface.interfaceId}`) : undefined) ??
        inEnv;
      const outNomV =
        spec.interfaces.find((i) => i.role === "power-output")?.voltageSpec?.nominalV ??
        drv?.outputVoltageRangeV?.minV;
      const dropout = drv?.dropoutVoltageV;

      if (role === "boost" && outNomV !== undefined && regInEnv.maxV > outNomV + 0.1) {
        pushDiag({
          id: `pwr-boost-overvin-${partId}`,
          severity: "error",
          code: "buck-boost-polarity-fault",
          title: `Boost converter ${part.name} input exceeds target ${outNomV}V`,
          reason: `Upstream input reaches ${regInEnv.maxV.toFixed(1)}V, above ${part.name}'s boosted output setpoint (${outNomV.toFixed(1)}V); a standard step-up converter cannot regulate downward.`,
          partId,
          interfaceId: inIface?.interfaceId,
          connectionId: incoming[0]?.id,
          conditionEvaluated: "Checked boost converter Vin_max vs Vout_nominal.",
          correctiveAction: "Select a buck/buck-boost converter or lower upstream supply voltage.",
          provenance: spec.provenance,
        });
      }

      const regInMaxV = drv?.inputVoltageRangeV?.maxV ?? inIface?.voltageSpec?.maxV;
      if (regInMaxV !== undefined && regInEnv.maxV > regInMaxV + 0.05) {
        pushDiag({
          id: `pwr-reg-overvin-${partId}`,
          severity: "error",
          code: "regulator-input-out-of-range",
          title: `${part.name} input exceeds ${regInMaxV.toFixed(1)}V maximum`,
          reason: `Upstream input reaches ${regInEnv.maxV.toFixed(1)}V, exceeding ${part.name}'s maximum rated input (${regInMaxV.toFixed(1)}V).`,
          partId,
          interfaceId: inIface?.interfaceId,
          connectionId: incoming[0]?.id,
          conditionEvaluated: "Evaluated regulator inputVoltageRangeV.maxV against upstream Vin_max.",
          correctiveAction: "Use a lower-voltage battery/rail or higher-voltage regulator.",
          provenance: spec.provenance,
        });
      }

      const regInMinV = drv?.inputVoltageRangeV?.minV ?? inIface?.voltageSpec?.minV;
      if (
        (role === "buck" || role === "linear") &&
        outNomV !== undefined &&
        dropout !== undefined
      ) {
        const reqMinV = outNomV + dropout;
        if (regInEnv.maxV < reqMinV - 0.05) {
          pushDiag({
            id: `pwr-dropout-err-${partId}`,
            severity: "error",
            code: "regulator-input-out-of-range",
            title: `${part.name} below minimum dropout voltage`,
            reason: `Upstream supply reaches only ${regInEnv.maxV.toFixed(1)}V, below minimum ${reqMinV.toFixed(1)}V needed for ${outNomV.toFixed(1)}V regulation (${dropout.toFixed(1)}V dropout).`,
            partId,
            interfaceId: inIface?.interfaceId,
            connectionId: incoming[0]?.id,
            conditionEvaluated: "Evaluated Vout + dropoutVoltageV against upstream Vin_max.",
            correctiveAction: "Use a higher cell-count battery, boost converter, or LDO regulator.",
            provenance: spec.provenance,
          });
        } else if (regInEnv.minV < reqMinV - 0.05) {
          pushDiag({
            id: `pwr-dropout-warn-${partId}`,
            severity: "warning",
            code: "regulator-input-out-of-range",
            title: `${part.name} approaches dropout under low battery`,
            reason: `Upstream minimum (${regInEnv.minV.toFixed(1)}V) drops below ${reqMinV.toFixed(1)}V regulation threshold (${outNomV.toFixed(1)}V + ${dropout.toFixed(1)}V dropout). Output may sag when battery discharges.`,
            partId,
            interfaceId: inIface?.interfaceId,
            connectionId: incoming[0]?.id,
            conditionEvaluated: "Evaluated Vout + dropoutVoltageV against upstream Vin_min.",
            correctiveAction: "Keep battery voltage above cutoff or use buck-boost regulation.",
            provenance: spec.provenance,
          });
        }
      }
      if (regInMinV !== undefined && regInEnv.maxV < regInMinV - 0.05) {
        pushDiag({
          id: `pwr-reg-undervin-${partId}`,
          severity: "error",
          code: "regulator-input-out-of-range",
          title: `${part.name} below minimum input voltage`,
          reason: `Upstream supply reaches only ${regInEnv.maxV.toFixed(1)}V, below ${part.name}'s minimum input (${regInMinV.toFixed(1)}V).`,
          partId,
          interfaceId: inIface?.interfaceId,
          connectionId: incoming[0]?.id,
          conditionEvaluated: "Evaluated regulator inputVoltageRangeV.minV against upstream Vin_max.",
          correctiveAction: "Use a higher-voltage battery/rail within regulator input limits.",
          provenance: spec.provenance,
        });
      }
    }

    // Check propagated source-to-consumer overvoltage/undervoltage across pass-through chains per power-input interface
    if (inEnv && !isPassThroughComponent(spec)) {
      const multiInput = powerInputIfaces.length > 1;
      for (const inIface of powerInputIfaces) {
        const ifaceInEnv = inputEnvelopeByKey.get(`${partId}:${inIface.interfaceId}`);
        if (!ifaceInEnv) continue;
        const ifaceIncoming = incoming.filter((c) => c.targetInterfaceId === inIface.interfaceId);
        const targetRange = getInterfaceVoltageBounds(spec, inIface);
        const dstMin = targetRange?.minV ?? targetRange?.nominalV;
        const dstMax = targetRange?.maxV ?? targetRange?.nominalV;
        const idSuffix = multiInput ? `-${inIface.interfaceId}` : "";

        // Flag pass-through & unregulated motor-driver propagated voltage faults
        const cameViaUnregulatedFeed = ifaceIncoming.some((c) => {
          const upSpec = specsByPartId.get(c.sourcePartId);
          if (!upSpec) return false;
          if (isPassThroughComponent(upSpec)) return true;
          return (
            upSpec.componentType === "motor-driver" &&
            !c.sourceInterfaceId.includes("bec")
          );
        });

        if (cameViaUnregulatedFeed && dstMax !== undefined && dstMin !== undefined) {
          if (ifaceInEnv.maxV > dstMax + 0.05) {
            pushDiag({
              id: `pwr-pt-ov-${partId}${idSuffix}`,
              severity: "error",
              code: "pass-through-overvoltage",
              title: `Propagated overvoltage reaches ${part.name}`,
              reason: `Energized upstream power path reaches ${ifaceInEnv.maxV.toFixed(1)}V through pass-through distribution, exceeding ${part.name} (${inIface.name}) max rating (${dstMax.toFixed(1)}V).`,
              partId,
              interfaceId: inIface.interfaceId,
              pinId: inIface.pinIds[0],
              connectionId: ifaceIncoming[0]?.id,
              conditionEvaluated: "Propagated true upstream source voltage through pass-through PDB/switch/fuse nodes.",
              correctiveAction: `Insert a buck converter or voltage regulator before ${part.name}.`,
              provenance: ifaceInEnv.provenance,
            });
          } else if (ifaceInEnv.maxV < dstMin - 0.05) {
            pushDiag({
              id: `pwr-pt-uv-${partId}${idSuffix}`,
              severity: "error",
              code: "voltage-mismatch",
              title: `Propagated undervoltage on ${part.name}`,
              reason: `Energized upstream power path reaches only ${ifaceInEnv.maxV.toFixed(1)}V through pass-through distribution, below ${part.name} (${inIface.name}) minimum (${dstMin.toFixed(1)}V).`,
              partId,
              interfaceId: inIface.interfaceId,
              pinId: inIface.pinIds[0],
              connectionId: ifaceIncoming[0]?.id,
              conditionEvaluated: "Propagated upstream source voltage through pass-through nodes vs consumer minV.",
              correctiveAction: "Use a boost converter or higher-voltage supply rail.",
              provenance: ifaceInEnv.provenance,
            });
          } else if (ifaceInEnv.minV < dstMin - 0.05) {
            pushDiag({
              id: `pwr-pt-uv-sag-${partId}${idSuffix}`,
              severity: "warning",
              code: "voltage-mismatch",
              title: `Propagated undervoltage sag risk on ${part.name}`,
              reason: `Upstream minimum voltage (${ifaceInEnv.minV.toFixed(1)}V) drops below ${part.name} (${inIface.name}) minimum rating (${dstMin.toFixed(1)}V) under discharge.`,
              partId,
              interfaceId: inIface.interfaceId,
              pinId: inIface.pinIds[0],
              connectionId: ifaceIncoming[0]?.id,
              conditionEvaluated: "Propagated upstream minV through pass-through nodes vs consumer minV.",
              correctiveAction: "Ensure battery cutoff stays above load minimum or add a buck-boost regulator.",
              provenance: ifaceInEnv.provenance,
            });
          }
        }
      }
    }
  }

  // End-to-End Current Sizing & Voltage Safety Chain Validation:
  // batteryMaxSafeCurrentA (Ah * C-rating) > controller/ESC burst & continuous limits > motor peak/stall current
  const batteryAggregatedDemandA = new Map<
    string,
    {
      motorStallSumA: number;
      escBurstMaxA: number;
      escContSumA: number;
      largestEscPartId?: string;
    }
  >();

  for (const [drvPartId, drvSpec] of specsByPartId.entries()) {
    if (drvSpec.componentType !== "motor-driver") continue;
    const drvPart = partsById.get(drvPartId);
    if (!drvPart) continue;

    const drvDomain = drvSpec.driverOrRegulatorSpec;
    const drvOutIfaces = drvSpec.interfaces.filter(
      (i) => i.role === "power-output" || i.role === "power-bidirectional"
    );
    const primaryOutIf = drvOutIfaces[0];
    const driverContA =
      drvDomain?.continuousCurrentPerChannelA ??
      primaryOutIf?.currentSpec?.maxContinuousA;
    const driverBurstA =
      drvDomain?.peakCurrentA ??
      primaryOutIf?.currentSpec?.peakOrStallA ??
      driverContA;

    const drvPowerInputs = drvSpec.interfaces.filter((i) => i.role === "power-input");
    const drvMotorInputs = resolveMotorSupplyInputInterfaces(drvSpec);
    const drvMotorInputSet = new Set(drvMotorInputs.map((i) => i.interfaceId));
    const multiDrvIn = drvPowerInputs.length > 1;
    for (const drvInIface of drvPowerInputs) {
      const drvInEnv = inputEnvelopeByKey.get(`${drvPartId}:${drvInIface.interfaceId}`);
      if (!drvInEnv) continue;
      const isMotorSupply = drvMotorInputSet.has(drvInIface.interfaceId);
      const drvInMinV =
        drvInIface.voltageSpec?.minV ??
        (isMotorSupply ? drvDomain?.inputVoltageRangeV?.minV : undefined);
      const drvInMaxV =
        drvInIface.voltageSpec?.maxV ??
        (isMotorSupply ? drvDomain?.inputVoltageRangeV?.maxV : undefined);
      const idSuffix = multiDrvIn ? `-${drvInIface.interfaceId}` : "";
      if (drvInMaxV !== undefined && drvInEnv.maxV > drvInMaxV + 0.05) {
        pushDiag({
          id: `pwr-chain-esc-ov-${drvPartId}${idSuffix}`,
          severity: "error",
          code: "voltage-mismatch",
          title: `Supply voltage exceeds ${drvPart.name} rating`,
          reason: `Upstream supply reaches ${drvInEnv.maxV.toFixed(1)}V, above ${drvPart.name} (${drvInIface.name}) input ceiling (${drvInMaxV.toFixed(1)}V).`,
          partId: drvPartId,
          interfaceId: drvInIface.interfaceId,
          conditionEvaluated: "Validated Battery -> ESC voltage rating compatibility.",
          correctiveAction: `Use a lower-voltage battery or higher-voltage motor controller/ESC.`,
          provenance: drvSpec.provenance,
        });
      } else if (drvInMinV !== undefined && drvInEnv.maxV < drvInMinV - 0.05) {
        pushDiag({
          id: `pwr-chain-esc-uv-${drvPartId}${idSuffix}`,
          severity: "warning",
          code: "voltage-mismatch",
          title: `Supply voltage below ${drvPart.name} minimum`,
          reason: `Upstream supply (${drvInEnv.maxV.toFixed(1)}V) is below ${drvPart.name} (${drvInIface.name}) minimum operating voltage (${drvInMinV.toFixed(1)}V); supply >= ${drvInMinV.toFixed(1)}V required.`,
          partId: drvPartId,
          interfaceId: drvInIface.interfaceId,
          conditionEvaluated: "Validated Battery -> ESC minimum operating voltage.",
          correctiveAction: `Provide a supply >= ${drvInMinV.toFixed(1)}V (higher cell-count battery or boost converter).`,
          provenance: drvSpec.provenance,
        });
      }
    }

    let escMotorStallSumA = 0;
    const seenMotorTargets = new Set<string>();
    for (const outIf of drvOutIfaces) {
      const outConns =
        outgoingPowerBySourceKey.get(`${drvPartId}:${outIf.interfaceId}`) ?? [];
      for (const conn of outConns) {
        const motorPart = partsById.get(conn.targetPartId);
        const motorSpec = specsByPartId.get(conn.targetPartId);
        if (!motorPart || !motorSpec || motorSpec.componentType !== "motor") continue;
        // Deduplicate multi-phase bundles (e.g. U/V/W leads) targeting the same motor input
        const motorTargetKey = `${motorPart.id}:${conn.targetInterfaceId}`;
        if (seenMotorTargets.has(motorTargetKey)) continue;
        seenMotorTargets.add(motorTargetKey);

        const mInIf = motorSpec.interfaces.find((i) => i.role === "power-input");
        const motorStallA =
          motorSpec.motorSpec?.stallCurrentA ??
          mInIf?.currentSpec?.peakOrStallA;
        const motorRatedA =
          motorSpec.motorSpec?.ratedCurrentA ??
          mInIf?.currentSpec?.maxContinuousA;

        if (motorStallA !== undefined) {
          escMotorStallSumA += motorStallA;
        }

        const effectiveEscCeilingA = driverBurstA ?? driverContA;
        if (
          effectiveEscCeilingA !== undefined &&
          motorStallA !== undefined &&
          motorStallA > effectiveEscCeilingA + 0.05
        ) {
          pushDiag({
            id: `pwr-chain-esc-stall-${drvPartId}-${motorPart.id}`,
            severity: "warning",
            code: "current-limit-exceeded",
            title: `${drvPart.name} undersized for ${motorPart.name} stall current`,
            reason: `${motorPart.name} stall draw (${motorStallA.toFixed(1)}A) exceeds ${drvPart.name} ${driverBurstA !== undefined ? "burst" : "continuous"} limit (${effectiveEscCeilingA.toFixed(1)}A); minimum ${motorStallA.toFixed(1)}A peak/stall capacity required.`,
            partId: drvPartId,
            relatedPartId: motorPart.id,
            interfaceId: outIf.interfaceId,
            connectionId: conn.id,
            conditionEvaluated: "Checked ESC burst/continuous rating > motor peak/stall current.",
            correctiveAction: `Upgrade ${drvPart.name} to a driver rated for at least ${motorStallA.toFixed(1)}A peak/stall current or add current limiting.`,
            provenance: drvSpec.provenance,
          });
        }
        if (
          driverContA !== undefined &&
          motorRatedA !== undefined &&
          motorRatedA > driverContA + 0.05
        ) {
          pushDiag({
            id: `pwr-chain-esc-cont-${drvPartId}-${motorPart.id}`,
            severity: "warning",
            code: "current-limit-exceeded",
            title: `${motorPart.name} rated current exceeds ${drvPart.name} continuous limit`,
            reason: `${motorPart.name} continuous current (${motorRatedA.toFixed(1)}A) exceeds ${drvPart.name} continuous channel limit (${driverContA.toFixed(1)}A); minimum ${motorRatedA.toFixed(1)}A continuous required.`,
            partId: drvPartId,
            relatedPartId: motorPart.id,
            interfaceId: outIf.interfaceId,
            connectionId: conn.id,
            conditionEvaluated: "Checked ESC continuous channel rating >= motor continuous current.",
            correctiveAction: `Upgrade ${drvPart.name} to at least ${motorRatedA.toFixed(1)}A continuous per channel or reduce sustained drive load.`,
            provenance: drvSpec.provenance,
          });
        }
      }
    }

    // Roll ESC & motor peak demand up to upstream battery source(s)
    const upstreamIds = upstreamSourceIdsByPartId.get(drvPartId);
    if (upstreamIds) {
      for (const upId of upstreamIds) {
        const upSpec = specsByPartId.get(upId);
        if (upSpec?.componentType !== "battery") continue;
        const agg = batteryAggregatedDemandA.get(upId) ?? {
          motorStallSumA: 0,
          escBurstMaxA: 0,
          escContSumA: 0,
        };
        agg.motorStallSumA += escMotorStallSumA;
        if ((driverBurstA ?? 0) > agg.escBurstMaxA) {
          agg.escBurstMaxA = driverBurstA ?? 0;
          agg.largestEscPartId = drvPartId;
        }
        agg.escContSumA += driverContA ?? 0;
        batteryAggregatedDemandA.set(upId, agg);
      }
    }
  }

  for (const [batPartId, batSpec] of specsByPartId.entries()) {
    if (batSpec.componentType !== "battery") continue;
    const batPart = partsById.get(batPartId);
    if (!batPart) continue;
    const batteryMaxSafeA = resolveBatteryMaxSafeCurrentA(batPart, batSpec);
    if (batteryMaxSafeA === undefined || batteryMaxSafeA <= 0) continue;

    const demand = batteryAggregatedDemandA.get(batPartId);
    if (!demand) continue;

    // Check batteryMaxSafeA against downstream motor stall sum (if motors wired) and ESC burst ceiling
    const peakRequiredA =
      demand.motorStallSumA > 0 ? demand.motorStallSumA : demand.escBurstMaxA;

    if (peakRequiredA > batteryMaxSafeA + 0.05) {
      pushDiag({
        id: `pwr-chain-batt-sizing-${batPartId}`,
        severity: "warning",
        code: "current-limit-exceeded",
        title: `${batPart.name} discharge limit (${batteryMaxSafeA.toFixed(1)}A) below peak chain demand`,
        reason: `Combined downstream drivetrain demand (${peakRequiredA.toFixed(1)}A) exceeds ${batPart.name} safe continuous discharge rating (${batteryMaxSafeA.toFixed(1)}A).`,
        partId: batPartId,
        relatedPartId: demand.largestEscPartId,
        conditionEvaluated: "Checked Battery safe discharge current (Ah * C-rating) > downstream ESC/motor peak demand.",
        correctiveAction: `Upgrade to a higher capacity or higher C-rate battery pack rated above ${peakRequiredA.toFixed(1)}A.`,
        provenance: batSpec.provenance,
      });
    } else if (
      demand.escBurstMaxA > batteryMaxSafeA + 0.05 &&
      demand.motorStallSumA > 0
    ) {
      pushDiag({
        id: `pwr-chain-batt-esc-${batPartId}`,
        severity: "warning",
        code: "current-limit-exceeded",
        title: `ESC burst rating exceeds ${batPart.name} safe discharge ceiling`,
        reason: `Connected ESC burst rating (${demand.escBurstMaxA.toFixed(1)}A) exceeds ${batPart.name} safe continuous rating (${batteryMaxSafeA.toFixed(1)}A); stalled surges may trip battery limits.`,
        partId: batPartId,
        relatedPartId: demand.largestEscPartId,
        conditionEvaluated: "Checked Battery max safe current > ESC burst rating > motor stall current.",
        correctiveAction: `Use a higher C-rate pack or lower current limit on the motor controller.`,
        provenance: batSpec.provenance,
      });
    }
  }

  // Backward recursive load aggregation without fabricating unknown loads!
  // Returns { knownA, hasUnknown } drawn from `partId:ifaceId` outgoing rail.
  const computeRailLoad = (
    sourcePartId: string,
    sourceInterfaceId: string,
    visitedEdges: Set<string>
  ): {
    knownLoadA: number;
    hasUnknownLoad: boolean;
    consumerPartIds: string[];
    groundVerified: boolean;
  } => {
    const outConns =
      outgoingPowerBySourceKey.get(`${sourcePartId}:${sourceInterfaceId}`) ?? [];
    const srcGroundSet = getGroundGroup(sourcePartId);

    let knownLoadA = 0;
    let hasUnknownLoad = false;
    const consumerPartIds: string[] = [];
    let groundVerified = outConns.length > 0;
    const seenTargetBundles = new Set<string>();

    for (const conn of outConns) {
      if (visitedEdges.has(conn.id)) continue;
      visitedEdges.add(conn.id);

      const dstSpec = specsByPartId.get(conn.targetPartId);
      const dstIface = dstSpec?.interfaces.find(
        (i) => i.interfaceId === conn.targetInterfaceId
      );
      if (!dstSpec || !dstIface) continue;

      if (!consumerPartIds.includes(conn.targetPartId)) {
        consumerPartIds.push(conn.targetPartId);
      }

      // Ground continuity check if target carries a GND interface
      const dstHasGnd = dstSpec.interfaces.some((i) => i.role === "ground");
      if (dstHasGnd && !srcGroundSet.has(conn.targetPartId)) {
        groundVerified = false;
      }

      // Aggregate multi-pin parallel/3-phase bundles (e.g. U/V/W) to the same interface once
      const bundleKey = `${conn.targetPartId}:${conn.targetInterfaceId}`;
      if (seenTargetBundles.has(bundleKey)) {
        continue;
      }
      seenTargetBundles.add(bundleKey);

      if (isPassThroughComponent(dstSpec)) {
        const dstPart = partsById.get(conn.targetPartId);
        if (isBranchInterrupted(dstPart, dstSpec, trippedFuseSet).interrupted) {
          // Open switch or tripped fuse interrupts circuit: zero downstream current drawn
          continue;
        }
        // Recurse through PDB/switch/fuse downstream outputs
        const outIfaces = dstSpec.interfaces.filter(
          (i) => i.role === "power-output" || i.role === "power-bidirectional"
        );
        if (outIfaces.length === 0) {
          hasUnknownLoad = true;
        } else {
          for (const outIf of outIfaces) {
            const sub = computeRailLoad(conn.targetPartId, outIf.interfaceId, visitedEdges);
            knownLoadA += sub.knownLoadA;
            if (sub.hasUnknownLoad) hasUnknownLoad = true;
            if (!sub.groundVerified) groundVerified = false;
            for (const cid of sub.consumerPartIds) {
              if (!consumerPartIds.includes(cid)) consumerPartIds.push(cid);
            }
          }
        }
      } else if (isRegulatorComponent(dstSpec)) {
        // Aggregate regulator outputs & transform to regulator input current ONLY when efficiency / rule exists cleanly
        const drv = dstSpec.driverOrRegulatorSpec;
        const outIfaces = dstSpec.interfaces.filter((i) => i.role === "power-output");
        let regOutA = 0;
        let regOutUnknown = false;
        let regOutNomV = drv?.outputVoltageRangeV?.minV;

        for (const outIf of outIfaces) {
          if (outIf.voltageSpec?.nominalV !== undefined) {
            regOutNomV = outIf.voltageSpec.nominalV;
          }
          const sub = computeRailLoad(conn.targetPartId, outIf.interfaceId, visitedEdges);
          regOutA += sub.knownLoadA;
          if (sub.hasUnknownLoad) regOutUnknown = true;
          if (!sub.groundVerified) groundVerified = false;
          for (const cid of sub.consumerPartIds) {
            if (!consumerPartIds.includes(cid)) consumerPartIds.push(cid);
          }
        }

        const inEnv = inputEnvelopeByPartId.get(conn.targetPartId);
        const vinNom = inEnv?.nominalV ?? (inEnv ? (inEnv.minV + inEnv.maxV) / 2 : undefined);
        const quiescent = drv?.quiescentCurrentA ?? 0;

        if (regOutUnknown) hasUnknownLoad = true;

        if (drv?.powerRole === "linear") {
          knownLoadA += regOutA + quiescent;
        } else if (
          drv?.efficiency !== undefined &&
          drv.efficiency > 0 &&
          vinNom !== undefined &&
          vinNom > 0 &&
          regOutNomV !== undefined
        ) {
          knownLoadA += (regOutNomV * regOutA) / (vinNom * drv.efficiency) + quiescent;
        } else {
          // Cannot reliably scale switching converter input current without Vin + efficiency
          knownLoadA += regOutA;
          hasUnknownLoad = true;
        }
      } else if (dstSpec.componentType === "motor-driver") {
        // Recurse through motor-driver output stages to capture connected motor/actuator current draw
        const drv = dstSpec.driverOrRegulatorSpec;
        const outIfaces = dstSpec.interfaces.filter(
          (i) => i.role === "power-output" || i.role === "power-bidirectional"
        );
        const quiescent = drv?.quiescentCurrentA ?? 0;
        let hasConnectedDownstream = false;
        for (const outIf of outIfaces) {
          const outKey = `${conn.targetPartId}:${outIf.interfaceId}`;
          if ((outgoingPowerBySourceKey.get(outKey)?.length ?? 0) > 0) {
            hasConnectedDownstream = true;
          }
          const sub = computeRailLoad(conn.targetPartId, outIf.interfaceId, visitedEdges);
          knownLoadA += sub.knownLoadA;
          if (sub.hasUnknownLoad) hasUnknownLoad = true;
          if (!sub.groundVerified) groundVerified = false;
          for (const cid of sub.consumerPartIds) {
            if (!consumerPartIds.includes(cid)) consumerPartIds.push(cid);
          }
        }
        knownLoadA += quiescent;
        if (!hasConnectedDownstream) {
          const ownNominal = dstIface.currentSpec?.nominalA;
          if (ownNominal !== undefined) {
            knownLoadA += ownNominal;
          } else if (drv?.quiescentCurrentA === undefined) {
            hasUnknownLoad = true;
          }
        }
      } else {
        // Direct leaf consumer (controller, sensor, motor, servo, actuator)
        const cSpec = dstIface.currentSpec;
        const loadA = cSpec?.nominalA ?? cSpec?.maxContinuousA;
        if (loadA !== undefined) {
          knownLoadA += loadA;
        } else {
          hasUnknownLoad = true;
        }
      }
    }

    return {
      knownLoadA: Number(knownLoadA.toFixed(3)),
      hasUnknownLoad,
      consumerPartIds,
      groundVerified,
    };
  };

  // Build explicit `ElectricalPowerRailSummary` for every active power-output rail
  const rails: ElectricalPowerRailSummary[] = [];
  for (const [key, conns] of outgoingPowerBySourceKey.entries()) {
    if (conns.length === 0) continue;
    const [sourcePartId, sourceInterfaceId] = key.split(":");
    const part = partsById.get(sourcePartId);
    const spec = specsByPartId.get(sourcePartId);
    const iface = spec?.interfaces.find((i) => i.interfaceId === sourceInterfaceId);
    if (!part || !spec || !iface) continue;

    const outputNode: PowerOutputNode = { part, spec, iface };
    const env = outputEnvelopeByKey.get(key);
    const agg = computeRailLoad(sourcePartId, sourceInterfaceId, new Set<string>());
    const maxContA =
      iface.currentSpec?.maxContinuousA ??
      spec.driverOrRegulatorSpec?.continuousCurrentPerChannelA;

    const railOverload = maxContA !== undefined && agg.knownLoadA > maxContA;
    if (railOverload) {
      const code = isRegulatorComponent(spec) ? "regulator-overload" : "rail-current-exceeded";
      pushDiag({
        id: `pwr-rail-load-${sourcePartId}-${sourceInterfaceId}`,
        severity: "warning",
        code,
        title: `${part.name} rail load (${agg.knownLoadA.toFixed(2)}A) exceeds ${maxContA.toFixed(2)}A limit`,
        reason: `Total downstream load on "${iface.name}" is ${agg.knownLoadA.toFixed(2)}A${agg.hasUnknownLoad ? " (plus unverified loads)" : ""}, exceeding continuous limit of ${maxContA.toFixed(2)}A.`,
        partId: sourcePartId,
        interfaceId: sourceInterfaceId,
        connectionId: conns[0].id,
        conditionEvaluated: "Aggregated known downstream power draw (including regulator efficiency scaling) vs rail maxContinuousA.",
        correctiveAction: "Split high-current consumers across another regulator channel, PDB, or higher-rated supply.",
        provenance: iface.provenance,
      });
    }

    const railKind: ElectricalPowerRailSummary["kind"] =
      spec.componentType === "battery"
        ? "source-bus"
        : isPassThroughComponent(spec)
          ? "pass-through-branch"
          : "regulated-rail";

    const hasExternalRailErr = Boolean(
      externalErrorFaults?.some(
        (f) => f.partId === sourcePartId || agg.consumerPartIds.includes(f.partId)
      )
    );
    const hasRailErr =
      hasExternalRailErr ||
      diagnostics.some(
        (d) =>
          d.severity === "error" &&
          (d.partId === sourcePartId || agg.consumerPartIds.includes(d.partId ?? ""))
      );
    const hasRailWarn = railOverload || !agg.groundVerified || !env;

    rails.push({
      railId: key,
      label: `${env?.nominalV !== undefined ? `${env.nominalV}V ` : ""}${getPowerRoleLabel(spec)} (${outputNode.part.name})`,
      kind: railKind,
      sourcePartId,
      sourceInterfaceId,
      voltageV: env
        ? { nominalV: env.nominalV, minV: env.minV, maxV: env.maxV }
        : iface.voltageSpec
          ? {
              nominalV: iface.voltageSpec.nominalV,
              minV: iface.voltageSpec.minV,
              maxV: iface.voltageSpec.maxV,
            }
          : undefined,
      maxContinuousCurrentA: maxContA,
      totalKnownLoadA: agg.knownLoadA,
      hasUnknownLoadCurrent: agg.hasUnknownLoad,
      consumerPartIds: agg.consumerPartIds,
      groundVerified: agg.groundVerified,
      status: hasRailErr
        ? "error"
        : hasRailWarn
          ? "warning"
          : env
            ? "healthy"
            : "unknown",
    });
  }

  // Propagate upstream error faults downstream along power edges so downstream consumers reflect faulted rails
  const faultOriginReasonByPartId = new Map<string, string>();
  const faultQueue: string[] = [];
  const seedPartFault = (partId: string, title: string) => {
    if (!faultOriginReasonByPartId.has(partId)) {
      faultOriginReasonByPartId.set(partId, title);
      faultQueue.push(partId);
    }
  };
  for (const d of diagnostics) {
    if (d.severity !== "error" || !d.partId) continue;
    seedPartFault(d.partId, d.title);
  }
  for (const ext of externalErrorFaults) {
    seedPartFault(ext.partId, ext.title);
  }
  while (faultQueue.length > 0) {
    const faultNodeId = faultQueue.shift()!;
    const reason = faultOriginReasonByPartId.get(faultNodeId)!;
    const faultSpec = specsByPartId.get(faultNodeId);
    if (!faultSpec) continue;
    for (const outIf of faultSpec.interfaces) {
      if (outIf.role !== "power-output" && outIf.role !== "power-bidirectional") continue;
      const outConns =
        outgoingPowerBySourceKey.get(`${faultNodeId}:${outIf.interfaceId}`) ?? [];
      for (const conn of outConns) {
        if (!faultOriginReasonByPartId.has(conn.targetPartId)) {
          faultOriginReasonByPartId.set(
            conn.targetPartId,
            `Upstream power fault: ${reason}`
          );
          faultQueue.push(conn.targetPartId);
        }
      }
    }
  }

  const externalFaultTitleByPartId = new Map<string, string>();
  for (const ext of externalErrorFaults) {
    if (!externalFaultTitleByPartId.has(ext.partId)) {
      externalFaultTitleByPartId.set(ext.partId, ext.title);
    }
  }

  // Build consumer energization & ground-state summary map
  const consumerStates: Record<string, ElectricalPowerRailConsumerState> = {};
  let ungroundedConsumerCount = 0;
  for (const [partId, spec] of specsByPartId.entries()) {
    const incoming = incomingPowerByTargetPart.get(partId) ?? [];
    const env = inputEnvelopeByPartId.get(partId);
    const hasPowerIn = spec.interfaces.some((i) => i.role === "power-input");
    if (!hasPowerIn && incoming.length === 0) continue;

    const srcGroup = getGroundGroup(partId);
    const sourcePartIds = incoming.map((c) => c.sourcePartId);
    const gndRequired = spec.interfaces.some((i) => i.role === "ground");
    const missingGnd =
      gndRequired &&
      sourcePartIds.some((sid) => {
        const upSpec = specsByPartId.get(sid);
        const upHasGnd = upSpec?.interfaces.some((i) => i.role === "ground");
        return upHasGnd && !srcGroup.has(sid);
      });

    if (missingGnd) ungroundedConsumerCount += 1;

    const directFault = diagnostics.find(
      (d) =>
        d.severity === "error" &&
        (d.partId === partId || d.relatedPartId === partId)
    );
    const directExternalFault = externalFaultTitleByPartId.get(partId);
    const upstreamFaultReason = faultOriginReasonByPartId.get(partId);
    const hasPathFault = Boolean(
      directFault || directExternalFault || upstreamFaultReason
    );

    consumerStates[partId] = {
      partId,
      energized: Boolean(env),
      upstreamRailIds: incoming.map(
        (c) => `${c.sourcePartId}:${c.sourceInterfaceId}`
      ),
      deliveredVoltageV: env
        ? { nominalV: env.nominalV, minV: env.minV, maxV: env.maxV }
        : undefined,
      hasMissingGround: missingGnd,
      hasPathFault,
      pathFaultReason:
        directFault?.title ?? directExternalFault ?? upstreamFaultReason,
    };
  }

  return {
    analysis: {
      rails,
      consumerStates,
      powerPathsCount: powerConns.length,
      ungroundedConsumerCount,
    },
    diagnostics,
  };
}
