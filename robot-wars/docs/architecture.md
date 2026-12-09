# Robot Wars Architecture

This guide covers the top-level application shell, the runtime integration layer, the Zustand state store, and project persistence.

## 1. Application Shell (`src/App.tsx` & `src/main.tsx`)

- [`src/main.tsx`](../src/main.tsx) mounts `<App />`.
- [`src/App.tsx`](../src/App.tsx) coordinates the three workspace modes (`"workshop" | "electrical" | "simulation"`):
  - **Workshop mode** (default): Renders [`WorkshopHeader`](../src/components/workshop/WorkshopHeader.tsx), [`WorkshopLeftPanel`](../src/components/workshop/WorkshopLeftPanel.tsx) (build stage stepper, catalogues, `MvpChecklistCard`, `AssemblyHierarchyTree`), [`WorkshopViewport`](../src/components/workshop/WorkshopViewport.tsx) (3D scene), and a right panel with four tabs (`"stage" | "inspector" | "validation" | "guide"` backed by `WorkshopStageRightPanel`, `PartInspectorPanel`, `WorkshopValidationPanel`, and `EngineeringGuidePanel`).
  - **Electrical mode**: Renders [`ElectricalWorkspaceView`](../src/components/electrical/ElectricalWorkspaceView.tsx) with `ElectricalCataloguePanel`, `ElectricalSchematicCanvas`, and right-side tabs (`"wiring" | "inspector" | "diagnostics" | "guide"`).
  - **Simulation mode**: Renders [`SimulationView`](../src/components/simulation/SimulationView.tsx) keyed by `store.projectRevision`, switching between 3D arena simulation (`SimulationScene`) and `VisualProgrammingWorkspace`.
- **Lifecycle hooks wired in `App.tsx`**:
  - `useWorkshopDerivedState` ([`src/hooks/useWorkshopDerivedState.ts`](../src/hooks/useWorkshopDerivedState.ts)) memoizes visibility sets, parent/child attachment trees, motor mount zones, powered wheel assemblies, stability/performance/inertia profiles, and `validateRobotAssembly` diagnostics.
  - `useHardwareLibraryLifecycle()` ([`src/hardware/library/useHardwareLibrary.ts`](../src/hardware/library/useHardwareLibrary.ts)) starts `hardwareLibrarySync` on mount and cleans up SSE subscriptions on unmount.
  - `useEngineeringGuide` and `useEngineeringActions` coordinate background engineering analysis and guided quick-fix actions whenever committed assembly/electrical/programming state changes (paused while in `"simulation"` mode, where `SimulationView` runs its own `useEngineeringGuide` with `simulationRuntime` observations).
  - Autosave debounces (`450ms`) via `shouldPersistProjectAutosave` and `saveProjectAutosave`, plus synchronous `beforeunload` / `pagehide` flushes.

## 2. Runtime Composition (`src/integration/`)

The `src/integration/` directory provides an explicit module lifecycle, typed event bus, and state-machine orchestrator used by `SimulationView` (and integration tests) to compose mechanical, electrical, programming, and simulation capabilities cleanly without coupling domain implementations to each other.

