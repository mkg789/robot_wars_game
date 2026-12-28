import type { HardwareComponentModule } from "../../../../contracts";
import { PROP_1045_CCW_ASSET_MANIFEST } from "./assets";
import { Prop1045CcwGraphics } from "./Component.graphics";
import { prop1045CcwLogic } from "./Component.logic";
import { prop1045CcwSpecs } from "./Component.specs";

export const Prop1045CcwComponent: HardwareComponentModule = {
  id: prop1045CcwSpecs.id,
  name: prop1045CcwSpecs.name,
  category: prop1045CcwSpecs.category,
  subcategory: prop1045CcwSpecs.subcategory,
  description: prop1045CcwSpecs.description,
  specs: prop1045CcwSpecs,
  Graphics: Prop1045CcwGraphics,
  logic: prop1045CcwLogic,
  assets: PROP_1045_CCW_ASSET_MANIFEST,
};
