/**
 * Versioned portable hardware contracts for Component Builder.
 *
 * Designed to stay decoupled from Robot Wars source files while maintaining
 * 1:1 structural compatibility with Robot Wars' dynamic hardware registry and
 * `.rwcomp` package format.
 */

export const COMPONENT_BUILDER_CONTRACT_VERSION = "2.0.0" as const;
export const RWCOMP_SCHEMA_VERSION = "1.0.0" as const;
export const PROJECT_DOCUMENT_VERSION = "1.0.0" as const;

export type HardwareCategory =
  | "controllers"
  | "sensors"
  | "motors"
  | "wheels"
  | "batteries"
  | "motor-drivers"
  | "communication-modules"
  | "structural-components";

export const HARDWARE_CATEGORIES: readonly HardwareCategory[] = [
  "controllers",
  "sensors",
  "motors",
  "wheels",
  "batteries",
  "motor-drivers",
  "communication-modules",
  "structural-components",
];

export const HARDWARE_CATEGORY_LABELS: Readonly<Record<HardwareCategory, string>> = {
  controllers: "Controllers",
  sensors: "Sensors",
  motors: "Motors",
  wheels: "Wheels",
  batteries: "Batteries",
  "motor-drivers": "Motor Drivers",
  "communication-modules": "Communication Modules",
  "structural-components": "Structural Components",
};

export const HARDWARE_CATEGORY_SUBCATEGORIES: Readonly<
  Record<HardwareCategory, readonly string[]>
> = {
  controllers: ["microcontrollers", "sbc", "flight-controllers"],
  sensors: ["distance", "inertial", "optical", "encoders", "environmental"],
  motors: ["dc-geared", "servos", "brushless", "linear-actuators"],
  wheels: ["traction", "omni", "mecanum"],
  batteries: ["lipo", "packs", "regulators", "power-distribution"],
  "motor-drivers": ["h-bridge", "esc", "servo-controllers"],
  "communication-modules": ["adapters", "bus", "harnesses", "wireless"],
  "structural-components": [
    "chassis",
    "plates",
    "beams",
    "brackets",
    "bumpers",
    "crossbars",
    "rails",
    "spacers",
  ],
};

export interface HardwareDimensions {
  readonly length: number;
  readonly width: number;
  readonly height: number;
}

export interface BoxGeometry {
  readonly shape: "box";
  readonly length: number;
  readonly width: number;
  readonly height: number;
}

export interface CylinderGeometry {
  readonly shape: "cylinder";
  readonly radius: number;
  readonly length: number;
  readonly axis: "x" | "y" | "z";
}

export type ComponentEnvelopeGeometry = BoxGeometry | CylinderGeometry;

export type ProvenanceMethod =
  | "datasheet"
  | "measured"
  | "estimated"
  | "user-authored";

export interface ProvenanceMeta {
  readonly method: ProvenanceMethod;
  readonly verified: boolean;
  readonly source?: string;
  readonly notes?: string;
}

export interface VoltageRange {
  readonly nominalV?: number;
  readonly minV?: number;
  readonly maxV?: number;
  readonly logicLevelV?: number;
}

export interface CurrentLimits {
  readonly nominalA?: number;
  readonly maxContinuousA?: number;
  readonly peakOrStallA?: number;
}

export interface WorkshopElectricalSpecs {
  readonly nominalVoltageV: number;
  readonly minVoltageV?: number;
  readonly maxVoltageV?: number;
  readonly continuousCurrentA?: number;
  readonly peakCurrentA?: number;
}

export type ElectricalPinType = "power" | "ground" | "signal" | "motor";
export type ElectricalPinRole =
  | "power-input"
  | "power-output"
  | "ground"
  | "signal-input"
  | "signal-output"
  | "signal-bidirectional"
  | "motor-output";
export type ElectricalPinDirection = "input" | "output" | "bidirectional";
export type ElectricalSignalType =
  | "digital"
  | "pwm"
  | "analog"
  | "i2c"
  | "uart"
  | "spi"
  | "can"
  | "usb"
  | "motor-drive";

export interface ElectricalPinSpec {
  readonly pinId: string;
  readonly pinName: string;
  readonly pinNumber: number;
  readonly pinType: ElectricalPinType;
  readonly role: ElectricalPinRole;
  readonly direction: ElectricalPinDirection;
  readonly supportedVoltage?: VoltageRange;
  readonly currentLimits?: CurrentLimits;
  readonly signalTypes: readonly ElectricalSignalType[];
  readonly digitalCapable?: boolean;
  readonly pwmCapable?: boolean;
  readonly analogCapable?: boolean;
  readonly isPower?: boolean;
  readonly isGround?: boolean;
  readonly connectorId?: string;
}

export type ElectricalConnectorType =
  | "pin-header"
  | "jst"
  | "screw-terminal"
  | "usb"
  | "barrel-jack"
  | "xt60"
  | "solder-pad"
  | (string & {});

export interface ElectricalConnectorSpec {
  readonly connectorId: string;
  readonly label: string;
  readonly connectorType: ElectricalConnectorType;
  readonly pitchMm?: number;
  readonly pinCount: number;
  readonly positionM?: readonly [number, number, number];
}

export interface MountingHoleSpec {
  readonly holeId: string;
  readonly label: string;
  readonly diameterM: number;
  readonly positionM: readonly [number, number];
}

