import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  BatteryLabelPlate,
  BatteryLeadsAndXt60,
} from "../../../../shared/graphicsPrimitives";
import { createHeavyDutyLipoLabelTexture } from "./assets/textures";

export function HeavyDutyLipoGraphics({
  size,
  color,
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
          args={[safeLength, safeHeight * 0.82, safeWidth]}
          position={[0, 0, 0]}
          radius={minDimension * 0.105}
          smoothness={8}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={color}
            metalness={0.09}
            roughness={0.32}
            emissive={selected ? "#b7791f" : "#000000"}
            emissiveIntensity={selected ? 0.07 : 0}
          />
        </RoundedBox>

        {Array.from({ length: 6 }, (_, index) => {
          const cellX = -safeLength * 0.4 + index * safeLength * 0.16;
          return (
            <RoundedBox
              key={index}
              args={[safeLength * 0.145, safeHeight * 0.08, safeWidth * 0.72]}
              position={[cellX, safeHeight * 0.42, 0]}
              radius={minDimension * 0.05}
              smoothness={6}
              castShadow
            >
              <meshStandardMaterial
                color={color}
                metalness={0.07}
                roughness={0.31}
              />
            </RoundedBox>
          );
        })}

        {([-1, 1] as const).map((side) => (
          <mesh
            key={side}
            position={[side * safeLength * 0.35, safeHeight * 0.475, 0]}
            castShadow
          >
            <boxGeometry
              args={[safeLength * 0.045, safeHeight * 0.04, safeWidth * 1.01]}
            />
            <meshStandardMaterial color="#171e28" roughness={0.88} />
          </mesh>
        ))}

        <RoundedBox
          args={[safeLength * 0.88, safeHeight * 0.035, safeWidth * 0.86]}
          position={[0, safeHeight * 0.41, 0]}
          radius={minDimension * 0.035}
          smoothness={4}
        >
          <meshStandardMaterial
            color="#222c38"
            metalness={0.25}
            roughness={0.42}
          />
        </RoundedBox>

        <RoundedBox
          args={[safeLength * 0.075, safeHeight * 0.45, safeWidth * 0.92]}
          position={[safeLength * 0.45, safeHeight * 0.015, 0]}
          radius={minDimension * 0.045}
          smoothness={4}
        >
          <meshStandardMaterial
            color="#151d28"
            metalness={0.3}
            roughness={0.4}
          />
        </RoundedBox>

        <BatteryLabelPlate
          length={safeLength}
          height={safeHeight}
          width={safeWidth}
          label="LiPo 4S"
          specs="14.8V | 5000mAh | LiPo"
          surfaceY={safeHeight * 0.455}
          badgeLengthRatio={0.4}
          badgeWidthRatio={0.38}
          createTexture={createHeavyDutyLipoLabelTexture}
        />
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
