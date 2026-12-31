import type { HardwareComponentModule } from "../../../../contracts";
import { Brushless22052300kvGraphics } from "./Component.graphics";
import { brushless22052300kvLogic } from "./Component.logic";
import { brushless22052300kvSpecs } from "./Component.specs";

export const Brushless22052300kvComponent: HardwareComponentModule = {
  id: brushless22052300kvSpecs.id,
  legacyIds: brushless22052300kvSpecs.legacyIds,
  name: brushless22052300kvSpecs.name,
  category: brushless22052300kvSpecs.category,
  subcategory: brushless22052300kvSpecs.subcategory,
  description: brushless22052300kvSpecs.description,
  specs: brushless22052300kvSpecs,
  Graphics: Brushless22052300kvGraphics,
  logic: brushless22052300kvLogic,
  assets: { modelKind: "procedural", tags: ["drone", "fpv", "motor", "brushless", "2205", "2300kv"] },
};
