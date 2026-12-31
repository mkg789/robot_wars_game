/**
 * Starter Multirotor (Quad-X) Presets for Phase 6.
 *
 * Strictly separate from legacy rover presets so rover templates and tests remain
 * untouched. Each builder produces a deterministic, fully grounded assembly using
 * real catalogue hardware IDs, pilot-perspective Quad-X motor layout
 * (M1 RR CCW, M2 FR CW, M3 RL CW, M4 FL CCW), and valid electrical wiring.
 */

import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import { buildAutoWireQuadXPlan } from "../../electrical/logic/droneWiringBench";
import { getPropellerHubHeight } from "../../../hardware/shared/dronePrimitives";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotArchetype,
  RobotConnection,
  RobotPart,
} from "../types/robot.types";
import {
  computeQuadXMotorLayout,
  resolveMultirotorFrameConfig,
} from "./multirotorFrame";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "./proceduralFoundation";

export type StarterDronePresetId =
  | "f450-3s-trainer"
  | "250mm-5in-agile"
  | "diy-esp32-mpu6050";

export interface StarterDronePresetDescriptor {
  readonly id: StarterDronePresetId;
  readonly name: string;
  readonly archetype: RobotArchetype;
  readonly badge: "Multirotor";
  readonly wheelbaseM: number;
  readonly propSummary: string;
  readonly batterySummary: string;
  readonly specLine: string;
  readonly description: string;
  readonly note?: string;
}

export interface StarterDronePresetAssembly {
  readonly preset: StarterDronePresetDescriptor;
  readonly projectName: string;
  readonly foundation: FoundationConfig;
  readonly parts: RobotPart[];
  readonly connections: RobotConnection[];
  readonly electricalConnections: ElectricalConnection[];
  readonly drivetrain: DrivetrainConfiguration;
}

export const EMPTY_MULTIROTOR_DRIVETRAIN: DrivetrainConfiguration = {
  type: "differential-4",
  left: [null, null],
  right: [null, null],
  mappingCustomized: false,
};

export const STARTER_DRONE_PRESETS: readonly StarterDronePresetDescriptor[] = [
  {
    id: "f450-3s-trainer",
    name: "F450 3S Trainer Quad",
    archetype: "multirotor",
    badge: "Multirotor",
    wheelbaseM: 0.45,
    propSummary: "10×4.5\" (2 CW / 2 CCW)",
    batterySummary: "3S 2200mAh 70C",
    specLine: "450 mm · 10×4.5\" · 3S 2200mAh",
    description:
      "Balanced beginner/camera trainer quad with 4-in-1 35A ESC, soft-mounted F405 FC, ELRS RX, and high-mounted GPS/compass mast.",
  },
  {
    id: "250mm-5in-agile",
    name: "250 mm 5-Inch Agile Quad",
    archetype: "multirotor",
    badge: "Multirotor",
    wheelbaseM: 0.25,
    propSummary: "5×4.5\" tri-blade (2 CW / 2 CCW)",
    batterySummary: "3S 2200mAh 70C",
    specLine: "250 mm · 5×4.5\" · 3S 2200mAh",
    description:
      "Compact freestyle/sport Quad-X with 5045 tri-blade clearances, 4-in-1 35A ESC, soft-mounted F405 FC, and ELRS RX.",
    note:
      "Uses brushless-2212-outrunner as the physical mounting shell with an explicitly labeled estimated ~2300 KV / 32 g placeholder spec until a dedicated 2205/2306 high-KV motor is added to the catalogue.",
  },
  {
    id: "diy-esp32-mpu6050",
    name: "DIY ESP32 + MPU6050 Learning Quad",
    archetype: "multirotor",
    badge: "Multirotor",
    wheelbaseM: 0.45,
    propSummary: "10×4.5\" (2 CW / 2 CCW)",
    batterySummary: "3S 2200mAh 70C",
    specLine: "450 mm · 10×4.5\" · 3S · 4× ESC",
    description:
      "Educational DIY stack with 4 individual 30A arm ESCs (single-BEC isolated), ESP32 DevKit, MPU-6050 IMU, BMP280 barometer, and HC-SR04 sonar.",
    note:
      "Demonstrates single-BEC isolation (only M1's 5 V BEC feeds the ESP32) and the Guide's soft-mount vibration tip for non-grommet dev boards.",
  },
];

