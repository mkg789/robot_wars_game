import type { HardwareComponentModule } from "../../../../contracts";
import { STANDARD_RUBBER_ASSET_MANIFEST } from "./assets";
import { StandardRubberGraphics } from "./Component.graphics";
import { standardRubberLogic } from "./Component.logic";
import { standardRubberSpecs } from "./Component.specs";

export const StandardRubberComponent: HardwareComponentModule = {
  id: standardRubberSpecs.id,
  name: standardRubberSpecs.name,
  category: standardRubberSpecs.category,
  subcategory: standardRubberSpecs.subcategory,
  description: standardRubberSpecs.description,
  specs: standardRubberSpecs,
  Graphics: StandardRubberGraphics,
  logic: standardRubberLogic,
  assets: STANDARD_RUBBER_ASSET_MANIFEST,
};
