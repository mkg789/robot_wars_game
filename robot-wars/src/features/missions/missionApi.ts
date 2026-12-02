import type {
  DifferentialDriveOdometryState,
  RobotProgramControllerState,
} from "../robotics/roboticsApi";
import type { SimulationTelemetrySnapshot } from "../simulation/simulationApi";

export type MissionId =
  | "navigation-challenge"
  | "obstacle-avoidance-challenge"
  | "stability-test";

export type MissionDifficulty = "beginner" | "intermediate" | "advanced";

export type MissionMetricId =
  | "mission-completion"
  | "elapsed-simulation-time"
  | "distance-travelled"
  | "navigation-progress"
  | "navigation-error"
  | "obstacle-avoidance-attempts"
  | "collision-count"
  | "stability";

export interface MissionObjectiveDefinition {
  readonly id: string;
  readonly label: string;
  readonly required: boolean;
}

export interface MissionDefinition {
  readonly id: MissionId;
  readonly name: string;
  readonly description: string;
  readonly difficulty: MissionDifficulty;
  readonly kind: "navigation" | "obstacle-avoidance" | "stability";
  readonly objectives: readonly MissionObjectiveDefinition[];
  readonly prerequisites: readonly string[];
  readonly constraints: readonly string[];
  readonly completionConditions: readonly string[];
  readonly failureConditions: readonly string[];
  readonly metrics: readonly MissionMetricId[];
  readonly environment?: {
    readonly arenaPresetId: string;
  };
}

export const MISSION_CATALOGUE: readonly MissionDefinition[] = Object.freeze([
  {
    id: "navigation-challenge",
    name: "Navigation Challenge",
    description:
      "Run a waypoint-navigation program and complete its planned route.",
    difficulty: "intermediate",
    kind: "navigation",
    objectives: [
      {
        id: "navigation-route",
        label: "Complete all waypoints in the active navigation route",
        required: true,
      },
      {
        id: "runtime-completion",
        label: "Complete the program without a runtime failure",
        required: true,
      },
    ],
    prerequisites: [
      "A mechanically and electrically ready robot.",
      "A program that starts waypoint navigation.",
    ],
    constraints: ["The route must be defined by the selected program."],
    completionConditions: [
      "The runtime completes and navigation reports all route waypoints completed.",
    ],
    failureConditions: [
      "The runtime fails or active waypoint navigation reports failure.",
    ],
    metrics: [
      "mission-completion",
      "elapsed-simulation-time",
      "distance-travelled",
      "navigation-progress",
      "navigation-error",
    ],
  },
  {
    id: "obstacle-avoidance-challenge",
    name: "Obstacle Avoidance Challenge",
    description:
      "Exercise the robot's existing reactive obstacle-avoidance controller.",
    difficulty: "advanced",
    kind: "obstacle-avoidance",
    objectives: [
      {
        id: "obstacle-avoidance",
        label: "Complete an obstacle-avoidance maneuver without becoming blocked",
        required: true,
      },
      {
        id: "runtime-completion",
        label: "Complete the program without a runtime failure",
        required: true,
      },
    ],
    prerequisites: [
      "A mechanically and electrically ready robot.",
      "A valid forward-facing distance sensor.",
      "A program that enables obstacle avoidance and drives toward an obstacle.",
    ],
    constraints: [
      "The obstacle arena is selected for this mission.",
      "Avoidance attempts are controller-reported maneuvers, not a collision counter.",
    ],
    completionConditions: [
      "The runtime completes after at least one avoidance attempt and the controller is not blocked.",
    ],
    failureConditions: [
      "The runtime fails or the avoidance controller reports a blocked state.",
    ],
    metrics: [
      "mission-completion",
      "elapsed-simulation-time",
      "distance-travelled",
      "obstacle-avoidance-attempts",
      "collision-count",
    ],
    environment: { arenaPresetId: "obstacle-test-arena-12x12" },
  },
  {
    id: "stability-test",
    name: "Stability Test",
    description:
      "Run the selected robot program and report only stability data the simulation exposes.",
    difficulty: "beginner",
    kind: "stability",
    objectives: [
      {
        id: "runtime-completion",
        label: "Complete the program without a runtime failure",
        required: true,
      },
      {
        id: "stability-telemetry",
        label: "Evaluate robot stability using available attitude telemetry",
        required: true,
      },
    ],
    prerequisites: ["A mechanically and electrically ready robot."],
    constraints: [
      "The current planar simulation does not expose roll or pitch stability telemetry.",
    ],
    completionConditions: ["The runtime completes without a runtime failure."],
    failureConditions: ["The runtime reports a failure."],
    metrics: [
      "mission-completion",
      "elapsed-simulation-time",
      "distance-travelled",
      "stability",
    ],
  },
]);

