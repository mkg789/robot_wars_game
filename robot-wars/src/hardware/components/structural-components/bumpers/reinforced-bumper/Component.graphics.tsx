import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

export function ReinforcedBumperGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const radius = Math.min(length, height, width);
  const materialProps = {
    transparent: preview,
    opacity: preview ? 0.48 : 1,
    emissive: selected ? "#0284c7" : "#000000",
    emissiveIntensity: selected ? 0.25 : 0,
  };

  return (
    <group>
      <RoundedBox
        args={[length, height, width]}
        radius={Math.min(0.04, radius * 0.3)}
        smoothness={3}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={color}
          metalness={0.52}
          roughness={0.36}
          {...materialProps}
        />
      </RoundedBox>
      {([-0.36, 0, 0.36] as const).map((zFrac, idx) => (
        <mesh
          key={`bumper-rib-${idx}`}
          position={[length * 0.505, 0, zFrac * width]}
          castShadow
        >
          <boxGeometry args={[0.018, height * 0.72, width * 0.06]} />
          <meshStandardMaterial
            color="#1e293b"
            metalness={0.8}
            roughness={0.3}
            {...materialProps}
          />
        </mesh>
      ))}
    </group>
  );
}
