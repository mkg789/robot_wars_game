import { createDefaultMountingPattern } from "../../../../../features/robot-builder/logic/mountingPatterns";
import { resolveFoundationRideHeightM } from "../../../../../features/robot-builder/logic/geometryAdapters";
import {
  DEFAULT_STRUCTURAL_MATERIAL_ID,
  DEFAULT_WALL_THICKNESS_M,
} from "../../../../../features/robot-builder/logic/structuralMaterialsProfiles";
import type {
  AttachmentInterface,
  FoundationConfig,
  MultirotorFrameConfig,
  ProceduralFoundationConfig,
  RobotArchetype,
  RobotConnection,
  RobotPart,
} from "../../../../../features/robot-builder/types/robot.types";
import type { ProceduralFoundationAssemblyResult } from "../../../../contracts/foundation.contracts";
import { quadXFoundationSpecs } from "./Component.specs";

/**
 * Right-handed Three.js Y-up pilot perspective coordinate frame (looking forward along +X):
 *   +X = Forward (nose / direction of travel)
 *   +Y = Up (rotor thrust axis)
 *   +Z = Right  (Forward[+X] x Up[+Y] = Right[+Z])
 *   -Z = Left
 *
 * NOTE: Legacy rover `mountingZones.ts` and `proceduralFoundation.ts` historically labeled
 * +Z as "left" (viewer perspective). Multirotor M1-M4 intentionally follow true right-handed
 * pilot perspective so a pilot behind the tail looking forward along +X sees M1/M2 on the right
 * (+Z) and M3/M4 on the left (-Z).
 *
 * Betaflight Quad-X (Props-In) motor layout in this frame:
 *   M1 — Rear-Right  (-X, +Z)  CCW
 *   M2 — Front-Right (+X, +Z)  CW
 *   M3 — Rear-Left   (-X, -Z)  CW
 *   M4 — Front-Left  (+X, -Z)  CCW
 *
 * Diagonal pairs share spin parity (M1+M4 = CCW, M2+M3 = CW) for zero net hover yaw torque.
 */
export const DEFAULT_MULTIROTOR_FRAME_CONFIG: Required<MultirotorFrameConfig> = {
  wheelbaseM: 0.45,
  armWidthM: 0.022,
  armThicknessM: 0.008,
  includeLandingSkids: true,
  landingSkidHeightM: 0.045,
  propClearanceRadiusM: 0.127, // 10-inch prop radius (~5 in)
  stackPatternMm: 30.5,
};

export interface QuadXMotorSlot {
  readonly id: "m1" | "m2" | "m3" | "m4";
  readonly index: 1 | 2 | 3 | 4;
  readonly label: string;
  readonly corner: "rear-right" | "front-right" | "rear-left" | "front-left";
  readonly spinDirection: "cw" | "ccw";
  readonly tipX: number;
  readonly tipZ: number;
  /** Direction angle around +Y (atan2(-z, x) for Three.js Y-rotation aligning local +X outward). */
  readonly armRotationY: number;
  readonly armMidX: number;
  readonly armMidZ: number;
  readonly armLengthM: number;
  readonly zipX: number;
  readonly zipZ: number;
}

export function resolveRobotArchetype(
  foundation: Pick<FoundationConfig, "archetype" | "procedural"> | null | undefined
): RobotArchetype {
  if (foundation?.archetype) return foundation.archetype;
  if (foundation?.procedural?.architecture === "quad-x") return "multirotor";
  return "rover";
}

export function isMultirotorFoundation(
  foundation: Pick<FoundationConfig, "archetype" | "procedural"> | null | undefined
): boolean {
  return resolveRobotArchetype(foundation) === "multirotor";
}

