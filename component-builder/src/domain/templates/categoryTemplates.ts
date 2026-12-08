import {
  HARDWARE_CATEGORIES,
  PROJECT_DOCUMENT_VERSION,
  type ComponentEnvelopeGeometry,
  type ComponentIdentity,
  type ComponentLogicState,
  type ComponentModelState,
  type ComponentProjectDocument,
  type ComponentSpecifications,
  type ElectricalPinSpec,
  type HardwareCategory,
  type HardwareDimensions,
  type ProceduralPrimitiveNode,
} from "../../contracts";

export interface CategoryStarterTemplate {
  readonly category: HardwareCategory;
  readonly templateLabel: string;
  readonly identity: ComponentIdentity;
  readonly specifications: ComponentSpecifications;
  readonly model: ComponentModelState;
  readonly logic: ComponentLogicState;
}

function makeStarterPrimitive(
  label: string,
  shape: ProceduralPrimitiveNode["shape"],
  dimensions: HardwareDimensions,
  color: string,
  metalness = 0.25,
  roughness = 0.65
): ProceduralPrimitiveNode {
  return {
    nodeId: "base-body",
    label,
    shape,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    dimensions: [dimensions.length, dimensions.height, dimensions.width],
    color,
    metalness,
    roughness,
  };
}

function makePowerPin(
  pinId: string,
  pinName: string,
  pinNumber: number,
  nominalV: number,
  role: ElectricalPinSpec["role"] = "power-input"
): ElectricalPinSpec {
  return {
    pinId,
    pinName,
    pinNumber,
    pinType: "power",
    role,
    direction: role === "power-output" ? "output" : "input",
    supportedVoltage: { nominalV },
    signalTypes: [],
    isPower: true,
    connectorId: "main-header",
  };
}

function makeGroundPin(
  pinNumber: number,
  connectorId = "main-header"
): ElectricalPinSpec {
  return {
    pinId: "gnd",
    pinName: "GND",
    pinNumber,
    pinType: "ground",
    role: "ground",
    direction: "bidirectional",
    signalTypes: [],
    isGround: true,
    connectorId,
  };
}

const DEFAULT_MESH_TRANSFORM = {
  position: [0, 0, 0],
  rotationDeg: [0, 0, 0],
  scale: [1, 1, 1],
} as const;

function buildBoxGeometry(dims: HardwareDimensions): ComponentEnvelopeGeometry {
  return {
    shape: "box",
    length: dims.length,
    width: dims.width,
    height: dims.height,
  };
}

function buildCylinderGeometry(
  radius: number,
  length: number,
  axis: "x" | "y" | "z" = "z"
): ComponentEnvelopeGeometry {
  return {
    shape: "cylinder",
    radius,
    length,
    axis,
  };
}

const CONTROLLER_DIMS: HardwareDimensions = {
  length: 0.068,
  width: 0.053,
  height: 0.014,
};

const SENSOR_DIMS: HardwareDimensions = {
  length: 0.045,
  width: 0.02,
  height: 0.015,
};

const MOTOR_DIMS: HardwareDimensions = {
  length: 0.064,
  width: 0.036,
  height: 0.036,
};

const WHEEL_DIMS: HardwareDimensions = {
  length: 0.1,
  width: 0.035,
  height: 0.1,
};

const BATTERY_DIMS: HardwareDimensions = {
  length: 0.135,
  width: 0.045,
  height: 0.028,
};

const MOTOR_DRIVER_DIMS: HardwareDimensions = {
  length: 0.043,
  width: 0.043,
  height: 0.026,
};

const COMM_DIMS: HardwareDimensions = {
  length: 0.038,
  width: 0.018,
  height: 0.008,
};

const STRUCTURAL_DIMS: HardwareDimensions = {
  length: 0.16,
  width: 0.04,
  height: 0.006,
};

export const CATEGORY_TEMPLATE_REGISTRY: Readonly<
  Record<HardwareCategory, CategoryStarterTemplate>
