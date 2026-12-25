import type {
  ElectricalCompatibilityCheck,
  ElectricalCompatibilityResult,
  ElectricalCompatibilityStatus,
  ElectricalComponentSpec,
  ElectricalConnection,
  ElectricalConnectorSpec,
  ElectricalInterfaceRole,
  ElectricalInterfaceSpec,
  ElectricalPinSpec,
  ElectricalProvenance,
  ElectricalSignalType,
  ElectricalVoltageRange,
} from "../types/electrical.types";

export interface DirectedPowerEndpoints {
  readonly sourcePartId: string;
  readonly sourceInterfaceId: string;
  readonly sourcePinId?: string;
  readonly targetPartId: string;
  readonly targetInterfaceId: string;
  readonly targetPinId?: string;
  readonly wasReversed: boolean;
}

function isPowerRole(role: ElectricalInterfaceRole): boolean {
  return (
    role === "power-input" ||
    role === "power-output" ||
    role === "power-bidirectional"
  );
}

function isPowerCapableRole(role: ElectricalInterfaceRole): boolean {
  return isPowerRole(role) || role === "passive";
}

function isSignalRole(role: ElectricalInterfaceRole): boolean {
  return (
    role === "signal-input" ||
    role === "signal-output" ||
    role === "signal-bidirectional"
  );
}

function isThreePhaseBrushlessMotor(
  component: ElectricalComponentSpec,
  iface: ElectricalInterfaceSpec
): boolean {
  if (component.componentType !== "motor") return false;
  if (component.motorSpec?.phaseTopology === "brushless-3phase") return true;
  if (iface.pinIds.some((id) => id.includes("bl-phase"))) return true;
  if (iface.pinIds.length === 3 && iface.pinIds.every((id) => id.includes("phase"))) {
    return true;
  }
  const model = component.model?.toLowerCase() ?? "";
  const ifaceName = iface.name.toLowerCase();
  return model.includes("brushless") || ifaceName.includes("3-phase");
}

function isThreePhaseBrushlessEsc(
  component: ElectricalComponentSpec,
  iface: ElectricalInterfaceSpec
): boolean {
  if (component.componentType !== "motor-driver") return false;
  if (component.driverOrRegulatorSpec?.outputTopology === "brushless-3phase-esc") {
    return true;
  }
  if (iface.pinIds.some((id) => id.includes("bl-esc-out"))) return true;
  const model = component.model?.toLowerCase() ?? "";
  const ifaceName = iface.name.toLowerCase();
  return model.includes("brushless") || ifaceName.includes("3-phase");
}

function isServoActuator(component: ElectricalComponentSpec): boolean {
  return (
    component.componentType === "servo" ||
    component.motorSpec?.phaseTopology === "servo"
  );
}

function isServoPwmDriver(component: ElectricalComponentSpec): boolean {
  return (
    component.componentType === "motor-driver" &&
    component.driverOrRegulatorSpec?.outputTopology === "servo-pwm"
  );
}

function resolveEffectiveEndpointRole(
  iface: ElectricalInterfaceSpec,
  pin?: ElectricalPinSpec | null
): ElectricalInterfaceRole {
  if (!pin) return iface.role;
  if (pin.isGround || pin.pinType === "ground") return "ground";
  if (
    pin.isPower ||
    pin.pinType === "power" ||
    pin.role === "power-input" ||
    pin.role === "power-output" ||
    pin.role === "power-bidirectional"
  ) {
    if (pin.role) return pin.role;
    if (pin.direction === "output") return "power-output";
    if (pin.direction === "input") return "power-input";
    return isPowerRole(iface.role) ? iface.role : "power-bidirectional";
  }
  if (pin.pinType === "signal") {
    if (pin.direction === "output") return "signal-output";
    if (pin.direction === "input") return "signal-input";
    return "signal-bidirectional";
  }
  return iface.role;
}

function getSupplyPriority(component: ElectricalComponentSpec): number {
  if (component.componentType === "battery") return 4;
  const powerRole = component.driverOrRegulatorSpec?.powerRole;
  if (
    powerRole === "buck" ||
    powerRole === "boost" ||
    powerRole === "linear"
  ) {
    return 3;
  }
  if (
    component.componentType === "pdb" ||
    component.componentType === "switch" ||
    component.componentType === "passive" ||
    powerRole === "pdb" ||
    powerRole === "switch" ||
    powerRole === "fuse" ||
    powerRole === "pass-through"
  ) {
    return 2;
  }
  return 1;
}

function resolvePowerDirection(
  sourceComponent: ElectricalComponentSpec,
  sourceRole: ElectricalInterfaceRole,
  targetComponent: ElectricalComponentSpec,
  targetRole: ElectricalInterfaceRole
): { valid: boolean; shouldReverse: boolean } {
  const srcCanOut =
    sourceRole === "power-output" ||
    sourceRole === "power-bidirectional" ||
    sourceRole === "passive";
  const dstCanIn =
    targetRole === "power-input" ||
    targetRole === "power-bidirectional" ||
    targetRole === "passive";
  const dstCanOut =
    targetRole === "power-output" ||
    targetRole === "power-bidirectional" ||
    targetRole === "passive";
  const srcCanIn =
    sourceRole === "power-input" ||
    sourceRole === "power-bidirectional" ||
    sourceRole === "passive";

  const forwardValid = srcCanOut && dstCanIn;
  const reverseValid = dstCanOut && srcCanIn;

  if (!forwardValid && !reverseValid) {
    return { valid: false, shouldReverse: false };
  }

  const shouldReverse =
    (!forwardValid && reverseValid) ||
    (forwardValid &&
      reverseValid &&
      getSupplyPriority(targetComponent) > getSupplyPriority(sourceComponent));

  return { valid: true, shouldReverse };
}

/**
- Normalizes a power wire to supply -> consumer direction regardless of which endpoint
- order the user wired in the editor/API. Returns `null` for non-power or invalid role pairs.
 */
