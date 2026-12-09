import type { HardwareCategory } from "../contracts";

export const DEFAULT_HARDWARE_LIBRARY_BASE_URL = "http://127.0.0.1:4180" as const;
export const HARDWARE_LIBRARY_API_PREFIX = "/api/v1" as const;

export const REMOTE_HARDWARE_CATEGORIES: readonly HardwareCategory[] = [
  "controllers",
  "sensors",
  "motors",
  "wheels",
  "batteries",
  "motor-drivers",
  "communication-modules",
  "structural-components",
];

const KEBAB_CASE_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export type RemoteComponentLifecycleStatus = "draft" | "published" | "archived";

export type RemoteProvenanceMethod =
  | "datasheet"
  | "measured"
  | "estimated"
  | "user-authored";

export interface RemoteProvenance {
  readonly method: RemoteProvenanceMethod;
  readonly verified: boolean;
  readonly source?: string;
  readonly notes?: string;
}

export interface RemoteHardwareDimensions {
  readonly length: number;
  readonly width: number;
  readonly height: number;
}

export type RemoteEnvelopeGeometry =
  | {
      readonly shape: "box";
      readonly length: number;
      readonly width: number;
      readonly height: number;
    }
  | {
      readonly shape: "cylinder";
      readonly radius: number;
      readonly length: number;
      readonly axis: "x" | "y" | "z";
    };

export interface RemoteMountingHoleSpec {
  readonly holeId: string;
  readonly label: string;
  readonly diameterM: number;
  readonly positionM: readonly [number, number];
}

export interface RemoteElectricalConnectorSpec {
  readonly connectorId: string;
  readonly label: string;
  readonly connectorType: string;
  readonly pitchMm?: number;
  readonly pinCount: number;
  readonly positionM?: readonly [number, number, number];
}

export type RemoteElectricalPinType = "power" | "ground" | "signal" | "motor";

export type RemoteElectricalPinRole =
  | "power-input"
  | "power-output"
  | "ground"
  | "signal-input"
  | "signal-output"
  | "signal-bidirectional"
  | "motor-output";

export type RemoteElectricalPinDirection = "input" | "output" | "bidirectional";

export type RemoteElectricalSignalType =
  | "digital"
  | "pwm"
  | "analog"
  | "i2c"
  | "uart"
  | "spi"
  | "can"
  | "usb"
  | "motor-drive";

export interface RemoteElectricalPinSpec {
  readonly pinId: string;
  readonly pinName: string;
  readonly pinNumber: number;
  readonly pinType: RemoteElectricalPinType;
  readonly role: RemoteElectricalPinRole;
  readonly direction: RemoteElectricalPinDirection;
  readonly supportedVoltage?: {
    readonly nominalV?: number;
    readonly minV?: number;
    readonly maxV?: number;
    readonly logicLevelV?: number;
  };
  readonly currentLimits?: {
    readonly nominalA?: number;
    readonly maxContinuousA?: number;
    readonly peakOrStallA?: number;
  };
  readonly signalTypes: readonly RemoteElectricalSignalType[];
  readonly digitalCapable?: boolean;
  readonly pwmCapable?: boolean;
  readonly analogCapable?: boolean;
  readonly isPower?: boolean;
  readonly isGround?: boolean;
  readonly connectorId?: string;
}

export interface RemoteWorkshopElectricalSpecs {
  readonly nominalVoltageV: number;
  readonly minVoltageV?: number;
  readonly maxVoltageV?: number;
  readonly continuousCurrentA?: number;
  readonly peakCurrentA?: number;
}

export interface RemoteControllerProfile {
  readonly controllerType: string;
  readonly processor: string;
  readonly clockMHz: number;
  readonly operatingVoltage: string;
  readonly digitalPins: number;
  readonly pwmChannels: number;
  readonly analogInputs: number;
  readonly boardVariant: string;
  readonly workshopElectrical: RemoteWorkshopElectricalSpecs;
}

export interface RemoteSensorProfile {
  readonly sensorType: string;
  readonly interfaceProtocol: string;
  readonly operatingVoltage: string;
  readonly rangeOrSpec: string;
  readonly workshopElectrical: RemoteWorkshopElectricalSpecs;
  readonly simulationKind: string;
  readonly minRangeMeters?: number;
  readonly maxRangeMeters?: number;
  readonly thresholdMeters?: number;
  readonly ticksPerRevolution?: number;
}

export interface RemoteMotorProfile {
  readonly rpm: number;
  readonly stallTorqueNm: number;
  readonly noLoadCurrentA: number;
  readonly stallCurrentA: number;
  readonly operatingVoltage: string;
  readonly mountingFootprint: readonly [number, number];
  readonly workshopElectrical: RemoteWorkshopElectricalSpecs;
  readonly isDrivetrainMotor: boolean;
  readonly shaftProfile?: string;
  readonly shaftDiameterM?: number;
}

export interface RemoteWheelProfile {
  readonly diameter: number;
  readonly width: number;
  readonly wheelCategory: string;
  readonly compatibleMotorIds: readonly string[];
  readonly hubProfile?: string;
  readonly boreDiameterM?: number;
}

export interface RemotePricingSpec {
  readonly unitPriceUsd?: number;
  readonly currency?: string;
  readonly sku?: string;
  readonly vendor?: string;
  readonly notes?: string;
}

export interface RemoteBatteryProfile {
  readonly chemistry: string;
  readonly voltage: number;
  readonly capacityMah: number;
  readonly cellCount: number;
  readonly maxDischargeC: number;
  readonly internalResistanceOhm: number;
  readonly workshopElectrical: RemoteWorkshopElectricalSpecs;
  readonly visualDesign: string;
}

export interface RemoteMotorDriverProfile {
  readonly channelCount: number;
  readonly driverTopology: string;
  readonly continuousCurrentPerChannelA: number;
  readonly peakCurrentPerChannelA: number;
  readonly maxSupplyVoltageV: number;
  readonly workshopElectrical: RemoteWorkshopElectricalSpecs;
}

export interface RemoteCommunicationProfile {
  readonly protocol: string;
  readonly dataRateKbps?: number;
  readonly frequencyBand?: string;
  readonly logicVoltageV: number;
  readonly workshopElectrical: RemoteWorkshopElectricalSpecs;
}

export interface RemoteStructuralProfile {
  readonly structuralCategory: string;
  readonly material: string;
  readonly visualShape: string;
  readonly minDimensions: RemoteHardwareDimensions;
  readonly maxDimensions: RemoteHardwareDimensions;
}

export type RemotePrimitiveShapeKind =
  | "box"
  | "cylinder"
  | "rounded-box"
  | "pin-header"
  | "mounting-hole";

