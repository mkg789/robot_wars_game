import type { HardwareComponentModule } from "../../../../contracts";
import { BOOST_12V_ASSET_MANIFEST } from "./assets";
import { Boost12vGraphics } from "./Component.graphics";
import { boost12vLogic } from "./Component.logic";
import { boost12vSpecs } from "./Component.specs";

export const Boost12vComponent: HardwareComponentModule = {
  id: boost12vSpecs.id,
  legacyIds: boost12vSpecs.legacyIds,
  name: boost12vSpecs.name,
  category: boost12vSpecs.category,
  subcategory: boost12vSpecs.subcategory,
  description: boost12vSpecs.description,
  specs: boost12vSpecs,
  Graphics: Boost12vGraphics,
  logic: boost12vLogic,
  assets: BOOST_12V_ASSET_MANIFEST,
};
