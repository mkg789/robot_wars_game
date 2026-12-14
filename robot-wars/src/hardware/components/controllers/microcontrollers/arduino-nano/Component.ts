import type { HardwareComponentModule } from "../../../../contracts";
import { ARDUINO_NANO_ASSET_MANIFEST } from "./assets";
import { ArduinoNanoGraphics } from "./Component.graphics";
import { arduinoNanoLogic } from "./Component.logic";
import { arduinoNanoSpecs } from "./Component.specs";

export const ArduinoNanoComponent: HardwareComponentModule = {
  id: arduinoNanoSpecs.id,
  legacyIds: arduinoNanoSpecs.legacyIds,
  name: arduinoNanoSpecs.name,
  category: arduinoNanoSpecs.category,
  subcategory: arduinoNanoSpecs.subcategory,
  description: arduinoNanoSpecs.description,
  specs: arduinoNanoSpecs,
  Graphics: ArduinoNanoGraphics,
  logic: arduinoNanoLogic,
  assets: ARDUINO_NANO_ASSET_MANIFEST,
};
