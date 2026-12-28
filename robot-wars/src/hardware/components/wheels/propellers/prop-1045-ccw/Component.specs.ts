import type { HardwareComponentSpecs } from "../../../../contracts";

export const prop1045CcwSpecs: HardwareComponentSpecs = {
  id: "prop-1045-ccw",
  name: "10×4.5\" Propeller (CCW)",
  description:
    "1045 2-blade counter-clockwise nylon/carbon-reinforced propeller for 2212 1000KV 3S F450-class multirotors (~11.5 g).",
  category: "wheels",
  subcategory: "propellers",
  dimensions: { length: 0.254, height: 0.012, width: 0.254 },
  massKg: 0.0115,
  color: "#1e293b",
  geometry: {
    shape: "cylinder",
    diameter: 0.254,
    axialWidth: 0.012,
    axis: "y",
  },
  propellerProfile: {
    spinDirection: "ccw",
    propSpec: {
      diameterIn: 10,
      pitchIn: 4.5,
      bladeCount: 2,
      maxRpm: 10500,
      // Approximate reference static thrust curve for 1045 2-blade on 2212 1000KV (sea level).
      thrustCurve: [
        { rpm: 3000, thrustN: 0.95, currentA: 1.4, torqueNm: 0.012 },
        { rpm: 5000, thrustN: 2.65, currentA: 4.1, torqueNm: 0.033 },
        { rpm: 7000, thrustN: 5.2, currentA: 8.6, torqueNm: 0.065 },
        { rpm: 8800, thrustN: 8.2, currentA: 13.8, torqueNm: 0.102 },
      ],
    },
  },
  workshopProfile: {
    mountCategory: "prop-shaft",
    selectable: true,
  },
  assumptions: [
    "Reference sea-level static thrust curve for typical 10x4.5 2-blade nylon/CF props on 2212 1000KV.",
    "Pair CCW props diagonally with CW props per Betaflight Quad-X layout.",
  ],
};
