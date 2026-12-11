# Hardware Registry & Hardware Library Integration

Robot Wars resolves both offline built-in hardware modules and dynamically discovered remote Hardware Library components through a single unified registry (`src/hardware/`).

## 1. Core Registry (`src/hardware/registry/`)

- **`DefaultHardwareRegistry` ([`hardwareRegistry.ts`](../src/hardware/registry/hardwareRegistry.ts))**:
  - Singleton instance exported as `hardwareRegistry`.
  - Stores `HardwareComponentModule` entries in insertion order (`orderedIds` + `componentsById`), indexes aliases (`legacyIds` and `specs.electricalCatalogueProfile.id`) in `idAliases`, and increments `snapshotVersion` whenever `register`, `registerAll`, or `unregister` mutates the registry.
  - `resolveForPart(part)` checks `part.electricalCatalogueId` first, then falls through `motorCatalogueId`, `wheelCatalogueId`, `batteryCatalogueId`, `controllerCatalogueId`, `sensorCatalogueId`, `structuralCatalogueId`, and `foundationModelId`.
- **Built-in Modules ([`builtInComponents.ts`](../src/hardware/registry/builtInComponents.ts))**:
  - `builtInHardwareComponents` bundles **56** built-in modules and auto-registers them at module load via `registerBuiltInHardwareComponents()`:
    - Batteries & Power: 11 (5 battery packs + 6 PDBs/regulators/switches/fuses)
    - Motor Drivers: 4
    - Controllers: 4 (`arduino-uno`, `esp32-devkit`, `stm32-nucleo`, `rpi-pico`)
    - Sensors: 10
    - Motors & Actuators: 6 (3 drivetrain DC gear motors + 3 auxiliary actuators: `elec-dc-motor-actuator`, `elec-servo-actuator`, `elec-solenoid-actuator`)
    - Wheels: 4
    - Communication Modules: 4
    - Structural Components & Chassis Foundations: 13
- **Catalogue Projections ([`catalogueProjections.ts`](../src/hardware/registry/catalogueProjections.ts))**:
  - Versioned selectors (`createVersionedSelector`) cache projections keyed by `hardwareRegistry.getSnapshotVersion()`:
    - `isWorkshopCatalogueModule` allows every registered module unless explicitly opted out via `specs.workshopProfile.selectable === false` (so `elec-*` modules are directly selectable in Workshop as well as Electrical).
    - Workshop selectors cover all 8 `HardwareCategory` groups: `getBatteryCatalogue` (5 packs), `getPowerModuleCatalogue` (6 PDBs/regulators/switches/fuses), `getControllerCatalogue` (4), `getMotorCatalogue` (3 drivetrain motors where `isDrivetrainMotor !== false`), `getActuatorCatalogue` (3 non-drivetrain actuators where `isDrivetrainMotor === false`), `getAllMotorsAndActuatorsCatalogue` (6), `getMotorDriverCatalogue` (4), `getSensorCatalogue` (10), `getWheelCatalogue` (4), `getStructuralCatalogue` (10), `getConnectivityCatalogue` (4), `getFoundationModels` (3), and the unified 8-category `getHardwareCategoryGroups()`.
    - `getElectricalCatalogue` includes every module with `specs.electricalCatalogueProfile` defined and sorts by category order (`power`, `motor-control`, `controllers`, `sensors`, `actuators`, `connectivity`).
- **Reactive React Hooks ([`useHardwareCatalogues.ts`](../src/hardware/registry/useHardwareCatalogues.ts))**:
  - Uses React `useSyncExternalStore` subscribed to `hardwareRegistry.subscribe` for `useHardwareRegistryVersion`, `useBatteryCatalogue`, `usePowerModuleCatalogue`, `useControllerCatalogue`, `useMotorCatalogue`, `useActuatorCatalogue`, `useAllMotorsAndActuatorsCatalogue`, `useMotorDriverCatalogue`, `useSensorCatalogue`, `useWheelCatalogue`, `useStructuralCatalogue`, `useConnectivityCatalogue`, `useFoundationModels`, `useHardwareCategoryGroups`, and `useElectricalCatalogue`.
  - When a remote component registers or updates, UI catalogues re-render automatically.

