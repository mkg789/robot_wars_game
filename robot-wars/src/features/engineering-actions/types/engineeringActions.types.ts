import type {
  ElectricalConnection,
} from "../../electrical/electricalApi";
import type {
  EngineeringFinding,
  EngineeringFindingDomain,
  EngineeringGuideReport,
} from "../../engineering-guide/engineeringGuideApi";
import type { VisualRobotProgram } from "../../programming/programmingApi";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../../robot-builder/mechanicalApi";

export type EngineeringActionDomain = "mechanical" | "electrical";

export type EngineeringActionKind =
  | "mechanical-adjust-position"
  | "mechanical-repair-attachment"
  | "electrical-replace-component"
  | "electrical-repair-wiring";

export type EngineeringActionStatus =
  | "available"
  | "previewing"
  | "applied"
  | "validation-failed"
  | "apply-failed"
  | "stale";

export interface EngineeringActionContext {
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly foundation: FoundationConfig | null;
  readonly drivetrain: DrivetrainConfiguration | null;
  readonly visualProgram: VisualRobotProgram | null;
  readonly selectedArenaId?: string;
  readonly stage?: string;
  readonly projectRevision?: number;
}

export interface ActionValidationResult {
  readonly valid: boolean;
  readonly issues: readonly string[];
  readonly warnings: readonly string[];
  readonly blockingReason?: string;
}

export interface MechanicalPositionChange {
  readonly kind: "part-position";
  readonly partId: string;
  readonly partName: string;
  readonly beforePosition: readonly [number, number, number];
  readonly afterPosition: readonly [number, number, number];
  readonly parentPartId?: string | null;
  readonly connectionId?: string | null;
}

export interface AffectedConnectionOutcome {
  readonly connectionId: string;
  readonly peerPartId: string;
  readonly peerName: string;
  readonly outcome:
    | "preserved"
    | "modified"
    | "added"
    | "removed"
    | "incompatible"
    | "disconnected";
  readonly detail: string;
}

export interface PartAttachmentChange {
  readonly kind: "part-attachment";
  readonly childId: string;
  readonly childName: string;
  readonly parentId: string;
  readonly parentName: string;
  readonly parentInterfaceId: string;
  readonly childInterfaceId: string;
  readonly beforePosition: readonly [number, number, number];
  readonly afterPosition: readonly [number, number, number];
}

export interface ElectricalWiringRepairChange {
  readonly kind: "electrical-wiring-repair";
  readonly targetPartId: string;
  readonly targetPartName: string;
  readonly addedConnections: readonly (Omit<ElectricalConnection, "id"> & {
    readonly id?: string;
  })[];
  readonly removedConnectionIds: readonly string[];
  readonly affectedConnections: readonly AffectedConnectionOutcome[];
}

export interface ElectricalComponentReplacementChange {
  readonly kind: "electrical-component-replacement";
  readonly partId: string;
  readonly partName: string;
  readonly beforeCatalogueId?: string;
  readonly beforeName: string;
  readonly afterCatalogueId: string;
  readonly afterName: string;
  readonly remappedConnections?: readonly ElectricalConnection[];
  readonly affectedConnections: readonly AffectedConnectionOutcome[];
}

export type EngineeringActionChange =
  | MechanicalPositionChange
  | PartAttachmentChange
  | ElectricalComponentReplacementChange
  | ElectricalWiringRepairChange;

export interface EngineeringPreviewMetric {
  readonly label: string;
  readonly value: string;
}

export interface EngineeringActionPreview {
  readonly beforeSummary: readonly EngineeringPreviewMetric[];
  readonly afterSummary: readonly EngineeringPreviewMetric[];
  readonly warnings: readonly string[];
  readonly affectedConnections: readonly AffectedConnectionOutcome[];
}

export interface EngineeringAction {
  readonly actionId: string;
  readonly findingId: string;
  readonly findingCode: string;
  readonly domain: EngineeringActionDomain;
  readonly kind: EngineeringActionKind;
  readonly title: string;
  readonly explanation: string;
  readonly isApplicable: boolean;
  readonly inapplicabilityReason?: string;
  readonly affectedPartIds: readonly string[];
  readonly affectedConnectionIds: readonly string[];
  readonly validationStatus: "valid" | "invalid";
}

