import { createDefaultMountingPattern } from "./mountingPatterns";
import { getFoundationMountingInterfaces } from "./mountingInterfaces";
import {
  buildQuadXFrameParts,
  DEFAULT_MULTIROTOR_FRAME_CONFIG,
} from "./multirotorFrame";
import {
  resolveActiveDeckSurface,
  resolveFoundationRideHeightM,
} from "./geometryAdapters";
import {
  calculateStructuralSectionProperties,
  clampWallThicknessM,
  DEFAULT_STRUCTURAL_MATERIAL_ID,
  DEFAULT_WALL_THICKNESS_M,
  normalizeStructuralProfileId,
  RAIL_PROFILE_OPTION_LABELS,
  resolveStructuralMaterial,
} from "./structuralMaterialsProfiles";
import type {
  AttachmentInterface,
  FoundationConfig,
  ProceduralFoundationArchitectureId,
  ProceduralFoundationConfig,
  RailProfileKind,
  RobotConnection,
  RobotPart,
  StructuralVisualShape,
} from "../types/robot.types";

export interface ProceduralArchitectureDefinition {
  readonly id: ProceduralFoundationArchitectureId;
  readonly name: string;
  readonly shortName: string;
  readonly icon: string;
  readonly description: string;
  readonly defaultDimensions: {
    readonly length: number;
    readonly width: number;
    readonly height: number;
    readonly thickness: number;
  };
}

export const PROCEDURAL_ARCHITECTURES: readonly ProceduralArchitectureDefinition[] = [
  {
    id: "perimeter-frame",
    name: "Perimeter Structural Frame",
    shortName: "Perimeter Frame",
    icon: "▢",
    description:
      "Modular front, rear, left, and right structural rails bridged by configurable crossmembers.",
    defaultDimensions: { length: 0.25, width: 0.20, height: 0.06, thickness: 0.008 },
  },
  {
    id: "t-slot-frame",
    name: "T-Slot Extrusion Frame",
    shortName: "T-Slot Frame",
    icon: "⊞",
    description:
      "Simplified extruded T-slot rails with crossmembers, corner brackets, and linear slot channels.",
    defaultDimensions: { length: 0.28, width: 0.22, height: 0.06, thickness: 0.008 },
  },
  {
    id: "patterned-frame",
    name: "Patterned Robotics Frame",
    shortName: "Patterned Frame",
    icon: "⸬",
    description:
      "Standardized perforated robotics channels with configurable pitch pattern and joining plates.",
    defaultDimensions: { length: 0.25, width: 0.20, height: 0.05, thickness: 0.008 },
  },
  {
    id: "flat-plate",
    name: "Flat Plate Chassis",
    shortName: "Flat Plate",
    icon: "▬",
    description:
      "CNC-cut structural base plate with optional weight cutouts, under-ribs, and configurable hole grid.",
    defaultDimensions: { length: 0.20, width: 0.15, height: 0.025, thickness: 0.008 },
  },
  {
    id: "sheet-metal-tray",
    name: "Sheet-Metal Folded Tray",
    shortName: "Sheet Tray",
    icon: "⊔",
    description:
      "Folded sheet base pan with configurable upright edge flanges, deck thickness, and mounting grid.",
    defaultDimensions: { length: 0.25, width: 0.20, height: 0.06, thickness: 0.006 },
  },
  {
    id: "hybrid",
    name: "Hybrid Reinforced Chassis",
    shortName: "Hybrid Frame",
    icon: "⊟",
    description:
      "Combined perimeter rails, internal crossmembers, mounting deck plate, brackets, and structural ribs.",
    defaultDimensions: { length: 0.35, width: 0.28, height: 0.08, thickness: 0.01 },
  },
  {
    id: "quad-x",
    name: "Quad-X Multirotor Frame",
    shortName: "Quad-X Drone",
    icon: "✕",
    description:
      "Parametric 450-class X-frame with 4 diagonal arms, motor-mount pads, central FC stack plates, nose arrow, and landing skids.",
    defaultDimensions: { length: 0.36, width: 0.36, height: 0.05, thickness: 0.003 },
  },
];

export const RAIL_PROFILE_LABELS = RAIL_PROFILE_OPTION_LABELS;

