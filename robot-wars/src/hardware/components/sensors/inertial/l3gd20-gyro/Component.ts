import type { HardwareComponentModule } from "../../../../contracts";
import { L3GD20_GYRO_ASSET_MANIFEST } from "./assets";
import { L3gd20GyroGraphics } from "./Component.graphics";
import { l3gd20GyroLogic } from "./Component.logic";
import { l3gd20GyroSpecs } from "./Component.specs";

export const L3gd20GyroComponent: HardwareComponentModule = {
  id: l3gd20GyroSpecs.id,
  legacyIds: l3gd20GyroSpecs.legacyIds,
  name: l3gd20GyroSpecs.name,
  category: l3gd20GyroSpecs.category,
  subcategory: l3gd20GyroSpecs.subcategory,
  description: l3gd20GyroSpecs.description,
  specs: l3gd20GyroSpecs,
  Graphics: L3gd20GyroGraphics,
  logic: l3gd20GyroLogic,
  assets: L3GD20_GYRO_ASSET_MANIFEST,
};
