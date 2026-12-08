import type { HardwareGraphicsProps } from "../../../../contracts";

export function HobbyServoGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const safeL = Math.max(0.01, length);
  const safeH = Math.max(0.01, height);
  const safeW = Math.max(0.01, width);
  const opacity = preview ? 0.48 : 1;

  return (
    <group>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[safeL, safeH * 0.78, safeW]} />
        <meshStandardMaterial
          color={selected ? "#fbbf24" : color}
          roughness={0.55}
          metalness={0.25}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[0, safeH * 0.14, 0]} castShadow>
        <boxGeometry args={[safeL * 1.24, safeH * 0.1, safeW * 0.94]} />
        <meshStandardMaterial
          color="#1e293b"
          roughness={0.5}
          metalness={0.3}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[safeL * 0.24, safeH * 0.45, 0]} castShadow>
        <cylinderGeometry
          args={[safeW * 0.24, safeW * 0.24, safeH * 0.16, 16]}
        />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.35}
          metalness={0.7}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[safeL * 0.24, safeH * 0.55, 0]} castShadow>
        <boxGeometry args={[safeL * 0.56, safeH * 0.08, safeW * 0.28]} />
        <meshStandardMaterial
          color="#f8fafc"
          roughness={0.45}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
}
