import type { HardwareComponentModule } from "../../../../contracts";
import { ESC_BRUSHED_30A_ASSET_MANIFEST } from "./assets";
import { EscBrushed30aGraphics } from "./Component.graphics";
import { escBrushed30aLogic } from "./Component.logic";
import { escBrushed30aSpecs } from "./Component.specs";

export const EscBrushed30aComponent: HardwareComponentModule = {
  id: escBrushed30aSpecs.id,
  legacyIds: escBrushed30aSpecs.legacyIds,
  name: escBrushed30aSpecs.name,
  category: escBrushed30aSpecs.category,
  subcategory: escBrushed30aSpecs.subcategory,
  description: escBrushed30aSpecs.description,
  specs: escBrushed30aSpecs,
  // Frame XT60 input plug (-X) through bullet/JR servo pigtail (+X) (~0.1296 m total visual span)
  viewerDimensions: { length: 0.132, height: 0.016, width: 0.032 },
  Graphics: EscBrushed30aGraphics,
  logic: escBrushed30aLogic,
  assets: ESC_BRUSHED_30A_ASSET_MANIFEST,
};
