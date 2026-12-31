import type {
  BoxGeometry,
  ComponentGeometry,
  CylinderGeometry,
  ElectricalSpecs,
  MechanicalSpecs,
} from "./dimensions.types";
import type {
  ComponentEngineeringSpec,
  MotorEngineeringSpec,
  ProvenanceMeta,
  StructuralEngineeringSpec,
  WheelEngineeringSpec,
  BatteryEngineeringSpec,
  ControllerEngineeringSpec,
} from "./engineering.types";
import type {
  CustomCollisionConfig,
  FoundationMemberRole,
  FoundationMeshTransform,
  FoundationWorkflowMode,
  ImportedEngineeringProperties,
  ImportedFoundationConfig,
  MountingPatternConfig,
  MultirotorFrameConfig,
  ProceduralFoundationConfig,
  RobotArchetype,
  StructuralMaterialId,
  StructuralSectionProperties,
} from "./foundation.types";
import type { ElectricalComponentSpec } from "../../electrical/types/electrical.types";

export * from "./foundation.types";

export type BuiltInStructuralCatalogueId =
  | "l-bracket"
  | "mounting-bracket"
  | "flat-plate"
  | "crossbar"
  | "structural-rail"
  | "hex-standoff"
  | "spacer"
  | "box-beam"
  | "adjustable-bar"
  | "reinforced-bumper";

export type StructuralCatalogueId =
  | BuiltInStructuralCatalogueId
  | (string & {});

export type BuiltInStructuralCategory =
  | "bracket"
  | "plate"
  | "rail"
  | "crossbar"
  | "spacer"
  | "beam"
  | "bumper";

export type StructuralCategory = BuiltInStructuralCategory | (string & {});

export type StructuralVisualShape = StructuralCatalogueId;

export type AttachmentInterfaceKind =
  | "foundation-deck"
  | "foundation-rail"
  | "foundation-bumper"
  | "rail-slot"
  | "bracket-face"
  | "plate-mount"
  | "motor-mount"
  | "motor-shaft"
  | "wheel-hub"
  | "arm-motor-pad"
  | "arm-zip-channel"
  | "fc-stack"
  | "prop-shaft"
  | "generic-structural"
  | "unknown";

export type AttachmentCompatibilityStatus =
  | "compatible"
  | "compatible-with-warnings"
  | "incompatible"
  | "unknown";

export type AttachmentInterfaceConstraint = {
  maxLengthM?: number;
  maxWidthM?: number;
  minClearanceM?: number;
  maxPayloadKg?: number;
};

export type AttachmentInterface = {
  id: string;
  label: string;
  kind: AttachmentInterfaceKind;
  position: Vector3Data;
  rotation: EulerData;
  compatibleWith: AttachmentInterfaceKind[];
  compatibilityStatus: AttachmentCompatibilityStatus;
  supportedTypes?: ComponentType[];
  dimensionConstraint?: AttachmentInterfaceConstraint;
  clearanceRadiusM?: number;
  provenance?: ProvenanceMeta;
  isCustom?: boolean;
  interfaceCategory?:
    | "point"
    | "plane"
    | "pattern"
    | "motor-mount"
    | "motor-shaft"
    | "wheel-mount"
    | "generic";
  mountingPattern?: MountingPatternConfig;
};

export type RobotPart = {
  id: string;
  name: string;
  type: ComponentType;
  position: [number, number, number];
  rotation: [number, number, number];
  size: [number, number, number];
  color: string;
  /** @deprecated Legacy alias migrated to massKg during v2 -> v3 project load. */
  mass?: number;
  parentAttachmentId?: string;
  motorCatalogueId?: MotorCatalogueId;
  mountingZoneId?: string;
  wheelCatalogueId?: WheelCatalogueId;
  wheelDiameter?: number;
  wheelWidth?: number;
  batteryCatalogueId?: BatteryCatalogueId;
  controllerCatalogueId?: ControllerCatalogueId;
  sensorCatalogueId?: SensorCatalogueId;
  motorDriverCatalogueId?: string;
  powerModuleCatalogueId?: string;
  communicationCatalogueId?: string;
  foundationModelId?: FoundationModelId;
  structuralCatalogueId?: StructuralCatalogueId;
  structuralCategory?: StructuralCategory;
  structuralVisualShape?: StructuralVisualShape;
  foundationMemberRole?: FoundationMemberRole;
  foundationMemberEditable?: boolean;
  /** True when this chassis node acts as an assembly datum envelope rather than solid mass (e.g. procedural frame root). */
  isDatumAnchor?: boolean;
  /** Analytical cross-sectional material & profile mass/inertia metadata when generated parametrically. */
  structuralSection?: StructuralSectionProperties;
  mountingPatterns?: MountingPatternConfig[];
  customMountingInterfaces?: AttachmentInterface[];
  meshAssetId?: string;
  meshTransform?: FoundationMeshTransform;
  collisionConfig?: CustomCollisionConfig;
  importedEngineering?: ImportedEngineeringProperties;
  customInertiaKgM2?: [number, number, number];
  geometry?: ComponentGeometry;
  massKg?: number;
  electrical?: ElectricalSpecs;
  mechanical?: MechanicalSpecs;
  engineeringSpec?: ComponentEngineeringSpec;
  electricalSpec?: ElectricalComponentSpec;
  electricalCatalogueId?: string;
  pricing?: {
    readonly unitPriceUsd?: number;
    readonly currency: string;
    readonly sku?: string;
    readonly vendor?: string;
    readonly notes?: string;
  };
  /** Optional runtime/inspector electrical hardware switch or fuse state (defaults: switchClosed=true, fuseTripped=false). */
  electricalState?: {
    readonly switchClosed?: boolean;
    readonly fuseTripped?: boolean;
  };
};

