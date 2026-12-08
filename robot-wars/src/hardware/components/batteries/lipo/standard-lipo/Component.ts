import type { HardwareComponentModule } from "../../../../contracts";
import { STANDARD_LIPO_ASSET_MANIFEST } from "./assets/textures";
import { StandardLipoGraphics } from "./Component.graphics";
import { standardLipoLogic } from "./Component.logic";
import { standardLipoSpecs } from "./Component.specs";

export const StandardLipoComponent: HardwareComponentModule = {
  id: standardLipoSpecs.id,
  legacyIds: standardLipoSpecs.legacyIds,
  name: standardLipoSpecs.name,
  category: standardLipoSpecs.category,
  subcategory: standardLipoSpecs.subcategory,
  description: standardLipoSpecs.description,
  specs: standardLipoSpecs,
  Graphics: StandardLipoGraphics,
  logic: standardLipoLogic,
  assets: STANDARD_LIPO_ASSET_MANIFEST,
};
