# PyFEA 3D — Technical Specification

| Field | Value |
| :--- | :--- |
| **Application File** | `pyfea_3d.html` (single self-contained HTML file, no build step) |
| **Application Type** | Client-side 3D Linear Static Finite Element Analysis (FEA) tool |
| **Consistent Unit System** | `mm` (length), `N` (force), `MPa` (stress / modulus; input $E$ entered in `GPa`) |
| **Default Solver Backend** | Inline Web Worker — Matrix-Free Geometric Multigrid PCG (`js_mgcg`) |
| **Optional Solver Runtime** | Pyodide `v0.26.4` (`numpy`, `scipy`, optional `scikit-fem`) |
| **CAD Import Engine** | Built-in JS (`STL`, `OBJ`) + lazy-loaded OpenCASCADE WASM (`STEP`, `IGES`, `BREP`) |
| **Network Privacy Model** | 100% local processing; uploaded geometry never leaves the browser |

---

## 1. Overview & Design Goals

**PyFEA 3D** is a zero-build, single-file browser application for linear static structural analysis of 3D solid parts. It combines a minimal floating-glass CAD/CAE interface (with studio light and pro dark themes) with an out-of-main-thread Web Worker voxel mesher and matrix-free iterative elasticity solver.

### Core Goals

1. **Instant Startup:** Open and analyze built-in benchmarks immediately without waiting for WebAssembly Python downloads.
2. **High-Resolution Voxel FEA:** Support structured Hex8 discretization up to resolution `256` along the longest axis without assembling a global sparse matrix in the JavaScript solver.
3. **Broad Geometry Compatibility:** Parse binary/ASCII `STL` and `OBJ` offline with zero external parser dependencies; lazy-load OpenCASCADE (`occt-import-js`) only when `STEP`/`IGES`/`BREP` files are imported.
4. **Progressive Disclosure UI:** Keep everyday controls (material, hold/force faces, force vector, mesh density, solve) minimal while tucking solver tuning, custom constants, unit scaling, RAM/DOF telemetry, and optional Pyodide controls into a collapsible Advanced Settings sheet.
5. **Reproducible Python Parity:** Ship an optional opt-in Pyodide runtime (`scikit-fem` and SciPy sparse backends) plus a modal view of the exact reference Python script for inspection and export.

---

## 2. Runtime Stack & External Dependencies

All third-party libraries are loaded from public CDNs. There is no bundler, package manifest, or backend server requirement.

| Dependency | Version | Source / URL | Loading Policy | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Tailwind CSS** | Play CDN | `https://cdn.tailwindcss.com` | Eager | Utility styling (`darkMode: 'class'`) |
| **Google Fonts** | — | `Inter` (400–700), `JetBrains Mono` (400–600) | Eager | Fallback typography for SF Pro / SF Mono |
| **Three.js** | `0.160.0` | `https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js` | Eager (ES Import Map) | WebGL viewport, geometry, lighting, raycasting |
| **OrbitControls** | `0.160.0` | `three/addons/controls/OrbitControls.js` | Eager (ES Import Map) | Interactive camera orbit/pan/zoom |
| **occt-import-js** | `0.0.22` | Primary: `https://cdn.jsdelivr.net/npm/occt-import-js@0.0.22/dist/`<br>Fallback: `https://unpkg.com/occt-import-js@0.0.22/dist/` | Lazy (on CAD upload) | OpenCASCADE WASM import for `.step`/`.stp`/`.iges`/`.igs`/`.brep` |
| **Pyodide** | `v0.26.4` | `https://cdn.jsdelivr.net/pyodide/v0.26.4/full/` | Opt-in (user click) | Browser Python WASM runtime |
| **NumPy / SciPy / micropip** | Bundled | Loaded via `py.loadPackage(...)` | Opt-in (Stage 3/4) | Matrix assembly, SuperLU direct solve, iterative CG |
| **scikit-fem** | Latest PyPI | Installed via `micropip.install("scikit-fem")` | Opt-in (Stage 4/4, soft fail) | `MeshHex` / `ElementVector(ElementHex1)` FEA backend |

### CDN Timeout & Failure Policies

| Resource / Stage | Timeout | Behavior on Failure / Timeout |
| :--- | :--- | :--- |
| `occt-import-js.js` script load | `25 s` | Tries fallback CDN; if all fail, sets OCCT status to `Blocked` and suggests `.stl`/`.obj` export |
| `occtimportjs({ locateFile })` WASM init | `25 s` | Same fallback and explicit error banner; app remains fully functional |
| Pyodide `1/4` script load | `20 s` | Stops spinner, sets status `Blocked`, logs error, keeps JS worker solver active |
| Pyodide `2/4` WASM runtime init | `45 s` | Same non-blocking error recovery |
| Pyodide `3/4` `numpy` + `scipy` + `micropip` | `60 s` | Same non-blocking error recovery |
| Pyodide `4/4` `scikit-fem` via `micropip` | `30 s` | Soft failure: logs warning and marks `NumPy & SciPy` backend ready (`hasSkfem = false`) |

