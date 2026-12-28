import type {
  HardwareCategory,
  HardwareComponentModule,
} from "../../hardware";

export function handleCatalogueCardDetailsClick(
  event: { readonly stopPropagation: () => void },
  onViewDetails: (() => void) | undefined,
  toggleInlineDetails: () => void
): void {
  event.stopPropagation();
  if (onViewDetails) {
    onViewDetails();
  } else {
    toggleInlineDetails();
  }
}

export type QuickSpecFilterId =
  | "3.3v"
  | "5v"
  | "12v"
  | "i2c"
  | "pwm"
  | "library";

export interface FilterChipOption<T extends string = string> {
  readonly id: T;
  readonly label: string;
}

export const QUICK_SPEC_FILTER_CHIPS: readonly FilterChipOption<QuickSpecFilterId>[] = [
  { id: "3.3v", label: "3.3V" },
  { id: "5v", label: "5V" },
  { id: "12v", label: "12V" },
  { id: "i2c", label: "I2C" },
  { id: "pwm", label: "PWM" },
  { id: "library", label: "Library Only" },
];

const CATEGORY_SUBCATEGORY_CHIPS: Readonly<
  Record<HardwareCategory, readonly FilterChipOption[]>
> = {
  batteries: [
    { id: "all", label: "All" },
    { id: "packs", label: "Packs" },
    { id: "regulators", label: "Regulators" },
    { id: "power-distribution", label: "PDB & Protection" },
  ],
  "motor-drivers": [
    { id: "all", label: "All" },
    { id: "h-bridge", label: "H-Bridge" },
    { id: "esc", label: "ESC" },
    { id: "servo-controllers", label: "Servo Ctrl" },
  ],
  controllers: [
    { id: "all", label: "All" },
    { id: "flight-controllers", label: "Flight Controllers" },
  ],
  motors: [
    { id: "all", label: "All" },
    { id: "drivetrain", label: "Drivetrain" },
    { id: "auxiliary", label: "Servos & Linear" },
  ],
  wheels: [
    { id: "all", label: "All" },
    { id: "traction", label: "Traction" },
    { id: "omni", label: "Omni" },
    { id: "propellers", label: "Propellers" },
  ],
  sensors: [
    { id: "all", label: "All" },
    { id: "distance", label: "Distance" },
    { id: "inertial", label: "Inertial" },
    { id: "optical", label: "Optical" },
    { id: "encoders", label: "Encoders" },
    { id: "environmental", label: "Environmental" },
    { id: "navigation", label: "Navigation / GPS" },
  ],
  "communication-modules": [
    { id: "all", label: "All" },
    { id: "adapters", label: "Adapters" },
    { id: "bus", label: "Bus" },
    { id: "harnesses", label: "Harnesses" },
    { id: "prototyping", label: "Prototyping" },
    { id: "radio", label: "Radio / RX" },
  ],
  "structural-components": [
    { id: "all", label: "All" },
    { id: "brackets", label: "Brackets" },
    { id: "rails", label: "Rails & Bars" },
    { id: "plates", label: "Plates" },
    { id: "crossbars", label: "Crossbars" },
    { id: "spacers", label: "Spacers" },
    { id: "beams", label: "Beams" },
    { id: "bumpers", label: "Bumpers" },
    { id: "chassis", label: "Chassis" },
  ],
};

export function getSubcategoryChipsForCategory(
  category: HardwareCategory | "all"
): readonly FilterChipOption[] {
  if (category === "all") return [{ id: "all", label: "All" }];
  return CATEGORY_SUBCATEGORY_CHIPS[category] ?? [{ id: "all", label: "All" }];
}

export function getModuleSubcategoryBucket(mod: HardwareComponentModule): string {
  if (mod.category === "batteries") {
    if (mod.specs.batteryProfile) return "packs";
    if (mod.subcategory === "regulators") return "regulators";
    return "power-distribution";
  }
  if (mod.category === "motors") {
    return mod.specs.motorProfile?.isDrivetrainMotor === false
      ? "auxiliary"
      : "drivetrain";
  }
  return mod.subcategory;
}

