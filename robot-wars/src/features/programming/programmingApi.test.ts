import { describe, expect, it } from "vitest";
import {
  compileVisualProgramToRoutine,
  createEmptyVisualProgram,
  validateVisualProgram,
} from "./programmingApi";

describe("Programming public API", () => {
  it("prepares visual programs through the existing compiler and validation", () => {
    const program = createEmptyVisualProgram();
    const routine = compileVisualProgramToRoutine(program);

    expect(routine.id).toBe(program.id);
    expect(validateVisualProgram(program).some((issue) => issue.severity === "error"))
      .toBe(false);
  });
});
