import { describe, expect, it, vi, afterEach } from "vitest";
import { buildWholeRobotEngineeringContext } from "../engineeringIntelligenceApi";
import {
  analyzeRobotEngineering,
  buildFindingDeduplicationKey,
  electricalGuideAdapter,
  mechanicalGuideAdapter,
  normalizeEngineeringFinding,
  normalizeSemanticCheckId,
  programmingGuideAdapter,
  simulationGuideAdapter,
  type EngineeringGuideInput,
} from "../../engineering-guide/engineeringGuideApi";
import { assembleConfiguredRobotFixture } from "../../../../tests/fixtures/robotFixtures";
import { createEmptyVisualProgram } from "../../programming/programmingApi";
import * as assemblyValidationModule from "../../robot-builder/logic/assemblyValidation";
import * as drivetrainModule from "../../robot-builder/logic/drivetrain";
import * as massResolversModule from "../../robot-builder/logic/massResolvers";
import * as robotInertiaModule from "../../robot-builder/logic/robotInertia";
import * as robotKinematicsModule from "../../robot-builder/logic/robotKinematics";
import * as robotStabilityModule from "../../robot-builder/logic/robotStability";
import { resolvePartMountingInterfaces } from "../../robot-builder/logic/mountingInterfaces";
import type { RobotConnection, RobotPart } from "../../robot-builder/types/robot.types";
import * as electricalValidationModule from "../../electrical/logic/electricalValidation";
import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import * as sensorResolverModule from "../../programming/logic/sensorResolver";
import * as simulationConfigCompilerModule from "../../simulation/logic/simulationConfigCompiler";
import { useRobotStore } from "../../../store/robotStore";

function getStoreGuideInput(): EngineeringGuideInput {
  const s = useRobotStore.getState();
  return {
    parts: s.parts,
    connections: s.connections,
    electricalConnections: s.electricalConnections,
    foundation: s.foundation,
    drivetrain: s.drivetrain,
    visualProgram: s.visualProgram,
    selectedArenaId: s.selectedArenaId,
    stage: s.stage,
    projectRevision: s.projectRevision,
  };
}

function makeElectricalPart(
  id: string,
  electricalCatalogueId: string,
  name: string,
  type: RobotPart["type"]
): RobotPart {
  return {
    id,
    name,
    type,
    position: [0, 0.05, 0],
    rotation: [0, 0, 0],
    size: [0.06, 0.03, 0.04],
    mass: 0.08,
    massKg: 0.08,
    color: "#38bdf8",
    electricalCatalogueId,
  };
}

