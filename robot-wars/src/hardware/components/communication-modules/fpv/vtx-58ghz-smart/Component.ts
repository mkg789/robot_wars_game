import type { HardwareComponentModule } from "../../../../contracts";
import { Vtx58ghzSmartGraphics } from "./Component.graphics";
import { vtx58ghzSmartLogic } from "./Component.logic";
import { vtx58ghzSmartSpecs } from "./Component.specs";

export const Vtx58ghzSmartComponent: HardwareComponentModule = {
  id: vtx58ghzSmartSpecs.id,
  legacyIds: vtx58ghzSmartSpecs.legacyIds,
  name: vtx58ghzSmartSpecs.name,
  category: vtx58ghzSmartSpecs.category,
  subcategory: vtx58ghzSmartSpecs.subcategory,
  description: vtx58ghzSmartSpecs.description,
  specs: vtx58ghzSmartSpecs,
  Graphics: Vtx58ghzSmartGraphics,
  logic: vtx58ghzSmartLogic,
  assets: { modelKind: "procedural", tags: ["drone", "fpv", "vtx", "5.8ghz", "smartaudio"] },
};
