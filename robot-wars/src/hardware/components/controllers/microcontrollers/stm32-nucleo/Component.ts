import type { HardwareComponentModule } from "../../../../contracts";
import { Stm32NucleoGraphics } from "./Component.graphics";
import { stm32NucleoLogic } from "./Component.logic";
import { stm32NucleoSpecs } from "./Component.specs";

export const Stm32NucleoComponent: HardwareComponentModule = {
  id: stm32NucleoSpecs.id,
  legacyIds: stm32NucleoSpecs.legacyIds,
  name: stm32NucleoSpecs.name,
  category: stm32NucleoSpecs.category,
  subcategory: stm32NucleoSpecs.subcategory,
  description: stm32NucleoSpecs.description,
  specs: stm32NucleoSpecs,
  Graphics: Stm32NucleoGraphics,
  logic: stm32NucleoLogic,
  assets: {
    modelKind: "procedural",
    textureIds: ["stm32-nucleo-silkscreen"],
    tags: ["arm", "cortex-m4", "3.3v", "microcontroller"],
  },
};
