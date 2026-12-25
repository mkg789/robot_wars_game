import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv } from "../../../../shared/electricalBuilders";

export const terminalBlockSpecs: HardwareComponentSpecs = {
  id: "elec-terminal-block",
  legacyIds: ["terminal-block"],
  name: "4-Way Bus Terminal Block",
  description:
    "4-position common ground or power bus distribution block (up to 48V / 20A).",
  category: "communication-modules",
  subcategory: "bus",
  dimensions: { length: 0.048, height: 0.016, width: 0.022 },
  massKg: 0.024,
  color: "#475569",
  geometry: {
    shape: "box",
    length: 0.048,
    height: 0.016,
    width: 0.022,
  },
  connectivityProfile: {
    connectivityKind: "bus",
    maxVoltageV: 48,
    maxCurrentA: 20,
    workshopElectrical: {
      nominalVoltageV: 12,
      minVoltageV: 0,
      maxVoltageV: 48,
      continuousCurrentA: 20,
    },
  },
  workshopProfile: {
    mountCategory: "plate-mount",
    selectable: true,
  },
  electricalCatalogueProfile: {
    id: "elec-terminal-block",
    name: "4-Way Bus Terminal Block",
    category: "connectivity",
    description:
      "4-position common ground or power bus distribution block (up to 48V / 20A).",
    partType: "Communication Module",
    dimensions: { length: 0.048, height: 0.016, width: 0.022 },
    massKg: 0.024,
    color: "#475569",
    mechanicalMountCategory: "plate-mount",
    provenance: estimatedProv("Standard barrier strip 20A bus bar"),
    assumptions: [],
    electricalSpecTemplate: {
      componentType: "pdb",
      model: "4-Way Terminal Block",
      interfaces: [
        {
          interfaceId: "tb-gnd-bus",
          name: "Common Ground Bus",
          role: "ground",
          pinIds: ["tb-g1", "tb-g2", "tb-g3", "tb-g4"],
          connectorId: "tb-screw",
          provenance: estimatedProv("Barrier strip"),
        },
      ],
      pins: [1, 2, 3, 4].map((n) => ({
        pinId: `tb-g${n}`,
        pinName: `GND BUS ${n}`,
        pinNumber: n,
        pinType: "ground",
        role: "ground",
        direction: "reference",
        signalTypes: [],
        isGround: true,
        connectorId: "tb-screw",
        provenance: estimatedProv("Barrier strip"),
      })),
      connectors: [
        {
          connectorId: "tb-screw",
          connectorType: "screw-terminal",
          name: "4-Pos Barrier Strip",
          pinCount: 4,
          pinDefinitions: [1, 2, 3, 4].map((n) => ({
            pinNumber: n,
            pinId: `tb-g${n}`,
            label: `T${n}`,
          })),
          ratedCurrentA: 20,
          provenance: estimatedProv("Barrier strip"),
        },
      ],
      assumptions: [],
      unknownFields: [],
      provenance: estimatedProv("4-Way Terminal Block"),
    },
  },
};