function makeQuadFoundation(overrides?: {
  wheelbaseM?: number;
  propClearanceRadiusM?: number;
  armWidthM?: number;
  armThicknessM?: number;
  landingSkidHeightM?: number;
}): {
  foundation: FoundationConfig;
  assembly: ReturnType<typeof generateProceduralFoundationAssembly>;
  slots: ReturnType<typeof computeQuadXMotorLayout>;
  topPlateTopY: number;
  armTopY: number;
  motorCenterY: number;
  propCenterY: number;
} {
  const wb = overrides?.wheelbaseM ?? 0.45;
  const multirotorCfg = {
    wheelbaseM: wb,
    armWidthM: overrides?.armWidthM ?? (wb < 0.32 ? 0.016 : 0.022),
    armThicknessM: overrides?.armThicknessM ?? (wb < 0.32 ? 0.005 : 0.008),
    includeLandingSkids: true,
    landingSkidHeightM: overrides?.landingSkidHeightM ?? (wb < 0.32 ? 0.025 : 0.045),
    propClearanceRadiusM: overrides?.propClearanceRadiusM ?? (wb < 0.32 ? 0.0635 : 0.127),
    stackPatternMm: 30.5 as const,
  };
  const baseProc = createDefaultProceduralFoundationConfig("quad-x", {
    length: wb,
    width: wb,
    height: wb < 0.32 ? 0.052 : 0.055,
  });
  const proc = {
    ...baseProc,
    multirotor: multirotorCfg,
  };
  const foundation: FoundationConfig = {
    modelId: "standard-rectangular",
    archetype: "multirotor",
    length: proc.length,
    width: proc.width,
    height: proc.height,
    includeTopPlate: false,
    includeFrontCover: false,
    confirmed: true,
    mode: "procedural",
    procedural: proc,
    multirotor: multirotorCfg,
  };
  const assembly = generateProceduralFoundationAssembly(foundation);
  const cfg = resolveMultirotorFrameConfig(foundation);
  const slots = computeQuadXMotorLayout(cfg);

  const motorPad = assembly.memberParts.find((p) => p.id === "foundation-member-motor-pad-m1")!;
  const armPart = assembly.memberParts.find((p) => p.id === "foundation-member-arm-m1")!;
  const topPlate = assembly.memberParts.find((p) => p.id === "foundation-member-quad-top-plate")!;

  const armTopY = armPart.position[1] + armPart.size[1] * 0.5;
  const topPlateTopY = topPlate.position[1] + topPlate.size[1] * 0.5;
  const motorPadTopY = motorPad.position[1] + motorPad.size[1] * 0.5;
  // 2212 body length is 0.030 m (half = 0.015 m); prop-shaft sits at +0.015 + 0.0024 m (bearing boss top).
  const motorCenterY = motorPadTopY + 0.015;
  const propCenterY = motorCenterY + 0.015 + 0.0024 + getPropellerHubHeight(0.015) * 0.5;

  return { foundation, assembly, slots, topPlateTopY, armTopY, motorCenterY, propCenterY };
}

