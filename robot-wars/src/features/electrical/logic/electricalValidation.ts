import type { RobotPart } from "../../robot-builder/types/robot.types";
import type {
  ElectricalCompatibilityResult,
  ElectricalConnection,
  ElectricalDiagnostic,
  ElectricalValidationReport,
} from "../types/electrical.types";
import { resolvePartElectricalSpec } from "./electricalComponentAdapters";
import {
  evaluateElectricalCompatibility,
  resolveDirectedPowerEndpoints,
} from "./electricalCompatibility";
import { analyzePowerDistribution } from "./powerDistributionAnalysis";

const SHARED_BUS_PROTOCOLS = new Set(["i2c", "spi", "can"]);

/**
- Validates electrical components and logical `ElectricalConnection` graphs across the robot assembly.
- Returns structured diagnostics distinguishing errors, warnings, info, and unknown states.
 */
export function validateElectricalAssembly(params: {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly trippedFuseIds?: readonly string[];
}): ElectricalValidationReport {
  const { parts, electricalConnections, trippedFuseIds } = params;
  const diagnostics: ElectricalDiagnostic[] = [];
  const connectionResults: Record<string, ElectricalCompatibilityResult> = {};

  const partsById = new Map(parts.map((p) => [p.id, p]));
  const specsByPartId = new Map(
    parts.map((p) => [p.id, resolvePartElectricalSpec(p)])
  );

  // 1. Check installed electrical components for incomplete specifications
  for (const part of parts) {
    const spec = specsByPartId.get(part.id);
    if (!spec) continue;

    if (spec.unknownFields.length > 0 && spec.provenance.method === "unknown") {
      diagnostics.push({
        id: `elec-missing-spec-${part.id}`,
        severity: "unknown",
        code: "missing-electrical-spec",
        title: `Missing electrical specs on ${part.name}`,
        reason: `${part.name} has unspecified fields: ${spec.unknownFields.join(", ")}.`,
        partId: part.id,
        conditionEvaluated: "Checked ElectricalComponentSpec unknownFields and provenance.",
        correctiveAction: "Assign verified datasheet or user-supplied electrical parameters.",
        provenance: spec.provenance,
      });
    }
  }

  // Track duplicate endpoints and active multi-driver output pins
  const seenSignatures = new Set<string>();
  const targetDriversCount = new Map<string, number>();
  const multiDrivenPinKeys = new Set<string>();

  for (const conn of electricalConnections) {
    const srcPart = partsById.get(conn.sourcePartId);
    const dstPart = partsById.get(conn.targetPartId);

    if (!srcPart || !dstPart) {
      diagnostics.push({
        id: `elec-missing-part-${conn.id}`,
        severity: "error",
        code: "missing-component",
        title: "Electrical connection references missing component",
        reason: `Connection "${conn.id}" references ${!srcPart ? conn.sourcePartId : conn.targetPartId}, which is not in the assembly.`,
        partId: !srcPart ? conn.targetPartId : conn.sourcePartId,
        relatedPartId: !srcPart ? conn.sourcePartId : conn.targetPartId,
        connectionId: conn.id,
        conditionEvaluated: "Verified sourcePartId and targetPartId resolve in assembly parts.",
        correctiveAction: "Remove dangling electrical connection or restore deleted component.",
        provenance: conn.provenance,
      });
      continue;
    }

    const srcSpec = specsByPartId.get(srcPart.id);
    const dstSpec = specsByPartId.get(dstPart.id);
    if (!srcSpec || !dstSpec) {
      diagnostics.push({
        id: `elec-nospec-${conn.id}`,
        severity: "error",
        code: "missing-electrical-spec",
        title: "Wired component lacks electrical specification",
        reason: `${!srcSpec ? srcPart.name : dstPart.name} has no ElectricalComponentSpec assigned.`,
        partId: !srcSpec ? srcPart.id : dstPart.id,
        relatedPartId: !srcSpec ? dstPart.id : srcPart.id,
        connectionId: conn.id,
        conditionEvaluated: "Resolved ElectricalComponentSpec on wired components.",
        correctiveAction: "Assign an ElectricalComponentSpec before connecting interfaces.",
        provenance: conn.provenance,
      });
      continue;
    }

    const srcIface = srcSpec.interfaces.find(
      (i) => i.interfaceId === conn.sourceInterfaceId
    );
    const dstIface = dstSpec.interfaces.find(
      (i) => i.interfaceId === conn.targetInterfaceId
    );

    if (!srcIface || !dstIface) {
      diagnostics.push({
        id: `elec-bad-iface-${conn.id}`,
        severity: "error",
        code: "missing-interface",
        title: "Invalid electrical interface reference",
        reason: `Connection "${conn.id}" references missing interface "${!srcIface ? conn.sourceInterfaceId : conn.targetInterfaceId}" on ${!srcIface ? srcPart.name : dstPart.name}.`,
        partId: !srcIface ? srcPart.id : dstPart.id,
        interfaceId: !srcIface ? conn.sourceInterfaceId : conn.targetInterfaceId,
        connectionId: conn.id,
        conditionEvaluated: "Verified sourceInterfaceId and targetInterfaceId exist on component interfaces.",
        correctiveAction: "Reconnect using a valid component interface ID.",
        provenance: conn.provenance,
      });
      continue;
    }

    if (
      conn.sourcePartId === conn.targetPartId &&
      conn.sourceInterfaceId === conn.targetInterfaceId &&
      conn.sourcePinId === conn.targetPinId
    ) {
      diagnostics.push({
        id: `elec-self-${conn.id}`,
        severity: "error",
        code: "self-connection",
        title: "Self-loop electrical connection",
        reason: `Interface "${srcIface.name}" on ${srcPart.name} cannot connect to itself.`,
        partId: srcPart.id,
        interfaceId: srcIface.interfaceId,
        pinId: conn.sourcePinId,
        connectionId: conn.id,
        conditionEvaluated: "Checked whether source and target endpoint IDs are identical.",
        correctiveAction: "Remove redundant self-connection.",
        provenance: conn.provenance,
      });
      continue;
    }

    const srcPin = conn.sourcePinId
      ? srcSpec.pins.find((p) => p.pinId === conn.sourcePinId)
      : srcIface.pinIds.length === 1
        ? srcSpec.pins.find((p) => p.pinId === srcIface.pinIds[0])
        : undefined;
    const dstPin = conn.targetPinId
      ? dstSpec.pins.find((p) => p.pinId === conn.targetPinId)
      : dstIface.pinIds.length === 1
        ? dstSpec.pins.find((p) => p.pinId === dstIface.pinIds[0])
        : undefined;

    if (conn.sourcePinId && !srcPin) {
      diagnostics.push({
        id: `elec-bad-srcpin-${conn.id}`,
        severity: "error",
        code: "missing-pin",
        title: "Missing source pin definition",
        reason: `Source pin "${conn.sourcePinId}" was not found on ${srcPart.name}.`,
        partId: srcPart.id,
        interfaceId: srcIface.interfaceId,
        pinId: conn.sourcePinId,
        connectionId: conn.id,
        conditionEvaluated: "Looked up sourcePinId in component pins list.",
        correctiveAction: "Select a valid source pin.",
        provenance: conn.provenance,
      });
      continue;
    }
    if (conn.targetPinId && !dstPin) {
      diagnostics.push({
        id: `elec-bad-dstpin-${conn.id}`,
        severity: "error",
        code: "missing-pin",
        title: "Missing destination pin definition",
        reason: `Destination pin "${conn.targetPinId}" was not found on ${dstPart.name}.`,
        partId: dstPart.id,
        interfaceId: dstIface.interfaceId,
        pinId: conn.targetPinId,
        connectionId: conn.id,
        conditionEvaluated: "Looked up targetPinId in component pins list.",
        correctiveAction: "Select a valid destination pin.",
        provenance: conn.provenance,
      });
      continue;
    }

    // Duplicate connection check (order-insensitive on normalized endpoint pair)
    const epA = `${conn.sourcePartId}:${conn.sourceInterfaceId}:${srcPin?.pinId ?? "*"}`;
    const epB = `${conn.targetPartId}:${conn.targetInterfaceId}:${dstPin?.pinId ?? "*"}`;
    const sig = epA < epB ? `${epA}--${epB}` : `${epB}--${epA}`;
    if (seenSignatures.has(sig)) {
      diagnostics.push({
        id: `elec-dup-${conn.id}`,
        severity: "warning",
        code: "duplicate-connection",
        title: "Duplicate electrical connection",
        reason: `Duplicate connection between ${srcPart.name} (${srcIface.name}) and ${dstPart.name} (${dstIface.name}).`,
        partId: srcPart.id,
        relatedPartId: dstPart.id,
        interfaceId: srcIface.interfaceId,
        pinId: srcPin?.pinId,
        relatedInterfaceId: dstIface.interfaceId,
        relatedPinId: dstPin?.pinId,
        connectionId: conn.id,
        conditionEvaluated: "Detected duplicate source/target interface+pin signature.",
        correctiveAction: "Remove redundant parallel wire record.",
        provenance: conn.provenance,
      });
    } else {
      seenSignatures.add(sig);
    }

    // Track multiple active outputs driving the same non-ground, non-bus input terminal/pin
    const isGroundWire =
      conn.connectionType === "ground" ||
      srcIface.role === "ground" ||
      dstIface.role === "ground" ||
      Boolean(srcPin?.isGround || srcPin?.pinType === "ground") ||
      Boolean(dstPin?.isGround || dstPin?.pinType === "ground");

    const srcSigs = srcPin ? srcPin.signalTypes : (srcIface.supportedSignals ?? []);
    const dstSigs = dstPin ? dstPin.signalTypes : (dstIface.supportedSignals ?? []);
    const commonSigs = srcSigs.filter((s) => dstSigs.includes(s));
    const isSharedBusWire = conn.signalProtocol
      ? SHARED_BUS_PROTOCOLS.has(conn.signalProtocol)
      : commonSigs.length > 0
        ? commonSigs.some((s) => SHARED_BUS_PROTOCOLS.has(s))
        : Boolean(
            srcSigs.some((s) => SHARED_BUS_PROTOCOLS.has(s)) ||
            dstSigs.some((s) => SHARED_BUS_PROTOCOLS.has(s))
          );

    const directedPowerForDriver = resolveDirectedPowerEndpoints({
      connection: conn,
      sourceComponent: srcSpec,
      sourceInterface: srcIface,
      targetComponent: dstSpec,
      targetInterface: dstIface,
    });
    const isDirectedSignalForward =
      srcIface.role === "signal-output" &&
      (dstIface.role === "signal-input" || dstIface.role === "signal-bidirectional");
    const isDirectedSignalReverse =
      dstIface.role === "signal-output" &&
      (srcIface.role === "signal-input" || srcIface.role === "signal-bidirectional");

    const driverPair =
      isGroundWire || isSharedBusWire
        ? null
        : directedPowerForDriver &&
            (directedPowerForDriver.wasReversed
              ? dstIface.role === "power-output"
              : srcIface.role === "power-output")
          ? {
              driverPart: directedPowerForDriver.wasReversed ? dstPart : srcPart,
              driverIface: directedPowerForDriver.wasReversed ? dstIface : srcIface,
              driverPinId: directedPowerForDriver.sourcePinId,
              receiverPart: directedPowerForDriver.wasReversed ? srcPart : dstPart,
              receiverIface: directedPowerForDriver.wasReversed ? srcIface : dstIface,
              receiverPinId: directedPowerForDriver.targetPinId,
            }
          : isDirectedSignalForward
            ? {
                driverPart: srcPart,
                driverIface: srcIface,
                driverPinId: srcPin?.pinId,
                receiverPart: dstPart,
                receiverIface: dstIface,
                receiverPinId: dstPin?.pinId,
              }
            : isDirectedSignalReverse
              ? {
                  driverPart: dstPart,
                  driverIface: dstIface,
                  driverPinId: dstPin?.pinId,
                  receiverPart: srcPart,
                  receiverIface: srcIface,
                  receiverPinId: srcPin?.pinId,
                }
              : null;

    if (driverPair) {
      const targetKey = `${driverPair.receiverPart.id}:${driverPair.receiverIface.interfaceId}:${driverPair.receiverPinId ?? "*"}`;
      const prevCount = targetDriversCount.get(targetKey) ?? 0;
      targetDriversCount.set(targetKey, prevCount + 1);
      if (prevCount >= 1 && driverPair.receiverIface.role !== "ground") {
        if (driverPair.receiverPinId) {
          multiDrivenPinKeys.add(
            `${driverPair.receiverPart.id}:${driverPair.receiverPinId}`
          );
        }
        diagnostics.push({
          id: `elec-multidrive-${conn.id}`,
          severity: "error",
          code: "multi-driver-conflict",
          title: "Multiple active drivers on single input",
          reason: `${driverPair.receiverPart.name} (${driverPair.receiverIface.name}) receives power or signals from multiple outputs simultaneously.`,
          partId: driverPair.receiverPart.id,
          relatedPartId: driverPair.driverPart.id,
          interfaceId: driverPair.receiverIface.interfaceId,
          pinId: driverPair.receiverPinId,
          relatedInterfaceId: driverPair.driverIface.interfaceId,
          relatedPinId: driverPair.driverPinId,
          connectionId: conn.id,
          conditionEvaluated: "Checked active output driver count per target terminal.",
          correctiveAction: "Use a dedicated bus, multiplexer, or isolate power rails.",
          provenance: conn.provenance,
        });
      }
    }

    const srcConnSpec = srcIface.connectorId
      ? srcSpec.connectors.find((c) => c.connectorId === srcIface.connectorId)
      : undefined;
    const dstConnSpec = dstIface.connectorId
      ? dstSpec.connectors.find((c) => c.connectorId === dstIface.connectorId)
      : undefined;

    const compat = evaluateElectricalCompatibility({
      sourceComponent: srcSpec,
      sourceInterface: srcIface,
      sourcePin: srcPin,
      sourceConnector: srcConnSpec,
      targetComponent: dstSpec,
      targetInterface: dstIface,
      targetPin: dstPin,
      targetConnector: dstConnSpec,
      signalProtocol: conn.signalProtocol,
    });
    connectionResults[conn.id] = compat;

    if (compat.status === "incompatible") {
      const hasVoltage = compat.checks.some(
        (c) => c.aspect === "voltage" && c.status === "error"
      );
      const hasDirection = compat.checks.some(
        (c) => c.aspect === "signal-direction" && c.status === "error"
      );
      const hasSignal = compat.checks.some(
        (c) =>
          (c.aspect === "signal-protocol" || c.aspect === "pin-capability") &&
          c.status === "error"
      );
      // Scope edge fault to the downstream load/branch rather than poisoning upstream Battery/PDB rails
      let faultPart = srcPart;
      let relatedPart = dstPart;
      let faultIface = srcIface;
      let faultPin = srcPin;
      let relatedIface = dstIface;
      let relatedPin = dstPin;

      if (directedPowerForDriver) {
        const useDst = !directedPowerForDriver.wasReversed;
        faultPart = useDst ? dstPart : srcPart;
        relatedPart = useDst ? srcPart : dstPart;
        faultIface = useDst ? dstIface : srcIface;
        faultPin = useDst ? dstPin : srcPin;
        relatedIface = useDst ? srcIface : dstIface;
        relatedPin = useDst ? srcPin : dstPin;
      } else if (
        srcIface.role.startsWith("power") &&
        dstIface.role.startsWith("signal")
      ) {
        faultPart = dstPart;
        relatedPart = srcPart;
        faultIface = dstIface;
        faultPin = dstPin;
        relatedIface = srcIface;
        relatedPin = srcPin;
      } else if (
        (srcSpec.componentType === "battery" || srcSpec.componentType === "pdb") &&
        dstSpec.componentType !== "battery" &&
        dstSpec.componentType !== "pdb"
      ) {
        faultPart = dstPart;
        relatedPart = srcPart;
        faultIface = dstIface;
        faultPin = dstPin;
        relatedIface = srcIface;
        relatedPin = srcPin;
      }

      diagnostics.push({
        id: `elec-incompat-${conn.id}`,
        severity: "error",
        code: hasVoltage
          ? "voltage-mismatch"
          : hasDirection
            ? "invalid-signal-direction"
            : hasSignal
              ? "signal-protocol-mismatch"
              : "incompatible-interfaces",
        title: `Incompatible wiring (${srcPart.name} → ${dstPart.name})`,
        reason: compat.reason,
        partId: faultPart.id,
        relatedPartId: relatedPart.id,
        interfaceId: faultIface.interfaceId,
        pinId: faultPin?.pinId,
        relatedInterfaceId: relatedIface.interfaceId,
        relatedPinId: relatedPin?.pinId,
        connectionId: conn.id,
        conditionEvaluated: `evaluateElectricalCompatibility(${compat.conditionsEvaluated.join(", ")})`,
        correctiveAction: compat.correctiveAction,
        provenance: compat.provenance,
      });
    } else if (compat.status === "compatible-with-warnings") {
      const isCurrent = compat.checks.some(
        (c) => c.aspect === "current" && c.status === "warning"
      );
      const isConnector = compat.checks.some(
        (c) => c.aspect === "connector-physical" && c.status === "warning"
      );
      const isVoltageWarn = compat.checks.some(
        (c) => c.aspect === "voltage" && c.status === "warning"
      );
      let warnUseDst = false;
      if (directedPowerForDriver) {
        if (isCurrent) {
          // Current limits are attributed to the undersized supply side (`sourcePartId` in directedPowerForDriver)
          warnUseDst = directedPowerForDriver.wasReversed;
        } else if (isVoltageWarn || isConnector) {
          warnUseDst = !directedPowerForDriver.wasReversed;
        }
      }
      const warnPart = warnUseDst ? dstPart : srcPart;
      const warnRelatedPart = warnUseDst ? srcPart : dstPart;
      const warnIface = warnUseDst ? dstIface : srcIface;
      const warnPin = warnUseDst ? dstPin : srcPin;
      const warnRelatedIface = warnUseDst ? srcIface : dstIface;
      const warnRelatedPin = warnUseDst ? srcPin : dstPin;
      diagnostics.push({
        id: `elec-warn-${conn.id}`,
        severity: "warning",
        code: isCurrent
          ? "current-limit-exceeded"
          : isConnector
            ? "connector-mismatch"
            : "incompatible-interfaces",
        title: `Electrical warning (${srcPart.name} → ${dstPart.name})`,
        reason: compat.reason,
        partId: warnPart.id,
        relatedPartId: warnRelatedPart.id,
        interfaceId: warnIface.interfaceId,
        pinId: warnPin?.pinId,
        relatedInterfaceId: warnRelatedIface.interfaceId,
        relatedPinId: warnRelatedPin?.pinId,
        connectionId: conn.id,
        conditionEvaluated: `evaluateElectricalCompatibility(${compat.conditionsEvaluated.join(", ")})`,
        correctiveAction: compat.correctiveAction,
        provenance: compat.provenance,
      });
    } else if (compat.status === "unknown") {
      const srcUnknown = srcSpec.provenance?.method === "unknown";
      const dstUnknown = dstSpec.provenance?.method === "unknown";
      const attrToDst = !srcUnknown && dstUnknown;
      const uPart = attrToDst ? dstPart : srcPart;
      const uRelatedPart = attrToDst ? srcPart : dstPart;
      const uIface = attrToDst ? dstIface : srcIface;
      const uPin = attrToDst ? dstPin : srcPin;
      const uRelatedIface = attrToDst ? srcIface : dstIface;
      const uRelatedPin = attrToDst ? srcPin : dstPin;
      diagnostics.push({
        id: `elec-unknown-${conn.id}`,
        severity: "unknown",
        code: "missing-electrical-spec",
        title: `Unverified electrical compatibility (${srcPart.name} → ${dstPart.name})`,
        reason: compat.reason,
        partId: uPart.id,
        relatedPartId: uRelatedPart.id,
        interfaceId: uIface.interfaceId,
        pinId: uPin?.pinId,
        relatedInterfaceId: uRelatedIface.interfaceId,
        relatedPinId: uRelatedPin?.pinId,
        connectionId: conn.id,
        conditionEvaluated: `evaluateElectricalCompatibility(${compat.conditionsEvaluated.join(", ")})`,
        correctiveAction:
          compat.correctiveAction ??
          "Supply missing voltage/current specifications to verify.",
        provenance: compat.provenance,
      });
    }
  }

  // Track aggregate rail load draw & single-purpose pin over-subscription
  const railLoadDrawMap = new Map<
    string,
    {
      partName: string;
      ifaceName: string;
      partId: string;
      ifaceId: string;
      maxContA: number;
      totalLoadA: number;
      lastConnId: string;
      provenance: ElectricalDiagnostic["provenance"];
    }
  >();
  const pinUsageMap = new Map<
    string,
    {
      partId: string;
      partName: string;
      ifaceId: string;
      pinId: string;
      pinName: string;
      connIds: string[];
      provenance: ElectricalDiagnostic["provenance"];
    }
  >();
  const seenRailBundleKeys = new Set<string>();

  for (const conn of electricalConnections) {
    const srcPart = partsById.get(conn.sourcePartId);
    const dstPart = partsById.get(conn.targetPartId);
    const srcSpec = srcPart ? specsByPartId.get(srcPart.id) : null;
    const dstSpec = dstPart ? specsByPartId.get(dstPart.id) : null;
    if (!srcPart || !dstPart || !srcSpec || !dstSpec) continue;

    const srcIface = srcSpec.interfaces.find(
      (i) => i.interfaceId === conn.sourceInterfaceId
    );
    const dstIface = dstSpec.interfaces.find(
      (i) => i.interfaceId === conn.targetInterfaceId
    );
    if (!srcIface || !dstIface) continue;

    const srcPin = conn.sourcePinId
      ? srcSpec.pins.find((p) => p.pinId === conn.sourcePinId)
      : undefined;
    const dstPin = conn.targetPinId
      ? dstSpec.pins.find((p) => p.pinId === conn.targetPinId)
      : undefined;

    // Aggregate summed continuous draw per active power rail output (normalized direction)
    const directedPower = resolveDirectedPowerEndpoints({
      connection: conn,
      sourceComponent: srcSpec,
      sourceInterface: srcIface,
      targetComponent: dstSpec,
      targetInterface: dstIface,
    });
    const supplyPart = directedPower?.wasReversed ? dstPart : srcPart;
    const supplyIface = directedPower?.wasReversed ? dstIface : srcIface;
    const supplyPin = directedPower?.wasReversed ? dstPin : srcPin;
    const loadPart = directedPower?.wasReversed ? srcPart : dstPart;
    const loadIface = directedPower?.wasReversed ? srcIface : dstIface;
    const loadPin = directedPower?.wasReversed ? srcPin : dstPin;

    const supplyLimitA =
      supplyPin?.currentLimits?.maxContinuousA ??
      supplyIface.currentSpec?.maxContinuousA;

    if (
      directedPower &&
      supplyIface.role === "power-output" &&
      supplyLimitA !== undefined
    ) {
      const bundleKey = `${supplyPart.id}:${supplyIface.interfaceId}->${loadPart.id}:${loadIface.interfaceId}`;
      if (!seenRailBundleKeys.has(bundleKey)) {
        seenRailBundleKeys.add(bundleKey);
        const dstDraw = loadPin?.currentLimits ?? loadIface.currentSpec;
        const drawA = dstDraw?.nominalA ?? dstDraw?.maxContinuousA;
        if (drawA !== undefined) {
          const railKey = `${supplyPart.id}:${supplyIface.interfaceId}`;
          const existing = railLoadDrawMap.get(railKey);
          if (existing) {
            existing.totalLoadA += drawA;
            existing.lastConnId = conn.id;
          } else {
            railLoadDrawMap.set(railKey, {
              partName: supplyPart.name,
              ifaceName: supplyIface.name,
              partId: supplyPart.id,
              ifaceId: supplyIface.interfaceId,
              maxContA: supplyLimitA,
              totalLoadA: drawA,
              lastConnId: conn.id,
              provenance: supplyIface.provenance,
            });
          }
        }
      }
    }

    // Track pin allocation conflicts on dedicated non-bus, non-power-supply pins
    const trackEndpointPin = (
      part: typeof srcPart,
      spec: typeof srcSpec,
      iface: typeof srcIface,
      pinId: string | undefined
    ) => {
      if (!pinId) return;
      if (
        iface.role === "ground" ||
        iface.role === "power-output" ||
        spec.componentType === "pdb" ||
        spec.componentType === "passive" ||
        spec.componentType === "battery"
      ) {
        return;
      }
      const pin = spec.pins.find((p) => p.pinId === pinId);
      if (!pin || pin.isGround || pin.pinType === "ground") return;
      const isSharedBus = conn.signalProtocol
        ? SHARED_BUS_PROTOCOLS.has(conn.signalProtocol)
        : pin.signalTypes.some((s) => SHARED_BUS_PROTOCOLS.has(s));
      const isPowerOutputPin =
        pin.role === "power-output" ||
        (Boolean(pin.isPower || pin.pinType === "power") &&
          pin.direction === "output");
      if (isSharedBus || isPowerOutputPin) return;

      const key = `${part.id}:${pin.pinId}`;
      const existing = pinUsageMap.get(key);
      if (existing) {
        existing.connIds.push(conn.id);
      } else {
        pinUsageMap.set(key, {
          partId: part.id,
          partName: part.name,
          ifaceId: iface.interfaceId,
          pinId: pin.pinId,
          pinName: pin.pinName,
          connIds: [conn.id],
          provenance: pin.provenance,
        });
      }
    };

    trackEndpointPin(srcPart, srcSpec, srcIface, conn.sourcePinId);
    trackEndpointPin(dstPart, dstSpec, dstIface, conn.targetPinId);
  }

  const externalErrorFaults = diagnostics
    .filter(
      (d) =>
        d.severity === "error" && d.partId && d.code !== "missing-component"
    )
    .map((d) => ({ partId: d.partId!, title: d.title }));

  const powerResult = analyzePowerDistribution({
    parts,
    electricalConnections,
    trippedFuseIds,
    externalErrorFaults,
  });

  // Avoid double-reporting single-consumer overcurrent when edge compat already emitted current-limit-exceeded
  const currentLimitEdgeRails = new Set(
    diagnostics
      .filter(
        (d) =>
          d.code === "current-limit-exceeded" && d.partId && d.interfaceId
      )
      .map((d) => `${d.partId}:${d.interfaceId}`)
  );
  const singleConsumerCurrentLimitRails = new Set(
    powerResult.analysis.rails
      .filter(
        (rail) =>
          rail.consumerPartIds.length === 1 &&
          currentLimitEdgeRails.has(
            `${rail.sourcePartId}:${rail.sourceInterfaceId}`
          )
      )
      .map((rail) => `${rail.sourcePartId}:${rail.sourceInterfaceId}`)
  );

  // Merge power-path diagnostics while avoiding duplicate rail-load alerts
  const hasPowerRailAlertFor = new Set(
    powerResult.diagnostics
      .filter(
        (d) =>
          d.code === "rail-current-exceeded" || d.code === "regulator-overload"
      )
      .map((d) => `${d.partId ?? ""}:${d.interfaceId ?? ""}`)
  );

  for (const rail of railLoadDrawMap.values()) {
    const railKey = `${rail.partId}:${rail.ifaceId}`;
    if (
      rail.totalLoadA > rail.maxContA + 1e-6 &&
      !hasPowerRailAlertFor.has(railKey) &&
      !singleConsumerCurrentLimitRails.has(railKey)
    ) {
      diagnostics.push({
        id: `elec-rail-overload-${rail.partId}-${rail.ifaceId}`,
        severity: "warning",
        code: "rail-current-exceeded",
        title: `Aggregate rail load exceeds ${rail.partName} limit`,
        reason: `Combined loads connected to ${rail.partName} (${rail.ifaceName}) total ${rail.totalLoadA.toFixed(2)}A, exceeding ${rail.maxContA.toFixed(2)}A continuous limit (minimum ${rail.totalLoadA.toFixed(2)}A continuous supply required).`,
        partId: rail.partId,
        interfaceId: rail.ifaceId,
        connectionId: rail.lastConnId,
        conditionEvaluated: "Summed continuous load draw across shared power-output interface.",
        correctiveAction: `Supply at least ${rail.totalLoadA.toFixed(2)}A continuous (offload actuators/motors to a battery PDB or higher-current buck converter).`,
        provenance: rail.provenance,
      });
    }
  }

  const edgeCurrentLimitConnIds = new Set(
    diagnostics
      .filter((d) => d.code === "current-limit-exceeded" && d.connectionId)
      .map((d) => d.connectionId!)
  );

  for (const pDiag of powerResult.diagnostics) {
    if (
      (pDiag.code === "rail-current-exceeded" ||
        pDiag.code === "regulator-overload") &&
      singleConsumerCurrentLimitRails.has(
        `${pDiag.partId ?? ""}:${pDiag.interfaceId ?? ""}`
      )
    ) {
      continue;
    }
    if (
      pDiag.code === "current-limit-exceeded" &&
      (pDiag.id.startsWith("pwr-chain-esc-stall-") ||
        pDiag.id.startsWith("pwr-chain-esc-cont-")) &&
      pDiag.connectionId &&
      edgeCurrentLimitConnIds.has(pDiag.connectionId)
    ) {
      continue;
    }
    if (!diagnostics.some((d) => d.id === pDiag.id)) {
      diagnostics.push(pDiag);
    }
  }

  for (const [pinKey, usage] of pinUsageMap.entries()) {
    if (usage.connIds.length > 1 && !multiDrivenPinKeys.has(pinKey)) {
      diagnostics.push({
        id: `elec-pin-conflict-${usage.partId}-${usage.pinId}`,
        severity: "warning",
        code: "pin-conflict",
        title: `Multiple connections on single-purpose pin ${usage.pinName}`,
        reason: `${usage.partName} pin "${usage.pinName}" is assigned to ${usage.connIds.length} connections simultaneously.`,
        partId: usage.partId,
        interfaceId: usage.ifaceId,
        pinId: usage.pinId,
        connectionId: usage.connIds[0],
        conditionEvaluated: "Checked exclusive GPIO/input pin usage outside shared buses.",
        correctiveAction: "Reassign one connection to another compatible free pin.",
        provenance: usage.provenance,
      });
    }
  }

  // Check if wired power connections exist without a connected ground return to the power source
  if (electricalConnections.length > 0) {
    const groundAdj = new Map<string, Set<string>>();
    const powerParts = new Set<string>();
    const addGroundEdge = (a: string, b: string) => {
      if (!partsById.has(a) || !partsById.has(b)) return;
      let setA = groundAdj.get(a);
      if (!setA) {
        setA = new Set();
        groundAdj.set(a, setA);
      }
      setA.add(b);
      let setB = groundAdj.get(b);
      if (!setB) {
        setB = new Set();
        groundAdj.set(b, setB);
      }
      setB.add(a);
    };

    for (const c of electricalConnections) {
      const srcSpec = specsByPartId.get(c.sourcePartId);
      const dstSpec = specsByPartId.get(c.targetPartId);
      const srcIface = srcSpec?.interfaces.find(
        (i) => i.interfaceId === c.sourceInterfaceId
      );
      const dstIface = dstSpec?.interfaces.find(
        (i) => i.interfaceId === c.targetInterfaceId
      );
      const srcPin = c.sourcePinId
        ? srcSpec?.pins.find((p) => p.pinId === c.sourcePinId)
        : undefined;
      const dstPin = c.targetPinId
        ? dstSpec?.pins.find((p) => p.pinId === c.targetPinId)
        : undefined;
      const isGroundEdge =
        c.connectionType === "ground" ||
        srcIface?.role === "ground" ||
        dstIface?.role === "ground" ||
        Boolean(srcPin?.isGround || srcPin?.pinType === "ground") ||
        Boolean(dstPin?.isGround || dstPin?.pinType === "ground");

      if (isGroundEdge) {
        addGroundEdge(c.sourcePartId, c.targetPartId);
      } else if (c.connectionType === "power") {
        if (partsById.has(c.sourcePartId)) powerParts.add(c.sourcePartId);
        if (partsById.has(c.targetPartId)) powerParts.add(c.targetPartId);
      }
    }

    const batteryPowerIds = [...powerParts].filter(
      (id) => specsByPartId.get(id)?.componentType === "battery"
    );
    const groundedParts = new Set<string>();
    if (batteryPowerIds.length > 0) {
      const queue: string[] = [];
      for (const batId of batteryPowerIds) {
        if ((groundAdj.get(batId)?.size ?? 0) > 0) {
          groundedParts.add(batId);
          queue.push(batId);
        }
      }
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const next of groundAdj.get(cur) ?? []) {
          if (!groundedParts.has(next)) {
            groundedParts.add(next);
            queue.push(next);
          }
        }
      }
    } else {
      for (const partId of powerParts) {
        if ((groundAdj.get(partId)?.size ?? 0) > 0) {
          groundedParts.add(partId);
        }
      }
    }

    for (const partId of powerParts) {
      if (!groundedParts.has(partId)) {
        const part = partsById.get(partId);
        if (!part) continue;
        const spec = specsByPartId.get(partId);
        const gndIface = spec?.interfaces.find((i) => i.role === "ground");
        // Switches and series inline fuses don't always carry a ground reference terminal
        if (spec && !gndIface) continue;
        diagnostics.push({
          id: `elec-nognd-${partId}`,
          severity: "warning",
          code: "missing-ground-reference",
          title: `No common ground reference on ${part.name}`,
          reason: `${part.name} participates in power wiring without an explicit ground return connection.`,
          partId,
          interfaceId: gndIface?.interfaceId,
          conditionEvaluated: "Verified presence of ground connection on electrically powered components.",
          correctiveAction: "Connect ground interface (GND / BAT-) to complete the circuit reference.",
          provenance: {
            method: "estimated",
            basis: "Logical return-path topology check",
          },
        });
      }
    }
  }

  // Incomplete wiring check: detect installed active power inputs lacking incoming power when electrical wiring or power sources exist
  const hasPowerSource = Array.from(specsByPartId.values()).some(
    (s) =>
      s?.componentType === "battery" ||
      s?.componentType === "pdb" ||
      s?.componentType === "voltage-regulator"
  );
  if (hasPowerSource || electricalConnections.length > 0) {
    for (const part of parts) {
      const spec = specsByPartId.get(part.id);
      if (!spec) continue;
      if (spec.componentType === "battery" || spec.componentType === "passive") {
        continue;
      }

      const powerInputs = spec.interfaces.filter(
        (i) => i.role === "power-input"
      );
      if (powerInputs.length === 0) continue;

      for (const powerInput of powerInputs) {
        const hasIncomingPower = electricalConnections.some(
          (c) =>
            (c.targetPartId === part.id &&
              c.targetInterfaceId === powerInput.interfaceId) ||
            (c.sourcePartId === part.id &&
              c.sourceInterfaceId === powerInput.interfaceId)
        );

        if (!hasIncomingPower) {
          diagnostics.push({
            id:
              powerInputs.length === 1
                ? `elec-nopower-${part.id}`
                : `elec-nopower-${part.id}-${powerInput.interfaceId}`,
            severity: "warning",
            code: "missing-power-connection",
            title: `Unpowered electrical input: ${part.name} (${powerInput.name})`,
            reason: `${part.name} exposes a power input (${powerInput.name}) with no incoming power connection.`,
            partId: part.id,
            interfaceId: powerInput.interfaceId,
            pinId: powerInput.pinIds[0],
            conditionEvaluated: "Checked incoming power connection to active electrical power inputs.",
            correctiveAction: "Connect a voltage-compatible battery, PDB, regulator, or motor driver output.",
            provenance: spec.provenance,
          });
        }
      }
    }
  }

  const errorCount = diagnostics.filter((d) => d.severity === "error").length;
  const warningCount = diagnostics.filter((d) => d.severity === "warning").length;
  const unknownCount = diagnostics.filter((d) => d.severity === "unknown").length;

  let healthStatus: ElectricalValidationReport["healthStatus"] = "healthy";
  if (errorCount > 0) healthStatus = "error";
  else if (warningCount > 0) healthStatus = "warning";
  else if (unknownCount > 0) healthStatus = "unknown";

  return {
    isValid: errorCount === 0,
    healthStatus,
    diagnostics,
    errorCount,
    warningCount,
    unknownCount,
    connectionResults,
    powerAnalysis: powerResult.analysis,
  };
}

