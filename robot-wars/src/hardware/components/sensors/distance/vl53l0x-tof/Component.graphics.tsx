import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  PcbHeaderPins,
  PcbMountingHole,
} from "../../../../shared/graphicsPrimitives";
import { usePcbMaterials } from "../../../../shared/pcbMaterials";

export function Vl53l0xTofGraphics({ size }: HardwareGraphicsProps) {
  const sx = Math.max(0.001, size[0]);
  const sy = Math.max(0.001, size[1]);
  const sz = Math.max(0.001, size[2]);
  const materials = usePcbMaterials();

  return (
    <group>
      <RoundedBox
        args={[sx, sy * 0.45, sz]}
        radius={Math.min(sx, sy, sz) * 0.08}
        smoothness={3}
        material={materials.bluePcb}
        castShadow
        receiveShadow
      />
      <mesh position={[sx * 0.12, sy * 0.35, 0]} material={materials.opticalLens} castShadow>
        <boxGeometry args={[sx * 0.24, sy * 0.35, sz * 0.38]} />
      </mesh>
      <PcbHeaderPins
        count={4}
        x={-sx * 0.4}
        y={0}
        spread={sz * 0.6}
        pinRadius={Math.max(0.0004, Math.min(sx, sz) * 0.035)}
        pinLength={Math.max(0.001, sx * 0.2)}
        materials={materials}
      />
      {([-1, 1] as const).map((side) => (
        <PcbMountingHole
          key={side}
          position={[sx * 0.38, sy * 0.24, side * sz * 0.35]}
          radius={Math.min(sx, sz) * 0.06}
          materials={materials}
        />
      ))}
    </group>
  );
}