export interface RemoteProceduralPrimitive {
  readonly nodeId: string;
  readonly label: string;
  readonly shape: RemotePrimitiveShapeKind;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly dimensions: readonly [number, number, number];
  readonly color: string;
  readonly metalness: number;
  readonly roughness: number;
}

export type RemoteMeshUnit = "mm" | "cm" | "m" | "in";

export interface RemoteMeshTransform {
  readonly position: readonly [number, number, number];
  readonly rotationDeg: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
}

export type RemoteDeclarativeLogicConfig =
  | { readonly kind: "controller" }
  | {
      readonly kind: "sensor-distance";
      readonly sensorKind: "ultrasonic" | "tof-distance" | "lidar";
      readonly minRangeMeters: number;
      readonly maxRangeMeters: number;
    }
  | {
      readonly kind: "sensor-ir";
      readonly thresholdMeters: number;
    }
  | { readonly kind: "sensor-line" }
  | { readonly kind: "sensor-imu" }
  | {
      readonly kind: "sensor-encoder";
      readonly ticksPerRevolution: number;
    }
  | {
      readonly kind: "sensor-unsupported";
      readonly sensorKind: string;
      readonly unsupportedReason: string;
    }
  | {
      readonly kind: "motor-dc";
      readonly isDrivetrainMotor: boolean;
    }
  | { readonly kind: "battery" }
  | { readonly kind: "wheel" }
  | { readonly kind: "structural" }
  | { readonly kind: "electrical-module" };

export interface RemoteCanonicalComponentPayload {
  readonly id: string;
  readonly version: string;
  readonly legacyIds: readonly string[];
  readonly name: string;
  readonly category: HardwareCategory;
  readonly subcategory: string;
  readonly description: string;
  readonly datasheetUrl?: string;
  readonly tags: readonly string[];
  readonly provenance: RemoteProvenance;
  readonly assumptions: readonly string[];
  readonly pricing?: RemotePricingSpec;
  readonly mechanical: {
    readonly dimensions: RemoteHardwareDimensions;
    readonly massKg: number;
    readonly geometry: RemoteEnvelopeGeometry;
    readonly mountingHoles: readonly RemoteMountingHoleSpec[];
  };
  readonly electrical: {
    readonly nominalVoltageV?: number;
    readonly minVoltageV?: number;
    readonly maxVoltageV?: number;
    readonly maxContinuousCurrentA?: number;
    readonly peakCurrentA?: number;
    readonly connectors: readonly RemoteElectricalConnectorSpec[];
    readonly pins: readonly RemoteElectricalPinSpec[];
    readonly controllerProfile?: RemoteControllerProfile;
    readonly sensorProfile?: RemoteSensorProfile;
    readonly motorProfile?: RemoteMotorProfile;
    readonly wheelProfile?: RemoteWheelProfile;
    readonly batteryProfile?: RemoteBatteryProfile;
    readonly motorDriverProfile?: RemoteMotorDriverProfile;
    readonly communicationProfile?: RemoteCommunicationProfile;
    readonly structuralProfile?: RemoteStructuralProfile;
  };
  readonly graphics: {
    readonly modelKind: "procedural" | "stl" | "gltf";
    readonly primaryColor: string;
    readonly primitives: readonly RemoteProceduralPrimitive[];
    readonly meshUnit?: RemoteMeshUnit;
    readonly meshTransform?: RemoteMeshTransform;
    readonly textureIds: readonly string[];
  };
  readonly logic: RemoteDeclarativeLogicConfig;
}

export interface RemoteStoredAssetDescriptor {
  readonly assetId: string;
  readonly componentId: string;
  readonly fileName: string;
  readonly kind: string;
  readonly mimeType: string;
  readonly byteLength: number;
  readonly sha256: string;
  readonly createdAt: string;
  readonly downloadUrl: string;
}

export interface RemotePublishedComponentSnapshot {
  readonly schemaVersion: string;
  readonly componentId: string;
  readonly version: string;
  readonly revision: number;
  readonly releaseNotes?: string;
  readonly publishedAt: string;
  readonly checksumSha256: string;
  readonly component: RemoteCanonicalComponentPayload;
  readonly assets: readonly RemoteStoredAssetDescriptor[];
}

export interface RemoteComponentSummary {
  readonly id: string;
  readonly legacyIds: readonly string[];
  readonly name: string;
  readonly category: HardwareCategory;
  readonly subcategory: string;
  readonly status: RemoteComponentLifecycleStatus;
  readonly latestDraftVersion: string;
  readonly latestPublishedVersion: string | null;
  readonly latestPublishedRevision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly archivedAt: string | null;
}

export interface RemoteComponentDetail extends RemoteComponentSummary {
  readonly contractVersion?: string;
  readonly draft: RemoteCanonicalComponentPayload;
  readonly published: RemotePublishedComponentSnapshot | null;
  readonly assets: readonly RemoteStoredAssetDescriptor[];
}

export interface RemoteComponentsListResponse {
  readonly contractVersion: string;
  readonly items: readonly RemoteComponentSummary[];
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

export interface RemoteVersionsListResponse {
  readonly contractVersion: string;
  readonly componentId: string;
  readonly versions: readonly RemotePublishedComponentSnapshot[];
}

export interface RemoteHealthResponse {
  readonly status: string;
  readonly contractVersion: string;
  readonly timestamp: string;
}

export type RemoteComponentEventType =
  | "component.created"
  | "component.updated"
  | "component.published"
  | "component.archived"
  | "component.asset_uploaded";

export interface RemoteComponentLifecycleEvent {
  readonly eventId: string;
  readonly type: RemoteComponentEventType;
  readonly componentId: string;
  readonly category: HardwareCategory;
  readonly status: RemoteComponentLifecycleStatus;
  readonly version?: string;
  readonly revision?: number;
  readonly checksumSha256?: string;
  readonly assetId?: string;
  readonly timestamp: string;
}

export type ValidationResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly errors: readonly string[] };

