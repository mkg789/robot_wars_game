import type {
  FieldProvenanceMap,
  MotorDefinition,
  MotorElectricalSpecs,
  MotorEngineeringSpec,
  MotorMechanicalSpecs,
  MotorTechnology,
  ProvenanceMeta,
  RobotPart,
  WheelDefinition,
  WheelEngineeringSpec,
  WheelTreadType,
} from "../../types/robot.types";
import type { HardwareComponentModule } from "../../../../hardware";
import {
  getAllMotorsAndActuatorsCatalogue,
  getWheelCatalogue,
  hardwareRegistry,
} from "../../../../hardware";
import {
  adaptElectricalSpecProvenance,
  mergeFieldProvenance,
} from "./shared";

function inferMotorTechnology(
  part: RobotPart,
  catItem: MotorDefinition | undefined,
  regMod: HardwareComponentModule | undefined
): MotorTechnology | undefined {
  const sub = regMod?.specs.subcategory?.toLowerCase();
  const idHint = (part.motorCatalogueId ?? part.electricalCatalogueId ?? catItem?.id ?? "").toLowerCase();

  if (sub === "solenoid" || idHint.includes("solenoid")) {
    return "solenoid";
  }
  if (sub === "servo" || idHint.includes("servo")) {
    return "servo";
  }
  if (sub === "stepper" || idHint.includes("stepper")) {
    return "stepper";
  }
  if (sub === "brushless" || idHint.includes("brushless") || idHint.includes("bldc")) {
    return "brushless-dc-sensorless";
  }
  if (catItem || regMod?.category === "motors") {
    return "brushed-dc";
  }
  return undefined;
}

/**
 * Resolves an electric motor or auxiliary actuator engineering specification.
 *
 * Precedence:
 * 1. `part.engineeringSpec` (if category is motor)
 * 2. `catalogueMotor.engineeringSpec` / registry module spec
 * 3. Legacy properties from `part.mechanical`, `part.electrical`, `catalogueMotor.torque`, `catalogueMotor.rpm`
 * 4. Unspecified / undefined (never fabricated)
 */
