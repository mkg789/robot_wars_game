import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeGroundPair } from "../../../../shared/electricalBuilders";

const RX_PROV = estimatedProv("ExpressLRS 2.4 GHz nano receiver reference spec");

export const rcRxElrs24gSpecs: HardwareComponentSpecs = {
  id: "rc-rx-elrs-24g",
  legacyIds: ["elec-rc-rx-elrs"],
  name: "2.4 GHz ELRS / SBUS Receiver",
  description:
    "Compact 2.4 GHz ExpressLRS/CRSF/SBUS nano radio receiver with T-dipole antenna and 4-pin 5V/GND/TX/RX header.",
  category: "communication-modules",
  subcategory: "radio",
  dimensions: { length: 0.022, height: 0.006, width: 0.015 },
  massKg: 0.002,
  color: "#111827",
  geometry: {
    shape: "box",
    length: 0.022,
    height: 0.006,
    width: 0.015,
  },
  connectivityProfile: {
    connectivityKind: "transceiver",
    protocol: "ELRS / CRSF / SBUS",
    logicVoltageV: 3.3,
    maxVoltageV: 5.5,
    maxCurrentA: 0.1,
    frequencyBand: "2.4 GHz",
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 4.5,
      maxVoltageV: 5.5,
      continuousCurrentA: 0.08,
    },
  },
  workshopProfile: {
    mountCategory: "plate-mount",
    selectable: true,
  },
  electricalCatalogueProfile: {
    id: "rc-rx-elrs-24g",
    name: "2.4 GHz ELRS / SBUS Receiver",
    category: "connectivity",
    description: "2.4 GHz ELRS/SBUS radio receiver with T-antenna dipole and U.FL RF connector.",
    partType: "Communication Module",
    dimensions: { length: 0.022, height: 0.006, width: 0.015 },
    massKg: 0.002,
    color: "#111827",
    mechanicalMountCategory: "plate-mount",
    provenance: RX_PROV,
    assumptions: ["Keep T-antenna away from carbon-fiber plates and battery leads."],
    electricalSpecTemplate: {
      componentType: "other",
      model: "ELRS 2.4GHz Nano RX",
      interfaces: [
        {
          interfaceId: "rx-pwr-in",
          name: "5V Power Input",
          role: "power-input",
          voltageSpec: { minV: 4.5, nominalV: 5.0, maxV: 5.5 },
          currentSpec: { nominalA: 0.08, maxContinuousA: 0.12 },
          pinIds: ["rx-5v"],
          connectorId: "rx-hdr",
          groundReferenceInterfaceId: "rx-gnd",
          provenance: RX_PROV,
        },
        {
          interfaceId: "rx-uart-out",
          name: "CRSF/SBUS UART",
          role: "signal-bidirectional",
          voltageSpec: { minV: 0, nominalV: 3.3, maxV: 3.6, logicLevelV: 3.3 },
          supportedSignals: ["uart", "sbus"],
          pinIds: ["rx-tx", "rx-rx"],
          connectorId: "rx-hdr",
          groundReferenceInterfaceId: "rx-gnd",
          provenance: RX_PROV,
        },
        makeGroundPair("rx", RX_PROV, "rx-hdr").iface,
      ],
      pins: [
        { pinId: "rx-5v", pinName: "5V", pinType: "power", role: "power-input", direction: "input", supportedVoltage: { minV: 4.5, maxV: 5.5 }, signalTypes: [], isPower: true, connectorId: "rx-hdr", provenance: RX_PROV },
        { pinId: "rx-tx", pinName: "TX", pinType: "signal", role: "signal-bidirectional", direction: "bidirectional", supportedVoltage: { minV: 0, maxV: 3.6, logicLevelV: 3.3 }, signalTypes: ["uart", "sbus"], connectorId: "rx-hdr", provenance: RX_PROV },
        { pinId: "rx-rx", pinName: "RX", pinType: "signal", role: "signal-bidirectional", direction: "bidirectional", supportedVoltage: { minV: 0, maxV: 3.6, logicLevelV: 3.3 }, signalTypes: ["uart", "sbus"], connectorId: "rx-hdr", provenance: RX_PROV },
        makeGroundPair("rx", RX_PROV, "rx-hdr").pin,
      ],
      connectors: [
        {
          connectorId: "rx-hdr",
          connectorType: "dupont-header",
          name: "4-Pin RX Header",
          pinCount: 4,
          pinDefinitions: [
            { pinNumber: 1, pinId: "rx-5v", label: "5V" },
            { pinNumber: 2, pinId: "rx-gnd-pin", label: "GND" },
            { pinNumber: 3, pinId: "rx-tx", label: "TX" },
            { pinNumber: 4, pinId: "rx-rx", label: "RX" },
          ],
          provenance: RX_PROV,
        },
      ],
      assumptions: ["T-antenna dipole orientation improves link margin."],
      unknownFields: [],
      provenance: RX_PROV,
    },
  },
};
