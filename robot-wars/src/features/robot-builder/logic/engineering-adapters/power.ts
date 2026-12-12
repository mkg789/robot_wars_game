import type {
  BatteryChemistryType,
  BatteryDefinition,
  BatteryElectricalSpecs,
  BatteryEngineeringSpec,
  FieldProvenanceMap,
  PowerModuleDefinition,
  PowerModuleElectricalSpecs,
  PowerModuleEngineeringSpec,
  PowerModuleRole,
  ProvenanceMeta,
  RobotPart,
} from "../../types/robot.types";
import {
  getBatteryCatalogue,
  getPowerModuleCatalogue,
  hardwareRegistry,
} from "../../../../hardware";
import {
  adaptElectricalSpecProvenance,
  mergeFieldProvenance,
} from "./shared";

function mapBatteryChemistry(raw?: string): BatteryChemistryType | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase();
  switch (normalized) {
    case "lipo":
    case "li-po":
      return "lipo";
    case "nimh":
    case "ni-mh":
      return "nimh";
    case "li-ion":
    case "liion":
      return "li-ion";
    case "lifepo4":
      return "lifepo4";
    case "nicd":
    case "ni-cd":
      return "nicd";
    case "lead-acid":
      return "lead-acid";
    default:
      return undefined;
  }
}

/**
 * Resolves a battery engineering specification.
 */
