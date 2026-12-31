import { Environment, Grid, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import { BufferAttribute, BufferGeometry, Euler, Group, Vector3 } from "three";
import type { ElectricalConnection } from "../../features/electrical/types/electrical.types";
import { isPropellerPart } from "../../features/robot-builder/logic/mountingInterfaces";
import {
  computeQuadXMotorLayout,
  isMultirotorFoundation,
  resolveMultirotorFrameConfig,
} from "../../features/robot-builder/logic/multirotorFrame";
import type {
  FoundationConfig,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import {
  buildReplayTrailPositions,
  computeEffectiveMotorSpinSign,
  interpolateMultirotorSample,
  isMotorSlotUnwired,
  type MultirotorHoverTestSummary,
  type MultirotorMotorId,
} from "../../features/simulation/simulationApi";
import {
  PROPELLER_CCW_COLOR,
  PROPELLER_CW_COLOR,
} from "../../hardware/shared/dronePrimitives";
import RobotObject from "../viewport/RobotObject";
import { WireHarnessLayer } from "../viewport/WireHarnessLayer";

export type ReplayCameraMode = "follow" | "fixed";
export type ReplaySpeed = 0.25 | 0.5 | 1;

export interface MultirotorReplayViewportProps {
  readonly foundation: FoundationConfig;
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly flightTest: MultirotorHoverTestSummary;
  readonly playbackTimeS: number;
  readonly isPlaying: boolean;
  readonly playbackSpeed: ReplaySpeed;
  readonly onTimeChange: (nextTimeS: number) => void;
  readonly onTogglePlay: () => void;
  readonly onRestart: () => void;
  readonly onSpeedChange: (speed: ReplaySpeed) => void;
}

const NOOP = () => {};
const NO_RAYCAST = () => {};
const PILOT_EULER = new Euler(0, 0, 0, "YZX");
const TARGET_SCRATCH = new Vector3();
const DELTA_SCRATCH = new Vector3();

type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

function ReplaySceneContent({
  foundation,
  parts,
  electricalConnections,
  flightTest,
  playbackTimeS,
  isPlaying,
  playbackSpeed,
  cameraMode,
  onTimeChange,
}: {
  readonly foundation: FoundationConfig;
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly flightTest: MultirotorHoverTestSummary;
  readonly playbackTimeS: number;
  readonly isPlaying: boolean;
  readonly playbackSpeed: ReplaySpeed;
  readonly cameraMode: ReplayCameraMode;
  readonly onTimeChange: (nextTimeS: number) => void;
}) {
  const droneRef = useRef<Group>(null);
  const controlsRef = useRef<OrbitControlsHandle>(null);
  const timeRef = useRef(playbackTimeS);
  const lastUiSyncRef = useRef(0);
  const prevTargetRef = useRef(new Vector3(0, 0.3, 0));
  const propAngleRefs = useRef<[number, number, number, number]>([0, 0, 0, 0]);
  const propGroupRefs = useRef<Array<Group | null>>([null, null, null, null]);

  useEffect(() => {
    timeRef.current = playbackTimeS;
  }, [playbackTimeS]);

  const maxTimeS =
    flightTest.samples.length > 0
      ? flightTest.samples[flightTest.samples.length - 1].tS
      : flightTest.durationS;

  const quadCfg = useMemo(
    () => resolveMultirotorFrameConfig(foundation),
    [foundation]
  );
  const quadSlots = useMemo(
    () => computeQuadXMotorLayout(quadCfg),
    [quadCfg]
  );

  const hasProceduralMembers = useMemo(
    () => parts.some((p) => Boolean(p.foundationMemberRole)),
    [parts]
  );

  const connectedByPart = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const conn of electricalConnections) {
      const sList = map.get(conn.sourcePartId) ?? [];
      if (!sList.includes(conn.sourceInterfaceId)) sList.push(conn.sourceInterfaceId);
      map.set(conn.sourcePartId, sList);
      const tList = map.get(conn.targetPartId) ?? [];
      if (!tList.includes(conn.targetInterfaceId)) tList.push(conn.targetInterfaceId);
      map.set(conn.targetPartId, tList);
    }
    return map;
  }, [electricalConnections]);

  const propSlotByPartId = useMemo(() => {
    const map = new Map<string, { slotIdx: number; slotId: MultirotorMotorId; phaseReversed: boolean; spinSign: 1 | -1 }>();
    for (const part of parts) {
      if (!isPropellerPart(part)) continue;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < quadSlots.length; i += 1) {
        const s = quadSlots[i];
        const d = Math.hypot(part.position[0] - s.tipX, part.position[2] - s.tipZ);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const slot = quadSlots[bestIdx];
      const phaseReversed = Boolean(
        flightTest.reversedPhaseMotorIds?.includes(slot.id)
      );
      map.set(part.id, {
        slotIdx: bestIdx,
        slotId: slot.id,
        phaseReversed,
        spinSign: computeEffectiveMotorSpinSign(slot.spinDirection, phaseReversed),
      });
    }
    return map;
  }, [parts, quadSlots, flightTest.reversedPhaseMotorIds]);

  const trailGeometry = useMemo(() => new BufferGeometry(), []);
  useEffect(() => {
    return () => {
      trailGeometry.dispose();
    };
  }, [trailGeometry]);

  const updateTrail = (tS: number) => {
    const positions = buildReplayTrailPositions(flightTest.samples, tS);
    if (positions.length >= 6) {
      trailGeometry.setAttribute("position", new BufferAttribute(positions, 3));
      trailGeometry.computeBoundingSphere();
    } else {
      trailGeometry.setAttribute(
        "position",
        new BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0]), 3)
      );
    }
  };

  useEffect(() => {
    updateTrail(playbackTimeS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playbackTimeS, flightTest.samples]);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta);
    let currentT = timeRef.current;
    if (isPlaying) {
      currentT = Math.min(maxTimeS, currentT + dt * playbackSpeed);
      timeRef.current = currentT;
      const now = state.clock.elapsedTime;
      if (now - lastUiSyncRef.current > 0.04 || currentT >= maxTimeS) {
        lastUiSyncRef.current = now;
        onTimeChange(currentT);
      }
      updateTrail(currentT);
    }

    const pose = interpolateMultirotorSample(flightTest.samples, currentT);
    const group = droneRef.current;
    if (pose && group) {
      group.position.set(
        pose.positionM[0],
        pose.positionM[1],
        pose.positionM[2]
      );
      // Matches quaternionToPilotEulerRad in multirotorSim.ts: R = Ry(yaw) * Rz(pitch) * Rx(roll)
      PILOT_EULER.set(pose.rollRad, pose.yawRad, pose.pitchRad, "YZX");
      group.quaternion.setFromEuler(PILOT_EULER);

      // Spin propellers strictly in local hub space without touching store transforms.
      for (const [, meta] of propSlotByPartId) {
        const g = propGroupRefs.current[meta.slotIdx];
        if (!g) continue;
        const thrPct = pose.motorThrottlePct[meta.slotIdx];
        const unwired = isMotorSlotUnwired(meta.slotId, flightTest.unwiredMotorIds);
        const omegaRadS = unwired ? 0 : (thrPct / 100) * 58;
        if (isPlaying) {
          propAngleRefs.current[meta.slotIdx] += omegaRadS * meta.spinSign * dt * playbackSpeed;
        }
        g.rotation.y = propAngleRefs.current[meta.slotIdx];
      }

      // Camera Follow / Fixed Pad mode
      const controls = controlsRef.current;
      if (controls) {
        if (cameraMode === "follow") {
          TARGET_SCRATCH.set(
            pose.positionM[0],
            pose.positionM[1] + 0.08,
            pose.positionM[2]
          );
          DELTA_SCRATCH.copy(TARGET_SCRATCH).sub(prevTargetRef.current);
          controls.target.lerp(TARGET_SCRATCH, Math.min(1, dt * 8));
          state.camera.position.addScaledVector(DELTA_SCRATCH, Math.min(1, dt * 8));
          prevTargetRef.current.copy(TARGET_SCRATCH);
          controls.update();
        }
      }
    }
  });

  const activePose = interpolateMultirotorSample(flightTest.samples, playbackTimeS);
  const fullTrailGeom = useMemo(() => {
    const geom = new BufferGeometry();
    const pos = buildReplayTrailPositions(flightTest.samples, maxTimeS);
    geom.setAttribute(
      "position",
      new BufferAttribute(pos.length >= 6 ? pos : new Float32Array([0, 0, 0, 0, 0, 0]), 3)
    );
    return geom;
  }, [flightTest.samples, maxTimeS]);
  useEffect(() => () => fullTrailGeom.dispose(), [fullTrailGeom]);

  return (
    <>
      <color attach="background" args={["#050a14"]} />
      <hemisphereLight args={["#dce7f1", "#1e293b", 0.65]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 7, 5]} intensity={1.6} />
      <directionalLight position={[-4, 3, -3]} intensity={0.45} />

      {/* Ground grid + takeoff pad marker at (0, 0, 0) */}
      <Grid
        position={[0, -0.002, 0]}
        args={[16, 16]}
        cellSize={0.25}
        cellThickness={0.5}
        cellColor="#263547"
        sectionSize={1}
        sectionThickness={1}
        sectionColor="#3e546d"
        fadeDistance={10}
        fadeStrength={0.9}
        infiniteGrid
      />
      <group position={[0, 0.001, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.26, 0.3, 40]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.45} depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <circleGeometry args={[0.26, 40]} />
          <meshBasicMaterial color="#0c4a6e" transparent opacity={0.12} depthWrite={false} />
        </mesh>
        {/* +X Forward heading marker */}
        <mesh position={[0.38, 0.001, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} raycast={NO_RAYCAST}>
          <coneGeometry args={[0.045, 0.1, 3]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.7} depthWrite={false} />
        </mesh>
      </group>

      {/* Faint full flight path + bright progress trail */}
      <line>
        <primitive object={fullTrailGeom} attach="geometry" />
        <lineBasicMaterial color="#38bdf8" transparent opacity={0.22} />
      </line>
      <line>
        <primitive object={trailGeometry} attach="geometry" />
        <lineBasicMaterial color="#22d3ee" transparent opacity={0.85} />
      </line>

      {/* Real Quad-X assembly driven strictly by read-only replay transforms */}
      <group ref={droneRef} name="multirotor-replay-drone">
        {parts.map((part) => {
          const propMeta = propSlotByPartId.get(part.id);
          const obj = (
            <RobotObject
              key={part.id}
              part={part}
              selected={false}
              highlighted={false}
              attached={Boolean(part.parentAttachmentId)}
              transformMode="select"
              hasProceduralMembers={hasProceduralMembers}
              foundation={foundation}
              connectedInterfaceIds={connectedByPart.get(part.id)}
              onSelect={NOOP}
              onTransformUpdate={NOOP}
              onTransformStart={NOOP}
              onTransformEnd={NOOP}
              suppressChassisClick
            />
          );
          if (!propMeta) return obj;
          return (
            <group key={part.id} position={part.position}>
              <group
                ref={(el) => {
                  propGroupRefs.current[propMeta.slotIdx] = el;
                }}
              >
                <group position={[-part.position[0], -part.position[1], -part.position[2]]}>
                  {obj}
                </group>
              </group>
            </group>
          );
        })}

        <WireHarnessLayer
          parts={parts as RobotPart[]}
          electricalConnections={electricalConnections}
          foundation={foundation}
          displayMode="realistic"
          showUnconnectedPins={false}
        />

        {/* Color-coded motor throttle / saturation / unwired rings */}
        {quadSlots.map((slot, idx) => {
          const thrPct = activePose?.motorThrottlePct[idx] ?? 0;
          const unwired = isMotorSlotUnwired(slot.id, flightTest.unwiredMotorIds);
          const saturated = !unwired && thrPct >= 97;
          const ringColor = unwired
            ? "#ef4444"
            : saturated
              ? "#f97316"
              : slot.spinDirection === "cw"
                ? PROPELLER_CW_COLOR
                : PROPELLER_CCW_COLOR;
          const opacity = unwired ? 0.55 : saturated ? 0.8 : 0.2 + (thrPct / 100) * 0.45;
          const mountedProp = parts.find(
            (p) =>
              isPropellerPart(p) &&
              Math.hypot(p.position[0] - slot.tipX, p.position[2] - slot.tipZ) < 0.05
          );
          const diskY = mountedProp ? mountedProp.position[1] : 0.12;
          return (
            <mesh
              key={slot.id}
              position={[slot.tipX, diskY, slot.tipZ]}
              rotation={[-Math.PI / 2, 0, 0]}
              raycast={NO_RAYCAST}
            >
              <ringGeometry
                args={[
                  quadCfg.propClearanceRadiusM - 0.008,
                  quadCfg.propClearanceRadiusM,
                  32,
                ]}
              />
              <meshBasicMaterial
                color={ringColor}
                transparent
                opacity={opacity}
                depthWrite={false}
              />
            </mesh>
          );
        })}
      </group>

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={0.35}
        maxDistance={12}
        target={[0, Math.min(1.5, flightTest.targetAltitudeM * 0.6), 0]}
      />

      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.4}
          color="#e2e8f0"
          position={[0, 6, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[10, 10, 1]}
        />
      </Environment>
    </>
  );
}

