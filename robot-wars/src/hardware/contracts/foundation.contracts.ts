import type { ComponentType } from "react";
import type {
  AttachmentInterface,
  FoundationConfig,
  ProceduralFoundationArchitectureId,
  ProceduralFoundationConfig,
  RobotArchetype,
  RobotConnection,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";

export interface ProceduralArchitectureSpec {
  readonly id: ProceduralFoundationArchitectureId;
  readonly archetype: RobotArchetype;
  readonly name: string;
  readonly shortName: string;
  readonly icon: string;
  readonly description: string;
  readonly defaultDimensions: {
    readonly length: number;
    readonly width: number;
    readonly height: number;
    readonly thickness: number;
  };
}

export interface ProceduralFoundationAssemblyResult {
  readonly rootPart: RobotPart;
  readonly memberParts: readonly RobotPart[];
  readonly memberConnections: readonly RobotConnection[];
}

export interface FoundationGraphicsProps {
  readonly foundation: FoundationConfig;
  readonly part?: RobotPart;
  readonly selected?: boolean;
  readonly highlighted?: boolean;
  readonly preview?: boolean;
}

export interface FoundationModuleContract {
  readonly id: ProceduralFoundationArchitectureId;
  readonly archetype: RobotArchetype;
  readonly metadata: ProceduralArchitectureSpec;
  readonly createDefaultConfig: (
    config?: Partial<ProceduralFoundationConfig>
  ) => ProceduralFoundationConfig;
  readonly buildAssembly: (
    foundation: FoundationConfig
  ) => ProceduralFoundationAssemblyResult;
  readonly getMountInterfaces?: (
    foundation: FoundationConfig
  ) => AttachmentInterface[];
  readonly Graphics?: ComponentType<FoundationGraphicsProps>;
  /** Opt-in flag: when true, `Graphics` renders the entire procedural frame mesh and member parts act as invisible pick proxies. */
  readonly rendersUnifiedFrame?: boolean;
}