export function createDefaultProceduralFoundationConfig(
  architecture: ProceduralFoundationArchitectureId = "perimeter-frame",
  dims?: { length?: number; width?: number; height?: number }
): ProceduralFoundationConfig {
  const meta =
    PROCEDURAL_ARCHITECTURES.find((a) => a.id === architecture) ??
    PROCEDURAL_ARCHITECTURES[0];
  const length = dims?.length ?? meta.defaultDimensions.length;
  const width = dims?.width ?? meta.defaultDimensions.width;
  const height = dims?.height ?? meta.defaultDimensions.height;
  const thickness = meta.defaultDimensions.thickness;

  const railProfile: RailProfileKind =
    architecture === "t-slot-frame"
      ? "t-slot"
      : architecture === "patterned-frame"
        ? "c-channel"
        : architecture === "flat-plate"
          ? "solid-rectangular-bar"
          : "hollow-square-tube";

  return {
    architecture,
    materialId: DEFAULT_STRUCTURAL_MATERIAL_ID,
    length,
    width,
    height,
    thickness,
    railProfile,
    railWidth: architecture === "flat-plate" ? 0.02 : 0.018,
    railHeight: Math.min(height, architecture === "flat-plate" ? 0.02 : 0.018),
    wallThicknessM: DEFAULT_WALL_THICKNESS_M,
    includeFrontRail: architecture !== "flat-plate" && architecture !== "sheet-metal-tray",
    includeRearRail: architecture !== "flat-plate" && architecture !== "sheet-metal-tray",
    includeLeftRail: architecture !== "sheet-metal-tray",
    includeRightRail: architecture !== "sheet-metal-tray",
    crossmemberCount:
      architecture === "flat-plate" || architecture === "sheet-metal-tray" ? 0 : 2,
    crossmemberWidth: 0.016,
    crossmemberHeight: Math.min(height, 0.018),
    flanges: {
      front: architecture === "sheet-metal-tray",
      rear: architecture === "sheet-metal-tray",
      left: architecture === "sheet-metal-tray",
      right: architecture === "sheet-metal-tray",
      heightM: Math.min(height, 0.16),
      thicknessM: Math.min(0.03, Math.max(0.001, thickness)),
    },
    cutoutStyle: architecture === "flat-plate" ? "weight-relief" : "none",
    includeCornerBrackets:
      architecture === "t-slot-frame" || architecture === "hybrid",
    includeJoiningPlates:
      architecture === "patterned-frame" || architecture === "hybrid",
    includeReinforcementRibs:
      architecture === "flat-plate" || architecture === "hybrid",
    mountingPatterns: [
      createDefaultMountingPattern({
        id: `grid-${architecture}`,
        label:
          architecture === "t-slot-frame"
            ? "Extrusion Slot Grid"
            : architecture === "patterned-frame"
              ? "Patterned Hole Matrix"
              : "Chassis Mounting Grid",
        lengthM: length,
        widthM: width,
        originY: height * 0.5,
        spacingM: architecture === "patterned-frame" ? 0.025 : 0.12,
        type: architecture === "t-slot-frame" ? "t-slot" : "grid",
      }),
    ],
    ...(architecture === "quad-x"
      ? { multirotor: { ...DEFAULT_MULTIROTOR_FRAME_CONFIG } }
      : {}),
  };
}