export type MissionLifecycleState =
  | "available"
  | "selected"
  | "preparing"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type MissionLifecycleEvent =
  | "select"
  | "prepare"
  | "start"
  | "complete"
  | "fail"
  | "cancel";

export interface MissionLifecycleTransition {
  readonly ok: boolean;
  readonly state: MissionLifecycleState;
  readonly error?: string;
}

const MISSION_TRANSITIONS: Readonly<
  Record<MissionLifecycleState, Partial<Record<MissionLifecycleEvent, MissionLifecycleState>>>
> = {
  available: { select: "selected" },
  selected: { prepare: "preparing", fail: "failed", cancel: "cancelled" },
  preparing: { start: "running", fail: "failed", cancel: "cancelled" },
  running: { complete: "completed", fail: "failed", cancel: "cancelled" },
  completed: {},
  failed: {},
  cancelled: {},
};

export function transitionMissionLifecycle(
  state: MissionLifecycleState,
  event: MissionLifecycleEvent
): MissionLifecycleTransition {
  const nextState = MISSION_TRANSITIONS[state][event];
  if (!nextState) {
    return {
      ok: false,
      state,
      error: `Cannot ${event} a mission while it is ${state}.`,
    };
  }
  return { ok: true, state: nextState };
}

export interface MissionObservation {
  readonly telemetry: SimulationTelemetrySnapshot;
  readonly odometry: DifferentialDriveOdometryState;
  readonly controlState: RobotProgramControllerState;
}

export interface MissionMetricResult {
  readonly id: MissionMetricId;
  readonly label: string;
  readonly value: number | boolean | null;
  readonly unit: string | null;
  readonly available: boolean;
  readonly reason?: string;
}

export interface MissionObjectiveResult {
  readonly id: string;
  readonly label: string;
  readonly required: boolean;
  readonly status: "completed" | "in-progress" | "incomplete" | "unavailable";
  readonly reason?: string;
}

export interface MissionEvaluation {
  readonly verdict: "in-progress" | "passed" | "failed" | "inconclusive" | "cancelled";
  readonly metrics: readonly MissionMetricResult[];
  readonly objectives: readonly MissionObjectiveResult[];
  readonly failureReason?: string;
}

type MissionOutcome = "running" | "completed" | "failed" | "cancelled";

function metric(
  id: MissionMetricId,
  label: string,
  value: number | boolean | null,
  unit: string | null,
  reason?: string
): MissionMetricResult {
  return {
    id,
    label,
    value,
    unit,
    available: reason === undefined,
    ...(reason !== undefined && { reason }),
  };
}

function evaluateObjective(
  mission: MissionDefinition,
  objective: MissionObjectiveDefinition,
  baseline: MissionObservation,
  current: MissionObservation,
  outcome: MissionOutcome
): MissionObjectiveResult {
  if (objective.id === "runtime-completion") {
    return {
      ...objective,
      status:
        outcome === "completed"
          ? "completed"
          : outcome === "running"
            ? "in-progress"
            : "incomplete",
    };
  }

  if (mission.kind === "navigation" && objective.id === "navigation-route") {
    const navigation = current.controlState.navigation;
    if (!navigation) {
      return {
        ...objective,
        status: "unavailable",
        reason: "The navigation controller did not provide route state.",
      };
    }
    if (navigation.status === "failed") {
      return {
        ...objective,
        status: "incomplete",
        reason: "The navigation controller reported a failure.",
      };
    }
    const previousStepCount = baseline.controlState.navigation?.stepCount ?? 0;
    const navigationRan = navigation.stepCount > previousStepCount;
    const routeCompleted =
      navigationRan &&
      navigation.status === "completed" &&
      navigation.totalWaypoints > 0 &&
      navigation.completedWaypoints >= navigation.totalWaypoints;
    return {
      ...objective,
      status: routeCompleted
        ? "completed"
        : outcome === "running"
          ? "in-progress"
          : "incomplete",
      ...(!routeCompleted &&
        outcome !== "running" && {
          reason: navigationRan
            ? "The navigation route did not report all waypoints completed."
            : "The selected program did not advance waypoint navigation.",
        }),
    };
  }

  if (
    mission.kind === "obstacle-avoidance" &&
    objective.id === "obstacle-avoidance"
  ) {
    const avoidance = current.controlState.avoidance;
    if (!avoidance || !avoidance.enabled) {
      return {
        ...objective,
        status: "unavailable",
        reason: "Obstacle avoidance was not enabled by the program.",
      };
    }
    if (avoidance.status === "blocked") {
      return {
        ...objective,
        status: "incomplete",
        reason: "The obstacle-avoidance controller reported a blocked state.",
      };
    }
    const previousAttempts = baseline.controlState.avoidance?.attemptCount ?? 0;
    const maneuverCompleted =
      avoidance.attemptCount > previousAttempts &&
      avoidance.maneuverPhase === "none" &&
      (avoidance.status === "clear" || avoidance.status === "slowing");
    return {
      ...objective,
      status: maneuverCompleted
        ? "completed"
        : outcome === "running"
          ? "in-progress"
          : "incomplete",
      ...(!maneuverCompleted &&
        outcome !== "running" && {
          reason:
            avoidance.attemptCount <= previousAttempts
              ? "No obstacle-avoidance maneuver was reported."
              : "The obstacle-avoidance maneuver did not reach a clear state.",
        }),
    };
  }

  if (mission.kind === "stability" && objective.id === "stability-telemetry") {
    return {
      ...objective,
      status: "unavailable",
      reason: "The planar simulation does not expose roll or pitch telemetry.",
    };
  }

  return {
    ...objective,
    status: "unavailable",
    reason: "No evaluator is available for this objective.",
  };
}

