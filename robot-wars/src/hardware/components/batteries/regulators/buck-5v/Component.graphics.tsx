import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createVChipCapTopTexture(
  valueLine: string,
  voltLine: string
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  // Clip cleanly to circular aluminum top
  ctx.save();
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.48, 0, Math.PI * 2);
  ctx.clip();

  // Black half-moon negative (−) polarity mark on canvas top (-Z / GND when rotated -PI/2 on X)
  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 0, size, size * 0.31);

  // Etched capacitor markings across lower aluminum region
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.font = "800 50px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(valueLine, size * 0.5, size * 0.54);

  ctx.font = "700 34px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(30, 41, 59, 0.82)";
  ctx.fillText(voltLine, size * 0.5, size * 0.78);

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createDrumInductorTopTexture(code = "330"): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  // Shielded drum-core circular slot ring distinguishing LM2596 33 µH coil from flat boost blocks
  ctx.strokeStyle = "rgba(15, 23, 42, 0.65)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(180, 118, 52, 0.32)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.445, 0, Math.PI * 2);
  ctx.stroke();

  // Stamped inductance marking
  ctx.fillStyle = "rgba(226, 232, 240, 0.9)";
  ctx.font = "800 76px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(code, size * 0.5, size * 0.52);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createBuckSilkscreenTexture(params: {
  l: number;
  w: number;
  holeX: number;
  holeR: number;
  padX: number;
  padZ: number;
  padL: number;
  padW: number;
  padHoleR: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 1024;
  const H = 560;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { l, w, holeX, holeR, padX, padZ, padL, padW, padHoleR } = params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / l + 0.5) * W;
  const py = (zM: number) => (zM / w + 0.5) * H;

  ctx.clearRect(0, 0, W, H);

  // Perimeter silkscreen frame
  ctx.strokeStyle = "rgba(248, 250, 252, 0.46)";
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  // Subtle heavy-current trace routing hints connecting pads -> stage
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(px(-padX), py(padZ));
  ctx.lineTo(px(-l * 0.255), py(w * 0.255));
  ctx.moveTo(px(-padX), py(-padZ));
  ctx.lineTo(px(-l * 0.08), py(-w * 0.235));
  ctx.moveTo(px(l * 0.14), py(w * 0.22));
  ctx.lineTo(px(padX), py(padZ));
  ctx.moveTo(px(l * 0.255), py(-w * 0.24));
  ctx.lineTo(px(padX), py(-padZ));
  ctx.stroke();

  // Corner terminal legends outside the solder pads
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 32px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.94)";
  ctx.fillText("IN+", px(-padX), py(w * 0.44));
  ctx.fillText("IN−", px(-padX), py(-w * 0.44));
  ctx.fillText("OUT+", px(padX), py(w * 0.44));
  ctx.fillText("OUT−", px(padX), py(-w * 0.44));

  // Component designators along clear perimeter strips
  ctx.font = "700 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
  ctx.fillText("C1", px(-l * 0.255), py(w * 0.455));
  ctx.fillText("L1", px(0), py(w * 0.46));
  ctx.fillText("C2", px(l * 0.255), py(w * 0.455));
  ctx.fillText("D1", px(-l * 0.26), py(-w * 0.435));
  ctx.fillText("U1", px(-l * 0.04), py(-w * 0.458));
  ctx.fillText("RV1", px(l * 0.215), py(-w * 0.435));

  // Center-channel labels placed in clear gaps flanking L1
  ctx.font = "700 20px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.78)";
  ctx.fillText("BUCK →", px(-l * 0.228), py(w * 0.032));

  ctx.font = "800 21px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
  ctx.fillText("5V 3A", px(l * 0.2), py(w * 0.038));

  ctx.font = "700 17px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
  ctx.fillText("PWR", px(l * 0.318), py(w * 0.038));

  // Transparent cutouts punched cleanly over 2 M3 holes and 4 corner solder pads
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";

  for (const sx of [-1, 1] as const) {
    ctx.beginPath();
    ctx.ellipse(
      px(sx * holeX),
      py(0),
      ((holeR * 1.15) / l) * W,
      ((holeR * 1.15) / w) * H,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const x = px(sx * padX - padL * 0.52);
      const y = py(sz * padZ - padW * 0.52);
      ctx.fillRect(x, y, ((padL * 1.04) / l) * W, ((padW * 1.04) / w) * H);

      ctx.beginPath();
      ctx.ellipse(
        px(sx * padX),
        py(sz * padZ),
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

function VChipAluminumCap({
  position,
  baseSize,
  canRadius,
  height,
  baseGeo,
  topTex,
  preview,
  opacity,
  depthWrite,
  castShadow,
  receiveShadow,
  emissive,
  selected,
}: {
  position: [number, number, number];
  baseSize: number;
  canRadius: number;
  height: number;
  baseGeo: THREE.BufferGeometry;
  topTex: THREE.CanvasTexture | null;
  preview: boolean;
  opacity: number;
  depthWrite: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  emissive: string;
  selected: boolean;
}) {
  const baseH = Math.min(0.001, height * 0.1);
  const canH = Math.max(0.002, height - baseH);

  return (
    <group position={position}>
      {/* Dual wide silver SMD lead tabs protruding slightly on ±Z */}
      {([-1, 1] as const).map((zSide) => (
        <mesh
          key={`vcap-tab-${zSide}`}
          position={[0, 0.00018, zSide * (baseSize * 0.51)]}
        >
          <boxGeometry args={[baseSize * 0.24, 0.00036, baseSize * 0.14]} />
          <meshStandardMaterial
            color="#d5dbe3"
            metalness={0.94}
            roughness={0.2}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}

      {/* Chamfered black phenolic base plate (+Z corners chamfered = positive) */}
      <mesh
        geometry={baseGeo}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#171b22"
          metalness={0.06}
          roughness={0.72}
          emissive={emissive}
          emissiveIntensity={selected ? 0.1 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Brushed aluminum cylindrical capacitor can */}
      <mesh
        position={[0, baseH + canH * 0.5, 0]}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <cylinderGeometry args={[canRadius, canRadius, canH, 28]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.86}
          roughness={0.24}
          emissive={emissive}
          emissiveIntensity={selected ? 0.12 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Rolled crimp waist groove near bottom of aluminum can */}
      <mesh position={[0, baseH + canH * 0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[canRadius * 0.995, canRadius * 0.036, 6, 26]} />
        <meshStandardMaterial
          color="#64748b"
          metalness={0.7}
          roughness={0.42}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Slight upper rolled lip */}
      <mesh position={[0, height - 0.00018, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[canRadius * 0.95, canRadius * 0.04, 6, 26]} />
        <meshStandardMaterial
          color="#e2e8f0"
          metalness={0.9}
          roughness={0.22}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Top stamped rating & black negative (−) half-moon band facing -Z */}
      {topTex && (
        <mesh position={[0, height + 0.00004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[canRadius * 0.92, 26]} />
          <meshStandardMaterial
            map={topTex}
            transparent
            opacity={preview ? 0.45 : 0.94}
            roughness={0.48}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

export function Buck5vGraphics({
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

  // 2 symmetric M3 mounting holes on ±X midline
  const holeX = l * 0.432;
  const holeR = Math.min(0.00145, w * 0.062);
  const holeRingOuterR = holeR * 1.48;

  // 4 corner wire-solder pads (IN+ / IN− at −X, OUT+ / OUT− at +X)
  const padX = l * 0.425;
  const padZ = w * 0.285;
  const padL = l * 0.1;
  const padW = w * 0.184;
  const padHoleR = Math.min(padL, padW) * 0.28;

  // SMD V-chip aluminum electrolytic capacitors (C1 input 35V taller, C2 output shorter)
  const capBaseS = Math.min(l * 0.165, w * 0.305);
  const capBaseH = Math.min(0.001, maxCompH * 0.082);
  const capR = capBaseS * 0.45;
  const capH1 = Math.min(0.0102, maxCompH * 0.82);
  const capH2 = Math.min(0.0086, maxCompH * 0.7);
  const c1Pos: [number, number, number] = [-l * 0.255, boardTopY, w * 0.255];
  const c2Pos: [number, number, number] = [l * 0.255, boardTopY, w * 0.255];

  // Shielded drum-core "330" (33 µH) power inductor (L1)
  const indL = l * 0.26;
  const indW = w * 0.41;
  const indH = Math.min(0.0072, maxCompH * 0.58);
  const indX = 0;
  const indZ = w * 0.215;

  // LM2596S TO-263-5 buck switching IC (U1)
  const icL = l * 0.2;
  const icW = w * 0.275;
  const icH = Math.min(0.0041, maxCompH * 0.34);
  const icX = -l * 0.04;
  const icZ = -w * 0.235;

  // SS34 Schottky freewheeling diode (D1)
  const diodeL = l * 0.138;
  const diodeW = w * 0.168;
  const diodeH = Math.min(0.0024, maxCompH * 0.24);
  const diodeX = -l * 0.26;
  const diodeZ = -w * 0.245;

  // Blue 3296W multi-turn precision trimpot (RV1)
  const potL = l * 0.214;
  const potW = w * 0.2;
  const potH = Math.min(0.0096, maxCompH * 0.78);
  const potScrewH = Math.min(0.0014, maxCompH * 0.12);
  const potX = l * 0.215;
  const potZ = -w * 0.24;

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Extruded FR-4 PCB with 2 cut-through M3 holes and 4 plated wire holes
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
      const m3Hole = new THREE.Path();
      m3Hole.absarc(sx * holeX, 0, holeR, 0, Math.PI * 2, true);
      shape.holes.push(m3Hole);

      for (const sz of [-1, 1] as const) {
        const wireHole = new THREE.Path();
        wireHole.absarc(sx * padX, -sz * padZ, padHoleR, 0, Math.PI * 2, true);
        shape.holes.push(wireHole);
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
  }, [bevelS, bevelT, cornerR, holeR, holeX, l, padHoleR, padX, padZ, pcbH, w]);
  useDeferredDispose(pcbGeo);

  // Shared chamfered-square base for SMD V-chip capacitors (rotated -PI/2 X: shape -Y -> +Z chamfered positive side)
  const vChipBaseGeo = useMemo(() => {
    const hs = capBaseS * 0.5;
    const ch = capBaseS * 0.2;
    const shape = new THREE.Shape();
    // Positive chamfered corners at y = -hs (+Z); square negative corners at y = +hs (-Z)
    shape.moveTo(-hs + ch, -hs);
    shape.lineTo(hs - ch, -hs);
    shape.lineTo(hs, -hs + ch);
    shape.lineTo(hs, hs);
    shape.lineTo(-hs, hs);
    shape.lineTo(-hs, -hs + ch);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: capBaseH,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [capBaseH, capBaseS]);
  useDeferredDispose(vChipBaseGeo);

  const silkscreenTex = useMemo(
    () =>
      createBuckSilkscreenTexture({
        l,
        w,
        holeX,
        holeR,
        padX,
        padZ,
        padL,
        padW,
        padHoleR,
      }),
    [holeR, holeX, l, padHoleR, padL, padW, padX, padZ, w]
  );
  useDeferredDispose(silkscreenTex);

  const capInTopTex = useMemo(() => createVChipCapTopTexture("220", "35V"), []);
  const capOutTopTex = useMemo(() => createVChipCapTopTexture("220", "16V"), []);
  const inductorTopTex = useMemo(() => createDrumInductorTopTexture("330"), []);
  useDeferredDispose(capInTopTex);
  useDeferredDispose(capOutTopTex);
  useDeferredDispose(inductorTopTex);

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

      {/* Silkscreen layer punched cleanly around holes and wire pads */}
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
      {([-1, 1] as const).map((sx) => (
        <group key={`m3-ring-${sx}`} position={[sx * holeX, 0, 0]}>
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

      {/* 4 corner plated wire-solder pads (IN+ / IN−, OUT+ / OUT−) */}
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <group
            key={`pad-${sx}-${sz}`}
            position={[sx * padX, boardTopY, sz * padZ]}
          >
            <RoundedBox
              args={[padL, 0.00024, padW]}
              position={[0, 0.00012, 0]}
              radius={Math.min(0.0006, padW * 0.14)}
              smoothness={2}
              receiveShadow={receiveShadow}
            >
              <meshStandardMaterial
                color="#d8b24c"
                metalness={0.92}
                roughness={0.22}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </RoundedBox>
            <mesh
              position={[0, 0.00026, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <circleGeometry args={[padHoleR * 1.02, 18]} />
              <meshStandardMaterial
                color="#141a22"
                roughness={0.92}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh
              position={[0, 0.00027, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[padHoleR * 0.96, padHoleR * 1.48, 20]} />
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
        ))
      )}

      {/* Dual SMD V-chip brushed-aluminum electrolytic capacitors (C1, C2) */}
      <VChipAluminumCap
        position={c1Pos}
        baseSize={capBaseS}
        canRadius={capR}
        height={capH1}
        baseGeo={vChipBaseGeo}
        topTex={capInTopTex}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />
      <VChipAluminumCap
        position={c2Pos}
        baseSize={capBaseS}
        canRadius={capR}
        height={capH2}
        baseGeo={vChipBaseGeo}
        topTex={capOutTopTex}
        preview={preview}
        opacity={opacity}
        depthWrite={depthWrite}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        emissive={emissive}
        selected={selected}
      />

      {/* Shielded drum-core "330" (33 µH) ferrite power inductor (L1) */}
      <group position={[indX, boardTopY, indZ]}>
        {([-1, 1] as const).map((side) => (
          <mesh
            key={`ind-pad-${side}`}
            position={[side * (indL * 0.5 - 0.0004), indH * 0.14, 0]}
          >
            <boxGeometry args={[0.0014, indH * 0.28, indW * 0.44]} />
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

        {/* Outer ferrite shield skirt */}
        <RoundedBox
          args={[indL, indH, indW]}
          position={[0, indH * 0.5, 0]}
          radius={Math.min(0.0016, indH * 0.22)}
          smoothness={3}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#29303a"
            metalness={0.18}
            roughness={0.56}
            emissive={emissive}
            emissiveIntensity={selected ? 0.12 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* Slightly raised inner drum-core disk */}
        <mesh position={[0, indH + 0.00005, 0]}>
          <cylinderGeometry
            args={[Math.min(indL, indW) * 0.41, Math.min(indL, indW) * 0.41, 0.00018, 28]}
          />
          <meshStandardMaterial
            color="#333c48"
            metalness={0.2}
            roughness={0.52}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Stamped "330" + drum-core ring texture */}
        {inductorTopTex && (
          <mesh
            position={[0, indH + 0.00016, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[indL * 0.88, indW * 0.88]} />
            <meshStandardMaterial
              map={inductorTopTex}
              transparent
              opacity={preview ? 0.45 : 0.94}
              roughness={0.58}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {/* LM2596S TO-263-5 buck switching regulator IC (U1) + thermal copper pad & vias */}
      <group position={[icX, boardTopY, icZ]}>
        {/* Solder-mask-cleared thermal copper landing pad */}
        <mesh position={[0, 0.00008, -icW * 0.34]}>
          <boxGeometry args={[icL * 1.14, 0.00016, icW * 0.86]} />
          <meshStandardMaterial
            color="#b89844"
            metalness={0.78}
            roughness={0.34}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* 4 thermal stitching vias flanking the LM2596S copper heatsink tab */}
        {([-1, 1] as const).map((sx) =>
          ([-0.46, -0.16] as const).map((zRatio, idx) => (
            <group
              key={`th-via-${sx}-${idx}`}
              position={[sx * (icL * 0.515), 0.00017, icW * zRatio]}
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

        {/* Exposed tinned copper heatsink tab along -Z edge */}
        <mesh position={[0, 0.00038, -icW * 0.58]}>
          <boxGeometry args={[icL * 0.86, 0.00076, icW * 0.26]} />
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.94}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Molded black epoxy package body */}
        <RoundedBox
          args={[icL, icH, icW]}
          position={[0, icH * 0.5, 0]}
          radius={Math.min(0.0004, icH * 0.12)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#151a22"
            metalness={0.1}
            roughness={0.48}
            emissive={emissive}
            emissiveIntensity={selected ? 0.12 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* 5 silver gull-wing leads exiting +Z */}
        {([-2, -1, 0, 1, 2] as const).map((i) => (
          <group key={`ic-lead-${i}`} position={[i * (icL * 0.19), 0, icW * 0.5]}>
            <mesh position={[0, 0.00055, 0.00045]} rotation={[0.6, 0, 0]}>
              <boxGeometry args={[icL * 0.095, 0.00034, 0.0012]} />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.92}
                roughness={0.22}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh position={[0, 0.00018, 0.00105]}>
              <boxGeometry args={[icL * 0.105, 0.00028, 0.0009]} />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.92}
                roughness={0.22}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        ))}

        {/* Laser-etched pin-1 orientation dot */}
        <mesh
          position={[-icL * 0.34, icH + 0.00005, icW * 0.3]}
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
      </group>

      {/* SS34 Schottky freewheeling diode (D1, cathode band toward +X switch node) */}
      <group position={[diodeX, boardTopY, diodeZ]}>
        {([-1, 1] as const).map((side) => (
          <mesh
            key={`diode-lead-${side}`}
            position={[side * (diodeL * 0.52), 0.00035, 0]}
          >
            <boxGeometry args={[0.0012, 0.0007, diodeW * 0.56]} />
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
          args={[diodeL, diodeH, diodeW]}
          position={[0, diodeH * 0.5, 0]}
          radius={Math.min(0.00035, diodeH * 0.15)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#171d25"
            metalness={0.08}
            roughness={0.5}
            emissive={emissive}
            emissiveIntensity={selected ? 0.1 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        <mesh position={[diodeL * 0.32, diodeH + 0.00004, 0]}>
          <boxGeometry args={[diodeL * 0.12, 0.00009, diodeW * 0.94]} />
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

      {/* Blue 3296W multi-turn precision trimmer potentiometer (RV1) */}
      <group position={[potX, boardTopY, potZ]}>
        <RoundedBox
          args={[potL, potH, potW]}
          position={[0, potH * 0.5, 0]}
          radius={Math.min(0.00045, potW * 0.09)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#1d6fd6"
            metalness={0.05}
            roughness={0.4}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        <mesh position={[potL * 0.24, potH + potScrewH * 0.42, 0]}>
          <cylinderGeometry
            args={[potW * 0.28, potW * 0.3, potScrewH * 0.84, 18]}
          />
          <meshStandardMaterial
            color="#d4af37"
            metalness={0.94}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[potL * 0.24, potH + potScrewH * 0.86, 0]}>
          <boxGeometry args={[potW * 0.44, 0.00018, potW * 0.08]} />
          <meshStandardMaterial
            color="#473308"
            roughness={0.85}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      </group>

      {/* SMD MLCC input bypass cap + LED/feedback resistors */}
      {[
        { pos: [-l * 0.284, boardTopY, -w * 0.068] as const, args: [0.003, 0.0011, 0.0015] as const, body: "#b5854b" },
        { pos: [l * 0.21, boardTopY, -w * 0.06] as const, args: [0.002, 0.0007, 0.0012] as const, body: "#111827" },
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

      {/* Cool blue SMD power indicator LED near +X output (distinct from Boost 12V red LED) */}
      <group position={[l * 0.318, boardTopY, -w * 0.058]}>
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
            color="#0ea5e9"
            emissive="#38bdf8"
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