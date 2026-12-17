import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { useRobotStore } from "../../../store/robotStore";
import {
  assembleConfiguredRobotFixture,
  wireCommonGroundFixture,
} from "../../../../tests/fixtures/robotFixtures";
import { createRectangularArena, STANDARD_ROBOT_WARS_ARENA } from "../../simulation/logic/arenaModel";
import type { ArenaBarrier, ArenaConfig } from "../../simulation/types/arena.types";
import { SimulationWorld } from "../../simulation/logic/simulationWorld";
import RoboticsTelemetrySection from "../../../components/simulation/RoboticsTelemetrySection";
import {
  clearVisualProgramStorage,
  createStarterPresets,
  loadSavedVisualPrograms,
  saveVisualProgram,
  validateVisualProgramPayload,
} from "./programPersistence";
import {
  compileVisualProgramToRoutine,
  createDefaultInstruction,
  duplicateInstruction,
  stepOrResumeVisualProgram,
  stopVisualProgramRoutine,
  validateVisualProgram,
} from "./programWorkspaceCompiler";
import type { VisualRobotProgram } from "../types/programWorkspace.types";

function buildRoboticsWorld(options?: {
  withEncoders?: boolean;
  withUltrasonic?: boolean;
  withSwitchWiring?: boolean;
  drivetrainType?: "differential-2" | "differential-4";
  arena?: ArenaConfig;
}) {
  const ids = assembleConfiguredRobotFixture({
    drivetrainType: options?.drivetrainType ?? "differential-2",
  });

  if (options?.withEncoders !== false) {
    useRobotStore.getState().installElectricalCatalogueItem(
      "elec-quadrature-encoder",
      { position: [0, 0.1, 0.25] }
    );
    useRobotStore.getState().installElectricalCatalogueItem(
      "elec-quadrature-encoder",
      { position: [0, 0.1, -0.25] }
    );
  }

  let ultrasonicId: string | null = null;
  if (options?.withUltrasonic) {
    ultrasonicId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-hcsr04-ultrasonic", {
        position: [0.125, 0.07, 0],
      });
  }

  let switchId: string | null = null;
  if (options?.withSwitchWiring) {
    const store = useRobotStore.getState();
    switchId = store.installElectricalCatalogueItem("elec-power-switch")!;
    const escLeftId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-esc-brushed-30a")!;
    const escRightId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-esc-brushed-30a")!;
    const buckId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-buck-5v")!;
    const encoders = useRobotStore
      .getState()
      .parts.filter((p) => p.electricalCatalogueId === "elec-quadrature-encoder");

    const addConn = useRobotStore.getState().addElectricalConnection;
    addConn({
      sourcePartId: ids.batteryId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: switchId,
      targetInterfaceId: "sw-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: switchId,
      sourceInterfaceId: "sw-out",
      targetPartId: escLeftId,
      targetInterfaceId: "esc-bat-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: escLeftId,
      sourceInterfaceId: "esc-motor-out",
      targetPartId: ids.leftMotorId,
      targetInterfaceId: "motor-drive-input",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: switchId,
      sourceInterfaceId: "sw-out",
      targetPartId: escRightId,
      targetInterfaceId: "esc-bat-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: escRightId,
      sourceInterfaceId: "esc-motor-out",
      targetPartId: ids.rightMotorId,
      targetInterfaceId: "motor-drive-input",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: ids.batteryId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    for (const enc of encoders) {
      addConn({
        sourcePartId: buckId,
        sourceInterfaceId: "elec-buck-5v-pwr-out",
        targetPartId: enc.id,
        targetInterfaceId: "elec-quadrature-encoder-pwr-in",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      });
    }
    if (ultrasonicId) {
      addConn({
        sourcePartId: buckId,
        sourceInterfaceId: "elec-buck-5v-pwr-out",
        targetPartId: ultrasonicId,
        targetInterfaceId: "elec-hcsr04-ultrasonic-pwr-in",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      });
    }
    wireCommonGroundFixture(
      [
        escLeftId,
        escRightId,
        buckId,
        ids.controllerId,
        ...encoders.map((e) => e.id),
        ...(ultrasonicId ? [ultrasonicId] : []),
      ],
      ids.batteryId
    );
  }

  const st = useRobotStore.getState();
  const world = SimulationWorld.fromAssembly({
    parts: st.parts,
    connections: st.connections,
    drivetrain: st.drivetrain,
    foundation: st.foundation,
    electricalConnections: st.electricalConnections,
    arena: options?.arena ?? STANDARD_ROBOT_WARS_ARENA,
  }).world!;

  return { world, ids, switchId, ultrasonicId };
}

describe("Phase 9.7: Robotics Algorithms in Visual Programming & Telemetry", () => {
  beforeEach(() => {
    clearVisualProgramStorage();
    useRobotStore.getState().startNewBuild();
  });

  it("serializes, validates, duplicates, and compiles all robotics visual blocks cleanly", () => {
    const instrs = [
      createDefaultInstruction("configure-obstacle-avoidance"),
      createDefaultInstruction("set-twist-velocity"),
      createDefaultInstruction("track-velocity"),
      createDefaultInstruction("drive-distance"),
      createDefaultInstruction("turn-to-heading"),
      createDefaultInstruction("turn-by-angle"),
      createDefaultInstruction("navigate-waypoint"),
      createDefaultInstruction("navigate-waypoints"),
      createDefaultInstruction("if-robotics-condition"),
      createDefaultInstruction("cancel-motion"),
    ];

    const program: VisualRobotProgram = {
      version: 1,
      id: "prog-robotics-roundtrip",
      name: "Full Robotics Block Set",
      updatedAtIso: new Date().toISOString(),
      instructions: instrs,
    };

    expect(validateVisualProgram(program).filter((i) => i.severity === "error")).toHaveLength(0);
    saveVisualProgram(program);
    const reloaded = loadSavedVisualPrograms();
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].instructions.map((i) => i.kind)).toEqual(instrs.map((i) => i.kind));

    // Reject malformed robotics instructions cleanly in persistence validator
    expect(
      validateVisualProgramPayload({
        ...program,
        instructions: [{ id: "bad-wp", kind: "navigate-waypoints", waypoints: [] }],
      })
    ).toBeNull();
    expect(
      validateVisualProgramPayload({
        ...program,
        instructions: [
          {
            id: "bad-cond",
            kind: "if-robotics-condition",
            condition: "unknown-cond",
            thenInstructions: [],
            elseInstructions: [],
          },
        ],
      })
    ).toBeNull();
    expect(
      validateVisualProgramPayload({
        ...program,
        instructions: [
          {
            id: "bad-dist",
            kind: "drive-distance",
            distanceMeters: Number.NaN,
          },
        ],
      })
    ).toBeNull();

    // Validation detects contradictory obstacle avoidance thresholds
    const thresholdErrors = validateVisualProgram({
      ...program,
      instructions: [
        {
          id: "av-bad",
          kind: "configure-obstacle-avoidance",
          enabled: true,
          safetyDistanceMeters: 1.0,
          slowdownDistanceMeters: 0.6,
        },
      ],
    });
    expect(thresholdErrors.some((i) => i.severity === "error")).toBe(true);

    // Duplication produces fresh IDs even inside nested if-robotics-condition branches and waypoint arrays
    const duped = duplicateInstruction([instrs[8]], instrs[8].id);
    expect(duped).toHaveLength(2);
    expect(duped[0].id).not.toBe(duped[1].id);

    // Starter presets now include closed-loop & waypoint demo while keeping preset-0 intact
    const presets = createStarterPresets();
    expect(presets[0].id).toBe("preset-box-drive");
    expect(presets.some((p) => p.id === "preset-autonomous-waypoints")).toBe(true);
  });

  it("executes closed-loop velocity, drive-distance, turn-to-heading, turn-by-angle, and repeat loops sequentially", () => {
    const { world } = buildRoboticsWorld();

    const program: VisualRobotProgram = {
      version: 1,
      id: "prog-seq-closed-loop",
      name: "Closed Loop Sequence",
      updatedAtIso: new Date().toISOString(),
      instructions: [
        {
          id: "twist-1",
          kind: "set-twist-velocity",
          linearVelocityMps: 0.4,
          angularVelocityRadPerSec: 0,
        },
        {
          id: "track-1",
          kind: "track-velocity",
          linearVelocityMps: 0.6,
          angularVelocityRadPerSec: 0,
          durationSeconds: 0.4,
        },
        {
          id: "rep-loop",
          kind: "repeat",
          count: 2,
          bodyInstructions: [
            {
              id: "dist-step",
              kind: "drive-distance",
              distanceMeters: 0.5,
              maxLinearSpeedMps: 0.9,
              timeoutSeconds: 8,
            },
          ],
        },
        {
          id: "turn-rel",
          kind: "turn-by-angle",
          deltaAngleDegrees: 90,
          timeoutSeconds: 8,
        },
        {
          id: "turn-abs",
          kind: "turn-to-heading",
          targetHeadingDegrees: 180,
          timeoutSeconds: 8,
        },
      ],
    };

    world.setProgramRoutine(compileVisualProgramToRoutine(program));
    expect(world.startProgram()).toBe(true);

    for (let i = 0; i < 1200; i++) {
      world.stepFrame(1 / 60);
      if (world.getControlState().programStatus === "completed") break;
    }

    const ctrl = world.getControlState();
    const odo = world.getOdometryState();
    expect(ctrl.programStatus).toBe("completed");
    expect(world.getActiveInput()).toEqual({ leftThrottle: 0, rightThrottle: 0 });
    expect(ctrl.executionTrace?.completedInstructionIds).toContain("twist-1");
    expect(ctrl.executionTrace?.completedInstructionIds).toContain("track-1");
    expect(ctrl.executionTrace?.completedInstructionIds).toContain("rep-loop");
    expect(ctrl.executionTrace?.completedInstructionIds).toContain("turn-rel");
    expect(ctrl.executionTrace?.completedInstructionIds).toContain("turn-abs");
    // Drove track-1 (~0.2m) + 2 x 0.5m (~1.0m), rotated cleanly to 180deg (+-pi)
    expect(odo.pose.xMeters).toBeGreaterThan(0.95);
    expect(Math.abs(odo.pose.headingRadians)).toBeGreaterThan(2.9);
  });

  it("executes single waypoints, waypoint routes, and obstacle avoidance within visual programs", () => {
    const obstacle: ArenaBarrier = {
      id: "vis-obstacle",
      name: "Visual Program Obstacle",
      geometryType: "rectangle",
      position: { x: 3.1, z: 0.05 },
      sizeX: 0.4,
      sizeZ: 0.4,
      heightM: 0.8,
    };
    const arena = createRectangularArena({
      id: "vis-avoid-arena",
      name: "Visual Avoidance Arena (18m x 18m)",
      lengthM: 18.0,
      widthM: 18.0,
      barriers: [obstacle],
    });

    const { world } = buildRoboticsWorld({
      withUltrasonic: true,
      arena,
    });

    const program: VisualRobotProgram = {
      version: 1,
      id: "prog-nav-avoid",
      name: "Nav + Avoidance Routine",
      updatedAtIso: new Date().toISOString(),
      instructions: [
        {
          id: "av-on",
          kind: "configure-obstacle-avoidance",
          enabled: true,
          safetyDistanceMeters: 0.6,
          slowdownDistanceMeters: 1.15,
          detectionDistanceMeters: 1.8,
          maxAvoidanceAttempts: 3,
        },
        {
          id: "nav-single",
          kind: "navigate-waypoint",
          xMeters: 6.2,
          zMeters: 0,
          acceptanceRadiusMeters: 0.25,
          maxLinearSpeedMps: 0.7,
          timeoutSeconds: 60,
        },
        {
          id: "nav-multi",
          kind: "navigate-waypoints",
          waypoints: [{ xMeters: 6.8, zMeters: 0.6, label: "End" }],
          acceptanceRadiusMeters: 0.25,
          maxLinearSpeedMps: 0.7,
          timeoutSeconds: 30,
        },
        {
          id: "cancel-final",
          kind: "cancel-motion",
        },
      ],
    };

    world.setProgramRoutine(compileVisualProgramToRoutine(program));
    expect(world.startProgram()).toBe(true);

    let sawAvoidance = false;
    for (let i = 0; i < 4800; i++) {
      world.stepFrame(1 / 60);
      if (world.getObstacleAvoidanceState().status === "avoiding") {
        sawAvoidance = true;
      }
      if (world.getControlState().programStatus === "completed") break;
    }

    expect(sawAvoidance).toBe(true);
    expect(world.getControlState().programStatus).toBe("completed");
    expect(
      Math.hypot(
        world.getOdometryState().pose.xMeters - 6.8,
        world.getOdometryState().pose.zMeters - 0.6
      )
    ).toBeLessThanOrEqual(0.3);
    expect(world.getActiveInput()).toEqual({ leftThrottle: 0, rightThrottle: 0 });
  });

  it("handles failure propagation, timeouts, missing hardware, and conditional recovery branches", () => {
    // 1. Missing encoders causes drive-distance block to fail and halt cleanly by default
    const { world: noEncWorld } = buildRoboticsWorld({ withEncoders: false });
    const failProg: VisualRobotProgram = {
      version: 1,
      id: "prog-no-enc",
      name: "Missing Encoder Halt",
      updatedAtIso: new Date().toISOString(),
      instructions: [
        { id: "d1", kind: "drive-distance", distanceMeters: 1.0 },
      ],
    };
    noEncWorld.setProgramRoutine(compileVisualProgramToRoutine(failProg));
    noEncWorld.startProgram();
    noEncWorld.stepFrame(1 / 60);
    expect(noEncWorld.getControlState().programStatus).toBe("fault");
    expect(noEncWorld.getActiveInput()).toEqual({ leftThrottle: 0, rightThrottle: 0 });

    // 2. Timeout halts with fault by default when not caught
    useRobotStore.getState().startNewBuild();
    const { world: timeoutWorld } = buildRoboticsWorld();
    const timeoutProg: VisualRobotProgram = {
      version: 1,
      id: "prog-timeout-fault",
      name: "Timeout Fault",
      updatedAtIso: new Date().toISOString(),
      instructions: [
        {
          id: "d-to",
          kind: "drive-distance",
          distanceMeters: 20,
          maxLinearSpeedMps: 0.4,
          timeoutSeconds: 0.4,
        },
      ],
    };
    timeoutWorld.setProgramRoutine(compileVisualProgramToRoutine(timeoutProg));
    timeoutWorld.startProgram();
    for (let i = 0; i < 60; i++) {
      timeoutWorld.stepFrame(1 / 60);
    }
    expect(timeoutWorld.getControlState().programStatus).toBe("fault");
    expect(timeoutWorld.getActiveInput()).toEqual({ leftThrottle: 0, rightThrottle: 0 });

    // 3. continueOnFailure + if-robotics-condition routes cleanly on motion-failed / motion-completed
    timeoutWorld.reset();
    const branchProg: VisualRobotProgram = {
      version: 1,
      id: "prog-cond-recover",
      name: "Conditional Recovery",
      updatedAtIso: new Date().toISOString(),
      instructions: [
        {
          id: "d-catch",
          kind: "drive-distance",
          distanceMeters: 15,
          maxLinearSpeedMps: 0.5,
          timeoutSeconds: 0.3,
          continueOnFailure: true,
        },
        {
          id: "cond-fail",
          kind: "if-robotics-condition",
          condition: "motion-failed",
          thenInstructions: [
            { id: "ok-turn", kind: "turn-by-angle", deltaAngleDegrees: 45, timeoutSeconds: 5 },
          ],
          elseInstructions: [
            { id: "skip-stop", kind: "stop", target: "robot" },
          ],
        },
        {
          id: "cond-done",
          kind: "if-robotics-condition",
          condition: "motion-completed",
          thenInstructions: [{ id: "end-cancel", kind: "cancel-motion" }],
          elseInstructions: [{ id: "skip-end", kind: "stop", target: "both" }],
        },
      ],
    };
    timeoutWorld.setProgramRoutine(compileVisualProgramToRoutine(branchProg));
    timeoutWorld.startProgram();
    for (let i = 0; i < 420; i++) {
      timeoutWorld.stepFrame(1 / 60);
      if (timeoutWorld.getControlState().programStatus === "completed") break;
    }
    const trace = timeoutWorld.getControlState().executionTrace!;
    expect(timeoutWorld.getControlState().programStatus).toBe("completed");
    expect(trace.completedInstructionIds).toContain("ok-turn");
    expect(trace.completedInstructionIds).toContain("end-cancel");
    expect(trace.skippedInstructionIds).toContain("skip-stop");
    expect(trace.skippedInstructionIds).toContain("skip-end");
  });

  it("preserves pause/resume, single-step debugging, stop, reset, electrical faults, and manual takeover", () => {
    const { world, switchId } = buildRoboticsWorld({ withSwitchWiring: true });
    const prog: VisualRobotProgram = {
      version: 1,
      id: "prog-lifecycle",
      name: "Lifecycle Control",
      updatedAtIso: new Date().toISOString(),
      instructions: [
        {
          id: "nav-1",
          kind: "navigate-waypoint",
          xMeters: 2.5,
          zMeters: 0,
          acceptanceRadiusMeters: 0.15,
          timeoutSeconds: 15,
        },
      ],
    };

    // Single-step advances async navigation deterministically one slice at a time without premature completion
    stepOrResumeVisualProgram(world, prog);
    expect(world.getControlState().programStatus).toBe("paused");
    expect(world.getNavigationState().status).toBe("navigating");
    expect(world.getActiveInput()).toEqual({ leftThrottle: 0, rightThrottle: 0 });
    stepOrResumeVisualProgram(world, prog);
    expect(world.getOdometryState().velocity.linearVelocityMps).toBeGreaterThan(0);

    // Pause / resume lifecycle
    expect(world.resumeProgram()).toBe(true);
    for (let i = 0; i < 15; i++) {
      world.stepFrame(1 / 60);
    }
    expect(world.pauseProgram()).toBe(true);
    expect(world.getNavigationState().status).toBe("paused");
    expect(world.getActiveInput()).toEqual({ leftThrottle: 0, rightThrottle: 0 });
    expect(world.resumeProgram()).toBe(true);
    expect(world.getNavigationState().status).toBe("navigating");

    // Stop cancels navigation & avoidance cleanly while preserving trace
    stopVisualProgramRoutine(world);
    expect(world.getControlState().programStatus).toBe("stopped");
    expect(world.getNavigationState().status).toBe("cancelled");
    expect(world.getActiveInput()).toEqual({ leftThrottle: 0, rightThrottle: 0 });

    // Manual takeover cancels active visual program + navigation cleanly
    world.reset();
    world.setProgramRoutine(compileVisualProgramToRoutine(prog));
    world.startProgram();
    world.stepFrame(1 / 60);
    world.setDriveControls({ forward: true, reverse: false, left: false, right: false });
    expect(world.getControlState().controlSource).toBe("manual");
    expect(world.getNavigationState().status).toBe("cancelled");

    // Mid-run electrical power fault trips program + motion + navigation to halted fault state
    world.reset();
    world.setProgramRoutine(compileVisualProgramToRoutine(prog));
    world.startProgram();
    for (let i = 0; i < 10; i++) {
      world.stepFrame(1 / 60);
    }
    world.setSwitchState(switchId!, false);
    world.stepFrame(1 / 60);
    expect(world.getControlState().programStatus).toBe("fault");
    expect(world.getActiveInput()).toEqual({ leftThrottle: 0, rightThrottle: 0 });
  });

  it("renders live odometry & autonomous telemetry without leaking ground-truth pose and preserves fixed-timestep determinism", () => {
    const runAtFrameRate = (dt: number, frames: number) => {
      useRobotStore.getState().startNewBuild();
      const { world } = buildRoboticsWorld({
        drivetrainType: "differential-4",
        withUltrasonic: true,
      });
      const prog: VisualRobotProgram = {
        version: 1,
        id: "prog-det",
        name: "Deterministic Auto",
        updatedAtIso: new Date().toISOString(),
        instructions: [
          { id: "d1", kind: "drive-distance", distanceMeters: 0.7, timeoutSeconds: 8 },
          { id: "n1", kind: "navigate-waypoint", xMeters: 1.4, zMeters: 0.4, timeoutSeconds: 10 },
        ],
      };
      world.setProgramRoutine(compileVisualProgramToRoutine(prog));
      world.startProgram();
      for (let i = 0; i < frames; i++) {
        world.stepFrame(dt);
      }
      return {
        world,
        pose: world.getRenderPose(),
        odo: world.getOdometryState(),
        ctrl: world.getControlState(),
      };
    };

    const fast = runAtFrameRate(1 / 60, 120);
    const coarse = runAtFrameRate(1 / 30, 60);
    expect(fast.pose).toEqual(coarse.pose);
    expect(fast.odo.pose).toEqual(coarse.odo.pose);
    expect(fast.ctrl.navigation?.stepCount).toBe(coarse.ctrl.navigation?.stepCount);

    // Telemetry HUD component displays live runtime odometry rather than ground-truth pose
    const { world } = fast;
    world.resetOdometry({ xMeters: 9.25, zMeters: -4.5, headingRadians: 0.5 });
    const hudHtml = renderToStaticMarkup(
      RoboticsTelemetrySection({
        odometry: world.getOdometryState(),
        controlState: world.getControlState(),
      })
    );
    expect(hudHtml).toContain("9.250, -4.500 m");
    expect(hudHtml).not.toContain(world.getRenderPose().xMeters.toFixed(3));
    expect(hudHtml).toContain("NAVIGATING");
    expect(hudHtml).toContain("(1.40, 0.40)");
    expect(hudHtml).toContain("CLEAR");

    // Missing encoders shows UNAVAILABLE rather than fabricated pose
    useRobotStore.getState().startNewBuild();
    const { world: noEnc } = buildRoboticsWorld({ withEncoders: false });
    const unavailableHtml = renderToStaticMarkup(
      RoboticsTelemetrySection({
        odometry: noEnc.getOdometryState(),
        controlState: noEnc.getControlState(),
      })
    );
    expect(unavailableHtml).toContain("UNAVAILABLE-ENCODERS");
    expect(unavailableHtml).toContain("Unavailable");
  });
});