export interface MotorReplacementElectricalCheckResult {
  readonly valid: boolean;
  readonly hasUnverifiedReplacementSpecs: boolean;
  readonly issues: readonly string[];
  readonly warnings: readonly string[];
  readonly preReport: ElectricalValidationReport;
  readonly postReport: ElectricalValidationReport;
}

function hasVerifiedMotorElectricalSpec(part: RobotPart): {
  readonly verified: boolean;
  readonly reason?: string;
} {
  const motorEng =
    part.engineeringSpec?.category === "motor"
      ? part.engineeringSpec
      : undefined;
  const el = motorEng?.electrical;
  if (!el) {
    return {
      verified: false,
      reason: `"${part.name}" has no verified electrical operating curve (voltage and continuous/stall current are undefined).`,
    };
  }

  const prov = el.provenance ?? motorEng?.generalProvenance;
  const isVerifiedProv =
    prov !== undefined &&
    (prov.method === "datasheet" || prov.method === "measured") &&
    prov.verified === true;
  if (!isVerifiedProv) {
    return {
      verified: false,
      reason: `"${part.name}" electrical specifications are unverified (provenance method: ${prov?.method ?? "unknown"}).`,
    };
  }

  const hasVoltage =
    el.nominalVoltageV !== undefined ||
    (el.minVoltageV !== undefined && el.maxVoltageV !== undefined);
  const hasCurrent =
    el.ratedCurrentA !== undefined && el.stallCurrentA !== undefined;
  if (!hasVoltage || !hasCurrent) {
    return {
      verified: false,
      reason: `"${part.name}" lacks complete verified voltage, rated current, or stall current specifications.`,
    };
  }

  return { verified: true };
}