export type Vector3Data = [number, number, number];
export type EulerData = [number, number, number];

export type MountingPoint = {
  id: string;
  type: string;
  position: Vector3Data;
  rotation: EulerData;
  compatibility: string[];
};

export type RobotConnection = {
  id: string;
  sourceId: string;
  targetId: string;
  type: "Motor-Wheel" | "Mechanical";
  parentId: string;
  childId: string;
  parentMountPointId: string;
  childMountPointId: string;
  relativePosition: Vector3Data;
  relativeRotation: EulerData;
  wheelOffset?: [number, number, number];
};

export type TransformMode = "select" | "translate" | "rotate" | "scale";
export type MoveAxisConstraint = "free" | "x" | "y" | "z";
export type ComponentType =
  | "Armor Plate"
  | "Structural Block"
  | "Front Bumper"
  | "Wheel"
  | "Motor"
  | "Battery"
  | "Controller"
  | "Sensor"
  | "Motor Driver"
  | "Power Module"
  | "Communication Module";

export type BuiltInFoundationModelId =
  | "compact-square"
  | "standard-rectangular"
  | "long-frame";

export type FoundationModelId = BuiltInFoundationModelId | (string & {});

export type FoundationModel = {
  id: FoundationModelId;
  name: string;
  description: string;
  length: number;
  width: number;
  height: number;
  icon: string;
  geometry: BoxGeometry;
  engineeringSpec?: StructuralEngineeringSpec;
};

export type FoundationConfig = {
  modelId: FoundationModelId;
  /** High-level vehicle archetype; defaults to "rover" when omitted so existing builds stay unchanged. */
  archetype?: RobotArchetype;
  length: number;
  width: number;
  height: number;
  /** Configured vertical ride-height / ground clearance offset of chassis bottom above Y = 0 in meters */
  rideHeightM?: number;
  materialId?: StructuralMaterialId;
  includeTopPlate: boolean;
  topPlateThickness?: number;
  includeFrontCover: boolean;
  confirmed: boolean;
  mode?: FoundationWorkflowMode;
  procedural?: ProceduralFoundationConfig;
  imported?: ImportedFoundationConfig;
  multirotor?: MultirotorFrameConfig;
};

export type BuildStage =
  | "foundation"
  | "structure"
  | "battery"
  | "controller"
  | "motors"
  | "wheels"
  | "drivetrain"
  | "sensors"
  | "completed";

export type StructuralDefinition = {
  id: StructuralCatalogueId;
  name: string;
  category: StructuralCategory;
  description: string;
  componentType: "Armor Plate" | "Structural Block" | "Front Bumper";
  visualShape: StructuralVisualShape;
  dimensions: {
    length: number;
    height: number;
    width: number;
  };
  minDimensions: {
    length: number;
    height: number;
    width: number;
  };
  maxDimensions: {
    length: number;
    height: number;
    width: number;
  };
  color: string;
  massKg: number;
  geometry: BoxGeometry | CylinderGeometry;
  engineeringSpec: StructuralEngineeringSpec;
};

export type DrivetrainType = "differential-2" | "differential-4";
export type DrivetrainSide = "left" | "right";

export type DrivetrainAssignment = {
  motorId: string;
  wheelId: string;
};

export type DrivetrainConfiguration = {
  type: DrivetrainType;
  left: Array<DrivetrainAssignment | null>;
  right: Array<DrivetrainAssignment | null>;
  mappingCustomized: boolean;
};

export type BuiltInMotorCatalogueId =
  | "small-dc"
  | "standard-dc"
  | "high-torque-dc"
  | "elec-dc-motor-actuator"
  | "elec-servo-actuator"
  | "elec-solenoid-actuator";

export type MotorCatalogueId = BuiltInMotorCatalogueId | (string & {});

export type BuiltInBatteryCatalogueId =
  | "compact-lipo"
  | "standard-lipo"
  | "heavy-duty-lipo"
  | "elec-battery-pack-aa"
  | "elec-battery-holder-18650";

export type BatteryCatalogueId = BuiltInBatteryCatalogueId | (string & {});