function buildMatchedRotors(params: {
  slots: ReturnType<typeof computeQuadXMotorLayout>;
  motorCenterY: number;
  propCenterY: number;
  propVariant: "1045" | "5045";
  agilePlaceholder?: boolean;
}): { parts: RobotPart[]; connections: RobotConnection[] } {
  const { slots, motorCenterY, propCenterY, propVariant, agilePlaceholder } = params;
  const parts: RobotPart[] = [];
  const connections: RobotConnection[] = [];
  const propDiamM = propVariant === "1045" ? 0.254 : 0.127;
  const propH = propVariant === "1045" ? 0.015 : 0.012;
  const propMass = propVariant === "1045" ? 0.0115 : 0.0045;
  const restYawAngles = [0.28, -0.45, 0.52, -0.22] as const;
  const adjustedPropCenterY =
    propCenterY - getPropellerHubHeight(0.015) * 0.5 + getPropellerHubHeight(propH) * 0.5;

  for (const slot of slots) {
    const motorId = `motor-${slot.id}`;
    const propId = `prop-${slot.id}`;
    const propCat =
      propVariant === "1045"
        ? slot.spinDirection === "cw"
          ? "prop-1045-cw"
          : "prop-1045-ccw"
        : slot.spinDirection === "cw"
          ? "prop-5045-cw"
          : "prop-5045-ccw";

    const motorPart: RobotPart = {
      id: motorId,
      name: agilePlaceholder
        ? `2212 Shell / ~2300KV Placeholder (${slot.id.toUpperCase()})`
        : `2212 Outrunner (${slot.id.toUpperCase()})`,
      type: "Motor",
      motorCatalogueId: "brushless-2212-outrunner",
      position: [slot.tipX, motorCenterY, slot.tipZ],
      // Local +X points up (+Y world); local +Y points straight inward along the diagonal arm toward the ESC.
      rotation: [0, slot.armRotationY, Math.PI / 2],
      size: [0.03, 0.028, 0.028],
      color: agilePlaceholder ? "#ea580c" : "#d97706",
      mass: agilePlaceholder ? 0.032 : 0.055,
      massKg: agilePlaceholder ? 0.032 : 0.055,
      parentAttachmentId: "foundation-chassis",
      ...(agilePlaceholder
        ? {
            engineeringSpec: {
              category: "motor" as const,
              technology: "brushless-dc-sensorless" as const,
              isDrivetrainMotor: false,
              electrical: {
                nominalVoltageV: 11.1,
                minVoltageV: 7.4,
                maxVoltageV: 16.8,
                noLoadCurrentA: 1.0,
                ratedCurrentA: 14,
                stallCurrentA: 22,
                provenance: {
                  method: "estimated" as const,
                  basis:
                    "Approximate 2300 KV / 2205–2306 FPV placeholder on brushless-2212-outrunner shell until a dedicated high-KV motor is added.",
                },
              },
              mechanical: {
                // 11.1 V * 2300 KV = 25,530 RPM estimated no-load
                noLoadSpeedRpm: 25530,
                provenance: {
                  method: "estimated" as const,
                  basis: "Estimated ~2300 KV placeholder at 3S (11.1 V) nominal.",
                },
              },
              generalProvenance: {
                method: "estimated" as const,
                basis:
                  "Approximate 2300 KV FPV placeholder on brushless-2212-outrunner shell (unverified until dedicated 2205/2306 catalogue entry exists).",
              },
            },
          }
        : {}),
    };

    parts.push(motorPart);
    parts.push({
      id: propId,
      name: `${propVariant === "1045" ? "10×4.5\"" : "5×4.5\""} Prop (${slot.spinDirection.toUpperCase()})`,
      type: "Wheel",
      wheelCatalogueId: propCat,
      position: [slot.tipX, adjustedPropCenterY, slot.tipZ],
      rotation: [0, restYawAngles[slot.index - 1], 0],
      size: [propDiamM, propH, propDiamM],
      color: "#1e293b",
      mass: propMass,
      massKg: propMass,
      parentAttachmentId: motorId,
    });
    connections.push({
      id: `conn-${propId}`,
      sourceId: motorId,
      targetId: propId,
      parentId: motorId,
      childId: propId,
      type: "Mechanical",
      parentMountPointId: "prop-shaft",
      childMountPointId: "prop-hub",
      relativePosition: [0, adjustedPropCenterY - motorCenterY, 0],
      relativeRotation: [0, restYawAngles[slot.index - 1], 0],
    });
  }

  return { parts, connections };
}

function materializePresetWires(
  prefix: string,
  planned: Array<Omit<ElectricalConnection, "id">>
): ElectricalConnection[] {
  return planned.map((conn, idx) => ({
    ...conn,
    id: `${prefix}-${idx + 1}`,
  }));
}

