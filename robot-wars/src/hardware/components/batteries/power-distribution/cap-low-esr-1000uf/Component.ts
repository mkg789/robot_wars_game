import type { HardwareComponentModule } from "../../../../contracts";
import { CapLowEsr1000ufGraphics } from "./Component.graphics";
import { capLowEsr1000ufLogic } from "./Component.logic";
import { capLowEsr1000ufSpecs } from "./Component.specs";

export const CapLowEsr1000ufComponent: HardwareComponentModule = {
  id: capLowEsr1000ufSpecs.id,
  legacyIds: capLowEsr1000ufSpecs.legacyIds,
  name: capLowEsr1000ufSpecs.name,
  category: capLowEsr1000ufSpecs.category,
  subcategory: capLowEsr1000ufSpecs.subcategory,
  description: capLowEsr1000ufSpecs.description,
  specs: capLowEsr1000ufSpecs,
  Graphics: CapLowEsr1000ufGraphics,
  logic: capLowEsr1000ufLogic,
  assets: { modelKind: "procedural", tags: ["drone", "fpv", "capacitor", "low-esr", "1000uf", "35v"] },
};