const CATEGORY_SET = new Set<string>(REMOTE_HARDWARE_CATEGORIES);
const LIFECYCLE_STATUS_SET = new Set<string>(["draft", "published", "archived"]);
const PROVENANCE_METHOD_SET = new Set<string>([
  "datasheet",
  "measured",
  "estimated",
  "user-authored",
]);
const PIN_TYPE_SET = new Set<string>(["power", "ground", "signal", "motor"]);
const PIN_ROLE_SET = new Set<string>([
  "power-input",
  "power-output",
  "ground",
  "signal-input",
  "signal-output",
  "signal-bidirectional",
  "motor-output",
]);
const PIN_DIR_SET = new Set<string>(["input", "output", "bidirectional"]);
const SIGNAL_TYPE_SET = new Set<string>([
  "digital",
  "pwm",
  "analog",
  "i2c",
  "uart",
  "spi",
  "can",
  "usb",
  "motor-drive",
]);
const PRIMITIVE_SHAPE_SET = new Set<string>([
  "box",
  "cylinder",
  "rounded-box",
  "pin-header",
  "mounting-hole",
]);
const MODEL_KIND_SET = new Set<string>(["procedural", "stl", "gltf"]);
const MESH_UNIT_SET = new Set<string>(["mm", "cm", "m", "in"]);
const EVENT_TYPE_SET = new Set<string>([
  "component.created",
  "component.updated",
  "component.published",
  "component.archived",
  "component.asset_uploaded",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPositiveFinite(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function isNonNegativeFinite(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isNumberTuple(value: unknown, length: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === length &&
    value.every((item) => isFiniteNumber(item))
  );
}

function validateDimensions(
  value: unknown,
  path: string,
  errors: string[]
): value is RemoteHardwareDimensions {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`);
    return false;
  }
  const okL = isPositiveFinite(value.length);
  const okW = isPositiveFinite(value.width);
  const okH = isPositiveFinite(value.height);
  if (!okL) errors.push(`${path}.length must be a positive finite number.`);
  if (!okW) errors.push(`${path}.width must be a positive finite number.`);
  if (!okH) errors.push(`${path}.height must be a positive finite number.`);
  return okL && okW && okH;
}

function validateWorkshopElectrical(
  value: unknown,
  path: string,
  errors: string[]
): void {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`);
    return;
  }
  if (!isNonNegativeFinite(value.nominalVoltageV)) {
    errors.push(`${path}.nominalVoltageV must be a non-negative finite number.`);
  }
  if (
    value.minVoltageV !== undefined &&
    !isNonNegativeFinite(value.minVoltageV)
  ) {
    errors.push(`${path}.minVoltageV must be a non-negative finite number.`);
  }
  if (
    value.maxVoltageV !== undefined &&
    !isNonNegativeFinite(value.maxVoltageV)
  ) {
    errors.push(`${path}.maxVoltageV must be a non-negative finite number.`);
  }
  if (
    value.continuousCurrentA !== undefined &&
    !isNonNegativeFinite(value.continuousCurrentA)
  ) {
    errors.push(`${path}.continuousCurrentA must be a non-negative finite number.`);
  }
  if (
    value.peakCurrentA !== undefined &&
    !isNonNegativeFinite(value.peakCurrentA)
  ) {
    errors.push(`${path}.peakCurrentA must be a non-negative finite number.`);
  }
}

function validateDeclarativeLogic(
  value: unknown,
  errors: string[]
): value is RemoteDeclarativeLogicConfig {
  if (!isRecord(value) || !isNonEmptyString(value.kind)) {
    errors.push("logic must be an object with a non-empty kind.");
    return false;
  }
  switch (value.kind) {
    case "controller":
    case "sensor-line":
    case "sensor-imu":
    case "battery":
    case "wheel":
    case "structural":
    case "electrical-module":
      return true;
    case "sensor-distance":
      if (
        value.sensorKind !== "ultrasonic" &&
        value.sensorKind !== "tof-distance" &&
        value.sensorKind !== "lidar"
      ) {
        errors.push("logic.sensorKind must be ultrasonic, tof-distance, or lidar.");
      }
      if (!isNonNegativeFinite(value.minRangeMeters)) {
        errors.push("logic.minRangeMeters must be a non-negative finite number.");
      }
      if (!isPositiveFinite(value.maxRangeMeters)) {
        errors.push("logic.maxRangeMeters must be a positive finite number.");
      }
      return true;
    case "sensor-ir":
      if (!isPositiveFinite(value.thresholdMeters)) {
        errors.push("logic.thresholdMeters must be a positive finite number.");
      }
      return true;
    case "sensor-encoder":
      if (!isPositiveInt(value.ticksPerRevolution)) {
        errors.push("logic.ticksPerRevolution must be a positive integer.");
      }
      return true;
    case "sensor-unsupported":
      if (!isNonEmptyString(value.sensorKind)) {
        errors.push("logic.sensorKind must be a non-empty string.");
      }
      if (!isNonEmptyString(value.unsupportedReason)) {
        errors.push("logic.unsupportedReason must be a non-empty string.");
      }
      return true;
    case "motor-dc":
      if (typeof value.isDrivetrainMotor !== "boolean") {
        errors.push("logic.isDrivetrainMotor must be a boolean.");
      }
      return true;
    default:
      errors.push(`Unsupported logic.kind "${String(value.kind)}".`);
      return false;
  }
}

export function validateCanonicalComponentPayload(
  input: unknown
): ValidationResult<RemoteCanonicalComponentPayload> {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ["Component payload must be a JSON object."] };
  }

  if (!isNonEmptyString(input.id) || !KEBAB_CASE_ID_REGEX.test(input.id.trim())) {
    errors.push("id must be a lowercase kebab-case string.");
  }
  if (!isNonEmptyString(input.version) || !SEMVER_REGEX.test(input.version.trim())) {
    errors.push("version must be a valid SemVer string.");
  }
  if (input.legacyIds !== undefined && !isStringArray(input.legacyIds)) {
    errors.push("legacyIds must be an array of strings.");
  }
  if (!isNonEmptyString(input.name)) {
    errors.push("name must be a non-empty string.");
  }
  if (typeof input.category !== "string" || !CATEGORY_SET.has(input.category)) {
    errors.push("category must be a recognized hardware category.");
  }
  if (!isNonEmptyString(input.subcategory)) {
    errors.push("subcategory must be a non-empty string.");
  }
  if (!isNonEmptyString(input.description)) {
    errors.push("description must be a non-empty string.");
  }
  if (input.datasheetUrl !== undefined && typeof input.datasheetUrl !== "string") {
    errors.push("datasheetUrl must be a string.");
  }
  if (input.tags !== undefined && !isStringArray(input.tags)) {
    errors.push("tags must be an array of strings.");
  }
  if (input.assumptions !== undefined && !isStringArray(input.assumptions)) {
    errors.push("assumptions must be an array of strings.");
  }
  if (input.provenance !== undefined) {
    if (!isRecord(input.provenance)) {
      errors.push("provenance must be an object.");
    } else {
      if (
        typeof input.provenance.method !== "string" ||
        !PROVENANCE_METHOD_SET.has(input.provenance.method)
      ) {
        errors.push("provenance.method is invalid.");
      }
      if (typeof input.provenance.verified !== "boolean") {
        errors.push("provenance.verified must be a boolean.");
      }
    }
  }

  // Optional pricing
  if (input.pricing !== undefined) {
    if (!isRecord(input.pricing)) {
      errors.push("pricing must be an object.");
    } else {
      if (
        input.pricing.unitPriceUsd !== undefined &&
        !isNonNegativeFinite(input.pricing.unitPriceUsd)
      ) {
        errors.push("pricing.unitPriceUsd must be a non-negative finite number.");
      }
      if (
        input.pricing.currency !== undefined &&
        !isNonEmptyString(input.pricing.currency)
      ) {
        errors.push("pricing.currency must be a non-empty string.");
      }
    }
  }

  // Mechanical
  if (!isRecord(input.mechanical)) {
    errors.push("mechanical must be an object.");
  } else {
    validateDimensions(input.mechanical.dimensions, "mechanical.dimensions", errors);
    if (!isPositiveFinite(input.mechanical.massKg)) {
      errors.push("mechanical.massKg must be a positive finite number.");
    }
    if (!isRecord(input.mechanical.geometry)) {
      errors.push("mechanical.geometry must be an object.");
    } else if (input.mechanical.geometry.shape === "box") {
      validateDimensions(input.mechanical.geometry, "mechanical.geometry", errors);
    } else if (input.mechanical.geometry.shape === "cylinder") {
      if (!isPositiveFinite(input.mechanical.geometry.radius)) {
        errors.push("mechanical.geometry.radius must be positive.");
      }
      if (!isPositiveFinite(input.mechanical.geometry.length)) {
        errors.push("mechanical.geometry.length must be positive.");
      }
      if (
        input.mechanical.geometry.axis !== "x" &&
        input.mechanical.geometry.axis !== "y" &&
        input.mechanical.geometry.axis !== "z"
      ) {
        errors.push("mechanical.geometry.axis must be x, y, or z.");
      }
    } else {
      errors.push("mechanical.geometry.shape must be box or cylinder.");
    }

    if (input.mechanical.mountingHoles !== undefined) {
      if (!Array.isArray(input.mechanical.mountingHoles)) {
        errors.push("mechanical.mountingHoles must be an array.");
      } else {
        const holeIds = new Set<string>();
        input.mechanical.mountingHoles.forEach((hole, index) => {
          if (!isRecord(hole)) {
            errors.push(`mechanical.mountingHoles[${index}] must be an object.`);
            return;
          }
          if (!isNonEmptyString(hole.holeId)) {
            errors.push(`mechanical.mountingHoles[${index}].holeId is required.`);
          } else if (holeIds.has(hole.holeId)) {
            errors.push(`Duplicate mounting holeId "${hole.holeId}".`);
          } else {
            holeIds.add(hole.holeId);
          }
          if (!isNonEmptyString(hole.label)) {
            errors.push(`mechanical.mountingHoles[${index}].label is required.`);
          }
          if (!isPositiveFinite(hole.diameterM)) {
            errors.push(`mechanical.mountingHoles[${index}].diameterM must be positive.`);
          }
          if (!isNumberTuple(hole.positionM, 2)) {
            errors.push(`mechanical.mountingHoles[${index}].positionM must be [x, y].`);
          }
        });
      }
    }
  }

  // Electrical
  if (!isRecord(input.electrical)) {
    errors.push("electrical must be an object.");
  } else {
    const el = input.electrical;
    if (el.nominalVoltageV !== undefined && !isNonNegativeFinite(el.nominalVoltageV)) {
      errors.push("electrical.nominalVoltageV must be non-negative.");
    }
    if (el.minVoltageV !== undefined && !isNonNegativeFinite(el.minVoltageV)) {
      errors.push("electrical.minVoltageV must be non-negative.");
    }
    if (el.maxVoltageV !== undefined && !isNonNegativeFinite(el.maxVoltageV)) {
      errors.push("electrical.maxVoltageV must be non-negative.");
    }
    if (
      isFiniteNumber(el.minVoltageV) &&
      isFiniteNumber(el.maxVoltageV) &&
      el.minVoltageV > el.maxVoltageV
    ) {
      errors.push("electrical.minVoltageV cannot exceed maxVoltageV.");
    }
    if (
      el.maxContinuousCurrentA !== undefined &&
      !isNonNegativeFinite(el.maxContinuousCurrentA)
    ) {
      errors.push("electrical.maxContinuousCurrentA must be non-negative.");
    }
    if (el.peakCurrentA !== undefined && !isNonNegativeFinite(el.peakCurrentA)) {
      errors.push("electrical.peakCurrentA must be non-negative.");
    }
    if (
      isFiniteNumber(el.maxContinuousCurrentA) &&
      isFiniteNumber(el.peakCurrentA) &&
      el.maxContinuousCurrentA > el.peakCurrentA
    ) {
      errors.push("electrical.maxContinuousCurrentA cannot exceed peakCurrentA.");
    }

    if (el.connectors !== undefined) {
      if (!Array.isArray(el.connectors)) {
        errors.push("electrical.connectors must be an array.");
      } else {
        const connectorIds = new Set<string>();
        el.connectors.forEach((conn, index) => {
          if (!isRecord(conn)) {
            errors.push(`electrical.connectors[${index}] must be an object.`);
            return;
          }
          if (!isNonEmptyString(conn.connectorId)) {
            errors.push(`electrical.connectors[${index}].connectorId is required.`);
          } else if (connectorIds.has(conn.connectorId)) {
            errors.push(`Duplicate connectorId "${conn.connectorId}".`);
          } else {
            connectorIds.add(conn.connectorId);
          }
          if (!isNonEmptyString(conn.label)) {
            errors.push(`electrical.connectors[${index}].label is required.`);
          }
          if (!isNonEmptyString(conn.connectorType)) {
            errors.push(`electrical.connectors[${index}].connectorType is required.`);
          }
          if (!isPositiveInt(conn.pinCount)) {
            errors.push(`electrical.connectors[${index}].pinCount must be a positive integer.`);
          }
          if (conn.pitchMm !== undefined && !isPositiveFinite(conn.pitchMm)) {
            errors.push(`electrical.connectors[${index}].pitchMm must be positive.`);
          }
          if (conn.positionM !== undefined && !isNumberTuple(conn.positionM, 3)) {
            errors.push(`electrical.connectors[${index}].positionM must be [x, y, z].`);
          }
        });
      }
    }

    if (el.pins !== undefined) {
      if (!Array.isArray(el.pins)) {
        errors.push("electrical.pins must be an array.");
      } else {
        const pinIds = new Set<string>();
        const pinNumbers = new Set<number>();
        el.pins.forEach((pin, index) => {
          if (!isRecord(pin)) {
            errors.push(`electrical.pins[${index}] must be an object.`);
            return;
          }
          if (!isNonEmptyString(pin.pinId)) {
            errors.push(`electrical.pins[${index}].pinId is required.`);
          } else if (pinIds.has(pin.pinId)) {
            errors.push(`Duplicate pinId "${pin.pinId}".`);
          } else {
            pinIds.add(pin.pinId);
          }
          if (!isNonEmptyString(pin.pinName)) {
            errors.push(`electrical.pins[${index}].pinName is required.`);
          }
          if (!isPositiveInt(pin.pinNumber)) {
            errors.push(`electrical.pins[${index}].pinNumber must be a positive integer.`);
          } else if (pinNumbers.has(pin.pinNumber)) {
            errors.push(`Duplicate pinNumber ${pin.pinNumber}.`);
          } else {
            pinNumbers.add(pin.pinNumber);
          }
          if (typeof pin.pinType !== "string" || !PIN_TYPE_SET.has(pin.pinType)) {
            errors.push(`electrical.pins[${index}].pinType is invalid.`);
          }
          if (typeof pin.role !== "string" || !PIN_ROLE_SET.has(pin.role)) {
            errors.push(`electrical.pins[${index}].role is invalid.`);
          }
          if (typeof pin.direction !== "string" || !PIN_DIR_SET.has(pin.direction)) {
            errors.push(`electrical.pins[${index}].direction is invalid.`);
          }
          if (
            !Array.isArray(pin.signalTypes) ||
            !pin.signalTypes.every((sig) => typeof sig === "string" && SIGNAL_TYPE_SET.has(sig))
          ) {
            errors.push(`electrical.pins[${index}].signalTypes contains invalid signals.`);
          }
          if (pin.supportedVoltage !== undefined) {
            if (!isRecord(pin.supportedVoltage)) {
              errors.push(`electrical.pins[${index}].supportedVoltage must be an object.`);
            } else {
              const sv = pin.supportedVoltage;
              if (sv.nominalV !== undefined && !isNonNegativeFinite(sv.nominalV)) {
                errors.push(`electrical.pins[${index}].supportedVoltage.nominalV must be non-negative.`);
              }
              if (sv.minV !== undefined && !isNonNegativeFinite(sv.minV)) {
                errors.push(`electrical.pins[${index}].supportedVoltage.minV must be non-negative.`);
              }
              if (sv.maxV !== undefined && !isNonNegativeFinite(sv.maxV)) {
                errors.push(`electrical.pins[${index}].supportedVoltage.maxV must be non-negative.`);
              }
              if (sv.logicLevelV !== undefined && !isNonNegativeFinite(sv.logicLevelV)) {
                errors.push(`electrical.pins[${index}].supportedVoltage.logicLevelV must be non-negative.`);
              }
            }
          }
          if (pin.currentLimits !== undefined) {
            if (!isRecord(pin.currentLimits)) {
              errors.push(`electrical.pins[${index}].currentLimits must be an object.`);
            } else {
              const cl = pin.currentLimits;
              if (cl.nominalA !== undefined && !isNonNegativeFinite(cl.nominalA)) {
                errors.push(`electrical.pins[${index}].currentLimits.nominalA must be non-negative.`);
              }
              if (cl.maxContinuousA !== undefined && !isNonNegativeFinite(cl.maxContinuousA)) {
                errors.push(`electrical.pins[${index}].currentLimits.maxContinuousA must be non-negative.`);
              }
              if (cl.peakOrStallA !== undefined && !isNonNegativeFinite(cl.peakOrStallA)) {
                errors.push(`electrical.pins[${index}].currentLimits.peakOrStallA must be non-negative.`);
              }
            }
          }
        });
      }
    }

    if (el.controllerProfile !== undefined) {
      const cp = el.controllerProfile;
      if (!isRecord(cp)) {
        errors.push("electrical.controllerProfile must be an object.");
      } else {
        if (!isNonEmptyString(cp.controllerType)) {
          errors.push("electrical.controllerProfile.controllerType is required.");
        }
        if (!isNonEmptyString(cp.processor)) {
          errors.push("electrical.controllerProfile.processor is required.");
        }
        if (!isPositiveFinite(cp.clockMHz)) {
          errors.push("electrical.controllerProfile.clockMHz must be positive.");
        }
        if (!isNonEmptyString(cp.operatingVoltage)) {
          errors.push("electrical.controllerProfile.operatingVoltage is required.");
        }
        if (!isNonNegativeInt(cp.digitalPins)) {
          errors.push("electrical.controllerProfile.digitalPins must be a non-negative integer.");
        }
        if (!isNonNegativeInt(cp.pwmChannels)) {
          errors.push("electrical.controllerProfile.pwmChannels must be a non-negative integer.");
        }
        if (!isNonNegativeInt(cp.analogInputs)) {
          errors.push("electrical.controllerProfile.analogInputs must be a non-negative integer.");
        }
        if (!isNonEmptyString(cp.boardVariant)) {
          errors.push("electrical.controllerProfile.boardVariant is required.");
        }
        validateWorkshopElectrical(
          cp.workshopElectrical,
          "electrical.controllerProfile.workshopElectrical",
          errors
        );
      }
    }

    if (el.sensorProfile !== undefined) {
      const sp = el.sensorProfile;
      if (!isRecord(sp)) {
        errors.push("electrical.sensorProfile must be an object.");
      } else {
        if (!isNonEmptyString(sp.sensorType)) {
          errors.push("electrical.sensorProfile.sensorType is required.");
        }
        if (!isNonEmptyString(sp.interfaceProtocol)) {
          errors.push("electrical.sensorProfile.interfaceProtocol is required.");
        }
        if (!isNonEmptyString(sp.operatingVoltage)) {
          errors.push("electrical.sensorProfile.operatingVoltage is required.");
        }
        if (!isNonEmptyString(sp.rangeOrSpec)) {
          errors.push("electrical.sensorProfile.rangeOrSpec is required.");
        }
        if (!isNonEmptyString(sp.simulationKind)) {
          errors.push("electrical.sensorProfile.simulationKind is required.");
        }
        if (sp.minRangeMeters !== undefined && !isNonNegativeFinite(sp.minRangeMeters)) {
          errors.push("electrical.sensorProfile.minRangeMeters must be non-negative.");
        }
        if (sp.maxRangeMeters !== undefined && !isPositiveFinite(sp.maxRangeMeters)) {
          errors.push("electrical.sensorProfile.maxRangeMeters must be positive.");
        }
        if (sp.thresholdMeters !== undefined && !isPositiveFinite(sp.thresholdMeters)) {
          errors.push("electrical.sensorProfile.thresholdMeters must be positive.");
        }
        if (sp.ticksPerRevolution !== undefined && !isPositiveInt(sp.ticksPerRevolution)) {
          errors.push("electrical.sensorProfile.ticksPerRevolution must be a positive integer.");
        }
        validateWorkshopElectrical(
          sp.workshopElectrical,
          "electrical.sensorProfile.workshopElectrical",
          errors
        );
      }
    }

    if (el.motorProfile !== undefined) {
      const mp = el.motorProfile;
      if (!isRecord(mp)) {
        errors.push("electrical.motorProfile must be an object.");
      } else {
        if (!isPositiveFinite(mp.rpm)) errors.push("motorProfile.rpm must be positive.");
        if (!isNonNegativeFinite(mp.stallTorqueNm)) {
          errors.push("motorProfile.stallTorqueNm must be non-negative.");
        }
        if (!isNonNegativeFinite(mp.noLoadCurrentA)) {
          errors.push("motorProfile.noLoadCurrentA must be non-negative.");
        }
        if (!isNonNegativeFinite(mp.stallCurrentA)) {
          errors.push("motorProfile.stallCurrentA must be non-negative.");
        }
        if (!isNonEmptyString(mp.operatingVoltage)) {
          errors.push("motorProfile.operatingVoltage is required.");
        }
        if (!isNumberTuple(mp.mountingFootprint, 2)) {
          errors.push("motorProfile.mountingFootprint must be [length, width].");
        }
        if (typeof mp.isDrivetrainMotor !== "boolean") {
          errors.push("motorProfile.isDrivetrainMotor must be boolean.");
        }
        validateWorkshopElectrical(
          mp.workshopElectrical,
          "electrical.motorProfile.workshopElectrical",
          errors
        );
        if (
          mp.shaftDiameterM !== undefined &&
          !isPositiveFinite(mp.shaftDiameterM)
        ) {
          errors.push("motorProfile.shaftDiameterM must be positive.");
        }
      }
    }

    if (el.wheelProfile !== undefined) {
      const wp = el.wheelProfile;
      if (!isRecord(wp)) {
        errors.push("electrical.wheelProfile must be an object.");
      } else {
        if (!isPositiveFinite(wp.diameter)) errors.push("wheelProfile.diameter must be positive.");
        if (!isPositiveFinite(wp.width)) errors.push("wheelProfile.width must be positive.");
        if (!isNonEmptyString(wp.wheelCategory)) {
          errors.push("wheelProfile.wheelCategory is required.");
        }
        if (!isStringArray(wp.compatibleMotorIds)) {
          errors.push("wheelProfile.compatibleMotorIds must be a string array.");
        }
        if (
          wp.boreDiameterM !== undefined &&
          !isPositiveFinite(wp.boreDiameterM)
        ) {
          errors.push("wheelProfile.boreDiameterM must be positive.");
        }
      }
    }

    if (el.batteryProfile !== undefined) {
      const bp = el.batteryProfile;
      if (!isRecord(bp)) {
        errors.push("electrical.batteryProfile must be an object.");
      } else {
        if (!isNonEmptyString(bp.chemistry)) errors.push("batteryProfile.chemistry is required.");
        if (!isPositiveFinite(bp.voltage)) errors.push("batteryProfile.voltage must be positive.");
        if (!isPositiveFinite(bp.capacityMah)) {
          errors.push("batteryProfile.capacityMah must be positive.");
        }
        if (!isPositiveInt(bp.cellCount)) {
          errors.push("batteryProfile.cellCount must be a positive integer.");
        }
        if (!isPositiveFinite(bp.maxDischargeC)) {
          errors.push("batteryProfile.maxDischargeC must be positive.");
        }
        if (!isNonNegativeFinite(bp.internalResistanceOhm)) {
          errors.push("batteryProfile.internalResistanceOhm must be non-negative.");
        }
        if (!isNonEmptyString(bp.visualDesign)) {
          errors.push("batteryProfile.visualDesign is required.");
        }
        validateWorkshopElectrical(
          bp.workshopElectrical,
          "electrical.batteryProfile.workshopElectrical",
          errors
        );
      }
    }

    if (el.motorDriverProfile !== undefined) {
      const md = el.motorDriverProfile;
      if (!isRecord(md)) {
        errors.push("electrical.motorDriverProfile must be an object.");
      } else {
        if (!isPositiveInt(md.channelCount)) {
          errors.push("motorDriverProfile.channelCount must be a positive integer.");
        }
        if (!isNonEmptyString(md.driverTopology)) {
          errors.push("motorDriverProfile.driverTopology is required.");
        }
        if (!isPositiveFinite(md.continuousCurrentPerChannelA)) {
          errors.push("motorDriverProfile.continuousCurrentPerChannelA must be positive.");
        }
        if (!isPositiveFinite(md.peakCurrentPerChannelA)) {
          errors.push("motorDriverProfile.peakCurrentPerChannelA must be positive.");
        }
        if (!isPositiveFinite(md.maxSupplyVoltageV)) {
          errors.push("motorDriverProfile.maxSupplyVoltageV must be positive.");
        }
        validateWorkshopElectrical(
          md.workshopElectrical,
          "electrical.motorDriverProfile.workshopElectrical",
          errors
        );
      }
    }

    if (el.communicationProfile !== undefined) {
      const comm = el.communicationProfile;
      if (!isRecord(comm)) {
        errors.push("electrical.communicationProfile must be an object.");
      } else {
        if (!isNonEmptyString(comm.protocol)) {
          errors.push("communicationProfile.protocol is required.");
        }
        if (comm.dataRateKbps !== undefined && !isPositiveFinite(comm.dataRateKbps)) {
          errors.push("communicationProfile.dataRateKbps must be positive.");
        }
        if (comm.frequencyBand !== undefined && typeof comm.frequencyBand !== "string") {
          errors.push("communicationProfile.frequencyBand must be a string.");
        }
        if (!isPositiveFinite(comm.logicVoltageV)) {
          errors.push("communicationProfile.logicVoltageV must be positive.");
        }
        validateWorkshopElectrical(
          comm.workshopElectrical,
          "electrical.communicationProfile.workshopElectrical",
          errors
        );
      }
    }

    if (el.structuralProfile !== undefined) {
      const st = el.structuralProfile;
      if (!isRecord(st)) {
        errors.push("electrical.structuralProfile must be an object.");
      } else {
        if (!isNonEmptyString(st.structuralCategory)) {
          errors.push("structuralProfile.structuralCategory is required.");
        }
        if (!isNonEmptyString(st.material)) {
          errors.push("structuralProfile.material is required.");
        }
        if (!isNonEmptyString(st.visualShape)) {
          errors.push("structuralProfile.visualShape is required.");
        }
        validateDimensions(
          st.minDimensions,
          "electrical.structuralProfile.minDimensions",
          errors
        );
        validateDimensions(
          st.maxDimensions,
          "electrical.structuralProfile.maxDimensions",
          errors
        );
      }
    }
  }

  // Graphics
  if (!isRecord(input.graphics)) {
    errors.push("graphics must be an object.");
  } else {
    const g = input.graphics;
    if (typeof g.modelKind !== "string" || !MODEL_KIND_SET.has(g.modelKind)) {
      errors.push("graphics.modelKind must be procedural, stl, or gltf.");
    }
    if (!isNonEmptyString(g.primaryColor)) {
      errors.push("graphics.primaryColor must be a non-empty string.");
    }
    if (g.meshUnit !== undefined && (typeof g.meshUnit !== "string" || !MESH_UNIT_SET.has(g.meshUnit))) {
      errors.push("graphics.meshUnit must be mm, cm, m, or in.");
    }
    if (g.meshTransform !== undefined) {
      if (!isRecord(g.meshTransform)) {
        errors.push("graphics.meshTransform must be an object.");
      } else {
        if (!isNumberTuple(g.meshTransform.position, 3)) {
          errors.push("graphics.meshTransform.position must be a 3-tuple.");
        }
        if (!isNumberTuple(g.meshTransform.rotationDeg, 3)) {
          errors.push("graphics.meshTransform.rotationDeg must be a 3-tuple.");
        }
        if (
          !isNumberTuple(g.meshTransform.scale, 3) ||
          !g.meshTransform.scale.every((v) => v > 0)
        ) {
          errors.push("graphics.meshTransform.scale must be 3 positive numbers.");
        }
      }
    }
    if (g.textureIds !== undefined && !isStringArray(g.textureIds)) {
      errors.push("graphics.textureIds must be a string array.");
    }
    if (g.primitives !== undefined) {
      if (!Array.isArray(g.primitives)) {
        errors.push("graphics.primitives must be an array.");
      } else {
        g.primitives.forEach((prim, index) => {
          if (!isRecord(prim)) {
            errors.push(`graphics.primitives[${index}] must be an object.`);
            return;
          }
          if (!isNonEmptyString(prim.nodeId)) {
            errors.push(`graphics.primitives[${index}].nodeId is required.`);
          }
          if (!isNonEmptyString(prim.label)) {
            errors.push(`graphics.primitives[${index}].label is required.`);
          }
          if (typeof prim.shape !== "string" || !PRIMITIVE_SHAPE_SET.has(prim.shape)) {
            errors.push(`graphics.primitives[${index}].shape is invalid.`);
          }
          if (!isNumberTuple(prim.position, 3)) {
            errors.push(`graphics.primitives[${index}].position must be [x, y, z].`);
          }
          if (!isNumberTuple(prim.rotation, 3)) {
            errors.push(`graphics.primitives[${index}].rotation must be [rx, ry, rz].`);
          }
          if (
            !isNumberTuple(prim.dimensions, 3) ||
            !prim.dimensions.every((d) => d > 0)
          ) {
            errors.push(`graphics.primitives[${index}].dimensions must be 3 positive numbers.`);
          }
          if (!isNonEmptyString(prim.color)) {
            errors.push(`graphics.primitives[${index}].color is required.`);
          }
          if (!isFiniteNumber(prim.metalness) || prim.metalness < 0 || prim.metalness > 1) {
            errors.push(`graphics.primitives[${index}].metalness must be within [0, 1].`);
          }
          if (!isFiniteNumber(prim.roughness) || prim.roughness < 0 || prim.roughness > 1) {
            errors.push(`graphics.primitives[${index}].roughness must be within [0, 1].`);
          }
        });
      }
    }
  }

  // Logic
  validateDeclarativeLogic(input.logic, errors);

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const rawMech = input.mechanical as Record<string, unknown>;
  const rawElec = input.electrical as Record<string, unknown>;
  const rawGraphics = input.graphics as Record<string, unknown>;
  const normalized: RemoteCanonicalComponentPayload = {
    ...(input as unknown as RemoteCanonicalComponentPayload),
    id: (input.id as string).trim(),
    version: (input.version as string).trim(),
    legacyIds: (input.legacyIds as string[] | undefined) ?? [],
    tags: (input.tags as string[] | undefined) ?? [],
    assumptions: (input.assumptions as string[] | undefined) ?? [],
    provenance: (input.provenance as RemoteProvenance | undefined) ?? {
      method: "user-authored",
      verified: false,
    },
    mechanical: {
      ...(rawMech as unknown as RemoteCanonicalComponentPayload["mechanical"]),
      mountingHoles:
        (rawMech.mountingHoles as RemoteMountingHoleSpec[] | undefined) ?? [],
    },
    electrical: {
      ...(rawElec as unknown as RemoteCanonicalComponentPayload["electrical"]),
      connectors:
        (rawElec.connectors as RemoteElectricalConnectorSpec[] | undefined) ?? [],
      pins: (rawElec.pins as RemoteElectricalPinSpec[] | undefined) ?? [],
    },
    graphics: {
      ...(rawGraphics as unknown as RemoteCanonicalComponentPayload["graphics"]),
      primitives:
        (rawGraphics.primitives as RemoteProceduralPrimitive[] | undefined) ?? [],
      textureIds: (rawGraphics.textureIds as string[] | undefined) ?? [],
    },
  };

  return { ok: true, data: normalized };
}

