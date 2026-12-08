import type { HardwareComponentModule } from "../../../../contracts";
import { INLINE_FUSE_20A_ASSET_MANIFEST } from "./assets";
import { InlineFuse20aGraphics } from "./Component.graphics";
import { inlineFuse20aLogic } from "./Component.logic";
import { inlineFuse20aSpecs } from "./Component.specs";

export const InlineFuse20aComponent: HardwareComponentModule = {
  id: inlineFuse20aSpecs.id,
  legacyIds: inlineFuse20aSpecs.legacyIds,
  name: inlineFuse20aSpecs.name,
  category: inlineFuse20aSpecs.category,
  subcategory: inlineFuse20aSpecs.subcategory,
  description: inlineFuse20aSpecs.description,
  specs: inlineFuse20aSpecs,
  Graphics: InlineFuse20aGraphics,
  logic: inlineFuse20aLogic,
  assets: INLINE_FUSE_20A_ASSET_MANIFEST,
};
