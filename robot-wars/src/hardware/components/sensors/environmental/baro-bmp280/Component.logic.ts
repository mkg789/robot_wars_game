import { createUnsupportedSensorLogic } from "../../../../shared/componentLogicHelpers";

export const baroBmp280Logic = createUnsupportedSensorLogic({
  sensorKind: "temperature",
  unsupportedReason: "BMP280 barometric altitude hold physics will activate in Phase 3.",
});
