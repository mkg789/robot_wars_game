import type {
  ComponentProjectDocument,
  HardwareCategory,
  ValidationIssue,
} from "../../contracts";

const ELECTRICAL_ACTIVE_CATEGORIES = new Set<HardwareCategory>([
  "controllers",
  "sensors",
  "motors",
  "batteries",
  "motor-drivers",
  "communication-modules",
]);

export function runElectricalValidationRules(
  doc: ComponentProjectDocument
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const {
    nominalVoltageV,
    minVoltageV,
    maxVoltageV,
    maxContinuousCurrentA,
    peakCurrentA,
    connectors,
    pins,
  } = doc.specifications;

  if (nominalVoltageV !== undefined && nominalVoltageV < 0) {
    issues.push({
      code: "ELECTRICAL_NOMINAL_V_NEGATIVE",
      severity: "error",
      domain: "electrical",
      section: "specifications",
      fieldPath: "specifications.nominalVoltageV",
      message: "Nominal voltage cannot be negative.",
    });
  }

  if (
    minVoltageV !== undefined &&
    maxVoltageV !== undefined &&
    minVoltageV > maxVoltageV
  ) {
    issues.push({
      code: "ELECTRICAL_VOLTAGE_RANGE_INVERTED",
      severity: "error",
      domain: "electrical",
      section: "specifications",
      fieldPath: "specifications.minVoltageV",
      message: `Minimum voltage (${minVoltageV}V) cannot exceed maximum voltage (${maxVoltageV}V).`,
    });
  }

  if (
    nominalVoltageV !== undefined &&
    ((minVoltageV !== undefined && nominalVoltageV < minVoltageV) ||
      (maxVoltageV !== undefined && nominalVoltageV > maxVoltageV))
  ) {
    issues.push({
      code: "ELECTRICAL_NOMINAL_OUTSIDE_RANGE",
      severity: "warning",
      domain: "electrical",
      section: "specifications",
      fieldPath: "specifications.nominalVoltageV",
      message: `Nominal voltage (${nominalVoltageV}V) lies outside [${minVoltageV ?? "?"}V, ${maxVoltageV ?? "?"}V].`,
    });
  }

  if (
    (maxContinuousCurrentA !== undefined && maxContinuousCurrentA < 0) ||
    (peakCurrentA !== undefined && peakCurrentA < 0)
  ) {
    issues.push({
      code: "ELECTRICAL_CURRENT_NEGATIVE",
      severity: "error",
      domain: "electrical",
      section: "specifications",
      fieldPath: "specifications.maxContinuousCurrentA",
      message: "Current limits cannot be negative.",
    });
  } else if (
    maxContinuousCurrentA !== undefined &&
    peakCurrentA !== undefined &&
    maxContinuousCurrentA > peakCurrentA
  ) {
    issues.push({
      code: "ELECTRICAL_CONTINUOUS_EXCEEDS_PEAK",
      severity: "error",
      domain: "electrical",
      section: "specifications",
      fieldPath: "specifications.maxContinuousCurrentA",
      message: `Max continuous current (${maxContinuousCurrentA}A) cannot exceed peak current (${peakCurrentA}A).`,
    });
  }

  const connectorIds = new Set<string>();
  for (const connector of connectors) {
    if (!connector.connectorId.trim()) {
      issues.push({
        code: "ELECTRICAL_CONNECTOR_ID_REQUIRED",
        severity: "error",
        domain: "electrical",
        section: "specifications",
        fieldPath: "specifications.connectors",
        message: "Connector ID cannot be empty.",
      });
    } else if (connectorIds.has(connector.connectorId)) {
      issues.push({
        code: "ELECTRICAL_CONNECTOR_ID_DUPLICATE",
        severity: "error",
        domain: "electrical",
        section: "specifications",
        fieldPath: "specifications.connectors",
        message: `Duplicate connector ID "${connector.connectorId}".`,
      });
    }
    connectorIds.add(connector.connectorId);

    if (connector.pinCount <= 0) {
      issues.push({
        code: "ELECTRICAL_CONNECTOR_PIN_COUNT",
        severity: "error",
        domain: "electrical",
        section: "specifications",
        fieldPath: "specifications.connectors",
        message: `Connector "${connector.label || connector.connectorId}" must have pinCount >= 1.`,
      });
    }
  }

  const seenPinIds = new Set<string>();
  const seenPinNumbers = new Set<number>();

  for (const pin of pins) {
    if (!pin.pinId.trim() || !pin.pinName.trim()) {
      issues.push({
        code: "ELECTRICAL_PIN_IDENTITY_REQUIRED",
        severity: "error",
        domain: "electrical",
        section: "specifications",
        fieldPath: "specifications.pins",
        message: `Pin #${pin.pinNumber} requires both a non-empty pinId and pinName.`,
      });
    }

    if (seenPinIds.has(pin.pinId)) {
      issues.push({
        code: "ELECTRICAL_PIN_ID_DUPLICATE",
        severity: "error",
        domain: "electrical",
        section: "specifications",
        fieldPath: "specifications.pins",
        message: `Duplicate electrical pinId "${pin.pinId}".`,
      });
    }
    seenPinIds.add(pin.pinId);

    if (!Number.isInteger(pin.pinNumber) || pin.pinNumber <= 0) {
      issues.push({
        code: "ELECTRICAL_PIN_NUMBER_INVALID",
        severity: "error",
        domain: "electrical",
        section: "specifications",
        fieldPath: "specifications.pins",
        message: `Pin "${pin.pinName || pin.pinId}" must use a positive integer pin number.`,
      });
    } else if (seenPinNumbers.has(pin.pinNumber)) {
      issues.push({
        code: "ELECTRICAL_PIN_NUMBER_DUPLICATE",
        severity: "error",
        domain: "electrical",
        section: "specifications",
        fieldPath: "specifications.pins",
        message: `Duplicate pin number #${pin.pinNumber} on "${pin.pinName}".`,
      });
    }
    seenPinNumbers.add(pin.pinNumber);

    if (
      pin.connectorId &&
      connectors.length > 0 &&
      !connectorIds.has(pin.connectorId)
    ) {
      issues.push({
        code: "ELECTRICAL_PIN_UNKNOWN_CONNECTOR",
        severity: "warning",
        domain: "electrical",
        section: "specifications",
        fieldPath: "specifications.pins",
        message: `Pin "${pin.pinName}" references unknown connector "${pin.connectorId}".`,
      });
    }

    if (
      (pin.pinType === "signal" || pin.pinType === "motor") &&
      pin.signalTypes.length === 0
    ) {
      issues.push({
        code: "ELECTRICAL_SIGNAL_PIN_NO_TYPES",
        severity: "warning",
        domain: "electrical",
        section: "specifications",
        fieldPath: "specifications.pins",
        message: `Pin "${pin.pinName}" has no signalTypes assigned.`,
      });
    }
  }

  if (ELECTRICAL_ACTIVE_CATEGORIES.has(doc.identity.category) && pins.length === 0) {
    issues.push({
      code: "ELECTRICAL_PINS_MISSING",
      severity: "warning",
      domain: "electrical",
      section: "specifications",
      fieldPath: "specifications.pins",
      message: `Category "${doc.identity.category}" usually defines at least power/ground or signal pins.`,
    });
  }

  if (
    (doc.identity.category === "controllers" ||
      doc.identity.category === "sensors") &&
    pins.length > 0 &&
    !pins.some((pin) => pin.pinType === "ground" || pin.isGround)
  ) {
    issues.push({
      code: "ELECTRICAL_GROUND_PIN_MISSING",
      severity: "warning",
      domain: "electrical",
      section: "specifications",
      fieldPath: "specifications.pins",
      message: "No GND pin defined in electrical pinout.",
    });
  }

  return issues;
}
