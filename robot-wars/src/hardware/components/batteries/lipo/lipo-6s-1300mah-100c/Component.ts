import type { HardwareComponentModule } from "../../../../contracts";
import { Lipo6s1300mahGraphics } from "./Component.graphics";
import { lipo6s1300mahLogic } from "./Component.logic";
import { lipo6s1300mahSpecs } from "./Component.specs";

export const Lipo6s1300mahComponent: HardwareComponentModule = {
  id: lipo6s1300mahSpecs.id,
  legacyIds: lipo6s1300mahSpecs.legacyIds,
  name: lipo6s1300mahSpecs.name,
  category: lipo6s1300mahSpecs.category,
  subcategory: lipo6s1300mahSpecs.subcategory,
  description: lipo6s1300mahSpecs.description,
  specs: lipo6s1300mahSpecs,
  Graphics: Lipo6s1300mahGraphics,
  logic: lipo6s1300mahLogic,
  assets: { modelKind: "procedural", tags: ["drone", "fpv", "battery", "lipo", "6s", "1300mah"] },
};
