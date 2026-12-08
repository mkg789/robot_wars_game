import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  BatteryCaseScrew,
  BatteryLabelPlate,
  BatteryLeadsAndXt60,
} from "../../../../shared/graphicsPrimitives";
import { createStandardLipoLabelTexture } from "./assets/textures";

export function StandardLipoGraphics({
  size,
  selected = false,
}: HardwareGraphicsProps) {
  const safeLength = Math.max(size[0], 0.001);
  const safeHeight = Math.max(size[1], 0.001);
  const safeWidth = Math.max(size[2], 0.001);
  const minDimension = Math.min(safeHeight, safeWidth);

  return (
    <group>
      <group>
        <RoundedBox
          args={[safeLength, safeHeight * 0.94, safeWidth]}
          position={[0, 0, 0]}
          radius={minDimension * 0.035}
          smoothness={3}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color="#303945"
            metalness={0.38}
            roughness={0.3}
            emissive={selected ? "#b7791f" : "#000000"}
            emissiveIntensity={selected ? 0.07 : 0}
          />
        </RoundedBox>

        <RoundedBox
          args={[safeLength * 0.97, safeHeight * 0.19, safeWidth * 0.98]}
          position={[0, -safeHeight * 0.34, 0]}
          radius={minDimension * 0.045}
          smoothness={4}
        >
          <meshStandardMaterial
            color="#202832"
            metalness={0.3}
            roughness={0.42}
          />
        </RoundedBox>

        <mesh position={[0, -safeHeight * 0.2, 0]}>
          <boxGeometry
            args={[safeLength * 0.94, safeHeight * 0.012, safeWidth * 0.96]}
          />
          <meshStandardMaterial color="#10161e" roughness={0.7} />
        </mesh>

        {([-1, 1] as const).map((side) => (
          <RoundedBox
            key={side}
            args={[safeLength * 0.075, safeHeight * 0.77, safeWidth * 1.015]}
            position={[side * safeLength * 0.455, 0, 0]}
            radius={minDimension * 0.035}
            smoothness={4}
          >
            <meshStandardMaterial
              color="#171e27"
              metalness={0.42}
              roughness={0.32}
            />
          </RoundedBox>
        ))}

        {([-1, 0, 1] as const).map((side) => (
          <RoundedBox
            key={side}
            args={[safeLength * 0.035, safeHeight * 0.66, safeWidth * 0.025]}
            position={[side * safeLength * 0.28, 0, safeWidth * 0.493]}
            radius={minDimension * 0.012}
            smoothness={3}
          >
            <meshStandardMaterial
              color="#68727e"
              metalness={0.48}
              roughness={0.36}
            />
          </RoundedBox>
        ))}

        {([-1, 1] as const).map((x) =>
          ([-1, 1] as const).map((z) => (
            <BatteryCaseScrew
              key={`${x}-${z}`}
              position={[
                x * safeLength * 0.41,
                safeHeight * 0.47,
                z * safeWidth * 0.39,
              ]}
              scale={minDimension * 0.023}
            />
          ))
        )}

        <BatteryLabelPlate
          length={safeLength}
          height={safeHeight}
          width={safeWidth}
          label="LiPo 3S"
          specs="11.1V | 2200mAh | LiPo"
          surfaceY={safeHeight * 0.455}
          badgeLengthRatio={0.58}
          badgeWidthRatio={0.52}
          createTexture={createStandardLipoLabelTexture}
        />

        {([-1, 0, 1] as const).map((side) => (
          <mesh
            key={side}
            position={[
              -safeLength * 0.12,
              safeHeight * 0.18,
              side * safeWidth * 0.498,
            ]}
          >
            <boxGeometry
              args={[safeLength * 0.22, safeHeight * 0.025, safeWidth * 0.009]}
            />
            <meshStandardMaterial color="#111820" />
          </mesh>
        ))}
      </group>

      <BatteryLeadsAndXt60
        safeLength={safeLength}
        safeHeight={safeHeight}
        safeWidth={safeWidth}
        selected={selected}
      />
    </group>
  );
}