| File | Role |
| --- | --- |
| [`application.ts`](../src/integration/application.ts) | `IntegrationApplication<Context, Events>` and `createRobotWarsApplication(context)`. Owns a `ModuleRegistry`, `ModuleLifecycle`, `SystemBus`, and `createRuntime(...)` factory. Prevents module mutations unless lifecycle state is `"idle"`. |
| [`moduleRegistry.ts`](../src/integration/moduleRegistry.ts) | `ModuleRegistry<Context>` registers/unregisters `SystemModule<Context>` instances by ID and throws `DuplicateModuleError` on duplicate IDs. |
| [`moduleLifecycle.ts`](../src/integration/moduleLifecycle.ts) | `ModuleLifecycle<Context>` manages deterministic `initialize()` (in registration order) and reverse-order `dispose()`, rolling back partial initialization on error. |
| [`systemBus.ts`](../src/integration/systemBus.ts) | Typed `SystemBus<Events>` pub/sub hub (`subscribe`, `publish`). Isolates listener failures and aggregates errors into `SystemEventDispatchError`. |
| [`systemContracts.ts`](../src/integration/systemContracts.ts) | Shared `SystemContext` and `SystemModule<Context>` interfaces. |
| [`robotRuntime.ts`](../src/integration/robotRuntime.ts) | `RobotRuntime<SimulationCompilation, ProgramCompilation>` state machine orchestrating `prepare()` → `validate()` → `compile()` → `initialize()` → `start()` → `stop()` → `dispose()`, emitting `RobotRuntimeEvents` on its `SystemBus`. |
| [`robotRuntimeContracts.ts`](../src/integration/robotRuntimeContracts.ts) | Contracts for `RobotRuntimeState`, `RobotRuntimeDependencies`, `RobotRuntimeValidationCapabilities`, `SimulationRuntimeContract`, `ProgrammingRuntimeContract`, and structured `RobotRuntimeResult<T>`. |
| [`robotRuntimeDomainCapabilities.ts`](../src/integration/robotRuntimeDomainCapabilities.ts) | `createRobotRuntimeValidationCapabilities` adapts `validateRobotAssembly` (mechanical) and `validateElectricalAssembly` (electrical) into `RobotRuntimeValidationCapabilities`. |
| [`robotRuntimeDomainAdapters.ts`](../src/integration/robotRuntimeDomainAdapters.ts) | `createSimulationRuntimeCapability` (`compileSimulationConfig`, `SimulationWorld` binding) and `createProgrammingRuntimeCapability` (`compileVisualProgramToRoutine` / control world binding). |

## 3. Zustand Store (`src/store/`)

[`useRobotStore`](../src/store/robotStore.ts) is the single Zustand store holding the active robot project, assembly graph, electrical wiring, UI selection/transform tools, and undo/redo history.

### History, Mesh Retention & Stage Transitions (`src/store/robotStore.ts`)

- **Undo / Redo (`MAX_ASSEMBLY_HISTORY = 40`)**: `set` automatically captures an `AssemblyHistorySnapshot` (`parts`, `connections`, `electricalConnections`, `foundation`, `foundationId`, `drivetrain`, `hiddenPartIds`, `stage`) whenever a patch modifies any of those assembly fields and does not explicitly touch `historyPast` / `historyFuture`. `previewPartTransform` establishes `activeTransformPreview` so live gizmo drags do not spam history until committed.
- **Mesh Asset Retention (`trackedRawSet`)**: Every state transition reconciles `collectStoreMeshAssetIds(state)` against `retainMeshAsset` / `releaseMeshAsset` in [`meshAssetRegistry.ts`](../src/features/robot-builder/logic/meshAssetRegistry.ts) so binary STL `Float32Array` buffers stay outside Zustand history snapshots and are disposed when no longer referenced.
- **`setStage(stage)`**: Blocks entering `"completed"` if `validateDrivetrain` is invalid; enables `"translate"` mode on component placement stages; and auto-suggests drivetrain mappings on entering `"drivetrain"` when `!drivetrain.mappingCustomized`.
- **`loadProjectState(loaded)`**: Sanitizes the assembly graph (`sanitizeAssemblyGraph`), syncs child transforms (`syncAssemblyTransforms`), decodes and registers referenced STL assets (`registerDecodedProjectAssets`), restores saved visual programs, and increments `projectRevision`.

### Store Slices (`src/store/slices/`)

