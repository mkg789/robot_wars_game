import {
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
} from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { type ComponentRef, useEffect, useMemo, useRef, type RefObject } from "react";
import { Vector3 } from "three";
import {
  computeDefaultSimulationCameraPose,
  computeInspectionSimulationCameraPose,
  type SimulationCameraPreset,
} from "../../features/simulation/logic/simulationCamera";
import type {
  ArenaConfig,
  SimulationFrameSnapshot,
  SimulationWorld,
} from "../../features/simulation/simulationApi";

export type CameraRigMode =
  | "orbit"
  | "chase"
  | "blueprint"
  | "driver-booth";

export const CAMERA_RIG_MODE_OPTIONS: readonly {
  readonly id: CameraRigMode;
  readonly hotkey: "1" | "2" | "3" | "4";
  readonly label: string;
  readonly description: string;
}[] = [
  {
    id: "orbit",
    hotkey: "1",
    label: "1 · Orbit",
    description: "Free-orbit damped inspection camera around the arena.",
  },
  {
    id: "chase",
    hotkey: "2",
    label: "2 · Chase",
    description: "Smoothly damped chase cam tracking behind the robot heading.",
  },
  {
    id: "blueprint",
    hotkey: "3",
    label: "3 · Blueprint",
    description: "Top-down orthographic blueprint sized to arena bounds.",
  },
  {
    id: "driver-booth",
    hotkey: "4",
    label: "4 · Driver POV",
    description: "Driver booth perspective at 1.65m eye height outside the perimeter wall.",
  },
];

type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

interface SimulationCameraRigProps {
  readonly world: SimulationWorld;
  readonly arena: ArenaConfig;
  readonly rigMode: CameraRigMode;
  readonly cameraPreset: SimulationCameraPreset;
  readonly cameraResetKey: number;
  readonly latestSnapshotRef: RefObject<SimulationFrameSnapshot | null>;
}

/**
 * 4-mode damped R3F camera rig with wall-impact micro-shake and dynamic
 * orthographic blueprint framing.
 */
