import { describe, expect, it } from "vitest";
import {
  normalizeLocalizationHeading,
  PidController,
  RobotControlController,
  SensorFusionLocalizationTracker,
  type PidConfig,
} from "./roboticsApi";

describe("Robotics public API", () => {
  it("exposes the existing controller and localization capabilities", () => {
    const config: PidConfig = {
      kp: 1,
      ki: 0,
      kd: 0,
      outputLimits: { min: -1, max: 1 },
    };
    const controller = new PidController(config);

    expect(controller.update(1, 0, 0.1).output).toBe(1);
    expect(normalizeLocalizationHeading(Math.PI * 3)).toBeCloseTo(Math.PI);
    expect(RobotControlController).toBeDefined();
    expect(SensorFusionLocalizationTracker).toBeDefined();
  });
});
