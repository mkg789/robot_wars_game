import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  PcbChip,
  PcbHeaderPins,
  PcbLed,
} from "../../../../shared/graphicsPrimitives";
import { usePcbMaterials } from "../../../../shared/pcbMaterials";

export function IrObstacleGraphics({ size }: HardwareGraphicsProps) {
  const sx = Math.max(0.001, size[0]);
  const sy = Math.max(0.001, size[1]);
  const sz = Math.max(0.001, size[2]);
  const materials = usePcbMaterials();
  const pcbRadius = Math.min(sx, sy, sz) * 0.08;

  return (
    <group>
      <RoundedBox
        args={[sx * 0.8, sy * 0.36, sz]}
        radius={pcbRadius}
        smoothness={4}
        position={[-sx * 0.08, 0, 0]}
        material={materials.bluePcb}
        castShadow
        receiveShadow
      />
      <PcbChip
        position={[-sx * 0.06, sy * 0.25, 0]}
        size={[sx * 0.2, sy * 0.22, sz * 0.28]}
        materials={materials}
      />
      <mesh
        position={[sx * 0.42, 0, -sz * 0.2]}
        rotation={[0, 0, -Math.PI / 2]}
        material={materials.opticalLens}
        castShadow
      >
        <cylinderGeometry args={[sz * 0.12, sz * 0.12, sx * 0.24, 12]} />
      </mesh>
      <mesh
        position={[sx * 0.42, 0, sz * 0.2]}
        rotation={[0, 0, -Math.PI / 2]}
        material={materials.darkHousing}
        castShadow
      >
        <cylinderGeometry args={[sz * 0.12, sz * 0.12, sx * 0.24, 12]} />
      </mesh>
      <PcbHeaderPins
        count={3}
        x={-sx * 0.45}
        y={-sy * 0.12}
        spread={sz * 0.48}
        pinRadius={Math.min(sx, sz) * 0.04}
        pinLength={sy * 0.42}
        materials={materials}
      />
      <PcbLed
        position={[-sx * 0.25, sy * 0.24, sz * 0.34]}
        size={Math.min(sx, sz) * 0.055}
        material={materials.led}
      />
    </group>
  );
}
