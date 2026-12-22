import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createTerminalLegendTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 128;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, W, H);

  // Subtle divider ticks between the 4 high-current screw cages
  ctx.strokeStyle = "rgba(248, 250, 252, 0.35)";
  ctx.lineWidth = 3;
  for (let i = 1; i < 4; i++) {
    const y = (i / 4) * H;
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(W - 14, y);
    ctx.stroke();
  }

  // Plane rotated [-Math.PI/2, 0, 0]: top=-Z (B+), bottom=+Z (M-)
  const labels = ["B+", "B−", "M+", "M−"] as const;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "900 34px ui-monospace, SFMono-Regular, Menlo, monospace";

  labels.forEach((lbl, idx) => {
    const cy = ((idx + 0.5) / 4) * H;
    ctx.save();
    ctx.translate(W * 0.5, cy);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = idx === 0 ? "#fecaca" : "#f8fafc";
    ctx.fillText(lbl, 0, 0);
    ctx.restore();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createChipLaserTexture(
  line1: string,
  line2: string,
  rotateDeg = 0
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "rgba(226, 232, 240, 0.86)";
  ctx.font = "800 34px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(line1, 0, -22);

  ctx.fillStyle = "rgba(148, 163, 184, 0.82)";
  ctx.font = "700 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(line2, 0, 22);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createBts7960SilkscreenTexture(params: {
  l: number;
  w: number;
  holeX: number;
  holeZ: number;
  holeR: number;
  hdrX: number;
  hdrL: number;
  hdrW: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { l, w, holeX, holeZ, holeR, hdrX, hdrL, hdrW } = params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / l + 0.5) * W;
  const py = (zM: number) => (zM / w + 0.5) * H;

  ctx.clearRect(0, 0, W, H);

  // Subtle perimeter silkscreen border
  ctx.strokeStyle = "rgba(248, 250, 252, 0.44)";
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  // Faint copper-trace routing hints connecting terminals -> BTS7960s -> buffer -> header
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(px(-l * 0.28), py(-w * 0.16));
  ctx.lineTo(px(-l * 0.04), py(-w * 0.19));
  ctx.moveTo(px(-l * 0.28), py(w * 0.16));
  ctx.lineTo(px(-l * 0.04), py(w * 0.19));
  ctx.moveTo(px(l * 0.14), py(0));
  ctx.lineTo(px(hdrX - hdrL * 0.6), py(0));
  ctx.stroke();

  // Module branding down center-left spine between C1 and C2
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(248, 250, 252, 0.94)";
  ctx.font = "900 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("BTS7960", px(-l * 0.145), py(-w * 0.042));

  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(254, 226, 226, 0.88)";
  ctx.fillText("IBT-2 • 43A", px(-l * 0.145), py(w * 0.012));

  // Component designators in clear zones
  ctx.fillStyle = "rgba(248, 250, 252, 0.82)";
  ctx.font = "700 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("C1", px(-l * 0.18), py(-w * 0.458));
  ctx.fillText("C2", px(-l * 0.18), py(w * 0.458));
  ctx.fillText("U1", px(l * 0.045), py(-w * 0.362));
  ctx.fillText("U2", px(l * 0.045), py(w * 0.362));
  ctx.fillText("U3", px(l * 0.225), py(-w * 0.232));
  ctx.fillText("PWR", px(-l * 0.135), py(w * 0.135));

  // Logic header pinout legends flanking the 2×4 (+X) header
  ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
  ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("J2 LOGIC", px(hdrX), py(-(hdrW * 0.5 + w * 0.055)));
  ctx.fillText("RPWM/LPWM", px(hdrX), py(hdrW * 0.5 + w * 0.052));
  ctx.fillText("EN • IS • 5V", px(hdrX), py(hdrW * 0.5 + w * 0.095));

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

function BulkElectrolyticCap({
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
  const seatH = height * 0.05;
  const bodyH = height * 0.95;

  return (
    <group position={position}>
      {/* Thin dark phenolic seating ring flush on PCB */}
      <mesh position={[0, seatH * 0.5, 0]}>
        <cylinderGeometry args={[radius * 0.96, radius, seatH, 24]} />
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
        <cylinderGeometry args={[radius, radius, bodyH, 26]} />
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
      <mesh position={[0, seatH + bodyH * 0.11, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius * 0.99, radius * 0.036, 6, 24]} />
        <meshStandardMaterial
          color="#0f172a"
          roughness={0.62}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* White negative (−) polarity stripe facing +X */}
      <mesh position={[radius * 0.88, seatH + bodyH * 0.5, 0]}>
        <boxGeometry args={[radius * 0.28, bodyH * 0.88, radius * 0.44]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.48}
          transparent={preview}
          opacity={preview ? 0.48 : 0.92}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Brushed aluminum K-vent top cap */}
      <mesh position={[0, height - 0.00018, 0]}>
        <cylinderGeometry args={[radius * 0.84, radius * 0.84, 0.00042, 24]} />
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
        <boxGeometry args={[radius * 1.16, 0.00008, 0.00018]} />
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
        <boxGeometry args={[0.00018, 0.00008, radius * 1.16]} />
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

function Bts7960Package({
  position,
  tabOutwardSign,
  bodyL,
  bodyW,
  bodyH,
  chipTex,
  preview,
  opacity,
  depthWrite,
  castShadow,
  receiveShadow,
  emissive,
  selected,
}: {
  position: [number, number, number];
  tabOutwardSign: 1 | -1;
  bodyL: number;
  bodyW: number;
  bodyH: number;
  chipTex: THREE.CanvasTexture | null;
  preview: boolean;
  opacity: number;
  depthWrite: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  emissive: string;
  selected: boolean;
}) {
  const leadSign = -tabOutwardSign as 1 | -1;

  return (
    <group position={position}>
      {/* Gold thermal copper pour landing pad with flanking stitching vias */}
      <mesh position={[0, 0.00008, tabOutwardSign * bodyW * 0.22]}>
        <boxGeometry args={[bodyL * 1.24, 0.00016, bodyW * 1.06]} />
        <meshStandardMaterial
          color="#b89844"
          metalness={0.8}
          roughness={0.32}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      {([-1, 1] as const).map((sx) =>
        ([0.1, 0.42] as const).map((zRatio, idx) => (
          <group
            key={`th-via-${sx}-${idx}`}
            position={[
              sx * (bodyL * 0.56),
              0.00017,
              tabOutwardSign * bodyW * zRatio,
            ]}
          >
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.00022, 0.00046, 12]} />
              <meshStandardMaterial
                color="#d8b24c"
                metalness={0.9}
                roughness={0.26}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.00001, 0]}>
              <circleGeometry args={[0.00022, 10]} />
              <meshStandardMaterial
                color="#171d24"
                roughness={0.9}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        ))
      )}

      {/* Exposed tinned copper drain/VS heatsink tab */}
      <mesh position={[0, 0.00042, tabOutwardSign * (bodyW * 0.58)]}>
        <boxGeometry args={[bodyL * 0.9, 0.00084, bodyW * 0.28]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.94}
          roughness={0.2}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Molded black TO-263-7 epoxy package */}
      <RoundedBox
        args={[bodyL, bodyH, bodyW]}
        position={[0, bodyH * 0.5, 0]}
        radius={Math.min(0.00042, bodyH * 0.12)}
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

      {/* Laser-etched BTS7960B marking */}
      {chipTex && (
        <mesh
          position={[0, bodyH + 0.00005, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[bodyL * 0.9, bodyW * 0.9]} />
          <meshStandardMaterial
            map={chipTex}
            transparent
            opacity={preview ? 0.45 : 0.94}
            roughness={0.54}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Pin-1 laser dot */}
      <mesh
        position={[-bodyL * 0.34, bodyH + 0.00006, leadSign * bodyW * 0.32]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <circleGeometry args={[0.00042, 12]} />
        <meshStandardMaterial
          color="#94a3b8"
          roughness={0.6}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* 7 silver gull-wing leads exiting toward centerline */}
      {([-3, -2, -1, 0, 1, 2, 3] as const).map((i) => (
        <group
          key={`bts-lead-${i}`}
          position={[i * (bodyL * 0.125), 0, leadSign * bodyW * 0.5]}
        >
          <mesh
            position={[0, 0.00058, leadSign * 0.00052]}
            rotation={[leadSign * 0.58, 0, 0]}
          >
            <boxGeometry args={[bodyL * 0.072, 0.00032, 0.00125]} />
            <meshStandardMaterial
              color="#d5dbe3"
              metalness={0.94}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh position={[0, 0.00018, leadSign * 0.00118]}>
            <boxGeometry args={[bodyL * 0.078, 0.00028, 0.00095]} />
            <meshStandardMaterial
              color="#d5dbe3"
              metalness={0.94}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Bts7960HbridgeGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.024, size[0]); // 0.050 m (-X = B+/B-/M+/M- screw block, +X = 2×4 logic header)
  const h = Math.max(0.02, size[1]); // 0.043 m
  const w = Math.max(0.024, size[2]); // 0.050 m

  const bottomY = -h * 0.5;

  // Extruded silver aluminum underside heatsink spanning bottomY -> hsTopY
  const hsH = h * 0.56;
  const hsL = l * 0.96;
  const hsW = w * 0.96;
  const hsBaseH = hsH * 0.22;
  const hsFinH = hsH - hsBaseH;
  const hsFinCenterY = bottomY + hsFinH * 0.5;
  const hsBaseCenterY = bottomY + hsFinH + hsBaseH * 0.5;
  const hsTopY = bottomY + hsH;

  // Silicone thermal gap pad between heatsink top slab and PCB underside
  const padH = Math.max(0.0005, h * 0.015);
  const padCenterY = hsTopY + padH * 0.5;
  const boardBottomY = hsTopY + padH;

  // FR-4 PCB substrate resting atop the thermal pad
  const pcbH = Math.min(0.0022, Math.max(0.0014, h * 0.042));
  const boardTopY = boardBottomY + pcbH;
  const maxTopCompH = Math.max(0.005, h * 0.5 - boardTopY);
  const bevelT = Math.min(0.00018, pcbH * 0.12);
  const bevelS = Math.min(0.00028, Math.min(l, w) * 0.008);
  const cornerR = Math.min(0.003, Math.min(l, w) * 0.06);

  // 4 symmetric corner M3 mounting holes & screws clamping PCB into heatsink bosses
  const holeX = l * 0.42;
  const holeZ = w * 0.42;
  const holeR = Math.min(0.00165, Math.min(l, w) * 0.036);
  const holeRingOuterR = holeR * 1.56;

  // 4-position green high-current screw terminal block (-X edge: B+, B-, M+, M-)
  const termL = l * 0.21;
  const termW = w * 0.58;
  const termH = Math.min(0.014, maxTopCompH * 0.84);
  const termPitch = termW / 4;
  const termX = -l * 0.5 + termL * 0.5 + l * 0.014;

  // Dual standing bulk electrolytic capacitors (C1, C2)
  const capR = Math.min(l * 0.078, w * 0.078);
  const capH = Math.min(0.0145, maxTopCompH * 0.88);
  const capX = -l * 0.18;
  const capZ = w * 0.34;

  // Twin BTS7960B TO-263-7 half-bridge MOSFET ICs (U1, U2)
  const icL = l * 0.172;
  const icW = w * 0.165;
  const icH = Math.min(0.0044, maxTopCompH * 0.3);
  const icX = l * 0.045;
  const icZ = w * 0.19;

  // 74HC244D SOIC-20 octal buffer IC (U3)
  const bufL = l * 0.11;
  const bufW = w * 0.25;
  const bufH = Math.min(0.0024, maxTopCompH * 0.18);
  const bufX = l * 0.225;

  // 2×4 (8-pin) black 2.54 mm male logic control header (J2, +X edge)
  const hdrPitch = Math.min(0.00254, w * 0.06);
  const hdrL = hdrPitch * 2.1;
  const hdrW = hdrPitch * 4.1;
  const hdrBaseH = Math.min(0.0025, maxTopCompH * 0.2);
  const hdrPinH = Math.min(0.006, maxTopCompH * 0.42);
  const hdrX = l * 0.37;

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Extruded FR-4 PCB with 4 real cut-through M3 holes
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
      curveSegments: 16,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bevelT, 0);
    return geo;
  }, [bevelS, bevelT, cornerR, holeR, holeX, holeZ, l, pcbH, w]);
  useDeferredDispose(pcbGeo);

  const silkscreenTex = useMemo(
    () =>
      createBts7960SilkscreenTexture({
        l,
        w,
        holeX,
        holeZ,
        holeR,
        hdrX,
        hdrL,
        hdrW,
      }),
    [hdrL, hdrW, hdrX, holeR, holeX, holeZ, l, w]
  );
  const termLegendTex = useMemo(() => createTerminalLegendTexture(), []);
  const btsTex = useMemo(
    () => createChipLaserTexture("BTS7960", "43A • HB"),
    []
  );
  const bufTex = useMemo(
    () => createChipLaserTexture("74HC244", "BUFFER", -90),
    []
  );
  useDeferredDispose(silkscreenTex);
  useDeferredDispose(termLegendTex);
  useDeferredDispose(btsTex);
  useDeferredDispose(bufTex);

  const finCount = 9;
  const finThick = (hsW / (finCount * 2 - 1)) * 0.9;
  const finPitch = (hsW - finThick) / (finCount - 1);

  return (
    <group>
      {/* ─── Underside Extruded Silver Aluminum Heatsink (bottomY -> hsTopY) ── */}
      <group>
        {/* Solid top thermal spreader slab flush under thermal pad */}
        <RoundedBox
          args={[hsL, hsBaseH, hsW]}
          position={[0, hsBaseCenterY, 0]}
          radius={Math.min(0.001, hsBaseH * 0.2)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#a9b4c2"
            metalness={0.86}
            roughness={0.28}
            emissive={emissive}
            emissiveIntensity={selected ? 0.1 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* 9 longitudinal cooling fins descending flush to y = -h/2 */}
        {Array.from({ length: finCount }, (_, i) => {
          const z = -hsW * 0.5 + finThick * 0.5 + i * finPitch;
          return (
            <mesh
              key={`hs-fin-${i}`}
              position={[0, hsFinCenterY, z]}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            >
              <boxGeometry args={[hsL, hsFinH, finThick]} />
              <meshStandardMaterial
                color="#9aa6b5"
                metalness={0.88}
                roughness={0.3}
                emissive={emissive}
                emissiveIntensity={selected ? 0.1 : 0}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          );
        })}

        {/* 4 solid corner mounting columns anchoring the corner M3 screws */}
        {([-1, 1] as const).flatMap((sx) =>
          ([-1, 1] as const).map((sz) => (
            <mesh
              key={`hs-boss-${sx}-${sz}`}
              position={[sx * holeX, hsFinCenterY, sz * holeZ]}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            >
              <cylinderGeometry
                args={[holeR * 2.05, holeR * 2.05, hsFinH, 16]}
              />
              <meshStandardMaterial
                color="#94a3b8"
                metalness={0.86}
                roughness={0.28}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          ))
        )}
      </group>

      {/* Sky-blue silicone thermal gap pad peeking cleanly between heatsink and PCB */}
      <mesh position={[0, padCenterY, 0]} receiveShadow={receiveShadow}>
        <boxGeometry args={[l * 0.88, padH, w * 0.88]} />
        <meshStandardMaterial
          color="#38bdf8"
          metalness={0.04}
          roughness={0.78}
          transparent={preview}
          opacity={preview ? 0.35 : 0.96}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* ─── FR-4 PCB Substrate & Silkscreen ───────────────────────────────── */}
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

      {/* 4 corner ENIG gold annular rings + stainless pan-head Phillips clamping screws */}
      {([-1, 1] as const).flatMap((sx) =>
        ([-1, 1] as const).map((sz) => (
          <group
            key={`corner-screw-${sx}-${sz}`}
            position={[sx * holeX, 0, sz * holeZ]}
          >
            <mesh
              position={[0, boardTopY + 0.00014, 0]}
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
            {/* Stainless flat washer + pan-head screw clamping PCB onto heatsink */}
            <mesh position={[0, boardTopY + 0.00028, 0]}>
              <cylinderGeometry
                args={[holeR * 1.48, holeR * 1.48, 0.00032, 18]}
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
            <mesh
              position={[0, boardTopY + 0.0009, 0]}
              castShadow={castShadow}
            >
              <cylinderGeometry
                args={[holeR * 1.15, holeR * 1.22, 0.001, 18]}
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
            <mesh position={[0, boardTopY + 0.00142, 0]}>
              <boxGeometry args={[holeR * 1.35, 0.00014, holeR * 0.28]} />
              <meshStandardMaterial
                color="#334155"
                roughness={0.82}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh position={[0, boardTopY + 0.00142, 0]}>
              <boxGeometry args={[holeR * 0.28, 0.00014, holeR * 1.35]} />
              <meshStandardMaterial
                color="#334155"
                roughness={0.82}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        ))
      )}

      {/* ─── 4-Position High-Current Screw Terminal Block (-X: B+, B−, M+, M−) ── */}
      <group position={[termX, boardTopY, 0]}>
        <RoundedBox
          args={[termL, termH, termW]}
          position={[0, termH * 0.5, 0]}
          radius={Math.min(0.0008, termL * 0.08)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#15803d"
            metalness={0.05}
            roughness={0.44}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* Top molded legend strip ("B+ | B− | M+ | M−") */}
        {termLegendTex && (
          <mesh
            position={[termL * 0.27, termH + 0.00008, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[termL * 0.36, termW * 0.96]} />
            <meshStandardMaterial
              map={termLegendTex}
              transparent
              opacity={preview ? 0.45 : 0.96}
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* 4 wire-entry mouths, rising brass clamps & recessed slotted screws */}
        {[0, 1, 2, 3].map((idx) => {
          const z = (idx - 1.5) * termPitch;
          const wellR = Math.min(termL * 0.2, termPitch * 0.33);
          const mouthW = termPitch * 0.68;
          const mouthH = termH * 0.46;
          return (
            <group key={`term-pole-${idx}`} position={[0, 0, z]}>
              {/* Dark wire-entry pocket facing -X */}
              <mesh
                position={[-(termL * 0.5 + 0.00004), termH * 0.38, 0]}
              >
                <boxGeometry args={[0.00028, mouthH, mouthW]} />
                <meshStandardMaterial
                  color="#0f172a"
                  roughness={0.94}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
              {/* Brass rising-clamp cage inside wire mouth */}
              <mesh position={[-(termL * 0.44), termH * 0.34, 0]}>
                <boxGeometry
                  args={[termL * 0.16, mouthH * 0.64, mouthW * 0.78]}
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
              {/* Top circular clamp-screw well offset toward -X */}
              <mesh
                position={[-termL * 0.16, termH + 0.00005, 0]}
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
              {/* Slotted nickel clamp screw head */}
              <mesh position={[-termL * 0.16, termH - 0.0004, 0]}>
                <cylinderGeometry
                  args={[wellR * 0.84, wellR * 0.84, 0.00085, 16]}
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
              <mesh position={[-termL * 0.16, termH + 0.00006, 0]}>
                <boxGeometry
                  args={[wellR * 1.48, 0.00014, wellR * 0.24]}
                />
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

      {/* ─── Dual Bulk Electrolytic Filter Capacitors (C1, C2) ─────────────── */}
      <BulkElectrolyticCap
        position={[capX, boardTopY, -capZ]}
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
      <BulkElectrolyticCap
        position={[capX, boardTopY, capZ]}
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

      {/* ─── Twin BTS7960B (TO-263-7) Power Half-Bridge ICs (U1, U2) ──────── */}
      <Bts7960Package
        position={[icX, boardTopY, -icZ]}
        tabOutwardSign={-1}
        bodyL={icL}
        bodyW={icW}
        bodyH={icH}
        chipTex={btsTex}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      <Bts7960Package
        position={[icX, boardTopY, icZ]}
        tabOutwardSign={1}
        bodyL={icL}
        bodyW={icW}
        bodyH={icH}
        chipTex={btsTex}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />

      {/* ─── 74HC244D Octal Buffer IC (U3, SOIC-20, 20 fine leads) ─────────── */}
      <group position={[bufX, boardTopY, 0]}>
        <RoundedBox
          args={[bufL, bufH, bufW]}
          position={[0, bufH * 0.5, 0]}
          radius={Math.min(0.00028, bufH * 0.14)}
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
        {bufTex && (
          <mesh
            position={[0, bufH + 0.00004, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[bufL * 0.88, bufW * 0.88]} />
            <meshStandardMaterial
              map={bufTex}
              transparent
              opacity={preview ? 0.45 : 0.92}
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}
        {/* Pin-1 dot */}
        <mesh
          position={[-bufL * 0.3, bufH + 0.00005, -bufW * 0.38]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[0.00036, 12]} />
          <meshStandardMaterial
            color="#94a3b8"
            roughness={0.6}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {/* 20 silver gull-wing leads (10 on -X, 10 on +X) */}
        {([-1, 1] as const).map((xSide) =>
          Array.from({ length: 10 }, (_, i) => (
            <mesh
              key={`buf-lead-${xSide}-${i}`}
              position={[
                xSide * (bufL * 0.5 + 0.00048),
                0.00024,
                (i - 4.5) * (bufW * 0.09),
              ]}
            >
              <boxGeometry args={[0.00098, 0.00028, 0.00042]} />
              <meshStandardMaterial
                color="#d5dbe3"
                metalness={0.94}
                roughness={0.22}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          ))
        )}
      </group>

      {/* SMD pull-down resistors, decoupling caps & glowing red PWR indicator LED */}
      {[
        { pos: [bufX, -w * 0.17] as const, body: "#111827", args: [0.0022, 0.00072, 0.0012] as const },
        { pos: [bufX, w * 0.17] as const, body: "#111827", args: [0.0022, 0.00072, 0.0012] as const },
        { pos: [icX - l * 0.125, -w * 0.045] as const, body: "#b5854b", args: [0.0024, 0.0009, 0.0014] as const },
        { pos: [icX - l * 0.125, w * 0.045] as const, body: "#b5854b", args: [0.0024, 0.0009, 0.0014] as const },
        { pos: [-l * 0.18, w * 0.088] as const, body: "#111827", args: [0.002, 0.00068, 0.0011] as const },
      ].map((smd, idx) => (
        <group
          key={`smd-${idx}`}
          position={[smd.pos[0], boardTopY, smd.pos[1]]}
        >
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
          {([-1, 1] as const).map((s) => (
            <mesh
              key={`smd-end-${s}`}
              position={[s * smd.args[0] * 0.4, smd.args[1] * 0.5, 0]}
            >
              <boxGeometry
                args={[
                  smd.args[0] * 0.2,
                  smd.args[1] * 1.02,
                  smd.args[2] * 1.02,
                ]}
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

      {/* Glowing red SMD PWR indicator LED */}
      <group position={[-l * 0.135, boardTopY, w * 0.088]}>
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

      {/* ─── 2×4 (8-Pin) Male 2.54 mm Logic Header (J2, +X edge) ──────────── */}
      <group position={[hdrX, boardTopY, 0]}>
        <RoundedBox
          args={[hdrL, hdrBaseH, hdrW]}
          position={[0, hdrBaseH * 0.5, 0]}
          radius={0.00024}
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
        {([-0.5, 0.5] as const).map((col) =>
          ([-1.5, -0.5, 0.5, 1.5] as const).map((row) => (
            <mesh
              key={`j2-${col}-${row}`}
              position={[
                col * hdrPitch,
                hdrBaseH + hdrPinH * 0.5,
                row * hdrPitch,
              ]}
              castShadow={castShadow}
            >
              <boxGeometry args={[0.00064, hdrPinH, 0.00064]} />
              <meshStandardMaterial
                color="#e0b83e"
                metalness={0.94}
                roughness={0.2}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          ))
        )}
      </group>
    </group>
  );
}