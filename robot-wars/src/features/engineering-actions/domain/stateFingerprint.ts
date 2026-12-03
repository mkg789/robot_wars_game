import type { EngineeringActionContext } from "../types/engineeringActions.types";

/**
 * Computes a deterministic snapshot fingerprint over assembly geometry,
 * structural mounting connections, electrical topology, foundation, and drivetrain
 * so stale proposals created before user edits are reliably detected and rejected.
 */
export function computeAssemblyActionFingerprint(
  context: EngineeringActionContext
): string {
  const partsSig = [...context.parts]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => ({
      id: p.id,
      type: p.type,
      position: p.position.map((v) => Number(v.toFixed(5))),
      rotation: p.rotation.map((v) => Number(v.toFixed(5))),
      size: p.size.map((v) => Number(v.toFixed(5))),
      massKg: p.massKg ?? p.mass,
      electricalCatalogueId: p.electricalCatalogueId ?? null,
      motorCatalogueId: p.motorCatalogueId ?? null,
      wheelCatalogueId: p.wheelCatalogueId ?? null,
      batteryCatalogueId: p.batteryCatalogueId ?? null,
      controllerCatalogueId: p.controllerCatalogueId ?? null,
      structuralCatalogueId: p.structuralCatalogueId ?? null,
      structuralCategory: p.structuralCategory ?? null,
      electricalSpecId: p.electricalSpec?.specId ?? null,
      electricalState: p.electricalState ?? null,
    }));

  const connSig = [...context.connections]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((c) => ({
      id: c.id,
      type: c.type,
      parentId: c.parentId ?? c.sourceId,
      childId: c.childId ?? c.targetId,
      parentMountPointId: c.parentMountPointId,
      childMountPointId: c.childMountPointId,
    }));

  const elecConnSig = [...context.electricalConnections]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((c) => ({
      id: c.id,
      sourcePartId: c.sourcePartId,
      sourceInterfaceId: c.sourceInterfaceId,
      sourcePinId: c.sourcePinId ?? null,
      targetPartId: c.targetPartId,
      targetInterfaceId: c.targetInterfaceId,
      targetPinId: c.targetPinId ?? null,
      connectionType: c.connectionType,
    }));

  return JSON.stringify({
    parts: partsSig,
    connections: connSig,
    electricalConnections: elecConnSig,
    foundationMode: context.foundation?.mode ?? null,
    foundation: context.foundation ?? null,
    drivetrainType: context.drivetrain?.type ?? null,
    drivetrainLeft: context.drivetrain?.left ?? null,
    drivetrainRight: context.drivetrain?.right ?? null,
  });
}