export function getModuleProtocols(mod: HardwareComponentModule): string[] {
  const protocols = new Set<string>();
  const { specs } = mod;
  if (specs.sensorProfile?.interfaceProtocol) {
    protocols.add(specs.sensorProfile.interfaceProtocol.toLowerCase());
  }
  if (specs.connectivityProfile?.protocol) {
    protocols.add(specs.connectivityProfile.protocol.toLowerCase());
  }
  if (specs.engineeringSpec?.category === "controller") {
    for (const p of specs.engineeringSpec.interfaces?.supportedProtocols ?? []) {
      protocols.add(p.toLowerCase());
    }
  }
  const elecTemplate = specs.electricalCatalogueProfile?.electricalSpecTemplate;
  if (elecTemplate) {
    for (const iface of elecTemplate.interfaces) {
      for (const sig of iface.supportedSignals ?? []) {
        protocols.add(sig.toLowerCase());
      }
    }
    for (const pin of elecTemplate.pins) {
      for (const sig of pin.signalTypes ?? []) {
        protocols.add(sig.toLowerCase());
      }
      if (pin.pwmCapable) protocols.add("pwm");
    }
  }
  if (specs.motorDriverProfile?.driverTopology.includes("pwm")) {
    protocols.add("pwm");
  }
  if (specs.motorDriverProfile?.driverTopology.includes("i2c")) {
    protocols.add("i2c");
  }
  return [...protocols];
}

export function getModuleNominalVoltages(mod: HardwareComponentModule): number[] {
  const voltages: number[] = [];
  const pushVoltage = (v: number | undefined) => {
    if (v !== undefined && Number.isFinite(v)) {
      voltages.push(v);
    }
  };
  const { specs } = mod;
  if (specs.batteryProfile) pushVoltage(specs.batteryProfile.voltage);
  if (specs.controllerProfile) {
    pushVoltage(specs.controllerProfile.workshopElectrical.nominalVoltageV);
  }
  if (specs.sensorProfile) {
    pushVoltage(specs.sensorProfile.workshopElectrical.nominalVoltageV);
  }
  if (specs.motorDriverProfile) {
    pushVoltage(specs.motorDriverProfile.workshopElectrical.nominalVoltageV);
    pushVoltage(specs.motorDriverProfile.logicControlVoltageV);
  }
  if (specs.powerModuleProfile) {
    pushVoltage(specs.powerModuleProfile.workshopElectrical.nominalVoltageV);
    if (specs.powerModuleProfile.outputVoltageRangeV) {
      pushVoltage(
        (specs.powerModuleProfile.outputVoltageRangeV.minV +
          specs.powerModuleProfile.outputVoltageRangeV.maxV) /
          2
      );
    }
  }
  pushVoltage(specs.connectivityProfile?.logicVoltageV);
  const elecTemplate = specs.electricalCatalogueProfile?.electricalSpecTemplate;
  if (elecTemplate) {
    for (const iface of elecTemplate.interfaces) {
      if (iface.voltageSpec?.nominalV !== undefined) {
        voltages.push(iface.voltageSpec.nominalV);
      }
      if (iface.voltageSpec?.logicLevelV !== undefined) {
        voltages.push(iface.voltageSpec.logicLevelV);
      }
    }
  }
  return voltages;
}

