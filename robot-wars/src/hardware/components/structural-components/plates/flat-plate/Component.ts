import type { HardwareComponentModule } from "../../../../contracts";
import { FLAT_PLATE_ASSET_MANIFEST } from "./assets";
import { FlatPlateGraphics } from "./Component.graphics";
import { flatPlateLogic } from "./Component.logic";
import { flatPlateSpecs } from "./Component.specs";

export const FlatPlateComponent: HardwareComponentModule = {
  id: flatPlateSpecs.id,
  name: flatPlateSpecs.name,
  category: flatPlateSpecs.category,
  subcategory: flatPlateSpecs.subcategory,
  description: flatPlateSpecs.description,
  specs: flatPlateSpecs,
  Graphics: FlatPlateGraphics,
  logic: flatPlateLogic,
  assets: FLAT_PLATE_ASSET_MANIFEST,
};