---

## 3. System Architecture & Threading Model

```text
+-----------------------------------------------------------------------+
|  MAIN THREAD (pyfea_3d.html <script type="module">)                   |
|                                                                       |
|  - Three.js r160 Viewport (scene, lights, grid, raycaster, camera)    |
|  - UI Shell (Floating Inspector, Advanced Sheet, KPI Dock, Log)       |
|  - Parsers: Built-in Benchmarks | STL (bin/ASCII) | OBJ               |
|  - State Store, BC Sets, Colormaps, Legend Canvas, CSV/VTK Exporters  |
+-----+----------------------------+-----------------------------+------+
      | Transferable ArrayBuffers  | Lazy Script + WASM          | Opt-in WASM
      v                            v                             v
+-----+-------------------+  +-----+--------------------+  +-----+--------------------+
| INLINE BLOB WEB WORKER  |  | occt-import-js (0.0.22)  |  | Pyodide (v0.26.4)        |
| (WORKER_SRC)            |  | - ReadStepFile           |  | - NumPy / SciPy          |
| - 2D XY-binned +Z       |  | - ReadIgesFile           |  | - Optional scikit-fem    |
|   scanline voxelizer    |  | - ReadBrepFile           |  | - DOF cap <= 150,000     |
| - Shell fallback        |  | - Triangle merge         |  | - spsolve <= 15,000      |
| - 6-conn BFS pruning    |  +--------------------------+  | - Jacobi CG > 15,000     |
| - Node compaction       |                                +--------------------------+
| - Surface quad culling  |
| - 27-node stencil /     |
|   Multigrid PCG solver  |
| - Von Mises recovery    |
+-------------------------+
```

### Worker Message Protocol

| Direction | `type` | Payload | Transferables |
| :--- | :--- | :--- | :--- |
| Main $\to$ Worker | `mesh` | `meshId`, `tris` (`Float32Array`), `bboxMin`, `bboxMax`, `res`, `shellMode` | `tris.buffer` (copy) |
| Worker $\to$ Main | `meshed` | `meshId`, `nx, ny, nz`, `ox, oy, oz`, `h`, `nElem`, `nNodes`, `nQuads`, `estRamMB`, `usedShellFallback`, `nodes`, `surfaceQuads` | `nodes.buffer`, `surfaceQuads.buffer` |
| Main $\to$ Worker | `solve` | `method` (`js_mgcg` \| `js_pcg`), `fixedNodes` (`Int32Array`), `loadNodes` (`Int32Array`), `force[3]`, `E` (MPa), `nu`, `tol`, `maxIter` | `fixedNodes.buffer`, `loadNodes.buffer` |
| Worker $\to$ Main | `progress` | `iter`, `residual`, `elapsed` (seconds) | — |
| Worker $\to$ Main | `solved` | `u` (`Float32Array`), `nodeVM` (`Float32Array`), `maxDisp`, `maxVM`, `iters`, `residual`, `time`, `engine` | `u.buffer`, `nodeVM.buffer` |
| Main $\to$ Worker | `getCells` | — (requested only when dispatching to Python/Pyodide) | — |
| Worker $\to$ Main | `cells` | `cells` (`Int32Array`, length $8 N_{\text{elem}}$) | `cells.buffer` |
| Worker $\to$ Main | `error` | `message` | — |

### Worker Caching & Cancellation

* The worker retains occupancy (`occ`), grid-to-node lookup (`nodeGrid`), grid geometry (`nx, ny, nz, ox, oy, oz, h`), and `nodeCoords` in module-scoped `wState` so repeated solves with new loads/materials avoid re-meshing or re-transferring geometry.
* Clicking **Cancel** during meshing or solving invokes `worker.terminate()`, clears `workerBusy`/`workerHasMesh`, resets UI controls, and spawns a fresh Blob worker on the next operation.

---

## 4. Data Models & Coordinate Conventions

### 4.1 Main-Thread State (`state`)

