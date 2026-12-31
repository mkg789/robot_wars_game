import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { dispatchRobotObjectClick } from "../../../components/viewport/RobotObject";
import { CompletedBuildSummary } from "../../../components/workshop/CompletedBuildSummary";
import { WorkshopLeftPanel } from "../../../components/workshop/WorkshopLeftPanel";
import { quadXFoundationSpecs } from "../../../hardware/components/foundations/multirotor/quad-x/Component.specs";
import { sanitizeAssemblyGraph } from "../../../store/assemblyStoreHelpers";
import { createLlmConversationAdapter } from "../../engineering-actions/domain/llmConversationAdapter";
import type { EngineeringConversationRequest } from "../../engineering-actions/types/engineeringActions.types";
import {
  parseAndValidateRobotProject,
  stringifyRobotProject,
} from "../../persistence/logic/projectSerialization";
import { createStarterPresets } from "../../programming/logic/programPersistence";
import { validateRobotAssembly } from "./assemblyValidation";
import { validateDrivetrain } from "./drivetrain";
import {
  buildQuadXFrameParts,
  getQuadXMountInterfaces,
} from "./multirotorFrame";
import {
  build250mmAgileQuadPreset,
  buildDiyEsp32LearningQuadPreset,
  buildF450TrainerQuadPreset,
  EMPTY_MULTIROTOR_DRIVETRAIN,
} from "./multirotorStarterPresets";
import { compileRobotInertiaProfile } from "./robotInertia";
import { compileRobotPerformanceProfile } from "./robotKinematics";
import { compileRobotStabilityProfile } from "./robotStability";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotPart,
} from "../types/robot.types";

function aabbOverlapDepth(a: RobotPart, b: RobotPart): {
  ox: number;
  oy: number;
  oz: number;
} {
  const ox = (a.size[0] + b.size[0]) * 0.5 - Math.abs(a.position[0] - b.position[0]);
  const oy = (a.size[1] + b.size[1]) * 0.5 - Math.abs(a.position[1] - b.position[1]);
  const oz = (a.size[2] + b.size[2]) * 0.5 - Math.abs(a.position[2] - b.position[2]);
  return { ox, oy, oz };
}

