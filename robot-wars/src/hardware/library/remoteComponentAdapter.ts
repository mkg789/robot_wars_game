import type {
  ElectricalCatalogueCategory,
  ElectricalComponentKind,
  ElectricalConnectorCategory,
  ElectricalConnectorSpec,
  ElectricalDirection,
  ElectricalInterfaceRole,
  ElectricalInterfaceSpec,
  ElectricalPinCategory,
  ElectricalPinSpec,
  ElectricalProvenance,
  ElectricalSignalType,
} from "../../features/electrical/types/electrical.types";
import type { SupportedSensorKind } from "../../features/programming/types/sensor.types";
import type {
  BoxGeometry,
  CylinderGeometry,
  ElectricalSpecs,
} from "../../features/robot-builder/types/dimensions.types";
import type {
  BatteryChemistryType,
  CommunicationProtocol,
  ComponentEngineeringSpec,
  ControllerCategory,
  ProvenanceMeta,
  ShaftProfile,
} from "../../features/robot-builder/types/engineering.types";
import type {
  BatteryDefinition,
  MotorTechnology,
  SensorCategory,
  StructuralCategory,
  WheelDefinition,
} from "../../features/robot-builder/types/robot.types";
import type {
  BatterySpecsProfile,
  ConnectivitySpecsProfile,
  ControllerSpecsProfile,
  ElectricalCatalogueProjectionConfig,
  FoundationSpecsProfile,
  HardwareAssetManifest,
  HardwareCategory,
  HardwareComponentLogic,
  HardwareComponentModule,
  HardwareComponentSpecs,
  HardwarePricingSpec,
  MotorDriverSpecsProfile,
  MotorSpecsProfile,
  PowerModuleSpecsProfile,
  SensorSpecsProfile,
  StructuralSpecsProfile,
  WheelSpecsProfile,
} from "../contracts";
import {
  createBatteryLogic,
  createControllerLogic,
  createDcMotorLogic,
  createDistanceSensorLogic,
  createElectricalModuleLogic,
  createEncoderSensorLogic,
  createImuSensorLogic,
  createIrSensorLogic,
  createLineSensorLogic,
  createStructuralLogic,
  createUnsupportedSensorLogic,
  createWheelLogic,
} from "../shared/componentLogicHelpers";
import { buildElectricalSpecFromCatalogueTemplate } from "../shared/electricalBuilders";
import { createRemoteComponentGraphics } from "./RemoteComponentGraphics";
import type {
  RemoteCanonicalComponentPayload,
  RemoteDeclarativeLogicConfig,
  RemoteElectricalConnectorSpec,
  RemoteElectricalPinSpec,
  RemoteProvenance,
  RemotePublishedComponentSnapshot,
  RemoteStoredAssetDescriptor,
} from "./contracts";

export interface RemoteComponentMetadata {
  readonly source: "hardware-library";
  readonly componentId: string;
  readonly version: string;
  readonly revision: number;
  readonly publishedAt: string;
  readonly checksumSha256: string;
  readonly unsupportedCapabilities: readonly string[];
  readonly graphicsModelKind: "procedural" | "stl" | "gltf";
  readonly stlAssetId?: string;
  readonly assets: readonly RemoteStoredAssetDescriptor[];
  readonly electricalPinsCount: number;
  readonly electricalConnectorsCount: number;
  readonly pricing?: HardwarePricingSpec;
}

export interface AdaptRemoteComponentOptions {
  readonly stlAssetId?: string;
  readonly stlLoadError?: string;
}

export interface RemoteComponentAdaptationResult {
  readonly module: HardwareComponentModule;
  readonly metadata: RemoteComponentMetadata;
}

const KNOWN_CONNECTOR_CATEGORIES = new Set<ElectricalConnectorCategory>([
  "xt30",
  "xt60",
  "xt90",
  "deans-t",
  "ec3",
  "ec5",
  "jst-xh",
  "jst-rcy",
  "jst-sh",
  "jst-ph",
  "dupont-header",
  "pin-header",
  "screw-terminal",
  "barrel-jack",
  "usb-type-b",
  "mini-usb",
  "micro-usb",
  "usb-c",
  "molex",
  "direct-solder",
  "custom",
  "unknown",
]);

const KNOWN_COMM_PROTOCOLS = new Set<CommunicationProtocol>([
  "uart",
  "spi",
  "i2c",
  "can",
  "pwm",
  "ppm",
  "sbus",
  "usb",
  "wifi",
  "bluetooth",
]);

function mapToEngineeringProvenance(prov: RemoteProvenance): ProvenanceMeta {
  switch (prov.method) {
    case "datasheet":
    case "measured":
      return {
        method: prov.method,
        verified: prov.verified,
        source: prov.source ?? "hardware-library",
        ...(prov.notes ? { notes: prov.notes } : {}),
      };
    case "estimated":
      return {
        method: "estimated",
        basis: prov.source ?? prov.notes ?? "Estimated in Hardware Library",
        ...(prov.notes ? { notes: prov.notes } : {}),
      };
    case "user-authored":
      return {
        method: "user-authored",
        source: prov.source ?? "hardware-library",
        ...(prov.notes ? { notes: prov.notes } : {}),
      };
  }
}

function mapToElectricalProvenance(prov: RemoteProvenance): ElectricalProvenance {
  switch (prov.method) {
    case "datasheet":
    case "measured":
      return {
        method: prov.method,
        verified: prov.verified,
        source: prov.source ?? "hardware-library",
        ...(prov.notes ? { notes: prov.notes } : {}),
      };
    case "estimated":
      return {
        method: "estimated",
        basis: prov.source ?? prov.notes ?? "Estimated in Hardware Library",
        ...(prov.notes ? { notes: prov.notes } : {}),
      };
    case "user-authored":
      return {
        method: "user-supplied",
        source: prov.source ?? "hardware-library",
        ...(prov.notes ? { notes: prov.notes } : {}),
      };
  }
}

function mapConnectorType(rawType: string): ElectricalConnectorCategory {
  const normalized = rawType.trim().toLowerCase();
  if (KNOWN_CONNECTOR_CATEGORIES.has(normalized as ElectricalConnectorCategory)) {
    return normalized as ElectricalConnectorCategory;
  }
  if (normalized === "jst") return "jst-xh";
  if (normalized === "usb") return "usb-type-b";
  if (normalized === "solder-pad") return "direct-solder";
  return "custom";
}