| Key | Type | Initial | Description |
| :--- | :--- | :--- | :--- |
| `isDark` | `boolean` | `false` | Light studio (`false`) vs dark pro (`true`) theme |
| `activeFixedFace` | `string \| null` | `'minX'` | Highlighted Hold face chip |
| `activeLoadFace` | `string \| null` | `'maxX'` | Highlighted Force face chip |
| `modelName` | `string` | `'cantilever'` | Benchmark key or uploaded filename |
| `rawTriangles` | `Float32Array \| null` | `null` | Unscaled triangle soup ($9 N_{\text{tri}}$ floats) |
| `scaledTriangles` | `Float32Array \| null` | `null` | Unit-scaled, origin-shifted triangle soup (`mm`) |
| `bbox` | `{ min, max, size } \| null` | `null` | Normalized bounding box (`min = [0, 0, 0]`) |
| `mesh` | `object \| null` | `null` | Active voxel metadata, `nodes`, `surfaceQuads` |
| `meshSeq` | `number` | `0` | Monotonic mesh generation ID |
| `solution` | `object \| null` | `null` | `{ u, nodeVM, maxDisp, maxVM, time, engine, ... }` |
| `fixedNodes` | `Set<number>` | empty | Constrained node IDs ($u_x = u_y = u_z = 0$) |
| `loadNodes` | `Set<number>` | empty | Loaded node IDs receiving evenly divided force |
| `pickMode` | `'fixed' \| 'load' \| null` | `null` | Interactive 3D surface brush state |
| `autoDeformScale` | `number` | `1` | Calculated visual displacement scale factor |
| `worker` / `workerBusy` / `workerHasMesh` / `workerMeshId` | various | `null` / `false` / `false` / `-1` | Inline Blob worker lifecycle tracking |
| `pyodide` / `pyState` / `pyCancelToken` / `hasSkfem` | various | `null` / `'idle'` / `0` / `false` | Optional Python WASM lifecycle tracking |
| `occt` / `occtLoadingPromise` | various | `null` / `null` | Lazy OpenCASCADE singleton |
| `lastBCModel` | `string \| null` | `null` | Prevents overwriting user-edited forces on re-mesh |

### 4.2 Local Hex8 Node Ordering (`CORNER_OFFS`)

Every voxel cell $(i, j, k)$ orders its 8 corner nodes identically in the worker and `PYTHON_FEA_SCRIPT`:

| Local Index | Offset $(\Delta i, \Delta j, \Delta k)$ | Reference $(\xi, \eta, \zeta)$ |
| :---: | :---: | :---: |
| `0` | $(0, 0, 0)$ | $(-1, -1, -1)$ |
| `1` | $(1, 0, 0)$ | $(+1, -1, -1)$ |
| `2` | $(1, 1, 0)$ | $(+1, +1, -1)$ |
| `3` | $(0, 1, 0)$ | $(-1, +1, -1)$ |
| `4` | $(0, 0, 1)$ | $(-1, -1, +1)$ |
| `5` | $(1, 0, 1)$ | $(+1, -1, +1)$ |
| `6` | $(1, 1, 1)$ | $(+1, +1, +1)$ |
| `7` | $(0, 1, 1)$ | $(-1, +1, +1)$ |

When executing under `scikit-fem`, the Python bridge dynamically queries `MeshHex.init_tensor([0, 1], [0, 1], [0, 1])` and builds a permutation array mapping `CORNER_OFFS` into `scikit-fem`'s native local ordering.

---

## 5. Geometry Input & CAD Parsing Pipeline

### 5.1 Built-In Watertight Benchmarks

| Key | Label | Dimensions (`mm`) | Construction Details | Default Fixed | Default Load | Default Force (`N`) |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| `cantilever` | Cantilever Beam | $100 \times 20 \times 20$ | Single closed box (default on startup) | `-X` (`minX`) | `+X` (`maxX`) | $(0, -1000, 0)$ |
| `lbracket` | L-Bracket | $80 \times 80 \times 28$ | Wall thickness $18\text{ mm}$; 3 boxes with internal shared faces culled | `+Y` (`maxY`) | `+X` (`maxX`) | $(0, -1000, 0)$ |
| `platehole` | Plate with Hole | $100 \times 60 \times 10$ | Centered through-hole ($r = 12\text{ mm}$, $48$ angular segments) | `-X` (`minX`) | `+X` (`maxX`) | $(5000, 0, 0)$ |

### 5.2 Supported File Formats

| Format | Extensions | Parser | Notes |
| :--- | :--- | :--- | :--- |
| **Binary STL** | `.stl` | `parseSTL` (pure JS) | Detected *before* ASCII check via exact size test: `byteLength >= 84 && 84 + uint32(80) * 50 === byteLength` (handles headers starting with `"solid"`) |
| **ASCII STL** | `.stl` | `parseSTL` (pure JS) | Regex extraction of `vertex x y z` float triplets |
| **Wavefront OBJ** | `.obj` | `parseOBJ` (pure JS) | Parses `v` and `f` records (supports `v/vt/vn`, negative relative indices); fan-triangulates arbitrary polygon faces |
| **STEP** | `.step`, `.stp` | `occt.ReadStepFile` | Lazy-loaded `occt-import-js@0.0.22` |
| **IGES** | `.iges`, `.igs` | `occt.ReadIgesFile` | Lazy-loaded `occt-import-js@0.0.22` |
| **BREP** | `.brep` | `occt.ReadBrepFile` | Lazy-loaded `occt-import-js@0.0.22` |