export interface ProceduralValidationResult {
  readonly isValid: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export function validateProceduralFoundationConfig(
  cfg: ProceduralFoundationConfig
): ProceduralValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Number.isFinite(cfg.length) || cfg.length < 0.08 || cfg.length > 6) {
    errors.push(`Foundation length (${cfg.length} m) must be between 0.08 m and 6.0 m.`);
  }
  if (!Number.isFinite(cfg.width) || cfg.width < 0.08 || cfg.width > 5) {
    errors.push(`Foundation width (${cfg.width} m) must be between 0.08 m and 5.0 m.`);
  }
  if (!Number.isFinite(cfg.height) || cfg.height < 0.02 || cfg.height > 1.5) {
    errors.push(`Foundation envelope height (${cfg.height} m) must be between 0.02 m and 1.5 m.`);
  }
  if (!Number.isFinite(cfg.thickness) || cfg.thickness <= 0 || cfg.thickness > cfg.height) {
    errors.push("Plate/base thickness must be positive and not exceed foundation height.");
  }

  if (
    cfg.wallThicknessM !== undefined &&
    (!Number.isFinite(cfg.wallThicknessM) ||
      cfg.wallThicknessM <= 0 ||
      cfg.wallThicknessM > 0.05)
  ) {
    errors.push("Structural wall thickness must be positive and at most 0.05 m.");
  }

  const isFramed =
    cfg.architecture === "perimeter-frame" ||
    cfg.architecture === "t-slot-frame" ||
    cfg.architecture === "patterned-frame" ||
    cfg.architecture === "hybrid";

  if (isFramed) {
    if (
      !Number.isFinite(cfg.railWidth) ||
      cfg.railWidth < 0.002 ||
      cfg.railWidth * 2.2 >= Math.min(cfg.length, cfg.width)
    ) {
      errors.push("Perimeter rail width is invalid or consumes the entire interior bay.");
    }
    if (
      !Number.isFinite(cfg.railHeight) ||
      cfg.railHeight < 0.002 ||
      cfg.railHeight > cfg.height * 1.25
    ) {
      errors.push("Rail profile height is invalid or exceeds foundation envelope height.");
    } else if (cfg.railHeight > cfg.height) {
      warnings.push("Rail height exceeds foundation height and will be clamped to the envelope.");
    }
    if (
      cfg.wallThicknessM !== undefined &&
      Number.isFinite(cfg.wallThicknessM) &&
      cfg.wallThicknessM * 2 >= Math.min(cfg.railWidth, cfg.railHeight)
    ) {
      warnings.push("Wall thickness leaves no hollow cavity inside the selected rail profile.");
    }
    const enabledRails = [
      cfg.includeFrontRail,
      cfg.includeRearRail,
      cfg.includeLeftRail,
      cfg.includeRightRail,
    ].filter(Boolean).length;
    const hasOpposingPair =
      (cfg.includeFrontRail && cfg.includeRearRail) ||
      (cfg.includeLeftRail && cfg.includeRightRail);
    if (enabledRails < 2) {
      errors.push("Frame architecture requires at least two opposing perimeter rails for structural continuity.");
    } else if (!hasOpposingPair) {
      warnings.push("Selected rails form an open corner instead of an opposing structural pair.");
    }
    if (cfg.crossmemberCount === 0 && enabledRails < 4) {
      warnings.push("Open frame without crossmembers or end rails lacks torsional stiffness.");
    }
  }

  const crossCount = Number.isFinite(cfg.crossmemberCount)
    ? Math.max(0, Math.round(cfg.crossmemberCount))
    : 0;
  if (crossCount > 0) {
    if (!Number.isFinite(cfg.crossmemberWidth) || cfg.crossmemberWidth <= 0) {
      errors.push("Crossmember width must be positive when crossmembers are enabled.");
    }
    if (
      !Number.isFinite(cfg.crossmemberHeight) ||
      cfg.crossmemberHeight <= 0 ||
      cfg.crossmemberHeight > cfg.height * 1.25
    ) {
      errors.push("Crossmember height is invalid or exceeds foundation envelope height.");
    }
    const interiorX = Math.max(0.02, cfg.length - cfg.railWidth * 2);
    if (
      Number.isFinite(cfg.crossmemberWidth) &&
      crossCount * cfg.crossmemberWidth > interiorX
    ) {
      warnings.push("Crossmembers crowd or overlap inside the available chassis length.");
    }
  }

  if (cfg.architecture === "sheet-metal-tray") {
    const hasAnyFlange =
      cfg.flanges.front ||
      cfg.flanges.rear ||
      cfg.flanges.left ||
      cfg.flanges.right;
    if (!hasAnyFlange) {
      warnings.push("Sheet-metal tray has all edge flanges disabled (behaves like flat plate).");
    } else {
      if (!Number.isFinite(cfg.flanges.heightM) || cfg.flanges.heightM <= cfg.thickness) {
        errors.push("Sheet-metal tray flange height must exceed base sheet thickness.");
      } else if (cfg.flanges.heightM > cfg.height) {
        warnings.push("Sheet-metal tray flange height exceeds foundation height and will be clamped.");
      }
      if (
        !Number.isFinite(cfg.flanges.thicknessM) ||
        cfg.flanges.thicknessM <= 0 ||
        cfg.flanges.thicknessM > 0.05 ||
        cfg.flanges.thicknessM * 2.2 >= Math.min(cfg.length, cfg.width)
      ) {
        errors.push("Sheet-metal tray flange thickness is invalid or consumes the tray interior.");
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

export interface ProceduralMemberGenerationResult {
  readonly rootPart: RobotPart;
  readonly memberParts: readonly RobotPart[];
  readonly memberConnections: readonly RobotConnection[];
}

function makeMemberVisualShape(profile: RailProfileKind): StructuralVisualShape {
  switch (normalizeStructuralProfileId(profile)) {
    case "t-slot":
      return "structural-rail";
    case "c-channel":
      return "adjustable-bar";
    case "hollow-square-tube":
    case "hollow-rectangular-tube":
      return "box-beam";
    case "solid-rectangular-bar":
    case "flat-plate":
    default:
      return "flat-plate";
  }
}

/**
- Deterministically builds a modular procedural foundation anchored on `"foundation-chassis"`,
- generating real individual RobotPart structural members connected back to `"foundation-chassis"`.
- Preserves canonical axes: +X front, +Y up, +Z left, -Z right.
 */
export function generateProceduralFoundationAssembly(
  foundation: FoundationConfig
): ProceduralMemberGenerationResult {
  const cfg =
    foundation.procedural ??
    createDefaultProceduralFoundationConfig("perimeter-frame", {
      length: foundation.length,
      width: foundation.width,
      height: foundation.height,
    });

  const length = foundation.length;
  const width = foundation.width;
  const height = foundation.height;
  const halfL = length * 0.5;
  const halfW = width * 0.5;
  const rideHeightM = resolveFoundationRideHeightM(foundation);
  const rootY = rideHeightM + height * 0.5;
  const material = resolveStructuralMaterial(
    cfg.materialId ?? foundation.materialId
  );

  if (cfg.architecture === "quad-x") {
    const quad = buildQuadXFrameParts({ foundation, rootY });
    const rootPart: RobotPart = {
      id: "foundation-chassis",
      name: "Quad-X Multirotor Frame",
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
        material: {
          material: material.engineeringMaterialType,
          densityKgM3: material.densityKgM3,
          yieldStrengthPa: material.yieldStrengthPa,
        },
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
  const canonicalRailProfile = normalizeStructuralProfileId(cfg.railProfile);
  const wallThicknessM = clampWallThicknessM(cfg.wallThicknessM);

  const memberParts: RobotPart[] = [];
  const memberConnections: RobotConnection[] = [];

  const pushMember = (params: {
    id: string;
    name: string;
    role: RobotPart["foundationMemberRole"];
    type?: RobotPart["type"];
    visualShape: StructuralVisualShape;
    color: string;
    relPos: [number, number, number];
    size: [number, number, number];
    mountPointId: string;
    rotation?: [number, number, number];
    category?: RobotPart["structuralCategory"];
    extrusionAxis?: "x" | "y" | "z";
    sectionProfile?: RailProfileKind;
    cutoutAreaFactor?: number;
    structuralCatalogueId?: RobotPart["structuralCatalogueId"];
  }) => {
    const connId = `conn-${params.id}`;
    const section = calculateStructuralSectionProperties({
      size: params.size,
      extrusionAxis: params.extrusionAxis ?? "x",
      materialId: material.id,
      profile: params.sectionProfile ?? canonicalRailProfile,
      wallThicknessM,
      cutoutAreaFactor: params.cutoutAreaFactor,
    });
    const massKg = Number(section.massKg.toFixed(4));
    const rot: [number, number, number] = params.rotation ?? [0, 0, 0];
    const plateThicknessM =
      params.role === "plate"
        ? params.size[1]
        : params.role === "flange"
          ? Math.min(params.size[0], params.size[1], params.size[2])
          : undefined;

    memberParts.push({
      id: params.id,
      name: params.name,
      type: params.type ?? "Structural Block",
      position: [params.relPos[0], rootY + params.relPos[1], params.relPos[2]],
      rotation: rot,
      size: params.size,
      color: params.color,
      mass: massKg,
      massKg,
      parentAttachmentId: connId,
      ...(params.structuralCatalogueId
        ? { structuralCatalogueId: params.structuralCatalogueId }
        : {}),
      structuralVisualShape: params.visualShape,
      structuralCategory: params.category ?? "rail",
      foundationMemberRole: params.role,
      foundationMemberEditable: true,
      structuralSection: section,
      customInertiaKgM2: [...section.localInertiaKgM2],
      geometry: {
        shape: "box",
        length: params.size[0],
        height: params.size[1],
        width: params.size[2],
      },
      engineeringSpec: {
        category: "structural",
        role: params.role === "plate" ? "armor-plate" : "chassis-frame",
        ...(plateThicknessM !== undefined ? { plateThicknessM } : {}),
        material: {
          material: material.engineeringMaterialType,
          densityKgM3: material.densityKgM3,
          yieldStrengthPa: material.yieldStrengthPa,
          provenance: {
            method: "estimated",
            basis: `${material.name} (${material.densityKgM3} kg/m³) · ${section.canonicalProfile}`,
          },
        },
        generalProvenance: {
          method: "estimated",
          basis: `Procedural ${cfg.architecture} (${material.name}, ${section.canonicalProfile}, cross-section ${(section.crossSectionAreaM2 * 1e4).toFixed(2)} cm²)`,
        },
      },
    });
    const childMountPointId =
      params.type === "Armor Plate"
        ? "mount-bottom"
        : params.category === "bracket"
          ? "bracket-base"
          : "rail-bottom";
    memberConnections.push({
      id: connId,
      sourceId: "foundation-chassis",
      targetId: params.id,
      parentId: "foundation-chassis",
      childId: params.id,
      parentMountPointId: params.mountPointId,
      childMountPointId,
      relativePosition: params.relPos,
      relativeRotation: rot,
      type: "Mechanical",
    });
  };

  const railShape = makeMemberVisualShape(canonicalRailProfile);
  const railColor =
    material.id === "hdpe"
      ? "#334155"
      : material.id === "steel-mild"
        ? "#64748b"
        : canonicalRailProfile === "t-slot"
          ? "#94a3b8"
          : canonicalRailProfile === "c-channel"
            ? "#64748b"
            : "#475569";

  // Hoist plate thickness so flat-plate side rails clamp cleanly beneath the top deck plate
  const plateH = Math.min(height, cfg.thickness);
  const maxRailH =
    cfg.architecture === "flat-plate" ? Math.max(0, height - plateH) : height;
  const railH = Math.min(maxRailH, cfg.railHeight);
  const railW = cfg.railWidth;
  const railRelY = -height * 0.5 + railH * 0.5;
  const railTopRelY = railRelY + railH * 0.5;
  const emitRails = railH >= 0.002;
  const isFramedArch =
    cfg.architecture === "perimeter-frame" ||
    cfg.architecture === "t-slot-frame" ||
    cfg.architecture === "patterned-frame" ||
    cfg.architecture === "hybrid";

  const leftInset = emitRails && cfg.includeLeftRail ? railW : 0;
  const rightInset = emitRails && cfg.includeRightRail ? railW : 0;
  const interiorSpanZ = Math.max(0.02, width - leftInset - rightInset);
  const interiorCenterZ = (rightInset - leftInset) * 0.5;

  // Side & end rails for rail-based architectures
  if (cfg.architecture !== "sheet-metal-tray" && emitRails) {
    if (cfg.includeLeftRail) {
      pushMember({
        id: "foundation-member-left-rail",
        name: "Left Main Rail (+Z)",
        role: "rail",
        visualShape: railShape,
        color: railColor,
        relPos: [0, railRelY, halfW - railW * 0.5],
        size: [length, railH, railW],
        mountPointId: "foundation-left-rail",
        category: "rail",
        extrusionAxis: "x",
        sectionProfile: canonicalRailProfile,
      });
    }
    if (cfg.includeRightRail) {
      pushMember({
        id: "foundation-member-right-rail",
        name: "Right Main Rail (-Z)",
        role: "rail",
        visualShape: railShape,
        color: railColor,
        relPos: [0, railRelY, -(halfW - railW * 0.5)],
        size: [length, railH, railW],
        mountPointId: "foundation-right-rail",
        category: "rail",
        extrusionAxis: "x",
        sectionProfile: canonicalRailProfile,
      });
    }

    if (cfg.includeFrontRail) {
      pushMember({
        id: "foundation-member-front-rail",
        name: "Front Rail (+X)",
        role: "rail",
        visualShape: railShape,
        color: railColor,
        relPos: [halfL - railW * 0.5, railRelY, interiorCenterZ],
        size: [railW, railH, interiorSpanZ],
        mountPointId: "foundation-top-front",
        category: "crossbar",
        extrusionAxis: "z",
        sectionProfile: canonicalRailProfile,
      });
    }
    if (cfg.includeRearRail) {
      pushMember({
        id: "foundation-member-rear-rail",
        name: "Rear Rail (-X)",
        role: "rail",
        visualShape: railShape,
        color: railColor,
        relPos: [-(halfL - railW * 0.5), railRelY, interiorCenterZ],
        size: [railW, railH, interiorSpanZ],
        mountPointId: "foundation-top-rear",
        category: "crossbar",
        extrusionAxis: "z",
        sectionProfile: canonicalRailProfile,
      });
    }
  }

  // Crossmembers evenly spaced along X inside perimeter rails
  const crossCount = Math.max(0, Math.min(8, Math.round(cfg.crossmemberCount)));
  const crossH = Math.min(maxRailH, cfg.crossmemberHeight);
  const crossRelY = -height * 0.5 + crossH * 0.5;
  const usableSpanX = Math.max(0.02, length - railW * 4);
  if (crossH >= 0.002) {
    for (let i = 0; i < crossCount; i++) {
      const t = crossCount === 1 ? 0 : (i / (crossCount - 1)) * 2 - 1;
      const xPos = crossCount === 1 ? 0 : t * (usableSpanX * 0.36);
      pushMember({
        id: `foundation-member-cross-${i + 1}`,
        name: `Crossmember ${i + 1}`,
        role: "crossmember",
        visualShape: "crossbar",
        color: "#7c8b99",
        relPos: [xPos, crossRelY, interiorCenterZ],
        size: [cfg.crossmemberWidth, crossH, interiorSpanZ],
        mountPointId: "foundation-top-center",
        category: "crossbar",
        extrusionAxis: "z",
        sectionProfile: canonicalRailProfile,
      });
    }
  }

  // Base plate or hybrid deck / sheet-metal pan
  const hasDeckPlate =
    cfg.architecture === "flat-plate" ||
    cfg.architecture === "sheet-metal-tray" ||
    cfg.architecture === "hybrid";
  // Place flat-plate / hybrid structural deck flush with chassis top (+height/2) so top-deck electronics sit flush
  const plateRelY =
    cfg.architecture === "flat-plate" || cfg.architecture === "hybrid"
      ? height * 0.5 - plateH * 0.5
      : -height * 0.5 + plateH * 0.5;
  const deckBottomRelY = plateRelY - plateH * 0.5;

  // Vertical corner riser posts bridging railTopRelY -> foundation top (or hybrid deck underside)
  if (isFramedArch && emitRails) {
    const postTopRelY =
      cfg.architecture === "hybrid"
        ? Math.max(railTopRelY, deckBottomRelY)
        : height * 0.5;
    const postH = postTopRelY - railTopRelY;
    if (postH > 1e-4) {
      const postRelY = railTopRelY + postH * 0.5;
      const postX = halfL - railW * 0.5;
      const postZ = halfW - railW * 0.5;
      const postCorners: Array<[string, string, number, number, string, boolean]> = [
        [
          "fl",
          "Front-Left Corner Post",
          postX,
          postZ,
          "foundation-top-front",
          cfg.includeFrontRail && cfg.includeLeftRail,
        ],
        [
          "fr",
          "Front-Right Corner Post",
          postX,
          -postZ,
          "foundation-top-front",
          cfg.includeFrontRail && cfg.includeRightRail,
        ],
        [
          "rl",
          "Rear-Left Corner Post",
          -postX,
          postZ,
          "foundation-top-rear",
          cfg.includeRearRail && cfg.includeLeftRail,
        ],
        [
          "rr",
          "Rear-Right Corner Post",
          -postX,
          -postZ,
          "foundation-top-rear",
          cfg.includeRearRail && cfg.includeRightRail,
        ],
      ];
      for (const [key, label, px, pz, mountId, enabled] of postCorners) {
        if (!enabled) continue;
        pushMember({
          id: `foundation-member-post-${key}`,
          name: label,
          role: "rail",
          visualShape: railShape,
          color: railColor,
          relPos: [px, postRelY, pz],
          size: [railW, postH, railW],
          mountPointId: mountId,
          category: "rail",
          extrusionAxis: "y",
          sectionProfile: canonicalRailProfile,
        });
      }
    }
  }

  if (hasDeckPlate) {
    const plateCutoutFactor =
      cfg.cutoutStyle === "weight-relief"
        ? 0.78
        : cfg.cutoutStyle === "center-bay"
          ? 0.72
          : 1;
    pushMember({
      id: "foundation-member-base-plate",
      name:
        cfg.architecture === "sheet-metal-tray"
          ? "Tray Base Pan"
          : cfg.architecture === "flat-plate"
            ? "Primary Chassis Plate"
            : "Hybrid Structural Deck",
      role: "plate",
      type: "Armor Plate",
      visualShape: "flat-plate",
      color: "#64748b",
      relPos: [0, plateRelY, 0],
      size: [length, plateH, width],
      mountPointId: "foundation-top-center",
      category: "plate",
      extrusionAxis: "y",
      sectionProfile: "flat-plate",
      cutoutAreaFactor: plateCutoutFactor,
    });
  }

  // Sheet-metal folded perimeter flanges clamped strictly inside [plateTop, +height/2]
  if (cfg.architecture === "sheet-metal-tray") {
    const fh = Math.min(height, Math.max(plateH, cfg.flanges.heightM));
    const fH = fh - plateH;
    const ft = Math.max(0.001, Math.min(0.05, cfg.flanges.thicknessM));
    const fRelY = -height * 0.5 + plateH + fH * 0.5;

    if (fH >= 0.001) {
      if (cfg.flanges.left) {
        pushMember({
          id: "foundation-member-flange-left",
          name: "Left Tray Flange (+Z)",
          role: "flange",
          type: "Armor Plate",
          visualShape: "adjustable-bar",
          color: "#6b7280",
          relPos: [0, fRelY, halfW - ft * 0.5],
          size: [length, fH, ft],
          mountPointId: "foundation-top-center",
          category: "plate",
          extrusionAxis: "x",
          sectionProfile: "flat-plate",
        });
      }
      if (cfg.flanges.right) {
        pushMember({
          id: "foundation-member-flange-right",
          name: "Right Tray Flange (-Z)",
          role: "flange",
          type: "Armor Plate",
          visualShape: "adjustable-bar",
          color: "#6b7280",
          relPos: [0, fRelY, -(halfW - ft * 0.5)],
          size: [length, fH, ft],
          mountPointId: "foundation-top-center",
          category: "plate",
          extrusionAxis: "x",
          sectionProfile: "flat-plate",
        });
      }
      if (cfg.flanges.front) {
        pushMember({
          id: "foundation-member-flange-front",
          name: "Front Tray Flange (+X)",
          role: "flange",
          type: "Armor Plate",
          visualShape: "adjustable-bar",
          color: "#6b7280",
          relPos: [halfL - ft * 0.5, fRelY, 0],
          size: [ft, fH, Math.max(0.02, width - ft * 2)],
          mountPointId: "foundation-top-front",
          category: "plate",
          extrusionAxis: "z",
          sectionProfile: "flat-plate",
        });
      }
      if (cfg.flanges.rear) {
        pushMember({
          id: "foundation-member-flange-rear",
          name: "Rear Tray Flange (-X)",
          role: "flange",
          type: "Armor Plate",
          visualShape: "adjustable-bar",
          color: "#6b7280",
          relPos: [-(halfL - ft * 0.5), fRelY, 0],
          size: [ft, fH, Math.max(0.02, width - ft * 2)],
          mountPointId: "foundation-top-rear",
          category: "plate",
          extrusionAxis: "z",
          sectionProfile: "flat-plate",
        });
      }
    }
  }

  // Optional corner gusset brackets / joining plates
  if (
    cfg.includeCornerBrackets &&
    cfg.architecture !== "flat-plate" &&
    cfg.architecture !== "sheet-metal-tray" &&
    emitRails
  ) {
    const bSpan = Math.min(0.12, Math.max(0.016, Math.min(length, width) * 0.14));
    const bSize: [number, number, number] = [
      bSpan,
      Math.min(railH, 0.12),
      bSpan,
    ];
    const bx = halfL - railW - bSize[0] * 0.5;
    const bz = halfW - railW - bSize[2] * 0.5;
    const corners: Array<[string, string, number, number, [number, number, number]]> = [
      ["fl", "Front-Left Gusset", bx, bz, [0, 0, 0]],
      ["fr", "Front-Right Gusset", bx, -bz, [0, Math.PI / 2, 0]],
      ["rr", "Rear-Right Gusset", -bx, -bz, [0, Math.PI, 0]],
      ["rl", "Rear-Left Gusset", -bx, bz, [0, -Math.PI / 2, 0]],
    ];
    for (const [key, label, cx, cz, rot] of corners) {
      pushMember({
        id: `foundation-member-bracket-${key}`,
        name: label,
        role: "bracket",
        structuralCatalogueId: "l-bracket",
        visualShape: "l-bracket",
        color: "#475569",
        relPos: [cx, railRelY, cz],
        rotation: rot,
        size: bSize,
        mountPointId: "foundation-top-center",
        category: "bracket",
        extrusionAxis: "y",
        sectionProfile: "flat-plate",
      });
    }
  }

  if (cfg.includeJoiningPlates && (cfg.architecture === "patterned-frame" || cfg.architecture === "hybrid")) {
    const maxJoinH =
      cfg.architecture === "hybrid"
        ? Math.max(0.004, deckBottomRelY - railTopRelY)
        : Math.max(0.006, height - railH);
    const jpHeight = Math.min(
      maxJoinH,
      Math.min(0.018, Math.max(0.006, height * 0.15))
    );
    const jpSize: [number, number, number] = [
      Math.min(0.22, Math.max(0.02, length * 0.22)),
      jpHeight,
      Math.min(0.18, Math.max(0.02, width * 0.22)),
    ];
    // Seat joining plates flush directly on top of the rails and strictly beneath the hybrid deck
    const jY =
      cfg.architecture === "hybrid"
        ? railTopRelY + jpSize[1] * 0.5
        : Math.min(railTopRelY + jpSize[1] * 0.5, height * 0.5 - jpSize[1] * 0.5);
    pushMember({
      id: "foundation-member-join-front",
      name: "Front Joining Plate",
      role: "bracket",
      type: "Armor Plate",
      visualShape: "flat-plate",
      color: "#94a3b8",
      relPos: [halfL * 0.65, jY, 0],
      size: jpSize,
      mountPointId: "foundation-top-front",
      category: "plate",
      extrusionAxis: "y",
      sectionProfile: "flat-plate",
    });
    pushMember({
      id: "foundation-member-join-rear",
      name: "Rear Joining Plate",
      role: "bracket",
      type: "Armor Plate",
      visualShape: "flat-plate",
      color: "#94a3b8",
      relPos: [-halfL * 0.65, jY, 0],
      size: jpSize,
      mountPointId: "foundation-top-rear",
      category: "plate",
      extrusionAxis: "y",
      sectionProfile: "flat-plate",
    });
  }

  // Under-deck longitudinal reinforcement ribs (bridging rail top continuously to hybrid deck underside)
  if (cfg.includeReinforcementRibs && (cfg.architecture === "flat-plate" || cfg.architecture === "hybrid")) {
    const bridgeGap =
      cfg.architecture === "hybrid" && emitRails
        ? deckBottomRelY - railTopRelY
        : 0;
    const maxUnderDeckSpace = Math.max(0.006, height - plateH);
    const ribHeight =
      cfg.architecture === "hybrid" && emitRails && bridgeGap > 1e-4
        ? bridgeGap
        : Math.min(
            maxUnderDeckSpace,
            Math.min(0.045, Math.max(0.01, height * 0.45))
          );
    const ribSize: [number, number, number] = [
      length * 0.78,
      ribHeight,
      Math.min(0.035, Math.max(0.01, width * 0.08)),
    ];
    const ribY = deckBottomRelY - ribSize[1] * 0.5;
    [-1, 1].forEach((side) => {
      pushMember({
        id: `foundation-member-rib-${side > 0 ? "left" : "right"}`,
        name: `Reinforcement Rib (${side > 0 ? "+Z" : "-Z"})`,
        role: "rib",
        visualShape: "box-beam",
        color: "#475569",
        relPos: [0, ribY, side * width * 0.24],
        size: ribSize,
        mountPointId: "foundation-top-center",
        category: "beam",
        extrusionAxis: "x",
        sectionProfile: "solid-rectangular-bar",
      });
    });
  }

  const archMeta = PROCEDURAL_ARCHITECTURES.find((a) => a.id === cfg.architecture);
  const activeDeck = resolveActiveDeckSurface(foundation, memberParts);

  // Root datum anchor carries 0 kg when physical memberParts account for all frame mass (avoids double-counting).
  const rootPart: RobotPart = {
    id: "foundation-chassis",
    name: archMeta?.name ?? "Procedural Chassis",
    type: "Structural Block",
    position: [0, rootY, 0],
    rotation: [0, 0, 0],
    size: [length, height, width],
    color: "#334155",
    mass: 0,
    massKg: 0,
    isDatumAnchor: true,
    foundationModelId: foundation.modelId,
    mountingPatterns:
      cfg.mountingPatterns.length > 0
        ? cfg.mountingPatterns.map((pattern) => ({
            ...pattern,
            origin: [
              pattern.origin[0],
              pattern.orientation === "top"
                ? activeDeck.deckLocalY
                : pattern.origin[1],
              pattern.origin[2],
            ] as [number, number, number],
          }))
        : undefined,
    geometry: {
      shape: "box",
      length,
      height,
      width,
    },
    engineeringSpec: {
      category: "structural",
      role: "chassis-frame",
      material: {
        material: material.engineeringMaterialType,
        densityKgM3: material.densityKgM3,
        yieldStrengthPa: material.yieldStrengthPa,
      },
      generalProvenance: {
        method: "estimated",
        basis: `Procedural ${cfg.architecture} datum anchor (${length.toFixed(2)} × ${width.toFixed(2)} m, ${material.name})`,
      },
    },
  };

  return {
    rootPart,
    memberParts,
    memberConnections,
  };
}

export function getProceduralMemberInterfaces(
  foundation: FoundationConfig,
  memberParts: readonly RobotPart[]
): AttachmentInterface[] {
  const baseInterfaces = getFoundationMountingInterfaces(foundation);
  const rootY =
    resolveFoundationRideHeightM(foundation) + foundation.height * 0.5;
  const extras: AttachmentInterface[] = [];

  for (const member of memberParts) {
    if (!member.foundationMemberRole) continue;
    if (member.foundationMemberRole === "crossmember") {
      extras.push({
        id: `${member.id}-top`,
        label: `${member.name} Top Face`,
        kind: "rail-slot",
        position: [
          member.position[0],
          member.position[1] - rootY + member.size[1] * 0.5,
          member.position[2],
        ],
        rotation: [0, 0, 0],
        compatibleWith: [
          "rail-slot",
          "bracket-face",
          "plate-mount",
          "generic-structural",
          "motor-mount",
        ],
        compatibilityStatus: "compatible",
        dimensionConstraint: {
          maxLengthM: member.size[0] * 1.4,
          maxWidthM: member.size[2],
          maxPayloadKg: 8,
        },
        provenance: {
          method: "estimated",
          basis: "Procedural crossmember top interface",
        },
      });
    }
  }

  return [...baseInterfaces, ...extras];
}