function mapPinCategory(pinType: RemoteElectricalPinSpec["pinType"]): ElectricalPinCategory {
  switch (pinType) {
    case "power":
      return "power";
    case "ground":
      return "ground";
    case "signal":
      return "signal";
    case "motor":
      return "mixed";
  }
}

function mapPinRole(role: RemoteElectricalPinSpec["role"]): ElectricalInterfaceRole {
  switch (role) {
    case "motor-output":
      return "power-output";
    default:
      return role;
  }
}

function mapPinDirection(pin: RemoteElectricalPinSpec): ElectricalDirection {
  if (pin.pinType === "ground" || pin.role === "ground") {
    return "reference";
  }
  return pin.direction;
}

function mapPins(
  pins: readonly RemoteElectricalPinSpec[],
  prov: ElectricalProvenance
): ElectricalPinSpec[] {
  return pins.map((pin) => {
    const mappedRole = mapPinRole(pin.role);
    const derivedIsPower =
      pin.isPower ??
      (pin.pinType === "power" ||
        pin.pinType === "motor" ||
        pin.role === "motor-output" ||
        mappedRole === "power-input" ||
        mappedRole === "power-output");

    return {
      pinId: pin.pinId,
      pinName: pin.pinName,
      pinNumber: pin.pinNumber,
      pinType: mapPinCategory(pin.pinType),
      role: mappedRole,
      direction: mapPinDirection(pin),
      ...(pin.supportedVoltage ? { supportedVoltage: { ...pin.supportedVoltage } } : {}),
      ...(pin.currentLimits ? { currentLimits: { ...pin.currentLimits } } : {}),
      signalTypes: [...pin.signalTypes] as ElectricalSignalType[],
      ...(pin.digitalCapable !== undefined ? { digitalCapable: pin.digitalCapable } : {}),
      ...(pin.pwmCapable !== undefined ? { pwmCapable: pin.pwmCapable } : {}),
      ...(pin.analogCapable !== undefined ? { analogCapable: pin.analogCapable } : {}),
      ...(derivedIsPower ? { isPower: true } : {}),
      ...(pin.isGround !== undefined ? { isGround: pin.isGround } : {}),
      ...(pin.connectorId ? { connectorId: pin.connectorId } : {}),
      provenance: prov,
    };
  });
}

function mapConnectors(
  connectors: readonly RemoteElectricalConnectorSpec[],
  mappedPins: readonly ElectricalPinSpec[],
  prov: ElectricalProvenance
): ElectricalConnectorSpec[] {
  return connectors.map((conn) => {
    const matchingPins = mappedPins.filter(
      (pin) => pin.connectorId === conn.connectorId
    );
    return {
      connectorId: conn.connectorId,
      connectorType: mapConnectorType(conn.connectorType),
      name: conn.label,
      pinCount: conn.pinCount,
      pinDefinitions: matchingPins.map((pin, idx) => ({
        pinNumber: pin.pinNumber ?? idx + 1,
        pinId: pin.pinId,
        label: pin.pinName,
      })),
      provenance: prov,
    };
  });
}

function buildInterfacesFromPins(
  componentId: string,
  pins: readonly ElectricalPinSpec[],
  electrical: RemoteCanonicalComponentPayload["electrical"],
  prov: ElectricalProvenance
): ElectricalInterfaceSpec[] {
  const groundPins = pins.filter((p) => p.pinType === "ground" || p.isGround);
  const groundIfaceId = groundPins.length > 0 ? `${componentId}-gnd` : undefined;
  const interfaces: ElectricalInterfaceSpec[] = [];

  if (groundIfaceId) {
    interfaces.push({
      interfaceId: groundIfaceId,
      name: "Ground Reference (GND)",
      role: "ground",
      pinIds: groundPins.map((p) => p.pinId),
      connectorId: groundPins[0]?.connectorId,
      provenance: prov,
    });
  }

  const powerInPins = pins.filter((p) => p.role === "power-input");
  if (powerInPins.length > 0) {
    const firstVoltage = powerInPins[0]?.supportedVoltage;
    interfaces.push({
      interfaceId: `${componentId}-pwr-in`,
      name: "Power Input",
      role: "power-input",
      voltageSpec: firstVoltage ?? {
        nominalV: electrical.nominalVoltageV,
        minV: electrical.minVoltageV,
        maxV: electrical.maxVoltageV,
      },
      currentSpec: powerInPins[0]?.currentLimits,
      pinIds: powerInPins.map((p) => p.pinId),
      connectorId: powerInPins[0]?.connectorId,
      groundReferenceInterfaceId: groundIfaceId,
      provenance: prov,
    });
  }

  const powerOutPins = pins.filter((p) => p.role === "power-output");
  if (powerOutPins.length > 0) {
    const motorChannelPins = powerOutPins.filter((p) =>
      p.signalTypes.includes("motor-drive")
    );
    const regularPowerOutPins = powerOutPins.filter(
      (p) => !p.signalTypes.includes("motor-drive")
    );

    for (const chPin of motorChannelPins) {
      interfaces.push({
        interfaceId: `${componentId}-${chPin.pinId}`,
        name: chPin.pinName,
        role: "power-output",
        voltageSpec: chPin.supportedVoltage ?? {
          nominalV: electrical.nominalVoltageV,
          minV: electrical.minVoltageV,
          maxV: electrical.maxVoltageV,
        },
        currentSpec: chPin.currentLimits,
        pinIds: [chPin.pinId],
        connectorId: chPin.connectorId,
        groundReferenceInterfaceId: groundIfaceId,
        provenance: prov,
      });
    }

    const primaryVoltage =
      electrical.nominalVoltageV ??
      regularPowerOutPins.find((p) => p.currentLimits?.maxContinuousA !== undefined)
        ?.supportedVoltage?.nominalV ??
      regularPowerOutPins[0]?.supportedVoltage?.nominalV;

    const groups = new Map<string, ElectricalPinSpec[]>();
    for (const pin of regularPowerOutPins) {
      const v = pin.supportedVoltage?.nominalV;
      const key =
        v === undefined || v === primaryVoltage ? "primary" : `${v}v`;
      const existing = groups.get(key) ?? [];
      existing.push(pin);
      groups.set(key, existing);
    }

    for (const [key, groupPins] of groups.entries()) {
      const representative =
        groupPins.find((p) => p.currentLimits?.maxContinuousA !== undefined) ??
        groupPins[0];
      const railV = representative?.supportedVoltage?.nominalV;
      const suffix = key === "primary" ? "" : `-${key.replace(/\./g, "_")}`;
      interfaces.push({
        interfaceId: `${componentId}-pwr-out${suffix}`,
        name:
          railV !== undefined ? `Power Output (${railV}V)` : "Power Output",
        role: "power-output",
        voltageSpec: representative?.supportedVoltage ?? {
          nominalV: electrical.nominalVoltageV,
        },
        currentSpec:
          representative?.currentLimits ??
          (key === "primary" && electrical.maxContinuousCurrentA !== undefined
            ? {
                maxContinuousA: electrical.maxContinuousCurrentA,
                ...(electrical.peakCurrentA !== undefined
                  ? { peakOrStallA: electrical.peakCurrentA }
                  : {}),
              }
            : undefined),
        pinIds: groupPins.map((p) => p.pinId),
        connectorId: representative?.connectorId,
        groundReferenceInterfaceId: groundIfaceId,
        provenance: prov,
      });
    }
  }

  const signalPins = pins.filter(
    (p) =>
      p.role === "signal-input" ||
      p.role === "signal-output" ||
      p.role === "signal-bidirectional"
  );
  if (signalPins.length > 0) {
    const allSignals = Array.from(
      new Set(signalPins.flatMap((p) => p.signalTypes))
    );
    interfaces.push({
      interfaceId: `${componentId}-signals`,
      name: "Signal / I/O Interface",
      role: "signal-bidirectional",
      voltageSpec: signalPins[0]?.supportedVoltage,
      supportedSignals: allSignals,
      pinIds: signalPins.map((p) => p.pinId),
      connectorId: signalPins[0]?.connectorId,
      groundReferenceInterfaceId: groundIfaceId,
      provenance: prov,
    });
  }

  return interfaces;
}