Multi-body OCCT responses are flattened and concatenated into a single triangle `Float32Array` (expanding indexed meshes via `index.array` when present). After any file read, `fileInput.value` is reset to `''` so re-uploading the same file triggers `change`.

### 5.3 Unit Scaling & Normalization (`applyGeometry`)

* Supported input unit multipliers to millimeters: `mm` (`1`), `cm` (`10`), `m` (`1000`), `in` (`25.4`).
* Scaled coordinates are translated so the bounding box minimum corner lies at $(0, 0, 0)$ with size $[\Delta x, \Delta y, \Delta z]$ (clamped below at $10^{-6}$).
* A translucent preview mesh renders immediately before voxelization finishes, and the camera fits the bounding box automatically.
* Custom uploads inherit the currently selected `activeFixedFace` / `activeLoadFace` (defaulting to `minX` / `maxX`) and preserve the user's entered force vector.

---

## 6. Voxel Hexahedral Meshing Pipeline

Executed inside the inline Blob Web Worker (`voxelizeMesh`).

### 6.1 Grid Sizing & Memory Ceiling

* Resolution slider range: `8` to `256` (default `16`).
  * Main inspector segmented presets: `Draft` (`16`), `Std` (`32`), `Fine` (`64`), `Ultra` (`128`).
  * Advanced quick presets: `16`, `32`, `64`, `128`, `256`.
* Cell size: $h = \max(\Delta x, \Delta y, \Delta z) / \text{res}$.
* Grid dimensions: $(n_x, n_y, n_z) = \max(1, \text{round}(\Delta / h))$.
* Hard cell cap: `maxCells = 18,000,000`. If $n_x n_y n_z > 18 \times 10^6$, $h$ is scaled iteratively by $1.05$ using `ceil` until within budget.
* Grid origin (`ox, oy, oz`) centers the voxel lattice symmetrically around the geometry bounding box.

1. **Deterministic Ray Offset:** Each column ray $(i, j)$ passes through $(o_x + (i + 0.5)h + \epsilon_x,\; o_y + (j + 0.5)h + \epsilon_y)$ with $\epsilon_x = 1.37 \times 10^{-6} h$ and $\epsilon_y = 2.11 \times 10^{-6} h$ to avoid exact hits on triangle edges or vertices.
2. **Two-Pass CSR Binning:** Counts overlapping triangles per XY cell (`counts[nx * ny]`), computes prefix sums (`offsets`), and packs triangle indices into a flat `binTris` (`Int32Array`).
3. **Barycentric Intersection & Parity Fill:** For each XY column, computes ray-triangle intersections in 2D XY projection (skipping degenerate determinants $< 10^{-18}$), sorts $z$ crossings ascending, deduplicates hits separated by $\le 10^{-7} h$, and marks voxels active inside each odd-even interval $[z_{2m}, z_{2m+1}]$ whose centers lie inside the interval:

   $$
   k_0 = \max\!\left(0,\; \left\lceil \frac{z_0 - o_z}{h} - 0.5 \right\rceil\right), \qquad k_1 = \min\!\left(n_z - 1,\; \left\lfloor \frac{z_1 - o_z}{h} - 0.5 \right\rfloor\right)
   $$

### 6.3 Surface Shell Mode & Automatic Fallback (`rasterizeShell`)

* Triggered manually via **Surface Shell Mode** (`#chkShellMode`) or automatically when parity voxelization produces `0` interior voxels (e.g., non-watertight or open shell meshes).
* Samples each triangle in barycentric coordinates with step density $\approx 0.45 h$ (clamped between `1` and `256` subdivisions per triangle) and activates every intersected voxel cell.

### 6.4 Connected-Component Pruning

* Runs a 6-connected ($\pm x, \pm y, \pm z$) breadth-first search across active voxels (`Int32Array` queue when $n_{\text{cells}} \le 2 \times 10^6$, dynamic JS array otherwise).
* Retains only the single largest connected component to prevent floating fragments from producing a singular stiffness matrix.

### 6.5 Node Compaction, Surface Culling & Display Thresholds

* Active corner nodes are densely numbered `0..nNodes-1` via `nodeGrid` (`Int32Array` of size $(n_x+1)(n_y+1)(n_z+1)$, initialized to `-1`).
* Only exterior faces adjacent to empty voxels or grid boundaries are emitted into `surfaceQuads` (`Int32Array`, outward normal winding).
* Estimated RAM telemetry:

  $$
  \text{RAM (MiB)} = \frac{|{\tt occ}| + |{\tt nodeGrid}| + |{\tt nodes}| + |{\tt surfaceQuads}| + 72\, N_{\text{nodes}}}{1024^2}
  $$
* **Performance Thresholds:**
  * High-resolution warning badge (`#meshWarnBadge`): $N_{\text{elem}} > 250{,}000$ or $3 N_{\text{nodes}} > 1{,}000{,}000$.
  * Mesh edge overlay (`LineSegments`) and edge-based ghost wireframe are disabled automatically when $N_{\text{quads}} > 120{,}000$ (ghost switches to `MeshBasicMaterial` wireframe).

