import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  PcbLed,
  PcbScrew,
} from "../../../../shared/graphicsPrimitives";
import { usePcbMaterials } from "../../../../shared/pcbMaterials";

export function LidarRplidarA1Graphics({ size }: HardwareGraphicsProps) {
  const sx = Math.max(0.001, size[0]);
  const sy = Math.max(0.001, size[1]);
  const sz = Math.max(0.001, size[2]);
  const materials = usePcbMaterials();
  const pcbRadius = Math.min(sx, sy, sz) * 0.09;
  const radius = Math.min(sx, sz) * 0.44;
  const baseHeight = sy * 0.4;
  const turretHeight = sy * 0.5;
  const windowWidth = sx * 0.13;

  return (
    <group>
      <RoundedBox
        args={[sx * 0.94, baseHeight, sz * 0.94]}
        radius={pcbRadius}
        smoothness={4}
        position={[0, -sy * 0.29, 0]}
        material={materials.darkHousing}
        castShadow
        receiveShadow
      />
      <mesh position={[0, -sy * 0.07, 0]} material={materials.silver} castShadow>
        <cylinderGeometry
          args={[radius * 1.12, radius * 1.12, sy * 0.045, 48]}
        />
      </mesh>
      <mesh position={[0, sy * 0.02, 0]} material={materials.black}>
        <cylinderGeometry
          args={[radius * 1.04, radius * 1.04, sy * 0.045, 48]}
        />
      </mesh>
      <mesh
        position={[0, sy * 0.245, 0]}
        material={materials.turretBody}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[radius, radius * 0.96, turretHeight, 48]} />
      </mesh>
      <mesh position={[0, sy * 0.495, 0]} material={materials.darkHousing}>
        <cylinderGeometry
          args={[radius * 0.9, radius * 0.95, sy * 0.025, 48]}
        />
      </mesh>
      <RoundedBox
        args={[windowWidth, turretHeight * 0.6, sz * 0.25]}
        radius={Math.min(windowWidth, turretHeight * 0.6, sz * 0.25) * 0.12}
        smoothness={4}
        position={[radius * 0.82, sy * 0.245, 0]}
        material={materials.opticalLens}
      />
      <mesh position={[radius * 0.84, sy * 0.245, 0]} material={materials.led}>
        <boxGeometry
          args={[windowWidth * 0.08, turretHeight * 0.32, sz * 0.08]}
        />
      </mesh>
      {([-1, 1] as const).flatMap((x) =>
        ([-1, 1] as const).map((z) => (
          <PcbScrew
            key={`${x}-${z}`}
            position={[x * sx * 0.37, -sy * 0.07, z * sz * 0.37]}
            size={Math.min(sx, sz) * 0.035}
            materials={materials}
          />
        ))
      )}
      <PcbLed
        position={[0, -sy * 0.05, radius * 0.8]}
        size={Math.min(sx, sz) * 0.025}
        material={materials.led}
      />
    </group>
  );
}
