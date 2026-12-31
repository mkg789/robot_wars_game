import type { EngineeringActionContext } from "../types/engineeringActions.types";

/**
 * Computes a deterministic snapshot fingerprint over assembly geometry,
 * structural mounting connections, electrical topology/specs, foundation, drivetrain,
 * visual program, and arena selection so stale proposals created before user edits
 * are reliably detected and rejected.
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
      geometry: p.geometry ?? null,
      wheelDiameter: p.wheelDiameter ?? null,
      wheelWidth: p.wheelWidth ?? null,
      mountingZoneId: p.mountingZoneId ?? null,
      parentAttachmentId: p.parentAttachmentId ?? null,
      meshAssetId: p.meshAssetId ?? null,
      meshTransform: p.meshTransform ?? null,
      importedEngineering: p.importedEngineering ?? null,
      customInertiaKgM2: p.customInertiaKgM2 ?? null,
      electricalCatalogueId: p.electricalCatalogueId ?? null,
      motorCatalogueId: p.motorCatalogueId ?? null,
      wheelCatalogueId: p.wheelCatalogueId ?? null,
      batteryCatalogueId: p.batteryCatalogueId ?? null,
      controllerCatalogueId: p.controllerCatalogueId ?? null,
      sensorCatalogueId: p.sensorCatalogueId ?? null,
      structuralCatalogueId: p.structuralCatalogueId ?? null,
      structuralCategory: p.structuralCategory ?? null,
      electricalSpec: p.electricalSpec ?? null,
      electricalState: p.electricalState ?? null,
      engineeringSpec: p.engineeringSpec ?? null,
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
      relativePosition: c.relativePosition?.map((v) => Number(v.toFixed(5))) ?? null,
      relativeRotation: c.relativeRotation?.map((v) => Number(v.toFixed(5))) ?? null,
      wheelOffset: c.wheelOffset?.map((v) => Number(v.toFixed(5))) ?? null,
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
      signalProtocol: c.signalProtocol ?? null,
      terminationType: c.terminationType ?? null,
      motorPhaseOrder: c.motorPhaseOrder ?? null,
      becCut: c.becCut ?? null,
      wireGaugeAwg: c.wireMetadata?.wireGaugeAwg ?? null,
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
    visualProgram: context.visualProgram ?? null,
    selectedArenaId: context.selectedArenaId ?? null,
  });
}
