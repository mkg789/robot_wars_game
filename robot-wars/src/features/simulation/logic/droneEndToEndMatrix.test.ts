import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import FoundationStagePanel from "../../../components/workshop/FoundationStagePanel";
import { MultirotorFlightTestPanel } from "../../../components/workshop/MultirotorFlightTestPanel";
import { baroBmp280Logic } from "../../../hardware/components/sensors/environmental/baro-bmp280/Component.logic";
import { gpsM8nMastLogic } from "../../../hardware/components/sensors/navigation/gps-m8n-mast/Component.logic";
import {
  createDroneComRecenterProposal,
  createDronePdbUpgradeRecommendation,
  createDronePropParityProposal,
} from "../../engineering-actions/domain/droneQuickFixActions";
import { createEngineeringConversationEngine } from "../../engineering-actions/domain/engineeringConversationEngine";
import type { EngineeringActionContext } from "../../engineering-actions/types/engineeringActions.types";
import { simulationGuideAdapter } from "../../engineering-guide/adapters/simulationGuideAdapter";
import { analyzeRobotEngineering } from "../../engineering-guide/domain/guideOrchestrator";
import { evaluateMultirotorFlightAdvice } from "../../engineering-guide/domain/simulationAdvisorRules";
import { buildWholeRobotEngineeringContext } from "../../engineering-intelligence/domain/wholeRobotContext";
import { evaluateMultirotorPhysics } from "../../robot-builder/logic/dronePhysics";
import {
  build250mmAgileQuadPreset,
  buildDiyEsp32LearningQuadPreset,
  buildF450TrainerQuadPreset,
  STARTER_DRONE_PRESETS,
} from "../../robot-builder/logic/multirotorStarterPresets";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "../../robot-builder/logic/proceduralFoundation";
import type {
  FoundationConfig,
  RobotPart,
} from "../../robot-builder/types/robot.types";
import { runMultirotorHoverTest } from "./multirotorFlightDiagnosis";

function cloneParts(parts: readonly RobotPart[]): RobotPart[] {
  return parts.map((p) => ({
    ...p,
    position: [...p.position] as [number, number, number],
    rotation: [...p.rotation] as [number, number, number],
    size: [...p.size] as [number, number, number],
  }));
}

function makeActionContext(
  preset: ReturnType<typeof buildF450TrainerQuadPreset>,
  partsOverride?: RobotPart[],
  elecOverride = preset.electricalConnections
): EngineeringActionContext {
  return {
    foundation: preset.foundation,
    parts: partsOverride ?? cloneParts(preset.parts),
    connections: preset.connections,
    electricalConnections: elecOverride,
    drivetrain: preset.drivetrain,
    visualProgram: null,
  };
}

function makeRoverBaseline() {
  const proc = createDefaultProceduralFoundationConfig("perimeter-frame", {
    length: 0.28,
    width: 0.22,
    height: 0.08,
  });
  const foundation: FoundationConfig = {
    modelId: "standard-rectangular",
    length: proc.length,
    width: proc.width,
    height: proc.height,
    includeTopPlate: true,
    includeFrontCover: false,
    confirmed: true,
    mode: "procedural",
    procedural: proc,
  };
  const assembly = generateProceduralFoundationAssembly(foundation);
  return {
    foundation,
    parts: [assembly.rootPart, ...assembly.memberParts],
    connections: assembly.memberConnections,
    electricalConnections: [],
    drivetrain: {
      type: "differential-2" as const,
      left: [null],
      right: [null],
      mappingCustomized: false,
    },
    visualProgram: null,
  };
}

