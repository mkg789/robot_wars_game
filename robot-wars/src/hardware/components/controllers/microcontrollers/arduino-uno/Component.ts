import type { HardwareComponentModule } from "../../../../contracts";
import { ArduinoUnoGraphics } from "./Component.graphics";
import { arduinoUnoLogic } from "./Component.logic";
import { arduinoUnoSpecs } from "./Component.specs";

export const ArduinoUnoComponent: HardwareComponentModule = {
  id: arduinoUnoSpecs.id,
  legacyIds: arduinoUnoSpecs.legacyIds,
  name: arduinoUnoSpecs.name,
  category: arduinoUnoSpecs.category,
  subcategory: arduinoUnoSpecs.subcategory,
  description: arduinoUnoSpecs.description,
  specs: arduinoUnoSpecs,
  Graphics: ArduinoUnoGraphics,
  logic: arduinoUnoLogic,
  assets: {
    modelKind: "procedural",
    textureIds: ["arduino-uno-silkscreen"],
    tags: ["avr", "5v", "microcontroller"],
  },
};
