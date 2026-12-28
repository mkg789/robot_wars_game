import { describe, expect, it } from "vitest";
import type { FoundationConfig, RobotConnection, RobotPart } from "../../robot-builder/types/robot.types";
import { evaluateMultirotorPhysics } from "../../robot-builder/logic/dronePhysics";
import {
  computeQuadXMotorLayout,
  resolveMultirotorFrameConfig,
} from "../../robot-builder/logic/multirotorFrame";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "../../robot-builder/logic/proceduralFoundation";
import { analyzeRobotEngineering } from "./guideOrchestrator";
import {
  DRONE_ADVICE_BY_CODE,
  DRONE_ENGINEERING_KNOWLEDGE,
  resolveDroneAdviceMetadata,
} from "./droneAdvisorRules";
import { buildDroneCausalGroups } from "./droneCausalGraph";

function makeQuadX(): {
  foundation: FoundationConfig;
  parts: RobotPart[];
  connections: RobotConnection[];
} {
  const proc = createDefaultProceduralFoundationConfig("quad-x");
  const foundation: FoundationConfig = {
    modelId: "standard-rectangular",
    archetype: "multirotor",
    length: proc.length,
    width: proc.width,
    height: proc.height,
    includeTopPlate: false,
    includeFrontCover: false,
    confirmed: true,
    mode: "procedural",
    procedural: proc,
  };
  const assembly = generateProceduralFoundationAssembly(foundation);
  const slots = computeQuadXMotorLayout(resolveMultirotorFrameConfig(foundation));
  const extras: RobotPart[] = slots.flatMap((s) => [
    {
      id: `m-${s.id}`,
      name: `2212 ${s.id}`,
      type: "Motor" as const,
      motorCatalogueId: "brushless-2212-outrunner",
      position: [s.tipX, 0.08, s.tipZ] as [number, number, number],
      rotation: [0, 0, Math.PI / 2] as [number, number, number],
      size: [0.03, 0.028, 0.028] as [number, number, number],
      color: "#d97706",
      mass: 0.055,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: `p-${s.id}`,
      name: `1045 ${s.id}`,
      type: "Wheel" as const,
      wheelCatalogueId: s.spinDirection === "cw" ? "prop-1045-cw" : "prop-1045-ccw",
      position: [s.tipX, 0.104, s.tipZ] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      size: [0.254, 0.012, 0.254] as [number, number, number],
      color: "#1e293b",
      mass: 0.0115,
      parentAttachmentId: `m-${s.id}`,
    },
  ]);
  extras.push({
    id: "bat-1",
    name: "3S 2200mAh LiPo",
    type: "Battery",
    batteryCatalogueId: "standard-lipo",
    position: [0, 0.064, 0],
    rotation: [0, 0, 0],
    size: [0.105, 0.024, 0.034],
    color: "#b45309",
    mass: 0.175,
    parentAttachmentId: "foundation-chassis",
  });
  return {
    foundation,
    parts: [assembly.rootPart, ...assembly.memberParts, ...extras],
    connections: [...assembly.memberConnections],
  };
}

