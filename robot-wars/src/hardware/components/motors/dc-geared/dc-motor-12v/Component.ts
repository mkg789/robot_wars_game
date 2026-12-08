import type { HardwareComponentModule } from "../../../../contracts";
import { DC_MOTOR_12V_ASSET_MANIFEST } from "./assets";
import { DcMotor12vGraphics } from "./Component.graphics";
import { dcMotor12vLogic } from "./Component.logic";
import { dcMotor12vSpecs } from "./Component.specs";

export const DcMotor12vComponent: HardwareComponentModule = {
  id: dcMotor12vSpecs.id,
  legacyIds: dcMotor12vSpecs.legacyIds,
  name: dcMotor12vSpecs.name,
  category: dcMotor12vSpecs.category,
  subcategory: dcMotor12vSpecs.subcategory,
  description: dcMotor12vSpecs.description,
  specs: dcMotor12vSpecs,
  Graphics: DcMotor12vGraphics,
  logic: dcMotor12vLogic,
  assets: DC_MOTOR_12V_ASSET_MANIFEST,
};
