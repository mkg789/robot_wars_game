import type { HardwareComponentModule } from "../../../../contracts";
import { POWER_SWITCH_30A_ASSET_MANIFEST } from "./assets";
import { PowerSwitch30aGraphics } from "./Component.graphics";
import { powerSwitch30aLogic } from "./Component.logic";
import { powerSwitch30aSpecs } from "./Component.specs";

export const PowerSwitch30aComponent: HardwareComponentModule = {
  id: powerSwitch30aSpecs.id,
  legacyIds: powerSwitch30aSpecs.legacyIds,
  name: powerSwitch30aSpecs.name,
  category: powerSwitch30aSpecs.category,
  subcategory: powerSwitch30aSpecs.subcategory,
  description: powerSwitch30aSpecs.description,
  specs: powerSwitch30aSpecs,
  Graphics: PowerSwitch30aGraphics,
  logic: powerSwitch30aLogic,
  assets: POWER_SWITCH_30A_ASSET_MANIFEST,
};
