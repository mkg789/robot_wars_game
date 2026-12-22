import { RoundedBox } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  BatteryLabelPlate,
  BatteryLeadsAndXt60,
} from "../../../../shared/graphicsPrimitives";
import { createCompactLipoLabelTexture } from "./assets/textures";

export function CompactLipoGraphics({
  size,
  color,
  preview = false,
  selected = false,
}: HardwareGraphicsProps) {
  const safeLength = Math.max(size[0], 0.001);
  const safeHeight = Math.max(size[1], 0.001);
  const safeWidth = Math.max(size[2], 0.001);

  const cellLength = safeLength * 0.98;
  const cellHeight = safeHeight * 0.454;
  const cellCenterY = safeHeight * 0.238; // Spans ±[0.011H, 0.465H] -> 0.022H seam
  const cellRadius = Math.min(
    cellHeight * 0.28,
    safeWidth * 0.16,
    cellLength * 0.08
  );

  const endSealLength = safeLength * 0.024;
  const endSealHeight = safeHeight * 0.78;
  const endSealWidth = safeWidth * 0.93;
  const endSealRadius = Math.min(
    endSealLength * 0.35,
    endSealHeight * 0.15,
    endSealWidth * 0.08
  );

  const cuffLength = safeLength * 0.103;
  const cuffHeight = safeHeight * 0.952;
  const cuffWidth = safeWidth * 1.012;
  const cuffRadius = Math.min(
    cuffLength * 0.15,
    cuffHeight * 0.14,
    cuffWidth * 0.14
  );

  const strapLength = safeLength * 0.058;
  const strapHeight = safeHeight * 0.99; // Spans ±0.495H (nearly flush with deck)
  const strapWidth = safeWidth * 1.03;
  const strapRadius = Math.min(
    strapLength * 0.2,
    strapHeight * 0.14,
    strapWidth * 0.14
  );
  const strapX = safeLength * 0.305;

  const opacity = preview ? 0.55 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";
  const emissiveIntensity = selected ? 0.14 : 0;

  const seamColor = useMemo(() => {
    const base = new THREE.Color(color);
    return `#${base.multiplyScalar(0.28).getHexString()}`;
  }, [color]);

  const strapColor = "#1b222d";

  return (
    <group>
      {/* Inner dark core recess bridging the 2-cell horizontal waist */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry
          args={[safeLength * 0.95, safeHeight * 0.06, safeWidth * 0.94]}
        />
        <meshStandardMaterial
          color={seamColor}
          metalness={0.05}
          roughness={0.78}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {/* Stacked 2S pouch cells (lower + upper 1S cells) */}
      {([-1, 1] as const).map((tier) => (
        <RoundedBox
          key={`cell-${tier}`}
          args={[cellLength, cellHeight, safeWidth]}
          position={[0, tier * cellCenterY, 0]}
          radius={cellRadius}
          smoothness={5}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color={color}
            metalness={0.08}
            roughness={0.27}
            emissive={emissive}
            emissiveIntensity={emissiveIntensity}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
      ))}

      {/* Folded aluminum-foil end seals + central crimp bead reaching ±0.50L */}
      {([-1, 1] as const).map((side) => (
        <group key={`end-${side}`}>
          <RoundedBox
            args={[endSealLength, endSealHeight, endSealWidth]}
            position={[side * (safeLength * 0.5 - endSealLength * 0.5 - safeLength * 0.003), 0, 0]}
            radius={endSealRadius}
            smoothness={3}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          >
            <meshStandardMaterial
              color="#c4cbd4"
              metalness={0.58}
              roughness={0.34}
              emissive={emissive}
              emissiveIntensity={selected ? 0.08 : 0}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </RoundedBox>

          <mesh
            position={[side * safeLength * 0.496, 0, 0]}
            castShadow={castShadow}
          >
            <boxGeometry
              args={[safeLength * 0.008, safeHeight * 0.08, safeWidth * 0.9]}
            />
            <meshStandardMaterial
              color="#8f98a3"
              metalness={0.52}
              roughness={0.44}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>

          {/* Translucent amber Kapton polyimide tape cuffs sealing each end */}
          <RoundedBox
            args={[cuffLength, cuffHeight, cuffWidth]}
            position={[side * safeLength * 0.4265, 0, 0]}
            radius={cuffRadius}
            smoothness={3}
          >
            <meshStandardMaterial
              color="#d1891a"
              metalness={0.12}
              roughness={0.24}
              transparent
              opacity={preview ? 0.35 : 0.78}
              depthWrite={depthWrite}
            />
          </RoundedBox>
        </group>
      ))}

      {/* Wrap-around matte nylon retention straps + open brushed-steel buckles */}
      {([-1, 1] as const).map((side) => {
        const x = side * strapX;
        return (
          <group key={`strap-${side}`}>
            <RoundedBox
              args={[strapLength, strapHeight, strapWidth]}
              position={[x, 0, 0]}
              radius={strapRadius}
              smoothness={3}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            >
              <meshStandardMaterial
                color={strapColor}
                metalness={0.04}
                roughness={0.9}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </RoundedBox>

            {/* Open 4-bar metal buckle framing the strap on top */}
            <group position={[x, safeHeight * 0.498, 0]}>
              {([-1, 1] as const).map((zSide) => (
                <mesh
                  key={`rail-${zSide}`}
                  position={[0, 0, zSide * safeWidth * 0.07]}
                >
                  <boxGeometry
                    args={[safeLength * 0.076, safeHeight * 0.022, safeWidth * 0.018]}
                  />
                  <meshStandardMaterial
                    color="#9aa3ad"
                    metalness={0.86}
                    roughness={0.26}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>
              ))}
              {([-1, 1] as const).map((xSide) => (
                <mesh
                  key={`bar-${xSide}`}
                  position={[xSide * safeLength * 0.032, safeHeight * 0.002, 0]}
                >
                  <boxGeometry
                    args={[safeLength * 0.012, safeHeight * 0.014, safeWidth * 0.158]}
                  />
                  <meshStandardMaterial
                    color="#9aa3ad"
                    metalness={0.86}
                    roughness={0.26}
                    transparent={preview}
                    opacity={opacity}
                    depthWrite={depthWrite}
                  />
                </mesh>
              ))}
            </group>
          </group>
        );
      })}

      {/* Label seated cleanly above upper cell (+0.468H > +0.465H), clear of straps/cuffs */}
      <BatteryLabelPlate
        length={safeLength}
        height={safeHeight}
        width={safeWidth}
        label="LiPo 2S"
        specs="7.4V | 1000mAh | LiPo"
        surfaceY={safeHeight * 0.468}
        badgeLengthRatio={0.46}
        badgeWidthRatio={0.42}
        createTexture={createCompactLipoLabelTexture}
      />

      <BatteryLeadsAndXt60
        safeLength={safeLength}
        safeHeight={safeHeight}
        safeWidth={safeWidth}
        selected={selected}
      />
    </group>
  );
}