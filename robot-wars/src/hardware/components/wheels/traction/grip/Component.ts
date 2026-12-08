import type { HardwareComponentModule } from "../../../../contracts";
import { GRIP_ASSET_MANIFEST } from "./assets";
import { GripGraphics } from "./Component.graphics";
import { gripLogic } from "./Component.logic";
import { gripSpecs } from "./Component.specs";

export const GripComponent: HardwareComponentModule = {
  id: gripSpecs.id,
  name: gripSpecs.name,
  category: gripSpecs.category,
  subcategory: gripSpecs.subcategory,
  description: gripSpecs.description,
  specs: gripSpecs,
  Graphics: GripGraphics,
  logic: gripLogic,
  assets: GRIP_ASSET_MANIFEST,
};