export function resolveDirectedPowerEndpoints(params: {
  readonly connection: Pick<
    ElectricalConnection,
    | "sourcePartId"
    | "sourceInterfaceId"
    | "sourcePinId"
    | "targetPartId"
    | "targetInterfaceId"
    | "targetPinId"
    | "connectionType"
  >;
  readonly sourceComponent: ElectricalComponentSpec;
  readonly sourceInterface: ElectricalInterfaceSpec;
  readonly targetComponent: ElectricalComponentSpec;
  readonly targetInterface: ElectricalInterfaceSpec;
}): DirectedPowerEndpoints | null {
  const {
    connection,
    sourceComponent,
    sourceInterface,
    targetComponent,
    targetInterface,
  } = params;

  const isPowerEdge =
    connection.connectionType === "power" ||
    (isPowerCapableRole(sourceInterface.role) &&
      isPowerCapableRole(targetInterface.role) &&
      (isPowerRole(sourceInterface.role) || isPowerRole(targetInterface.role)));
  if (!isPowerEdge) return null;

  const { valid, shouldReverse } = resolvePowerDirection(
    sourceComponent,
    sourceInterface.role,
    targetComponent,
    targetInterface.role
  );
  if (!valid) return null;

  if (shouldReverse) {
    return {
      sourcePartId: connection.targetPartId,
      sourceInterfaceId: connection.targetInterfaceId,
      sourcePinId: connection.targetPinId,
      targetPartId: connection.sourcePartId,
      targetInterfaceId: connection.sourceInterfaceId,
      targetPinId: connection.sourcePinId,
      wasReversed: true,
    };
  }

  return {
    sourcePartId: connection.sourcePartId,
    sourceInterfaceId: connection.sourceInterfaceId,
    sourcePinId: connection.sourcePinId,
    targetPartId: connection.targetPartId,
    targetInterfaceId: connection.targetInterfaceId,
    targetPinId: connection.targetPinId,
    wasReversed: false,
  };
}

function combineProvenance(
  a?: ElectricalProvenance,
  b?: ElectricalProvenance
): ElectricalProvenance {
  if (!a || !b) {
    return {
      method: "unknown",
      notes: "One or more electrical endpoint specifications are unknown or incomplete.",
    };
  }
  if (a.method === "unknown" || b.method === "unknown") {
    return {
      method: "unknown",
      notes: "One or more electrical endpoint specifications are unknown or incomplete.",
    };
  }
  if (a.method === "estimated" || b.method === "estimated") {
    return {
      method: "estimated",
      basis: "Evaluated with at least one estimated electrical specification.",
    };
  }
  if (
    a.method === "user-authored" ||
    a.method === "user-supplied" ||
    b.method === "user-authored" ||
    b.method === "user-supplied"
  ) {
    return {
      method:
        a.method === "user-authored" || b.method === "user-authored"
          ? "user-authored"
          : "user-supplied",
      notes: "Evaluated from user electrical metadata.",
    };
  }
  if ("verified" in a && "verified" in b && a.verified && b.verified) {
    return {
      method: a.method,
      verified: true,
      source: `${a.source}; ${b.source}`,
    };
  }
  const sourceA = "source" in a && a.source ? a.source : a.method;
  const sourceB = "source" in b && b.source ? b.source : b.method;
  return {
    method: a.method,
    verified: false,
    source: `${sourceA}; ${sourceB}`,
    notes: "Derived from unverified catalogue preset specifications.",
  };
}

function getLogicHighVoltage(v?: ElectricalVoltageRange): number | undefined {
  return v?.logicLevelV ?? v?.maxV ?? v?.nominalV;
}

function getEffectivePinSignalTypes(
  pin: ElectricalPinSpec
): readonly ElectricalSignalType[] {
  const set = new Set<ElectricalSignalType>(pin.signalTypes);
  if (pin.pwmCapable) set.add("pwm");
  if (pin.analogCapable) set.add("analog");
  if (pin.digitalCapable) set.add("digital");
  return Array.from(set);
}

function evaluateSinglePinAgainstInterface(
  pin: ElectricalPinSpec,
  pinLabel: string,
  otherInterface: ElectricalInterfaceSpec,
  otherRole: ElectricalInterfaceRole,
  requestedSignal?: ElectricalSignalType
): ElectricalCompatibilityCheck {
  const pinIsGround = Boolean(pin.isGround || pin.pinType === "ground");
  if (pinIsGround || otherRole === "ground") {
    if (pinIsGround && otherRole === "ground") {
      return {
        id: "pin-ground-match",
        aspect: "pin-capability",
        status: "pass",
        message: `Ground pin "${pinLabel}" matches ground reference "${otherInterface.name}".`,
      };
    }
    return {
      id: "pin-ground-mismatch",
      aspect: "pin-capability",
      status: "error",
      message: `Cannot connect ${pinIsGround ? `ground pin "${pinLabel}"` : `pin "${pinLabel}"`} to ${otherRole} interface "${otherInterface.name}".`,
      correctiveAction: "Connect ground pins only to ground reference pins or ground interfaces.",
    };
  }

  const pinIsPower = Boolean(
    pin.isPower ||
      pin.pinType === "power" ||
      pin.role === "power-input" ||
      pin.role === "power-output"
  );
  if (pinIsPower && isSignalRole(otherRole)) {
    return {
      id: "pin-power-signal-mismatch",
      aspect: "pin-capability",
      status: "error",
      message: `Cannot connect power pin "${pinLabel}" directly to signal interface "${otherInterface.name}".`,
      correctiveAction: "Wire power pins to power rails and signal pins to signal I/O.",
    };
  }
  if (!pinIsPower && pin.pinType === "signal" && isPowerRole(otherRole)) {
    return {
      id: "pin-power-signal-mismatch",
      aspect: "pin-capability",
      status: "error",
      message: `Cannot connect signal pin "${pinLabel}" directly to power interface "${otherInterface.name}".`,
      correctiveAction: "Wire signal pins to signal I/O and power pins to power rails.",
    };
  }

  if (
    (pin.direction === "output" && otherRole === "signal-output") ||
    (pin.direction === "output" && otherRole === "power-output")
  ) {
    return {
      id: "pin-signal-output-contention",
      aspect: "pin-capability",
      status: "error",
      message: `Direction contention: output pin "${pinLabel}" connects to active ${otherRole} "${otherInterface.name}".`,
      correctiveAction: "Connect an output pin to an input or bidirectional endpoint.",
    };
  }

  if (requestedSignal && pin.pinType === "signal") {
    const supported = getEffectivePinSignalTypes(pin);
    if (!supported.includes(requestedSignal)) {
      return {
        id: "pin-signal-unsupported",
        aspect: "pin-capability",
        status: "error",
        message: `Pin "${pinLabel}" does not support "${requestedSignal}" signalling.`,
        correctiveAction: `Assign a pin supporting "${requestedSignal}".`,
      };
    }
  }

  return {
    id: "pin-capability-ok",
    aspect: "pin-capability",
    status: "pass",
    message: `Pin "${pinLabel}" compatible with "${otherInterface.name}".`,
  };
}

