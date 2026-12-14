import { describe, expect, it } from "vitest";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../../robot-builder/mechanicalApi";
import { useRobotStore } from "../../../store/robotStore";
import { assembleConfiguredRobotFixture } from "../../../../tests/fixtures/robotFixtures";
import {
  analyzeRobotEngineering,
  mechanicalGuideAdapter,
  type EngineeringGuideInput,
} from "../engineeringGuideApi";

function createFoundation(width = 0.68, length = 1.0): FoundationConfig {
  return {
    modelId: "standard-rectangular",
    length,
    width,
    height: 0.16,
    includeTopPlate: false,
    includeFrontCover: false,
    confirmed: true,
    mode: "procedural",
  };
}

function createChassisPart(overrides?: Partial<RobotPart>): RobotPart {
  return {
    id: "foundation-chassis",
    name: "Chassis Frame",
    type: "Structural Block",
    position: [0, 0.14, 0],
    rotation: [0, 0, 0],
    size: [1.0, 0.12, 0.8],
    color: "#334155",
    mass: 2.0,
    massKg: 2.0,
    geometry: {
      shape: "box",
      length: 1.0,
      height: 0.12,
      width: 0.8,
    },
    ...overrides,
  };
}

function createStructuralPart(
  id: string,
  name: string,
  massKg: number | undefined,
  position: [number, number, number],
  size: [number, number, number] = [0.25, 0.12, 0.25]
): RobotPart {
  return {
    id,
    name,
    type: "Structural Block",
    position,
    rotation: [0, 0, 0],
    size,
    color: "#475569",
    mass: massKg ?? 0,
    massKg,
    parentAttachmentId: `att-${id}`,
    geometry: {
      shape: "box",
      length: size[0],
      height: size[1],
      width: size[2],
    },
  };
}

function createMotorPart(
  id: string,
  mountingZoneId: "front-left" | "front-right" | "rear-left" | "rear-right",
  position: [number, number, number],
  options?: {
    readonly massKg?: number;
    readonly stallTorqueNm?: number;
    readonly noLoadRpm?: number;
    readonly rotation?: [number, number, number];
  }
): RobotPart {
  const massKg = options?.massKg ?? 0.5;
  const stallTorqueNm = options?.stallTorqueNm;
  const noLoadRpm = options?.noLoadRpm;
  const isLeft = mountingZoneId.endsWith("left");
  const rotation: [number, number, number] =
    options?.rotation ?? [0, isLeft ? -Math.PI / 2 : Math.PI / 2, 0];
  return {
    id,
    name: `Motor ${id}`,
    type: "Motor",
    position,
    rotation,
    size: [0.16, 0.08, 0.08],
    color: "#f97316",
    mass: massKg,
    massKg,
    parentAttachmentId: `att-${id}`,
    mountingZoneId,
    mechanical:
      stallTorqueNm !== undefined || noLoadRpm !== undefined
        ? { stallTorqueNm, noLoadRpm }
        : undefined,
    engineeringSpec:
      stallTorqueNm !== undefined || noLoadRpm !== undefined
        ? {
            category: "motor",
            mechanical: {
              stallTorqueNm,
              noLoadSpeedRpm: noLoadRpm,
            },
          }
        : undefined,
    geometry: {
      shape: "box",
      length: 0.16,
      height: 0.08,
      width: 0.08,
    },
  };
}

function createWheelPart(
  id: string,
  position: [number, number, number],
  diameterM = 0.22,
  massKg = 0.35
): RobotPart {
  return {
    id,
    name: `Wheel ${id}`,
    type: "Wheel",
    position,
    rotation: [0, 0, 0],
    size: [diameterM, 0.07, diameterM],
    color: "#1e293b",
    mass: massKg,
    massKg,
    wheelDiameter: diameterM,
    wheelWidth: 0.07,
    parentAttachmentId: `mw-${id}`,
    geometry: {
      shape: "cylinder",
      diameter: diameterM,
      axialWidth: 0.07,
      axis: "x",
    },
    engineeringSpec: {
      category: "wheel",
      treadType: "rubber",
      traction: { staticFrictionCoeff: 0.85 },
    },
  };
}

function makeMechConnection(
  id: string,
  parentId: string,
  childId: string,
  parentMountPointId = "foundation-chassis"
): RobotConnection {
  return {
    id,
    sourceId: parentId,
    targetId: childId,
    parentId,
    childId,
    parentMountPointId,
    childMountPointId: `mount-${childId}`,
    relativePosition: [0, 0, 0],
    relativeRotation: [0, 0, 0],
    type: "Mechanical",
  };
}

