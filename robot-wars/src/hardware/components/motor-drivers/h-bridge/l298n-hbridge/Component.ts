import type { HardwareComponentModule } from "../../../../contracts";
import { L298N_HBRIDGE_ASSET_MANIFEST } from "./assets";
import { L298nHbridgeGraphics } from "./Component.graphics";
import { l298nHbridgeLogic } from "./Component.logic";
import { l298nHbridgeSpecs } from "./Component.specs";

export const L298nHbridgeComponent: HardwareComponentModule = {
  id: l298nHbridgeSpecs.id,
  legacyIds: l298nHbridgeSpecs.legacyIds,
  name: l298nHbridgeSpecs.name,
  category: l298nHbridgeSpecs.category,
  subcategory: l298nHbridgeSpecs.subcategory,
  description: l298nHbridgeSpecs.description,
  specs: l298nHbridgeSpecs,
  Graphics: L298nHbridgeGraphics,
  logic: l298nHbridgeLogic,
  assets: L298N_HBRIDGE_ASSET_MANIFEST,
};