> = {
  controllers: {
    category: "controllers",
    templateLabel: "Microcontroller Board",
    identity: {
      id: "custom-controller-template",
      version: "1.0.0",
      legacyIds: [],
      name: "Custom Microcontroller",
      category: "controllers",
      subcategory: "microcontrollers",
      description: "Starter programmable microcontroller template.",
      datasheetUrl: "",
      tags: ["controller", "mcu"],
      provenance: { method: "user-authored", verified: false },
      assumptions: [],
    },
    specifications: {
      dimensions: CONTROLLER_DIMS,
      massKg: 0.028,
      geometry: buildBoxGeometry(CONTROLLER_DIMS),
      nominalVoltageV: 5,
      minVoltageV: 4.75,
      maxVoltageV: 12,
      maxContinuousCurrentA: 0.5,
      connectors: [
        {
          connectorId: "main-header",
          label: "Main Pin Header",
          connectorType: "pin-header",
          pitchMm: 2.54,
          pinCount: 3,
        },
      ],
      mountingHoles: [
        {
          holeId: "mh-1",
          label: "Mount Hole 1",
          diameterM: 0.0032,
          positionM: [-0.028, -0.021],
        },
        {
          holeId: "mh-2",
          label: "Mount Hole 2",
          diameterM: 0.0032,
          positionM: [0.028, 0.021],
        },
      ],
      pins: [
        makePowerPin("vin", "VIN", 1, 5),
        makeGroundPin(2),
        {
          pinId: "gpio-d2",
          pinName: "D2",
          pinNumber: 3,
          pinType: "signal",
          role: "signal-bidirectional",
          direction: "bidirectional",
          supportedVoltage: { nominalV: 5, logicLevelV: 5 },
          signalTypes: ["digital", "pwm"],
          digitalCapable: true,
          pwmCapable: true,
          connectorId: "main-header",
        },
      ],
      controllerProfile: {
        controllerType: "Custom MCU",
        processor: "32-bit MCU",
        clockMHz: 48,
        operatingVoltage: "5V",
        digitalPins: 14,
        pwmChannels: 6,
        analogInputs: 6,
        boardVariant: "custom-controller-template",
        workshopElectrical: {
          nominalVoltageV: 5,
          minVoltageV: 7,
          maxVoltageV: 12,
          continuousCurrentA: 0.5,
        },
      },
    },
    model: {
      modelKind: "procedural",
      primaryColor: "#0f766e",
      primitives: [
        makeStarterPrimitive(
          "PCB Carrier",
          "rounded-box",
          CONTROLLER_DIMS,
          "#0f766e",
          0.15,
          0.55
        ),
      ],
      meshUnit: "mm",
      meshTransform: DEFAULT_MESH_TRANSFORM,
      assets: [],
    },
    logic: {
      config: { kind: "controller" },
      simulationSupported: true,
      electricalSupported: true,
      notes: "Mapped to controller runtime contract.",
    },
  },

  sensors: {
    category: "sensors",
    templateLabel: "Distance / Telemetry Sensor",
    identity: {
      id: "custom-sensor-template",
      version: "1.0.0",
      legacyIds: [],
      name: "Custom Distance Sensor",
      category: "sensors",
      subcategory: "distance",
      description: "Starter distance sensor template.",
      datasheetUrl: "",
      tags: ["sensor", "distance"],
      provenance: { method: "user-authored", verified: false },
      assumptions: [],
    },
    specifications: {
      dimensions: SENSOR_DIMS,
      massKg: 0.012,
      geometry: buildBoxGeometry(SENSOR_DIMS),
      nominalVoltageV: 5,
      minVoltageV: 4.5,
      maxVoltageV: 5.5,
      maxContinuousCurrentA: 0.015,
      connectors: [
        {
          connectorId: "main-header",
          label: "4-Pin Sensor Header",
          connectorType: "pin-header",
          pitchMm: 2.54,
          pinCount: 4,
        },
      ],
      mountingHoles: [],
      pins: [
        makePowerPin("vcc", "VCC", 1, 5),
        makeGroundPin(2),
        {
          pinId: "trig",
          pinName: "TRIG",
          pinNumber: 3,
          pinType: "signal",
          role: "signal-input",
          direction: "input",
          supportedVoltage: { nominalV: 5, logicLevelV: 5 },
          signalTypes: ["digital"],
          digitalCapable: true,
          connectorId: "main-header",
        },
        {
          pinId: "echo",
          pinName: "ECHO",
          pinNumber: 4,
          pinType: "signal",
          role: "signal-output",
          direction: "output",
          supportedVoltage: { nominalV: 5, logicLevelV: 5 },
          signalTypes: ["digital"],
          digitalCapable: true,
          connectorId: "main-header",
        },
      ],
      sensorProfile: {
        sensorType: "Ultrasonic",
        interfaceProtocol: "GPIO",
        operatingVoltage: "5V",
        rangeOrSpec: "0.02m - 4.0m",
        workshopElectrical: {
          nominalVoltageV: 5,
          minVoltageV: 4.5,
          maxVoltageV: 5.5,
          continuousCurrentA: 0.015,
        },
        simulationKind: "ultrasonic",
        minRangeMeters: 0.02,
        maxRangeMeters: 4.0,
      },
    },
    model: {
      modelKind: "procedural",
      primaryColor: "#2563eb",
      primitives: [
        makeStarterPrimitive(
          "Sensor PCB",
          "box",
          SENSOR_DIMS,
          "#2563eb",
          0.15,
          0.6
        ),
      ],
      meshUnit: "mm",
      meshTransform: DEFAULT_MESH_TRANSFORM,
      assets: [],
    },
    logic: {
      config: {
        kind: "sensor-distance",
        sensorKind: "ultrasonic",
        minRangeMeters: 0.02,
        maxRangeMeters: 4.0,
      },
      simulationSupported: true,
      electricalSupported: true,
      notes: "Mapped to distance sensor simulation model.",
    },
  },

  motors: {
    category: "motors",
    templateLabel: "DC Geared Drive Motor",
    identity: {
      id: "custom-motor-template",
      version: "1.0.0",
      legacyIds: [],
      name: "Custom DC Gear Motor",
      category: "motors",
      subcategory: "dc-geared",
      description: "Starter brushed DC gear motor template.",
      datasheetUrl: "",
      tags: ["motor", "drivetrain"],
      provenance: { method: "user-authored", verified: false },
      assumptions: [],
    },
    specifications: {
      dimensions: MOTOR_DIMS,
      massKg: 0.145,
      geometry: buildCylinderGeometry(0.018, MOTOR_DIMS.length, "x"),
      nominalVoltageV: 12,
      minVoltageV: 6,
      maxVoltageV: 12,
      maxContinuousCurrentA: 2.2,
      peakCurrentA: 6.5,
      connectors: [
        {
          connectorId: "motor-terminals",
          label: "Motor Power Terminals",
          connectorType: "solder-pad",
          pinCount: 2,
        },
      ],
      mountingHoles: [
        {
          holeId: "face-m3-a",
          label: "Faceplate M3 A",
          diameterM: 0.003,
          positionM: [0.01, -0.01],
        },
        {
          holeId: "face-m3-b",
          label: "Faceplate M3 B",
          diameterM: 0.003,
          positionM: [0.01, 0.01],
        },
      ],
      pins: [
        {
          pinId: "m-pos",
          pinName: "M+",
          pinNumber: 1,
          pinType: "motor",
          role: "motor-output",
          direction: "input",
          supportedVoltage: { nominalV: 12, minV: 6, maxV: 12 },
          signalTypes: ["motor-drive"],
          connectorId: "motor-terminals",
        },
        {
          pinId: "m-neg",
          pinName: "M-",
          pinNumber: 2,
          pinType: "motor",
          role: "motor-output",
          direction: "input",
          supportedVoltage: { nominalV: 12, minV: 6, maxV: 12 },
          signalTypes: ["motor-drive"],
          connectorId: "motor-terminals",
        },
      ],
      motorProfile: {
        rpm: 300,
        stallTorqueNm: 1.4,
        noLoadCurrentA: 0.25,
        stallCurrentA: 6.5,
        operatingVoltage: "6-12V",
        mountingFootprint: [0.036, 0.036],
        workshopElectrical: {
          nominalVoltageV: 12,
          minVoltageV: 6,
          maxVoltageV: 12,
          continuousCurrentA: 2.2,
          peakCurrentA: 6.5,
        },
        isDrivetrainMotor: true,
      },
    },
    model: {
      modelKind: "procedural",
      primaryColor: "#94a3b8",
      primitives: [
        makeStarterPrimitive(
          "Motor Housing",
          "cylinder",
          MOTOR_DIMS,
          "#94a3b8",
          0.75,
          0.35
        ),
      ],
      meshUnit: "mm",
      meshTransform: DEFAULT_MESH_TRANSFORM,
      assets: [],
    },
    logic: {
      config: { kind: "motor-dc", isDrivetrainMotor: true },
      simulationSupported: true,
      electricalSupported: true,
      notes: "Mapped to DC motor torque & current solver.",
    },
  },

  wheels: {
    category: "wheels",
    templateLabel: "Traction Robot Wheel",
    identity: {
      id: "custom-wheel-template",
      version: "1.0.0",
      legacyIds: [],
      name: "Custom Traction Wheel",
      category: "wheels",
      subcategory: "traction",
      description: "Starter robot drivetrain wheel template.",
      datasheetUrl: "",
      tags: ["wheel", "traction"],
      provenance: { method: "user-authored", verified: false },
      assumptions: [],
    },
    specifications: {
      dimensions: WHEEL_DIMS,
      massKg: 0.095,
      geometry: buildCylinderGeometry(0.05, WHEEL_DIMS.width, "z"),
      connectors: [],
      mountingHoles: [],
      pins: [],
      wheelProfile: {
        diameter: 0.1,
        width: 0.035,
        wheelCategory: "traction",
        compatibleMotorIds: ["standard-dc", "custom-motor-template"],
      },
    },
    model: {
      modelKind: "procedural",
      primaryColor: "#1e293b",
      primitives: [
        makeStarterPrimitive(
          "Tire Tread",
          "cylinder",
          WHEEL_DIMS,
          "#1e293b",
          0.1,
          0.85
        ),
      ],
      meshUnit: "mm",
      meshTransform: DEFAULT_MESH_TRANSFORM,
      assets: [],
    },
    logic: {
      config: { kind: "wheel" },
      simulationSupported: true,
      electricalSupported: false,
      notes: "Mapped to wheel compatibility & rolling radius rules.",
    },
  },

  batteries: {
    category: "batteries",
    templateLabel: "LiPo Battery Pack",
    identity: {
      id: "custom-battery-template",
      version: "1.0.0",
      legacyIds: [],
      name: "Custom 3S LiPo Pack",
      category: "batteries",
      subcategory: "lipo",
      description: "Starter lithium polymer battery pack template.",
      datasheetUrl: "",
      tags: ["battery", "lipo"],
      provenance: { method: "user-authored", verified: false },
      assumptions: [],
    },
    specifications: {
      dimensions: BATTERY_DIMS,
      massKg: 0.19,
      geometry: buildBoxGeometry(BATTERY_DIMS),
      nominalVoltageV: 11.1,
      minVoltageV: 9.6,
      maxVoltageV: 12.6,
      maxContinuousCurrentA: 40,
      peakCurrentA: 80,
      connectors: [
        {
          connectorId: "main-header",
          label: "Main Discharge Lead",
          connectorType: "xt60",
          pinCount: 2,
        },
      ],
      mountingHoles: [],
      pins: [
        makePowerPin("bat-pos", "PACK+", 1, 11.1, "power-output"),
        makeGroundPin(2),
      ],
      batteryProfile: {
        chemistry: "LiPo",
        voltage: 11.1,
        capacityMah: 2200,
        cellCount: 3,
        maxDischargeC: 25,
        internalResistanceOhm: 0.025,
        workshopElectrical: {
          nominalVoltageV: 11.1,
          minVoltageV: 9.6,
          maxVoltageV: 12.6,
          continuousCurrentA: 40,
          peakCurrentA: 80,
        },
        visualDesign: "hardcase-3s",
      },
    },
    model: {
      modelKind: "procedural",
      primaryColor: "#eab308",
      primitives: [
        makeStarterPrimitive(
          "Battery Hardcase",
          "rounded-box",
          BATTERY_DIMS,
          "#eab308",
          0.15,
          0.5
        ),
      ],
      meshUnit: "mm",
      meshTransform: DEFAULT_MESH_TRANSFORM,
      assets: [],
    },
    logic: {
      config: { kind: "battery" },
      simulationSupported: true,
      electricalSupported: true,
      notes: "Mapped to battery discharge & voltage sag curve.",
    },
  },

  "motor-drivers": {
    category: "motor-drivers",
    templateLabel: "Dual H-Bridge Motor Driver",
    identity: {
      id: "custom-motor-driver-template",
      version: "1.0.0",
      legacyIds: [],
      name: "Custom Dual H-Bridge Driver",
      category: "motor-drivers",
      subcategory: "h-bridge",
      description: "Starter dual-channel H-bridge motor driver module.",
      datasheetUrl: "",
      tags: ["motor-driver", "h-bridge"],
      provenance: { method: "user-authored", verified: false },
      assumptions: [],
    },
    specifications: {
      dimensions: MOTOR_DRIVER_DIMS,
      massKg: 0.026,
      geometry: buildBoxGeometry(MOTOR_DRIVER_DIMS),
      nominalVoltageV: 12,
      minVoltageV: 5,
      maxVoltageV: 35,
      maxContinuousCurrentA: 2,
      peakCurrentA: 3,
      connectors: [
        {
          connectorId: "logic-header",
          label: "Logic Control Header",
          connectorType: "pin-header",
          pitchMm: 2.54,
          pinCount: 3,
        },
      ],
      mountingHoles: [
        {
          holeId: "mh-1",
          label: "Corner M3 A",
          diameterM: 0.0032,
          positionM: [-0.017, -0.017],
        },
        {
          holeId: "mh-2",
          label: "Corner M3 B",
          diameterM: 0.0032,
          positionM: [0.017, 0.017],
        },
      ],
      pins: [
        {
          ...makePowerPin("vmot", "VMOT", 1, 12),
          connectorId: "logic-header",
        },
        makeGroundPin(2, "logic-header"),
        {
          pinId: "pwm-a",
          pinName: "ENA",
          pinNumber: 3,
          pinType: "signal",
          role: "signal-input",
          direction: "input",
          supportedVoltage: { nominalV: 5, logicLevelV: 5 },
          signalTypes: ["pwm", "digital"],
          pwmCapable: true,
          connectorId: "logic-header",
        },
      ],
      motorDriverProfile: {
        channelCount: 2,
        driverTopology: "h-bridge",
        continuousCurrentPerChannelA: 2,
        peakCurrentPerChannelA: 3,
        maxSupplyVoltageV: 35,
        workshopElectrical: {
          nominalVoltageV: 12,
          minVoltageV: 5,
          maxVoltageV: 35,
          continuousCurrentA: 2,
          peakCurrentA: 3,
        },
      },
    },
    model: {
      modelKind: "procedural",
      primaryColor: "#dc2626",
      primitives: [
        makeStarterPrimitive(
          "Driver Carrier PCB",
          "box",
          MOTOR_DRIVER_DIMS,
          "#dc2626",
          0.2,
          0.55
        ),
      ],
      meshUnit: "mm",
      meshTransform: DEFAULT_MESH_TRANSFORM,
      assets: [],
    },
    logic: {
      config: { kind: "electrical-module" },
      simulationSupported: false,
      electricalSupported: true,
      notes: "Mapped to electrical schematic power/motor driver rules.",
    },
  },

  "communication-modules": {
    category: "communication-modules",
    templateLabel: "Bus / Wireless Transceiver",
    identity: {
      id: "custom-comm-module-template",
      version: "1.0.0",
      legacyIds: [],
      name: "Custom Telemetry Transceiver",
      category: "communication-modules",
      subcategory: "wireless",
      description: "Starter communication adapter or transceiver module.",
      datasheetUrl: "",
      tags: ["telemetry", "uart"],
      provenance: { method: "user-authored", verified: false },
      assumptions: [],
    },
    specifications: {
      dimensions: COMM_DIMS,
      massKg: 0.009,
      geometry: buildBoxGeometry(COMM_DIMS),
      nominalVoltageV: 3.3,
      minVoltageV: 3.0,
      maxVoltageV: 3.6,
      maxContinuousCurrentA: 0.12,
      connectors: [
        {
          connectorId: "comm-header",
          label: "UART Comm Header",
          connectorType: "pin-header",
          pitchMm: 2.54,
          pinCount: 4,
        },
      ],
      mountingHoles: [],
      pins: [
        {
          ...makePowerPin("vcc", "3V3", 1, 3.3),
          connectorId: "comm-header",
        },
        makeGroundPin(2, "comm-header"),
        {
          pinId: "uart-rx",
          pinName: "RX",
          pinNumber: 3,
          pinType: "signal",
          role: "signal-input",
          direction: "input",
          supportedVoltage: { nominalV: 3.3, logicLevelV: 3.3 },
          signalTypes: ["uart"],
          connectorId: "comm-header",
        },
        {
          pinId: "uart-tx",
          pinName: "TX",
          pinNumber: 4,
          pinType: "signal",
          role: "signal-output",
          direction: "output",
          supportedVoltage: { nominalV: 3.3, logicLevelV: 3.3 },
          signalTypes: ["uart"],
          connectorId: "comm-header",
        },
      ],
      communicationProfile: {
        protocol: "UART",
        dataRateKbps: 115.2,
        frequencyBand: "2.4 GHz",
        logicVoltageV: 3.3,
        workshopElectrical: {
          nominalVoltageV: 3.3,
          minVoltageV: 3.0,
          maxVoltageV: 3.6,
          continuousCurrentA: 0.12,
        },
      },
    },
    model: {
      modelKind: "procedural",
      primaryColor: "#7c3aed",
      primitives: [
        makeStarterPrimitive(
          "RF PCB Module",
          "box",
          COMM_DIMS,
          "#7c3aed",
          0.25,
          0.5
        ),
      ],
      meshUnit: "mm",
      meshTransform: DEFAULT_MESH_TRANSFORM,
      assets: [],
    },
    logic: {
      config: { kind: "electrical-module" },
      simulationSupported: false,
      electricalSupported: true,
      notes: "Mapped to electrical communication port module.",
    },
  },

  "structural-components": {
    category: "structural-components",
    templateLabel: "Structural Plate / Beam",
    identity: {
      id: "custom-structural-template",
      version: "1.0.0",
      legacyIds: [],
      name: "Custom Aluminum Beam",
      category: "structural-components",
      subcategory: "beams",
      description: "Starter mechanical structural element template.",
      datasheetUrl: "",
      tags: ["structural", "frame"],
      provenance: { method: "user-authored", verified: false },
      assumptions: [],
    },
    specifications: {
      dimensions: STRUCTURAL_DIMS,
      massKg: 0.085,
      geometry: buildBoxGeometry(STRUCTURAL_DIMS),
      connectors: [],
      mountingHoles: [
        {
          holeId: "end-a",
          label: "End Mount A",
          diameterM: 0.0042,
          positionM: [-0.07, 0],
        },
        {
          holeId: "end-b",
          label: "End Mount B",
          diameterM: 0.0042,
          positionM: [0.07, 0],
        },
      ],
      pins: [],
      structuralProfile: {
        structuralCategory: "beams",
        material: "6061 Aluminum",
        visualShape: "beam",
        minDimensions: { length: 0.04, width: 0.02, height: 0.003 },
        maxDimensions: { length: 0.6, width: 0.25, height: 0.08 },
      },
    },
    model: {
      modelKind: "procedural",
      primaryColor: "#64748b",
      primitives: [
        makeStarterPrimitive(
          "Extruded Beam",
          "box",
          STRUCTURAL_DIMS,
          "#64748b",
          0.8,
          0.35
        ),
      ],
      meshUnit: "mm",
      meshTransform: DEFAULT_MESH_TRANSFORM,
      assets: [],
    },
    logic: {
      config: { kind: "structural" },
      simulationSupported: true,
      electricalSupported: false,
      notes: "Mapped to passive structural collision & mass contract.",
    },
  },
};

export function createComponentProjectFromCategory(
  category: HardwareCategory,
  options?: { readonly projectId?: string; readonly nowIso?: string }
): ComponentProjectDocument {
  const starter = CATEGORY_TEMPLATE_REGISTRY[category];
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const projectId =
    options?.projectId ??
    (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `proj-${category}-${Date.now()}`);

  return structuredClone({
    schemaVersion: PROJECT_DOCUMENT_VERSION,
    projectId,
    createdAt: nowIso,
    updatedAt: nowIso,
    templateCategory: category,
    identity: starter.identity,
    specifications: starter.specifications,
    model: starter.model,
    logic: starter.logic,
    validation: {
      lastValidatedAt: null,
      errorCount: 0,
      warningCount: 0,
    },
  });
}

export function listCategoryTemplates(): readonly CategoryStarterTemplate[] {
  return HARDWARE_CATEGORIES.map((category) => CATEGORY_TEMPLATE_REGISTRY[category]);
}