---

## 7. Materials, Boundary Conditions & Analytical Reference

### 7.1 Material Presets (`MATERIALS`)

| Key | Name | Young's Modulus $E$ (`GPa`) | Poisson's Ratio $\nu$ | Yield Strength $\sigma_y$ (`MPa`) |
| :--- | :--- | :---: | :---: | :---: |
| `steel` | Structural Steel | `210` | `0.30` | `250` |
| `aluminum` | Aluminum 6061-T6 | `68.9` | `0.33` | `276` |
| `titanium` | Titanium Ti-6Al-4V | `113.8` | `0.34` | `880` |
| `pla` | PLA Polymer | `3.5` | `0.36` | `50` |

Custom values in Advanced Settings convert $E$ from `GPa` to `MPa` ($\times 1000$) and clamp $\nu \in [0.01, 0.49]$.

### 7.2 Boundary Conditions

* **Hold (Fixed Support):** Homogeneous Dirichlet constraint $u_x = u_y = u_z = 0$ on `state.fixedNodes` (visualized as `#0071e3` `THREE.Points`).
* **Force (Applied Load):** Total vector $(F_x, F_y, F_z)$ in `N`, distributed uniformly as $F / |N_{\text{load}}|$ across `state.loadNodes` (visualized as `#ff3b30` `THREE.Points` plus up to `6` sampled `THREE.ArrowHelper` vectors when $\|F\| > 10^{-12}$).
* **Face-Plane Selector (`-X`, `+X`, `-Y`, `+Y`, `-Z`, `+Z`):** Selects nodes within distance

  $$
  d_{\text{tol}} = \max\!\left(\Delta_{\text{axis}} \cdot \frac{\text{tol}\%}{100},\; 0.51\, h\right)
  $$

  from the bounding-box face (`tol%` slider range `1%`–`15%`, default `2%`).
* **3D Surface Brush Picking:** Uses `THREE.Raycaster` against `surfaceMeshObj` and adds nodes within spherical radius `maxDim * (brush% / 100)` (`brush%` slider range `3%`–`30%`, default `12%`).
* **Clear Semantics:** Inline `Clear` actions (mirrored in Advanced Settings) reset fixed nodes (`Clear Hold`), load nodes and `Fx=Fy=Fz=0` (`Clear Load`), or both (`Clear all`). Buttons disable dynamically when nothing is active (`Clear Load` remains enabled if `loadNodes.size > 0` or $\|F\| > 10^{-12}$).

### 7.3 Cantilever Analytical Reference

When `modelName === 'cantilever'`, the KPI dock displays the Euler-Bernoulli tip deflection reference:

$$
\delta_{\text{theory}} = \frac{P L^3}{3 E I}, \qquad I = \frac{b h_y^3}{12}, \qquad P = \sqrt{F_x^2 + F_y^2 + F_z^2}
$$

where $L = \Delta x$, $h_y = \Delta y$, $b = \Delta z$, and $E$ is in `MPa`.

---

## 8. Linear Static Elasticity & Solver Backends

### 8.1 Unit Hex8 Element Formulation

Both the Web Worker (`computeUnitHex8`) and Python script (`compute_hex8_ke`) build an exact 3D isotropic linear-elastic $24 \times 24$ element stiffness matrix using $2 \times 2 \times 2$ Gauss-Legendre quadrature ($\xi, \eta, \zeta \in \{-1/\sqrt{3}, +1/\sqrt{3}\}$):

$$
K_e = \int_{\Omega_e} B^T D B \, d\Omega, \qquad D = \frac{E}{(1+\nu)(1-2\nu)} \begin{bmatrix}
1-\nu & \nu & \nu & 0 & 0 & 0 \\
\nu & 1-\nu & \nu & 0 & 0 & 0 \\
\nu & \nu & 1-\nu & 0 & 0 & 0 \\
0 & 0 & 0 & \frac{1-2\nu}{2} & 0 & 0 \\
0 & 0 & 0 & 0 & \frac{1-2\nu}{2} & 0 \\
0 & 0 & 0 & 0 & 0 & \frac{1-2\nu}{2}
\end{bmatrix}
$$

In the JS worker, $K_e$ and the element-center stress matrix $D B_0$ ($6 \times 24$, evaluated at $\xi = \eta = \zeta = 0$) are computed for unit modulus and unit spacing ($E = 1, h = 1, \det J = 1/8$). The system solves with a dimensionless RHS:

$$
K_{\text{unit}} u = \frac{F}{E h}
$$

yielding nodal displacements $u$ directly in `mm` with conditioning invariant to $E$ and $h$.

### 8.2 Solver Backend Comparison

