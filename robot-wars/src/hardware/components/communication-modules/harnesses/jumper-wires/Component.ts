import type { HardwareComponentModule } from "../../../../contracts";
import { JUMPER_WIRES_ASSET_MANIFEST } from "./assets";
import { JumperWiresGraphics } from "./Component.graphics";
import { jumperWiresLogic } from "./Component.logic";
import { jumperWiresSpecs } from "./Component.specs";

export const JumperWiresComponent: HardwareComponentModule = {
  id: jumperWiresSpecs.id,
  legacyIds: jumperWiresSpecs.legacyIds,
  name: jumperWiresSpecs.name,
  category: jumperWiresSpecs.category,
  subcategory: jumperWiresSpecs.subcategory,
  description: jumperWiresSpecs.description,
  specs: jumperWiresSpecs,
  Graphics: JumperWiresGraphics,
  logic: jumperWiresLogic,
  assets: JUMPER_WIRES_ASSET_MANIFEST,
};
