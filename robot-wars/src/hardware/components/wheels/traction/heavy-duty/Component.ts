import type { HardwareComponentModule } from "../../../../contracts";
import { HEAVY_DUTY_ASSET_MANIFEST } from "./assets";
import { HeavyDutyGraphics } from "./Component.graphics";
import { heavyDutyLogic } from "./Component.logic";
import { heavyDutySpecs } from "./Component.specs";

export const HeavyDutyComponent: HardwareComponentModule = {
  id: heavyDutySpecs.id,
  name: heavyDutySpecs.name,
  category: heavyDutySpecs.category,
  subcategory: heavyDutySpecs.subcategory,
  description: heavyDutySpecs.description,
  specs: heavyDutySpecs,
  Graphics: HeavyDutyGraphics,
  logic: heavyDutyLogic,
  assets: HEAVY_DUTY_ASSET_MANIFEST,
};
