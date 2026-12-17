import type {
  ElectricalComponentSpec,
  ElectricalConnectorSpec,
  ElectricalInterfaceSpec,
  ElectricalPinSpec,
  ElectricalProvenance,
  ElectricalSignalType,
} from "../../features/electrical/types/electrical.types";
import type { SupportedSensorKind } from "../../features/programming/types/sensor.types";
import type {
  BatteryChemistryType,
  BatteryEngineeringSpec,
  ControllerCategory,
  ControllerEngineeringSpec,
  FieldProvenanceMap,
  MotorElectricalSpecs,
  MotorEngineeringSpec,
  MotorMechanicalSpecs,
  ProvenanceMeta,
  RobotPart,
  StructuralEngineeringSpec,
  StructuralMaterialSpecs,
  WheelEngineeringSpec,
  WheelTreadType,
} from "../../features/robot-builder/types/robot.types";
import type {
  HardwareBatteryBehavior,
  HardwareComponentLogic,
  HardwareComponentSpecs,
  HardwareMotorBehavior,
  HardwareSensorBehavior,
} from "../contracts";
import {
  buildElectricalSpecFromCatalogueTemplate,
  toElectricalProvenanceMeta,
} from "./electricalBuilders";
import {
  computeDistanceSensorReading,
  computeEncoderReading,
  computeImuReading,
  computeIrProximityReading,
  computeLineSensorReading,
  DEFAULT_ENCODER_TICKS_PER_REV,
  DEFAULT_IR_THRESHOLD_METERS,
} from "./sensorMath";

const round2 = (n: number): number => Number(n.toFixed(2));

const DEFAULT_BATTERY_NOMINAL_VOLTAGE_V = 12.0;
const DEFAULT_BATTERY_INTERNAL_RESISTANCE_OHM = 0.025;
const DEFAULT_LIPO_CELL_NOMINAL_V = 3.7;
const DEFAULT_LIPO_CELL_CUTOFF_V = 3.0;