export default function SimulationCameraRig({
  world,
  arena,
  rigMode,
  cameraPreset,
  cameraResetKey,
  latestSnapshotRef,
}: SimulationCameraRigProps) {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsHandle>(null);

  const defaultCameraPose = useMemo(
    () => computeDefaultSimulationCameraPose(arena),
    [arena]
  );

  // Reusable targets & shake state
  const desiredCamPos = useMemo(() => new Vector3(), []);
  const desiredLookAt = useMemo(() => new Vector3(), []);
  const smoothedLookAt = useMemo(() => new Vector3(), []);
  const lastImpactStepRef = useRef(-1);
  const shakeEnergyRef = useRef(0);
  const shakeTimerRef = useRef(0);

  const arenaCenterX = (arena.bounds.minX + arena.bounds.maxX) / 2;
  const arenaCenterZ = (arena.bounds.minZ + arena.bounds.maxZ) / 2;
  const wallThick = arena.boundary.wallThicknessM ?? 0.2;

  // Compute dynamic orthographic half-extent fitting arena bounds comfortably
  const aspect = Math.max(0.5, size.width / Math.max(1, size.height));
  const halfSpan = Math.max(
    arena.dimensions.widthM * 0.56,
    (arena.dimensions.lengthM * 0.56) / aspect
  );

  // Apply explicit pose when switching modes, presets, reset key, or arena
  useEffect(() => {
    const pose = world.getRenderPose();
    const controls = controlsRef.current;

    if (rigMode === "blueprint") {
      camera.position.set(arenaCenterX, 24, arenaCenterZ);
      camera.up.set(1, 0, 0);
      if (controls) {
        controls.target.set(arenaCenterX, 0, arenaCenterZ);
        controls.update();
      } else {
        camera.lookAt(arenaCenterX, 0, arenaCenterZ);
      }
      smoothedLookAt.set(arenaCenterX, 0, arenaCenterZ);
      return;
    }

    camera.up.set(0, 1, 0);

    if (rigMode === "chase") {
      const cosH = Math.cos(pose.headingRadians);
      const sinH = Math.sin(pose.headingRadians);
      const backDist = 3.1;
      const camX = pose.xMeters - cosH * backDist;
      const camZ = pose.zMeters - sinH * backDist;
      camera.position.set(camX, 1.55, camZ);
      smoothedLookAt.set(
        pose.xMeters + cosH * 0.65,
        0.24,
        pose.zMeters + sinH * 0.65
      );
      if (controls) {
        controls.target.copy(smoothedLookAt);
        controls.update();
      } else {
        camera.lookAt(smoothedLookAt);
      }
      return;
    }

    if (rigMode === "driver-booth") {
      const boothX = arena.bounds.minX - wallThick - 1.25;
      const boothZ = arenaCenterZ + arena.dimensions.widthM * 0.22;
      camera.position.set(boothX, 1.65, boothZ);
      smoothedLookAt.set(pose.xMeters, 0.25, pose.zMeters);
      if (controls) {
        controls.target.copy(smoothedLookAt);
        controls.update();
      } else {
        camera.lookAt(smoothedLookAt);
      }
      return;
    }

    // Orbit mode
    const inspectionPose = computeInspectionSimulationCameraPose({
      preset: cameraPreset,
      arena,
      robotPose: pose,
      footprint: world.getRobotFootprint(),
    });
    camera.position.set(...inspectionPose.position);
    smoothedLookAt.set(...inspectionPose.target);
    if (controls) {
      controls.target.set(...inspectionPose.target);
      controls.update();
    } else {
      camera.lookAt(...inspectionPose.target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rigMode, cameraPreset, cameraResetKey, arena, world]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(0.1, Math.max(0.001, rawDelta));
    const snapshot = latestSnapshotRef.current;
    const pose = snapshot?.pose ?? world.getRenderPose();
    const activeCam = state.camera;

    // Trigger subtle damped shake on barrier collisions
    const impact = snapshot?.impactEvent;
    if (
      impact &&
      impact.stepCount !== lastImpactStepRef.current &&
      impact.normalImpulseNs >= 1.2
    ) {
      lastImpactStepRef.current = impact.stepCount;
      shakeEnergyRef.current = Math.min(
        0.11,
        Math.max(shakeEnergyRef.current, impact.normalImpulseNs * 0.009)
      );
    }

    if (shakeEnergyRef.current > 0.001) {
      shakeTimerRef.current += dt * 42;
      shakeEnergyRef.current *= Math.exp(-9 * dt);
    } else {
      shakeEnergyRef.current = 0;
    }

    const shakeX =
      shakeEnergyRef.current > 0
        ? Math.sin(shakeTimerRef.current * 1.3) * shakeEnergyRef.current
        : 0;
    const shakeY =
      shakeEnergyRef.current > 0
        ? Math.cos(shakeTimerRef.current * 1.9) * shakeEnergyRef.current * 0.7
        : 0;

    if (rigMode === "chase") {
      const cosH = Math.cos(pose.headingRadians);
      const sinH = Math.sin(pose.headingRadians);
      const lerpAlpha = 1 - Math.exp(-7.5 * dt);

      desiredCamPos.set(
        pose.xMeters - cosH * 3.15 + shakeX,
        1.55 + shakeY,
        pose.zMeters - sinH * 3.15
      );
      desiredLookAt.set(
        pose.xMeters + cosH * 0.75,
        0.24,
        pose.zMeters + sinH * 0.75
      );

      activeCam.position.lerp(desiredCamPos, lerpAlpha);
      smoothedLookAt.lerp(desiredLookAt, lerpAlpha);
      if (controlsRef.current) {
        controlsRef.current.target.copy(smoothedLookAt);
        controlsRef.current.update();
      } else {
        activeCam.lookAt(smoothedLookAt);
      }
      return;
    }

    if (rigMode === "driver-booth") {
      const lerpAlpha = 1 - Math.exp(-9.0 * dt);
      const boothX = arena.bounds.minX - wallThick - 1.25;
      const boothZ = arenaCenterZ + arena.dimensions.widthM * 0.22;
      activeCam.position.set(boothX + shakeX * 0.5, 1.65 + shakeY * 0.5, boothZ);
      desiredLookAt.set(pose.xMeters, 0.24, pose.zMeters);
      smoothedLookAt.lerp(desiredLookAt, lerpAlpha);
      if (controlsRef.current) {
        controlsRef.current.target.copy(smoothedLookAt);
        controlsRef.current.update();
      } else {
        activeCam.lookAt(smoothedLookAt);
      }
      return;
    }

    if (rigMode === "orbit" && shakeEnergyRef.current > 0 && controlsRef.current) {
      activeCam.position.x += shakeX * 0.35;
      activeCam.position.y += shakeY * 0.35;
      controlsRef.current.update();
    }
  });

  return (
    <>
      <PerspectiveCamera
        makeDefault={rigMode !== "blueprint"}
        fov={rigMode === "driver-booth" ? 50 : 45}
        near={0.08}
        far={160}
        position={[...defaultCameraPose.position]}
      />
      <OrthographicCamera
        makeDefault={rigMode === "blueprint"}
        left={-halfSpan * aspect}
        right={halfSpan * aspect}
        top={halfSpan}
        bottom={-halfSpan}
        near={0.5}
        far={120}
        position={[arenaCenterX, 24, arenaCenterZ]}
      />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enablePan={rigMode === "orbit" || rigMode === "blueprint"}
        enableZoom={rigMode === "orbit" || rigMode === "blueprint"}
        enableRotate={rigMode === "orbit"}
        minDistance={defaultCameraPose.minDistance}
        maxDistance={defaultCameraPose.maxDistance}
        minPolarAngle={0.04}
        maxPolarAngle={Math.PI * 0.48}
      />
    </>
  );
}
