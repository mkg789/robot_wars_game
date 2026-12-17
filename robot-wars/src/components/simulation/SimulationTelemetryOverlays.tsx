import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Line as ThreeLine,
  LineBasicMaterial,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";
import type {
  ArenaConfig,
  SimulationFrameSnapshot,
  SimulationRobotConfig,
  SimulationWorld,
} from "../../features/simulation/simulationApi";
import SimulationRobotMesh from "./SimulationRobotMesh";

export interface SimulationOverlayToggles {
  readonly showGrid: boolean;
  readonly showSensorBeams: boolean;
  readonly showSkidMarks: boolean;
  readonly showTrajectory: boolean;
  readonly showVelocityVector: boolean;
  readonly showGhostReplay: boolean;
}

export const DEFAULT_SIMULATION_OVERLAY_TOGGLES: SimulationOverlayToggles = {
  showGrid: true,
  showSensorBeams: true,
  showSkidMarks: true,
  showTrajectory: true,
  showVelocityVector: true,
  showGhostReplay: false,
};

interface SimulationTelemetryOverlaysProps {
  readonly world: SimulationWorld;
  readonly arena: ArenaConfig;
  readonly robotConfig: SimulationRobotConfig;
  readonly footprint: { readonly lengthM: number; readonly widthM: number };
  readonly latestSnapshotRef: RefObject<SimulationFrameSnapshot | null>;
  readonly toggles: SimulationOverlayToggles;
}

const MAX_SENSOR_BEAM_SLOTS = 12;
const MAX_SKID_MARKS = 420;
const MAX_SPARK_PARTICLES = 72;
const MAX_TRAIL_POINTS = 900;
const MAX_WAYPOINT_SLOTS = 32;
const SPARK_LIFETIME_SEC = 0.45;

interface SparkParticleState {
  active: boolean;
  age: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
}

/**
 * High-frequency 3D visual telemetry layer using pre-allocated GPU pools
 * and imperative useFrame mutations so zero React nodes mount per physics tick.
 */