| Slice | File | Responsibilities |
| --- | --- | --- |
| Foundation | [`foundationSlice.ts`](../src/store/slices/foundationSlice.ts) | `startNewBuild`, `selectFoundationModel`, `updateFoundationDimensions`, `setFoundationOptions`, `configureProceduralFoundation`, `resetProceduralFoundation`, `importFoundationStl`, `confirmFoundation`. Rebuilds foundation parts/connections and reanchors mounted children. |
| Parts & Structure | [`partsSlice.ts`](../src/store/slices/partsSlice.ts) | `deletePartById`, `deleteSelected`, `updatePartTransform`, `previewPartTransform`, `resetPartTransform`, `selectStructuralCatalogueItem`, `addStructuralPart`, `replaceStructuralPart`, `duplicatePart`, `importStructuralStl`, `updateImportedPartConfiguration`, `addCustomMountingInterface`, `removeCustomMountingInterface`, `attachPart`, `detachPart`. |
| Drivetrain & Catalogue Installs | [`drivetrainSlice.ts`](../src/store/slices/drivetrainSlice.ts) | `setDrivetrainType`, `setDrivetrainAssignment`, `applySuggestedDrivetrainMapping`, `selectMotorCatalogueItem`, `selectMountZone`, `placeMotor`, `mountMotorToParent`, `replaceMotor`, `removeMotor`, `rotateMotor`, `selectWheelCatalogueItem`, `updateSelectedWheelDimensions`, `selectWheelMotor`, `assignWheel`, `mountPassiveWheel`, `removeWheel`, `selectBatteryCatalogueItem`, `installBattery`, `removeBattery`, `selectControllerCatalogueItem`, `installController`, `removeController`, `selectSensorCatalogueItem`, `installSensor`, `removeSensor`, `finishBuild`. |
| Electrical | [`electricalSlice.ts`](../src/store/slices/electricalSlice.ts) | `assignPartElectricalSpec`, `addElectricalConnection`, `updateElectricalConnection`, `removeElectricalConnection`, `assignConnectorToInterface`, `assignPinToElectricalConnection`, `updatePartElectricalProperties`, `setElectricalSwitchState`, `addElectricalComponent`, `removeElectricalComponent`, `validateElectricalState`, `installElectricalCatalogueItem`, `replaceElectricalComponent`, `applyElectricalTransaction`. |

Supporting helpers live in [`src/store/robotStore.types.ts`](../src/store/robotStore.types.ts), [`src/store/assemblyStoreHelpers.ts`](../src/store/assemblyStoreHelpers.ts) (including `snapshotRemotePartMetadata` so remote Hardware Library specs/pins/pricing survive offline project reloads), and [`src/store/projectStoreAdapter.ts`](../src/store/projectStoreAdapter.ts).

## 4. Persistence (`src/features/persistence/`)

Project export, validation, schema migration, and browser autosave live in `src/features/persistence/`:

- **Schema ([`project.types.ts`](../src/features/persistence/types/project.types.ts))**: `RobotWarsProject` (`format: "robot-wars-project"`, `schemaVersion: 2`) stores `metadata`, `build` (`stage`, `foundationId`, `foundation`, `parts`, `connections`, `drivetrain`, `hiddenPartIds`, `selectedId`), `electrical.connections`, `simulation.selectedArenaId`, `programming` (`activeProgram`, `savedPrograms`), and base64-encoded `assets` (`SerializedMeshAsset[]`).
- **Store Adapter ([`projectStoreAdapter.ts`](../src/store/projectStoreAdapter.ts))**: `exportProjectFromStore`, `exportProjectJsonFromStore`, and `importProjectIntoStore` bridge Zustand state and persistence functions.
- **Serialization & Validation ([`projectSerialization.ts`](../src/features/persistence/logic/projectSerialization.ts))**: `serializeRobotProject`, `stringifyRobotProject`, and `parseAndValidateRobotProject` validate structural invariants, sanitize assembly graphs, encode/decode `Float32Array` STL buffers (`centeredPositionsBase64` / `normalsBase64`), and prune orphaned mesh assets.
- **Migrations ([`projectMigrations.ts`](../src/features/persistence/logic/projectMigrations.ts))**: `stripUnsafeObjectKeys` protects against prototype-pollution keys and `migrateProjectPayload` upgrades legacy schema v1 (`LegacyRobotWarsProjectV1`) payloads into schema v2.
- **Autosave & File I/O ([`projectStorage.ts`](../src/features/persistence/logic/projectStorage.ts))**:
  - `shouldPersistProjectAutosave` ensures blank initial startups do not overwrite an existing recoverable autosave.
  - `saveProjectAutosave` writes to `window.localStorage` under `robot-wars.project-autosave.v1` with an in-memory fallback and a compact fallback (omitting `assets` if `localStorage` quota is exceeded).
  - `downloadRobotProjectFile` exports `<slug>.robotwars.json` and `readProjectFileText` reads imported files.