function validateStoredAssetDescriptor(
  input: unknown,
  path: string,
  errors: string[]
): input is RemoteStoredAssetDescriptor {
  if (!isRecord(input)) {
    errors.push(`${path} must be an object.`);
    return false;
  }
  const requiredStrings = [
    "assetId",
    "componentId",
    "fileName",
    "kind",
    "mimeType",
    "sha256",
    "createdAt",
    "downloadUrl",
  ] as const;
  for (const key of requiredStrings) {
    if (!isNonEmptyString(input[key])) {
      errors.push(`${path}.${key} must be a non-empty string.`);
    }
  }
  if (!isNonNegativeInt(input.byteLength)) {
    errors.push(`${path}.byteLength must be a non-negative integer.`);
  }
  return errors.length === 0;
}

export function validatePublishedSnapshot(
  input: unknown
): ValidationResult<RemotePublishedComponentSnapshot> {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ["Published snapshot must be an object."] };
  }
  if (!isNonEmptyString(input.schemaVersion)) {
    errors.push("snapshot.schemaVersion is required.");
  }
  if (!isNonEmptyString(input.componentId)) {
    errors.push("snapshot.componentId is required.");
  }
  if (!isNonEmptyString(input.version) || !SEMVER_REGEX.test(input.version.trim())) {
    errors.push("snapshot.version must be valid SemVer.");
  }
  if (!isPositiveInt(input.revision)) {
    errors.push("snapshot.revision must be a positive integer.");
  }
  if (!isNonEmptyString(input.publishedAt)) {
    errors.push("snapshot.publishedAt is required.");
  }
  if (!isNonEmptyString(input.checksumSha256)) {
    errors.push("snapshot.checksumSha256 is required.");
  }

  const componentRes = validateCanonicalComponentPayload(input.component);
  if (!componentRes.ok) {
    errors.push(...componentRes.errors.map((err) => `snapshot.component.${err}`));
  } else if (
    isNonEmptyString(input.componentId) &&
    input.componentId.trim() !== componentRes.data.id
  ) {
    errors.push(
      `snapshot.componentId "${input.componentId}" does not match snapshot.component.id "${componentRes.data.id}".`
    );
  }

  if (!Array.isArray(input.assets)) {
    errors.push("snapshot.assets must be an array.");
  } else {
    input.assets.forEach((asset, index) => {
      validateStoredAssetDescriptor(asset, `snapshot.assets[${index}]`, errors);
    });
  }

  if (errors.length > 0 || !componentRes.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      ...(input as unknown as RemotePublishedComponentSnapshot),
      component: componentRes.data,
    },
  };
}