function matchesVoltageWindow(mod: HardwareComponentModule, targetV: number): boolean {
  const { specs } = mod;
  const nominals = getModuleNominalVoltages(mod);
  if (nominals.some((v) => Math.abs(v - targetV) <= 0.6)) return true;

  const text = `${specs.name} ${specs.description} ${
    specs.controllerProfile?.operatingVoltage ?? ""
  } ${specs.sensorProfile?.operatingVoltage ?? ""}`.toLowerCase();
  if (targetV === 3.3 && text.includes("3.3v")) return true;
  if (targetV === 5 && text.includes("5v")) return true;
  if (targetV === 12 && (text.includes("12v") || text.includes("11.1v"))) return true;

  const ranges = [
    specs.powerModuleProfile?.inputVoltageRangeV,
    specs.powerModuleProfile?.outputVoltageRangeV,
    specs.electricalCatalogueProfile?.electricalSpecTemplate.motorSpec
      ?.minVoltageV !== undefined &&
    specs.electricalCatalogueProfile?.electricalSpecTemplate.motorSpec
      ?.maxVoltageV !== undefined
      ? {
          minV: specs.electricalCatalogueProfile.electricalSpecTemplate.motorSpec
            .minVoltageV,
          maxV: specs.electricalCatalogueProfile.electricalSpecTemplate.motorSpec
            .maxVoltageV,
        }
      : undefined,
  ];
  return ranges.some(
    (r) => r !== undefined && targetV >= r.minV - 0.1 && targetV <= r.maxV + 0.1
  );
}

