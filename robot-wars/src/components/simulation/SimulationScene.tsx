import { Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group } from "three";
import type { SimulationCameraPreset } from "../../features/simulation/logic/simulationCamera";
import type {
  DrivetrainConfiguration,
  RobotConnection,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import type {
  ArenaConfig,
  ArenaOperationalState,
  RobotDiegeticTelemetry,
  SimulationFrameSnapshot,
  SimulationTelemetrySnapshot,
  SimulationWorld,
} from "../../features/simulation/simulationApi";
import ArenaEnvironmentMesh from "./ArenaEnvironmentMesh";
import {
  DEFAULT_ARENA_VISUAL_PROFILE_ID,
  resolveArenaVisualProfile,
  type ArenaVisualProfileId,
} from "./arenaVisualProfiles";
import SimulationCameraRig, { type CameraRigMode } from "./SimulationCameraRig";
import SimulationRobotMesh from "./SimulationRobotMesh";
import SimulationTelemetryOverlays, {
  DEFAULT_SIMULATION_OVERLAY_TOGGLES,
  type SimulationOverlayToggles,
} from "./SimulationTelemetryOverlays";

interface SimulationSceneProps {
  readonly world: SimulationWorld;
  readonly arena: ArenaConfig;
  readonly collidedBarrierIds: readonly string[];
  readonly rigMode?: CameraRigMode;
  readonly cameraPreset: SimulationCameraPreset;
  readonly cameraResetKey: number;
  readonly onTelemetryTick: (snapshot: SimulationTelemetrySnapshot) => void;
  readonly onFrameSnapshotTick?: (snapshot: SimulationFrameSnapshot) => void;
  readonly assemblyParts?: readonly RobotPart[];
  readonly connections?: readonly RobotConnection[];
  readonly drivetrain?: DrivetrainConfiguration | null;
  readonly selectedPartId?: string | null;
  readonly visualProfileId?: ArenaVisualProfileId;
  readonly operationalState?: ArenaOperationalState;
  readonly overlayToggles?: SimulationOverlayToggles;
  readonly lightingIntensityScale?: number;
}

const TELEMETRY_SYNC_INTERVAL_SECONDS = 0.08;
const MAX_RENDER_FRAME_DELTA_SECONDS = 0.1;

/**
 * Three.js / React Three Fiber scene driving visual updates from SimulationWorld.
 *
 * Updates robot group position/rotation, wheel spin, and optional follow-camera
 * tracking imperatively inside useFrame so React does not rerender per physics step.
 */
export default function SimulationScene({
  world,
  arena,
  collidedBarrierIds,
  rigMode = "orbit",
  cameraPreset,
  cameraResetKey,
  onTelemetryTick,
  onFrameSnapshotTick,
  assemblyParts,
  connections,
  drivetrain,
  selectedPartId = null,
  visualProfileId = DEFAULT_ARENA_VISUAL_PROFILE_ID,
  operationalState = "idle",
  overlayToggles = DEFAULT_SIMULATION_OVERLAY_TOGGLES,
  lightingIntensityScale = 1,
}: SimulationSceneProps) {
  const robotGroupRef = useRef<Group>(null);
  const leftWheelRefs = useRef<(Group | null)[]>([]);
  const rightWheelRefs = useRef<(Group | null)[]>([]);
  const latestSnapshotRef = useRef<SimulationFrameSnapshot | null>(null);
  const diegeticTelemetryRef = useRef<RobotDiegeticTelemetry | null>(null);
  const telemetryAccumulatorRef = useRef(0);
  const lastCollisionKeyRef = useRef("");
  const lastStepCountRef = useRef(0);
  const lastProgramStatusRef = useRef(world.getControlState().programStatus);
  const lastActiveInstructionRef = useRef(
    world.getControlState().executionTrace?.activeInstructionId ?? null
  );

  const syncVisualPose = (deltaSeconds: number, resetWheelRotation: boolean) => {
    const pose = world.getRenderPose();
    const group = robotGroupRef.current;
    if (group) {
      group.position.set(pose.xMeters, 0, pose.zMeters);
      // In Three.js right-handed space, rotation.y = -headingRadians rotates +X toward +Z
      group.rotation.set(0, -pose.headingRadians, 0);
    }

    for (const wheel of leftWheelRefs.current) {
      if (wheel && wheel.parent) {
        if (resetWheelRotation) {
          wheel.rotation.x = 0;
        } else if (deltaSeconds > 0) {
          const sign =
            typeof wheel.userData?.axleSpinSign === "number"
              ? wheel.userData.axleSpinSign
              : -1;
          wheel.rotation.x +=
            sign * pose.leftWheelAngularVelocityRadPerSec * deltaSeconds;
        }
      }
    }
    for (const wheel of rightWheelRefs.current) {
      if (wheel && wheel.parent) {
        if (resetWheelRotation) {
          wheel.rotation.x = 0;
        } else if (deltaSeconds > 0) {
          const sign =
            typeof wheel.userData?.axleSpinSign === "number"
              ? wheel.userData.axleSpinSign
              : 1;
          wheel.rotation.x +=
            sign * pose.rightWheelAngularVelocityRadPerSec * deltaSeconds;
        }
      }
    }
  };

  // Sync pose on world or arena switch
  useEffect(() => {
    syncVisualPose(0, true);
    lastStepCountRef.current = world.getRunnerState().totalPhysicsSteps;
    const frameSnap = world.getLatestFrameSnapshot();
    latestSnapshotRef.current = frameSnap;
    diegeticTelemetryRef.current = frameSnap.diegetic;
    lastCollisionKeyRef.current = frameSnap.telemetry.collision.collidedBarrierIds.join("|");
    onTelemetryTick(frameSnap.telemetry);
    onFrameSnapshotTick?.(frameSnap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, arena]);

  useFrame((_, rawDelta) => {
    const clampedDelta = Math.min(
      Math.max(0, Number.isFinite(rawDelta) ? rawDelta : 0),
      MAX_RENDER_FRAME_DELTA_SECONDS
    );
    const status = world.getLifecycleStatus();
    if (status === "running") {
      world.stepFrame(clampedDelta);
    }
    const postStatus = world.getLifecycleStatus();

    const currentSteps = world.getRunnerState().totalPhysicsSteps;
    const didReset = currentSteps === 0 && lastStepCountRef.current > 0;
    lastStepCountRef.current = currentSteps;

    const ctrlState = world.getControlState();
    const isProgramPaused =
      ctrlState.controlSource !== "manual" && ctrlState.programStatus === "paused";
    syncVisualPose(
      postStatus === "running" && !isProgramPaused ? clampedDelta : 0,
      didReset
    );

    const frameSnap = world.getLatestFrameSnapshot();
    latestSnapshotRef.current = frameSnap;
    diegeticTelemetryRef.current = frameSnap.diegetic;

    const collision = frameSnap.telemetry.collision;
    const collisionKey = collision.collidedBarrierIds.join("|");
    const collisionChanged = collisionKey !== lastCollisionKeyRef.current;
    const nextActiveInstr = ctrlState.executionTrace?.activeInstructionId ?? null;
    const programStateChanged =
      ctrlState.programStatus !== lastProgramStatusRef.current ||
      nextActiveInstr !== lastActiveInstructionRef.current;

    if (postStatus !== "running") {
      telemetryAccumulatorRef.current = 0;
      if (collisionChanged || programStateChanged || didReset) {
        lastCollisionKeyRef.current = collisionKey;
        lastProgramStatusRef.current = ctrlState.programStatus;
        lastActiveInstructionRef.current = nextActiveInstr;
        onTelemetryTick(frameSnap.telemetry);
        onFrameSnapshotTick?.(frameSnap);
      }
      return;
    }

    telemetryAccumulatorRef.current += clampedDelta;
    if (
      collisionChanged ||
      programStateChanged ||
      telemetryAccumulatorRef.current >= TELEMETRY_SYNC_INTERVAL_SECONDS
    ) {
      telemetryAccumulatorRef.current = 0;
      lastCollisionKeyRef.current = collisionKey;
      lastProgramStatusRef.current = ctrlState.programStatus;
      lastActiveInstructionRef.current = nextActiveInstr;
      onTelemetryTick(frameSnap.telemetry);
      onFrameSnapshotTick?.(frameSnap);
    }
  });

  const arenaSpan = Math.max(arena.dimensions.lengthM, arena.dimensions.widthM);
  const centerX = (arena.bounds.minX + arena.bounds.maxX) / 2;
  const centerZ = (arena.bounds.minZ + arena.bounds.maxZ) / 2;
  const profile = useMemo(
    () => resolveArenaVisualProfile(visualProfileId),
    [visualProfileId]
  );
  const shadowExtent = Math.max(14, arenaSpan * 0.95);

  return (
    <>
      <color attach="background" args={[profile.backgroundColor]} />
      <fog attach="fog" args={[profile.fogColor, profile.fogNear, profile.fogFar]} />

      <hemisphereLight
        args={[
          profile.hemisphereSkyColor,
          profile.hemisphereGroundColor,
          profile.hemisphereIntensity * lightingIntensityScale,
        ]}
      />
      <ambientLight intensity={profile.ambientIntensity * lightingIntensityScale} />
      <directionalLight
        position={[
          centerX + profile.keyLightPosition[0],
          profile.keyLightPosition[1],
          centerZ + profile.keyLightPosition[2],
        ]}
        color={profile.keyLightColor}
        intensity={profile.keyLightIntensity * lightingIntensityScale}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.5}
        shadow-camera-far={48}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
      />
      <directionalLight
        position={[
          centerX + profile.fillLightPosition[0],
          profile.fillLightPosition[1],
          centerZ + profile.fillLightPosition[2],
        ]}
        color={profile.fillLightColor}
        intensity={profile.fillLightIntensity * lightingIntensityScale}
      />
      <pointLight
        position={[centerX, 6.2, centerZ]}
        color={profile.accentLightColor}
        intensity={profile.accentLightIntensity * lightingIntensityScale}
        distance={26}
        decay={1.5}
      />

      <ArenaEnvironmentMesh
        arena={arena}
        collidedBarrierIds={collidedBarrierIds}
        profile={profile}
        operationalState={operationalState}
        showBaseGrid={overlayToggles.showGrid}
      />

      <SimulationRobotMesh
        robotConfig={world.getRobotConfig()}
        footprint={world.getRobotFootprint()}
        robotGroupRef={robotGroupRef}
        leftWheelRefs={leftWheelRefs}
        rightWheelRefs={rightWheelRefs}
        hasCollision={collidedBarrierIds.length > 0}
        assemblyParts={assemblyParts}
        connections={connections}
        drivetrain={drivetrain}
        selectedPartId={selectedPartId}
        diegeticTelemetryRef={diegeticTelemetryRef}
      />

      <SimulationTelemetryOverlays
        world={world}
        arena={arena}
        robotConfig={world.getRobotConfig()}
        footprint={world.getRobotFootprint()}
        latestSnapshotRef={latestSnapshotRef}
        toggles={overlayToggles}
      />

      <SimulationCameraRig
        world={world}
        arena={arena}
        rigMode={rigMode}
        cameraPreset={cameraPreset}
        cameraResetKey={cameraResetKey}
        latestSnapshotRef={latestSnapshotRef}
      />

      {/* Procedural environment map for crisp metallic reflections without network HDR fetches */}
      <Environment
        resolution={256}
        frames={1}
        environmentIntensity={profile.environmentIntensity}
      >
        <Lightformer
          form="rect"
          intensity={2.2}
          color={profile.lightformerPrimaryColor}
          scale={[16, 4, 1]}
          position={[0, 8, -4]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.0}
          color={profile.lightformerPrimaryColor}
          scale={[16, 4, 1]}
          position={[0, 8, 4]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.4}
          color={profile.lightformerSecondaryColor}
          scale={[18, 3, 1]}
          position={[0, 4.5, -14]}
        />
        <Lightformer
          form="ring"
          intensity={1.1}
          color={profile.accentLightColor}
          scale={[12, 12, 1]}
          position={[12, 5, 10]}
          rotation={[0, -Math.PI / 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.55}
          color={profile.lightformerFloorColor}
          scale={[30, 30, 1]}
          position={[0, -4, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>
    </>
  );
}
