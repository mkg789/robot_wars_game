import type { HardwareComponentModule } from "../../../../contracts";
import { SMALL_DC_ASSET_MANIFEST } from "./assets";
import { SmallDcGraphics } from "./Component.graphics";
import { smallDcLogic } from "./Component.logic";
import { smallDcSpecs } from "./Component.specs";

export const SmallDcComponent: HardwareComponentModule = {
  id: smallDcSpecs.id,
  name: smallDcSpecs.name,
  category: smallDcSpecs.category,
  subcategory: smallDcSpecs.subcategory,
  description: smallDcSpecs.description,
  specs: smallDcSpecs,
  Graphics: SmallDcGraphics,
  logic: smallDcLogic,
  assets: SMALL_DC_ASSET_MANIFEST,
};
