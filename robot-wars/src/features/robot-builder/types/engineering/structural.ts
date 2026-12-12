import type { MountingInterface } from "./interfaces";
import type { FieldProvenanceMap, ProvenanceMeta } from "./provenance";

export type StructuralMaterialType =
  | "aluminum-6061-t6"
  | "aluminum-7075-t6"
  | "steel-mild"
  | "steel-hardox-450"
  | "titanium-grade-5"
  | "polycarbonate"
  | "uhmw-pe"
  | "abs"
  | "pla"
  | "carbon-fiber"
  | "pla-3d-print"
  | "petg-3d-print"
  | "nylon-cf";

/**
 * Material physical properties and structural strength ratings.
 */
export type StructuralMaterialSpecs = {
  readonly material?: StructuralMaterialType;
  /** Material mass density in kg/m³ (e.g. 2700 for aluminum, 7850 for steel, 1200 for polycarbonate) */
  readonly densityKgM3?: number;
  /** Tensile yield strength in Pascals (N/m², e.g. 276e6 for 6061-T6 aluminum) */
  readonly yieldStrengthPa?: number;
  /** Ultimate tensile strength in Pascals (N/m²) */
  readonly ultimateStrengthPa?: number;
  /** Armor hardness rating (e.g. 'Brinell 450', 'Rockwell C45') */
  readonly hardness?: string;
  readonly provenance?: ProvenanceMeta;
};

/**
 * Complete engineering specification for a structural component (chassis, armor plate, cover, bumper).
 */
export type StructuralEngineeringSpec = {
  readonly category: "structural";
  readonly material?: StructuralMaterialSpecs;
  /** Nominal plate or wall thickness in canonical meters (e.g. 0.003 for 3mm armor) */
  readonly plateThicknessM?: number;
  /** Structural role within the assembly */
  readonly role?:
    | "chassis-frame"
    | "armor-plate"
    | "bulkhead"
    | "protective-bumper"
    | "standoff";
  readonly mounting?: MountingInterface;
  readonly fieldProvenance?: FieldProvenanceMap;
  readonly generalProvenance?: ProvenanceMeta;
};