function makeMotorWheelConnection(
  id: string,
  motorId: string,
  wheelId: string
): RobotConnection {
  return {
    id,
    sourceId: motorId,
    targetId: wheelId,
    parentId: motorId,
    childId: wheelId,
    parentMountPointId: `shaft-${motorId}`,
    childMountPointId: `hub-${wheelId}`,
    relativePosition: [0, 0, 0],
    relativeRotation: [0, 0, 0],
    type: "Motor-Wheel",
  };
}

function buildFourWheelRobot(options?: {
  readonly extraParts?: readonly RobotPart[];
  readonly extraConnections?: readonly RobotConnection[];
  readonly chassisOverrides?: Partial<RobotPart>;
  readonly trackHalfWidthZ?: number;
  readonly halfWheelbaseX?: number;
  readonly wheelDiameterM?: number;
  readonly leftWheelDiameterM?: number;
  readonly rightWheelDiameterM?: number;
  readonly motorStallTorqueNm?: number;
  readonly motorNoLoadRpm?: number;
  readonly drivetrainType?: DrivetrainConfiguration["type"];
}): EngineeringGuideInput {
  const halfX = options?.halfWheelbaseX ?? 0.4;
  const halfZ = options?.trackHalfWidthZ ?? 0.48;
  const chassisHalfWidth = Math.max(0.14, halfZ - 0.14);
  const leftDia = options?.leftWheelDiameterM ?? options?.wheelDiameterM ?? 0.22;
  const rightDia = options?.rightWheelDiameterM ?? options?.wheelDiameterM ?? 0.22;
  const wheelY = Math.max(leftDia, rightDia) / 2;
  const stall =
    options && "motorStallTorqueNm" in options
      ? options.motorStallTorqueNm
      : 1.2;
  const rpm =
    options && "motorNoLoadRpm" in options ? options.motorNoLoadRpm : 150;

  const chassis = createChassisPart({
    size: [halfX * 2 + 0.2, 0.12, chassisHalfWidth * 2],
    geometry: {
      shape: "box",
      length: halfX * 2 + 0.2,
      height: 0.12,
      width: chassisHalfWidth * 2,
    },
    ...options?.chassisOverrides,
  });

  const mFL = createMotorPart(
    "m-fl",
    "front-left",
    [halfX, wheelY, chassisHalfWidth - 0.05],
    { stallTorqueNm: stall, noLoadRpm: rpm }
  );
  const mFR = createMotorPart(
    "m-fr",
    "front-right",
    [halfX, wheelY, -(chassisHalfWidth - 0.05)],
    { stallTorqueNm: stall, noLoadRpm: rpm }
  );
  const mRL = createMotorPart(
    "m-rl",
    "rear-left",
    [-halfX, wheelY, chassisHalfWidth - 0.05],
    { stallTorqueNm: stall, noLoadRpm: rpm }
  );
  const mRR = createMotorPart(
    "m-rr",
    "rear-right",
    [-halfX, wheelY, -(chassisHalfWidth - 0.05)],
    { stallTorqueNm: stall, noLoadRpm: rpm }
  );

  const wFL = createWheelPart("w-fl", [halfX, leftDia / 2, halfZ], leftDia);
  const wFR = createWheelPart("w-fr", [halfX, rightDia / 2, -halfZ], rightDia);
  const wRL = createWheelPart("w-rl", [-halfX, leftDia / 2, halfZ], leftDia);
  const wRR = createWheelPart("w-rr", [-halfX, rightDia / 2, -halfZ], rightDia);

  const parts: RobotPart[] = [
    chassis,
    mFL,
    mFR,
    mRL,
    mRR,
    wFL,
    wFR,
    wRL,
    wRR,
    ...(options?.extraParts ?? []),
  ];

  const connections: RobotConnection[] = [
    makeMechConnection("att-m-fl", "foundation-chassis", "m-fl", "foundation-zone"),
    makeMechConnection("att-m-fr", "foundation-chassis", "m-fr", "foundation-zone"),
    makeMechConnection("att-m-rl", "foundation-chassis", "m-rl", "foundation-zone"),
    makeMechConnection("att-m-rr", "foundation-chassis", "m-rr", "foundation-zone"),
    makeMotorWheelConnection("mw-w-fl", "m-fl", "w-fl"),
    makeMotorWheelConnection("mw-w-fr", "m-fr", "w-fr"),
    makeMotorWheelConnection("mw-w-rl", "m-rl", "w-rl"),
    makeMotorWheelConnection("mw-w-rr", "m-rr", "w-rr"),
    ...(options?.extraConnections ?? []),
  ];

  const drivetrain: DrivetrainConfiguration =
    options?.drivetrainType === "differential-2"
      ? {
          type: "differential-2",
          left: [{ motorId: "m-fl", wheelId: "w-fl" }],
          right: [{ motorId: "m-fr", wheelId: "w-fr" }],
          mappingCustomized: false,
        }
      : {
          type: "differential-4",
          left: [
            { motorId: "m-fl", wheelId: "w-fl" },
            { motorId: "m-rl", wheelId: "w-rl" },
          ],
          right: [
            { motorId: "m-fr", wheelId: "w-fr" },
            { motorId: "m-rr", wheelId: "w-rr" },
          ],
          mappingCustomized: false,
        };

  return {
    parts,
    connections,
    electricalConnections: [],
    foundation: createFoundation(chassisHalfWidth * 2, halfX * 2 + 0.2),
    drivetrain,
    visualProgram: null,
  };
}