export function evaluateMission(
  mission: MissionDefinition,
  baseline: MissionObservation,
  current: MissionObservation,
  outcome: MissionOutcome,
  failureReason?: string
): MissionEvaluation {
  const metrics = mission.metrics.map((id): MissionMetricResult => {
    switch (id) {
      case "mission-completion":
        return metric(
          id,
          "Mission completion",
          outcome === "completed",
          null,
          outcome === "running"
            ? "The program is still running."
            : undefined
        );
      case "elapsed-simulation-time":
        {
          const elapsed =
            current.telemetry.timeSeconds - baseline.telemetry.timeSeconds;
          return elapsed < 0
            ? metric(
                id,
                "Elapsed simulation time",
                null,
                "s",
                "The simulation clock reset during the mission."
              )
            : metric(id, "Elapsed simulation time", elapsed, "s");
        }
      case "distance-travelled": {
        if (!baseline.odometry.isValid || !current.odometry.isValid) {
          return metric(
            id,
            "Distance travelled",
            null,
            "m",
            "Valid encoder odometry was not available for the full mission."
          );
        }
        const distance =
          current.odometry.traveledDistanceMeters -
          baseline.odometry.traveledDistanceMeters;
        if (distance < 0) {
          return metric(
            id,
            "Distance travelled",
            null,
            "m",
            "The odometry distance counter reset during the mission."
          );
        }
        return metric(id, "Distance travelled", distance, "m");
      }
      case "navigation-progress": {
        const navigation = current.controlState.navigation;
        if (!navigation) {
          return metric(
            id,
            "Navigation progress",
            null,
            "waypoints",
            "The navigation controller did not provide route state."
          );
        }
        const previousCompleted =
          baseline.controlState.navigation?.completedWaypoints ?? 0;
        if (navigation.completedWaypoints < previousCompleted) {
          return metric(
            id,
            "Navigation progress",
            null,
            "waypoints",
            "The navigation progress counter reset during the mission."
          );
        }
        return metric(
          id,
          "Navigation progress",
          navigation.completedWaypoints - previousCompleted,
          "waypoints"
        );
      }
      case "navigation-error": {
        const navigation = current.controlState.navigation;
        if (
          !navigation ||
          !navigation.currentTarget ||
          !Number.isFinite(navigation.estimatedDistanceMeters)
        ) {
          return metric(
            id,
            "Remaining waypoint distance",
            null,
            "m",
            "No active waypoint distance was available at evaluation time."
          );
        }
        return metric(
          id,
          "Remaining waypoint distance",
          navigation.estimatedDistanceMeters,
          "m"
        );
      }
      case "obstacle-avoidance-attempts": {
        const avoidance = current.controlState.avoidance;
        if (!avoidance) {
          return metric(
            id,
            "Obstacle-avoidance attempts",
            null,
            "attempts",
            "The obstacle-avoidance controller did not provide state."
          );
        }
        const previousAttempts =
          baseline.controlState.avoidance?.attemptCount ?? 0;
        if (avoidance.attemptCount < previousAttempts) {
          return metric(
            id,
            "Obstacle-avoidance attempts",
            null,
            "attempts",
            "The obstacle-avoidance counter reset during the mission."
          );
        }
        return metric(
          id,
          "Obstacle-avoidance attempts",
          avoidance.attemptCount - previousAttempts,
          "attempts"
        );
      }
      case "collision-count":
        return metric(
          id,
          "Collision count",
          null,
          "collisions",
          "Simulation telemetry exposes current contacts, not a cumulative collision count."
        );
      case "stability":
        return metric(
          id,
          "Stability",
          null,
          null,
          "The planar simulation does not expose roll or pitch telemetry."
        );
    }
  });

  const objectives = mission.objectives.map((objective) =>
    evaluateObjective(mission, objective, baseline, current, outcome)
  );
  const requiredObjectives = objectives.filter((objective) => objective.required);
  const hasIncomplete = requiredObjectives.some(
    (objective) => objective.status === "incomplete"
  );
  const hasUnavailable = requiredObjectives.some(
    (objective) => objective.status === "unavailable"
  );

  const verdict =
    outcome === "running"
      ? "in-progress"
      : outcome === "cancelled"
        ? "cancelled"
        : outcome === "failed" || hasIncomplete
          ? "failed"
          : hasUnavailable
            ? "inconclusive"
            : "passed";

  return {
    verdict,
    metrics,
    objectives,
    ...(failureReason && { failureReason }),
  };
}

