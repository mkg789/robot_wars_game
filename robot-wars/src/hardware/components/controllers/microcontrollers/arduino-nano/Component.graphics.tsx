import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

const TOP_EDGE_PINS = [
  "VIN",
  "GND",
  "RST",
  "5V",
  "A7",
  "A6",
  "A5",
  "A4",
  "A3",
  "A2",
  "A1",
  "A0",
  "REF",
  "3V3",
  "D13",
] as const; // -Z edge, -X (USB) -> +X (ICSP)

const BOTTOM_EDGE_PINS = [
  "TX1",
  "RX0",
  "RST",
  "GND",
  "D2",
  "D3",
  "D4",
  "D5",
  "D6",
  "D7",
  "D8",
  "D9",
  "D10",
  "D11",
  "D12",
] as const; // +Z edge, -X (USB) -> +X (ICSP)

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

  // Drawn in (X = width, Y = height); rotateY(+PI/2) extrudes depth along +X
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

function createAtmega328pTexture(): THREE.CanvasTexture | null {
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
  ctx.fillStyle = "rgba(203, 213, 225, 0.84)";
  ctx.font = "800 28px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("ATMEGA", size * 0.5, size * 0.36);
  ctx.fillText("328P", size * 0.5, size * 0.51);

  ctx.fillStyle = "rgba(148, 163, 184, 0.78)";
  ctx.font = "600 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("AU • 16M", size * 0.5, size * 0.68);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createNanoSilkscreenTexture(params: {
  l: number;
  w: number;
  pinPitch: number;
  pinZ: number;
  holeX: number;
  holeZ: number;
  holeR: number;
  padHoleR: number;
  ledX: number;
  ledZs: readonly number[];
  btnX: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 1024;
  const H = 416;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { l, w, pinPitch, pinZ, holeX, holeZ, holeR, padHoleR, ledX, ledZs, btnX } =
    params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / l + 0.5) * W;
  const py = (zM: number) => (zM / w + 0.5) * H;

  ctx.clearRect(0, 0, W, H);

  // Subtle perimeter PCB silkscreen border
  ctx.strokeStyle = "rgba(248, 250, 252, 0.36)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Top-row (-Z) and bottom-row (+Z) 15-pin labels extending cleanly inward
  ctx.textBaseline = "middle";
  ctx.font = "800 17px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.94)";

  for (let i = 0; i < 15; i++) {
    const xM = (i - 7) * pinPitch;
    const xPx = px(xM);

    // -Z edge (canvas top): anchor right edge beside pad, text runs inward (+Y)
    ctx.save();
    ctx.translate(xPx, py(-pinZ) + 23);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "right";
    ctx.fillText(TOP_EDGE_PINS[i], 0, 0);
    ctx.restore();

    // +Z edge (canvas bottom): anchor left edge beside pad, text runs inward (-Y)
    ctx.save();
    ctx.translate(xPx, py(pinZ) - 23);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "left";
    ctx.fillText(BOTTOM_EDGE_PINS[i], 0, 0);
    ctx.restore();
  }

  // LED legend labels directly beside TX / RX / PWR / L LEDs
  const ledNames = ["TX", "RX", "PWR", "L"] as const;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 13px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
  ledNames.forEach((lbl, idx) => {
    ctx.fillText(lbl, px(ledX + l * 0.044), py(ledZs[idx]));
  });

  // Board branding between MCU and ICSP header
  ctx.font = "900 17px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.95)";
  ctx.fillText("ARDUINO", px(btnX), py(w * 0.165));

  ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
  ctx.fillRect(px(btnX) - 34, py(-w * 0.165) - 10, 68, 20);
  ctx.fillStyle = "#0e7490";
  ctx.font = "900 14px system-ui, -apple-system, sans-serif";
  ctx.fillText("NANO", px(btnX), py(-w * 0.165) + 0.5);

  ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
  ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("RST", px(btnX - l * 0.068), py(0));
  ctx.fillText("ICSP", px(l * 0.342), py(0));

  // Cut transparent holes over the 4 corner mounting holes & 30 plated pin holes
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

  for (let i = 0; i < 15; i++) {
    const xM = (i - 7) * pinPitch;
    for (const sz of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(
        px(xM),
        py(sz * pinZ),
        ((padHoleR * 1.05) / l) * W,
        ((padHoleR * 1.05) / w) * H,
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

export function ArduinoNanoGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.02, size[0]);
  const h = Math.max(0.004, size[1]);
  const w = Math.max(0.008, size[2]);

  // FR-4 PCB substrate resting flush at y = -h/2
  const pcbH = Math.min(0.0016, Math.max(0.001, h * 0.2));
  const boardBottomY = -h * 0.5;
  const boardTopY = boardBottomY + pcbH;
  const maxCompH = Math.max(0.0024, h - pcbH);
  const bevelT = Math.min(0.00014, pcbH * 0.1);
  const bevelS = Math.min(0.0002, Math.min(l, w) * 0.012);
  const cornerR = Math.min(0.001, Math.min(l, w) * 0.055);

  // 4 corner mounting holes (~1.7 mm Ø, ~1.5 mm inset from edges)
  const holeX = l * 0.466;
  const holeZ = w * 0.415;
  const holeR = Math.min(0.00085, l * 0.019, w * 0.048);
  const holeRingOuterR = holeR * 1.4;

  // Dual 15-pin 2.54 mm-pitch DIL header rows along ±Z edges
  const pinPitch = l * 0.05644; // 2.54 mm @ 45 mm
  const pinZ = w * 0.4233; // ±7.62 mm @ 18 mm
  const padOuterR = Math.min(pinPitch * 0.34, w * 0.048);
  const padHoleR = padOuterR * 0.55;

  // Mini-USB Type-B receptacle mounted flush at -X edge
  const usbDepth = l * 0.204; // ~9.2 mm
  const usbW = w * 0.428; // ~7.7 mm
  const usbH = Math.min(0.0039, maxCompH * 0.62);
  const usbWallT = Math.min(0.00042, usbH * 0.11);
  const usbBackT = Math.max(0.0008, usbDepth * 0.14);

  // LED row (TX, RX, PWR, L) between Mini-USB and rotated ATmega328P
  const ledX = -l * 0.242;
  const ledZs = [-w * 0.2, -w * 0.067, w * 0.067, w * 0.2] as const;

  // 45°-rotated ATmega328P TQFP-32 microcontroller
  const mcuX = l * 0.012;
  const mcuBodyS = Math.min(l * 0.156, w * 0.389); // ~7.0 mm square
  const mcuH = Math.min(0.00105, maxCompH * 0.18);

  // Tactile SMD RESET pushbutton
  const btnX = l * 0.248;
  const btnL = l * 0.088;
  const btnW = w * 0.16;
  const btnH = Math.min(0.0019, maxCompH * 0.32);

  // 2×3 ICSP male pin header (+X edge)
  const icspX = l * 0.412;
  const icspPitchX = pinPitch;
  const icspPitchZ = Math.min(pinPitch, w * 0.142);
  const icspBaseL = icspPitchX * 2;
  const icspBaseW = icspPitchZ * 3;
  const icspBaseH = Math.min(0.0021, maxCompH * 0.34);
  const icspPinH = Math.min(0.0039, maxCompH * 0.61);

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Extruded FR-4 PCB with 4 cut-through corner holes & 30 plated pin holes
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
        const ch = new THREE.Path();
        ch.absarc(sx * holeX, -sz * holeZ, holeR, 0, Math.PI * 2, true);
        shape.holes.push(ch);
      }
    }

    for (let i = 0; i < 15; i++) {
      const pxPos = (i - 7) * pinPitch;
      for (const sz of [-1, 1] as const) {
        const ph = new THREE.Path();
        ph.absarc(pxPos, -sz * pinZ, padHoleR, 0, Math.PI * 2, true);
        shape.holes.push(ph);
      }
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.0004, pcbH - 2 * bevelT),
      bevelEnabled: true,
      bevelThickness: bevelT,
      bevelSize: bevelS,
      bevelSegments: 2,
      curveSegments: 12,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bevelT, 0);
    return geo;
  }, [bevelS, bevelT, cornerR, holeR, holeX, holeZ, l, padHoleR, pcbH, pinPitch, pinZ, w]);
  useDeferredDispose(pcbGeo);

  // Hollow trapezoidal stainless Mini-USB Type-B front shell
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

  // Closed rear wall of Mini-USB shell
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
      createNanoSilkscreenTexture({
        l,
        w,
        pinPitch,
        pinZ,
        holeX,
        holeZ,
        holeR,
        padHoleR,
        ledX,
        ledZs,
        btnX,
      }),
    [btnX, holeR, holeX, holeZ, l, ledX, ledZs, padHoleR, pinPitch, pinZ, w]
  );
  useDeferredDispose(silkscreenTex);

  const mcuTex = useMemo(() => createAtmega328pTexture(), []);
  useDeferredDispose(mcuTex);

  const ledSpecs = [
    { z: ledZs[0], color: "#f59e0b", emissive: "#f59e0b", intensity: 0.12 }, // TX
    { z: ledZs[1], color: "#f59e0b", emissive: "#f59e0b", intensity: 0.12 }, // RX
    { z: ledZs[2], color: "#22c55e", emissive: "#4ade80", intensity: 0.85 }, // PWR
    { z: ledZs[3], color: "#facc15", emissive: "#eab308", intensity: 0.55 }, // L (D13)
  ] as const;

  return (
    <group>
      {/* Teal FR-4 PCB substrate resting flush at y = -h/2 */}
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

      {/* Crisp white silkscreen layer (punched cleanly over all holes) */}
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

      {/* Top & bottom ENIG gold annular rings on the 4 corner mounting holes */}
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <group
            key={`corner-ring-${sx}-${sz}`}
            position={[sx * holeX, 0, sz * holeZ]}
          >
            <mesh
              position={[0, boardTopY + 0.00014, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[holeR * 1.02, holeRingOuterR, 18]} />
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
              <ringGeometry args={[holeR * 1.02, holeRingOuterR, 18]} />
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

      {/* Dual 15-pin plated header pad rows (square Pin-1 pad on TX1) */}
      {Array.from({ length: 15 }, (_, i) => {
        const pxPos = (i - 7) * pinPitch;
        return ([-1, 1] as const).map((sz) => {
          const isPin1 = i === 0 && sz === 1; // TX1
          return (
            <group
              key={`pad-${i}-${sz}`}
              position={[pxPos, boardTopY + 0.00014, sz * pinZ]}
            >
              {isPin1 ? (
                <mesh>
                  <boxGeometry args={[padOuterR * 1.9, 0.00008, padOuterR * 1.9]} />
                  <meshStandardMaterial
                    color="#d5dbe3"
                    metalness={0.92}
                    roughness={0.22}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>
              ) : (
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[padHoleR * 1.02, padOuterR, 16]} />
                  <meshStandardMaterial
                    color="#d5dbe3"
                    metalness={0.92}
                    roughness={0.22}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>
              )}
              {isPin1 && (
                <mesh
                  position={[0, 0.00005, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                >
                  <circleGeometry args={[padHoleR * 1.02, 12]} />
                  <meshStandardMaterial
                    color="#111827"
                    roughness={0.92}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>
              )}
              {/* Bottom-side plated ring */}
              <mesh
                position={[0, -pcbH - 0.0001, 0]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[padHoleR * 1.02, padOuterR, 16]} />
                <meshStandardMaterial
                  color="#d5dbe3"
                  metalness={0.92}
                  roughness={0.22}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            </group>
          );
        });
      })}

      {/* Hollow trapezoidal stainless Mini-USB Type-B receptacle (-X edge) */}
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
          receiveShadow={receiveShadow}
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

        {/* Dark interior recess + black 5-pin insulator tongue + gold contacts */}
        <mesh
          position={[
            -l * 0.5 + usbDepth - usbBackT - 0.00012,
            boardTopY + usbH * 0.5,
            0,
          ]}
        >
          <boxGeometry
            args={[0.00024, usbH - usbWallT * 2.1, usbW * 0.68]}
          />
          <meshStandardMaterial
            color="#0f172a"
            roughness={0.92}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh
          position={[
            -l * 0.5 + usbDepth * 0.5,
            boardTopY + usbH * 0.44,
            0,
          ]}
        >
          <boxGeometry
            args={[usbDepth * 0.72, usbH * 0.22, usbW * 0.54]}
          />
          <meshStandardMaterial
            color="#111827"
            roughness={0.7}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {([-2, -1, 0, 1, 2] as const).map((idx) => (
          <mesh
            key={`usb-pin-${idx}`}
            position={[
              -l * 0.5 + usbDepth * 0.45,
              boardTopY + usbH * 0.56,
              idx * (usbW * 0.088),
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

        {/* Top spring-latch detent slots & side mounting solder feet */}
        {([-1, 1] as const).map((zSide) => (
          <group key={`usb-detail-${zSide}`}>
            <mesh
              position={[
                -l * 0.5 + usbDepth * 0.36,
                boardTopY + usbH + 0.00004,
                zSide * usbW * 0.24,
              ]}
            >
              <boxGeometry args={[0.0014, 0.0001, 0.0008]} />
              <meshStandardMaterial
                color="#475569"
                roughness={0.65}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh
              position={[
                -l * 0.5 + usbDepth * 0.72,
                boardTopY + 0.00045,
                zSide * (usbW * 0.5 + 0.00032),
              ]}
            >
              <boxGeometry args={[0.0022, 0.0009, 0.0008]} />
              <meshStandardMaterial
                color="#d5dbe3"
                metalness={0.94}
                roughness={0.2}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Status SMD LED row (TX, RX, PWR, L) + paired current-limiting resistors */}
      {ledSpecs.map((led, idx) => (
        <group key={`led-${idx}`}>
          <group position={[ledX, boardTopY, led.z]}>
            <mesh position={[0, 0.00032, 0]}>
              <boxGeometry args={[0.001, 0.00064, 0.0016]} />
              <meshStandardMaterial
                color="#f8fafc"
                roughness={0.45}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh position={[0, 0.00056, 0]}>
              <boxGeometry args={[0.00088, 0.0004, 0.00095]} />
              <meshStandardMaterial
                color={led.color}
                emissive={led.emissive}
                emissiveIntensity={preview ? 0.2 : led.intensity}
                roughness={0.28}
                transparent={preview}
                opacity={preview ? 0.5 : 0.96}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>

          {/* Compact 0603 series resistor behind each LED */}
          <group position={[ledX - l * 0.036, boardTopY, led.z]}>
            <mesh position={[0, 0.00028, 0]}>
              <boxGeometry args={[0.0008, 0.00056, 0.0012]} />
              <meshStandardMaterial
                color="#111827"
                roughness={0.5}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            {([-1, 1] as const).map((s) => (
              <mesh
                key={`r-end-${s}`}
                position={[0, 0.00028, s * 0.00056]}
              >
                <boxGeometry args={[0.00082, 0.00058, 0.00028]} />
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
        </group>
      ))}

      {/* Classic 45°-rotated ATmega328P TQFP-32 microcontroller */}
      <group position={[mcuX, boardTopY, 0]} rotation={[0, Math.PI / 4, 0]}>
        <RoundedBox
          args={[mcuBodyS, mcuH, mcuBodyS]}
          position={[0, mcuH * 0.5, 0]}
          radius={Math.min(0.00022, mcuH * 0.16)}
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

        {/* Laser-etched ATMEGA328P top marking */}
        {mcuTex && (
          <mesh
            position={[0, mcuH + 0.00004, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[mcuBodyS * 0.88, mcuBodyS * 0.88]} />
            <meshStandardMaterial
              map={mcuTex}
              transparent
              opacity={preview ? 0.45 : 0.92}
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* Pin-1 laser-etched corner dot */}
        <mesh
          position={[-mcuBodyS * 0.36, mcuH + 0.00005, mcuBodyS * 0.36]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[0.0004, 12]} />
          <meshStandardMaterial
            color="#94a3b8"
            roughness={0.6}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* 32 silver gull-wing TQFP leads (8 per side, 0.8 mm pitch) */}
        {([0, 1, 2, 3] as const).map((sideIdx) => (
          <group key={`qfp-side-${sideIdx}`} rotation={[0, sideIdx * (Math.PI / 2), 0]}>
            {Array.from({ length: 8 }, (_, pin) => {
              const offset = (pin - 3.5) * (mcuBodyS * 0.114);
              return (
                <mesh
                  key={`pin-${pin}`}
                  position={[mcuBodyS * 0.5 + 0.00042, 0.00024, offset]}
                >
                  <boxGeometry args={[0.00095, 0.00028, 0.00034]} />
                  <meshStandardMaterial
                    color="#d5dbe3"
                    metalness={0.94}
                    roughness={0.22}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>
              );
            })}
          </group>
        ))}
      </group>

      {/* 16 MHz metallic SMD ceramic resonator (Y1) + decoupling/pull-up SMD passives */}
      <group position={[l * 0.158, boardTopY, -w * 0.215]}>
        <RoundedBox
          args={[0.0031, 0.0009, 0.0013]}
          position={[0, 0.00045, 0]}
          radius={0.0002}
          smoothness={2}
          castShadow={castShadow}
        >
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.9}
            roughness={0.28}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
      </group>

      {[
        { pos: [-l * 0.128, boardTopY, w * 0.2] as const, body: "#b5854b", args: [0.002, 0.0007, 0.0012] as const },
        { pos: [l * 0.158, boardTopY, w * 0.2] as const, body: "#b5854b", args: [0.002, 0.0007, 0.0012] as const },
        { pos: [-l * 0.128, boardTopY, -w * 0.2] as const, body: "#111827", args: [0.002, 0.00062, 0.0011] as const },
      ].map((smd, idx) => (
        <group key={`smd-${idx}`} position={[smd.pos[0], smd.pos[1], smd.pos[2]]}>
          <mesh position={[0, smd.args[1] * 0.5, 0]}>
            <boxGeometry args={[smd.args[0] * 0.65, smd.args[1], smd.args[2]]} />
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
              key={`smd-cap-${s}`}
              position={[s * smd.args[0] * 0.4, smd.args[1] * 0.5, 0]}
            >
              <boxGeometry args={[smd.args[0] * 0.22, smd.args[1] * 1.02, smd.args[2] * 1.02]} />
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

      {/* Tactile SMD RESET pushbutton switch */}
      <group position={[btnX, boardTopY, 0]}>
        <RoundedBox
          args={[btnL, btnH, btnW]}
          position={[0, btnH * 0.5, 0]}
          radius={0.0003}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#d1d5db"
            metalness={0.86}
            roughness={0.3}
            emissive={emissive}
            emissiveIntensity={selected ? 0.1 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        {/* Inner black collar + white round tactile plunger */}
        <mesh position={[0, btnH * 0.96, 0]}>
          <boxGeometry args={[btnL * 0.72, 0.00024, btnW * 0.76]} />
          <meshStandardMaterial
            color="#1f2937"
            roughness={0.62}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[0, btnH + 0.00036, 0]} castShadow={castShadow}>
          <cylinderGeometry
            args={[btnW * 0.3, btnW * 0.32, 0.00072, 18]}
          />
          <meshStandardMaterial
            color="#f8fafc"
            roughness={0.38}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {/* 4 corner SMD solder tabs */}
        {([-1, 1] as const).map((sx) =>
          ([-1, 1] as const).map((sz) => (
            <mesh
              key={`btn-tab-${sx}-${sz}`}
              position={[sx * (btnL * 0.5 + 0.00028), 0.00022, sz * btnW * 0.35]}
            >
              <boxGeometry args={[0.0006, 0.00044, 0.00062]} />
              <meshStandardMaterial
                color="#cbd5e1"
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

      {/* 2×3 ICSP male programming header (+X edge, capped strictly under +h/2) */}
      <group position={[icspX, boardTopY, 0]}>
        <RoundedBox
          args={[icspBaseL, icspBaseH, icspBaseW]}
          position={[0, icspBaseH * 0.5, 0]}
          radius={0.00022}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#171b22"
            roughness={0.66}
            emissive={emissive}
            emissiveIntensity={selected ? 0.1 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        {([-0.5, 0.5] as const).map((col) =>
          ([-1, 0, 1] as const).map((row) => (
            <mesh
              key={`icsp-${col}-${row}`}
              position={[
                col * icspPitchX,
                icspBaseH + icspPinH * 0.5,
                row * icspPitchZ,
              ]}
              castShadow={castShadow}
            >
              <boxGeometry args={[0.00064, icspPinH, 0.00064]} />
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