function mapElectricalCategory(
  category: HardwareCategory
): ElectricalCatalogueCategory {
  switch (category) {
    case "controllers":
      return "controllers";
    case "sensors":
      return "sensors";
    case "batteries":
      return "power";
    case "motor-drivers":
      return "motor-control";
    case "motors":
      return "actuators";
    case "communication-modules":
    case "wheels":
    case "structural-components":
      return "connectivity";
  }
}

function mapElectricalComponentKind(
  component: RemoteCanonicalComponentPayload,
  powerModuleProfile?: PowerModuleSpecsProfile
): ElectricalComponentKind {
  switch (component.category) {
    case "controllers":
      return "controller";
    case "sensors":
      return "sensor";
    case "batteries":
      if (!component.electrical.batteryProfile && powerModuleProfile) {
        switch (powerModuleProfile.powerRole) {
          case "buck":
          case "boost":
          case "linear":
            return "voltage-regulator";
          case "switch":
            return "switch";
          case "fuse":
            return "passive";
          case "pdb":
          default:
            return "pdb";
        }
      }
      return "battery";
    case "motor-drivers":
      return "motor-driver";
    case "motors":
      return "motor";
    case "communication-modules":
      return "other";
    case "wheels":
    case "structural-components":
      return "passive";
  }
}

function mapWorkshopPartType(
  category: HardwareCategory,
  hasBatteryProfile = true
): ElectricalCatalogueProjectionConfig["partType"] {
  switch (category) {
    case "controllers":
      return "Controller";
    case "batteries":
      return hasBatteryProfile ? "Battery" : "Power Module";
    case "motors":
      return "Motor";
    case "motor-drivers":
      return "Motor Driver";
    case "communication-modules":
      return "Communication Module";
    default:
      return "Structural Block";
  }
}

function mapControllerCategory(raw: string): ControllerCategory {
  const lower = raw.toLowerCase();
  if (lower.includes("single-board") || lower.includes("sbc")) {
    return "single-board-computer";
  }
  return "microcontroller-board";
}

function mapLogicLevelV(
  nominalV: number | undefined
): 3.3 | 5.0 | 12.0 | undefined {
  if (nominalV === 3.3) return 3.3;
  if (nominalV === 5 || nominalV === 5.0) return 5.0;
  if (nominalV === 12 || nominalV === 12.0) return 12.0;
  return undefined;
}

function mapSensorSimulationKind(
  rawKind: string
): SupportedSensorKind | undefined {
  switch (rawKind) {
    case "ultrasonic":
    case "tof-distance":
    case "ir-proximity":
    case "imu":
    case "encoder":
    case "accelerometer":
    case "gyroscope":
    case "temperature":
    case "barometer":
    case "gps":
      return rawKind;
    case "line-array":
    case "line-sensor":
      return "line-sensor";
    default:
      return undefined;
  }
}

