import type {
  FoundationModel,
  ProvenanceMeta,
  RobotPart,
  StructuralDefinition,
  StructuralEngineeringSpec,
  StructuralMaterialSpecs,
} from "../../types/robot.types";
import {
  getFoundationModels,
  getStructuralCatalogue,
  hardwareRegistry,
} from "../../../../hardware";
import { mergeFieldProvenance } from "./shared";

/**
 * Resolves a structural, armor, or chassis engineering specification.
 *
 * Catalogue resolution strictly matches explicit structural/foundation IDs
 * (`structuralCatalogueId`, `foundationModelId`, or `part.id`), never display names.
 */
export function resolveStructuralEngineeringSpec(
  part: RobotPart,
  catalogueStructural?: FoundationModel | StructuralDefinition | null
): StructuralEngineeringSpec {
  const structuralById = part.structuralCatalogueId
    ? getStructuralCatalogue().find((s) => s.id === part.structuralCatalogueId)
    : undefined;

  const foundationLookupId = part.foundationModelId ?? part.id;
  const foundationById = getFoundationModels().find(
    (f) => f.id === foundationLookupId
  );

  const regMod = hardwareRegistry.resolveForPart(part);

  const catItem = catalogueStructural ?? structuralById ?? foundationById;

  const runtimeSpec =
    part.engineeringSpec?.category === "structural"
      ? part.engineeringSpec
      : undefined;

  const regSpec =
    regMod?.specs.engineeringSpec?.category === "structural"
      ? regMod.specs.engineeringSpec
      : regMod?.specs.foundationProfile?.engineeringSpec;

  const catSpec = catItem?.engineeringSpec ?? regSpec;

  const inferRole = (): StructuralEngineeringSpec["role"] => {
    if (runtimeSpec?.role) return runtimeSpec.role;
    if (catSpec?.role) return catSpec.role;
    switch (part.type) {
      case "Armor Plate":
        return "armor-plate";
      case "Structural Block":
        return "chassis-frame";
      case "Front Bumper":
        return "protective-bumper";
      default:
        return undefined;
    }
  };

  const role = inferRole();

  const material: StructuralMaterialSpecs | undefined =
    runtimeSpec?.material ?? catSpec?.material;

  const inferPlateThickness = (): number | undefined => {
    if (runtimeSpec?.plateThicknessM !== undefined) {
      return runtimeSpec.plateThicknessM;
    }
    if (catSpec?.plateThicknessM !== undefined) {
      return catSpec.plateThicknessM;
    }
    if (part.type === "Armor Plate") {
      if (part.geometry?.shape === "box") {
        return Math.min(
          part.geometry.length,
          part.geometry.height,
          part.geometry.width
        );
      }
      if (part.size) {
        return Math.min(part.size[0], part.size[1], part.size[2]);
      }
    }
    return undefined;
  };

  const plateThicknessM = inferPlateThickness();
  const mounting = runtimeSpec?.mounting ?? catSpec?.mounting;
  const fieldProvenance = mergeFieldProvenance(
    catSpec?.fieldProvenance,
    runtimeSpec?.fieldProvenance
  );

  const generalProvenance: ProvenanceMeta =
    runtimeSpec?.generalProvenance ??
    catSpec?.generalProvenance ??
    (part.type === "Armor Plate" ||
    part.type === "Structural Block" ||
    part.type === "Front Bumper"
      ? {
          method: "estimated",
          basis: "Inferred from structural component type and geometry extents",
          notes: "Material properties remain unassigned until explicitly specified",
        }
      : {
          method: "unknown",
          notes: "No structural engineering data available",
        });

  return {
    category: "structural",
    ...(role && { role }),
    ...(material && { material }),
    ...(plateThicknessM !== undefined && { plateThicknessM }),
    ...(mounting && { mounting }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}