/**
- Validates that replacing drivetrain motors preserves existing electrical
- connections cleanly, requires verified electrical specifications on wired
- replacement motors, introduces no electrical errors or limit regressions,
- and respects connected motor driver continuous/peak current ratings.
 */
export function validateMotorReplacementElectricalCompatibility(params: {
  readonly preParts: readonly RobotPart[];
  readonly postParts: readonly RobotPart[];
  readonly motorIds: ReadonlySet<string>;
  readonly electricalConnections: readonly ElectricalConnection[];
}): MotorReplacementElectricalCheckResult {
  const { preParts, postParts, motorIds, electricalConnections } = params;
  const preReport = validateElectricalAssembly({
    parts: preParts,
    electricalConnections,
  });
  const postReport = validateElectricalAssembly({
    parts: postParts,
    electricalConnections,
  });

  const issues: string[] = [];
  const warnings: string[] = [];
  let hasUnverifiedReplacementSpecs = false;

  const postPartsById = new Map(postParts.map((p) => [p.id, p]));
  const postSpecsById = new Map(
    postParts.map((p) => [p.id, resolvePartElectricalSpec(p)])
  );

  for (const motorId of motorIds) {
    const isWired = electricalConnections.some(
      (c) => c.sourcePartId === motorId || c.targetPartId === motorId
    );
    if (!isWired) continue;

    const motorPart = postPartsById.get(motorId);
    if (!motorPart) {
      issues.push(`Replacement motor "${motorId}" could not be resolved.`);
      continue;
    }

    const specCheck = hasVerifiedMotorElectricalSpec(motorPart);
    if (!specCheck.verified) {
      hasUnverifiedReplacementSpecs = true;
      issues.push(
        specCheck.reason ??
          `"${motorPart.name}" lacks verified electrical specifications for safe wired replacement.`
      );
    }
  }

  if (postReport.errorCount > preReport.errorCount) {
    issues.push(
      `Motor replacement introduces electrical assembly errors (${preReport.errorCount} -> ${postReport.errorCount}).`
    );
  }
  if (postReport.warningCount > preReport.warningCount) {
    issues.push(
      `Motor replacement introduces electrical warnings (${preReport.warningCount} -> ${postReport.warningCount}).`
    );
  }

  for (const conn of electricalConnections) {
    const touchesTarget =
      motorIds.has(conn.sourcePartId) || motorIds.has(conn.targetPartId);
    if (!touchesTarget) continue;

    const connResult = postReport.connectionResults[conn.id];
    if (!connResult) {
      issues.push(
        `Electrical connection "${conn.id}" could not be resolved after motor replacement.`
      );
      continue;
    }
    if (connResult.status === "incompatible") {
      issues.push(connResult.reason);
    }

    const srcPart = postPartsById.get(conn.sourcePartId);
    const dstPart = postPartsById.get(conn.targetPartId);
    const srcSpec = srcPart ? postSpecsById.get(srcPart.id) : null;
    const dstSpec = dstPart ? postSpecsById.get(dstPart.id) : null;
    if (!srcPart || !dstPart || !srcSpec || !dstSpec) continue;

    const srcIface = srcSpec.interfaces.find(
      (i) => i.interfaceId === conn.sourceInterfaceId
    );
    const dstIface = dstSpec.interfaces.find(
      (i) => i.interfaceId === conn.targetInterfaceId
    );
    if (!srcIface || !dstIface) continue;

    const directed = resolveDirectedPowerEndpoints({
      connection: conn,
      sourceComponent: srcSpec,
      sourceInterface: srcIface,
      targetComponent: dstSpec,
      targetInterface: dstIface,
    });
    if (!directed) continue;

    const supplyPart = directed.wasReversed ? dstPart : srcPart;
    const supplySpec = directed.wasReversed ? dstSpec : srcSpec;
    const supplyIface = directed.wasReversed ? dstIface : srcIface;
    const loadPart = directed.wasReversed ? srcPart : dstPart;
    const loadSpec = directed.wasReversed ? srcSpec : dstSpec;
    const loadIface = directed.wasReversed ? srcIface : dstIface;

    if (
      supplySpec.componentType === "motor-driver" &&
      loadSpec.componentType === "motor"
    ) {
      const driverPeakA =
        supplyIface.currentSpec?.peakOrStallA ??
        supplySpec.driverOrRegulatorSpec?.peakCurrentA;
      const motorStallA =
        loadIface.currentSpec?.peakOrStallA ?? loadSpec.motorSpec?.stallCurrentA;
      if (
        driverPeakA !== undefined &&
        motorStallA !== undefined &&
        motorStallA > driverPeakA + 1e-6
      ) {
        issues.push(
          `${loadPart.name} stall current (${motorStallA.toFixed(1)}A) exceeds ${supplyPart.name} peak limit (${driverPeakA.toFixed(1)}A).`
        );
      }

      const driverContA =
        supplyIface.currentSpec?.maxContinuousA ??
        supplySpec.driverOrRegulatorSpec?.continuousCurrentPerChannelA;
      const motorContA =
        loadIface.currentSpec?.maxContinuousA ??
        loadIface.currentSpec?.nominalA ??
        loadSpec.motorSpec?.ratedCurrentA;
      if (
        driverContA !== undefined &&
        motorContA !== undefined &&
        motorContA > driverContA + 1e-6
      ) {
        issues.push(
          `${loadPart.name} continuous current (${motorContA.toFixed(1)}A) exceeds ${supplyPart.name} channel limit (${driverContA.toFixed(1)}A).`
        );
      }
    }
  }

  const railsFeedingTargetMotors = new Set(
    (postReport.powerAnalysis?.rails ?? [])
      .filter((rail) => rail.consumerPartIds.some((id) => motorIds.has(id)))
      .map((rail) => `${rail.sourcePartId}:${rail.sourceInterfaceId}`)
  );

  for (const diag of postReport.diagnostics) {
    if (diag.severity === "error") {
      const touchesMotor =
        (diag.partId && motorIds.has(diag.partId)) ||
        (diag.relatedPartId && motorIds.has(diag.relatedPartId));
      if (touchesMotor && !issues.includes(diag.reason)) {
        issues.push(diag.reason);
      }
    } else if (
      diag.severity === "warning" &&
      (diag.code === "current-limit-exceeded" ||
        diag.code === "rail-current-exceeded" ||
        diag.code === "regulator-overload")
    ) {
      const touchesMotorConn = Boolean(
        diag.connectionId &&
          electricalConnections.some(
            (c) =>
              c.id === diag.connectionId &&
              (motorIds.has(c.sourcePartId) || motorIds.has(c.targetPartId))
          )
      );
      const touchesMotorPart =
        (diag.partId && motorIds.has(diag.partId)) ||
        (diag.relatedPartId && motorIds.has(diag.relatedPartId));
      const touchesMotorRail = Boolean(
        diag.partId &&
          diag.interfaceId &&
          railsFeedingTargetMotors.has(`${diag.partId}:${diag.interfaceId}`)
      );
      if (
        (touchesMotorConn || touchesMotorPart || touchesMotorRail) &&
        !issues.includes(diag.reason)
      ) {
        issues.push(diag.reason);
      }
    }
  }

  return {
    valid: issues.length === 0,
    hasUnverifiedReplacementSpecs,
    issues,
    warnings,
    preReport,
    postReport,
  };
}