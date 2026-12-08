import { createDistanceSensorLogic } from "../../../../shared/componentLogicHelpers";

export const vl53l0xTofLogic = createDistanceSensorLogic({
  sensorKind: "tof-distance",
  minRangeMeters: 0.03,
  maxRangeMeters: 2.0,
});
