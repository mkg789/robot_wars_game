/**
 * Geometry adapter layer for Robot Wars.
 *
 * Converts canonical geometric specifications (BoxGeometry, CylinderGeometry)
 * into Three.js Cartesian bounding extents [X, Y, Z] in meters.
 *
 * Canonical Robot Coordinate Frame:
 * - +X = Front / Longitudinal (Length)
 * - -X = Rear
 * - +Y = Up / Vertical (Height)
 * - -Y = Down
 * - +Z = Left / Lateral (Width)
 * - -Z = Right
 */

import type {
  CartesianBoundingExtents,
  CartesianBoundingTuple,
  ComponentGeometry,
} from "../types/dimensions.types";
import type { FoundationConfig, RobotPart } from "../types/robot.types";

/**
 * Converts canonical component geometry into Cartesian bounding extents [X, Y, Z] in meters.
 *
 * Mapping rules:
 * - BoxGeometry: [length, height, width]
 * - CylinderGeometry:
 *   - axis "x": [axialWidth, diameter, diameter]
 *   - axis "y": [diameter, axialWidth, diameter]
 *   - axis "z": [diameter, diameter, axialWidth]
 *
 * Note: Pure conversion layer. Values are passed through directly without clamping or validation.
 */
export function toBoundingBoxExtents(
  geometry: ComponentGeometry
): CartesianBoundingTuple {
  switch (geometry.shape) {
    case "box":
      return [geometry.length, geometry.height, geometry.width];
    case "cylinder": {
      switch (geometry.axis) {
        case "x":
          return [geometry.axialWidth, geometry.diameter, geometry.diameter];
        case "y":
          return [geometry.diameter, geometry.axialWidth, geometry.diameter];
        case "z":
          return [geometry.diameter, geometry.diameter, geometry.axialWidth];
      }
    }
  }
}

/**
 * Converts a Cartesian bounding tuple [X, Y, Z] into a named CartesianBoundingExtents object.
 */
export function toBoundingExtentsObject(
  extents: CartesianBoundingTuple
): CartesianBoundingExtents {
  return {
    x: extents[0],
    y: extents[1],
    z: extents[2],
  };
}

/**
 * Converts a named CartesianBoundingExtents object into a Cartesian bounding tuple [X, Y, Z].
 */
export function toBoundingTuple(
  extents: CartesianBoundingExtents
): CartesianBoundingTuple {
  return [extents.x, extents.y, extents.z];
}

/**
 * Structural source interface for components with dimensional data.
 * Compatible with RobotPart, catalogue definitions, and test fixtures.
 */
export interface PartDimensionalSource {
  readonly id?: string;
  readonly geometry?: ComponentGeometry;
  readonly size: readonly [number, number, number];
  readonly rotation?: readonly [number, number, number];
  readonly meshTransform?: {
    readonly orientationRotation?: readonly [number, number, number];
  };
  readonly wheelDiameter?: number;
  readonly wheelWidth?: number;
}

