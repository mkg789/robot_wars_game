import type { HardwareComponentModule } from "../../../../contracts";
import { BRUSHLESS_2212_OUTRUNNER_ASSET_MANIFEST } from "./assets";
import { Brushless2212OutrunnerGraphics } from "./Component.graphics";
import { brushless2212OutrunnerLogic } from "./Component.logic";
import { brushless2212OutrunnerSpecs } from "./Component.specs";

export const Brushless2212OutrunnerComponent: HardwareComponentModule = {
  id: brushless2212OutrunnerSpecs.id,
  legacyIds: brushless2212OutrunnerSpecs.legacyIds,
  name: brushless2212OutrunnerSpecs.name,
  category: brushless2212OutrunnerSpecs.category,
  subcategory: brushless2212OutrunnerSpecs.subcategory,
  description: brushless2212OutrunnerSpecs.description,
  specs: brushless2212OutrunnerSpecs,
  Graphics: Brushless2212OutrunnerGraphics,
  logic: brushless2212OutrunnerLogic,
  assets: BRUSHLESS_2212_OUTRUNNER_ASSET_MANIFEST,
};
