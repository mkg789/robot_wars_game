# Robot Wars

Robot Wars is a browser-based 3D robotics engineering studio built with React, TypeScript, Vite, Three.js (`@react-three/fiber` / `@react-three/drei`), and Zustand. It supports end-to-end robot construction across three main workspaces:

- **Workshop (3D Mechanical Assembly)**: Configure a preset, procedural, or imported STL chassis foundation, attach structural components, batteries, controllers, motors, wheels, and sensors, assign differential drivetrains, and inspect mass, inertia, stability, and assembly diagnostics.
- **Electrical**: Inspect component pins, connectors, and electrical interfaces, wire power/ground/signal/PWM/bus connections on a 2D schematic canvas, and validate voltage compatibility, current headroom, and power distribution.
- **Simulation & Programming**: Build visual instruction programs (or drive manually via keyboard), compile the robot and program into an isolated runtime session, and run deterministic 3D arena physics and sensor simulation with live telemetry and mission evaluation.

An integrated **Engineering Guide** (`Guide` tab and quick-fix actions) continuously analyzes the mechanical, electrical, programming, and simulation state. Robot Wars works fully offline with **56 built-in hardware modules** and can optionally discover and dynamically register remote published components from a running **Hardware Library** service.

## Prerequisites & Configuration

- Node.js and npm
- Optional environment variable:
  - `VITE_HARDWARE_LIBRARY_URL`: Overrides the Hardware Library API base URL (defaults to `http://127.0.0.1:4180`). Requests target `${baseUrl}/api/v1/...`, and live SSE updates connect to `${baseUrl}/api/v1/events`.

## npm Scripts

Defined in [`package.json`](package.json):

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run dev` | `vite` | Start the Vite development server |
| `npm run build` | `tsc -b && vite build` | Run TypeScript project build and Vite production bundle |
| `npm run lint` | `eslint .` | Run ESLint across the repository |
| `npm test` | `vitest run` | Run all Vitest unit and integration tests |
| `npm run test:unit` | `vitest run src` | Run Vitest unit tests under `src/` |
| `npm run test:integration` | `vitest run tests/integration` | Run Vitest integration tests under `tests/integration/` |
| `npm run test:e2e` | `playwright test` | Run Playwright browser E2E tests under `tests/e2e/` |
| `npm run test:all` | `vitest run && playwright test` | Run all Vitest tests followed by Playwright E2E tests |
| `npm run preview` | `vite preview` | Preview the production build locally |

To run a standalone TypeScript check without emitting files:

```bash
npx tsc --noEmit
```

## Developer Documentation

- [Architecture Overview](docs/architecture.md) — UI shell (`App.tsx`), runtime composition (`src/integration/`), Zustand store and slices (`src/store/`), and project serialization/autosave (`src/features/persistence/`).
- [Hardware Registry & Hardware Library Integration](docs/hardware-and-library.md) — `DefaultHardwareRegistry`, built-in modules, catalogue projections, reactive hooks, REST/SSE sync, offline fallback, adding components, and troubleshooting.
- [Subsystems & Data Flow](docs/subsystems.md) — Workshop 3D assembly, Electrical workspace, Visual Programming & Control, Physics Simulation, and Engineering Intelligence/Guide/Actions.
- [Developer Cookbook & Development Map](docs/development-map.md) — Step-by-step cookbook for adding components, electrical/simulation/advisor logic, STL import & 3D manipulation, plus a feature-area file and test map.
