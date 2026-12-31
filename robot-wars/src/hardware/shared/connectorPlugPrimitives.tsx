import { useMemo } from "react";
import { Quaternion, Vector3 } from "three";
import type { ConnectorPlugKind, Vec3 } from "../../features/electrical/logic/connectorAnchors";
import type { ElectricalTerminationType } from "../../features/electrical/types/electrical.types";

const UP = new Vector3(0, 1, 0);

function orientToNormal(normal: Vec3): Quaternion {
  const n = new Vector3(normal[0], normal[1], normal[2]);
  if (n.lengthSq() < 1e-8) return new Quaternion();
  n.normalize();
  return new Quaternion().setFromUnitVectors(UP, n);
}

export interface ConnectorPlugProps {
  readonly plugKind: ConnectorPlugKind;
  readonly position: Vec3;
  readonly exitNormal: Vec3;
  readonly color?: string;
  readonly highlighted?: boolean;
  readonly terminationType?: ElectricalTerminationType;
  readonly mated?: boolean;
}

function resolveEffectivePlugKind(
  plugKind: ConnectorPlugKind,
  terminationType?: ElectricalTerminationType
): ConnectorPlugKind {
  switch (terminationType) {
    case "solder":
      return "solder-pad";
    case "bullet-35":
      return "bullet-35";
    case "xt60":
      return "xt60";
    case "jst-sh":
      return "jst-sh";
    case "dupont":
      return "dupont";
    case "direct":
      return "bare-lead";
    default:
      return plugKind;
  }
}

/**
 * Lightweight procedural mating plug mesh oriented along the anchor `exitNormal` (+Y local -> exitNormal).
 */
