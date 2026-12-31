import type { HardwareComponentModule } from "../../../../contracts";
import { FpvCameraMicroGraphics } from "./Component.graphics";
import { fpvCameraMicroLogic } from "./Component.logic";
import { fpvCameraMicroSpecs } from "./Component.specs";

export const FpvCameraMicroComponent: HardwareComponentModule = {
  id: fpvCameraMicroSpecs.id,
  legacyIds: fpvCameraMicroSpecs.legacyIds,
  name: fpvCameraMicroSpecs.name,
  category: fpvCameraMicroSpecs.category,
  subcategory: fpvCameraMicroSpecs.subcategory,
  description: fpvCameraMicroSpecs.description,
  specs: fpvCameraMicroSpecs,
  Graphics: FpvCameraMicroGraphics,
  logic: fpvCameraMicroLogic,
  assets: { modelKind: "procedural", tags: ["drone", "fpv", "camera", "micro", "cmos"] },
};
