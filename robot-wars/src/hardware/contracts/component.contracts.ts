import type { ComponentType } from "react";
import type {
  ElectricalCatalogueCategory,
  ElectricalComponentSpec,
  ElectricalProvenance,
} from "../../features/electrical/types/electrical.types";
import type {
  EncoderAccumulatorState,
  EncoderData,
  ImuData,
  IrProximityData,
  LineSensorData,
  SensorDescriptor,
  SensorReadResult,
  SupportedSensorKind,
  UltrasonicDistanceData,
} from "../../features/programming/types/sensor.types";
import type {
  BoxGeometry,
  CylinderGeometry,
  ElectricalSpecs,
  MechanicalSpecs,
} from "../../features/robot-builder/types/dimensions.types";
import type {
  ComponentEngineeringSpec,
  ProvenanceMeta,
  StructuralEngineeringSpec,
} from "../../features/robot-builder/types/engineering.types";
import type {
  BatteryDefinition,
  ControllerDefinition,
  MotorCatalogueId,
  RobotPart,
  SensorCategory,
  SensorDefinition,
  StructuralCategory,
  StructuralDefinition,
  StructuralVisualShape,
  WheelDefinition,
} from "../../features/robot-builder/types/robot.types";
import type { ArenaConfig } from "../../features/simulation/types/arena.types";
import type {
  BatterySimulationConfig,
  BatterySimulationOptions,
  MotorSimulationConfig,
  SimulationRobotConfig,
  SimulationState,
} from "../../features/simulation/types/simulation.types";

/**
 * Canonical top-level hardware component categories.
 */
export type HardwareCategory =
  | "controllers"
  | "sensors"
  | "motors"
  | "wheels"
  | "batteries"
  | "motor-drivers"
  | "communication-modules"
  | "structural-components";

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

export interface HardwareDimensions {
  readonly length: number;
  readonly width: number;
  readonly height: number;
}

export interface HardwareAssetManifest {
  readonly modelKind: "procedural" | "stl" | "gltf";
  readonly textureIds?: readonly string[];
  readonly meshRef?: string;
  readonly tags?: readonly string[];
}

export interface ElectricalCatalogueProjectionConfig {
  readonly id: string;
  readonly name: string;
  readonly category: ElectricalCatalogueCategory;
  readonly description: string;
  readonly partType:
    | "Battery"
    | "Controller"
    | "Motor"
    | "Motor Driver"
    | "Power Module"
    | "Communication Module"
    | "Structural Block";
  readonly dimensions?: HardwareDimensions;
  readonly massKg?: number;
  readonly color?: string;
  readonly mechanicalMountCategory: string;
  readonly datasheetUrl?: string;
  readonly provenance: ElectricalProvenance;
  readonly assumptions: readonly string[];
  readonly electricalSpecTemplate: Omit<ElectricalComponentSpec, "specId" | "partId">;
}

export interface PropellerThrustPoint {
  readonly rpm: number;
  readonly thrustN: number;
  readonly currentA?: number;
  readonly torqueNm?: number;
}

export interface PropellerSpec {
  readonly diameterIn: number;
  readonly pitchIn: number;
  readonly bladeCount?: number;
  readonly maxRpm: number;
  readonly thrustCurve?: readonly PropellerThrustPoint[];
}

export interface BatterySpecsProfile {
  readonly chemistry: BatteryDefinition["chemistry"] | "NiMH" | "Li-Ion";
  readonly voltage: number;
  readonly capacityMah: number;
  readonly cRating?: number;
  readonly workshopElectrical: ElectricalSpecs;
  readonly visualDesign?: "soft-2s" | "hardcase-3s" | "drone-6s";
  readonly visualTypeLabel?: string;
}

export interface ControllerSpecsProfile {
  readonly controllerType: ControllerDefinition["controllerType"];
  readonly processor: string;
  readonly clockMHz: number;
  readonly operatingVoltage: string;
  readonly workshopElectrical: ElectricalSpecs;
  readonly boardVariant?:
    | "arduino-uno"
    | "esp32"
    | "stm32-nucleo"
    | "rpi-pico"
    | (string & {});
}

export interface MotorSpecsProfile {
  readonly rpm: number;
  readonly torque: number;
  readonly kvRpmPerV?: number;
  readonly spinDirection?: "cw" | "ccw";
  readonly propSpec?: PropellerSpec;
  readonly mountingFootprint: [number, number];
  readonly mechanical: MechanicalSpecs;
  readonly isDrivetrainMotor?: boolean;
}

export interface WheelSpecsProfile {
  readonly diameter: number;
  readonly width: number;
  readonly wheelCategory: WheelDefinition["category"];
  readonly compatibleMotorIds: MotorCatalogueId[];
}