function mapLogicFromDeclarative(
  logic: RemoteDeclarativeLogicConfig,
  component: RemoteCanonicalComponentPayload,
  hasExplicitElectricalTemplate: boolean,
  unsupportedCapabilities: string[]
): HardwareComponentLogic {
  const withExplicitElectricalOverride = (
    baseLogic: HardwareComponentLogic
  ): HardwareComponentLogic => {
    if (!hasExplicitElectricalTemplate) {
      return baseLogic;
    }
    return {
      ...baseLogic,
      resolveElectricalSpec: (part, specs) =>
        buildElectricalSpecFromCatalogueTemplate(part, specs) ??
        baseLogic.resolveElectricalSpec?.(part, specs) ??
        null,
    };
  };

  switch (logic.kind) {
    case "controller":
      return withExplicitElectricalOverride(createControllerLogic());

    case "sensor-distance":
      if (logic.sensorKind === "lidar") {
        const reason =
          "2D/3D LiDAR point-cloud simulation is not supported for remote components in Robot Wars.";
        unsupportedCapabilities.push(reason);
        return withExplicitElectricalOverride(
          createUnsupportedSensorLogic({
            sensorKind: "tof-distance",
            unsupportedReason: reason,
          })
        );
      }
      return withExplicitElectricalOverride(
        createDistanceSensorLogic({
          sensorKind: logic.sensorKind,
          minRangeMeters: logic.minRangeMeters,
          maxRangeMeters: logic.maxRangeMeters,
        })
      );

    case "sensor-ir":
      return withExplicitElectricalOverride(
        createIrSensorLogic(logic.thresholdMeters)
      );

    case "sensor-line":
      return withExplicitElectricalOverride(createLineSensorLogic());

    case "sensor-imu":
      return withExplicitElectricalOverride(createImuSensorLogic("imu"));

    case "sensor-encoder":
      return withExplicitElectricalOverride(
        createEncoderSensorLogic(logic.ticksPerRevolution)
      );

    case "sensor-unsupported": {
      unsupportedCapabilities.push(logic.unsupportedReason);
      const mappedKind =
        mapSensorSimulationKind(logic.sensorKind) ?? "temperature";
      return withExplicitElectricalOverride(
        createUnsupportedSensorLogic({
          sensorKind: mappedKind,
          unsupportedReason: logic.unsupportedReason,
        })
      );
    }

    case "motor-dc":
      return withExplicitElectricalOverride(createDcMotorLogic());

    case "battery":
      return withExplicitElectricalOverride(createBatteryLogic());

    case "wheel":
      return createWheelLogic();

    case "structural":
      return createStructuralLogic();

    case "electrical-module":
      return createElectricalModuleLogic();

    default: {
      const unknownReason = `Unsupported declarative logic kind "${String(
        (logic as { kind?: unknown }).kind
      )}" on "${component.id}".`;
      unsupportedCapabilities.push(unknownReason);
      return {};
    }
  }
}

function toWorkshopElectrical(
  src: {
    readonly nominalVoltageV: number;
    readonly minVoltageV?: number;
    readonly maxVoltageV?: number;
    readonly continuousCurrentA?: number;
    readonly peakCurrentA?: number;
  }
): ElectricalSpecs {
  return {
    nominalVoltageV: src.nominalVoltageV,
    ...(src.minVoltageV !== undefined ? { minVoltageV: src.minVoltageV } : {}),
    ...(src.maxVoltageV !== undefined ? { maxVoltageV: src.maxVoltageV } : {}),
    ...(src.continuousCurrentA !== undefined
      ? { continuousCurrentA: src.continuousCurrentA }
      : {}),
    ...(src.peakCurrentA !== undefined ? { peakCurrentA: src.peakCurrentA } : {}),
  };
}

function mapWheelCategory(raw: string): WheelDefinition["category"] {
  const lower = raw.toLowerCase();
  if (lower.includes("omni")) return "Omni";
  if (lower.includes("heavy")) return "Heavy-duty";
  if (lower.includes("grip")) return "Grip";
  if (lower.includes("traction") || lower.includes("rubber")) return "Rubber";
  return raw;
}

function mapBatteryChemistry(raw: string): BatteryDefinition["chemistry"] {
  const lower = raw.toLowerCase();
  if (lower === "lipo") return "LiPo";
  if (lower === "lifepo4") return "LiFePO4";
  return raw;
}

function mapEngineeringBatteryChemistry(
  raw: string
): BatteryChemistryType | undefined {
  const lower = raw.toLowerCase();
  switch (lower) {
    case "lipo":
    case "lifepo4":
    case "li-ion":
    case "nimh":
    case "nicd":
    case "lead-acid":
      return lower;
    default:
      return undefined;
  }
}

function mapStructuralCategory(raw: string): StructuralCategory {
  const lower = raw.toLowerCase();
  switch (lower) {
    case "bracket":
    case "plate":
    case "rail":
    case "crossbar":
    case "spacer":
    case "beam":
    case "bumper":
      return lower;
    default:
      return raw;
  }
}

function mapShaftProfile(raw?: string): ShaftProfile | undefined {
  if (!raw) return undefined;
  const lower = raw.trim().toLowerCase();
  switch (lower) {
    case "round":
    case "d-shaft":
    case "hex":
    case "spline":
    case "keyed":
    case "threaded":
      return lower;
    case "dual-flat-d":
    case "flat":
      return "d-shaft";
    default:
      return "d-shaft";
  }
}

function extractSupportedProtocols(
  pins: readonly RemoteElectricalPinSpec[]
): CommunicationProtocol[] {
  const found = new Set<CommunicationProtocol>();
  for (const pin of pins) {
    for (const sig of pin.signalTypes) {
      if (KNOWN_COMM_PROTOCOLS.has(sig as CommunicationProtocol)) {
        found.add(sig as CommunicationProtocol);
      }
    }
  }
  return Array.from(found);
}