export function validateComponentSummary(
  input: unknown,
  path = "summary"
): ValidationResult<RemoteComponentSummary> {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: [`${path} must be an object.`] };
  }
  if (!isNonEmptyString(input.id)) errors.push(`${path}.id is required.`);
  if (!isStringArray(input.legacyIds)) {
    errors.push(`${path}.legacyIds must be an array of strings.`);
  }
  if (!isNonEmptyString(input.name)) errors.push(`${path}.name is required.`);
  if (typeof input.category !== "string" || !CATEGORY_SET.has(input.category)) {
    errors.push(`${path}.category is invalid.`);
  }
  if (!isNonEmptyString(input.subcategory)) {
    errors.push(`${path}.subcategory is required.`);
  }
  if (typeof input.status !== "string" || !LIFECYCLE_STATUS_SET.has(input.status)) {
    errors.push(`${path}.status is invalid.`);
  }
  if (!isNonEmptyString(input.latestDraftVersion)) {
    errors.push(`${path}.latestDraftVersion is required.`);
  }
  if (
    input.latestPublishedVersion !== null &&
    !isNonEmptyString(input.latestPublishedVersion)
  ) {
    errors.push(`${path}.latestPublishedVersion must be string or null.`);
  }
  if (!isNonNegativeInt(input.latestPublishedRevision)) {
    errors.push(`${path}.latestPublishedRevision must be a non-negative integer.`);
  }
  if (!isNonEmptyString(input.createdAt)) errors.push(`${path}.createdAt is required.`);
  if (!isNonEmptyString(input.updatedAt)) errors.push(`${path}.updatedAt is required.`);
  if (input.archivedAt !== null && !isNonEmptyString(input.archivedAt)) {
    errors.push(`${path}.archivedAt must be string or null.`);
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, data: input as unknown as RemoteComponentSummary };
}

