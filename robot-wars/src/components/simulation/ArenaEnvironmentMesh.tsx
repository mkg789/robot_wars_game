import { Grid } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  CanvasTexture,
  Color,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";
import { resolveSurfaceAtPoint } from "../../features/simulation/logic/arenaModel";
import type {
  ArenaBarrier,
  ArenaConfig,
} from "../../features/simulation/types/arena.types";
import type { ArenaOperationalState } from "../../features/simulation/types/simulationTelemetry.types";
import {
  ARENA_VISUAL_PROFILES,
  normalizeSurfaceVisualKind,
  type ArenaVisualProfile,
  type CanonicalSurfaceVisualKind,
} from "./arenaVisualProfiles";

interface ArenaEnvironmentMeshProps {
  readonly arena: ArenaConfig;
  readonly collidedBarrierIds: readonly string[];
  readonly profile?: ArenaVisualProfile;
  readonly operationalState?: ArenaOperationalState;
  readonly showBaseGrid?: boolean;
}

interface SurfaceTexturePair {
  readonly map: CanvasTexture;
  readonly roughnessMap: CanvasTexture;
}

function makeCanvas(size: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic PRNG for procedural aggregate speckles and surface scuffs. */
function nextRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function createSurfaceTexturePair(
  kind: CanonicalSurfaceVisualKind | "apron",
  baseColor: string,
  accentColor: string,
  repeatX: number,
  repeatZ: number
): SurfaceTexturePair | null {
  const size = 256;
  const colorTarget = makeCanvas(size);
  const roughTarget = makeCanvas(size);
  if (!colorTarget || !roughTarget) return null;

  const { canvas: cCanvas, ctx: cCtx } = colorTarget;
  const { canvas: rCanvas, ctx: rCtx } = roughTarget;
  const rand = nextRand(kind.length * 919 + baseColor.charCodeAt(1));

  cCtx.fillStyle = baseColor;
  cCtx.fillRect(0, 0, size, size);

  const baseRoughGray =
    kind === "low-grip"
      ? 36
      : kind === "steel"
        ? 148
        : kind === "wood"
          ? 185
          : 225;
  rCtx.fillStyle = `rgb(${baseRoughGray},${baseRoughGray},${baseRoughGray})`;
  rCtx.fillRect(0, 0, size, size);

  if (kind === "steel") {
    // Subdued floor plate tile seams and corner rivets
    const step = 128;
    cCtx.strokeStyle = accentColor;
    cCtx.lineWidth = 2;
    rCtx.strokeStyle = "rgb(195,195,195)";
    rCtx.lineWidth = 2;

    for (let x = 0; x <= size; x += step) {
      cCtx.beginPath();
      cCtx.moveTo(x, 0);
      cCtx.lineTo(x, size);
      cCtx.stroke();
      rCtx.beginPath();
      rCtx.moveTo(x, 0);
      rCtx.lineTo(x, size);
      rCtx.stroke();
    }
    for (let y = 0; y <= size; y += step) {
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(size, y);
      cCtx.stroke();
      rCtx.beginPath();
      rCtx.moveTo(0, y);
      rCtx.lineTo(size, y);
      rCtx.stroke();
    }

    // Subtle diagonal brushed scuffs & bolt grid
    for (let i = 0; i < 45; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const len = 14 + rand() * 34;
      cCtx.strokeStyle =
        i % 2 === 0 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.08)";
      cCtx.lineWidth = 1;
      cCtx.beginPath();
      cCtx.moveTo(sx, sy);
      cCtx.lineTo(sx + len, sy + (rand() - 0.5) * 10);
      cCtx.stroke();

      const g = 115 + Math.floor(rand() * 70);
      rCtx.strokeStyle = `rgb(${g},${g},${g})`;
      rCtx.beginPath();
      rCtx.moveTo(sx, sy);
      rCtx.lineTo(sx + len, sy + (rand() - 0.5) * 10);
      rCtx.stroke();
    }

    // Corner fastener bolts per plate quadrant
    for (let px = 0; px < size; px += step) {
      for (let py = 0; py < size; py += step) {
        const offsets = [
          [10, 10],
          [step - 10, 10],
          [10, step - 10],
          [step - 10, step - 10],
        ];
        for (const [ox, oy] of offsets) {
          cCtx.fillStyle = "rgba(255,255,255,0.16)";
          cCtx.beginPath();
          cCtx.arc(px + ox, py + oy, 2.2, 0, Math.PI * 2);
          cCtx.fill();
        }
      }
    }
  } else if (kind === "concrete" || kind === "apron") {
    // Concrete expansion joints & aggregate speckle
    const slab = kind === "apron" ? 128 : 128;
    cCtx.strokeStyle = accentColor;
    cCtx.lineWidth = kind === "apron" ? 3 : 2;
    rCtx.strokeStyle = "rgb(245,245,245)";
    rCtx.lineWidth = 3;
    for (let i = 0; i <= size; i += slab) {
      cCtx.beginPath();
      cCtx.moveTo(i, 0);
      cCtx.lineTo(i, size);
      cCtx.stroke();
      cCtx.beginPath();
      cCtx.moveTo(0, i);
      cCtx.lineTo(size, i);
      cCtx.stroke();
    }
    for (let i = 0; i < 420; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const shade = rand() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)";
      cCtx.fillStyle = shade;
      cCtx.fillRect(px, py, 2, 2);
      const rg = 195 + Math.floor(rand() * 55);
      rCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
      rCtx.fillRect(px, py, 3, 3);
    }
  } else if (kind === "asphalt") {
    for (let i = 0; i < 900; i++) {
      const px = rand() * size;
      const py = rand() * size;
      cCtx.fillStyle =
        rand() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.22)";
      cCtx.fillRect(px, py, 2, 2);
      const rg = 205 + Math.floor(rand() * 45);
      rCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
      rCtx.fillRect(px, py, 2, 2);
    }
  } else if (kind === "wood") {
    const plankH = 32;
    for (let y = 0; y < size; y += plankH) {
      cCtx.fillStyle =
        (y / plankH) % 2 === 0
          ? "rgba(255,255,255,0.04)"
          : "rgba(0,0,0,0.07)";
      cCtx.fillRect(0, y, size, plankH);
      cCtx.strokeStyle = accentColor;
      cCtx.lineWidth = 2;
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(size, y);
      cCtx.stroke();
      for (let g = 0; g < 6; g++) {
        cCtx.strokeStyle = "rgba(0,0,0,0.08)";
        cCtx.lineWidth = 1;
        cCtx.beginPath();
        cCtx.moveTo(0, y + 4 + g * 4);
        cCtx.lineTo(size, y + 4 + g * 4);
        cCtx.stroke();
      }
    }
  } else if (kind === "rubber-high-grip") {
    const pitch = 24;
    for (let x = 6; x < size; x += pitch) {
      for (let y = 6; y < size; y += pitch) {
        cCtx.fillStyle = "rgba(255,255,255,0.12)";
        cCtx.fillRect(x, y, 6, 3);
        cCtx.fillRect(x + 9, y + 9, 3, 6);
        rCtx.fillStyle = "rgb(175,175,175)";
        rCtx.fillRect(x, y, 6, 3);
      }
    }
  } else if (kind === "low-grip") {
    for (let i = 0; i < 24; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      cCtx.strokeStyle = "rgba(255,255,255,0.28)";
      cCtx.lineWidth = 3;
      cCtx.beginPath();
      cCtx.moveTo(sx, sy);
      cCtx.lineTo(sx + 55, sy - 18);
      cCtx.stroke();
      rCtx.strokeStyle = "rgb(18,18,18)";
      rCtx.lineWidth = 4;
      rCtx.beginPath();
      rCtx.moveTo(sx, sy);
      rCtx.lineTo(sx + 55, sy - 18);
      rCtx.stroke();
    }
  }

  return {
    map: finalizeTexture(cCanvas, repeatX, repeatZ, true),
    roughnessMap: finalizeTexture(rCanvas, repeatX, repeatZ, false),
  };
}