describe("Batch 1 Drone Audit Fixes", () => {
  it("Preset 3 wire-m1-bec-esp32 uses ctrl-power-in and survives sanitizeAssemblyGraph & serialization round-trip", () => {
    const preset = buildDiyEsp32LearningQuadPreset();
    const becWire = preset.electricalConnections.find(
      (c) => c.id === "wire-m1-bec-esp32"
    );
    expect(becWire).toBeDefined();
    expect(becWire?.targetInterfaceId).toBe("ctrl-power-in");
    expect(becWire?.targetPinId).toBe("ctrl-vin");

    const sanitized = sanitizeAssemblyGraph({
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: preset.electricalConnections,
      foundation: preset.foundation,
      foundationId: "foundation-chassis",
      drivetrain: preset.drivetrain,
      hiddenPartIds: [],
      selectedId: null,
      selectedWheelMotorId: null,
      selectedElectricalConnectionId: null,
      selectedElectricalPinId: null,
      stage: "drivetrain",
    });
    expect(
      sanitized.electricalConnections.some((c) => c.id === "wire-m1-bec-esp32")
    ).toBe(true);

    const json = stringifyRobotProject({
      projectName: preset.projectName,
      stage: "drivetrain",
      foundationId: "foundation-chassis",
      foundation: preset.foundation,
      parts: preset.parts,
      connections: preset.connections,
      drivetrain: preset.drivetrain,
      hiddenPartIds: [],
      selectedId: null,
      electricalConnections: preset.electricalConnections,
      selectedArenaId: "open-floor",
      visualProgram: createStarterPresets()[0],
    });
    const parsed = parseAndValidateRobotProject(json);
    expect(parsed.success).toBe(true);
    expect(
      parsed.project?.electrical.connections.some(
        (c) => c.id === "wire-m1-bec-esp32" && c.targetInterfaceId === "ctrl-power-in"
      )
    ).toBe(true);
    expect(
      parsed.warnings.some((w) => w.includes("dangling electrical wire"))
    ).toBe(false);
  });

  it("has zero physical AABB collisions among central stack components across all 3 starter presets", () => {
    const centralIds = new Set([
      "foundation-member-quad-bottom-plate",
      "foundation-member-quad-top-plate",
      "bat-main",
      "esc-4in1",
      "fc-main",
      "ctrl-esp32",
      "rx-elrs",
      "gps-mast",
      "sensor-imu",
      "sensor-baro",
      "sensor-sonar",
    ]);

    for (const [label, preset] of [
      ["F450 3S Trainer", buildF450TrainerQuadPreset()],
      ["250mm 5in Agile", build250mmAgileQuadPreset()],
      ["DIY ESP32", buildDiyEsp32LearningQuadPreset()],
    ] as const) {
      const centralParts = preset.parts.filter((p) => centralIds.has(p.id));
      const collisions: string[] = [];
      for (let i = 0; i < centralParts.length; i += 1) {
        for (let j = i + 1; j < centralParts.length; j += 1) {
          const a = centralParts[i];
          const b = centralParts[j];
          const { ox, oy, oz } = aabbOverlapDepth(a, b);
          // Tolerance 0.0001 m (0.1 mm) for floating-point rounding only
          if (ox > 0.0001 && oy > 0.0001 && oz > 0.0001) {
            collisions.push(
              `${label}: ${a.id} <-> ${b.id} overlap (${(ox * 1000).toFixed(2)}, ${(oy * 1000).toFixed(2)}, ${(oz * 1000).toFixed(2)}) mm`
            );
          }
        }
      }
      expect(collisions).toEqual([]);
    }
  });

  it("RobotObject pick-proxy click guard does not call stopPropagation when click handling is disabled", () => {
    const stopPropagation = vi.fn();
    const onSelect = vi.fn();

    // Disabled foundation click (e.g. translate mode on top-plate pick proxy) -> bubbles cleanly
    const handledDisabled = dispatchRobotObjectClick({
      event: { stopPropagation },
      isFoundationStructural: true,
      suppressChassisClick: false,
      allowFoundationClickInMode: false,
      onSelect,
    });
    expect(handledDisabled).toBe(false);
    expect(stopPropagation).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();

    // Enabled click -> stops propagation and selects
    const handledEnabled = dispatchRobotObjectClick({
      event: { stopPropagation },
      isFoundationStructural: true,
      suppressChassisClick: false,
      allowFoundationClickInMode: true,
      onSelect,
    });
    expect(handledEnabled).toBe(true);
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("aligns Quad-X mount ride height, pilot-perspective standoff labels, and defaultDimensions", () => {
    expect(quadXFoundationSpecs.defaultDimensions.length).toBe(0.45);
    expect(quadXFoundationSpecs.defaultDimensions.width).toBe(0.45);

    for (const rideHeightM of [undefined, 0, 0.025]) {
      const foundation: FoundationConfig = {
        modelId: "standard-rectangular",
        archetype: "multirotor",
        length: 0.45,
        width: 0.45,
        height: 0.055,
        includeTopPlate: false,
        includeFrontCover: false,
        confirmed: true,
        ...(rideHeightM !== undefined ? { rideHeightM } : {}),
      };
      const effectiveRide = rideHeightM ?? 0;
      const rootY = effectiveRide + foundation.height * 0.5;
      const built = buildQuadXFrameParts({ foundation, rootY });
      const ifaces = getQuadXMountInterfaces(foundation);
      const armTipM1 = ifaces.find((i) => i.id === "arm-tip-m1")!;
      const padM1 = built.memberParts.find(
        (p) => p.id === "foundation-member-motor-pad-m1"
      )!;
      const expectedPadTopLocalY =
        padM1.position[1] + padM1.size[1] * 0.5 - rootY;
      expect(armTipM1.position[1]).toBeCloseTo(expectedPadTopLocalY, 5);

      // Pilot-perspective standoff corners: +X front, +Z right, -Z left
      const byId = new Map(built.memberParts.map((p) => [p.id, p]));
      const fr = byId.get("foundation-member-quad-standoff-fr")!;
      const fl = byId.get("foundation-member-quad-standoff-fl")!;
      const rr = byId.get("foundation-member-quad-standoff-rr")!;
      const rl = byId.get("foundation-member-quad-standoff-rl")!;
      expect(fr.position[0]).toBeGreaterThan(0);
      expect(fr.position[2]).toBeGreaterThan(0);
      expect(fl.position[0]).toBeGreaterThan(0);
      expect(fl.position[2]).toBeLessThan(0);
      expect(rr.position[0]).toBeLessThan(0);
      expect(rr.position[2]).toBeGreaterThan(0);
      expect(rl.position[0]).toBeLessThan(0);
      expect(rl.position[2]).toBeLessThan(0);
    }
  });

  it("llmConversationAdapter preserves drone-flight-crash intent", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: "drone-flight-crash",
                text: "M1 prop spin was reversed, causing rapid yaw/flip on liftoff.",
              }),
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const adapter = createLlmConversationAdapter({
      config: {
        enabled: true,
        endpointUrl: "https://example.invalid/chat",
        model: "test-model",
        fetchImpl: mockFetch,
      },
      fallbackProvider: {
        id: "fallback",
        kind: "deterministic",
        respond: () => ({
          intent: "summary",
          text: "fallback",
          sections: {},
        }),
      },
    });

    const req = {
      question: "Why did it crash?",
      finding: null,
      context: {
        report: null,
        availableActions: [],
      },
    } as unknown as EngineeringConversationRequest;

    const res = await adapter.respondAsync!(req);
    expect(res.intent).toBe("drone-flight-crash");
    expect(res.text).toContain("M1 prop spin was reversed");
  });

  it("CompletedBuildSummary and WorkshopLeftPanel show multirotor labels on Quad-X and rover labels on rovers", () => {
    const dronePreset = buildF450TrainerQuadPreset();
    const droneStab = compileRobotStabilityProfile(
      dronePreset.parts,
      dronePreset.connections,
      dronePreset.drivetrain,
      dronePreset.foundation
    );
    const dronePerf = compileRobotPerformanceProfile(
      dronePreset.parts,
      dronePreset.connections,
      dronePreset.drivetrain,
      droneStab
    );
    const droneInertia = compileRobotInertiaProfile(dronePreset.parts);

    const droneSummaryHtml = renderToStaticMarkup(
      createElement(CompletedBuildSummary, {
        projectName: dronePreset.projectName,
        foundation: dronePreset.foundation,
        parts: dronePreset.parts,
        connections: dronePreset.connections,
        electricalConnections: dronePreset.electricalConnections,
        installedBatteryDefinition: undefined,
        installedControllerDefinition: undefined,
        mountedMotors: dronePreset.parts.filter((p) => p.type === "Motor"),
        mountedWheels: dronePreset.parts.filter((p) => p.type === "Wheel"),
        wheelByMotorId: new Map(),
        drivetrain: EMPTY_MULTIROTOR_DRIVETRAIN,
        poweredWheelAssemblies: [],
        performanceProfile: dronePerf,
        stabilityProfile: droneStab,
        inertiaProfile: droneInertia,
        getMotorLocationLabel: () => "arm",
        onSetStage: () => {},
      })
    );
    expect(droneSummaryHtml).toContain("Installed propellers");
    expect(droneSummaryHtml).toContain("MOTORS &amp; PROPELLERS");
    expect(droneSummaryHtml).toContain("Quad-X Multirotor");
    expect(droneSummaryHtml).toContain("Edit Mixer");
    expect(droneSummaryHtml).toContain("Edit Props");
    expect(droneSummaryHtml).not.toContain("4-Wheel Differential Drive");
    expect(droneSummaryHtml).not.toContain("Left drive group");
    expect(droneSummaryHtml).not.toContain("Edit Wheels");

    const roverFoundation: FoundationConfig = {
      modelId: "standard-rectangular",
      length: 0.3,
      width: 0.2,
      height: 0.06,
      includeTopPlate: false,
      includeFrontCover: false,
      confirmed: true,
    };
    const roverDt = {
      type: "differential-4" as const,
      left: [null, null] as [null, null],
      right: [null, null] as [null, null],
      mappingCustomized: false,
    };
    const roverStab = compileRobotStabilityProfile([], [], roverDt, roverFoundation);
    const roverPerf = compileRobotPerformanceProfile([], [], roverDt, roverStab);
    const roverInertia = compileRobotInertiaProfile([]);
    const roverSummaryHtml = renderToStaticMarkup(
      createElement(CompletedBuildSummary, {
        projectName: "Rover",
        foundation: roverFoundation,
        parts: [],
        installedBatteryDefinition: undefined,
        installedControllerDefinition: undefined,
        mountedMotors: [],
        mountedWheels: [],
        wheelByMotorId: new Map(),
        drivetrain: roverDt,
        poweredWheelAssemblies: [],
        performanceProfile: roverPerf,
        stabilityProfile: roverStab,
        inertiaProfile: roverInertia,
        getMotorLocationLabel: () => "",
        onSetStage: () => {},
      })
    );
    expect(roverSummaryHtml).toContain("Installed wheels");
    expect(roverSummaryHtml).toContain("4-Wheel Differential Drive");
    expect(roverSummaryHtml).toContain("Left drive group");
    expect(roverSummaryHtml).toContain("Edit Wheels");

    const renderLeft = (
      foundation: FoundationConfig,
      drivetrain: DrivetrainConfiguration = roverDt
    ) =>
      renderToStaticMarkup(
        createElement(WorkshopLeftPanel, {
          stage: "drivetrain",
          foundation,
          parts: [],
          connections: [],
          drivetrain,
          selectedPart: null,
          selectedId: null,
          hiddenPartIdSet: new Set<string>(),
          childrenByParent: new Map(),
          anchoredRootParts: [],
          unattachedRootParts: [],
          validationReport: validateRobotAssembly({
            parts: [],
            connections: [],
            drivetrain,
            foundation,
          }),
          drivetrainValidation: validateDrivetrain(drivetrain, [], [], foundation),
          selectedStructuralCatalogueId: null,
          selectedBatteryCatalogueId: null,
          selectedControllerCatalogueId: null,
          selectedSensorCatalogueId: null,
          selectedMotorCatalogueId: null,
          selectedWheelCatalogueId: null,
          installedBatteryDefinition: undefined,
          installedControllerDefinition: undefined,
          onSetStage: () => {},
          onResetRightTabToStage: () => {},
          onSelectHierarchyPart: () => {},
          onTogglePartVisibility: () => {},
          onDeletePart: () => {},
          onSelectFoundationModel: () => {},
          onConfigureProcedural: () => {},
          onResetProcedural: () => {},
          onImportFoundationStl: () => {},
          onSelectStructuralCatalogueItem: () => {},
          onAddStructuralPart: () => null,
          onReplaceStructuralPart: () => {},
          onDuplicatePart: () => null,
          onImportStructuralStl: () => null,
          onSelectBatteryCatalogueItem: () => {},
          onSelectControllerCatalogueItem: () => {},
          onSelectSensorCatalogueItem: () => {},
          onSelectMotorCatalogueItem: () => {},
          onSelectWheelCatalogueItem: () => {},
        })
      );

    const droneLeft = renderLeft(dronePreset.foundation, EMPTY_MULTIROTOR_DRIVETRAIN);
    expect(droneLeft).toContain("Props");
    expect(droneLeft).toContain("Mixer");

    const roverLeft = renderLeft(roverFoundation, roverDt);
    expect(roverLeft).toContain("Wheels");
    expect(roverLeft).toContain("Drivetrain");
  });
});
