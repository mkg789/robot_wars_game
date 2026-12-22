import type {
  CanonicalMaterialId,
  ImportedMaterialId,
  StructuralMaterialId,
  StructuralProfileKind,
  StructuralSectionProperties,
} from "../types/foundation.types";
import type { StructuralMaterialType } from "../types/engineering.types";

export interface CanonicalMaterialProfile {
  readonly id: CanonicalMaterialId;
  readonly name: string;
  readonly shortName: string;
  readonly densityKgM3?: number;
  readonly yieldStrengthPa?: number;
  readonly colorHex?: string;
  readonly engineeringMaterialType?: StructuralMaterialType;
  readonly structuralPreset?: boolean;
  readonly importedPreset?: boolean;
  readonly importedName?: string;
  readonly importedNote?: string;
  readonly notes: string;
}

export interface StructuralMaterialDefinition {
  readonly id: StructuralMaterialId;
  readonly name: string;
  readonly shortName: string;
  /** Engineering mass density in canonical SI kg/m³ */
  readonly densityKgM3: number;
  /** Nominal tensile yield strength in Pascals (N/m²) */
  readonly yieldStrengthPa: number;
  readonly colorHex: string;
  readonly engineeringMaterialType: StructuralMaterialType;
  readonly notes: string;
}

export interface ImportedMaterialPreset {
  readonly id: ImportedMaterialId;
  readonly name: string;
  readonly densityKgM3?: number;
  readonly note: string;
}

export const DEFAULT_STRUCTURAL_MATERIAL_ID: StructuralMaterialId = "aluminum-6061";
export const DEFAULT_WALL_THICKNESS_M = 0.001;
export const MIN_WALL_THICKNESS_M = 0.001;
export const MAX_WALL_THICKNESS_M = 0.04;

export const CANONICAL_MATERIAL_PROFILES: readonly CanonicalMaterialProfile[] = [
  {
    id: "unknown",
    name: "Unknown Material",
    shortName: "Unknown",
    importedPreset: true,
    importedName: "Unknown Material",
    importedNote: "Material unspecified; volumetric density estimation disabled.",
    notes: "Material unspecified.",
  },
  {
    id: "aluminum-6061",
    name: "Aluminum (6061-T6)",
    shortName: "Aluminum 6061",
    densityKgM3: 2700,
    yieldStrengthPa: 276e6,
    colorHex: "#94a3b8",
    engineeringMaterialType: "aluminum-6061-t6",
    structuralPreset: true,
    importedPreset: true,
    importedName: "Aluminum (6061 nominal)",
    importedNote:
      "Nominal solid aluminum density (~2700 kg/m³); hollow pockets affect accuracy.",
    notes: "Standard structural 6061-T6 aluminum alloy (2700 kg/m³).",
  },
  {
    id: "steel-mild",
    name: "Mild Steel (A36)",
    shortName: "Mild Steel",
    densityKgM3: 7850,
    yieldStrengthPa: 250e6,
    colorHex: "#64748b",
    engineeringMaterialType: "steel-mild",
    structuralPreset: true,
    importedPreset: true,
    importedName: "Mild Steel (nominal)",
    importedNote: "Nominal carbon steel density (~7850 kg/m³).",
    notes: "Carbon structural steel (7850 kg/m³); high stiffness and armor toughness.",
  },
  {
    id: "hdpe",
    name: "HDPE Polymer",
    shortName: "HDPE",
    densityKgM3: 955,
    yieldStrengthPa: 26e6,
    colorHex: "#334155",
    engineeringMaterialType: "uhmw-pe",
    structuralPreset: true,
    notes: "Lightweight impact-resistant high-density polyethylene (955 kg/m³).",
  },
  {
    id: "abs-plastic",
    name: "ABS Plastic",
    shortName: "ABS",
    densityKgM3: 1040,
    yieldStrengthPa: 40e6,
    engineeringMaterialType: "abs",
    importedPreset: true,
    importedName: "ABS Plastic (solid nominal)",
    importedNote:
      "Solid ABS density (~1040 kg/m³); 3D-printed infill reduces effective density.",
    notes: "Nominal solid ABS thermoplastic (1040 kg/m³).",
  },
  {
    id: "pla-plastic",
    name: "PLA Plastic",
    shortName: "PLA",
    densityKgM3: 1240,
    yieldStrengthPa: 50e6,
    engineeringMaterialType: "pla",
    importedPreset: true,
    importedName: "PLA Plastic (solid nominal)",
    importedNote:
      "Solid PLA density (~1240 kg/m³); 3D-printed infill reduces effective density.",
    notes: "Nominal solid PLA filament (1240 kg/m³).",
  },
  {
    id: "carbon-composite",
    name: "Carbon Composite",
    shortName: "CFRP",
    densityKgM3: 1600,
    yieldStrengthPa: 600e6,
    engineeringMaterialType: "carbon-fiber",
    importedPreset: true,
    importedName: "Carbon Composite (nominal)",
    importedNote: "Nominal CFRP laminate density (~1600 kg/m³).",
    notes: "Nominal carbon-fiber composite laminate (1600 kg/m³).",
  },
  {
    id: "custom",
    name: "Custom Density",
    shortName: "Custom",
    densityKgM3: 2700,
    importedPreset: true,
    importedName: "Custom Density",
    importedNote: "User-defined bulk density assumption.",
    notes: "User-defined bulk density assumption.",
  },
];

