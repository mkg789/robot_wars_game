import type { HardwareComponentModule } from "../../../../contracts";
import { SOLENOID_12V_ASSET_MANIFEST } from "./assets";
import { Solenoid12vGraphics } from "./Component.graphics";
import { solenoid12vLogic } from "./Component.logic";
import { solenoid12vSpecs } from "./Component.specs";

export const Solenoid12vComponent: HardwareComponentModule = {
  id: solenoid12vSpecs.id,
  legacyIds: solenoid12vSpecs.legacyIds,
  name: solenoid12vSpecs.name,
  category: solenoid12vSpecs.category,
  subcategory: solenoid12vSpecs.subcategory,
  description: solenoid12vSpecs.description,
  specs: solenoid12vSpecs,
  Graphics: Solenoid12vGraphics,
  logic: solenoid12vLogic,
  assets: SOLENOID_12V_ASSET_MANIFEST,
};
