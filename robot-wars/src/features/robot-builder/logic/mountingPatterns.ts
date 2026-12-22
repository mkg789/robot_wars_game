import type {
  AttachmentInterface,
  FoundationMountingPatternType,
  MountingPatternConfig,
  MountingPatternOrientation,
  MountingPitchPreset,
} from "../types/robot.types";

/**
 * Selectable mounting pattern pitch presets in canonical SI meters.
 * Explicitly documented as user-configurable pattern presets, not universal hardware standards.
 */
export const MOUNTING_PITCH_PRESETS: readonly MountingPitchPreset[] = [
  {
    id: "pitch-10mm",
    label: "10 mm Pitch",
    pitchM: 0.01,
    note: "Configurable compact robotics grid preset (10 mm).",
  },
  {
    id: "pitch-15mm",
    label: "15 mm Pitch",
    pitchM: 0.015,
    note: "Configurable light-frame spacing preset (15 mm).",
  },
  {
    id: "pitch-20mm",
    label: "20 mm Pitch",
    pitchM: 0.02,
    note: "Configurable aluminum extrusion spacing preset (20 mm).",
  },
  {
    id: "pitch-25mm",
    label: "25 mm Pitch",
    pitchM: 0.025,
    note: "Configurable heavy structural spacing preset (25 mm).",
  },
  {
    id: "pitch-0.5in",
    label: "0.5 in (12.7 mm)",
    pitchM: 0.0127,
    note: "Configurable imperial hole-grid preset (0.5 inch = 12.7 mm).",
  },
];

export interface GeneratedMountingPoint {
  readonly id: string;
  readonly row: number;
  readonly col: number;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
}

export interface GeneratedMountingPatternResult {
  readonly isValid: boolean;
  readonly points: readonly GeneratedMountingPoint[];
  readonly totalLogicalCount: number;
  readonly wasPreviewCapped: boolean;
  readonly rows: number;
  readonly columns: number;
  readonly warnings: readonly string[];
  readonly errors: readonly string[];
}

const MAX_RENDERED_PATTERN_POINTS = 196;

/**
 * Maps a mounting face orientation to an XYZ Euler rotation that aims
 * the local +Y normal outward in canonical robot coordinates
 * (+X front, +Y up, +Z left, -Z right).
 */
export function getPatternOrientationEuler(
  orientation: MountingPatternOrientation
): readonly [number, number, number] {
  switch (orientation) {
    case "top":
      return [0, 0, 0];
    case "bottom":
      return [Math.PI, 0, 0];
    case "left":
      return [Math.PI / 2, 0, 0];
    case "right":
      return [-Math.PI / 2, 0, 0];
    case "front":
      return [0, 0, -Math.PI / 2];
    case "rear":
      return [0, 0, Math.PI / 2];
  }
}

/**
 * Rotates a local XZ pattern offset (u, 0, v) by the face orientation Euler XYZ
 * so non-top mounting patterns lie flush in the target face plane.
 */
function rotateLocalOffsetByOrientation(
  u: number,
  v: number,
  orientation: MountingPatternOrientation
): readonly [number, number, number] {
  switch (orientation) {
    case "top":
      return [u, 0, v];
    case "bottom":
      return [u, 0, -v];
    case "left":
      return [u, -v, 0];
    case "right":
      return [u, v, 0];
    case "front":
      return [0, -u, v];
    case "rear":
      return [0, u, v];
  }
}

function formatPitchMm(pitchM: number): string {
  const mm = pitchM * 1000;
  return Number.isInteger(Number(mm.toFixed(1)))
    ? `${mm.toFixed(0)}mm`
    : `${mm.toFixed(1)}mm`;
}

export function createDefaultMountingPattern(params: {
  id?: string;
  label?: string;
  lengthM: number;
  widthM: number;
  originY?: number;
  spacingM?: number;
  type?: FoundationMountingPatternType;
}): MountingPatternConfig {
  const spacing = params.spacingM ?? 0.1;
  return {
    id: params.id ?? "foundation-mounting-grid",
    label: params.label ?? "Deck Mounting Grid",
    enabled: true,
    type: params.type ?? "grid",
    origin: [0, params.originY ?? 0, 0],
    orientation: "top",
    spacingXM: spacing,
    spacingZM: spacing,
    boundsLengthM: Math.max(0.04, params.lengthM * 0.85),
    boundsWidthM: Math.max(0.04, params.widthM * 0.85),
    holeDiameterM: 0.008,
    provenance: {
      method: "estimated",
      basis: "Configurable Workshop mounting pattern preset (not a verified vendor spec)",
    },
  };
}