| Select Value | Backend | Method / Preconditioner | Guardrails & Limits |
| :--- | :--- | :--- | :--- |
| `js_mgcg` *(default)* | JS Web Worker | Matrix-Free PCG + V(1,1) Geometric Multigrid | Falls back to `js_pcg` if grid too small or preconditioner loses SPD |
| `js_pcg` | JS Web Worker | Matrix-Free PCG + Jacobi diagonal ($M^{-1} = \mathrm{diag}(A)^{-1}$) | Progress streamed every `25` iterations |
| `skfem` | Pyodide (Python) | `scikit-fem` `linear_elasticity` + `condense` + SuperLU / CG | Auto-routes to `js_mgcg` if $3N > 150{,}000$ or Pyodide not ready; `spsolve` $\le 15{,}000$ free DOFs, else Jacobi CG |
| `scipy` | Pyodide (Python) | Vectorized COO $\to$ CSR assembly + SuperLU / CG | Same `150,000` DOF and `15,000` direct-solve guardrails |

### 8.3 JS Worker Multigrid PCG (`js_mgcg`) Details

* **Fine-Level Operator (`applyA`):**
  * Precomputes a symmetric **27-node stencil** $S \in \mathbb{R}^{27 \times 9}$ summing all 8 unit cells incident to an interior node.
  * Interior nodes (all 8 incident voxel bits set, `mask[ni] === 255`) use a branchless stencil gather; boundary nodes gather strictly over existing active incident cells.
  * **Symmetry Invariant:** Fixed rows map to identity ($y_i = x_i$); fixed RHS entries are set to zero (`b[fixed] = 0`); transfer operators skip fixed nodes. Consequently, $x_{\text{fixed}} = r_{\text{fixed}} = z_{\text{fixed}} = p_{\text{fixed}} = 0$ holds throughout CG, keeping the operator SPD on the free subspace.
* **Damped Jacobi Weight ($\omega$):** Estimated via `5` power iterations on $D^{-1} A$ and clamped to $\omega = \min(0.62, \max(0.30, 1.25 / \max(\lambda, 1.5)))$. Coarse levels use $\omega = 0.55$.
* **Hierarchy & Coarsening:** Up to `5` levels, stopping when $\max(n_x, n_y, n_z) \le 4$, $N_{\text{nodes}} \le 150$, or coarse nodes $\ge 0.85 \times$ fine nodes. Each $2 \times 2 \times 2$ cell block agglomerates density $\rho_c = \sum \rho_f / 8$. Coarse nodes inherit fixed status from even-indexed fine nodes (`2ci, 2cj, 2ck`).
* **V(1,1)-Cycle:** 1 pre-smooth Jacobi sweep $\to$ restrict residual ($R = P^T$) $\to$ recurse (coarsest level runs `24` damped Jacobi sweeps) $\to$ trilinear prolongate & add ($P$) $\to$ 1 post-smooth Jacobi sweep.
* **Convergence Controls:** Default relative residual tolerance `1e-5` (clamped $\ge 10^{-10}$); default `maxIter = 4000` (clamped `[100, 20000]`). Zero-RHS shortcut returns immediately if $\|b\|_2 < 10^{-18}$.
* **Automatic SPD Safeguard:** If `rzOld <= 0`, `pAp <= 1e-30`, or `rzNew <= 0` / non-finite, the solver resets the preconditioner mid-run to Jacobi-PCG and continues to convergence.

### 8.4 Stress Recovery & Factor of Safety

Element-center Cauchy stress (Voigt order $[\sigma_{xx}, \sigma_{yy}, \sigma_{zz}, \tau_{xy}, \tau_{yz}, \tau_{zx}]$):

$$
\sigma_e = \frac{E}{h} (D B_0) u_e
$$

Von Mises equivalent stress:

$$
\sigma_{\mathrm{vM}} = \sqrt{\frac{1}{2}\!\left[(\sigma_{xx} - \sigma_{yy})^2 + (\sigma_{yy} - \sigma_{zz})^2 + (\sigma_{zz} - \sigma_{xx})^2\right] + 3\!\left(\tau_{xy}^2 + \tau_{yz}^2 + \tau_{zx}^2\right)}
$$

Elemental $\sigma_{\mathrm{vM}}$ is averaged equally onto its 8 corner nodes (`nodeVM`). Factor of Safety is $\mathrm{SF} = \sigma_y / \sigma_{\mathrm{vM},\max}$ (`Infinity` when $\sigma_{\mathrm{vM},\max} \le 10^{-9}$), color-coded:

* Red (`#ff3b30`): $\mathrm{SF} < 1.0$
* Amber (`#ff9f0a`): $1.0 \le \mathrm{SF} < 2.0$
* Green (`#34c759`): $\mathrm{SF} \ge 2.0$

---

## 9. Post-Processing, Rendering & Exports

### 9.1 Three.js Studio Viewport