export function adaptPublishedComponentSnapshot(
  snapshot: RemotePublishedComponentSnapshot,
  options?: AdaptRemoteComponentOptions
): RemoteComponentAdaptationResult {
  const component = snapshot.component;
  const unsupportedCapabilities: string[] = [];

  const engProvenance = mapToEngineeringProvenance(component.provenance);
  const elecProvenance = mapToElectricalProvenance(component.provenance);

  // 1. Envelope geometry
  const geometry: BoxGeometry | CylinderGeometry =
    component.mechanical.geometry.shape === "cylinder"
      ? {
          shape: "cylinder",
          diameter: component.mechanical.geometry.radius * 2,
          axialWidth: component.mechanical.geometry.length,
          axis: component.mechanical.geometry.axis,
        }
      : {
          shape: "box",
          length: component.mechanical.geometry.length,
          width: component.mechanical.geometry.width,
          height: component.mechanical.geometry.height,
        };

  // 2. Electrical pins, connectors & interfaces
  const mappedPins = mapPins(component.electrical.pins, elecProvenance);
  const mappedConnectors = mapConnectors(
    component.electrical.connectors,
    mappedPins,
    elecProvenance
  );
  const mappedInterfaces = buildInterfacesFromPins(
    component.id,
    mappedPins,
    component.electrical,
    elecProvenance
  );

  // 3. Category-specific profiles + engineering specs
  let controllerProfile: ControllerSpecsProfile | undefined;
  let sensorProfile: SensorSpecsProfile | undefined;
  let motorProfile: MotorSpecsProfile | undefined;
  let wheelProfile: WheelSpecsProfile | undefined;
  let batteryProfile: BatterySpecsProfile | undefined;
  let structuralProfile: StructuralSpecsProfile | undefined;
  let foundationProfile: FoundationSpecsProfile | undefined;
  let motorDriverProfile: MotorDriverSpecsProfile | undefined;
  let powerModuleProfile: PowerModuleSpecsProfile | undefined;
  let connectivityProfile: ConnectivitySpecsProfile | undefined;
  let engineeringSpec: ComponentEngineeringSpec | undefined;

  const remoteControllerProfile = component.electrical.controllerProfile;
  if (remoteControllerProfile) {
    const workshopElectrical = toWorkshopElectrical(
      remoteControllerProfile.workshopElectrical
    );
    controllerProfile = {
      controllerType: remoteControllerProfile.controllerType,
      processor: remoteControllerProfile.processor,
      clockMHz: remoteControllerProfile.clockMHz,
      operatingVoltage: remoteControllerProfile.operatingVoltage,
      workshopElectrical,
      boardVariant: remoteControllerProfile.boardVariant,
    };

    const logicLevelV = mapLogicLevelV(
      remoteControllerProfile.workshopElectrical.nominalVoltageV
    );
    const minV = remoteControllerProfile.workshopElectrical.minVoltageV;
    const maxV = remoteControllerProfile.workshopElectrical.maxVoltageV;
    const supportedProtocols = extractSupportedProtocols(component.electrical.pins);

    engineeringSpec = {
      category: "controller",
      controllerType: mapControllerCategory(remoteControllerProfile.controllerType),
      processorArchitecture: `${remoteControllerProfile.processor} (${remoteControllerProfile.controllerType})`,
      clockSpeedHz: remoteControllerProfile.clockMHz * 1_000_000,
      electrical: {
        ...(logicLevelV !== undefined ? { logicLevelV } : {}),
        ...(minV !== undefined && maxV !== undefined
          ? { inputVoltageRangeV: { minV, maxV } }
          : {}),
        ...(remoteControllerProfile.workshopElectrical.continuousCurrentA !==
        undefined
          ? {
              maxLogicRailCurrentA:
                remoteControllerProfile.workshopElectrical.continuousCurrentA,
            }
          : {}),
        provenance: engProvenance,
      },
      interfaces: {
        digitalIoPins: remoteControllerProfile.digitalPins,
        pwmOutputs: remoteControllerProfile.pwmChannels,
        analogInputs: remoteControllerProfile.analogInputs,
        ...(supportedProtocols.length > 0 ? { supportedProtocols } : {}),
      },
      ...(component.mechanical.mountingHoles.length > 0
        ? {
            mounting: {
              patternType: "face-mount",
              boltPattern: {
                boltSize: "M3",
                holeCount: component.mechanical.mountingHoles.length,
              },
            },
          }
        : {}),
      generalProvenance: engProvenance,
    };
  }

  const remoteSensorProfile = component.electrical.sensorProfile;
  if (remoteSensorProfile) {
    const simKind = mapSensorSimulationKind(remoteSensorProfile.simulationKind);
    if (!simKind) {
      unsupportedCapabilities.push(
        `Sensor simulation kind "${remoteSensorProfile.simulationKind}" is not supported in Robot Wars simulation.`
      );
    }
    sensorProfile = {
      sensorType: remoteSensorProfile.sensorType as SensorCategory,
      interfaceProtocol: remoteSensorProfile.interfaceProtocol,
      operatingVoltage: remoteSensorProfile.operatingVoltage,
      rangeOrSpec: remoteSensorProfile.rangeOrSpec,
      workshopElectrical: toWorkshopElectrical(
        remoteSensorProfile.workshopElectrical
      ),
      ...(simKind ? { simulationKind: simKind } : {}),
      ...(remoteSensorProfile.minRangeMeters !== undefined
        ? { minRangeMeters: remoteSensorProfile.minRangeMeters }
        : {}),
      ...(remoteSensorProfile.maxRangeMeters !== undefined
        ? { maxRangeMeters: remoteSensorProfile.maxRangeMeters }
        : {}),
      ...(remoteSensorProfile.thresholdMeters !== undefined
        ? { thresholdMeters: remoteSensorProfile.thresholdMeters }
        : {}),
      ...(remoteSensorProfile.ticksPerRevolution !== undefined
        ? { ticksPerRevolution: remoteSensorProfile.ticksPerRevolution }
        : {}),
    };
  }

  const remoteMotorProfile = component.electrical.motorProfile;
  if (remoteMotorProfile) {
    motorProfile = {
      rpm: remoteMotorProfile.rpm,
      torque: remoteMotorProfile.stallTorqueNm,
      mountingFootprint: [
        remoteMotorProfile.mountingFootprint[0],
        remoteMotorProfile.mountingFootprint[1],
      ],
      mechanical: {
        noLoadRpm: remoteMotorProfile.rpm,
        stallTorqueNm: remoteMotorProfile.stallTorqueNm,
      },
      isDrivetrainMotor: remoteMotorProfile.isDrivetrainMotor,
    };
    const tech: MotorTechnology =
      component.subcategory === "servos"
        ? "servo"
        : component.subcategory === "brushless"
          ? "brushless-dc-sensorless"
          : "brushed-dc";
    const mappedShaftProfile = mapShaftProfile(remoteMotorProfile.shaftProfile);
    engineeringSpec = {
      category: "motor",
      technology: tech,
      electrical: {
        nominalVoltageV: remoteMotorProfile.workshopElectrical.nominalVoltageV,
        minVoltageV: remoteMotorProfile.workshopElectrical.minVoltageV,
        maxVoltageV: remoteMotorProfile.workshopElectrical.maxVoltageV,
        noLoadCurrentA: remoteMotorProfile.noLoadCurrentA,
        ...(remoteMotorProfile.workshopElectrical.continuousCurrentA !== undefined
          ? { ratedCurrentA: remoteMotorProfile.workshopElectrical.continuousCurrentA }
          : {}),
        stallCurrentA: remoteMotorProfile.stallCurrentA,
        provenance: engProvenance,
      },
      mechanical: {
        noLoadSpeedRpm: remoteMotorProfile.rpm,
        stallTorqueNm: remoteMotorProfile.stallTorqueNm,
        provenance: engProvenance,
      },
      ...(mappedShaftProfile || remoteMotorProfile.shaftDiameterM !== undefined
        ? {
            shaft: {
              profile: mappedShaftProfile ?? "round",
              ...(remoteMotorProfile.shaftDiameterM !== undefined
                ? { diameterM: remoteMotorProfile.shaftDiameterM }
                : {}),
            },
          }
        : {}),
      generalProvenance: engProvenance,
    };
  }

  const remoteWheelProfile = component.electrical.wheelProfile;
  if (remoteWheelProfile) {
    wheelProfile = {
      diameter: remoteWheelProfile.diameter,
      width: remoteWheelProfile.width,
      wheelCategory: mapWheelCategory(remoteWheelProfile.wheelCategory),
      compatibleMotorIds: [...remoteWheelProfile.compatibleMotorIds],
    };
    const mappedHubProfile = mapShaftProfile(remoteWheelProfile.hubProfile);
    engineeringSpec = {
      category: "wheel",
      ...(mappedHubProfile || remoteWheelProfile.boreDiameterM !== undefined
        ? {
            hub: {
              profile: mappedHubProfile ?? "round",
              ...(remoteWheelProfile.boreDiameterM !== undefined
                ? { boreDiameterM: remoteWheelProfile.boreDiameterM }
                : {}),
            },
          }
        : {}),
      generalProvenance: engProvenance,
    };
  }

  const remoteBatteryProfile = component.electrical.batteryProfile;
  if (remoteBatteryProfile) {
    const visualDesign =
      remoteBatteryProfile.visualDesign === "hardcase-3s" ||
      remoteBatteryProfile.visualDesign === "drone-6s" ||
      remoteBatteryProfile.visualDesign === "soft-2s"
        ? remoteBatteryProfile.visualDesign
        : undefined;
    batteryProfile = {
      chemistry: mapBatteryChemistry(remoteBatteryProfile.chemistry),
      voltage: remoteBatteryProfile.voltage,
      capacityMah: remoteBatteryProfile.capacityMah,
      workshopElectrical: toWorkshopElectrical(
        remoteBatteryProfile.workshopElectrical
      ),
      ...(visualDesign ? { visualDesign } : {}),
    };
    engineeringSpec = {
      category: "battery",
      chemistry: mapEngineeringBatteryChemistry(remoteBatteryProfile.chemistry),
      cellCountS: remoteBatteryProfile.cellCount,
      electrical: {
        nominalVoltageV: remoteBatteryProfile.voltage,
        capacityMah: remoteBatteryProfile.capacityMah,
        continuousDischargeC: remoteBatteryProfile.maxDischargeC,
        internalResistanceOhm: remoteBatteryProfile.internalResistanceOhm,
        provenance: engProvenance,
      },
      generalProvenance: engProvenance,
    };
  }

  const remoteStructuralProfile = component.electrical.structuralProfile;
  if (remoteStructuralProfile) {
    const mappedStructuralCat = mapStructuralCategory(
      remoteStructuralProfile.structuralCategory
    );
    structuralProfile = {
      structuralCategory: mappedStructuralCat,
      componentType: "Structural Block",
      visualShape: remoteStructuralProfile.visualShape,
      minDimensions: { ...remoteStructuralProfile.minDimensions },
      maxDimensions: { ...remoteStructuralProfile.maxDimensions },
    };
    const structuralEngSpec = {
      category: "structural" as const,
      role: (remoteStructuralProfile.structuralCategory === "bumper"
        ? "protective-bumper"
        : remoteStructuralProfile.structuralCategory === "spacer"
          ? "standoff"
          : remoteStructuralProfile.structuralCategory === "plate"
            ? "armor-plate"
            : "chassis-frame") as
        | "protective-bumper"
        | "standoff"
        | "armor-plate"
        | "chassis-frame",
      generalProvenance: engProvenance,
    };
    engineeringSpec = structuralEngSpec;

    if (
      component.category === "structural-components" &&
      (component.subcategory === "chassis" || mappedStructuralCat === "chassis")
    ) {
      foundationProfile = {
        icon: "▣",
        engineeringSpec: structuralEngSpec,
      };
    }
  } else if (
    component.category === "structural-components" &&
    component.subcategory === "chassis"
  ) {
    foundationProfile = {
      icon: "▣",
    };
  }

  const remoteCommunicationProfile = component.electrical.communicationProfile;
  const communicationAssumptions: string[] = [];
  if (remoteCommunicationProfile) {
    connectivityProfile = {
      connectivityKind:
        component.subcategory === "adapters"
          ? "adapter"
          : component.subcategory === "harnesses"
            ? "harness"
            : component.subcategory === "bus"
              ? "bus"
              : "transceiver",
      protocol: remoteCommunicationProfile.protocol,
      logicVoltageV: remoteCommunicationProfile.logicVoltageV,
      dataRateKbps: remoteCommunicationProfile.dataRateKbps,
      frequencyBand: remoteCommunicationProfile.frequencyBand,
      workshopElectrical: toWorkshopElectrical(
        remoteCommunicationProfile.workshopElectrical
      ),
    };
    const commParts = [
      `Communication protocol: ${remoteCommunicationProfile.protocol}`,
      `logic ${remoteCommunicationProfile.logicVoltageV}V`,
      ...(remoteCommunicationProfile.dataRateKbps !== undefined
        ? [`${remoteCommunicationProfile.dataRateKbps} kbps`]
        : []),
      ...(remoteCommunicationProfile.frequencyBand
        ? [remoteCommunicationProfile.frequencyBand]
        : []),
    ];
    communicationAssumptions.push(commParts.join(", "));
  } else if (component.category === "communication-modules") {
    connectivityProfile = {
      connectivityKind: component.subcategory || "adapter",
      workshopElectrical: {
        nominalVoltageV: component.electrical.nominalVoltageV,
      },
    };
  }

  const remoteMotorDriverProfile = component.electrical.motorDriverProfile;
  if (remoteMotorDriverProfile) {
    motorDriverProfile = {
      channelCount: remoteMotorDriverProfile.channelCount,
      driverTopology: remoteMotorDriverProfile.driverTopology,
      continuousCurrentPerChannelA:
        remoteMotorDriverProfile.continuousCurrentPerChannelA,
      peakCurrentPerChannelA: remoteMotorDriverProfile.peakCurrentPerChannelA,
      maxSupplyVoltageV: remoteMotorDriverProfile.maxSupplyVoltageV,
      workshopElectrical: toWorkshopElectrical(
        remoteMotorDriverProfile.workshopElectrical
      ),
    };
  }

  if (component.category === "batteries" && !remoteBatteryProfile) {
    const subLower = `${component.subcategory} ${component.name}`.toLowerCase();
    const powerRole: PowerModuleSpecsProfile["powerRole"] =
      subLower.includes("fuse")
        ? "fuse"
        : subLower.includes("switch")
          ? "switch"
          : subLower.includes("buck")
            ? "buck"
            : subLower.includes("boost")
              ? "boost"
              : subLower.includes("linear")
                ? "linear"
                : "pdb";
    powerModuleProfile = {
      powerRole,
      workshopElectrical: {
        nominalVoltageV: component.electrical.nominalVoltageV,
      },
    };
  }

  // 4. Electrical catalogue projection (supports pins, connectors, and domain specs)
  const shouldExposeInElectricalCatalogue =
    component.category !== "wheels" &&
    (component.category !== "structural-components" ||
      mappedPins.length > 0 ||
      mappedConnectors.length > 0);

  let electricalCatalogueProfile: ElectricalCatalogueProjectionConfig | undefined;
  if (shouldExposeInElectricalCatalogue) {
    const preferredElecId =
      component.legacyIds.find((id) => id.startsWith("elec-")) ??
      `elec-${component.id}`;

    const unknownFields: string[] = [];
    if (mappedPins.length === 0) unknownFields.push("pins");
    if (mappedConnectors.length === 0) unknownFields.push("connectors");

    const elecTemplate: ElectricalCatalogueProjectionConfig["electricalSpecTemplate"] =
      {
        componentType: mapElectricalComponentKind(component, powerModuleProfile),
        model: component.name,
        interfaces: mappedInterfaces,
        pins: mappedPins,
        connectors: mappedConnectors,
        ...(remoteBatteryProfile
          ? {
              batterySpec: {
                nominalVoltageV: remoteBatteryProfile.voltage,
                minOperatingVoltageV:
                  remoteBatteryProfile.workshopElectrical.minVoltageV,
                maxVoltageV: remoteBatteryProfile.workshopElectrical.maxVoltageV,
                capacityMah: remoteBatteryProfile.capacityMah,
                maxContinuousDischargeA:
                  (remoteBatteryProfile.capacityMah / 1000) *
                  remoteBatteryProfile.maxDischargeC,
                chemistry: remoteBatteryProfile.chemistry,
                cellCountS: remoteBatteryProfile.cellCount,
                internalResistanceOhm: remoteBatteryProfile.internalResistanceOhm,
              },
            }
          : {}),
        ...(remoteMotorProfile
          ? {
              motorSpec: {
                nominalVoltageV:
                  remoteMotorProfile.workshopElectrical.nominalVoltageV,
                minVoltageV: remoteMotorProfile.workshopElectrical.minVoltageV,
                maxVoltageV: remoteMotorProfile.workshopElectrical.maxVoltageV,
                noLoadCurrentA: remoteMotorProfile.noLoadCurrentA,
                ...(remoteMotorProfile.workshopElectrical.continuousCurrentA !==
                undefined
                  ? {
                      ratedCurrentA:
                        remoteMotorProfile.workshopElectrical.continuousCurrentA,
                    }
                  : {}),
                stallCurrentA: remoteMotorProfile.stallCurrentA,
                reversiblePolarity: true,
              },
            }
          : {}),
        ...(remoteControllerProfile
          ? {
              controllerSpec: {
                boardArchitecture: remoteControllerProfile.controllerType,
                logicLevelV:
                  remoteControllerProfile.workshopElectrical.nominalVoltageV,
                ...(remoteControllerProfile.workshopElectrical.minVoltageV !==
                  undefined &&
                remoteControllerProfile.workshopElectrical.maxVoltageV !==
                  undefined
                  ? {
                      inputVoltageRangeV: {
                        minV: remoteControllerProfile.workshopElectrical
                          .minVoltageV,
                        maxV: remoteControllerProfile.workshopElectrical
                          .maxVoltageV,
                      },
                    }
                  : {}),
                ...(remoteControllerProfile.workshopElectrical
                  .continuousCurrentA !== undefined
                  ? {
                      maxLogicRailCurrentA:
                        remoteControllerProfile.workshopElectrical
                          .continuousCurrentA,
                    }
                  : {}),
                gpioCount: remoteControllerProfile.digitalPins,
                digitalPinCount: remoteControllerProfile.digitalPins,
                analogPinCount: remoteControllerProfile.analogInputs,
                pwmPinCount: remoteControllerProfile.pwmChannels,
                communicationProtocols: extractSupportedProtocols(
                  component.electrical.pins
                ),
              },
            }
          : {}),
        ...(component.electrical.motorDriverProfile
          ? {
              driverOrRegulatorSpec: {
                powerRole: "motor-driver" as const,
                channelCount: component.electrical.motorDriverProfile.channelCount,
                continuousCurrentPerChannelA:
                  component.electrical.motorDriverProfile
                    .continuousCurrentPerChannelA,
                peakCurrentA:
                  component.electrical.motorDriverProfile
                    .peakCurrentPerChannelA,
                inputVoltageRangeV:
                  component.electrical.motorDriverProfile.workshopElectrical
                    .minVoltageV !== undefined
                    ? {
                        minV: component.electrical.motorDriverProfile
                          .workshopElectrical.minVoltageV,
                        maxV: component.electrical.motorDriverProfile
                          .maxSupplyVoltageV,
                      }
                    : undefined,
              },
            }
          : {}),
        assumptions: [...component.assumptions, ...communicationAssumptions],
        unknownFields,
        provenance: elecProvenance,
      };

    electricalCatalogueProfile = {
      id: preferredElecId,
      name: component.name,
      category: mapElectricalCategory(component.category),
      description: component.description,
      partType: mapWorkshopPartType(
        component.category,
        Boolean(remoteBatteryProfile)
      ),
      dimensions: { ...component.mechanical.dimensions },
      massKg: component.mechanical.massKg,
      color: component.graphics.primaryColor,
      mechanicalMountCategory:
        component.category === "controllers" ? "foundation-deck" : "plate-mount",
      datasheetUrl: component.datasheetUrl,
      provenance: elecProvenance,
      assumptions: [...component.assumptions, ...communicationAssumptions],
      electricalSpecTemplate: elecTemplate,
    };
  }

  // 5. Graphics & 3D Asset capability check
  let unsupportedGraphicsReason: string | undefined;
  let effectiveModelKind: HardwareAssetManifest["modelKind"] =
    component.graphics.modelKind;

  if (component.graphics.modelKind === "gltf") {
    unsupportedGraphicsReason =
      "GLTF 3D model assets are not yet supported by Robot Wars' mesh pipeline; rendering procedural envelope fallback.";
    unsupportedCapabilities.push(unsupportedGraphicsReason);
    effectiveModelKind = "procedural";
  } else if (component.graphics.modelKind === "stl") {
    if (options?.stlLoadError) {
      unsupportedGraphicsReason = `STL asset could not be loaded (${options.stlLoadError}); rendering procedural fallback.`;
      unsupportedCapabilities.push(unsupportedGraphicsReason);
      effectiveModelKind = "procedural";
    } else if (!options?.stlAssetId) {
      unsupportedGraphicsReason =
        "Component declares an STL model without an attached STL asset; rendering procedural fallback.";
      unsupportedCapabilities.push(unsupportedGraphicsReason);
      effectiveModelKind = "procedural";
    }
  }

  const Graphics = createRemoteComponentGraphics({
    modelKind: component.graphics.modelKind,
    primaryColor: component.graphics.primaryColor,
    primitives: component.graphics.primitives,
    stlAssetId: options?.stlAssetId,
    meshUnit: component.graphics.meshUnit,
    meshTransform: component.graphics.meshTransform,
    unsupportedGraphicsReason,
  });

  // 6. Safe declarative logic mapping (no arbitrary code execution)
  const hasExplicitElectricalTemplate =
    electricalCatalogueProfile !== undefined &&
    (mappedPins.length > 0 || mappedConnectors.length > 0);

  const logic = mapLogicFromDeclarative(
    component.logic,
    component,
    hasExplicitElectricalTemplate,
    unsupportedCapabilities
  );

  const combinedAssumptions = [
    ...component.assumptions,
    ...communicationAssumptions,
    ...unsupportedCapabilities.map((cap) => `Unsupported capability: ${cap}`),
  ];

  const pricing: HardwarePricingSpec | undefined = component.pricing
    ? {
        ...(component.pricing.unitPriceUsd !== undefined
          ? { unitPriceUsd: component.pricing.unitPriceUsd }
          : {}),
        currency: component.pricing.currency?.trim() || "USD",
        ...(component.pricing.sku ? { sku: component.pricing.sku } : {}),
        ...(component.pricing.vendor ? { vendor: component.pricing.vendor } : {}),
        ...(component.pricing.notes ? { notes: component.pricing.notes } : {}),
      }
    : undefined;

  const specs: HardwareComponentSpecs = {
    id: component.id,
    legacyIds: [...component.legacyIds],
    name: component.name,
    description: component.description,
    category: component.category,
    subcategory: component.subcategory,
    dimensions: { ...component.mechanical.dimensions },
    massKg: component.mechanical.massKg,
    color: component.graphics.primaryColor,
    geometry,
    provenance: engProvenance,
    ...(component.datasheetUrl ? { datasheetUrl: component.datasheetUrl } : {}),
    ...(combinedAssumptions.length > 0 ? { assumptions: combinedAssumptions } : {}),
    ...(pricing ? { pricing } : {}),
    ...(engineeringSpec ? { engineeringSpec } : {}),
    ...(batteryProfile ? { batteryProfile } : {}),
    ...(controllerProfile ? { controllerProfile } : {}),
    ...(motorProfile ? { motorProfile } : {}),
    ...(wheelProfile ? { wheelProfile } : {}),
    ...(sensorProfile ? { sensorProfile } : {}),
    ...(structuralProfile ? { structuralProfile } : {}),
    ...(foundationProfile ? { foundationProfile } : {}),
    ...(motorDriverProfile ? { motorDriverProfile } : {}),
    ...(powerModuleProfile ? { powerModuleProfile } : {}),
    ...(connectivityProfile ? { connectivityProfile } : {}),
    ...(electricalCatalogueProfile ? { electricalCatalogueProfile } : {}),
  };

  const assetsManifest: HardwareAssetManifest = {
    modelKind: effectiveModelKind,
    ...(component.graphics.textureIds.length > 0
      ? { textureIds: [...component.graphics.textureIds] }
      : {}),
    ...(options?.stlAssetId ? { meshRef: options.stlAssetId } : {}),
    ...(component.tags.length > 0 ? { tags: [...component.tags] } : {}),
  };

  const module: HardwareComponentModule = {
    id: component.id,
    legacyIds: [...component.legacyIds],
    name: component.name,
    category: component.category,
    subcategory: component.subcategory,
    description: component.description,
    specs,
    Graphics,
    logic,
    assets: assetsManifest,
  };

  const metadata: RemoteComponentMetadata = {
    source: "hardware-library",
    componentId: snapshot.componentId,
    version: snapshot.version,
    revision: snapshot.revision,
    publishedAt: snapshot.publishedAt,
    checksumSha256: snapshot.checksumSha256,
    unsupportedCapabilities,
    graphicsModelKind: component.graphics.modelKind,
    stlAssetId: options?.stlAssetId,
    assets: [...snapshot.assets],
    electricalPinsCount: mappedPins.length,
    electricalConnectorsCount: mappedConnectors.length,
    ...(pricing ? { pricing } : {}),
  };

  return { module, metadata };
}
