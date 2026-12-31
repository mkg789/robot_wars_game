import { createUnsupportedSensorLogic } from "../../../../shared/componentLogicHelpers";

export const gpsM8nMastLogic = createUnsupportedSensorLogic({
  sensorKind: "imu",
  unsupportedReason:
    "GPS/magnetometer mast elevation, EMI clearance diagnostics, and electrical wiring are modeled; live satellite lock and heading-drift simulation are not yet modeled.",
});
