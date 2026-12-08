import type { HardwareComponentModule } from "../../../../contracts";
import { DUAL_18650_HOLDER_ASSET_MANIFEST } from "./assets";
import { Dual18650HolderGraphics } from "./Component.graphics";
import { dual18650HolderLogic } from "./Component.logic";
import { dual18650HolderSpecs } from "./Component.specs";

export const Dual18650HolderComponent: HardwareComponentModule = {
  id: dual18650HolderSpecs.id,
  legacyIds: dual18650HolderSpecs.legacyIds,
  name: dual18650HolderSpecs.name,
  category: dual18650HolderSpecs.category,
  subcategory: dual18650HolderSpecs.subcategory,
  description: dual18650HolderSpecs.description,
  specs: dual18650HolderSpecs,
  Graphics: Dual18650HolderGraphics,
  logic: dual18650HolderLogic,
  assets: DUAL_18650_HOLDER_ASSET_MANIFEST,
};
