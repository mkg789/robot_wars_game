import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createMultiwattLabelTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 256;
  const H = 128;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "rgba(226, 232, 240, 0.88)";
  ctx.font = "800 34px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("L298N", W * 0.5, H * 0.38);

  ctx.fillStyle = "rgba(148, 163, 184, 0.82)";
  ctx.font = "700 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("ST • DUAL H-BR", W * 0.5, H * 0.72);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createL298nSilkscreenTexture(params: {
  l: number;
  w: number;
  holeX: number;
  holeZ: number;
  holeR: number;
  term3X: number;
  hdrX: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { l, w, holeX, holeZ, holeR, term3X, hdrX } = params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / l + 0.5) * W;
  const py = (zM: number) => (zM / w + 0.5) * H;

  ctx.clearRect(0, 0, W, H);

  // Subtle perimeter silkscreen border
  ctx.strokeStyle = "rgba(248, 250, 252, 0.44)";
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  // Side motor output labels (-X OUT1/2, +X OUT3/4)
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
  ctx.font = "800 15px ui-monospace, SFMono-Regular, Menlo, monospace";

  ctx.save();
  ctx.translate(px(-l * 0.34), py(-w * 0.165));
  ctx.rotate(-Math.PI / 2);
  ctx.fillText("OUT1  OUT2", 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(px(l * 0.34), py(-w * 0.165));
  ctx.rotate(Math.PI / 2);
  ctx.fillText("OUT3  OUT4", 0, 0);
  ctx.restore();

  // Power terminal legend immediately behind 3-pin +Z block
  ctx.font = "800 12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(254, 226, 226, 0.95)";
  ctx.fillText("+12V  GND  +5V", px(term3X), py(w * 0.278));

  // Logic control header legend behind 6-pin +Z header
  ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
  ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("ENA IN1–4 ENB", px(hdrX), py(w * 0.268));

  // Module & regulator labels in clear PCB zones
  ctx.font = "900 18px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.94)";
  ctx.fillText("L298N", px(0), py(-w * 0.005));

  ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
  ctx.fillText("78M05", px(0), py(w * 0.118));
  ctx.fillText("5V-EN", px(0), py(w * 0.258));
  ctx.fillText("C1", px(-l * 0.14), py(w * 0.088));
  ctx.fillText("C2", px(l * 0.14), py(w * 0.088));
  ctx.fillText("PWR", px(l * 0.145), py(w * 0.002));
  ctx.fillText("D1–4", px(-l * 0.265), py(w * 0.268));
  ctx.fillText("D5–8", px(l * 0.265), py(w * 0.268));

  // Punch transparent cutouts cleanly over all 4 corner M3 mounting holes
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(
        px(sx * holeX),
        py(sz * holeZ),
        ((holeR * 1.15) / l) * W,
        ((holeR * 1.15) / w) * H,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function useDeferredDispose<T extends { dispose: () => void }>(
  resource: T | null
) {
  const timersRef = useRef(new Map<T, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    if (!resource) return;
    const timers = timersRef.current;
    const pending = timers.get(resource);
    if (pending !== undefined) {
      clearTimeout(pending);
      timers.delete(resource);
    }
    return () => {
      timers.set(
        resource,
        setTimeout(() => {
          resource.dispose();
          timers.delete(resource);
        }, 0)
      );
    };
  }, [resource]);
}

function BlueScrewTerminal({
  position,
  rotationY = 0,
  pins,
  pitch,
  depth,
  height,
  preview,
  opacity,
  depthWrite,
  castShadow,
  receiveShadow,
  emissive,
  selected,
}: {
  position: [number, number, number];
  rotationY?: number;
  pins: number;
  pitch: number;
  depth: number;
  height: number;
  preview: boolean;
  opacity: number;
  depthWrite: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  emissive: string;
  selected: boolean;
}) {
  const bodySpan = pins * pitch;
  const wellR = Math.min(depth * 0.23, pitch * 0.32);
  const mouthW = pitch * 0.66;
  const mouthH = height * 0.44;

  // Built with wire mouths facing +Z; rotateY aims outward as needed
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <RoundedBox
        args={[bodySpan, height, depth]}
        position={[0, height * 0.5, 0]}
        radius={Math.min(0.00055, depth * 0.08)}
        smoothness={2}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#1d6fd6"
          metalness={0.06}
          roughness={0.42}
          emissive={emissive}
          emissiveIntensity={selected ? 0.14 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* Molded barrier ribs between individual screw cages */}
      {Array.from({ length: Math.max(0, pins - 1) }, (_, idx) => {
        const bx = (idx - (pins - 2) * 0.5) * pitch;
        return (
          <mesh key={`div-${idx}`} position={[bx, height + 0.00014, 0]}>
            <boxGeometry args={[0.00042, 0.00028, depth * 0.9]} />
            <meshStandardMaterial
              color="#175cb5"
              roughness={0.48}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        );
      })}

      {Array.from({ length: pins }, (_, idx) => {
        const x = (idx - (pins - 1) * 0.5) * pitch;
        return (
          <group key={`pole-${idx}`} position={[x, 0, 0]}>
            {/* Outward (+Z) wire entry mouth */}
            <mesh position={[0, height * 0.36, depth * 0.5 + 0.00004]}>
              <boxGeometry args={[mouthW, mouthH, 0.00026]} />
              <meshStandardMaterial
                color="#0f172a"
                roughness={0.94}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            {/* Internal brass rising-clamp cage */}
            <mesh position={[0, height * 0.32, depth * 0.44]}>
              <boxGeometry
                args={[mouthW * 0.78, mouthH * 0.62, depth * 0.16]}
              />
              <meshStandardMaterial
                color="#d4af37"
                metalness={0.92}
                roughness={0.24}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            {/* Top circular clamp-screw well */}
            <mesh
              position={[0, height + 0.00005, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <circleGeometry args={[wellR, 16]} />
              <meshStandardMaterial
                color="#0f172a"
                roughness={0.9}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            {/* Slotted nickel clamp screw head */}
            <mesh position={[0, height - 0.00032, 0]}>
              <cylinderGeometry
                args={[wellR * 0.84, wellR * 0.84, 0.00072, 16]}
              />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.94}
                roughness={0.22}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh position={[0, height + 0.00006, 0]}>
              <boxGeometry args={[wellR * 1.44, 0.00014, wellR * 0.24]} />
              <meshStandardMaterial
                color="#334155"
                roughness={0.82}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function RadialFilterCap({
  position,
  radius,
  height,
  preview,
  opacity,
  depthWrite,
  castShadow,
  receiveShadow,
  emissive,
  selected,
}: {
  position: [number, number, number];
  radius: number;
  height: number;
  preview: boolean;
  opacity: number;
  depthWrite: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  emissive: string;
  selected: boolean;
}) {
  const seatH = height * 0.06;
  const bodyH = height * 0.94;

  return (
    <group position={position}>
      <mesh position={[0, seatH * 0.5, 0]}>
        <cylinderGeometry args={[radius * 0.96, radius, seatH, 22]} />
        <meshStandardMaterial
          color="#171b22"
          roughness={0.8}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      <mesh
        position={[0, seatH + bodyH * 0.5, 0]}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <cylinderGeometry args={[radius, radius, bodyH, 24]} />
        <meshStandardMaterial
          color="#1e293b"
          metalness={0.22}
          roughness={0.34}
          emissive={emissive}
          emissiveIntensity={selected ? 0.12 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      <mesh position={[0, seatH + bodyH * 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius * 0.99, radius * 0.04, 6, 22]} />
        <meshStandardMaterial
          color="#0f172a"
          roughness={0.6}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      {/* White negative (−) stripe facing +Z */}
      <mesh position={[0, seatH + bodyH * 0.5, radius * 0.88]}>
        <boxGeometry args={[radius * 0.44, bodyH * 0.88, radius * 0.28]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.48}
          transparent={preview}
          opacity={preview ? 0.48 : 0.92}
          depthWrite={depthWrite}
        />
      </mesh>
      <mesh position={[0, height - 0.00016, 0]}>
        <cylinderGeometry args={[radius * 0.84, radius * 0.84, 0.00038, 22]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.9}
          roughness={0.24}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      <mesh position={[0, height + 0.00004, 0]}>
        <boxGeometry args={[radius * 1.15, 0.00008, 0.00016]} />
        <meshStandardMaterial
          color="#64748b"
          metalness={0.6}
          roughness={0.5}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      <mesh position={[0, height + 0.00004, 0]}>
        <boxGeometry args={[0.00016, 0.00008, radius * 1.15]} />
        <meshStandardMaterial
          color="#64748b"
          metalness={0.6}
          roughness={0.5}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
    </group>
  );
}

export function L298nHbridgeGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.02, size[0]); // 0.043 m (±X = OUT1/2 and OUT3/4 terminals)
  const h = Math.max(0.012, size[1]); // 0.027 m
  const w = Math.max(0.02, size[2]); // 0.043 m (-Z = heatsink, +Z = power + logic headers)

  const bottomY = -h * 0.5;

  // Classic thin FR-4 PCB seated flush at y = -h/2
  const pcbH = Math.min(0.002, Math.max(0.0012, h * 0.062));
  const boardTopY = bottomY + pcbH;
  const maxTopH = Math.max(0.008, h * 0.5 - boardTopY);
  const bevelT = Math.min(0.00016, pcbH * 0.12);
  const bevelS = Math.min(0.00024, Math.min(l, w) * 0.008);
  const cornerR = Math.min(0.0022, Math.min(l, w) * 0.055);

  // 4 corner M3 mounting holes
  const holeX = l * 0.425;
  const holeZ = w * 0.425;
  const holeR = Math.min(0.0016, Math.min(l, w) * 0.038);
  const holeRingOuterR = holeR * 1.54;

  // Black anodized extruded finned heatsink (-Z half, strictly capped inside +h/2)
  const hsL = l * 0.56;
  const hsD = w * 0.3;
  const hsH = maxTopH * 0.96;
  const hsBackZ = -w * 0.46;
  const hsFrontZ = hsBackZ + hsD;
  const hsSpineD = hsD * 0.24;
  const hsFinD = hsD - hsSpineD;
  const hsBaseH = Math.min(0.0016, hsH * 0.08);
  const finCount = 7;
  const finThick = (hsL / (finCount * 2 - 1)) * 0.88;
  const finPitch = (hsL - finThick) / (finCount - 1);

  // Upright Multiwatt-15 L298N IC clamped against +Z spine face of the heatsink
  const icL = l * 0.465;
  const icD = w * 0.116;
  const icCenterZ = hsFrontZ + icD * 0.5;
  const icLegDrop = Math.min(0.0052, maxTopH * 0.22);
  const icBodyH = Math.min(0.0108, maxTopH * 0.44);
  const icTabH = Math.min(0.0067, maxTopH * 0.27);
  const icBodyBottomY = boardTopY + icLegDrop;
  const icTabBottomY = icBodyBottomY + icBodyH;

  // Blue screw terminal blocks: 2-pin motor outputs (±X) and 3-pin power input (+Z)
  const termPitch = Math.min(0.00488, l * 0.113);
  const termDepth = Math.min(0.0077, w * 0.18);
  const termH = Math.min(0.0102, maxTopH * 0.42);
  const term2X = l * 0.5 - termDepth * 0.5 - l * 0.02;
  const term3X = -l * 0.165;
  const term3Z = w * 0.5 - termDepth * 0.5 - w * 0.018;

  // 6-pin male logic header (+Z, +X side) with removable black ENA/ENB jumper caps
  const hdrPitch = Math.min(0.0024, l * 0.0558);
  const hdrX = l * 0.205;
  const hdrZ = w * 0.355;
  const hdrBaseH = Math.min(0.0025, maxTopH * 0.12);
  const hdrPinH = Math.min(0.0058, maxTopH * 0.26);

  // Dual standing 220 µF / 35V electrolytic bulk filter capacitors
  const capR = Math.min(l * 0.065, w * 0.065);
  const capH = Math.min(0.0114, maxTopH * 0.47);

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Extruded red FR-4 PCB with 4 cut-through M3 mounting holes
  const pcbGeo = useMemo(() => {
    const hl = l * 0.5 - bevelS;
    const hw = w * 0.5 - bevelS;
    const r = Math.min(cornerR, hl * 0.25, hw * 0.25);

    const shape = new THREE.Shape();
    shape.moveTo(-hl + r, -hw);
    shape.lineTo(hl - r, -hw);
    shape.quadraticCurveTo(hl, -hw, hl, -hw + r);
    shape.lineTo(hl, hw - r);
    shape.quadraticCurveTo(hl, hw, hl - r, hw);
    shape.lineTo(-hl + r, hw);
    shape.quadraticCurveTo(-hl, hw, -hl, hw - r);
    shape.lineTo(-hl, -hw + r);
    shape.quadraticCurveTo(-hl, -hw, -hl + r, -hw);

    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const hole = new THREE.Path();
        hole.absarc(sx * holeX, -sz * holeZ, holeR, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.0004, pcbH - 2 * bevelT),
      bevelEnabled: true,
      bevelThickness: bevelT,
      bevelSize: bevelS,
      bevelSegments: 2,
      curveSegments: 14,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bevelT, 0);
    return geo;
  }, [bevelS, bevelT, cornerR, holeR, holeX, holeZ, l, pcbH, w]);
  useDeferredDispose(pcbGeo);

  const silkscreenTex = useMemo(
    () =>
      createL298nSilkscreenTexture({
        l,
        w,
        holeX,
        holeZ,
        holeR,
        term3X,
        hdrX,
      }),
    [hdrX, holeR, holeX, holeZ, l, term3X, w]
  );
  const multiwattTex = useMemo(() => createMultiwattLabelTexture(), []);
  useDeferredDispose(silkscreenTex);
  useDeferredDispose(multiwattTex);

  const diodeZs = [w * 0.056, w * 0.112, w * 0.168, w * 0.224] as const;

  return (
    <group>
      {/* Red FR-4 PCB substrate resting flush at y = -h/2 */}
      <mesh
        geometry={pcbGeo}
        position={[0, bottomY, 0]}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color={color}
          metalness={0.12}
          roughness={0.34}
          emissive={emissive}
          emissiveIntensity={selected ? 0.16 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Crisp white silkscreen layer punched cleanly around corner M3 holes */}
      {silkscreenTex && (
        <mesh
          position={[0, boardTopY + 0.00012, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[l, w]} />
          <meshStandardMaterial
            map={silkscreenTex}
            transparent
            opacity={preview ? 0.44 : 0.96}
            roughness={0.62}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Top & bottom ENIG gold annular rings around the 4 corner M3 holes */}
      {([-1, 1] as const).flatMap((sx) =>
        ([-1, 1] as const).map((sz) => (
          <group
            key={`hole-ring-${sx}-${sz}`}
            position={[sx * holeX, 0, sz * holeZ]}
          >
            <mesh
              position={[0, boardTopY + 0.00015, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[holeR * 1.02, holeRingOuterR, 20]} />
              <meshStandardMaterial
                color="#d8b24c"
                metalness={0.9}
                roughness={0.24}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh
              position={[0, bottomY - 0.00003, 0]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[holeR * 1.02, holeRingOuterR, 20]} />
              <meshStandardMaterial
                color="#d8b24c"
                metalness={0.9}
                roughness={0.24}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        ))
      )}

      {/* ─── Black Anodized Extruded Finned Heatsink (-Z side) ────────────── */}
      <group>
        {/* Lower seating flange resting flush on PCB */}
        <mesh
          position={[0, boardTopY + hsBaseH * 0.5, hsBackZ + hsD * 0.5]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <boxGeometry args={[hsL, hsBaseH, hsD]} />
          <meshStandardMaterial
            color="#191f28"
            metalness={0.68}
            roughness={0.36}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Upright mounting spine facing +Z behind Multiwatt-15 IC */}
        <mesh
          position={[0, boardTopY + hsH * 0.5, hsFrontZ - hsSpineD * 0.5]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <boxGeometry args={[hsL, hsH, hsSpineD]} />
          <meshStandardMaterial
            color="#1f2733"
            metalness={0.72}
            roughness={0.34}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* 7 vertical extruded cooling fins projecting toward -Z */}
        {Array.from({ length: finCount }, (_, i) => {
          const x = -hsL * 0.5 + finThick * 0.5 + i * finPitch;
          return (
            <mesh
              key={`hs-fin-${i}`}
              position={[x, boardTopY + hsH * 0.5, hsBackZ + hsFinD * 0.5]}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            >
              <boxGeometry args={[finThick, hsH, hsFinD]} />
              <meshStandardMaterial
                color="#232c3a"
                metalness={0.74}
                roughness={0.32}
                emissive={emissive}
                emissiveIntensity={selected ? 0.14 : 0}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          );
        })}

        {/* Rear stainless M3 hex nut visible inside center heatsink slot (-Z) */}
        <mesh
          position={[0, icTabBottomY + icTabH * 0.52, hsFrontZ - hsSpineD - 0.0011]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[0.0026, 0.0026, 0.002, 6]} />
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.94}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      </group>

      {/* ─── Upright Multiwatt-15 L298N IC Clamped to Heatsink Spine ──────── */}
      <group>
        {/* Lower molded black epoxy package body */}
        <RoundedBox
          args={[icL, icBodyH, icD]}
          position={[0, icBodyBottomY + icBodyH * 0.5, icCenterZ]}
          radius={Math.min(0.00045, icD * 0.1)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#151a22"
            metalness={0.12}
            roughness={0.44}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* Laser-etched L298N front face marking (+Z) */}
        {multiwattTex && (
          <mesh
            position={[
              0,
              icBodyBottomY + icBodyH * 0.52,
              icCenterZ + icD * 0.5 + 0.00008,
            ]}
          >
            <planeGeometry args={[icL * 0.88, icBodyH * 0.78]} />
            <meshStandardMaterial
              map={multiwattTex}
              transparent
              opacity={preview ? 0.45 : 0.94}
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* Upper brushed nickel-plated copper mounting tab flush against spine */}
        <mesh
          position={[
            0,
            icTabBottomY + icTabH * 0.5,
            hsFrontZ + 0.00065,
          ]}
          castShadow={castShadow}
        >
          <boxGeometry args={[icL * 0.98, icTabH, 0.0013]} />
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.94}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* M3 flat washer & Phillips pan-head screw clamping Multiwatt tab to heatsink */}
        <group position={[0, icTabBottomY + icTabH * 0.52, hsFrontZ + 0.00145]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0029, 0.0029, 0.00045, 18]} />
            <meshStandardMaterial
              color="#94a3b8"
              metalness={0.92}
              roughness={0.24}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh
            position={[0, 0, 0.00072]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow={castShadow}
          >
            <cylinderGeometry args={[0.0022, 0.0024, 0.0011, 18]} />
            <meshStandardMaterial
              color="#e2e8f0"
              metalness={0.95}
              roughness={0.2}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh position={[0, 0, 0.0013]}>
            <boxGeometry args={[0.0024, 0.00048, 0.0002]} />
            <meshStandardMaterial
              color="#334155"
              roughness={0.82}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh position={[0, 0, 0.0013]}>
            <boxGeometry args={[0.00048, 0.0024, 0.0002]} />
            <meshStandardMaterial
              color="#334155"
              roughness={0.82}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>

        {/* 15 staggered formed silver Multiwatt-15 leads descending into gold PCB pads */}
        {Array.from({ length: 15 }, (_, i) => {
          const lx = (i - 7) * (icL * 0.062);
          const isFrontRow = i % 2 === 1;
          const landZ = isFrontRow
            ? icCenterZ + icD * 0.34
            : icCenterZ - icD * 0.06;
          return (
            <group key={`mw-lead-${i}`} position={[lx, 0, 0]}>
              {/* Vertical pin leg rising into epoxy body */}
              <mesh position={[0, boardTopY + icLegDrop * 0.52, landZ]}>
                <boxGeometry args={[0.00042, icLegDrop * 1.04, 0.00038]} />
                <meshStandardMaterial
                  color="#d5dbe3"
                  metalness={0.94}
                  roughness={0.2}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
              {/* Angled knee connecting staggered front row to package centerline */}
              {isFrontRow && (
                <mesh
                  position={[
                    0,
                    icBodyBottomY - 0.00065,
                    (landZ + icCenterZ) * 0.5,
                  ]}
                  rotation={[0.45, 0, 0]}
                >
                  <boxGeometry args={[0.00042, 0.0014, 0.00038]} />
                  <meshStandardMaterial
                    color="#d5dbe3"
                    metalness={0.94}
                    roughness={0.2}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>
              )}
              {/* Gold through-hole solder pad ring */}
              <mesh
                position={[0, boardTopY + 0.00014, landZ]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[0.00028, 0.00056, 12]} />
                <meshStandardMaterial
                  color="#d8b24c"
                  metalness={0.9}
                  roughness={0.24}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* ─── 3 Blue 5 mm Screw Terminal Blocks (OUT1/2, OUT3/4, 12V/GND/5V) ── */}
      {/* Motor A (-X edge, mouths facing -X) */}
      <BlueScrewTerminal
        position={[-term2X, boardTopY, 0]}
        rotationY={-Math.PI / 2}
        pins={2}
        pitch={termPitch}
        depth={termDepth}
        height={termH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      {/* Motor B (+X edge, mouths facing +X) */}
      <BlueScrewTerminal
        position={[term2X, boardTopY, 0]}
        rotationY={Math.PI / 2}
        pins={2}
        pitch={termPitch}
        depth={termDepth}
        height={termH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      {/* Power supply (+12V / GND / +5V along +Z edge, mouths facing +Z) */}
      <BlueScrewTerminal
        position={[term3X, boardTopY, term3Z]}
        rotationY={0}
        pins={3}
        pitch={termPitch}
        depth={termDepth}
        height={termH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />

      {/* ─── 6-Pin Logic Header (ENA [shunt], IN1–IN4, ENB [shunt]) (+Z) ──── */}
      <group position={[hdrX, boardTopY, hdrZ]}>
        {/* Center black plastic shroud strip for 4 logic pins + 2 flanking jumpers */}
        <RoundedBox
          args={[hdrPitch * 6.0, hdrBaseH, hdrPitch * 1.96]}
          position={[0, hdrBaseH * 0.5, 0]}
          radius={0.0002}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#171b22"
            roughness={0.62}
            emissive={emissive}
            emissiveIntensity={selected ? 0.1 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {[0, 1, 2, 3, 4, 5].map((col) => {
          const px = (col - 2.5) * hdrPitch;
          const isEnableJumper = col === 0 || col === 5;
          if (isEnableJumper) {
            return (
              <group key={`hdr-en-${col}`} position={[px, hdrBaseH, 0]}>
                {/* Removable black plastic pull-up shunt cap bridging 2 pins along Z */}
                <RoundedBox
                  args={[hdrPitch * 0.88, hdrPinH * 0.94, hdrPitch * 1.88]}
                  position={[0, hdrPinH * 0.47, 0]}
                  radius={0.0002}
                  smoothness={2}
                  castShadow={castShadow}
                >
                  <meshStandardMaterial
                    color="#111827"
                    roughness={0.48}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </RoundedBox>
                {/* Tiny gold tips peeking inside top test windows */}
                {([-0.5, 0.5] as const).map((r) => (
                  <mesh
                    key={`en-tip-${r}`}
                    position={[0, hdrPinH * 0.95, r * hdrPitch * 0.88]}
                  >
                    <boxGeometry args={[0.00058, 0.00018, 0.00058]} />
                    <meshStandardMaterial
                      color="#e0b83e"
                      metalness={0.94}
                      roughness={0.2}
                      transparent={preview}
                      opacity={opacity}
                      depthWrite={depthWrite}
                    />
                  </mesh>
                ))}
              </group>
            );
          }
          return (
            <mesh
              key={`hdr-in-${col}`}
              position={[px, hdrBaseH + hdrPinH * 0.5, hdrPitch * 0.48]}
              castShadow={castShadow}
            >
              <boxGeometry args={[0.00062, hdrPinH, 0.00062]} />
              <meshStandardMaterial
                color="#e0b83e"
                metalness={0.94}
                roughness={0.2}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          );
        })}
      </group>

      {/* ─── 8 Flyback Diodes (D1–D4 near OUT1/2, D5–D8 near OUT3/4) ───────── */}
      {([-1, 1] as const).map((xSide) =>
        diodeZs.map((dz, idx) => (
          <group
            key={`diode-${xSide}-${idx}`}
            position={[xSide * l * 0.265, boardTopY, dz]}
          >
            {([-1, 1] as const).map((end) => (
              <mesh
                key={`d-lead-${end}`}
                position={[end * 0.00145, 0.00028, 0]}
              >
                <boxGeometry args={[0.00075, 0.00056, 0.00105]} />
                <meshStandardMaterial
                  color="#cbd5e1"
                  metalness={0.92}
                  roughness={0.22}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            ))}
            <RoundedBox
              args={[0.0026, 0.00145, 0.0017]}
              position={[0, 0.00072, 0]}
              radius={0.00024}
              smoothness={2}
              castShadow={castShadow}
            >
              <meshStandardMaterial
                color="#171d25"
                metalness={0.08}
                roughness={0.48}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </RoundedBox>
            {/* Silver cathode band facing outward toward motor block */}
            <mesh position={[xSide * 0.0008, 0.00146, 0]}>
              <boxGeometry args={[0.00042, 0.00008, 0.00162]} />
              <meshStandardMaterial
                color="#e2e8f0"
                metalness={0.72}
                roughness={0.32}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        ))
      )}

      {/* ─── Dual Standing 220 µF / 35V Electrolytic Caps (C1, C2) ────────── */}
      <RadialFilterCap
        position={[-l * 0.14, boardTopY, w * 0.19]}
        radius={capR}
        height={capH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      <RadialFilterCap
        position={[l * 0.14, boardTopY, w * 0.19]}
        radius={capR}
        height={capH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />

      {/* ─── Onboard 78M05 (TO-252) 5V Linear Regulator + 5V-EN Jumper ─────── */}
      <group position={[0, boardTopY, w * 0.052]}>
        {/* Exposed tinned drain/GND tab facing -Z */}
        <mesh position={[0, 0.00024, -0.0022]}>
          <boxGeometry args={[0.0038, 0.00048, 0.0014]} />
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.94}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <RoundedBox
          args={[0.0044, 0.00155, 0.0038]}
          position={[0, 0.00078, 0]}
          radius={0.00022}
          smoothness={2}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#151a22"
            metalness={0.1}
            roughness={0.48}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        {([-1, 1] as const).map((s) => (
          <mesh key={`reg-leg-${s}`} position={[s * 0.0014, 0.00024, 0.0022]}>
            <boxGeometry args={[0.00058, 0.00048, 0.0012]} />
            <meshStandardMaterial
              color="#d5dbe3"
              metalness={0.94}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))}
      </group>

      {/* Removable black 5V-EN regulator jumper cap between C1 and C2 */}
      <group position={[0, boardTopY, w * 0.2]}>
        <RoundedBox
          args={[0.0026, hdrBaseH, 0.0044]}
          position={[0, hdrBaseH * 0.5, 0]}
          radius={0.0002}
          smoothness={2}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#171b22"
            roughness={0.6}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        <RoundedBox
          args={[0.0022, hdrPinH * 0.9, 0.0042]}
          position={[0, hdrBaseH + hdrPinH * 0.45, 0]}
          radius={0.0002}
          smoothness={2}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#111827"
            roughness={0.48}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
      </group>

      {/* Series LED resistor + glowing red SMD PWR indicator LED */}
      <group position={[l * 0.145, boardTopY, w * 0.036]}>
        <mesh position={[-0.0026, 0.00032, 0]}>
          <boxGeometry args={[0.0014, 0.00064, 0.00095]} />
          <meshStandardMaterial
            color="#111827"
            roughness={0.5}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[0, 0.00036, 0]}>
          <boxGeometry args={[0.0019, 0.00072, 0.0012]} />
          <meshStandardMaterial
            color="#f8fafc"
            roughness={0.45}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[0, 0.00065, 0]}>
          <boxGeometry args={[0.0011, 0.00042, 0.00098]} />
          <meshStandardMaterial
            color="#ef4444"
            emissive="#ef4444"
            emissiveIntensity={preview ? 0.25 : 0.85}
            roughness={0.25}
            transparent={preview}
            opacity={preview ? 0.5 : 0.96}
            depthWrite={depthWrite}
          />
        </mesh>
      </group>
    </group>
  );
}