export function resolveMultirotorFrameConfig(
  foundation?: Pick<FoundationConfig, "multirotor" | "procedural"> | null
): Required<MultirotorFrameConfig> {
  const src = foundation?.multirotor ?? foundation?.procedural?.multirotor;
  const wheelbaseM = Math.max(
    0.12,
    Number.isFinite(src?.wheelbaseM) ? src!.wheelbaseM! : DEFAULT_MULTIROTOR_FRAME_CONFIG.wheelbaseM
  );
  const armWidthM = Math.max(
    0.008,
    Number.isFinite(src?.armWidthM) ? src!.armWidthM! : DEFAULT_MULTIROTOR_FRAME_CONFIG.armWidthM
  );
  const armThicknessM = Math.max(
    0.003,
    Number.isFinite(src?.armThicknessM)
      ? src!.armThicknessM!
      : DEFAULT_MULTIROTOR_FRAME_CONFIG.armThicknessM
  );
  const landingSkidHeightM = Math.max(
    0.015,
    Number.isFinite(src?.landingSkidHeightM)
      ? src!.landingSkidHeightM!
      : DEFAULT_MULTIROTOR_FRAME_CONFIG.landingSkidHeightM
  );
  const propClearanceRadiusM = Math.max(
    0.025,
    Number.isFinite(src?.propClearanceRadiusM)
      ? src!.propClearanceRadiusM!
      : Math.min(DEFAULT_MULTIROTOR_FRAME_CONFIG.propClearanceRadiusM, wheelbaseM * 0.34)
  );
  const stackPatternMm: 30.5 | 20 = src?.stackPatternMm === 20 ? 20 : 30.5;
  return {
    wheelbaseM,
    armWidthM,
    armThicknessM,
    includeLandingSkids:
      src?.includeLandingSkids ?? DEFAULT_MULTIROTOR_FRAME_CONFIG.includeLandingSkids,
    landingSkidHeightM,
    propClearanceRadiusM,
    stackPatternMm,
  };
}

export function computeQuadXMotorLayout(
  config: Required<MultirotorFrameConfig>
): readonly QuadXMotorSlot[] {
  const armRadius = config.wheelbaseM * 0.5;
  const armOff = armRadius / Math.SQRT2;
  const specs: ReadonlyArray<{
    readonly id: "m1" | "m2" | "m3" | "m4";
    readonly index: 1 | 2 | 3 | 4;
    readonly label: string;
    readonly corner: QuadXMotorSlot["corner"];
    readonly spinDirection: "cw" | "ccw";
    readonly sx: 1 | -1;
    readonly sz: 1 | -1;
  }> = [
    { id: "m1", index: 1, label: "M1 Rear-Right (CCW)", corner: "rear-right", spinDirection: "ccw", sx: -1, sz: 1 },
    { id: "m2", index: 2, label: "M2 Front-Right (CW)", corner: "front-right", spinDirection: "cw", sx: 1, sz: 1 },
    { id: "m3", index: 3, label: "M3 Rear-Left (CW)", corner: "rear-left", spinDirection: "cw", sx: -1, sz: -1 },
    { id: "m4", index: 4, label: "M4 Front-Left (CCW)", corner: "front-left", spinDirection: "ccw", sx: 1, sz: -1 },
  ];

  const innerStart = Math.min(0.03, armRadius * 0.16);
  const armLengthM = Math.max(0.03, armRadius - innerStart);
  const midR = innerStart + armLengthM * 0.5;
  const zipR = innerStart + armLengthM * 0.58;

  return specs.map((s) => {
    const tipX = s.sx * armOff;
    const tipZ = s.sz * armOff;
    // In Three.js right-handed Y-up, rotating (1,0,0) around +Y by θ yields (cos θ, 0, -sin θ)
    const armRotationY = Math.atan2(-tipZ, tipX);
    const ux = s.sx / Math.SQRT2;
    const uz = s.sz / Math.SQRT2;
    return {
      id: s.id,
      index: s.index,
      label: s.label,
      corner: s.corner,
      spinDirection: s.spinDirection,
      tipX,
      tipZ,
      armRotationY,
      armMidX: ux * midR,
      armMidZ: uz * midR,
      armLengthM,
      zipX: ux * zipR,
      zipZ: uz * zipR,
    };
  });
}

