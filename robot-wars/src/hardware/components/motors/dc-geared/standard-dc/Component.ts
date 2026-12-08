import type { HardwareComponentModule } from "../../../../contracts";
import { STANDARD_DC_ASSET_MANIFEST } from "./assets";
import { StandardDcGraphics } from "./Component.graphics";
import { standardDcLogic } from "./Component.logic";
import { standardDcSpecs } from "./Component.specs";

export const StandardDcComponent: HardwareComponentModule = {
  id: standardDcSpecs.id,
  name: standardDcSpecs.name,
  category: standardDcSpecs.category,
  subcategory: standardDcSpecs.subcategory,
  description: standardDcSpecs.description,
  specs: standardDcSpecs,
  Graphics: StandardDcGraphics,
  logic: standardDcLogic,
  assets: STANDARD_DC_ASSET_MANIFEST,
};