export function validateComponentsListResponse(
  input: unknown
): ValidationResult<RemoteComponentsListResponse> {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ["Components list response must be an object."] };
  }
  if (!isNonEmptyString(input.contractVersion)) {
    errors.push("contractVersion is required.");
  }
  if (!isNonNegativeInt(input.total)) errors.push("total must be a non-negative integer.");
  if (!isPositiveInt(input.page)) errors.push("page must be a positive integer.");
  if (!isPositiveInt(input.limit)) errors.push("limit must be a positive integer.");
  if (!isPositiveInt(input.totalPages)) {
    errors.push("totalPages must be a positive integer.");
  }
  if (!Array.isArray(input.items)) {
    errors.push("items must be an array.");
    return { ok: false, errors };
  }

  const validItems: RemoteComponentSummary[] = [];
  input.items.forEach((item, index) => {
    const res = validateComponentSummary(item, `items[${index}]`);
    if (!res.ok) {
      errors.push(...res.errors);
    } else {
      validItems.push(res.data);
    }
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      contractVersion: input.contractVersion as string,
      items: validItems,
      total: input.total as number,
      page: input.page as number,
      limit: input.limit as number,
      totalPages: input.totalPages as number,
    },
  };
}

export function validateComponentDetail(
  input: unknown
): ValidationResult<RemoteComponentDetail> {
  const summaryRes = validateComponentSummary(input, "detail");
  const errors: string[] = summaryRes.ok ? [] : [...summaryRes.errors];
  if (!isRecord(input)) {
    return { ok: false, errors };
  }

  const draftRes = validateCanonicalComponentPayload(input.draft);
  if (!draftRes.ok) {
    errors.push(...draftRes.errors.map((err) => `draft.${err}`));
  }

  let published: RemotePublishedComponentSnapshot | null = null;
  if (input.published !== null) {
    const pubRes = validatePublishedSnapshot(input.published);
    if (!pubRes.ok) {
      errors.push(...pubRes.errors.map((err) => `published.${err}`));
    } else {
      published = pubRes.data;
    }
  }

  if (!Array.isArray(input.assets)) {
    errors.push("assets must be an array.");
  } else {
    input.assets.forEach((asset, index) => {
      validateStoredAssetDescriptor(asset, `assets[${index}]`, errors);
    });
  }

  if (errors.length > 0 || !summaryRes.ok || !draftRes.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      ...summaryRes.data,
      contractVersion:
        typeof input.contractVersion === "string"
          ? input.contractVersion
          : undefined,
      draft: draftRes.data,
      published,
      assets: input.assets as RemoteStoredAssetDescriptor[],
    },
  };
}

