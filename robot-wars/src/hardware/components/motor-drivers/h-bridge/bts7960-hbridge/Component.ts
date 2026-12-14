import type { HardwareComponentModule } from "../../../../contracts";
import { BTS7960_HBRIDGE_ASSET_MANIFEST } from "./assets";
import { Bts7960HbridgeGraphics } from "./Component.graphics";
import { bts7960HbridgeLogic } from "./Component.logic";
import { bts7960HbridgeSpecs } from "./Component.specs";

export const Bts7960HbridgeComponent: HardwareComponentModule = {
  id: bts7960HbridgeSpecs.id,
  legacyIds: bts7960HbridgeSpecs.legacyIds,
  name: bts7960HbridgeSpecs.name,
  category: bts7960HbridgeSpecs.category,
  subcategory: bts7960HbridgeSpecs.subcategory,
  description: bts7960HbridgeSpecs.description,
  specs: bts7960HbridgeSpecs,
  Graphics: Bts7960HbridgeGraphics,
  logic: bts7960HbridgeLogic,
  assets: BTS7960_HBRIDGE_ASSET_MANIFEST,
};
