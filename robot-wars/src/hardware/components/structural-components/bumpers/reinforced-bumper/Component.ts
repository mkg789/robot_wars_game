import type { HardwareComponentModule } from "../../../../contracts";
import { REINFORCED_BUMPER_ASSET_MANIFEST } from "./assets";
import { ReinforcedBumperGraphics } from "./Component.graphics";
import { reinforcedBumperLogic } from "./Component.logic";
import { reinforcedBumperSpecs } from "./Component.specs";

export const ReinforcedBumperComponent: HardwareComponentModule = {
  id: reinforcedBumperSpecs.id,
  name: reinforcedBumperSpecs.name,
  category: reinforcedBumperSpecs.category,
  subcategory: reinforcedBumperSpecs.subcategory,
  description: reinforcedBumperSpecs.description,
  specs: reinforcedBumperSpecs,
  Graphics: ReinforcedBumperGraphics,
  logic: reinforcedBumperLogic,
  assets: REINFORCED_BUMPER_ASSET_MANIFEST,
};
