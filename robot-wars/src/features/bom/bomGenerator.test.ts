import { describe, expect, it } from "vitest";
import {
  formatBomAsCsv,
  formatBomAsJson,
  generateRobotBom,
} from "./bomGenerator";
import { evaluateFourWheelMvpChecklist } from "../mvp-guide/mvpWorkflowGuide";
import { isWheelDefinitionCompatibleWithMotor } from "../robot-builder/logic/wheelMounting";
import { evaluateMotorWheelCompatibility } from "../robot-builder/logic/mechanicalCompatibility";
import { validateRobotAssembly } from "../robot-builder/logic/assemblyValidation";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotConnection,
  RobotPart,
  WheelDefinition,
} from "../robot-builder/types/robot.types";

describe("Phase 7 BOM generator and 4WD MVP unit checks", () => {
  const chassis: RobotPart = {
    id: "foundation-chassis",
    name: "4WD Aluminum Rover Chassis",
    type: "Structural Block",
    foundationModelId: "4wd-rover-chassis",
    position: [0, 0.05, 0],
    rotation: [0, 0, 0],
    size: [0.36, 0.06, 0.24],
    color: "#334155",
    mass: 0.55,
    massKg: 0.55,
    pricing: {
      unitPriceUsd: 29.95,
      currency: "USD",
      sku: "KC-4WD-ALU-360",
      vendor: "KitCraft Robotics",
    },
  };

  const foundation: FoundationConfig = {
    modelId: "4wd-rover-chassis",
    length: 0.36,
    width: 0.24,
    height: 0.06,
    rideHeightM: 0.02,
    confirmed: true,
    includeTopPlate: true,
    includeFrontCover: false,
  };

  it("aggregates component quantities, calculates known cost, and flags unavailable pricing", () => {
    const wheels: RobotPart[] = Array.from({ length: 4 }, (_, i) => ({
      id: `wheel-${i}`,
      name: "85mm Rubber Traction Wheel",
      type: "Wheel",
      wheelCatalogueId: "85mm-rubber-traction-wheel",
      position: [0, 0.05, 0],
      rotation: [0, 0, 0],
      size: [0.085, 0.032, 0.085],
      color: "#facc15",
      mass: 0.048,
      massKg: 0.048,
      geometry: {
        shape: "cylinder",
        diameter: 0.085,
        axialWidth: 0.032,
        axis: "x",
      },
      pricing: {
        unitPriceUsd: 4.5,
        currency: "USD",
        sku: "KC-WHL-85-TT",
      },
    }));

    const unpricedCustomSensor: RobotPart = {
      id: "sensor-custom",
      name: "Custom IR Bumper, Rev A",
      type: "Sensor",
      sensorCatalogueId: "custom-ir",
      position: [0.16, 0.09, 0],
      rotation: [0, 0, 0],
      size: [0.03, 0.02, 0.03],
      color: "#64748b",
      mass: 0.012,
      massKg: 0.012,
    };

    const bom = generateRobotBom({
      projectName: "Starter 4WD Bot",
      foundation,
      parts: [
        chassis,
        ...wheels,
        unpricedCustomSensor,
        {
          id: "foundation-top-plate",
          name: "Top Plate",
          type: "Armor Plate",
          position: [0, 0.1, 0],
          rotation: [0, 0, 0],
          size: [0.3, 0.002, 0.18],
          color: "#475569",
          mass: 0.1,
          massKg: 0.1,
        },
      ],
    });

    expect(bom.items).toHaveLength(3);
    expect(bom.totalQuantity).toBe(6);
    expect(bom.knownCostUsd).toBe(47.95);
    expect(bom.pricedLineCount).toBe(2);
    expect(bom.unpricedLineCount).toBe(1);
    expect(bom.hasCompletePricing).toBe(false);

    const customLine = bom.items.find((i) => i.name === "Custom IR Bumper, Rev A");
    expect(customLine?.unitPriceUsd).toBeNull();
    expect(customLine?.extendedPriceUsd).toBeNull();
    expect(customLine?.pricingStatus).toBe("unavailable");

    const csv = formatBomAsCsv(bom);
    expect(csv).toContain("Name,Component ID,Category,Quantity");
    expect(csv).toContain('"Custom IR Bumper, Rev A",custom-ir');
    expect(csv).toContain("4,0.1920,4.50,18.00,priced");

    const parsedJson = JSON.parse(formatBomAsJson(bom)) as typeof bom;
    expect(parsedJson.knownCostUsd).toBe(47.95);
  });

  it("validates motor-wheel compatibility dynamically from shaft and hub specs", () => {
    const motorPart: RobotPart = {
      id: "m1",
      name: "TT 6V DC Motor",
      type: "Motor",
      motorCatalogueId: "remote-tt-motor",
      position: [0.1, 0.05, 0.09],
      rotation: [0, -Math.PI / 2, 0],
      size: [0.07, 0.019, 0.022],
      color: "#eab308",
      mass: 0.032,
      massKg: 0.032,
      engineeringSpec: {
        category: "motor",
        technology: "brushed-dc",
        shaft: { profile: "d-shaft", diameterM: 0.0053 },
        generalProvenance: { method: "datasheet", verified: true, source: "spec" },
      },
    };

    const matchingWheel: WheelDefinition = {
      id: "remote-85mm-wheel",
      name: "85mm TT Wheel",
      category: "Rubber",
      description: "Test wheel",
      diameter: 0.085,
      width: 0.032,
      weight: 0.048,
      color: "#facc15",
      compatibleMotorIds: [],
      geometry: {
        shape: "cylinder",
        diameter: 0.085,
        axialWidth: 0.032,
        axis: "x",
      },
      massKg: 0.048,
      engineeringSpec: {
        category: "wheel",
        hub: { profile: "d-shaft", boreDiameterM: 0.0053 },
        generalProvenance: { method: "datasheet", verified: true, source: "spec" },
      },
    };

    const mismatchedBoreWheel: WheelDefinition = {
      ...matchingWheel,
      id: "mismatched-wheel",
      engineeringSpec: {
        category: "wheel",
        hub: { profile: "hex", boreDiameterM: 0.008 },
        generalProvenance: { method: "datasheet", verified: true, source: "spec" },
      },
    };

    expect(isWheelDefinitionCompatibleWithMotor(matchingWheel, motorPart)).toBe(true);
    expect(isWheelDefinitionCompatibleWithMotor(mismatchedBoreWheel, motorPart)).toBe(
      false
    );

    const compatEval = evaluateMotorWheelCompatibility({
      motor: motorPart,
      wheel: {
        id: "w1",
        name: matchingWheel.name,
        type: "Wheel",
        wheelCatalogueId: matchingWheel.id,
        position: [0.1, 0.05, 0.165],
        rotation: [0, -Math.PI / 2, 0],
        size: [0.085, 0.032, 0.085],
        color: "#facc15",
        mass: 0.048,
        massKg: 0.048,
        geometry: matchingWheel.geometry,
        engineeringSpec: matchingWheel.engineeringSpec,
      },
      foundation,
    });
    expect(compatEval.status).toBe("compatible");
  });

  it("tracks 2-motor + 4-wheel differential-2 checklist without false unattached wheel warning", () => {
    const motorLeft: RobotPart = {
      id: "m-rl",
      name: "TT Motor RL",
      type: "Motor",
      motorCatalogueId: "standard-dc",
      mountingZoneId: "rear-left",
      position: [-0.11, 0.05, 0.09],
      rotation: [0, -Math.PI / 2, 0],
      size: [0.07, 0.019, 0.022],
      color: "#eab308",
      mass: 0.032,
      massKg: 0.032,
      parentAttachmentId: "conn-m-rl",
    };
    const motorRight: RobotPart = {
      id: "m-rr",
      name: "TT Motor RR",
      type: "Motor",
      motorCatalogueId: "standard-dc",
      mountingZoneId: "rear-right",
      position: [-0.11, 0.05, -0.09],
      rotation: [0, Math.PI / 2, 0],
      size: [0.07, 0.019, 0.022],
      color: "#eab308",
      mass: 0.032,
      massKg: 0.032,
      parentAttachmentId: "conn-m-rr",
    };
    const wheelRL: RobotPart = {
      id: "w-rl",
      name: "Wheel RL",
      type: "Wheel",
      position: [-0.11, 0.05, 0.16],
      rotation: [0, -Math.PI / 2, 0],
      size: [0.085, 0.032, 0.085],
      color: "#facc15",
      mass: 0.048,
      massKg: 0.048,
      geometry: { shape: "cylinder", diameter: 0.085, axialWidth: 0.032, axis: "x" },
      parentAttachmentId: "conn-mw-rl",
    };
    const wheelRR: RobotPart = {
      ...wheelRL,
      id: "w-rr",
      name: "Wheel RR",
      position: [-0.11, 0.05, -0.16],
      rotation: [0, Math.PI / 2, 0],
      parentAttachmentId: "conn-mw-rr",
    };
    const passiveFL: RobotPart = {
      ...wheelRL,
      id: "w-fl",
      name: "Wheel FL (Passive)",
      mountingZoneId: "front-left",
      position: [0.11, 0.05, 0.16],
      parentAttachmentId: "conn-pass-fl",
    };
    const passiveFR: RobotPart = {
      ...wheelRR,
      id: "w-fr",
      name: "Wheel FR (Passive)",
      mountingZoneId: "front-right",
      position: [0.11, 0.05, -0.16],
      parentAttachmentId: "conn-pass-fr",
    };

    const parts = [chassis, motorLeft, motorRight, wheelRL, wheelRR, passiveFL, passiveFR];
    const connections: RobotConnection[] = [
      {
        id: "conn-m-rl",
        sourceId: "foundation-chassis",
        targetId: "m-rl",
        parentId: "foundation-chassis",
        childId: "m-rl",
        type: "Mechanical",
        parentMountPointId: "foundation-zone",
        childMountPointId: "motor-mount",
        relativePosition: [-0.11, 0, 0.09],
        relativeRotation: [0, -Math.PI / 2, 0],
      },
      {
        id: "conn-m-rr",
        sourceId: "foundation-chassis",
        targetId: "m-rr",
        parentId: "foundation-chassis",
        childId: "m-rr",
        type: "Mechanical",
        parentMountPointId: "foundation-zone",
        childMountPointId: "motor-mount",
        relativePosition: [-0.11, 0, -0.09],
        relativeRotation: [0, Math.PI / 2, 0],
      },
      {
        id: "conn-mw-rl",
        sourceId: "m-rl",
        targetId: "w-rl",
        parentId: "m-rl",
        childId: "w-rl",
        type: "Motor-Wheel",
        parentMountPointId: "motor-shaft",
        childMountPointId: "wheel-hub",
        relativePosition: [0.09, 0, 0],
        relativeRotation: [0, 0, 0],
      },
      {
        id: "conn-mw-rr",
        sourceId: "m-rr",
        targetId: "w-rr",
        parentId: "m-rr",
        childId: "w-rr",
        type: "Motor-Wheel",
        parentMountPointId: "motor-shaft",
        childMountPointId: "wheel-hub",
        relativePosition: [0.09, 0, 0],
        relativeRotation: [0, 0, 0],
      },
      {
        id: "conn-pass-fl",
        sourceId: "foundation-chassis",
        targetId: "w-fl",
        parentId: "foundation-chassis",
        childId: "w-fl",
        type: "Mechanical",
        parentMountPointId: "foundation-axle-zone",
        childMountPointId: "wheel-hub",
        relativePosition: [0.11, 0, 0.16],
        relativeRotation: [0, -Math.PI / 2, 0],
      },
      {
        id: "conn-pass-fr",
        sourceId: "foundation-chassis",
        targetId: "w-fr",
        parentId: "foundation-chassis",
        childId: "w-fr",
        type: "Mechanical",
        parentMountPointId: "foundation-axle-zone",
        childMountPointId: "wheel-hub",
        relativePosition: [0.11, 0, -0.16],
        relativeRotation: [0, Math.PI / 2, 0],
      },
    ];
    const drivetrain: DrivetrainConfiguration = {
      type: "differential-2",
      left: [{ motorId: "m-rl", wheelId: "w-rl" }],
      right: [{ motorId: "m-rr", wheelId: "w-rr" }],
      mappingCustomized: false,
    };

    const validation = validateRobotAssembly({
      parts,
      connections,
      foundation,
      drivetrain,
    });
    expect(validation.diagnostics.some((d) => d.code === "wheel-unattached")).toBe(
      false
    );

    const checklist = evaluateFourWheelMvpChecklist({
      projectName: "2-Motor 4WD",
      foundation,
      parts,
      connections,
      drivetrain,
      electricalConnections: [],
      validationReport: validation,
    });
    expect(checklist.steps.find((s) => s.id === "mvp-motors")?.status).toBe("done");
    expect(checklist.steps.find((s) => s.id === "mvp-wheels")?.status).toBe("done");
    expect(checklist.steps.find((s) => s.id === "mvp-drivetrain")?.status).toBe("done");
    expect(checklist.steps.find((s) => s.id === "mvp-driver")?.status).toBe("missing");
  });
});
