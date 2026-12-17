import { describe, expect, it } from "vitest";
import { validateElectricalAssembly } from "../../electrical/electricalApi";
import { createEmptyVisualProgram } from "../../programming/programmingApi";
import { useRobotStore } from "../../../store/robotStore";
import { assembleConfiguredRobotFixture } from "../../../../tests/fixtures/robotFixtures";
import {
  analyzeRobotEngineering,
  electricalGuideAdapter,
  mechanicalGuideAdapter,
  programmingGuideAdapter,
  simulationGuideAdapter,
  type EngineeringGuideInput,
} from "../engineeringGuideApi";

function buildGuideInputFromStore(): EngineeringGuideInput {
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

describe("Engineering Guide domain adapters", () => {
  it("maps valid wired assembly fixtures into mechanical, electrical, and simulation passed checks while preserving unverified assumptions", () => {
    const program = {
      ...createEmptyVisualProgram("Drive Forward Check"),
      instructions: [
        {
          id: "instr-drive-1",
          kind: "drive" as const,
          direction: "forward" as const,
          power: 0.6,
          durationSeconds: 1.0,
        },
      ],
    };

    assembleConfiguredRobotFixture({
      wireEscAndMotors: true,
      addUltrasonic: true,
      savedProgram: program,
    });
    useRobotStore.getState().updatePartMass("foundation-top-plate", 1.5);

    const input = buildGuideInputFromStore();

    const mechFindings = mechanicalGuideAdapter.analyze(input);
    expect(mechFindings.some((f) => f.kind === "error")).toBe(false);
    expect(
      mechFindings.some(
        (f) => f.code === "assembly-mass-verified" && f.kind === "passed"
      )
    ).toBe(true);
    expect(
      mechFindings.some(
        (f) => f.code === "static-stability-verified" && f.kind === "passed"
      )
    ).toBe(true);

    const elecReport = validateElectricalAssembly({
      parts: input.parts,
      electricalConnections: input.electricalConnections,
    });
    const elecFindings = electricalGuideAdapter.analyze(input);
    expect(elecFindings.length).toBeGreaterThan(0);
    if (elecReport.unknownCount > 0) {
      expect(
        elecFindings.some((f) => f.verificationStatus === "unverified")
      ).toBe(true);
      expect(
        elecFindings.some((f) => f.code === "power-distribution-verified")
      ).toBe(false);
    }

    const progFindings = programmingGuideAdapter.analyze(input);
    expect(
      progFindings.some(
        (f) => f.code === "visual-program-valid" && f.kind === "passed"
      )
    ).toBe(true);
    // Ultrasonic in fixture was installed without wiring power, so ProgrammingGuideAdapter
    // preserves its unavailable-unpowered status as a warning rather than marking it ready.
    expect(
      progFindings.some(
        (f) => f.code === "unavailable-unpowered" && f.kind === "warning"
      )
    ).toBe(true);

    const simFindings = simulationGuideAdapter.analyze(input);
    expect(
      simFindings.some(
        (f) => f.code === "simulation-config-compiled" && f.kind === "passed"
      )
    ).toBe(true);
    // Simulation assumptions should be surfaced as unverified info, never as passed.
    const simAssumptionFinding = simFindings.find(
      (f) => f.code === "simulation-unverified-assumptions"
    );
    if (simAssumptionFinding) {
      expect(simAssumptionFinding.verificationStatus).toBe("unverified");
      expect(simAssumptionFinding.kind).toBe("info");
    }
  });

  it("preserves unwired electrical state as unverified instead of passed and surfaces program sensor warnings", () => {
    const programWithUltrasonic = {
      ...createEmptyVisualProgram("Ultrasonic Sensor Check"),
      instructions: [
        {
          id: "instr-read-us",
          kind: "read-ultrasonic" as const,
        },
      ],
    };

    assembleConfiguredRobotFixture({
      wireEscAndMotors: false,
      addUltrasonic: false,
      savedProgram: programWithUltrasonic,
    });

    const input = buildGuideInputFromStore();

    const elecFindings = electricalGuideAdapter.analyze(input);
    expect(elecFindings.some((f) => f.kind === "passed")).toBe(false);
    expect(
      elecFindings.some(
        (f) =>
          f.code === "electrical-wiring-missing" &&
          f.verificationStatus === "unverified" &&
          f.kind === "info"
      )
    ).toBe(true);

    const progFindings = programmingGuideAdapter.analyze(input);
    expect(progFindings.some((f) => f.kind === "warning")).toBe(true);
    expect(
      progFindings.some((f) => f.code === "visual-program-valid")
    ).toBe(false);
  });

  it("maps mechanical and simulation errors when drivetrain or assembly is broken", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.confirmFoundation();

    const input = buildGuideInputFromStore();
    const report = analyzeRobotEngineering(input, {
      now: () => "2026-12-02T00:00:00.000Z",
    });

    expect(report.counts.error).toBeGreaterThan(0);
    expect(report.overallStatus).toBe("errors");
    expect(
      report.findings.some(
        (f) => f.domain === "simulation" && f.kind === "error"
      )
    ).toBe(true);
  });

  it("emits electrical passed findings only when topology and power distribution validate cleanly", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.confirmFoundation();
    store.installBattery("standard-lipo");
    const batPart = useRobotStore
      .getState()
      .parts.find((p) => p.type === "Battery")!;
    const servoId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-servo-actuator")!;
    const servoPart = useRobotStore
      .getState()
      .parts.find((p) => p.id === servoId)!;

    const verifiedMethod = {
      method: "datasheet" as const,
      verified: true,
      source: "fixture-datasheet",
    };
    const verifiedBat = {
      ...batPart,
      electricalSpec: {
        specId: `spec-${batPart.id}`,
        partId: batPart.id,
        componentType: "battery" as const,
        model: "Verified 6V Battery",
        nominalVoltageV: 6,
        voltageRangeV: { minV: 5.0, nominalV: 6.0, maxV: 6.5 },
        currentCapabilityA: { maxContinuousA: 20, peakOrStallA: 40 },
        interfaces: [
          {
            interfaceId: "vbat-out",
            name: "Battery +",
            role: "power-output" as const,
            voltageSpec: { minV: 5.0, nominalV: 6.0, maxV: 6.5 },
            currentSpec: { maxContinuousA: 20, peakA: 40 },
            pinIds: ["vbat-pin-pos"],
            connectorId: "vbat-conn",
            groundReferenceInterfaceId: "vbat-gnd",
            provenance: verifiedMethod,
          },
          {
            interfaceId: "vbat-gnd",
            name: "Battery GND",
            role: "ground" as const,
            pinIds: ["vbat-pin-gnd"],
            connectorId: "vbat-conn",
            provenance: verifiedMethod,
          },
        ],
        pins: [
          {
            pinId: "vbat-pin-pos",
            pinName: "BAT+",
            pinNumber: 1,
            pinType: "power" as const,
            role: "power-output" as const,
            direction: "output" as const,
            supportedVoltage: { minV: 5.0, nominalV: 6.0, maxV: 6.5 },
            currentLimits: { maxContinuousA: 20, peakOrStallA: 40 },
            signalTypes: [],
            isPower: true,
            connectorId: "vbat-conn",
            provenance: verifiedMethod,
          },
          {
            pinId: "vbat-pin-gnd",
            pinName: "BAT-",
            pinNumber: 2,
            pinType: "ground" as const,
            role: "ground" as const,
            direction: "reference" as const,
            signalTypes: [],
            isGround: true,
            connectorId: "vbat-conn",
            provenance: verifiedMethod,
          },
        ],
        connectors: [
          {
            connectorId: "vbat-conn",
            connectorType: "xt60" as const,
            name: "XT60",
            pinCount: 2,
            pinDefinitions: [
              { pinNumber: 1, pinId: "vbat-pin-pos", label: "+" },
              { pinNumber: 2, pinId: "vbat-pin-gnd", label: "-" },
            ],
            ratedCurrentA: 60,
            provenance: verifiedMethod,
          },
        ],
        assumptions: [],
        unknownFields: [],
        provenance: verifiedMethod,
      },
    };

    const verifiedLoad = {
      ...servoPart,
      electricalSpec: {
        specId: `spec-${servoPart.id}`,
        partId: servoPart.id,
        componentType: "actuator" as const,
        model: "Verified 6V Actuator",
        nominalVoltageV: 6,
        voltageRangeV: { minV: 4.8, nominalV: 6.0, maxV: 6.8 },
        currentCapabilityA: { nominalA: 0.5, maxContinuousA: 1.5, peakOrStallA: 2.0 },
        interfaces: [
          {
            interfaceId: "load-in",
            name: "Load +",
            role: "power-input" as const,
            voltageSpec: { minV: 4.8, nominalV: 6.0, maxV: 6.8 },
            currentSpec: { nominalA: 0.5, maxContinuousA: 1.5, peakA: 2.0 },
            pinIds: ["load-pin-pos"],
            connectorId: "load-conn",
            groundReferenceInterfaceId: "load-gnd",
            provenance: verifiedMethod,
          },
          {
            interfaceId: "load-gnd",
            name: "Load GND",
            role: "ground" as const,
            pinIds: ["load-pin-gnd"],
            connectorId: "load-conn",
            provenance: verifiedMethod,
          },
        ],
        pins: [
          {
            pinId: "load-pin-pos",
            pinName: "VCC",
            pinNumber: 1,
            pinType: "power" as const,
            role: "power-input" as const,
            direction: "input" as const,
            supportedVoltage: { minV: 4.8, nominalV: 6.0, maxV: 6.8 },
            currentLimits: { maxContinuousA: 1.5, peakOrStallA: 2.0 },
            signalTypes: [],
            isPower: true,
            connectorId: "load-conn",
            provenance: verifiedMethod,
          },
          {
            pinId: "load-pin-gnd",
            pinName: "GND",
            pinNumber: 2,
            pinType: "ground" as const,
            role: "ground" as const,
            direction: "reference" as const,
            signalTypes: [],
            isGround: true,
            connectorId: "load-conn",
            provenance: verifiedMethod,
          },
        ],
        connectors: [
          {
            connectorId: "load-conn",
            connectorType: "xt60" as const,
            name: "XT60",
            pinCount: 2,
            pinDefinitions: [
              { pinNumber: 1, pinId: "load-pin-pos", label: "+" },
              { pinNumber: 2, pinId: "load-pin-gnd", label: "-" },
            ],
            ratedCurrentA: 60,
            provenance: verifiedMethod,
          },
        ],
        assumptions: [],
        unknownFields: [],
        provenance: verifiedMethod,
      },
    };

    const input: EngineeringGuideInput = {
      ...buildGuideInputFromStore(),
      parts: [verifiedBat, verifiedLoad],
      electricalConnections: [
        {
          id: "verified-pwr",
          sourcePartId: verifiedBat.id,
          sourceInterfaceId: "vbat-out",
          sourcePinId: "vbat-pin-pos",
          targetPartId: verifiedLoad.id,
          targetInterfaceId: "load-in",
          targetPinId: "load-pin-pos",
          connectionType: "power",
          provenance: verifiedMethod,
        },
        {
          id: "verified-gnd",
          sourcePartId: verifiedBat.id,
          sourceInterfaceId: "vbat-gnd",
          sourcePinId: "vbat-pin-gnd",
          targetPartId: verifiedLoad.id,
          targetInterfaceId: "load-gnd",
          targetPinId: "load-pin-gnd",
          connectionType: "ground",
          provenance: verifiedMethod,
        },
      ],
    };

    const elecReport = validateElectricalAssembly({
      parts: input.parts,
      electricalConnections: input.electricalConnections,
    });
    const elecFindings = electricalGuideAdapter.analyze(input);

    expect(elecReport.errorCount).toBe(0);
    expect(elecReport.warningCount).toBe(0);
    expect(elecReport.unknownCount).toBe(0);
    expect(elecFindings.some((f) => f.kind === "error")).toBe(false);
    expect(
      elecFindings.some(
        (f) =>
          f.code === "electrical-topology-verified" && f.kind === "passed"
      )
    ).toBe(true);
    expect(
      elecFindings.some(
        (f) =>
          f.code === "power-distribution-verified" && f.kind === "passed"
      )
    ).toBe(true);
  });
});
