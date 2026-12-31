import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EngineeringConversationPanel } from "../../../components/engineering-guide/EngineeringConversationPanel";
import { MultirotorFlightTestPanel } from "../../../components/workshop/MultirotorFlightTestPanel";
import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import { createEngineeringConversationEngine } from "../../engineering-actions/domain/engineeringConversationEngine";
import { simulationGuideAdapter } from "../../engineering-guide/adapters/simulationGuideAdapter";
import { analyzeRobotEngineering } from "../../engineering-guide/domain/guideOrchestrator";
import { evaluateMultirotorFlightAdvice } from "../../engineering-guide/domain/simulationAdvisorRules";
import {
  computeQuadXMotorLayout,
  resolveMultirotorFrameConfig,
} from "../../robot-builder/logic/multirotorFrame";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "../../robot-builder/logic/proceduralFoundation";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../../robot-builder/types/robot.types";
import { runMultirotorHoverTest } from "./multirotorFlightDiagnosis";
import {
  computeSingleRotorBodyWrench,
  mixQuadXCommands,
} from "./multirotorSim";

const EMPTY_DRIVETRAIN: DrivetrainConfiguration = {
  type: "differential-4",
  left: [null, null],
  right: [null, null],
  mappingCustomized: false,
};

function buildBalanced450Quad(): {
  foundation: FoundationConfig;
  parts: RobotPart[];
  connections: RobotConnection[];
  electricalConnections: ElectricalConnection[];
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
  const cfg = resolveMultirotorFrameConfig(foundation);
  const slots = computeQuadXMotorLayout(cfg);

  const armPadTopY =
    assembly.memberParts.find((p) => p.id === "foundation-member-motor-pad-m1")!.position[1] +
    assembly.memberParts.find((p) => p.id === "foundation-member-motor-pad-m1")!.size[1] * 0.5;
  const motorCenterY = armPadTopY + 0.014;
  const propCenterY = motorCenterY + 0.024;

  const extraParts: RobotPart[] = [];
  const extraConns: RobotConnection[] = [];

  for (const slot of slots) {
    const motorId = `motor-${slot.id}`;
    const propId = `prop-${slot.id}`;
    const propCat = slot.spinDirection === "cw" ? "prop-1045-cw" : "prop-1045-ccw";

    extraParts.push({
      id: motorId,
      name: `2212 Outrunner (${slot.id.toUpperCase()})`,
      type: "Motor",
      motorCatalogueId: "brushless-2212-outrunner",
      position: [slot.tipX, motorCenterY, slot.tipZ],
      rotation: [0, 0, Math.PI / 2],
      size: [0.03, 0.028, 0.028],
      color: "#d97706",
      mass: 0.055,
      massKg: 0.055,
      parentAttachmentId: "foundation-chassis",
    });
    extraParts.push({
      id: propId,
      name: `1045 Prop (${slot.spinDirection.toUpperCase()})`,
      type: "Wheel",
      wheelCatalogueId: propCat,
      position: [slot.tipX, propCenterY, slot.tipZ],
      rotation: [0, 0, 0],
      size: [0.254, 0.012, 0.254],
      color: "#1e293b",
      mass: 0.0115,
      massKg: 0.0115,
      parentAttachmentId: motorId,
    });
    extraConns.push({
      id: `conn-${propId}`,
      sourceId: motorId,
      targetId: propId,
      parentId: motorId,
      childId: propId,
      type: "Mechanical",
      parentMountPointId: "prop-shaft",
      childMountPointId: "part-center",
      relativePosition: [0, 0.024, 0],
      relativeRotation: [0, 0, 0],
    });
  }

  extraParts.push(
    {
      id: "bat-main",
      name: "3S 2200mAh LiPo",
      type: "Battery",
      batteryCatalogueId: "standard-lipo",
      position: [0, 0.064, 0],
      rotation: [0, 0, 0],
      size: [0.105, 0.024, 0.034],
      color: "#b45309",
      mass: 0.175,
      massKg: 0.175,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "esc-4in1",
      name: "35A 4-in-1 Brushless ESC",
      type: "Motor Driver",
      motorDriverCatalogueId: "esc-4in1-35a",
      position: [0, 0.082, 0],
      rotation: [0, 0, 0],
      size: [0.044, 0.008, 0.042],
      color: "#1f2937",
      mass: 0.015,
      massKg: 0.015,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "fc-main",
      name: "F405 Flight Controller",
      type: "Controller",
      controllerCatalogueId: "fc-f405-stack",
      position: [0, 0.095, 0],
      rotation: [0, 0, 0],
      size: [0.036, 0.008, 0.036],
      color: "#111827",
      mass: 0.009,
      massKg: 0.009,
      parentAttachmentId: "foundation-chassis",
    }
  );

  return {
    foundation,
    parts: [assembly.rootPart, ...assembly.memberParts, ...extraParts],
    connections: [...assembly.memberConnections, ...extraConns],
    electricalConnections: [
      {
        id: "wire-bat-esc",
        sourcePartId: "bat-main",
        sourceInterfaceId: "bat-power-out",
        targetPartId: "esc-4in1",
        targetInterfaceId: "esc4-bat-in",
        connectionType: "power",
        wireMetadata: { wireGaugeAwg: 14 },
        provenance: { method: "user-supplied" },
      },
    ],
  };
}