export function matchesHardwareModuleFilters(params: {
  readonly module: HardwareComponentModule;
  readonly searchQuery: string;
  readonly subcategoryFilter: string;
  readonly activeSpecFilters: ReadonlySet<QuickSpecFilterId>;
  readonly remoteComponentIds: ReadonlySet<string>;
}): boolean {
  const {
    module: mod,
    searchQuery,
    subcategoryFilter,
    activeSpecFilters,
    remoteComponentIds,
  } = params;

  if (
    subcategoryFilter !== "all" &&
    getModuleSubcategoryBucket(mod) !== subcategoryFilter
  ) {
    return false;
  }

  if (activeSpecFilters.size > 0) {
    const protocols = getModuleProtocols(mod);
    if (activeSpecFilters.has("library") && !remoteComponentIds.has(mod.id)) {
      return false;
    }
    if (activeSpecFilters.has("3.3v") && !matchesVoltageWindow(mod, 3.3)) {
      return false;
    }
    if (activeSpecFilters.has("5v") && !matchesVoltageWindow(mod, 5)) {
      return false;
    }
    if (activeSpecFilters.has("12v") && !matchesVoltageWindow(mod, 12)) {
      return false;
    }
    if (
      activeSpecFilters.has("i2c") &&
      !protocols.some((p) => p.includes("i2c"))
    ) {
      return false;
    }
    if (
      activeSpecFilters.has("pwm") &&
      !protocols.some((p) => p.includes("pwm"))
    ) {
      return false;
    }
  }

  const q = searchQuery.trim().toLowerCase();
  if (!q) return true;

  const protocols = getModuleProtocols(mod).join(" ");
  const legacy = (mod.legacyIds ?? []).join(" ");
  const haystack = [
    mod.name,
    mod.id,
    legacy,
    mod.category,
    mod.subcategory,
    mod.description,
    protocols,
    mod.specs.controllerProfile?.processor ?? "",
    mod.specs.sensorProfile?.sensorType ?? "",
    mod.specs.motorDriverProfile?.driverTopology ?? "",
    mod.specs.powerModuleProfile?.powerRole ?? "",
    mod.specs.connectivityProfile?.connectivityKind ?? "",
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(q);
}

export interface SpecMetricCell {
  readonly label: string;
  readonly value: string;
}

function formatMassCompact(massKg: number): string {
  return massKg >= 1 ? `${massKg.toFixed(2)}kg` : `${Math.round(massKg * 1000)}g`;
}

export function getModuleSpecStrip(mod: HardwareComponentModule): SpecMetricCell[] {
  const { specs } = mod;
  const massCell: SpecMetricCell = {
    label: "Mass",
    value: formatMassCompact(specs.massKg),
  };

  if (specs.batteryProfile) {
    return [
      { label: "Voltage", value: `${specs.batteryProfile.voltage}V` },
      {
        label: "Capacity",
        value: specs.batteryProfile.workshopElectrical.capacityMah
          ? `${specs.batteryProfile.capacityMah}mAh`
          : specs.batteryProfile.chemistry,
      },
      massCell,
    ];
  }

  if (specs.powerModuleProfile) {
    const p = specs.powerModuleProfile;
    const vText = p.outputVoltageRangeV
      ? p.powerRole === "pdb" || p.powerRole === "switch" || p.powerRole === "fuse"
        ? `${p.outputVoltageRangeV.minV}–${p.outputVoltageRangeV.maxV}V`
        : `${Number(((p.outputVoltageRangeV.minV + p.outputVoltageRangeV.maxV) / 2).toFixed(1))}V out`
      : `${p.workshopElectrical.nominalVoltageV}V`;
    return [
      { label: "Rail", value: vText },
      {
        label: "Rating",
        value: p.continuousCurrentA ? `${p.continuousCurrentA}A` : p.powerRole.toUpperCase(),
      },
      massCell,
    ];
  }

  if (specs.motorDriverProfile) {
    const d = specs.motorDriverProfile;
    return [
      { label: "Supply", value: `≤${d.maxSupplyVoltageV}V` },
      { label: "Drive", value: `${d.channelCount}ch · ${d.continuousCurrentPerChannelA}A` },
      massCell,
    ];
  }

  if (specs.controllerProfile) {
    const c = specs.controllerProfile;
    return [
      { label: "Logic", value: c.operatingVoltage },
      { label: "Clock", value: `${c.clockMHz}MHz` },
      massCell,
    ];
  }

  if (specs.motorProfile) {
    const m = specs.motorProfile;
    if (m.isDrivetrainMotor === false) {
      const vNominal =
        specs.electricalCatalogueProfile?.electricalSpecTemplate.interfaces[0]
          ?.voltageSpec?.nominalV;
      return [
        { label: "Supply", value: vNominal ? `${vNominal}V` : "Actuator" },
        {
          label: m.rpm > 0 ? "Speed" : "Force",
          value: m.rpm > 0 ? `${m.rpm} RPM` : `${m.torque.toFixed(2)} N·m`,
        },
        massCell,
      ];
    }
    return [
      { label: "Speed", value: `${m.rpm} RPM` },
      { label: "Torque", value: `${m.torque.toFixed(2)} N·m` },
      massCell,
    ];
  }

  if (specs.wheelProfile) {
    const w = specs.wheelProfile;
    return [
      { label: "Dia × W", value: `${Math.round(w.diameter * 100)}×${(w.width * 100).toFixed(1)}cm` },
      { label: "Type", value: w.wheelCategory },
      massCell,
    ];
  }

  if (specs.sensorProfile) {
    const s = specs.sensorProfile;
    return [
      { label: "Bus", value: s.interfaceProtocol },
      { label: "Supply", value: s.operatingVoltage },
      massCell,
    ];
  }

  if (specs.connectivityProfile) {
    const c = specs.connectivityProfile;
    return [
      { label: "Kind", value: c.protocol ?? c.connectivityKind },
      {
        label: "Limit",
        value: c.maxCurrentA
          ? `${c.maxCurrentA}A`
          : c.maxVoltageV
            ? `≤${c.maxVoltageV}V`
            : "Passive",
      },
      massCell,
    ];
  }

  if (specs.foundationProfile) {
    return [
      {
        label: "Footprint",
        value: `${specs.dimensions.length.toFixed(2)}×${specs.dimensions.width.toFixed(2)}m`,
      },
      { label: "Height", value: `${specs.dimensions.height.toFixed(2)}m` },
      { label: "Kind", value: "Chassis" },
    ];
  }

  return [
    {
      label: "Size",
      value: `${specs.dimensions.length.toFixed(2)}×${specs.dimensions.width.toFixed(2)}m`,
    },
    { label: "Subcat", value: mod.subcategory },
    massCell,
  ];
}

export function getCategoryIcon(category: HardwareCategory): string {
  switch (category) {
    case "batteries":
      return "▰";
    case "motor-drivers":
      return "⚡";
    case "controllers":
      return "▤";
    case "motors":
      return "⚙";
    case "wheels":
      return "◉";
    case "sensors":
      return "◎";
    case "communication-modules":
      return "⇄";
    case "structural-components":
      return "⊞";
  }
}