/** Preset 1: F450 3S Trainer Quad */
export function buildF450TrainerQuadPreset(): StarterDronePresetAssembly {
  const { foundation, assembly, slots, motorCenterY, propCenterY, topPlateTopY } =
    makeQuadFoundation({ wheelbaseM: 0.45, propClearanceRadiusM: 0.127 });
  const rotors = buildMatchedRotors({
    slots,
    motorCenterY,
    propCenterY,
    propVariant: "1045",
  });

  const extraParts: RobotPart[] = [
    ...rotors.parts,
    {
      id: "bat-main",
      name: "3S 2200mAh LiPo",
      type: "Battery",
      batteryCatalogueId: "standard-lipo",
      position: [0, 0.061, 0],
      rotation: [0, 0, 0],
      size: [0.105, 0.024, 0.034],
      color: "#b45309",
      mass: 0.175,
      massKg: 0.175,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "esc-4in1",
      name: "35A 4-in-1 Brushless ESC",
      type: "Motor Driver",
      motorDriverCatalogueId: "esc-4in1-35a",
      position: [0, 0.079, 0],
      rotation: [0, 0, 0],
      size: [0.044, 0.008, 0.042],
      color: "#1f2937",
      mass: 0.015,
      massKg: 0.015,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "fc-main",
      name: "F405 Flight Controller",
      type: "Controller",
      controllerCatalogueId: "fc-f405-stack",
      position: [0, 0.09, 0],
      rotation: [0, 0, 0],
      size: [0.036, 0.008, 0.036],
      color: "#111827",
      mass: 0.009,
      massKg: 0.009,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "rx-elrs",
      name: "2.4 GHz ELRS / SBUS Receiver",
      type: "Communication Module",
      communicationCatalogueId: "rc-rx-elrs-24g",
      // Placed rear-center on top plate clear of the centered GPS mast base ([-0.025..+0.025]).
      position: [-0.04, topPlateTopY + 0.003, 0],
      rotation: [0, 0, 0],
      size: [0.022, 0.006, 0.015],
      color: "#111827",
      mass: 0.002,
      massKg: 0.002,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "gps-mast",
      name: "M8N GPS + Compass Mast",
      type: "Sensor",
      sensorCatalogueId: "gps-m8n-mast",
      // Mast height 0.11 m -> puck top sits at y = 0.215 m (> 120 mm above ESC/battery EMI zone)
      position: [0, topPlateTopY + 0.055, 0],
      rotation: [0, 0, 0],
      size: [0.05, 0.11, 0.05],
      color: "#111827",
      mass: 0.032,
      massKg: 0.032,
      parentAttachmentId: "foundation-chassis",
    },
  ];

  const allParts = [assembly.rootPart, ...assembly.memberParts, ...extraParts];
  const coreWires = buildAutoWireQuadXPlan({
    foundation,
    parts: allParts,
    existingConnections: [],
    phaseTermination: "solder",
  });
  const peripheralWires: Array<Omit<ElectricalConnection, "id">> = [
    {
      sourcePartId: "rx-elrs",
      sourceInterfaceId: "rx-uart-out",
      targetPartId: "fc-main",
      targetInterfaceId: "fc-uart-rx",
      connectionType: "bus",
      signalProtocol: "uart",
      terminationType: "dupont",
      wireMetadata: { wireGaugeAwg: 28, color: "#38bdf8" },
      provenance: { method: "user-supplied" },
    },
    {
      sourcePartId: "fc-main",
      sourceInterfaceId: "fc-bec-5v",
      targetPartId: "rx-elrs",
      targetInterfaceId: "rx-pwr-in",
      connectionType: "power",
      terminationType: "dupont",
      wireMetadata: { wireGaugeAwg: 26, color: "#dc2626" },
      provenance: { method: "user-supplied" },
    },
    {
      sourcePartId: "gps-mast",
      sourceInterfaceId: "gps-uart-i2c",
      targetPartId: "fc-main",
      targetInterfaceId: "fc-gps-i2c",
      connectionType: "bus",
      signalProtocol: "i2c",
      terminationType: "jst-sh",
      wireMetadata: { wireGaugeAwg: 28, color: "#22c55e" },
      provenance: { method: "user-supplied" },
    },
    {
      sourcePartId: "fc-main",
      sourceInterfaceId: "fc-bec-5v",
      targetPartId: "gps-mast",
      targetInterfaceId: "gps-pwr-in",
      connectionType: "power",
      terminationType: "jst-sh",
      wireMetadata: { wireGaugeAwg: 26, color: "#dc2626" },
      provenance: { method: "user-supplied" },
    },
  ];
  const electricalConnections = materializePresetWires("wire-f450", [
    ...coreWires,
    ...peripheralWires,
  ]);

  return {
    preset: STARTER_DRONE_PRESETS[0],
    projectName: STARTER_DRONE_PRESETS[0].name,
    foundation,
    parts: allParts,
    connections: [...assembly.memberConnections, ...rotors.connections],
    electricalConnections,
    drivetrain: EMPTY_MULTIROTOR_DRIVETRAIN,
  };
}

