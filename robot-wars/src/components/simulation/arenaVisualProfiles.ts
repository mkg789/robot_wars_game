import type { ArenaSurfaceZone } from "../../features/simulation/types/arena.types";

export type ArenaVisualProfileId =
  | "rd-hangar"
  | "kinetic-forge"
  | "outdoor-proving-ground";

export type CanonicalSurfaceVisualKind =
  | "steel"
  | "concrete"
  | "asphalt"
  | "wood"
  | "rubber-high-grip"
  | "low-grip";

export interface SurfaceMaterialVisualPreset {
  readonly baseColor: string;
  readonly accentColor: string;
  readonly borderColor: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly opacity: number;
}

export interface ArenaVisualProfile {
  readonly id: ArenaVisualProfileId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly isOutdoor: boolean;
  readonly backgroundColor: string;
  readonly fogColor: string;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly hemisphereSkyColor: string;
  readonly hemisphereGroundColor: string;
  readonly hemisphereIntensity: number;
  readonly ambientIntensity: number;
  readonly keyLightColor: string;
  readonly keyLightIntensity: number;
  readonly keyLightPosition: readonly [number, number, number];
  readonly fillLightColor: string;
  readonly fillLightIntensity: number;
  readonly fillLightPosition: readonly [number, number, number];
  readonly accentLightColor: string;
  readonly accentLightIntensity: number;
  readonly environmentIntensity: number;
  readonly lightformerPrimaryColor: string;
  readonly lightformerSecondaryColor: string;
  readonly lightformerFloorColor: string;
  readonly surroundingDeckColor: string;
  readonly surroundingDeckAccentColor: string;
  readonly surroundingDeckRoughness: number;
  readonly surroundingDeckMetalness: number;
  readonly curbColor: string;
  readonly hazardStripeA: string;
  readonly hazardStripeB: string;
  readonly perimeterTrimEmissiveColor: string;
  readonly perimeterTrimEmissiveIntensity: number;
  readonly gridCellColor: string;
  readonly gridSectionColor: string;
  readonly forwardStripColor: string;
  readonly kickplateColor: string;
  readonly columnSteelColor: string;
  readonly topBeamColor: string;
  readonly polycarbonateTint: string;
  readonly polycarbonateTransmission: number;
  readonly polycarbonateOpacity: number;
  readonly polycarbonateRoughness: number;
  readonly barrierBodyColor: string;
  readonly barrierCapColor: string;
  readonly barrierCapEmissiveColor: string;
  readonly roomWallColor: string;
  readonly roomTrimColor: string;
  readonly trussSteelColor: string;
  readonly propAccentColor: string;
  readonly surfaces: Readonly<
    Record<CanonicalSurfaceVisualKind, SurfaceMaterialVisualPreset>
  >;
}

export const DEFAULT_ARENA_VISUAL_PROFILE_ID: ArenaVisualProfileId =
  "rd-hangar";

export const ARENA_VISUAL_PROFILES: Readonly<
  Record<ArenaVisualProfileId, ArenaVisualProfile>
