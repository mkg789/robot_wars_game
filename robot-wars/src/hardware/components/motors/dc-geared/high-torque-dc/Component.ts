import type { HardwareComponentModule } from "../../../../contracts";
import { HIGH_TORQUE_DC_ASSET_MANIFEST } from "./assets";
import { HighTorqueDcGraphics } from "./Component.graphics";
import { highTorqueDcLogic } from "./Component.logic";
import { highTorqueDcSpecs } from "./Component.specs";

export const HighTorqueDcComponent: HardwareComponentModule = {
  id: highTorqueDcSpecs.id,
  name: highTorqueDcSpecs.name,
  category: highTorqueDcSpecs.category,
  subcategory: highTorqueDcSpecs.subcategory,
  description: highTorqueDcSpecs.description,
  specs: highTorqueDcSpecs,
  Graphics: HighTorqueDcGraphics,
  logic: highTorqueDcLogic,
  assets: HIGH_TORQUE_DC_ASSET_MANIFEST,
};
