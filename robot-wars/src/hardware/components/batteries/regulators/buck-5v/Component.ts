import type { HardwareComponentModule } from "../../../../contracts";
import { BUCK_5V_ASSET_MANIFEST } from "./assets";
import { Buck5vGraphics } from "./Component.graphics";
import { buck5vLogic } from "./Component.logic";
import { buck5vSpecs } from "./Component.specs";

export const Buck5vComponent: HardwareComponentModule = {
  id: buck5vSpecs.id,
  legacyIds: buck5vSpecs.legacyIds,
  name: buck5vSpecs.name,
  category: buck5vSpecs.category,
  subcategory: buck5vSpecs.subcategory,
  description: buck5vSpecs.description,
  specs: buck5vSpecs,
  Graphics: Buck5vGraphics,
  logic: buck5vLogic,
  assets: BUCK_5V_ASSET_MANIFEST,
};
