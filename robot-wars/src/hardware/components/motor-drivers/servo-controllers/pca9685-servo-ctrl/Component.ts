import type { HardwareComponentModule } from "../../../../contracts";
import { PCA9685_SERVO_CTRL_ASSET_MANIFEST } from "./assets";
import { Pca9685ServoCtrlGraphics } from "./Component.graphics";
import { pca9685ServoCtrlLogic } from "./Component.logic";
import { pca9685ServoCtrlSpecs } from "./Component.specs";

export const Pca9685ServoCtrlComponent: HardwareComponentModule = {
  id: pca9685ServoCtrlSpecs.id,
  legacyIds: pca9685ServoCtrlSpecs.legacyIds,
  name: pca9685ServoCtrlSpecs.name,
  category: pca9685ServoCtrlSpecs.category,
  subcategory: pca9685ServoCtrlSpecs.subcategory,
  description: pca9685ServoCtrlSpecs.description,
  specs: pca9685ServoCtrlSpecs,
  Graphics: Pca9685ServoCtrlGraphics,
  logic: pca9685ServoCtrlLogic,
  assets: PCA9685_SERVO_CTRL_ASSET_MANIFEST,
};
