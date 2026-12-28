import type { ProvenanceMeta } from "./engineering.types";
import type { StructuralMaterialType } from "./engineering/structural";

export type RobotArchetype = "rover" | "multirotor";

export type FoundationWorkflowMode = "procedural" | "imported";

export type ProceduralFoundationArchitectureId =
  | "flat-plate"
  | "perimeter-frame"
  | "t-slot-frame"
  | "patterned-frame"
  | "sheet-metal-tray"
  | "hybrid"
  | "quad-x";

export interface MultirotorFrameConfig {
  /** Diagonal motor-to-motor wheelbase in meters (default 0.45 m for F450-class quad-X). */
  readonly wheelbaseM?: number;
  /** Arm beam width in meters (default 0.022 m). */
  readonly armWidthM?: number;
  /** Arm beam thickness/height in meters (default 0.008 m). */
  readonly armThicknessM?: number;
  /** Emit lightweight landing skids under the center plate / arms so ground contact sits at Y = 0. */
  readonly includeLandingSkids?: boolean;
  /** Landing skid height below the bottom plate in meters (default 0.045 m). */
  readonly landingSkidHeightM?: number;
  /** Expected propeller radius for clearance checks and reference disks in meters (default 0.127 m = 10" prop). */
  readonly propClearanceRadiusM?: number;
  /** Flight-controller stack bolt pattern spacing in millimeters (default 30.5 mm; 20 mm also common). */
  readonly stackPatternMm?: 30.5 | 20;
}

export type StructuralMaterialId =
  | "aluminum-6061"
  | "steel-mild"
  | "hdpe";

export type ImportedMaterialId =
  | "aluminum-6061"
  | "steel-mild"
  | "abs-plastic"
  | "pla-plastic"
  | "carbon-composite"
  | "custom"
  | "unknown";

export type CanonicalMaterialId =
  | StructuralMaterialId
  | ImportedMaterialId
  | StructuralMaterialType;

export type StructuralProfileKind =
  | "solid-rectangular-bar"
  | "hollow-square-tube"
  | "hollow-rectangular-tube"
  | "c-channel"
  | "t-slot"
  | "flat-plate"
  // Legacy profile IDs preserved for saved project backwards compatibility:
  | "square-tube"
  | "flat-bar";

export type RailProfileKind = StructuralProfileKind;

export interface StructuralSectionProperties {
  readonly materialId: StructuralMaterialId;
  readonly materialName: string;
  readonly densityKgM3: number;
  readonly profile: StructuralProfileKind;
  readonly canonicalProfile:
    | "solid-rectangular-bar"
    | "hollow-square-tube"
    | "hollow-rectangular-tube"
    | "c-channel"
    | "t-slot"
    | "flat-plate";
  readonly spanLengthM: number;
  readonly sectionWidthM: number;
  readonly sectionHeightM: number;
  readonly wallThicknessM: number;
  readonly outerAreaM2: number;
  readonly innerVoidAreaM2: number;
  readonly crossSectionAreaM2: number;
  readonly volumeM3: number;
  readonly massKg: number;
  readonly localInertiaKgM2: readonly [number, number, number];
}

export type CutoutStyle = "none" | "weight-relief" | "center-bay";

export type FoundationMountingPatternType = "grid" | "linear" | "t-slot" | "custom";

export type MountingPatternOrientation = "top" | "bottom" | "left" | "right" | "front" | "rear";

export interface MountingPitchPreset {
  readonly id: string;
  readonly label: string;
  readonly pitchM: number;
  readonly note: string;
}

export interface MountingPatternConfig {
  readonly id: string;
  readonly label: string;
  readonly enabled: boolean;
  readonly type: FoundationMountingPatternType;
  readonly origin: readonly [number, number, number];
  readonly orientation: MountingPatternOrientation;
  /** Spacing along primary longitudinal axis (+X or local U) in meters */
  readonly spacingXM: number;
  /** Spacing along secondary lateral axis (+Z or local V) in meters */
  readonly spacingZM: number;
  readonly rows?: number;
  readonly columns?: number;
  /** Usable pattern boundary in meters around origin */
  readonly boundsLengthM: number;
  readonly boundsWidthM: number;
  readonly holeDiameterM: number;
  readonly customPoints?: ReadonlyArray<readonly [number, number]>;
  readonly provenance?: ProvenanceMeta;
}

export interface SheetMetalFlangeConfig {
  readonly front: boolean;
  readonly rear: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly heightM: number;
  readonly thicknessM: number;
}

