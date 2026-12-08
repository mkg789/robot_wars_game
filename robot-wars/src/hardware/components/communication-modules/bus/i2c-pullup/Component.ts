import type { HardwareComponentModule } from "../../../../contracts";
import { I2C_PULLUP_ASSET_MANIFEST } from "./assets";
import { I2cPullupGraphics } from "./Component.graphics";
import { i2cPullupLogic } from "./Component.logic";
import { i2cPullupSpecs } from "./Component.specs";

export const I2cPullupComponent: HardwareComponentModule = {
  id: i2cPullupSpecs.id,
  legacyIds: i2cPullupSpecs.legacyIds,
  name: i2cPullupSpecs.name,
  category: i2cPullupSpecs.category,
  subcategory: i2cPullupSpecs.subcategory,
  description: i2cPullupSpecs.description,
  specs: i2cPullupSpecs,
  Graphics: I2cPullupGraphics,
  logic: i2cPullupLogic,
  assets: I2C_PULLUP_ASSET_MANIFEST,
};