export interface SensorSpecsProfile {
  readonly sensorType: SensorCategory;
  readonly interfaceProtocol: SensorDefinition["interfaceProtocol"];
  readonly operatingVoltage: string;
  readonly rangeOrSpec: string;
  readonly workshopElectrical: ElectricalSpecs;
  readonly simulationKind?: SupportedSensorKind;
  readonly minRangeMeters?: number;
  readonly maxRangeMeters?: number;
  readonly thresholdMeters?: number;
  readonly ticksPerRevolution?: number;
}

export interface StructuralSpecsProfile {
  readonly structuralCategory: StructuralCategory;
  readonly componentType: StructuralDefinition["componentType"];
  readonly visualShape: StructuralVisualShape;
  readonly minDimensions: HardwareDimensions;
  readonly maxDimensions: HardwareDimensions;
}

export interface FoundationSpecsProfile {
  readonly icon: string;
  readonly engineeringSpec?: StructuralEngineeringSpec;
}

export interface MotorDriverSpecsProfile {
  readonly channelCount: number;
  readonly driverTopology: string;
  readonly continuousCurrentPerChannelA: number;
  readonly peakCurrentPerChannelA?: number;
  readonly maxSupplyVoltageV: number;
  readonly logicControlVoltageV?: number;
  readonly workshopElectrical: ElectricalSpecs;
}

export interface PowerModuleSpecsProfile {
  readonly powerRole: "pdb" | "buck" | "boost" | "linear" | "switch" | "fuse" | "capacitor";
  readonly inputVoltageRangeV?: { readonly minV: number; readonly maxV: number };
  readonly outputVoltageRangeV?: { readonly minV: number; readonly maxV: number };
  readonly continuousCurrentA?: number;
  readonly peakCurrentA?: number;
  readonly channelCount?: number;
  readonly efficiency?: number;
  readonly workshopElectrical: ElectricalSpecs;
}

export interface ConnectivitySpecsProfile {
  readonly connectivityKind:
    | "adapter"
    | "bus"
    | "harness"
    | "transceiver"
    | (string & {});
  readonly protocol?: string;
  readonly logicVoltageV?: number;
  readonly maxVoltageV?: number;
  readonly maxCurrentA?: number;
  readonly dataRateKbps?: number;
  readonly frequencyBand?: string;
  readonly workshopElectrical?: ElectricalSpecs;
}

export interface PropellerSpecsProfile {
  readonly spinDirection: "cw" | "ccw";
  readonly propSpec: PropellerSpec;
}

export interface WorkshopHardwareProfile {
  readonly mountCategory?: string;
  readonly selectable?: boolean;
}

export interface HardwarePricingSpec {
  readonly unitPriceUsd?: number;
  readonly currency: string;
  readonly sku?: string;
  readonly vendor?: string;
  readonly notes?: string;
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
  readonly geometry: BoxGeometry | CylinderGeometry;
  readonly provenance?: ProvenanceMeta | ElectricalProvenance;
  readonly datasheetUrl?: string;
  readonly assumptions?: readonly string[];
  readonly pricing?: HardwarePricingSpec;
  readonly engineeringSpec?: ComponentEngineeringSpec;
  readonly batteryProfile?: BatterySpecsProfile;
  readonly controllerProfile?: ControllerSpecsProfile;
  readonly motorProfile?: MotorSpecsProfile;
  readonly wheelProfile?: WheelSpecsProfile;
  readonly sensorProfile?: SensorSpecsProfile;
  readonly structuralProfile?: StructuralSpecsProfile;
  readonly foundationProfile?: FoundationSpecsProfile;
  readonly motorDriverProfile?: MotorDriverSpecsProfile;
  readonly powerModuleProfile?: PowerModuleSpecsProfile;
  readonly connectivityProfile?: ConnectivitySpecsProfile;
  readonly propellerProfile?: PropellerSpecsProfile;
  readonly workshopProfile?: WorkshopHardwareProfile;
  readonly electricalCatalogueProfile?: ElectricalCatalogueProjectionConfig;
}

export interface HardwareGraphicsProps {
  readonly size: [number, number, number];
  readonly color: string;
  readonly selected?: boolean;
  readonly preview?: boolean;
  readonly part?: RobotPart;
  readonly specs: HardwareComponentSpecs;
  readonly proceduralDatumOnly?: boolean;
  /** Interface IDs connected by active WireHarnessLayer routes (hides floating open pigtails). */
  readonly connectedInterfaceIds?: readonly string[];
  /** Explicit mated state hint for decorative stub suppression. */
  readonly isMated?: boolean;
}

