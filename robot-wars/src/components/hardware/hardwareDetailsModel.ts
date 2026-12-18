import type {
  ElectricalCurrentLimits,
  ElectricalVoltageRange,
} from "../../features/electrical/types/electrical.types";
import {
  metersToLength,
  roundLengthForDisplay,
  type DisplayLengthUnit,
} from "../../features/robot-builder/logic/units";
import {
  HARDWARE_CATEGORY_LABELS,
  type HardwareCategory,
  type HardwareComponentModule,
  type HardwareDimensions,
  type RemoteComponentMetadata,
} from "../../hardware";

export type HardwareViewerPreset = "iso" | "front" | "side" | "top";

export interface HardwareViewerFraming {
  readonly maxDim: number;
  readonly boundingRadius: number;
  readonly near: number;
  readonly far: number;
  readonly fov: number;
  readonly defaultDistance: number;
  readonly minDistance: number;
  readonly maxDistance: number;
  readonly gridSize: number;
  readonly cellSize: number;
  readonly sectionSize: number;
  readonly floorY: number;
}

export interface SpecDetailRow {
  readonly label: string;
  readonly value: string;
}

export interface HardwareInterfaceRow {
  readonly interfaceId: string;
  readonly name: string;
  readonly role: string;
  readonly voltageRange: string;
  readonly currentRange: string;
  readonly supportedSignals: string;
  readonly reversiblePolarity: string;
  readonly pinCount: number;
  readonly constraints: string;
}

export interface HardwarePinRow {
  readonly pinId: string;
  readonly pinNumber: string;
  readonly pinName: string;
  readonly pinType: string;
  readonly role: string;
  readonly direction: string;
  readonly voltageRange: string;
  readonly currentLimits: string;
  readonly signalProtocols: string;
  readonly constraints: string;
}

export interface HardwareConnectorRow {
  readonly connectorId: string;
  readonly name: string;
  readonly connectorType: string;
  readonly pinCount: number;
  readonly ratedCurrent: string;
  readonly ratedVoltage: string;
}

export interface HardwareProvenanceSummary {
  readonly label: "Datasheet Verified" | "Estimated" | "Unknowns";
  readonly tone: "verified" | "estimated" | "unknown";
  readonly methodLabel: string;
  readonly sourceLabel: string;
  readonly safeUrl: string | null;
  readonly notes?: string;
}

export interface HardwareDetailsViewModel {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: HardwareCategory;
  readonly categoryLabel: string;
  readonly subcategory: string;
  readonly color: string;
  readonly dimensions: {
    readonly label: string;
    readonly length: number;
    readonly height: number;
    readonly width: number;
    readonly unit: DisplayLengthUnit;
  };
  readonly massLabel: string;
  readonly voltageEnvelopeLabel: string;
  readonly currentEnvelopeLabel: string;
  readonly provenanceBadge: HardwareProvenanceSummary;
  readonly remoteMeta?: RemoteComponentMetadata;
  readonly mechanicalRows: readonly SpecDetailRow[];
  readonly electricalRows: readonly SpecDetailRow[];
  readonly interfaces: readonly HardwareInterfaceRow[];
  readonly pins: readonly HardwarePinRow[];
  readonly connectors: readonly HardwareConnectorRow[];
  readonly assumptions: readonly string[];
  readonly compatibilityNotes: readonly string[];
  readonly unknownFields: readonly string[];
  readonly supportsAddToRobot: boolean;
  readonly supportsAddToSchematic: boolean;
}

const NOT_SPECIFIED = "Not specified";

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function finitePositive(value: unknown, fallback: number): number {
  return isFiniteNumber(value) && value > 0 ? value : fallback;
}

function formatNum(value: number, maxDecimals = 3): string {
  if (!Number.isFinite(value)) return NOT_SPECIFIED;
  const rounded = Number(value.toFixed(maxDecimals));
  return String(rounded);
}

export function toSafeHttpUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export function computeHardwareViewerFraming(
  dimensions: HardwareDimensions,
  fovDeg = 40
): HardwareViewerFraming {
  const safeL = finitePositive(dimensions.length, 0.05);
  const safeH = finitePositive(dimensions.height, 0.05);
  const safeW = finitePositive(dimensions.width, 0.05);
  const maxDim = Math.max(0.005, safeL, safeH, safeW);
  const boundingRadius = Math.max(0.003, 0.5 * Math.hypot(safeL, safeH, safeW));
  const fovRad = (fovDeg * Math.PI) / 180;
  const halfSin = Math.max(0.1, Math.sin(fovRad / 2));
  const defaultDistance = Math.max(0.025, (boundingRadius / halfSin) * 1.35);
  const minDistance = Math.max(0.005, maxDim * 0.45);
  const maxDistance = Math.max(0.35, maxDim * 14);
  const gridSize = Math.max(0.08, maxDim * 3.6);
  const cellSize =
    maxDim >= 0.16 ? 0.05 : maxDim >= 0.05 ? 0.01 : 0.005;
  const sectionSize = cellSize * 5;
  const floorY = -safeH * 0.5 - Math.max(0.002, maxDim * 0.04);

  return {
    maxDim,
    boundingRadius,
    near: 0.001,
    far: 20,
    fov: fovDeg,
    defaultDistance,
    minDistance,
    maxDistance,
    gridSize,
    cellSize,
    sectionSize,
    floorY,
  };
}

