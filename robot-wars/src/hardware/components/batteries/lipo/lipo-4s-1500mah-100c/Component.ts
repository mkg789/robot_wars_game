import type { HardwareComponentModule } from "../../../../contracts";
import { Lipo4s1500mahGraphics } from "./Component.graphics";
import { lipo4s1500mahLogic } from "./Component.logic";
import { lipo4s1500mahSpecs } from "./Component.specs";

export const Lipo4s1500mahComponent: HardwareComponentModule = {
  id: lipo4s1500mahSpecs.id,
  legacyIds: lipo4s1500mahSpecs.legacyIds,
  name: lipo4s1500mahSpecs.name,
  category: lipo4s1500mahSpecs.category,
  subcategory: lipo4s1500mahSpecs.subcategory,
  description: lipo4s1500mahSpecs.description,
  specs: lipo4s1500mahSpecs,
  Graphics: Lipo4s1500mahGraphics,
  logic: lipo4s1500mahLogic,
  assets: { modelKind: "procedural", tags: ["drone", "fpv", "battery", "lipo", "4s", "1500mah"] },
};