describe("Phase 6: Starter Drone Presets, UI Exposure & End-to-End Fault-Injection Matrix", () => {
  it("validates all 3 starter drone presets with healthy clearances, realistic metrics, and stable hover", () => {
    const presets = [
      buildF450TrainerQuadPreset(),
      build250mmAgileQuadPreset(),
      buildDiyEsp32LearningQuadPreset(),
    ];

    expect(STARTER_DRONE_PRESETS).toHaveLength(3);

    const summaryRows = presets.map((p) => {
      const profile = evaluateMultirotorPhysics({
        foundation: p.foundation,
        parts: p.parts,
        connections: p.connections,
        electricalConnections: p.electricalConnections,
      });
      expect(profile, p.preset.id).not.toBeNull();
      expect(profile!.parity.status, p.preset.id).toBe("ok");
      expect(profile!.clearance.minPropTipGapM, p.preset.id).toBeGreaterThan(0.01);
      expect(profile!.comCotOffset.pctOfWheelbase, p.preset.id).toBeLessThan(5);
      expect(profile!.electrical.becContentionDetected, p.preset.id).toBe(false);
      expect(
        profile!.diagnostics.filter((d) => d.severity === "error"),
        p.preset.id
      ).toEqual([]);

      const hover = runMultirotorHoverTest({
        foundation: p.foundation,
        parts: p.parts,
        connections: p.connections,
        electricalConnections: p.electricalConnections,
        targetAltitudeM: 1.5,
        durationS: 4,
      });
      expect(hover, p.preset.id).not.toBeNull();
      if (p.preset.id === "diy-esp32-mpu6050") {
        // Un-grommeted ESP32 demonstrates gyro vibration / soft-mount advisory cleanly.
        expect(hover!.crashedAtS, p.preset.id).toBeNull();
        expect(hover!.outcome, p.preset.id).toBe("degraded-hover");
        expect(hover!.failureCodes, p.preset.id).toContain("flight-pid-oscillation");
        const softMountedHover = runMultirotorHoverTest({
          foundation: p.foundation,
          parts: p.parts,
          connections: p.connections,
          electricalConnections: p.electricalConnections,
          faults: { fcSoftMountedOverride: true },
          targetAltitudeM: 1.5,
          durationS: 4,
        })!;
        expect(softMountedHover.outcome, "diy-esp32-soft-mounted").toBe("stable-hover");
      } else {
        expect(hover!.outcome, p.preset.id).toBe("stable-hover");
        expect(hover!.failureCodes, p.preset.id).toEqual([]);
      }

      return {
        id: p.preset.id,
        name: p.preset.name,
        auwG: Number((profile!.mass.totalAuwKg * 1000).toFixed(0)),
        twr: Number(profile!.propulsion.thrustToWeightRatio.toFixed(2)),
        hoverThrottlePct: Number(profile!.propulsion.estimatedHoverThrottlePct.toFixed(1)),
        flightTimeMin: profile!.flightTime
          ? `${profile!.flightTime.minMinutes.toFixed(1)}–${profile!.flightTime.maxMinutes.toFixed(1)}`
          : "N/A",
        minPropGapMm: Number((profile!.clearance.minPropTipGapM * 1000).toFixed(1)),
        comCotPct: Number(profile!.comCotOffset.pctOfWheelbase.toFixed(2)),
        hoverOutcome: hover!.outcome,
        finalAltM: hover!.finalAltitudeM,
        peakTiltDeg: hover!.peakTiltDeg,
        minPackV: hover!.minPackVoltageV,
        infoCodes: profile!.diagnostics.filter((d) => d.severity === "info").map((d) => d.code),
      };
    });

    console.log("[PHASE6_PRESET_METRICS]", JSON.stringify(summaryRows, null, 2));

    // Preset 3 (DIY ESP32 + MPU6050) surfaces soft-mount tip cleanly while keeping single-BEC healthy
    const diyProfile = evaluateMultirotorPhysics({
      foundation: presets[2].foundation,
      parts: presets[2].parts,
      connections: presets[2].connections,
      electricalConnections: presets[2].electricalConnections,
    })!;
    expect(diyProfile.vibrationEmi.fcSoftMounted).toBe(false);
    expect(diyProfile.diagnostics.some((d) => d.code === "drone-fc-isolation")).toBe(true);
    expect(diyProfile.electrical.becContentionDetected).toBe(false);

    // Preset 1 (F450 3S Trainer) has GPS mast mounted cleanly high off the PDB/ESC (>= 60 mm)
    const f450Profile = evaluateMultirotorPhysics({
      foundation: presets[0].foundation,
      parts: presets[0].parts,
      connections: presets[0].connections,
      electricalConnections: presets[0].electricalConnections,
    })!;
    expect(f450Profile.vibrationEmi.gpsClearanceMm).toBeGreaterThanOrEqual(60);
    expect(f450Profile.diagnostics.some((d) => d.code === "drone-emi-proximity")).toBe(false);

    // Preset 2 (250 mm 5-Inch Agile) now uses dedicated brushless-2205-2300kv (no placeholder note)
    expect(STARTER_DRONE_PRESETS[1].note).toBeUndefined();
    expect(
      presets[1].parts
        .filter((p) => p.type === "Motor")
        .every((m) => m.motorCatalogueId === "brushless-2205-2300kv")
    ).toBe(true);
  });

  it("exposes starter drone presets in FoundationStagePanel with Multirotor/Rover badges and cleans stale Phase 3 strings", () => {
    const f450 = buildF450TrainerQuadPreset();
    const html = renderToStaticMarkup(
      createElement(FoundationStagePanel, {
        foundation: f450.foundation,
        onSelectFoundationModel: () => {},
        onConfigureProcedural: () => {},
        onResetProcedural: () => {},
        onLoadDronePreset: () => {},
        onImportFoundationStl: () => {},
      })
    );
    expect(html).toContain("F450 3S Trainer Quad");
    expect(html).toContain("250 mm 5-Inch Agile Quad");
    expect(html).toContain("DIY ESP32 + MPU6050 Learning Quad");
    expect(html).toContain("Multirotor");
    expect(html).toContain("Rover");
    expect(html).toContain("450 mm · 10×4.5&quot; · 3S 2200mAh");
    expect(html).toContain("250 mm · 5×4.5&quot; · 3S 2200mAh");

    // Stale Phase 3 text removed from baro-bmp280 and gps-m8n-mast
    expect(baroBmp280Logic.sensorBehavior?.unsupportedReason).toBeDefined();
    expect(baroBmp280Logic.sensorBehavior?.unsupportedReason).not.toContain("Phase 3");
    expect(gpsM8nMastLogic.sensorBehavior?.unsupportedReason).toBeDefined();
    expect(gpsM8nMastLogic.sensorBehavior?.unsupportedReason).not.toContain("Phase 3");
  });

  it("Matrix Baseline: F450 3S Trainer Quad has zero critical errors, stable-hover, and clean Build Coach readiness", () => {
    const f450 = buildF450TrainerQuadPreset();
    const hover = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      targetAltitudeM: 1.5,
      durationS: 4,
    })!;
    expect(hover.outcome).toBe("stable-hover");

    const ctx = buildWholeRobotEngineeringContext({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      drivetrain: f450.drivetrain,
      visualProgram: null,
      latestFlightTest: hover,
    });
    expect(ctx.droneProfile).toBeDefined();
    expect(
      (ctx.causalGroups ?? []).filter((g) => g.severity === "error")
    ).toEqual([]);
    expect(
      ctx.droneProfile!.diagnostics.filter((d) => d.severity === "error")
    ).toEqual([]);

    const findings = simulationGuideAdapter.analyze({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      drivetrain: f450.drivetrain,
      visualProgram: null,
      latestFlightTest: hover,
    });
    expect(findings.some((f) => f.code === "flight-stable-hover")).toBe(true);
    expect(findings.some((f) => f.code.startsWith("flight-") && f.kind === "error")).toBe(false);
  });

  it("Matrix Fault 1: Wrong prop on M1 -> parity error + causal group + yaw-spin/flip -> quick-fix restores stable hover", () => {
    const f450 = buildF450TrainerQuadPreset();
    const parts = cloneParts(f450.parts);
    const p1 = parts.find((p) => p.id === "prop-m1")!;
    p1.wheelCatalogueId = "prop-1045-cw";
    p1.name = "10×4.5\" Prop (CW)";

    const ctx = buildWholeRobotEngineeringContext({
      foundation: f450.foundation,
      parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      drivetrain: f450.drivetrain,
      visualProgram: null,
    });
    expect(
      ctx.droneProfile!.diagnostics.some((d) => d.code === "drone-prop-parity-mismatch")
    ).toBe(true);
    expect(ctx.causalGroups?.some((g) => g.id === "prop-arm-geometry")).toBe(true);

    const faultyHover = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      durationS: 4,
    })!;
    expect(
      faultyHover.failureCodes.some(
        (c) => c === "flight-yaw-spin" || c === "flight-flip-on-takeoff"
      )
    ).toBe(true);

    // Apply quick-fix prop parity swap proposal
    const report = analyzeRobotEngineering({
      foundation: f450.foundation,
      parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      drivetrain: f450.drivetrain,
      visualProgram: null,
      latestFlightTest: faultyHover,
    });
    const parityFinding = report.findings.find(
      (f) => f.code === "drone-prop-parity-mismatch"
    )!;
    const proposal = createDronePropParityProposal(
      parityFinding,
      makeActionContext(f450, parts)
    );
    expect(proposal).not.toBeNull();
    const replacement = proposal!.changes[0];
    expect(replacement.kind).toBe("mechanical-component-replacement");
    if (replacement.kind === "mechanical-component-replacement") {
      const fixedParts = cloneParts(parts).map((p) =>
        p.id === replacement.targetPartIds[0]
          ? { ...p, wheelCatalogueId: replacement.afterCatalogueId }
          : p
      );
      const fixedProfile = evaluateMultirotorPhysics({
        foundation: f450.foundation,
        parts: fixedParts,
        connections: f450.connections,
        electricalConnections: f450.electricalConnections,
      })!;
      expect(fixedProfile.parity.status).toBe("ok");

      const fixedHover = runMultirotorHoverTest({
        foundation: f450.foundation,
        parts: fixedParts,
        connections: f450.connections,
        electricalConnections: f450.electricalConnections,
        durationS: 4,
      })!;
      expect(fixedHover.outcome).toBe("stable-hover");
      expect(fixedHover.failureCodes).toEqual([]);
    }
  });

  it("Matrix Fault 2: 4x A2212 routed through elec-pdb-xt60 -> current headroom error + overloaded-pdb causal group + esc-4in1-35a recommendation", () => {
    const f450 = buildF450TrainerQuadPreset();
    const parts = cloneParts(f450.parts).filter((p) => p.id !== "esc-4in1");
    parts.push({
      id: "pdb-xt60",
      name: "XT60 PDB (40A/60A)",
      type: "Power Module",
      powerModuleCatalogueId: "elec-pdb-xt60",
      position: [0, 0.08, 0],
      rotation: [0, 0, 0],
      size: [0.036, 0.01, 0.036],
      color: "#15803d",
      mass: 0.008,
      massKg: 0.008,
      parentAttachmentId: "foundation-chassis",
    });

    const ctx = buildWholeRobotEngineeringContext({
      foundation: f450.foundation,
      parts,
      connections: f450.connections,
      electricalConnections: [],
      drivetrain: f450.drivetrain,
      visualProgram: null,
    });
    expect(
      ctx.droneProfile!.diagnostics.some(
        (d) => d.code === "drone-current-headroom-exceeded"
      )
    ).toBe(true);
    expect(
      ctx.causalGroups?.some((g) => g.id === "overloaded-pdb-power-chain")
    ).toBe(true);

    const rec = createDronePdbUpgradeRecommendation(makeActionContext(f450, parts, []));
    expect(rec).not.toBeNull();
    expect(rec!.recommendedCatalogueId).toBe("esc-4in1-35a");
  });

  it("Matrix Fault 3: 4x elec-esc-brushless-30a 5V BECs tied onto shared 5V net -> multi-BEC contention + causal group", () => {
    const diy = buildDiyEsp32LearningQuadPreset();
    const sharedBecWires = [
      ...diy.electricalConnections,
      ...(["m2", "m3", "m4"] as const).map((m) => ({
        id: `wire-${m}-bec-esp32`,
        sourcePartId: `esc-${m}`,
        sourceInterfaceId: "bl-esc-bec-out",
        targetPartId: "ctrl-esp32",
        targetInterfaceId: "ctrl-vin",
        connectionType: "power" as const,
        wireMetadata: { wireGaugeAwg: 22 },
        provenance: { method: "user-supplied" as const },
      })),
    ];

    const ctx = buildWholeRobotEngineeringContext({
      foundation: diy.foundation,
      parts: diy.parts,
      connections: diy.connections,
      electricalConnections: sharedBecWires,
      drivetrain: diy.drivetrain,
      visualProgram: null,
    });
    expect(ctx.droneProfile!.electrical.becContentionDetected).toBe(true);
    expect(
      ctx.droneProfile!.diagnostics.some(
        (d) => d.code === "drone-multi-bec-contention"
      )
    ).toBe(true);
    expect(ctx.causalGroups?.some((g) => g.id === "power-bec-voltage")).toBe(true);
  });

  it("Matrix Fault 4: Aft-shifted battery -> CoM-CoT offset + flight-com-drift-tilt -> recenter proposal restores stable hover", () => {
    const f450 = buildF450TrainerQuadPreset();
    const parts = cloneParts(f450.parts);
    const bat = parts.find((p) => p.id === "bat-main")!;
    bat.mass = 0.42;
    bat.massKg = 0.42;
    bat.position = [-0.2, bat.position[1], 0];

    const beforeProfile = evaluateMultirotorPhysics({
      foundation: f450.foundation,
      parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
    })!;
    expect(
      beforeProfile.diagnostics.some((d) => d.code === "drone-com-cot-offset")
    ).toBe(true);

    const beforeHover = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      durationS: 4,
    })!;
    expect(beforeHover.failureCodes).toContain("flight-com-drift-tilt");

    const report = analyzeRobotEngineering({
      foundation: f450.foundation,
      parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      drivetrain: f450.drivetrain,
      visualProgram: null,
      latestFlightTest: beforeHover,
    });
    const comFinding = report.findings.find(
      (f) => f.code === "drone-com-cot-offset"
    )!;
    const proposal = createDroneComRecenterProposal(
      comFinding,
      makeActionContext(f450, parts)
    );
    expect(proposal).not.toBeNull();
    const move = proposal!.changes[0];
    expect(move.kind).toBe("part-position");
    if (move.kind === "part-position") {
      const fixedParts = cloneParts(parts).map((p) =>
        p.id === move.partId ? { ...p, position: [...move.afterPosition] as [number, number, number] } : p
      );
      const afterProfile = evaluateMultirotorPhysics({
        foundation: f450.foundation,
        parts: fixedParts,
        connections: f450.connections,
        electricalConnections: f450.electricalConnections,
      })!;
      expect(afterProfile.comCotOffset.pctOfWheelbase).toBeLessThan(
        beforeProfile.comCotOffset.pctOfWheelbase
      );
      const afterHover = runMultirotorHoverTest({
        foundation: f450.foundation,
        parts: fixedParts,
        connections: f450.connections,
        electricalConnections: f450.electricalConnections,
        durationS: 4,
      })!;
      expect(afterHover.outcome).toBe("stable-hover");
    }
  });

  it("Matrix Fault 5: Low GPS puck mounted directly on PDB -> drone-emi-proximity", () => {
    const f450 = buildF450TrainerQuadPreset();
    const parts = cloneParts(f450.parts);
    const gps = parts.find((p) => p.id === "gps-mast")!;
    // Drop puck flush with battery/ESC stack
    gps.position = [0, 0.06, 0];
    gps.size = [0.05, 0.02, 0.05];

    const profile = evaluateMultirotorPhysics({
      foundation: f450.foundation,
      parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
    })!;
    expect(
      profile.diagnostics.some((d) => d.code === "drone-emi-proximity")
    ).toBe(true);
  });

  it("Matrix Fault 6: 4S heavy-duty-lipo on 2S-3S A2212 -> voltage-kv mismatch + non-mutating What-If diff", () => {
    const f450 = buildF450TrainerQuadPreset();
    const parts = cloneParts(f450.parts);
    const bat = parts.find((p) => p.id === "bat-main")!;
    bat.batteryCatalogueId = "heavy-duty-lipo";
    bat.name = "4S 5000mAh LiPo";
    bat.mass = 0.52;
    bat.massKg = 0.52;

    const profile4s = evaluateMultirotorPhysics({
      foundation: f450.foundation,
      parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
    })!;
    expect(
      profile4s.diagnostics.some((d) => d.code === "drone-voltage-kv-mismatch")
    ).toBe(true);

    // Non-mutating What-If from healthy 3S F450 comparing swap to 4S heavy-duty-lipo
    const beforeSnapshot = JSON.stringify(f450.parts);
    const baseReport = analyzeRobotEngineering({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      drivetrain: f450.drivetrain,
      visualProgram: null,
    });
    const engine = createEngineeringConversationEngine();
    const conv = engine.createConversation({
      finding: baseReport.findings[0],
      actionContext: makeActionContext(f450),
      report: baseReport,
    });
    const whatIf = engine.sendMessage({
      conversation: conv,
      question: "What happens if I swap to heavy-duty-lipo?",
      finding: baseReport.findings[0],
      actionContext: makeActionContext(f450),
      report: baseReport,
    });
    expect(whatIf.assistantMessage.intent).toBe("drone-what-if");
    expect(whatIf.assistantMessage.text).toContain("->");
    expect(JSON.stringify(f450.parts)).toBe(beforeSnapshot);
  });

  it("Matrix Fault 7: FC yaw offset 90 deg -> flight-flip-on-takeoff + conversation reply cites exact peak tilt and code", () => {
    const f450 = buildF450TrainerQuadPreset();
    const crash = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      faultPreset: "fc-yaw-90",
      durationS: 4,
    })!;
    expect(crash.outcome).toBe("crashed");
    expect(crash.failureCodes).toContain("flight-flip-on-takeoff");

    const report = analyzeRobotEngineering({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      drivetrain: f450.drivetrain,
      visualProgram: null,
      latestFlightTest: crash,
    });
    const flipFinding = report.findings.find(
      (f) => f.code === "flight-flip-on-takeoff"
    )!;
    const engine = createEngineeringConversationEngine();
    const conv = engine.createConversation({
      finding: flipFinding,
      actionContext: makeActionContext(f450),
      report,
      latestFlightTest: crash,
    });
    const reply = conv.messages[0];
    expect(reply.intent).toBe("drone-flight-crash");
    expect(reply.text).toContain("flight-flip-on-takeoff");
    expect(reply.text).toContain(crash.peakRollDeg.toFixed(1));
  });

  it("Matrix Fault 8: Rover preset regression check keeps droneProfile, causalGroups, and flight UI hidden", () => {
    const rover = makeRoverBaseline();
    const report = analyzeRobotEngineering(rover);
    expect(report.droneProfile).toBeUndefined();
    expect(report.causalGroups).toBeUndefined();

    const ctx = buildWholeRobotEngineeringContext(rover);
    expect(ctx.droneProfile).toBeUndefined();
    expect(ctx.causalGroups).toBeUndefined();

    const fakeCrash = runMultirotorHoverTest({
      foundation: buildF450TrainerQuadPreset().foundation,
      parts: buildF450TrainerQuadPreset().parts,
      faultPreset: "fc-yaw-90",
      durationS: 2,
    })!;
    expect(
      evaluateMultirotorFlightAdvice({
        isMultirotor: false,
        flightTest: fakeCrash,
      })
    ).toEqual([]);

    const hoverPanelHtml = renderToStaticMarkup(
      createElement(MultirotorFlightTestPanel, {
        foundation: rover.foundation,
        parts: rover.parts,
        latestFlightTest: fakeCrash,
        onFlightTestComplete: () => {},
      })
    );
    expect(hoverPanelHtml).toBe("");
  });
});
