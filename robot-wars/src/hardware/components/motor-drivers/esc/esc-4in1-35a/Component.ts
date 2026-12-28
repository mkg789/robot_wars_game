import type { HardwareComponentModule } from "../../../../contracts";
import { ESC_4IN1_35A_ASSET_MANIFEST } from "./assets";
import { Esc4in135aGraphics } from "./Component.graphics";
import { esc4in135aLogic } from "./Component.logic";
import { esc4in135aSpecs } from "./Component.specs";

export const Esc4in135aComponent: HardwareComponentModule = {
  id: esc4in135aSpecs.id,
  legacyIds: esc4in135aSpecs.legacyIds,
  name: esc4in135aSpecs.name,
  category: esc4in135aSpecs.category,
  subcategory: esc4in135aSpecs.subcategory,
  description: esc4in135aSpecs.description,
  specs: esc4in135aSpecs,
  Graphics: Esc4in135aGraphics,
  logic: esc4in135aLogic,
  assets: ESC_4IN1_35A_ASSET_MANIFEST,
};
