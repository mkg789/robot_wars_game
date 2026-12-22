import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createFuseTopLabelTexture(rating = "20"): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle recessed border line
  ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  // Bold stamped rating centered between test-probe pads
  ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
  ctx.font = "900 58px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(rating, canvas.width * 0.5, canvas.height * 0.53);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createFuseSideLabelTexture(
  rating = "20A",
  voltage = "32V"
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 54px system-ui, -apple-system, sans-serif";
  ctx.fillText(rating, canvas.width * 0.5, canvas.height * 0.4);

  ctx.font = "700 28px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.fillText(voltage, canvas.width * 0.5, canvas.height * 0.77);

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

export function InlineFuse20aGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.008, size[0]);
  const h = Math.max(0.006, size[1]);
  const w = Math.max(0.005, size[2]);
  const minDim = Math.min(l, h, w);

  // Molded elastomer holder body seated flush at y = -h/2
  const bodyL = l * 0.68; // ~27.2 mm on 40 mm nominal length
  const cradleH = h * 0.56; // ~12.3 mm lower housing height
  const cradleCenterY = -h * 0.5 + cradleH * 0.5;
  const cradleTopY = -h * 0.5 + cradleH;

  // Tapered ±X strain-relief boots spanning bodyL/2 -> l/2
  const bootL = (l - bodyL) * 0.5;
  const bootBaseR = Math.min(cradleH * 0.34, w * 0.32);
  const bootTipR = Math.max(0.0014, bootBaseR * 0.54);
  const bootY = -h * 0.5 + cradleH * 0.44;

  // 12–14 AWG inline red pigtails exiting ±X beyond the boots
  const wireR = Math.max(0.0008, Math.min(bootTipR * 0.68, minDim * 0.095));
  const leadReach = Math.max(0.008, l * 0.24);
  const tipL = Math.max(0.0032, l * 0.09);
  const endY = Math.max(-h * 0.5 + wireR + 0.0006, bootY - h * 0.04);

  // Standard ATO/ATC blade fuse dimensions scaled proportionally inside holder
  const fuseBodyL = Math.min(bodyL * 0.72, 0.0195);
  const fuseBodyW = Math.min(w * 0.42, 0.0058);
  const fuseBodyH = h * 0.36; // Spans cradleTopY - overlap -> ~0.40h
  const fuseBodyCenterY = cradleTopY + fuseBodyH * 0.42;
  const fuseTopY = fuseBodyCenterY + fuseBodyH * 0.5;
  const bladeOffsetX = fuseBodyL * 0.28;
  const bladeW = fuseBodyL * 0.21;
  const bladeT = Math.max(0.0005, fuseBodyW * 0.14);
  const bladeH = cradleH * 0.42;

  // Clear/smoked polycarbonate snap-on protective cap spanning cradleTop -> +h/2
  const capOverlap = Math.min(0.0009, h * 0.04);
  const capBottomY = cradleTopY - capOverlap;
  const capH = Math.max(0.001, h * 0.5 - capBottomY);
  const capCenterY = capBottomY + capH * 0.5;
  const capL = bodyL * 0.92;
  const capW = w * 0.96;

  const opacity = preview ? 0.45 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  const topTex = useMemo(() => createFuseTopLabelTexture("20"), []);
  const sideTex = useMemo(() => createFuseSideLabelTexture("20A", "32V"), []);
  useDeferredDispose(topTex);
  useDeferredDispose(sideTex);

  // Internal S-shaped zinc fuse link visible inside translucent blade fuse body
  const fuseLinkGeo = useMemo(() => {
    const linkBottomY = fuseBodyCenterY - fuseBodyH * 0.38;
    const linkMidY = fuseBodyCenterY;
    const swingY = fuseBodyH * 0.16;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-bladeOffsetX, linkBottomY, 0),
      new THREE.Vector3(-bladeOffsetX * 0.72, linkMidY + swingY, 0),
      new THREE.Vector3(0, linkMidY, 0),
      new THREE.Vector3(bladeOffsetX * 0.72, linkMidY - swingY, 0),
      new THREE.Vector3(bladeOffsetX, linkBottomY, 0),
    ]);
    return new THREE.TubeGeometry(
      curve,
      20,
      Math.max(0.00028, fuseBodyW * 0.075),
      8,
      false
    );
  }, [bladeOffsetX, fuseBodyCenterY, fuseBodyH, fuseBodyW]);
  useDeferredDispose(fuseLinkGeo);

  const leftLeadGeo = useMemo(() => {
    const startX = -l * 0.5 + 0.0002;
    const endX = -l * 0.5 - leadReach;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(startX, bootY, 0),
      new THREE.Vector3(startX - leadReach * 0.36, bootY, 0),
      new THREE.Vector3(startX - leadReach * 0.72, endY, 0),
      new THREE.Vector3(endX, endY, 0),
    ]);
    return new THREE.TubeGeometry(curve, 14, wireR, 10, false);
  }, [bootY, endY, l, leadReach, wireR]);
  useDeferredDispose(leftLeadGeo);

  const rightLeadGeo = useMemo(() => {
    const startX = l * 0.5 - 0.0002;
    const endX = l * 0.5 + leadReach;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(startX, bootY, 0),
      new THREE.Vector3(startX + leadReach * 0.36, bootY, 0),
      new THREE.Vector3(startX + leadReach * 0.72, endY, 0),
      new THREE.Vector3(endX, endY, 0),
    ]);
    return new THREE.TubeGeometry(curve, 14, wireR, 10, false);
  }, [bootY, endY, l, leadReach, wireR]);
  useDeferredDispose(rightLeadGeo);

  const cradleRadius = Math.min(bodyL * 0.07, cradleH * 0.14, w * 0.14);
  const fuseRadius = Math.min(
    fuseBodyL * 0.06,
    fuseBodyH * 0.16,
    fuseBodyW * 0.16
  );
  const capRadius = Math.min(capL * 0.06, capH * 0.2, capW * 0.14);

  return (
    <group>
      {/* Lower molded elastomer holder cradle seated flush at y = -h/2 */}
      <RoundedBox
        args={[bodyL, cradleH, w]}
        position={[0, cradleCenterY, 0]}
        radius={cradleRadius}
        smoothness={3}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#1c222b"
          metalness={0.05}
          roughness={0.78}
          emissive={emissive}
          emissiveIntensity={selected ? 0.14 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* Recessed top rim seal lip around the blade cavity */}
      <RoundedBox
        args={[bodyL * 0.96, Math.min(0.0014, h * 0.065), w * 1.03]}
        position={[0, cradleTopY - 0.0005, 0]}
        radius={Math.min(0.0006, w * 0.06)}
        smoothness={2}
        castShadow={castShadow}
      >
        <meshStandardMaterial
          color="#252e3a"
          metalness={0.06}
          roughness={0.72}
          emissive={emissive}
          emissiveIntensity={selected ? 0.1 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* Dark recessed cavity slot beneath the fuse blades */}
      <mesh position={[0, cradleTopY + 0.00008, 0]}>
        <boxGeometry args={[fuseBodyL * 1.04, 0.00025, fuseBodyW * 1.18]} />
        <meshStandardMaterial
          color="#0b0f14"
          roughness={0.95}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Side tactile grip ribs along ±Z housing walls */}
      {([-1, 1] as const).map((zSide) =>
        ([-0.24, 0, 0.24] as const).map((xRatio, idx) => (
          <mesh
            key={`rib-${zSide}-${idx}`}
            position={[
              bodyL * xRatio,
              cradleCenterY - cradleH * 0.06,
              zSide * (w * 0.5 + 0.00028),
            ]}
          >
            <boxGeometry
              args={[bodyL * 0.06, cradleH * 0.52, 0.00055]}
            />
            <meshStandardMaterial
              color="#283240"
              metalness={0.05}
              roughness={0.82}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))
      )}

      {/* Rear hinge knuckles (-Z) and front snap-latch clasp (+Z) */}
      {([-0.26, 0.26] as const).map((xRatio, idx) => (
        <mesh
          key={`hinge-${idx}`}
          position={[
            capL * xRatio,
            cradleTopY,
            -(w * 0.5 + 0.00035),
          ]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow={castShadow}
        >
          <cylinderGeometry args={[0.0009, 0.0009, capL * 0.14, 10]} />
          <meshStandardMaterial
            color="#252e3a"
            metalness={0.08}
            roughness={0.68}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}
      <mesh
        position={[0, cradleTopY - 0.0005, w * 0.5 + 0.00048]}
        castShadow={castShadow}
      >
        <boxGeometry args={[capL * 0.34, Math.min(0.0028, h * 0.13), 0.0009]} />
        <meshStandardMaterial
          color="#2c3747"
          metalness={0.08}
          roughness={0.64}
          emissive={emissive}
          emissiveIntensity={selected ? 0.1 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Ribbed tapered ±X strain-relief boots spanning bodyL/2 -> l/2 */}
      {([-1, 1] as const).map((side) => {
        const bootCenterX = side * (bodyL * 0.5 + bootL * 0.5);
        return (
          <group key={`boot-${side}`}>
            <mesh
              position={[bootCenterX, bootY, 0]}
              rotation={[0, 0, -side * (Math.PI / 2)]}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            >
              <cylinderGeometry args={[bootTipR, bootBaseR, bootL, 16]} />
              <meshStandardMaterial
                color="#171d25"
                metalness={0.04}
                roughness={0.82}
                emissive={emissive}
                emissiveIntensity={selected ? 0.1 : 0}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            {([0.28, 0.62] as const).map((t, idx) => {
              const ringR = THREE.MathUtils.lerp(bootBaseR, bootTipR, t);
              return (
                <mesh
                  key={`boot-ring-${idx}`}
                  position={[
                    side * (bodyL * 0.5 + bootL * t),
                    bootY,
                    0,
                  ]}
                  rotation={[0, Math.PI / 2, 0]}
                >
                  <torusGeometry
                    args={[ringR * 1.03, Math.max(0.00028, ringR * 0.14), 6, 16]}
                  />
                  <meshStandardMaterial
                    color="#11161d"
                    roughness={0.88}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>
              );
            })}
          </group>
        );
      })}

      {/* Dual zinc-plated ATO blades descending into the holder cradle */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`blade-${side}`}
          position={[
            side * bladeOffsetX,
            cradleTopY - bladeH * 0.25,
            0,
          ]}
          renderOrder={1}
        >
          <boxGeometry args={[bladeW, bladeH, bladeT]} />
          <meshStandardMaterial
            color="#d8dee9"
            metalness={0.94}
            roughness={0.2}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}

      {/* Internal S-shaped fusible zinc element visible inside the fuse body */}
      <mesh geometry={fuseLinkGeo} renderOrder={1}>
        <meshStandardMaterial
          color="#e2e8f0"
          metalness={0.95}
          roughness={0.18}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Translucent colored ATO/ATC polycarbonate fuse body (yellow #eab308 = 20A) */}
      <RoundedBox
        args={[fuseBodyL, fuseBodyH, fuseBodyW]}
        position={[0, fuseBodyCenterY, 0]}
        radius={fuseRadius}
        smoothness={3}
        renderOrder={2}
        castShadow={castShadow}
      >
        <meshStandardMaterial
          color={color}
          metalness={0.06}
          roughness={0.2}
          emissive={selected ? color : "#000000"}
          emissiveIntensity={selected ? 0.28 : 0.04}
          transparent
          opacity={preview ? 0.36 : 0.78}
          depthWrite={false}
        />
      </RoundedBox>

      {/* Flared upper grip lip & dual metallic test-probe pads */}
      <RoundedBox
        args={[fuseBodyL * 1.03, Math.min(0.0014, fuseBodyH * 0.2), fuseBodyW * 1.08]}
        position={[0, fuseTopY - 0.0005, 0]}
        radius={Math.min(0.00045, fuseBodyW * 0.08)}
        smoothness={2}
        renderOrder={2}
      >
        <meshStandardMaterial
          color={color}
          metalness={0.08}
          roughness={0.26}
          emissive={selected ? color : "#000000"}
          emissiveIntensity={selected ? 0.25 : 0}
          transparent={preview}
          opacity={preview ? 0.48 : 0.94}
          depthWrite={depthWrite}
        />
      </RoundedBox>
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`probe-pad-${side}`}
          position={[side * fuseBodyL * 0.36, fuseTopY + 0.00022, 0]}
          renderOrder={2}
        >
          <boxGeometry args={[fuseBodyL * 0.14, 0.00028, fuseBodyW * 0.44]} />
          <meshStandardMaterial
            color="#e2e8f0"
            metalness={0.94}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}

      {/* Stamped rating labels ("20" on top, "20A / 32V" on both sides) */}
      {topTex && (
        <mesh
          position={[0, fuseTopY + 0.00025, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={3}
        >
          <planeGeometry args={[fuseBodyL * 0.56, fuseBodyW * 0.88]} />
          <meshStandardMaterial
            map={topTex}
            transparent
            opacity={preview ? 0.45 : 0.95}
            roughness={0.5}
            depthWrite={false}
          />
        </mesh>
      )}
      {sideTex &&
        ([-1, 1] as const).map((zSide) => (
          <mesh
            key={`side-label-${zSide}`}
            position={[
              0,
              fuseBodyCenterY,
              zSide * (fuseBodyW * 0.5 + 0.00012),
            ]}
            rotation={[0, zSide > 0 ? 0 : Math.PI, 0]}
            renderOrder={3}
          >
            <planeGeometry args={[fuseBodyL * 0.72, fuseBodyH * 0.78]} />
            <meshStandardMaterial
              map={sideTex}
              transparent
              opacity={preview ? 0.42 : 0.92}
              roughness={0.5}
              depthWrite={false}
            />
          </mesh>
        ))}

      {/* Smoked translucent polycarbonate snap-on waterproof dust cap */}
      <RoundedBox
        args={[capL, capH, capW]}
        position={[0, capCenterY, 0]}
        radius={capRadius}
        smoothness={3}
        renderOrder={4}
      >
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.12}
          roughness={0.14}
          transparent
          opacity={preview ? 0.14 : 0.24}
          depthWrite={false}
        />
      </RoundedBox>

      {/* Curved inline red insulated pigtails with stripped tinned tips */}
      <mesh geometry={leftLeadGeo} castShadow={castShadow}>
        <meshStandardMaterial
          color="#dc2626"
          metalness={0.04}
          roughness={0.52}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      <mesh geometry={rightLeadGeo} castShadow={castShadow}>
        <meshStandardMaterial
          color="#dc2626"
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
          position={[side * (l * 0.5 + leadReach + tipL * 0.45), endY, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow={castShadow}
        >
          <cylinderGeometry args={[wireR * 0.62, wireR * 0.62, tipL, 10]} />
          <meshStandardMaterial
            color="#d8dee9"
            metalness={0.95}
            roughness={0.2}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}
    </group>
  );
}