export interface QuadXFrameBuildResult {
  readonly centerPlateSizeM: number;
  readonly bottomPlateWorldY: number;
  readonly topPlateWorldY: number;
  readonly armTopWorldY: number;
  readonly motorPadRadiusM: number;
  readonly skidBottomWorldY: number;
  readonly memberParts: RobotPart[];
  readonly memberConnections: RobotConnection[];
  readonly slots: readonly QuadXMotorSlot[];
}

export function buildQuadXFrameParts(params: {
  readonly foundation: Pick<
    FoundationConfig,
    "length" | "width" | "height" | "rideHeightM" | "multirotor" | "procedural"
  >;
  readonly rootY: number;
}): QuadXFrameBuildResult {
  const { foundation, rootY } = params;
  const cfg = resolveMultirotorFrameConfig(foundation);
  const slots = computeQuadXMotorLayout(cfg);

  const centerPlateSizeM = Math.max(0.09, Math.min(0.16, cfg.wheelbaseM * 0.27));
  const plateThickM = 0.003;
  const standoffH = Math.max(0.025, Math.min(0.05, foundation.height - plateThickM * 2));
  const skidH = cfg.includeLandingSkids ? cfg.landingSkidHeightM : 0;

  // Ground contact sits cleanly at Y = 0 on the bottom of the landing skids
  const bottomPlateWorldY = skidH + plateThickM * 0.5;
  const armCenterY = bottomPlateWorldY + plateThickM * 0.5 + cfg.armThicknessM * 0.5;
  const armTopWorldY = armCenterY + cfg.armThicknessM * 0.5;
  const topPlateWorldY = bottomPlateWorldY + plateThickM + standoffH + plateThickM * 0.5;
  const motorPadRadiusM = Math.max(0.016, cfg.armWidthM * 0.85);
  const memberParts: RobotPart[] = [];
  const memberConnections: RobotConnection[] = [];

  const attach = (
    id: string,
    name: string,
    role: NonNullable<RobotPart["foundationMemberRole"]>,
    size: [number, number, number],
    worldPos: [number, number, number],
    rotation: [number, number, number],
    color: string,
    mass: number,
    mountPointId: string,
    geometry?: RobotPart["geometry"]
  ) => {
    memberParts.push({
      id,
      name,
      type: "Structural Block",
      position: worldPos,
      rotation,
      size,
      color,
      mass,
      massKg: mass,
      parentAttachmentId: "foundation-chassis",
      foundationMemberRole: role,
      geometry: geometry ?? {
        shape: "box",
        length: size[0],
        height: size[1],
        width: size[2],
      },
    });
    memberConnections.push({
      id: `conn-${id}`,
      sourceId: "foundation-chassis",
      targetId: id,
      parentId: "foundation-chassis",
      childId: id,
      type: "Mechanical",
      parentMountPointId: mountPointId,
      childMountPointId: "part-center",
      relativePosition: [worldPos[0], worldPos[1] - rootY, worldPos[2]],
      relativeRotation: rotation,
    });
  };

  // Central bottom PDB plate + top electronics plate
  attach(
    "foundation-member-quad-bottom-plate",
    "Quad-X Bottom PDB Plate",
    "plate",
    [centerPlateSizeM, plateThickM, centerPlateSizeM],
    [0, bottomPlateWorldY, 0],
    [0, 0, 0],
    "#1e293b",
    0.048,
    "fc-stack-center"
  );
  attach(
    "foundation-member-quad-top-plate",
    "Quad-X Top Stack Plate",
    "plate",
    [centerPlateSizeM * 0.92, plateThickM, centerPlateSizeM * 0.72],
    [0, topPlateWorldY, 0],
    [0, 0, 0],
    "#334155",
    0.032,
    "fc-stack-center"
  );

  // Visible nose / forward (+X) chevron marker on top plate
  attach(
    "foundation-member-quad-nose-arrow",
    "Forward Nose Marker (+X)",
    "rib",
    [0.02, 0.0018, 0.012],
    [centerPlateSizeM * 0.34, topPlateWorldY + plateThickM * 0.5 + 0.0009, 0],
    [0, 0, 0],
    "#f59e0b",
    0.001,
    "fc-stack-center"
  );

  // 4 corner standoffs tying bottom and top center plates (pilot perspective: +X front, +Z right, -Z left)
  const sOffX = centerPlateSizeM * 0.36;
  const sOffZ = centerPlateSizeM * 0.28;
  const standoffY = bottomPlateWorldY + plateThickM * 0.5 + standoffH * 0.5;
  for (const [key, sx, sz] of [
    ["fr", 1, 1],
    ["fl", 1, -1],
    ["rr", -1, 1],
    ["rl", -1, -1],
  ] as const) {
    attach(
      `foundation-member-quad-standoff-${key}`,
      `Quad-X Standoff (${key.toUpperCase()})`,
      "rib",
      [0.006, standoffH, 0.006],
      [sx * sOffX, standoffY, sz * sOffZ],
      [0, 0, 0],
      "#b91c1c",
      0.004,
      "fc-stack-center",
      { shape: "cylinder", diameter: 0.006, axialWidth: standoffH, axis: "y" }
    );
  }

  // 4 diagonal arms (±45°), motor-mount pads, and optional landing skids
  for (const slot of slots) {
    attach(
      `foundation-member-arm-${slot.id}`,
      `Quad-X Arm ${slot.id.toUpperCase()} (${slot.corner})`,
      "arm",
      [slot.armLengthM, cfg.armThicknessM, cfg.armWidthM],
      [slot.armMidX, armCenterY, slot.armMidZ],
      [0, slot.armRotationY, 0],
      slot.tipX > 0 ? "#dc2626" : "#f8fafc",
      0.055,
      `arm-zip-${slot.id}`
    );
    attach(
      `foundation-member-motor-pad-${slot.id}`,
      `Motor Mount Pad ${slot.id.toUpperCase()}`,
      "motor-pad",
      [motorPadRadiusM * 2, cfg.armThicknessM * 1.15, motorPadRadiusM * 2],
      [slot.tipX, armCenterY + cfg.armThicknessM * 0.075, slot.tipZ],
      [0, slot.armRotationY, 0],
      "#475569",
      0.012,
      `arm-tip-${slot.id}`,
      {
        shape: "cylinder",
        diameter: motorPadRadiusM * 2,
        axialWidth: cfg.armThicknessM * 1.15,
        axis: "y",
      }
    );
    if (cfg.includeLandingSkids) {
      const skidRadius = 0.006;
      const skidY = skidH * 0.5;
      attach(
        `foundation-member-skid-${slot.id}`,
        `Landing Skid ${slot.id.toUpperCase()}`,
        "skid",
        [skidRadius * 2, skidH, skidRadius * 2],
        [slot.tipX * 0.72, skidY, slot.tipZ * 0.72],
        [0, 0, 0],
        "#1f2937",
        0.009,
        `arm-zip-${slot.id}`,
        { shape: "cylinder", diameter: skidRadius * 2, axialWidth: skidH, axis: "y" }
      );
    }
  }

  return {
    centerPlateSizeM,
    bottomPlateWorldY,
    topPlateWorldY,
    armTopWorldY,
    motorPadRadiusM,
    skidBottomWorldY: 0,
    memberParts,
    memberConnections,
    slots,
  };
}