describe("Engineering Intelligence M1 — Deduplication & Shared Whole-Robot Context", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1. does not emit duplicate warnings for a motor mounting issue while keeping separate motors distinct", () => {
    assembleConfiguredRobotFixture({
      wireEscAndMotors: false,
      addUltrasonic: false,
    });
    const base = getStoreGuideInput();
    const foundationPart = base.parts.find((p) => p.id === "foundation-chassis")!;
    const chassisInterfaces = resolvePartMountingInterfaces(
      foundationPart,
      base.foundation
    );
    const nonLegacyMount =
      chassisInterfaces.find(
        (iface) =>
          iface.id !== "foundation-zone" &&
          iface.id !== "foundation-chassis" &&
          (iface.kind === "foundation-rail" || iface.kind === "bracket-face")
      ) ?? chassisInterfaces[0];

    const motors = base.parts.filter((p) => p.type === "Motor");
    expect(motors.length).toBeGreaterThanOrEqual(2);
    const [leftMotor, rightMotor] = motors;

    // Rotate BOTH motors fore/aft so motor-shaft-orientation triggers AND mount them
    // via a non-legacy interface so evaluateComponentAttachmentCompatibility runs too.
    const parts: RobotPart[] = base.parts.map((part) => {
      if (part.id === leftMotor.id || part.id === rightMotor.id) {
        return {
          ...part,
          rotation: [0, 0, 0],
        };
      }
      return part;
    });

    const connections: RobotConnection[] = base.connections.map((conn) => {
      const childId = conn.childId ?? conn.targetId;
      if (childId === leftMotor.id || childId === rightMotor.id) {
        return {
          ...conn,
          parentMountPointId: nonLegacyMount.id,
          childMountPointId:
            resolvePartMountingInterfaces(
              parts.find((p) => p.id === childId)!,
              base.foundation
            )[0]?.id ?? conn.childMountPointId,
        };
      }
      return conn;
    });

    const report = analyzeRobotEngineering({
      ...base,
      parts,
      connections,
    });

    const leftMountFindings = report.findings.filter(
      (f) =>
        f.target?.partId === leftMotor.id &&
        (f.code === "motor-mount-issue" || f.code === "incompatible-interface") &&
        (f.sourceId?.includes("motor-shaft-orientation") ||
          f.explanation.toLowerCase().includes("perpendicular to +x heading") ||
          f.explanation.toLowerCase().includes("shaft points fore/aft"))
    );
    const rightMountFindings = report.findings.filter(
      (f) =>
        f.target?.partId === rightMotor.id &&
        (f.code === "motor-mount-issue" || f.code === "incompatible-interface") &&
        (f.sourceId?.includes("motor-shaft-orientation") ||
          f.explanation.toLowerCase().includes("perpendicular to +x heading") ||
          f.explanation.toLowerCase().includes("shaft points fore/aft"))
    );

    expect(leftMountFindings).toHaveLength(1);
    expect(leftMountFindings[0].code).toBe("motor-mount-issue");
    expect(rightMountFindings).toHaveLength(1);
    expect(rightMountFindings[0].code).toBe("motor-mount-issue");
  });

  it("2. does not produce overlapping single-consumer overcurrent warnings while preserving multi-consumer rail overload", () => {
    const prov = { method: "user-supplied" } as const;
    const reg = makeElectricalPart("reg-1", "elec-reg-7805", "5V L7805", "Controller");
    const servoA = makeElectricalPart("servo-a", "elec-servo-actuator", "Heavy Servo A", "Motor");
    const bat = makeElectricalPart("bat-1", "elec-lipo-3s", "3S LiPo", "Battery");
    const servoB = makeElectricalPart("servo-b", "elec-servo-actuator", "Heavy Servo B", "Motor");

    // 7805 rated 1.0A continuous; single Standard Servo (2.0A peak / >1.0A) triggers current warning
    const singleConsumerConns: ElectricalConnection[] = [
      {
        id: "e-bat-reg",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-power-out",
        sourcePinId: "pin-bat-pos",
        targetPartId: reg.id,
        targetInterfaceId: "elec-reg-7805-pwr-in",
        targetPinId: "elec-reg-7805-vin-pin",
        connectionType: "power",
        provenance: prov,
      },
      {
        id: "g-bat-reg",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "pin-bat-neg",
        targetPartId: reg.id,
        targetInterfaceId: "elec-reg-7805-gnd",
        targetPinId: "elec-reg-7805-gnd-pin",
        connectionType: "ground",
        provenance: prov,
      },
      {
        id: "e-reg-servo-a",
        sourcePartId: reg.id,
        sourceInterfaceId: "elec-reg-7805-pwr-out",
        sourcePinId: "elec-reg-7805-vout-pin",
        targetPartId: servoA.id,
        targetInterfaceId: "servo-pwr-in",
        targetPinId: "servo-vcc",
        connectionType: "power",
        provenance: prov,
      },
      {
        id: "g-bat-servo-a",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "pin-bat-neg",
        targetPartId: servoA.id,
        targetInterfaceId: "servo-gnd",
        targetPinId: "servo-gnd-pin",
        connectionType: "ground",
        provenance: prov,
      },
    ];

    const singleReport = electricalValidationModule.validateElectricalAssembly({
      parts: [bat, reg, servoA],
      electricalConnections: singleConsumerConns,
    });

    const singleOvercurrentDiags = singleReport.diagnostics.filter(
      (d) =>
        d.partId === reg.id &&
        (d.code === "current-limit-exceeded" ||
          d.code === "regulator-overload" ||
          d.code === "rail-current-exceeded")
    );
    expect(singleOvercurrentDiags).toHaveLength(1);
    expect(singleOvercurrentDiags[0].code).toBe("current-limit-exceeded");

    // Reversed edge endpoints must still normalize source->load and not double-report
    const reversedSingleConns: ElectricalConnection[] = singleConsumerConns.map((c) =>
      c.id === "e-reg-servo-a"
        ? {
            ...c,
            sourcePartId: c.targetPartId,
            sourceInterfaceId: c.targetInterfaceId,
            sourcePinId: c.targetPinId,
            targetPartId: c.sourcePartId,
            targetInterfaceId: c.sourceInterfaceId,
            targetPinId: c.sourcePinId,
          }
        : c
    );
    const reversedReport = electricalValidationModule.validateElectricalAssembly({
      parts: [bat, reg, servoA],
      electricalConnections: reversedSingleConns,
    });
    const reversedOvercurrentDiags = reversedReport.diagnostics.filter(
      (d) =>
        d.partId === reg.id &&
        (d.code === "current-limit-exceeded" ||
          d.code === "regulator-overload" ||
          d.code === "rail-current-exceeded")
    );
    expect(reversedOvercurrentDiags).toHaveLength(1);
    expect(reversedOvercurrentDiags[0].code).toBe("current-limit-exceeded");

    const servoC = makeElectricalPart("servo-c", "elec-servo-actuator", "Heavy Servo C", "Motor");

    // Multi-consumer rail (3 x 0.35A nominal = 1.05A > 1.0A continuous limit) preserves regulator-overload
    const multiConns: ElectricalConnection[] = [
      ...singleConsumerConns,
      {
        id: "e-reg-servo-b",
        sourcePartId: reg.id,
        sourceInterfaceId: "elec-reg-7805-pwr-out",
        sourcePinId: "elec-reg-7805-vout-pin",
        targetPartId: servoB.id,
        targetInterfaceId: "servo-pwr-in",
        targetPinId: "servo-vcc",
        connectionType: "power",
        provenance: prov,
      },
      {
        id: "g-bat-servo-b",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "pin-bat-neg",
        targetPartId: servoB.id,
        targetInterfaceId: "servo-gnd",
        targetPinId: "servo-gnd-pin",
        connectionType: "ground",
        provenance: prov,
      },
      {
        id: "e-reg-servo-c",
        sourcePartId: reg.id,
        sourceInterfaceId: "elec-reg-7805-pwr-out",
        sourcePinId: "elec-reg-7805-vout-pin",
        targetPartId: servoC.id,
        targetInterfaceId: "servo-pwr-in",
        targetPinId: "servo-vcc",
        connectionType: "power",
        provenance: prov,
      },
      {
        id: "g-bat-servo-c",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "pin-bat-neg",
        targetPartId: servoC.id,
        targetInterfaceId: "servo-gnd",
        targetPinId: "servo-gnd-pin",
        connectionType: "ground",
        provenance: prov,
      },
    ];

    const multiReport = electricalValidationModule.validateElectricalAssembly({
      parts: [bat, reg, servoA, servoB, servoC],
      electricalConnections: multiConns,
    });
    expect(
      multiReport.diagnostics.some(
        (d) => d.partId === reg.id && d.code === "regulator-overload"
      )
    ).toBe(true);
  });

  it("3. normalizes semantic check IDs without collapsing distinct checks or separate components", () => {
    const mountDirect = normalizeEngineeringFinding({
      id: "mech:motor-shaft-orientation-motor-left",
      sourceId: "motor-shaft-orientation-motor-left",
      code: "motor-mount-issue",
      domain: "mechanical",
      kind: "warning",
      verificationStatus: "verified",
      title: "Motor mounting check",
      explanation: "Shaft points fore/aft.",
      target: { partId: "motor-left", relatedPartId: "chassis-1" },
    });
    const mountCompat = normalizeEngineeringFinding({
      id: "mech:compat-warn-conn-1-motor-shaft-orientation",
      sourceId: "compat-warn-conn-1-motor-shaft-orientation",
      code: "motor-mount-issue",
      domain: "mechanical",
      kind: "warning",
      verificationStatus: "verified",
      title: "Attachment fit advisory",
      explanation: "Motor: Shaft points fore/aft.",
      target: { partId: "motor-left", relatedPartId: "chassis-1" },
    });

    expect(normalizeSemanticCheckId(mountDirect)).toBe("motor-shaft-orientation");
    expect(normalizeSemanticCheckId(mountCompat)).toBe("motor-shaft-orientation");
    expect(buildFindingDeduplicationKey(mountDirect)).toBe(
      buildFindingDeduplicationKey(mountCompat)
    );

    const differentCheckSamePart = normalizeEngineeringFinding({
      id: "mech:dimension-fit-check-motor-left",
      sourceId: "compat-warn-conn-1-dimension-fit-check",
      code: "incompatible-interface",
      domain: "mechanical",
      kind: "warning",
      verificationStatus: "verified",
      title: "Attachment fit advisory",
      explanation: "Exceeds support span.",
      target: { partId: "motor-left", relatedPartId: "chassis-1" },
    });
    const payloadCheckSamePart = normalizeEngineeringFinding({
      id: "mech:payload-check-motor-left",
      sourceId: "compat-warn-conn-1-payload-check",
      code: "incompatible-interface",
      domain: "mechanical",
      kind: "warning",
      verificationStatus: "verified",
      title: "Attachment fit advisory",
      explanation: "Exceeds payload limit.",
      target: { partId: "motor-left", relatedPartId: "chassis-1" },
    });

    expect(buildFindingDeduplicationKey(differentCheckSamePart)).not.toBe(
      buildFindingDeduplicationKey(payloadCheckSamePart)
    );

    const sameCheckOtherPart = normalizeEngineeringFinding({
      ...mountDirect,
      id: "mech:motor-shaft-orientation-motor-right",
      sourceId: "motor-shaft-orientation-motor-right",
      target: { partId: "motor-right", relatedPartId: "chassis-1" },
    });

    expect(buildFindingDeduplicationKey(mountDirect)).not.toBe(
      buildFindingDeduplicationKey(sameCheckOtherPart)
    );
  });

  it("4. buildWholeRobotEngineeringContext reuses canonical domain outputs and matches standalone adapter findings", () => {
    const program = {
      ...createEmptyVisualProgram("M1 Parity Check"),
      instructions: [
        {
          id: "instr-drive",
          kind: "drive" as const,
          direction: "forward" as const,
          power: 0.7,
          durationSeconds: 1.5,
        },
      ],
    };

    assembleConfiguredRobotFixture({
      wireEscAndMotors: true,
      addUltrasonic: true,
      savedProgram: program,
    });
    const input = getStoreGuideInput();

    const fixedNow = () => "2026-12-03T12:00:00.000Z";
    const baselineReport = analyzeRobotEngineering(input, {
      adapters: [
        {
          id: "standalone-mech",
          domain: "mechanical",
          analyze: (raw) =>
            mechanicalGuideAdapter.analyze({
              ...raw,
              precomputedSnapshot: undefined,
            }),
        },
        {
          id: "standalone-elec",
          domain: "electrical",
          analyze: (raw) =>
            electricalGuideAdapter.analyze({
              ...raw,
              precomputedSnapshot: undefined,
            }),
        },
        {
          id: "standalone-prog",
          domain: "programming",
          analyze: (raw) =>
            programmingGuideAdapter.analyze({
              ...raw,
              precomputedSnapshot: undefined,
            }),
        },
        {
          id: "standalone-sim",
          domain: "simulation",
          analyze: (raw) =>
            simulationGuideAdapter.analyze({
              ...raw,
              precomputedSnapshot: undefined,
            }),
        },
      ],
      now: fixedNow,
    });

    const context = buildWholeRobotEngineeringContext(input, { now: fixedNow });
    expect(context.assemblyReport.electricalReport).toBe(context.electricalReport);
    expect(context.powerAnalysis).toEqual(context.electricalReport.powerAnalysis ?? null);
    expect(context.massResolution.totalMassKg).toBeGreaterThan(0);
    expect(context.stabilityProfile.centerOfMass).toBeDefined();
    expect(context.performanceProfile).toBeDefined();
    expect(context.inertiaProfile).toBeDefined();
    expect(context.sensors.length).toBeGreaterThan(0);
    expect(context.simulationCompilation.success).toBe(true);
    expect(context.stateFingerprint.length).toBeGreaterThan(10);
    expect(context.verificationSummary).toBeDefined();

    const sharedReport = analyzeRobotEngineering(context.input, { now: fixedNow });
    expect(sharedReport.overallStatus).toBe(baselineReport.overallStatus);
    expect(sharedReport.counts).toEqual(baselineReport.counts);
    expect(sharedReport.findings).toEqual(baselineReport.findings);
  });

  it("5. executes each canonical calculation at most once when sharing context or running analyzeRobotEngineering", () => {
    const program = {
      ...createEmptyVisualProgram("M1 Spy Count Check"),
      instructions: [
        {
          id: "instr-drive",
          kind: "drive" as const,
          direction: "forward" as const,
          power: 0.7,
          durationSeconds: 1.0,
        },
      ],
    };

    assembleConfiguredRobotFixture({
      wireEscAndMotors: true,
      addUltrasonic: true,
      savedProgram: program,
    });
    const input = getStoreGuideInput();

    const assemblySpy = vi.spyOn(assemblyValidationModule, "validateRobotAssembly");
    const electricalSpy = vi.spyOn(
      electricalValidationModule,
      "validateElectricalAssembly"
    );
    const massSpy = vi.spyOn(massResolversModule, "resolveAssemblyMass");
    const stabilitySpy = vi.spyOn(
      robotStabilityModule,
      "compileRobotStabilityProfile"
    );
    const perfSpy = vi.spyOn(
      robotKinematicsModule,
      "compileRobotPerformanceProfile"
    );
    const inertiaSpy = vi.spyOn(robotInertiaModule, "compileRobotInertiaProfile");
    const drivetrainSpy = vi.spyOn(drivetrainModule, "validateDrivetrain");
    const poweredWheelsSpy = vi.spyOn(
      drivetrainModule,
      "getPoweredWheelAssemblies"
    );
    const sensorsSpy = vi.spyOn(sensorResolverModule, "resolveRobotSensors");
    const simConfigSpy = vi.spyOn(
      simulationConfigCompilerModule,
      "compileSimulationConfig"
    );

    const context = buildWholeRobotEngineeringContext(input);
    analyzeRobotEngineering(context.input);

    expect(assemblySpy).toHaveBeenCalledTimes(1);
    expect(electricalSpy).toHaveBeenCalledTimes(1);
    expect(massSpy).toHaveBeenCalledTimes(1);
    expect(stabilitySpy).toHaveBeenCalledTimes(1);
    expect(perfSpy).toHaveBeenCalledTimes(1);
    expect(inertiaSpy).toHaveBeenCalledTimes(1);
    expect(drivetrainSpy).toHaveBeenCalledTimes(1);
    expect(poweredWheelsSpy).toHaveBeenCalledTimes(1);
    expect(sensorsSpy).toHaveBeenCalledTimes(1);
    expect(simConfigSpy).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();

    analyzeRobotEngineering(input);
    expect(assemblySpy).toHaveBeenCalledTimes(1);
    expect(electricalSpy).toHaveBeenCalledTimes(1);
    expect(massSpy).toHaveBeenCalledTimes(1);
    expect(stabilitySpy).toHaveBeenCalledTimes(1);
    expect(perfSpy).toHaveBeenCalledTimes(1);
    expect(inertiaSpy).toHaveBeenCalledTimes(1);
    expect(drivetrainSpy).toHaveBeenCalledTimes(1);
    expect(poweredWheelsSpy).toHaveBeenCalledTimes(1);
    expect(sensorsSpy).toHaveBeenCalledTimes(1);
    expect(simConfigSpy).toHaveBeenCalledTimes(1);
  });

  it("surfaces solderless breadboard rail-current-exceeded through buildWholeRobotEngineeringContext", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.confirmFoundation();
    store.installBattery("compact-lipo");
    const bbId = store.installHardwareComponent("elec-breadboard-400")!;
    const servoA = store.installHardwareComponent("elec-servo-actuator")!;
    const servoB = store.installHardwareComponent("elec-servo-actuator")!;
    const servoC = store.installHardwareComponent("elec-servo-actuator")!;
    const batId = useRobotStore
      .getState()
      .parts.find((p) => p.type === "Battery")!.id;
    const prov = { method: "user-supplied" as const };
    store.addElectricalConnection({
      sourcePartId: batId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: bbId,
      targetInterfaceId: "bb400-pwr-in",
      connectionType: "power",
      provenance: prov,
    });
    for (const sId of [servoA, servoB, servoC]) {
      store.addElectricalConnection({
        sourcePartId: bbId,
        sourceInterfaceId: "bb400-pwr-out",
        targetPartId: sId,
        targetInterfaceId: "servo-pwr-in",
        connectionType: "power",
        provenance: prov,
      });
    }

    const s = useRobotStore.getState();
    const ctx = buildWholeRobotEngineeringContext({
      parts: s.parts,
      connections: s.connections,
      electricalConnections: s.electricalConnections,
      foundation: s.foundation,
      drivetrain: s.drivetrain,
      visualProgram: null,
    });
    expect(
      ctx.electricalReport.diagnostics.some(
        (d) =>
          d.code === "rail-current-exceeded" &&
          d.severity === "warning" &&
          d.partId === bbId
      )
    ).toBe(true);
  });
});