/**
 * Deterministically generates mounting pattern hole / anchor positions within configured bounds.
 * Caps rendered marker density cleanly so dense 10 mm grids never spawn thousands of meshes.
 */
export function generateMountingPatternPoints(
  pattern: MountingPatternConfig
): GeneratedMountingPatternResult {
  const warnings: string[] = [];
  const errors: string[] = [];

  if (!pattern.enabled) {
    return {
      isValid: true,
      points: [],
      totalLogicalCount: 0,
      wasPreviewCapped: false,
      rows: 0,
      columns: 0,
      warnings,
      errors,
    };
  }

  if (!pattern.origin.every(Number.isFinite)) {
    errors.push(`Mounting pattern "${pattern.label}" requires a finite origin.`);
  }

  if (
    !Number.isFinite(pattern.boundsLengthM) ||
    !Number.isFinite(pattern.boundsWidthM) ||
    pattern.boundsLengthM <= 0 ||
    pattern.boundsWidthM <= 0
  ) {
    errors.push(`Mounting pattern "${pattern.label}" requires positive finite bounds.`);
  }

  const requestedCols =
    typeof pattern.columns === "number" && Number.isFinite(pattern.columns)
      ? Math.floor(pattern.columns)
      : undefined;
  const requestedRows =
    typeof pattern.rows === "number" && Number.isFinite(pattern.rows)
      ? Math.floor(pattern.rows)
      : undefined;

  const isRowPattern = pattern.type === "linear" || pattern.type === "t-slot";
  const requiresSpacingZ =
    pattern.type === "grid" ||
    (isRowPattern && Math.max(1, requestedRows ?? 1) > 1);

  if (
    pattern.type !== "custom" &&
    (!Number.isFinite(pattern.spacingXM) ||
      pattern.spacingXM <= 0 ||
      (requiresSpacingZ &&
        (!Number.isFinite(pattern.spacingZM) || pattern.spacingZM <= 0)))
  ) {
    errors.push(`Mounting pattern "${pattern.label}" requires positive pitch spacing.`);
  }

  if (
    typeof pattern.holeDiameterM === "number" &&
    (!Number.isFinite(pattern.holeDiameterM) || pattern.holeDiameterM <= 0)
  ) {
    warnings.push(
      `Mounting pattern "${pattern.label}" has a non-positive or invalid hole diameter.`
    );
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      points: [],
      totalLogicalCount: 0,
      wasPreviewCapped: false,
      rows: 0,
      columns: 0,
      warnings,
      errors,
    };
  }

  const rotation = getPatternOrientationEuler(pattern.orientation);
  const points: GeneratedMountingPoint[] = [];

  if (pattern.type === "custom") {
    const customList = pattern.customPoints ?? [[0, 0]];
    const totalLogicalCount = customList.length;
    customList.forEach(([u, v], idx) => {
      if (!Number.isFinite(u) || !Number.isFinite(v)) {
        warnings.push(
          `Custom pattern hole #${idx + 1} has non-finite coordinates and was skipped.`
        );
        return;
      }
      if (
        Math.abs(u) > pattern.boundsLengthM * 0.5 + 1e-4 ||
        Math.abs(v) > pattern.boundsWidthM * 0.5 + 1e-4
      ) {
        warnings.push(
          `Custom pattern hole #${idx + 1} lies outside declared pattern bounds.`
        );
      }
      if (points.length < MAX_RENDERED_PATTERN_POINTS) {
        const [dx, dy, dz] = rotateLocalOffsetByOrientation(
          u,
          v,
          pattern.orientation
        );
        points.push({
          id: `${pattern.id}-pt-${idx}`,
          row: 0,
          col: idx,
          position: [
            pattern.origin[0] + dx,
            pattern.origin[1] + dy,
            pattern.origin[2] + dz,
          ],
          rotation,
        });
      }
    });
    return {
      isValid: true,
      points,
      totalLogicalCount,
      wasPreviewCapped: totalLogicalCount > MAX_RENDERED_PATTERN_POINTS,
      rows: 1,
      columns: totalLogicalCount,
      warnings: Array.from(new Set(warnings)),
      errors,
    };
  }

  const maxCols = Math.max(
    1,
    requestedCols ?? Math.floor(pattern.boundsLengthM / pattern.spacingXM) + 1
  );
  const maxRows = isRowPattern
    ? Math.max(1, requestedRows ?? 1)
    : Math.max(
        1,
        requestedRows ?? Math.floor(pattern.boundsWidthM / pattern.spacingZM) + 1
      );

  const spacingZ = Number.isFinite(pattern.spacingZM) ? pattern.spacingZM : 0;
  const actualSpanX = (maxCols - 1) * pattern.spacingXM;
  const actualSpanZ = (maxRows - 1) * spacingZ;
  if (
    actualSpanX > pattern.boundsLengthM + 1e-4 ||
    actualSpanZ > pattern.boundsWidthM + 1e-4
  ) {
    warnings.push(
      `Pattern span (${actualSpanX.toFixed(2)} × ${actualSpanZ.toFixed(2)} m) exceeds host surface bounds.`
    );
  }

  const totalLogicalCount = maxRows * maxCols;
  let rowStride = 1;
  let colStride = 1;
  if (totalLogicalCount > MAX_RENDERED_PATTERN_POINTS) {
    if (maxRows <= 2) {
      colStride = Math.ceil(totalLogicalCount / MAX_RENDERED_PATTERN_POINTS);
    } else if (maxCols <= 2) {
      rowStride = Math.ceil(totalLogicalCount / MAX_RENDERED_PATTERN_POINTS);
    } else {
      const uniformStride = Math.ceil(
        Math.sqrt(totalLogicalCount / MAX_RENDERED_PATTERN_POINTS)
      );
      rowStride = uniformStride;
      colStride = uniformStride;
    }
  }

  if (rowStride > 1 || colStride > 1) {
    const stepLabel =
      rowStride === colStride
        ? `every ${colStride}× step`
        : `every ${rowStride}× row / ${colStride}× col step`;
    warnings.push(
      `High-density pattern (${totalLogicalCount} holes) preview-sampled at ${stepLabel} to preserve viewport performance.`
    );
  }

  const startU = -actualSpanX * 0.5;
  const startV = -actualSpanZ * 0.5;

  for (let r = 0; r < maxRows; r += rowStride) {
    for (let c = 0; c < maxCols; c += colStride) {
      if (points.length >= MAX_RENDERED_PATTERN_POINTS) break;
      const u = startU + c * pattern.spacingXM;
      const v = startV + r * spacingZ;
      const [dx, dy, dz] = rotateLocalOffsetByOrientation(
        u,
        v,
        pattern.orientation
      );
      points.push({
        id: `${pattern.id}-r${r}-c${c}`,
        row: r,
        col: c,
        position: [
          pattern.origin[0] + dx,
          pattern.origin[1] + dy,
          pattern.origin[2] + dz,
        ],
        rotation,
      });
    }
  }

  return {
    isValid: true,
    points,
    totalLogicalCount,
    wasPreviewCapped: rowStride > 1 || colStride > 1,
    rows: maxRows,
    columns: maxCols,
    warnings: Array.from(new Set(warnings)),
    errors,
  };
}

