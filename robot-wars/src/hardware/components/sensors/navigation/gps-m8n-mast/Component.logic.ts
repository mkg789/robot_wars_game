import { createUnsupportedSensorLogic } from "../../../../shared/componentLogicHelpers";

export const gpsM8nMastLogic = createUnsupportedSensorLogic({
  sensorKind: "imu",
  unsupportedReason: "GPS/magnetometer EMI and navigation physics will activate in Phase 3.",
});