* Renderer: `WebGLRenderer({ antialias: true })`, pixel ratio capped at `min(devicePixelRatio, 2)`.
* Camera: `PerspectiveCamera` with FOV `$40^\circ$`, near `max(0.01, maxDim * 0.002)`, far `maxDim * 80`, fit distance `1.9 * maxDim`.
* Controls: `OrbitControls` with damping (`0.08`).
* Lighting: `HemisphereLight` + key `DirectionalLight` + fill `DirectionalLight`; `GridHelper` + `AxesHelper` scaled to geometry bounding box.
* Themes: Studio Light (`#f2f2f5` canvas, translucent white glass) and Pro Dark (`#0c0d10` canvas, charcoal glass).

### 9.2 Contour Fields, Colormaps & Deformation

* **Contour Fields:** `vm` (Von Mises, `MPa`), `umag` ($|u|$, `mm`), `ux`, `uy`, `uz` (`mm`). Top-center pill toggles quickly between `Stress` and `Displacement`.
* **Palettes:** `turbo` (polynomial approximation), `jet` (piecewise linear), `viridis` (5-stop linear interpolation). Legend canvas (`8 x 160` px) displays 5 evenly spaced ticks (`min`, `25%`, `50%`, `75%`, `max`).
* **Auto Deformation Scale:** Targets `8%` of `maxDim`:

  $$
  s_{\text{auto}} = \max\!\left(0.1,\; \frac{0.08 \cdot \text{maxDim}}{u_{\max}}\right)
  $$

  The Deformation slider (`0..60`) maps linearly via $s = (\text{val}/20)\, s_{\text{auto}}$ (`0` = undeformed, `20` = `1.0x Auto`, `60` = `3.0x Auto`).

### 9.3 Export Formats

| Export | Filename Pattern | Format / Schema |
| :--- | :--- | :--- |
| **CSV** | `{modelName}_fea_results.csv` | Header: `node_id,x_mm,y_mm,z_mm,ux_mm,uy_mm,uz_mm,umag_mm,von_mises_mpa` |
| **ParaView VTK** | `{modelName}_fea_surface.vtk` | Legacy ASCII VTK `3.0`, `DATASET POLYDATA` with `POINTS`, quad `POLYGONS`, `POINT_DATA` (`VECTORS Displacement_mm float`, `SCALARS VonMises_MPa float 1`) |
| **Python Script** | Modal (`#pythonModal`) | Full standalone NumPy/SciPy/`scikit-fem` reference script (`PYTHON_FEA_SCRIPT`) with Copy button |

---

## 10. UI Layout & Interaction Map

| Region | Element ID | Contents & Behavior |
| :--- | :--- | :--- |
| **Top Bar** | `<header>` | Inspector toggle, brand badge, model selector, Import button, post-solve `Stress`/`Displacement` pill, theme toggle, Advanced toggle, Export popover, primary `Solve` pill |
| **Left Inspector** | `#leftSidebar` (`268 px`) | Material preset, Hold face chips + Clear + Pick, Force `X/Y/Z` well + chips + Clear + Pick + Clear all, Mesh Density (`Draft`/`Std`/`Fine`/`Ultra` — triggers immediate re-mesh), Solve/Cancel + progress pill, post-solve Deformation slider, Advanced link. Open by default when viewport width $\ge 768\text{ px}$ |
| **Right Sheet** | `#advancedSheet` (`296 px`) | Geometry import drop button, dimensions/triangles, unit selector, `8–256` resolution slider + presets (`16/32/64/128/256` — requires clicking `Generate Hex8 Mesh`), Shell Mode, Generate/Cancel, Grid/RAM/Elems/Nodes/DOFs/Warning telemetry, custom `E`/`nu`/`Yield`, Face Tol & Brush sliders, Solver dropdown, Tolerance & MaxIter, optional Pyodide card, Field & Palette dropdowns |
| **Right Capsule** | `#legendPanel` | Vertical colormap bar with dynamic min/max labels; shifts left when Advanced sheet opens |
| **Bottom Dock** | `#hudPanel` | Max Stress, Deflection, Factor of Safety, Solve Time, Cantilever Theory Ref (hidden until solved) |
| **Bottom-Right Pill** | View Controls | `Edges`, `Ghost`, `BCs` toggles, Reset Camera, Activity Log toggle |
| **Overlays** | `#dropOverlay`, `#toastPill`, `#pickBanner`, `#consoleWrapper`, `#pythonModal` | Full-viewport drag-and-drop overlay, auto-dismiss toasts (`2.4 s` info / `4.5 s` error), paint-mode banner, collapsible Activity Log, Python code modal |
| **Keyboard** | `Escape` | Closes Export menu, Python modal, Advanced sheet, and Activity Log |

---

