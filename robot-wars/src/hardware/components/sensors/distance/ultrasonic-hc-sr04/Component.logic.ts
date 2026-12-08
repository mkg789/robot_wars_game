import { createDistanceSensorLogic } from "../../../../shared/componentLogicHelpers";

export const ultrasonicHcSr04Logic = createDistanceSensorLogic({
  sensorKind: "ultrasonic",
  minRangeMeters: 0.02,
  maxRangeMeters: 4.0,
});
