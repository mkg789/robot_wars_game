import { createUnsupportedSensorLogic } from "../../../../shared/componentLogicHelpers";

export const baroBmp280Logic = createUnsupportedSensorLogic({
  sensorKind: "temperature",
  unsupportedReason:
    "BMP280 mechanical mounting, I2C electrical wiring, and BOM metadata are modeled; live barometric pressure and closed-loop altitude-hold sensor simulation are not yet modeled.",
});
