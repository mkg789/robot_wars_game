import type { HardwareComponentModule } from "../../../../contracts";
import { HOBBY_SERVO_ASSET_MANIFEST } from "./assets";
import { HobbyServoGraphics } from "./Component.graphics";
import { hobbyServoLogic } from "./Component.logic";
import { hobbyServoSpecs } from "./Component.specs";

export const HobbyServoComponent: HardwareComponentModule = {
  id: hobbyServoSpecs.id,
  legacyIds: hobbyServoSpecs.legacyIds,
  name: hobbyServoSpecs.name,
  category: hobbyServoSpecs.category,
  subcategory: hobbyServoSpecs.subcategory,
  description: hobbyServoSpecs.description,
  specs: hobbyServoSpecs,
  Graphics: HobbyServoGraphics,
  logic: hobbyServoLogic,
  assets: HOBBY_SERVO_ASSET_MANIFEST,
};
