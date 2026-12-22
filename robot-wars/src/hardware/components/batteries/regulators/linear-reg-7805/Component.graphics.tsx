import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createTo220LaserTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 256;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, W, H);

  // Subtle laser-etched chip markings oriented to read upright from +Y
  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "rgba(203, 213, 225, 0.86)";
  ctx.font = "800 38px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("L7805CV", 0, -24);

  ctx.fillStyle = "rgba(148, 163, 184, 0.82)";
  ctx.font = "700 26px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("+5V  1.0A", 0, 18);

  ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(148, 163, 184, 0.65)";
  ctx.fillText("IN  GND  OUT", 0, 56);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createLinear7805SilkscreenTexture(params: {
  l: number;
  w: number;
  holeZ: number;
  holeR: number;
  termOffsetZ: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 1024;
  const H = 560;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { l, w, holeZ, holeR, termOffsetZ } = params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / l + 0.5) * W;
  const py = (zM: number) => (zM / w + 0.5) * H;

  ctx.clearRect(0, 0, W, H);

  // Perimeter silkscreen frame
  ctx.strokeStyle = "rgba(248, 250, 252, 0.46)";
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  // Subtle copper trace routing lines connecting terminals -> caps -> L7805
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(px(-l * 0.34), py(termOffsetZ));
  ctx.lineTo(px(-l * 0.15), py(w * 0.11));
  ctx.moveTo(px(-l * 0.34), py(-termOffsetZ));
  ctx.lineTo(px(-l * 0.15), py(-w * 0.11));
  ctx.moveTo(px(l * 0.17), py(w * 0.11));
  ctx.lineTo(px(l * 0.34), py(termOffsetZ));
  ctx.moveTo(px(l * 0.17), py(-w * 0.11));
  ctx.lineTo(px(l * 0.34), py(-termOffsetZ));
  ctx.stroke();

  // Terminal polarity legends beside -X and +X screw blocks
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 30px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.94)";
  ctx.fillText("IN+", px(-l * 0.415), py(w * 0.36));
  ctx.fillText("IN−", px(-l * 0.415), py(-w * 0.36));
  ctx.fillText("OUT+", px(l * 0.415), py(w * 0.36));
  ctx.fillText("OUT−", px(l * 0.415), py(-w * 0.36));

  // Component designators placed in clear green PCB regions
  ctx.font = "700 21px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.86)";
  ctx.fillText("C1", px(-l * 0.245), py(w * 0.435));
  ctx.fillText("D1", px(-l * 0.245), py(-w * 0.435));
  ctx.fillText("C3", px(l * 0.25), py(w * 0.435));
  ctx.fillText("U1 L7805", px(-l * 0.015), py(-w * 0.285));

  ctx.font = "700 17px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
  ctx.fillText("PWR", px(l * 0.25), py(-w * 0.435));

  // Title legend in clean top channel between C1 and C3
  ctx.font = "800 20px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.86)";
  ctx.fillText("7805 • 5V 1A", px(0), py(w * 0.285));

  // Cut transparent holes over the 2 M3 mounting holes at (0, ±holeZ)
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  for (const sz of [-1, 1] as const) {
    ctx.beginPath();
    ctx.ellipse(
      px(0),
      py(sz * holeZ),
      ((holeR * 1.15) / l) * W,
      ((holeR * 1.15) / w) * H,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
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

function RadialElectrolyticCap({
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
      {/* Phenolic seating ring flush on PCB */}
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

      {/* Dark PVC heat-shrink aluminum sleeve */}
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

      {/* Rolled lower crimp groove */}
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

      {/* White negative (−) polarity stripe facing -Z (GND side) */}
      <mesh position={[0, seatH + bodyH * 0.5, -radius * 0.88]}>
        <boxGeometry args={[radius * 0.48, bodyH * 0.88, radius * 0.28]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.48}
          transparent={preview}
          opacity={preview ? 0.48 : 0.92}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Brushed-aluminum top cap with K-vent score */}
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

function ScrewTerminalBlock2Pin({
  position,
  outwardSign,
  length,
  width,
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
  outwardSign: 1 | -1;
  length: number;
  width: number;
  height: number;
  preview: boolean;
  opacity: number;
  depthWrite: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  emissive: string;
  selected: boolean;
}) {
  const halfPitch = width * 0.245;
  const wellR = Math.min(length * 0.26, width * 0.145);
  const mouthW = width * 0.34;
  const mouthH = height * 0.42;

  return (
    <group position={position}>
      {/* Molded blue polyamide 5.08mm-pitch 2-pin terminal housing */}
      <RoundedBox
        args={[length, height, width]}
        position={[0, height * 0.5, 0]}
        radius={Math.min(0.00055, length * 0.08)}
        smoothness={2}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#1d6fd6"
          metalness={0.05}
          roughness={0.42}
          emissive={emissive}
          emissiveIntensity={selected ? 0.14 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* Center barrier ridge between the two terminals */}
      <mesh position={[0, height + 0.00018, 0]}>
        <boxGeometry args={[length * 0.92, 0.00036, width * 0.07]} />
        <meshStandardMaterial
          color="#185eb8"
          roughness={0.46}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Two wire-entry cages + top recessed slotted clamp screws */}
      {([-1, 1] as const).map((zSign) => {
        const z = zSign * halfPitch;
        return (
          <group key={`term-pole-${zSign}`} position={[0, 0, z]}>
            {/* Outward-facing wire entry pocket */}
            <mesh
              position={[
                outwardSign * (length * 0.5 + 0.00004),
                height * 0.38,
                0,
              ]}
            >
              <boxGeometry args={[0.00024, mouthH, mouthW]} />
              <meshStandardMaterial
                color="#0f172a"
                roughness={0.92}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            {/* Internal brass rising-clamp cage visible inside wire mouth */}
            <mesh
              position={[
                outwardSign * (length * 0.44),
                height * 0.34,
                0,
              ]}
            >
              <boxGeometry args={[length * 0.16, mouthH * 0.62, mouthW * 0.78]} />
              <meshStandardMaterial
                color="#d4af37"
                metalness={0.9}
                roughness={0.26}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>

            {/* Dark circular top screw well */}
            <mesh
              position={[0, height + 0.00005, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <circleGeometry args={[wellR, 18]} />
              <meshStandardMaterial
                color="#0f172a"
                roughness={0.9}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>

            {/* Nickel-plated slotted clamp screw head inside well */}
            <mesh position={[0, height - 0.00035, 0]}>
              <cylinderGeometry args={[wellR * 0.82, wellR * 0.82, 0.0008, 16]} />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.94}
                roughness={0.22}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh position={[0, height + 0.00008, 0]}>
              <boxGeometry args={[wellR * 1.45, 0.00014, wellR * 0.24]} />
              <meshStandardMaterial
                color="#334155"
                roughness={0.8}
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

export function LinearReg7805Graphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.016, size[0]);
  const h = Math.max(0.006, size[1]);
  const w = Math.max(0.01, size[2]);

  // FR-4 PCB substrate resting flush at y = -h/2
  const pcbH = Math.min(0.0018, Math.max(0.0012, h * 0.115));
  const boardBottomY = -h * 0.5;
  const boardTopY = boardBottomY + pcbH;
  const maxCompH = Math.max(0.003, h - pcbH);
  const bevelT = Math.min(0.00016, pcbH * 0.12);
  const bevelS = Math.min(0.00024, Math.min(l, w) * 0.01);
  const cornerR = Math.min(0.002, Math.min(l, w) * 0.085);

  // 2 symmetric M3 mounting holes on ±Z midline (clear of terminals & heatsink)
  const holeZ = w * 0.395;
  const holeR = Math.min(0.00145, w * 0.06);
  const holeRingOuterR = holeR * 1.48;

  // Blue 2-pin screw terminals at -X (IN) and +X (OUT)
  const termL = l * 0.165;
  const termW = w * 0.44;
  const termH = Math.min(0.0092, maxCompH * 0.76);
  const termOffsetZ = termW * 0.245;
  const termX = l * 0.5 - termL * 0.5 - l * 0.012;

  // Extruded black anodized finned heatsink + flat-mounted TO-220 L7805CV IC
  const hsL = l * 0.31;
  const hsW = w * 0.455;
  const hsBaseH = Math.min(0.002, maxCompH * 0.16);
  const finH = Math.min(0.0042, maxCompH * 0.34);
  const hsTopY = boardTopY + hsBaseH + finH;
  const hsX = -l * 0.015;

  const pkgL = hsL * 0.54;
  const pkgW = hsW * 0.88;
  const pkgH = Math.min(0.0035, maxCompH * 0.29);
  const tabL = hsL * 0.38;
  const tabW = pkgW * 0.96;
  const tabH = Math.min(0.0011, pkgH * 0.34);
  const pkgCenterX = hsX + hsL * 0.14;
  const tabCenterX = pkgCenterX - pkgL * 0.5 - tabL * 0.46;

  // Input/output radial electrolytic capacitors (C1 input, C3 output)
  const cap1R = Math.min(l * 0.056, w * 0.105);
  const cap1H = Math.min(0.0086, maxCompH * 0.72);
  const cap3R = Math.min(l * 0.05, w * 0.095);
  const cap3H = Math.min(0.0074, maxCompH * 0.62);

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Extruded FR-4 PCB with 2 cut-through M3 holes at (0, ±holeZ)
  const pcbGeo = useMemo(() => {
    const hl = l * 0.5 - bevelS;
    const hw = w * 0.5 - bevelS;
    const r = Math.min(cornerR, hl * 0.3, hw * 0.3);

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

    for (const sz of [-1, 1] as const) {
      const m3Hole = new THREE.Path();
      m3Hole.absarc(0, -sz * holeZ, holeR, 0, Math.PI * 2, true);
      shape.holes.push(m3Hole);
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
  }, [bevelS, bevelT, cornerR, holeR, holeZ, l, pcbH, w]);
  useDeferredDispose(pcbGeo);

  const silkscreenTex = useMemo(
    () =>
      createLinear7805SilkscreenTexture({
        l,
        w,
        holeZ,
        holeR,
        termOffsetZ,
      }),
    [holeR, holeZ, l, termOffsetZ, w]
  );
  useDeferredDispose(silkscreenTex);

  const to220Tex = useMemo(() => createTo220LaserTexture(), []);
  useDeferredDispose(to220Tex);

  const finCount = 6;
  const finThick = (hsW / (finCount * 2 - 1)) * 0.92;
  const finPitch = (hsW - finThick) / (finCount - 1);

  return (
    <group>
      {/* Green FR-4 PCB substrate seated flush at y = -h/2 */}
      <mesh
        geometry={pcbGeo}
        position={[0, boardBottomY, 0]}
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

      {/* Silkscreen layer punched cleanly around the 2 M3 mounting holes */}
      {silkscreenTex && (
        <mesh
          position={[0, boardTopY + 0.00012, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[l, w]} />
          <meshStandardMaterial
            map={silkscreenTex}
            transparent
            opacity={preview ? 0.42 : 0.96}
            roughness={0.62}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Top & bottom ENIG gold annular rings around the 2 M3 mounting holes */}
      {([-1, 1] as const).map((sz) => (
        <group key={`m3-ring-${sz}`} position={[0, 0, sz * holeZ]}>
          <mesh
            position={[0, boardTopY + 0.00015, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[holeR * 1.02, holeRingOuterR, 22]} />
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
            position={[0, boardBottomY + 0.00004, 0]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[holeR * 1.02, holeRingOuterR, 22]} />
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
      ))}

      {/* Blue 2-pin screw terminal blocks at -X (IN) and +X (OUT) */}
      <ScrewTerminalBlock2Pin
        position={[-termX, boardTopY, 0]}
        outwardSign={-1}
        length={termL}
        width={termW}
        height={termH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      <ScrewTerminalBlock2Pin
        position={[termX, boardTopY, 0]}
        outwardSign={1}
        length={termL}
        width={termW}
        height={termH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />

      {/* Extruded black anodized finned aluminum heatsink under the L7805CV */}
      <group position={[hsX, boardTopY, 0]}>
        <mesh
          position={[0, hsBaseH * 0.5, 0]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <boxGeometry args={[hsL, hsBaseH, hsW]} />
          <meshStandardMaterial
            color="#181e26"
            metalness={0.62}
            roughness={0.38}
            emissive={emissive}
            emissiveIntensity={selected ? 0.1 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {Array.from({ length: finCount }, (_, i) => {
          const z = -hsW * 0.5 + finThick * 0.5 + i * finPitch;
          return (
            <mesh
              key={`fin-${i}`}
              position={[0, hsBaseH + finH * 0.5, z]}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            >
              <boxGeometry args={[hsL, finH, finThick]} />
              <meshStandardMaterial
                color="#1f2733"
                metalness={0.68}
                roughness={0.34}
                emissive={emissive}
                emissiveIntensity={selected ? 0.1 : 0}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          );
        })}
      </group>

      {/* Flat-mounted TO-220 L7805CV voltage regulator IC */}
      <group>
        {/* Nickel-plated copper heatsink tab (-X end) */}
        <mesh
          position={[tabCenterX, hsTopY + tabH * 0.5, 0]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <boxGeometry args={[tabL, tabH, tabW]} />
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.94}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Stainless M3 mounting washer & pan-head screw clamping TO-220 tab to heatsink */}
        <group position={[tabCenterX - tabL * 0.08, hsTopY + tabH, 0]}>
          <mesh position={[0, 0.00018, 0]}>
            <cylinderGeometry
              args={[tabW * 0.24, tabW * 0.24, 0.00036, 18]}
            />
            <meshStandardMaterial
              color="#94a3b8"
              metalness={0.92}
              roughness={0.26}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh position={[0, 0.00072, 0]} castShadow={castShadow}>
            <cylinderGeometry
              args={[tabW * 0.17, tabW * 0.18, 0.00076, 18]}
            />
            <meshStandardMaterial
              color="#e2e8f0"
              metalness={0.95}
              roughness={0.2}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          {/* Phillips cross-slot detail on screw top */}
          <mesh position={[0, 0.00112, 0]}>
            <boxGeometry args={[tabW * 0.22, 0.00012, tabW * 0.045]} />
            <meshStandardMaterial
              color="#334155"
              roughness={0.8}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh position={[0, 0.00112, 0]}>
            <boxGeometry args={[tabW * 0.045, 0.00012, tabW * 0.22]} />
            <meshStandardMaterial
              color="#334155"
              roughness={0.8}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>

        {/* Molded black epoxy TO-220 package body (+X end) */}
        <RoundedBox
          args={[pkgL, pkgH, pkgW]}
          position={[pkgCenterX, hsTopY + pkgH * 0.5, 0]}
          radius={Math.min(0.00038, pkgH * 0.12)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#151a22"
            metalness={0.1}
            roughness={0.46}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* Laser-etched "L7805CV / +5V 1.0A" marking on top of TO-220 */}
        {to220Tex && (
          <mesh
            position={[pkgCenterX, hsTopY + pkgH + 0.00005, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[pkgL * 0.9, pkgW * 0.9]} />
            <meshStandardMaterial
              map={to220Tex}
              transparent
              opacity={preview ? 0.45 : 0.94}
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* 3 formed tinned leads (1: IN, 2: GND, 3: OUT) bending down into plated PCB pads */}
        {([-1, 0, 1] as const).map((pinIdx) => {
          const z = pinIdx * (pkgW * 0.27);
          const leadStartX = pkgCenterX + pkgL * 0.5;
          const leadLandX = leadStartX + l * 0.044;
          const leadTopY = hsTopY + tabH * 0.85;
          const dropH = Math.max(0.001, leadTopY - boardTopY);

          return (
            <group key={`to220-lead-${pinIdx}`} position={[0, 0, z]}>
              {/* Horizontal shoulder exiting TO-220 */}
              <mesh position={[leadStartX + l * 0.022, leadTopY, 0]}>
                <boxGeometry args={[l * 0.048, 0.00038, 0.00062]} />
                <meshStandardMaterial
                  color="#d5dbe3"
                  metalness={0.94}
                  roughness={0.2}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
              {/* Vertical formed leg down to PCB */}
              <mesh position={[leadLandX, boardTopY + dropH * 0.5, 0]}>
                <boxGeometry args={[0.00042, dropH, 0.00056]} />
                <meshStandardMaterial
                  color="#d5dbe3"
                  metalness={0.94}
                  roughness={0.2}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
              {/* Gold PCB through-hole pad ring */}
              <mesh
                position={[leadLandX, boardTopY + 0.00014, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[0.00032, 0.00072, 14]} />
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

      {/* Input (C1) and output (C3) radial electrolytic decoupling capacitors */}
      <RadialElectrolyticCap
        position={[-l * 0.245, boardTopY, w * 0.22]}
        radius={cap1R}
        height={cap1H}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      <RadialElectrolyticCap
        position={[l * 0.25, boardTopY, w * 0.22]}
        radius={cap3R}
        height={cap3H}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />

      {/* 1N4007 reverse-polarity protection diode (D1) on input stage */}
      <group position={[-l * 0.245, boardTopY, -w * 0.24]}>
        {([-1, 1] as const).map((side) => (
          <mesh
            key={`d1-lead-${side}`}
            position={[side * 0.0024, 0.00035, 0]}
          >
            <boxGeometry args={[0.0011, 0.0007, 0.0011]} />
            <meshStandardMaterial
              color="#cbd5e1"
              metalness={0.92}
              roughness={0.24}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))}
        <RoundedBox
          args={[0.0044, 0.0021, 0.0025]}
          position={[0, 0.00105, 0]}
          radius={0.00032}
          smoothness={2}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#171d25"
            metalness={0.08}
            roughness={0.5}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        {/* Silver cathode band facing +X */}
        <mesh position={[0.0014, 0.00214, 0]}>
          <boxGeometry args={[0.00055, 0.00009, 0.00235]} />
          <meshStandardMaterial
            color="#e2e8f0"
            metalness={0.7}
            roughness={0.32}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      </group>

      {/* Datasheet ceramic MLCC bypass caps (C2 0.33uF in, C4 0.1uF out) & LED resistor */}
      {[
        { pos: [-l * 0.245, boardTopY, -w * 0.04] as const, args: [0.0028, 0.00105, 0.00145] as const, body: "#b5854b" },
        { pos: [l * 0.245, boardTopY, -w * 0.04] as const, args: [0.0026, 0.00095, 0.0014] as const, body: "#b5854b" },
        { pos: [l * 0.215, boardTopY, -w * 0.24] as const, args: [0.002, 0.00068, 0.0012] as const, body: "#111827" },
      ].map((smd, idx) => (
        <group key={`smd-${idx}`} position={[smd.pos[0], smd.pos[1], smd.pos[2]]}>
          <mesh position={[0, smd.args[1] * 0.5, 0]}>
            <boxGeometry args={[smd.args[0] * 0.68, smd.args[1], smd.args[2]]} />
            <meshStandardMaterial
              color={smd.body}
              roughness={0.48}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          {([-1, 1] as const).map((side) => (
            <mesh
              key={`smd-end-${side}`}
              position={[side * smd.args[0] * 0.4, smd.args[1] * 0.5, 0]}
            >
              <boxGeometry
                args={[smd.args[0] * 0.2, smd.args[1] * 1.02, smd.args[2] * 1.02]}
              />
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
        </group>
      ))}

      {/* Glowing green 5V PWR SMD LED near +X output */}
      <group position={[l * 0.285, boardTopY, -w * 0.24]}>
        <mesh position={[0, 0.00038, 0]}>
          <boxGeometry args={[0.002, 0.00076, 0.00125]} />
          <meshStandardMaterial
            color="#f8fafc"
            roughness={0.45}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[0, 0.00068, 0]}>
          <boxGeometry args={[0.00115, 0.00046, 0.00105]} />
          <meshStandardMaterial
            color="#22c55e"
            emissive="#4ade80"
            emissiveIntensity={preview ? 0.25 : 0.8}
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