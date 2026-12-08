import type { HardwareComponentModule } from "../../../../contracts";
import { UltrasonicHcSr04Graphics } from "./Component.graphics";
import { ultrasonicHcSr04Logic } from "./Component.logic";
import { ultrasonicHcSr04Specs } from "./Component.specs";

export const UltrasonicHcSr04Component: HardwareComponentModule = {
  id: ultrasonicHcSr04Specs.id,
  legacyIds: ultrasonicHcSr04Specs.legacyIds,
  name: ultrasonicHcSr04Specs.name,
  category: ultrasonicHcSr04Specs.category,
  subcategory: ultrasonicHcSr04Specs.subcategory,
  description: ultrasonicHcSr04Specs.description,
  specs: ultrasonicHcSr04Specs,
  Graphics: UltrasonicHcSr04Graphics,
  logic: ultrasonicHcSr04Logic,
  assets: {
    modelKind: "procedural",
    tags: ["ultrasonic", "sonar", "distance", "5v"],
  },
};
