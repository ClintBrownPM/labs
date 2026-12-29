# PyCFD 3D

A zero-install, single-file 3D Computational Fluid Dynamics (CFD) studio that runs directly in the browser. Built with Three.js, an inline Web Worker D3Q19 Lattice Boltzmann (LBM) solver with Smagorinsky LES turbulence modeling, optional Pyodide/NumPy verification, and OpenCASCADE WASM CAD import.

[Try it here:](https://clintbrownpm.github.io/labs/PyCFD/PyCFD%3D.html)

[Pre-solved Demo here:](https://clintbrownpm.github.io/labs/PyCFD/PyCFD_F1.html)

[Technical Specification here:](https://github.com/ClintBrownPM/labs/blob/main/PyCFD/technical-specification.md)

---

## Features

* **Single-File Architecture:** Entire UI, WebGL viewport, voxelizer, and CFD solver live in a single `.html` file (`PyCFD 3D-11_2.html`).
* **Dual Flow Modes:**
  * **Wind Tunnel (External):** Configurable upstream, downstream, and side/top domain padding, adjustable floor offset/ground clearance, and independent no-slip/free-slip wall boundary conditions.
  * **Internal Flow:** Automatic interior voxelization for pipes, elbows, venturis, and hollow CAD ducts.
* **Built-in Benchmarks & CAD/Mesh Import:**
  * Preloaded geometries: Sphere, Bluff Body, Airfoil Section, Straight Pipe, 90° Elbow, and Venturi Duct.
  * Drag-and-drop import for `.STL`, `.OBJ`, and CAD files (`.STEP`, `.STP`, `.IGES`, `.IGS`, `.BREP` via `occt-import-js` WASM).
* **Interactive 3D Viewport:**
  * Orbit, pan mode, zoom, and an interactive 3D ViewCube (click faces to snap, drag to orbit).
  * Live slice plane scrubbing (`X`, `Y`, `Z` axes) across Velocity (`|u|`, `Ux`, `Uy`, `Uz`), Pressure (`p`), and Vorticity (`|ω|`).
  * Color palettes: Turbo, Jet, and Viridis with a live color legend.
  * 3D airflow streamlines with configurable density, model-focused or full-domain seeding, and animated tracer beads.
  * Light and dark frosted-glass themes.
* **Boundary Conditions:**
  * One-click domain face assignment (`-X`, `+X`, `-Y`, `+Y`, `-Z`, `+Z`) for Velocity Inlet and Pressure Outlet.
  * Interactive 3D voxel brush painting directly on the geometry surface.
* **Solvers:**
  * **JS Web Worker (Default):** Sparse fluid-only D3Q19 LBM (BGK + optional Smagorinsky LES, $C_s = 0.14$) with live step/residual/time progress.
  * **Python / Pyodide (Optional):** In-browser NumPy D3Q19 LBM verification script (for grids $\le 40\text{k}$ cells).
* **Exports & Interactive Snapshots:**
  * **CSV (`.csv`):** Fluid cell coordinates, velocity components, pressure, and vorticity.
  * **ParaView VTK (`.vtk`):** Volumetric `STRUCTURED_POINTS` dataset.
  * **Interactive HTML Snapshot (`.html`):** Saves the entire toolset with the geometry, voxel grid, solved fields, boundary conditions, camera pose, UI settings, and activity log baked in (gzip + Base64 compressed).
  * **Python Script (`.py`):** View and copy the standalone NumPy D3Q19 verification script.

---

## Quick Start

1. **Download** the HTML file (`PyCFD 3D-11_2.html`).
2. **Open** it in any modern desktop browser (Chrome, Edge, Firefox, or Safari) with WebGL enabled.
3. **Select a benchmark** from the top-left dropdown or drag and drop your own `.stl`, `.obj`, `.step`, or `.iges` file.
4. **Configure** Flow Mode, Fluid preset, Inlet speed $U$, Boundary Conditions, and Grid Density (`Draft`, `Std`, `Fine`, `Ultra`).
5. Click **Solve**.
6. **Inspect & Export:** Use the top-center field switcher, slice plane slider, and airflow trace controls. Open the **Export** menu (top-right) to download CSV, VTK, or a shareable **HTML Snapshot**.

---

## Controls & Shortcuts

| Action | Control |
| :--- | :--- |
| **Orbit** | Left-drag (or drag on the ViewCube) |
| **Pan** | Right-drag, Middle-drag, `Shift` + Left-drag, or toggle **Pan** in the bottom bar |
| **Zoom** | Scroll wheel / pinch |
| **Snap View** | Click any face on the 3D ViewCube (`FRONT`, `BACK`, `RIGHT`, `LEFT`, `TOP`, `BOT`) or **Iso** |
| **Close Panels / Exit Pan** | `Esc` |

---

## External Dependencies (CDN)

When opened, the app loads the following libraries from CDNs:

* **Three.js r160** (`cdn.jsdelivr.net/npm/three@0.160.0`)
* **Tailwind CSS** (`cdn.tailwindcss.com`)
* **Inter & JetBrains Mono Fonts** (`fonts.googleapis.com`)
* **OpenCASCADE Importer (`occt-import-js@0.0.22`)** — lazy-loaded on demand when importing `.STEP`/`.IGES`/`.BREP` files.
* **Pyodide (`v0.26.4`) + NumPy** — lazy-loaded only when the user clicks **Load Python**.

---

## License

MIT License (or replace with your preferred license).
