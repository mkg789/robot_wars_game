import type { HardwareComponentSpecs } from "../../../../contracts";

export const gripSpecs: HardwareComponentSpecs = {
  id: "grip",
  name: "Grip Wheel (65mm Wide)",
  description: "65mm wide high-grip rubber wheel (30mm tire width) for high-traction sumobot/combat drivetrains.",
  category: "wheels",
  subcategory: "traction",
  dimensions: { length: 0.03, height: 0.065, width: 0.065 },
  massKg: 0.055,
  color: "#30343b",
  geometry: {
    shape: "cylinder",
    diameter: 0.065,
    axialWidth: 0.03,
    axis: "x",
  },
  wheelProfile: {
    diameter: 0.065,
    width: 0.03,
    wheelCategory: "Grip",
    compatibleMotorIds: ["small-dc", "standard-dc", "high-torque-dc", "rs-550-gearmotor"],
  },
  engineeringSpec: {
    category: "wheel",
    treadType: "rubber",
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: "65mm x 30mm High-Grip Silicone/Rubber Drive Wheel Specification",
    },
  },
};