export type BatteryDefinition = {
  id: BatteryCatalogueId;
  name: string;
  chemistry: "LiPo" | (string & {});
  voltage: number;
  capacityMah: number;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  color: string;
  geometry: BoxGeometry;
  massKg: number;
  electrical: ElectricalSpecs;
  engineeringSpec?: BatteryEngineeringSpec;
};

export type BuiltInControllerCatalogueId =
  | "arduino-uno"
  | "esp32-devkit"
  | "stm32-nucleo"
  | "rpi-pico";

export type ControllerCatalogueId =
  | BuiltInControllerCatalogueId
  | (string & {});

export type ControllerDefinition = {
  id: ControllerCatalogueId;
  name: string;
  controllerType:
    | "Microcontroller board"
    | "Wireless development board"
    | "Development board"
    | (string & {});
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  color: string;
  processor: string;
  clockMHz: number;
  operatingVoltage: string;
  geometry: BoxGeometry;
  massKg: number;
  electrical: ElectricalSpecs;
  engineeringSpec?: ControllerEngineeringSpec;
};
export type BuiltInSensorCatalogueId =
  | "ultrasonic-hc-sr04"
  | "lidar-rplidar-a1"
  | "imu-mpu6050"
  | "ir-line-array"
  | "elec-vl53l0x-tof"
  | "elec-quadrature-encoder"
  | "elec-temp-sensor"
  | "elec-adxl345-accel"
  | "elec-l3gd20-gyro"
  | "elec-ir-obstacle";

export type SensorCatalogueId = BuiltInSensorCatalogueId | (string & {});

export type SensorCategory =
  | "Distance / Ultrasonic"
  | "LiDAR"
  | "IMU / Motion"
  | "Line / Optical"
  | (string & {});

export type SensorDefinition = {
  id: SensorCatalogueId;
  name: string;
  sensorType: SensorCategory;
  description: string;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  color: string;
  interfaceProtocol: "GPIO" | "I2C" | "UART" | "Analog" | (string & {});
  operatingVoltage: string;
  rangeOrSpec: string;
  geometry: BoxGeometry | CylinderGeometry;
  massKg: number;
  electrical: ElectricalSpecs;
  engineeringSpec?: ComponentEngineeringSpec;
};

export type MotorDefinition = {
  id: MotorCatalogueId;
  name: string;
  description: string;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  rpm: number;
  torque: number;
  mountingFootprint: [number, number];
  color: string;
  geometry: BoxGeometry | CylinderGeometry;
  massKg: number;
  mechanical: MechanicalSpecs;
  isDrivetrainMotor?: boolean;
  subcategory?: string;
  engineeringSpec?: MotorEngineeringSpec;
};

export type MotorDriverDefinition = {
  id: string;
  name: string;
  description: string;
  subcategory: string;
  channelCount: number;
  driverTopology: string;
  continuousCurrentPerChannelA: number;
  peakCurrentPerChannelA?: number;
  maxSupplyVoltageV: number;
  logicControlVoltageV?: number;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  color: string;
  geometry: BoxGeometry;
  massKg: number;
  electrical: ElectricalSpecs;
};

export type PowerModuleDefinition = {
  id: string;
  name: string;
  description: string;
  subcategory: string;
  powerRole: "pdb" | "buck" | "boost" | "linear" | "switch" | "fuse" | "capacitor";
  inputVoltageRangeV?: { minV: number; maxV: number };
  outputVoltageRangeV?: { minV: number; maxV: number };
  continuousCurrentA?: number;
  peakCurrentA?: number;
  channelCount?: number;
  efficiency?: number;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  color: string;
  geometry: BoxGeometry;
  massKg: number;
  electrical: ElectricalSpecs;
};

export type ConnectivityModuleDefinition = {
  id: string;
  name: string;
  description: string;
  subcategory: string;
  connectivityKind: string;
  protocol?: string;
  logicVoltageV?: number;
  maxVoltageV?: number;
  maxCurrentA?: number;
  dataRateKbps?: number;
  frequencyBand?: string;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  color: string;
  geometry: BoxGeometry;
  massKg: number;
  electrical?: ElectricalSpecs;
};

export type MotorMountZone = {
  id: string;
  name: string;
  position: [number, number, number];
  rotation: [number, number, number];
  accepts: MotorCatalogueId[];
};

export type BuiltInWheelCatalogueId =
  | "standard-rubber"
  | "heavy-duty"
  | "grip"
  | "small-omni";

export type WheelCatalogueId = BuiltInWheelCatalogueId | (string & {});

export type WheelDefinition = {
  id: WheelCatalogueId;
  name: string;
  description: string;
  diameter: number;
  width: number;
  category: "Rubber" | "Heavy-duty" | "Grip" | "Omni" | (string & {});
  color: string;
  compatibleMotorIds: MotorCatalogueId[];
  geometry: CylinderGeometry;
  massKg: number;
  engineeringSpec?: WheelEngineeringSpec;
};

export type WheelDimensionDraft = {
  diameterCm: number;
  widthCm: number;
};

export * from "./dimensions.types";
export * from "./engineering.types";
