import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  buildQuadXFrameParts,
  getQuadXMountInterfaces,
} from "../../features/robot-builder/logic/multirotorFrame";
import {
  computeQuadXRenderMetrics,
  QuadXFoundationGraphics,
} from "../components/foundations/multirotor/quad-x/Component.graphics";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
  PROCEDURAL_ARCHITECTURES,
} from "../../features/robot-builder/logic/proceduralFoundation";
import type { FoundationConfig } from "../../features/robot-builder/types/robot.types";
import { builtInHardwareComponents } from "./builtInComponents";
import {
  getFoundationModule,
  getProceduralArchitectureSpecs,
  listFoundationModules,
  listFoundationModulesByArchetype,
} from "./foundationRegistry";

function makeFoundation(
  arch: FoundationConfig["procedural"] extends infer P
    ? P extends { architecture: infer A }
      ? A
      : never
    : never
): FoundationConfig {
  const procedural = createDefaultProceduralFoundationConfig(arch);
  return {
    modelId: "standard-rectangular",
    mode: "procedural",
    archetype: arch === "quad-x" ? "multirotor" : "rover",
    length: procedural.length,
    width: procedural.width,
    height: procedural.height,
    confirmed: true,
    rideHeightM: arch === "quad-x" ? 0.045 : 0.04,
    includeTopPlate: arch !== "quad-x",
    includeFrontCover: false,
    procedural,
    ...(arch === "quad-x" && procedural.multirotor
      ? { multirotor: procedural.multirotor }
      : {}),
  };
}

