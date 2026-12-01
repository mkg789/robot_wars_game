import {
  validateRobotAssembly,
  type DrivetrainConfiguration,
  type FoundationConfig,
  type RobotConnection,
  type RobotPart,
} from "../features/robot-builder/mechanicalApi";
import {
  validateElectricalAssembly,
  type ElectricalConnection,
} from "../features/electrical/electricalApi";
import type {
  RobotRuntimeValidationCapabilities,
  RuntimeDiagnostic,
} from "./robotRuntimeContracts";

export interface RuntimeRobotAssemblySnapshot {
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly foundation: FoundationConfig | null;
  readonly drivetrain: DrivetrainConfiguration | null;
}

export function createRobotRuntimeValidationCapabilities(
  getSnapshot: () => RuntimeRobotAssemblySnapshot
): RobotRuntimeValidationCapabilities {
  let preparedSnapshot: RuntimeRobotAssemblySnapshot | undefined;
  const getPreparedSnapshot = () => preparedSnapshot ?? getSnapshot();

  const mechanical: RobotRuntimeValidationCapabilities["mechanical"] = {
    prepare: () => {
      preparedSnapshot = getSnapshot();
    },
    validate: async () => {
      const snapshot = getPreparedSnapshot();
      const sourceReport = validateRobotAssembly({
        parts: snapshot.parts,
        connections: snapshot.connections,
        foundation: snapshot.foundation,
        drivetrain: snapshot.drivetrain,
      });
      return {
        valid: sourceReport.isValid,
        diagnostics: sourceReport.diagnostics.map((diagnostic) =>
          toRuntimeDiagnostic(diagnostic, "mechanical")
        ),
        details: sourceReport,
      };
    },
  };

  const electrical: RobotRuntimeValidationCapabilities["electrical"] = {
    validate: async () => {
      const snapshot = getPreparedSnapshot();
      const sourceReport = validateElectricalAssembly({
        parts: snapshot.parts,
        electricalConnections: snapshot.electricalConnections,
      });
      return {
        valid: sourceReport.isValid,
        diagnostics: sourceReport.diagnostics.map((diagnostic) =>
          toRuntimeDiagnostic(
            {
              code: diagnostic.code,
              message: `${diagnostic.title}: ${diagnostic.reason}`,
              severity: diagnostic.severity,
              details: diagnostic,
            },
            "electrical"
          )
        ),
        details: sourceReport,
      };
    },
  };

  return { mechanical, electrical };
}

function toRuntimeDiagnostic(
  diagnostic: {
    readonly code: string;
    readonly message: string;
    readonly severity: RuntimeDiagnostic["severity"];
    readonly details?: unknown;
  },
  domain: "mechanical" | "electrical"
): RuntimeDiagnostic {
  return {
    code: diagnostic.code,
    message: diagnostic.message,
    severity: diagnostic.severity,
    domain,
    details: diagnostic.details ?? diagnostic,
  };
}