> = {
  "rd-hangar": {
    id: "rd-hangar",
    label: "R&D Hangar",
    shortLabel: "R&D Hangar",
    description:
      "Bright steel-framed robotics R&D bay with clerestory daylight, overhead bridge crane, and perimeter workbenches.",
    isOutdoor: false,
    backgroundColor: "#1d2633",
    fogColor: "#243040",
    fogNear: 26,
    fogFar: 68,
    hemisphereSkyColor: "#eef6ff",
    hemisphereGroundColor: "#334155",
    hemisphereIntensity: 0.92,
    ambientIntensity: 0.44,
    keyLightColor: "#fff8ed",
    keyLightIntensity: 1.75,
    keyLightPosition: [9, 14, 7],
    fillLightColor: "#bfdbfe",
    fillLightIntensity: 0.65,
    fillLightPosition: [-10, 7, -8],
    accentLightColor: "#e0f2fe",
    accentLightIntensity: 0.7,
    environmentIntensity: 0.85,
    lightformerPrimaryColor: "#f8fafc",
    lightformerSecondaryColor: "#bae6fd",
    lightformerFloorColor: "#334155",
    surroundingDeckColor: "#394452",
    surroundingDeckAccentColor: "#2b3542",
    surroundingDeckRoughness: 0.78,
    surroundingDeckMetalness: 0.14,
    curbColor: "#475569",
    hazardStripeA: "#f59e0b",
    hazardStripeB: "#1e293b",
    perimeterTrimEmissiveColor: "#0ea5e9",
    perimeterTrimEmissiveIntensity: 0.18,
    gridCellColor: "#3b4c61",
    gridSectionColor: "#586e88",
    forwardStripColor: "#f59e0b",
    kickplateColor: "#334155",
    columnSteelColor: "#475569",
    topBeamColor: "#64748b",
    polycarbonateTint: "#dbeafe",
    polycarbonateTransmission: 0.55,
    polycarbonateOpacity: 0.24,
    polycarbonateRoughness: 0.14,
    barrierBodyColor: "#56687d",
    barrierCapColor: "#f59e0b",
    barrierCapEmissiveColor: "#78350f",
    roomWallColor: "#424f61",
    roomTrimColor: "#64748b",
    trussSteelColor: "#5b6b80",
    propAccentColor: "#dc2626",
    surfaces: {
      steel: {
        baseColor: "#2c3849",
        accentColor: "#3d4d63",
        borderColor: "#64748b",
        roughness: 0.52,
        metalness: 0.58,
        opacity: 1,
      },
      concrete: {
        baseColor: "#64748b",
        accentColor: "#526073",
        borderColor: "#94a3b8",
        roughness: 0.86,
        metalness: 0.08,
        opacity: 0.92,
      },
      asphalt: {
        baseColor: "#2d343f",
        accentColor: "#222830",
        borderColor: "#64748b",
        roughness: 0.92,
        metalness: 0.06,
        opacity: 0.95,
      },
      wood: {
        baseColor: "#854d0e",
        accentColor: "#713f12",
        borderColor: "#d97706",
        roughness: 0.72,
        metalness: 0.05,
        opacity: 0.92,
      },
      "rubber-high-grip": {
        baseColor: "#14532d",
        accentColor: "#166534",
        borderColor: "#22c55e",
        roughness: 0.88,
        metalness: 0.04,
        opacity: 0.92,
      },
      "low-grip": {
        baseColor: "#38bdf8",
        accentColor: "#7dd3fc",
        borderColor: "#7dd3fc",
        roughness: 0.14,
        metalness: 0.2,
        opacity: 0.78,
      },
    },
  },
  "kinetic-forge": {
    id: "kinetic-forge",
    label: "Kinetic Forge",
    shortLabel: "Kinetic Forge",
    description:
      "High-contrast combat test hall with focused overhead spotlighting, warm amber pit bays, and an observation catwalk.",
    isOutdoor: false,
    backgroundColor: "#0a0d12",
    fogColor: "#0d1118",
    fogNear: 20,
    fogFar: 56,
    hemisphereSkyColor: "#94a3b8",
    hemisphereGroundColor: "#0f172a",
    hemisphereIntensity: 0.48,
    ambientIntensity: 0.26,
    keyLightColor: "#ffedd5",
    keyLightIntensity: 2.1,
    keyLightPosition: [6, 13, 5],
    fillLightColor: "#38bdf8",
    fillLightIntensity: 0.45,
    fillLightPosition: [-9, 6, -7],
    accentLightColor: "#f59e0b",
    accentLightIntensity: 1.4,
    environmentIntensity: 0.72,
    lightformerPrimaryColor: "#fde68a",
    lightformerSecondaryColor: "#38bdf8",
    lightformerFloorColor: "#181d26",
    surroundingDeckColor: "#141820",
    surroundingDeckAccentColor: "#0e1218",
    surroundingDeckRoughness: 0.68,
    surroundingDeckMetalness: 0.26,
    curbColor: "#1e2430",
    hazardStripeA: "#f59e0b",
    hazardStripeB: "#0f172a",
    perimeterTrimEmissiveColor: "#f59e0b",
    perimeterTrimEmissiveIntensity: 0.85,
    gridCellColor: "#26303d",
    gridSectionColor: "#3f4f63",
    forwardStripColor: "#fb923c",
    kickplateColor: "#1e242e",
    columnSteelColor: "#2a323f",
    topBeamColor: "#374151",
    polycarbonateTint: "#e2e8f0",
    polycarbonateTransmission: 0.62,
    polycarbonateOpacity: 0.22,
    polycarbonateRoughness: 0.1,
    barrierBodyColor: "#343e4d",
    barrierCapColor: "#f59e0b",
    barrierCapEmissiveColor: "#92400e",
    roomWallColor: "#171c25",
    roomTrimColor: "#f59e0b",
    trussSteelColor: "#272f3b",
    propAccentColor: "#f59e0b",
    surfaces: {
      steel: {
        baseColor: "#1b222d",
        accentColor: "#273140",
        borderColor: "#475569",
        roughness: 0.44,
        metalness: 0.68,
        opacity: 1,
      },
      concrete: {
        baseColor: "#475569",
        accentColor: "#334155",
        borderColor: "#64748b",
        roughness: 0.82,
        metalness: 0.1,
        opacity: 0.94,
      },
      asphalt: {
        baseColor: "#1e232b",
        accentColor: "#15191f",
        borderColor: "#475569",
        roughness: 0.9,
        metalness: 0.08,
        opacity: 0.96,
      },
      wood: {
        baseColor: "#78350f",
        accentColor: "#5c270b",
        borderColor: "#f59e0b",
        roughness: 0.68,
        metalness: 0.06,
        opacity: 0.94,
      },
      "rubber-high-grip": {
        baseColor: "#14532d",
        accentColor: "#0f3f22",
        borderColor: "#4ade80",
        roughness: 0.86,
        metalness: 0.05,
        opacity: 0.92,
      },
      "low-grip": {
        baseColor: "#0284c7",
        accentColor: "#38bdf8",
        borderColor: "#38bdf8",
        roughness: 0.1,
        metalness: 0.28,
        opacity: 0.76,
      },
    },
  },
  "outdoor-proving-ground": {
    id: "outdoor-proving-ground",
    label: "Proving Ground",
    shortLabel: "Proving Ground",
    description:
      "Open concrete test slab with painted range markings, jersey barriers, floodlight towers, and container control booth.",
    isOutdoor: true,
    backgroundColor: "#6e88a3",
    fogColor: "#7b93ab",
    fogNear: 30,
    fogFar: 82,
    hemisphereSkyColor: "#e0f2fe",
    hemisphereGroundColor: "#52525b",
    hemisphereIntensity: 1.05,
    ambientIntensity: 0.42,
    keyLightColor: "#fffbeb",
    keyLightIntensity: 2.0,
    keyLightPosition: [14, 18, 9],
    fillLightColor: "#bae6fd",
    fillLightIntensity: 0.55,
    fillLightPosition: [-12, 9, -9],
    accentLightColor: "#fef3c7",
    accentLightIntensity: 0.45,
    environmentIntensity: 0.9,
    lightformerPrimaryColor: "#fffbeb",
    lightformerSecondaryColor: "#7dd3fc",
    lightformerFloorColor: "#64748b",
    surroundingDeckColor: "#6f7782",
    surroundingDeckAccentColor: "#5b626c",
    surroundingDeckRoughness: 0.92,
    surroundingDeckMetalness: 0.04,
    curbColor: "#8b929c",
    hazardStripeA: "#eab308",
    hazardStripeB: "#27272a",
    perimeterTrimEmissiveColor: "#facc15",
    perimeterTrimEmissiveIntensity: 0.08,
    gridCellColor: "#475569",
    gridSectionColor: "#64748b",
    forwardStripColor: "#eab308",
    kickplateColor: "#4b5563",
    columnSteelColor: "#52525b",
    topBeamColor: "#71717a",
    polycarbonateTint: "#f1f5f9",
    polycarbonateTransmission: 0.58,
    polycarbonateOpacity: 0.22,
    polycarbonateRoughness: 0.16,
    barrierBodyColor: "#6b7280",
    barrierCapColor: "#eab308",
    barrierCapEmissiveColor: "#713f12",
    roomWallColor: "#4b5563",
    roomTrimColor: "#eab308",
    trussSteelColor: "#64748b",
    propAccentColor: "#0f766e",
    surfaces: {
      steel: {
        baseColor: "#374151",
        accentColor: "#4b5563",
        borderColor: "#9ca3af",
        roughness: 0.56,
        metalness: 0.52,
        opacity: 1,
      },
      concrete: {
        baseColor: "#838b96",
        accentColor: "#6f7782",
        borderColor: "#cbd5e1",
        roughness: 0.92,
        metalness: 0.04,
        opacity: 0.95,
      },
      asphalt: {
        baseColor: "#353941",
        accentColor: "#282b31",
        borderColor: "#94a3b8",
        roughness: 0.94,
        metalness: 0.04,
        opacity: 0.96,
      },
      wood: {
        baseColor: "#925c24",
        accentColor: "#784819",
        borderColor: "#f59e0b",
        roughness: 0.78,
        metalness: 0.03,
        opacity: 0.94,
      },
      "rubber-high-grip": {
        baseColor: "#166534",
        accentColor: "#15803d",
        borderColor: "#4ade80",
        roughness: 0.9,
        metalness: 0.03,
        opacity: 0.94,
      },
      "low-grip": {
        baseColor: "#38bdf8",
        accentColor: "#bae6fd",
        borderColor: "#e0f2fe",
        roughness: 0.12,
        metalness: 0.18,
        opacity: 0.76,
      },
    },
  },
};

export const ARENA_VISUAL_PROFILE_LIST: readonly ArenaVisualProfile[] = [
  ARENA_VISUAL_PROFILES["rd-hangar"],
  ARENA_VISUAL_PROFILES["kinetic-forge"],
  ARENA_VISUAL_PROFILES["outdoor-proving-ground"],
];

export function resolveArenaVisualProfile(
  profileId?: string | null
): ArenaVisualProfile {
  if (profileId && profileId in ARENA_VISUAL_PROFILES) {
    return ARENA_VISUAL_PROFILES[profileId as ArenaVisualProfileId];
  }
  return ARENA_VISUAL_PROFILES[DEFAULT_ARENA_VISUAL_PROFILE_ID];
}

export function normalizeSurfaceVisualKind(
  surfaceRef: ArenaSurfaceZone["surface"]
): CanonicalSurfaceVisualKind {
  const raw = typeof surfaceRef === "string" ? surfaceRef : surfaceRef.id;
  switch (raw) {
    case "concrete":
    case "asphalt":
    case "wood":
    case "rubber-high-grip":
    case "low-grip":
      return raw;
    default:
      return "steel";
  }
}