/**
 * Named mounting interfaces for a parametric Quad-X multirotor frame:
 * - `fc-stack-center` (30.5×30.5 / 20×20 mm stack bolt metadata)
 * - `arm-tip-m1`..`arm-tip-m4` (kind `arm-motor-pad`, 16×19 / 16×16 mm bolt pattern)
 * - `arm-zip-m1`..`arm-zip-m4` (kind `arm-zip-channel` for individual ESCs)
 */
export function getQuadXMountInterfaces(
  foundation: Pick<
    FoundationConfig,
    "height" | "rideHeightM" | "multirotor" | "procedural"
  >
): AttachmentInterface[] {
  const cfg = resolveMultirotorFrameConfig(foundation);
  const slots = computeQuadXMotorLayout(cfg);
  const rootY =
    resolveFoundationRideHeightM(foundation) + foundation.height * 0.5;
  const skidH = cfg.includeLandingSkids ? cfg.landingSkidHeightM : 0;
  const plateThickM = 0.003;
  const bottomPlateWorldY = skidH + plateThickM * 0.5;
  const armTopWorldY = bottomPlateWorldY + plateThickM * 0.5 + cfg.armThicknessM;
  // Motor-mount pad thickness is armThicknessM * 1.15 centered +0.075 * armThicknessM above armCenterY
  const motorPadTopWorldY = armTopWorldY + cfg.armThicknessM * 0.15;
  const standoffH = Math.max(0.025, Math.min(0.05, foundation.height - plateThickM * 2));
  const topPlateWorldY = bottomPlateWorldY + plateThickM + standoffH + plateThickM;
  const patternM = cfg.stackPatternMm / 1000;

  const interfaces: AttachmentInterface[] = [
    {
      id: "fc-stack-center",
      label: `FC Stack Center (${cfg.stackPatternMm}×${cfg.stackPatternMm} mm)`,
      kind: "fc-stack",
      position: [0, topPlateWorldY - rootY, 0],
      rotation: [0, 0, 0],
      compatibleWith: ["fc-stack", "plate-mount", "generic-structural"],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: Math.max(0.045, patternM * 1.6),
        maxWidthM: Math.max(0.045, patternM * 1.6),
        maxPayloadKg: 0.5,
      },
      provenance: {
        method: "estimated",
        basis: `Quad-X flight-controller stack mount (${cfg.stackPatternMm}×${cfg.stackPatternMm} mm / 20×20 mm compatible)`,
      },
    },
    {
      id: "foundation-top-center",
      label: "Quad-X Top Plate Center",
      kind: "foundation-deck",
      position: [0, topPlateWorldY - rootY, 0],
      rotation: [0, 0, 0],
      compatibleWith: [
        "plate-mount",
        "fc-stack",
        "bracket-face",
        "rail-slot",
        "generic-structural",
      ],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: 0.12,
        maxWidthM: 0.09,
        maxPayloadKg: 2.0,
      },
      provenance: {
        method: "estimated",
        basis: "Quad-X central electronics deck",
      },
    },
  ];

  for (const slot of slots) {
    interfaces.push({
      id: `arm-tip-${slot.id}`,
      label: `${slot.label} Motor Pad (16×19 / 16×16 mm)`,
      kind: "arm-motor-pad",
      position: [slot.tipX, motorPadTopWorldY - rootY, slot.tipZ],
      rotation: [0, slot.armRotationY, 0],
      compatibleWith: ["motor-mount", "arm-motor-pad"],
      compatibilityStatus: "compatible",
      clearanceRadiusM: cfg.propClearanceRadiusM,
      dimensionConstraint: {
        maxLengthM: 0.045,
        maxWidthM: 0.045,
        maxPayloadKg: 0.35,
      },
      provenance: {
        method: "estimated",
        basis: `Betaflight Quad-X ${slot.corner} arm tip (${slot.spinDirection.toUpperCase()})`,
      },
    });
    interfaces.push({
      id: `arm-zip-${slot.id}`,
      label: `${slot.id.toUpperCase()} Arm ESC Channel`,
      kind: "arm-zip-channel",
      position: [slot.zipX, armTopWorldY - rootY, slot.zipZ],
      rotation: [0, slot.armRotationY, 0],
      compatibleWith: ["arm-zip-channel", "plate-mount", "generic-structural"],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: slot.armLengthM * 0.55,
        maxWidthM: cfg.armWidthM * 1.3,
        maxPayloadKg: 0.25,
      },
      provenance: {
        method: "estimated",
        basis: `Zip-tie ESC channel on ${slot.corner} arm`,
      },
    });
  }

  return interfaces;
}

