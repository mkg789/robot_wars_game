import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { PcbHeaderPins } from "../../../../shared/graphicsPrimitives";
import { usePcbMaterials } from "../../../../shared/pcbMaterials";

export function L298nHbridgeGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const sx = Math.max(0.005, size[0]);
  const sy = Math.max(0.005, size[1]);
  const sz = Math.max(0.005, size[2]);
  const materials = usePcbMaterials();
  const opacity = preview ? 0.48 : 1;

  return (
    <group>
      <RoundedBox
        args={[sx, sy * 0.14, sz]}
        position={[0, -sy * 0.4, 0]}
        radius={Math.min(sx, sz) * 0.04}
        smoothness={4}
        material={materials.redPcb}
        castShadow
        receiveShadow
      />
      <mesh position={[0, sy * 0.04, -sz * 0.16]} castShadow>
        <boxGeometry args={[sx * 0.56, sy * 0.72, sz * 0.36]} />
        <meshStandardMaterial
          color={selected ? "#fbbf24" : "#334155"}
          metalness={0.85}
          roughness={0.3}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[-sx * 0.38, -sy * 0.2, 0]} castShadow>
        <boxGeometry args={[sx * 0.18, sy * 0.26, sz * 0.44]} />
        <meshStandardMaterial
          color="#2563eb"
          roughness={0.45}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[sx * 0.38, -sy * 0.2, 0]} castShadow>
        <boxGeometry args={[sx * 0.18, sy * 0.26, sz * 0.44]} />
        <meshStandardMaterial
          color="#2563eb"
          roughness={0.45}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <PcbHeaderPins
        count={6}
        x={0}
        y={-sy * 0.28}
        spread={sz * 0.55}
        pinRadius={Math.min(sx, sz) * 0.025}
        pinLength={sy * 0.22}
        materials={materials}
      />
    </group>
  );
}