/** Preset 2: 250 mm 5-Inch Agile Quad */
export function build250mmAgileQuadPreset(): StarterDronePresetAssembly {
  const { foundation, assembly, slots, motorCenterY, propCenterY, topPlateTopY } =
    makeQuadFoundation({
      wheelbaseM: 0.25,
      propClearanceRadiusM: 0.0635,
      armWidthM: 0.016,
      armThicknessM: 0.005,
      landingSkidHeightM: 0.025,
    });

  // Scale procedural frame member masses to realistic lightweight 250 mm carbon-fiber frame (~160 g)
  const scaledMembers = assembly.memberParts.map((m) => {
    let mass = m.mass;
    if (m.foundationMemberRole === "arm") mass = 0.018;
    else if (m.id === "foundation-member-quad-bottom-plate") mass = 0.026;
    else if (m.id === "foundation-member-quad-top-plate") mass = 0.018;
    else if (m.foundationMemberRole === "motor-pad") mass = 0.005;
    else if (m.foundationMemberRole === "skid") mass = 0.004;
    return { ...m, mass, massKg: mass };
  });

  const rotors = buildMatchedRotors({
    slots,
    motorCenterY,
    propCenterY,
    propVariant: "5045",
    agilePlaceholder: true,
  });

  const extraParts: RobotPart[] = [
    ...rotors.parts,
    {
      id: "bat-main",
      name: "3S 2200mAh LiPo",
      type: "Battery",
      batteryCatalogueId: "standard-lipo",
      position: [0, 0.041, 0],
      rotation: [0, 0, 0],
      size: [0.105, 0.024, 0.034],
      color: "#b45309",
      mass: 0.175,
      massKg: 0.175,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "esc-4in1",
      name: "35A 4-in-1 Brushless ESC",
      type: "Motor Driver",
      motorDriverCatalogueId: "esc-4in1-35a",
      position: [0, 0.0585, 0],
      rotation: [0, 0, 0],
      size: [0.044, 0.008, 0.042],
      color: "#1f2937",
      mass: 0.015,
      massKg: 0.015,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "fc-main",
      name: "F405 Flight Controller",
      type: "Controller",
      controllerCatalogueId: "fc-f405-stack",
      position: [0, 0.0685, 0],
      rotation: [0, 0, 0],
      size: [0.036, 0.008, 0.036],
      color: "#111827",
      mass: 0.009,
      massKg: 0.009,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "rx-elrs",
      name: "2.4 GHz ELRS / SBUS Receiver",
      type: "Communication Module",
      communicationCatalogueId: "rc-rx-elrs-24g",
      position: [-0.018, topPlateTopY + 0.003, 0],
      rotation: [0, 0, 0],
      size: [0.022, 0.006, 0.015],
      color: "#111827",
      mass: 0.002,
      massKg: 0.002,
      parentAttachmentId: "foundation-chassis",
    },
  ];

  const allParts = [assembly.rootPart, ...scaledMembers, ...extraParts];
  const coreWires = buildAutoWireQuadXPlan({
    foundation,
    parts: allParts,
    existingConnections: [],
    phaseTermination: "solder",
  });
  const peripheralWires: Array<Omit<ElectricalConnection, "id">> = [
    {
      sourcePartId: "rx-elrs",
      sourceInterfaceId: "rx-uart-out",
      targetPartId: "fc-main",
      targetInterfaceId: "fc-uart-rx",
      connectionType: "bus",
      signalProtocol: "uart",
      terminationType: "dupont",
      wireMetadata: { wireGaugeAwg: 28, color: "#38bdf8" },
      provenance: { method: "user-supplied" },
    },
    {
      sourcePartId: "fc-main",
      sourceInterfaceId: "fc-bec-5v",
      targetPartId: "rx-elrs",
      targetInterfaceId: "rx-pwr-in",
      connectionType: "power",
      terminationType: "dupont",
      wireMetadata: { wireGaugeAwg: 26, color: "#dc2626" },
      provenance: { method: "user-supplied" },
    },
  ];
  const electricalConnections = materializePresetWires("wire-250", [
    ...coreWires,
    ...peripheralWires,
  ]);

  return {
    preset: STARTER_DRONE_PRESETS[1],
    projectName: STARTER_DRONE_PRESETS[1].name,
    foundation,
    parts: allParts,
    connections: [...assembly.memberConnections, ...rotors.connections],
    electricalConnections,
    drivetrain: EMPTY_MULTIROTOR_DRIVETRAIN,
  };
}