export function getPresetCameraPosition(
  preset: HardwareViewerPreset,
  distance: number
): [number, number, number] {
  const d = finitePositive(distance, 0.25);
  const normalize = (x: number, y: number, z: number): [number, number, number] => {
    const len = Math.hypot(x, y, z) || 1;
    return [(x / len) * d, (y / len) * d, (z / len) * d];
  };

  switch (preset) {
    case "front":
      return normalize(1, 0.14, 0);
    case "side":
      return normalize(0, 0.14, 1);
    case "top":
      return normalize(0.001, 1, 0.001);
    case "iso":
    default:
      return normalize(1.15, 0.78, 1.15);
  }
}

export function formatMassDisplay(massKg: number | undefined): string {
  if (!isFiniteNumber(massKg) || massKg < 0) return NOT_SPECIFIED;
  if (massKg >= 1) {
    return `${formatNum(massKg, 2)} kg`;
  }
  const grams = massKg * 1000;
  if (grams > 0 && grams < 1) {
    return `${formatNum(grams, 2)} g`;
  }
  return `${Math.round(grams)} g`;
}

export function formatDimensionsDisplay(
  dimensions: HardwareDimensions,
  unit: DisplayLengthUnit
): {
  readonly label: string;
  readonly length: number;
  readonly height: number;
  readonly width: number;
  readonly unit: DisplayLengthUnit;
} {
  const rawL = isFiniteNumber(dimensions.length) ? dimensions.length : 0;
  const rawH = isFiniteNumber(dimensions.height) ? dimensions.height : 0;
  const rawW = isFiniteNumber(dimensions.width) ? dimensions.width : 0;

  const length = roundLengthForDisplay(metersToLength(rawL, unit), unit);
  const height = roundLengthForDisplay(metersToLength(rawH, unit), unit);
  const width = roundLengthForDisplay(metersToLength(rawW, unit), unit);

  return {
    label: `${length} × ${height} × ${width} ${unit}`,
    length,
    height,
    width,
    unit,
  };
}

function formatLengthValue(
  meters: number | undefined,
  unit: DisplayLengthUnit
): string {
  if (!isFiniteNumber(meters)) return NOT_SPECIFIED;
  const val = roundLengthForDisplay(metersToLength(meters, unit), unit);
  return `${val} ${unit}`;
}

function formatVoltageWindow(v: ElectricalVoltageRange | undefined): string {
  if (!v) return NOT_SPECIFIED;
  const parts: string[] = [];
  if (isFiniteNumber(v.minV) && isFiniteNumber(v.maxV)) {
    if (Math.abs(v.maxV - v.minV) < 1e-6) {
      parts.push(`${formatNum(v.minV, 2)} V`);
    } else {
      parts.push(`${formatNum(v.minV, 2)}–${formatNum(v.maxV, 2)} V`);
    }
  } else if (isFiniteNumber(v.minV)) {
    parts.push(`min ${formatNum(v.minV, 2)} V`);
  } else if (isFiniteNumber(v.maxV)) {
    parts.push(`max ${formatNum(v.maxV, 2)} V`);
  }

  if (isFiniteNumber(v.nominalV)) {
    parts.push(`${formatNum(v.nominalV, 2)} V nom`);
  }
  if (isFiniteNumber(v.logicLevelV)) {
    parts.push(`${formatNum(v.logicLevelV, 2)} V logic`);
  }
  return parts.length > 0 ? parts.join(" · ") : NOT_SPECIFIED;
}

function formatCurrentLimits(c: ElectricalCurrentLimits | undefined): string {
  if (!c) return NOT_SPECIFIED;
  const parts: string[] = [];
  if (isFiniteNumber(c.maxContinuousA)) {
    parts.push(`${formatNum(c.maxContinuousA, 2)} A cont`);
  } else if (isFiniteNumber(c.nominalA)) {
    parts.push(
      c.nominalA > 0 && c.nominalA < 0.1
        ? `${formatNum(c.nominalA * 1000, 1)} mA`
        : `${formatNum(c.nominalA, 2)} A nom`
    );
  }
  if (isFiniteNumber(c.peakOrStallA)) {
    parts.push(`${formatNum(c.peakOrStallA, 2)} A peak`);
  }
  return parts.length > 0 ? parts.join(" · ") : NOT_SPECIFIED;
}

