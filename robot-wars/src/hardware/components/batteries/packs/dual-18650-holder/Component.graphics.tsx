import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function create18650CellTexture(wrapColor: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const base = new THREE.Color(wrapColor);
  const darkHex = `#${base.clone().multiplyScalar(0.58).getHexString()}`;
  const lightHex = `#${base.clone().lerp(new THREE.Color("#ffffff"), 0.22).getHexString()}`;

  // Satin PVC shrink-wrap gradient around circumference
  const bodyGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  bodyGrad.addColorStop(0, wrapColor);
  bodyGrad.addColorStop(0.25, lightHex);
  bodyGrad.addColorStop(0.5, darkHex);
  bodyGrad.addColorStop(0.75, lightHex);
  bodyGrad.addColorStop(1, wrapColor);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle printed spec bands near ends (top = positive / v=1)
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  ctx.fillRect(0, 18, canvas.width, 4);
  ctx.fillRect(0, 234, canvas.width, 4);

  // Markings centered at u=0.75 (faces +Y when dir=+1) and u=0.25 (faces +Y when dir=-1)
  const drawMarkings = (centerX: number, rotRad: number) => {
    ctx.save();
    ctx.translate(centerX, canvas.height * 0.5);
    ctx.rotate(rotRad);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Dark translucent inkjet-style printing typical of OEM 18650 wraps
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.font = "700 22px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("18650 • Li-Ion", 0, -10);

    ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
    ctx.font = "600 16px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("3.7V NOM  (650)", 0, 13);

    const polOffset = 92;
    const plusOnRight = rotRad < 0;
    ctx.font = "800 22px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
    ctx.fillText("+", plusOnRight ? polOffset : -polOffset, 0);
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

export function Dual18650HolderGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.005, size[0]);
  const h = Math.max(0.005, size[1]);
  const w = Math.max(0.005, size[2]);
  const minDim = Math.min(l, h, w);

  // Molded ABS 2-bay sled dimensions seated flush on y = -h/2
  const floorH = Math.min(0.0028, Math.max(0.0014, h * 0.115));
  const sideWallT = Math.max(0.0009, Math.min(w * 0.034, 0.0016));
  const centerRibT = Math.max(0.0009, Math.min(w * 0.028, 0.0013));
  const endWallT = Math.max(0.0016, Math.min(l * 0.034, 0.0028));

  const innerL = Math.max(0.002, l - 2 * endWallT);
  const bayClearW = Math.max(0.001, (w - 2 * sideWallT - centerRibT) * 0.5);
  const bayOffsetZ = (bayClearW + centerRibT) * 0.5;

  // Fits true ~18.4 mm diameter × ~65.4 mm 18650 cells inside 78 × 22 × 42 mm
  const cellR = Math.min(bayClearW * 0.486, (h - floorH) * 0.495);
  const cellCenterY = -h * 0.5 + floorH + cellR;

  const endWallH = Math.min(h, floorH + cellR * 2.02);
  const sideWallH = Math.min(h * 0.72, floorH + cellR * 1.24);
  const centerRibH = Math.min(h * 0.68, floorH + cellR * 1.15);

  // Axial terminal chain inside innerL
  const plateT = Math.min(0.00055, innerL * 0.01);
  const springDepth = Math.min(0.0048, innerL * 0.068);
  const capH = Math.min(0.0014, innerL * 0.022);
  const cellBodyL = Math.max(0.0015, innerL - 2 * plateT - capH - springDepth);

  // Silicone leads ending in stripped/tinned direct-solder tips (exiting -X)
  const wireR = Math.max(0.00048, Math.min(minDim * 0.042, 0.00092));
  const grommetL = Math.max(0.0018, l * 0.032);
  const leadReach = Math.max(0.012, l * 0.28);
  const tipL = Math.max(0.003, l * 0.065);
  const leadExitY = Math.max(-h * 0.5 + wireR + 0.0008, cellCenterY - cellR * 0.28);
  const tipY = Math.max(-h * 0.5 + wireR + 0.0008, -h * 0.5 + floorH * 0.95);
  const tipHalfSpacing = Math.max(wireR * 2.4, Math.min(0.0024, bayOffsetZ * 0.26));
  const endX = -l * 0.5 - leadReach;

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  const cellWrapColor = "#2563eb";
  const cellTexture = useMemo(
    () => create18650CellTexture(cellWrapColor),
    [cellWrapColor]
  );
  useDeferredDispose(cellTexture);

  const blackLeadGeo = useMemo(() => {
    const exitZ = -bayOffsetZ * 0.92;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-l * 0.5 - grommetL * 0.45, leadExitY, exitZ),
      new THREE.Vector3(-l * 0.5 - leadReach * 0.38, leadExitY, exitZ * 0.72),
      new THREE.Vector3(-l * 0.5 - leadReach * 0.74, tipY, -tipHalfSpacing * 1.4),
      new THREE.Vector3(endX, tipY, -tipHalfSpacing),
    ]);
    return new THREE.TubeGeometry(curve, 16, wireR, 8, false);
  }, [bayOffsetZ, endX, grommetL, l, leadExitY, leadReach, tipHalfSpacing, tipY, wireR]);
  useDeferredDispose(blackLeadGeo);

  const redLeadGeo = useMemo(() => {
    const exitZ = bayOffsetZ * 0.92;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-l * 0.5 - grommetL * 0.45, leadExitY, exitZ),
      new THREE.Vector3(-l * 0.5 - leadReach * 0.38, leadExitY, exitZ * 0.72),
      new THREE.Vector3(-l * 0.5 - leadReach * 0.74, tipY, tipHalfSpacing * 1.4),
      new THREE.Vector3(endX, tipY, tipHalfSpacing),
    ]);
    return new THREE.TubeGeometry(curve, 16, wireR, 8, false);
  }, [bayOffsetZ, endX, grommetL, l, leadExitY, leadReach, tipHalfSpacing, tipY, wireR]);
  useDeferredDispose(redLeadGeo);

  const trayRadius = Math.min(floorH * 0.25, l * 0.03, w * 0.03);
  const endWallRadius = Math.min(endWallT * 0.25, endWallH * 0.12, w * 0.03);
  const sideWallRadius = Math.min(sideWallT * 0.3, sideWallH * 0.14, l * 0.03);
  const centerRibRadius = Math.min(centerRibT * 0.3, centerRibH * 0.14, l * 0.03);
  const endWallTopY = -h * 0.5 + endWallH;
  const markSpan = Math.min(endWallT * 0.68, 0.002);
  const markThick = Math.max(0.00032, markSpan * 0.22);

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
          color={color}
          metalness={0.06}
          roughness={0.68}
          emissive={emissive}
          emissiveIntensity={selected ? 0.12 : 0}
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
            color={color}
            metalness={0.06}
            roughness={0.66}
            emissive={emissive}
            emissiveIntensity={selected ? 0.12 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
      ))}

      {/* Raised ±Z side walls with subtle inner snap-fit retention ribs */}
      {([-1, 1] as const).map((side) => (
        <group key={`side-wall-${side}`}>
          <RoundedBox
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
              color={color}
              metalness={0.06}
              roughness={0.66}
              emissive={emissive}
              emissiveIntensity={selected ? 0.12 : 0}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </RoundedBox>

          {([-0.22, 0.22] as const).map((xRatio, idx) => (
            <mesh
              key={`clip-${idx}`}
              position={[
                innerL * xRatio,
                -h * 0.5 + sideWallH + Math.min(0.0007, h * 0.03),
                side * (w * 0.5 - sideWallT * 0.55),
              ]}
              castShadow={castShadow}
            >
              <boxGeometry
                args={[innerL * 0.11, Math.min(0.0014, h * 0.06), sideWallT * 0.9]}
              />
              <meshStandardMaterial
                color={color}
                metalness={0.06}
                roughness={0.62}
                emissive={emissive}
                emissiveIntensity={selected ? 0.12 : 0}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Central bay divider rib separating the two 18650 cells */}
      <RoundedBox
        args={[innerL * 0.98, centerRibH, centerRibT]}
        position={[0, -h * 0.5 + centerRibH * 0.5, 0]}
        radius={centerRibRadius}
        smoothness={3}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color={color}
          metalness={0.06}
          roughness={0.7}
          emissive={emissive}
          emissiveIntensity={selected ? 0.12 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* Molded + / − polarity markings along the ±X end-wall rims */}
      {[
        { x: l * 0.5 - endWallT * 0.5, z: -bayOffsetZ, isPlus: true },
        { x: l * 0.5 - endWallT * 0.5, z: bayOffsetZ, isPlus: false },
        { x: -l * 0.5 + endWallT * 0.5, z: -bayOffsetZ, isPlus: false },
        { x: -l * 0.5 + endWallT * 0.5, z: bayOffsetZ, isPlus: true },
      ].map(({ x, z, isPlus }, idx) => (
        <group key={`pol-mark-${idx}`} position={[x, endWallTopY + 0.00012, z]}>
          <mesh>
            <boxGeometry args={[markThick, 0.00022, markSpan]} />
            <meshStandardMaterial
              color={isPlus ? "#ef4444" : "#cbd5e1"}
              roughness={0.5}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          {isPlus && (
            <mesh>
              <boxGeometry args={[markSpan, 0.00022, markThick]} />
              <meshStandardMaterial
                color="#ef4444"
                roughness={0.5}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          )}
        </group>
      ))}

      {/* Series nickel jumper strap on +X inner wall bridging Bay 0 (+) -> Bay 1 (−) */}
      <mesh
        position={[innerL * 0.5 - plateT * 0.5, cellCenterY, 0]}
        castShadow={castShadow}
      >
        <boxGeometry
          args={[plateT, cellR * 0.92, bayOffsetZ * 2 + cellR * 0.82]}
        />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.92}
          roughness={0.24}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Outer contact plates (−X inner wall) & strain-relief boots (Bay 0 = −, Bay 1 = +) */}
      {([-1, 1] as const).map((zSign) => (
        <group key={`out-term-${zSign}`}>
          <mesh
            position={[
              -innerL * 0.5 + plateT * 0.5,
              cellCenterY,
              zSign * bayOffsetZ,
            ]}
          >
            <boxGeometry args={[plateT, cellR * 0.9, cellR * 0.85]} />
            <meshStandardMaterial
              color="#cbd5e1"
              metalness={0.92}
              roughness={0.24}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh
            position={[
              -l * 0.5 - grommetL * 0.45,
              leadExitY,
              zSign * bayOffsetZ * 0.92,
            ]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow={castShadow}
          >
            <cylinderGeometry args={[wireR * 1.45, wireR * 1.7, grommetL, 10]} />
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

      {/* Two alternating-polarity 18650 Li-Ion cells */}
      {([0, 1] as const).map((i) => {
        const z = (i === 0 ? -1 : 1) * bayOffsetZ;
        const dir = i === 0 ? 1 : -1; // Bay 0: +X positive; Bay 1: -X positive
        const cellCenterX = dir * (springDepth - capH) * 0.5;
        const springWallX = -dir * (innerL * 0.5 - plateT);

        return (
          <group key={`cell-bay-${i}`}>
            {/* Conical coiled compression spring at the negative end */}
            {[
              { r: cellR * 0.48, offset: springDepth * 0.14 },
              { r: cellR * 0.37, offset: springDepth * 0.38 },
              { r: cellR * 0.27, offset: springDepth * 0.62 },
              { r: cellR * 0.18, offset: springDepth * 0.86 },
            ].map((coil, sIdx) => (
              <mesh
                key={`spring-${sIdx}`}
                position={[springWallX + dir * coil.offset, cellCenterY, z]}
                rotation={[0, Math.PI / 2, 0]}
              >
                <torusGeometry
                  args={[coil.r, Math.max(0.00028, springDepth * 0.068), 6, 18]}
                />
                <meshStandardMaterial
                  color="#d1d5db"
                  metalness={0.92}
                  roughness={0.22}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            ))}

            {/* 18650 cell body oriented so local +Y faces positive terminal */}
            <group
              position={[cellCenterX, cellCenterY, z]}
              rotation={[0, 0, -dir * (Math.PI / 2)]}
            >
              <mesh castShadow={castShadow} receiveShadow={receiveShadow}>
                <cylinderGeometry args={[cellR, cellR, cellBodyL, 28]} />
                <meshStandardMaterial
                  color={cellTexture ? "#ffffff" : cellWrapColor}
                  map={cellTexture ?? undefined}
                  metalness={0.18}
                  roughness={0.3}
                  emissive={emissive}
                  emissiveIntensity={selected ? 0.18 : 0}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>

              {/* Rolled crimp groove near positive shoulder */}
              <mesh
                position={[0, cellBodyL * 0.448, 0]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <torusGeometry args={[cellR * 0.96, cellR * 0.032, 6, 24]} />
                <meshStandardMaterial
                  color="#1e3a8a"
                  metalness={0.22}
                  roughness={0.52}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>

              {/* White fishpaper insulator ring protecting positive shoulder */}
              <mesh position={[0, cellBodyL * 0.5 + 0.00006, 0]}>
                <cylinderGeometry
                  args={[cellR * 0.87, cellR * 0.87, 0.0002, 24]}
                />
                <meshStandardMaterial
                  color="#f8fafc"
                  roughness={0.58}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>

              {/* Steel positive cap base + button-top vent nipple */}
              <mesh position={[0, cellBodyL * 0.5 + capH * 0.25, 0]}>
                <cylinderGeometry
                  args={[cellR * 0.56, cellR * 0.58, capH * 0.5, 20]}
                />
                <meshStandardMaterial
                  color="#cbd5e1"
                  metalness={0.9}
                  roughness={0.26}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
              <mesh
                position={[0, cellBodyL * 0.5 + capH * 0.65, 0]}
                castShadow={castShadow}
              >
                <cylinderGeometry
                  args={[cellR * 0.34, cellR * 0.38, capH * 0.7, 20]}
                />
                <meshStandardMaterial
                  color="#e2e8f0"
                  metalness={0.92}
                  roughness={0.2}
                  emissive={emissive}
                  emissiveIntensity={selected ? 0.08 : 0}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>

              {/* Brushed-nickel flat negative end plate */}
              <mesh position={[0, -cellBodyL * 0.5 - 0.00009, 0]}>
                <cylinderGeometry
                  args={[cellR * 0.78, cellR * 0.78, 0.00022, 20]}
                />
                <meshStandardMaterial
                  color="#cbd5e1"
                  metalness={0.9}
                  roughness={0.28}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* Curved black (−) and red (+) silicone leads with bare tinned direct-solder tips */}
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

      {([-1, 1] as const).map((side) => (
        <mesh
          key={`tinned-tip-${side}`}
          position={[endX - tipL * 0.45, tipY, side * tipHalfSpacing]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow={castShadow}
        >
          <cylinderGeometry args={[wireR * 0.56, wireR * 0.56, tipL, 10]} />
          <meshStandardMaterial
            color="#d8dee9"
            metalness={0.95}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}
    </group>
  );
}