describe("Phase 4: Drone Advisor Rules, Knowledge Base & Causal Root-Cause Graph", () => {
  it("covers all 13 drone diagnostic codes and 8 engineering knowledge entries", () => {
    const requiredCodes = [
      "drone-low-twr",
      "drone-com-cot-offset",
      "drone-prop-parity-mismatch",
      "drone-prop-size-mismatch",
      "drone-prop-collision",
      "drone-wire-in-prop-sweep",
      "drone-current-headroom-exceeded",
      "drone-voltage-kv-mismatch",
      "drone-multi-bec-contention",
      "drone-emi-proximity",
      "drone-fc-isolation",
      "multirotor-arm-asymmetry",
      "rotor-clearance-violation",
    ];
    for (const code of requiredCodes) {
      const meta = resolveDroneAdviceMetadata(code);
      expect(meta, code).not.toBeNull();
      expect(meta!.realFlightSymptom.length).toBeGreaterThan(10);
      expect(meta!.mitigationSteps.length).toBeGreaterThan(0);
    }
    expect(Object.keys(DRONE_ADVICE_BY_CODE)).toHaveLength(13);
    expect(DRONE_ENGINEERING_KNOWLEDGE).toHaveLength(8);
  });

  it("clusters heavy/off-center battery, overloaded PDB, and prop parity into distinct causal groups", () => {
    const quad = makeQuadX();
    // Make battery heavy & off-center
    const bat = quad.parts.find((p) => p.id === "bat-1")!;
    bat.position = [0.16, bat.position[1], 0];
    // Add elec-pdb-xt60 (40A/60A) under 48A/72A load
    quad.parts.push({
      id: "pdb-1",
      name: "XT60 PDB",
      type: "Power Module",
      powerModuleCatalogueId: "elec-pdb-xt60",
      position: [0, 0.07, 0],
      rotation: [0, 0, 0],
      size: [0.036, 0.01, 0.036],
      color: "#15803d",
      mass: 0.008,
      parentAttachmentId: "foundation-chassis",
    });
    // Swap M1 prop to wrong spin
    const p1 = quad.parts.find((p) => p.id === "p-m1")!;
    p1.wheelCatalogueId = "prop-1045-cw";

    const profile = evaluateMultirotorPhysics(quad);
    expect(profile).not.toBeNull();
    const groups = buildDroneCausalGroups({ droneProfile: profile });
    const ids = new Set(groups.map((g) => g.id));
    expect(ids.has("heavy-offcenter-battery")).toBe(true);
    expect(ids.has("overloaded-pdb-power-chain")).toBe(true);
    expect(ids.has("prop-arm-geometry")).toBe(true);
    expect(groups.find((g) => g.id === "prop-arm-geometry")?.safetyCallout).toContain(
      "DO NOT ARM"
    );
  });

  it("keeps hover throttle curve calibrated to ideal quadratic sqrt(W/T_max) (~52% at 3.7:1 TWR)", () => {
    const quad = makeQuadX();
    quad.parts.push(
      {
        id: "esc-4in1",
        name: "35A 4-in-1 ESC",
        type: "Motor Driver",
        motorDriverCatalogueId: "esc-4in1-35a",
        position: [0, 0.082, 0],
        rotation: [0, 0, 0],
        size: [0.044, 0.008, 0.042],
        color: "#1f2937",
        mass: 0.015,
        parentAttachmentId: "foundation-chassis",
      },
      {
        id: "fc-main",
        name: "F405 FC",
        type: "Controller",
        controllerCatalogueId: "fc-f405-stack",
        position: [0, 0.095, 0],
        rotation: [0, 0, 0],
        size: [0.036, 0.008, 0.036],
        color: "#111827",
        mass: 0.009,
        parentAttachmentId: "foundation-chassis",
      }
    );
    const profile = evaluateMultirotorPhysics(quad)!;
    const expectedHoverPct =
      Math.sqrt(1 / profile.propulsion.thrustToWeightRatio) * 100;
    expect(profile.propulsion.estimatedHoverThrottlePct).toBeCloseTo(
      expectedHoverPct,
      0
    );
  });

  it("keeps rover Engineering Guide reports free of droneProfile and causalGroups", () => {
    const roverReport = analyzeRobotEngineering({
      foundation: {
        modelId: "standard-rectangular",
        length: 0.25,
        width: 0.2,
        height: 0.08,
        includeTopPlate: true,
        includeFrontCover: false,
        confirmed: true,
      },
      parts: [
        {
          id: "foundation-chassis",
          name: "Chassis",
          type: "Structural Block",
          position: [0, 0.04, 0],
          rotation: [0, 0, 0],
          size: [0.25, 0.08, 0.2],
          color: "#334155",
          mass: 0.5,
        },
      ],
      connections: [],
      electricalConnections: [],
      drivetrain: {
        type: "differential-2",
        left: [null],
        right: [null],
        mappingCustomized: false,
      },
      visualProgram: null,
    });
    expect(roverReport.droneProfile).toBeUndefined();
    expect(roverReport.causalGroups).toBeUndefined();
  });
});