function createHazardStripeTexture(
  colorA: string,
  colorB: string,
  repeatX: number
): CanvasTexture | null {
  const size = 128;
  const target = makeCanvas(size);
  if (!target) return null;
  const { canvas, ctx } = target;

  ctx.fillStyle = colorB;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = colorA;
  const stripeW = 32;
  for (let x = -size; x < size * 2; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW - size, size);
    ctx.lineTo(x - size, size);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(canvas, repeatX, 1, true);
}

function FramedPolycarbonateWall({
  barrier,
  defaultHeight,
  isCollided,
  profile,
}: {
  readonly barrier: ArenaBarrier;
  readonly defaultHeight: number;
  readonly isCollided: boolean;
  readonly profile: ArenaVisualProfile;
}) {
  const height = barrier.heightM ?? defaultHeight;
  const wallLen = Math.max(barrier.sizeX, barrier.sizeZ);
  const wallThick = Math.min(barrier.sizeX, barrier.sizeZ);
  const rotZAligned = barrier.sizeZ > barrier.sizeX;
  const kickH = Math.min(0.24, height * 0.28);
  const beamH = 0.065;
  const glassH = Math.max(0.12, height - kickH - beamH);
  const glassCenterY = kickH + glassH * 0.5;
  const columnWidth = Math.max(0.06, wallThick * 0.92);
  const columnDepth = Math.max(0.07, wallThick * 1.15);

  const postCount = Math.max(2, Math.round(wallLen / 2.0) + 1);
  const postOffsets = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < postCount; i++) {
      const t = postCount === 1 ? 0 : i / (postCount - 1) - 0.5;
      out.push(t * Math.max(0.05, wallLen - columnWidth));
    }
    return out;
  }, [postCount, wallLen, columnWidth]);

  return (
    <group
      position={[barrier.position.x, 0, barrier.position.z]}
      rotation={[
        0,
        -(barrier.rotationRadians ?? 0) + (rotZAligned ? Math.PI / 2 : 0),
        0,
      ]}
    >
      {/* Structural Steel Kickplate */}
      <mesh position={[0, kickH * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[wallLen, kickH, wallThick]} />
        <meshStandardMaterial
          color={isCollided ? "#dc2626" : profile.kickplateColor}
          emissive={isCollided ? "#ef4444" : "#000000"}
          emissiveIntensity={isCollided ? 0.55 : 0}
          metalness={0.68}
          roughness={0.42}
        />
      </mesh>

      {/* Translucent Ballistic Polycarbonate Glazing */}
      <mesh position={[0, glassCenterY, 0]}>
        <boxGeometry
          args={[
            Math.max(0.05, wallLen - columnWidth * 0.5),
            glassH,
            Math.max(0.015, wallThick * 0.28),
          ]}
        />
        <meshPhysicalMaterial
          color={isCollided ? "#fca5a5" : profile.polycarbonateTint}
          emissive={isCollided ? "#ef4444" : "#000000"}
          emissiveIntensity={isCollided ? 0.35 : 0}
          transparent
          opacity={isCollided ? 0.48 : profile.polycarbonateOpacity}
          transmission={isCollided ? 0.25 : profile.polycarbonateTransmission}
          roughness={profile.polycarbonateRoughness}
          metalness={0.05}
          ior={1.58}
          reflectivity={0.65}
          depthWrite={false}
        />
      </mesh>

      {/* Top Structural Steel Header Beam */}
      <mesh
        position={[0, height - beamH * 0.5, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[wallLen, beamH, columnDepth * 0.95]} />
        <meshStandardMaterial
          color={isCollided ? "#ef4444" : profile.topBeamColor}
          emissive={isCollided ? "#dc2626" : profile.perimeterTrimEmissiveColor}
          emissiveIntensity={
            isCollided ? 0.45 : profile.perimeterTrimEmissiveIntensity * 0.35
          }
          metalness={0.72}
          roughness={0.36}
        />
      </mesh>

      {/* Vertical H-Column Mullions */}
      {postOffsets.map((xPos, idx) => (
        <mesh
          key={`${barrier.id}-col-${idx}`}
          position={[xPos, height * 0.5, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[columnWidth, height + 0.01, columnDepth]} />
          <meshStandardMaterial
            color={isCollided ? "#b91c1c" : profile.columnSteelColor}
            metalness={0.75}
            roughness={0.38}
          />
        </mesh>
      ))}
    </group>
  );
}

function InteriorObstacleMesh({
  barrier,
  defaultHeight,
  isCollided,
  profile,
}: {
  readonly barrier: ArenaBarrier;
  readonly defaultHeight: number;
  readonly isCollided: boolean;
  readonly profile: ArenaVisualProfile;
}) {
  const height = barrier.heightM ?? defaultHeight;
  const skirtH = Math.min(0.06, height * 0.16);
  const capH = 0.025;

  if (barrier.id.startsWith("prop-cone-")) {
    const baseRadius = Math.min(barrier.sizeX, barrier.sizeZ) * 0.42;
    return (
      <group
        position={[barrier.position.x, 0, barrier.position.z]}
        rotation={[0, -(barrier.rotationRadians ?? 0), 0]}
      >
        <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
          <boxGeometry args={[barrier.sizeX, 0.04, barrier.sizeZ]} />
          <meshStandardMaterial
            color={isCollided ? "#ef4444" : "#1e293b"}
            roughness={0.6}
            metalness={0.25}
          />
        </mesh>
        <mesh position={[0, height * 0.5 + 0.02, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[baseRadius * 0.22, baseRadius, height, 18]} />
          <meshStandardMaterial
            color={isCollided ? "#ef4444" : "#f97316"}
            emissive={isCollided ? "#dc2626" : "#ea580c"}
            emissiveIntensity={isCollided ? 0.65 : 0.14}
            roughness={0.35}
            metalness={0.1}
          />
        </mesh>
        <mesh position={[0, height * 0.58 + 0.02, 0]}>
          <cylinderGeometry
            args={[baseRadius * 0.48, baseRadius * 0.6, height * 0.18, 18]}
          />
          <meshStandardMaterial
            color="#f8fafc"
            emissive="#e2e8f0"
            emissiveIntensity={0.22}
            roughness={0.25}
          />
        </mesh>
      </group>
    );
  }

  if (barrier.id.startsWith("prop-ramp-")) {
    const steps = 4;
    return (
      <group
        position={[barrier.position.x, 0, barrier.position.z]}
        rotation={[0, -(barrier.rotationRadians ?? 0), 0]}
      >
        {Array.from({ length: steps }, (_, idx) => {
          const frac = (idx + 1) / steps;
          const segH = height * frac;
          const segX = barrier.sizeX / steps;
          const offsetX = -barrier.sizeX * 0.5 + segX * (idx + 0.5);
          return (
            <mesh
              key={idx}
              position={[offsetX, segH * 0.5, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[segX * 0.98, segH, barrier.sizeZ]} />
              <meshStandardMaterial
                color={isCollided ? "#ef4444" : "#475569"}
                emissive={isCollided ? "#dc2626" : idx === steps - 1 ? "#f59e0b" : "#000000"}
                emissiveIntensity={isCollided ? 0.5 : idx === steps - 1 ? 0.2 : 0}
                metalness={0.62}
                roughness={0.38}
              />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (barrier.id.startsWith("prop-push-block-")) {
    return (
      <group
        position={[barrier.position.x, 0, barrier.position.z]}
        rotation={[0, -(barrier.rotationRadians ?? 0), 0]}
      >
        <mesh position={[0, height * 0.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[barrier.sizeX, height, barrier.sizeZ]} />
          <meshStandardMaterial
            color={isCollided ? "#ef4444" : "#334155"}
            emissive={isCollided ? "#dc2626" : "#000000"}
            emissiveIntensity={isCollided ? 0.5 : 0}
            metalness={0.45}
            roughness={0.5}
          />
        </mesh>
        <mesh position={[0, height + 0.015, 0]}>
          <boxGeometry args={[barrier.sizeX * 0.88, 0.03, barrier.sizeZ * 0.88]} />
          <meshStandardMaterial
            color={isCollided ? "#fca5a5" : "#38bdf8"}
            emissive={isCollided ? "#ef4444" : "#0284c7"}
            emissiveIntensity={isCollided ? 0.6 : 0.3}
            roughness={0.3}
          />
        </mesh>
      </group>
    );
  }

  return (
    <group
      position={[barrier.position.x, 0, barrier.position.z]}
      rotation={[0, -(barrier.rotationRadians ?? 0), 0]}
    >
      {/* Heavy Steel Anchoring Skirt */}
      <mesh position={[0, skirtH * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry
          args={[barrier.sizeX + 0.03, skirtH, barrier.sizeZ + 0.03]}
        />
        <meshStandardMaterial
          color={profile.kickplateColor}
          metalness={0.72}
          roughness={0.44}
        />
      </mesh>
      {/* Main Barrier Body */}
      <mesh position={[0, height * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[barrier.sizeX, height, barrier.sizeZ]} />
        <meshStandardMaterial
          color={isCollided ? "#ef4444" : profile.barrierBodyColor}
          emissive={isCollided ? "#dc2626" : "#000000"}
          emissiveIntensity={isCollided ? 0.55 : 0}
          metalness={0.52}
          roughness={0.42}
        />
      </mesh>
      {/* Top Hazard Cap */}
      <mesh position={[0, height + capH * 0.5, 0]} castShadow>
        <boxGeometry args={[barrier.sizeX, capH, barrier.sizeZ]} />
        <meshStandardMaterial
          color={isCollided ? "#fca5a5" : profile.barrierCapColor}
          emissive={isCollided ? "#ef4444" : profile.barrierCapEmissiveColor}
          emissiveIntensity={isCollided ? 0.5 : 0.22}
          roughness={0.38}
          metalness={0.25}
        />
      </mesh>
    </group>
  );
}

function SurfaceZonePatch({
  zone,
  profile,
}: {
  readonly zone: ArenaConfig["surfaceZones"][number];
  readonly profile: ArenaVisualProfile;
}) {
  const sizeX = zone.bounds.maxX - zone.bounds.minX;
  const sizeZ = zone.bounds.maxZ - zone.bounds.minZ;
  const zoneX = (zone.bounds.minX + zone.bounds.maxX) / 2;
  const zoneZ = (zone.bounds.minZ + zone.bounds.maxZ) / 2;
  const surfaceKind = normalizeSurfaceVisualKind(zone.surface);
  const surfSpec = profile.surfaces[surfaceKind];

  const textures = useMemo(
    () =>
      createSurfaceTexturePair(
        surfaceKind,
        surfSpec.baseColor,
        surfSpec.accentColor,
        Math.max(1, Math.round(sizeX * 0.75)),
        Math.max(1, Math.round(sizeZ * 0.75))
      ),
    [surfaceKind, surfSpec.baseColor, surfSpec.accentColor, sizeX, sizeZ]
  );

  useEffect(() => {
    return () => {
      textures?.map.dispose();
      textures?.roughnessMap.dispose();
    };
  }, [textures]);

  const borderThickness = 0.036;
  return (
    <group position={[zoneX, 0.004, zoneZ]}>
      <mesh receiveShadow>
        <boxGeometry args={[sizeX, 0.005, sizeZ]} />
        <meshStandardMaterial
          color={textures ? "#ffffff" : surfSpec.baseColor}
          map={textures?.map ?? null}
          roughnessMap={textures?.roughnessMap ?? null}
          transparent={surfSpec.opacity < 1}
          opacity={surfSpec.opacity}
          roughness={surfSpec.roughness}
          metalness={surfSpec.metalness}
        />
      </mesh>
      <mesh position={[sizeX / 2, 0.003, 0]}>
        <boxGeometry args={[borderThickness, 0.004, sizeZ]} />
        <meshStandardMaterial color={surfSpec.borderColor} roughness={0.45} />
      </mesh>
      <mesh position={[-sizeX / 2, 0.003, 0]}>
        <boxGeometry args={[borderThickness, 0.004, sizeZ]} />
        <meshStandardMaterial color={surfSpec.borderColor} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.003, sizeZ / 2]}>
        <boxGeometry args={[sizeX, 0.004, borderThickness]} />
        <meshStandardMaterial color={surfSpec.borderColor} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.003, -sizeZ / 2]}>
        <boxGeometry args={[sizeX, 0.004, borderThickness]} />
        <meshStandardMaterial color={surfSpec.borderColor} roughness={0.45} />
      </mesh>
    </group>
  );
}

function WorkbenchUnit({
  position,
  rotationY = 0,
  profile,
}: {
  readonly position: readonly [number, number, number];
  readonly rotationY?: number;
  readonly profile: ArenaVisualProfile;
}) {
  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      {/* Bench Frame Legs */}
      {[
        [-0.85, 0.42, -0.32],
        [0.85, 0.42, -0.32],
        [-0.85, 0.42, 0.32],
        [0.85, 0.42, 0.32],
      ].map(([lx, ly, lz], idx) => (
        <mesh key={idx} position={[lx, ly, lz]} castShadow receiveShadow>
          <boxGeometry args={[0.06, 0.84, 0.06]} />
          <meshStandardMaterial color={profile.columnSteelColor} metalness={0.7} roughness={0.4} />
        </mesh>
      ))}
      {/* Benchtop */}
      <mesh position={[0, 0.88, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.9, 0.06, 0.78]} />
        <meshStandardMaterial color="#92400e" roughness={0.68} metalness={0.08} />
      </mesh>
      {/* Rolling Tool Chest beside Bench */}
      <mesh position={[1.38, 0.46, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.92, 0.56]} />
        <meshStandardMaterial color={profile.propAccentColor} roughness={0.38} metalness={0.45} />
      </mesh>
      {/* Tool Chest Drawers & Monitor */}
      <mesh position={[1.38, 0.96, 0]} castShadow>
        <boxGeometry args={[0.68, 0.04, 0.52]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} />
      </mesh>
      <mesh position={[-0.35, 1.14, -0.15]} castShadow>
        <boxGeometry args={[0.52, 0.34, 0.04]} />
        <meshStandardMaterial color="#0f172a" emissive="#0284c7" emissiveIntensity={0.35} roughness={0.25} />
      </mesh>
    </group>
  );
}

function RdHangarFacility({
  arena,
  profile,
}: {
  readonly arena: ArenaConfig;
  readonly profile: ArenaVisualProfile;
}) {
  const { bounds, dimensions } = arena;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  const roomHalfX = Math.max(19, dimensions.lengthM * 0.5 + 11);
  const roomHalfZ = Math.max(19, dimensions.widthM * 0.5 + 11);
  const wallH = 9.2;
  const craneSpanZ = Math.min(roomHalfZ * 1.75, dimensions.widthM + 10);

  return (
    <group>
      {/* Perimeter Warehouse Enclosure Walls */}
      <mesh position={[centerX, wallH * 0.5, centerZ + roomHalfZ]} receiveShadow>
        <boxGeometry args={[roomHalfX * 2, wallH, 0.35]} />
        <meshStandardMaterial color={profile.roomWallColor} roughness={0.78} metalness={0.18} />
      </mesh>
      <mesh position={[centerX, wallH * 0.5, centerZ - roomHalfZ]} receiveShadow>
        <boxGeometry args={[roomHalfX * 2, wallH, 0.35]} />
        <meshStandardMaterial color={profile.roomWallColor} roughness={0.78} metalness={0.18} />
      </mesh>
      <mesh position={[centerX + roomHalfX, wallH * 0.5, centerZ]} receiveShadow>
        <boxGeometry args={[0.35, wallH, roomHalfZ * 2]} />
        <meshStandardMaterial color={profile.roomWallColor} roughness={0.78} metalness={0.18} />
      </mesh>
      <mesh position={[centerX - roomHalfX, wallH * 0.5, centerZ]} receiveShadow>
        <boxGeometry args={[0.35, wallH, roomHalfZ * 2]} />
        <meshStandardMaterial color={profile.roomWallColor} roughness={0.78} metalness={0.18} />
      </mesh>

      {/* High Clerestory Daylight Strip Windows */}
      {[-1, 1].map((zSign) => (
        <mesh
          key={`clere-${zSign}`}
          position={[centerX, wallH - 1.35, centerZ + zSign * (roomHalfZ - 0.2)]}
        >
          <boxGeometry args={[roomHalfX * 1.75, 1.15, 0.08]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive="#bae6fd"
            emissiveIntensity={0.65}
            roughness={0.2}
          />
        </mesh>
      ))}

      {/* Steel Roof Trusses & Cable Trays */}
      {[-0.65, 0, 0.65].map((frac, idx) => (
        <group key={`truss-${idx}`} position={[centerX + frac * dimensions.lengthM, 8.2, centerZ]}>
          <mesh castShadow>
            <boxGeometry args={[0.26, 0.38, roomHalfZ * 1.96]} />
            <meshStandardMaterial color={profile.trussSteelColor} metalness={0.72} roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.3, 0]}>
            <boxGeometry args={[0.45, 0.06, roomHalfZ * 1.9]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Overhead Yellow Gantry Bridge Crane */}
      <group position={[centerX - dimensions.lengthM * 0.15, 7.15, centerZ]}>
        <mesh position={[-0.35, 0, 0]} castShadow>
          <boxGeometry args={[0.24, 0.42, craneSpanZ]} />
          <meshStandardMaterial color="#eab308" metalness={0.48} roughness={0.38} />
        </mesh>
        <mesh position={[0.35, 0, 0]} castShadow>
          <boxGeometry args={[0.24, 0.42, craneSpanZ]} />
          <meshStandardMaterial color="#eab308" metalness={0.48} roughness={0.38} />
        </mesh>
        <mesh position={[0, -0.25, 1.4]} castShadow>
          <boxGeometry args={[1.05, 0.34, 0.85]} />
          <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.42} />
        </mesh>
      </group>

      {/* Perimeter Pit Workbenches & Battery Charging Locker */}
      <WorkbenchUnit
        position={[centerX - 2.6, 0, bounds.maxZ + 2.8]}
        rotationY={Math.PI}
        profile={profile}
      />
      <WorkbenchUnit
        position={[centerX + 2.6, 0, bounds.minZ - 2.8]}
        rotationY={0}
        profile={profile}
      />
      <group position={[bounds.minX - 3.2, 0, centerZ - 1.5]}>
        <mesh position={[0, 1.05, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.7, 2.1, 1.4]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.45} />
        </mesh>
        <mesh position={[0.36, 1.55, 0]}>
          <boxGeometry args={[0.04, 0.18, 0.9]} />
          <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.85} />
        </mesh>
      </group>
    </group>
  );
}

function KineticForgeFacility({
  arena,
  profile,
}: {
  readonly arena: ArenaConfig;
  readonly profile: ArenaVisualProfile;
}) {
  const { bounds, dimensions } = arena;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  const roomHalfX = Math.max(18, dimensions.lengthM * 0.5 + 10);
  const roomHalfZ = Math.max(18, dimensions.widthM * 0.5 + 10);
  const wallH = 8.8;

  return (
    <group>
      {/* Dark Charcoal Acoustic Enclosure */}
      {[
        [centerX, wallH * 0.5, centerZ + roomHalfZ, roomHalfX * 2, wallH, 0.35],
        [centerX, wallH * 0.5, centerZ - roomHalfZ, roomHalfX * 2, wallH, 0.35],
        [centerX + roomHalfX, wallH * 0.5, centerZ, 0.35, wallH, roomHalfZ * 2],
        [centerX - roomHalfX, wallH * 0.5, centerZ, 0.35, wallH, roomHalfZ * 2],
      ].map(([x, y, z, sx, sy, sz], i) => (
        <mesh key={i} position={[x, y, z]} receiveShadow>
          <boxGeometry args={[sx, sy, sz]} />
          <meshStandardMaterial color={profile.roomWallColor} roughness={0.85} metalness={0.22} />
        </mesh>
      ))}

      {/* Overhead Lighting Truss Box & Spot Cans */}
      <group position={[centerX, 6.75, centerZ]}>
        {[
          [0, 0, dimensions.widthM * 0.52, dimensions.lengthM * 1.05, 0.24, 0.24],
          [0, 0, -dimensions.widthM * 0.52, dimensions.lengthM * 1.05, 0.24, 0.24],
          [dimensions.lengthM * 0.52, 0, 0, 0.24, 0.24, dimensions.widthM * 1.05],
          [-dimensions.lengthM * 0.52, 0, 0, 0.24, 0.24, dimensions.widthM * 1.05],
        ].map(([x, y, z, sx, sy, sz], i) => (
          <mesh key={i} position={[x, y, z]} castShadow>
            <boxGeometry args={[sx, sy, sz]} />
            <meshStandardMaterial color={profile.trussSteelColor} metalness={0.8} roughness={0.35} />
          </mesh>
        ))}
        {[-0.35, 0.35].map((fx) =>
          [-1, 1].map((sz) => (
            <mesh
              key={`lamp-${fx}-${sz}`}
              position={[fx * dimensions.lengthM, -0.22, sz * dimensions.widthM * 0.52]}
            >
              <cylinderGeometry args={[0.14, 0.18, 0.26, 12]} />
              <meshStandardMaterial
                color="#0f172a"
                emissive="#fbbf24"
                emissiveIntensity={1.25}
              />
            </mesh>
          ))
        )}
      </group>

      {/* Elevated Steel Observation Catwalk along -Z Pit Wall */}
      <group position={[centerX, 2.25, bounds.minZ - 3.6]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[dimensions.lengthM + 4, 0.14, 2.1]} />
          <meshStandardMaterial color="#27303d" metalness={0.72} roughness={0.44} />
        </mesh>
        {/* Front Guardrail facing Arena */}
        <mesh position={[0, 0.58, 0.98]}>
          <boxGeometry args={[dimensions.lengthM + 4, 0.05, 0.05]} />
          <meshStandardMaterial color="#f59e0b" emissive="#b45309" emissiveIntensity={0.35} />
        </mesh>
        {[-0.45, -0.15, 0.15, 0.45].map((frac, idx) => (
          <mesh
            key={`cat-col-${idx}`}
            position={[frac * (dimensions.lengthM + 3.4), -1.12, 0]}
            castShadow
          >
            <boxGeometry args={[0.18, 2.25, 0.18]} />
            <meshStandardMaterial color={profile.columnSteelColor} metalness={0.75} roughness={0.4} />
          </mesh>
        ))}
      </group>

      {/* Illuminated Warm Amber Pit Bays */}
      <WorkbenchUnit
        position={[centerX + 2.4, 0, bounds.maxZ + 3.0]}
        rotationY={Math.PI}
        profile={profile}
      />
      <WorkbenchUnit
        position={[bounds.maxX + 3.2, 0, centerZ]}
        rotationY={-Math.PI / 2}
        profile={profile}
      />
    </group>
  );
}

function OutdoorProvingGroundFacility({
  arena,
  profile,
}: {
  readonly arena: ArenaConfig;
  readonly profile: ArenaVisualProfile;
}) {
  const { bounds, dimensions } = arena;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  const ringHalfX = dimensions.lengthM * 0.5 + 4.4;
  const ringHalfZ = dimensions.widthM * 0.5 + 4.4;

  const corners: readonly [number, number][] = [
    [centerX + ringHalfX + 1.4, centerZ + ringHalfZ + 1.4],
    [centerX + ringHalfX + 1.4, centerZ - ringHalfZ - 1.4],
    [centerX - ringHalfX - 1.4, centerZ + ringHalfZ + 1.4],
    [centerX - ringHalfX - 1.4, centerZ - ringHalfZ - 1.4],
  ];

  return (
    <group>
      {/* Concrete Jersey Barrier Ring Outside Apron */}
      {[
        [centerX - 2.6, 0.42, centerZ + ringHalfZ, 3.8, 0.84, 0.56],
        [centerX + 2.6, 0.42, centerZ + ringHalfZ, 3.8, 0.84, 0.56],
        [centerX - 2.6, 0.42, centerZ - ringHalfZ, 3.8, 0.84, 0.56],
        [centerX + 2.6, 0.42, centerZ - ringHalfZ, 3.8, 0.84, 0.56],
        [centerX + ringHalfX, 0.42, centerZ - 2.6, 0.56, 0.84, 3.8],
        [centerX + ringHalfX, 0.42, centerZ + 2.6, 0.56, 0.84, 3.8],
        [centerX - ringHalfX, 0.42, centerZ - 2.6, 0.56, 0.84, 3.8],
        [centerX - ringHalfX, 0.42, centerZ + 2.6, 0.56, 0.84, 3.8],
      ].map(([x, y, z, sx, sy, sz], i) => (
        <mesh key={`jb-${i}`} position={[x, y, z]} castShadow receiveShadow>
          <boxGeometry args={[sx, sy, sz]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.9} metalness={0.05} />
        </mesh>
      ))}

      {/* Corner Steel Floodlight Towers */}
      {corners.map(([cx, cz], idx) => (
        <group key={`tower-${idx}`} position={[cx, 0, cz]}>
          <mesh position={[0, 4.1, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.16, 8.2, 8]} />
            <meshStandardMaterial color={profile.columnSteelColor} metalness={0.7} roughness={0.45} />
          </mesh>
          <mesh position={[0, 8.25, 0]}>
            <boxGeometry args={[0.95, 0.38, 0.45]} />
            <meshStandardMaterial
              color="#334155"
              emissive="#fef08a"
              emissiveIntensity={1.15}
            />
          </mesh>
        </group>
      ))}

      {/* Shipping-Container Mobile Field Control Booth */}
      <group position={[centerX - 1.2, 0, bounds.minZ - 6.6]}>
        <mesh position={[0, 1.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[6.0, 2.7, 2.45]} />
          <meshStandardMaterial color="#0f766e" roughness={0.62} metalness={0.32} />
        </mesh>
        {/* Observation Window */}
        <mesh position={[0.4, 1.55, 1.24]}>
          <boxGeometry args={[2.6, 0.95, 0.06]} />
          <meshStandardMaterial color="#bae6fd" emissive="#0369a1" emissiveIntensity={0.28} roughness={0.18} />
        </mesh>
        {/* Rooftop HVAC Unit */}
        <mesh position={[-1.8, 2.9, 0]} castShadow>
          <boxGeometry args={[1.1, 0.42, 0.9]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.65} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Renders the full simulation facility around ArenaConfig:
 * - Surrounding 40m+ industrial deck, beveled hazard-striped perimeter curb
 * - Procedurally textured floor & surface zones (`steel`, `concrete`, `asphalt`, `wood`, `rubber-high-grip`, `low-grip`)
 * - Framed polycarbonate perimeter walls (`kickplate + H-columns + top beam + translucent glazing`)
 * - Interior obstacle barriers & non-colliding surrounding facility props
 */
export default function ArenaEnvironmentMesh({
  arena,
  collidedBarrierIds,
  profile = ARENA_VISUAL_PROFILES["rd-hangar"],
  operationalState = "idle",
  showBaseGrid = true,
}: ArenaEnvironmentMeshProps) {
  const minX = arena.bounds.minX;
  const maxX = arena.bounds.maxX;
  const minZ = arena.bounds.minZ;
  const maxZ = arena.bounds.maxZ;
  const lengthM = arena.dimensions.lengthM;
  const widthM = arena.dimensions.widthM;
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  const defaultWallHeight = arena.boundary.wallHeightM ?? 0.9;
  const wallThick = arena.boundary.wallThicknessM ?? 0.25;
  const collidedSet = new Set(collidedBarrierIds);

  const surroundingSpanX = Math.max(42, lengthM + 30);
  const surroundingSpanZ = Math.max(42, widthM + 30);

  const fallbackSurface = resolveSurfaceAtPoint(arena, centerX, centerZ);
  const baseFloorKind = normalizeSurfaceVisualKind(fallbackSurface.id);
  const baseFloorSpec = profile.surfaces[baseFloorKind];

  const floorTextures = useMemo(
    () =>
      createSurfaceTexturePair(
        baseFloorKind,
        baseFloorSpec.baseColor,
        baseFloorSpec.accentColor,
        Math.max(2, Math.round(lengthM * 0.5)),
        Math.max(2, Math.round(widthM * 0.5))
      ),
    [baseFloorKind, baseFloorSpec.baseColor, baseFloorSpec.accentColor, lengthM, widthM]
  );

  const apronTextures = useMemo(
    () =>
      createSurfaceTexturePair(
        "apron",
        profile.surroundingDeckColor,
        profile.surroundingDeckAccentColor,
        Math.round(surroundingSpanX * 0.25),
        Math.round(surroundingSpanZ * 0.25)
      ),
    [
      profile.surroundingDeckColor,
      profile.surroundingDeckAccentColor,
      surroundingSpanX,
      surroundingSpanZ,
    ]
  );

  const hazardTexX = useMemo(
    () =>
      createHazardStripeTexture(
        profile.hazardStripeA,
        profile.hazardStripeB,
        Math.max(4, Math.round(lengthM))
      ),
    [profile.hazardStripeA, profile.hazardStripeB, lengthM]
  );

  const hazardTexZ = useMemo(
    () =>
      createHazardStripeTexture(
        profile.hazardStripeA,
        profile.hazardStripeB,
        Math.max(4, Math.round(widthM))
      ),
    [profile.hazardStripeA, profile.hazardStripeB, widthM]
  );

  const ledStripMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#38bdf8",
        emissive: "#38bdf8",
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.1,
      }),
    []
  );

  const ledColorTarget = useMemo(() => new Color("#38bdf8"), []);
  const pulsePhaseRef = useRef(0);

  useFrame((_, delta) => {
    pulsePhaseRef.current += delta;
    const t = pulsePhaseRef.current;

    if (operationalState === "fault") {
      ledColorTarget.set("#ef4444");
      ledStripMaterial.emissiveIntensity = 0.2 + (Math.sin(t * 11) > 0 ? 1.85 : 0.05);
    } else if (operationalState === "armed") {
      ledColorTarget.set("#f59e0b");
      ledStripMaterial.emissiveIntensity = 0.55 + Math.sin(t * 4.2) * 0.45;
    } else if (operationalState === "running") {
      ledColorTarget.set("#f8fafc");
      ledStripMaterial.emissiveIntensity = 1.25;
    } else {
      // "idle": cool blue gentle breathe
      ledColorTarget.set("#38bdf8");
      ledStripMaterial.emissiveIntensity = 0.5 + Math.sin(t * 1.8) * 0.16;
    }
    ledStripMaterial.color.copy(ledColorTarget);
    ledStripMaterial.emissive.copy(ledColorTarget);
  });

  const activeEnvResourcesRef = useRef<{
    disposables: Array<Texture | null | undefined>;
    ledStripMaterial: MeshStandardMaterial;
  } | null>(null);

  useEffect(() => {
    const bundle = {
      disposables: [
        floorTextures?.map,
        floorTextures?.roughnessMap,
        apronTextures?.map,
        apronTextures?.roughnessMap,
        hazardTexX,
        hazardTexZ,
      ],
      ledStripMaterial,
    };
    activeEnvResourcesRef.current = bundle;
    return () => {
      activeEnvResourcesRef.current = null;
      Promise.resolve().then(() => {
        if (activeEnvResourcesRef.current !== bundle) {
          for (const tex of bundle.disposables) {
            tex?.dispose();
          }
          bundle.ledStripMaterial.dispose();
        }
      });
    };
  }, [floorTextures, apronTextures, hazardTexX, hazardTexZ, ledStripMaterial]);

  const curbMargin = wallThick * 0.5 + 0.34;
  const curbStripWidth = 0.42;

  return (
    <group>
      {/* Surrounding Facility Deck (40m+ ground slab preventing floating horizon) */}
      <mesh position={[centerX, -0.025, centerZ]} receiveShadow>
        <boxGeometry args={[surroundingSpanX, 0.04, surroundingSpanZ]} />
        <meshStandardMaterial
          color={apronTextures ? "#ffffff" : profile.surroundingDeckColor}
          map={apronTextures?.map ?? null}
          roughnessMap={apronTextures?.roughnessMap ?? null}
          roughness={profile.surroundingDeckRoughness}
          metalness={profile.surroundingDeckMetalness}
        />
      </mesh>

      {/* Raised Perimeter Apron Curb + Hazard Striping Outside Playable Walls */}
      {[
        {
          key: "curb-front",
          pos: [maxX + curbMargin, 0.015, centerZ] as const,
          size: [curbStripWidth, 0.036, widthM + curbMargin * 2 + curbStripWidth] as const,
          tex: hazardTexZ,
        },
        {
          key: "curb-rear",
          pos: [minX - curbMargin, 0.015, centerZ] as const,
          size: [curbStripWidth, 0.036, widthM + curbMargin * 2 + curbStripWidth] as const,
          tex: hazardTexZ,
        },
        {
          key: "curb-left",
          pos: [centerX, 0.015, maxZ + curbMargin] as const,
          size: [lengthM + curbMargin * 2 - curbStripWidth, 0.036, curbStripWidth] as const,
          tex: hazardTexX,
        },
        {
          key: "curb-right",
          pos: [centerX, 0.015, minZ - curbMargin] as const,
          size: [lengthM + curbMargin * 2 - curbStripWidth, 0.036, curbStripWidth] as const,
          tex: hazardTexX,
        },
      ].map((curb) => (
        <group key={curb.key} position={[curb.pos[0], curb.pos[1], curb.pos[2]]}>
          <mesh receiveShadow castShadow>
            <boxGeometry args={[curb.size[0], curb.size[1], curb.size[2]]} />
            <meshStandardMaterial
              color={curb.tex ? "#ffffff" : profile.curbColor}
              map={curb.tex ?? null}
              roughness={0.58}
              metalness={0.22}
            />
          </mesh>
          {/* Illuminated Operational Status LED Trim Line along Full Curb Perimeter */}
          <mesh
            position={[0, curb.size[1] * 0.5 + 0.004, 0]}
            material={ledStripMaterial}
          >
            <boxGeometry
              args={[
                curb.size[0] < curb.size[2] ? 0.055 : curb.size[0] + 0.02,
                0.007,
                curb.size[2] < curb.size[0] ? 0.055 : curb.size[2] + 0.02,
              ]}
            />
          </mesh>
        </group>
      ))}

      {/* Playable Arena Floor Plate within arena.bounds */}
      <mesh position={[centerX, -0.02, centerZ]} receiveShadow>
        <boxGeometry args={[lengthM, 0.04, widthM]} />
        <meshStandardMaterial
          color={floorTextures ? "#ffffff" : baseFloorSpec.baseColor}
          map={floorTextures?.map ?? null}
          roughnessMap={floorTextures?.roughnessMap ?? null}
          metalness={baseFloorSpec.metalness}
          roughness={baseFloorSpec.roughness}
        />
      </mesh>

      {/* Subtle Arena Metric Grid */}
      {showBaseGrid && (
        <Grid
          position={[centerX, 0.002, centerZ]}
          args={[lengthM, widthM]}
          cellSize={1}
          cellThickness={0.5}
          cellColor={profile.gridCellColor}
          sectionSize={2}
          sectionThickness={0.9}
          sectionColor={profile.gridSectionColor}
          fadeDistance={48}
          fadeStrength={0.35}
        />
      )}

      {/* +X Forward Heading Reference Bar inside Front Wall */}
      <mesh position={[maxX - 0.36, 0.004, centerZ]}>
        <boxGeometry args={[0.14, 0.004, Math.min(2.2, widthM * 0.25)]} />
        <meshStandardMaterial color={profile.forwardStripColor} roughness={0.5} />
      </mesh>

      {/* Spatial Surface Zones */}
      {arena.surfaceZones.map((zone) => (
        <SurfaceZonePatch key={zone.id} zone={zone} profile={profile} />
      ))}

      {/* Framed Polycarbonate Perimeter Walls */}
      {arena.boundary.perimeterWalls.map((wall) => (
        <FramedPolycarbonateWall
          key={wall.id}
          barrier={wall}
          defaultHeight={defaultWallHeight}
          isCollided={collidedSet.has(wall.id)}
          profile={profile}
        />
      ))}

      {/* Interior Obstacle Barriers */}
      {arena.barriers.map((barrier) => (
        <InteriorObstacleMesh
          key={barrier.id}
          barrier={barrier}
          defaultHeight={defaultWallHeight}
          isCollided={collidedSet.has(barrier.id)}
          profile={profile}
        />
      ))}

      {/* Surrounding Facility Props & Room Architecture */}
      {profile.id === "rd-hangar" ? (
        <RdHangarFacility arena={arena} profile={profile} />
      ) : profile.id === "kinetic-forge" ? (
        <KineticForgeFacility arena={arena} profile={profile} />
      ) : (
        <OutdoorProvingGroundFacility arena={arena} profile={profile} />
      )}
    </group>
  );
}