export interface ElectricalProfileSummary {
  readonly componentType:
    | "controller"
    | "sensor"
    | "motor"
    | "motor-driver"
    | "battery"
    | "regulator"
    | "communication"
    | "structural";
  readonly nominalVoltageV: number;
  readonly minVoltageV?: number;
  readonly maxVoltageV?: number;
  readonly maxContinuousCurrentA?: number;
  readonly peakCurrentA?: number;
  readonly connectors: readonly ElectricalConnectorSpec[];
  readonly pins: readonly ElectricalPinSpec[];
}

export interface ControllerSpecsProfile {
  readonly controllerType: string;
  readonly processor: string;
  readonly clockMHz: number;
  readonly operatingVoltage: string;
  readonly digitalPins: number;
  readonly pwmChannels: number;
  readonly analogInputs: number;
  readonly boardVariant: string;
  readonly workshopElectrical: WorkshopElectricalSpecs;
}

export type SupportedSensorKind =
  | "ultrasonic"
  | "tof-distance"
  | "lidar"
  | "ir-proximity"
  | "line-array"
  | "imu"
  | "encoder"
  | "custom";

export interface SensorSpecsProfile {
  readonly sensorType: string;
  readonly interfaceProtocol: "GPIO" | "I2C" | "UART" | "Analog" | "SPI" | (string & {});
  readonly operatingVoltage: string;
  readonly rangeOrSpec: string;
  readonly workshopElectrical: WorkshopElectricalSpecs;
  readonly simulationKind: SupportedSensorKind;
  readonly minRangeMeters?: number;
  readonly maxRangeMeters?: number;
  readonly thresholdMeters?: number;
  readonly ticksPerRevolution?: number;
}

export interface MotorSpecsProfile {
  readonly rpm: number;
  readonly stallTorqueNm: number;
  readonly noLoadCurrentA: number;
  readonly stallCurrentA: number;
  readonly operatingVoltage: string;
  readonly mountingFootprint: [number, number];
  readonly workshopElectrical: WorkshopElectricalSpecs;
  readonly isDrivetrainMotor: boolean;
}

export interface WheelSpecsProfile {
  readonly diameter: number;
  readonly width: number;
  readonly wheelCategory: "traction" | "omni" | "mecanum" | (string & {});
  readonly compatibleMotorIds: readonly string[];
}

export interface BatterySpecsProfile {
  readonly chemistry: "LiPo" | "LiFePO4" | "NiMH" | "Li-Ion" | (string & {});
  readonly voltage: number;
  readonly capacityMah: number;
  readonly cellCount: number;
  readonly maxDischargeC: number;
  readonly internalResistanceOhm: number;
  readonly workshopElectrical: WorkshopElectricalSpecs;
  readonly visualDesign: string;
}

export interface MotorDriverSpecsProfile {
  readonly channelCount: number;
  readonly driverTopology: "h-bridge" | "half-bridge" | "esc" | "servo-pwm" | (string & {});
  readonly continuousCurrentPerChannelA: number;
  readonly peakCurrentPerChannelA: number;
  readonly maxSupplyVoltageV: number;
  readonly workshopElectrical: WorkshopElectricalSpecs;
}

export interface CommunicationModuleSpecsProfile {
  readonly protocol: string;
  readonly dataRateKbps?: number;
  readonly frequencyBand?: string;
  readonly logicVoltageV: number;
  readonly workshopElectrical: WorkshopElectricalSpecs;
}

export interface StructuralSpecsProfile {
  readonly structuralCategory: string;
  readonly material: string;
  readonly visualShape: "plate" | "beam" | "bracket" | "bumper" | "chassis" | "spacer" | (string & {});
  readonly minDimensions: HardwareDimensions;
  readonly maxDimensions: HardwareDimensions;
}

export interface HardwareComponentSpecs {
  readonly id: string;
  readonly legacyIds?: readonly string[];
  readonly name: string;
  readonly description: string;
  readonly category: HardwareCategory;
  readonly subcategory: string;
  readonly dimensions: HardwareDimensions;
  readonly massKg: number;
  readonly color: string;
  readonly geometry: ComponentEnvelopeGeometry;
  readonly provenance?: ProvenanceMeta;
  readonly datasheetUrl?: string;
  readonly assumptions?: readonly string[];
  readonly mountingHoles?: readonly MountingHoleSpec[];
  readonly electricalSummary?: ElectricalProfileSummary;
  readonly controllerProfile?: ControllerSpecsProfile;
  readonly sensorProfile?: SensorSpecsProfile;
  readonly motorProfile?: MotorSpecsProfile;
  readonly wheelProfile?: WheelSpecsProfile;
  readonly batteryProfile?: BatterySpecsProfile;
  readonly motorDriverProfile?: MotorDriverSpecsProfile;
  readonly communicationProfile?: CommunicationModuleSpecsProfile;
  readonly structuralProfile?: StructuralSpecsProfile;
}

export interface HardwareAssetManifest {
  readonly modelKind: "procedural" | "stl" | "gltf";
  readonly textureIds?: readonly string[];
  readonly meshRef?: string;
  readonly tags?: readonly string[];
}

/**
 * Safe declarative behavior descriptor mapped 1:1 to Robot Wars component
 * logic factory helpers on import.
 */
export type DeclarativeLogicConfig =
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
      readonly sensorKind: SupportedSensorKind;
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
