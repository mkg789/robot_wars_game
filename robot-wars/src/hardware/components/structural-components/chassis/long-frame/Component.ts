import type { HardwareComponentModule } from "../../../../contracts";
import { LONG_FRAME_ASSET_MANIFEST } from "./assets";
import { LongFrameGraphics } from "./Component.graphics";
import { longFrameLogic } from "./Component.logic";
import { longFrameSpecs } from "./Component.specs";

export const LongFrameComponent: HardwareComponentModule = {
  id: longFrameSpecs.id,
  name: longFrameSpecs.name,
  category: longFrameSpecs.category,
  subcategory: longFrameSpecs.subcategory,
  description: longFrameSpecs.description,
  specs: longFrameSpecs,
  Graphics: LongFrameGraphics,
  logic: longFrameLogic,
  assets: LONG_FRAME_ASSET_MANIFEST,
};