function formatVoltageEnvelope(mod: HardwareComponentModule): string {
  const { specs } = mod;
  const eng = specs.engineeringSpec;
  const tpl = specs.electricalCatalogueProfile?.electricalSpecTemplate;

  let minV: number | undefined;
  let nomV: number | undefined;
  let maxV: number | undefined;

  if (eng?.category === "battery") {
    minV = eng.electrical?.cutoffVoltageV;
    nomV = eng.electrical?.nominalVoltageV;
    maxV = eng.electrical?.fullyChargedVoltageV;
  } else if (eng?.category === "motor") {
    minV = eng.electrical?.minVoltageV;
    nomV = eng.electrical?.nominalVoltageV;
    maxV = eng.electrical?.maxVoltageV;
  } else if (eng?.category === "controller") {
    minV = eng.electrical?.inputVoltageRangeV?.minV;
    nomV = eng.electrical?.logicLevelV;
    maxV = eng.electrical?.inputVoltageRangeV?.maxV;
  } else if (eng?.category === "motor-driver") {
    minV = eng.electrical?.minSupplyVoltageV;
    maxV = eng.electrical?.maxSupplyVoltageV;
    nomV = eng.electrical?.logicControlVoltageV;
  } else if (eng?.category === "power-module") {
    minV = eng.electrical?.inputVoltageRangeV?.minV;
    maxV = eng.electrical?.inputVoltageRangeV?.maxV;
    nomV = eng.electrical?.nominalOutputVoltageV;
  } else if (eng?.category === "sensor") {
    minV = eng.electrical?.minVoltageV;
    nomV = eng.electrical?.nominalVoltageV;
    maxV = eng.electrical?.maxVoltageV;
  } else if (eng?.category === "communication-module") {
    nomV = eng.electrical?.logicVoltageV;
    maxV = eng.electrical?.maxVoltageV;
  }

  if (tpl?.batterySpec) {
    minV ??= tpl.batterySpec.minOperatingVoltageV;
    nomV ??= tpl.batterySpec.nominalVoltageV;
    maxV ??= tpl.batterySpec.maxVoltageV;
  }
  if (tpl?.motorSpec) {
    minV ??= tpl.motorSpec.minVoltageV;
    nomV ??= tpl.motorSpec.nominalVoltageV;
    maxV ??= tpl.motorSpec.maxVoltageV;
  }
  if (tpl?.controllerSpec) {
    minV ??= tpl.controllerSpec.inputVoltageRangeV?.minV;
    maxV ??= tpl.controllerSpec.inputVoltageRangeV?.maxV;
    nomV ??= tpl.controllerSpec.logicLevelV;
  }
  if (tpl?.driverOrRegulatorSpec) {
    minV ??= tpl.driverOrRegulatorSpec.inputVoltageRangeV?.minV;
    maxV ??= tpl.driverOrRegulatorSpec.inputVoltageRangeV?.maxV;
  }

  if (specs.batteryProfile) {
    nomV ??= specs.batteryProfile.voltage;
    minV ??= specs.batteryProfile.workshopElectrical.minVoltageV;
    maxV ??= specs.batteryProfile.workshopElectrical.maxVoltageV;
  }
  if (specs.controllerProfile) {
    nomV ??= specs.controllerProfile.workshopElectrical.nominalVoltageV;
    minV ??= specs.controllerProfile.workshopElectrical.minVoltageV;
    maxV ??= specs.controllerProfile.workshopElectrical.maxVoltageV;
  }
  if (specs.motorDriverProfile) {
    maxV ??= specs.motorDriverProfile.maxSupplyVoltageV;
    minV ??= specs.motorDriverProfile.workshopElectrical.minVoltageV;
    nomV ??= specs.motorDriverProfile.workshopElectrical.nominalVoltageV;
  }
  if (specs.powerModuleProfile) {
    minV ??= specs.powerModuleProfile.inputVoltageRangeV?.minV;
    maxV ??= specs.powerModuleProfile.inputVoltageRangeV?.maxV;
    nomV ??= specs.powerModuleProfile.outputVoltageRangeV?.minV;
  }
  if (specs.sensorProfile) {
    minV ??= specs.sensorProfile.workshopElectrical.minVoltageV;
    nomV ??= specs.sensorProfile.workshopElectrical.nominalVoltageV;
    maxV ??= specs.sensorProfile.workshopElectrical.maxVoltageV;
  }
  if (specs.connectivityProfile) {
    nomV ??= specs.connectivityProfile.logicVoltageV;
    maxV ??= specs.connectivityProfile.maxVoltageV;
  }

  if (
    !isFiniteNumber(minV) &&
    !isFiniteNumber(nomV) &&
    !isFiniteNumber(maxV) &&
    tpl
  ) {
    const primary =
      tpl.interfaces.find((i) => i.role === "power-input" && i.voltageSpec) ??
      tpl.interfaces.find((i) => i.voltageSpec);
    minV = primary?.voltageSpec?.minV;
    nomV = primary?.voltageSpec?.nominalV;
    maxV = primary?.voltageSpec?.maxV;
  }

  if (!isFiniteNumber(minV) && !isFiniteNumber(nomV) && !isFiniteNumber(maxV)) {
    return NOT_SPECIFIED;
  }

  const minStr = isFiniteNumber(minV) ? formatNum(minV, 2) : "—";
  const nomStr = isFiniteNumber(nomV) ? formatNum(nomV, 2) : "—";
  const maxStr = isFiniteNumber(maxV) ? formatNum(maxV, 2) : "—";
  return `${minStr} / ${nomStr} / ${maxStr} V`;
}

