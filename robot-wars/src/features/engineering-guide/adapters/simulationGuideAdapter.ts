import { compileSimulationConfig } from "../../simulation/simulationApi";
import {
  evaluateSimulationConfigurationAdvice,
  evaluateSimulationRuntimeAdvice,
} from "../domain/simulationAdvisorRules";
import type {
  EngineeringDomainAnalyzerPort,
  EngineeringFinding,
  EngineeringGuideInput,
} from "../types/engineeringGuide.types";

export class SimulationGuideAdapter implements EngineeringDomainAnalyzerPort {
  readonly id = "simulation-guide-adapter";
  readonly domain = "simulation" as const;

  analyze(input: EngineeringGuideInput): readonly EngineeringFinding[] {
    const result =
      input.precomputedSnapshot?.getSimulationConfig() ??
      compileSimulationConfig({
        parts: input.parts,
        connections: input.connections,
        drivetrain: input.drivetrain,
        foundation: input.foundation,
        electricalConnections: input.electricalConnections,
      });

    const configFindings = evaluateSimulationConfigurationAdvice({
      result,
      selectedArenaId: input.selectedArenaId,
    });

    const runtimeFindings = evaluateSimulationRuntimeAdvice(
      input.simulationRuntime
    );

    return [...configFindings, ...runtimeFindings];
  }
}

export const simulationGuideAdapter = new SimulationGuideAdapter();