const CANONICAL_MATERIAL_ID_SET = new Set<string>(
  CANONICAL_MATERIAL_PROFILES.map((m) => m.id)
);

export const STRUCTURAL_MATERIAL_PRESETS: readonly StructuralMaterialDefinition[] =
  CANONICAL_MATERIAL_PROFILES.filter(
    (
      m
    ): m is CanonicalMaterialProfile & {
      id: StructuralMaterialId;
      densityKgM3: number;
      yieldStrengthPa: number;
      colorHex: string;
      engineeringMaterialType: StructuralMaterialType;
    } => Boolean(m.structuralPreset)
  ).map((m) => ({
    id: m.id,
    name: m.name,
    shortName: m.shortName,
    densityKgM3: m.densityKgM3,
    yieldStrengthPa: m.yieldStrengthPa,
    colorHex: m.colorHex,
    engineeringMaterialType: m.engineeringMaterialType,
    notes: m.notes,
  }));

export const IMPORTED_MATERIAL_PRESETS: readonly ImportedMaterialPreset[] =
  CANONICAL_MATERIAL_PROFILES.filter(
    (m): m is CanonicalMaterialProfile & { id: ImportedMaterialId } =>
      Boolean(m.importedPreset)
  ).map((m) => ({
    id: m.id,
    name: m.importedName ?? m.name,
    densityKgM3: m.densityKgM3,
    note: m.importedNote ?? m.notes,
  }));

export function normalizeCanonicalMaterialId(
  materialId?: string | null
): CanonicalMaterialId {
  switch (materialId) {
    case "aluminum-6061-t6":
      return "aluminum-6061";
    case "uhmw-pe":
      return "hdpe";
    case "abs":
      return "abs-plastic";
    case "pla":
      return "pla-plastic";
    case "carbon-fiber":
      return "carbon-composite";
    default:
      if (materialId && CANONICAL_MATERIAL_ID_SET.has(materialId)) {
        return materialId as CanonicalMaterialId;
      }
      return DEFAULT_STRUCTURAL_MATERIAL_ID;
  }
}

export type CanonicalStructuralProfileId =
  StructuralSectionProperties["canonicalProfile"];

export interface StructuralProfileDefinition {
  readonly id: CanonicalStructuralProfileId;
  readonly name: string;
  readonly shortName: string;
  readonly hasWallThickness: boolean;
  readonly description: string;
}

export const STRUCTURAL_PROFILE_DEFINITIONS: readonly StructuralProfileDefinition[] = [
  {
    id: "hollow-square-tube",
    name: "Hollow Square Tube",
    shortName: "Square Tube",
    hasWallThickness: true,
    description: "Closed box-section square tube (Area = Outer − Inner).",
  },
  {
    id: "hollow-rectangular-tube",
    name: "Hollow Rectangular Tube",
    shortName: "Rect. Tube",
    hasWallThickness: true,
    description: "Closed box-section rectangular tube (Area = Outer − Inner).",
  },
  {
    id: "t-slot",
    name: "T-Slot Aluminum Extrusion",
    shortName: "T-Slot",
    hasWallThickness: true,
    description: "Modular slotted extrusion profile with core bore and T-slots.",
  },
  {
    id: "c-channel",
    name: "C-Channel",
    shortName: "C-Channel",
    hasWallThickness: true,
    description: "Open C-channel profile with web and two return flanges.",
  },
  {
    id: "solid-rectangular-bar",
    name: "Solid Rectangular Bar",
    shortName: "Solid Bar",
    hasWallThickness: false,
    description: "Solid rectangular stock bar (Area = Width × Height).",
  },
  {
    id: "flat-plate",
    name: "Flat Plate",
    shortName: "Flat Plate",
    hasWallThickness: false,
    description: "Planar sheet/plate member (Volume = L × W × thickness).",
  },
];

