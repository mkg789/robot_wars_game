import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createSideStencilTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal rating rule
  ctx.strokeStyle = "rgba(226, 232, 240, 0.3)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 114);
  ctx.lineTo(canvas.width - 40, 114);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Main molded-style rating legend
  ctx.fillStyle = "rgba(241, 245, 249, 0.88)";
  ctx.font = "800 38px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("30A  0–32V DC", canvas.width * 0.5, 68);

  // Lower terminal labels aligned over -X (IN) and +X (OUT) lugs
  ctx.font = "700 26px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(203, 213, 225, 0.86)";
  ctx.fillText("IN", canvas.width * 0.22, 150);
  ctx.fillText("SPST", canvas.width * 0.5, 150);
  ctx.fillText("OUT", canvas.width * 0.78, 150);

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

function addRoundedRectPath(
  target: THREE.Shape | THREE.Path,
  hw: number,
  hh: number,
  r: number,
  clockwise: boolean
) {
  const cr = Math.min(r, hw * 0.4, hh * 0.4);
  if (clockwise) {
    target.moveTo(-hw + cr, -hh);
    target.quadraticCurveTo(-hw, -hh, -hw, -hh + cr);
    target.lineTo(-hw, hh - cr);
    target.quadraticCurveTo(-hw, hh, -hw + cr, hh);
    target.lineTo(hw - cr, hh);
    target.quadraticCurveTo(hw, hh, hw, hh - cr);
    target.lineTo(hw, -hh + cr);
    target.quadraticCurveTo(hw, -hh, hw - cr, -hh);
    target.lineTo(-hw + cr, -hh);
  } else {
    target.moveTo(-hw + cr, -hh);
    target.lineTo(hw - cr, -hh);
    target.quadraticCurveTo(hw, -hh, hw, -hh + cr);
    target.lineTo(hw, hh - cr);
    target.quadraticCurveTo(hw, hh, hw - cr, hh);
    target.lineTo(-hw + cr, hh);
    target.quadraticCurveTo(-hw, hh, -hw, hh - cr);
    target.lineTo(-hw, -hh + cr);
    target.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  }
}

