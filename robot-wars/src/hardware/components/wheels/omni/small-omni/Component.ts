import type { HardwareComponentModule } from "../../../../contracts";
import { SMALL_OMNI_ASSET_MANIFEST } from "./assets";
import { SmallOmniGraphics } from "./Component.graphics";
import { smallOmniLogic } from "./Component.logic";
import { smallOmniSpecs } from "./Component.specs";

export const SmallOmniComponent: HardwareComponentModule = {
  id: smallOmniSpecs.id,
  name: smallOmniSpecs.name,
  category: smallOmniSpecs.category,
  subcategory: smallOmniSpecs.subcategory,
  description: smallOmniSpecs.description,
  specs: smallOmniSpecs,
  Graphics: SmallOmniGraphics,
  logic: smallOmniLogic,
  assets: SMALL_OMNI_ASSET_MANIFEST,
};
