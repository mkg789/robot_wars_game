import type {
  ProvenanceMeta,
  RobotPart,
  SensorDefinition,
  SensorEngineeringSpec,
} from "../../types/robot.types";
import { getSensorCatalogue, hardwareRegistry } from "../../../../hardware";
import {
  adaptElectricalSpecProvenance,
  mergeFieldProvenance,
  parseDiscreteVoltageLabel,
} from "./shared";

/**
 * Resolves a sensor engineering specification.
 */
export function resolveSensorEngineeringSpec(
  part: RobotPart,
  catalogueSensor?: SensorDefinition | null
): SensorEngineeringSpec {
  const lookupId = part.sensorCatalogueId ?? part.electricalCatalogueId;
  const catItem =
    catalogueSensor ??
    (lookupId
      ? getSensorCatalogue().find((s) => s.id === lookupId)
      : undefined);

  const regMod = hardwareRegistry.resolveForPart(part);
  const profile = regMod?.specs.sensorProfile;

  const runtimeSpec =
    part.engineeringSpec?.category === "sensor"
      ? part.engineeringSpec
      : undefined;
  const regEngineeringSpec =
    regMod?.specs.engineeringSpec?.category === "sensor"
      ? regMod.specs.engineeringSpec
      : undefined;
  const catSpec = regEngineeringSpec;

  const sensorType =
    runtimeSpec?.sensorType ??
    catSpec?.sensorType ??
    catItem?.sensorType ??
    profile?.sensorType;

  const interfaceProtocol =
    runtimeSpec?.interfaceProtocol ??
    catSpec?.interfaceProtocol ??
    catItem?.interfaceProtocol ??
    profile?.interfaceProtocol;

  const simulationKind =
    runtimeSpec?.simulationKind ??
    catSpec?.simulationKind ??
    profile?.simulationKind;

  const rangeOrSpec =
    runtimeSpec?.rangeOrSpec ??
    catSpec?.rangeOrSpec ??
    catItem?.rangeOrSpec ??
    profile?.rangeOrSpec;

  const minRangeMeters =
    runtimeSpec?.minRangeMeters ??
    catSpec?.minRangeMeters ??
    profile?.minRangeMeters;

  const maxRangeMeters =
    runtimeSpec?.maxRangeMeters ??
    catSpec?.maxRangeMeters ??
    profile?.maxRangeMeters;

  const thresholdMeters =
    runtimeSpec?.thresholdMeters ??
    catSpec?.thresholdMeters ??
    profile?.thresholdMeters;

  const ticksPerRevolution =
    runtimeSpec?.ticksPerRevolution ??
    catSpec?.ticksPerRevolution ??
    profile?.ticksPerRevolution;

  const nominalVoltageV =
    runtimeSpec?.electrical?.nominalVoltageV ??
    catSpec?.electrical?.nominalVoltageV ??
    catItem?.electrical?.nominalVoltageV ??
    profile?.workshopElectrical?.nominalVoltageV ??
    part.electrical?.nominalVoltageV ??
    parseDiscreteVoltageLabel(
      catItem?.operatingVoltage ?? profile?.operatingVoltage
    );

  const minVoltageV =
    runtimeSpec?.electrical?.minVoltageV ??
    catSpec?.electrical?.minVoltageV ??
    part.electricalSpec?.driverOrRegulatorSpec?.inputVoltageRangeV?.minV;

  const maxVoltageV =
    runtimeSpec?.electrical?.maxVoltageV ??
    catSpec?.electrical?.maxVoltageV ??
    part.electricalSpec?.driverOrRegulatorSpec?.inputVoltageRangeV?.maxV;

  const continuousCurrentA =
    runtimeSpec?.electrical?.continuousCurrentA ??
    catSpec?.electrical?.continuousCurrentA ??
    catItem?.electrical?.continuousCurrentA ??
    profile?.workshopElectrical?.continuousCurrentA ??
    part.electricalSpec?.driverOrRegulatorSpec?.quiescentCurrentA;

  const resolvedId = catItem?.id ?? regMod?.id;

  const electricalProvenance =
    runtimeSpec?.electrical?.provenance ??
    catSpec?.electrical?.provenance ??
    (part.electricalSpec
      ? adaptElectricalSpecProvenance(
          part.electricalSpec.provenance,
          "Adapted from part.electricalSpec.sensorSpec"
        )
      : undefined) ??
    (resolvedId
      ? {
          method: "datasheet" as const,
          verified: false,
          source: `catalogue:sensor:${resolvedId}`,
        }
      : undefined);

  const hasElectrical =
    nominalVoltageV !== undefined ||
    minVoltageV !== undefined ||
    maxVoltageV !== undefined ||
    continuousCurrentA !== undefined ||
    electricalProvenance !== undefined;

  const electrical: SensorEngineeringSpec["electrical"] = hasElectrical
    ? {
        ...(nominalVoltageV !== undefined && { nominalVoltageV }),
        ...(minVoltageV !== undefined && { minVoltageV }),
        ...(maxVoltageV !== undefined && { maxVoltageV }),
        ...(continuousCurrentA !== undefined && { continuousCurrentA }),
        ...(electricalProvenance && { provenance: electricalProvenance }),
      }
    : undefined;

  const mounting = runtimeSpec?.mounting ?? catSpec?.mounting;
  const fieldProvenance = mergeFieldProvenance(
    catSpec?.fieldProvenance,
    runtimeSpec?.fieldProvenance
  );

  const generalProvenance: ProvenanceMeta =
    runtimeSpec?.generalProvenance ??
    catSpec?.generalProvenance ??
    (resolvedId
      ? {
          method: "datasheet",
          verified: false,
          source: `catalogue:sensor:${resolvedId}`,
          notes: "Adapted from sensor catalogue definition",
        }
      : {
          method: "unknown",
          notes: "No authoritative sensor specification available",
        });

  return {
    category: "sensor",
    ...(sensorType && { sensorType }),
    ...(interfaceProtocol && { interfaceProtocol }),
    ...(simulationKind && { simulationKind }),
    ...(rangeOrSpec && { rangeOrSpec }),
    ...(minRangeMeters !== undefined && { minRangeMeters }),
    ...(maxRangeMeters !== undefined && { maxRangeMeters }),
    ...(thresholdMeters !== undefined && { thresholdMeters }),
    ...(ticksPerRevolution !== undefined && { ticksPerRevolution }),
    ...(electrical && { electrical }),
    ...(mounting && { mounting }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}
