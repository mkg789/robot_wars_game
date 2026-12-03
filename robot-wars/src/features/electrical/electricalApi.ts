export { getElectricalCatalogueItem } from "./data/electricalCatalogue";
export {
  evaluateElectricalCompatibility,
  resolveDirectedPowerEndpoints,
  type DirectedPowerEndpoints,
} from "./logic/electricalCompatibility";
export { resolvePartElectricalSpec } from "./logic/electricalComponentAdapters";
export { analyzePowerDistribution } from "./logic/powerDistributionAnalysis";
export {
  validateElectricalAssembly,
  validateMotorReplacementElectricalCompatibility,
  type MotorReplacementElectricalCheckResult,
} from "./logic/electricalValidation";
export type {
  ElectricalComponentSpec,
  ElectricalCompatibilityResult,
  ElectricalConnection,
  ElectricalConnectorSpec,
  ElectricalDiagnostic,
  ElectricalInterfaceSpec,
  ElectricalPinSpec,
  ElectricalPowerPathAnalysis,
  ElectricalValidationReport,
} from "./types/electrical.types";
