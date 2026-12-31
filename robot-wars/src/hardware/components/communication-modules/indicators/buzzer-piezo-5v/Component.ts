import type { HardwareComponentModule } from "../../../../contracts";
import { BuzzerPiezo5vGraphics } from "./Component.graphics";
import { buzzerPiezo5vLogic } from "./Component.logic";
import { buzzerPiezo5vSpecs } from "./Component.specs";

export const BuzzerPiezo5vComponent: HardwareComponentModule = {
  id: buzzerPiezo5vSpecs.id,
  legacyIds: buzzerPiezo5vSpecs.legacyIds,
  name: buzzerPiezo5vSpecs.name,
  category: buzzerPiezo5vSpecs.category,
  subcategory: buzzerPiezo5vSpecs.subcategory,
  description: buzzerPiezo5vSpecs.description,
  specs: buzzerPiezo5vSpecs,
  Graphics: BuzzerPiezo5vGraphics,
  logic: buzzerPiezo5vLogic,
  assets: { modelKind: "procedural", tags: ["drone", "fpv", "buzzer", "beeper", "5v"] },
};
