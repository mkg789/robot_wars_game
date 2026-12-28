import type { HardwareComponentModule } from "../../../../contracts";
import { PROP_5045_CCW_ASSET_MANIFEST } from "./assets";
import { Prop5045CcwGraphics } from "./Component.graphics";
import { prop5045CcwLogic } from "./Component.logic";
import { prop5045CcwSpecs } from "./Component.specs";

export const Prop5045CcwComponent: HardwareComponentModule = {
  id: prop5045CcwSpecs.id,
  name: prop5045CcwSpecs.name,
  category: prop5045CcwSpecs.category,
  subcategory: prop5045CcwSpecs.subcategory,
  description: prop5045CcwSpecs.description,
  specs: prop5045CcwSpecs,
  Graphics: Prop5045CcwGraphics,
  logic: prop5045CcwLogic,
  assets: PROP_5045_CCW_ASSET_MANIFEST,
};