export interface ProceduralFoundationConfig {
  readonly architecture: ProceduralFoundationArchitectureId;
  readonly materialId?: StructuralMaterialId;
  readonly length: number;
  readonly width: number;
  readonly height: number;
  /** Base plate / tray thickness in meters */
  readonly thickness: number;
  readonly railProfile: RailProfileKind;
  readonly railWidth: number;
  readonly railHeight: number;
  /** Wall thickness for hollow / channel / extrusion sections in meters */
  readonly wallThicknessM?: number;
  readonly includeFrontRail: boolean;
  readonly includeRearRail: boolean;
  readonly includeLeftRail: boolean;
  readonly includeRightRail: boolean;
  readonly crossmemberCount: number;
  readonly crossmemberWidth: number;
  readonly crossmemberHeight: number;
  readonly flanges: SheetMetalFlangeConfig;
  readonly cutoutStyle: CutoutStyle;
  readonly includeCornerBrackets: boolean;
  readonly includeJoiningPlates: boolean;
  readonly includeReinforcementRibs: boolean;
  readonly mountingPatterns: readonly MountingPatternConfig[];
  readonly multirotor?: MultirotorFrameConfig;
}

export type StlLengthUnit = "mm" | "cm" | "m" | "in";

export type ImportedMassMode = "user" | "estimated-density" | "unknown";
export type ImportedPropertyMode = "user" | "calculated" | "unknown";

export type CustomCollisionMode =
  | "bounding-box"
  | "single-box"
  | "multi-box"
  | "convex-approx";

export interface CustomCollisionBox {
  readonly id: string;
  readonly center: readonly [number, number, number];
  readonly size: readonly [number, number, number];
}

export interface CustomCollisionConfig {
  readonly mode: CustomCollisionMode;
  readonly boxes: readonly CustomCollisionBox[];
  readonly envelopeSize: readonly [number, number, number];
  readonly envelopeCenter: readonly [number, number, number];
  readonly planarFootprint: {
    readonly lengthM: number;
    readonly widthM: number;
  };
  readonly isEstimated: boolean;
  readonly notes?: string;
}

export interface MeshAssetInspection {
  readonly fileName: string;
  readonly format: "binary" | "ascii";
  readonly triangleCount: number;
  readonly vertexCount: number;
  readonly degenerateTriangleCount: number;
  readonly openEdgeCount: number;
  readonly nonManifoldEdgeCount: number;
  readonly isClosedManifold: boolean;
  readonly isValidGeometry: boolean;
  readonly rawBoundsMin: readonly [number, number, number];
  readonly rawBoundsMax: readonly [number, number, number];
  readonly rawDimensions: readonly [number, number, number];
  readonly rawCentroid: readonly [number, number, number];
  /** Signed volume in raw STL coordinate cubed units when closed & consistent */
  readonly rawSignedVolume: number;
  readonly warnings: readonly string[];
  readonly errors: readonly string[];
}

export interface FoundationMeshTransform {
  readonly unit: StlLengthUnit;
  readonly unitConfirmed: boolean;
  readonly scaleMode: "uniform" | "non-uniform";
  readonly uniformScale: number;
  readonly nonUniformScale: readonly [number, number, number];
  /** Rotation offset in Euler XYZ radians to map CAD axes into +X front, +Y up, +Z left */
  readonly orientationRotation: readonly [number, number, number];
  /** Translation offset applied in meters */
  readonly positionOffset: readonly [number, number, number];
}

type ImportedEngineeringBase = {
  readonly materialId: ImportedMaterialId;
  readonly materialName: string;
  readonly materialDensityKgM3?: number;
  readonly centerOfMassMode: ImportedPropertyMode;
  readonly centerOfMassLocal?: readonly [number, number, number];
  readonly inertiaMode: ImportedPropertyMode;
  readonly inertiaKgM2?: readonly [number, number, number];
  readonly provenance: ProvenanceMeta;
};

export type ImportedEngineeringProperties =
  | (ImportedEngineeringBase & {
      readonly massMode: "user";
      readonly massKg?: number;
    })
  | (ImportedEngineeringBase & {
      readonly massMode: "estimated-density";
      readonly massKg?: number;
    })
  | (ImportedEngineeringBase & {
      readonly massMode: "unknown";
      readonly massKg?: undefined;
    });

export interface ImportedFoundationConfig {
  readonly assetId: string;
  readonly fileName: string;
  readonly inspection: MeshAssetInspection;
  readonly transform: FoundationMeshTransform;
  readonly engineering: ImportedEngineeringProperties;
  readonly collision: CustomCollisionConfig;
}

export type FoundationMemberRole =
  | "rail"
  | "crossmember"
  | "plate"
  | "flange"
  | "bracket"
  | "rib"
  | "arm"
  | "skid"
  | "motor-pad"
  | "custom-mesh";