describe("EG-2 Mechanical Engineering Advisor", () => {
  it("produces zero warnings, errors, or false suggestions on healthy balanced assemblies", () => {
    const healthySynthetic = buildFourWheelRobot();
    const syntheticFindings = mechanicalGuideAdapter.analyze(healthySynthetic);

    expect(
      syntheticFindings.filter(
        (f) =>
          f.kind === "error" || f.kind === "warning" || f.kind === "suggestion"
      )
    ).toEqual([]);
    expect(
      syntheticFindings.some(
        (f) => f.code === "static-stability-verified" && f.kind === "passed"
      )
    ).toBe(true);

    const fixtureIds = assembleConfiguredRobotFixture({
      wireEscAndMotors: false,
      addStructuralPart: true,
    });
    if (fixtureIds.structuralPartId) {
      useRobotStore.getState().updatePartMass(fixtureIds.structuralPartId, 2.5);
    }
    const storeState = useRobotStore.getState();
    const fixtureFindings = mechanicalGuideAdapter.analyze({
      parts: storeState.parts,
      connections: storeState.connections,
      electricalConnections: storeState.electricalConnections,
      foundation: storeState.foundation,
      drivetrain: storeState.drivetrain,
      visualProgram: storeState.visualProgram,
    });
    expect(
      fixtureFindings.filter(
        (f) =>
          f.kind === "error" || f.kind === "warning" || f.kind === "suggestion"
      )
    ).toEqual([]);
  });

  it("identifies stability risks: low tipping angle, low driven-wheel load, and lateral imbalance", () => {
    // 1. Tall narrow statically stable robot -> low-static-tipping-angle + high-center-of-mass
    const tallPayload = createStructuralPart(
      "tall-mast",
      "Upper Payload Mast",
      6.0,
      [0, 1.1, 0]
    );
    const tallInput = buildFourWheelRobot({
      halfWheelbaseX: 0.35,
      trackHalfWidthZ: 0.28,
      extraParts: [tallPayload],
      extraConnections: [
        makeMechConnection("att-tall-mast", "foundation-chassis", "tall-mast"),
      ],
    });
    const tallFindings = mechanicalGuideAdapter.analyze(tallInput);
    const tipFinding = tallFindings.find(
      (f) => f.code === "low-static-tipping-angle"
    );
    expect(tipFinding?.kind).toBe("suggestion");
    expect(tipFinding?.category).toBe("Stability");
    expect(tipFinding?.consequence).toBeTruthy();
    expect(tipFinding?.correctiveAction).toBeTruthy();

    const highComFinding = tallFindings.find(
      (f) => f.code === "high-center-of-mass"
    );
    expect(highComFinding?.kind).toBe("warning");
    expect(highComFinding?.category).toBe("Mass & CoM");
    expect(highComFinding?.explanation).toContain("Upper Payload Mast");
    expect(highComFinding?.target?.partId).toBe("tall-mast");

    // 2. Lateral weight imbalance (> 60/40 split) and off-center CoM bias (> 30% half-span)
    const heavySideArm = createStructuralPart(
      "side-arm",
      "Side Weapon Block",
      5.5,
      [0, 0.26, 0.36]
    );
    const asymmetricInput = buildFourWheelRobot({
      extraParts: [heavySideArm],
      extraConnections: [
        makeMechConnection("att-side-arm", "foundation-chassis", "side-arm"),
      ],
    });
    const asymFindings = mechanicalGuideAdapter.analyze(asymmetricInput);
    const lateralFinding = asymFindings.find(
      (f) => f.code === "lateral-weight-imbalance"
    );
    expect(lateralFinding?.kind).toBe("suggestion");
    expect(lateralFinding?.target?.partId).toBe("side-arm");

    const comBiasFinding = asymFindings.find(
      (f) => f.code === "off-center-com-bias"
    );
    expect(comBiasFinding?.kind).toBe("suggestion");
    expect(comBiasFinding?.target?.partId).toBe("side-arm");

    // 3. Low driven-wheel load fraction in 2WD when heavy ballast sits over passive rear wheels
    const rearBallast = createStructuralPart(
      "rear-ballast",
      "Rear Ballast Plate",
      9.0,
      [-0.36, 0.26, 0]
    );
    const lowDrivenInput = buildFourWheelRobot({
      drivetrainType: "differential-2",
      extraParts: [rearBallast],
      extraConnections: [
        makeMechConnection(
          "att-rear-ballast",
          "foundation-chassis",
          "rear-ballast"
        ),
      ],
    });
    const lowDrivenFindings = mechanicalGuideAdapter.analyze(lowDrivenInput);
    const drivenLoadFinding = lowDrivenFindings.find(
      (f) => f.code === "low-driven-wheel-load"
    );
    expect(drivenLoadFinding?.kind).toBe("suggestion");
    expect(drivenLoadFinding?.category).toBe("Stability");
  });

  it("identifies excessive mass for drivetrain and attributes heavy non-drive contributors", () => {
    const heavyArmor = createStructuralPart(
      "armor-slug",
      "Steel Armor Wedge",
      24.0,
      [0, 0.26, 0]
    );
    const overloadedInput = buildFourWheelRobot({
      motorStallTorqueNm: 0.6,
      wheelDiameterM: 0.22,
      extraParts: [heavyArmor],
      extraConnections: [
        makeMechConnection("att-armor-slug", "foundation-chassis", "armor-slug"),
      ],
    });

    const findings = mechanicalGuideAdapter.analyze(overloadedInput);
    const massWarning = findings.find(
      (f) => f.code === "excessive-mass-for-drivetrain"
    );
    expect(massWarning?.kind).toBe("warning");
    expect(massWarning?.category).toBe("Mass & CoM");
    expect(massWarning?.explanation).toContain("Steel Armor Wedge");
    expect(massWarning?.consequence).toBeTruthy();
    expect(massWarning?.correctiveAction).toContain("Steel Armor Wedge");
    expect(massWarning?.target?.partId).toBe("armor-slug");
  });

  it("handles missing component mass honestly without false passed checks or fabricated CoM warnings", () => {
    const unknownMassPlate = createStructuralPart(
      "unknown-plate",
      "Mystery Top Plate",
      undefined,
      [0, 0.9, 0]
    );
    const input = buildFourWheelRobot({
      extraParts: [unknownMassPlate],
      extraConnections: [
        makeMechConnection(
          "att-unknown-plate",
          "foundation-chassis",
          "unknown-plate"
        ),
      ],
    });

    const findings = mechanicalGuideAdapter.analyze(input);
    expect(
      findings.some(
        (f) =>
          f.code === "com-and-mass-partial" &&
          f.verificationStatus === "unverified"
      )
    ).toBe(true);
    expect(findings.some((f) => f.code === "assembly-mass-verified")).toBe(
      false
    );
    expect(findings.some((f) => f.code === "static-stability-verified")).toBe(
      false
    );
    expect(findings.some((f) => f.code === "high-center-of-mass")).toBe(false);
  });

  it("surfaces unassigned mounted wheels and asymmetric wheel diameters without duplicating assembly validation", () => {
    // 4 mounted wheels with 2WD mapping -> 2 mounted drive wheels left unassigned
    const unassignedInput = buildFourWheelRobot({
      drivetrainType: "differential-2",
    });
    const unassignedFindings = mechanicalGuideAdapter.analyze(unassignedInput);
    const unassigned = unassignedFindings.filter(
      (f) => f.code === "unassigned-powered-wheel"
    );
    expect(unassigned).toHaveLength(2);
    expect(unassigned[0]?.category).toBe("Mounting");

    // Asymmetric left vs right wheel diameter
    const asymWheelInput = buildFourWheelRobot({
      leftWheelDiameterM: 0.28,
      rightWheelDiameterM: 0.2,
    });
    const asymFindings = mechanicalGuideAdapter.analyze(asymWheelInput);
    const diameterWarning = asymFindings.find(
      (f) => f.code === "drivetrain-wheel-diameter-asymmetry"
    );
    expect(diameterWarning?.kind).toBe("warning");
    expect(diameterWarning?.category).toBe("Mounting");
    expect(diameterWarning?.consequence).toContain("pull off course");

    // Broken drivetrain does not duplicate drivetrain-invalid across orchestrator
    const brokenInput: EngineeringGuideInput = {
      ...unassignedInput,
      drivetrain: {
        type: "differential-2",
        left: [{ motorId: "missing-motor", wheelId: "w-fl" }],
        right: [{ motorId: "m-fr", wheelId: "w-fr" }],
        mappingCustomized: false,
      },
    };
    const report = analyzeRobotEngineering(brokenInput, {
      adapters: [mechanicalGuideAdapter],
    });
    const drivetrainDiagnostics = report.findings.filter(
      (f) => f.code === "drivetrain-invalid"
    );
    expect(drivetrainDiagnostics).toHaveLength(1);
    expect(
      report.findings.some((f) => f.code === "unassigned-powered-wheel")
    ).toBe(false);
  });

  it("identifies traction-limited push, slow speed, twitchy yaw rate, high yaw inertia, and incomplete specs", () => {
    // 1. High-torque lightweight 4WD -> traction-limited
    const tractionLimitedInput = buildFourWheelRobot({
      motorStallTorqueNm: 2.5,
      motorNoLoadRpm: 120,
    });
    const tractionFindings =
      mechanicalGuideAdapter.analyze(tractionLimitedInput);
    const tractionFinding = tractionFindings.find(
      (f) => f.code === "traction-limited-push-force"
    );
    expect(tractionFinding?.kind).toBe("suggestion");
    expect(tractionFinding?.verificationStatus).toBe("verified");
    expect(tractionFinding?.category).toBe("Performance");

    // 2. Low top speed (< 0.6 m/s): 40 RPM on 0.16 m wheel -> ~0.335 m/s
    const slowInput = buildFourWheelRobot({
      motorNoLoadRpm: 40,
      wheelDiameterM: 0.16,
    });
    expect(
      mechanicalGuideAdapter
        .analyze(slowInput)
        .some(
          (f) => f.code === "low-drivetrain-top-speed" && f.kind === "suggestion"
        )
    ).toBe(true);

    // 3. High yaw rate (> 450 deg/s) and high yaw inertia (narrow track + long barbell weights)
    const frontPod = createStructuralPart("pod-front", "Front Weight Pod", 5.0, [
      0.95, 0.26, 0,
    ]);
    const rearPod = createStructuralPart("pod-rear", "Rear Weight Pod", 5.0, [
      -0.95, 0.26, 0,
    ]);
    const twitchyBarbellInput = buildFourWheelRobot({
      halfWheelbaseX: 0.35,
      trackHalfWidthZ: 0.25,
      motorNoLoadRpm: 420,
      wheelDiameterM: 0.24,
      extraParts: [frontPod, rearPod],
      extraConnections: [
        makeMechConnection("att-pod-front", "foundation-chassis", "pod-front"),
        makeMechConnection("att-pod-rear", "foundation-chassis", "pod-rear"),
      ],
    });
    const twitchyFindings =
      mechanicalGuideAdapter.analyze(twitchyBarbellInput);
    expect(
      twitchyFindings.some(
        (f) => f.code === "excessive-spin-yaw-rate" && f.kind === "suggestion"
      )
    ).toBe(true);
    const inertiaFinding = twitchyFindings.find(
      (f) => f.code === "high-yaw-rotational-inertia"
    );
    expect(inertiaFinding?.kind).toBe("suggestion");
    expect(inertiaFinding?.category).toBe("Performance");
    expect(inertiaFinding?.target?.partId).toBeDefined();

    // 4. Missing motor RPM / torque marks performance incomplete & unverified
    const unspecMotorInput = buildFourWheelRobot({
      motorStallTorqueNm: undefined,
      motorNoLoadRpm: undefined,
    });
    const unspecFindings = mechanicalGuideAdapter.analyze(unspecMotorInput);
    const incompletePerf = unspecFindings.find(
      (f) => f.code === "performance-specs-incomplete"
    );
    expect(incompletePerf?.kind).toBe("info");
    expect(incompletePerf?.verificationStatus).toBe("unverified");
  });
});
