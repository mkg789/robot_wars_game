import type { HardwareComponentModule } from "../../../../contracts";
import { L_BRACKET_ASSET_MANIFEST } from "./assets";
import { LBracketGraphics } from "./Component.graphics";
import { lBracketLogic } from "./Component.logic";
import { lBracketSpecs } from "./Component.specs";

export const LBracketComponent: HardwareComponentModule = {
  id: lBracketSpecs.id,
  name: lBracketSpecs.name,
  category: lBracketSpecs.category,
  subcategory: lBracketSpecs.subcategory,
  description: lBracketSpecs.description,
  specs: lBracketSpecs,
  Graphics: LBracketGraphics,
  logic: lBracketLogic,
  assets: L_BRACKET_ASSET_MANIFEST,
};
