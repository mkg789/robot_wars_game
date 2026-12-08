import type { HardwareComponentModule } from "../../../../contracts";
import { ADXL345_ACCEL_ASSET_MANIFEST } from "./assets";
import { Adxl345AccelGraphics } from "./Component.graphics";
import { adxl345AccelLogic } from "./Component.logic";
import { adxl345AccelSpecs } from "./Component.specs";

export const Adxl345AccelComponent: HardwareComponentModule = {
  id: adxl345AccelSpecs.id,
  legacyIds: adxl345AccelSpecs.legacyIds,
  name: adxl345AccelSpecs.name,
  category: adxl345AccelSpecs.category,
  subcategory: adxl345AccelSpecs.subcategory,
  description: adxl345AccelSpecs.description,
  specs: adxl345AccelSpecs,
  Graphics: Adxl345AccelGraphics,
  logic: adxl345AccelLogic,
  assets: ADXL345_ACCEL_ASSET_MANIFEST,
};
