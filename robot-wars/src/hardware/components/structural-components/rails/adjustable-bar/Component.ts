import type { HardwareComponentModule } from "../../../../contracts";
import { ADJUSTABLE_BAR_ASSET_MANIFEST } from "./assets";
import { AdjustableBarGraphics } from "./Component.graphics";
import { adjustableBarLogic } from "./Component.logic";
import { adjustableBarSpecs } from "./Component.specs";

export const AdjustableBarComponent: HardwareComponentModule = {
  id: adjustableBarSpecs.id,
  name: adjustableBarSpecs.name,
  category: adjustableBarSpecs.category,
  subcategory: adjustableBarSpecs.subcategory,
  description: adjustableBarSpecs.description,
  specs: adjustableBarSpecs,
  Graphics: AdjustableBarGraphics,
  logic: adjustableBarLogic,
  assets: ADJUSTABLE_BAR_ASSET_MANIFEST,
};