function evaluatePinCapabilities(
  sourcePin: ElectricalPinSpec,
  targetPin: ElectricalPinSpec,
  requestedSignal?: ElectricalSignalType
): ElectricalCompatibilityCheck {
  const srcIsGround = Boolean(sourcePin.isGround || sourcePin.pinType === "ground");
  const dstIsGround = Boolean(targetPin.isGround || targetPin.pinType === "ground");

  if (srcIsGround || dstIsGround) {
    if (srcIsGround && dstIsGround) {
      return {
        id: "pin-ground-match",
        aspect: "pin-capability",
        status: "pass",
        message: `Ground reference pins (${sourcePin.pinName} -> ${targetPin.pinName}) match.`,
      };
    }
    return {
      id: "pin-ground-mismatch",
      aspect: "pin-capability",
      status: "error",
      message: `Cannot connect ground pin "${srcIsGround ? sourcePin.pinName : targetPin.pinName}" to non-ground pin "${srcIsGround ? targetPin.pinName : sourcePin.pinName}".`,
      correctiveAction: "Connect ground pins only to ground reference pins.",
    };
  }

  const srcIsPower = Boolean(
    sourcePin.isPower ||
      sourcePin.pinType === "power" ||
      sourcePin.role === "power-input" ||
      sourcePin.role === "power-output"
  );
  const dstIsPower = Boolean(
    targetPin.isPower ||
      targetPin.pinType === "power" ||
      targetPin.role === "power-input" ||
      targetPin.role === "power-output"
  );

  if (srcIsPower || dstIsPower) {
    if (srcIsPower && dstIsPower) {
      if (sourcePin.direction === "output" && targetPin.direction === "output") {
        return {
          id: "pin-power-contention",
          aspect: "pin-capability",
          status: "error",
          message: `Power output contention between "${sourcePin.pinName}" and "${targetPin.pinName}".`,
          correctiveAction: "Connect a power output pin to a power input or bidirectional pin.",
        };
      }
      return {
        id: "pin-power-match",
        aspect: "pin-capability",
        status: "pass",
        message: `Power terminals (${sourcePin.pinName} -> ${targetPin.pinName}) are electrically compatible in role.`,
      };
    }
    return {
      id: "pin-power-signal-mismatch",
      aspect: "pin-capability",
      status: "error",
      message: `Cannot connect power pin "${srcIsPower ? sourcePin.pinName : targetPin.pinName}" directly to signal pin "${srcIsPower ? targetPin.pinName : sourcePin.pinName}".`,
      correctiveAction: "Wire power pins to power rails and signal pins to signal I/O.",
    };
  }

  // Signal pin direction check
  if (sourcePin.direction === "output" && targetPin.direction === "output") {
    return {
      id: "pin-signal-output-contention",
      aspect: "pin-capability",
      status: "error",
      message: `Pin direction contention: both "${sourcePin.pinName}" and "${targetPin.pinName}" are signal outputs.`,
      correctiveAction: "Connect an output pin to an input or bidirectional pin.",
    };
  }
  if (sourcePin.direction === "input" && targetPin.direction === "input") {
    return {
      id: "pin-signal-input-to-input",
      aspect: "pin-capability",
      status: "warning",
      message: `Both pins "${sourcePin.pinName}" and "${targetPin.pinName}" are inputs with no active driver.`,
      correctiveAction: "Assign a bidirectional or output-capable pin on the driving endpoint.",
    };
  }

  const srcSignals = getEffectivePinSignalTypes(sourcePin);
  const dstSignals = getEffectivePinSignalTypes(targetPin);

  if (requestedSignal) {
    const srcSupports = srcSignals.includes(requestedSignal);
    const dstSupports = dstSignals.includes(requestedSignal);

    if (!srcSupports || !dstSupports) {
      return {
        id: "pin-signal-unsupported",
        aspect: "pin-capability",
        status: "error",
        message: `Pin "${!srcSupports ? sourcePin.pinName : targetPin.pinName}" does not support "${requestedSignal}" signalling.`,
        correctiveAction: `Assign a pin supporting "${requestedSignal}" instead of assuming all GPIOs are interchangeable.`,
      };
    }
  }

  const shared = srcSignals.filter((s) => dstSignals.includes(s));
  if (
    sourcePin.pinType === "signal" &&
    targetPin.pinType === "signal" &&
    srcSignals.length > 0 &&
    dstSignals.length > 0 &&
    shared.length === 0
  ) {
    return {
      id: "pin-protocol-disjoint",
      aspect: "pin-capability",
      status: "error",
      message: `Signal pin "${sourcePin.pinName}" (${srcSignals.join(",")}) shares no compatible protocol with "${targetPin.pinName}" (${dstSignals.join(",")}).`,
      correctiveAction: "Connect compatible signal/protocol pins or add a protocol converter.",
    };
  }

  return {
    id: "pin-capability-ok",
    aspect: "pin-capability",
    status: "pass",
    message: `Pin capabilities compatible (${sourcePin.pinName} -> ${targetPin.pinName}).`,
  };
}

