import type { HardwareComponentModule } from "../../../../contracts";
import { XT60_ADAPTER_ASSET_MANIFEST } from "./assets";
import { Xt60AdapterGraphics } from "./Component.graphics";
import { xt60AdapterLogic } from "./Component.logic";
import { xt60AdapterSpecs } from "./Component.specs";

export const Xt60AdapterComponent: HardwareComponentModule = {
  id: xt60AdapterSpecs.id,
  legacyIds: xt60AdapterSpecs.legacyIds,
  name: xt60AdapterSpecs.name,
  category: xt60AdapterSpecs.category,
  subcategory: xt60AdapterSpecs.subcategory,
  description: xt60AdapterSpecs.description,
  specs: xt60AdapterSpecs,
  Graphics: Xt60AdapterGraphics,
  logic: xt60AdapterLogic,
  assets: XT60_ADAPTER_ASSET_MANIFEST,
};
