import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeGroundPair } from "../../../../shared/electricalBuilders";

const CAP_PROV = estimatedProv("35 V 1000 uF low-ESR electrolytic capacitor reference spec");

export const capLowEsr1000ufSpecs: HardwareComponentSpecs = {
  id: "cap-low-esr-1000uf",
  legacyIds: ["elec-cap-1000uf"],
  name: "35V 1000 µF Low-ESR Capacitor",
  description:
    "35 V 1000 µF radial low-ESR electrolytic filter capacitor soldered across battery XT60/ESC pads to absorb voltage spikes on 4S–6S builds.",
  category: "batteries",
  subcategory: "power-distribution",
  dimensions: { length: 0.02, height: 0.012, width: 0.012 },
  massKg: 0.004,
  color: "#1e3a8a",
  geometry: { shape: "cylinder", diameter: 0.012, axialWidth: 0.02, axis: "x" },
  powerModuleProfile: {
    powerRole: "capacitor",
    inputVoltageRangeV: { minV: 0, maxV: 35.0 },
    workshopElectrical: {
      nominalVoltageV: 16.8,
      minVoltageV: 0,
      maxVoltageV: 35.0,
    },
  },
  workshopProfile: {
    mountCategory: "plate-mount",
    selectable: true,
  },
  electricalCatalogueProfile: {
    id: "cap-low-esr-1000uf",
    name: "35V 1000 µF Low-ESR Capacitor",
    category: "power",
    description:
      "35 V 1000 µF low-ESR smoothing capacitor mounted across main XT60/ESC battery pads.",
    partType: "Power Module",
    dimensions: { length: 0.02, height: 0.012, width: 0.012 },
    massKg: 0.004,
    color: "#1e3a8a",
    mechanicalMountCategory: "plate-mount",
    provenance: CAP_PROV,
    assumptions: ["Keep capacitor leads as short as possible across main battery pads."],
    electricalSpecTemplate: {
      componentType: "other",
      model: "35V 1000uF Low-ESR",
      interfaces: [
        {
          interfaceId: "cap-pos",
          name: "Positive Lead (+)",
          role: "power-input",
          voltageSpec: { minV: 0, nominalV: 16.8, maxV: 35.0 },
          pinIds: ["cap-plus"],
          groundReferenceInterfaceId: "cap-gnd",
          provenance: CAP_PROV,
        },
        makeGroundPair("cap", CAP_PROV).iface,
      ],
      pins: [
        { pinId: "cap-plus", pinName: "+", pinType: "power", role: "power-input", direction: "input", supportedVoltage: { minV: 0, maxV: 35.0 }, signalTypes: [], isPower: true, provenance: CAP_PROV },
        makeGroundPair("cap", CAP_PROV).pin,
      ],
      connectors: [],
      assumptions: ["Observe polarity stripe (negative band connects to GND)."],
      unknownFields: [],
      provenance: CAP_PROV,
    },
  },
};