## 2. Hardware Library Sync (REST + SSE + Offline Fallback)

### Client & Validation (`src/hardware/library/`)

- **[`contracts.ts`](../src/hardware/library/contracts.ts)**: Defines canonical payload/snapshot/event types and strict validators (`validateCanonicalComponentPayload`, `validatePublishedSnapshot`, `validateComponentsListResponse`, `validateComponentDetail`, `validateVersionsListResponse`, `validateLifecycleEvent`) independent of `hardware-library` or `component-builder` source files.
- **[`hardwareLibraryClient.ts`](../src/hardware/library/hardwareLibraryClient.ts)**:
  - `HardwareLibraryClient` defaults to `http://127.0.0.1:4180` (`DEFAULT_HARDWARE_LIBRARY_BASE_URL`), overridden by `options.baseUrl` or `VITE_HARDWARE_LIBRARY_URL`, and appends `/api/v1`.
  - REST methods: `checkHealth()`, `listPublishedComponents()`, `listAllPublishedComponents()`, `getComponentDetail(id, version?)`, `listComponentVersions(id)`, `getComponentVersion(id, version)`, `listComponentAssets(id)`, and `fetchAssetArrayBuffer()` (enforcing same-origin asset downloads via `resolveAssetUrl`).
  - SSE: `subscribeToEvents()` opens `EventSource` on `/api/v1/events`, listens for `connected` plus lifecycle events (`component.created`, `component.updated`, `component.published`, `component.archived`, `component.asset_uploaded`), and reconnects with exponential backoff (`reconnectBaseDelayMs` to `reconnectMaxDelayMs`) when closed/interrupted.

### Adapter & Safe Graphics/Logic Mapping

- **[`remoteComponentAdapter.ts`](../src/hardware/library/remoteComponentAdapter.ts)**:
  - `adaptPublishedComponentSnapshot` translates validated snapshots into `HardwareComponentModule` + `RemoteComponentMetadata`.
  - Maps dimensions, mass, box/cylinder envelope geometry, electrical pins, connectors, generated interfaces, category profiles, and `pricing`.
  - Maps declarative `logic.kind` strictly to trusted helpers in [`src/hardware/shared/componentLogicHelpers.ts`](../src/hardware/shared/componentLogicHelpers.ts) (never evaluates remote JavaScript).
  - Explicitly records unsupported capabilities in `metadata.unsupportedCapabilities` and `specs.assumptions` (e.g., `gltf` meshes, missing/failed `.stl` assets, `lidar` point-cloud simulation, `sensor-unsupported`, or unknown `logic.kind`) and surfaces them in UI spec panels.
- **[`RemoteComponentGraphics.tsx`](../src/hardware/library/RemoteComponentGraphics.tsx)**:
  - Renders downloaded `.stl` meshes through [`CustomMeshModel`](../src/components/viewport/CustomMeshModel.tsx) (applying `meshTransform` unit/scale/offset/rotation), renders procedural primitives (`box`, `cylinder`, `rounded-box`, `pin-header`, `mounting-hole`), or falls back to `GenericElectronicModuleGraphics` / envelope primitives.

### Sync Manager & Offline Resilience

- **[`hardwareLibrarySync.ts`](../src/hardware/library/hardwareLibrarySync.ts)** (`hardwareLibrarySync` singleton) is started by `useHardwareLibraryLifecycle()` in `App.tsx` and observed via `useHardwareLibraryStatus()` ([`useHardwareLibrary.ts`](../src/hardware/library/useHardwareLibrary.ts)) and [`HardwareLibraryStatusBadge.tsx`](../src/components/workshop/HardwareLibraryStatusBadge.tsx):
  1. Opens SSE subscription to `/api/v1/events` and performs an initial `refresh()` over REST (`GET /api/v1/components?status=published`).
  2. Skips any remote ID present in `builtInIds` (and strips colliding `legacyIds`) so built-in components can never be overwritten.
  3. Prevents duplicate work by skipping snapshots whose `version`, `revision`, and `checksumSha256` match an already-registered entry.
  4. For `graphics.modelKind === "stl"`, downloads the `.stl` asset and registers it in [`meshAssetRegistry.ts`](../src/features/robot-builder/logic/meshAssetRegistry.ts) under `hwlib-<id>-<version>-<assetId>`, releasing prior STL buffers on version update or archive.
  5. Reacts to `component.published` (and `component.asset_uploaded` when `status === "published"`) by fetching and re-registering the new version, ignores draft `component.created` / `component.updated` events, and unregisters on `component.archived`.
  6. **Offline fallback**: If the service is unreachable, `status` transitions to `"offline"`, `lastError` is recorded on the status badge, and all 56 built-in components remain fully usable. Saved projects containing remote parts preserve their specs/pins/pricing via `snapshotRemotePartMetadata` in [`assemblyStoreHelpers.ts`](../src/store/assemblyStoreHelpers.ts).

