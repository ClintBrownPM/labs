# PyFEA 3D

# [TRY IT IN YOUR BROWSER HERE](https://clintbrownpm.github.io/labs/PyFEA/PyFEA%203D-Minimal%20UI.html)

**Zero-build, single-file 3D Linear Static Finite Element Analysis (FEA) in your browser.**

[![Single File](https://img.shields.io/badge/build-single%20HTML%20file-0071e3?style=flat-square)](./pyfea_3d.html) [![Three.js](https://img.shields.io/badge/Three.js-0.160.0-black?style=flat-square)](https://github.com/mrdoob/three.js) [![OCCT WASM](https://img.shields.io/badge/occt--import--js-0.0.22-34c759?style=flat-square)](https://github.com/kovacsv/occt-import-js) [![Pyodide](https://img.shields.io/badge/Pyodide-v0.26.4%20\(optional\)-5ac8fa?style=flat-square)](https://github.com/pyodide/pyodide) [![Spec](https://img.shields.io/badge/docs-SPEC.md-6e6e73?style=flat-square)](./SPEC.md)

**PyFEA 3D** (`pyfea_3d.html`) runs linear static structural analysis directly inside a modern web browser with no server, bundler, or installation step. It pairs a minimal floating-glass studio UI (light and dark modes) with an out-of-main-thread Web Worker Hex8 voxel mesher and matrix-free Geometric Multigrid PCG solver—plus an optional opt-in Python WASM runtime (`NumPy`, `SciPy`, and `scikit-fem`) for cross-checking and export.

> **100% Local Processing:** Uploaded CAD/mesh files are parsed, meshed, and solved strictly on your machine. No geometry ever leaves the browser.

---

## Features

* **Instant Startup:** Launches directly into a working benchmark with the JavaScript Web Worker solver active—zero waiting on Python/WASM downloads.
* **Broad CAD & Mesh Import:** Built-in zero-dependency parsers for Binary/ASCII `.stl` and `.obj`, plus lazy-loaded OpenCASCADE WASM (`occt-import-js`) for `.step`, `.stp`, `.iges`, `.igs`, and `.brep`.
* **High-Resolution Hex8 Voxel Meshing (`8`–`256`):** 2D XY-binned $+Z$ scanline parity voxelizer running inside an inline Blob Web Worker, with automatic Surface Shell fallback for non-watertight meshes and 6-connected component pruning.
* **Fast Matrix-Free Solver:** Default 27-node symmetric stencil Geometric Multigrid PCG (`js_mgcg`) with dimensionless $E \cdot h$ scaling, live iteration/residual progress, and non-blocking cancellation.
* **Optional Python Parity:** Opt-in Pyodide runtime (`scikit-fem` / SciPy sparse backends with automatic DOF guardrails) plus an in-app **View Python Script** modal.
* **Clean Boundary Condition Controls:** Face-plane chips (`-X`, `+X`, `-Y`, `+Y`, `-Z`, `+Z`), interactive 3D click-to-paint brush selection, and inline **Clear** / **Clear all** actions.
* **Post-Processing & Exports:** Von Mises stress, displacement magnitude, and directional ($u_x, u_y, u_z$) contours with `Turbo`, `Jet`, and `Viridis` colormaps, auto-scaled deformation, undeformed ghost wireframe, CSV export, and ParaView legacy ASCII `.vtk` surface export.
* **Adaptive Studio UI:** Light studio and dark pro appearance toggle, collapsible **Advanced Settings** sheet, and an on-demand **Activity Log** drawer.

---

## Quick Start

Because `pyfea_3d.html` is completely self-contained (with dependencies loaded from public CDNs), you can open it directly or serve the folder locally:

### Option 1: Local Static Server (Recommended)

```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
python3 -m http.server 8000
```

Then open `http://localhost:8000/pyfea_3d.html`.

### Option 2: Direct Open

Double-click `pyfea_3d.html` in a modern Chromium, Firefox, or Safari browser with WebGL and Web Worker support.

> **Note:** An active internet connection is required on first load to fetch CDN dependencies (`Tailwind CSS`, `Three.js`, fonts, and—only when requested—`occt-import-js` or `Pyodide`). See [SPEC.md](./SPEC.md) §2 for exact CDN URLs and timeout policies.

---

## Workflow

1. **Choose or Import Geometry:** Use the top-left selector for built-in benchmarks, click **Import**, or drag and drop a `.step`, `.stp`, `.iges`, `.igs`, `.brep`, `.stl`, or `.obj` file anywhere onto the viewport. If your CAD uses `cm`, `m`, or `in`, switch **Input Units** inside **Advanced Settings**.
2. **Select Material:** Pick a preset (**Structural Steel**, **Aluminum 6061-T6**, **Titanium Ti-6Al-4V**, or **PLA Polymer**), or customize Young's modulus $E$ (`GPa`), Poisson's ratio $\nu$, and yield strength $\sigma_y$ (`MPa`) in **Advanced Settings**.
3. **Apply Supports & Loads:**
   * **Hold (Fixed):** Click face chips (`-X`…`+Z`) or the crosshair icon to paint fixed nodes ($u_x = u_y = u_z = 0$) directly on the model.
   * **Force (N):** Enter $(F_x, F_y, F_z)$ in Newtons and assign loaded face chips or brush-painted nodes.
   * Use inline **Clear** pills to reset **Hold** or **Force** individually, or **Clear all** to reset both.
4. **Pick Mesh Density:** Select `Draft` (`16`), `Std` (`32`), `Fine` (`64`), or `Ultra` (`128`) in the inspector, or use the `8–256` slider (and `256` preset) in **Advanced Settings**.
5. **Solve & Inspect:** Click **Solve**. Toggle between **Stress** and **Displacement** in the top pill, adjust **Deformation** scale, check the bottom KPI dock (**Max Stress**, **Deflection**, **Safety**, **Time**), or open the **Export** menu for `.csv`, `.vtk`, and the reference `.py` script.

### Consistent Unit System

| Quantity | Unit |
| :--- | :--- |
| Length / Coordinates / Displacement | `mm` |
| Force | `N` |
| Stress / Yield Strength | `MPa` |
| Young's Modulus $E$ (UI Input) | `GPa` (converted internally to `MPa` via $\times 1000$) |

---

## Supported Formats

| Format | Extensions | Parser | Loading Behavior |
| :--- | :--- | :--- | :--- |
| **STL (Binary & ASCII)** | `.stl` | Built-in JS (`parseSTL`) | Instant (checks exact binary byte length before ASCII) |
| **Wavefront OBJ** | `.obj` | Built-in JS (`parseOBJ`) | Instant (fan-triangulates polygon faces) |
| **STEP** | `.step`, `.stp` | `occt-import-js` (`ReadStepFile`) | Lazy-loaded WASM on first CAD import |
| **IGES** | `.iges`, `.igs` | `occt-import-js` (`ReadIgesFile`) | Lazy-loaded WASM on first CAD import |
| **BREP** | `.brep` | `occt-import-js` (`ReadBrepFile`) | Lazy-loaded WASM on first CAD import |

### Built-In Benchmarks

| Benchmark | Dimensions (`mm`) | Default Hold / Load | Default Force (`N`) | Analytical Reference |
| :--- | :---: | :---: | :---: | :--- |
| **Cantilever Beam** | $100 \times 20 \times 20$ | `-X` / `+X` | $(0, -1000, 0)$ | Euler-Bernoulli $\delta = \frac{PL^3}{3EI}$, $I = \frac{b h^3}{12}$ |
| **L-Bracket** | $80 \times 80 \times 28$ | `+Y` / `+X` | $(0, -1000, 0)$ | — |
| **Plate with Hole** | $100 \times 60 \times 10$ ($r = 12$) | `-X` / `+X` | $(5000, 0, 0)$ | — |

---

## Solver Backends

Switch engines under **Advanced Settings $\rightarrow$ Solver Engine**:

| Backend | Runtime | Method | Guardrails / Notes |
| :--- | :--- | :--- | :--- |
| **Multigrid PCG** *(default)* | JS Web Worker | Matrix-free 27-node stencil PCG + V(1,1) geometric multigrid | Up to 5 levels; auto-falls back to Jacobi-PCG if needed |
| **Stencil Jacobi-PCG** | JS Web Worker | Matrix-free PCG with diagonal Jacobi preconditioning | Progress streamed every `25` iterations |
| **scikit-fem** | Pyodide (opt-in) | `MeshHex` + `ElementVector(ElementHex1)` + SuperLU / CG | Click **Load Python** first; `spsolve` $\le 15{,}000$ DOFs, cap $\le 150{,}000$ DOFs |
| **SciPy Sparse** | Pyodide (opt-in) | Vectorized COO $\rightarrow$ CSR Hex8 assembly + SuperLU / CG | Same `15,000` direct / `150,000` Python DOF guardrails |

Any Python solve request above `150,000` DOFs—or run while Pyodide is unloaded—automatically routes to the JS Worker Multigrid PCG solver so the browser tab stays responsive.

---

## Exports & Keyboard Shortcuts

* **CSV Export (`{model}_fea_results.csv`):** Nodal coordinates, displacements (`ux`, `uy`, `uz`, `umag`), and nodal averaged von Mises stress (`MPa`).
* **ParaView VTK (`{model}_fea_surface.vtk`):** Legacy ASCII VTK `3.0` `POLYDATA` surface mesh with `Displacement_mm` vectors and `VonMises_MPa` scalars.
* **Python Script Modal:** Full standalone NumPy / SciPy / `scikit-fem` reference script matching the browser solver formulation.
* **`Escape`:** Closes the Export menu, Python modal, Advanced Settings sheet, and Activity Log.

---

## Open-Source Repositories & Attribution

PyFEA 3D builds directly on the following open-source repositories, packages, and assets:

| Project / Repository | Version | Role in PyFEA 3D | Loading Policy | License |
| :--- | :---: | :--- | :--- | :--- |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | `0.160.0` | WebGL 3D viewport, lighting, raycasting, and `OrbitControls` | Eager (ES Import Map) | MIT |
| [kovacsv/occt-import-js](https://github.com/kovacsv/occt-import-js) | `0.0.22` | Emscripten WASM wrapper for `.step`, `.stp`, `.iges`, `.igs`, and `.brep` import | Lazy (on CAD upload) | LGPL-2.1 |
| [Open-Cascade-SAS/OCCT](https://github.com/Open-Cascade-SAS/OCCT) | Upstream | OpenCASCADE Technology CAD geometry kernel compiled inside `occt-import-js` | Transitive (via `occt-import-js`) | LGPL-2.1 w/ OCCT Exception |
| [pyodide/pyodide](https://github.com/pyodide/pyodide) | `v0.26.4` | CPython WebAssembly runtime in the browser | Opt-in (user click) | MPL-2.0 |
| [pyodide/micropip](https://github.com/pyodide/micropip) | Bundled | Installs pure-Python wheels (`scikit-fem`) inside Pyodide | Opt-in (Stage 3/4) | MPL-2.0 |
| [numpy/numpy](https://github.com/numpy/numpy) | Bundled | Array math and element assembly in the Python solver backend | Opt-in (Stage 3/4) | BSD-3-Clause |
| [scipy/scipy](https://github.com/scipy/scipy) | Bundled | CSR sparse matrices, SuperLU direct solver (`spsolve`), and iterative CG | Opt-in (Stage 3/4) | BSD-3-Clause |
| [kinnala/scikit-fem](https://github.com/kinnala/scikit-fem) | Latest PyPI | `MeshHex` / `ElementVector(ElementHex1)` linear elasticity assembly | Opt-in (Stage 4/4, soft fail) | BSD-3-Clause |
| [tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss) | Play CDN | Utility-first CSS layout and dark/light theme classes | Eager | MIT |
| [rsms/inter](https://github.com/rsms/inter) | Google Fonts | Primary fallback sans-serif UI typeface | Eager | OFL-1.1 |
| [JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono) | Google Fonts | Fallback monospace typeface for metrics, logs, and Python code | Eager | OFL-1.1 |

### Colormaps & Format References

* **Turbo Colormap Polynomial Approximation:** Based on [mikhailov-work/turbo_colormap.glsl](https://gist.github.com/mikhailov-work/0d177465a8151eb6ede1768d51d476c7) (Apache-2.0, Anton Mikhailov & Ruofei Du, Google LLC).
* **Viridis Colormap Stops:** Derived from the perceptually uniform colormap published in [BIDS/colormap](https://github.com/BIDS/colormap) (CC0, Stéfan van der Walt & Nathaniel Smith).
* **scikit-fem Academic Citation:** Gustafsson, T., & McBain, G. D. (2020). *scikit-fem: A Python package for finite element assembly*. Journal of Open Source Software, 5(52), 2369. [`10.21105/joss.02369`](https://doi.org/10.21105/joss.02369).

---

## Known Limitations

This tool is intended for rapid structural exploration, education, and quick sanity checks—not certified engineering sign-off. Key constraints include:

* **Voxel staircase geometry:** Cartesian Hex8 voxels approximate curved faces as axis-aligned steps, which can exaggerate local stress at sharp re-entrant corners.
* **Linear static isotropic elasticity only:** No plasticity, large-deformation nonlinearity, contact, thermal loads, buckling, or modal analysis.
* **Single connected component:** Disconnected bodies in multi-part assemblies are pruned to keep only the largest connected voxel component.
* **Coarse multigrid approximation:** Coarse levels use density-weighted rediscretization and damped Jacobi smoothing on the coarsest grid rather than exact Galerkin coarsening ($P^T A P$) and direct coarse Cholesky factorization.
* **Surface-only VTK export:** Exported `.vtk` files contain exterior boundary quads (`DATASET POLYDATA`), not volumetric Hex8 cells.

For the full architecture, worker message protocol, solver math, known technical debt, and verification checklist, see [SPEC.md](./SPEC.md).

---

## Repository Layout

```text
.
├── pyfea_3d.html      # Complete single-file application
├── README.md          # This guide & open-source attribution
├── SPEC.md            # Reverse-engineered technical specification
└── samples/           # Optional test .stl / .obj / .step CAD parts
```

## Licensing Note

If you add a `LICENSE` file (such as `MIT`) for the original code in `pyfea_3d.html`, note that third-party dependencies loaded at runtime retain their own licenses listed above. If you vendor and redistribute `occt-import-js` / OpenCASCADE or Pyodide / `micropip` locally instead of loading from CDNs, comply with their respective **LGPL-2.1** and **MPL-2.0** obligations.