/**
 * Exposes the primary center anchor interface for mounting pattern compatibility.
 */
export function patternToAttachmentInterfaces(
  pattern: MountingPatternConfig
): AttachmentInterface[] {
  const result = generateMountingPatternPoints(pattern);
  if (!result.isValid || result.points.length === 0) return [];

  const pitchLabel =
    result.rows > 1 &&
    Number.isFinite(pattern.spacingZM) &&
    Math.abs(pattern.spacingXM - pattern.spacingZM) > 1e-6
      ? `${formatPitchMm(pattern.spacingXM)}×${formatPitchMm(pattern.spacingZM)}`
      : formatPitchMm(pattern.spacingXM);

  return [
    {
      id: `${pattern.id}-primary`,
      label: `${pattern.label} (${result.rows}×${result.columns} @ ${pitchLabel})`,
      kind: pattern.type === "t-slot" ? "rail-slot" : "plate-mount",
      position: [...pattern.origin],
      rotation: [...getPatternOrientationEuler(pattern.orientation)],
      compatibleWith: [
        "plate-mount",
        "bracket-face",
        "rail-slot",
        "generic-structural",
        "motor-mount",
      ],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: pattern.boundsLengthM,
        maxWidthM: pattern.boundsWidthM,
      },
      provenance: pattern.provenance ?? {
        method: "estimated",
        basis: "Generated from configurable mounting pattern",
      },
      interfaceCategory: "pattern",
      mountingPattern: {
        ...pattern,
        origin: [...pattern.origin] as [number, number, number],
      },
    },
  ];
}