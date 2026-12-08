import type { HardwareComponentModule } from "../../../../contracts";
import { AA_NIMH_PACK_ASSET_MANIFEST } from "./assets";
import { AaNimhPackGraphics } from "./Component.graphics";
import { aaNimhPackLogic } from "./Component.logic";
import { aaNimhPackSpecs } from "./Component.specs";

export const AaNimhPackComponent: HardwareComponentModule = {
  id: aaNimhPackSpecs.id,
  legacyIds: aaNimhPackSpecs.legacyIds,
  name: aaNimhPackSpecs.name,
  category: aaNimhPackSpecs.category,
  subcategory: aaNimhPackSpecs.subcategory,
  description: aaNimhPackSpecs.description,
  specs: aaNimhPackSpecs,
  Graphics: AaNimhPackGraphics,
  logic: aaNimhPackLogic,
  assets: AA_NIMH_PACK_ASSET_MANIFEST,
};
