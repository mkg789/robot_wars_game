import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Box3, Euler, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import PartInspectorPanel from "../../../components/workshop/PartInspectorPanel";
import {
  buildAirfoilBladeGeometry,
  computePropellerProfileParams,
  getPropellerHubHeight,
  PROPELLER_CCW_COLOR,
  PROPELLER_CW_COLOR,
} from "../../../hardware/shared/dronePrimitives";
import { useRobotStore } from "../../../store/robotStore";
import { hardwareRegistry } from "../../../hardware/registry/hardwareRegistry";
import { validateRobotAssembly } from "./assemblyValidation";
import {
  computeQuadXMotorLayout,
  isMultirotorFoundation,
  resolveMultirotorFrameConfig,
  resolveRobotArchetype,
} from "./multirotorFrame";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "./proceduralFoundation";
import {
  evaluateInterfaceCompatibility,
  getFoundationMountingInterfaces,
  resolvePartMountingInterfaces,
} from "./mountingInterfaces";
import { compileRobotStabilityProfile } from "./robotStability";
import type { FoundationConfig, RobotPart } from "../types/robot.types";

function makeQuadXFoundation(overrides?: Partial<FoundationConfig>): FoundationConfig {
  const proc = createDefaultProceduralFoundationConfig("quad-x");
  return {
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
    ...overrides,
  };
}

