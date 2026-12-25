import type { HardwareComponentModule } from "../../../../contracts";
import { BREADBOARD_400_ASSET_MANIFEST } from "./assets";
import { Breadboard400Graphics } from "./Component.graphics";
import { breadboard400Logic } from "./Component.logic";
import { breadboard400Specs } from "./Component.specs";

export const Breadboard400Component: HardwareComponentModule = {
  id: breadboard400Specs.id,
  legacyIds: breadboard400Specs.legacyIds,
  name: breadboard400Specs.name,
  category: breadboard400Specs.category,
  subcategory: breadboard400Specs.subcategory,
  description: breadboard400Specs.description,
  specs: breadboard400Specs,
  Graphics: Breadboard400Graphics,
  logic: breadboard400Logic,
  assets: BREADBOARD_400_ASSET_MANIFEST,
};
