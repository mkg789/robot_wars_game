import type { HardwareComponentModule } from "../../../../contracts";
import { CROSSBAR_ASSET_MANIFEST } from "./assets";
import { CrossbarGraphics } from "./Component.graphics";
import { crossbarLogic } from "./Component.logic";
import { crossbarSpecs } from "./Component.specs";

export const CrossbarComponent: HardwareComponentModule = {
  id: crossbarSpecs.id,
  name: crossbarSpecs.name,
  category: crossbarSpecs.category,
  subcategory: crossbarSpecs.subcategory,
  description: crossbarSpecs.description,
  specs: crossbarSpecs,
  Graphics: CrossbarGraphics,
  logic: crossbarLogic,
  assets: CROSSBAR_ASSET_MANIFEST,
};