export function createQuadXDefaultConfig(
  overrides?: Partial<ProceduralFoundationConfig>
): ProceduralFoundationConfig {
  const length = overrides?.length ?? quadXFoundationSpecs.defaultDimensions.length;
  const width = overrides?.width ?? quadXFoundationSpecs.defaultDimensions.width;
  const height = overrides?.height ?? quadXFoundationSpecs.defaultDimensions.height;
  const thickness =
    overrides?.thickness ?? quadXFoundationSpecs.defaultDimensions.thickness;

  return {
    architecture: "quad-x",
    materialId: overrides?.materialId ?? DEFAULT_STRUCTURAL_MATERIAL_ID,
    length,
    width,
    height,
    thickness,
    railProfile: overrides?.railProfile ?? "hollow-square-tube",
    railWidth: overrides?.railWidth ?? 0.018,
    railHeight: overrides?.railHeight ?? Math.min(height, 0.018),
    wallThicknessM: overrides?.wallThicknessM ?? DEFAULT_WALL_THICKNESS_M,
    includeFrontRail: overrides?.includeFrontRail ?? true,
    includeRearRail: overrides?.includeRearRail ?? true,
    includeLeftRail: overrides?.includeLeftRail ?? true,
    includeRightRail: overrides?.includeRightRail ?? true,
    crossmemberCount: overrides?.crossmemberCount ?? 2,
    crossmemberWidth: overrides?.crossmemberWidth ?? 0.016,
    crossmemberHeight: overrides?.crossmemberHeight ?? Math.min(height, 0.018),
    flanges: overrides?.flanges ?? {
      front: false,
      rear: false,
      left: false,
      right: false,
      heightM: Math.min(height, 0.16),
      thicknessM: Math.min(0.03, Math.max(0.001, thickness)),
    },
    cutoutStyle: overrides?.cutoutStyle ?? "none",
    includeCornerBrackets: overrides?.includeCornerBrackets ?? false,
    includeJoiningPlates: overrides?.includeJoiningPlates ?? false,
    includeReinforcementRibs: overrides?.includeReinforcementRibs ?? false,
    mountingPatterns: overrides?.mountingPatterns ?? [
      createDefaultMountingPattern({
        id: "grid-quad-x",
        label: "Chassis Mounting Grid",
        lengthM: length,
        widthM: width,
        originY: height * 0.5,
        spacingM: 0.12,
        type: "grid",
      }),
    ],
    multirotor: overrides?.multirotor
      ? { ...DEFAULT_MULTIROTOR_FRAME_CONFIG, ...overrides.multirotor }
      : { ...DEFAULT_MULTIROTOR_FRAME_CONFIG },
  };
}

export function buildQuadXFoundationAssembly(
  foundation: FoundationConfig
): ProceduralFoundationAssemblyResult {
  const length = foundation.length;
  const width = foundation.width;
  const height = foundation.height;
  const rideHeightM = resolveFoundationRideHeightM(foundation);
  const rootY = rideHeightM + height * 0.5;
  const quad = buildQuadXFrameParts({ foundation, rootY });
  const rootPart: RobotPart = {
    id: "foundation-chassis",
    name: quadXFoundationSpecs.name,
    type: "Structural Block",
    foundationModelId: foundation.modelId,
    position: [0, rootY, 0],
    rotation: [0, 0, 0],
    size: [length, height, width],
    color: "#1e293b",
    mass: 0.02,
    massKg: 0.02,
    isDatumAnchor: true,
    geometry: {
      shape: "box",
      length,
      height,
      width,
    },
    engineeringSpec: {
      category: "structural",
      role: "chassis-frame",
      generalProvenance: {
        method: "estimated",
        basis: `Parametric Quad-X multirotor datum (${length.toFixed(2)} × ${width.toFixed(2)} m)`,
      },
    },
  };
  return {
    rootPart,
    memberParts: quad.memberParts,
    memberConnections: quad.memberConnections,
  };
}