export function resolveMotorEngineeringSpecFromSpecs(
  part: RobotPart,
  specs?: HardwareComponentSpecs
): MotorEngineeringSpec {
  const runtimeSpec =
    part.engineeringSpec?.category === "motor" ? part.engineeringSpec : undefined;
  const catSpec =
    specs?.engineeringSpec?.category === "motor"
      ? specs.engineeringSpec
      : undefined;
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

  const elecSpecProv: ProvenanceMeta | undefined =
    elecMotorSpec !== undefined && part.electricalSpec
      ? (() => {
          const p = part.electricalSpec.provenance;
          if (p.method === "datasheet") {
            return {
              method: "datasheet" as const,
              verified: "verified" in p ? Boolean(p.verified) : false,
              source: "source" in p && p.source ? p.source : "electricalSpec",
              ...(p.notes && { notes: p.notes }),
            };
          }
          if (p.method === "estimated") {
            return {
              method: "estimated" as const,
              basis:
                "basis" in p && p.basis
                  ? p.basis
                  : "Adapted from part.electricalSpec.motorSpec",
              ...(p.notes && { notes: p.notes }),
            };
          }
          if (p.method === "user-supplied") {
            return {
              method: "measured" as const,
              verified: false,
              source: "user-supplied",
              ...(p.notes && { notes: p.notes }),
            };
          }
          return {
            method: "unknown" as const,
            ...(p.notes && { notes: p.notes }),
          };
        })()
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

  const mp = specs?.motorProfile;
  const stallTorqueNm =
    runtimeSpec?.mechanical?.stallTorqueNm ??
    catSpec?.mechanical?.stallTorqueNm ??
    part.mechanical?.stallTorqueNm ??
    mp?.mechanical?.stallTorqueNm ??
    mp?.torque;
  const noLoadSpeedRpm =
    runtimeSpec?.mechanical?.noLoadSpeedRpm ??
    catSpec?.mechanical?.noLoadSpeedRpm ??
    part.mechanical?.noLoadRpm ??
    mp?.mechanical?.noLoadRpm ??
    mp?.rpm;
  const ratedTorqueNm =
    runtimeSpec?.mechanical?.ratedTorqueNm ?? catSpec?.mechanical?.ratedTorqueNm;
  const ratedSpeedRpm =
    runtimeSpec?.mechanical?.ratedSpeedRpm ?? catSpec?.mechanical?.ratedSpeedRpm;
  const gearRatio =
    runtimeSpec?.mechanical?.gearRatio ?? catSpec?.mechanical?.gearRatio;
  const gearboxEfficiency =
    runtimeSpec?.mechanical?.gearboxEfficiency ??
    catSpec?.mechanical?.gearboxEfficiency;

  const mechanicalProvenance: ProvenanceMeta | undefined =
    runtimeSpec?.mechanical?.provenance ??
    catSpec?.mechanical?.provenance ??
    (stallTorqueNm !== undefined || noLoadSpeedRpm !== undefined
      ? {
          method: "datasheet",
          verified: false,
          source: specs?.id ? `catalogue:motor:${specs.id}` : "legacy:part.mechanical",
        }
      : undefined);

  const hasMechanical =
    stallTorqueNm !== undefined ||
    noLoadSpeedRpm !== undefined ||
    ratedTorqueNm !== undefined ||
    ratedSpeedRpm !== undefined ||
    gearRatio !== undefined ||
    gearboxEfficiency !== undefined ||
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
        ...(mechanicalProvenance && { provenance: mechanicalProvenance }),
      }
    : undefined;

  const shaft = runtimeSpec?.shaft ?? catSpec?.shaft;
  const mounting =
    runtimeSpec?.mounting ??
    catSpec?.mounting ??
    (mp?.mountingFootprint
      ? {
          patternType: "face-mount" as const,
          footprintDimensionsM: [
            mp.mountingFootprint[0],
            0,
            mp.mountingFootprint[1],
          ] as const,
        }
      : undefined);

  const fieldProvenance: FieldProvenanceMap | undefined =
    runtimeSpec?.fieldProvenance || catSpec?.fieldProvenance
      ? {
          ...(catSpec?.fieldProvenance ?? {}),
          ...(runtimeSpec?.fieldProvenance ?? {}),
        }
      : undefined;

  const generalProvenance: ProvenanceMeta =
    runtimeSpec?.generalProvenance ??
    catSpec?.generalProvenance ??
    (specs
      ? {
          method: "datasheet",
          verified: false,
          source: `catalogue:motor:${specs.id}`,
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
    technology:
      runtimeSpec?.technology ??
      catSpec?.technology ??
      (specs ? "brushed-dc" : undefined),
    ...(electrical && { electrical }),
    ...(mechanical && { mechanical }),
    ...(shaft && { shaft }),
    ...(mounting && { mounting }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}

export function resolveWheelEngineeringSpecFromSpecs(
  part: RobotPart,
  specs?: HardwareComponentSpecs
): WheelEngineeringSpec {
  const runtimeSpec =
    part.engineeringSpec?.category === "wheel" ? part.engineeringSpec : undefined;
  const catSpec =
    specs?.engineeringSpec?.category === "wheel"
      ? specs.engineeringSpec
      : undefined;
  const wp = specs?.wheelProfile;

  const mapCategoryToTread = (
    cat?: NonNullable<HardwareComponentSpecs["wheelProfile"]>["wheelCategory"]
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
    mapCategoryToTread(wp?.wheelCategory);
  const hub = runtimeSpec?.hub ?? catSpec?.hub;
  const traction = runtimeSpec?.traction ?? catSpec?.traction;

  const fieldProvenance: FieldProvenanceMap | undefined =
    runtimeSpec?.fieldProvenance || catSpec?.fieldProvenance
      ? {
          ...(catSpec?.fieldProvenance ?? {}),
          ...(runtimeSpec?.fieldProvenance ?? {}),
        }
      : undefined;

  const generalProvenance: ProvenanceMeta =
    runtimeSpec?.generalProvenance ??
    catSpec?.generalProvenance ??
    (specs
      ? {
          method: "datasheet",
          verified: false,
          source: `catalogue:wheel:${specs.id}`,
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

export function resolveBatteryEngineeringSpecFromSpecs(
  part: RobotPart,
  specs?: HardwareComponentSpecs
): BatteryEngineeringSpec {
  const runtimeSpec =
    part.engineeringSpec?.category === "battery" ? part.engineeringSpec : undefined;
  const catSpec =
    specs?.engineeringSpec?.category === "battery"
      ? specs.engineeringSpec
      : undefined;
  const bp = specs?.batteryProfile;
  const elecBatSpec = part.electricalSpec?.batterySpec;

  const chemistry: BatteryChemistryType | undefined =
    runtimeSpec?.chemistry ??
    catSpec?.chemistry ??
    (bp?.chemistry === "LiPo" ? "lipo" : undefined);

  const nominalVoltageV =
    runtimeSpec?.electrical?.nominalVoltageV ??
    catSpec?.electrical?.nominalVoltageV ??
    part.electrical?.nominalVoltageV ??
    elecBatSpec?.nominalVoltageV ??
    bp?.workshopElectrical?.nominalVoltageV ??
    bp?.voltage;

  const capacityMah =
    runtimeSpec?.electrical?.capacityMah ??
    catSpec?.electrical?.capacityMah ??
    part.electrical?.capacityMah ??
    elecBatSpec?.capacityMah ??
    bp?.workshopElectrical?.capacityMah ??
    bp?.capacityMah;

  const fullyChargedVoltageV =
    runtimeSpec?.electrical?.fullyChargedVoltageV ??
    catSpec?.electrical?.fullyChargedVoltageV ??
    elecBatSpec?.maxVoltageV;

  const cutoffVoltageV =
    runtimeSpec?.electrical?.cutoffVoltageV ??
    catSpec?.electrical?.cutoffVoltageV ??
    elecBatSpec?.minOperatingVoltageV;

  const continuousDischargeC =
    runtimeSpec?.electrical?.continuousDischargeC ??
    catSpec?.electrical?.continuousDischargeC ??
    (elecBatSpec?.maxContinuousDischargeA !== undefined &&
    capacityMah !== undefined &&
    capacityMah > 0
      ? elecBatSpec.maxContinuousDischargeA / (capacityMah / 1000)
      : undefined);

  const burstDischargeC =
    runtimeSpec?.electrical?.burstDischargeC ??
    catSpec?.electrical?.burstDischargeC ??
    (elecBatSpec?.peakDischargeA !== undefined &&
    capacityMah !== undefined &&
    capacityMah > 0
      ? elecBatSpec.peakDischargeA / (capacityMah / 1000)
      : undefined);

  const internalResistanceOhm =
    runtimeSpec?.electrical?.internalResistanceOhm ??
    catSpec?.electrical?.internalResistanceOhm ??
    elecBatSpec?.internalResistanceOhm;

  const electricalProvenance: ProvenanceMeta | undefined =
    runtimeSpec?.electrical?.provenance ??
    catSpec?.electrical?.provenance ??
    (nominalVoltageV !== undefined || capacityMah !== undefined
      ? {
          method: "datasheet",
          verified: false,
          source: specs?.id
            ? `catalogue:battery:${specs.id}`
            : "legacy:part.electrical",
        }
      : undefined);

  const hasElectrical =
    nominalVoltageV !== undefined ||
    capacityMah !== undefined ||
    fullyChargedVoltageV !== undefined ||
    cutoffVoltageV !== undefined ||
    continuousDischargeC !== undefined ||
    burstDischargeC !== undefined ||
    internalResistanceOhm !== undefined ||
    electricalProvenance !== undefined ||
    runtimeSpec?.electrical !== undefined ||
    catSpec?.electrical !== undefined;

  const electrical: BatteryEngineeringSpec["electrical"] = hasElectrical
    ? {
        ...(nominalVoltageV !== undefined && { nominalVoltageV }),
        ...(capacityMah !== undefined && { capacityMah }),
        ...(fullyChargedVoltageV !== undefined && { fullyChargedVoltageV }),
        ...(cutoffVoltageV !== undefined && { cutoffVoltageV }),
        ...(continuousDischargeC !== undefined && { continuousDischargeC }),
        ...(burstDischargeC !== undefined && { burstDischargeC }),
        ...(internalResistanceOhm !== undefined && { internalResistanceOhm }),
        ...(electricalProvenance && { provenance: electricalProvenance }),
      }
    : undefined;

  const inferCellCount = (): number | undefined => {
    if (nominalVoltageV === undefined) return undefined;
    if (chemistry === "lipo") {
      const cellCount = Math.round(nominalVoltageV / 3.7);
      if (Math.abs(nominalVoltageV - cellCount * 3.7) < 0.2) {
        return cellCount;
      }
    }
    return undefined;
  };

  const cellCountS =
    runtimeSpec?.cellCountS ?? catSpec?.cellCountS ?? inferCellCount();
  const parallelCountP =
    runtimeSpec?.parallelCountP ??
    catSpec?.parallelCountP ??
    (cellCountS ? 1 : undefined);
  const connector = runtimeSpec?.connector ?? catSpec?.connector;

  const fieldProvenance: FieldProvenanceMap | undefined =
    runtimeSpec?.fieldProvenance || catSpec?.fieldProvenance
      ? {
          ...(catSpec?.fieldProvenance ?? {}),
          ...(runtimeSpec?.fieldProvenance ?? {}),
        }
      : undefined;

  const generalProvenance: ProvenanceMeta =
    runtimeSpec?.generalProvenance ??
    catSpec?.generalProvenance ??
    (specs
      ? {
          method: "datasheet",
          verified: false,
          source: `catalogue:battery:${specs.id}`,
          notes: "Adapted from battery catalogue definition",
        }
      : part.electrical
        ? {
            method: "datasheet",
            verified: false,
            source: "legacy:part.electrical",
            notes: "Adapted from legacy runtime part electrical specifications",
          }
        : {
            method: "unknown",
            notes: "No authoritative battery specification available",
          });

  return {
    category: "battery",
    ...(chemistry && { chemistry }),
    ...(cellCountS !== undefined && { cellCountS }),
    ...(parallelCountP !== undefined && { parallelCountP }),
    ...(electrical && { electrical }),
    ...(connector && { connector }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}

export function resolveControllerEngineeringSpecFromSpecs(
  part: RobotPart,
  specs?: HardwareComponentSpecs
): ControllerEngineeringSpec {
  const runtimeSpec =
    part.engineeringSpec?.category === "controller"
      ? part.engineeringSpec
      : undefined;
  const catSpec =
    specs?.engineeringSpec?.category === "controller"
      ? specs.engineeringSpec
      : undefined;
  const cp = specs?.controllerProfile;

  const mapControllerType = (
    legacyType?: NonNullable<
      HardwareComponentSpecs["controllerProfile"]
    >["controllerType"]
  ): ControllerCategory | undefined => {
    switch (legacyType) {
      case "Microcontroller board":
      case "Wireless development board":
      case "Development board":
        return "microcontroller-board";
      default:
        return undefined;
    }
  };

  const controllerType =
    runtimeSpec?.controllerType ??
    catSpec?.controllerType ??
    mapControllerType(cp?.controllerType);
  const processorArchitecture =
    runtimeSpec?.processorArchitecture ??
    catSpec?.processorArchitecture ??
    cp?.processor;
  const clockSpeedHz =
    runtimeSpec?.clockSpeedHz ??
    catSpec?.clockSpeedHz ??
    (cp?.clockMHz ? cp.clockMHz * 1_000_000 : undefined);

  const parseLogicLevel = (): 3.3 | 5.0 | 12.0 | undefined => {
    if (runtimeSpec?.electrical?.logicLevelV !== undefined) {
      return runtimeSpec.electrical.logicLevelV;
    }
    if (catSpec?.electrical?.logicLevelV !== undefined) {
      return catSpec.electrical.logicLevelV;
    }
    const legacyVoltStr = cp?.operatingVoltage;
    if (legacyVoltStr === "5V" || legacyVoltStr === "5.0V") return 5.0;
    if (legacyVoltStr === "3.3V") return 3.3;
    if (legacyVoltStr === "12V") return 12.0;

    const legacyNominal = part.electrical?.nominalVoltageV;
    if (legacyNominal === 5) return 5.0;
    if (legacyNominal === 3.3) return 3.3;
    if (legacyNominal === 12) return 12.0;
    return undefined;
  };

  const logicLevelV = parseLogicLevel();
  const inputVoltageRangeV =
    runtimeSpec?.electrical?.inputVoltageRangeV ??
    catSpec?.electrical?.inputVoltageRangeV;
  const idleCurrentA =
    runtimeSpec?.electrical?.idleCurrentA ?? catSpec?.electrical?.idleCurrentA;
  const maxLogicRailCurrentA =
    runtimeSpec?.electrical?.maxLogicRailCurrentA ??
    catSpec?.electrical?.maxLogicRailCurrentA;

  const electricalProvenance: ProvenanceMeta | undefined =
    runtimeSpec?.electrical?.provenance ??
    catSpec?.electrical?.provenance ??
    (logicLevelV !== undefined
      ? {
          method: "datasheet",
          verified: false,
          source: specs?.id
            ? `catalogue:controller:${specs.id}`
            : "legacy:controller.operatingVoltage",
        }
      : undefined);

  const hasElectrical =
    logicLevelV !== undefined ||
    inputVoltageRangeV !== undefined ||
    idleCurrentA !== undefined ||
    maxLogicRailCurrentA !== undefined ||
    electricalProvenance !== undefined ||
    runtimeSpec?.electrical !== undefined ||
    catSpec?.electrical !== undefined;

  const electrical: ControllerEngineeringSpec["electrical"] = hasElectrical
    ? {
        ...(logicLevelV !== undefined && { logicLevelV }),
        ...(inputVoltageRangeV && { inputVoltageRangeV }),
        ...(idleCurrentA !== undefined && { idleCurrentA }),
        ...(maxLogicRailCurrentA !== undefined && { maxLogicRailCurrentA }),
        ...(electricalProvenance && { provenance: electricalProvenance }),
      }
    : undefined;

  const interfaces = runtimeSpec?.interfaces ?? catSpec?.interfaces ?? {};
  const mounting = runtimeSpec?.mounting ?? catSpec?.mounting;

  const fieldProvenance: FieldProvenanceMap | undefined =
    runtimeSpec?.fieldProvenance || catSpec?.fieldProvenance
      ? {
          ...(catSpec?.fieldProvenance ?? {}),
          ...(runtimeSpec?.fieldProvenance ?? {}),
        }
      : undefined;

  const generalProvenance: ProvenanceMeta =
    runtimeSpec?.generalProvenance ??
    catSpec?.generalProvenance ??
    (specs
      ? {
          method: "datasheet",
          verified: false,
          source: `catalogue:controller:${specs.id}`,
          notes: "Adapted from controller catalogue definition",
        }
      : {
          method: "unknown",
          notes: "No authoritative controller specification available",
        });

  return {
    category: "controller",
    ...(controllerType && { controllerType }),
    ...(processorArchitecture && { processorArchitecture }),
    ...(clockSpeedHz !== undefined && { clockSpeedHz }),
    ...(electrical && { electrical }),
    ...(interfaces && { interfaces }),
    ...(mounting && { mounting }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}

export function resolveStructuralEngineeringSpecFromSpecs(
  part: RobotPart,
  specs?: HardwareComponentSpecs
): StructuralEngineeringSpec {
  const runtimeSpec =
    part.engineeringSpec?.category === "structural"
      ? part.engineeringSpec
      : undefined;
  const catSpec =
    specs?.engineeringSpec?.category === "structural"
      ? specs.engineeringSpec
      : specs?.foundationProfile?.engineeringSpec;

  const inferRole = (): StructuralEngineeringSpec["role"] => {
    if (runtimeSpec?.role) return runtimeSpec.role;
    if (catSpec?.role) return catSpec.role;
    switch (part.type) {
      case "Armor Plate":
        return "armor-plate";
      case "Structural Block":
        return "chassis-frame";
      case "Front Bumper":
        return "protective-bumper";
      default:
        return undefined;
    }
  };

  const role = inferRole();
  const material: StructuralMaterialSpecs | undefined =
    runtimeSpec?.material ?? catSpec?.material;

  const inferPlateThickness = (): number | undefined => {
    if (runtimeSpec?.plateThicknessM !== undefined) {
      return runtimeSpec.plateThicknessM;
    }
    if (catSpec?.plateThicknessM !== undefined) {
      return catSpec.plateThicknessM;
    }
    if (part.type === "Armor Plate") {
      if (part.geometry?.shape === "box") {
        return Math.min(
          part.geometry.length,
          part.geometry.height,
          part.geometry.width
        );
      }
      if (part.size) {
        return Math.min(part.size[0], part.size[1], part.size[2]);
      }
    }
    return undefined;
  };

  const plateThicknessM = inferPlateThickness();
  const mounting = runtimeSpec?.mounting ?? catSpec?.mounting;

  const fieldProvenance: FieldProvenanceMap | undefined =
    runtimeSpec?.fieldProvenance || catSpec?.fieldProvenance
      ? {
          ...(catSpec?.fieldProvenance ?? {}),
          ...(runtimeSpec?.fieldProvenance ?? {}),
        }
      : undefined;

  const generalProvenance: ProvenanceMeta =
    runtimeSpec?.generalProvenance ??
    catSpec?.generalProvenance ??
    (part.type === "Armor Plate" ||
    part.type === "Structural Block" ||
    part.type === "Front Bumper"
      ? {
          method: "estimated",
          basis: `Adapted from legacy structural part type '${part.type}'`,
          notes: "Material density and mechanical yield strength remain unspecified.",
        }
      : {
          method: "unknown",
          notes: "No structural engineering specification available",
        });

  return {
    category: "structural",
    ...(role && { role }),
    ...(material && { material }),
    ...(plateThicknessM !== undefined && { plateThicknessM }),
    ...(mounting && { mounting }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}

export function buildBatteryElectricalSpecFromSpecs(
  part: RobotPart,
  specs?: HardwareComponentSpecs
): ElectricalComponentSpec {
  if (
    part.electricalCatalogueId &&
    specs?.electricalCatalogueProfile?.id === part.electricalCatalogueId
  ) {
    return buildElectricalSpecFromCatalogueTemplate(part, specs)!;
  }

  const eng = resolveBatteryEngineeringSpecFromSpecs(part, specs);
  const prov = toElectricalProvenanceMeta(eng.generalProvenance);
  const elecProv = toElectricalProvenanceMeta(
    eng.electrical?.provenance ?? eng.generalProvenance
  );

  const nominalV = eng.electrical?.nominalVoltageV;
  const maxV = eng.electrical?.fullyChargedVoltageV;
  const minV = eng.electrical?.cutoffVoltageV;
  const capacityMah = eng.electrical?.capacityMah;

  const maxContinuousDischargeA =
    eng.electrical?.continuousDischargeC !== undefined &&
    capacityMah !== undefined
      ? round2((capacityMah / 1000) * eng.electrical.continuousDischargeC)
      : undefined;
  const peakDischargeA =
    eng.electrical?.burstDischargeC !== undefined && capacityMah !== undefined
      ? round2((capacityMah / 1000) * eng.electrical.burstDischargeC)
      : undefined;

  const unknownFields: string[] = [];
  if (nominalV === undefined) unknownFields.push("nominalVoltageV");
  if (maxV === undefined) unknownFields.push("maxVoltageV");
  if (minV === undefined) unknownFields.push("minOperatingVoltageV");
  if (capacityMah === undefined) unknownFields.push("capacityMah");
  if (maxContinuousDischargeA === undefined) {
    unknownFields.push("maxContinuousDischargeA");
  }
  if (peakDischargeA === undefined) unknownFields.push("peakDischargeA");
  if (eng.electrical?.internalResistanceOhm === undefined) {
    unknownFields.push("internalResistanceOhm");
  }
  if (!eng.connector) unknownFields.push("connector.type");

  const voltageSpec =
    nominalV !== undefined || minV !== undefined || maxV !== undefined
      ? { nominalV, minV, maxV }
      : undefined;
  const currentSpec =
    maxContinuousDischargeA !== undefined || peakDischargeA !== undefined
      ? {
          maxContinuousA: maxContinuousDischargeA,
          peakOrStallA: peakDischargeA,
        }
      : undefined;

  const connectorId = "conn-bat-main";
  const connectors: ElectricalConnectorSpec[] = [
    {
      connectorId,
      connectorType: eng.connector?.type ?? "unknown",
      name: eng.connector
        ? `${eng.connector.type.toUpperCase()} Discharge Lead`
        : "Unspecified Discharge Connector",
      pinCount: 2,
      pinLayout: "2-pin (+ / -)",
      pinDefinitions: [
        { pinNumber: 1, pinId: "pin-bat-pos", label: "BAT+" },
        { pinNumber: 2, pinId: "pin-bat-neg", label: "BAT-" },
      ],
      ratedCurrentA: eng.connector?.ratedCurrentA,
      provenance: eng.connector
        ? prov
        : {
            method: "unknown",
            notes: "Battery connector type unspecified in catalogue preset.",
          },
    },
  ];

  const pins: ElectricalPinSpec[] = [
    {
      pinId: "pin-bat-pos",
      pinName: "BAT+",
      pinNumber: 1,
      pinType: "power",
      role: "power-output",
      direction: "output",
      supportedVoltage: voltageSpec,
      currentLimits: currentSpec,
      signalTypes: [],
      isPower: true,
      connectorId,
      provenance: elecProv,
    },
    {
      pinId: "pin-bat-neg",
      pinName: "BAT- (GND)",
      pinNumber: 2,
      pinType: "ground",
      role: "ground",
      direction: "reference",
      signalTypes: [],
      isGround: true,
      connectorId,
      provenance: elecProv,
    },
  ];

  const interfaces: ElectricalInterfaceSpec[] = [
    {
      interfaceId: "bat-power-out",
      name: "Main DC Power Output (+)",
      role: "power-output",
      voltageSpec,
      currentSpec,
      pinIds: ["pin-bat-pos"],
      connectorId,
      groundReferenceInterfaceId: "bat-gnd",
      provenance: elecProv,
    },
    {
      interfaceId: "bat-gnd",
      name: "Battery Negative / Reference (-)",
      role: "ground",
      pinIds: ["pin-bat-neg"],
      connectorId,
      provenance: elecProv,
    },
  ];

  const batterySpec = eng.electrical
    ? {
        nominalVoltageV: nominalV,
        maxVoltageV: maxV,
        minOperatingVoltageV: minV,
        capacityMah,
        maxContinuousDischargeA,
        peakDischargeA,
        chemistry: eng.chemistry ?? specs?.batteryProfile?.chemistry,
        cellCountS: eng.cellCountS,
        parallelCountP: eng.parallelCountP,
        internalResistanceOhm: eng.electrical.internalResistanceOhm,
      }
    : undefined;

  return {
    specId: `elec-${part.id}`,
    partId: part.id,
    componentType: "battery",
    model: part.name,
    interfaces,
    pins,
    connectors,
    batterySpec,
    assumptions:
      unknownFields.length > 0
        ? [
            "Unspecified discharge ratings, internal resistance, or connector types remain unknown.",
          ]
        : [],
    unknownFields,
    provenance: prov,
  };
}

export function buildMotorElectricalSpecFromSpecs(
  part: RobotPart,
  specs?: HardwareComponentSpecs
): ElectricalComponentSpec {
  if (
    part.electricalCatalogueId &&
    specs?.electricalCatalogueProfile?.id === part.electricalCatalogueId
  ) {
    return buildElectricalSpecFromCatalogueTemplate(part, specs)!;
  }

  const eng = resolveMotorEngineeringSpecFromSpecs(part, specs);
  const el = eng.electrical;
  const prov = toElectricalProvenanceMeta(el?.provenance ?? eng.generalProvenance);

  const unknownFields: string[] = [];
  if (el?.nominalVoltageV === undefined) unknownFields.push("nominalVoltageV");
  if (el?.minVoltageV === undefined) unknownFields.push("minVoltageV");
  if (el?.maxVoltageV === undefined) unknownFields.push("maxVoltageV");
  if (el?.ratedCurrentA === undefined) unknownFields.push("ratedCurrentA");
  if (el?.stallCurrentA === undefined) unknownFields.push("stallCurrentA");
  if (el?.noLoadCurrentA === undefined) unknownFields.push("noLoadCurrentA");

  const electricalPowerW =
    el?.nominalVoltageV !== undefined && el?.ratedCurrentA !== undefined
      ? round2(el.nominalVoltageV * el.ratedCurrentA)
      : undefined;

  const voltageSpec = el
    ? {
        nominalV: el.nominalVoltageV,
        minV: el.minVoltageV,
        maxV: el.maxVoltageV,
      }
    : undefined;
  const currentSpec = el
    ? {
        nominalA: el.ratedCurrentA,
        maxContinuousA: el.ratedCurrentA,
        peakOrStallA: el.stallCurrentA,
      }
    : undefined;

  if (eng.technology === "servo") {
    const connId = "conn-servo-lead";
    unknownFields.push("signalLogicVoltageV");
    const pins: ElectricalPinSpec[] = [
      {
        pinId: "servo-gnd-pin",
        pinName: "GND",
        pinNumber: 1,
        pinType: "ground",
        role: "ground",
        direction: "reference",
        signalTypes: [],
        isGround: true,
        connectorId: connId,
        provenance: prov,
      },
      {
        pinId: "servo-vcc",
        pinName: "V+",
        pinNumber: 2,
        pinType: "power",
        role: "power-input",
        direction: "input",
        supportedVoltage: voltageSpec,
        currentLimits: currentSpec,
        signalTypes: [],
        isPower: true,
        connectorId: connId,
        provenance: prov,
      },
      {
        pinId: "servo-sig",
        pinName: "PWM SIG",
        pinNumber: 3,
        pinType: "signal",
        role: "signal-input",
        direction: "input",
        supportedVoltage: undefined,
        signalTypes: ["pwm"],
        pwmCapable: true,
        connectorId: connId,
        provenance: prov,
      },
    ];

    return {
      specId: `elec-${part.id}`,
      partId: part.id,
      componentType: "servo",
      model: part.name,
      interfaces: [
        {
          interfaceId: "servo-pwr-in",
          name: "Servo Power Input (V+)",
          role: "power-input",
          voltageSpec,
          currentSpec,
          pinIds: ["servo-vcc"],
          connectorId: connId,
          groundReferenceInterfaceId: "servo-gnd",
          provenance: prov,
        },
        {
          interfaceId: "servo-pwm-in",
          name: "PWM Position Signal",
          role: "signal-input",
          voltageSpec: undefined,
          supportedSignals: ["pwm"],
          pinIds: ["servo-sig"],
          connectorId: connId,
          groundReferenceInterfaceId: "servo-gnd",
          provenance: prov,
        },
        {
          interfaceId: "servo-gnd",
          name: "Ground Reference (GND)",
          role: "ground",
          pinIds: ["servo-gnd-pin"],
          connectorId: connId,
          provenance: prov,
        },
      ],
      pins,
      connectors: [
        {
          connectorId: connId,
          connectorType: "dupont-header",
          name: "3-Pin Servo Lead",
          pinCount: 3,
          pinDefinitions: [
            { pinNumber: 1, pinId: "servo-gnd-pin", label: "GND" },
            { pinNumber: 2, pinId: "servo-vcc", label: "V+" },
            { pinNumber: 3, pinId: "servo-sig", label: "PWM SIG" },
          ],
          provenance: {
            method: "estimated",
            basis: "Standard 3-pin JR/Futaba hobby servo header.",
          },
        },
      ],
      motorSpec: {
        nominalVoltageV: el?.nominalVoltageV,
        minVoltageV: el?.minVoltageV,
        maxVoltageV: el?.maxVoltageV,
        ratedCurrentA: el?.ratedCurrentA,
        stallCurrentA: el?.stallCurrentA,
        noLoadCurrentA: el?.noLoadCurrentA,
        electricalPowerW,
        reversiblePolarity: false,
      },
      assumptions:
        unknownFields.length > 0
          ? [
              "Catalogue servo preset omits verified voltage, signal logic level, or current curves.",
            ]
          : [],
      unknownFields,
      provenance: prov,
    };
  }

  if (
    eng.technology === "brushless-dc-sensorless" ||
    eng.technology === "brushless-dc-sensored"
  ) {
    if (specs?.electricalCatalogueProfile?.electricalSpecTemplate) {
      return buildElectricalSpecFromCatalogueTemplate(part, specs)!;
    }

    const blPins: ElectricalPinSpec[] = [
      {
        pinId: "pin-bl-phase-u",
        pinName: "Phase U",
        pinNumber: 1,
        pinType: "power",
        role: "power-input",
        direction: "input",
        supportedVoltage: voltageSpec,
        currentLimits: currentSpec,
        signalTypes: ["pwm"],
        pwmCapable: true,
        isPower: true,
        provenance: prov,
      },
      {
        pinId: "pin-bl-phase-v",
        pinName: "Phase V",
        pinNumber: 2,
        pinType: "power",
        role: "power-input",
        direction: "input",
        supportedVoltage: voltageSpec,
        currentLimits: currentSpec,
        signalTypes: ["pwm"],
        pwmCapable: true,
        isPower: true,
        provenance: prov,
      },
      {
        pinId: "pin-bl-phase-w",
        pinName: "Phase W",
        pinNumber: 3,
        pinType: "power",
        role: "power-input",
        direction: "input",
        supportedVoltage: voltageSpec,
        currentLimits: currentSpec,
        signalTypes: ["pwm"],
        pwmCapable: true,
        isPower: true,
        provenance: prov,
      },
    ];

    return {
      specId: `elec-${part.id}`,
      partId: part.id,
      componentType: "motor",
      model: part.name,
      interfaces: [
        {
          interfaceId: "bl-motor-drive-input",
          name: "3-Phase Brushless Drive Input (U/V/W)",
          role: "power-input",
          voltageSpec,
          currentSpec,
          supportedSignals: ["pwm"],
          pinIds: blPins.map((p) => p.pinId),
          reversiblePolarity: false,
          constraints: [
            "Requires a 3-phase brushless ESC; not compatible with brushed DC H-bridges.",
          ],
          provenance: prov,
        },
      ],
      pins: blPins,
      connectors: [],
      motorSpec: {
        phaseTopology: "brushless-3phase",
        nominalVoltageV: el?.nominalVoltageV,
        minVoltageV: el?.minVoltageV,
        maxVoltageV: el?.maxVoltageV,
        ratedCurrentA: el?.ratedCurrentA,
        stallCurrentA: el?.stallCurrentA,
        noLoadCurrentA: el?.noLoadCurrentA,
        electricalPowerW,
        reversiblePolarity: false,
      },
      assumptions: [
        "3-phase brushless motor reversed by phase-lead swap or ESC configuration (`reversiblePolarity: false`).",
      ],
      unknownFields,
      provenance: prov,
    };
  }

  const pins: ElectricalPinSpec[] = [
    {
      pinId: "pin-motor-a",
      pinName: "Terminal A (M+)",
      pinNumber: 1,
      pinType: "power",
      role: "power-input",
      direction: "input",
      supportedVoltage: voltageSpec,
      currentLimits: currentSpec,
      signalTypes: ["pwm"],
      pwmCapable: true,
      isPower: true,
      connectorId: "conn-motor-leads",
      provenance: prov,
    },
    {
      pinId: "pin-motor-b",
      pinName: "Terminal B (M- / Return)",
      pinNumber: 2,
      pinType: "mixed",
      role: "power-bidirectional",
      direction: "bidirectional",
      supportedVoltage: voltageSpec,
      currentLimits: currentSpec,
      signalTypes: ["pwm"],
      pwmCapable: true,
      isPower: true,
      connectorId: "conn-motor-leads",
      constraints: ["H-bridge / bidirectional reversible DC input terminal pair"],
      provenance: prov,
    },
  ];

  const connectors: ElectricalConnectorSpec[] = [
    {
      connectorId: "conn-motor-leads",
      connectorType: "unknown",
      name: "Motor Power Lead Pair",
      pinCount: 2,
      pinLayout: "2-wire DC drive",
      pinDefinitions: [
        { pinNumber: 1, pinId: "pin-motor-a", label: "M+" },
        { pinNumber: 2, pinId: "pin-motor-b", label: "M-" },
      ],
      provenance: {
        method: "unknown",
        notes: "Motor connector termination unspecified in catalogue preset.",
      },
    },
  ];

  const interfaces: ElectricalInterfaceSpec[] = [
    {
      interfaceId: "motor-drive-input",
      name: "DC Drive Power Input (M+/M-)",
      role: "power-input",
      voltageSpec,
      currentSpec,
      supportedSignals: ["pwm"],
      pinIds: ["pin-motor-a", "pin-motor-b"],
      connectorId: "conn-motor-leads",
      reversiblePolarity: true,
      provenance: prov,
    },
  ];

  return {
    specId: `elec-${part.id}`,
    partId: part.id,
    componentType: "motor",
    model: part.name,
    interfaces,
    pins,
    connectors,
    motorSpec: {
      nominalVoltageV: el?.nominalVoltageV,
      minVoltageV: el?.minVoltageV,
      maxVoltageV: el?.maxVoltageV,
      ratedCurrentA: el?.ratedCurrentA,
      stallCurrentA: el?.stallCurrentA,
      noLoadCurrentA: el?.noLoadCurrentA,
      electricalPowerW,
      reversiblePolarity: true,
    },
    assumptions:
      unknownFields.length > 0
        ? ["Catalogue motor preset omits verified winding voltage and current curves."]
        : [],
    unknownFields,
    provenance: prov,
  };
}

export function buildControllerElectricalSpecFromSpecs(
  part: RobotPart,
  specs?: HardwareComponentSpecs
): ElectricalComponentSpec {
  if (
    part.electricalCatalogueId &&
    specs?.electricalCatalogueProfile?.id === part.electricalCatalogueId
  ) {
    return buildElectricalSpecFromCatalogueTemplate(part, specs)!;
  }

  const eng = resolveControllerEngineeringSpecFromSpecs(part, specs);
  const el = eng.electrical;
  const ifaceMeta = eng.interfaces;
  const prov = toElectricalProvenanceMeta(el?.provenance ?? eng.generalProvenance);

  const logicV = el?.logicLevelV;
  const vinRange = el?.inputVoltageRangeV;
  const protocols = (ifaceMeta?.supportedProtocols ??
    []) as readonly ElectricalSignalType[];
  const digitalCount = ifaceMeta?.digitalIoPins ?? 0;
  const pwmCount = ifaceMeta?.pwmOutputs ?? 0;
  const analogCount = ifaceMeta?.analogInputs ?? 0;

  const logicRailVoltage =
    logicV !== undefined
      ? {
          nominalV: logicV,
          minV: round2(logicV * 0.95),
          maxV: round2(logicV * 1.05),
          logicLevelV: logicV,
        }
      : undefined;

  const signalPinVoltage =
    logicV !== undefined
      ? { nominalV: logicV, minV: 0, maxV: logicV, logicLevelV: logicV }
      : undefined;

  const controllerPowerDraw =
    el?.idleCurrentA !== undefined
      ? { nominalA: el.idleCurrentA, maxContinuousA: el.idleCurrentA }
      : undefined;

  const pins: ElectricalPinSpec[] = [
    {
      pinId: "pin-vin",
      pinName: "VIN",
      pinNumber: "VIN",
      pinType: "power",
      role: "power-input",
      direction: "input",
      supportedVoltage: vinRange
        ? { minV: vinRange.minV, maxV: vinRange.maxV }
        : undefined,
      currentLimits: controllerPowerDraw,
      signalTypes: [],
      isPower: true,
      connectorId: "conn-ctrl-power",
      provenance: prov,
    },
    {
      pinId: "pin-vcc",
      pinName: logicV ? `${logicV}V Logic Rail` : "Logic Rail",
      pinNumber: "VCC",
      pinType: "power",
      role: "power-output",
      direction: "output",
      supportedVoltage: logicRailVoltage,
      currentLimits: el?.maxLogicRailCurrentA
        ? { maxContinuousA: el.maxLogicRailCurrentA }
        : undefined,
      signalTypes: [],
      isPower: true,
      connectorId: "conn-ctrl-header",
      provenance: prov,
    },
    {
      pinId: "pin-gnd",
      pinName: "GND",
      pinNumber: "GND",
      pinType: "ground",
      role: "ground",
      direction: "reference",
      signalTypes: [],
      isGround: true,
      connectorId: "conn-ctrl-power",
      provenance: prov,
    },
  ];

  const pwmPinCountCapped = Math.min(pwmCount, 4);
  for (let i = 0; i < pwmPinCountCapped; i++) {
    pins.push({
      pinId: `pin-pwm-${i}`,
      pinName: `PWM${i + 1}`,
      pinNumber: `D${i + 3}`,
      pinType: "signal",
      role: "signal-bidirectional",
      direction: "bidirectional",
      supportedVoltage: signalPinVoltage,
      signalTypes: ["digital", "pwm"],
      digitalCapable: true,
      pwmCapable: true,
      analogCapable: false,
      connectorId: "conn-ctrl-header",
      constraints: logicV ? [`Logic tolerant up to ${logicV}V`] : undefined,
      provenance: prov,
    });
  }

  const analogPinCountCapped = Math.min(analogCount, 2);
  for (let i = 0; i < analogPinCountCapped; i++) {
    pins.push({
      pinId: `pin-adc-${i}`,
      pinName: `ADC${i}`,
      pinNumber: `A${i}`,
      pinType: "signal",
      role: "signal-input",
      direction: "input",
      supportedVoltage: signalPinVoltage,
      signalTypes: ["analog", "digital"],
      digitalCapable: true,
      analogCapable: true,
      pwmCapable: false,
      connectorId: "conn-ctrl-header",
      constraints: ["Analog ADC input channel (not a high-current output)"],
      provenance: prov,
    });
  }

  if (protocols.length > 0) {
    pins.push({
      pinId: "pin-comm-bus",
      pinName: `Bus (${protocols
        .slice(0, 3)
        .map((p) => p.toUpperCase())
        .join("/")})`,
      pinNumber: "BUS",
      pinType: "signal",
      role: "signal-bidirectional",
      direction: "bidirectional",
      supportedVoltage: signalPinVoltage,
      signalTypes: protocols,
      digitalCapable: true,
      communicationCapabilities: protocols,
      connectorId: "conn-ctrl-header",
      provenance: prov,
    });
  }

  const hasSignalPins = pins.some((p) => p.pinType === "signal");
  if (!hasSignalPins && digitalCount > 0) {
    const dioCount = Math.min(digitalCount, 2);
    for (let i = 0; i < dioCount; i++) {
      pins.push({
        pinId: `pin-dio-${i}`,
        pinName: `DIO${i}`,
        pinNumber: `D${i}`,
        pinType: "signal",
        role: "signal-bidirectional",
        direction: "bidirectional",
        supportedVoltage: signalPinVoltage,
        signalTypes: ["digital"],
        digitalCapable: true,
        analogCapable: false,
        pwmCapable: false,
        connectorId: "conn-ctrl-header",
        provenance: prov,
      });
    }
  }

  const supportedSignals: ElectricalSignalType[] = Array.from(
    new Set<ElectricalSignalType>([
      ...(digitalCount > 0 ? (["digital"] as const) : []),
      ...(pwmCount > 0 ? (["pwm"] as const) : []),
      ...(analogCount > 0 ? (["analog"] as const) : []),
      ...protocols,
    ])
  );

  const interfaces: ElectricalInterfaceSpec[] = [
    {
      interfaceId: "ctrl-power-in",
      name: "Controller Power Input (VIN)",
      role: "power-input",
      voltageSpec: vinRange
        ? { minV: vinRange.minV, maxV: vinRange.maxV }
        : undefined,
      currentSpec: controllerPowerDraw,
      pinIds: ["pin-vin"],
      connectorId: "conn-ctrl-power",
      groundReferenceInterfaceId: "ctrl-gnd",
      provenance: prov,
    },
    {
      interfaceId: "ctrl-logic-vcc",
      name: logicV ? `Regulated ${logicV}V Logic Rail` : "Regulated Logic Rail",
      role: "power-output",
      voltageSpec: logicRailVoltage,
      currentSpec: el?.maxLogicRailCurrentA
        ? { maxContinuousA: el.maxLogicRailCurrentA }
        : undefined,
      pinIds: ["pin-vcc"],
      connectorId: "conn-ctrl-header",
      groundReferenceInterfaceId: "ctrl-gnd",
      provenance: prov,
    },
    {
      interfaceId: "ctrl-gnd",
      name: "Controller Ground (GND)",
      role: "ground",
      pinIds: ["pin-gnd"],
      connectorId: "conn-ctrl-power",
      provenance: prov,
    },
    {
      interfaceId: "ctrl-gpio-signals",
      name: "GPIO / PWM / Bus Signals",
      role: "signal-bidirectional",
      voltageSpec:
        logicV !== undefined
          ? { nominalV: logicV, logicLevelV: logicV, maxV: logicV }
          : undefined,
      supportedSignals,
      pinIds: pins.filter((p) => p.pinType === "signal").map((p) => p.pinId),
      connectorId: "conn-ctrl-header",
      groundReferenceInterfaceId: "ctrl-gnd",
      provenance: prov,
    },
  ];

  const templatePowerConnector =
    specs?.electricalCatalogueProfile?.electricalSpecTemplate.connectors.find(
      (c) => c.connectorId.endsWith("-pwr-conn")
    );
  const hasKnownPowerConnector =
    templatePowerConnector !== undefined &&
    templatePowerConnector.connectorType !== "unknown";

  const headerPins = pins.filter((p) => p.connectorId === "conn-ctrl-header");
  const connectors: ElectricalConnectorSpec[] = [
    {
      connectorId: "conn-ctrl-power",
      connectorType: hasKnownPowerConnector
        ? templatePowerConnector.connectorType
        : "unknown",
      name: "Board Power Supply Input",
      pinCount: 2,
      pinDefinitions: [
        { pinNumber: 1, pinId: "pin-vin", label: "VIN" },
        { pinNumber: 2, pinId: "pin-gnd", label: "GND" },
      ],
      provenance: hasKnownPowerConnector
        ? prov
        : {
            method: "unknown",
            notes: "Board power connector type unspecified in controller preset.",
          },
    },
    {
      connectorId: "conn-ctrl-header",
      connectorType: "pin-header",
      name: "Standard GPIO Header",
      pinCount: headerPins.length,
      pinDefinitions: headerPins.map((p) => ({
        pinNumber: p.pinNumber ?? p.pinId,
        pinId: p.pinId,
        label: p.pinName,
      })),
      provenance: prov,
    },
  ];

  const unknownFields: string[] = [];
  if (el?.idleCurrentA === undefined) unknownFields.push("idleCurrentA");
  if (!vinRange) unknownFields.push("inputVoltageRangeV");
  if (!logicV) unknownFields.push("logicLevelV");
  if (!hasKnownPowerConnector) unknownFields.push("powerConnector.type");

  return {
    specId: `elec-${part.id}`,
    partId: part.id,
    componentType: "controller",
    model: part.name,
    interfaces,
    pins,
    connectors,
    controllerSpec: {
      boardArchitecture:
        eng.processorArchitecture ?? specs?.controllerProfile?.processor,
      logicLevelV: logicV,
      inputVoltageRangeV: vinRange,
      idleCurrentA: el?.idleCurrentA,
      maxLogicRailCurrentA: el?.maxLogicRailCurrentA,
      gpioCount: digitalCount || undefined,
      digitalPinCount: digitalCount || undefined,
      analogPinCount: analogCount || undefined,
      pwmPinCount: pwmCount || undefined,
      communicationProtocols: protocols,
    },
    assumptions: [
      "Representative pin subset modeled from controller interface capabilities; individual MCU datasheet multiplexing rules are simplified.",
    ],
    unknownFields,
    provenance: prov,
  };
}

type SensorSignalPort = {
  readonly interfaceId: string;
  readonly name: string;
  readonly pinId: string;
  readonly pinName: string;
  readonly role: "signal-input" | "signal-output" | "signal-bidirectional";
  readonly direction: "input" | "output" | "bidirectional";
  readonly signalType: ElectricalSignalType;
};

function getSensorSignalPorts(
  protocol: "GPIO" | "I2C" | "UART" | "Analog" | (string & {})
): SensorSignalPort[] {
  switch (protocol) {
    case "GPIO":
    default:
      return [
        {
          interfaceId: "sensor-gpio-in",
          name: "Sensor GPIO Input",
          pinId: "sensor-gpio-in",
          pinName: "GPIO IN",
          role: "signal-input",
          direction: "input",
          signalType: "digital",
        },
        {
          interfaceId: "sensor-gpio-out",
          name: "Sensor GPIO Output",
          pinId: "sensor-gpio-out",
          pinName: "GPIO OUT",
          role: "signal-output",
          direction: "output",
          signalType: "digital",
        },
      ];
    case "I2C":
      return [
        {
          interfaceId: "sensor-i2c-sda",
          name: "I2C SDA",
          pinId: "sensor-sda",
          pinName: "SDA",
          role: "signal-bidirectional",
          direction: "bidirectional",
          signalType: "i2c",
        },
        {
          interfaceId: "sensor-i2c-scl",
          name: "I2C SCL",
          pinId: "sensor-scl",
          pinName: "SCL",
          role: "signal-bidirectional",
          direction: "bidirectional",
          signalType: "i2c",
        },
      ];
    case "UART":
      return [
        {
          interfaceId: "sensor-uart-rx",
          name: "UART RX",
          pinId: "sensor-uart-rx",
          pinName: "RX",
          role: "signal-input",
          direction: "input",
          signalType: "uart",
        },
        {
          interfaceId: "sensor-uart-tx",
          name: "UART TX",
          pinId: "sensor-uart-tx",
          pinName: "TX",
          role: "signal-output",
          direction: "output",
          signalType: "uart",
        },
      ];
    case "Analog":
      return [
        {
          interfaceId: "sensor-analog-out",
          name: "Analog Output",
          pinId: "sensor-analog-out",
          pinName: "ANALOG OUT",
          role: "signal-output",
          direction: "output",
          signalType: "analog",
        },
      ];
  }
}

export function buildSensorElectricalSpecFromSpecs(
  part: RobotPart,
  specs?: HardwareComponentSpecs
): ElectricalComponentSpec | null {
  if (
    part.electricalCatalogueId &&
    specs?.electricalCatalogueProfile?.id === part.electricalCatalogueId
  ) {
    return buildElectricalSpecFromCatalogueTemplate(part, specs);
  }

  const sp = specs?.sensorProfile;
  if (!sp) return null;

  const electrical = part.electrical ?? sp.workshopElectrical;
  const nominalV = electrical.nominalVoltageV;
  const minV = electrical.minVoltageV ?? nominalV;
  const maxV = electrical.maxVoltageV ?? nominalV;
  const powerVoltage =
    nominalV !== undefined || minV !== undefined || maxV !== undefined
      ? { nominalV, minV, maxV }
      : undefined;
  const signalVoltage =
    nominalV !== undefined
      ? { nominalV, minV: 0, maxV: nominalV, logicLevelV: nominalV }
      : undefined;
  const currentLimits =
    electrical.continuousCurrentA !== undefined ||
    electrical.peakCurrentA !== undefined
      ? {
          nominalA: electrical.continuousCurrentA,
          maxContinuousA: electrical.continuousCurrentA,
          peakOrStallA: electrical.peakCurrentA,
        }
      : undefined;
  const provenance: ElectricalProvenance = {
    method: "estimated",
    basis: "Electrical values and interface protocol from the robot-builder sensor catalogue.",
  };
  const connectorId = "sensor-header";
  const signalPorts = getSensorSignalPorts(sp.interfaceProtocol);
  const pins: ElectricalPinSpec[] = [
    {
      pinId: "sensor-vcc",
      pinName: "VCC",
      pinNumber: 1,
      pinType: "power",
      role: "power-input",
      direction: "input",
      supportedVoltage: powerVoltage,
      currentLimits,
      signalTypes: [],
      isPower: true,
      connectorId,
      provenance,
    },
    ...signalPorts.map((port, index) => ({
      pinId: port.pinId,
      pinName: port.pinName,
      pinNumber: index + 2,
      pinType: "signal" as const,
      role: port.role,
      direction: port.direction,
      supportedVoltage: signalVoltage,
      signalTypes: [port.signalType],
      digitalCapable: port.signalType === "digital",
      analogCapable: port.signalType === "analog",
      communicationCapabilities:
        port.signalType === "i2c" || port.signalType === "uart"
          ? [port.signalType]
          : undefined,
      connectorId,
      provenance,
    })),
    {
      pinId: "sensor-gnd",
      pinName: "GND",
      pinNumber: signalPorts.length + 2,
      pinType: "ground",
      role: "ground",
      direction: "reference",
      signalTypes: [],
      isGround: true,
      connectorId,
      provenance,
    },
  ];
  const interfaces: ElectricalInterfaceSpec[] = [
    {
      interfaceId: "sensor-power-in",
      name: "Sensor Power Input (VCC)",
      role: "power-input",
      voltageSpec: powerVoltage,
      currentSpec: currentLimits,
      pinIds: ["sensor-vcc"],
      connectorId,
      groundReferenceInterfaceId: "sensor-ground",
      provenance,
    },
    {
      interfaceId: "sensor-ground",
      name: "Sensor Ground (GND)",
      role: "ground",
      pinIds: ["sensor-gnd"],
      connectorId,
      provenance,
    },
    ...signalPorts.map((port) => ({
      interfaceId: port.interfaceId,
      name: port.name,
      role: port.role,
      voltageSpec: signalVoltage,
      supportedSignals: [port.signalType],
      pinIds: [port.pinId],
      connectorId,
      groundReferenceInterfaceId: "sensor-ground",
      provenance,
    })),
  ];

  return {
    specId: `elec-${part.id}`,
    partId: part.id,
    componentType: "sensor",
    model: specs.name,
    interfaces,
    pins,
    connectors: [
      {
        connectorId,
        connectorType: "pin-header",
        name: "Sensor Header",
        pinCount: pins.length,
        pinDefinitions: pins.map((pin) => ({
          pinNumber: pin.pinNumber ?? pin.pinId,
          pinId: pin.pinId,
          label: pin.pinName,
        })),
        provenance,
      },
    ],
    assumptions: [
      "Signal ports are representative protocol-level interfaces; board-specific pinouts are not modeled.",
      "When only nominal voltage is available, it is used as the voltage compatibility bound.",
      "Signal voltage is estimated from nominal supply voltage because separate logic-level data is unavailable.",
    ],
    unknownFields: [
      ...(powerVoltage ? [] : ["nominalVoltageV"]),
      ...(currentLimits ? [] : ["continuousCurrentA"]),
    ],
    provenance,
  };
}

export const defaultBatteryBehavior: HardwareBatteryBehavior = {
  resolveOpenCircuitVoltage(battery, options) {
    if (
      options?.openCircuitVoltageV !== undefined &&
      Number.isFinite(options.openCircuitVoltageV) &&
      options.openCircuitVoltageV > 0
    ) {
      return options.openCircuitVoltageV;
    }
    if (
      battery?.fullyChargedVoltageV !== undefined &&
      Number.isFinite(battery.fullyChargedVoltageV) &&
      battery.fullyChargedVoltageV > 0
    ) {
      return battery.fullyChargedVoltageV;
    }
    if (
      battery?.nominalVoltageV !== undefined &&
      Number.isFinite(battery.nominalVoltageV) &&
      battery.nominalVoltageV > 0
    ) {
      return battery.nominalVoltageV;
    }
    return DEFAULT_BATTERY_NOMINAL_VOLTAGE_V;
  },
  resolveCutoffVoltage(battery, options) {
    if (
      options?.cutoffVoltageV !== undefined &&
      Number.isFinite(options.cutoffVoltageV) &&
      options.cutoffVoltageV > 0
    ) {
      return options.cutoffVoltageV;
    }
    if (
      battery?.cutoffVoltageV !== undefined &&
      Number.isFinite(battery.cutoffVoltageV) &&
      battery.cutoffVoltageV > 0
    ) {
      return battery.cutoffVoltageV;
    }
    if (battery?.nominalVoltageV !== undefined && battery.nominalVoltageV > 0) {
      return (
        battery.nominalVoltageV *
        (DEFAULT_LIPO_CELL_CUTOFF_V / DEFAULT_LIPO_CELL_NOMINAL_V)
      );
    }
    return (
      DEFAULT_BATTERY_NOMINAL_VOLTAGE_V *
      (DEFAULT_LIPO_CELL_CUTOFF_V / DEFAULT_LIPO_CELL_NOMINAL_V)
    );
  },
  calculateTerminalVoltage(openCircuitVoltageV, currentDrawA, internalResistanceOhm) {
    if (!Number.isFinite(openCircuitVoltageV) || openCircuitVoltageV <= 0) {
      return 0;
    }
    const i = Math.max(0, Number.isFinite(currentDrawA) ? currentDrawA : 0);
    const r = Math.max(
      0,
      Number.isFinite(internalResistanceOhm)
        ? internalResistanceOhm
        : DEFAULT_BATTERY_INTERNAL_RESISTANCE_OHM
    );
    return Math.max(0, openCircuitVoltageV - i * r);
  },
};

export const defaultDcMotorBehavior: HardwareMotorBehavior = {
  calculateTorque({
    stallTorqueNm,
    noLoadAngularVelocityRadPerSec,
    throttle,
    currentAngularVelocityRadPerSec,
  }) {
    if (
      !Number.isFinite(stallTorqueNm) ||
      stallTorqueNm <= 0 ||
      !Number.isFinite(noLoadAngularVelocityRadPerSec) ||
      noLoadAngularVelocityRadPerSec <= 0
    ) {
      return {
        torqueNm: 0,
        operatingAngularVelocityRadPerSec: currentAngularVelocityRadPerSec,
        isOverspeed: false,
        isPlugging: false,
      };
    }

    const u = Math.max(-1.0, Math.min(1.0, throttle));
    const omega = Number.isFinite(currentAngularVelocityRadPerSec)
      ? currentAngularVelocityRadPerSec
      : 0;

    if (Math.abs(u) < 1e-6) {
      return {
        torqueNm: 0,
        operatingAngularVelocityRadPerSec: omega,
        isOverspeed: false,
        isPlugging: false,
      };
    }

    if (u > 0) {
      const commandedNoLoadOmega = u * noLoadAngularVelocityRadPerSec;
      const isOverspeed = omega >= commandedNoLoadOmega;
      const isPlugging = omega < 0;
      if (isOverspeed) {
        return {
          torqueNm: 0,
          operatingAngularVelocityRadPerSec: omega,
          isOverspeed: true,
          isPlugging: false,
        };
      }
      const rawTorque =
        stallTorqueNm * (u - omega / noLoadAngularVelocityRadPerSec);
      return {
        torqueNm: Math.max(0, Math.min(stallTorqueNm, rawTorque)),
        operatingAngularVelocityRadPerSec: omega,
        isOverspeed: false,
        isPlugging,
      };
    }

    const commandedReverseNoLoadOmega = u * noLoadAngularVelocityRadPerSec;
    const isOverspeed = omega <= commandedReverseNoLoadOmega;
    const isPlugging = omega > 0;
    if (isOverspeed) {
      return {
        torqueNm: 0,
        operatingAngularVelocityRadPerSec: omega,
        isOverspeed: true,
        isPlugging: false,
      };
    }
    const rawTorque =
      stallTorqueNm * (u - omega / noLoadAngularVelocityRadPerSec);
    return {
      torqueNm: Math.min(0, Math.max(-stallTorqueNm, rawTorque)),
      operatingAngularVelocityRadPerSec: omega,
      isOverspeed: false,
      isPlugging,
    };
  },
  estimateCurrent({
    motor,
    throttle,
    currentShaftAngularVelocityRadPerSec,
    operatingVoltageV,
  }) {
    if (
      !Number.isFinite(operatingVoltageV) ||
      operatingVoltageV <= 0 ||
      motor.stallTorqueNm <= 0 ||
      motor.noLoadAngularVelocityRadPerSec <= 0
    ) {
      return 0;
    }

    const u = Math.max(-1.0, Math.min(1.0, throttle));
    if (Math.abs(u) < 1e-6) return 0;

    const vNom =
      motor.nominalVoltageV !== undefined && motor.nominalVoltageV > 0
        ? motor.nominalVoltageV
        : DEFAULT_BATTERY_NOMINAL_VOLTAGE_V;
    const kt = vNom / motor.noLoadAngularVelocityRadPerSec;
    const iStallNominal =
      motor.stallCurrentA !== undefined && motor.stallCurrentA > 0
        ? motor.stallCurrentA
        : motor.stallTorqueNm / kt;
    const windingResistanceOhm = vNom / iStallNominal;
    const vApplied = Math.abs(u) * operatingVoltageV;
    const movingInCommandDirection =
      (u > 0 && currentShaftAngularVelocityRadPerSec > 0) ||
      (u < 0 && currentShaftAngularVelocityRadPerSec < 0);
    const speedMagnitude = Math.abs(currentShaftAngularVelocityRadPerSec);
    const vBackEmf = movingInCommandDirection
      ? Math.min(vApplied, kt * speedMagnitude)
      : 0;
    const maxOperatingStallCurrent =
      iStallNominal * (operatingVoltageV / vNom);
    const currentA = (vApplied - vBackEmf) / windingResistanceOhm;
    return Math.max(0, Math.min(maxOperatingStallCurrent, currentA));
  },
};

export function createBatteryLogic(): HardwareComponentLogic {
  return {
    resolveElectricalSpec: buildBatteryElectricalSpecFromSpecs,
    resolveEngineeringSpec: resolveBatteryEngineeringSpecFromSpecs,
    batteryBehavior: defaultBatteryBehavior,
  };
}

export function createControllerLogic(): HardwareComponentLogic {
  return {
    resolveElectricalSpec: buildControllerElectricalSpecFromSpecs,
    resolveEngineeringSpec: resolveControllerEngineeringSpecFromSpecs,
  };
}

export interface BrushlessOutrunnerParams {
  /** Velocity constant in RPM per volt (no-load ideal). */
  readonly kvRpmPerV: number;
  /** No-load idling current in amps. */
  readonly noLoadCurrentA: number;
  /** Effective phase-to-phase resistance including ESC/leads (ohms). */
  readonly effectiveResistanceOhm: number;
  /** Continuous rated current limit (amps). */
  readonly ratedCurrentA: number;
  /** ESC-safe short-duration burst current limit (amps). */
  readonly peakBurstCurrentA: number;
}

export interface BrushlessOperatingPoint {
  readonly supplyVoltageV: number;
  readonly currentA: number;
  readonly backEmfV: number;
  readonly rpm: number;
  readonly omegaRadPerSec: number;
  readonly torqueNm: number;
  readonly electricalPowerW: number;
  readonly mechanicalPowerW: number;
  readonly efficiency: number;
  readonly isBurstCurrent: boolean;
}

export function getTorqueConstantNmPerA(kvRpmPerV: number): number {
  if (!Number.isFinite(kvRpmPerV) || kvRpmPerV <= 0) return 0;
  const kvRadPerSecPerV = (kvRpmPerV * 2 * Math.PI) / 60;
  return 1 / kvRadPerSecPerV;
}

export function computeBrushlessOperatingPoint(
  voltageV: number,
  currentA: number,
  params: BrushlessOutrunnerParams
): BrushlessOperatingPoint {
  const v = Math.max(0, Number.isFinite(voltageV) ? voltageV : 0);
  const i = Math.max(0, Number.isFinite(currentA) ? currentA : 0);
  const kt = getTorqueConstantNmPerA(params.kvRpmPerV);
  const backEmfV = Math.max(0, v - i * Math.max(0, params.effectiveResistanceOhm));
  const rpm = backEmfV * Math.max(0, params.kvRpmPerV);
  const omegaRadPerSec = (rpm * 2 * Math.PI) / 60;
  const torqueNm = Math.max(0, kt * (i - Math.max(0, params.noLoadCurrentA)));
  const electricalPowerW = v * i;
  const mechanicalPowerW = torqueNm * omegaRadPerSec;

  return {
    supplyVoltageV: v,
    currentA: i,
    backEmfV,
    rpm,
    omegaRadPerSec,
    torqueNm,
    electricalPowerW,
    mechanicalPowerW,
    efficiency: electricalPowerW > 1e-6 ? mechanicalPowerW / electricalPowerW : 0,
    isBurstCurrent: i > params.ratedCurrentA,
  };
}

/**
 * Theoretical locked-rotor current at the given supply voltage (`V / R_eff`).
 * Distinct from ESC-safe burst current limits — windings overheat well below this value.
 */
export function estimateLockedRotorCurrentA(
  voltageV: number,
  params: BrushlessOutrunnerParams
): number {
  if (!Number.isFinite(params.effectiveResistanceOhm) || params.effectiveResistanceOhm <= 0) {
    return 0;
  }
  return Math.max(0, Number.isFinite(voltageV) ? voltageV : 0) / params.effectiveResistanceOhm;
}

export function createBrushlessOutrunnerLogic(
  params: BrushlessOutrunnerParams
): HardwareComponentLogic {
  const kt = getTorqueConstantNmPerA(params.kvRpmPerV);
  const resistanceOhm = Math.max(1e-4, params.effectiveResistanceOhm);

  return {
    resolveElectricalSpec: buildMotorElectricalSpecFromSpecs,
    resolveEngineeringSpec: resolveMotorEngineeringSpecFromSpecs,
    motorBehavior: {
      calculateTorque: defaultDcMotorBehavior.calculateTorque,
      estimateCurrent({
        throttle,
        currentShaftAngularVelocityRadPerSec,
        operatingVoltageV,
      }) {
        if (!Number.isFinite(operatingVoltageV) || operatingVoltageV <= 0) {
          return 0;
        }
        const u = Math.max(-1.0, Math.min(1.0, throttle));
        if (Math.abs(u) < 1e-6) return 0;

        const vApplied = Math.abs(u) * operatingVoltageV;
        const movingInCommandDirection =
          (u > 0 && currentShaftAngularVelocityRadPerSec > 0) ||
          (u < 0 && currentShaftAngularVelocityRadPerSec < 0);
        const speedMagnitude = Math.abs(currentShaftAngularVelocityRadPerSec);
        const vBackEmf = movingInCommandDirection
          ? Math.min(vApplied, kt * speedMagnitude)
          : 0;
        const rawCurrentA = (vApplied - vBackEmf) / resistanceOhm;
        const noLoadFloorA = Math.max(0, params.noLoadCurrentA) * Math.abs(u);
        return Math.max(
          0,
          Math.min(params.peakBurstCurrentA, Math.max(noLoadFloorA, rawCurrentA))
        );
      },
    },
  };
}

export function createDcMotorLogic(): HardwareComponentLogic {
  return {
    resolveElectricalSpec: buildMotorElectricalSpecFromSpecs,
    resolveEngineeringSpec: resolveMotorEngineeringSpecFromSpecs,
    motorBehavior: defaultDcMotorBehavior,
  };
}

export function createWheelLogic(): HardwareComponentLogic {
  return {
    resolveEngineeringSpec: resolveWheelEngineeringSpecFromSpecs,
    wheelBehavior: {
      isCompatibleWithMotor(motorCatalogueId, specs) {
        return (
          (
            specs.wheelProfile?.compatibleMotorIds as
              | readonly string[]
              | undefined
          )?.includes(motorCatalogueId) ?? true
        );
      },
    },
  };
}

export function createStructuralLogic(): HardwareComponentLogic {
  return {
    resolveEngineeringSpec: resolveStructuralEngineeringSpecFromSpecs,
  };
}

export function createElectricalModuleLogic(): HardwareComponentLogic {
  return {
    resolveElectricalSpec: buildElectricalSpecFromCatalogueTemplate,
  };
}

export function createDistanceSensorLogic(params: {
  readonly sensorKind: "ultrasonic" | "tof-distance";
  readonly minRangeMeters: number;
  readonly maxRangeMeters: number;
}): HardwareComponentLogic {
  const sensorBehavior: HardwareSensorBehavior = {
    sensorKind: params.sensorKind,
    isSupportedInSimulation: true,
    simulateDistance: ({ descriptor, simState, arena }) =>
      computeDistanceSensorReading({
        descriptor,
        simState,
        arena,
        minRangeMeters: params.minRangeMeters,
        maxRangeMeters: params.maxRangeMeters,
      }),
  };
  return {
    resolveElectricalSpec: buildSensorElectricalSpecFromSpecs,
    sensorBehavior,
  };
}

export function createIrSensorLogic(
  thresholdMeters = DEFAULT_IR_THRESHOLD_METERS
): HardwareComponentLogic {
  return {
    resolveElectricalSpec: buildSensorElectricalSpecFromSpecs,
    sensorBehavior: {
      sensorKind: "ir-proximity",
      isSupportedInSimulation: true,
      simulateIr: ({ descriptor, simState, arena }) =>
        computeIrProximityReading({
          descriptor,
          simState,
          arena,
          thresholdMeters,
        }),
    },
  };
}

export function createLineSensorLogic(channelCount = 5): HardwareComponentLogic {
  return {
    resolveElectricalSpec: buildSensorElectricalSpecFromSpecs,
    sensorBehavior: {
      sensorKind: "line-sensor",
      isSupportedInSimulation: true,
      simulateLine: ({ descriptor, simState, arena }) =>
        computeLineSensorReading({
          descriptor,
          simState,
          arena,
          channelCount,
        }),
    },
  };
}

export function createImuSensorLogic(
  sensorKind: "imu" | "accelerometer" | "gyroscope"
): HardwareComponentLogic {
  return {
    resolveElectricalSpec: buildSensorElectricalSpecFromSpecs,
    sensorBehavior: {
      sensorKind,
      isSupportedInSimulation: true,
      simulateImu: ({ descriptor, simState }) =>
        computeImuReading({ descriptor, simState }),
    },
  };
}

export function createEncoderSensorLogic(
  ticksPerRevolution = DEFAULT_ENCODER_TICKS_PER_REV
): HardwareComponentLogic {
  return {
    resolveElectricalSpec: buildSensorElectricalSpecFromSpecs,
    sensorBehavior: {
      sensorKind: "encoder",
      isSupportedInSimulation: true,
      simulateEncoder: ({
        descriptor,
        robotConfig,
        simState,
        accumulator,
        side,
      }) =>
        computeEncoderReading({
          descriptor,
          robotConfig,
          simState,
          accumulator,
          side,
          ticksPerRevolution,
        }),
    },
  };
}

export function createUnsupportedSensorLogic(params: {
  readonly sensorKind: SupportedSensorKind;
  readonly unsupportedReason: string;
}): HardwareComponentLogic {
  return {
    resolveElectricalSpec: buildSensorElectricalSpecFromSpecs,
    sensorBehavior: {
      sensorKind: params.sensorKind,
      isSupportedInSimulation: false,
      unsupportedReason: params.unsupportedReason,
    },
  };
}