function evaluateConnectorCompatibility(
  srcConn?: ElectricalConnectorSpec | null,
  dstConn?: ElectricalConnectorSpec | null
): ElectricalCompatibilityCheck {
  if (!srcConn || !dstConn) {
    return {
      id: "connector-missing",
      aspect: "connector-physical",
      status: "unknown",
      message: "Connector metadata unavailable for one or both interfaces.",
      provenance: { method: "unknown", notes: "Connector metadata omitted." },
    };
  }
  if (
    srcConn.connectorType === "unknown" ||
    dstConn.connectorType === "unknown"
  ) {
    return {
      id: "connector-unknown",
      aspect: "connector-physical",
      status: "unknown",
      message: `Physical connector (${srcConn.name} -> ${dstConn.name}) is unverified.`,
      provenance: {
        method: "unknown",
        notes: "At least one connector type is unknown.",
      },
    };
  }

  const compatible =
    srcConn.connectorType === dstConn.connectorType ||
    srcConn.compatibleConnectorTypes?.includes(dstConn.connectorType) ||
    dstConn.compatibleConnectorTypes?.includes(srcConn.connectorType);

  if (!compatible) {
    return {
      id: "connector-mismatch",
      aspect: "connector-physical",
      status: "warning",
      message: `Physical connector mismatch: "${srcConn.connectorType}" vs "${dstConn.connectorType}".`,
      correctiveAction:
        "Use a physical harness adapter or matching connector termination.",
      provenance: combineProvenance(srcConn.provenance, dstConn.provenance),
    };
  }

  return {
    id: "connector-match",
    aspect: "connector-physical",
    status: "pass",
    message: `Physical connector family "${srcConn.connectorType}" matches cleanly.`,
    provenance: combineProvenance(srcConn.provenance, dstConn.provenance),
  };
}

/**
- Evaluates electrical and physical compatibility between two electrical component endpoints
- without assuming certainty when voltage, current, or pin specifications are missing.
 */
