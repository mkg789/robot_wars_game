import type { HardwareComponentModule } from "../../../../contracts";
import { HEX_STANDOFF_ASSET_MANIFEST } from "./assets";
import { HexStandoffGraphics } from "./Component.graphics";
import { hexStandoffLogic } from "./Component.logic";
import { hexStandoffSpecs } from "./Component.specs";

export const HexStandoffComponent: HardwareComponentModule = {
  id: hexStandoffSpecs.id,
  name: hexStandoffSpecs.name,
  category: hexStandoffSpecs.category,
  subcategory: hexStandoffSpecs.subcategory,
  description: hexStandoffSpecs.description,
  specs: hexStandoffSpecs,
  Graphics: HexStandoffGraphics,
  logic: hexStandoffLogic,
  assets: HEX_STANDOFF_ASSET_MANIFEST,
};
