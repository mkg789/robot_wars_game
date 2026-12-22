import type { HardwareComponentModule } from "../../../../contracts";
import { ESC_BRUSHLESS_30A_ASSET_MANIFEST } from "./assets";
import { EscBrushless30aGraphics } from "./Component.graphics";
import { escBrushless30aLogic } from "./Component.logic";
import { escBrushless30aSpecs } from "./Component.specs";

export const EscBrushless30aComponent: HardwareComponentModule = {
  id: escBrushless30aSpecs.id,
  legacyIds: escBrushless30aSpecs.legacyIds,
  name: escBrushless30aSpecs.name,
  category: escBrushless30aSpecs.category,
  subcategory: escBrushless30aSpecs.subcategory,
  description: escBrushless30aSpecs.description,
  specs: escBrushless30aSpecs,
  // Frame XT60 input plug (-X) through 3-phase bullet/JR servo pigtail (+X) (~0.1076 m total visual span)
  viewerDimensions: { length: 0.11, height: 0.012, width: 0.028 },
  Graphics: EscBrushless30aGraphics,
  logic: escBrushless30aLogic,
  assets: ESC_BRUSHLESS_30A_ASSET_MANIFEST,
};