export function MultirotorReplayViewport({
  foundation,
  parts,
  electricalConnections,
  flightTest,
  playbackTimeS,
  isPlaying,
  playbackSpeed,
  onTimeChange,
  onTogglePlay,
  onRestart,
  onSpeedChange,
}: MultirotorReplayViewportProps) {
  const [cameraMode, setCameraMode] = useState<ReplayCameraMode>("follow");

  if (!isMultirotorFoundation(foundation)) {
    return null;
  }

  const maxTimeS =
    flightTest.samples.length > 0
      ? flightTest.samples[flightTest.samples.length - 1].tS
      : flightTest.durationS;
  const pose = interpolateMultirotorSample(flightTest.samples, playbackTimeS);

  return (
    <div
      data-testid="multirotor-replay-viewport"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        background: "rgba(2, 6, 23, 0.72)",
        border: "1px solid rgba(56, 189, 248, 0.3)",
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      <div style={{ width: "100%", height: 290, position: "relative" }}>
        <Canvas
          camera={{ position: [1.1, 0.95, 1.35], fov: 44, near: 0.05, far: 60 }}
          dpr={[1, 2]}
        >
          <ReplaySceneContent
            foundation={foundation}
            parts={parts}
            electricalConnections={electricalConnections}
            flightTest={flightTest}
            playbackTimeS={playbackTimeS}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            cameraMode={cameraMode}
            onTimeChange={onTimeChange}
          />
        </Canvas>
        {pose && (
          <div
            style={{
              position: "absolute",
              top: 8,
              left: 10,
              fontSize: 10,
              color: "#cbd5e1",
              background: "rgba(2, 6, 23, 0.7)",
              border: "1px solid rgba(148, 163, 184, 0.25)",
              borderRadius: 4,
              padding: "3px 7px",
              pointerEvents: "none",
            }}
          >
            t={pose.tS.toFixed(2)}s · alt {pose.positionM[1].toFixed(2)}m · R{" "}
            {pose.rollDeg.toFixed(1)}° / P {pose.pitchDeg.toFixed(1)}° / Y{" "}
            {pose.yawDeg.toFixed(1)}° · {pose.packVoltageV.toFixed(2)}V
          </div>
        )}
      </div>

      {/* Compact playback bar */}
      <div
        style={{
          padding: "0 10px 10px",
          display: "flex",
          flexDirection: "column",
          gap: 6,
          fontSize: 11,
        }}
      >
        <input
          type="range"
          aria-label="Flight replay timeline scrubber"
          data-testid="replay-scrubber"
          min={0}
          max={Math.max(0.05, maxTimeS)}
          step={0.01}
          value={Math.min(playbackTimeS, maxTimeS)}
          onChange={(e) => onTimeChange(Number(e.target.value))}
          style={{ width: "100%" }}
        />
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 6,
          }}
        >
          <div style={{ display: "flex", gap: 4 }}>
            <button
              type="button"
              className="secondary-button"
              data-testid="replay-play-pause-btn"
              style={{ fontSize: 10, padding: "3px 8px" }}
              onClick={onTogglePlay}
            >
              {isPlaying ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              className="secondary-button"
              data-testid="replay-restart-btn"
              style={{ fontSize: 10, padding: "3px 8px" }}
              onClick={onRestart}
            >
              Restart
            </button>
          </div>
          <div style={{ display: "flex", gap: 3 }}>
            {([0.25, 0.5, 1] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                className={
                  playbackSpeed === spd ? "primary-button" : "sim-clear-selection-btn"
                }
                style={{ fontSize: 10, padding: "2px 6px" }}
                onClick={() => onSpeedChange(spd)}
              >
                {spd}×
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 3 }}>
            {(["follow", "fixed"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={
                  cameraMode === mode ? "primary-button" : "sim-clear-selection-btn"
                }
                style={{ fontSize: 10, padding: "2px 6px" }}
                onClick={() => setCameraMode(mode)}
              >
                {mode === "follow" ? "Follow" : "Fixed Pad"}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