export interface HardwareSensorBehavior {
  readonly sensorKind: SupportedSensorKind;
  readonly isSupportedInSimulation: boolean;
  readonly unsupportedReason?: string;
  readonly simulateDistance?: (params: {
    readonly descriptor: SensorDescriptor;
    readonly simState: SimulationState;
    readonly arena: ArenaConfig;
  }) => SensorReadResult<UltrasonicDistanceData>;
  readonly simulateIr?: (params: {
    readonly descriptor: SensorDescriptor;
    readonly simState: SimulationState;
    readonly arena: ArenaConfig;
  }) => SensorReadResult<IrProximityData>;
  readonly simulateLine?: (params: {
    readonly descriptor: SensorDescriptor;
    readonly simState: SimulationState;
    readonly arena: ArenaConfig;
  }) => SensorReadResult<LineSensorData>;
  readonly simulateImu?: (params: {
    readonly descriptor: SensorDescriptor;
    readonly simState: SimulationState;
  }) => SensorReadResult<ImuData>;
  readonly simulateEncoder?: (params: {
    readonly descriptor: SensorDescriptor;
    readonly robotConfig: SimulationRobotConfig;
    readonly simState: SimulationState;
    readonly accumulator: EncoderAccumulatorState;
    readonly side: "left" | "right" | "average";
  }) => SensorReadResult<EncoderData>;
}

export interface HardwareMotorBehavior {
  readonly calculateTorque?: (params: {
    readonly stallTorqueNm: number;
    readonly noLoadAngularVelocityRadPerSec: number;
    readonly throttle: number;
    readonly currentAngularVelocityRadPerSec: number;
  }) => {
    readonly torqueNm: number;
    readonly operatingAngularVelocityRadPerSec: number;
    readonly isOverspeed: boolean;
    readonly isPlugging: boolean;
  };
  readonly estimateCurrent?: (params: {
    readonly motor: MotorSimulationConfig;
    readonly throttle: number;
    readonly currentShaftAngularVelocityRadPerSec: number;
    readonly operatingVoltageV: number;
  }) => number;
}

export interface HardwareBatteryBehavior {
  readonly resolveOpenCircuitVoltage?: (
    battery: BatterySimulationConfig | null,
    options?: BatterySimulationOptions
  ) => number;
  readonly resolveCutoffVoltage?: (
    battery: BatterySimulationConfig | null,
    options?: BatterySimulationOptions
  ) => number;
  readonly calculateTerminalVoltage?: (
    openCircuitVoltageV: number,
    currentDrawA: number,
    internalResistanceOhm: number
  ) => number;
}

export interface HardwareWheelBehavior {
  readonly isCompatibleWithMotor?: (
    motorCatalogueId: string,
    specs: HardwareComponentSpecs
  ) => boolean;
}

export interface HardwareComponentLogic {
  readonly resolveElectricalSpec?: (
    part: RobotPart,
    specs: HardwareComponentSpecs
  ) => ElectricalComponentSpec | null;
  readonly resolveEngineeringSpec?: (
    part: RobotPart,
    specs: HardwareComponentSpecs
  ) => ComponentEngineeringSpec | null;
  readonly sensorBehavior?: HardwareSensorBehavior;
  readonly motorBehavior?: HardwareMotorBehavior;
  readonly batteryBehavior?: HardwareBatteryBehavior;
  readonly wheelBehavior?: HardwareWheelBehavior;
}

export interface HardwareComponentModule {
  readonly id: string;
  readonly legacyIds?: readonly string[];
  readonly name: string;
  readonly category: HardwareCategory;
  readonly subcategory: string;
  readonly description: string;
  readonly specs: HardwareComponentSpecs;
  /** Optional visual framing bounds (e.g. for ESCs with pigtails) without altering physical body specs.dimensions. */
  readonly viewerDimensions?: HardwareDimensions;
  readonly Graphics: ComponentType<HardwareGraphicsProps>;
  readonly logic: HardwareComponentLogic;
  readonly assets: HardwareAssetManifest;
}

export interface HardwareComponentRegistry {
  register(component: HardwareComponentModule): void;
  registerAll(components: readonly HardwareComponentModule[]): void;
  unregister(id: string): boolean;
  get(id: string | null | undefined): HardwareComponentModule | undefined;
  has(id: string | null | undefined): boolean;
  getAll(): readonly HardwareComponentModule[];
  getByCategory(category: HardwareCategory): readonly HardwareComponentModule[];
  getBySubcategory(
    category: HardwareCategory,
    subcategory: string
  ): readonly HardwareComponentModule[];
  resolveForPart(part: Partial<RobotPart> | null | undefined): HardwareComponentModule | undefined;
  subscribe(listener: () => void): () => void;
  getSnapshotVersion(): number;
}
