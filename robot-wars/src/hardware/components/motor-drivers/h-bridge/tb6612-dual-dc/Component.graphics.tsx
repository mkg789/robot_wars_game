import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

const TOP_EDGE_PINS = [
  "VM",
  "VCC",
  "GND",
  "AO1",
  "AO2",
  "BO2",
  "BO1",
  "GND",
] as const; // -Z edge, -X -> +X

const BOTTOM_EDGE_PINS = [
  "PWMA",
  "AIN2",
  "AIN1",
  "STBY",
  "BIN1",
  "BIN2",
  "PWMB",
  "GND",
] as const; // +Z edge, -X -> +X

function createTb6612ChipTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 256;
  const H = 160;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "rgba(226, 232, 240, 0.86)";
  ctx.font = "800 36px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("TB6612", W * 0.52, H * 0.36);

  ctx.fillStyle = "rgba(203, 213, 225, 0.82)";
  ctx.font = "700 28px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("FNG", W * 0.52, H * 0.62);

  ctx.fillStyle = "rgba(148, 163, 184, 0.72)";
  ctx.font = "600 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("TOSHIBA • 1.2A", W * 0.52, H * 0.84);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createTb6612SilkscreenTexture(params: {
  l: number;
  w: number;
  pinPitch: number;
  pinZ: number;
  padHoleR: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { l, w, pinPitch, pinZ, padHoleR } = params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / l + 0.5) * W;
  const py = (zM: number) => (zM / w + 0.5) * H;

  ctx.clearRect(0, 0, W, H);

  // Subtle perimeter PCB silkscreen border
  ctx.strokeStyle = "rgba(248, 250, 252, 0.36)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Faint copper-trace routing hints under soldermask
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(px(-3.5 * pinPitch), py(-pinZ));
  ctx.lineTo(px(-l * 0.34), py(-w * 0.145));
  ctx.moveTo(px(-l * 0.25), py(-w * 0.145));
  ctx.lineTo(px(-l * 0.15), py(-w * 0.145));
  ctx.moveTo(px(l * 0.21), py(-w * 0.135));
  ctx.lineTo(px(l * 0.335), py(-w * 0.135));
  ctx.stroke();

  // Dual 8-pin inward-facing silkscreen legends
  ctx.textBaseline = "middle";
  ctx.font = "800 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.94)";

  for (let i = 0; i < 8; i++) {
    const xM = (i - 3.5) * pinPitch;
    const xPx = px(xM);

    // -Z edge (top): text ends beside pad and runs inward toward +Z
    ctx.save();
    ctx.translate(xPx, py(-pinZ) + 27);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "right";
    ctx.fillStyle =
      i === 0 ? "#fef08a" : "rgba(248, 250, 252, 0.94)";
    ctx.fillText(TOP_EDGE_PINS[i], 0, 0);
    ctx.restore();

    // +Z edge (bottom): text starts beside pad and runs inward toward -Z
    ctx.save();
    ctx.translate(xPx, py(pinZ) - 27);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(248, 250, 252, 0.94)";
    ctx.fillText(BOTTOM_EDGE_PINS[i], 0, 0);
    ctx.restore();
  }

  // Component designators placed in clear zones flanking U1
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.84)";
  ctx.fillText("C1", px(-l * 0.34), py(-w * 0.055));
  ctx.fillText("C3", px(l * 0.335), py(-w * 0.055));
  ctx.fillText("PWR", px(-l * 0.33), py(w * 0.22));
  ctx.fillText("U1", px(-l * 0.145), py(-w * 0.2));

  // Cut transparent holes cleanly over all 16 plated header holes
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 8; i++) {
    const xM = (i - 3.5) * pinPitch;
    for (const sz of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(
        px(xM),
        py(sz * pinZ),
        ((padHoleR * 1.08) / l) * W,
        ((padHoleR * 1.08) / w) * H,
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

export function Tb6612DualDcGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.012, size[0]); // 0.020 m
  const h = Math.max(0.0025, size[1]); // 0.004 m
  const w = Math.max(0.012, size[2]); // 0.020 m

  // FR-4 PCB substrate resting flush at y = -h/2
  const pcbH = Math.min(0.0016, Math.max(0.001, h * 0.36));
  const boardBottomY = -h * 0.5;
  const boardTopY = boardBottomY + pcbH;
  const maxCompH = Math.max(0.0014, h - pcbH);
  const bevelT = Math.min(0.00012, pcbH * 0.1);
  const bevelS = Math.min(0.00018, Math.min(l, w) * 0.012);
  const cornerR = Math.min(0.001, Math.min(l, w) * 0.055);

  // Dual 8-pin plated header rows along ±Z edges (near 2.54 mm DIP pitch)
  const pinPitch = l * 0.122;
  const pinZ = w * 0.41;
  const padOuterR = Math.min(pinPitch * 0.34, w * 0.042);
  const padHoleR = padOuterR * 0.56;

  // Central SSOP-24 TB6612FNG IC (12 gull-wing leads on -Z, 12 on +Z)
  const icL = l * 0.41;
  const icW = w * 0.255;
  const icH = Math.min(0.0015, maxCompH * 0.62);

  // Bulk tantalum SMD cap on VM (-X, -Z) strictly inside +h/2
  const c1L = Math.min(0.0032, l * 0.145);
  const c1W = Math.min(0.0019, w * 0.095);
  const c1H = Math.min(0.0019, maxCompH * 0.78);

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Extruded FR-4 PCB with 16 cut-through plated header holes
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

    for (let i = 0; i < 8; i++) {
      const pxPos = (i - 3.5) * pinPitch;
      for (const sz of [-1, 1] as const) {
        const hole = new THREE.Path();
        hole.absarc(pxPos, -sz * pinZ, padHoleR, 0, Math.PI * 2, true);
        shape.holes.push(hole);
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
  }, [bevelS, bevelT, cornerR, l, padHoleR, pcbH, pinPitch, pinZ, w]);
  useDeferredDispose(pcbGeo);

  const silkscreenTex = useMemo(
    () =>
      createTb6612SilkscreenTexture({
        l,
        w,
        pinPitch,
        pinZ,
        padHoleR,
      }),
    [l, padHoleR, pinPitch, pinZ, w]
  );
  const chipTex = useMemo(() => createTb6612ChipTexture(), []);
  useDeferredDispose(silkscreenTex);
  useDeferredDispose(chipTex);

  return (
    <group>
      {/* Red FR-4 PCB substrate resting flush at y = -h/2 */}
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

      {/* Crisp white silkscreen with cutouts punched over all 16 header holes */}
      {silkscreenTex && (
        <mesh
          position={[0, boardTopY + 0.00011, 0]}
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

      {/* Dual 8-pin ENIG gold plated through-hole pad rows (square Pin-1 pad on VM) */}
      {Array.from({ length: 8 }, (_, i) => {
        const pxPos = (i - 3.5) * pinPitch;
        return ([-1, 1] as const).map((sz) => {
          const isPin1 = i === 0 && sz === -1; // VM
          return (
            <group
              key={`pad-${i}-${sz}`}
              position={[pxPos, boardTopY + 0.00014, sz * pinZ]}
            >
              {isPin1 ? (
                <>
                  <mesh>
                    <boxGeometry
                      args={[padOuterR * 1.9, 0.00008, padOuterR * 1.9]}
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
                    position={[0, 0.00005, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                  >
                    <circleGeometry args={[padHoleR * 1.02, 14]} />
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
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[padHoleR * 1.02, padOuterR, 18]} />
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

              {/* Bottom-side plated gold ring seated flush inside boardBottomY */}
              <mesh
                position={[0, -pcbH - 0.00011, 0]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[padHoleR * 1.02, padOuterR, 18]} />
                <meshStandardMaterial
                  color="#d8b24c"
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

      {/* ─── Central SSOP-24 Toshiba TB6612FNG IC (U1) ─────────────────────── */}
      <group position={[0, boardTopY, 0]}>
        <RoundedBox
          args={[icL, icH, icW]}
          position={[0, icH * 0.5, 0]}
          radius={Math.min(0.00024, icH * 0.16)}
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

        {/* Laser-etched TB6612FNG package marking */}
        {chipTex && (
          <mesh
            position={[0, icH + 0.00004, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[icL * 0.88, icW * 0.88]} />
            <meshStandardMaterial
              map={chipTex}
              transparent
              opacity={preview ? 0.45 : 0.92}
              roughness={0.55}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* Pin-1 laser dot at -X, -Z corner */}
        <mesh
          position={[-icL * 0.37, icH + 0.00005, -icW * 0.32]}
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

        {/* 24 fine silver gull-wing leads (12 along -Z, 12 along +Z) */}
        {([-1, 1] as const).map((zSide) =>
          Array.from({ length: 12 }, (_, pin) => {
            const lx = (pin - 5.5) * (icL * 0.078);
            return (
              <group
                key={`ssop-lead-${zSide}-${pin}`}
                position={[lx, 0, zSide * icW * 0.5]}
              >
                <mesh
                  position={[0, 0.00036, zSide * 0.00032]}
                  rotation={[zSide * 0.52, 0, 0]}
                >
                  <boxGeometry args={[0.00024, 0.00022, 0.00068]} />
                  <meshStandardMaterial
                    color="#d5dbe3"
                    metalness={0.94}
                    roughness={0.22}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>
                <mesh position={[0, 0.00014, zSide * 0.00072]}>
                  <boxGeometry args={[0.00026, 0.00022, 0.00052]} />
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
            );
          })
        )}
      </group>

      {/* ─── VM Bulk SMD Tantalum Capacitor (C1, -X / -Z) ─────────────────── */}
      <group position={[-l * 0.34, boardTopY, -w * 0.145]}>
        <RoundedBox
          args={[c1L, c1H, c1W]}
          position={[0, c1H * 0.5, 0]}
          radius={Math.min(0.00025, c1H * 0.14)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#eab308"
            metalness={0.08}
            roughness={0.42}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        {/* Dark brown anode (+) polarity band toward -X (VM side) */}
        <mesh position={[-c1L * 0.36, c1H + 0.00003, 0]}>
          <boxGeometry args={[c1L * 0.14, 0.00008, c1W * 0.94]} />
          <meshStandardMaterial
            color="#713f12"
            roughness={0.62}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {/* Wrapped silver end-cap solder terminals */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={`c1-end-${side}`}
            position={[side * (c1L * 0.49), c1H * 0.28, 0]}
          >
            <boxGeometry args={[0.00032, c1H * 0.56, c1W * 0.72]} />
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

      {/* ─── Decoupling Ceramic Caps (C2, C3) & Pull-Down/Ballast Resistors ── */}
      {[
        // C2: VCC ceramic bypass cap
        {
          pos: [-l * 0.34, boardTopY, w * 0.03] as const,
          args: [0.0021, 0.00085, 0.0012] as const,
          body: "#b5854b",
        },
        // C3: Motor VM output ceramic cap (+X)
        {
          pos: [l * 0.335, boardTopY, -w * 0.135] as const,
          args: [0.0026, 0.0011, 0.00145] as const,
          body: "#b5854b",
        },
        // R1 / R2: 0603 STBY & damping resistors (+X)
        {
          pos: [l * 0.335, boardTopY, w * 0.03] as const,
          args: [0.0017, 0.00056, 0.00095] as const,
          body: "#111827",
        },
        {
          pos: [l * 0.335, boardTopY, w * 0.14] as const,
          args: [0.0017, 0.00056, 0.00095] as const,
          body: "#111827",
        },
        // R3: PWR LED series resistor (-X)
        {
          pos: [-l * 0.385, boardTopY, w * 0.145] as const,
          args: [0.0013, 0.00052, 0.00085] as const,
          body: "#111827",
        },
      ].map((smd, idx) => (
        <group
          key={`smd-${idx}`}
          position={[smd.pos[0], smd.pos[1], smd.pos[2]]}
        >
          <mesh position={[0, smd.args[1] * 0.5, 0]}>
            <boxGeometry
              args={[smd.args[0] * 0.66, smd.args[1], smd.args[2]]}
            />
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

      {/* Glowing green SMD VCC PWR indicator LED (-X / +Z) */}
      <group position={[-l * 0.3, boardTopY, w * 0.145]}>
        <mesh position={[0, 0.0003, 0]}>
          <boxGeometry args={[0.0016, 0.0006, 0.00095]} />
          <meshStandardMaterial
            color="#f8fafc"
            roughness={0.45}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[0, 0.00054, 0]}>
          <boxGeometry args={[0.00095, 0.00036, 0.0008]} />
          <meshStandardMaterial
            color="#22c55e"
            emissive="#4ade80"
            emissiveIntensity={preview ? 0.25 : 0.82}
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