export interface EngineeringActionProposal {
  readonly proposalId: string;
  readonly actionId: string;
  readonly findingId: string;
  readonly findingCode: string;
  readonly domain: EngineeringActionDomain;
  readonly kind: EngineeringActionKind;
  readonly title: string;
  readonly explanation: string;
  readonly stateFingerprint: string;
  readonly changes: readonly EngineeringActionChange[];
  readonly affectedPartIds: readonly string[];
  readonly affectedConnectionIds: readonly string[];
  readonly validation: ActionValidationResult;
  readonly isApplicable: boolean;
  readonly preview: EngineeringActionPreview;
  readonly createdAtIso: string;
}

export interface EngineeringActionResult {
  readonly status: "applied" | "validation-failed" | "apply-failed" | "stale";
  readonly actionId: string;
  readonly findingId: string;
  readonly proposalId: string;
  readonly message: string;
  readonly validation: ActionValidationResult;
  readonly postReport?: EngineeringGuideReport;
  readonly findingResolved?: boolean;
  readonly verificationNote?: string;
  readonly error?: string;
}

export interface EngineeringActionApplyOutcome {
  readonly success: boolean;
  readonly error?: string;
}

export interface EngineeringActionMutationPort {
  readonly getContext: () => EngineeringActionContext;
  readonly updatePartTransform: (
    partId: string,
    position: [number, number, number],
    rotation: [number, number, number],
    size?: [number, number, number]
  ) => EngineeringActionApplyOutcome;
  readonly attachPart: (
    childId: string,
    parentId: string,
    parentInterfaceId?: string,
    childInterfaceId?: string
  ) => EngineeringActionApplyOutcome;
  readonly replaceElectricalComponent: (
    partId: string,
    catalogueId: string
  ) => EngineeringActionApplyOutcome;
  readonly applyElectricalTransaction: (transaction: {
    readonly replacement?: {
      readonly partId: string;
      readonly catalogueId: string;
    };
    readonly updatedConnections?: readonly ElectricalConnection[];
    readonly addedConnections?: readonly (Omit<ElectricalConnection, "id"> & {
      readonly id?: string;
    })[];
    readonly removedConnectionIds?: readonly string[];
  }) => EngineeringActionApplyOutcome;
}

export interface EngineeringActionHandler {
  readonly kind: EngineeringActionKind;
  readonly domain: EngineeringActionDomain;
  readonly supportsFinding: (finding: EngineeringFinding) => boolean;
  readonly createProposal: (
    finding: EngineeringFinding,
    context: EngineeringActionContext
  ) => EngineeringActionProposal | null;
  readonly validateProposal: (
    proposal: EngineeringActionProposal,
    context: EngineeringActionContext
  ) => ActionValidationResult;
  readonly applyProposal: (
    proposal: EngineeringActionProposal,
    port: EngineeringActionMutationPort
  ) => EngineeringActionApplyOutcome;
}

export type EngineeringSolutionAutomationStatus =
  | "automatic-available"
  | "manual-only"
  | "informational-passed";

export type EngineeringRecommendedWorkspace =
  | "Workshop"
  | "Electrical"
  | "Program Builder"
  | "Simulation";

export interface EngineeringFindingSolution {
  readonly findingId: string;
  readonly findingCode: string;
  readonly domain: EngineeringFindingDomain;
  readonly summary: string;
  readonly whatIsWrong: string;
  readonly whyItIsHappening: string;
  readonly impactOnRobot: string;
  readonly recommendedCorrection: string;
  readonly manualSteps: readonly string[];
  readonly affectedTargets: readonly string[];
  readonly recommendedWorkspace: EngineeringRecommendedWorkspace;
  readonly automationStatus: EngineeringSolutionAutomationStatus;
  readonly unavailabilityReason?: string;
  readonly availableActions: readonly EngineeringAction[];
}