## 3. Checklist: Adding a New Built-In Component

1. Create a folder under `src/hardware/components/<category>/<subcategory>/<component-id>/` following existing modules (e.g., [`src/hardware/components/controllers/microcontrollers/arduino-uno/`](../src/hardware/components/controllers/microcontrollers/arduino-uno/)):
   - `Component.specs.ts` (`HardwareComponentSpecs`, including category profile and/or `electricalCatalogueProfile`).
   - `Component.graphics.tsx` (React Three Fiber component accepting `HardwareGraphicsProps`).
   - `Component.logic.ts` (`HardwareComponentLogic` built with helpers from `src/hardware/shared/componentLogicHelpers.ts`).
   - `Component.ts` (exports the `HardwareComponentModule` object).
   - `assets/index.ts` (if textures/assets are needed) and `index.ts` barrel export.
2. Add the module to `builtInHardwareComponents` in [`src/hardware/registry/builtInComponents.ts`](../src/hardware/registry/builtInComponents.ts).
3. If the component should appear in a Workshop stage catalogue or the All Hardware browser, verify:
   - `specs.workshopProfile?.selectable` is not set to `false`.
   - The matching profile (`batteryProfile`, `powerModuleProfile`, `controllerProfile`, `motorProfile` with `isDrivetrainMotor`, `motorDriverProfile`, `wheelProfile`, `sensorProfile`, `connectivityProfile`, `structuralProfile`, or `foundationProfile`) is set on `specs`.
4. Add/update unit tests in [`src/hardware/registry/hardwareRegistry.test.ts`](../src/hardware/registry/hardwareRegistry.test.ts) and [`src/features/robot-builder/data/catalogues.test.ts`](../src/features/robot-builder/data/catalogues.test.ts).

## 4. Troubleshooting: Component Not Appearing in UI Catalogues

- **Opted out of Workshop browser**: Check whether `specs.workshopProfile?.selectable === false` is hiding the module from Workshop projections.
- **Missing category profile on `specs`**: `catalogueProjections.ts` requires `batteryProfile`, `powerModuleProfile`, `controllerProfile`, `motorProfile`, `motorDriverProfile`, `sensorProfile`, `wheelProfile`, `connectivityProfile`, `structuralProfile`, `foundationProfile`, or `electricalCatalogueProfile` for the corresponding domain projection (though `getHardwareCategoryGroups()` surfaces all selectable modules by `category`).
- **Motor missing from Workshop Drivetrain Motor Catalogue**: `getMotorCatalogue` filters out modules where `specs.motorProfile.isDrivetrainMotor === false` (such as servos, solenoids, and auxiliary DC motors, which appear in `getActuatorCatalogue()` and `getAllMotorsAndActuatorsCatalogue()`).
- **Remote component still in `"draft"`**: `HardwareLibrarySyncManager` only fetches `status=published` items and ignores `component.created` / `component.updated` SSE events until `component.published` occurs.
- **Remote payload rejected validation or collided with a built-in ID**: Check the tooltip/warnings on `HardwareLibraryStatusBadge` (`snapshot.warnings` and `snapshot.lastError`). Built-in IDs are protected against remote overrides, and invalid canonical payloads are rejected before registration.
- **Stale snapshot in non-reactive consumer**: Ensure UI components read from `use*Catalogue()` hooks in `useHardwareCatalogues.ts` rather than the static initial-snapshot exports (`controllerCatalogue`, `electricalCatalogue`, etc.).