describe("Phase 1: Multirotor Archetype, Quad-X Frame & Rotor Mount Interfaces", () => {
  it("defaults omitted archetype to rover without altering rover behavior", () => {
    const rover: FoundationConfig = {
      modelId: "standard-rectangular",
      length: 0.25,
      width: 0.2,
      height: 0.06,
      includeTopPlate: true,
      includeFrontCover: false,
      confirmed: true,
    };
    expect(resolveRobotArchetype(rover)).toBe("rover");
    expect(isMultirotorFoundation(rover)).toBe(false);
    const ifaces = getFoundationMountingInterfaces(rover);
    expect(ifaces.some((i) => i.id === "foundation-top-center")).toBe(true);
    expect(ifaces.some((i) => i.id === "arm-tip-m1")).toBe(false);
  });

  it("emits symmetric 0.45 m quad-x frame, center plates, standoffs, nose arrow, skids at Y=0, and named interfaces", () => {
    const foundation = makeQuadXFoundation();
    const assembly = generateProceduralFoundationAssembly(foundation);
    const allParts = [assembly.rootPart, ...assembly.memberParts];
    const partMap = new Map(allParts.map((p) => [p.id, p]));

    expect(partMap.has("foundation-member-quad-bottom-plate")).toBe(true);
    expect(partMap.has("foundation-member-quad-top-plate")).toBe(true);
    expect(partMap.has("foundation-member-quad-nose-arrow")).toBe(true);
    expect(partMap.get("foundation-member-quad-nose-arrow")!.position[0]).toBeGreaterThan(0);

    for (const k of ["fl", "fr", "rl", "rr"]) {
      expect(partMap.has(`foundation-member-quad-standoff-${k}`)).toBe(true);
    }

    // Check landing skids rest cleanly at Y = 0
    for (const id of ["m1", "m2", "m3", "m4"]) {
      const skid = partMap.get(`foundation-member-skid-${id}`)!;
      expect(skid).toBeDefined();
      expect(skid.position[1] - skid.size[1] * 0.5).toBeCloseTo(0, 5);
    }

    // Verify exact 0.45 m diagonal wheelbase across M1<->M4 and M2<->M3
    const m1 = partMap.get("foundation-member-motor-pad-m1")!;
    const m2 = partMap.get("foundation-member-motor-pad-m2")!;
    const m3 = partMap.get("foundation-member-motor-pad-m3")!;
    const m4 = partMap.get("foundation-member-motor-pad-m4")!;
    expect(Math.hypot(m4.position[0] - m1.position[0], m4.position[2] - m1.position[2])).toBeCloseTo(0.45, 4);
    expect(Math.hypot(m3.position[0] - m2.position[0], m3.position[2] - m2.position[2])).toBeCloseTo(0.45, 4);

    // Interfaces
    const ifaces = getFoundationMountingInterfaces(foundation);
    const ids = new Set(ifaces.map((i) => i.id));
    expect(ids.has("fc-stack-center")).toBe(true);
    for (const id of ["m1", "m2", "m3", "m4"]) {
      expect(ids.has(`arm-tip-${id}`)).toBe(true);
      expect(ids.has(`arm-zip-${id}`)).toBe(true);
    }
    expect(ifaces.find((i) => i.id === "arm-tip-m1")?.kind).toBe("arm-motor-pad");
    expect(ifaces.find((i) => i.id === "arm-zip-m1")?.kind).toBe("arm-zip-channel");
  });

  it("matches pilot-perspective right-handed frame (+X front, +Y up, +Z right, -Z left) and Betaflight Quad-X spin parity", () => {
    const cfg = resolveMultirotorFrameConfig(makeQuadXFoundation());
    const slots = computeQuadXMotorLayout(cfg);
    const byId = Object.fromEntries(slots.map((s) => [s.id, s]));

    // Pilot looking forward along +X: Right is +Z, Left is -Z
    expect(byId.m1.tipX).toBeLessThan(0);
    expect(byId.m1.tipZ).toBeGreaterThan(0);
    expect(byId.m1.corner).toBe("rear-right");
    expect(byId.m1.spinDirection).toBe("ccw");

    expect(byId.m2.tipX).toBeGreaterThan(0);
    expect(byId.m2.tipZ).toBeGreaterThan(0);
    expect(byId.m2.corner).toBe("front-right");
    expect(byId.m2.spinDirection).toBe("cw");

    expect(byId.m3.tipX).toBeLessThan(0);
    expect(byId.m3.tipZ).toBeLessThan(0);
    expect(byId.m3.corner).toBe("rear-left");
    expect(byId.m3.spinDirection).toBe("cw");

    expect(byId.m4.tipX).toBeGreaterThan(0);
    expect(byId.m4.tipZ).toBeLessThan(0);
    expect(byId.m4.corner).toBe("front-left");
    expect(byId.m4.spinDirection).toBe("ccw");

    const cwCount = slots.filter((s) => s.spinDirection === "cw").length;
    const ccwCount = slots.filter((s) => s.spinDirection === "ccw").length;
    expect(cwCount).toBe(2);
    expect(ccwCount).toBe(2);
  });

  it("Phase 2: aligns battery C-ratings, 2212 KV spec, and registers all 9 drone hardware modules", () => {
    expect(hardwareRegistry.get("standard-lipo")?.specs.batteryProfile?.cRating).toBe(70);
    expect(hardwareRegistry.get("compact-lipo")?.specs.batteryProfile?.cRating).toBe(70);
    expect(hardwareRegistry.get("heavy-duty-lipo")?.specs.batteryProfile?.cRating).toBe(60);
    expect(
      hardwareRegistry.get("brushless-2212-outrunner")?.specs.motorProfile?.kvRpmPerV
    ).toBe(1000);

    const propCases = [
      { id: "prop-1045-cw", spin: "cw", dia: 10, pitch: 4.5, blades: 2 },
      { id: "prop-1045-ccw", spin: "ccw", dia: 10, pitch: 4.5, blades: 2 },
      { id: "prop-5045-cw", spin: "cw", dia: 5, pitch: 4.5, blades: 3 },
      { id: "prop-5045-ccw", spin: "ccw", dia: 5, pitch: 4.5, blades: 3 },
    ] as const;
    for (const tc of propCases) {
      const mod = hardwareRegistry.get(tc.id);
      expect(mod).toBeDefined();
      const profile = mod!.specs.propellerProfile;
      expect(profile).toBeDefined();
      expect(profile!.spinDirection).toBe(tc.spin);
      expect(profile!.propSpec.diameterIn).toBe(tc.dia);
      expect(profile!.propSpec.pitchIn).toBe(tc.pitch);
      expect(profile!.propSpec.bladeCount).toBe(tc.blades);
      expect((profile!.propSpec.thrustCurve?.length ?? 0)).toBeGreaterThan(0);
    }

    const fc = hardwareRegistry.get("fc-f405-stack");
    expect(fc).toBeDefined();
    expect(fc!.specs.workshopProfile?.mountCategory).toBe("fc-stack");

    const esc4 = hardwareRegistry.get("esc-4in1-35a");
    expect(esc4).toBeDefined();
    expect(esc4!.specs.workshopProfile?.mountCategory).toBe("fc-stack");

    for (const navId of ["rc-rx-elrs-24g", "baro-bmp280", "gps-m8n-mast"]) {
      expect(hardwareRegistry.get(navId)).toBeDefined();
    }
  });

  it("emits prop-shaft interface on brushless outrunner motors", () => {
    const motor: RobotPart = {
      id: "bl-1",
      name: "2212 Outrunner",
      type: "Motor",
      motorCatalogueId: "brushless-2212-outrunner",
      position: [0, 0.1, 0],
      rotation: [0, 0, 0],
      size: [0.03, 0.028, 0.028],
      color: "#d97706",
      mass: 0.055,
    };
    const ifaces = resolvePartMountingInterfaces(motor);
    expect(ifaces.some((i) => i.id === "prop-shaft" && i.kind === "prop-shaft")).toBe(true);
  });

  it("skips rover wheel/tipping checks on multirotor builds and flags overlapping prop sweep", () => {
    const foundation = makeQuadXFoundation();
    const assembly = generateProceduralFoundationAssembly(foundation);
    const brushlessMotor: RobotPart = {
      id: "bl-m1",
      name: "M1 2212",
      type: "Motor",
      motorCatalogueId: "brushless-2212-outrunner",
      position: [-0.159, 0.08, -0.159],
      rotation: [0, 0, 0],
      size: [0.03, 0.028, 0.028],
      color: "#d97706",
      mass: 0.055,
      parentAttachmentId: "foundation-chassis",
    };
    const parts = [assembly.rootPart, ...assembly.memberParts, brushlessMotor];

    const okReport = validateRobotAssembly({
      foundation,
      parts,
      connections: [...assembly.memberConnections],
      drivetrain: { type: "differential-4", left: [null, null], right: [null, null], mappingCustomized: false },
    });
    expect(okReport.diagnostics.some((d) => d.code === "motor-missing-wheel")).toBe(false);
    expect(okReport.diagnostics.some((d) => d.code === "wheel-unattached")).toBe(false);
    expect(okReport.diagnostics.some((d) => d.code === "rotor-clearance-violation")).toBe(false);

    // Shrink wheelbase so 10-inch props (r=0.127 m) overlap
    const tightFoundation = makeQuadXFoundation({
      procedural: {
        ...foundation.procedural!,
        multirotor: {
          ...foundation.procedural!.multirotor,
          wheelbaseM: 0.28,
          propClearanceRadiusM: 0.127,
        },
      },
    });
    const tightAssembly = generateProceduralFoundationAssembly(tightFoundation);
    const tightReport = validateRobotAssembly({
      foundation: tightFoundation,
      parts: [tightAssembly.rootPart, ...tightAssembly.memberParts],
      connections: [...tightAssembly.memberConnections],
      drivetrain: { type: "differential-4", left: [null, null], right: [null, null], mappingCustomized: false },
    });
    expect(
      tightReport.diagnostics.some(
        (d) => d.code === "rotor-clearance-violation" && d.severity === "error"
      )
    ).toBe(true);

    // Stability skips rover tipping errors/angles
    const stability = compileRobotStabilityProfile(parts, [...assembly.memberConnections], null, foundation);
    expect(stability.groundClearance.status).toBe("no-wheels");
    expect(stability.forwardTipAngleDeg).toBeUndefined();
    expect(stability.warnings).toEqual([]);
  });

  it("mounts 4x brushless-2212-outrunner onto arm-tip-m1..m4 upright and 4x props coaxially onto prop-shaft via real store install path", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.configureProceduralFoundation({
      architecture: "quad-x",
      multirotor: {
        wheelbaseM: 0.45,
        armWidthM: 0.022,
        armThicknessM: 0.008,
        includeLandingSkids: true,
        landingSkidHeightM: 0.045,
        propClearanceRadiusM: 0.127,
        stackPatternMm: 30.5,
      },
    });
    store.confirmFoundation();

    // 1. Install 4x brushless-2212-outrunner
    const motorIds = [0, 1, 2, 3].map(() =>
      store.installHardwareComponent("brushless-2212-outrunner")
    );
    expect(motorIds.every((id) => Boolean(id))).toBe(true);

    let state = useRobotStore.getState();
    const motorConns = motorIds.map((id) =>
      state.connections.find((c) => (c.childId ?? c.targetId) === id)!
    );
    expect(motorConns.map((c) => c.parentMountPointId).sort()).toEqual([
      "arm-tip-m1",
      "arm-tip-m2",
      "arm-tip-m3",
      "arm-tip-m4",
    ]);

    // Verify shaft points straight UP (+Y) and bottom seats flush on arm pad
    for (const id of motorIds) {
      const m = state.parts.find((p) => p.id === id)!;
      const shaftDir = new Vector3(1, 0, 0).applyEuler(new Euler(...m.rotation, "XYZ"));
      expect(shaftDir.y).toBeCloseTo(1, 3);
      const pad = state.parts.find((p) => p.id === "foundation-member-motor-pad-m1")!;
      const padTopY = pad.position[1] + pad.size[1] * 0.5;
      expect(m.position[1] - m.size[0] * 0.5).toBeCloseTo(padTopY, 3);
    }

    // 2. Install 2x prop-1045-ccw and 2x prop-1045-cw (auto-matched to M1/M4 CCW, M2/M3 CW)
    store.installHardwareComponent("standard-lipo");
    const ccw1 = store.installHardwareComponent("prop-1045-ccw")!;
    const ccw2 = store.installHardwareComponent("prop-1045-ccw")!;
    const cw1 = store.installHardwareComponent("prop-1045-cw")!;
    const cw2 = store.installHardwareComponent("prop-1045-cw")!;
    expect([ccw1, ccw2, cw1, cw2].every(Boolean)).toBe(true);

    state = useRobotStore.getState();
    const propConns = [ccw1, ccw2, cw1, cw2].map((id) =>
      state.connections.find((c) => (c.childId ?? c.targetId) === id)!
    );
    for (const conn of propConns) {
      expect(conn.parentMountPointId).toBe("prop-shaft");
      expect(conn.childMountPointId).toBe("prop-hub");
    }

    const motorCornerById = new Map(
      motorConns.map((c) => [c.childId ?? c.targetId, c.parentMountPointId])
    );
    expect(
      [ccw1, ccw2]
        .map((id) => motorCornerById.get(state.connections.find((c) => (c.childId ?? c.targetId) === id)!.parentId))
        .sort()
    ).toEqual(["arm-tip-m1", "arm-tip-m4"]);
    expect(
      [cw1, cw2]
        .map((id) => motorCornerById.get(state.connections.find((c) => (c.childId ?? c.targetId) === id)!.parentId))
        .sort()
    ).toEqual(["arm-tip-m2", "arm-tip-m3"]);

    // Verify coaxial XZ seating and zero incompatible-interface diagnostics
    const report = validateRobotAssembly({
      foundation: state.foundation,
      parts: state.parts,
      connections: state.connections,
      drivetrain: state.drivetrain,
    });
    expect(
      report.diagnostics.some(
        (d) =>
          d.code === "incompatible-interface" &&
          (d.message.includes("foundation-deck") || d.message.includes("motor-mount"))
      )
    ).toBe(false);
    expect(report.droneProfile?.parity.status).toBe("ok");
    expect(report.droneProfile?.propulsion.thrustToWeightRatio).toBeGreaterThan(2.5);

    // 3. Re-parent a prop from M1 to M2 via attachPart and resize wheelbaseM 0.45 -> 0.50 m
    const m2Id = motorConns.find((c) => c.parentMountPointId === "arm-tip-m2")!.childId;
    const m1PropId = propConns.find((c) => motorCornerById.get(c.parentId) === "arm-tip-m1")!.childId;
    expect(store.attachPart(m1PropId, m2Id, "prop-shaft", "prop-hub")).toBe(true);
    state = useRobotStore.getState();
    const m2Part = state.parts.find((p) => p.id === m2Id)!;
    const movedProp = state.parts.find((p) => p.id === m1PropId)!;
    expect(movedProp.position[0]).toBeCloseTo(m2Part.position[0], 4);
    expect(movedProp.position[2]).toBeCloseTo(m2Part.position[2], 4);
    expect(movedProp.position[1]).toBeGreaterThan(m2Part.position[1] + 0.015);

    // Resize wheelbaseM 0.45 -> 0.50 m and verify motors + attached props move coaxially
    store.configureProceduralFoundation({
      architecture: "quad-x",
      multirotor: {
        ...state.foundation!.procedural!.multirotor!,
        wheelbaseM: 0.5,
      },
    });
    state = useRobotStore.getState();
    const m2After = state.parts.find((p) => p.id === m2Id)!;
    const propAfter = state.parts.find((p) => p.id === m1PropId)!;
    const padM2After = state.parts.find((p) => p.id === "foundation-member-motor-pad-m2")!;
    expect(m2After.position[0]).toBeCloseTo(padM2After.position[0], 4);
    expect(m2After.position[2]).toBeCloseTo(padM2After.position[2], 4);
    expect(propAfter.position[0]).toBeCloseTo(m2After.position[0], 4);
    expect(propAfter.position[2]).toBeCloseTo(m2After.position[2], 4);

    // 4. PartInspector parent list for a propeller lists placed motors with corner labels & excludes chassis
    const inspectorHtml = renderToStaticMarkup(
      createElement(PartInspectorPanel, {
        part: propAfter,
        parts: state.parts,
        connections: state.connections,
        foundation: state.foundation,
        diagnostics: [],
        onPreviewTransform: () => {},
        onApplyTransform: () => {},
        onReplaceStructuralPart: () => {},
        onDuplicatePart: () => {},
        onAttachPart: () => {},
        onDetachPart: () => {},
        onDeletePart: () => {},
      })
    );
    expect(inspectorHtml).toContain("(M1)");
    expect(inspectorHtml).toContain("(M2)");
    expect(inspectorHtml).not.toContain('value="foundation-chassis"');

    // Quad-X foundation-top-center still rejects motor-mount
    const quadDeck = getFoundationMountingInterfaces(state.foundation!).find(
      (i) => i.id === "foundation-top-center"
    )!;
    const motorMountIface = resolvePartMountingInterfaces(m2After, state.foundation).find(
      (i) => i.id === "motor-mount"
    )!;
    expect(evaluateInterfaceCompatibility(quadDeck, motorMountIface).status).toBe(
      "incompatible"
    );
  });

  it("keeps all 4 propeller modules compact, horizontal, aerodynamically twisted, color-aligned, and flush on brushless-2212-outrunner", () => {
    const cases = [
      { id: "prop-1045-cw", blades: 2 as const, spin: "cw" as const, span: 0.254, maxY: 0.025 },
      { id: "prop-1045-ccw", blades: 2 as const, spin: "ccw" as const, span: 0.254, maxY: 0.025 },
      { id: "prop-5045-cw", blades: 3 as const, spin: "cw" as const, span: 0.127, maxY: 0.02 },
      { id: "prop-5045-ccw", blades: 3 as const, spin: "ccw" as const, span: 0.127, maxY: 0.02 },
    ];

    for (const c of cases) {
      const mod = hardwareRegistry.get(c.id)!;
      expect(mod.specs.dimensions.length).toBeCloseTo(c.span, 3);
      expect(mod.specs.dimensions.width).toBeCloseTo(c.span, 3);
      expect(mod.specs.dimensions.height).toBeLessThanOrEqual(c.maxY);

      const profile = computePropellerProfileParams({
        size: [mod.specs.dimensions.length, mod.specs.dimensions.height, mod.specs.dimensions.width],
        bladeCount: c.blades,
        spinDirection: c.spin,
      });
      // Compact hub + nut height prevents tall spire regressions
      expect(profile.hubH + profile.nutH).toBeLessThanOrEqual(c.maxY);
      expect(profile.maxChord).toBeGreaterThan(profile.bladeThick * 5);

      // Blade geometry lies horizontally in X-Z with proper span & flat vertical thickness
      const geom = buildAirfoilBladeGeometry(profile);
      geom.computeBoundingBox();
      const bbox = geom.boundingBox ?? new Box3();
      const size = new Vector3();
      bbox.getSize(size);
      expect(bbox.max.x).toBeCloseTo(c.span * 0.5, 2);
      // Chord (Z) >> blade vertical thickness (Y)
      expect(size.z).toBeGreaterThan(size.y * 1.8);
      expect(size.y).toBeLessThanOrEqual(c.maxY * 0.85);

      // Verify leading edge faces rotation tangent (+Z for CW viewed from +Y above, -Z for CCW)
      // and tilts UP (+Y) near mid-span so blade pushes air downward (-Y)
      const posAttr = geom.getAttribute("position");
      let highestY = -Infinity;
      let highestZ = 0;
      for (let i = 0; i < posAttr.count; i += 1) {
        const x = posAttr.getX(i);
        if (x > c.span * 0.18 && x < c.span * 0.35) {
          const y = posAttr.getY(i);
          if (y > highestY) {
            highestY = y;
            highestZ = posAttr.getZ(i);
          }
        }
      }
      if (c.spin === "cw") {
        expect(highestZ).toBeGreaterThan(0);
      } else {
        expect(highestZ).toBeLessThan(0);
      }
      geom.dispose();
    }

    // Unified CW/CCW colors match sweep rings and motor-pad decals
    expect(PROPELLER_CW_COLOR).toBe("#06b6d4");
    expect(PROPELLER_CCW_COLOR).toBe("#f59e0b");

    // Verify flush seating on 2212 bearing boss (+0.015 + 0.0024 = +0.0174 m from motor center)
    const motorPart = {
      id: "m-test",
      name: "2212",
      type: "Motor" as const,
      motorCatalogueId: "brushless-2212-outrunner" as const,
      position: [0, 0.0722, 0] as [number, number, number],
      rotation: [0, 0, Math.PI / 2] as [number, number, number],
      size: [0.03, 0.028, 0.028] as [number, number, number],
      color: "#d97706",
      mass: 0.055,
    };
    const shaftIface = resolvePartMountingInterfaces(motorPart).find((i) => i.id === "prop-shaft")!;
    expect(shaftIface.position[0]).toBeCloseTo(0.0174, 4);

    const propPart = {
      id: "p-test",
      name: "1045",
      type: "Wheel" as const,
      wheelCatalogueId: "prop-1045-cw" as const,
      position: [0, 0, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      size: [0.254, 0.015, 0.254] as [number, number, number],
      color: "#1e293b",
      mass: 0.0115,
    };
    const hubIface = resolvePartMountingInterfaces(propPart).find((i) => i.id === "prop-hub")!;
    expect(hubIface.position[1]).toBeCloseTo(-getPropellerHubHeight(0.015) * 0.5, 5);
  });
});