export function ConnectorPlugMesh({
  plugKind,
  position,
  exitNormal,
  color = "#1e293b",
  highlighted = false,
  terminationType,
  mated = false,
}: ConnectorPlugProps) {
  const effectiveKind = resolveEffectivePlugKind(plugKind, terminationType);
  const quaternion = useMemo(() => orientToNormal(exitNormal), [exitNormal]);
  const emissive = highlighted ? "#38bdf8" : "#000000";
  const emissiveIntensity = highlighted ? 0.65 : 0;

  return (
    <group position={[position[0], position[1], position[2]]} quaternion={quaternion}>
      {effectiveKind === "xt60" && (
        <group>
          <mesh position={[0, 0.0042, 0]}>
            <boxGeometry args={[0.011, 0.0084, 0.007]} />
            <meshStandardMaterial
              color="#eab308"
              roughness={0.4}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          {mated && (
            /* Flush mated counterpart yellow XT60 shell + subtle seam groove */
            <>
              <mesh position={[0, 0.0084, 0]}>
                <boxGeometry args={[0.0113, 0.0007, 0.0073]} />
                <meshStandardMaterial color="#854d0e" roughness={0.75} />
              </mesh>
              <mesh position={[0, 0.0124, 0]}>
                <boxGeometry args={[0.011, 0.0076, 0.007]} />
                <meshStandardMaterial
                  color="#facc15"
                  roughness={0.42}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
            </>
          )}
          <mesh position={[-0.0024, mated ? 0.0176 : 0.0105, 0]}>
            <cylinderGeometry args={[0.0018, 0.002, 0.0038, 10]} />
            <meshStandardMaterial color="#dc2626" roughness={0.6} />
          </mesh>
          <mesh position={[0.0024, mated ? 0.0176 : 0.0105, 0]}>
            <cylinderGeometry args={[0.0018, 0.002, 0.0038, 10]} />
            <meshStandardMaterial color="#18181b" roughness={0.6} />
          </mesh>
        </group>
      )}

      {effectiveKind === "jst-xh" && (
        <mesh position={[0, 0.003, 0]}>
          <boxGeometry args={[0.009, 0.006, 0.004]} />
          <meshStandardMaterial
            color="#f1f5f9"
            roughness={0.48}
            emissive={emissive}
            emissiveIntensity={emissiveIntensity}
          />
        </mesh>
      )}

      {effectiveKind === "dupont" && (
        <group>
          <mesh position={[0, 0.004, 0]}>
            <boxGeometry args={[0.0028, 0.008, 0.0028]} />
            <meshStandardMaterial
              color="#111827"
              roughness={0.6}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          <mesh position={[0, 0.0084, 0]}>
            <cylinderGeometry args={[0.0009, 0.0011, 0.0016, 8]} />
            <meshStandardMaterial color={color} roughness={0.5} />
          </mesh>
        </group>
      )}

      {effectiveKind === "jr-3pin" && (
        <group>
          <mesh position={[0, 0.0045, 0]}>
            <boxGeometry args={[0.0076, 0.009, 0.0028]} />
            <meshStandardMaterial
              color="#0f172a"
              roughness={0.56}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          <mesh position={[0, 0.0095, 0]}>
            <boxGeometry args={[0.006, 0.0016, 0.0018]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.5} />
          </mesh>
        </group>
      )}

      {effectiveKind === "ferrule" && (
        <group>
          <mesh position={[0, 0.002, 0]}>
            <cylinderGeometry args={[0.0012, 0.0012, 0.004, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.0055, 0]}>
            <cylinderGeometry args={[0.0019, 0.0015, 0.0035, 10]} />
            <meshStandardMaterial
              color={color}
              roughness={0.48}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
        </group>
      )}

      {effectiveKind === "solder-pad" && (
        <group>
          {/* Compact shiny tin/silver solder fillet dome seated right on the pad */}
          <mesh position={[0, 0.0011, 0]}>
            <sphereGeometry args={[0.0024, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
            <meshStandardMaterial
              color="#e2e8f0"
              metalness={0.95}
              roughness={0.14}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          {/* Colored heat-shrink strain-relief collar */}
          <mesh position={[0, 0.0034, 0]}>
            <cylinderGeometry args={[0.00145, 0.00175, 0.0028, 12]} />
            <meshStandardMaterial
              color={color}
              roughness={0.44}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
        </group>
      )}

      {(effectiveKind === "usb" || effectiveKind === "bare-lead") && (
        <mesh position={[0, 0.0028, 0]}>
          <cylinderGeometry args={[0.0015, 0.0019, 0.0056, 10]} />
          <meshStandardMaterial
            color={effectiveKind === "usb" ? "#334155" : color}
            roughness={0.55}
            emissive={emissive}
            emissiveIntensity={emissiveIntensity}
          />
        </mesh>
      )}

      {effectiveKind === "bullet-35" && (
        <group>
          {/* Gold 3.5mm bullet barrel seated flush against exit pad */}
          <mesh position={[0, 0.0028, 0]}>
            <cylinderGeometry args={[0.00175, 0.00175, 0.0056, 14]} />
            <meshStandardMaterial
              color="#eab308"
              metalness={0.94}
              roughness={0.16}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          {/* Translucent/colored heat-shrink sleeve joining mated ESC & motor leads */}
          <mesh position={[0, mated ? 0.0046 : 0.0072, 0]}>
            <cylinderGeometry args={[0.00205, 0.00215, mated ? 0.0078 : 0.004, 14]} />
            <meshStandardMaterial
              color={color}
              roughness={0.46}
              transparent={mated}
              opacity={mated ? 0.72 : 1}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity * 0.5}
            />
          </mesh>
        </group>
      )}

      {effectiveKind === "jst-sh" && (
        <group>
          <mesh position={[0, 0.0024, 0]}>
            <boxGeometry args={[0.011, 0.0048, 0.0032]} />
            <meshStandardMaterial
              color="#f8fafc"
              roughness={0.44}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          <mesh position={[0, 0.0052, 0]}>
            <boxGeometry args={[0.009, 0.0012, 0.0018]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.45} />
          </mesh>
        </group>
      )}

      {effectiveKind === "rf-ufl" && (
        <group>
          <mesh position={[0, 0.0016, 0]}>
            <cylinderGeometry args={[0.0018, 0.0018, 0.0032, 12]} />
            <meshStandardMaterial
              color="#d4af37"
              metalness={0.9}
              roughness={0.22}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          <mesh position={[0, 0.0036, 0]}>
            <cylinderGeometry args={[0.001, 0.001, 0.002, 10]} />
            <meshStandardMaterial color="#18181b" roughness={0.65} />
          </mesh>
        </group>
      )}
    </group>
  );
}