describe("Phase 5: 6-DoF Multirotor Flight Simulation, PID Stabilization & Failure Diagnosis", () => {
  it("obeys right-handed pilot-perspective (+X Forward, +Y Up, +Z Right) force & torque signs", () => {
    // M2 Front-Right (+X, +Z), CW rotor -> +Z nose-up, -X left-roll, +Y yaw reaction torque
    const m2 = computeSingleRotorBodyWrench({
      positionFromComM: [0.16, 0, 0.16],
      thrustN: 5,
      dragTorqueNm: 0.06,
      mountedSpin: "cw",
    });
    expect(m2.thrustTorqueBodyNm[2]).toBeGreaterThan(0); // +X -> +Z nose-up
    expect(m2.thrustTorqueBodyNm[0]).toBeLessThan(0); // +Z -> -X left-roll
    expect(m2.yawTorqueBodyNm).toBeGreaterThan(0); // CW rotor -> +Y (CCW from above)

    // M3 Rear-Left (-X, -Z), CW rotor -> -Z nose-down, +X right-roll, +Y yaw reaction torque
    const m3 = computeSingleRotorBodyWrench({
      positionFromComM: [-0.16, 0, -0.16],
      thrustN: 5,
      dragTorqueNm: 0.06,
      mountedSpin: "cw",
    });
    expect(m3.thrustTorqueBodyNm[2]).toBeLessThan(0); // -X -> -Z nose-down
    expect(m3.thrustTorqueBodyNm[0]).toBeGreaterThan(0); // -Z -> +X right-roll
    expect(m3.yawTorqueBodyNm).toBeGreaterThan(0); // CW rotor -> +Y

    // M1 Rear-Right (-X, +Z), CCW rotor -> -Y reaction yaw torque (CW from above)
    const m1 = computeSingleRotorBodyWrench({
      positionFromComM: [-0.16, 0, 0.16],
      thrustN: 5,
      dragTorqueNm: 0.06,
      mountedSpin: "ccw",
    });
    expect(m1.yawTorqueBodyNm).toBeLessThan(0);

    // M4 Front-Left (+X, -Z), CCW rotor -> -Y reaction yaw torque (CW from above)
    const m4 = computeSingleRotorBodyWrench({
      positionFromComM: [0.16, 0, -0.16],
      thrustN: 5,
      dragTorqueNm: 0.06,
      mountedSpin: "ccw",
    });
    expect(m4.yawTorqueBodyNm).toBeLessThan(0);

    // Mixer signs: +roll lifts left (M3,M4), +pitch lifts front (M2,M4), +yaw boosts CW (M2,M3)
    const rollMix = mixQuadXCommands(0.5, 0.1, 0, 0).commands;
    expect(rollMix[2]).toBeGreaterThan(rollMix[0]);
    expect(rollMix[3]).toBeGreaterThan(rollMix[1]);

    const pitchMix = mixQuadXCommands(0.5, 0, 0.1, 0).commands;
    expect(pitchMix[1]).toBeGreaterThan(pitchMix[0]);
    expect(pitchMix[3]).toBeGreaterThan(pitchMix[2]);

    const yawMix = mixQuadXCommands(0.5, 0, 0, 0.1).commands;
    expect(yawMix[1]).toBeGreaterThan(yawMix[0]);
    expect(yawMix[2]).toBeGreaterThan(yawMix[3]);
  });

  it("stabilizes a balanced 450 mm Quad-X in stable-hover near ~1.5 m with low tilt error and no crash", () => {
    const quad = buildBalanced450Quad();
    const res = runMultirotorHoverTest({
      ...quad,
      targetAltitudeM: 1.5,
      durationS: 4,
      pidPreset: "default",
      faultPreset: "none",
    });
    expect(res).not.toBeNull();
    expect(res!.outcome).toBe("stable-hover");
    expect(res!.failureCodes).toEqual([]);
    expect(res!.crashedAtS).toBeNull();
    expect(res!.finalAltitudeM).toBeGreaterThan(1.25);
    expect(res!.finalAltitudeM).toBeLessThan(1.75);
    expect(res!.peakTiltDeg).toBeLessThan(5);
    expect(res!.minCellVoltageV).toBeGreaterThan(3.5);
    expect(res!.samples.length).toBeGreaterThan(40);
  });

  it("triggers flight-flip-on-takeoff for swapped/reversed M1 prop or FC yaw offset 90 deg", () => {
    const quad = buildBalanced450Quad();

    const swapped = runMultirotorHoverTest({
      ...quad,
      faultPreset: "swap-m1-prop-cw",
      durationS: 4,
    })!;
    expect(swapped.outcome).toBe("crashed");
    expect(swapped.failureCodes).toContain("flight-flip-on-takeoff");

    const yaw90 = runMultirotorHoverTest({
      ...quad,
      faultPreset: "fc-yaw-90",
      durationS: 4,
    })!;
    expect(yaw90.outcome).toBe("crashed");
    expect(yaw90.failureCodes).toContain("flight-flip-on-takeoff");
  });

  it("triggers flight-yaw-spin when CW/CCW rotor count is duplicated (3 CW / 1 CCW)", () => {
    const quad = buildBalanced450Quad();
    // Override M1 mounted prop spin to CW (positive lift, inverted reaction yaw torque)
    const res = runMultirotorHoverTest({
      ...quad,
      faults: {
        overridePropSpins: { m1: "cw" },
      },
      durationS: 4,
    })!;
    expect(res.failureCodes).toContain("flight-yaw-spin");
    expect(res.peakYawRateDegS).toBeGreaterThan(45);
  });

  it("triggers flight-com-drift-tilt and asymmetric rear motor saturation when battery is strongly aft-shifted", () => {
    const quad = buildBalanced450Quad();
    const bat = quad.parts.find((p) => p.id === "bat-main")!;
    bat.mass = 0.45;
    bat.massKg = 0.45;
    bat.position = [-0.22, bat.position[1], 0];

    const res = runMultirotorHoverTest({
      ...quad,
      durationS: 4,
    })!;
    expect(res.failureCodes).toContain("flight-com-drift-tilt");
    // Rear motors (M1 index 0, M3 index 2) work significantly harder than front (M2 index 1, M4 index 3)
    const rearAvg = (res.maxMotorThrottlePerSlotPct[0] + res.maxMotorThrottlePerSlotPct[2]) * 0.5;
    const frontAvg = (res.maxMotorThrottlePerSlotPct[1] + res.maxMotorThrottlePerSlotPct[3]) * 0.5;
    expect(rearAvg).toBeGreaterThan(frontAvg + 10);
  });

  it("triggers flight-pid-oscillation for aggressive PID gains or rigid FC gyro noise", () => {
    const quad = buildBalanced450Quad();

    const aggressive = runMultirotorHoverTest({
      ...quad,
      pidPreset: "aggressive",
      durationS: 4,
    })!;
    expect(aggressive.failureCodes).toContain("flight-pid-oscillation");

    const rigidNoise = runMultirotorHoverTest({
      ...quad,
      faults: {
        fcSoftMountedOverride: false,
        extraGyroNoiseRadS: 0.35,
      },
      durationS: 4,
    })!;
    expect(rigidNoise.failureCodes).toContain("flight-pid-oscillation");
  });

  it("triggers flight-voltage-sag-brownout under high internal resistance / heavy load", () => {
    const quad = buildBalanced450Quad();
    const res = runMultirotorHoverTest({
      ...quad,
      faultPreset: "heavy-sag",
      durationS: 4,
    })!;
    expect(res.failureCodes).toContain("flight-voltage-sag-brownout");
    expect(res.minCellVoltageV).toBeLessThan(3.3);
  });

  it("triggers flight-insufficient-thrust for an underpowered heavy build (<1.1:1 TWR)", () => {
    const quad = buildBalanced450Quad();
    quad.parts.push({
      id: "heavy-payload",
      name: "Lead Ballast",
      type: "Structural Block",
      position: [0, 0.08, 0],
      rotation: [0, 0, 0],
      size: [0.06, 0.04, 0.06],
      color: "#334155",
      mass: 3.2,
      massKg: 3.2,
      parentAttachmentId: "foundation-chassis",
    });

    const res = runMultirotorHoverTest({
      ...quad,
      durationS: 4,
    })!;
    expect(res.twr).toBeLessThan(1.1);
    expect(res.outcome).toBe("no-liftoff");
    expect(res.failureCodes).toContain("flight-insufficient-thrust");
    expect(res.maxAltitudeM).toBeLessThan(0.08);
  });

  it("produces bit-identical telemetry for identical inputs (deterministic)", () => {
    const quad = buildBalanced450Quad();
    const a = runMultirotorHoverTest({ ...quad, seed: 42, durationS: 2.5 });
    const b = runMultirotorHoverTest({ ...quad, seed: 42, durationS: 2.5 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("maps flight codes into Engineering Guide findings only for multirotor builds and wires conversation crash context", () => {
    const quad = buildBalanced450Quad();
    const crashTest = runMultirotorHoverTest({
      ...quad,
      faultPreset: "fc-yaw-90",
      durationS: 3,
    })!;

    // Rover build stays completely clean of multirotor flight findings
    expect(
      evaluateMultirotorFlightAdvice({
        isMultirotor: false,
        flightTest: crashTest,
      })
    ).toEqual([]);

    // Multirotor guide adapter maps flight failure code
    const adapterFindings = simulationGuideAdapter.analyze({
      ...quad,
      drivetrain: EMPTY_DRIVETRAIN,
      visualProgram: null,
      latestFlightTest: crashTest,
    });
    const flipFinding = adapterFindings.find(
      (f) => f.code === "flight-flip-on-takeoff"
    );
    expect(flipFinding).toBeDefined();
    expect(flipFinding!.kind).toBe("error");
    expect(flipFinding!.domain).toBe("simulation");

    // Conversation engine formats exact crash trace alongside droneProfile
    const report = analyzeRobotEngineering({
      ...quad,
      drivetrain: EMPTY_DRIVETRAIN,
      visualProgram: null,
      latestFlightTest: crashTest,
    });
    const engine = createEngineeringConversationEngine();
    const conv = engine.createConversation({
      finding: flipFinding!,
      actionContext: {
        ...quad,
        drivetrain: EMPTY_DRIVETRAIN,
        visualProgram: null,
      },
      report,
      latestFlightTest: crashTest,
      allowAutomaticActions: true,
    });
    expect(conv.messages[0].intent).toBe("drone-flight-crash");
    expect(conv.messages[0].text).toContain("flight-flip-on-takeoff");
    expect(conv.messages[0].text).toContain("CRASHED");

    // UI renders Flight Test Panel for multirotor and hides it for rover
    const multirotorHtml = renderToStaticMarkup(
      createElement(MultirotorFlightTestPanel, {
        ...quad,
        latestFlightTest: crashTest,
        onFlightTestComplete: () => {},
        onExplainCrashAndFix: () => {},
      })
    );
    expect(multirotorHtml).toContain("6-DoF HOVER FLIGHT TEST");
    expect(multirotorHtml).toContain("CRASHED");
    expect(multirotorHtml).toContain("Explain crash &amp; fix");

    const roverHtml = renderToStaticMarkup(
      createElement(MultirotorFlightTestPanel, {
        foundation: {
          modelId: "standard-rectangular",
          length: 0.25,
          width: 0.2,
          height: 0.08,
          includeTopPlate: true,
          includeFrontCover: false,
          confirmed: true,
        },
        parts: [],
        latestFlightTest: null,
        onFlightTestComplete: () => {},
      })
    );
    expect(roverHtml).toBe("");

    // EngineeringConversationPanel renders injected flight-test crash context cleanly
    const convHtml = renderToStaticMarkup(
      createElement(EngineeringConversationPanel, {
        finding: flipFinding!,
        conversation: conv,
        isMultirotor: true,
        onSendMessage: () => {},
        onClose: () => {},
      })
    );
    expect(convHtml).toContain("flight-flip-on-takeoff");
    expect(convHtml).toContain("Explain crash &amp; fix");
  });
});
