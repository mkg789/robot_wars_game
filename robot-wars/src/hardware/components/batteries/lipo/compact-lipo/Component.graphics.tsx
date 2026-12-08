import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  BatteryLabelPlate,
  BatteryLeadsAndXt60,
} from "../../../../shared/graphicsPrimitives";
import { createCompactLipoLabelTexture } from "./assets/textures";

export function CompactLipoGraphics({
  size,
  color,
  selected = false,
}: HardwareGraphicsProps) {
  const safeLength = Math.max(size[0], 0.001);
  const safeHeight = Math.max(size[1], 0.001);
  const safeWidth = Math.max(size[2], 0.001);
  const minDimension = Math.min(safeHeight, safeWidth);
  const strapColor = "#1b222d";

  return (
    <group>
      <group>
        <RoundedBox
          args={[safeLength, safeHeight * 0.88, safeWidth]}
          position={[0, 0, 0]}
          radius={minDimension * 0.105}
          smoothness={8}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={color}
            metalness={0.06}
            roughness={0.36}
            emissive={selected ? "#b7791f" : "#000000"}
            emissiveIntensity={selected ? 0.07 : 0}
          />
        </RoundedBox>

        {([-1, 1] as const).map((side) => (
          <RoundedBox
            key={side}
            args={[safeLength * 0.035, safeHeight * 0.79, safeWidth * 0.96]}
            position={[side * safeLength * 0.47, 0, 0]}
            radius={minDimension * 0.025}
            smoothness={3}
          >
            <meshStandardMaterial
              color="#b8bdc4"
              metalness={0.08}
              roughness={0.53}
            />
          </RoundedBox>
        ))}

        {([-1, 1] as const).map((side) => (
          <RoundedBox
            key={side}
            args={[safeLength * 0.44, safeHeight * 0.12, safeWidth * 0.88]}
            position={[side * safeLength * 0.235, safeHeight * 0.4, 0]}
            radius={minDimension * 0.07}
            smoothness={6}
            castShadow
          >
            <meshStandardMaterial
              color={color}
              metalness={0.03}
              roughness={0.32}
            />
          </RoundedBox>
        ))}

        <mesh position={[0, safeHeight * 0.448, 0]}>
          <boxGeometry
            args={[safeLength * 0.018, safeHeight * 0.035, safeWidth * 0.94]}
          />
          <meshStandardMaterial
            color="#8f552e"
            metalness={0.12}
            roughness={0.62}
          />
        </mesh>

        {([-1, 1] as const).map((side) => (
          <group key={side}>
            <mesh
              position={[side * safeLength * 0.31, safeHeight * 0.455, 0]}
              castShadow
            >
              <boxGeometry
                args={[safeLength * 0.055, safeHeight * 0.035, safeWidth * 0.98]}
              />
              <meshStandardMaterial color={strapColor} roughness={0.95} />
            </mesh>
            <RoundedBox
              args={[safeLength * 0.075, safeHeight * 0.012, safeWidth * 0.09]}
              position={[side * safeLength * 0.31, safeHeight * 0.478, 0]}
              radius={minDimension * 0.01}
              smoothness={3}
            >
              <meshStandardMaterial
                color="#8d969f"
                metalness={0.85}
                roughness={0.28}
              />
            </RoundedBox>
          </group>
        ))}

        <BatteryLabelPlate
          length={safeLength}
          height={safeHeight}
          width={safeWidth}
          label="LiPo 2S"
          specs="7.4V | 1500mAh | LiPo"
          surfaceY={safeHeight * 0.455}
          badgeLengthRatio={0.46}
          badgeWidthRatio={0.42}
          createTexture={createCompactLipoLabelTexture}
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
