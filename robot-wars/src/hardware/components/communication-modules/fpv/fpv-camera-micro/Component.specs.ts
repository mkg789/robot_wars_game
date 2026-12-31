import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeGroundPair } from "../../../../shared/electricalBuilders";

const CAM_PROV = estimatedProv("19 mm micro CMOS FPV camera reference spec");

export const fpvCameraMicroSpecs: HardwareComponentSpecs = {
  id: "fpv-camera-micro",
  legacyIds: ["elec-fpv-cam-micro"],
  name: "19 mm Micro FPV Camera",
  description:
    "19×19 mm micro CMOS analog FPV camera with front +X lens barrel and 5–26 V / GND / Video pads.",
  category: "communication-modules",
  subcategory: "fpv",
  dimensions: { length: 0.022, height: 0.019, width: 0.019 },
  massKg: 0.006,
  color: "#1f2937",
  geometry: { shape: "box", length: 0.022, height: 0.019, width: 0.019 },
  connectivityProfile: {
    connectivityKind: "video",
    protocol: "Analog CVBS",
    logicVoltageV: 5.0,
    maxVoltageV: 26.0,
    maxCurrentA: 0.15,
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 4.5,
      maxVoltageV: 26.0,
      continuousCurrentA: 0.15,
    },
  },
  workshopProfile: {
    mountCategory: "plate-mount",
    selectable: true,
  },
  electricalCatalogueProfile: {
    id: "fpv-camera-micro",
    name: "19 mm Micro FPV Camera",
    category: "connectivity",
    description: "19 mm micro CMOS FPV camera (5–26 V / GND / Video pads, +X forward lens).",
    partType: "Communication Module",
    dimensions: { length: 0.022, height: 0.019, width: 0.019 },
    massKg: 0.006,
    color: "#1f2937",
    mechanicalMountCategory: "plate-mount",
    provenance: CAM_PROV,
    assumptions: ["Mount at the nose facing +X forward with clear FOV between front arms."],
    electricalSpecTemplate: {
      componentType: "other",
      model: "19mm Micro FPV Cam",
      interfaces: [
        {
          interfaceId: "fpv-cam-pwr-in",
          name: "5–26V Power Input",
          role: "power-input",
          voltageSpec: { minV: 4.5, nominalV: 5.0, maxV: 26.0 },
          currentSpec: { nominalA: 0.12, maxContinuousA: 0.18 },
          pinIds: ["fpv-cam-vin"],
          groundReferenceInterfaceId: "fpv-cam-gnd",
          provenance: CAM_PROV,
        },
        {
          interfaceId: "fpv-cam-vid-out",
          name: "Video Out (CVBS)",
          role: "signal-output",
          voltageSpec: { minV: 0, nominalV: 1.0, maxV: 2.0 },
          supportedSignals: ["analog"],
          pinIds: ["fpv-cam-vid"],
          groundReferenceInterfaceId: "fpv-cam-gnd",
          provenance: CAM_PROV,
        },
        makeGroundPair("fpv-cam", CAM_PROV).iface,
      ],
      pins: [
        { pinId: "fpv-cam-vin", pinName: "5V-26V", pinType: "power", role: "power-input", direction: "input", supportedVoltage: { minV: 4.5, maxV: 26.0 }, signalTypes: [], isPower: true, provenance: CAM_PROV },
        { pinId: "fpv-cam-vid", pinName: "VID", pinType: "signal", role: "signal-output", direction: "output", supportedVoltage: { minV: 0, maxV: 2.0 }, signalTypes: ["analog"], provenance: CAM_PROV },
        makeGroundPair("fpv-cam", CAM_PROV).pin,
      ],
      connectors: [],
      assumptions: ["Analog CVBS feed connects to FC OSD or VTX Video In."],
      unknownFields: [],
      provenance: CAM_PROV,
    },
  },
};