export const RAIL_PROFILE_OPTION_LABELS: Readonly<
  Record<CanonicalStructuralProfileId, string>
> = {
  "hollow-square-tube": "Hollow Square Tube",
  "hollow-rectangular-tube": "Hollow Rectangular Tube",
  "t-slot": "T-Slot Aluminum Extrusion",
  "c-channel": "C-Channel",
  "solid-rectangular-bar": "Solid Rectangular Bar",
  "flat-plate": "Flat Plate",
};

/** Maps legacy profile identifiers cleanly to canonical structural profile IDs. */
export function normalizeStructuralProfileId(
  profile?: StructuralProfileKind | string | null
): CanonicalStructuralProfileId {
  switch (profile) {
    case "square-tube":
    case "hollow-square-tube":
      return "hollow-square-tube";
    case "hollow-rectangular-tube":
      return "hollow-rectangular-tube";
    case "c-channel":
      return "c-channel";
    case "t-slot":
      return "t-slot";
    case "flat-plate":
      return "flat-plate";
    case "flat-bar":
    case "solid-rectangular-bar":
      return "solid-rectangular-bar";
    default:
      return "hollow-square-tube";
  }
}

export function profileUsesWallThickness(
  profile?: StructuralProfileKind | string | null
): boolean {
  const canonical = normalizeStructuralProfileId(profile);
  return (
    STRUCTURAL_PROFILE_DEFINITIONS.find((d) => d.id === canonical)
      ?.hasWallThickness ?? false
  );
}

export function resolveStructuralMaterial(
  materialId?: StructuralMaterialId | string | null
): StructuralMaterialDefinition {
  const normalized = normalizeCanonicalMaterialId(materialId);
  return (
    STRUCTURAL_MATERIAL_PRESETS.find((m) => m.id === normalized) ??
    STRUCTURAL_MATERIAL_PRESETS.find(
      (m) => m.id === DEFAULT_STRUCTURAL_MATERIAL_ID
    ) ??
    STRUCTURAL_MATERIAL_PRESETS[0]
  );
}

export function clampWallThicknessM(wallThicknessM?: number): number {
  if (
    typeof wallThicknessM !== "number" ||
    !Number.isFinite(wallThicknessM) ||
    wallThicknessM <= 0
  ) {
    return DEFAULT_WALL_THICKNESS_M;
  }
  return Math.max(
    MIN_WALL_THICKNESS_M,
    Math.min(MAX_WALL_THICKNESS_M, wallThicknessM)
  );
}

function mapPrincipalInertiaToCartesian(params: {
  readonly extrusionAxis: "x" | "y" | "z";
  readonly iAxial: number;
  readonly iTransverseVertical: number;
  readonly iTransverseLateral: number;
}): [number, number, number] {
  const { extrusionAxis, iAxial, iTransverseVertical, iTransverseLateral } =
    params;
  if (extrusionAxis === "x") {
    return [iAxial, iTransverseVertical, iTransverseLateral];
  }
  if (extrusionAxis === "z") {
    return [iTransverseLateral, iTransverseVertical, iAxial];
  }
  return [iTransverseLateral, iAxial, iTransverseVertical];
}

/**
 * Computes SI cross-sectional area, volume, mass, and centroidal principal moments of inertia
 * for a structural member from its outer Cartesian extents, extrusion axis, material, and profile.
 */