export function PowerSwitch30aGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.012, size[0]);
  const h = Math.max(0.01, size[1]);
  const w = Math.max(0.008, size[2]);

  const bottomY = -h * 0.5;

  // Vertical stack budget: terminals (0.25h) + body (0.41h) + bezel (0.095h) + rocker (0.245h)
  const termH = h * 0.25;
  const bodyH = h * 0.41;
  const bezelH = h * 0.095;

  const bodyBottomY = bottomY + termH;
  const bodyCenterY = bodyBottomY + bodyH * 0.5;
  const bezelBottomY = bodyBottomY + bodyH;

  // Narrower lower snap-in body leaves clearance for spring retention wings inside ±l/2
  const bodyL = l * 0.84;
  const bodyW = w * 0.82;

  // Hollow bezel opening
  const cavityL = l * 0.78;
  const cavityW = w * 0.7;

  // Concave red SPST rocker paddle pivoted around Z (rocks lengthwise along X)
  const pivotY = bezelBottomY + bezelH * 0.72;
  const rockerL = cavityL * 0.94;
  const rockerW = cavityW * 0.9;
  const rockerBevelS = Math.min(0.00032, rockerW * 0.032, h * 0.014);
  const rockerBevelT = Math.min(0.00032, rockerW * 0.032);
  const rSpanX = rockerL * 0.5 - rockerBevelS;

  const tiltRad = -0.175; // ~10 deg: +X ("I" ON) pressed down, -X ("O" OFF) raised up
  const absTilt = Math.abs(tiltRad);
  const headroom = h * 0.492 - pivotY;
  const maxLocalTop = Math.max(
    bezelH * 0.9,
    (headroom - rSpanX * Math.sin(absTilt)) / Math.cos(absTilt) - rockerBevelS
  );
  const dishDepth = Math.min(maxLocalTop * 0.28, h * 0.048);
  const centerTopY = maxLocalTop - dishDepth;
  const skirtBottomY = -(rSpanX * Math.sin(absTilt) + Math.min(0.0014, bezelH * 0.55));

  // Terminal bay layout (dual heavy brass spade lugs + clamp screw collars)
  const termX = l * 0.24;
  const bladeT = Math.max(0.001, l * 0.038);
  const bladeW = Math.min(bodyW * 0.56, Math.max(0.0056, w * 0.44));
  const bladeH = termH * 0.95;

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Hollowed snap-in panel bezel extruded along +Y ∈ [0, bezelH]
  const bezelGeo = useMemo(() => {
    const bt = Math.min(0.00035, bezelH * 0.16);
    const bs = Math.min(0.00038, Math.min(l - cavityL, w - cavityW) * 0.14);
    const outerShape = new THREE.Shape();
    addRoundedRectPath(
      outerShape,
      l * 0.5 - bs,
      w * 0.5 - bs,
      Math.min(0.0022, Math.min(l, w) * 0.12),
      false
    );
    const innerHole = new THREE.Path();
    addRoundedRectPath(
      innerHole,
      cavityL * 0.5 + bs,
      cavityW * 0.5 + bs,
      Math.min(0.0009, Math.min(cavityL, cavityW) * 0.08),
      true
    );
    outerShape.holes.push(innerHole);

    const geo = new THREE.ExtrudeGeometry(outerShape, {
      depth: Math.max(0.0004, bezelH - 2 * bt),
      bevelEnabled: true,
      bevelThickness: bt,
      bevelSize: bs,
      bevelSegments: 2,
      curveSegments: 12,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bt, 0);
    return geo;
  }, [bezelH, cavityL, cavityW, l, w]);
  useDeferredDispose(bezelGeo);

  // Concave red rocker profile extruded symmetrically along Z
  const rockerGeo = useMemo(() => {
    const shape = new THREE.Shape();
    const steps = 16;
    const edgeDrop = Math.min(0.0006, h * 0.025);

    shape.moveTo(-rSpanX, skirtBottomY);
    shape.lineTo(rSpanX, skirtBottomY);
    shape.lineTo(rSpanX, centerTopY + dishDepth - edgeDrop);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps; // 0 -> +rSpanX, 1 -> -rSpanX
      const x = THREE.MathUtils.lerp(rSpanX, -rSpanX, t);
      const nx = x / rSpanX;
      const y = centerTopY + dishDepth * nx * nx;
      shape.lineTo(x, y);
    }

    shape.lineTo(-rSpanX, centerTopY + dishDepth - edgeDrop);
    shape.closePath();

    const depth = Math.max(0.001, rockerW - 2 * rockerBevelT);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: rockerBevelT,
      bevelSize: rockerBevelS,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.translate(0, 0, -depth * 0.5);
    return geo;
  }, [centerTopY, dishDepth, h, rSpanX, rockerBevelS, rockerBevelT, rockerW, skirtBottomY]);
  useDeferredDispose(rockerGeo);

  const sideStencilTex = useMemo(() => createSideStencilTexture(), []);
  useDeferredDispose(sideStencilTex);

  // Exact tangent surface transforms for crisp white "I" (+X) and "O" (-X) symbols
  const symbolTransform = (sign: 1 | -1) => {
    const x0 = sign * rSpanX * 0.56;
    const nx = x0 / rSpanX;
    const y0 = centerTopY + dishDepth * nx * nx;
    const dyDx = (2 * dishDepth * x0) / (rSpanX * rSpanX);
    const slopeAngle = Math.atan(dyDx);
    const offset = rockerBevelS + 0.00014;
    return {
      position: [
        x0 - Math.sin(slopeAngle) * offset,
        y0 + Math.cos(slopeAngle) * offset,
        0,
      ] as [number, number, number],
      rotation: [0, 0, slopeAngle] as [number, number, number],
    };
  };
  const iMark = symbolTransform(1);
  const oMark = symbolTransform(-1);
  const oOuterR = Math.min(0.0021, rockerW * 0.19);

  return (
    <group>
      {/* Lower molded nylon housing body */}
      <RoundedBox
        args={[bodyL, bodyH, bodyW]}
        position={[0, bodyCenterY, 0]}
        radius={Math.min(0.0012, bodyW * 0.08)}
        smoothness={3}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#1b222c"
          metalness={0.06}
          roughness={0.68}
          emissive={emissive}
          emissiveIntensity={selected ? 0.1 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* Side rating stencils ("30A 0–32V DC • IN / SPST / OUT") */}
      {sideStencilTex &&
        ([-1, 1] as const).map((zSide) => (
          <mesh
            key={`stencil-${zSide}`}
            position={[
              0,
              bodyCenterY,
              zSide * (bodyW * 0.5 + 0.00009),
            ]}
            rotation={[0, zSide > 0 ? 0 : Math.PI, 0]}
          >
            <planeGeometry args={[bodyL * 0.9, bodyH * 0.84]} />
            <meshStandardMaterial
              map={sideStencilTex}
              transparent
              opacity={preview ? 0.44 : 0.92}
              roughness={0.62}
              depthWrite={false}
            />
          </mesh>
        ))}

      {/* Serrated spring snap-in retention wings on ±X housing flanks */}
      {([-1, 1] as const).map((side) => {
        const wingX = side * (bodyL * 0.5 + l * 0.022);
        return (
          <group key={`clip-wing-${side}`}>
            <mesh
              position={[wingX, bodyCenterY + bodyH * 0.06, 0]}
              rotation={[0, 0, -side * 0.13]}
              castShadow={castShadow}
            >
              <boxGeometry args={[l * 0.024, bodyH * 0.78, bodyW * 0.78]} />
              <meshStandardMaterial
                color="#26303d"
                metalness={0.05}
                roughness={0.72}
                emissive={emissive}
                emissiveIntensity={selected ? 0.08 : 0}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            {([0.1, 0.34] as const).map((yRatio, idx) => (
              <mesh
                key={`clip-tooth-${idx}`}
                position={[
                  side * (bodyL * 0.5 + l * 0.036),
                  bodyCenterY + bodyH * yRatio,
                  0,
                ]}
              >
                <boxGeometry args={[l * 0.014, bodyH * 0.1, bodyW * 0.76]} />
                <meshStandardMaterial
                  color="#313d4d"
                  roughness={0.7}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* Terminal barrier skirt seated flush at y = -h/2 (prevents shorting & grounds model) */}
      <mesh
        position={[0, bottomY + termH * 0.5, 0]}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <boxGeometry args={[bladeT * 1.4, termH, bodyW * 0.94]} />
        <meshStandardMaterial
          color="#171d25"
          metalness={0.05}
          roughness={0.76}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`end-barrier-${side}`}
          position={[side * (bodyL * 0.5 - bladeT * 0.65), bottomY + termH * 0.5, 0]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <boxGeometry args={[bladeT * 1.3, termH, bodyW * 0.92]} />
          <meshStandardMaterial
            color="#171d25"
            metalness={0.05}
            roughness={0.76}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}

      {/* Dual heavy brass 6.3mm spade / clamp-screw terminals (IN at -X, OUT at +X) */}
      {([-1, 1] as const).map((side) => (
        <group key={`terminal-${side}`} position={[side * termX, 0, 0]}>
          {/* Flat vertical brass spade blade */}
          <mesh
            position={[0, bottomY + bladeH * 0.5 + termH * 0.05, 0]}
            castShadow={castShadow}
          >
            <boxGeometry args={[bladeT, bladeH, bladeW]} />
            <meshStandardMaterial
              color="#d4af37"
              metalness={0.92}
              roughness={0.24}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          {/* Upper phenolic mounting collar & brass terminal-clamp screw head */}
          <mesh position={[side * bladeT * 1.15, bodyBottomY - termH * 0.34, 0]}>
            <boxGeometry args={[bladeT * 1.6, termH * 0.52, bladeW * 0.96]} />
            <meshStandardMaterial
              color="#c89e28"
              metalness={0.88}
              roughness={0.28}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh
            position={[side * bladeT * 2.15, bodyBottomY - termH * 0.34, 0]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry
              args={[Math.min(termH * 0.24, bladeW * 0.28), Math.min(termH * 0.24, bladeW * 0.28), 0.0014, 14]}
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
          {/* Dark spade solder/locking eye hole */}
          {([-1, 1] as const).map((face) => (
            <mesh
              key={`hole-${face}`}
              position={[face * (bladeT * 0.5 + 0.00008), bottomY + termH * 0.28, 0]}
              rotation={[0, face > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
            >
              <circleGeometry args={[Math.min(bladeW * 0.16, termH * 0.14), 12]} />
              <meshStandardMaterial
                color="#141920"
                roughness={0.9}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Dark recessed interior cavity floor inside bezel */}
      <mesh position={[0, bezelBottomY + 0.00018, 0]}>
        <boxGeometry args={[cavityL * 0.99, 0.00036, cavityW * 0.99]} />
        <meshStandardMaterial
          color="#0a0e14"
          roughness={0.95}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Hollowed snap-in panel bezel collar */}
      <mesh
        geometry={bezelGeo}
        position={[0, bezelBottomY, 0]}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#171d26"
          metalness={0.08}
          roughness={0.56}
          emissive={emissive}
          emissiveIntensity={selected ? 0.12 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Molded pivot boss nibs peeking at ±Z bezel walls */}
      {([-1, 1] as const).map((zSide) => (
        <mesh
          key={`pivot-${zSide}`}
          position={[0, pivotY, zSide * (cavityW * 0.48)]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[0.00075, 0.00075, 0.0008, 12]} />
          <meshStandardMaterial
            color="#2c3645"
            metalness={0.1}
            roughness={0.6}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}

      {/* Concave red SPST rocker paddle tilted around Z (lengthwise along X) */}
      <group position={[0, pivotY, 0]} rotation={[0, 0, tiltRad]}>
        <mesh
          geometry={rockerGeo}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color={color}
            metalness={0.08}
            roughness={0.28}
            emissive={emissive}
            emissiveIntensity={selected ? 0.22 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Crisp white "I" (ON, pressed +X end) */}
        <mesh position={iMark.position} rotation={iMark.rotation}>
          <boxGeometry
            args={[Math.min(0.0038, rSpanX * 0.34), 0.00018, Math.min(0.001, rockerW * 0.095)]}
          />
          <meshStandardMaterial
            color="#f8fafc"
            roughness={0.42}
            transparent={preview}
            opacity={preview ? 0.55 : 0.96}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Crisp white "O" (OFF, raised -X end) */}
        <group position={oMark.position} rotation={oMark.rotation}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[oOuterR * 0.6, oOuterR, 24]} />
            <meshStandardMaterial
              color="#f8fafc"
              roughness={0.42}
              transparent={preview}
              opacity={preview ? 0.55 : 0.96}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}