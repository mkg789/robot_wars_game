import type { RobotPart } from "../../features/robot-builder/types/robot.types";
import type {
  HardwareCategory,
  HardwareComponentModule,
  HardwareComponentRegistry,
} from "../contracts";

/**
 * Modular singleton registry for all hardware components.
 * Supports primary IDs, legacy catalogue IDs, electrical catalogue IDs,
 * and reactive change subscriptions without duplicating specifications.
 */
export class DefaultHardwareRegistry implements HardwareComponentRegistry {
  private readonly componentsById = new Map<string, HardwareComponentModule>();
  private readonly idAliases = new Map<string, string>();
  private readonly orderedIds: string[] = [];
  private readonly listeners = new Set<() => void>();
  private snapshotVersion = 0;

  register(component: HardwareComponentModule): void {
    this.registerInternal(component);
    this.notifyListeners();
  }

  registerAll(components: readonly HardwareComponentModule[]): void {
    if (components.length === 0) return;
    for (const component of components) {
      this.registerInternal(component);
    }
    this.notifyListeners();
  }

  unregister(id: string): boolean {
    const primaryId = this.idAliases.get(id) ?? id;
    const existing = this.componentsById.get(primaryId);
    if (!existing) return false;

    this.removeAliasesForId(primaryId);
    this.componentsById.delete(primaryId);
    const idx = this.orderedIds.indexOf(primaryId);
    if (idx !== -1) {
      this.orderedIds.splice(idx, 1);
    }
    this.notifyListeners();
    return true;
  }

  get(id: string | null | undefined): HardwareComponentModule | undefined {
    if (!id) return undefined;
    const primaryId = this.idAliases.get(id) ?? id;
    return this.componentsById.get(primaryId);
  }

  has(id: string | null | undefined): boolean {
    return this.get(id) !== undefined;
  }

  getAll(): readonly HardwareComponentModule[] {
    const result: HardwareComponentModule[] = [];
    for (const id of this.orderedIds) {
      const mod = this.componentsById.get(id);
      if (mod) result.push(mod);
    }
    return result;
  }

  getByCategory(
    category: HardwareCategory
  ): readonly HardwareComponentModule[] {
    return this.getAll().filter((mod) => mod.category === category);
  }

  getBySubcategory(
    category: HardwareCategory,
    subcategory: string
  ): readonly HardwareComponentModule[] {
    return this.getAll().filter(
      (mod) => mod.category === category && mod.subcategory === subcategory
    );
  }

  resolveForPart(
    part: Partial<RobotPart> | null | undefined
  ): HardwareComponentModule | undefined {
    if (!part) return undefined;

    if (part.electricalCatalogueId) {
      const byElec = this.get(part.electricalCatalogueId);
      if (byElec) return byElec;
    }

    const candidateCatalogueIds = [
      part.motorCatalogueId,
      part.wheelCatalogueId,
      part.batteryCatalogueId,
      part.controllerCatalogueId,
      part.sensorCatalogueId,
      part.motorDriverCatalogueId,
      part.powerModuleCatalogueId,
      part.communicationCatalogueId,
      part.structuralCatalogueId,
      part.foundationModelId,
    ];

    for (const candidateId of candidateCatalogueIds) {
      if (candidateId) {
        const match = this.get(candidateId);
        if (match) return match;
      }
    }

    return undefined;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshotVersion(): number {
    return this.snapshotVersion;
  }

  private registerInternal(component: HardwareComponentModule): void {
    const primaryId = component.id;

    if (this.componentsById.has(primaryId)) {
      this.removeAliasesForId(primaryId);
    } else {
      this.orderedIds.push(primaryId);
    }

    this.componentsById.set(primaryId, component);
    this.idAliases.set(primaryId, primaryId);

    for (const legacyId of component.legacyIds ?? []) {
      if (legacyId) {
        this.idAliases.set(legacyId, primaryId);
      }
    }

    const elecId = component.specs.electricalCatalogueProfile?.id;
    if (elecId) {
      this.idAliases.set(elecId, primaryId);
    }
  }

  private removeAliasesForId(primaryId: string): void {
    for (const [alias, target] of this.idAliases.entries()) {
      if (target === primaryId) {
        this.idAliases.delete(alias);
      }
    }
  }

  private notifyListeners(): void {
    this.snapshotVersion += 1;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const hardwareRegistry: HardwareComponentRegistry =
  new DefaultHardwareRegistry();