function formatCurrentEnvelope(mod: HardwareComponentModule): string {
  const { specs } = mod;
  const eng = specs.engineeringSpec;
  const tpl = specs.electricalCatalogueProfile?.electricalSpecTemplate;

  let contA: number | undefined;
  let peakA: number | undefined;

  if (eng?.category === "motor") {
    contA = eng.electrical?.ratedCurrentA;
    peakA = eng.electrical?.stallCurrentA;
  } else if (eng?.category === "battery") {
    const capAh = isFiniteNumber(eng.electrical?.capacityMah)
      ? eng.electrical.capacityMah / 1000
      : undefined;
    if (capAh && isFiniteNumber(eng.electrical?.continuousDischargeC)) {
      contA = capAh * eng.electrical.continuousDischargeC;
    }
    if (capAh && isFiniteNumber(eng.electrical?.burstDischargeC)) {
      peakA = capAh * eng.electrical.burstDischargeC;
    }
  } else if (eng?.category === "motor-driver") {
    contA = eng.electrical?.continuousCurrentPerChannelA;
    peakA = eng.electrical?.peakCurrentPerChannelA;
  } else if (eng?.category === "power-module") {
    contA = eng.electrical?.continuousCurrentA;
    peakA = eng.electrical?.peakCurrentA;
  } else if (eng?.category === "controller") {
    contA = eng.electrical?.maxLogicRailCurrentA ?? eng.electrical?.idleCurrentA;
  } else if (eng?.category === "sensor") {
    contA = eng.electrical?.continuousCurrentA;
  } else if (eng?.category === "communication-module") {
    contA = eng.electrical?.maxCurrentA;
  }

  if (tpl?.batterySpec) {
    contA ??= tpl.batterySpec.maxContinuousDischargeA;
    peakA ??= tpl.batterySpec.peakDischargeA;
  }
  if (tpl?.motorSpec) {
    contA ??= tpl.motorSpec.ratedCurrentA;
    peakA ??= tpl.motorSpec.stallCurrentA;
  }
  if (tpl?.driverOrRegulatorSpec) {
    contA ??= tpl.driverOrRegulatorSpec.continuousCurrentPerChannelA;
    peakA ??= tpl.driverOrRegulatorSpec.peakCurrentA;
  }
  if (tpl?.controllerSpec) {
    contA ??=
      tpl.controllerSpec.maxLogicRailCurrentA ?? tpl.controllerSpec.idleCurrentA;
  }

  if (specs.motorDriverProfile) {
    contA ??= specs.motorDriverProfile.continuousCurrentPerChannelA;
    peakA ??= specs.motorDriverProfile.peakCurrentPerChannelA;
  }
  if (specs.powerModuleProfile) {
    contA ??= specs.powerModuleProfile.continuousCurrentA;
    peakA ??= specs.powerModuleProfile.peakCurrentA;
  }
  if (specs.sensorProfile) {
    contA ??= specs.sensorProfile.workshopElectrical.continuousCurrentA;
    peakA ??= specs.sensorProfile.workshopElectrical.peakCurrentA;
  }
  if (specs.controllerProfile) {
    contA ??= specs.controllerProfile.workshopElectrical.continuousCurrentA;
    peakA ??= specs.controllerProfile.workshopElectrical.peakCurrentA;
  }

  if (!isFiniteNumber(contA) && !isFiniteNumber(peakA) && tpl) {
    const iface = tpl.interfaces.find((i) => i.currentSpec);
    contA = iface?.currentSpec?.maxContinuousA ?? iface?.currentSpec?.nominalA;
    peakA = iface?.currentSpec?.peakOrStallA;
  }

  if (!isFiniteNumber(contA) && !isFiniteNumber(peakA)) {
    return NOT_SPECIFIED;
  }

  const contStr = isFiniteNumber(contA)
    ? contA > 0 && contA < 0.1
      ? `${formatNum(contA * 1000, 1)} mA`
      : `${formatNum(contA, 2)} A`
    : "—";
  const peakStr = isFiniteNumber(peakA)
    ? peakA > 0 && peakA < 0.1
      ? `${formatNum(peakA * 1000, 1)} mA`
      : `${formatNum(peakA, 2)} A`
    : "—";

  if (isFiniteNumber(contA) && isFiniteNumber(peakA)) {
    return `${contStr} cont · ${peakStr} pk`;
  }
  if (isFiniteNumber(contA)) {
    return `${contStr} cont`;
  }
  return `${peakStr} pk`;
}

function buildProvenanceSummary(
  mod: HardwareComponentModule,
  unknownFields: readonly string[]
): HardwareProvenanceSummary {
  const { specs } = mod;
  const prov =
    specs.provenance ??
    specs.engineeringSpec?.generalProvenance ??
    specs.electricalCatalogueProfile?.provenance;

  const rawSource =
    specs.datasheetUrl ??
    (prov && "source" in prov ? prov.source : undefined) ??
    specs.electricalCatalogueProfile?.datasheetUrl;
  const safeUrl = toSafeHttpUrl(rawSource);

  if (!prov || prov.method === "unknown") {
    return {
      label: "Unknowns",
      tone: "unknown",
      methodLabel: prov?.method ?? "unknown",
      sourceLabel: rawSource ?? NOT_SPECIFIED,
      safeUrl,
      notes: prov?.notes,
    };
  }

  const isVerifiedMethod =
    (prov.method === "datasheet" ||
      prov.method === "manufacturer" ||
      prov.method === "measured") &&
    "verified" in prov &&
    prov.verified === true;

  if (isVerifiedMethod && unknownFields.length === 0) {
    return {
      label: "Datasheet Verified",
      tone: "verified",
      methodLabel: prov.method,
      sourceLabel: rawSource ?? ("source" in prov ? prov.source : NOT_SPECIFIED),
      safeUrl,
      notes: prov.notes,
    };
  }

  if (unknownFields.length > 0 && !isVerifiedMethod) {
    return {
      label: "Unknowns",
      tone: "unknown",
      methodLabel: prov.method,
      sourceLabel:
        rawSource ?? ("basis" in prov ? prov.basis : NOT_SPECIFIED),
      safeUrl,
      notes: prov.notes,
    };
  }

  return {
    label: "Estimated",
    tone: "estimated",
    methodLabel: prov.method,
    sourceLabel:
      rawSource ??
      ("source" in prov && prov.source
        ? prov.source
        : "basis" in prov
          ? prov.basis
          : NOT_SPECIFIED),
    safeUrl,
    notes: prov.notes,
  };
}

