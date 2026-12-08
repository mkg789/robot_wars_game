import type { HardwareComponentModule } from "../../../../contracts";
import { Esp32DevkitGraphics } from "./Component.graphics";
import { esp32DevkitLogic } from "./Component.logic";
import { esp32DevkitSpecs } from "./Component.specs";

export const Esp32DevkitComponent: HardwareComponentModule = {
  id: esp32DevkitSpecs.id,
  legacyIds: esp32DevkitSpecs.legacyIds,
  name: esp32DevkitSpecs.name,
  category: esp32DevkitSpecs.category,
  subcategory: esp32DevkitSpecs.subcategory,
  description: esp32DevkitSpecs.description,
  specs: esp32DevkitSpecs,
  Graphics: Esp32DevkitGraphics,
  logic: esp32DevkitLogic,
  assets: {
    modelKind: "procedural",
    textureIds: ["esp32-silkscreen", "esp32-rf-shield"],
    tags: ["esp32", "wifi", "bluetooth", "3.3v", "microcontroller"],
  },
};
