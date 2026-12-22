import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

const CHAIN_PINS = ["GND", "OE", "SCL", "SDA", "VCC", "V+"] as const; // -Z -> +Z

function createPca9685ChipTexture(): THREE.CanvasTexture | null {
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
  ctx.fillText("PCA9685", W * 0.52, H * 0.38);

  ctx.fillStyle = "rgba(148, 163, 184, 0.82)";
  ctx.font = "700 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("NXP • 16-CH PWM", W * 0.52, H * 0.72);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createPca9685SilkscreenTexture(params: {
  l: number;
  w: number;
  holeX: number;
  holeZ: number;
  holeR: number;
  chainX: number;
  chainPitch: number;
  chainHoleR: number;
  blockCenters: readonly number[];
  servoPitch: number;
  servoZ: number;
  addrXs: readonly number[];
  addrZ: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 1024;
  const H = 430;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const {
    l,
    w,
    holeX,
    holeZ,
    holeR,
    chainX,
    chainPitch,
    chainHoleR,
    blockCenters,
    servoPitch,
    servoZ,
    addrXs,
    addrZ,
  } = params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / l + 0.5) * W;
  const py = (zM: number) => (zM / w + 0.5) * H;

  ctx.clearRect(0, 0, W, H);

  // Subtle perimeter silkscreen border
  ctx.strokeStyle = "rgba(248, 250, 252, 0.42)";
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // Faint copper-trace routing hints connecting terminal/cap -> chip -> servo bus
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(px(-l * 0.27), py(-w * 0.15));
  ctx.lineTo(px(-l * 0.095), py(-w * 0.15));
  ctx.moveTo(px(l * 0.092), py(-w * 0.08));
  ctx.lineTo(px(l * 0.092), py(w * 0.04));
  ctx.moveTo(px(-l * 0.28), py(w * 0.09));
  ctx.lineTo(px(l * 0.28), py(w * 0.09));
  ctx.stroke();

  // Inward-facing 6-pin logic & daisy-chain labels (-X and +X)
  ctx.textBaseline = "middle";
  ctx.font = "800 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  CHAIN_PINS.forEach((lbl, idx) => {
    const zM = (idx - 2.5) * chainPitch;
    const isPower = lbl === "V+" || lbl === "VCC";
    ctx.fillStyle = isPower ? "#fef08a" : "rgba(248, 250, 252, 0.94)";

    ctx.textAlign = "left";
    ctx.fillText(lbl, px(-chainX) + 22, py(zM));

    ctx.textAlign = "right";
    ctx.fillText(lbl, px(chainX) - 22, py(zM));
  });

  // Row color legends on inner left flank (-X) behind servo headers
  ctx.textAlign = "right";
  ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "#fde047";
  ctx.fillText("PWM", px(blockCenters[0] - servoPitch * 2.2), py(servoZ - w * 0.095));
  ctx.fillStyle = "#fca5a5";
  ctx.fillText("V+", px(blockCenters[0] - servoPitch * 2.2), py(servoZ));
  ctx.fillStyle = "rgba(226, 232, 240, 0.92)";
  ctx.fillText("GND", px(blockCenters[0] - servoPitch * 2.2), py(servoZ + w * 0.095));

  // Channel index labels (0..15) aligned precisely behind each servo column
  ctx.textAlign = "center";
  ctx.font = "800 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.95)";
  blockCenters.forEach((bx, bIdx) => {
    for (let ch = 0; ch < 4; ch++) {
      const chNum = bIdx * 4 + ch;
      const cx = bx + (ch - 1.5) * servoPitch;
      ctx.fillText(String(chNum), px(cx), py(servoZ - w * 0.175));
    }
  });

  // I2C address jumper labels (A0..A5) along rear right (-Z)
  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
  addrXs.forEach((ax, idx) => {
    ctx.fillText(`A${idx}`, px(ax), py(addrZ + w * 0.072));
  });

  // Terminal polarity, capacitor, IC & PWR labels in clear zones
  ctx.font = "800 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "#fef08a";
  ctx.fillText("V+  GND", px(-l * 0.27), py(-w * 0.125));

  ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("C1", px(-l * 0.095), py(-w * 0.095));
  ctx.fillText("U1", px(l * 0.015), py(-w * 0.085));
  ctx.fillText("Q1", px(-l * 0.345), py(-w * 0.075));
  ctx.fillText("PWR", px(l * 0.302), py(-w * 0.105));

  // Punch clean transparent cutouts over 4 corner holes & 12 chain-header holes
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

    for (let i = 0; i < 6; i++) {
      const zM = (i - 2.5) * chainPitch;
      ctx.beginPath();
      ctx.ellipse(
        px(sx * chainX),
        py(zM),
        ((chainHoleR * 1.08) / l) * W,
        ((chainHoleR * 1.08) / w) * H,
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

export function Pca9685ServoCtrlGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.032, size[0]); // 0.062 m
  const h = Math.max(0.006, size[1]); // 0.012 m
  const w = Math.max(0.016, size[2]); // 0.026 m

  const bottomY = -h * 0.5;
  const pcbH = Math.min(0.0018, Math.max(0.0011, h * 0.135));
  const boardTopY = bottomY + pcbH;
  const maxCompH = Math.max(0.004, h - pcbH);
  const bevelT = Math.min(0.00014, pcbH * 0.11);
  const bevelS = Math.min(0.00022, Math.min(l, w) * 0.008);
  const cornerR = Math.min(0.0018, Math.min(l, w) * 0.075);

  // 4 corner M2.5 mounting holes
  const holeX = l * 0.451;
  const holeZ = w * 0.39;
  const holeR = Math.min(0.00115, l * 0.019, w * 0.045);
  const holeRingOuterR = holeR * 1.5;

  // Dual 6-pin logic & daisy-chain headers (±X edges)
  const chainX = l * 0.452;
  const chainPitch = w * 0.092;
  const chainPadR = Math.min(chainPitch * 0.35, l * 0.016);
  const chainHoleR = chainPadR * 0.54;
  const chainBaseH = Math.min(0.0022, maxCompH * 0.22);
  const chainPinH = Math.min(0.0058, maxCompH * 0.56);

  // 4 × (3×4) color-coded servo header banks (+Z edge: PWM yellow / V+ red / GND black)
  const servoPitch = l * 0.038;
  const rowPitch = w * 0.095;
  const servoZ = w * 0.285;
  const blockCenters = useMemo(
    () => [-l * 0.277, -l * 0.092, l * 0.092, l * 0.277] as const,
    [l]
  );
  const servoBaseH = Math.min(0.0025, maxCompH * 0.24);
  const servoPinH = Math.min(0.0064, maxCompH * 0.62);

  // Green 2-pin V+ / GND screw terminal block (-Z, -X)
  const termL = l * 0.165;
  const termD = w * 0.29;
  const termH = Math.min(0.0095, maxCompH * 0.92);
  const termX = -l * 0.27;
  const termZ = -w * 0.305;
  const termPitch = termL * 0.5;

  // Bulk electrolytic filter capacitor C1 (-Z, center-left)
  const capX = -l * 0.095;
  const capZ = -w * 0.28;
  const capR = Math.min(l * 0.056, w * 0.135);
  const capH = Math.min(0.0097, maxCompH * 0.93);

  // PCA9685PW TSSOP-28 IC (U1, -Z center-right)
  const icX = l * 0.092;
  const icZ = -w * 0.21;
  const icL = l * 0.155;
  const icW = w * 0.17;
  const icH = Math.min(0.0012, maxCompH * 0.14);

  // 6-bit A0–A5 I2C address solder jumper pad strip (-Z rear right)
  const addrZ = -w * 0.405;
  const addrXs = useMemo(
    () =>
      [0.032, 0.088, 0.144, 0.2, 0.256, 0.312].map((rx) => l * rx) as readonly number[],
    [l]
  );

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Extruded FR-4 PCB with 4 M2.5 mounting holes & 12 side chain-header holes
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
        const mh = new THREE.Path();
        mh.absarc(sx * holeX, -sz * holeZ, holeR, 0, Math.PI * 2, true);
        shape.holes.push(mh);
      }

      for (let i = 0; i < 6; i++) {
        const ch = new THREE.Path();
        ch.absarc(
          sx * chainX,
          -((i - 2.5) * chainPitch),
          chainHoleR,
          0,
          Math.PI * 2,
          true
        );
        shape.holes.push(ch);
      }
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.0003, pcbH - 2 * bevelT),
      bevelEnabled: true,
      bevelThickness: bevelT,
      bevelSize: bevelS,
      bevelSegments: 2,
      curveSegments: 12,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bevelT, 0);
    return geo;
  }, [
    bevelS,
    bevelT,
    chainHoleR,
    chainPitch,
    chainX,
    cornerR,
    holeR,
    holeX,
    holeZ,
    l,
    pcbH,
    w,
  ]);
  useDeferredDispose(pcbGeo);

  const silkscreenTex = useMemo(
    () =>
      createPca9685SilkscreenTexture({
        l,
        w,
        holeX,
        holeZ,
        holeR,
        chainX,
        chainPitch,
        chainHoleR,
        blockCenters,
        servoPitch,
        servoZ,
        addrXs,
        addrZ,
      }),
    [
      addrXs,
      addrZ,
      blockCenters,
      chainHoleR,
      chainPitch,
      chainX,
      holeR,
      holeX,
      holeZ,
      l,
      servoPitch,
      servoZ,
      w,
    ]
  );
  const chipTex = useMemo(() => createPca9685ChipTexture(), []);
  useDeferredDispose(silkscreenTex);
  useDeferredDispose(chipTex);

  const servoRows = [
    { z: servoZ - rowPitch, color: "#eab308" }, // PWM signal (yellow)
    { z: servoZ, color: "#dc2626" }, // V+ servo rail (red)
    { z: servoZ + rowPitch, color: "#171b22" }, // GND (black)
  ] as const;

  return (
    <group>
      {/* FR-4 PCB substrate resting flush at y = -h/2 */}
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

      {/* Crisp white silkscreen layer punched cleanly around all holes */}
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

      {/* 4 corner M2.5 ENIG gold annular rings (top & bottom) */}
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

      {/* Dual 6-pin logic/daisy-chain pads (vertical male pins on -X, open pads on +X) */}
      {([-1, 1] as const).map((xSide) => (
        <group key={`chain-side-${xSide}`}>
          {xSide < 0 && (
            <RoundedBox
              args={[chainPitch * 0.96, chainBaseH, chainPitch * 6.0]}
              position={[-chainX, boardTopY + chainBaseH * 0.5, 0]}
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
          )}
          {Array.from({ length: 6 }, (_, i) => {
            const pz = (i - 2.5) * chainPitch;
            const isGndPin = i === 0;
            return (
              <group key={`chain-pad-${xSide}-${i}`} position={[xSide * chainX, 0, pz]}>
                {isGndPin && xSide > 0 ? (
                  <>
                    <mesh position={[0, boardTopY + 0.00014, 0]}>
                      <boxGeometry
                        args={[chainPadR * 1.9, 0.00008, chainPadR * 1.9]}
                      />
                      <meshStandardMaterial
                        color="#d8b24c"
                        metalness={0.92}
                        roughness={0.22}
                        transparent={preview}
                        opacity={opacity}
                        depthWrite={depthWrite}
                      />
                    </mesh>
                    <mesh
                      position={[0, boardTopY + 0.00019, 0]}
                      rotation={[-Math.PI / 2, 0, 0]}
                    >
                      <circleGeometry args={[chainHoleR * 1.02, 14]} />
                      <meshStandardMaterial
                        color="#111827"
                        roughness={0.92}
                        transparent={preview}
                        opacity={opacity}
                        depthWrite={depthWrite}
                      />
                    </mesh>
                  </>
                ) : (
                  <mesh
                    position={[0, boardTopY + 0.00014, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                  >
                    <ringGeometry args={[chainHoleR * 1.02, chainPadR, 16]} />
                    <meshStandardMaterial
                      color="#d8b24c"
                      metalness={0.92}
                      roughness={0.22}
                      transparent={preview}
                      opacity={opacity}
                      depthWrite={depthWrite}
                    />
                  </mesh>
                )}

                {/* Bottom plated ring */}
                <mesh
                  position={[0, bottomY - 0.00003, 0]}
                  rotation={[Math.PI / 2, 0, 0]}
                >
                  <ringGeometry args={[chainHoleR * 1.02, chainPadR, 16]} />
                  <meshStandardMaterial
                    color="#d8b24c"
                    metalness={0.92}
                    roughness={0.22}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>

                {/* Vertical gold male header pin on -X input side */}
                {xSide < 0 && (
                  <mesh
                    position={[0, boardTopY + chainBaseH + chainPinH * 0.5, 0]}
                    castShadow={castShadow}
                  >
                    <boxGeometry args={[0.00062, chainPinH, 0.00062]} />
                    <meshStandardMaterial
                      color="#e0b83e"
                      metalness={0.94}
                      roughness={0.2}
                      transparent={preview}
                      opacity={opacity}
                      depthWrite={depthWrite}
                    />
                  </mesh>
                )}
              </group>
            );
          })}
        </group>
      ))}

      {/* ─── 4 × (3×4) Color-Coded Servo Header Banks (+Z, CH0–CH15) ─────── */}
      {blockCenters.map((bx, bIdx) => (
        <group key={`servo-bank-${bIdx}`} position={[bx, boardTopY, 0]}>
          {servoRows.map((row, rIdx) => (
            <group key={`row-${rIdx}`}>
              <RoundedBox
                args={[servoPitch * 3.96, servoBaseH, rowPitch * 0.96]}
                position={[0, servoBaseH * 0.5, row.z]}
                radius={Math.min(0.0002, rowPitch * 0.08)}
                smoothness={2}
                castShadow={castShadow}
                receiveShadow={receiveShadow}
              >
                <meshStandardMaterial
                  color={row.color}
                  metalness={0.06}
                  roughness={0.44}
                  emissive={emissive}
                  emissiveIntensity={selected ? 0.1 : 0}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </RoundedBox>
              {[0, 1, 2, 3].map((ch) => (
                <mesh
                  key={`spin-${ch}`}
                  position={[
                    (ch - 1.5) * servoPitch,
                    servoBaseH + servoPinH * 0.5,
                    row.z,
                  ]}
                  castShadow={castShadow}
                >
                  <boxGeometry args={[0.00062, servoPinH, 0.00062]} />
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
          ))}
        </group>
      ))}

      {/* ─── Green 2-Pin V+ / GND Screw Terminal Block (-Z, -X) ───────────── */}
      <group position={[termX, boardTopY, termZ]}>
        <RoundedBox
          args={[termL, termH, termD]}
          position={[0, termH * 0.5, 0]}
          radius={Math.min(0.0006, termD * 0.08)}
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
        {/* Center divider ridge */}
        <mesh position={[0, termH + 0.00014, 0]}>
          <boxGeometry args={[0.00045, 0.00028, termD * 0.9]} />
          <meshStandardMaterial
            color="#166534"
            roughness={0.48}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {([-0.5, 0.5] as const).map((lane, idx) => {
          const lx = lane * termPitch;
          const wellR = Math.min(termD * 0.24, termPitch * 0.34);
          const mouthW = termPitch * 0.68;
          const mouthH = termH * 0.46;
          return (
            <group key={`t-pole-${idx}`} position={[lx, 0, 0]}>
              {/* Outward (-Z) wire-entry mouth */}
              <mesh position={[0, termH * 0.36, -(termD * 0.5 + 0.00004)]}>
                <boxGeometry args={[mouthW, mouthH, 0.00026]} />
                <meshStandardMaterial
                  color="#0f172a"
                  roughness={0.94}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
              {/* Brass rising-clamp cage */}
              <mesh position={[0, termH * 0.32, -termD * 0.43]}>
                <boxGeometry
                  args={[mouthW * 0.78, mouthH * 0.62, termD * 0.16]}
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
              {/* Top screw well & slotted nickel clamp screw */}
              <mesh
                position={[0, termH + 0.00005, 0]}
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
              <mesh position={[0, termH - 0.00032, 0]}>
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
              <mesh position={[0, termH + 0.00006, 0]}>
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

      {/* ─── Bulk Electrolytic Capacitor C1 (-Z, center-left) ──────────────── */}
      <group position={[capX, boardTopY, capZ]}>
        <mesh position={[0, capH * 0.03, 0]}>
          <cylinderGeometry args={[capR * 0.96, capR, capH * 0.06, 22]} />
          <meshStandardMaterial
            color="#171b22"
            roughness={0.8}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh
          position={[0, capH * 0.06 + (capH * 0.94) * 0.5, 0]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <cylinderGeometry args={[capR, capR, capH * 0.94, 24]} />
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
        {/* Lower crimp groove */}
        <mesh position={[0, capH * 0.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[capR * 0.99, capR * 0.04, 6, 22]} />
          <meshStandardMaterial
            color="#0f172a"
            roughness={0.62}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {/* White negative (−) stripe facing +X (GND side) */}
        <mesh position={[capR * 0.88, capH * 0.52, 0]}>
          <boxGeometry args={[capR * 0.28, capH * 0.84, capR * 0.44]} />
          <meshStandardMaterial
            color="#e2e8f0"
            roughness={0.48}
            transparent={preview}
            opacity={preview ? 0.48 : 0.92}
            depthWrite={depthWrite}
          />
        </mesh>
        {/* Brushed aluminum K-vent top cap */}
        <mesh position={[0, capH - 0.00016, 0]}>
          <cylinderGeometry args={[capR * 0.84, capR * 0.84, 0.00038, 22]} />
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.9}
            roughness={0.24}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[0, capH + 0.00004, 0]}>
          <boxGeometry args={[capR * 1.15, 0.00008, 0.00016]} />
          <meshStandardMaterial
            color="#64748b"
            metalness={0.6}
            roughness={0.5}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[0, capH + 0.00004, 0]}>
          <boxGeometry args={[0.00016, 0.00008, capR * 1.15]} />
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

      {/* ─── PCA9685PW TSSOP-28 Main Controller IC (U1, 28 fine leads) ─────── */}
      <group position={[icX, boardTopY, icZ]}>
        <RoundedBox
          args={[icL, icH, icW]}
          position={[0, icH * 0.5, 0]}
          radius={Math.min(0.00022, icH * 0.16)}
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
        {chipTex && (
          <mesh
            position={[0, icH + 0.00004, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[icL * 0.9, icW * 0.88]} />
            <meshStandardMaterial
              map={chipTex}
              transparent
              opacity={preview ? 0.45 : 0.94}
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}
        {/* Pin-1 dot */}
        <mesh
          position={[-icL * 0.39, icH + 0.00005, icW * 0.3]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[0.00032, 12]} />
          <meshStandardMaterial
            color="#94a3b8"
            roughness={0.6}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {/* 28 silver gull-wing leads (14 on -Z, 14 on +Z) */}
        {([-1, 1] as const).map((zSide) =>
          Array.from({ length: 14 }, (_, pin) => (
            <group
              key={`u1-lead-${zSide}-${pin}`}
              position={[(pin - 6.5) * (icL * 0.068), 0, zSide * icW * 0.5]}
            >
              <mesh
                position={[0, 0.00034, zSide * 0.00034]}
                rotation={[zSide * 0.52, 0, 0]}
              >
                <boxGeometry args={[0.00024, 0.00022, 0.0007]} />
                <meshStandardMaterial
                  color="#d5dbe3"
                  metalness={0.94}
                  roughness={0.22}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
              <mesh position={[0, 0.00014, zSide * 0.00074]}>
                <boxGeometry args={[0.00026, 0.00022, 0.0005]} />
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
          ))
        )}
      </group>

      {/* ─── A0–A5 Split Gold I2C Address Solder Jumper Pads (-Z edge) ────── */}
      {addrXs.map((ax, idx) => (
        <group key={`addr-${idx}`} position={[ax, boardTopY + 0.00014, addrZ]}>
          {([-1, 1] as const).map((half) => (
            <mesh key={`jp-${half}`} position={[half * 0.00055, 0, 0]}>
              <boxGeometry args={[0.0008, 0.00008, 0.0012]} />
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
      ))}

      {/* ─── 4 × 220 Ω SMD Resistor Networks (RN1–RN4) behind servo banks ──── */}
      {blockCenters.map((bx, idx) => (
        <group key={`rn-${idx}`} position={[bx, boardTopY, w * 0.036]}>
          <mesh position={[0, 0.00032, 0]} castShadow={castShadow}>
            <boxGeometry args={[0.0046, 0.00064, 0.00145]} />
            <meshStandardMaterial
              color="#111827"
              roughness={0.5}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          {([-1.5, -0.5, 0.5, 1.5] as const).map((c) =>
            ([-1, 1] as const).map((zSide) => (
              <mesh
                key={`rn-t-${c}-${zSide}`}
                position={[c * 0.00112, 0.00032, zSide * 0.00072]}
              >
                <boxGeometry args={[0.00052, 0.00066, 0.0003]} />
                <meshStandardMaterial
                  color="#cbd5e1"
                  metalness={0.92}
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

      {/* ─── Reverse-Polarity P-MOSFET (Q1) & SMD Pull-Ups / Bypass Caps ──── */}
      <group position={[-l * 0.345, boardTopY, -w * 0.005]}>
        <RoundedBox
          args={[0.0029, 0.00095, 0.0015]}
          position={[0, 0.00048, 0]}
          radius={0.00018}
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
        {[
          [-0.0009, 0.001],
          [0.0009, 0.001],
          [0, -0.001],
        ].map(([lx, lz], i) => (
          <mesh key={`q1-l-${i}`} position={[lx, 0.00022, lz]}>
            <boxGeometry args={[0.00046, 0.00044, 0.00055]} />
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

      {[
        { pos: [l * 0.255, -w * 0.145] as const, args: [0.002, 0.00062, 0.0011] as const, body: "#111827" },
        { pos: [l * 0.255, -w * 0.235] as const, args: [0.002, 0.00062, 0.0011] as const, body: "#111827" },
        { pos: [l * 0.302, -w * 0.25] as const, args: [0.0022, 0.0008, 0.00125] as const, body: "#b5854b" },
      ].map((smd, idx) => (
        <group key={`smd-${idx}`} position={[smd.pos[0], boardTopY, smd.pos[1]]}>
          <mesh position={[0, smd.args[1] * 0.5, 0]}>
            <boxGeometry args={[smd.args[0] * 0.66, smd.args[1], smd.args[2]]} />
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
              key={`smd-e-${s}`}
              position={[s * smd.args[0] * 0.4, smd.args[1] * 0.5, 0]}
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

      {/* Glowing green SMD PWR indicator LED (+X, -Z) */}
      <group position={[l * 0.302, boardTopY, -w * 0.175]}>
        <mesh position={[0, 0.00034, 0]}>
          <boxGeometry args={[0.0019, 0.00068, 0.00115]} />
          <meshStandardMaterial
            color="#f8fafc"
            roughness={0.45}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[0, 0.0006, 0]}>
          <boxGeometry args={[0.0011, 0.0004, 0.00095]} />
          <meshStandardMaterial
            color="#22c55e"
            emissive="#4ade80"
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