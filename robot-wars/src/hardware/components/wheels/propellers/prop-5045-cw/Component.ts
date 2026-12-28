import type { HardwareComponentModule } from "../../../../contracts";
import { PROP_5045_CW_ASSET_MANIFEST } from "./assets";
import { Prop5045CwGraphics } from "./Component.graphics";
import { prop5045CwLogic } from "./Component.logic";
import { prop5045CwSpecs } from "./Component.specs";

export const Prop5045CwComponent: HardwareComponentModule = {
  id: prop5045CwSpecs.id,
  name: prop5045CwSpecs.name,
  category: prop5045CwSpecs.category,
  subcategory: prop5045CwSpecs.subcategory,
  description: prop5045CwSpecs.description,
  specs: prop5045CwSpecs,
  Graphics: Prop5045CwGraphics,
  logic: prop5045CwLogic,
  assets: PROP_5045_CW_ASSET_MANIFEST,
};