function hasNonZeroEuler(rot?: readonly [number, number, number]): boolean {
  if (!rot) return false;
  return (
    Math.abs(rot[0]) > 1e-6 ||
    Math.abs(rot[1]) > 1e-6 ||
    Math.abs(rot[2]) > 1e-6
  );
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Computes axis-aligned bounding extents [length, height, width] in meters after
 * rotating a local box of size `extents` by Euler XYZ `rotation` radians.
 */
export function computeOrientedBoxExtents(
  extents: readonly [number, number, number],
  rotation: readonly [number, number, number]
): [number, number, number] {
  if (!hasNonZeroEuler(rotation)) {
    return [extents[0], extents[1], extents[2]];
  }
  const [lx, ly, lz] = extents;
  const [rx, ry, rz] = rotation;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  const ae = cx * cz;
  const af = cx * sz;
  const be = sx * cz;
  const bf = sx * sz;

  const r00 = cy * cz;
  const r01 = -cy * sz;
  const r02 = sy;
  const r10 = af + be * sy;
  const r11 = ae - bf * sy;
  const r12 = -sx * cy;
  const r20 = bf - ae * sy;
  const r21 = be + af * sy;
  const r22 = cx * cy;

  return [
    Math.abs(r00) * lx + Math.abs(r01) * ly + Math.abs(r02) * lz,
    Math.abs(r10) * lx + Math.abs(r11) * ly + Math.abs(r12) * lz,
    Math.abs(r20) * lx + Math.abs(r21) * ly + Math.abs(r22) * lz,
  ];
}

/**
 * Resolves unrotated local [length, height, width] box extents in meters before
 * any imported STL CAD orientation offset is applied.
 */
export function getRawPartBoxExtents(
  part: PartDimensionalSource
): [number, number, number] {
  if (part.geometry) {
    if (part.geometry.shape === "box") {
      return [part.geometry.length, part.geometry.height, part.geometry.width];
    }
    const extents = toBoundingBoxExtents(part.geometry);
    return [extents[0], extents[1], extents[2]];
  }
  return [part.size[0], part.size[1], part.size[2]];
}

/**
 * Resolves the 3D Cartesian bounding extents [X, Y, Z] in meters for a component.
 * Reads canonical part.geometry first using toBoundingBoxExtents, falling back to legacy part.size.
 * For non-cylindrical parts whose CAD orientation is stored in `meshTransform.orientationRotation`
 * (e.g., `foundation-chassis`), returns the oriented assembly-frame bounding extents.
 */
export function getPartBoundingExtents(
  part: PartDimensionalSource
): CartesianBoundingTuple {
  if (part.geometry?.shape === "cylinder") {
    return toBoundingBoxExtents(part.geometry);
  }
  const rawExtents: CartesianBoundingTuple = part.geometry
    ? toBoundingBoxExtents(part.geometry)
    : [part.size[0], part.size[1], part.size[2]];
  const meshOrientation = part.meshTransform?.orientationRotation;
  if (
    meshOrientation &&
    hasNonZeroEuler(meshOrientation) &&
    (part.id === "foundation-chassis" || !hasNonZeroEuler(part.rotation))
  ) {
    return computeOrientedBoxExtents(rawExtents, meshOrientation);
  }
  return rawExtents;
}

/**
 * Resolves [length, height, width] box extents in meters for box-modeled components.
 * Prefers canonical box geometry (length, height, width), converts cylinder geometry via
 * toBoundingBoxExtents if present, and falls back to legacy part.size.
 * For upright imported STL parts whose CAD orientation is stored in
 * `meshTransform.orientationRotation` (e.g., `foundation-chassis`), returns the oriented
 * assembly-frame bounding extents.
 */
export function getPartBoxExtents(
  part: PartDimensionalSource
): [number, number, number] {
  const rawExtents = getRawPartBoxExtents(part);
  const meshOrientation = part.meshTransform?.orientationRotation;
  if (
    meshOrientation &&
    hasNonZeroEuler(meshOrientation) &&
    (part.id === "foundation-chassis" || !hasNonZeroEuler(part.rotation))
  ) {
    return computeOrientedBoxExtents(rawExtents, meshOrientation);
  }
  return rawExtents;
}

/**
 * Resolves cylindrical dimensions (radius, diameter, width) in meters.
 * Prefers canonical cylinder geometry (diameter, axialWidth), falling back to legacy
 * positive finite wheelDiameter/wheelWidth and part.size.
 */
export function getPartCylinderDimensions(
  part: PartDimensionalSource
): { radius: number; diameter: number; width: number } {
  if (part.geometry?.shape === "cylinder") {
    const diameter = part.geometry.diameter;
    const width = part.geometry.axialWidth;
    return {
      radius: diameter / 2,
      diameter,
      width,
    };
  }
  const diameter = isPositiveFinite(part.wheelDiameter)
    ? part.wheelDiameter
    : part.size[0];
  const width = isPositiveFinite(part.wheelWidth)
    ? part.wheelWidth
    : part.size[1];
  return {
    radius: diameter / 2,
    diameter,
    width,
  };
}

export type WheelDiameterResolutionSource =
  | "explicit-wheel-diameter"
  | "canonical-cylinder"
  | "legacy-size"
  | "none";

export type WheelDiameterFailureReason =
  | "missing-geometry"
  | "invalid-geometry"
  | "unsupported-shape"
  | "non-positive";

export type WheelDimensionResolution = {
  readonly isValid: boolean;
  /** Resolved wheel diameter in canonical meters (0 if invalid) */
  readonly diameterM: number;
  /** Resolved wheel radius in canonical meters (0 if invalid) */
  readonly radiusM: number;
  /** Resolved wheel axial width in canonical meters, if available */
  readonly widthM?: number;
  /** Field or geometry source from which diameter was resolved */
  readonly source: WheelDiameterResolutionSource;
  /** Structured failure reason if invalid */
  readonly failureReason?: WheelDiameterFailureReason;
  /** Human-readable warning or explanation string */
  readonly warning?: string;
};

/**
 * Pure helper that resolves wheel diameter, radius, and width using canonical geometry
 * and legacy fallback rules.
 *
 * Precedence:
 * 1. Explicit `part.wheelDiameter` if finite and strictly positive (> 0).
 * 2. Canonical `CylinderGeometry` (`geometry.diameter` and `geometry.axialWidth`).
 *    - Rejects unsupported geometry shapes (e.g., `BoxGeometry`) as invalid for a wheel.
 * 3. Legacy `part.size[0]` (diameter) and `part.size[1]` (width) if `part.geometry` is undefined.
 */
export function resolveWheelDimensions(
  part: PartDimensionalSource & { readonly id?: string; readonly name?: string }
): WheelDimensionResolution {
  const partName = part.name ?? part.id ?? "Unknown Wheel";

  // 1. Explicit wheelDiameter
  if (isPositiveFinite(part.wheelDiameter)) {
    const widthM = isPositiveFinite(part.wheelWidth)
      ? part.wheelWidth
      : part.geometry?.shape === "cylinder" &&
          isPositiveFinite(part.geometry.axialWidth)
        ? part.geometry.axialWidth
        : part.size && isPositiveFinite(part.size[1])
          ? part.size[1]
          : undefined;

    return {
      isValid: true,
      diameterM: part.wheelDiameter,
      radiusM: part.wheelDiameter / 2,
      widthM,
      source: "explicit-wheel-diameter",
    };
  }

  // 2. Canonical geometry
  if (part.geometry) {
    if (part.geometry.shape === "cylinder") {
      const d = part.geometry.diameter;
      if (isPositiveFinite(d)) {
        const w = part.geometry.axialWidth;
        const widthM = isPositiveFinite(w) ? w : undefined;
        return {
          isValid: true,
          diameterM: d,
          radiusM: d / 2,
          widthM,
          source: "canonical-cylinder",
        };
      }
      return {
        isValid: false,
        diameterM: 0,
        radiusM: 0,
        source: "none",
        failureReason: "invalid-geometry",
        warning: `Component "${partName}" has cylinder geometry with invalid or non-positive diameter (${d}).`,
      };
    }

    // Geometry is not a cylinder (e.g. box) -> unsupported shape for wheel
    return {
      isValid: false,
      diameterM: 0,
      radiusM: 0,
      source: "none",
      failureReason: "unsupported-shape",
      warning: `Component "${partName}" has unsupported geometry shape "${part.geometry.shape}" for a wheel; cannot resolve diameter.`,
    };
  }

  // 3. Legacy size fallback (when geometry is undefined)
  if (part.size && Array.isArray(part.size)) {
    const d = part.size[0];
    if (isPositiveFinite(d)) {
      const w = part.size[1];
      const widthM = isPositiveFinite(w) ? w : undefined;
      return {
        isValid: true,
        diameterM: d,
        radiusM: d / 2,
        widthM,
        source: "legacy-size",
      };
    }

    if (typeof d === "number") {
      return {
        isValid: false,
        diameterM: 0,
        radiusM: 0,
        source: "none",
        failureReason: Number.isFinite(d) ? "non-positive" : "invalid-geometry",
        warning: `Component "${partName}" has invalid or non-positive legacy wheel size [${d}].`,
      };
    }
  }

  return {
    isValid: false,
    diameterM: 0,
    radiusM: 0,
    source: "none",
    failureReason: "missing-geometry",
    warning: `Component "${partName}" has missing or invalid wheel geometry.`,
  };
}

/**
 * Resolves wheel diameter in canonical meters, returning 0 if invalid.
 */
export function resolveWheelDiameter(
  part: PartDimensionalSource & { readonly id?: string; readonly name?: string }
): number {
  return resolveWheelDimensions(part).diameterM;
}

/**
 * Resolves wheel radius in canonical meters, returning 0 if invalid.
 */
export function resolveWheelRadius(
  part: PartDimensionalSource & { readonly id?: string; readonly name?: string }
): number {
  return resolveWheelDimensions(part).radiusM;
}

export const DEFAULT_TOP_PLATE_THICKNESS_M = 0.002;
export const MIN_TOP_PLATE_THICKNESS_M = 0.001;
export const MAX_TOP_PLATE_THICKNESS_M = 0.12;
export const TOP_PLATE_STANDOFF_GAP_M = 0.03;
export const TOP_PLATE_LENGTH_RATIO = 0.82;
export const TOP_PLATE_WIDTH_RATIO = 0.78;

export type ActiveDeckSupportKind =
  | "top-plate"
  | "solid-deck"
  | "frame-rails"
  | "imported-envelope";

export interface FoundationBoltDescriptor {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface FoundationStandoffDescriptor {
  readonly x: number;
  readonly z: number;
  readonly outerRadius: number;
  readonly height: number;
}

export interface FoundationEdgeRailDescriptor {
  readonly width: number;
  readonly height: number;
  readonly length: number;
  readonly zOffset: number;
}

export interface FoundationGeometryDescriptor {
  readonly topPlateSize: readonly [number, number, number];
  readonly topPlateRelativeY: number;
  readonly topPlateBoltRadius: number;
  readonly topPlateBolts: readonly FoundationBoltDescriptor[];
  readonly topPlateStandoffs: readonly FoundationStandoffDescriptor[];
  readonly topPlateStandoffX: number;
  readonly topPlateStandoffZ: number;
  readonly topPlateRibHeightM: number;
  readonly topPlateRibWidthM: number;
  readonly topPlateRibLengthM: number;
  readonly topPlateRibZOffset: number;
  readonly topPlateClearCeilingLocalY: number;
  readonly baseDeckBoltRadius: number;
  readonly baseDeckBolts: readonly FoundationBoltDescriptor[];
  readonly baseDeckEdgeRail: FoundationEdgeRailDescriptor;
  readonly hasProceduralMembers: boolean;
  readonly highestProceduralMemberTopLocalY: number | null;
}

export interface ActiveDeckSurfaceDescriptor {
  readonly deckWorldY: number;
  readonly deckLocalY: number;
  readonly halfSpanU: number;
  readonly halfSpanV: number;
  readonly boltPositions: readonly FoundationBoltDescriptor[];
  readonly supportKind: ActiveDeckSupportKind;
  readonly mountPointId: "foundation-top-center";
}

const SOLID_TOP_PROCEDURAL_ARCHITECTURES = new Set([
  "flat-plate",
  "sheet-metal-tray",
  "hybrid",
]);

const FRAMED_PROCEDURAL_ARCHITECTURES = new Set([
  "perimeter-frame",
  "t-slot-frame",
  "patterned-frame",
  "hybrid",
]);

function resolveProceduralFramedTopPlateLayout(
  foundation: Pick<
    FoundationConfig,
    "length" | "width" | "height" | "mode" | "procedural"
  >
): {
  readonly railW: number;
  readonly railH: number;
  readonly standoffX: number;
  readonly standoffZ: number;
  readonly plateLength: number;
  readonly plateWidth: number;
} | null {
  if (foundation.mode !== "procedural" || !foundation.procedural) return null;
  const cfg = foundation.procedural;
  if (!FRAMED_PROCEDURAL_ARCHITECTURES.has(cfg.architecture)) return null;
  const railH = Math.min(foundation.height, cfg.railHeight);
  const railW = cfg.railWidth;
  if (
    !Number.isFinite(railH) ||
    railH < 0.002 ||
    !Number.isFinite(railW) ||
    railW <= 0
  ) {
    return null;
  }
  const hasCorners =
    (cfg.includeLeftRail || cfg.includeRightRail) &&
    (cfg.includeFrontRail || cfg.includeRearRail);
  if (!hasCorners) return null;
  const halfL = foundation.length * 0.5;
  const halfW = foundation.width * 0.5;
  return {
    railW,
    railH,
    standoffX: Math.max(0.005, halfL - railW * 0.5),
    standoffZ: Math.max(0.005, halfW - railW * 0.5),
    plateLength: foundation.length,
    plateWidth: foundation.width,
  };
}

function computeLocalHalfExtentYForRotation(
  extents: readonly [number, number, number],
  rotation: readonly [number, number, number]
): number {
  const hx = extents[0] * 0.5;
  const hy = extents[1] * 0.5;
  const hz = extents[2] * 0.5;
  const [rx, ry, rz] = rotation;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const ae = cx * cz;
  const af = cx * sz;
  const be = sx * cz;
  const bf = sx * sz;
  const r10 = af + be * sy;
  const r11 = ae - bf * sy;
  const r12 = -sx * cy;
  return Math.abs(r10) * hx + Math.abs(r11) * hy + Math.abs(r12) * hz;
}

/** Clamps a user-supplied top-plate thickness in meters to valid physical bounds. */
export function clampTopPlateThicknessM(thicknessM?: number): number {
  if (!isPositiveFinite(thicknessM)) {
    return DEFAULT_TOP_PLATE_THICKNESS_M;
  }
  return Math.max(
    MIN_TOP_PLATE_THICKNESS_M,
    Math.min(MAX_TOP_PLATE_THICKNESS_M, thicknessM)
  );
}

/** Resolves effective top-plate thickness in meters independently of overall chassis height. */
export function resolveTopPlateThicknessM(
  foundation?: Pick<FoundationConfig, "topPlateThickness"> | null
): number {
  return clampTopPlateThicknessM(foundation?.topPlateThickness);
}

/** Canonical [length, thickness, width] dimensions for foundation-top-plate. */
export function getFoundationTopPlateSize(
  foundation: Pick<
    FoundationConfig,
    "length" | "width" | "height" | "topPlateThickness" | "mode" | "procedural"
  >
): [number, number, number] {
  const framedLayout = resolveProceduralFramedTopPlateLayout(foundation);
  if (framedLayout) {
    return [
      framedLayout.plateLength,
      resolveTopPlateThicknessM(foundation),
      framedLayout.plateWidth,
    ];
  }
  return [
    foundation.length * TOP_PLATE_LENGTH_RATIO,
    resolveTopPlateThicknessM(foundation),
    foundation.width * TOP_PLATE_WIDTH_RATIO,
  ];
}

/**
 * Shared visual, collision, and placement geometry descriptor for a robot foundation
 * (top plate, bolts, corner standoffs, base-deck edge rails, and procedural member top).
 */
export function getFoundationGeometryDescriptor(
  foundation: Pick<
    FoundationConfig,
    "length" | "width" | "height" | "rideHeightM" | "topPlateThickness" | "mode" | "procedural"
  >,
  structuralParts?: readonly RobotPart[]
): FoundationGeometryDescriptor {
  const safeChassisL = Math.max(0.02, foundation.length);
  const safeChassisH = Math.max(0.01, foundation.height);
  const safeChassisW = Math.max(0.02, foundation.width);
  const framedLayout = resolveProceduralFramedTopPlateLayout(foundation);
  const topPlateSize = getFoundationTopPlateSize(foundation);
  const safePlateL = Math.max(0.01, topPlateSize[0]);
  const safePlateW = Math.max(0.01, topPlateSize[2]);
  const topPlateRelativeY =
    foundation.height * 0.5 + TOP_PLATE_STANDOFF_GAP_M + topPlateSize[1] * 0.5;
  const topPlateRibHeightM = Math.max(
    0.0012,
    Math.min(0.006, TOP_PLATE_STANDOFF_GAP_M * 0.18, topPlateSize[1] * 1.6)
  );
  const topPlateRibWidthM = Math.max(0.003, Math.min(0.014, safePlateW * 0.04));
  const topPlateRibLengthM = safePlateL * 0.78;
  const topPlateRibZOffset = safePlateW * 0.175;
  const topPlateClearCeilingLocalY =
    foundation.height * 0.5 + TOP_PLATE_STANDOFF_GAP_M - topPlateRibHeightM;

  const topPlateBoltRadius = Math.min(
    0.01,
    safePlateL * 0.012,
    safePlateW * 0.018
  );
  const topPlateStandoffX = framedLayout
    ? framedLayout.standoffX
    : safePlateL * 0.42;
  const topPlateStandoffZ = framedLayout
    ? framedLayout.standoffZ
    : safePlateW * 0.4;
  const standoffOuterRadius = framedLayout
    ? Math.max(
        0.0026,
        Math.min(
          0.009,
          framedLayout.railW * 0.45,
          Math.min(safePlateL, safePlateW) * 0.028
        )
      )
    : Math.max(
        0.0026,
        Math.min(0.009, Math.min(safePlateL, safePlateW) * 0.028)
      );
  const cornerFractionX = safePlateL > 0 ? topPlateStandoffX / safePlateL : 0.42;
  const isCornerSupported = (xSide: -1 | 1, zSide: -1 | 1): boolean => {
    if (!framedLayout || !foundation.procedural) return true;
    const cfg = foundation.procedural;
    const hasXRail = xSide > 0 ? cfg.includeFrontRail : cfg.includeRearRail;
    const hasZRail = zSide > 0 ? cfg.includeLeftRail : cfg.includeRightRail;
    if (!hasXRail || !hasZRail) return false;
    if (structuralParts?.length) {
      const hasProcedural = structuralParts.some((m) =>
        Boolean(m.foundationMemberRole)
      );
      if (hasProcedural) {
        const railH = Math.min(foundation.height, cfg.railHeight);
        const needsPost = foundation.height > railH + 1e-4;
        if (needsPost && cfg.architecture !== "hybrid") {
          const key =
            xSide > 0
              ? zSide > 0
                ? "fl"
                : "fr"
              : zSide > 0
                ? "rl"
                : "rr";
          return structuralParts.some(
            (m) => m.id === `foundation-member-post-${key}`
          );
        }
      }
    }
    return true;
  };
  const topPlateStandoffs: FoundationStandoffDescriptor[] = (
    [-1, 1] as const
  ).flatMap((xSide) =>
    ([-1, 1] as const)
      .filter((zSide) => isCornerSupported(xSide, zSide))
      .map((zSide) => ({
        x: xSide * topPlateStandoffX,
        z: zSide * topPlateStandoffZ,
        outerRadius: standoffOuterRadius,
        height: TOP_PLATE_STANDOFF_GAP_M,
      }))
  );
  const topPlateBolts: FoundationBoltDescriptor[] = ([-1, 1] as const).flatMap(
    (zSide) =>
      ([
        -cornerFractionX,
        -cornerFractionX * 0.5,
        0,
        cornerFractionX * 0.5,
        cornerFractionX,
      ] as const)
        .filter((fraction) => {
          if (Math.abs(fraction) === cornerFractionX) {
            return isCornerSupported(fraction > 0 ? 1 : -1, zSide);
          }
          return true;
        })
        .map((fraction) => ({
          x: fraction * safePlateL,
          z: zSide * topPlateStandoffZ,
          radius: topPlateBoltRadius,
        }))
  );

  const edgeRailWidth = Math.min(0.04, safeChassisW * 0.048);
  const edgeRailHeight = Math.min(0.032, safeChassisH * 0.18);
  const baseDeckEdgeRail: FoundationEdgeRailDescriptor = {
    width: edgeRailWidth,
    height: edgeRailHeight,
    length: safeChassisL * 0.94,
    zOffset: safeChassisW * 0.5 - edgeRailWidth * 0.5,
  };
  const baseDeckBoltRadius = Math.min(
    0.012,
    safeChassisL * 0.012,
    safeChassisW * 0.018
  );
  const baseDeckBolts: FoundationBoltDescriptor[] = ([-1, 1] as const).flatMap(
    (xSide) =>
      ([-1, 1] as const).map((zSide) => ({
        x: xSide * safeChassisL * 0.42,
        z: zSide * safeChassisW * 0.35,
        radius: baseDeckBoltRadius,
      }))
  );

  const chassisCenterY =
    resolveFoundationRideHeightM(foundation) + foundation.height * 0.5;
  let hasProceduralMembers = false;
  let highestProceduralMemberTopLocalY: number | null = null;
  if (structuralParts?.length) {
    for (const member of structuralParts) {
      if (!member.foundationMemberRole) continue;
      hasProceduralMembers = true;
      const memberHalfY = computeLocalHalfExtentYForRotation(
        getPartBoxExtents(member),
        member.rotation ?? [0, 0, 0]
      );
      const memberTopLocalY = member.position[1] - chassisCenterY + memberHalfY;
      if (
        highestProceduralMemberTopLocalY === null ||
        memberTopLocalY > highestProceduralMemberTopLocalY
      ) {
        highestProceduralMemberTopLocalY = memberTopLocalY;
      }
    }
  }

  return {
    topPlateSize,
    topPlateRelativeY,
    topPlateBoltRadius,
    topPlateBolts,
    topPlateStandoffs,
    topPlateStandoffX,
    topPlateStandoffZ,
    topPlateRibHeightM,
    topPlateRibWidthM,
    topPlateRibLengthM,
    topPlateRibZOffset,
    topPlateClearCeilingLocalY,
    baseDeckBoltRadius,
    baseDeckBolts,
    baseDeckEdgeRail,
    hasProceduralMembers,
    highestProceduralMemberTopLocalY,
  };
}

/**
 * Single source of truth for the active upper mounting deck surface elevation,
 * usable X/Z half-spans, bolt keep-out positions, and support kind.
 */
export function resolveActiveDeckSurface(
  foundation: Pick<
    FoundationConfig,
    | "length"
    | "width"
    | "height"
    | "rideHeightM"
    | "includeTopPlate"
    | "topPlateThickness"
    | "mode"
    | "procedural"
  >,
  structuralParts?: readonly RobotPart[]
): ActiveDeckSurfaceDescriptor {
  const rideHeightM = resolveFoundationRideHeightM(foundation);
  const chassisCenterY = rideHeightM + foundation.height * 0.5;
  const descriptor = getFoundationGeometryDescriptor(foundation, structuralParts);

  if (foundation.mode === "imported") {
    const deckLocalY = foundation.height * 0.5;
    return {
      deckWorldY: chassisCenterY + deckLocalY,
      deckLocalY,
      halfSpanU: foundation.length * 0.5,
      halfSpanV: foundation.width * 0.5,
      boltPositions: [],
      supportKind: "imported-envelope",
      mountPointId: "foundation-top-center",
    };
  }

  if (foundation.includeTopPlate) {
    const deckLocalY =
      foundation.height * 0.5 +
      TOP_PLATE_STANDOFF_GAP_M +
      resolveTopPlateThicknessM(foundation);
    return {
      deckWorldY: chassisCenterY + deckLocalY,
      deckLocalY,
      halfSpanU: descriptor.topPlateSize[0] * 0.5,
      halfSpanV: descriptor.topPlateSize[2] * 0.5,
      boltPositions: descriptor.topPlateBolts,
      supportKind: "top-plate",
      mountPointId: "foundation-top-center",
    };
  }

  const isProcedural = foundation.mode === "procedural";
  const arch = foundation.procedural?.architecture;
  const supportKind: ActiveDeckSupportKind =
    isProcedural && (!arch || !SOLID_TOP_PROCEDURAL_ARCHITECTURES.has(arch))
      ? "frame-rails"
      : "solid-deck";
  const deckLocalY = Math.max(
    foundation.height * 0.5,
    descriptor.highestProceduralMemberTopLocalY ?? foundation.height * 0.5
  );

  return {
    deckWorldY: chassisCenterY + deckLocalY,
    deckLocalY,
    halfSpanU: foundation.length * 0.5,
    halfSpanV: foundation.width * 0.5,
    boltPositions: descriptor.hasProceduralMembers ? [] : descriptor.baseDeckBolts,
    supportKind,
    mountPointId: "foundation-top-center",
  };
}

/** Local position of foundation-top-plate relative to foundation-chassis center. */
export function getFoundationTopPlateRelativePosition(
  foundation: Pick<FoundationConfig, "height" | "topPlateThickness">
): [number, number, number] {
  const thickness = resolveTopPlateThicknessM(foundation);
  return [
    0,
    foundation.height * 0.5 + TOP_PLATE_STANDOFF_GAP_M + thickness * 0.5,
    0,
  ];
}

/** Vertical distance from chassis top surface to the active upper mounting deck surface. */
export function getFoundationTopSurfaceOffsetFromChassisTopM(
  foundation: Pick<FoundationConfig, "includeTopPlate" | "topPlateThickness">
): number {
  return foundation.includeTopPlate
    ? TOP_PLATE_STANDOFF_GAP_M + resolveTopPlateThicknessM(foundation)
    : 0;
}

export const DEFAULT_FOUNDATION_RIDE_HEIGHT_M = 0;
export const MIN_FOUNDATION_RIDE_HEIGHT_M = 0;
export const MAX_FOUNDATION_RIDE_HEIGHT_M = 0.6;

/** Clamps configured chassis vertical ride-height / ground clearance offset in meters. */
export function clampFoundationRideHeightM(rideHeightM?: number): number {
  if (!isPositiveFinite(rideHeightM)) {
    return DEFAULT_FOUNDATION_RIDE_HEIGHT_M;
  }
  return Math.max(
    MIN_FOUNDATION_RIDE_HEIGHT_M,
    Math.min(MAX_FOUNDATION_RIDE_HEIGHT_M, rideHeightM)
  );
}

/** Resolves effective chassis vertical ride height above Y = 0 in meters. */
export function resolveFoundationRideHeightM(
  foundation?: Pick<FoundationConfig, "rideHeightM"> | null
): number {
  return clampFoundationRideHeightM(foundation?.rideHeightM);
}

export interface DeckOverhangEvaluation {
  readonly overhangFraction: number;
  readonly cogOutsideDeck: boolean;
  readonly halfSpanU: number;
  readonly halfSpanV: number;
}

/**
 * Evaluates 2D footprint overhang fraction and center-of-geometry support against
 * the active deck surface bounds (chassis-proportional rather than fixed padding).
 */
export function evaluateDeckFootprintOverhang(params: {
  readonly part: PartDimensionalSource & {
    readonly position: readonly [number, number, number];
  };
  readonly foundation: Pick<
    FoundationConfig,
    | "length"
    | "width"
    | "height"
    | "rideHeightM"
    | "includeTopPlate"
    | "topPlateThickness"
    | "mode"
    | "procedural"
  >;
  readonly structuralParts?: readonly RobotPart[];
  readonly chassisCenter?: readonly [number, number, number];
}): DeckOverhangEvaluation {
  const { part, foundation, structuralParts, chassisCenter } = params;
  const activeDeck = resolveActiveDeckSurface(foundation, structuralParts);
  const halfU = activeDeck.halfSpanU;
  const halfV = activeDeck.halfSpanV;
  const [rotL, , rotW] = computeOrientedBoxExtents(
    getPartBoxExtents(part),
    part.rotation ?? [0, 0, 0]
  );
  const rotHalfX = Math.max(1e-4, rotL * 0.5);
  const rotHalfZ = Math.max(1e-4, rotW * 0.5);
  const relX = part.position[0] - (chassisCenter?.[0] ?? 0);
  const relZ = part.position[2] - (chassisCenter?.[2] ?? 0);
  const overlapX = Math.max(
    0,
    Math.min(relX + rotHalfX, halfU) - Math.max(relX - rotHalfX, -halfU)
  );
  const overlapZ = Math.max(
    0,
    Math.min(relZ + rotHalfZ, halfV) - Math.max(relZ - rotHalfZ, -halfV)
  );
  const footprintArea = Math.max(1e-9, 4 * rotHalfX * rotHalfZ);
  const overhangFraction = Math.max(
    0,
    Math.min(1, 1 - (overlapX * overlapZ) / footprintArea)
  );
  const cogOutsideDeck =
    Math.abs(relX) > halfU + 1e-4 || Math.abs(relZ) > halfV + 1e-4;
  return {
    overhangFraction,
    cogOutsideDeck,
    halfSpanU: halfU,
    halfSpanV: halfV,
  };
}

/** World Y elevation of the active foundation mounting deck surface. */
export function getFoundationTopSurfaceWorldY(
  foundation: Pick<
    FoundationConfig,
    "height" | "rideHeightM" | "includeTopPlate" | "topPlateThickness"
  > &
    Partial<Pick<FoundationConfig, "length" | "width" | "mode" | "procedural">>,
  structuralParts?: readonly RobotPart[]
): number {
  return resolveActiveDeckSurface(
    {
      ...foundation,
      length: foundation.length ?? 0.25,
      width: foundation.width ?? 0.2,
    },
    structuralParts
  ).deckWorldY;
}

/** Canonical [length, height, width] dimensions for foundation-front-cover. */
export function getFoundationFrontCoverSize(
  foundation: Pick<FoundationConfig, "width" | "height">
): [number, number, number] {
  return [0.12, foundation.height * 0.55, foundation.width * 0.9];
}

/** Local position of foundation-front-cover relative to foundation-chassis center. */
export function getFoundationFrontCoverRelativePosition(
  foundation: Pick<FoundationConfig, "length">
): [number, number, number] {
  return [foundation.length * 0.5 + 0.06, 0, 0];
}