/** Preset 3: DIY ESP32 + MPU6050 Learning Quad */
export function buildDiyEsp32LearningQuadPreset(): StarterDronePresetAssembly {
  const { foundation, assembly, slots, armTopY, motorCenterY, propCenterY, topPlateTopY } =
    makeQuadFoundation({ wheelbaseM: 0.45, propClearanceRadiusM: 0.127 });
  const rotors = buildMatchedRotors({
    slots,
    motorCenterY,
    propCenterY,
    propVariant: "1045",
  });

  const escParts: RobotPart[] = slots.map((slot) => ({
    id: `esc-${slot.id}`,
    name: `30A ESC (${slot.id.toUpperCase()})`,
    type: "Motor Driver",
    motorDriverCatalogueId: "elec-esc-brushless-30a",
    electricalCatalogueId: "elec-esc-brushless-30a",
    position: [slot.zipX, armTopY + 0.005, slot.zipZ],
    rotation: [0, slot.armRotationY, 0],
    size: [0.045, 0.01, 0.024],
    color: "#0284c7",
    mass: 0.028,
    massKg: 0.028,
    parentAttachmentId: "foundation-chassis",
  }));

  const extraParts: RobotPart[] = [
    ...rotors.parts,
    ...escParts,
    {
      id: "bat-main",
      name: "3S 2200mAh LiPo",
      type: "Battery",
      batteryCatalogueId: "standard-lipo",
      position: [0, 0.064, 0],
      rotation: [0, 0, 0],
      size: [0.105, 0.024, 0.034],
      color: "#b45309",
      mass: 0.175,
      massKg: 0.175,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "ctrl-esp32",
      name: "ESP32 DevKit",
      type: "Controller",
      controllerCatalogueId: "esp32-devkit",
      position: [0, topPlateTopY + 0.006, 0],
      rotation: [0, 0, 0],
      size: [0.055, 0.012, 0.028],
      color: "#263746",
      mass: 0.01,
      massKg: 0.01,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "sensor-imu",
      name: "MPU-6050 6-Axis IMU",
      type: "Sensor",
      sensorCatalogueId: "imu-mpu6050",
      electricalCatalogueId: "elec-mpu6050-imu",
      position: [0.015, topPlateTopY + 0.014, 0],
      rotation: [0, 0, 0],
      size: [0.021, 0.003, 0.016],
      color: "#7c3aed",
      mass: 0.002,
      massKg: 0.002,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "sensor-baro",
      name: "BMP280 Barometer",
      type: "Sensor",
      sensorCatalogueId: "baro-bmp280",
      electricalCatalogueId: "baro-bmp280",
      position: [-0.018, topPlateTopY + 0.0145, 0.012],
      rotation: [0, 0, 0],
      size: [0.015, 0.004, 0.012],
      color: "#6366f1",
      mass: 0.0015,
      massKg: 0.0015,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "sensor-sonar",
      name: "Ultrasonic HC-SR04",
      type: "Sensor",
      sensorCatalogueId: "ultrasonic-hc-sr04",
      electricalCatalogueId: "elec-hcsr04-ultrasonic",
      position: [0.052, topPlateTopY + 0.01, 0],
      rotation: [0, 0, 0],
      size: [0.045, 0.02, 0.015],
      color: "#0284c7",
      mass: 0.009,
      massKg: 0.009,
      parentAttachmentId: "foundation-chassis",
    },
  ];

  // Clean single-BEC pre-wired quad: ONLY M1's 5V BEC powers the ESP32 5V rail (M2–M4 becCut: true)
  const allParts = [assembly.rootPart, ...assembly.memberParts, ...extraParts];
  const coreWires = buildAutoWireQuadXPlan({
    foundation,
    parts: allParts,
    existingConnections: [],
    phaseTermination: "solder",
  });
  const sensorWires: Array<Omit<ElectricalConnection, "id">> = [
    {
      sourcePartId: "sensor-imu",
      sourceInterfaceId: "elec-mpu6050-imu-sig-out",
      targetPartId: "ctrl-esp32",
      targetInterfaceId: "ctrl-gpio-signals",
      connectionType: "bus",
      signalProtocol: "i2c",
      terminationType: "dupont",
      wireMetadata: { wireGaugeAwg: 28, color: "#22c55e" },
      provenance: { method: "user-supplied" },
    },
    {
      sourcePartId: "sensor-baro",
      sourceInterfaceId: "baro-bmp280-sig-out",
      targetPartId: "ctrl-esp32",
      targetInterfaceId: "ctrl-gpio-signals",
      connectionType: "bus",
      signalProtocol: "i2c",
      terminationType: "dupont",
      wireMetadata: { wireGaugeAwg: 28, color: "#a855f7" },
      provenance: { method: "user-supplied" },
    },
    {
      sourcePartId: "sensor-sonar",
      sourceInterfaceId: "elec-hcsr04-ultrasonic-sig-out",
      targetPartId: "ctrl-esp32",
      targetInterfaceId: "ctrl-gpio-signals",
      connectionType: "signal",
      terminationType: "dupont",
      wireMetadata: { wireGaugeAwg: 28, color: "#f59e0b" },
      provenance: { method: "user-supplied" },
    },
  ];
  // Use ctrl-pin targetPinId="ctrl-vin" on M1 BEC wire so it preserves the Batch 1 interface contract
  const normalizedCoreWires = coreWires.map((w) =>
    w.sourcePartId === "esc-m1" &&
    w.sourceInterfaceId === "bl-esc-bec-out" &&
    w.targetPartId === "ctrl-esp32" &&
    w.targetInterfaceId === "ctrl-power-in"
      ? { ...w, targetPinId: "ctrl-vin" }
      : w
  );
  const electricalConnections = materializePresetWires("wire-diy", [
    ...normalizedCoreWires,
    ...sensorWires,
  ]);
  // Give the primary M1 BEC feed a stable ID expected by Batch 1 & matrix tests
  const m1BecWire = electricalConnections.find(
    (w) =>
      w.sourcePartId === "esc-m1" &&
      w.sourceInterfaceId === "bl-esc-bec-out" &&
      w.targetPartId === "ctrl-esp32"
  );
  if (m1BecWire) {
    (m1BecWire as { id: string }).id = "wire-m1-bec-esp32";
  }

  return {
    preset: STARTER_DRONE_PRESETS[2],
    projectName: STARTER_DRONE_PRESETS[2].name,
    foundation,
    parts: allParts,
    connections: [...assembly.memberConnections, ...rotors.connections],
    electricalConnections,
    drivetrain: EMPTY_MULTIROTOR_DRIVETRAIN,
  };
}

export function buildStarterDronePreset(
  presetId: StarterDronePresetId
): StarterDronePresetAssembly {
  switch (presetId) {
    case "f450-3s-trainer":
      return buildF450TrainerQuadPreset();
    case "250mm-5in-agile":
      return build250mmAgileQuadPreset();
    case "diy-esp32-mpu6050":
      return buildDiyEsp32LearningQuadPreset();
  }
}
