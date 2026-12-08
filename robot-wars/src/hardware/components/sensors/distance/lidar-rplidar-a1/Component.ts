import type { HardwareComponentModule } from "../../../../contracts";
import { LidarRplidarA1Graphics } from "./Component.graphics";
import { lidarRplidarA1Logic } from "./Component.logic";
import { lidarRplidarA1Specs } from "./Component.specs";

export const LidarRplidarA1Component: HardwareComponentModule = {
  id: lidarRplidarA1Specs.id,
  name: lidarRplidarA1Specs.name,
  category: lidarRplidarA1Specs.category,
  subcategory: lidarRplidarA1Specs.subcategory,
  description: lidarRplidarA1Specs.description,
  specs: lidarRplidarA1Specs,
  Graphics: LidarRplidarA1Graphics,
  logic: lidarRplidarA1Logic,
  assets: {
    modelKind: "procedural",
    tags: ["lidar", "360", "uart", "5v"],
  },
};