export function validateVersionsListResponse(
  input: unknown
): ValidationResult<RemoteVersionsListResponse> {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ["Versions response must be an object."] };
  }
  if (!isNonEmptyString(input.contractVersion)) {
    errors.push("contractVersion is required.");
  }
  if (!isNonEmptyString(input.componentId)) {
    errors.push("componentId is required.");
  }
  if (!Array.isArray(input.versions)) {
    errors.push("versions must be an array.");
    return { ok: false, errors };
  }

  const versions: RemotePublishedComponentSnapshot[] = [];
  input.versions.forEach((v, index) => {
    const res = validatePublishedSnapshot(v);
    if (!res.ok) {
      errors.push(...res.errors.map((err) => `versions[${index}].${err}`));
    } else {
      versions.push(res.data);
    }
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      contractVersion: input.contractVersion as string,
      componentId: input.componentId as string,
      versions,
    },
  };
}

export function validateLifecycleEvent(
  input: unknown
): ValidationResult<RemoteComponentLifecycleEvent> {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ["Event payload must be an object."] };
  }
  if (!isNonEmptyString(input.eventId)) errors.push("eventId is required.");
  if (typeof input.type !== "string" || !EVENT_TYPE_SET.has(input.type)) {
    errors.push("type is invalid.");
  }
  if (!isNonEmptyString(input.componentId)) errors.push("componentId is required.");
  if (typeof input.category !== "string" || !CATEGORY_SET.has(input.category)) {
    errors.push("category is invalid.");
  }
  if (typeof input.status !== "string" || !LIFECYCLE_STATUS_SET.has(input.status)) {
    errors.push("status is invalid.");
  }
  if (!isNonEmptyString(input.timestamp)) errors.push("timestamp is required.");

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, data: input as unknown as RemoteComponentLifecycleEvent };
}
