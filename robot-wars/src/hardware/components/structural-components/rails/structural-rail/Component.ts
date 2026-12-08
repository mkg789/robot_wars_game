import type { HardwareComponentModule } from "../../../../contracts";
import { STRUCTURAL_RAIL_ASSET_MANIFEST } from "./assets";
import { StructuralRailGraphics } from "./Component.graphics";
import { structuralRailLogic } from "./Component.logic";
import { structuralRailSpecs } from "./Component.specs";

export const StructuralRailComponent: HardwareComponentModule = {
  id: structuralRailSpecs.id,
  name: structuralRailSpecs.name,
  category: structuralRailSpecs.category,
  subcategory: structuralRailSpecs.subcategory,
  description: structuralRailSpecs.description,
  specs: structuralRailSpecs,
  Graphics: StructuralRailGraphics,
  logic: structuralRailLogic,
  assets: STRUCTURAL_RAIL_ASSET_MANIFEST,
};
