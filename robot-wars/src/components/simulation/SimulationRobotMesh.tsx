import { useFrame } from "@react-three/fiber";
import { memo, useMemo, useRef, type RefObject } from "react";
import { RoundedBox } from "@react-three/drei";
import type { Group, MeshStandardMaterial } from "three";
import type {
  DrivetrainConfiguration,
  RobotConnection,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import { deriveRobotFootprintDimensions } from "../../features/simulation/logic/collisionModel";
import {
  resolveAssemblySimulationVisualSpec,
  resolveCollisionVisualState,
  type ResolvedAssemblyVisualPart,
} from "../../features/simulation/logic/simulationAssembly";
import type { SimulationRobotConfig } from "../../features/simulation/types/simulation.types";
import type { RobotDiegeticTelemetry } from "../../features/simulation/types/simulationTelemetry.types";
import { hardwareRegistry, useHardwareRegistryVersion } from "../../hardware";
import { ChassisBaseGraphics, TopPlateModel } from "../../hardware/shared/chassisPrimitives";
import {
  DcGearMotorGraphics,
  WheelBaseGraphics,
} from "../../hardware/shared/graphicsPrimitives";
import CustomMeshModel from "../viewport/CustomMeshModel";

interface SimulationRobotMeshProps {
  readonly robotConfig: SimulationRobotConfig;
  readonly robotGroupRef: RefObject<Group | null>;
  readonly leftWheelRefs?: RefObject<(Group | null)[]>;
  readonly rightWheelRefs?: RefObject<(Group | null)[]>;
  readonly hasCollision: boolean;
  readonly assemblyParts?: readonly RobotPart[];
  readonly connections?: readonly RobotConnection[];
  readonly drivetrain?: DrivetrainConfiguration | null;
  readonly footprint?: { readonly lengthM: number; readonly widthM: number };
  readonly selectedPartId?: string | null;
  readonly diegeticTelemetry?: RobotDiegeticTelemetry;
  readonly diegeticTelemetryRef?: RefObject<RobotDiegeticTelemetry | null>;
  readonly isGhost?: boolean;
  readonly ghostOpacity?: number;
}

function renderNonWheelAssemblyPart(
  part: ResolvedAssemblyVisualPart,
  isSelected: boolean
) {
  const boxExtents: [number, number, number] = [
    part.boxExtents[0],
    part.boxExtents[1],
    part.boxExtents[2],
  ];

  if (part.meshAssetId) {
    return (
      <CustomMeshModel
        assetId={part.meshAssetId}
        meshTransform={part.meshTransform}
        applyOrientationRotation={part.kind === "chassis"}
        color={part.color}
        selected={isSelected}
        mountingPatterns={part.mountingPatterns}
      />
    );
  }

  if (part.kind === "top-plate") {
    return (
      <TopPlateModel
        size={boxExtents}
        color={part.color}
        selected={isSelected}
      />
    );
  }

  const componentModule = part.hardwareModuleId
    ? hardwareRegistry.get(part.hardwareModuleId)
    : hardwareRegistry.resolveForPart(part.sourcePart);

  if (componentModule) {
    return (
      <componentModule.Graphics
        size={boxExtents}
        color={part.color}
        selected={isSelected}
        part={part.sourcePart}
        specs={componentModule.specs}
        proceduralDatumOnly={
          part.kind === "chassis" ? part.hideSolidChassisShell : undefined
        }
      />
    );
  }

  if (part.kind === "chassis") {
    return (
      <ChassisBaseGraphics
        size={boxExtents}
        color={part.color}
        selected={isSelected}
        proceduralDatumOnly={part.hideSolidChassisShell}
        mountingPatterns={part.mountingPatterns}
      />
    );
  }

  if (part.kind === "motor") {
    return (
      <DcGearMotorGraphics
        size={boxExtents}
        housingColor={part.color}
        selected={isSelected}
      />
    );
  }

  if (part.geometryShape === "cylinder") {
    const cylRot: [number, number, number] =
      part.cylinderAxis === "x"
        ? [0, 0, Math.PI / 2]
        : part.cylinderAxis === "z"
          ? [Math.PI / 2, 0, 0]
          : [0, 0, 0];
    const r = part.cylinderDimensions.radius;
    const h = part.cylinderDimensions.width;
    return (
      <mesh rotation={cylRot} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, h, 28]} />
        <meshStandardMaterial
          color={part.color}
          metalness={0.55}
          roughness={0.38}
          emissive={isSelected ? "#0284c7" : "#000000"}
          emissiveIntensity={isSelected ? 0.25 : 0}
        />
      </mesh>
    );
  }

  if (part.kind === "bumper") {
    return (
      <RoundedBox
        args={boxExtents}
        radius={Math.min(0.04, Math.min(...boxExtents) * 0.3)}
        smoothness={3}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={part.color}
          metalness={0.45}
          roughness={0.38}
          emissive={isSelected ? "#0284c7" : "#000000"}
          emissiveIntensity={isSelected ? 0.25 : 0}
        />
      </RoundedBox>
    );
  }

  return (
    <mesh castShadow receiveShadow>
      <boxGeometry args={boxExtents} />
      <meshStandardMaterial
        color={part.color}
        metalness={0.45}
        roughness={0.42}
        emissive={isSelected ? "#0284c7" : "#000000"}
        emissiveIntensity={isSelected ? 0.25 : 0}
      />
    </mesh>
  );
}

