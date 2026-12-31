import type { HardwareComponentSpecs } from "../../../../contracts";

export const prop5045CcwSpecs: HardwareComponentSpecs = {
  id: "prop-5045-ccw",
  name: "5×4.5\" Tri-Blade Propeller (CCW)",
  description:
    "5045 3-blade counter-clockwise polycarbonate FPV propeller for 250 mm-class multirotors (~4.5 g).",
  category: "wheels",
  subcategory: "propellers",
  dimensions: { length: 0.127, height: 0.012, width: 0.127 },
  massKg: 0.0045,
  color: "#1e293b",
  geometry: {
    shape: "cylinder",
    diameter: 0.127,
    axialWidth: 0.012,
    axis: "y",
  },
  propellerProfile: {
    spinDirection: "ccw",
    propSpec: {
      diameterIn: 5,
      pitchIn: 4.5,
      bladeCount: 3,
      maxRpm: 32000,
      thrustCurve: [
        { rpm: 10000, thrustN: 1.05, currentA: 2.2, torqueNm: 0.008 },
        { rpm: 16000, thrustN: 2.7, currentA: 6.4, torqueNm: 0.021 },
        { rpm: 22000, thrustN: 5.1, currentA: 13.5, torqueNm: 0.04 },
        { rpm: 27000, thrustN: 7.7, currentA: 22.8, torqueNm: 0.061 },
      ],
    },
  },
  workshopProfile: {
    mountCategory: "prop-shaft",
    selectable: true,
  },
  assumptions: [
    "Reference sea-level static thrust curve for typical 5045 3-blade FPV polycarbonate props.",
  ],
};
