import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createInductorTopTexture(code = "470"): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  // Subtle moulded border frame
  ctx.strokeStyle = "rgba(203, 213, 225, 0.22)";
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  // Stamped inductance value
  ctx.fillStyle = "rgba(226, 232, 240, 0.88)";
  ctx.font = "800 88px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(code, size * 0.5, size * 0.53);

  // Small subtle polarity/orientation dot
  ctx.fillStyle = "rgba(203, 213, 225, 0.45)";
  ctx.beginPath();
  ctx.arc(46, 46, 9, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createBoostSilkscreenTexture(params: {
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

  // Subtle perimeter silkscreen border
  ctx.strokeStyle = "rgba(248, 250, 252, 0.46)";
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  // Subtle copper-trace routing hints connecting pads -> main stage
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(px(-padX), py(padZ));
  ctx.lineTo(px(-l * 0.1), py(w * 0.24));
  ctx.moveTo(px(-padX), py(-padZ));
  ctx.lineTo(px(-l * 0.08), py(-w * 0.24));
  ctx.moveTo(px(l * 0.18), py(w * 0.24));
  ctx.lineTo(px(padX), py(padZ));
  ctx.moveTo(px(l * 0.22), py(-w * 0.26));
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

  // Component designators placed in clear green zones
  ctx.font = "700 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
  ctx.fillText("C1", px(-l * 0.26), py(w * 0.445));
  ctx.fillText("L1", px(-l * 0.01), py(w * 0.455));
  ctx.fillText("C2", px(l * 0.262), py(w * 0.445));
  ctx.fillText("RV1", px(-l * 0.246), py(-w * 0.42));
  ctx.fillText("D1", px(l * 0.214), py(-w * 0.42));
  ctx.fillText("U1", px(l * 0.004), py(-w * 0.445));

  // Small LED label near +X power indicator
  ctx.font = "700 18px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
  ctx.fillText("PWR", px(l * 0.325), py(w * 0.025));

  // Subtle module label inside center-right channel
  ctx.font = "800 24px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.86)";
  ctx.fillText("12V 2A", px(l * 0.165), py(w * 0.025));

  // Flow direction arrow between IN and OUT along midline
  ctx.font = "700 22px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.72)";
  ctx.fillText("BOOST →", px(-l * 0.16), py(-w * 0.02));

  // Clear transparent cutouts over the 2 M3 mounting holes and 4 corner wire pads
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";

  for (const sx of [-1, 1] as const) {
    ctx.beginPath();
    ctx.ellipse(
      px(sx * holeX),
      py(0),
      (holeR * 1.15 / l) * W,
      (holeR * 1.15 / w) * H,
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
      ctx.fillRect(x, y, (padL * 1.04 / l) * W, (padW * 1.04 / w) * H);

      ctx.beginPath();
      ctx.ellipse(
        px(sx * padX),
        py(sz * padZ),
        (padHoleR * 1.05 / l) * W,
        (padHoleR * 1.05 / w) * H,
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

function ElectrolyticCap({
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
  const bodyH = height * 0.94;
  const seatH = height * 0.06;

  return (
    <group position={position}>
      {/* Thin phenolic seating ring flush on PCB */}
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

      {/* Dark PVC heat-shrink aluminum can */}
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

      {/* Rolled crimp groove near base */}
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

      {/* White negative-polarity stripe facing -Z (GND side) */}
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

      {/* Brushed-aluminum top cap with recessed K-vent cross score */}
      <mesh position={[0, height - 0.00018, 0]}>
        <cylinderGeometry args={[radius * 0.84, radius * 0.84, 0.00042, 22]} />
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
        <boxGeometry args={[radius * 1.15, 0.00008, 0.00018]} />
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
        <boxGeometry args={[0.00018, 0.00008, radius * 1.15]} />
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

export function Boost12vGraphics({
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
  const holeRingOuterR = holeR * 1.52;

  // 4 corner wire-solder pads (IN+ / IN− at −X, OUT+ / OUT− at +X)
  const padX = l * 0.425;
  const padZ = w * 0.283;
  const padL = l * 0.1;
  const padW = w * 0.184;
  const padHoleR = Math.min(padL, padW) * 0.28;

  // Primary component placements verified with clear PCB spacing
  const capR = Math.min(l * 0.082, w * 0.15);
  const capH = Math.min(0.0108, maxCompH * 0.88);
  const c1Pos: [number, number, number] = [-l * 0.26, boardTopY, w * 0.245];
  const c2Pos: [number, number, number] = [l * 0.262, boardTopY, w * 0.245];

  const indL = l * 0.245;
  const indW = w * 0.445;
  const indH = Math.min(0.0078, maxCompH * 0.64);
  const indX = -l * 0.01;
  const indZ = w * 0.19;

  const potL = l * 0.214;
  const potW = w * 0.2;
  const potH = Math.min(0.0094, maxCompH * 0.78);
  const potScrewH = Math.min(0.0014, maxCompH * 0.12);
  const potX = -l * 0.246;
  const potZ = -w * 0.235;

  const icL = l * 0.186;
  const icW = w * 0.255;
  const icH = Math.min(0.0038, maxCompH * 0.34);
  const icX = l * 0.004;
  const icZ = -w * 0.245;

  const diodeL = l * 0.136;
  const diodeW = w * 0.168;
  const diodeH = Math.min(0.0024, maxCompH * 0.24);
  const diodeX = l * 0.214;
  const diodeZ = -w * 0.265;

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

  const silkscreenTex = useMemo(
    () =>
      createBoostSilkscreenTexture({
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

  const inductorTopTex = useMemo(() => createInductorTopTexture("470"), []);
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

      {/* Silkscreen layer punched cleanly around holes and solder pads */}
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

      {/* Top & bottom ENIG gold annular rings on the 2 M3 mounting holes */}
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
            {/* Dark drilled through-hole interior */}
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
            {/* Subtle silver plated barrel collar around the wire hole */}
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

      {/* Input & output radial aluminum electrolytic capacitors (C1, C2) */}
      <ElectrolyticCap
        position={c1Pos}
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
      <ElectrolyticCap
        position={c2Pos}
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

      {/* Shielded "470" (47 µH) ferrite power inductor (L1) */}
      <group position={[indX, boardTopY, indZ]}>
        {/* Wide silver bottom-wrapped SMD solder terminals on ±X flanks */}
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

        {/* Dark molded ferrite block */}
        <RoundedBox
          args={[indL, indH, indW]}
          position={[0, indH * 0.5, 0]}
          radius={Math.min(0.0012, indH * 0.16)}
          smoothness={3}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#2b313a"
            metalness={0.18}
            roughness={0.58}
            emissive={emissive}
            emissiveIntensity={selected ? 0.12 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* Stamped "470" value marking on top of the inductor */}
        {inductorTopTex && (
          <mesh
            position={[0, indH + 0.00008, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[indL * 0.84, indW * 0.84]} />
            <meshStandardMaterial
              map={inductorTopTex}
              transparent
              opacity={preview ? 0.45 : 0.94}
              roughness={0.6}
              depthWrite={false}
            />
          </mesh>
        )}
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

        {/* Subtle raised top collar + slotted brass multi-turn screw */}
        <mesh position={[-potL * 0.24, potH + potScrewH * 0.42, 0]}>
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
        {/* Dark screwdriver slot carved visually across brass screw head */}
        <mesh position={[-potL * 0.24, potH + potScrewH * 0.86, 0]}>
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

      {/* TO-263-5 (D2PAK-5) boost switching regulator IC (U1) */}
      <group position={[icX, boardTopY, icZ]}>
        {/* Exposed tinned copper heatsink tab flush against PCB (-Z edge) */}
        <mesh position={[0, 0.00038, -icW * 0.54]}>
          <boxGeometry args={[icL * 0.86, 0.00076, icW * 0.36]} />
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

        {/* Laser-etched orientation dot on pin 1 corner */}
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

      {/* SS54 (SMC) Schottky rectifier diode (D1) */}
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
        {/* Silver cathode band facing +X (VOUT+ side) */}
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

      {/* SMD MLCC decoupling cap + feedback resistor */}
      {[
        { pos: [-l * 0.27, boardTopY, -w * 0.02] as const, args: [0.003, 0.0011, 0.0015] as const, body: "#b5854b" },
        { pos: [-l * 0.172, boardTopY, -w * 0.03] as const, args: [0.002, 0.0007, 0.0012] as const, body: "#111827" },
        { pos: [l * 0.264, boardTopY, -w * 0.06] as const, args: [0.002, 0.0007, 0.0012] as const, body: "#111827" },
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
              key={`cap-end-${side}`}
              position={[side * smd.args[0] * 0.4, smd.args[1] * 0.5, 0]}
            >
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

      {/* Glowing red SMD power indicator LED near +X output */}
      <group position={[l * 0.325, boardTopY, -w * 0.06]}>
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
            emissiveIntensity={preview ? 0.25 : 0.75}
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