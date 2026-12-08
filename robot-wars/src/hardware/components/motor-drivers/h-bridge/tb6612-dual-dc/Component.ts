import type { HardwareComponentModule } from "../../../../contracts";
import { TB6612_DUAL_DC_ASSET_MANIFEST } from "./assets";
import { Tb6612DualDcGraphics } from "./Component.graphics";
import { tb6612DualDcLogic } from "./Component.logic";
import { tb6612DualDcSpecs } from "./Component.specs";

export const Tb6612DualDcComponent: HardwareComponentModule = {
  id: tb6612DualDcSpecs.id,
  legacyIds: tb6612DualDcSpecs.legacyIds,
  name: tb6612DualDcSpecs.name,
  category: tb6612DualDcSpecs.category,
  subcategory: tb6612DualDcSpecs.subcategory,
  description: tb6612DualDcSpecs.description,
  specs: tb6612DualDcSpecs,
  Graphics: Tb6612DualDcGraphics,
  logic: tb6612DualDcLogic,
  assets: TB6612_DUAL_DC_ASSET_MANIFEST,
};
