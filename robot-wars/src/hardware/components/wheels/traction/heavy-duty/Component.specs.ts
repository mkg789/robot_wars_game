import type { HardwareComponentSpecs } from "../../../../contracts";

export const heavyDutySpecs: HardwareComponentSpecs = {
  id: "heavy-duty",
  name: "Heavy-Duty Wheel (80mm)",
  description: "80mm reinforced polyurethane wheel (30mm tire width) for 37D and RS-550 combat motors.",
  category: "wheels",
  subcategory: "traction",
  dimensions: { length: 0.03, height: 0.08, width: 0.08 },
  massKg: 0.09,
  color: "#171a20",
  geometry: {
    shape: "cylinder",
    diameter: 0.08,
    axialWidth: 0.03,
    axis: "x",
  },
  wheelProfile: {
    diameter: 0.08,
    width: 0.03,
    wheelCategory: "Heavy-duty",
    compatibleMotorIds: ["standard-dc", "high-torque-dc", "rs-550-gearmotor"],
  },
  engineeringSpec: {
    category: "wheel",
    treadType: "polyurethane",
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: "80mm x 30mm Polyurethane Hub Wheel Specification",
    },
  },
};
