import type {
  CommunicationModuleEngineeringSpec,
  ConnectivityModuleDefinition,
  ControllerCategory,
  ControllerDefinition,
  ControllerElectricalSpecs,
  ControllerEngineeringSpec,
  ControllerInterfacesSpecs,
  FieldProvenanceMap,
  MotorDriverDefinition,
  MotorDriverEngineeringSpec,
  ProvenanceMeta,
  RobotPart,
} from "../../types/robot.types";
import {
  getConnectivityCatalogue,
  getControllerCatalogue,
  getMotorDriverCatalogue,
  hardwareRegistry,
} from "../../../../hardware";
import {
  adaptElectricalSpecProvenance,
  mergeFieldProvenance,
} from "./shared";

/**
 * Resolves a controller / compute engineering specification.
 */
export function resolveControllerEngineeringSpec(
  part: RobotPart,
  catalogueController?: ControllerDefinition | null
): ControllerEngineeringSpec {
  const catItem =
    catalogueController ??
    (part.controllerCatalogueId
      ? getControllerCatalogue().find(
          (c) => c.id === part.controllerCatalogueId
        )
      : undefined);

  const regMod = hardwareRegistry.resolveForPart(part);

  const runtimeSpec =
    part.engineeringSpec?.category === "controller"
      ? part.engineeringSpec
      : undefined;
  const regEngineeringSpec =
    regMod?.specs.engineeringSpec?.category === "controller"
      ? regMod.specs.engineeringSpec
      : undefined;
  const catSpec = catItem?.engineeringSpec ?? regEngineeringSpec;

  const mapControllerType = (
    legacyType?: ControllerDefinition["controllerType"]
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
    mapControllerType(
      catItem?.controllerType ?? regMod?.specs.controllerProfile?.controllerType
    );

  const processorArchitecture =
    runtimeSpec?.processorArchitecture ??
    catSpec?.processorArchitecture ??
    catItem?.processor ??
    regMod?.specs.controllerProfile?.processor;

  const clockMHz =
    catItem?.clockMHz ?? regMod?.specs.controllerProfile?.clockMHz;

  const clockSpeedHz =
    runtimeSpec?.clockSpeedHz ??
    catSpec?.clockSpeedHz ??
    (clockMHz ? clockMHz * 1_000_000 : undefined);

  const parseLogicLevel = (): 3.3 | 5.0 | 12.0 | undefined => {
    if (runtimeSpec?.electrical?.logicLevelV !== undefined) {
      return runtimeSpec.electrical.logicLevelV;
    }
    if (catSpec?.electrical?.logicLevelV !== undefined) {
      return catSpec.electrical.logicLevelV;
    }
    const legacyVoltStr =
      catItem?.operatingVoltage ??
      regMod?.specs.controllerProfile?.operatingVoltage;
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

  const resolvedId = catItem?.id ?? regMod?.id;

  const electricalProvenance: ProvenanceMeta | undefined =
    runtimeSpec?.electrical?.provenance ??
    catSpec?.electrical?.provenance ??
    (logicLevelV !== undefined
      ? {
          method: "datasheet",
          verified: false,
          source: resolvedId
            ? `catalogue:controller:${resolvedId}`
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

  const electrical: ControllerElectricalSpecs | undefined = hasElectrical
    ? {
        ...(logicLevelV !== undefined && { logicLevelV }),
        ...(inputVoltageRangeV && { inputVoltageRangeV }),
        ...(idleCurrentA !== undefined && { idleCurrentA }),
        ...(maxLogicRailCurrentA !== undefined && { maxLogicRailCurrentA }),
        ...(electricalProvenance && { provenance: electricalProvenance }),
      }
    : undefined;

  // Omit interfaces when unconfigured rather than emitting a truthy `{}`
  const interfaces: ControllerInterfacesSpecs | undefined =
    runtimeSpec?.interfaces ?? catSpec?.interfaces;

  const mounting = runtimeSpec?.mounting ?? catSpec?.mounting;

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
          source: `catalogue:controller:${resolvedId}`,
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

/**
 * Resolves a motor driver / H-bridge / ESC engineering specification.
 */
export function resolveMotorDriverEngineeringSpec(
  part: RobotPart,
  catalogueDriver?: MotorDriverDefinition | null
): MotorDriverEngineeringSpec {
  const lookupId = part.motorDriverCatalogueId ?? part.electricalCatalogueId;
  const catItem =
    catalogueDriver ??
    (lookupId
      ? getMotorDriverCatalogue().find((d) => d.id === lookupId)
      : undefined);

  const regMod = hardwareRegistry.resolveForPart(part);
  const profile = regMod?.specs.motorDriverProfile;

  const runtimeSpec =
    part.engineeringSpec?.category === "motor-driver"
      ? part.engineeringSpec
      : undefined;
  const regEngineeringSpec =
    regMod?.specs.engineeringSpec?.category === "motor-driver"
      ? regMod.specs.engineeringSpec
      : undefined;
  const catSpec = regEngineeringSpec;

  const driverTopology =
    runtimeSpec?.driverTopology ??
    catSpec?.driverTopology ??
    catItem?.driverTopology ??
    profile?.driverTopology;

  const channelCount =
    runtimeSpec?.channelCount ??
    catSpec?.channelCount ??
    catItem?.channelCount ??
    profile?.channelCount;

  const maxSupplyVoltageV =
    runtimeSpec?.electrical?.maxSupplyVoltageV ??
    catSpec?.electrical?.maxSupplyVoltageV ??
    catItem?.maxSupplyVoltageV ??
    profile?.maxSupplyVoltageV ??
    part.electricalSpec?.driverOrRegulatorSpec?.inputVoltageRangeV?.maxV;

  const minSupplyVoltageV =
    runtimeSpec?.electrical?.minSupplyVoltageV ??
    catSpec?.electrical?.minSupplyVoltageV ??
    part.electricalSpec?.driverOrRegulatorSpec?.inputVoltageRangeV?.minV;

  const logicControlVoltageV =
    runtimeSpec?.electrical?.logicControlVoltageV ??
    catSpec?.electrical?.logicControlVoltageV ??
    catItem?.logicControlVoltageV ??
    profile?.logicControlVoltageV ??
    part.electricalSpec?.driverOrRegulatorSpec?.logicControlVoltageV;

  const continuousCurrentPerChannelA =
    runtimeSpec?.electrical?.continuousCurrentPerChannelA ??
    catSpec?.electrical?.continuousCurrentPerChannelA ??
    catItem?.continuousCurrentPerChannelA ??
    profile?.continuousCurrentPerChannelA ??
    part.electricalSpec?.driverOrRegulatorSpec?.continuousCurrentPerChannelA;

  const peakCurrentPerChannelA =
    runtimeSpec?.electrical?.peakCurrentPerChannelA ??
    catSpec?.electrical?.peakCurrentPerChannelA ??
    catItem?.peakCurrentPerChannelA ??
    profile?.peakCurrentPerChannelA ??
    part.electricalSpec?.driverOrRegulatorSpec?.peakCurrentA;

  const resolvedId = catItem?.id ?? regMod?.id;

  const electricalProvenance =
    runtimeSpec?.electrical?.provenance ??
    catSpec?.electrical?.provenance ??
    (part.electricalSpec
      ? adaptElectricalSpecProvenance(
          part.electricalSpec.provenance,
          "Adapted from part.electricalSpec.motorDriverSpec"
        )
      : undefined) ??
    (resolvedId
      ? {
          method: "datasheet" as const,
          verified: false,
          source: `catalogue:motor-driver:${resolvedId}`,
        }
      : undefined);

  const hasElectrical =
    maxSupplyVoltageV !== undefined ||
    minSupplyVoltageV !== undefined ||
    logicControlVoltageV !== undefined ||
    continuousCurrentPerChannelA !== undefined ||
    peakCurrentPerChannelA !== undefined ||
    electricalProvenance !== undefined;

  const electrical: MotorDriverEngineeringSpec["electrical"] = hasElectrical
    ? {
        ...(maxSupplyVoltageV !== undefined && { maxSupplyVoltageV }),
        ...(minSupplyVoltageV !== undefined && { minSupplyVoltageV }),
        ...(logicControlVoltageV !== undefined && { logicControlVoltageV }),
        ...(continuousCurrentPerChannelA !== undefined && {
          continuousCurrentPerChannelA,
        }),
        ...(peakCurrentPerChannelA !== undefined && { peakCurrentPerChannelA }),
        ...(electricalProvenance && { provenance: electricalProvenance }),
      }
    : undefined;

  const supportedProtocols =
    runtimeSpec?.supportedProtocols ?? catSpec?.supportedProtocols;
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
          source: `catalogue:motor-driver:${resolvedId}`,
          notes: "Adapted from motor driver catalogue definition",
        }
      : {
          method: "unknown",
          notes: "No authoritative motor driver specification available",
        });

  return {
    category: "motor-driver",
    ...(driverTopology && { driverTopology }),
    ...(channelCount !== undefined && { channelCount }),
    ...(electrical && { electrical }),
    ...(supportedProtocols && { supportedProtocols }),
    ...(mounting && { mounting }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}

/**
 * Resolves a communication, bus adapter, or connectivity module engineering specification.
 */
export function resolveCommunicationModuleEngineeringSpec(
  part: RobotPart,
  catalogueComm?: ConnectivityModuleDefinition | null
): CommunicationModuleEngineeringSpec {
  const lookupId = part.communicationCatalogueId ?? part.electricalCatalogueId;
  const catItem =
    catalogueComm ??
    (lookupId
      ? getConnectivityCatalogue().find((c) => c.id === lookupId)
      : undefined);

  const regMod = hardwareRegistry.resolveForPart(part);
  const profile = regMod?.specs.connectivityProfile;

  const runtimeSpec =
    part.engineeringSpec?.category === "communication-module"
      ? part.engineeringSpec
      : undefined;
  const regEngineeringSpec =
    regMod?.specs.engineeringSpec?.category === "communication-module"
      ? regMod.specs.engineeringSpec
      : undefined;
  const catSpec = regEngineeringSpec;

  const connectivityKind =
    runtimeSpec?.connectivityKind ??
    catSpec?.connectivityKind ??
    catItem?.connectivityKind ??
    profile?.connectivityKind;

  const protocol =
    runtimeSpec?.protocol ??
    catSpec?.protocol ??
    catItem?.protocol ??
    profile?.protocol;

  const dataRateKbps =
    runtimeSpec?.dataRateKbps ??
    catSpec?.dataRateKbps ??
    catItem?.dataRateKbps ??
    profile?.dataRateKbps;

  const frequencyBand =
    runtimeSpec?.frequencyBand ??
    catSpec?.frequencyBand ??
    catItem?.frequencyBand ??
    profile?.frequencyBand;

  const logicVoltageV =
    runtimeSpec?.electrical?.logicVoltageV ??
    catSpec?.electrical?.logicVoltageV ??
    catItem?.logicVoltageV ??
    profile?.logicVoltageV ??
    catItem?.electrical?.nominalVoltageV ??
    profile?.workshopElectrical?.nominalVoltageV ??
    part.electrical?.nominalVoltageV;

  const maxVoltageV =
    runtimeSpec?.electrical?.maxVoltageV ??
    catSpec?.electrical?.maxVoltageV ??
    catItem?.maxVoltageV ??
    profile?.maxVoltageV;

  const maxCurrentA =
    runtimeSpec?.electrical?.maxCurrentA ??
    catSpec?.electrical?.maxCurrentA ??
    catItem?.maxCurrentA ??
    profile?.maxCurrentA ??
    catItem?.electrical?.continuousCurrentA ??
    profile?.workshopElectrical?.continuousCurrentA;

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
          source: `catalogue:communication-module:${resolvedId}`,
        }
      : undefined);

  const hasElectrical =
    logicVoltageV !== undefined ||
    maxVoltageV !== undefined ||
    maxCurrentA !== undefined ||
    electricalProvenance !== undefined;

  const electrical: CommunicationModuleEngineeringSpec["electrical"] =
    hasElectrical
      ? {
          ...(logicVoltageV !== undefined && { logicVoltageV }),
          ...(maxVoltageV !== undefined && { maxVoltageV }),
          ...(maxCurrentA !== undefined && { maxCurrentA }),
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
          source: `catalogue:communication-module:${resolvedId}`,
          notes: "Adapted from communication module catalogue definition",
        }
      : {
          method: "unknown",
          notes: "No authoritative communication module specification available",
        });

  return {
    category: "communication-module",
    ...(connectivityKind && { connectivityKind }),
    ...(protocol && { protocol }),
    ...(dataRateKbps !== undefined && { dataRateKbps }),
    ...(frequencyBand && { frequencyBand }),
    ...(electrical && { electrical }),
    ...(mounting && { mounting }),
    ...(fieldProvenance && { fieldProvenance }),
    generalProvenance,
  };
}
