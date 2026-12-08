import type { HardwareComponentModule } from "../../../../contracts";
import { HEAVY_DUTY_LIPO_ASSET_MANIFEST } from "./assets/textures";
import { HeavyDutyLipoGraphics } from "./Component.graphics";
import { heavyDutyLipoLogic } from "./Component.logic";
import { heavyDutyLipoSpecs } from "./Component.specs";

export const HeavyDutyLipoComponent: HardwareComponentModule = {
  id: heavyDutyLipoSpecs.id,
  name: heavyDutyLipoSpecs.name,
  category: heavyDutyLipoSpecs.category,
  subcategory: heavyDutyLipoSpecs.subcategory,
  description: heavyDutyLipoSpecs.description,
  specs: heavyDutyLipoSpecs,
  Graphics: HeavyDutyLipoGraphics,
  logic: heavyDutyLipoLogic,
  assets: HEAVY_DUTY_LIPO_ASSET_MANIFEST,
};