describe("foundationRegistry", () => {
  it("registers all 7 procedural foundations in exact historical order (6 rover, 1 multirotor)", () => {
    const modules = listFoundationModules();
    expect(modules.map((m) => m.id)).toEqual([
      "perimeter-frame",
      "t-slot-frame",
      "patterned-frame",
      "flat-plate",
      "sheet-metal-tray",
      "hybrid",
      "quad-x",
    ]);

    expect(listFoundationModulesByArchetype("rover").map((m) => m.id)).toEqual([
      "perimeter-frame",
      "t-slot-frame",
      "patterned-frame",
      "flat-plate",
      "sheet-metal-tray",
      "hybrid",
    ]);
    expect(listFoundationModulesByArchetype("multirotor").map((m) => m.id)).toEqual([
      "quad-x",
    ]);

    expect(PROCEDURAL_ARCHITECTURES).toEqual(getProceduralArchitectureSpecs());
  });

  it("keeps builtInHardwareComponents strictly at 79 add-on modules with no foundation module objects registered", () => {
    expect(builtInHardwareComponents).toHaveLength(79);
    const builtInSet = new Set<unknown>(builtInHardwareComponents);
    for (const mod of listFoundationModules()) {
      expect(builtInSet.has(mod)).toBe(false);
    }
    // Note: "flat-plate" already exists as an add-on plate under structural-components/plates/flat-plate
    const overlappingIds = builtInHardwareComponents
      .map((mod) => mod.id)
      .filter((id) => listFoundationModules().some((f) => f.id === id));
    expect(overlappingIds).toEqual(["flat-plate"]);
  });

  it("exposes metadata, createDefaultConfig, buildAssembly, and a Graphics slot on every module", () => {
    for (const mod of listFoundationModules()) {
      expect(mod.metadata.id).toBe(mod.id);
      expect(mod.metadata.archetype).toBe(mod.archetype);
      expect(typeof mod.createDefaultConfig).toBe("function");
      expect(typeof mod.buildAssembly).toBe("function");
      expect(typeof mod.Graphics).toBe("function");
    }
  });

  it("builds identical quad-x member IDs and motor-pad Y height through registry, procedural facade, and multirotorFrame", () => {
    const foundation = makeFoundation("quad-x");
    const mod = getFoundationModule("quad-x");
    expect(mod).toBeDefined();

    const fromRegistry = mod!.buildAssembly(foundation);
    const fromFacade = generateProceduralFoundationAssembly(foundation);
    const fromHelper = buildQuadXFrameParts({
      foundation,
      rootY: fromRegistry.rootPart.position[1],
    });

    expect(fromRegistry.memberParts.map((p) => p.id)).toEqual(
      fromFacade.memberParts.map((p) => p.id)
    );
    expect(fromRegistry.memberParts.map((p) => p.id)).toEqual(
      fromHelper.memberParts.map((p) => p.id)
    );

    const padReg = fromRegistry.memberParts.find(
      (p) => p.id === "foundation-member-motor-pad-m1"
    );
    const padHelper = fromHelper.memberParts.find(
      (p) => p.id === "foundation-member-motor-pad-m1"
    );
    expect(padReg).toBeDefined();
    expect(padReg!.position[1]).toBe(padHelper!.position[1]);
  });

  it("emits expected member IDs for all 6 rover architectures", () => {
    const perimeterIds = new Set(
      getFoundationModule("perimeter-frame")!
        .buildAssembly(makeFoundation("perimeter-frame"))
        .memberParts.map((p) => p.id)
    );
    expect(perimeterIds.has("foundation-member-left-rail")).toBe(true);
    expect(perimeterIds.has("foundation-member-post-fl")).toBe(true);

    const tSlotIds = new Set(
      getFoundationModule("t-slot-frame")!
        .buildAssembly(makeFoundation("t-slot-frame"))
        .memberParts.map((p) => p.id)
    );
    expect(tSlotIds.has("foundation-member-left-rail")).toBe(true);
    expect(tSlotIds.has("foundation-member-bracket-fl")).toBe(true);
    expect(tSlotIds.has("foundation-member-post-fl")).toBe(true);

    const patternedIds = new Set(
      getFoundationModule("patterned-frame")!
        .buildAssembly(makeFoundation("patterned-frame"))
        .memberParts.map((p) => p.id)
    );
    expect(patternedIds.has("foundation-member-left-rail")).toBe(true);
    expect(patternedIds.has("foundation-member-join-front")).toBe(true);
    expect(patternedIds.has("foundation-member-post-fl")).toBe(true);

    const flatPlateIds = new Set(
      getFoundationModule("flat-plate")!
        .buildAssembly(makeFoundation("flat-plate"))
        .memberParts.map((p) => p.id)
    );
    expect(flatPlateIds.has("foundation-member-base-plate")).toBe(true);
    expect(flatPlateIds.has("foundation-member-rib-left")).toBe(true);

    const trayIds = new Set(
      getFoundationModule("sheet-metal-tray")!
        .buildAssembly(makeFoundation("sheet-metal-tray"))
        .memberParts.map((p) => p.id)
    );
    expect(trayIds.has("foundation-member-base-plate")).toBe(true);
    expect(trayIds.has("foundation-member-flange-left")).toBe(true);

    const hybridIds = new Set(
      getFoundationModule("hybrid")!
        .buildAssembly(makeFoundation("hybrid"))
        .memberParts.map((p) => p.id)
    );
    expect(hybridIds.has("foundation-member-left-rail")).toBe(true);
    expect(hybridIds.has("foundation-member-base-plate")).toBe(true);
    expect(hybridIds.has("foundation-member-post-fl")).toBe(true);
    expect(hybridIds.has("foundation-member-bracket-fl")).toBe(true);
    expect(hybridIds.has("foundation-member-rib-left")).toBe(true);
  });

  it("enables rendersUnifiedFrame only on quad-x while keeping all 6 rover foundations false/undefined", () => {
    for (const mod of listFoundationModules()) {
      if (mod.id === "quad-x") {
        expect(mod.rendersUnifiedFrame).toBe(true);
      } else {
        expect(Boolean(mod.rendersUnifiedFrame)).toBe(false);
      }
    }
  });

  it("keeps Quad-X rendered metrics locked to mount interfaces and Y=0 skids for 0.45 m and 0.50 m wheelbases", () => {
    for (const wheelbaseM of [0.45, 0.5]) {
      const base = makeFoundation("quad-x");
      const foundation: FoundationConfig = {
        ...base,
        multirotor: { ...base.multirotor, wheelbaseM },
        procedural: base.procedural
          ? {
              ...base.procedural,
              multirotor: { ...base.procedural.multirotor, wheelbaseM },
            }
          : undefined,
      };
      const assembly = getFoundationModule("quad-x")!.buildAssembly(foundation);
      const metrics = computeQuadXRenderMetrics(foundation, assembly.rootPart);
      const interfaces = getQuadXMountInterfaces(foundation);
      const rootY = assembly.rootPart.position[1];

      const armTipM1 = interfaces.find((i) => i.id === "arm-tip-m1")!;
      const fcStack = interfaces.find((i) => i.id === "fc-stack-center")!;

      expect(metrics.wheelbaseM).toBeCloseTo(wheelbaseM, 6);
      expect(metrics.motorPadTopWorldY).toBeCloseTo(rootY + armTipM1.position[1], 6);
      expect(metrics.topPlateTopWorldY).toBeCloseTo(rootY + fcStack.position[1], 6);
      expect(metrics.skidBottomWorldY).toBe(0);

      const padM1 = metrics.slots.find((s) => s.id === "m1")!;
      expect(Math.hypot(padM1.tipX, padM1.tipZ)).toBeCloseTo(wheelbaseM * 0.5, 6);
      expect(padM1.tipX).toBeCloseTo(armTipM1.position[0], 6);
      expect(padM1.tipZ).toBeCloseTo(armTipM1.position[2], 6);
    }
  });

  it("renders QuadXFoundationGraphics cleanly for 0.45 m and 0.50 m wheelbases", () => {
    for (const wheelbaseM of [0.45, 0.5]) {
      const base = makeFoundation("quad-x");
      const foundation: FoundationConfig = {
        ...base,
        multirotor: { ...base.multirotor, wheelbaseM },
        procedural: base.procedural
          ? {
              ...base.procedural,
              multirotor: { ...base.procedural.multirotor, wheelbaseM },
            }
          : undefined,
      };
      const assembly = getFoundationModule("quad-x")!.buildAssembly(foundation);
      const html = renderToStaticMarkup(
        createElement(QuadXFoundationGraphics, {
          foundation,
          part: assembly.rootPart,
          selected: true,
        })
      );
      expect(html).toContain('name="quad-x-unified-frame"');
      expect(html).toContain('name="quad-x-bottom-plate"');
      expect(html).toContain('name="quad-x-top-plate"');
      expect(html).toContain('name="quad-x-nose-arrow"');
      for (const id of ["m1", "m2", "m3", "m4"]) {
        expect(html).toContain(`name="quad-x-arm-${id}"`);
        expect(html).toContain(`name="quad-x-motor-pad-${id}"`);
        expect(html).toContain(`name="quad-x-skid-foot-${id}"`);
      }
    }
  });
});
