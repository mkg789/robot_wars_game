import type { HardwareComponentModule } from "../../../../contracts";
import { IMU_MPU6050_ASSET_MANIFEST } from "./assets";
import { ImuMpu6050Graphics } from "./Component.graphics";
import { imuMpu6050Logic } from "./Component.logic";
import { imuMpu6050Specs } from "./Component.specs";

export const ImuMpu6050Component: HardwareComponentModule = {
  id: imuMpu6050Specs.id,
  legacyIds: imuMpu6050Specs.legacyIds,
  name: imuMpu6050Specs.name,
  category: imuMpu6050Specs.category,
  subcategory: imuMpu6050Specs.subcategory,
  description: imuMpu6050Specs.description,
  specs: imuMpu6050Specs,
  Graphics: ImuMpu6050Graphics,
  logic: imuMpu6050Logic,
  assets: IMU_MPU6050_ASSET_MANIFEST,
};
