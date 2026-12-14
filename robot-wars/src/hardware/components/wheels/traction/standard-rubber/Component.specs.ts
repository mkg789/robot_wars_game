import type { HardwareComponentSpecs } from "../../../../contracts";

export const standardRubberSpecs: HardwareComponentSpecs = {
  id: "standard-rubber",
  name: "Standard Rubber Wheel (65mm)",
  description: "65mm ribbed rubber wheel with 25mm tire width for 25mm–37mm gearmotors.",
  category: "wheels",
  subcategory: "traction",
  dimensions: { length: 0.025, height: 0.065, width: 0.065 },
  massKg: 0.04,
  color: "#20242b",
  geometry: {
    shape: "cylinder",
    diameter: 0.065,
    axialWidth: 0.025,
    axis: "x",
  },
  wheelProfile: {
    diameter: 0.065,
    width: 0.025,
    wheelCategory: "Rubber",
    compatibleMotorIds: ["small-dc", "standard-dc", "high-torque-dc", "rs-550-gearmotor"],
  },
  engineeringSpec: {
    category: "wheel",
    treadType: "rubber",
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: "65mm x 25mm Robotics Rubber Drive Wheel Specification",
    },
  },
};