function buildMechanicalRows(
  mod: HardwareComponentModule,
  unit: DisplayLengthUnit
): SpecDetailRow[] {
  const { specs } = mod;
  const rows: SpecDetailRow[] = [];

  if (specs.geometry.shape === "cylinder") {
    rows.push({ label: "Geometry Shape", value: "Cylinder" });
    rows.push({
      label: "Symmetry Axis",
      value: specs.geometry.axis.toUpperCase(),
    });
    rows.push({
      label: "Outer Diameter",
      value: formatLengthValue(specs.geometry.diameter, unit),
    });
    rows.push({
      label: "Axial Width",
      value: formatLengthValue(specs.geometry.axialWidth, unit),
    });
  } else {
    rows.push({ label: "Geometry Shape", value: "Box" });
    rows.push({
      label: "Envelope (L × H × W)",
      value: formatDimensionsDisplay(specs.dimensions, unit).label,
    });
  }

  const eng = specs.engineeringSpec;
  const mounting = eng && "mounting" in eng ? eng.mounting : undefined;

  rows.push({
    label: "Mounting Pattern",
    value: mounting?.patternType ?? specs.workshopProfile?.mountCategory ?? NOT_SPECIFIED,
  });

  if (mounting?.footprintDimensionsM) {
    const [fl, fh, fw] = mounting.footprintDimensionsM;
    rows.push({
      label: "Mounting Footprint",
      value: `${roundLengthForDisplay(metersToLength(fl, unit), unit)} × ${roundLengthForDisplay(metersToLength(fh, unit), unit)} × ${roundLengthForDisplay(metersToLength(fw, unit), unit)} ${unit}`,
    });
  } else if (specs.motorProfile?.mountingFootprint) {
    const [a, b] = specs.motorProfile.mountingFootprint;
    rows.push({
      label: "Mounting Footprint",
      value: `${roundLengthForDisplay(metersToLength(a, unit), unit)} × ${roundLengthForDisplay(metersToLength(b, unit), unit)} ${unit}`,
    });
  }

  if (mounting?.boltPattern) {
    const bp = mounting.boltPattern;
    const spacing = bp.rectangularSpacingM
      ? ` (${roundLengthForDisplay(metersToLength(bp.rectangularSpacingM[0], unit), unit)} × ${roundLengthForDisplay(metersToLength(bp.rectangularSpacingM[1], unit), unit)} ${unit})`
      : bp.boltCircleDiameterM
        ? ` (BCD ${formatLengthValue(bp.boltCircleDiameterM, unit)})`
        : "";
    rows.push({
      label: "Bolt Pattern",
      value: `${bp.holeCount}× ${bp.boltSize}${spacing}`,
    });
  }

  if (eng?.category === "motor" || specs.motorProfile) {
    const mech = eng?.category === "motor" ? eng.mechanical : undefined;
    const prof = specs.motorProfile;
    rows.push({
      label: "Motor Role",
      value:
        (eng?.category === "motor" ? eng.isDrivetrainMotor : prof?.isDrivetrainMotor) ===
        false
          ? "Auxiliary Actuator"
          : "Drivetrain Motor",
    });
    if (eng?.category === "motor" && eng.technology) {
      rows.push({ label: "Motor Technology", value: eng.technology });
    }
    const noLoadRpm = mech?.noLoadSpeedRpm ?? prof?.mechanical.noLoadRpm ?? prof?.rpm;
    rows.push({
      label: "No-Load Speed",
      value: isFiniteNumber(noLoadRpm) ? `${formatNum(noLoadRpm, 0)} RPM` : NOT_SPECIFIED,
    });
    rows.push({
      label: "Rated Speed",
      value: isFiniteNumber(mech?.ratedSpeedRpm)
        ? `${formatNum(mech.ratedSpeedRpm, 0)} RPM`
        : NOT_SPECIFIED,
    });
    rows.push({
      label: "Rated Torque",
      value: isFiniteNumber(mech?.ratedTorqueNm)
        ? `${formatNum(mech.ratedTorqueNm, 4)} N·m`
        : NOT_SPECIFIED,
    });
    const stallTorque =
      mech?.stallTorqueNm ?? prof?.mechanical.stallTorqueNm ?? prof?.torque;
    rows.push({
      label: "Stall / Peak Torque",
      value: isFiniteNumber(stallTorque)
        ? `${formatNum(stallTorque, 4)} N·m`
        : NOT_SPECIFIED,
    });
    if (isFiniteNumber(mech?.gearRatio)) {
      rows.push({ label: "Gear Ratio", value: `${formatNum(mech.gearRatio, 2)}:1` });
    }
    if (eng?.category === "motor" && eng.shaft) {
      rows.push({
        label: "Output Shaft",
        value: `${eng.shaft.profile} · Ø${formatLengthValue(eng.shaft.diameterM, unit)} × ${formatLengthValue(eng.shaft.lengthM, unit)}`,
      });
    }
  }

  if (eng?.category === "wheel" || specs.wheelProfile) {
    const wheelEng = eng?.category === "wheel" ? eng : undefined;
    rows.push({
      label: "Wheel Category / Tread",
      value:
        wheelEng?.treadType ?? specs.wheelProfile?.wheelCategory ?? NOT_SPECIFIED,
    });
    if (wheelEng?.hub) {
      rows.push({
        label: "Hub Interface",
        value: `${wheelEng.hub.profile} · bore ${formatLengthValue(wheelEng.hub.boreDiameterM, unit)}${wheelEng.hub.retentionType ? ` (${wheelEng.hub.retentionType})` : ""}`,
      });
    }
    if (isFiniteNumber(wheelEng?.traction?.staticFrictionCoeff)) {
      rows.push({
        label: "Static Friction (μs)",
        value: formatNum(wheelEng.traction.staticFrictionCoeff, 2),
      });
    }
  }

  if (eng?.category === "structural") {
    if (eng.role) {
      rows.push({ label: "Structural Role", value: eng.role });
    }
    if (eng.material?.material) {
      rows.push({ label: "Material", value: eng.material.material });
    }
    if (isFiniteNumber(eng.plateThicknessM)) {
      rows.push({
        label: "Plate Thickness",
        value: formatLengthValue(eng.plateThicknessM, unit),
      });
    }
  }

  return rows;
}

