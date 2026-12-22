import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createNimhCellTexture(baseColor: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const base = new THREE.Color(baseColor);
  const darkHex = `#${base.clone().multiplyScalar(0.55).getHexString()}`;
  const lightHex = `#${base.clone().lerp(new THREE.Color("#ffffff"), 0.2).getHexString()}`;

  // Metallic-satin wrap base
  const bodyGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  bodyGrad.addColorStop(0, baseColor);
  bodyGrad.addColorStop(0.25, lightHex);
  bodyGrad.addColorStop(0.5, darkHex);
  bodyGrad.addColorStop(0.75, lightHex);
  bodyGrad.addColorStop(1, baseColor);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Positive (+, top / v=1) collar band & separator stripe
  ctx.fillStyle = "#d4d8de";
  ctx.fillRect(0, 0, canvas.width, 28);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 28, canvas.width, 7);

  // Negative (-, bottom / v=0) footer band
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(0, 224, canvas.width, 32);
  ctx.fillStyle = "#cbd5e1";
  ctx.fillRect(0, 219, canvas.width, 5);

  // Markings at u=0.75 (faces +Y when dir=+1) and u=0.25 (faces +Y when dir=-1)
  const drawMarkings = (centerX: number, rotRad: number) => {
    ctx.save();
    ctx.translate(centerX, canvas.height * 0.5);
    ctx.rotate(rotRad);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.font = "700 21px system-ui, -apple-system, sans-serif";
    ctx.fillText("AA • NiMH", 0, -11);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 16px system-ui, -apple-system, sans-serif";
    ctx.fillText("2000mAh • 1.2V", 0, 12);

    const polOffset = 82;
    const plusOnRight = rotRad < 0;
    ctx.font = "800 23px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#0f172a";
    ctx.fillText("+", plusOnRight ? polOffset : -polOffset, 0);
    ctx.fillStyle = "#f8fafc";
    ctx.fillText("−", plusOnRight ? -polOffset : polOffset, 0);

    ctx.restore();
  };

  drawMarkings(canvas.width * 0.75, -Math.PI / 2);
  drawMarkings(canvas.width * 0.25, Math.PI / 2);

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

