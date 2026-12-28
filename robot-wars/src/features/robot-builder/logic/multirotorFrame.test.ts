import { describe, expect, it } from "vitest";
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
});
