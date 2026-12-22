import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createMiniUsbShape(
  width: number,
  height: number,
  inset = 0
): THREE.Shape {
  const hw = Math.max(0.001, width * 0.5 - inset);
  const hh = Math.max(0.0008, height * 0.5 - inset);
  const lowerHw = hw * 0.72;
  const shoulderY = hh * 0.14;
  const corner = Math.min(hh * 0.18, hw * 0.09);

  const s = new THREE.Shape();
  s.moveTo(-lowerHw + corner, -hh);
  s.lineTo(lowerHw - corner, -hh);
  s.quadraticCurveTo(lowerHw, -hh, lowerHw, -hh + corner);
  s.lineTo(lowerHw, -hh * 0.25);
  s.lineTo(hw, shoulderY);
  s.lineTo(hw, hh - corner);
  s.quadraticCurveTo(hw, hh, hw - corner, hh);
  s.lineTo(-hw + corner, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - corner);
  s.lineTo(-hw, shoulderY);
  s.lineTo(-lowerHw, -hh * 0.25);
  s.lineTo(-lowerHw, -hh + corner);
  s.quadraticCurveTo(-lowerHw, -hh, -lowerHw + corner, -hh);
  return s;
}

function addRoundedSlotHole(
  shape: THREE.Shape,
  cx: number,
  cy: number,
  slotW: number,
  slotLen: number
) {
  const hw = slotW * 0.5;
  const hh = slotLen * 0.5;
  const r = Math.min(hw, hh * 0.45);
  const hole = new THREE.Path();
  // Clockwise hole winding for Three.js Shape.holes
  hole.moveTo(cx - hw + r, cy - hh);
  hole.quadraticCurveTo(cx - hw, cy - hh, cx - hw, cy - hh + r);
  hole.lineTo(cx - hw, cy + hh - r);
  hole.quadraticCurveTo(cx - hw, cy + hh, cx - hw + r, cy + hh);
  hole.lineTo(cx + hw - r, cy + hh);
  hole.quadraticCurveTo(cx + hw, cy + hh, cx + hw, cy + hh - r);
  hole.lineTo(cx + hw, cy - hh + r);
  hole.quadraticCurveTo(cx + hw, cy - hh, cx + hw - r, cy - hh);
  hole.closePath();
  shape.holes.push(hole);
}