export function AaNimhPackGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.005, size[0]);
  const h = Math.max(0.005, size[1]);
  const w = Math.max(0.005, size[2]);
  const minDim = Math.min(l, h, w);

  // Molded ABS holder dimensions seated flush on y = -h/2
  const floorH = Math.min(0.0018, Math.max(0.0012, h * 0.095));
  const sideWallT = Math.max(0.0008, Math.min(w * 0.016, h * 0.065));
  const endWallT = Math.max(0.0015, Math.min(l * 0.038, h * 0.145));
  const innerL = Math.max(0.002, l - 2 * endWallT);
  const bayPitch = Math.max(0.001, (w - 2 * sideWallT) / 4);

  // Size 4 cells proportionally within both width and height bounds
  const cellR = Math.min(bayPitch * 0.482, (h - floorH) * 0.5);
  const cellCenterY = -h * 0.5 + floorH + cellR;

  const endWallH = Math.min(h * 0.96, floorH + cellR * 1.98);
  const sideWallH = Math.min(h * 0.62, floorH + cellR * 1.05);
  const ribH = cellR * 0.24;
  const ribT = Math.max(0.0004, bayPitch * 0.06);

  // Axial terminal chain inside innerL
  const plateT = Math.min(0.0005, innerL * 0.012);
  const capH = Math.min(0.0018, innerL * 0.032);
  const springDepth = Math.min(0.0034, innerL * 0.062);
  const cellBodyL = Math.max(0.0015, innerL - 2 * plateT - capH - springDepth);

  // Silicone leads & red 2-pin JST-RCY female housing (~10.2 × 5.2 × 7.2 mm, 2.5 mm pitch)
  const wireR = Math.max(0.00045, Math.min(minDim * 0.05, 0.00085));
  const grommetL = Math.max(0.002, l * 0.042);
  const leadReach = Math.max(0.014, l * 0.28);
  const plugL = Math.max(0.0085, l * 0.165);
  const plugW = Math.max(0.0068, w * 0.125);
  const plugH = Math.max(0.0046, Math.min(h * 0.32, 0.0054));
  const pinHalfPitch = Math.min(0.00125, plugW * 0.18);

  const leadExitY = Math.max(-h * 0.5 + wireR + 0.0007, cellCenterY - cellR * 0.15);
  const plugY = -h * 0.5 + plugH * 0.5 + 0.0005;
  const endX = -l * 0.5 - leadReach;
  const plugX = endX - plugL * 0.44;

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  const cellTexture = useMemo(() => createNimhCellTexture(color), [color]);
  useDeferredDispose(cellTexture);

  const blackLeadGeo = useMemo(() => {
    const exitZ = -1.5 * bayPitch;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-l * 0.5 - grommetL * 0.4, leadExitY, exitZ),
      new THREE.Vector3(-l * 0.5 - leadReach * 0.42, leadExitY, exitZ * 0.78),
      new THREE.Vector3(-l * 0.5 - leadReach * 0.78, plugY, -pinHalfPitch * 1.35),
      new THREE.Vector3(endX, plugY, -pinHalfPitch),
    ]);
    return new THREE.TubeGeometry(curve, 16, wireR, 8, false);
  }, [bayPitch, endX, grommetL, l, leadExitY, leadReach, pinHalfPitch, plugY, wireR]);
  useDeferredDispose(blackLeadGeo);

  const redLeadGeo = useMemo(() => {
    const exitZ = 1.5 * bayPitch;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-l * 0.5 - grommetL * 0.4, leadExitY, exitZ),
      new THREE.Vector3(-l * 0.5 - leadReach * 0.42, leadExitY, exitZ * 0.78),
      new THREE.Vector3(-l * 0.5 - leadReach * 0.78, plugY, pinHalfPitch * 1.35),
      new THREE.Vector3(endX, plugY, pinHalfPitch),
    ]);
    return new THREE.TubeGeometry(curve, 16, wireR, 8, false);
  }, [bayPitch, endX, grommetL, l, leadExitY, leadReach, pinHalfPitch, plugY, wireR]);
  useDeferredDispose(redLeadGeo);

  const trayRadius = Math.min(floorH * 0.28, l * 0.04, w * 0.04);
  const endWallRadius = Math.min(endWallT * 0.26, endWallH * 0.14, w * 0.03);
  const sideWallRadius = Math.min(sideWallT * 0.3, sideWallH * 0.18, l * 0.03);
  const plugRadius = Math.min(plugL * 0.08, plugH * 0.14, plugW * 0.1);

  return (
    <group>
      {/* Molded ABS tray floor flush at y = -h/2 */}
      <RoundedBox
        args={[l, floorH, w]}
        position={[0, -h * 0.5 + floorH * 0.5, 0]}
        radius={trayRadius}
        smoothness={3}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#1b2330"
          metalness={0.05}
          roughness={0.72}
          emissive={emissive}
          emissiveIntensity={selected ? 0.08 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* Raised ±X terminal end walls */}
      {([-1, 1] as const).map((side) => (
        <RoundedBox
          key={`end-wall-${side}`}
          args={[endWallT, endWallH, w]}
          position={[
            side * (l * 0.5 - endWallT * 0.5),
            -h * 0.5 + endWallH * 0.5,
            0,
          ]}
          radius={endWallRadius}
          smoothness={3}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#1b2330"
            metalness={0.05}
            roughness={0.7}
            emissive={emissive}
            emissiveIntensity={selected ? 0.08 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
      ))}

      {/* Low cutaway ±Z outer side walls */}
      {([-1, 1] as const).map((side) => (
        <RoundedBox
          key={`side-wall-${side}`}
          args={[l, sideWallH, sideWallT]}
          position={[
            0,
            -h * 0.5 + sideWallH * 0.5,
            side * (w * 0.5 - sideWallT * 0.5),
          ]}
          radius={sideWallRadius}
          smoothness={3}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#1f2937"
            metalness={0.05}
            roughness={0.68}
            emissive={emissive}
            emissiveIntensity={selected ? 0.08 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
      ))}

      {/* Internal low-profile cell cradle ribs */}
      {([-1, 0, 1] as const).map((idx) => (
        <mesh
          key={`rib-${idx}`}
          position={[0, -h * 0.5 + floorH + ribH * 0.5, idx * bayPitch]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <boxGeometry args={[innerL * 0.86, ribH, ribT]} />
          <meshStandardMaterial
            color="#263142"
            metalness={0.05}
            roughness={0.76}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}

      {/* Series nickel jumper straps connecting adjacent bays */}
      {[
        { xSign: 1, z: -bayPitch }, // Bay 0 (+) -> Bay 1 (-)
        { xSign: -1, z: 0 }, // Bay 1 (+) -> Bay 2 (-)
        { xSign: 1, z: bayPitch }, // Bay 2 (+) -> Bay 3 (-)
      ].map(({ xSign, z }, idx) => (
        <mesh
          key={`jumper-${idx}`}
          position={[xSign * (innerL * 0.5 - plateT * 0.5), cellCenterY, z]}
          castShadow={castShadow}
        >
          <boxGeometry args={[plateT, cellR * 0.85, bayPitch + cellR * 0.6]} />
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.9}
            roughness={0.26}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}

      {/* Outer output contact tabs on inner -X wall (Bay 0 = -, Bay 3 = +) */}
      {([-1.5, 1.5] as const).map((zMul, idx) => (
        <group
          key={`term-boot-${idx}`}
          position={[-l * 0.5 - grommetL * 0.45, leadExitY, zMul * bayPitch]}
        >
          <mesh
            position={[
              grommetL * 0.45 + endWallT + plateT * 0.5,
              cellCenterY - leadExitY,
              0,
            ]}
          >
            <boxGeometry args={[plateT, cellR * 0.82, cellR * 0.85]} />
            <meshStandardMaterial
              color="#cbd5e1"
              metalness={0.9}
              roughness={0.26}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow={castShadow}>
            <cylinderGeometry args={[wireR * 1.45, wireR * 1.65, grommetL, 10]} />
            <meshStandardMaterial
              color="#111827"
              roughness={0.85}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      ))}

      {/* 4 alternating-polarity AA NiMH cells with springs & button caps */}
      {([0, 1, 2, 3] as const).map((i) => {
        const z = (i - 1.5) * bayPitch;
        const dir = i % 2 === 0 ? 1 : -1; // +X, -X, +X, -X
        const cellCenterX = dir * (springDepth - capH) * 0.5;
        const springWallX = -dir * (innerL * 0.5 - plateT);

        return (
          <group key={`cell-bay-${i}`}>
            {[
              { r: cellR * 0.5, offset: springDepth * 0.16 },
              { r: cellR * 0.37, offset: springDepth * 0.49 },
              { r: cellR * 0.25, offset: springDepth * 0.82 },
            ].map((coil, sIdx) => (
              <mesh
                key={`spring-${sIdx}`}
                position={[springWallX + dir * coil.offset, cellCenterY, z]}
                rotation={[0, Math.PI / 2, 0]}
              >
                <torusGeometry
                  args={[coil.r, Math.max(0.00028, springDepth * 0.085), 6, 16]}
                />
                <meshStandardMaterial
                  color="#d1d5db"
                  metalness={0.92}
                  roughness={0.24}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            ))}

            <group
              position={[cellCenterX, cellCenterY, z]}
              rotation={[0, 0, -dir * (Math.PI / 2)]}
            >
              <mesh castShadow={castShadow} receiveShadow={receiveShadow}>
                <cylinderGeometry args={[cellR, cellR, cellBodyL, 24]} />
                <meshStandardMaterial
                  color={cellTexture ? "#ffffff" : color}
                  map={cellTexture ?? undefined}
                  metalness={0.24}
                  roughness={0.32}
                  emissive={emissive}
                  emissiveIntensity={selected ? 0.18 : 0}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>

              <mesh
                position={[0, cellBodyL * 0.445, 0]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <torusGeometry args={[cellR * 0.96, cellR * 0.032, 6, 20]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.2}
                  roughness={0.6}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>

              <mesh position={[0, cellBodyL * 0.5 + 0.00005, 0]}>
                <cylinderGeometry
                  args={[cellR * 0.86, cellR * 0.86, 0.00018, 20]}
                />
                <meshStandardMaterial
                  color="#f1f5f9"
                  roughness={0.55}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>

              <mesh
                position={[0, cellBodyL * 0.5 + capH * 0.5, 0]}
                castShadow={castShadow}
              >
                <cylinderGeometry
                  args={[cellR * 0.34, cellR * 0.38, capH, 16]}
                />
                <meshStandardMaterial
                  color="#e2e8f0"
                  metalness={0.92}
                  roughness={0.22}
                  emissive={emissive}
                  emissiveIntensity={selected ? 0.08 : 0}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>

              <mesh position={[0, -cellBodyL * 0.5 - 0.00008, 0]}>
                <cylinderGeometry
                  args={[cellR * 0.72, cellR * 0.72, 0.00022, 18]}
                />
                <meshStandardMaterial
                  color="#cbd5e1"
                  metalness={0.9}
                  roughness={0.3}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* Curved black (-) and red (+) silicone output leads */}
      <mesh geometry={blackLeadGeo} castShadow={castShadow}>
        <meshStandardMaterial
          color="#171b22"
          metalness={0.04}
          roughness={0.62}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      <mesh geometry={redLeadGeo} castShadow={castShadow}>
        <meshStandardMaterial
          color="#c82333"
          metalness={0.04}
          roughness={0.52}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Red 2-pin JST-RCY female connector housing */}
      <group position={[plugX, plugY, 0]}>
        <RoundedBox
          args={[plugL, plugH, plugW]}
          radius={plugRadius}
          smoothness={3}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#c92a2a"
            metalness={0.04}
            roughness={0.46}
            emissive={emissive}
            emissiveIntensity={selected ? 0.1 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* Top latch ramp / locking rib */}
        <mesh
          position={[-plugL * 0.06, plugH * 0.5 + 0.00035, 0]}
          castShadow={castShadow}
        >
          <boxGeometry args={[plugL * 0.56, 0.0007, plugW * 0.34]} />
          <meshStandardMaterial
            color="#b02222"
            metalness={0.04}
            roughness={0.48}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Longitudinal side guide rails */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={`rcy-rail-${side}`}
            position={[-plugL * 0.08, -plugH * 0.12, side * (plugW * 0.5 + 0.00028)]}
          >
            <boxGeometry args={[plugL * 0.72, plugH * 0.24, 0.00055]} />
            <meshStandardMaterial
              color="#b02222"
              metalness={0.04}
              roughness={0.5}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))}

        {/* Rear wire-entry collars flanking the incoming red/black leads */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={`rcy-entry-${side}`}
            position={[plugL * 0.5, 0, side * pinHalfPitch]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry
              args={[wireR * 1.45, wireR * 1.45, 0.0007, 10]}
            />
            <meshStandardMaterial
              color="#991b1b"
              roughness={0.55}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))}

        {/* Recessed dark front face & dual female contact sockets (2.5 mm pitch) */}
        <mesh position={[-plugL * 0.49, 0, 0]}>
          <boxGeometry args={[0.0004, plugH * 0.72, plugW * 0.76]} />
          <meshStandardMaterial
            color="#3b0d0d"
            roughness={0.85}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {([-1, 1] as const).map((side) => (
          <group
            key={`rcy-slot-${side}`}
            position={[-plugL * 0.495, 0, side * pinHalfPitch]}
          >
            <mesh>
              <boxGeometry
                args={[0.00055, plugH * 0.42, plugW * 0.2]}
              />
              <meshStandardMaterial
                color="#140707"
                roughness={0.95}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh position={[0.00018, 0, 0]}>
              <boxGeometry
                args={[0.00035, plugH * 0.26, plugW * 0.12]}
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
          </group>
        ))}
      </group>
    </group>
  );
}