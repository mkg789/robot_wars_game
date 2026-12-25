import type { HardwareComponentModule } from "../../../../contracts";
import { BREADBOARD_170_ASSET_MANIFEST } from "./assets";
import { Breadboard170Graphics } from "./Component.graphics";
import { breadboard170Logic } from "./Component.logic";
import { breadboard170Specs } from "./Component.specs";

export const Breadboard170Component: HardwareComponentModule = {
  id: breadboard170Specs.id,
  legacyIds: breadboard170Specs.legacyIds,
  name: breadboard170Specs.name,
  category: breadboard170Specs.category,
  subcategory: breadboard170Specs.subcategory,
  description: breadboard170Specs.description,
  specs: breadboard170Specs,
  Graphics: Breadboard170Graphics,
  logic: breadboard170Logic,
  assets: BREADBOARD_170_ASSET_MANIFEST,
};
