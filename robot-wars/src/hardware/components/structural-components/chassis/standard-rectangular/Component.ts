import type { HardwareComponentModule } from "../../../../contracts";
import { STANDARD_RECTANGULAR_ASSET_MANIFEST } from "./assets";
import { StandardRectangularGraphics } from "./Component.graphics";
import { standardRectangularLogic } from "./Component.logic";
import { standardRectangularSpecs } from "./Component.specs";

export const StandardRectangularComponent: HardwareComponentModule = {
  id: standardRectangularSpecs.id,
  name: standardRectangularSpecs.name,
  category: standardRectangularSpecs.category,
  subcategory: standardRectangularSpecs.subcategory,
  description: standardRectangularSpecs.description,
  specs: standardRectangularSpecs,
  Graphics: StandardRectangularGraphics,
  logic: standardRectangularLogic,
  assets: STANDARD_RECTANGULAR_ASSET_MANIFEST,
};