export function resolveBatteryEngineeringSpec(
  part: RobotPart,
  catalogueBattery?: BatteryDefinition | null
): BatteryEngineeringSpec {
  const catItem =
    catalogueBattery ??
    (part.batteryCatalogueId
      ? getBatteryCatalogue().find((b) => b.id === part.batteryCatalogueId)
      : undefined);

  const regMod = hardwareRegistry.resolveForPart(part);

  const runtimeSpec =
    part.engineeringSpec?.category === "battery"
      ? part.engineeringSpec
      : undefined;
  const regEngineeringSpec =
    regMod?.specs.engineeringSpec?.category === "battery"
      ? regMod.specs.engineeringSpec
      : undefined;
  const catSpec = catItem?.engineeringSpec ?? regEngineeringSpec;

  const elecBatSpec = part.electricalSpec?.batterySpec;

  const chemistry: BatteryChemistryType | undefined =
    runtimeSpec?.chemistry ??
    catSpec?.chemistry ??
    mapBatteryChemistry(
      catItem?.chemistry ?? regMod?.specs.batteryProfile?.chemistry
    );

  const nominalVoltageV =
    runtimeSpec?.electrical?.nominalVoltageV ??
    catSpec?.electrical?.nominalVoltageV ??
    part.electrical?.nominalVoltageV ??
    elecBatSpec?.nominalVoltageV ??
    catItem?.electrical?.nominalVoltageV ??
    catItem?.voltage ??
    regMod?.specs.batteryProfile?.voltage;

  const capacityMah =
    runtimeSpec?.electrical?.capacityMah ??
    catSpec?.electrical?.capacityMah ??
    part.electrical?.capacityMah ??
    elecBatSpec?.capacityMah ??
    catItem?.electrical?.capacityMah ??
    catItem?.capacityMah ??
    regMod?.specs.batteryProfile?.capacityMah;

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

  const resolvedId = catItem?.id ?? regMod?.id;

  const electricalProvenance: ProvenanceMeta | undefined =
    runtimeSpec?.electrical?.provenance ??
    catSpec?.electrical?.provenance ??
    (nominalVoltageV !== undefined || capacityMah !== undefined
      ? {
          method: "datasheet",
          verified: false,
          source: resolvedId
            ? `catalogue:battery:${resolvedId}`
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

  const electrical: BatteryElectricalSpecs | undefined = hasElectrical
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

  const fieldProvenance: FieldProvenanceMap | undefined = mergeFieldProvenance(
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
          source: `catalogue:battery:${resolvedId}`,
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

/**
 * Resolves a power regulation, PDB, power-switch, or fuse module engineering specification.
 */
export function resolvePowerModuleEngineeringSpec(
  part: RobotPart,
  cataloguePowerModule?: PowerModuleDefinition | null
): PowerModuleEngineeringSpec {
  const lookupId = part.powerModuleCatalogueId ?? part.electricalCatalogueId;
  const catItem =
    cataloguePowerModule ??
    (lookupId
      ? getPowerModuleCatalogue().find((p) => p.id === lookupId)
      : undefined);

  const regMod = hardwareRegistry.resolveForPart(part);
  const profile = regMod?.specs.powerModuleProfile;

  const runtimeSpec =
    part.engineeringSpec?.category === "power-module"
      ? part.engineeringSpec
      : undefined;
  const regEngineeringSpec =
    regMod?.specs.engineeringSpec?.category === "power-module"
      ? regMod.specs.engineeringSpec
      : undefined;
  const catSpec = regEngineeringSpec;

  const powerRole: PowerModuleRole | undefined =
    runtimeSpec?.powerRole ??
    catSpec?.powerRole ??
    catItem?.powerRole ??
    profile?.powerRole;

  const inputVoltageRangeV =
    runtimeSpec?.electrical?.inputVoltageRangeV ??
    catSpec?.electrical?.inputVoltageRangeV ??
    catItem?.inputVoltageRangeV ??
    profile?.inputVoltageRangeV;

  const outputVoltageRangeV =
    runtimeSpec?.electrical?.outputVoltageRangeV ??
    catSpec?.electrical?.outputVoltageRangeV ??
    catItem?.outputVoltageRangeV ??
    profile?.outputVoltageRangeV;

  const nominalOutputVoltageV =
    runtimeSpec?.electrical?.nominalOutputVoltageV ??
    catSpec?.electrical?.nominalOutputVoltageV ??
    catItem?.electrical?.nominalVoltageV ??
    profile?.workshopElectrical?.nominalVoltageV ??
    part.electrical?.nominalVoltageV;

  const continuousCurrentA =
    runtimeSpec?.electrical?.continuousCurrentA ??
    catSpec?.electrical?.continuousCurrentA ??
    catItem?.continuousCurrentA ??
    profile?.continuousCurrentA ??
    part.electricalSpec?.driverOrRegulatorSpec?.continuousCurrentPerChannelA;

  const peakCurrentA =
    runtimeSpec?.electrical?.peakCurrentA ??
    catSpec?.electrical?.peakCurrentA ??
    catItem?.peakCurrentA ??
    profile?.peakCurrentA ??
    part.electricalSpec?.driverOrRegulatorSpec?.peakCurrentA;

  const efficiency =
    runtimeSpec?.electrical?.efficiency ??
    catSpec?.electrical?.efficiency ??
    catItem?.efficiency ??
    profile?.efficiency ??
    part.electricalSpec?.driverOrRegulatorSpec?.efficiency;

  const channelCount =
    runtimeSpec?.electrical?.channelCount ??
    catSpec?.electrical?.channelCount ??
    catItem?.channelCount ??
    profile?.channelCount;

  const resolvedId = catItem?.id ?? regMod?.id;

  const electricalProvenance =
    runtimeSpec?.electrical?.provenance ??
    catSpec?.electrical?.provenance ??
    (part.electricalSpec
      ? adaptElectricalSpecProvenance(
          part.electricalSpec.provenance,
          "Adapted from part.electricalSpec"
        )
      : undefined) ??
    (resolvedId
      ? {
          method: "datasheet" as const,
          verified: false,
          source: `catalogue:power-module:${resolvedId}`,
        }
      : undefined);

  const hasElectrical =
    inputVoltageRangeV !== undefined ||
    outputVoltageRangeV !== undefined ||
    nominalOutputVoltageV !== undefined ||
    continuousCurrentA !== undefined ||
    peakCurrentA !== undefined ||
    efficiency !== undefined ||
    channelCount !== undefined ||
    electricalProvenance !== undefined;

  const electrical: PowerModuleElectricalSpecs | undefined = hasElectrical
    ? {
        ...(inputVoltageRangeV && { inputVoltageRangeV }),
        ...(outputVoltageRangeV && { outputVoltageRangeV }),
        ...(nominalOutputVoltageV !== undefined && { nominalOutputVoltageV }),
        ...(continuousCurrentA !== undefined && { continuousCurrentA }),
        ...(peakCurrentA !== undefined && { peakCurrentA }),
        ...(efficiency !== undefined && { efficiency }),
        ...(channelCount !== undefined && { channelCount }),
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
          source: `catalogue:power-module:${resolvedId}`,
          notes: "Adapted from power module catalogue definition",
        }
      : {
          method: "unknown",
          notes: "No authoritative power module specification available",
        });

  return {
    category: "power-module",
    ...(powerRole && { powerRole }),
    ...(electrical && { electrical }),
    ...(mounting && { mounting }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}
