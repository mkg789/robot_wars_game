import type { HardwareComponentModule } from "../../../../contracts";
import { Vl53l0xTofGraphics } from "./Component.graphics";
import { vl53l0xTofLogic } from "./Component.logic";
import { vl53l0xTofSpecs } from "./Component.specs";

export const Vl53l0xTofComponent: HardwareComponentModule = {
  id: vl53l0xTofSpecs.id,
  legacyIds: vl53l0xTofSpecs.legacyIds,
  name: vl53l0xTofSpecs.name,
  category: vl53l0xTofSpecs.category,
  subcategory: vl53l0xTofSpecs.subcategory,
  description: vl53l0xTofSpecs.description,
  specs: vl53l0xTofSpecs,
  Graphics: Vl53l0xTofGraphics,
  logic: vl53l0xTofLogic,
  assets: {
    modelKind: "procedural",
    tags: ["tof", "laser", "i2c", "3.3v"],
  },
};