export function evaluateElectricalCompatibility(params: {
  readonly sourceComponent: ElectricalComponentSpec;
  readonly sourceInterface: ElectricalInterfaceSpec;
  readonly sourcePin?: ElectricalPinSpec | null;
  readonly sourceConnector?: ElectricalConnectorSpec | null;
  readonly targetComponent: ElectricalComponentSpec;
  readonly targetInterface: ElectricalInterfaceSpec;
  readonly targetPin?: ElectricalPinSpec | null;
  readonly targetConnector?: ElectricalConnectorSpec | null;
  readonly signalProtocol?: ElectricalSignalType;
}): ElectricalCompatibilityResult {
  const {
    sourceComponent,
    sourceInterface,
    targetComponent,
    targetInterface,
    sourcePin,
    targetPin,
    sourceConnector,
    targetConnector,
    signalProtocol,
  } = params;

  const checks: ElectricalCompatibilityCheck[] = [];
  const conditionsEvaluated: string[] = [];
  const warnings: string[] = [];
  const assumptions: string[] = Array.from(
    new Set([
      ...(sourceComponent.assumptions ?? []),
      ...(targetComponent.assumptions ?? []),
    ])
  );
  const missingInformation: string[] = [];

  // 1. Endpoint role compatibility (accounting for explicit pin roles on multi-pin interfaces)
  conditionsEvaluated.push("interface-role");
  const sRole = resolveEffectiveEndpointRole(sourceInterface, sourcePin);
  const tRole = resolveEffectiveEndpointRole(targetInterface, targetPin);
  const sLabel = sourcePin ? `${sourceInterface.name}:${sourcePin.pinName}` : sourceInterface.name;
  const tLabel = targetPin ? `${targetInterface.name}:${targetPin.pinName}` : targetInterface.name;

  let roleValid = true;
  if (sRole === "ground" || tRole === "ground") {
    if (sRole !== "ground" || tRole !== "ground") {
      roleValid = false;
      checks.push({
        id: "role-ground-short",
        aspect: "ground-reference",
        status: "error",
        message: `Cannot connect ${sRole} "${sLabel}" directly to ${tRole} "${tLabel}" (short/reference fault).`,
        correctiveAction:
          "Connect ground pins/interfaces only to ground references and power outputs to power inputs.",
      });
    } else {
      checks.push({
        id: "role-ground-ok",
        aspect: "ground-reference",
        status: "pass",
        message: "Common ground reference connection valid.",
      });
    }
  } else if (isPowerRole(sRole) && isSignalRole(tRole)) {
    roleValid = false;
    checks.push({
      id: "role-power-to-signal",
      aspect: "interface-role",
      status: "error",
      message: `Cannot wire high-power endpoint "${sLabel}" directly into signal endpoint "${tLabel}".`,
      correctiveAction:
        "Use dedicated power supply pins (VIN/VCC) for power and GPIO pins for signals.",
    });
  } else if (isSignalRole(sRole) && isPowerRole(tRole)) {
    roleValid = false;
    checks.push({
      id: "role-signal-to-power",
      aspect: "interface-role",
      status: "error",
      message: `Signal endpoint "${sLabel}" cannot directly power "${tLabel}".`,
      correctiveAction:
        "Drive power loads through a motor driver, ESC, relay, or power distribution bus.",
    });
  } else if (
    (sRole === "power-output" && tRole === "power-output") ||
    (sRole === "signal-output" && tRole === "signal-output")
  ) {
    roleValid = false;
    checks.push({
      id: "role-output-contention",
      aspect: "signal-direction",
      status: "error",
      message: `Direction contention: both "${sLabel}" and "${tLabel}" are active ${sRole}s.`,
      correctiveAction:
        "Connect an output endpoint to an input or bidirectional endpoint.",
    });
  } else if (
    (sRole === "power-input" && tRole === "power-input") ||
    (sRole === "signal-input" && tRole === "signal-input")
  ) {
    checks.push({
      id: "role-input-to-input",
      aspect: "signal-direction",
      status: "warning",
      message: `Both "${sLabel}" and "${tLabel}" are inputs with no active source driver.`,
      correctiveAction:
        "Connect an output driver/source or specify bidirectional roles if shared bus.",
    });
  } else {
    checks.push({
      id: "role-compatible",
      aspect: "interface-role",
      status: "pass",
      message: `Endpoint roles (${sRole} -> ${tRole}) match cleanly.`,
    });
  }

  // 2. Voltage compatibility
  const isPowerPair =
    isPowerCapableRole(sRole) &&
    isPowerCapableRole(tRole) &&
    (isPowerRole(sRole) || isPowerRole(tRole));
  const isSignalPair = isSignalRole(sRole) && isSignalRole(tRole);

  const powerDir = isPowerPair
    ? resolvePowerDirection(
        sourceComponent,
        sRole,
        targetComponent,
        tRole
      )
    : { valid: false, shouldReverse: false };

  const supplyComponent = powerDir.shouldReverse
    ? targetComponent
    : sourceComponent;
  const loadComponent = powerDir.shouldReverse
    ? sourceComponent
    : targetComponent;
  const supplyInterface = powerDir.shouldReverse
    ? targetInterface
    : sourceInterface;
  const supplyRole = powerDir.shouldReverse ? tRole : sRole;
  const supplyPin = powerDir.shouldReverse ? targetPin : sourcePin;
  const loadInterface = powerDir.shouldReverse
    ? sourceInterface
    : targetInterface;
  const loadPin = powerDir.shouldReverse ? sourcePin : targetPin;

  const supplyPowerRole = supplyComponent.driverOrRegulatorSpec?.powerRole;
  const supplyIsPassThrough =
    supplyComponent.componentType === "switch" ||
    supplyComponent.componentType === "pdb" ||
    supplyComponent.componentType === "passive" ||
    (supplyComponent.componentType === "motor-driver" &&
      !supplyInterface.interfaceId.includes("bec") &&
      supplyPowerRole !== "buck" &&
      supplyPowerRole !== "boost" &&
      supplyPowerRole !== "linear") ||
    supplyPowerRole === "switch" ||
    supplyPowerRole === "fuse" ||
    supplyPowerRole === "pdb" ||
    supplyPowerRole === "pass-through";

  // 1b. Motor driver topology check (3-phase brushless ESC vs brushed DC H-bridge vs servo PWM)
  let emittedDriverTopologyMismatch = false;
  if (roleValid && isPowerPair && loadComponent.componentType === "motor") {
    const loadIs3Phase = isThreePhaseBrushlessMotor(loadComponent, loadInterface);
    const supplyIs3PhaseEsc = isThreePhaseBrushlessEsc(
      supplyComponent,
      supplyInterface
    );
    const supplyIsServoPwm = isServoPwmDriver(supplyComponent);
    if (supplyIsServoPwm && !supplyInterface.interfaceId.includes("bec")) {
      emittedDriverTopologyMismatch = true;
      conditionsEvaluated.push("driver-topology");
      checks.push({
        id: "driver-topology-mismatch",
        aspect: "interface-role",
        status: "error",
        message: `Incompatible motor driver topology: servo PWM controller "${supplyComponent.model ?? "Servo controller"}" cannot power or drive "${loadComponent.model ?? "motor"}".`,
        correctiveAction:
          "Use an H-bridge / brushed DC ESC for brushed motors or a 3-phase brushless ESC for brushless motors; reserve servo-PWM outputs for servo actuators.",
      });
    } else if (
      loadIs3Phase &&
      supplyComponent.componentType === "motor-driver" &&
      !supplyIs3PhaseEsc
    ) {
      emittedDriverTopologyMismatch = true;
      conditionsEvaluated.push("driver-topology");
      checks.push({
        id: "driver-topology-mismatch",
        aspect: "interface-role",
        status: "error",
        message: `Incompatible motor driver topology: "${supplyComponent.model ?? "DC motor driver"}" outputs brushed DC drive, which cannot commutate 3-phase brushless motor "${loadComponent.model ?? "brushless motor"}".`,
        correctiveAction:
          "Use a 3-phase brushless ESC (U/V/W phase outputs) sized for the motor's voltage and burst current.",
      });
    } else if (
      !loadIs3Phase &&
      supplyIs3PhaseEsc &&
      !supplyInterface.interfaceId.includes("bec")
    ) {
      emittedDriverTopologyMismatch = true;
      conditionsEvaluated.push("driver-topology");
      checks.push({
        id: "driver-topology-mismatch",
        aspect: "interface-role",
        status: "error",
        message: `Incompatible motor driver topology: 3-phase brushless ESC "${supplyComponent.model ?? "Brushless ESC"}" cannot drive brushed DC motor "${loadComponent.model ?? "DC motor"}".`,
        correctiveAction:
          "Use a brushed DC ESC or H-bridge motor driver for brushed DC motors, or pair this ESC with a 3-phase brushless motor.",
      });
    }
  } else if (
    roleValid &&
    isPowerPair &&
    isServoActuator(loadComponent) &&
    supplyComponent.componentType === "motor-driver" &&
    !isServoPwmDriver(supplyComponent) &&
    !supplyInterface.interfaceId.includes("bec")
  ) {
    emittedDriverTopologyMismatch = true;
    conditionsEvaluated.push("driver-topology");
    checks.push({
      id: "driver-topology-mismatch",
      aspect: "interface-role",
      status: "error",
      message: `Incompatible motor driver topology: "${supplyComponent.model ?? "Motor driver"}" cannot directly drive servo actuator "${loadComponent.model ?? "Servo"}".`,
      correctiveAction:
        "Power servos from a regulated 5–6 V rail or ESC BEC and drive their control pin from a servo-PWM output (e.g. PCA9685 or MCU PWM).",
    });
  }

  // Catch servo-PWM signal outputs (e.g. PCA9685 pca-pwm-out) wired directly to DC/brushless motors
  if (!emittedDriverTopologyMismatch && sRole !== "ground" && tRole !== "ground") {
    const srcIsServoPwm = isServoPwmDriver(sourceComponent);
    const tgtIsServoPwm = isServoPwmDriver(targetComponent);
    const srcIsMotor = sourceComponent.componentType === "motor";
    const tgtIsMotor = targetComponent.componentType === "motor";
    if (
      (srcIsServoPwm && tgtIsMotor && !sourceInterface.interfaceId.includes("bec")) ||
      (tgtIsServoPwm && srcIsMotor && !targetInterface.interfaceId.includes("bec"))
    ) {
      const driver = srcIsServoPwm ? sourceComponent : targetComponent;
      const motor = srcIsServoPwm ? targetComponent : sourceComponent;
      conditionsEvaluated.push("driver-topology");
      checks.push({
        id: "driver-topology-mismatch",
        aspect: "interface-role",
        status: "error",
        message: `Incompatible motor driver topology: servo PWM controller "${driver.model ?? "Servo controller"}" cannot drive ${isThreePhaseBrushlessMotor(motor, srcIsServoPwm ? targetInterface : sourceInterface) ? "3-phase brushless" : "brushed DC"} motor "${motor.model ?? "motor"}".`,
        correctiveAction:
          "Use an H-bridge / brushed DC ESC for brushed motors or a 3-phase brushless ESC for brushless motors; reserve servo-PWM outputs for servo actuators.",
      });
    }
  }

  if (roleValid && sRole !== "ground" && tRole !== "ground") {
    conditionsEvaluated.push("voltage");

    if (isSignalPair) {
      const reverseSignal =
        (sRole === "signal-input" &&
          (tRole === "signal-output" || tRole === "signal-bidirectional")) ||
        (sRole === "signal-bidirectional" && tRole === "signal-output");

      const drvV = reverseSignal
        ? targetPin?.supportedVoltage ?? targetInterface.voltageSpec
        : sourcePin?.supportedVoltage ?? sourceInterface.voltageSpec;
      const rcvV = reverseSignal
        ? sourcePin?.supportedVoltage ?? sourceInterface.voltageSpec
        : targetPin?.supportedVoltage ?? targetInterface.voltageSpec;

      const drvHigh = getLogicHighVoltage(drvV);
      const rcvMax = rcvV?.maxV ?? rcvV?.logicLevelV ?? rcvV?.nominalV;
      const rcvMinHigh =
        rcvV?.minV !== undefined && rcvV.minV > 0 ? rcvV.minV : undefined;

      const isBidirectional =
        sRole === "signal-bidirectional" &&
        tRole === "signal-bidirectional" &&
        !reverseSignal;

      const rcvHigh = getLogicHighVoltage(rcvV);
      const drvMax = drvV?.maxV ?? drvV?.logicLevelV ?? drvV?.nominalV;
      const drvMinHigh =
        drvV?.minV !== undefined && drvV.minV > 0 ? drvV.minV : undefined;

      if (drvHigh === undefined || rcvMax === undefined) {
        missingInformation.push(
          "Logic voltage level missing on at least one signal endpoint."
        );
        checks.push({
          id: "voltage-unknown",
          aspect: "voltage",
          status: "unknown",
          message:
            "Signal voltage compatibility unverified because logic level is missing.",
          correctiveAction:
            "Populate datasheet logic voltage levels for both signal endpoints.",
        });
      } else if (drvHigh > rcvMax + 0.05) {
        checks.push({
          id: "voltage-overvoltage",
          aspect: "voltage",
          status: "error",
          message: `Logic overvoltage hazard: ${drvHigh.toFixed(1)}V signal exceeds receiver max ${rcvMax.toFixed(1)}V.`,
          correctiveAction:
            "Insert a logic-level shifter or voltage divider between 5V and 3.3V domains.",
        });
      } else if (
        isBidirectional &&
        rcvHigh !== undefined &&
        drvMax !== undefined &&
        rcvHigh > drvMax + 0.05
      ) {
        checks.push({
          id: "voltage-overvoltage",
          aspect: "voltage",
          status: "error",
          message: `Bidirectional bus overvoltage hazard: ${rcvHigh.toFixed(1)}V peer exceeds ${drvMax.toFixed(1)}V max.`,
          correctiveAction:
            "Insert a bidirectional logic-level shifter (e.g., MOSFET I2C level shifter).",
        });
      } else if (rcvMinHigh !== undefined && drvHigh < rcvMinHigh - 0.05) {
        checks.push({
          id: "voltage-undervoltage",
          aspect: "voltage",
          status: "warning",
          message: `Logic HIGH (${drvHigh.toFixed(1)}V) may be below receiver threshold (${rcvMinHigh.toFixed(1)}V).`,
          correctiveAction:
            "Verify input VIH threshold or add a logic-level shifter.",
        });
      } else if (
        isBidirectional &&
        rcvHigh !== undefined &&
        drvMinHigh !== undefined &&
        rcvHigh < drvMinHigh - 0.05
      ) {
        checks.push({
          id: "voltage-undervoltage",
          aspect: "voltage",
          status: "warning",
          message: `Bidirectional peer logic HIGH (${rcvHigh.toFixed(1)}V) may be below threshold (${drvMinHigh.toFixed(1)}V).`,
          correctiveAction:
            "Verify bidirectional VIH thresholds or add a level shifter.",
        });
      } else {
        checks.push({
          id: "voltage-ok",
          aspect: "voltage",
          status: "pass",
          message: `Logic levels compatible (${drvHigh.toFixed(1)}V within ${rcvMax.toFixed(1)}V max).`,
        });
      }
    } else {
      // Power / passive voltage window check
      const rawSrcV = supplyPin?.supportedVoltage ?? supplyInterface.voltageSpec;
      const rawDstV = loadPin?.supportedVoltage ?? loadInterface.voltageSpec;

      const srcMin =
        rawSrcV?.minV ??
        rawSrcV?.nominalV ??
        supplyComponent.driverOrRegulatorSpec?.outputVoltageRangeV?.minV ??
        supplyComponent.batterySpec?.minOperatingVoltageV ??
        supplyComponent.batterySpec?.nominalVoltageV;
      const srcMax =
        rawSrcV?.maxV ??
        rawSrcV?.nominalV ??
        supplyComponent.driverOrRegulatorSpec?.outputVoltageRangeV?.maxV ??
        supplyComponent.batterySpec?.maxVoltageV ??
        supplyComponent.batterySpec?.nominalVoltageV;
      const dstMin =
        rawDstV?.minV ??
        rawDstV?.nominalV ??
        loadComponent.motorSpec?.minVoltageV ??
        loadComponent.motorSpec?.nominalVoltageV ??
        loadComponent.driverOrRegulatorSpec?.inputVoltageRangeV?.minV ??
        loadComponent.controllerSpec?.inputVoltageRangeV?.minV;
      const dstMax =
        rawDstV?.maxV ??
        rawDstV?.nominalV ??
        loadComponent.motorSpec?.maxVoltageV ??
        loadComponent.motorSpec?.nominalVoltageV ??
        loadComponent.driverOrRegulatorSpec?.inputVoltageRangeV?.maxV ??
        loadComponent.controllerSpec?.inputVoltageRangeV?.maxV;

      if (
        supplyIsPassThrough &&
        (supplyRole === "power-output" || supplyRole === "passive")
      ) {
        checks.push({
          id: "voltage-passthrough-deferred",
          aspect: "voltage",
          status: "pass",
          message:
            "Pass-through branch propagates upstream supply voltage (verified in power-path analysis).",
        });
      } else if (
        srcMax === undefined ||
        srcMin === undefined ||
        dstMax === undefined ||
        dstMin === undefined
      ) {
        missingInformation.push(
          "Operating voltage bounds missing on at least one endpoint."
        );
        checks.push({
          id: "voltage-unknown",
          aspect: "voltage",
          status: "unknown",
          message:
            "Voltage compatibility unverified because operating voltage range is missing.",
          correctiveAction:
            "Populate datasheet or measured voltage specifications for both components.",
        });
      } else if (srcMax > dstMax + 0.05) {
        checks.push({
          id: "voltage-overvoltage",
          aspect: "voltage",
          status: "error",
          message: `Overvoltage hazard: source reaches ${srcMax.toFixed(1)}V, exceeding target max ${dstMax.toFixed(1)}V.`,
          correctiveAction:
            "Insert a voltage regulator / DC-DC buck converter or select a compatible supply voltage.",
        });
      } else if (srcMax < dstMin - 0.05) {
        checks.push({
          id: "voltage-undervoltage",
          aspect: "voltage",
          status: "error",
          message: `Undervoltage mismatch: supply max (${srcMax.toFixed(1)}V) is below required minimum ${dstMin.toFixed(1)}V.`,
          correctiveAction: `Provide a supply >= ${dstMin.toFixed(1)}V (higher cell-count battery or boost regulator).`,
        });
      } else if (srcMin < dstMin - 0.05) {
        checks.push({
          id: "voltage-partial-sag",
          aspect: "voltage",
          status: "warning",
          message: `Low-voltage margin: supply minimum (${srcMin.toFixed(1)}V) dips below required minimum ${dstMin.toFixed(1)}V.`,
          correctiveAction: `Ensure supply stays >= ${dstMin.toFixed(1)}V or use a regulated rail.`,
        });
      } else {
        checks.push({
          id: "voltage-ok",
          aspect: "voltage",
          status: "pass",
          message: `Voltage envelope compatible (${srcMin.toFixed(1)}–${srcMax.toFixed(1)}V within ${dstMin.toFixed(1)}–${dstMax.toFixed(1)}V).`,
        });
      }
    }
  }

  // 3. Current limit compatibility (continuous-to-continuous & peak-to-peak)
  if (roleValid && isPowerPair) {
    conditionsEvaluated.push("current");
    const srcCap = supplyPin?.currentLimits ?? supplyInterface.currentSpec;
    const dstDraw = loadPin?.currentLimits ?? loadInterface.currentSpec;

    const srcContA =
      srcCap?.maxContinuousA ??
      supplyComponent.driverOrRegulatorSpec?.continuousCurrentPerChannelA ??
      supplyComponent.batterySpec?.maxContinuousDischargeA;
    const srcPeakA =
      srcCap?.peakOrStallA ??
      supplyComponent.driverOrRegulatorSpec?.peakCurrentA ??
      supplyComponent.batterySpec?.peakDischargeA ??
      srcContA;
    const dstContA =
      dstDraw?.maxContinuousA ??
      dstDraw?.nominalA ??
      loadComponent.motorSpec?.ratedCurrentA;
    const dstPeakA =
      dstDraw?.peakOrStallA ?? loadComponent.motorSpec?.stallCurrentA;

    if (
      srcContA === undefined ||
      (dstContA === undefined && dstPeakA === undefined)
    ) {
      missingInformation.push(
        "Current limit / load draw unknown on one or both power endpoints."
      );
      checks.push({
        id: "current-unknown",
        aspect: "current",
        status: "unknown",
        message:
          "Current capacity margin is unknown due to missing continuous/peak current ratings.",
      });
    } else {
      const contExceeded =
        dstContA !== undefined && dstContA > srcContA + 1e-6;
      const peakExceeded =
        dstPeakA !== undefined &&
        srcPeakA !== undefined &&
        dstPeakA > srcPeakA + 1e-6;

      if (contExceeded) {
        checks.push({
          id: "current-overload",
          aspect: "current",
          status: "warning",
          message: `Continuous load current (${dstContA.toFixed(2)}A) exceeds supply continuous limit (${srcContA.toFixed(2)}A); minimum ${dstContA.toFixed(2)}A continuous required.`,
          correctiveAction: `Use a supply/driver rated for at least ${dstContA.toFixed(2)}A continuous current or route high current through a battery PDB.`,
        });
      }
      if (peakExceeded) {
        checks.push({
          id: "current-overload",
          aspect: "current",
          status: "warning",
          message: `Load peak/stall current (${dstPeakA.toFixed(2)}A) exceeds source peak/stall limit (${srcPeakA.toFixed(2)}A); minimum ${dstPeakA.toFixed(2)}A peak/stall required.`,
          correctiveAction: `Use a supply/driver rated for at least ${dstPeakA.toFixed(2)}A peak/stall current or add current limiting for stall conditions.`,
        });
      }
      if (!contExceeded && !peakExceeded) {
        const displayReq = dstContA ?? dstPeakA ?? 0;
        checks.push({
          id: "current-ok",
          aspect: "current",
          status: "pass",
          message: `Current demand (${displayReq.toFixed(2)}A) is within supply capability (${srcContA.toFixed(2)}A cont).`,
        });
      }
    }
  }

  // 4. Signal / protocol compatibility (when specific pins aren't both provided, check at interface level)
  const hasBothPins = Boolean(sourcePin && targetPin);
  if (roleValid && (isSignalRole(sRole) || isSignalRole(tRole)) && !hasBothPins) {
    conditionsEvaluated.push("signal-protocol");
    const srcSignals = sourcePin
      ? getEffectivePinSignalTypes(sourcePin)
      : (sourceInterface.supportedSignals ?? []);
    const dstSignals = targetPin
      ? getEffectivePinSignalTypes(targetPin)
      : (targetInterface.supportedSignals ?? []);

    if (signalProtocol) {
      if (
        !srcSignals.includes(signalProtocol) ||
        !dstSignals.includes(signalProtocol)
      ) {
        checks.push({
          id: "protocol-unsupported",
          aspect: "signal-protocol",
          status: "error",
          message: `Protocol "${signalProtocol}" not supported on both "${sLabel}" and "${tLabel}".`,
          correctiveAction:
            "Select matching protocol pins or add interface bridge hardware.",
        });
      } else {
        checks.push({
          id: "protocol-ok",
          aspect: "signal-protocol",
          status: "pass",
          message: `Signal protocol "${signalProtocol}" supported cleanly on both endpoints.`,
        });
      }
    } else if (srcSignals.length > 0 && dstSignals.length > 0) {
      const common = srcSignals.filter((s) => dstSignals.includes(s));
      if (common.length === 0) {
        checks.push({
          id: "signal-disjoint",
          aspect: "signal-protocol",
          status: "error",
          message: `No overlapping signal type between "${srcSignals.join(",")}" and "${dstSignals.join(",")}".`,
          correctiveAction:
            "Match signal domains or use compatible I/O ports.",
        });
      } else {
        checks.push({
          id: "signal-overlap-ok",
          aspect: "signal-protocol",
          status: "pass",
          message: `Compatible signal type(s): ${common.join(", ")}.`,
        });
      }
    }
  }

  // 5. Pin-level capabilities (both pins or single pin vs. peer interface)
  if (sourcePin && targetPin) {
    conditionsEvaluated.push("pin-capability");
    checks.push(evaluatePinCapabilities(sourcePin, targetPin, signalProtocol));
  } else if (sourcePin) {
    conditionsEvaluated.push("pin-capability");
    checks.push(
      evaluateSinglePinAgainstInterface(
        sourcePin,
        sourcePin.pinName,
        targetInterface,
        tRole,
        signalProtocol
      )
    );
  } else if (targetPin) {
    conditionsEvaluated.push("pin-capability");
    checks.push(
      evaluateSinglePinAgainstInterface(
        targetPin,
        targetPin.pinName,
        sourceInterface,
        sRole,
        signalProtocol
      )
    );
  }

  // 6. Connector physical compatibility (distinguished from electrical compatibility)
  if (sourceConnector || targetConnector) {
    conditionsEvaluated.push("connector-physical");
    checks.push(
      evaluateConnectorCompatibility(sourceConnector, targetConnector)
    );
  }

  for (const c of checks) {
    if (c.status === "warning") warnings.push(c.message);
  }

  // Connector-only unknown must not mask electrical compatibility or warnings
  let status: ElectricalCompatibilityStatus = "compatible";
  if (checks.some((c) => c.status === "error")) {
    status = "incompatible";
  } else if (
    checks.some(
      (c) => c.status === "unknown" && c.aspect !== "connector-physical"
    )
  ) {
    status = "unknown";
  } else if (checks.some((c) => c.status === "warning")) {
    status = "compatible-with-warnings";
  } else if (checks.length > 0 && checks.every((c) => c.status === "unknown")) {
    status = "unknown";
  }

  const primaryError = checks.find((c) => c.status === "error");
  const primaryUnknown = checks.find(
    (c) => c.status === "unknown" && c.aspect !== "connector-physical"
  );
  const primaryWarning = checks.find((c) => c.status === "warning");

  const reason =
    primaryError?.message ??
    (status === "unknown" ? primaryUnknown?.message : undefined) ??
    primaryWarning?.message ??
    checks.find((c) => c.status === "pass")?.message ??
    checks[0]?.message ??
    "Electrical connection validated cleanly.";

  const correctiveAction =
    primaryError?.correctiveAction ??
    primaryWarning?.correctiveAction ??
    (status === "unknown" ? primaryUnknown?.correctiveAction : undefined);

  return {
    status,
    reason,
    checks,
    conditionsEvaluated,
    warnings,
    assumptions,
    missingInformation,
    correctiveAction,
    provenance: combineProvenance(
      sourcePin?.provenance ??
        sourceInterface.provenance ??
        sourceComponent.provenance,
      targetPin?.provenance ??
        targetInterface.provenance ??
        targetComponent.provenance
    ),
  };
}