function SimulationRobotMesh({
  robotConfig,
  robotGroupRef,
  leftWheelRefs,
  rightWheelRefs,
  hasCollision,
  assemblyParts,
  connections,
  drivetrain,
  footprint,
  selectedPartId = null,
  diegeticTelemetry,
  diegeticTelemetryRef,
  isGhost = false,
  ghostOpacity = 0.32,
}: SimulationRobotMeshProps) {
  const batLedMatRef = useRef<MeshStandardMaterial | null>(null);
  const autoLedMatRef = useRef<MeshStandardMaterial | null>(null);
  const stallLedMatRef = useRef<MeshStandardMaterial | null>(null);
  const faultLedMatRef = useRef<MeshStandardMaterial | null>(null);
  const ledPhaseRef = useRef(0);

  useFrame((_, delta) => {
    if (isGhost) return;
    ledPhaseRef.current += delta;
    const t = ledPhaseRef.current;
    const status = diegeticTelemetryRef?.current ?? diegeticTelemetry;

    if (batLedMatRef.current) {
      const band = status?.batteryHealth ?? "good";
      if (band === "cutoff") {
        batLedMatRef.current.color.set("#ef4444");
        batLedMatRef.current.emissive.set("#ef4444");
        batLedMatRef.current.emissiveIntensity = Math.sin(t * 10) > 0 ? 1.8 : 0.1;
      } else if (band === "critical") {
        batLedMatRef.current.color.set("#ef4444");
        batLedMatRef.current.emissive.set("#ef4444");
        batLedMatRef.current.emissiveIntensity = 0.8 + Math.sin(t * 7) * 0.6;
      } else if (band === "low") {
        batLedMatRef.current.color.set("#f59e0b");
        batLedMatRef.current.emissive.set("#f59e0b");
        batLedMatRef.current.emissiveIntensity = 1.1;
      } else {
        batLedMatRef.current.color.set("#22c55e");
        batLedMatRef.current.emissive.set("#22c55e");
        batLedMatRef.current.emissiveIntensity = 1.15;
      }
    }

    if (autoLedMatRef.current) {
      if (status?.autonomousMode) {
        autoLedMatRef.current.color.set("#38bdf8");
        autoLedMatRef.current.emissive.set("#38bdf8");
        autoLedMatRef.current.emissiveIntensity = 1.0 + Math.sin(t * 5) * 0.55;
      } else {
        autoLedMatRef.current.color.set("#334155");
        autoLedMatRef.current.emissive.set("#0284c7");
        autoLedMatRef.current.emissiveIntensity = 0.15;
      }
    }

    if (stallLedMatRef.current) {
      if (status?.motorStall) {
        stallLedMatRef.current.color.set("#f97316");
        stallLedMatRef.current.emissive.set("#f97316");
        stallLedMatRef.current.emissiveIntensity = Math.sin(t * 12) > 0 ? 1.9 : 0.15;
      } else {
        stallLedMatRef.current.color.set("#1e293b");
        stallLedMatRef.current.emissive.set("#000000");
        stallLedMatRef.current.emissiveIntensity = 0;
      }
    }

    if (faultLedMatRef.current) {
      if (status?.wiringFault) {
        faultLedMatRef.current.color.set("#ef4444");
        faultLedMatRef.current.emissive.set("#ef4444");
        faultLedMatRef.current.emissiveIntensity = Math.sin(t * 14) > 0 ? 2.1 : 0.1;
      } else {
        faultLedMatRef.current.color.set("#1e293b");
        faultLedMatRef.current.emissive.set("#000000");
        faultLedMatRef.current.emissiveIntensity = 0;
      }
    }
  });
  const registryVersion = useHardwareRegistryVersion();
  const effectiveFootprint = useMemo(
    () => footprint ?? deriveRobotFootprintDimensions(robotConfig),
    [footprint, robotConfig]
  );

  const collisionVisual = useMemo(
    () => resolveCollisionVisualState(hasCollision),
    [hasCollision]
  );

  const visualSpec = useMemo(() => {
    void registryVersion;
    return assemblyParts && assemblyParts.length > 0
      ? resolveAssemblySimulationVisualSpec({
          parts: assemblyParts,
          connections,
          drivetrain,
        })
      : null;
  }, [assemblyParts, connections, drivetrain, registryVersion]);

  const leftWheelIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    visualSpec?.leftWheelPartIds.forEach((id, idx) => map.set(id, idx));
    return map;
  }, [visualSpec]);

  const rightWheelIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    visualSpec?.rightWheelPartIds.forEach((id, idx) => map.set(id, idx));
    return map;
  }, [visualSpec]);

  const { lengthM, widthM } = effectiveFootprint;
  const primaryWheel = robotConfig.wheels[0];
  const wheelRadius = primaryWheel?.radiusM ?? 0.11;
  const wheelWidth = primaryWheel?.widthM ?? 0.06;
  const wheelBase = robotConfig.wheelbaseM ?? 0.4;
  const trackWidth = robotConfig.trackWidthM;

  const isFourWheel = robotConfig.drivetrain.type === "differential-4";
  const wheelXOffsets = isFourWheel ? [wheelBase / 2, -wheelBase / 2] : [0];
  const leftWheelZ = trackWidth / 2;
  const rightWheelZ = -trackWidth / 2;

  const topDeckY = useMemo(() => {
    if (!visualSpec || visualSpec.parts.length === 0) {
      return Math.max(0.16, wheelRadius * 1.4) + 0.04;
    }
    let maxY = 0.2;
    for (const part of visualSpec.parts) {
      const top =
        part.position[1] +
        visualSpec.verticalOffsetY +
        (part.kind === "wheel"
          ? part.cylinderDimensions.radius
          : part.boxExtents[1] * 0.5);
      if (top > maxY) {
        maxY = top;
      }
    }
    return maxY;
  }, [visualSpec, wheelRadius]);

  const neutralOutlineThickness = 0.012;
  const collisionOutlineThickness = 0.028;

  const chassisBodyLength = Math.max(0.24, lengthM - 0.06);
  const chassisBodyWidth = Math.max(0.2, trackWidth - wheelWidth - 0.04);
  const chassisHeight = Math.max(0.14, wheelRadius * 1.35);
  const chassisCenterY = chassisHeight * 0.5 + wheelRadius * 0.25;

  if (isGhost) {
    return (
      <group ref={robotGroupRef}>
        <RoundedBox
          args={[chassisBodyLength, chassisHeight, chassisBodyWidth]}
          radius={0.015}
          smoothness={2}
          position={[0, chassisCenterY, 0]}
        >
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={0.45}
            transparent
            opacity={ghostOpacity}
            roughness={0.25}
            depthWrite={false}
          />
        </RoundedBox>
        {wheelXOffsets.map((xPos, idx) => (
          <group key={`ghost-w-${idx}`}>
            <mesh
              position={[xPos, wheelRadius, leftWheelZ]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[wheelRadius, wheelRadius, wheelWidth, 18]} />
              <meshStandardMaterial
                color="#7dd3fc"
                emissive="#0284c7"
                emissiveIntensity={0.35}
                transparent
                opacity={ghostOpacity * 0.9}
                depthWrite={false}
              />
            </mesh>
            <mesh
              position={[xPos, wheelRadius, rightWheelZ]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[wheelRadius, wheelRadius, wheelWidth, 18]} />
              <meshStandardMaterial
                color="#7dd3fc"
                emissive="#0284c7"
                emissiveIntensity={0.35}
                transparent
                opacity={ghostOpacity * 0.9}
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}
        <mesh position={[lengthM * 0.34, topDeckY + 0.022, 0]}>
          <boxGeometry args={[Math.min(0.14, lengthM * 0.14), 0.015, 0.08]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={Math.min(0.85, ghostOpacity * 1.6)}
            depthWrite={false}
          />
        </mesh>
      </group>
    );
  }

  return (
    <group ref={robotGroupRef}>
      {visualSpec && visualSpec.parts.length > 0 ? (
        <group position={[0, visualSpec.verticalOffsetY, 0]}>
          {visualSpec.parts.map((part) => {
            const isSelected = selectedPartId === part.partId;
            if (part.kind === "wheel") {
              const leftIdx = leftWheelIndexMap.get(part.partId);
              const rightIdx = rightWheelIndexMap.get(part.partId);
              const d = part.cylinderDimensions.diameter;
              const w = part.cylinderDimensions.width;

              return (
                <group
                  key={part.partId}
                  position={[
                    part.position[0],
                    part.position[1],
                    part.position[2],
                  ]}
                  rotation={[
                    part.rotation[0],
                    part.rotation[1],
                    part.rotation[2],
                  ]}
                >
                  <group
                    ref={(el) => {
                      if (el) {
                        el.userData.axleSpinSign = part.axleSpinSign;
                      }
                      if (leftIdx !== undefined && leftWheelRefs?.current) {
                        leftWheelRefs.current[leftIdx] = el;
                      } else if (
                        rightIdx !== undefined &&
                        rightWheelRefs?.current
                      ) {
                        rightWheelRefs.current[rightIdx] = el;
                      }
                    }}
                  >
                    {(() => {
                      const wheelMod = part.hardwareModuleId
                        ? hardwareRegistry.get(part.hardwareModuleId)
                        : hardwareRegistry.resolveForPart(part.sourcePart);
                      if (wheelMod) {
                        return (
                          <wheelMod.Graphics
                            size={[w, d, d]}
                            color={part.color}
                            selected={isSelected}
                            part={part.sourcePart}
                            specs={wheelMod.specs}
                          />
                        );
                      }
                      return (
                        <WheelBaseGraphics
                          radius={part.cylinderDimensions.radius}
                          width={part.cylinderDimensions.width}
                          color={part.color}
                          selected={isSelected}
                        />
                      );
                    })()}
                  </group>

                  {isSelected && (
                    <mesh>
                      <boxGeometry args={[w + 0.03, d + 0.03, d + 0.03]} />
                      <meshBasicMaterial
                        color={collisionVisual.inspectionHighlightColor}
                        wireframe
                        transparent
                        opacity={0.9}
                      />
                    </mesh>
                  )}
                </group>
              );
            }

            return (
              <group
                key={part.partId}
                position={[
                  part.position[0],
                  part.position[1],
                  part.position[2],
                ]}
                rotation={[
                  part.rotation[0],
                  part.rotation[1],
                  part.rotation[2],
                ]}
              >
                {renderNonWheelAssemblyPart(part, isSelected)}
                {isSelected && (
                  <mesh>
                    <boxGeometry
                      args={[
                        part.boxExtents[0] + 0.03,
                        part.boxExtents[1] + 0.03,
                        part.boxExtents[2] + 0.03,
                      ]}
                    />
                    <meshBasicMaterial
                      color={collisionVisual.inspectionHighlightColor}
                      wireframe
                      transparent
                      opacity={0.9}
                    />
                  </mesh>
                )}
              </group>
            );
          })}
        </group>
      ) : (
        <>
          {/* Fallback generic geometry when raw SimulationRobotConfig is rendered directly */}
          <mesh position={[0, chassisCenterY, 0]} castShadow receiveShadow>
            <boxGeometry
              args={[chassisBodyLength, chassisHeight, chassisBodyWidth]}
            />
            <meshStandardMaterial
              color="#313b49"
              metalness={0.68}
              roughness={0.36}
            />
          </mesh>

          {wheelXOffsets.map((xPos, index) => (
            <group
              key={`fallback-left-${xPos}`}
              position={[xPos, wheelRadius, leftWheelZ]}
              rotation={[0, -Math.PI / 2, 0]}
            >
              <group
                ref={(el) => {
                  if (el) el.userData.axleSpinSign = -1;
                  if (leftWheelRefs?.current) {
                    leftWheelRefs.current[index] = el;
                  }
                }}
              >
                <WheelBaseGraphics
                  radius={wheelRadius}
                  width={wheelWidth}
                  color="#181c22"
                  variant="rubber"
                />
              </group>
            </group>
          ))}

          {wheelXOffsets.map((xPos, index) => (
            <group
              key={`fallback-right-${xPos}`}
              position={[xPos, wheelRadius, rightWheelZ]}
              rotation={[0, Math.PI / 2, 0]}
            >
              <group
                ref={(el) => {
                  if (el) el.userData.axleSpinSign = 1;
                  if (rightWheelRefs?.current) {
                    rightWheelRefs.current[index] = el;
                  }
                }}
              >
                <WheelBaseGraphics
                  radius={wheelRadius}
                  width={wheelWidth}
                  color="#181c22"
                  variant="rubber"
                />
              </group>
            </group>
          ))}
        </>
      )}

      {/* Subtle Forward (+X) Heading Marker on Upper Deck */}
      <mesh position={[lengthM * 0.34, topDeckY + 0.022, 0]} castShadow>
        <boxGeometry args={[Math.min(0.14, lengthM * 0.14), 0.015, 0.08]} />
        <meshStandardMaterial
          color="#cbd5e1"
          emissive="#0284c7"
          emissiveIntensity={0.25}
          roughness={0.35}
          metalness={0.5}
        />
      </mesh>

      {/* Diegetic Robot Status LED Carrier Board (Battery, Autonomous, Stall, Wiring Fault) */}
      <group position={[-Math.min(0.16, lengthM * 0.2), topDeckY + 0.018, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.042, 0.01, 0.13]} />
          <meshStandardMaterial color="#0f172a" roughness={0.5} metalness={0.45} />
        </mesh>
        <mesh position={[0, 0.008, -0.042]}>
          <sphereGeometry args={[0.009, 10, 10]} />
          <meshStandardMaterial
            ref={batLedMatRef}
            color="#22c55e"
            emissive="#22c55e"
            emissiveIntensity={1.15}
            roughness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.008, -0.014]}>
          <sphereGeometry args={[0.009, 10, 10]} />
          <meshStandardMaterial
            ref={autoLedMatRef}
            color="#334155"
            emissive="#0284c7"
            emissiveIntensity={0.15}
            roughness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.008, 0.014]}>
          <sphereGeometry args={[0.009, 10, 10]} />
          <meshStandardMaterial
            ref={stallLedMatRef}
            color="#1e293b"
            emissive="#000000"
            emissiveIntensity={0}
            roughness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.008, 0.042]}>
          <sphereGeometry args={[0.009, 10, 10]} />
          <meshStandardMaterial
            ref={faultLedMatRef}
            color="#1e293b"
            emissive="#000000"
            emissiveIntensity={0}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* Neutral Ground-Plane Robot Footprint Indicator (separate from collision state) */}
      {collisionVisual.showFootprintOutline && (
        <group position={[0, 0.008, 0]}>
          <mesh position={[lengthM / 2, 0, 0]}>
            <boxGeometry args={[neutralOutlineThickness, 0.004, widthM]} />
            <meshBasicMaterial
              color={collisionVisual.footprintOutlineColor}
              transparent
              opacity={collisionVisual.footprintOutlineOpacity}
            />
          </mesh>
          <mesh position={[-lengthM / 2, 0, 0]}>
            <boxGeometry args={[neutralOutlineThickness, 0.004, widthM]} />
            <meshBasicMaterial
              color={collisionVisual.footprintOutlineColor}
              transparent
              opacity={collisionVisual.footprintOutlineOpacity}
            />
          </mesh>
          <mesh position={[0, 0, widthM / 2]}>
            <boxGeometry args={[lengthM, 0.004, neutralOutlineThickness]} />
            <meshBasicMaterial
              color={collisionVisual.footprintOutlineColor}
              transparent
              opacity={collisionVisual.footprintOutlineOpacity}
            />
          </mesh>
          <mesh position={[0, 0, -widthM / 2]}>
            <boxGeometry args={[lengthM, 0.004, neutralOutlineThickness]} />
            <meshBasicMaterial
              color={collisionVisual.footprintOutlineColor}
              transparent
              opacity={collisionVisual.footprintOutlineOpacity}
            />
          </mesh>
        </group>
      )}

      {/* Active Collision Alert Indicator (rendered strictly while colliding) */}
      {collisionVisual.showCollisionHighlight && (
        <group position={[0, 0.016, 0]}>
          <mesh position={[(lengthM + 0.08) / 2, 0, 0]}>
            <boxGeometry
              args={[collisionOutlineThickness, 0.01, widthM + 0.08]}
            />
            <meshBasicMaterial
              color={collisionVisual.collisionHighlightColor}
            />
          </mesh>
          <mesh position={[-(lengthM + 0.08) / 2, 0, 0]}>
            <boxGeometry
              args={[collisionOutlineThickness, 0.01, widthM + 0.08]}
            />
            <meshBasicMaterial
              color={collisionVisual.collisionHighlightColor}
            />
          </mesh>
          <mesh position={[0, 0, (widthM + 0.08) / 2]}>
            <boxGeometry
              args={[lengthM + 0.08, 0.01, collisionOutlineThickness]}
            />
            <meshBasicMaterial
              color={collisionVisual.collisionHighlightColor}
            />
          </mesh>
          <mesh position={[0, 0, -(widthM + 0.08) / 2]}>
            <boxGeometry
              args={[lengthM + 0.08, 0.01, collisionOutlineThickness]}
            />
            <meshBasicMaterial
              color={collisionVisual.collisionHighlightColor}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

export default memo(SimulationRobotMesh);