export class MissionSession {
  readonly mission: MissionDefinition;
  private lifecycleState: MissionLifecycleState = "available";
  private baselineObservation: MissionObservation | null = null;
  private failureMessage: string | undefined;

  constructor(mission: MissionDefinition) {
    this.mission = mission;
  }

  get state(): MissionLifecycleState {
    return this.lifecycleState;
  }

  select(): MissionLifecycleTransition {
    return this.transition("select");
  }

  prepare(): MissionLifecycleTransition {
    return this.transition("prepare");
  }

  start(observation: MissionObservation): MissionLifecycleTransition {
    const transition = this.transition("start");
    if (transition.ok) this.baselineObservation = observation;
    return transition;
  }

  progress(observation: MissionObservation): MissionEvaluation | null {
    if (this.lifecycleState !== "running" || !this.baselineObservation) {
      return null;
    }
    return evaluateMission(
      this.mission,
      this.baselineObservation,
      observation,
      "running"
    );
  }

  complete(observation: MissionObservation): MissionEvaluation {
    const transition = this.transition("complete");
    if (!transition.ok || !this.baselineObservation) {
      return this.invalidEvaluation(transition.error);
    }
    const evaluation = evaluateMission(
      this.mission,
      this.baselineObservation,
      observation,
      "completed"
    );
    if (evaluation.verdict === "failed") {
      this.lifecycleState = "failed";
    }
    return evaluation;
  }

  fail(
    observation: MissionObservation,
    reason: string
  ): MissionEvaluation | null {
    const transition = this.transition("fail");
    if (!transition.ok) return null;
    this.failureMessage = reason;
    if (!this.baselineObservation) {
      return {
        verdict: "failed",
        metrics: [],
        objectives: this.mission.objectives.map((objective) => ({
          ...objective,
          status: "incomplete",
        })),
        failureReason: reason,
      };
    }
    return evaluateMission(
      this.mission,
      this.baselineObservation,
      observation,
      "failed",
      reason
    );
  }

  cancel(observation?: MissionObservation): MissionEvaluation | null {
    const transition = this.transition("cancel");
    if (!transition.ok) return null;
    if (!observation || !this.baselineObservation) {
      return {
        verdict: "cancelled",
        metrics: [],
        objectives: this.mission.objectives.map((objective) => ({
          ...objective,
          status: "incomplete",
        })),
      };
    }
    return evaluateMission(
      this.mission,
      this.baselineObservation,
      observation,
      "cancelled"
    );
  }

  private transition(event: MissionLifecycleEvent): MissionLifecycleTransition {
    const transition = transitionMissionLifecycle(this.lifecycleState, event);
    if (transition.ok) this.lifecycleState = transition.state;
    return transition;
  }

  private invalidEvaluation(reason?: string): MissionEvaluation {
    return {
      verdict: "failed",
      metrics: [],
      objectives: this.mission.objectives.map((objective) => ({
        ...objective,
        status: "incomplete",
      })),
      failureReason:
        reason ?? this.failureMessage ?? "The mission is not in a completable state.",
    };
  }
}