export function resolveMotorEngineeringSpec(
  part: RobotPart,
  catalogueMotor?: MotorDefinition | null
): MotorEngineeringSpec {
  const catItem =
    catalogueMotor ??
    (part.motorCatalogueId
      ? getAllMotorsAndActuatorsCatalogue().find(
          (m) => m.id === part.motorCatalogueId
        )
      : undefined);

  const regMod = hardwareRegistry.resolveForPart(part);

  const runtimeSpec =
    part.engineeringSpec?.category === "motor"
      ? part.engineeringSpec
      : undefined;
  const regEngineeringSpec =
    regMod?.specs.engineeringSpec?.category === "motor"
      ? regMod.specs.engineeringSpec
      : undefined;
  const catSpec = catItem?.engineeringSpec ?? regEngineeringSpec;

  const elecMotorSpec = part.electricalSpec?.motorSpec;
  const nominalVoltageV =
    runtimeSpec?.electrical?.nominalVoltageV ??
    catSpec?.electrical?.nominalVoltageV ??
    part.electrical?.nominalVoltageV ??
    elecMotorSpec?.nominalVoltageV;

  const minVoltageV =
    runtimeSpec?.electrical?.minVoltageV ??
    catSpec?.electrical?.minVoltageV ??
    elecMotorSpec?.minVoltageV;
  const maxVoltageV =
    runtimeSpec?.electrical?.maxVoltageV ??
    catSpec?.electrical?.maxVoltageV ??
    elecMotorSpec?.maxVoltageV;
  const noLoadCurrentA =
    runtimeSpec?.electrical?.noLoadCurrentA ??
    catSpec?.electrical?.noLoadCurrentA ??
    elecMotorSpec?.noLoadCurrentA;
  const ratedCurrentA =
    runtimeSpec?.electrical?.ratedCurrentA ??
    catSpec?.electrical?.ratedCurrentA ??
    elecMotorSpec?.ratedCurrentA;
  const stallCurrentA =
    runtimeSpec?.electrical?.stallCurrentA ??
    catSpec?.electrical?.stallCurrentA ??
    elecMotorSpec?.stallCurrentA;
  const terminalResistanceOhm =
    runtimeSpec?.electrical?.terminalResistanceOhm ??
    catSpec?.electrical?.terminalResistanceOhm;

  const elecSpecProv =
    elecMotorSpec !== undefined && part.electricalSpec
      ? adaptElectricalSpecProvenance(
          part.electricalSpec.provenance,
          "Adapted from part.electricalSpec.motorSpec"
        )
      : undefined;

  const electricalProvenance: ProvenanceMeta | undefined =
    runtimeSpec?.electrical?.provenance ??
    catSpec?.electrical?.provenance ??
    (part.electrical?.nominalVoltageV !== undefined
      ? { method: "datasheet", verified: false, source: "legacy:part.electrical" }
      : elecSpecProv);

  const hasElectrical =
    nominalVoltageV !== undefined ||
    minVoltageV !== undefined ||
    maxVoltageV !== undefined ||
    noLoadCurrentA !== undefined ||
    ratedCurrentA !== undefined ||
    stallCurrentA !== undefined ||
    terminalResistanceOhm !== undefined ||
    electricalProvenance !== undefined ||
    runtimeSpec?.electrical !== undefined ||
    catSpec?.electrical !== undefined;

  const electrical: MotorElectricalSpecs | undefined = hasElectrical
    ? {
        ...(nominalVoltageV !== undefined && { nominalVoltageV }),
        ...(minVoltageV !== undefined && { minVoltageV }),
        ...(maxVoltageV !== undefined && { maxVoltageV }),
        ...(noLoadCurrentA !== undefined && { noLoadCurrentA }),
        ...(ratedCurrentA !== undefined && { ratedCurrentA }),
        ...(stallCurrentA !== undefined && { stallCurrentA }),
        ...(terminalResistanceOhm !== undefined && { terminalResistanceOhm }),
        ...(electricalProvenance && { provenance: electricalProvenance }),
      }
    : undefined;

  const stallTorqueNm =
    runtimeSpec?.mechanical?.stallTorqueNm ??
    catSpec?.mechanical?.stallTorqueNm ??
    part.mechanical?.stallTorqueNm ??
    catItem?.mechanical?.stallTorqueNm ??
    catItem?.torque;

  const noLoadSpeedRpm =
    runtimeSpec?.mechanical?.noLoadSpeedRpm ??
    catSpec?.mechanical?.noLoadSpeedRpm ??
    part.mechanical?.noLoadRpm ??
    catItem?.mechanical?.noLoadRpm ??
    catItem?.rpm;

  const ratedTorqueNm =
    runtimeSpec?.mechanical?.ratedTorqueNm ?? catSpec?.mechanical?.ratedTorqueNm;
  const ratedSpeedRpm =
    runtimeSpec?.mechanical?.ratedSpeedRpm ?? catSpec?.mechanical?.ratedSpeedRpm;
  const gearRatio =
    runtimeSpec?.mechanical?.gearRatio ?? catSpec?.mechanical?.gearRatio;
  const gearboxEfficiency =
    runtimeSpec?.mechanical?.gearboxEfficiency ??
    catSpec?.mechanical?.gearboxEfficiency;
  const linearStrokeM =
    runtimeSpec?.mechanical?.linearStrokeM ??
    catSpec?.mechanical?.linearStrokeM ??
    runtimeSpec?.linearStrokeM ??
    catSpec?.linearStrokeM;

  const mechanicalProvenance: ProvenanceMeta | undefined =
    runtimeSpec?.mechanical?.provenance ??
    catSpec?.mechanical?.provenance ??
    (stallTorqueNm !== undefined ||
    noLoadSpeedRpm !== undefined ||
    linearStrokeM !== undefined
      ? {
          method: "datasheet",
          verified: false,
          source: catItem?.id
            ? `catalogue:motor:${catItem.id}`
            : regMod?.id
            ? `catalogue:motor:${regMod.id}`
            : "legacy:part.mechanical",
        }
      : undefined);

  const hasMechanical =
    stallTorqueNm !== undefined ||
    noLoadSpeedRpm !== undefined ||
    ratedTorqueNm !== undefined ||
    ratedSpeedRpm !== undefined ||
    gearRatio !== undefined ||
    gearboxEfficiency !== undefined ||
    linearStrokeM !== undefined ||
    mechanicalProvenance !== undefined ||
    runtimeSpec?.mechanical !== undefined ||
    catSpec?.mechanical !== undefined;

  const mechanical: MotorMechanicalSpecs | undefined = hasMechanical
    ? {
        ...(stallTorqueNm !== undefined && { stallTorqueNm }),
        ...(noLoadSpeedRpm !== undefined && { noLoadSpeedRpm }),
        ...(ratedTorqueNm !== undefined && { ratedTorqueNm }),
        ...(ratedSpeedRpm !== undefined && { ratedSpeedRpm }),
        ...(gearRatio !== undefined && { gearRatio }),
        ...(gearboxEfficiency !== undefined && { gearboxEfficiency }),
        ...(linearStrokeM !== undefined && { linearStrokeM }),
        ...(mechanicalProvenance && { provenance: mechanicalProvenance }),
      }
    : undefined;

  const shaft = runtimeSpec?.shaft ?? catSpec?.shaft;

  const mounting =
    runtimeSpec?.mounting ??
    catSpec?.mounting ??
    (catItem?.mountingFootprint
      ? {
          patternType: "face-mount" as const,
          footprintDimensionsM: [
            catItem.mountingFootprint[0],
            0,
            catItem.mountingFootprint[1],
          ] as const,
        }
      : undefined);

  const isDrivetrainMotor =
    runtimeSpec?.isDrivetrainMotor ??
    catSpec?.isDrivetrainMotor ??
    regMod?.specs.motorProfile?.isDrivetrainMotor;

  const technology =
    runtimeSpec?.technology ??
    catSpec?.technology ??
    inferMotorTechnology(part, catItem, regMod);

  const fieldProvenance: FieldProvenanceMap | undefined = mergeFieldProvenance(
    catSpec?.fieldProvenance,
    runtimeSpec?.fieldProvenance
  );

  const resolvedId = catItem?.id ?? regMod?.id;

  const generalProvenance: ProvenanceMeta =
    runtimeSpec?.generalProvenance ??
    catSpec?.generalProvenance ??
    (resolvedId
      ? {
          method: "datasheet",
          verified: false,
          source: `catalogue:motor:${resolvedId}`,
          notes: "Adapted from motor catalogue definition",
        }
      : part.mechanical || part.electrical
      ? {
          method: "datasheet",
          verified: false,
          source: "legacy:part-properties",
          notes: "Adapted from legacy runtime part fields",
        }
      : {
          method: "unknown",
          notes: "No authoritative or legacy motor specification available",
        });

  return {
    category: "motor",
    ...(technology && { technology }),
    ...(isDrivetrainMotor !== undefined && { isDrivetrainMotor }),
    ...(linearStrokeM !== undefined && { linearStrokeM }),
    ...(electrical && { electrical }),
    ...(mechanical && { mechanical }),
    ...(shaft && { shaft }),
    ...(mounting && { mounting }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}

/**
 * Resolves a wheel engineering specification.
 */
export function resolveWheelEngineeringSpec(
  part: RobotPart,
  catalogueWheel?: WheelDefinition | null
): WheelEngineeringSpec {
  const catItem =
    catalogueWheel ??
    (part.wheelCatalogueId
      ? getWheelCatalogue().find((w) => w.id === part.wheelCatalogueId)
      : undefined);

  const regMod = hardwareRegistry.resolveForPart(part);

  const runtimeSpec =
    part.engineeringSpec?.category === "wheel"
      ? part.engineeringSpec
      : undefined;
  const regEngineeringSpec =
    regMod?.specs.engineeringSpec?.category === "wheel"
      ? regMod.specs.engineeringSpec
      : undefined;
  const catSpec = catItem?.engineeringSpec ?? regEngineeringSpec;

  const mapCategoryToTread = (
    cat?: WheelDefinition["category"]
  ): WheelTreadType | undefined => {
    switch (cat) {
      case "Rubber":
      case "Grip":
        return "rubber";
      case "Heavy-duty":
        return "polyurethane";
      case "Omni":
        return "omni-directional";
      default:
        return undefined;
    }
  };

  const treadType =
    runtimeSpec?.treadType ??
    catSpec?.treadType ??
    mapCategoryToTread(catItem?.category ?? regMod?.specs.wheelProfile?.wheelCategory);

  const hub = runtimeSpec?.hub ?? catSpec?.hub;
  const traction = runtimeSpec?.traction ?? catSpec?.traction;

  const fieldProvenance: FieldProvenanceMap | undefined = mergeFieldProvenance(
    catSpec?.fieldProvenance,
    runtimeSpec?.fieldProvenance
  );

  const resolvedId = catItem?.id ?? regMod?.id;

  const generalProvenance: ProvenanceMeta =
    runtimeSpec?.generalProvenance ??
    catSpec?.generalProvenance ??
    (resolvedId
      ? {
          method: "datasheet",
          verified: false,
          source: `catalogue:wheel:${resolvedId}`,
          notes: "Adapted from wheel catalogue definition",
        }
      : {
          method: "unknown",
          notes: "No authoritative wheel specification available",
        });

  return {
    category: "wheel",
    ...(treadType && { treadType }),
    ...(hub && { hub }),
    ...(traction && { traction }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}