export function calculateStructuralSectionProperties(params: {
  readonly size: readonly [number, number, number];
  readonly extrusionAxis?: "x" | "y" | "z";
  readonly materialId?: StructuralMaterialId | null;
  readonly profile?: StructuralProfileKind | null;
  readonly wallThicknessM?: number;
  /**
   * Remaining solid fill fraction in (0, 1] for cutout-relieved solid bars/plates
   * (e.g. 0.88 = 12% cutout / 88% solid, 0.78 = 22% weight-relief, 1 = solid).
   * Ignored for hollow/channel/t-slot profiles. Values outside (0, 1] default to 1.
   */
  readonly cutoutAreaFactor?: number;
}): StructuralSectionProperties {
  const [lx, hy, wz] = params.size;
  const safeX = Math.max(1e-4, Number.isFinite(lx) ? lx : 0.01);
  const safeY = Math.max(1e-4, Number.isFinite(hy) ? hy : 0.01);
  const safeZ = Math.max(1e-4, Number.isFinite(wz) ? wz : 0.01);

  const extrusionAxis = params.extrusionAxis ?? "x";
  const material = resolveStructuralMaterial(params.materialId);
  const canonicalProfile = normalizeStructuralProfileId(params.profile);

  // Extract axial span length and transverse cross-section dimensions (width B, height H)
  let spanLengthM: number;
  let sectionWidthM: number;
  let sectionHeightM: number;
  if (extrusionAxis === "x") {
    spanLengthM = safeX;
    sectionHeightM = safeY;
    sectionWidthM = safeZ;
  } else if (extrusionAxis === "z") {
    spanLengthM = safeZ;
    sectionHeightM = safeY;
    sectionWidthM = safeX;
  } else {
    spanLengthM = safeY;
    sectionWidthM = safeX;
    sectionHeightM = safeZ;
  }

  const outerAreaM2 = sectionWidthM * sectionHeightM;
  const requestedWallM = profileUsesWallThickness(canonicalProfile)
    ? clampWallThicknessM(params.wallThicknessM)
    : 0;
  const areaFactor =
    typeof params.cutoutAreaFactor === "number" &&
    Number.isFinite(params.cutoutAreaFactor) &&
    params.cutoutAreaFactor > 0 &&
    params.cutoutAreaFactor <= 1
      ? params.cutoutAreaFactor
      : 1;

  let innerVoidAreaM2: number;
  let crossSectionAreaM2: number;
  let effectiveWallThicknessM = requestedWallM;
  let iAxial: number;
  let iTransverseVertical: number;
  let iTransverseLateral: number;

  const solidInertia = (mass: number) => {
    const L = spanLengthM;
    const B = sectionWidthM;
    const H = sectionHeightM;
    return {
      axial: (mass * (H * H + B * B)) / 12,
      vert: (mass * (L * L + B * B)) / 12,
      lat: (mass * (L * L + H * H)) / 12,
    };
  };

  if (
    canonicalProfile === "hollow-square-tube" ||
    canonicalProfile === "hollow-rectangular-tube"
  ) {
    const maxWall = Math.min(sectionWidthM, sectionHeightM) * 0.5;
    effectiveWallThicknessM = Math.min(requestedWallM, maxWall);
    const innerW = Math.max(0, sectionWidthM - 2 * effectiveWallThicknessM);
    const innerH = Math.max(0, sectionHeightM - 2 * effectiveWallThicknessM);
    innerVoidAreaM2 = innerW * innerH;
    crossSectionAreaM2 = Math.max(1e-9, outerAreaM2 - innerVoidAreaM2);

    const outerMass = material.densityKgM3 * spanLengthM * outerAreaM2;
    const innerMass = material.densityKgM3 * spanLengthM * innerVoidAreaM2;
    const L = spanLengthM;
    const B = sectionWidthM;
    const H = sectionHeightM;
    // Exact outer cuboid minus concentric inner void cuboid
    iAxial =
      (outerMass * (H * H + B * B) - innerMass * (innerH * innerH + innerW * innerW)) /
      12;
    iTransverseVertical =
      (outerMass * (L * L + B * B) - innerMass * (L * L + innerW * innerW)) / 12;
    iTransverseLateral =
      (outerMass * (L * L + H * H) - innerMass * (L * L + innerH * innerH)) / 12;
  } else if (canonicalProfile === "c-channel") {
    const maxWall = Math.min(sectionWidthM, sectionHeightM * 0.5);
    effectiveWallThicknessM = Math.min(requestedWallM, maxWall);
    const voidW = Math.max(0, sectionWidthM - effectiveWallThicknessM);
    const voidH = Math.max(0, sectionHeightM - 2 * effectiveWallThicknessM);
    innerVoidAreaM2 = voidW * voidH;
    crossSectionAreaM2 = Math.max(1e-9, outerAreaM2 - innerVoidAreaM2);

    const outerMass = material.densityKgM3 * spanLengthM * outerAreaM2;
    const innerMass = material.densityKgM3 * spanLengthM * innerVoidAreaM2;
    const netMass = Math.max(1e-9, outerMass - innerMass);
    const L = spanLengthM;
    const B = sectionWidthM;
    const H = sectionHeightM;
    // Open pocket center sits at +t/2 along width B from outer center; shift to net C-channel CoM
    const voidOffsetB = effectiveWallThicknessM * 0.5;
    const netCentroidShiftB = (-innerMass * voidOffsetB) / netMass;
    const iOuterB = (outerMass * B * B) / 12 + outerMass * netCentroidShiftB * netCentroidShiftB;
    const dVoidB = voidOffsetB - netCentroidShiftB;
    const iVoidB = (innerMass * voidW * voidW) / 12 + innerMass * dVoidB * dVoidB;
    const iAboutVertB = Math.max(1e-9, iOuterB - iVoidB);
    const iAboutLatH = Math.max(
      1e-9,
      (outerMass * H * H - innerMass * voidH * voidH) / 12
    );

    iAxial = iAboutVertB + iAboutLatH;
    iTransverseVertical = (netMass * L * L) / 12 + iAboutVertB;
    iTransverseLateral = (netMass * L * L) / 12 + iAboutLatH;
  } else if (canonicalProfile === "t-slot") {
    // Simplified T-slot extrusion model: outer envelope minus 4 side T-grooves & central bore.
    // Inertia uses a uniform-mass solid-cuboid approximation for the remaining net mass.
    const minDim = Math.min(sectionWidthM, sectionHeightM);
    effectiveWallThicknessM = Math.min(requestedWallM, minDim * 0.45);
    const coreBoreArea = Math.PI * Math.pow(minDim * 0.14, 2);
    const grooveDepth = Math.max(0, minDim * 0.28 - effectiveWallThicknessM * 0.5);
    const grooveMouth = minDim * 0.24;
    const fourGroovesArea = 4 * grooveDepth * grooveMouth;
    innerVoidAreaM2 = Math.min(outerAreaM2 * 0.62, coreBoreArea + fourGroovesArea);
    crossSectionAreaM2 = Math.max(outerAreaM2 * 0.38, outerAreaM2 - innerVoidAreaM2);
    innerVoidAreaM2 = outerAreaM2 - crossSectionAreaM2;

    const mass = material.densityKgM3 * spanLengthM * crossSectionAreaM2;
    const approxSolid = solidInertia(mass);
    iAxial = approxSolid.axial;
    iTransverseVertical = approxSolid.vert;
    iTransverseLateral = approxSolid.lat;
  } else {
    // Solid rectangular bar or flat plate (with optional fill factor for cutout relief)
    crossSectionAreaM2 = Math.max(1e-9, outerAreaM2 * areaFactor);
    innerVoidAreaM2 = Math.max(0, outerAreaM2 - crossSectionAreaM2);
    const mass = material.densityKgM3 * spanLengthM * crossSectionAreaM2;
    const s = solidInertia(mass);
    iAxial = s.axial;
    iTransverseVertical = s.vert;
    iTransverseLateral = s.lat;
  }

  const volumeM3 = crossSectionAreaM2 * spanLengthM;
  const massKg = Math.max(1e-4, volumeM3 * material.densityKgM3);
  const localInertiaKgM2 = mapPrincipalInertiaToCartesian({
    extrusionAxis,
    iAxial: Math.max(1e-9, iAxial),
    iTransverseVertical: Math.max(1e-9, iTransverseVertical),
    iTransverseLateral: Math.max(1e-9, iTransverseLateral),
  });

  return {
    materialId: material.id,
    materialName: material.name,
    densityKgM3: material.densityKgM3,
    profile: params.profile ?? canonicalProfile,
    canonicalProfile,
    spanLengthM,
    sectionWidthM,
    sectionHeightM,
    wallThicknessM: effectiveWallThicknessM,
    outerAreaM2,
    innerVoidAreaM2,
    crossSectionAreaM2,
    volumeM3,
    massKg,
    localInertiaKgM2,
  };
}