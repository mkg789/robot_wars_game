import type { HardwareComponentModule } from "../../../../contracts";
import { SPACER_ASSET_MANIFEST } from "./assets";
import { SpacerGraphics } from "./Component.graphics";
import { spacerLogic } from "./Component.logic";
import { spacerSpecs } from "./Component.specs";

export const SpacerComponent: HardwareComponentModule = {
  id: spacerSpecs.id,
  name: spacerSpecs.name,
  category: spacerSpecs.category,
  subcategory: spacerSpecs.subcategory,
  description: spacerSpecs.description,
  specs: spacerSpecs,
  Graphics: SpacerGraphics,
  logic: spacerLogic,
  assets: SPACER_ASSET_MANIFEST,
};
