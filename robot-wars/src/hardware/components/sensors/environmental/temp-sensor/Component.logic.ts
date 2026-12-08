import { createUnsupportedSensorLogic } from "../../../../shared/componentLogicHelpers";

export const tempSensorLogic = createUnsupportedSensorLogic({
  sensorKind: "temperature",
  unsupportedReason:
    "Thermal simulation model is not yet implemented; temperature reading unavailable.",
});
