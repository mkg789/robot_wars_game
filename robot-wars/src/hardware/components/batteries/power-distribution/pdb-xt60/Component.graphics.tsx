import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createXt60CrossSectionShape(
  width: number,
  height: number,
  inset = 0
): THREE.Shape {
  const hw = Math.max(0.001, width * 0.5 - inset);
  const hh = Math.max(0.0008, height * 0.5 - inset);
  const cut = Math.min(hh * 0.4, hw * 0.22);
  const r = Math.min(hh * 0.16, hw * 0.08);

  // Built so rotateY(Math.PI / 2) places flat (+) edge at +Z and chamfered (−) edge at −Z
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - cut, -hh);
  shape.lineTo(hw, -hh + cut);
  shape.lineTo(hw, hh - cut);
  shape.lineTo(hw - cut, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createPdbSilkscreenTexture(params: {
  l: number;
  w: number;
  holeX: number;
  holeZ: number;
  holeR: number;
  padX: number;
  padL: number;
  outOuterZ: number;
  outInnerZ: number;
  batPadX: number;
  batPadZ: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512;
  const H = 512;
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
    padX,
    padL,
    outOuterZ,
    outInnerZ,
    batPadX,
    batPadZ,
  } = params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / l + 0.5) * W;
  const py = (zM: number) => (zM / w + 0.5) * H;

  ctx.clearRect(0, 0, W, H);

  // Subtle perimeter silkscreen border & center isolation dashed line
  ctx.strokeStyle = "rgba(248, 250, 252, 0.52)";
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  ctx.save();
  ctx.strokeStyle = "rgba(248, 250, 252, 0.72)";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(px(-l * 0.14), py(0));
  ctx.lineTo(px(l * 0.44), py(0));
  ctx.stroke();
  ctx.restore();

  // Center spec legend along isolation strip
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(248, 250, 252, 0.94)";
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("PDB-XT60", px(l * 0.04), py(0));

  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.86)";
  ctx.fillText("3–28V • 60A BUS", px(l * 0.04), py(-w * 0.38));
  ctx.fillText("2OZ CU • 2×30A", px(l * 0.04), py(w * 0.38));

  // XT60 battery input legends flanking the housing (-X)
  ctx.font = "800 19px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#fef2f2";
  ctx.fillText("BAT+", px(-l * 0.31), py(w * 0.25));
  ctx.fillText("BAT−", px(-l * 0.31), py(-w * 0.25));

  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.82)";
  ctx.fillText("+", px(batPadX + l * 0.095), py(batPadZ));
  ctx.fillText("−", px(batPadX + l * 0.095), py(-batPadZ));

  // Output branch labels directly behind each +X solder pad
  const labelX = px(padX - padL * 0.72);
  ctx.textAlign = "right";
  ctx.font = "800 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.95)";
  ctx.fillText("A+", labelX, py(outOuterZ));
  ctx.fillText("B+", labelX, py(outInnerZ));
  ctx.fillText("B−", labelX, py(-outInnerZ));
  ctx.fillText("A−", labelX, py(-outOuterZ));

  // Subtle bus-rail polarity chevrons
  ctx.textAlign = "center";
  ctx.font = "700 15px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(254, 242, 242, 0.78)";
  ctx.fillText("OUT A / B  →", px(l * 0.06), py(w * 0.175));
  ctx.fillText("GND BUS    →", px(l * 0.06), py(-w * 0.175));

  // Punch transparent cutouts over the 4 M3 mounting holes
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  const rx = (holeR * 1.12 / l) * W;
  const ry = (holeR * 1.12 / w) * H;
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(px(sx * holeX), py(sz * holeZ), rx, ry, 0, 0, Math.PI * 2);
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