function createQfpLaserTexture(
  line1: string,
  line2: string,
  sub: string
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "rgba(226, 232, 240, 0.88)";
  ctx.font = "800 32px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(line1, size * 0.5, size * 0.36);

  ctx.font = "700 28px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(203, 213, 225, 0.84)";
  ctx.fillText(line2, size * 0.5, size * 0.54);

  ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(148, 163, 184, 0.78)";
  ctx.fillText(sub, size * 0.5, size * 0.72);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createNucleoSilkscreenTexture(params: {
  l: number;
  w: number;
  slotX: number;
  slotW: number;
  slotLen: number;
  slotCenterZ: number;
  holeXs: readonly [number, number];
  holeZ: number;
  holeR: number;
  morphoCenterX: number;
  morphoZ: number;
  arduinoZ: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 1024;
  const H = 874;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const {
    l,
    w,
    slotX,
    slotW,
    slotLen,
    slotCenterZ,
    holeXs,
    holeZ,
    holeR,
    morphoCenterX,
    morphoZ,
    arduinoZ,
  } = params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / l + 0.5) * W;
  const py = (zM: number) => (zM / w + 0.5) * H;

  ctx.clearRect(0, 0, W, H);

  // Subtle dark-slate perimeter frame (authentic matte-white Nucleo look)
  ctx.strokeStyle = "rgba(30, 41, 59, 0.35)";
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  // Dashed breakaway perforation line along slotX
  ctx.save();
  ctx.strokeStyle = "rgba(30, 41, 59, 0.65)";
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(px(slotX), py(-w * 0.48));
  ctx.lineTo(px(slotX), py(w * 0.48));
  ctx.stroke();
  ctx.restore();

  // Subtle copper-tone trace lines routed beneath white soldermask
  ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(px(l * 0.16), py(-w * 0.08));
  ctx.lineTo(px(l * 0.16), py(-arduinoZ + w * 0.04));
  ctx.moveTo(px(l * 0.16), py(w * 0.08));
  ctx.lineTo(px(l * 0.16), py(arduinoZ - w * 0.04));
  ctx.moveTo(px(l * 0.09), py(0));
  ctx.lineTo(px(l * 0.01), py(0));
  ctx.stroke();

  // ST-LINK/V2-1 badge rotated along the snap-off tab
  ctx.save();
  ctx.translate(px(-l * 0.275), py(-w * 0.02));
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
  ctx.font = "800 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("ST-LINK/V2-1", 0, 0);
  ctx.restore();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 15px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("CN1", px(-l * 0.425), py(w * 0.095));
  ctx.fillText("CN2", px(-l * 0.345), py(-w * 0.24));
  ctx.fillText("CN4 SWD", px(-l * 0.365), py(w * 0.255));
  ctx.fillText("X1", px(-l * 0.39), py(-w * 0.21));
  ctx.fillText("LD1", px(-l * 0.445), py(-w * 0.155));
  ctx.fillText("LD3", px(-l * 0.3), py(-w * 0.195));

  // Main Nucleo-64 branding near +X edge between header banks
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 32px system-ui, -apple-system, sans-serif";
  ctx.fillText("NUCLEO", px(l * 0.39), py(0));

  ctx.fillStyle = "#1e3a8a";
  ctx.fillRect(px(l * 0.39) - 56, py(-w * 0.058) - 13, 112, 26);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "800 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("F401RE", px(l * 0.39), py(-w * 0.058) + 0.5);

  ctx.fillStyle = "rgba(30, 41, 59, 0.8)";
  ctx.font = "700 15px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("MB1136", px(l * 0.39), py(w * 0.058));
  ctx.fillText("ST • 3.3V", px(l * 0.39), py(w * 0.095));

  // Button, LED, MCU & jumper legends
  ctx.fillStyle = "#1d4ed8";
  ctx.font = "800 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("B1 USER", px(-l * 0.098), py(-w * 0.228));

  ctx.fillStyle = "#0f172a";
  ctx.fillText("B2 RESET", px(-l * 0.098), py(w * 0.228));

  ctx.font = "700 15px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("LD2", px(-l * 0.012), py(-w * 0.225));
  ctx.fillText("JP5 IDD", px(l * 0.09), py(w * 0.195));
  ctx.fillText("U5", px(l * 0.16), py(-w * 0.115));

  // Header designations along Morpho & Arduino rails
  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  ctx.font = "800 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("CN7 (MORPHO)", px(morphoCenterX), py(-morphoZ + w * 0.052));
  ctx.fillText("CN10 (MORPHO)", px(morphoCenterX), py(morphoZ - w * 0.052));
  ctx.font = "700 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("CN5 • D15–D8", px(-l * 0.03), py(-arduinoZ + w * 0.034));
  ctx.fillText("CN9 • D7–D0", px(l * 0.27), py(-arduinoZ + w * 0.034));
  ctx.fillText("CN6 • POWER", px(l * 0.045), py(arduinoZ - w * 0.034));
  ctx.fillText("CN8 • A0–A5", px(l * 0.3), py(arduinoZ - w * 0.034));

  // Subtle decorative ST logo block in clear mid-right zone
  ctx.fillStyle = "#0f172a";
  ctx.font = "italic 900 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("ST", px(l * 0.27), py(0));

  // Punch transparent cutouts over all 4 M3 holes & both breakaway milling slots
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";

  for (const hx of holeXs) {
    for (const sz of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(
        px(hx),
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

  for (const sz of [-1, 1] as const) {
    const sx = px(slotX - slotW * 0.52);
    const sy = py(sz * slotCenterZ - slotLen * 0.52);
    ctx.fillRect(
      sx,
      sy,
      ((slotW * 1.04) / l) * W,
      ((slotLen * 1.04) / w) * H
    );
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

function ArduinoFemaleHeader({
  position,
  pinCount,
  pitch,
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
  pinCount: number;
  pitch: number;
  height: number;
  preview: boolean;
  opacity: number;
  depthWrite: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  emissive: string;
  selected: boolean;
}) {
  const stripL = pinCount * pitch;
  const stripW = pitch * 0.96;
  const holeS = pitch * 0.42;

  return (
    <group position={position}>
      <RoundedBox
        args={[stripL, height, stripW]}
        position={[0, height * 0.5, 0]}
        radius={Math.min(0.00022, stripW * 0.08)}
        smoothness={2}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#171b22"
          metalness={0.08}
          roughness={0.58}
          emissive={emissive}
          emissiveIntensity={selected ? 0.1 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>
      {/* Individual recessed socket wells along the top face */}
      {Array.from({ length: pinCount }, (_, i) => {
        const pxPos = (i - (pinCount - 1) * 0.5) * pitch;
        return (
          <mesh key={`sock-${i}`} position={[pxPos, height + 0.00004, 0]}>
            <boxGeometry args={[holeS, 0.00012, holeS]} />
            <meshStandardMaterial
              color="#07090d"
              roughness={0.95}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function MorphoDoubleRowHeader({
  position,
  cols,
  pitch,
  baseH,
  pinH,
  preview,
  opacity,
  depthWrite,
  castShadow,
  receiveShadow,
  emissive,
  selected,
}: {
  position: [number, number, number];
  cols: number;
  pitch: number;
  baseH: number;
  pinH: number;
  preview: boolean;
  opacity: number;
  depthWrite: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  emissive: string;
  selected: boolean;
}) {
  const stripL = cols * pitch;
  const stripW = pitch * 1.98;
  const pinT = Math.max(0.00055, pitch * 0.25);

  return (
    <group position={position}>
      <RoundedBox
        args={[stripL, baseH, stripW]}
        position={[0, baseH * 0.5, 0]}
        radius={Math.min(0.00024, stripW * 0.05)}
        smoothness={2}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#171b22"
          metalness={0.08}
          roughness={0.62}
          emissive={emissive}
          emissiveIntensity={selected ? 0.1 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>
      {/* 2 × 19 gold-plated square male pins */}
      {Array.from({ length: cols }, (_, c) => {
        const x = (c - (cols - 1) * 0.5) * pitch;
        return ([-0.5, 0.5] as const).map((r) => (
          <mesh
            key={`mpin-${c}-${r}`}
            position={[x, baseH + pinH * 0.5, r * pitch]}
            castShadow={castShadow}
          >
            <boxGeometry args={[pinT, pinH, pinT]} />
            <meshStandardMaterial
              color="#d8b24c"
              metalness={0.92}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ));
      })}
    </group>
  );
}

export function Stm32NucleoGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.03, size[0]); // 0.082 m (-X = ST-LINK edge, +X = bottom MCU edge)
  const h = Math.max(0.008, size[1]); // 0.016 m
  const w = Math.max(0.025, size[2]); // 0.070 m (across twin Morpho headers)

  // Matte-white MB1136 FR-4 PCB seated flush at y = -h/2
  const pcbH = Math.min(0.0018, Math.max(0.0012, h * 0.1));
  const boardBottomY = -h * 0.5;
  const boardTopY = boardBottomY + pcbH;
  const maxCompH = Math.max(0.006, h - pcbH);
  const bevelT = Math.min(0.00014, pcbH * 0.1);
  const bevelS = Math.min(0.00022, Math.min(l, w) * 0.005);
  const cornerR = Math.min(0.0018, Math.min(l, w) * 0.028);

  // Breakaway milling slots separating ST-LINK/V2-1 tab (-X) from main board (+X)
  const slotX = -l * 0.244; // -20.0 mm @ 82 mm
  const slotW = Math.max(0.001, l * 0.017);
  const slotLen = w * 0.27;
  const slotCenterZ = w * 0.25;

  // 4 corner M3 mounting holes positioned cleanly outside header rows
  const holeXs = [-l * 0.449, l * 0.454] as const;
  const holeZ = w * 0.436;
  const holeR = Math.min(0.00155, Math.min(l, w) * 0.023);
  const holeRingOuterR = holeR * 1.48;

  // ST morpho (2×19 male pins) & Arduino Uno V3 female sockets (2.54 mm pitch @ 82 mm)
  const hdrPitch = l * 0.03098;
  const morphoCenterX = l * 0.104;
  const morphoZ = w * 0.435;
  const arduinoZ = w * 0.346;

  const morphoBaseH = Math.min(0.0025, maxCompH * 0.2);
  const morphoPinH = Math.min(0.006, maxCompH * 0.46);
  const arduinoHdrH = Math.min(0.0085, maxCompH * 0.64);

  // Mini-USB Type-B receptacle (CN1) centered on -X ST-LINK edge
  const usbDepth = l * 0.112;
  const usbW = w * 0.11;
  const usbH = Math.min(0.0039, maxCompH * 0.32);
  const usbWallT = Math.min(0.0004, usbH * 0.11);
  const usbBackT = Math.max(0.0008, usbDepth * 0.14);

  // QFP chips: U2 (ST-LINK F103) and U5 (Main F401RET6)
  const u2S = Math.min(l * 0.076, w * 0.09);
  const u2H = Math.min(0.0013, maxCompH * 0.11);
  const u5S = Math.min(l * 0.122, w * 0.143);
  const u5H = Math.min(0.00145, maxCompH * 0.12);

  // Pushbuttons: B1 USER (blue accent) & B2 RESET (black)
  const btnS = Math.min(l * 0.072, w * 0.084);
  const btnBaseH = Math.min(0.0024, maxCompH * 0.19);
  const btnCapH = Math.min(0.0017, maxCompH * 0.14);
  const userBtnColor = color || "#1d6fe2";

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Extruded matte-white MB1136 PCB with 4 M3 holes & 2 breakaway milling slots
  const pcbGeo = useMemo(() => {
    const hl = l * 0.5 - bevelS;
    const hw = w * 0.5 - bevelS;
    const r = Math.min(cornerR, hl * 0.1, hw * 0.1);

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

    for (const hx of holeXs) {
      for (const sz of [-1, 1] as const) {
        const mh = new THREE.Path();
        mh.absarc(hx, -sz * holeZ, holeR, 0, Math.PI * 2, true);
        shape.holes.push(mh);
      }
    }

    for (const sz of [-1, 1] as const) {
      addRoundedSlotHole(shape, slotX, -sz * slotCenterZ, slotW, slotLen);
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
  }, [
    bevelS,
    bevelT,
    cornerR,
    holeR,
    holeXs,
    holeZ,
    l,
    pcbH,
    slotCenterZ,
    slotLen,
    slotW,
    slotX,
    w,
  ]);
  useDeferredDispose(pcbGeo);

  const miniUsbShellGeo = useMemo(() => {
    const outer = createMiniUsbShape(usbW, usbH, 0);
    const innerPts = createMiniUsbShape(usbW, usbH, usbWallT)
      .getPoints(16)
      .reverse();
    outer.holes.push(new THREE.Path(innerPts));
    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: Math.max(0.001, usbDepth - usbBackT),
      bevelEnabled: false,
      curveSegments: 10,
    });
    geo.rotateY(Math.PI / 2);
    return geo;
  }, [usbBackT, usbDepth, usbH, usbW, usbWallT]);
  useDeferredDispose(miniUsbShellGeo);

  const miniUsbBackGeo = useMemo(() => {
    const shape = createMiniUsbShape(usbW, usbH, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: usbBackT,
      bevelEnabled: false,
      curveSegments: 10,
    });
    geo.rotateY(Math.PI / 2);
    return geo;
  }, [usbBackT, usbH, usbW]);
  useDeferredDispose(miniUsbBackGeo);

  const silkscreenTex = useMemo(
    () =>
      createNucleoSilkscreenTexture({
        l,
        w,
        slotX,
        slotW,
        slotLen,
        slotCenterZ,
        holeXs,
        holeZ,
        holeR,
        morphoCenterX,
        morphoZ,
        arduinoZ,
      }),
    [
      arduinoZ,
      holeR,
      holeXs,
      holeZ,
      l,
      morphoCenterX,
      morphoZ,
      slotCenterZ,
      slotLen,
      slotW,
      slotX,
      w,
    ]
  );
  useDeferredDispose(silkscreenTex);

  const u5Tex = useMemo(
    () => createQfpLaserTexture("STM32", "F401RE", "ARM • LQFP64"),
    []
  );
  const u2Tex = useMemo(
    () => createQfpLaserTexture("STM32", "F103", "ST-LINK"),
    []
  );
  useDeferredDispose(u5Tex);
  useDeferredDispose(u2Tex);

  return (
    <group>
      {/* Matte-white MB1136 PCB resting flush at y = -h/2 */}
      <mesh
        geometry={pcbGeo}
        position={[0, boardBottomY, 0]}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#f1f4f8"
          metalness={0.05}
          roughness={0.36}
          emissive={emissive}
          emissiveIntensity={selected ? 0.14 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Aligned dark-slate silkscreen layer */}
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

      {/* Top & bottom ENIG gold annular rings around the 4 M3 mounting holes */}
      {holeXs.map((hx, xi) =>
        ([-1, 1] as const).map((sz) => (
          <group key={`hole-ring-${xi}-${sz}`} position={[hx, 0, sz * holeZ]}>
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
              position={[0, boardBottomY - 0.00003, 0]}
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

      {/* ─── ST-LINK/V2-1 Snap-Off Debugger Zone (-X) ─────────────────────── */}

      {/* CN1 Hollow stainless-steel Mini-USB Type-B receptacle */}
      <group>
        <mesh
          geometry={miniUsbShellGeo}
          position={[-l * 0.5, boardTopY + usbH * 0.5, 0]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.92}
            roughness={0.26}
            emissive={emissive}
            emissiveIntensity={selected ? 0.1 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh
          geometry={miniUsbBackGeo}
          position={[-l * 0.5 + usbDepth - usbBackT, boardTopY + usbH * 0.5, 0]}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.92}
            roughness={0.28}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh
          position={[
            -l * 0.5 + usbDepth - usbBackT - 0.00012,
            boardTopY + usbH * 0.5,
            0,
          ]}
        >
          <boxGeometry args={[0.00024, usbH - usbWallT * 2.1, usbW * 0.68]} />
          <meshStandardMaterial
            color="#0f172a"
            roughness={0.92}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[-l * 0.5 + usbDepth * 0.5, boardTopY + usbH * 0.44, 0]}>
          <boxGeometry args={[usbDepth * 0.72, usbH * 0.22, usbW * 0.54]} />
          <meshStandardMaterial
            color="#111827"
            roughness={0.7}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {([-2, -1, 0, 1, 2] as const).map((i) => (
          <mesh
            key={`usb-pin-${i}`}
            position={[
              -l * 0.5 + usbDepth * 0.45,
              boardTopY + usbH * 0.56,
              i * (usbW * 0.088),
            ]}
          >
            <boxGeometry args={[usbDepth * 0.52, 0.00014, 0.00032]} />
            <meshStandardMaterial
              color="#d4af37"
              metalness={0.94}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))}
      </group>

      {/* U2: ST-LINK STM32F103CBT6 (LQFP-48) */}
      <group position={[-l * 0.348, boardTopY, w * 0.143]}>
        <RoundedBox
          args={[u2S, u2H, u2S]}
          position={[0, u2H * 0.5, 0]}
          radius={0.00022}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#151a22"
            metalness={0.12}
            roughness={0.44}
            emissive={emissive}
            emissiveIntensity={selected ? 0.12 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        {u2Tex && (
          <mesh position={[0, u2H + 0.00004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[u2S * 0.88, u2S * 0.88]} />
            <meshStandardMaterial
              map={u2Tex}
              transparent
              opacity={preview ? 0.45 : 0.92}
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}
        {([0, 1, 2, 3] as const).map((side) => (
          <group key={`u2-s-${side}`} rotation={[0, side * (Math.PI / 2), 0]}>
            {Array.from({ length: 12 }, (_, pin) => (
              <mesh
                key={`p-${pin}`}
                position={[
                  u2S * 0.5 + 0.00038,
                  0.00024,
                  (pin - 5.5) * (u2S * 0.075),
                ]}
              >
                <boxGeometry args={[0.00085, 0.00024, 0.00024]} />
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
        ))}
      </group>

      {/* X1: 8 MHz metallic crystal oscillator */}
      <RoundedBox
        args={[0.0046, 0.0014, 0.0026]}
        position={[-l * 0.39, boardTopY + 0.0007, -w * 0.165]}
        radius={0.0004}
        smoothness={2}
        castShadow={castShadow}
      >
        <meshStandardMaterial
          color="#d1d5db"
          metalness={0.92}
          roughness={0.22}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* CN2: ST-LINK 2×2 mode jumpers with black shunts */}
      <group position={[-l * 0.348, boardTopY, -w * 0.314]}>
        <RoundedBox
          args={[hdrPitch * 2, morphoBaseH, hdrPitch * 2]}
          position={[0, morphoBaseH * 0.5, 0]}
          radius={0.0002}
          smoothness={2}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#171b22"
            roughness={0.62}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        {([-0.5, 0.5] as const).map((r) => (
          <mesh
            key={`cn2-shunt-${r}`}
            position={[0, morphoBaseH + 0.0025, r * hdrPitch]}
            castShadow={castShadow}
          >
            <boxGeometry args={[hdrPitch * 1.9, 0.0048, hdrPitch * 0.9]} />
            <meshStandardMaterial
              color="#111827"
              roughness={0.5}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))}
      </group>

      {/* CN4: 6-pin SWD debug male header */}
      <group position={[-l * 0.368, boardTopY, w * 0.314]}>
        <RoundedBox
          args={[l * 0.16, morphoBaseH, hdrPitch * 0.95]}
          position={[0, morphoBaseH * 0.5, 0]}
          radius={0.00018}
          smoothness={2}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#171b22"
            roughness={0.62}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        {Array.from({ length: 6 }, (_, i) => (
          <mesh
            key={`swd-${i}`}
            position={[(i - 2.5) * (l * 0.0268), morphoBaseH + morphoPinH * 0.45, 0]}
            castShadow={castShadow}
          >
            <boxGeometry args={[0.00062, morphoPinH * 0.9, 0.00062]} />
            <meshStandardMaterial
              color="#d8b24c"
              metalness={0.92}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))}
      </group>

      {/* LD1 (COM, red/amber) & LD3 (5V PWR, red) ST-LINK status LEDs */}
      {[
        { pos: [-l * 0.445, -w * 0.108] as const, color: "#f97316", emissive: "#ea580c", intensity: 0.75 },
        { pos: [-l * 0.3, -w * 0.135] as const, color: "#ef4444", emissive: "#dc2626", intensity: 0.85 },
      ].map((led, idx) => (
        <group key={`st-led-${idx}`} position={[led.pos[0], boardTopY, led.pos[1]]}>
          <mesh position={[0, 0.00035, 0]}>
            <boxGeometry args={[0.0018, 0.0007, 0.0011]} />
            <meshStandardMaterial
              color="#f8fafc"
              roughness={0.45}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh position={[0, 0.00062, 0]}>
            <boxGeometry args={[0.0011, 0.00042, 0.00095]} />
            <meshStandardMaterial
              color={led.color}
              emissive={led.emissive}
              emissiveIntensity={preview ? 0.25 : led.intensity}
              roughness={0.25}
              transparent={preview}
              opacity={preview ? 0.5 : 0.96}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      ))}

      {/* ─── Main STM32F401RE Target Zone (+X) ────────────────────────────── */}

      {/* B1 USER (blue) & B2 RESET (black) tactile pushbuttons */}
      {[
        { z: -w * 0.143, housing: "#e5e9ef", cap: userBtnColor },
        { z: w * 0.143, housing: "#272d37", cap: "#141820" },
      ].map((btn, idx) => (
        <group key={`btn-${idx}`} position={[-l * 0.098, boardTopY, btn.z]}>
          <RoundedBox
            args={[btnS, btnBaseH, btnS]}
            position={[0, btnBaseH * 0.5, 0]}
            radius={0.00045}
            smoothness={2}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          >
            <meshStandardMaterial
              color={btn.housing}
              metalness={0.14}
              roughness={0.42}
              emissive={emissive}
              emissiveIntensity={selected ? 0.1 : 0}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </RoundedBox>
          <mesh
            position={[0, btnBaseH + btnCapH * 0.5, 0]}
            castShadow={castShadow}
          >
            <cylinderGeometry
              args={[btnS * 0.3, btnS * 0.31, btnCapH, 20]}
            />
            <meshStandardMaterial
              color={btn.cap}
              metalness={0.08}
              roughness={0.32}
              emissive={emissive}
              emissiveIntensity={selected ? 0.14 : 0}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          {/* 4 corner metal SMD mounting tabs */}
          {([-1, 1] as const).map((sx) =>
            ([-1, 1] as const).map((sz) => (
              <mesh
                key={`tab-${sx}-${sz}`}
                position={[sx * btnS * 0.44, 0.00028, sz * btnS * 0.44]}
              >
                <boxGeometry args={[0.0009, 0.00056, 0.0009]} />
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
      ))}

      {/* LD2 USER LED (green, connected to PA5 / D13) */}
      <group position={[-l * 0.012, boardTopY, -w * 0.264]}>
        <mesh position={[0, 0.00035, 0]}>
          <boxGeometry args={[0.0018, 0.0007, 0.0011]} />
          <meshStandardMaterial
            color="#f8fafc"
            roughness={0.45}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[0, 0.00062, 0]}>
          <boxGeometry args={[0.0011, 0.00042, 0.00095]} />
          <meshStandardMaterial
            color="#22c55e"
            emissive="#4ade80"
            emissiveIntensity={preview ? 0.25 : 0.9}
            roughness={0.25}
            transparent={preview}
            opacity={preview ? 0.5 : 0.96}
            depthWrite={depthWrite}
          />
        </mesh>
      </group>

      {/* U5: STM32F401RET6 main microcontroller (LQFP-64, 64 gull-wing leads) */}
      <group position={[l * 0.16, boardTopY, 0]}>
        <RoundedBox
          args={[u5S, u5H, u5S]}
          position={[0, u5H * 0.5, 0]}
          radius={0.00028}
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
        {u5Tex && (
          <mesh position={[0, u5H + 0.00004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[u5S * 0.9, u5S * 0.9]} />
            <meshStandardMaterial
              map={u5Tex}
              transparent
              opacity={preview ? 0.45 : 0.94}
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}
        {/* Pin-1 circular index dimple */}
        <mesh
          position={[-u5S * 0.36, u5H + 0.00005, -u5S * 0.36]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[0.0005, 12]} />
          <meshStandardMaterial
            color="#94a3b8"
            roughness={0.6}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {/* 64 silver gull-wing leads (16 per side) */}
        {([0, 1, 2, 3] as const).map((side) => (
          <group key={`u5-s-${side}`} rotation={[0, side * (Math.PI / 2), 0]}>
            {Array.from({ length: 16 }, (_, pin) => (
              <mesh
                key={`p-${pin}`}
                position={[
                  u5S * 0.5 + 0.00046,
                  0.00026,
                  (pin - 7.5) * (u5S * 0.05),
                ]}
              >
                <boxGeometry args={[0.001, 0.00026, 0.00024]} />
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
        ))}
      </group>

      {/* X2: 32.768 kHz RTC SMD crystal + JP5 (IDD) measurement jumper */}
      <RoundedBox
        args={[0.0038, 0.0011, 0.0017]}
        position={[l * 0.032, boardTopY + 0.00055, w * 0.125]}
        radius={0.00025}
        smoothness={2}
        castShadow={castShadow}
      >
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.9}
          roughness={0.26}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      <group position={[l * 0.09, boardTopY, w * 0.242]}>
        <RoundedBox
          args={[hdrPitch * 2, morphoBaseH, hdrPitch]}
          position={[0, morphoBaseH * 0.5, 0]}
          radius={0.00018}
          smoothness={2}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#171b22"
            roughness={0.62}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        <mesh
          position={[0, morphoBaseH + 0.0024, 0]}
          castShadow={castShadow}
        >
          <boxGeometry args={[hdrPitch * 1.9, 0.0046, hdrPitch * 0.9]} />
          <meshStandardMaterial
            color="#111827"
            roughness={0.5}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      </group>

      {/* U3 (LD1117S50 SOT-223 5V LDO) & U4 (3.3V LDO) + decoupling MLCCs */}
      <group position={[l * 0.34, boardTopY, w * 0.185]}>
        <mesh position={[0, 0.00022, w * 0.029]}>
          <boxGeometry args={[0.0032, 0.00044, 0.0018]} />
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
          args={[0.0064, 0.0016, 0.0035]}
          position={[0, 0.0008, 0]}
          radius={0.00025}
          smoothness={2}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#151a22"
            roughness={0.48}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
      </group>

      {[
        { pos: [l * 0.27, -w * 0.175] as const, body: "#111827", args: [0.003, 0.0012, 0.0016] as const },
        { pos: [l * 0.03, -w * 0.095] as const, body: "#b5854b", args: [0.0024, 0.0009, 0.0014] as const },
        { pos: [l * 0.255, w * 0.17] as const, body: "#b5854b", args: [0.0024, 0.0009, 0.0014] as const },
      ].map((smd, idx) => (
        <group key={`smd-${idx}`} position={[smd.pos[0], boardTopY, smd.pos[1]]}>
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
            <mesh key={`e-${s}`} position={[s * smd.args[0] * 0.4, smd.args[1] * 0.5, 0]}>
              <boxGeometry args={[smd.args[0] * 0.2, smd.args[1] * 1.02, smd.args[2] * 1.02]} />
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

      {/* ─── Outer ST morpho (CN7, CN10) & Inner Arduino Uno V3 Headers ──── */}

      <MorphoDoubleRowHeader
        position={[morphoCenterX, boardTopY, -morphoZ]}
        cols={19}
        pitch={hdrPitch}
        baseH={morphoBaseH}
        pinH={morphoPinH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      <MorphoDoubleRowHeader
        position={[morphoCenterX, boardTopY, morphoZ]}
        cols={19}
        pitch={hdrPitch}
        baseH={morphoBaseH}
        pinH={morphoPinH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />

      {/* Arduino Digital headers (-Z): CN5 (10-pin) + CN9 (8-pin) */}
      <ArduinoFemaleHeader
        position={[-l * 0.03, boardTopY, -arduinoZ]}
        pinCount={10}
        pitch={hdrPitch}
        height={arduinoHdrH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      <ArduinoFemaleHeader
        position={[l * 0.27, boardTopY, -arduinoZ]}
        pinCount={8}
        pitch={hdrPitch}
        height={arduinoHdrH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />

      {/* Arduino Power/Analog headers (+Z): CN6 (8-pin) + CN8 (6-pin) */}
      <ArduinoFemaleHeader
        position={[l * 0.046, boardTopY, arduinoZ]}
        pinCount={8}
        pitch={hdrPitch}
        height={arduinoHdrH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      <ArduinoFemaleHeader
        position={[l * 0.301, boardTopY, arduinoZ]}
        pinCount={6}
        pitch={hdrPitch}
        height={arduinoHdrH}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
    </group>
  );
}