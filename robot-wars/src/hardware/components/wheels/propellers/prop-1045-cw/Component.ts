import type { HardwareComponentModule } from "../../../../contracts";
import { PROP_1045_CW_ASSET_MANIFEST } from "./assets";
import { Prop1045CwGraphics } from "./Component.graphics";
import { prop1045CwLogic } from "./Component.logic";
import { prop1045CwSpecs } from "./Component.specs";

export const Prop1045CwComponent: HardwareComponentModule = {
  id: prop1045CwSpecs.id,
  name: prop1045CwSpecs.name,
  category: prop1045CwSpecs.category,
  subcategory: prop1045CwSpecs.subcategory,
  description: prop1045CwSpecs.description,
  specs: prop1045CwSpecs,
  Graphics: Prop1045CwGraphics,
  logic: prop1045CwLogic,
  assets: PROP_1045_CW_ASSET_MANIFEST,
};
