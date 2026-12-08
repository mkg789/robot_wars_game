import type { HardwareComponentModule } from "../../../../contracts";
import { MOUNTING_BRACKET_ASSET_MANIFEST } from "./assets";
import { MountingBracketGraphics } from "./Component.graphics";
import { mountingBracketLogic } from "./Component.logic";
import { mountingBracketSpecs } from "./Component.specs";

export const MountingBracketComponent: HardwareComponentModule = {
  id: mountingBracketSpecs.id,
  name: mountingBracketSpecs.name,
  category: mountingBracketSpecs.category,
  subcategory: mountingBracketSpecs.subcategory,
  description: mountingBracketSpecs.description,
  specs: mountingBracketSpecs,
  Graphics: MountingBracketGraphics,
  logic: mountingBracketLogic,
  assets: MOUNTING_BRACKET_ASSET_MANIFEST,
};