export function PdbXt60Graphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.016, size[0]);
  const h = Math.max(0.004, size[1]);
  const w = Math.max(0.016, size[2]);

  // FR-4 PCB substrate seated flush on y = -h/2
  const pcbH = Math.min(0.002, Math.max(0.0012, h * 0.22));
  const boardBottomY = -h * 0.5;
  const boardTopY = boardBottomY + pcbH;
  const bevelT = Math.min(0.00018, pcbH * 0.14);
  const bevelS = Math.min(0.00028, Math.min(l, w) * 0.008);
  const cornerR = Math.min(0.0032, Math.min(l, w) * 0.068);

  // 4 corner M3 clearance mounting holes
  const holeInset = Math.max(0.0036, Math.min(l, w) * 0.084);
  const holeX = l * 0.5 - holeInset;
  const holeZ = w * 0.5 - holeInset;
  const holeR = Math.min(0.0016, holeInset * 0.39);
  const holeRingOuterR = holeR * 1.66;

  // Male yellow XT60 input plug mounted flush on -X edge, spanning boardTopY -> +h/2
  const xt60L = Math.min(l * 0.33, 0.0165);
  const xt60W = Math.min(w * 0.32, 0.016);
  const xt60H = Math.max(0.0028, h - pcbH);
  const xt60CenterY = boardTopY + xt60H * 0.5;
  const xt60FrontX = -l * 0.5;
  const xt60ShroudDepth = xt60L * 0.62;
  const xt60BackDepth = xt60L - xt60ShroudDepth;
  const xt60RearX = xt60FrontX + xt60L;
  const xt60WallT = Math.min(xt60H * 0.15, xt60W * 0.08);

  // Exposed solid gold male bullet pins recessed inside the hollow XT60 shroud
  const pinHalfZ = xt60W * 0.22;
  const pinR = Math.min(xt60H * 0.22, xt60W * 0.11);
  const pinLen = xt60ShroudDepth * 0.77;
  const cavityBackX = xt60FrontX + xt60ShroudDepth;

  // Heavy BAT+ / BAT− solder landing pads immediately behind the XT60
  const batPadL = Math.min(l * 0.125, 0.0064);
  const batPadW = Math.min(w * 0.108, 0.0054);
  const batPadX = xt60RearX + batPadL * 0.5 + l * 0.004;
  const batPadZ = pinHalfZ;

  // High-current OUT A / OUT B branch solder pads along +X edge
  const padL = Math.min(l * 0.184, 0.0094);
  const padW = Math.min(w * 0.112, 0.0056);
  const padX = l * 0.344;
  const outOuterZ = w * 0.256;
  const outInnerZ = w * 0.096;

  // Dual raised 2oz copper pours beneath the soldermask
  const busStartX = xt60RearX + l * 0.015;
  const busEndX = padX + padL * 0.36;
  const busL = Math.max(0.004, busEndX - busStartX);
  const busCenterX = (busStartX + busEndX) * 0.5;
  const busW = Math.max(0.004, outOuterZ + padW * 0.5 - w * 0.044);
  const busCenterZ = w * 0.044 + busW * 0.5;

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  const { posBusColor, gndBusColor } = useMemo(() => {
    const base = new THREE.Color(color);
    return {
      posBusColor: `#${base.clone().lerp(new THREE.Color("#f59e0b"), 0.24).getHexString()}`,
      gndBusColor: `#${base.clone().multiplyScalar(0.84).getHexString()}`,
    };
  }, [color]);

  // Extruded FR-4 substrate with 4 real cut-through M3 holes (Y ∈ [0, pcbH])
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

  // Hollow male XT60 front shroud (extruded along +X, Y ∈ [0, xt60H])
  const xt60ShroudGeo = useMemo(() => {
    const outer = createXt60CrossSectionShape(xt60W, xt60H, 0);
    const innerPts = createXt60CrossSectionShape(xt60W, xt60H, xt60WallT)
      .getPoints(16)
      .reverse();
    const innerHole = new THREE.Path(innerPts);
    outer.holes.push(innerHole);

    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: xt60ShroudDepth,
      bevelEnabled: false,
      curveSegments: 12,
    });
    geo.rotateY(Math.PI / 2);
    geo.translate(0, xt60H * 0.5, 0);
    return geo;
  }, [xt60H, xt60ShroudDepth, xt60W, xt60WallT]);
  useDeferredDispose(xt60ShroudGeo);

  // Solid rear XT60 housing block closing the mating cavity
  const xt60BackGeo = useMemo(() => {
    const shape = createXt60CrossSectionShape(xt60W, xt60H, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: xt60BackDepth,
      bevelEnabled: false,
      curveSegments: 12,
    });
    geo.rotateY(Math.PI / 2);
    geo.translate(0, xt60H * 0.5, 0);
    return geo;
  }, [xt60BackDepth, xt60H, xt60W]);
  useDeferredDispose(xt60BackGeo);

  const silkscreenTex = useMemo(
    () =>
      createPdbSilkscreenTexture({
        l,
        w,
        holeX,
        holeZ,
        holeR,
        padX,
        padL,
        outOuterZ,
        outInnerZ,
        batPadX,
        batPadZ,
      }),
    [batPadX, batPadZ, holeR, holeX, holeZ, l, outInnerZ, outOuterZ, padL, padX, w]
  );
  useDeferredDispose(silkscreenTex);

  const viaXs = useMemo(
    () => [-0.04, 0.03, 0.1, 0.17, 0.24].map((rx) => l * rx),
    [l]
  );

  const padH = 0.00024;
  const domeH = Math.min(0.00085, h * 0.1);
  const padTopY = boardTopY + 0.00038;

  return (
    <group>
      {/* FR-4 substrate with 4 cut-through M3 holes resting flush at y = -h/2 */}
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

      {/* Raised 2oz copper bus pours beneath soldermask (+Z positive, −Z ground) */}
      {([-1, 1] as const).map((zSign) => (
        <mesh
          key={`bus-${zSign}`}
          position={[busCenterX, boardTopY + 0.00005, zSign * busCenterZ]}
          receiveShadow={receiveShadow}
        >
          <boxGeometry args={[busL, 0.0001, busW]} />
          <meshStandardMaterial
            color={zSign > 0 ? posBusColor : gndBusColor}
            metalness={0.34}
            roughness={0.28}
            emissive={emissive}
            emissiveIntensity={selected ? 0.1 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}

      {/* Crisp white silkscreen layer (cut cleanly around corner M3 holes) */}
      {silkscreenTex && (
        <mesh
          position={[0, boardTopY + 0.00014, 0]}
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
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <group key={`hole-ring-${sx}-${sz}`} position={[sx * holeX, 0, sz * holeZ]}>
            <mesh
              position={[0, boardTopY + 0.00016, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[holeR * 1.02, holeRingOuterR, 24]} />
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
              <ringGeometry args={[holeR * 1.02, holeRingOuterR, 24]} />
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

      {/* Stitched gold thermal vias along inner edges of both power pours */}
      {viaXs.map((vx, i) =>
        ([-1, 1] as const).map((zSign) => (
          <group
            key={`via-${i}-${zSign}`}
            position={[vx, boardTopY + 0.00016, zSign * w * 0.068]}
          >
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.00024, 0.00052, 12]} />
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
              <circleGeometry args={[0.00024, 10]} />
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

      {/* Pre-tinned BAT+ (+Z) and BAT− (−Z) XT60 landing pads & solder fillets */}
      {([-1, 1] as const).map((zSign) => (
        <group key={`bat-pad-${zSign}`} position={[batPadX, 0, zSign * batPadZ]}>
          <RoundedBox
            args={[batPadL, padH, batPadW]}
            position={[0, boardTopY + 0.00024, 0]}
            radius={Math.min(0.0005, batPadW * 0.14)}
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
            position={[-batPadL * 0.12, padTopY - 0.00005, 0]}
            scale={[batPadL * 0.48, domeH * 1.35, batPadW * 0.36]}
            castShadow={castShadow}
          >
            <sphereGeometry args={[1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial
              color="#d5dbe3"
              metalness={0.94}
              roughness={0.18}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          {/* Exposed rear brass solder tab emerging from XT60 back wall */}
          <mesh
            position={[
              xt60RearX - batPadX + batPadL * 0.24,
              boardTopY + xt60H * 0.2,
              0,
            ]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[pinR * 0.72, pinR * 0.72, batPadL * 0.56, 12]} />
            <meshStandardMaterial
              color="#d4af37"
              metalness={0.94}
              roughness={0.2}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      ))}

      {/* High-current ENIG branch solder pads & tin domes (OUT A / OUT B) */}
      {[
        { z: outOuterZ, isPos: true }, // A+
        { z: outInnerZ, isPos: true }, // B+
        { z: -outInnerZ, isPos: false }, // B−
        { z: -outOuterZ, isPos: false }, // A−
      ].map(({ z, isPos }, idx) => (
        <group key={`out-pad-${idx}`} position={[padX, 0, z]}>
          <RoundedBox
            args={[padL, padH, padW]}
            position={[0, boardTopY + 0.00024, 0]}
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
          {/* Thin polarity accent tab along inner edge of each solder pad */}
          <mesh position={[-padL * 0.53, boardTopY + 0.00018, 0]}>
            <boxGeometry args={[0.00075, 0.00012, padW * 0.85]} />
            <meshStandardMaterial
              color={isPos ? "#ef4444" : "#111827"}
              roughness={0.55}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          {/* Glossy pre-tinned solder dome */}
          <mesh
            position={[0, padTopY - 0.00004, 0]}
            scale={[padL * 0.36, domeH, padW * 0.34]}
            castShadow={castShadow}
          >
            <sphereGeometry args={[1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial
              color="#d5dbe3"
              metalness={0.94}
              roughness={0.18}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      ))}

      {/* Yellow Amass-style male XT60 input connector housing (-X) */}
      <group>
        <mesh
          geometry={xt60ShroudGeo}
          position={[xt60FrontX, boardTopY, 0]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#eab308"
            metalness={0.05}
            roughness={0.38}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        <mesh
          geometry={xt60BackGeo}
          position={[cavityBackX, boardTopY, 0]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#eab308"
            metalness={0.05}
            roughness={0.36}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Darkened inner cavity backplate for crisp depth inside shroud */}
        <mesh position={[cavityBackX - 0.00018, xt60CenterY, 0]}>
          <boxGeometry
            args={[0.0003, xt60H - xt60WallT * 2.2, xt60W - xt60WallT * 2.6]}
          />
          <meshStandardMaterial
            color="#3d2c06"
            roughness={0.85}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Side tactile grip ridges on the yellow XT60 body */}
        {([-0.18, 0.05, 0.28] as const).map((xRatio, idx) => (
          <mesh
            key={`xt60-grip-${idx}`}
            position={[
              xt60FrontX + xt60L * (0.52 + xRatio * 0.4),
              xt60CenterY,
              xt60W * 0.5 + 0.00018,
            ]}
          >
            <boxGeometry args={[xt60L * 0.04, xt60H * 0.62, 0.00036]} />
            <meshStandardMaterial
              color="#ca8a04"
              roughness={0.5}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))}

        {/* Two solid gold male bullet pins recessed inside the shroud */}
        {([-1, 1] as const).map((zSign) => (
          <group
            key={`xt60-pin-${zSign}`}
            position={[cavityBackX - pinLen * 0.5, xt60CenterY, zSign * pinHalfZ]}
          >
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[pinR, pinR, pinLen, 16]} />
              <meshStandardMaterial
                color="#e0b83e"
                metalness={0.95}
                roughness={0.18}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            {/* Rounded dome bullet nose facing -X */}
            <mesh position={[-pinLen * 0.5, 0, 0]}>
              <sphereGeometry args={[pinR * 0.96, 12, 10]} />
              <meshStandardMaterial
                color="#e0b83e"
                metalness={0.95}
                roughness={0.18}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        ))}

        {/* Subtle polarity markings embossed on top of the yellow XT60 shell */}
        <group position={[xt60RearX - xt60BackDepth * 0.5, boardTopY + xt60H + 0.00008, 0]}>
          {/* + on flat (+Z) side */}
          <mesh position={[0, 0, pinHalfZ]}>
            <boxGeometry args={[0.0022, 0.00018, 0.0005]} />
            <meshStandardMaterial color="#78350f" roughness={0.6} transparent={preview} opacity={opacity} depthWrite={depthWrite} />
          </mesh>
          <mesh position={[0, 0, pinHalfZ]}>
            <boxGeometry args={[0.0005, 0.00018, 0.0022]} />
            <meshStandardMaterial color="#78350f" roughness={0.6} transparent={preview} opacity={opacity} depthWrite={depthWrite} />
          </mesh>
          {/* − on chamfered (−Z) side */}
          <mesh position={[0, 0, -pinHalfZ]}>
            <boxGeometry args={[0.0005, 0.00018, 0.0022]} />
            <meshStandardMaterial color="#78350f" roughness={0.6} transparent={preview} opacity={opacity} depthWrite={depthWrite} />
          </mesh>
        </group>
      </group>
    </group>
  );
}