export default function SimulationTelemetryOverlays({
  world,
  robotConfig,
  footprint,
  latestSnapshotRef,
  toggles,
}: SimulationTelemetryOverlaysProps) {
  // 1. Sensor beam slots
  const beamGroupRefs = useRef<(Group | null)[]>([]);
  const beamMeshRefs = useRef<(Mesh | null)[]>([]);
  const beamMatRefs = useRef<(MeshBasicMaterial | null)[]>([]);
  const beamHitRefs = useRef<(Mesh | null)[]>([]);

  const unitBeamGeo = useMemo(() => {
    // Open cone expanding from emitter tip (x=0, r=0.015) to range x=1, r=1
    const geo = new CylinderGeometry(1.0, 0.015, 1.0, 16, 1, true);
    geo.translate(0, 0.5, 0);
    geo.rotateZ(-Math.PI / 2);
    return geo;
  }, []);

  // 2. Tire skid marks ring-buffer
  const skidMeshRef = useRef<InstancedMesh | null>(null);
  const skidHeadRef = useRef(0);
  const skidCountRef = useRef(0);
  const lastSkidPosMapRef = useRef(new Map<string, { x: number; z: number }>());
  const skidStepResetRef = useRef(0);

  const skidGeo = useMemo(() => {
    const geo = new PlaneGeometry(0.11, 0.06);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  // 3. Directional impact spark particles
  const sparkMeshRef = useRef<InstancedMesh | null>(null);
  const lastImpactStepRef = useRef(-1);
  const sparksStateRef = useRef<SparkParticleState[]>(
    Array.from({ length: MAX_SPARK_PARTICLES }, () => ({
      active: false,
      age: 0,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 1,
    }))
  );
  const sparkHeadRef = useRef(0);
  const sparkGeo = useMemo(() => {
    const geo = new ConeGeometry(0.018, 0.14, 5);
    geo.rotateX(Math.PI / 2);
    return geo;
  }, []);

  // 4. Actual trajectory breadcrumb buffer + planned waypoint path buffer
  const actualTrailPositions = useMemo(
    () => new Float32Array(MAX_TRAIL_POINTS * 3),
    []
  );
  const actualTrailCountRef = useRef(0);
  const lastTrailPointRef = useRef<{ x: number; z: number } | null>(null);
  const trailLastStepRef = useRef(0);
  const actualTrailGeo = useMemo(() => {
    const geo = new BufferGeometry();
    const attr = new BufferAttribute(actualTrailPositions, 3);
    attr.setUsage(DynamicDrawUsage);
    geo.setAttribute("position", attr);
    geo.setDrawRange(0, 0);
    return geo;
  }, [actualTrailPositions]);

  const actualTrailLine = useMemo(() => {
    const mat = new LineBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.9,
    });
    return new ThreeLine(actualTrailGeo, mat);
  }, [actualTrailGeo]);

  const plannedPathPositions = useMemo(
    () => new Float32Array(MAX_WAYPOINT_SLOTS * 3),
    []
  );
  const plannedPathGeo = useMemo(() => {
    const geo = new BufferGeometry();
    const attr = new BufferAttribute(plannedPathPositions, 3);
    attr.setUsage(DynamicDrawUsage);
    geo.setAttribute("position", attr);
    geo.setDrawRange(0, 0);
    return geo;
  }, [plannedPathPositions]);
  const plannedPathLine = useMemo(() => {
    const mat = new LineBasicMaterial({
      color: "#f59e0b",
      transparent: true,
      opacity: 0.72,
    });
    return new ThreeLine(plannedPathGeo, mat);
  }, [plannedPathGeo]);
  const waypointRingInstRef = useRef<InstancedMesh | null>(null);
  const waypointRingGeo = useMemo(() => {
    const geo = new PlaneGeometry(0.48, 0.48);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  // 5. Velocity vector arrow refs
  const velocityArrowRef = useRef<Group | null>(null);
  const velocityShaftRef = useRef<Mesh | null>(null);
  const velocityTipRef = useRef<Mesh | null>(null);

  // 6. Ghost replay robot group ref
  const ghostRobotRef = useRef<Group | null>(null);

  // Reusable math temporaries (zero per-frame GC allocations)
  const tmpMatrix = useMemo(() => new Matrix4(), []);
  const tmpPos = useMemo(() => new Vector3(), []);
  const tmpQuat = useMemo(() => new Quaternion(), []);
  const tmpScale = useMemo(() => new Vector3(), []);
  const tmpColor = useMemo(() => new Color(), []);
  const yAxis = useMemo(() => new Vector3(0, 1, 0), []);
  const zeroMatrix = useMemo(() => new Matrix4().makeScale(0, 0, 0), []);

  useEffect(() => {
    if (sparkMeshRef.current) {
      for (let i = 0; i < MAX_SPARK_PARTICLES; i++) {
        sparkMeshRef.current.setMatrixAt(i, zeroMatrix);
      }
      sparkMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [zeroMatrix]);

  const activeOverlayRef = useRef<{
    unitBeamGeo: CylinderGeometry;
    skidGeo: BufferGeometry;
    sparkGeo: BufferGeometry;
    actualTrailGeo: BufferGeometry;
    actualTrailLine: ThreeLine;
    plannedPathGeo: BufferGeometry;
    plannedPathLine: ThreeLine;
    waypointRingGeo: BufferGeometry;
  } | null>(null);

  useEffect(() => {
    const bundle = {
      unitBeamGeo,
      skidGeo,
      sparkGeo,
      actualTrailGeo,
      actualTrailLine,
      plannedPathGeo,
      plannedPathLine,
      waypointRingGeo,
    };
    activeOverlayRef.current = bundle;
    return () => {
      activeOverlayRef.current = null;
      Promise.resolve().then(() => {
        if (activeOverlayRef.current !== bundle) {
          unitBeamGeo.dispose();
          skidGeo.dispose();
          sparkGeo.dispose();
          actualTrailGeo.dispose();
          (actualTrailLine.material as LineBasicMaterial).dispose();
          plannedPathGeo.dispose();
          (plannedPathLine.material as LineBasicMaterial).dispose();
          waypointRingGeo.dispose();
        }
      });
    };
  }, [
    unitBeamGeo,
    skidGeo,
    sparkGeo,
    actualTrailGeo,
    actualTrailLine,
    plannedPathGeo,
    plannedPathLine,
    waypointRingGeo,
  ]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.1, Math.max(0, rawDelta));
    const snapshot = latestSnapshotRef.current;
    if (!snapshot) return;

    const { pose, stepCount, timeSeconds } = snapshot;

    // --- 1. Sensor Beams ---
    for (let i = 0; i < MAX_SENSOR_BEAM_SLOTS; i++) {
      const grp = beamGroupRefs.current[i];
      const beamMesh = beamMeshRefs.current[i];
      const beamMat = beamMatRefs.current[i];
      const hitMesh = beamHitRefs.current[i];
      if (!grp || !beamMesh || !beamMat) continue;

      const beam = toggles.showSensorBeams ? snapshot.sensorBeams[i] : undefined;
      if (!beam) {
        grp.visible = false;
        continue;
      }

      grp.visible = true;
      const cosH = Math.cos(pose.headingRadians);
      const sinH = Math.sin(pose.headingRadians);
      const wx = pose.xMeters + beam.localOrigin.x * cosH - beam.localOrigin.z * sinH;
      const wz = pose.zMeters + beam.localOrigin.x * sinH + beam.localOrigin.z * cosH;
      const wy = Math.max(0.08, beam.localOrigin.y);
      grp.position.set(wx, wy, wz);
      grp.rotation.set(0, -(pose.headingRadians + beam.localYawOffsetRadians), 0);

      const activeRange =
        beam.measuredDistanceMeters !== null
          ? Math.max(beam.minRangeMeters, beam.measuredDistanceMeters)
          : beam.maxRangeMeters;
      const flare = Math.max(
        0.035,
        Math.tan(beam.coneHalfAngleRadians) * activeRange
      );

      beamMesh.scale.set(activeRange, flare, flare);

      if (beam.availability !== "ready") {
        beamMat.color.set("#64748b");
        beamMat.opacity = 0.09;
      } else if (beam.measuredDistanceMeters === null) {
        beamMat.color.set("#38bdf8");
        beamMat.opacity = 0.14;
      } else {
        const ratio =
          beam.measuredDistanceMeters / Math.max(0.2, beam.maxRangeMeters);
        if (
          beam.measuredDistanceMeters <= beam.thresholdMeters ||
          ratio <= 0.25
        ) {
          beamMat.color.set("#ef4444");
          beamMat.opacity = 0.32;
        } else if (ratio <= 0.58) {
          beamMat.color.set("#f59e0b");
          beamMat.opacity = 0.23;
        } else {
          beamMat.color.set("#38bdf8");
          beamMat.opacity = 0.17;
        }
      }

      if (hitMesh) {
        if (beam.measuredDistanceMeters !== null && beam.availability === "ready") {
          hitMesh.visible = true;
          hitMesh.position.set(activeRange, 0, 0);
        } else {
          hitMesh.visible = false;
        }
      }
    }

    // --- 2. Tire Skid Marks (InstancedMesh ring buffer) ---
    if (skidMeshRef.current) {
      if (stepCount < skidStepResetRef.current) {
        skidHeadRef.current = 0;
        skidCountRef.current = 0;
        lastSkidPosMapRef.current.clear();
        skidMeshRef.current.count = 0;
      }
      skidStepResetRef.current = stepCount;

      skidMeshRef.current.visible = toggles.showSkidMarks;
      if (toggles.showSkidMarks) {
        let dirty = false;
        for (const wc of snapshot.wheelContacts) {
          const slipMag = Math.abs(wc.slipRatio);
          if (
            slipMag < 0.18 ||
            Math.abs(wc.linearSurfaceSpeedMps) + Math.abs(wc.angularVelocityRadPerSec * wc.radiusM) < 0.12
          ) {
            continue;
          }
          const prevPos = lastSkidPosMapRef.current.get(wc.wheelId);
          if (prevPos) {
            const distSq =
              (wc.worldX - prevPos.x) * (wc.worldX - prevPos.x) +
              (wc.worldZ - prevPos.z) * (wc.worldZ - prevPos.z);
            if (distSq < 0.0036) continue;
          }
          lastSkidPosMapRef.current.set(wc.wheelId, { x: wc.worldX, z: wc.worldZ });

          const idx = skidHeadRef.current % MAX_SKID_MARKS;
          skidHeadRef.current = (skidHeadRef.current + 1) % MAX_SKID_MARKS;
          skidCountRef.current = Math.min(MAX_SKID_MARKS, skidCountRef.current + 1);

          tmpPos.set(wc.worldX, 0.0045, wc.worldZ);
          tmpQuat.setFromAxisAngle(yAxis, -pose.headingRadians);
          tmpScale.set(1.0, 1.0, Math.max(0.7, wc.widthM / 0.06));
          tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
          skidMeshRef.current.setMatrixAt(idx, tmpMatrix);

          const intensity = Math.min(1, (slipMag - 0.15) / 0.7);
          tmpColor.setRGB(
            0.09 - intensity * 0.05,
            0.1 - intensity * 0.05,
            0.12 - intensity * 0.06
          );
          skidMeshRef.current.setColorAt(idx, tmpColor);
          dirty = true;
        }
        if (dirty) {
          skidMeshRef.current.count = skidCountRef.current;
          skidMeshRef.current.instanceMatrix.needsUpdate = true;
          if (skidMeshRef.current.instanceColor) {
            skidMeshRef.current.instanceColor.needsUpdate = true;
          }
        }
      }
    }

    // --- 3. Directional Impact Sparks ---
    if (sparkMeshRef.current) {
      const impact = snapshot.impactEvent;
      if (
        impact &&
        impact.stepCount !== lastImpactStepRef.current &&
        impact.normalImpulseNs >= 0.4
      ) {
        lastImpactStepRef.current = impact.stepCount;
        const burstCount = Math.min(18, Math.max(6, Math.round(impact.normalImpulseNs * 1.4)));
        const baseSpeed = Math.min(6.5, 1.6 + impact.normalImpulseNs * 0.25);

        for (let b = 0; b < burstCount; b++) {
          const slot = sparkHeadRef.current % MAX_SPARK_PARTICLES;
          sparkHeadRef.current = (sparkHeadRef.current + 1) % MAX_SPARK_PARTICLES;
          const spreadAngle = ((b / burstCount) - 0.5) * 1.9;
          const cosA = Math.cos(spreadAngle);
          const sinA = Math.sin(spreadAngle);
          const dirX = impact.normalX * cosA - impact.normalZ * sinA;
          const dirZ = impact.normalX * sinA + impact.normalZ * cosA;
          const speed = baseSpeed * (0.55 + ((b * 37) % 10) * 0.06);
          const p = sparksStateRef.current[slot];
          p.active = true;
          p.age = 0;
          p.x = impact.worldX;
          p.y = 0.14 + (b % 3) * 0.05;
          p.z = impact.worldZ;
          p.vx = dirX * speed;
          p.vy = 1.6 + ((b * 13) % 7) * 0.35;
          p.vz = dirZ * speed;
          p.scale = 0.7 + ((b * 17) % 5) * 0.15;
        }
      }

      let anySparkDirty = false;
      for (let i = 0; i < MAX_SPARK_PARTICLES; i++) {
        const p = sparksStateRef.current[i];
        if (!p.active) continue;
        anySparkDirty = true;
        p.age += dt;
        if (p.age >= SPARK_LIFETIME_SEC || p.y < 0.01) {
          p.active = false;
          sparkMeshRef.current.setMatrixAt(i, zeroMatrix);
          continue;
        }

        p.vy -= 9.81 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        const lifeFrac = 1 - p.age / SPARK_LIFETIME_SEC;
        tmpPos.set(p.x, Math.max(0.02, p.y), p.z);
        const heading = Math.atan2(p.vx, p.vz);
        tmpQuat.setFromAxisAngle(yAxis, heading);
        tmpScale.setScalar(p.scale * lifeFrac);
        tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
        sparkMeshRef.current.setMatrixAt(i, tmpMatrix);

        tmpColor.setRGB(1.0, 0.35 + lifeFrac * 0.55, lifeFrac * 0.25);
        sparkMeshRef.current.setColorAt(i, tmpColor);
      }
      if (anySparkDirty) {
        sparkMeshRef.current.instanceMatrix.needsUpdate = true;
        if (sparkMeshRef.current.instanceColor) {
          sparkMeshRef.current.instanceColor.needsUpdate = true;
        }
      }
    }

    // --- 4. Trajectory Breadcrumb Line & Planned Waypoints ---
    if (stepCount < trailLastStepRef.current) {
      actualTrailCountRef.current = 0;
      lastTrailPointRef.current = null;
      actualTrailGeo.setDrawRange(0, 0);
    }
    trailLastStepRef.current = stepCount;

    const lastTrail = lastTrailPointRef.current;
    const distFromLast = lastTrail
      ? Math.hypot(pose.xMeters - lastTrail.x, pose.zMeters - lastTrail.z)
      : Infinity;
    if (distFromLast >= 0.06 && actualTrailCountRef.current < MAX_TRAIL_POINTS) {
      const idx = actualTrailCountRef.current * 3;
      actualTrailPositions[idx] = pose.xMeters;
      actualTrailPositions[idx + 1] = 0.028;
      actualTrailPositions[idx + 2] = pose.zMeters;
      actualTrailCountRef.current += 1;
      lastTrailPointRef.current = { x: pose.xMeters, z: pose.zMeters };
      (actualTrailGeo.attributes.position as BufferAttribute).needsUpdate = true;
      actualTrailGeo.setDrawRange(0, actualTrailCountRef.current);
    }

    // Planned waypoints path & rings
    const waypoints = snapshot.plannedWaypoints;
    const wpCount = Math.min(MAX_WAYPOINT_SLOTS, waypoints.length);
    for (let i = 0; i < wpCount; i++) {
      plannedPathPositions[i * 3] = waypoints[i].xMeters;
      plannedPathPositions[i * 3 + 1] = 0.02;
      plannedPathPositions[i * 3 + 2] = waypoints[i].zMeters;

      if (waypointRingInstRef.current) {
        tmpPos.set(waypoints[i].xMeters, 0.016, waypoints[i].zMeters);
        tmpQuat.identity();
        tmpScale.set(1, 1, 1);
        tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
        waypointRingInstRef.current.setMatrixAt(i, tmpMatrix);
      }
    }
    (plannedPathGeo.attributes.position as BufferAttribute).needsUpdate = true;
    plannedPathGeo.setDrawRange(0, toggles.showTrajectory ? wpCount : 0);
    actualTrailLine.visible = toggles.showTrajectory;
    plannedPathLine.visible = toggles.showTrajectory && wpCount > 0;
    if (waypointRingInstRef.current) {
      waypointRingInstRef.current.visible = toggles.showTrajectory && wpCount > 0;
      waypointRingInstRef.current.count = wpCount;
      waypointRingInstRef.current.instanceMatrix.needsUpdate = true;
    }

    // --- 5. Scaled Velocity Vector Arrow ---
    if (velocityArrowRef.current && velocityShaftRef.current && velocityTipRef.current) {
      const t = snapshot.telemetry;
      const cosH = Math.cos(t.headingRadians);
      const sinH = Math.sin(t.headingRadians);
      const vxWorld = t.longitudinalVelocityMps * cosH - t.lateralVelocityMps * sinH;
      const vzWorld = t.longitudinalVelocityMps * sinH + t.lateralVelocityMps * cosH;
      const speed = Math.hypot(vxWorld, vzWorld);

      if (!toggles.showVelocityVector || speed < 0.05) {
        velocityArrowRef.current.visible = false;
      } else {
        velocityArrowRef.current.visible = true;
        velocityArrowRef.current.position.set(pose.xMeters, 0.22, pose.zMeters);
        const velAngle = Math.atan2(vzWorld, vxWorld);
        velocityArrowRef.current.rotation.set(0, -velAngle, 0);
        const arrowLen = Math.min(2.4, Math.max(0.24, speed * 0.48));
        velocityShaftRef.current.scale.set(arrowLen, 1, 1);
        velocityShaftRef.current.position.set(arrowLen * 0.5, 0, 0);
        velocityTipRef.current.position.set(arrowLen + 0.06, 0, 0);
      }
    }

    // --- 6. Ghost Baseline Replay ---
    if (ghostRobotRef.current) {
      const ghostFrame = toggles.showGhostReplay
        ? world.getBaselineFrameAtTime(timeSeconds)
        : null;
      if (!ghostFrame) {
        ghostRobotRef.current.visible = false;
      } else {
        ghostRobotRef.current.visible = true;
        ghostRobotRef.current.position.set(
          ghostFrame.pose.xMeters,
          0,
          ghostFrame.pose.zMeters
        );
        ghostRobotRef.current.rotation.set(0, -ghostFrame.pose.headingRadians, 0);
      }
    }
  });

  return (
    <group>
      {/* Pre-allocated Sensor Cone & Hit Dot Slots */}
      {Array.from({ length: MAX_SENSOR_BEAM_SLOTS }, (_, idx) => (
        <group
          key={`beam-slot-${idx}`}
          ref={(el) => {
            beamGroupRefs.current[idx] = el;
          }}
          visible={false}
        >
          <mesh
            ref={(el) => {
              beamMeshRefs.current[idx] = el;
            }}
            geometry={unitBeamGeo}
          >
            <meshBasicMaterial
              ref={(el) => {
                beamMatRefs.current[idx] = el;
              }}
              color="#38bdf8"
              transparent
              opacity={0.18}
              side={DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh
            ref={(el) => {
              beamHitRefs.current[idx] = el;
            }}
            visible={false}
          >
            <sphereGeometry args={[0.045, 10, 10]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
        </group>
      ))}

      {/* Ring-Buffered Floor Tire Skid Marks */}
      <instancedMesh
        ref={skidMeshRef}
        args={[skidGeo, undefined, MAX_SKID_MARKS]}
        count={0}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Directional Collision Spark Pool */}
      <instancedMesh
        ref={sparkMeshRef}
        args={[sparkGeo, undefined, MAX_SPARK_PARTICLES]}
        count={MAX_SPARK_PARTICLES}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color="#ffffff"
          blending={AdditiveBlending}
          transparent
          opacity={0.92}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Actual Trajectory Breadcrumb Line */}
      <primitive object={actualTrailLine} />

      {/* Planned Waypoint Polyline & Ground Markers */}
      <primitive object={plannedPathLine} />
      <instancedMesh
        ref={waypointRingInstRef}
        args={[waypointRingGeo, undefined, MAX_WAYPOINT_SLOTS]}
        count={0}
        visible={false}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color="#f59e0b"
          transparent
          opacity={0.35}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Scaled World Velocity Vector Arrow */}
      <group ref={velocityArrowRef} visible={false}>
        <mesh ref={velocityShaftRef}>
          <boxGeometry args={[1, 0.024, 0.024]} />
          <meshBasicMaterial color="#22c55e" />
        </mesh>
        <mesh ref={velocityTipRef} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.06, 0.14, 12]} />
          <meshBasicMaterial color="#22c55e" />
        </mesh>
      </group>

      {/* Translucent Baseline Ghost Replay Robot */}
      <SimulationRobotMesh
        robotConfig={robotConfig}
        footprint={footprint}
        robotGroupRef={ghostRobotRef}
        hasCollision={false}
        isGhost
        ghostOpacity={0.32}
      />
    </group>
  );
}
