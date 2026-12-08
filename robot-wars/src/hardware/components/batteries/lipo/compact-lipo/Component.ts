import type { HardwareComponentModule } from "../../../../contracts";
import { COMPACT_LIPO_ASSET_MANIFEST } from "./assets/textures";
import { CompactLipoGraphics } from "./Component.graphics";
import { compactLipoLogic } from "./Component.logic";
import { compactLipoSpecs } from "./Component.specs";

export const CompactLipoComponent: HardwareComponentModule = {
  id: compactLipoSpecs.id,
  legacyIds: compactLipoSpecs.legacyIds,
  name: compactLipoSpecs.name,
  category: compactLipoSpecs.category,
  subcategory: compactLipoSpecs.subcategory,
  description: compactLipoSpecs.description,
  specs: compactLipoSpecs,
  Graphics: CompactLipoGraphics,
  logic: compactLipoLogic,
  assets: COMPACT_LIPO_ASSET_MANIFEST,
};
