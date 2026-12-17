import { describe, expect, it } from "vitest";
import { getFoundationModels } from "../../../hardware";
import { useRobotStore } from "../../../store/robotStore";
import {
  generateMotorMountZones,
  isMountZoneInsideFoundation,
} from "./mountingZones";
import { validateProceduralFoundationConfig } from "./proceduralFoundation";
import type { FoundationConfig } from "../types/robot.types";

describe("small-scale foundations & proportional motor mount zones", () => {
  it("exposes cm-scale starter foundation presets with 25x20x6 cm as default", () => {
    const models = getFoundationModels();
    expect(models).toHaveLength(3);
    expect([models[0]!.length, models[0]!.width, models[0]!.height]).toEqual([
      0.15, 0.12, 0.04,
    ]);
    expect([models[1]!.length, models[1]!.width, models[1]!.height]).toEqual([
      0.25, 0.2, 0.06,
    ]);
    expect([models[2]!.length, models[2]!.width, models[2]!.height]).toEqual([
      0.35, 0.28, 0.08,
    ]);

    useRobotStore.getState().startNewBuild();
    const starter = useRobotStore.getState().foundation;
    expect(starter).not.toBeNull();
    expect(starter?.length).toBe(0.25);
    expect(starter?.width).toBe(0.2);
    expect(starter?.height).toBe(0.06);
  });

  it("enforces 0.08 x 0.08 x 0.02 m minimum foundation bounds across modes", () => {
    useRobotStore.getState().startNewBuild();
    useRobotStore.getState().updateFoundationDimensions({
      length: 0.04,
      width: 0.03,
      height: 0.005,
    });
    const minProcedural = useRobotStore.getState().foundation!;
    expect(minProcedural.length).toBe(0.08);
    expect(minProcedural.width).toBe(0.08);
    expect(minProcedural.height).toBe(0.02);
    expect(
      validateProceduralFoundationConfig(minProcedural.procedural!).isValid
    ).toBe(true);

    // Preset / non-procedural mode also accepts 8 x 8 x 2 cm minimum bounds
    useRobotStore.getState().selectFoundationModel("compact-square");
    useRobotStore.getState().updateFoundationDimensions({
      length: 0.05,
      width: 0.05,
      height: 0.01,
    });
    const minPreset = useRobotStore.getState().foundation!;
    expect(minPreset.length).toBe(0.08);
    expect(minPreset.width).toBe(0.08);
    expect(minPreset.height).toBe(0.02);
  });

  it("computes proportional lateral zInset across 12 cm to 40 cm chassis widths without centerline overlap", () => {
    const widthsM = [0.12, 0.2, 0.28, 0.4];
    const observedZInsets: number[] = [];

    for (const width of widthsM) {
      const foundation: FoundationConfig = {
        modelId: "standard-rectangular",
        length: Math.max(0.15, width + 0.05),
        width,
        height: 0.06,
        includeTopPlate: true,
        includeFrontCover: false,
        confirmed: true,
      };
      const zones = generateMotorMountZones(foundation);
      expect(zones).toHaveLength(4);
      expect(
        zones.every((zone) => isMountZoneInsideFoundation(zone, foundation))
      ).toBe(true);

      const frontLeft = zones.find((z) => z.id === "front-left")!;
      const frontRight = zones.find((z) => z.id === "front-right")!;
      expect(frontLeft.position[2]).toBeGreaterThan(0.02);
      expect(frontLeft.position[2]).toBeLessThan(width / 2);
      expect(frontRight.position[2]).toBe(-frontLeft.position[2]);
      observedZInsets.push(frontLeft.position[2]);
    }

    for (let i = 1; i < observedZInsets.length; i++) {
      expect(observedZInsets[i]).toBeGreaterThan(observedZInsets[i - 1]!);
    }
  });
});