## 11. Known Limitations & Technical Debt

 1. **Voxel Staircase Approximation:** Cartesian Hex8 voxels approximate curved boundaries and angled features as axis-aligned steps, which can introduce local stress spikes at re-entrant corners compared to body-fitted tetrahedral/hexahedral meshes.
 2. **Linear Elasticity Scope:** Small-strain, isotropic, linear-static elasticity only. No plasticity, nonlinear geometry, contact, thermal loads, buckling, or modal/dynamic analysis.
 3. **Single Connected Component Only:** Largest-component BFS pruning discards disconnected bodies in multi-part assemblies.
 4. **Coarse Multigrid Approximation:** Coarse grid levels use density-weighted rediscretization ($\rho_c K_e$) and `24` damped Jacobi sweeps on the coarsest grid rather than exact Galerkin coarsening ($P^T A P$) and a direct coarse Cholesky factorization. Convergence can slow on very thin shells or high-aspect-ratio beams at `128–256` resolution.
 5. **Surface-Only VTK Export:** VTK output writes exterior boundary quads (`DATASET POLYDATA`), not volumetric Hex8 elements (`UNSTRUCTURED_GRID`).
 6. **Overlapping BC Counters:** If a node belongs to both `fixedNodes` and `loadNodes`, the solver ignores force on the fixed node, while the UI load count badge still counts it.
 7. **Pyodide Cancellation Semantics:** Cancelling Pyodide increments `pyCancelToken` to discard late promise resolutions and immediately unlocks the UI, but cannot forcefully abort an in-flight WASM package download on the main thread.
 8. **Legacy Clipboard API:** The Python script modal copy button uses `document.execCommand('copy')` instead of `navigator.clipboard.writeText(...)`.
 9. **CDN Dependency:** While geometry parsing (`STL`/`OBJ`) and the JS worker solver run purely in client-side JS, Tailwind CSS, Three.js, Fonts, `occt-import-js`, and Pyodide require internet access unless vendored locally.
10. **Strict CSP / Sandboxed Iframes:** Environments blocking `cdn.jsdelivr.net` or `unpkg.com` will block optional OCCT and Pyodide loads; core UI and offline `STL`/`OBJ` workflows require hosting Three.js/Tailwind locally in fully air-gapped setups.

---

## 12. Verification & Acceptance Criteria

| Test Case | Setup | Expected Outcome |
| :--- | :--- | :--- |
| **Instant Startup** | Open `pyfea_3d.html` in browser | Light studio theme renders Cantilever Beam (`16` res), Pyodide stays `Standby`, Solve executes immediately in JS Worker |
| **Cantilever Benchmark** | `steel`, `minX` fixed, `maxX` load `(0, -1000, 0) N`, compare `Std`/`Fine` | Tip deflection converges monotonically toward Euler-Bernoulli reference ($\delta_{\text{theory}} \approx 0.238\text{ mm}$ for $100 \times 20 \times 20\text{ mm}$, $E = 210\text{ GPa}$) |
| **Binary STL Header Edge Case** | Import binary STL whose 80-byte header starts with `"solid"` | Exact byte-length check selects Binary parser cleanly |
| **Non-Watertight Mesh** | Import open STL surface mesh | Parity voxelizer detects `0` interior voxels, logs warning, automatically falls back to Surface Shell voxelization |
| **High-Res Responsiveness** | Select `Ultra` (`128`) or slider `256` + Solve | Meshing and solving execute in Blob Worker without freezing UI; **Cancel** terminates worker cleanly |
| **Clear BCs & Force Reset** | Click `Clear` on Hold, `Clear` on Force, or `Clear all` | Nodes, markers, arrows, and active face chips clear; force inputs reset to `0`; buttons disable when empty |
| **Pyodide DOF Guardrail** | Choose `skfem`/`scipy` on model with $3N > 150{,}000$ | Logs guardrail notice and auto-routes to `js_mgcg` without crashing tab memory |
| **Export Round-Trip** | Export `.csv` and `.vtk` after solving | CSV opens cleanly with 9 columns and `nNodes` rows; VTK loads in ParaView with Displacement vector and Von Mises scalar |

---

## 13. Recommended GitHub Repository Layout

```text
pyfea-3d/
├── pyfea_3d.html      # Single-file web application
├── SPEC.md            # This technical specification
├── README.md          # Quickstart, live demo link, screenshots, feature summary
├── LICENSE            # Recommended: MIT
└── samples/           # Optional test .stl / .obj / .step CAD parts
```

### Suggested Future Roadmap

* Exact Galerkin coarse operators ($P^T A P$) and Cholesky direct coarse-grid solve inside the multigrid worker for faster convergence on slender/thin parts.
* Optional volumetric `UNSTRUCTURED_GRID` (VTK cell type `12`, Hex8) export alongside surface `POLYDATA`.
* Self-hosted vendor bundle / offline build option removing external CDN requirements for air-gapped environments.
* Multi-body contact/tied constraints or per-component selection instead of discarding secondary connected components.