function buildElectricalRows(mod: HardwareComponentModule): SpecDetailRow[] {
  const { specs } = mod;
  const eng = specs.engineeringSpec;
  const tpl = specs.electricalCatalogueProfile?.electricalSpecTemplate;
  const rows: SpecDetailRow[] = [];

  if (tpl?.componentType) {
    rows.push({ label: "Electrical Role", value: tpl.componentType });
  }

  if (tpl?.motorSpec || eng?.category === "motor") {
    const mSpec = tpl?.motorSpec;
    const mEng = eng?.category === "motor" ? eng.electrical : undefined;
    rows.push({
      label: "Phase Topology",
      value: mSpec?.phaseTopology ?? NOT_SPECIFIED,
    });
    rows.push({
      label: "Reversible Polarity",
      value:
        mSpec?.reversiblePolarity === true
          ? "Yes (DC polarity reversal)"
          : mSpec?.reversiblePolarity === false
            ? "No (swap 2 phase leads / ESC)"
            : NOT_SPECIFIED,
    });
    rows.push({
      label: "Nominal / Voltage Range",
      value: formatVoltageWindow({
        minV: mSpec?.minVoltageV ?? mEng?.minVoltageV,
        nominalV: mSpec?.nominalVoltageV ?? mEng?.nominalVoltageV,
        maxV: mSpec?.maxVoltageV ?? mEng?.maxVoltageV,
      }),
    });
    rows.push({
      label: "Current (No-Load / Rated / Stall)",
      value: [
        isFiniteNumber(mSpec?.noLoadCurrentA ?? mEng?.noLoadCurrentA)
          ? `${formatNum((mSpec?.noLoadCurrentA ?? mEng?.noLoadCurrentA)!, 2)} A no-load`
          : null,
        isFiniteNumber(mSpec?.ratedCurrentA ?? mEng?.ratedCurrentA)
          ? `${formatNum((mSpec?.ratedCurrentA ?? mEng?.ratedCurrentA)!, 2)} A rated`
          : null,
        isFiniteNumber(mSpec?.stallCurrentA ?? mEng?.stallCurrentA)
          ? `${formatNum((mSpec?.stallCurrentA ?? mEng?.stallCurrentA)!, 2)} A stall`
          : null,
      ]
        .filter(Boolean)
        .join(" · ") || NOT_SPECIFIED,
    });
    if (isFiniteNumber(mEng?.terminalResistanceOhm)) {
      rows.push({
        label: "Winding Resistance",
        value: `${formatNum(mEng.terminalResistanceOhm, 3)} Ω`,
      });
    }
  }

  if (
    tpl?.driverOrRegulatorSpec ||
    eng?.category === "motor-driver" ||
    eng?.category === "power-module" ||
    specs.motorDriverProfile ||
    specs.powerModuleProfile
  ) {
    const dSpec = tpl?.driverOrRegulatorSpec;
    const mdEng = eng?.category === "motor-driver" ? eng : undefined;
    const pmEng = eng?.category === "power-module" ? eng : undefined;

    rows.push({
      label: "Output Topology",
      value:
        dSpec?.outputTopology ??
        mdEng?.driverTopology ??
        specs.motorDriverProfile?.driverTopology ??
        dSpec?.powerRole ??
        pmEng?.powerRole ??
        specs.powerModuleProfile?.powerRole ??
        NOT_SPECIFIED,
    });
    const channels =
      dSpec?.channelCount ??
      mdEng?.channelCount ??
      specs.motorDriverProfile?.channelCount ??
      pmEng?.electrical?.channelCount ??
      specs.powerModuleProfile?.channelCount;
    rows.push({
      label: "Channel Count",
      value: isFiniteNumber(channels) ? String(channels) : NOT_SPECIFIED,
    });
    const inRange =
      dSpec?.inputVoltageRangeV ??
      pmEng?.electrical?.inputVoltageRangeV ??
      specs.powerModuleProfile?.inputVoltageRangeV ??
      (mdEng?.electrical?.maxSupplyVoltageV !== undefined
        ? {
            minV: mdEng.electrical.minSupplyVoltageV ?? 0,
            maxV: mdEng.electrical.maxSupplyVoltageV,
          }
        : undefined);
    rows.push({
      label: "Input Supply Range",
      value: inRange
        ? `${formatNum(inRange.minV, 2)}–${formatNum(inRange.maxV, 2)} V`
        : isFiniteNumber(specs.motorDriverProfile?.maxSupplyVoltageV)
          ? `Up to ${formatNum(specs.motorDriverProfile.maxSupplyVoltageV, 2)} V`
          : NOT_SPECIFIED,
    });
    const outRange =
      dSpec?.outputVoltageRangeV ??
      pmEng?.electrical?.outputVoltageRangeV ??
      specs.powerModuleProfile?.outputVoltageRangeV;
    if (outRange) {
      rows.push({
        label: "Output Voltage Range",
        value: `${formatNum(outRange.minV, 2)}–${formatNum(outRange.maxV, 2)} V`,
      });
    }
    const logicV =
      dSpec?.logicControlVoltageV ??
      mdEng?.electrical?.logicControlVoltageV ??
      specs.motorDriverProfile?.logicControlVoltageV;
    if (isFiniteNumber(logicV)) {
      rows.push({ label: "Logic Control Voltage", value: `${formatNum(logicV, 2)} V` });
    }
    const eff = dSpec?.efficiency ?? pmEng?.electrical?.efficiency ?? specs.powerModuleProfile?.efficiency;
    if (isFiniteNumber(eff)) {
      rows.push({
        label: "Conversion Efficiency",
        value: `${formatNum(eff <= 1 ? eff * 100 : eff, 1)}%`,
      });
    }
  }

  if (tpl?.batterySpec || eng?.category === "battery" || specs.batteryProfile) {
    const bSpec = tpl?.batterySpec;
    const bEng = eng?.category === "battery" ? eng : undefined;
    rows.push({
      label: "Chemistry / Cells",
      value: [
        bSpec?.chemistry ?? bEng?.chemistry ?? specs.batteryProfile?.chemistry,
        isFiniteNumber(bSpec?.cellCountS ?? bEng?.cellCountS)
          ? `${bSpec?.cellCountS ?? bEng?.cellCountS}S${isFiniteNumber(bSpec?.parallelCountP ?? bEng?.parallelCountP) ? `${bSpec?.parallelCountP ?? bEng?.parallelCountP}P` : ""}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ") || NOT_SPECIFIED,
    });
    const cap =
      bSpec?.capacityMah ??
      bEng?.electrical?.capacityMah ??
      specs.batteryProfile?.capacityMah;
    rows.push({
      label: "Capacity",
      value: isFiniteNumber(cap) ? `${Math.round(cap)} mAh` : NOT_SPECIFIED,
    });
    if (isFiniteNumber(bSpec?.internalResistanceOhm ?? bEng?.electrical?.internalResistanceOhm)) {
      rows.push({
        label: "Internal Resistance",
        value: `${formatNum((bSpec?.internalResistanceOhm ?? bEng?.electrical?.internalResistanceOhm)!, 3)} Ω`,
      });
    }
    if (bEng?.connector?.type) {
      rows.push({
        label: "Pack Connector",
        value: `${bEng.connector.type.toUpperCase()}${isFiniteNumber(bEng.connector.ratedCurrentA) ? ` (${bEng.connector.ratedCurrentA} A)` : ""}`,
      });
    }
  }

  if (tpl?.controllerSpec || eng?.category === "controller" || specs.controllerProfile) {
    const cSpec = tpl?.controllerSpec;
    const cEng = eng?.category === "controller" ? eng : undefined;
    rows.push({
      label: "Architecture / MCU",
      value:
        cSpec?.boardArchitecture ??
        cEng?.processorArchitecture ??
        specs.controllerProfile?.processor ??
        NOT_SPECIFIED,
    });
    const clockMhz =
      specs.controllerProfile?.clockMHz ??
      (isFiniteNumber(cEng?.clockSpeedHz) ? cEng.clockSpeedHz / 1_000_000 : undefined);
    rows.push({
      label: "Clock Speed",
      value: isFiniteNumber(clockMhz) ? `${formatNum(clockMhz, 1)} MHz` : NOT_SPECIFIED,
    });
    rows.push({
      label: "Logic Level",
      value: isFiniteNumber(cSpec?.logicLevelV ?? cEng?.electrical?.logicLevelV)
        ? `${formatNum((cSpec?.logicLevelV ?? cEng?.electrical?.logicLevelV)!, 1)} V`
        : specs.controllerProfile?.operatingVoltage ?? NOT_SPECIFIED,
    });
    const protos =
      cSpec?.communicationProtocols ?? cEng?.interfaces?.supportedProtocols ?? [];
    rows.push({
      label: "Bus & I/O Protocols",
      value: protos.length > 0 ? protos.map((p) => p.toUpperCase()).join(", ") : NOT_SPECIFIED,
    });
    rows.push({
      label: "Pin Counts (Digital / PWM / ADC)",
      value: `${cSpec?.digitalPinCount ?? cEng?.interfaces?.digitalIoPins ?? "—"} / ${cSpec?.pwmPinCount ?? cEng?.interfaces?.pwmOutputs ?? "—"} / ${cSpec?.analogPinCount ?? cEng?.interfaces?.analogInputs ?? "—"}`,
    });
  }

  if (eng?.category === "sensor" || specs.sensorProfile) {
    const sEng = eng?.category === "sensor" ? eng : undefined;
    const sProf = specs.sensorProfile;
    rows.push({
      label: "Sensor Type",
      value: sProf?.sensorType ?? sEng?.sensorType ?? NOT_SPECIFIED,
    });
    rows.push({
      label: "Interface Protocol",
      value: sProf?.interfaceProtocol ?? sEng?.interfaceProtocol ?? NOT_SPECIFIED,
    });
    rows.push({
      label: "Operating Range / Spec",
      value: sProf?.rangeOrSpec ?? sEng?.rangeOrSpec ?? NOT_SPECIFIED,
    });
  }

  if (eng?.category === "communication-module" || specs.connectivityProfile) {
    const connProf = specs.connectivityProfile;
    const connEng = eng?.category === "communication-module" ? eng : undefined;
    rows.push({
      label: "Connectivity Kind",
      value: connProf?.connectivityKind ?? connEng?.connectivityKind ?? NOT_SPECIFIED,
    });
    rows.push({
      label: "Protocol",
      value: connProf?.protocol ?? connEng?.protocol ?? NOT_SPECIFIED,
    });
    if (isFiniteNumber(connProf?.dataRateKbps ?? connEng?.dataRateKbps)) {
      rows.push({
        label: "Data Rate",
        value: `${formatNum((connProf?.dataRateKbps ?? connEng?.dataRateKbps)!, 1)} kbps`,
      });
    }
  }

  return rows;
}

export function buildHardwareDetailsViewModel(
  mod: HardwareComponentModule,
  unit: DisplayLengthUnit = "cm",
  remoteMeta?: RemoteComponentMetadata
): HardwareDetailsViewModel {
  const { specs } = mod;
  const tpl = specs.electricalCatalogueProfile?.electricalSpecTemplate;

  const interfaces: HardwareInterfaceRow[] = (tpl?.interfaces ?? []).map(
    (iface) => ({
      interfaceId: iface.interfaceId,
      name: iface.name,
      role: iface.role,
      voltageRange: formatVoltageWindow(iface.voltageSpec),
      currentRange: formatCurrentLimits(iface.currentSpec),
      supportedSignals:
        iface.supportedSignals && iface.supportedSignals.length > 0
          ? iface.supportedSignals.map((s) => s.toUpperCase()).join(", ")
          : "—",
      reversiblePolarity:
        iface.reversiblePolarity === true
          ? "Yes"
          : iface.reversiblePolarity === false
            ? "No"
            : "—",
      pinCount: iface.pinIds.length,
      constraints:
        iface.constraints && iface.constraints.length > 0
          ? iface.constraints.join(" ")
          : "—",
    })
  );

  const pins: HardwarePinRow[] = (tpl?.pins ?? []).map((pin) => {
    const protocols = new Set<string>([
      ...(pin.signalTypes ?? []),
      ...(pin.communicationCapabilities ?? []),
    ]);
    if (pin.pwmCapable) protocols.add("pwm");
    return {
      pinId: pin.pinId,
      pinNumber:
        pin.pinNumber !== undefined && pin.pinNumber !== ""
          ? String(pin.pinNumber)
          : "—",
      pinName: pin.pinName || pin.pinId,
      pinType: pin.pinType,
      role: pin.role,
      direction: pin.direction,
      voltageRange: formatVoltageWindow(pin.supportedVoltage),
      currentLimits: formatCurrentLimits(pin.currentLimits),
      signalProtocols:
        protocols.size > 0
          ? [...protocols].map((s) => s.toUpperCase()).join(", ")
          : "—",
      constraints:
        pin.constraints && pin.constraints.length > 0
          ? pin.constraints.join(" ")
          : "—",
    };
  });

  const connectors: HardwareConnectorRow[] = (tpl?.connectors ?? []).map(
    (conn) => ({
      connectorId: conn.connectorId,
      name: conn.name,
      connectorType: conn.connectorType,
      pinCount: conn.pinCount,
      ratedCurrent: isFiniteNumber(conn.ratedCurrentA)
        ? `${formatNum(conn.ratedCurrentA, 2)} A`
        : NOT_SPECIFIED,
      ratedVoltage: isFiniteNumber(conn.ratedVoltageV)
        ? `${formatNum(conn.ratedVoltageV, 2)} V`
        : NOT_SPECIFIED,
    })
  );

  const assumptionsSet = new Set<string>([
    ...(specs.assumptions ?? []),
    ...(specs.electricalCatalogueProfile?.assumptions ?? []),
    ...(tpl?.assumptions ?? []),
  ]);

  const compatibilitySet = new Set<string>([
    ...(tpl?.operatingConstraints ?? []),
    ...(tpl?.compatibilityConstraints ?? []),
  ]);
  if (specs.wheelProfile?.compatibleMotorIds.length) {
    compatibilitySet.add(
      `Compatible drivetrain motors: ${specs.wheelProfile.compatibleMotorIds.join(", ")}`
    );
  }
  if (remoteMeta?.unsupportedCapabilities.length) {
    for (const cap of remoteMeta.unsupportedCapabilities) {
      compatibilitySet.add(cap);
    }
  }

  const unknownFields = [...(tpl?.unknownFields ?? [])];

  return {
    id: mod.id,
    name: mod.name,
    description: mod.description,
    category: mod.category,
    categoryLabel: HARDWARE_CATEGORY_LABELS[mod.category],
    subcategory: mod.subcategory,
    color: specs.color,
    dimensions: formatDimensionsDisplay(specs.dimensions, unit),
    massLabel: formatMassDisplay(specs.massKg),
    voltageEnvelopeLabel: formatVoltageEnvelope(mod),
    currentEnvelopeLabel: formatCurrentEnvelope(mod),
    provenanceBadge: buildProvenanceSummary(mod, unknownFields),
    remoteMeta,
    mechanicalRows: buildMechanicalRows(mod, unit),
    electricalRows: buildElectricalRows(mod),
    interfaces,
    pins,
    connectors,
    assumptions: [...assumptionsSet],
    compatibilityNotes: [...compatibilitySet],
    unknownFields,
    supportsAddToRobot: true,
    supportsAddToSchematic: Boolean(specs.electricalCatalogueProfile),
  };
}
