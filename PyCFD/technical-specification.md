# PyCFD 3D — Technical Specification

## 1. Overview & Architecture

PyCFD 3D is a self-contained, client-side 3D CFD web application packaged as a single HTML document. All rendering, geometry processing, meshing, and numerical simulation run locally in the browser with no backend server required.

```text
+-----------------------------------------------------------------------+
|                         Main UI Thread                                |
|  Three.js Viewport (WebGL) · OrbitControls · ViewCube · DOM State     |
|  Parsers (STL/OBJ, lazy OCCT WASM) · Exporters (CSV/VTK/HTML Snap)    |
+-----------------------+--------------------------+--------------------+
                        |                          |
                        v                          v
        +-------------------------------+  +-----------------------+
        | Inline Blob Web Worker (JS)   |  | Pyodide WASM (Opt.)   |
        | - Scanline/Shell Voxelizer    |  | - NumPy D3Q19 LBM     |
        | - Sparse D3Q19 LBM (BGK+LES)  |  | - Cap: <= 40k cells   |
        +-------------------------------+  +-----------------------+
```

---

## 2. Geometry Pipeline & Input Formats

### 2.1 Supported Inputs

* **Built-in Benchmarks:** Procedural triangle generators for `sphere`, `bluffbody`, `airfoil` (NACA 0012 at $-6^\circ$ AoA), `pipe`, `elbow` ($90^\circ$), and `venturi`.
* **STL (`.stl`):** Supports both Binary and ASCII STL parsing into flat `Float32Array` vertex triples.
* **OBJ (`.obj`):** Parses `v` vertex records and triangulates `f` polygon faces (fan triangulation).
* **CAD (`.step`, `.stp`, `.iges`, `.igs`, `.brep`):** Lazy-loads `occt-import-js@0.0.22` WASM from CDN (`jsdelivr`, with `unpkg` fallback) to tessellate B-Rep solids into triangle buffers.

### 2.2 Normalization & Units

* Input unit scaling supports `mm` ($\times 1$), `cm` ($\times 10$), `m` ($\times 1000$), and `in` ($\times 25.4$).
* Scaled geometry is translated so its bounding box minimum sits at $(0, 0, 0)$. In **Wind Tunnel** mode, the model is shifted vertically by $y_{\text{offset}} = c_{\text{ground}} \cdot \Delta y$ above the tunnel floor ($y = 0$).

---

## 3. Voxel Grid Generation (Web Worker)

### 3.1 Domain Construction

* **External (Wind Tunnel):**
  * Characteristic length $L_{\text{char}} = \max(\Delta x, \Delta y, \Delta z)$.
  * Domain expands by `padUp * L_char` (upstream), `padDown * L_char` (downstream), and `padSide * L_char` (sides and top). Floor remains anchored at $y = 0$.
* **Internal Flow:**
  * Domain tightly wraps the geometry bounding box.

### 3.2 Resolution & Memory Guardrails

* Target resolution ranges from `16` to `512` cells along the longest domain axis.
* **Browser Cell Cap:** Configurable at `500k`, `1.5M` (default), `3.0M`, or `6.0M` cells. If $n_x n_y n_z$ exceeds the cap, cell spacing $h$ is iteratively grown by $4\%$ until within budget.
* Estimated sparse RAM usage:

  $$
  \text{RAM}_{\text{MB}} = \frac{n_{\text{fluid}} \cdot 19 \cdot 8 + n_{\text{cells}} \cdot 24 + \text{bytes}(\text{surfacePos})}{1024^2}
  $$

### 3.3 Rasterization Modes

* **Solid Mode (Default):** 2D XY-binned vertical ray-triangle intersection along $Z$ (even-odd parity). If zero interior voxels are detected (e.g., non-watertight mesh), it automatically falls back to **Surface Shell Mode**.
* **Surface Shell Mode:** Sub-voxel barycentric triangle surface rasterization with step size $0.45h$.

### 3.4 Cell Classification Codes

| Code | Meaning |
| :---: | :--- |
| `0` | Fluid |
| `1` | Solid / No-Slip Wall |
| `2` | Velocity Inlet |
| `3` | Pressure Outlet |
| `4` | Free-Slip Wall |

---

## 4. Numerical Solver: D3Q19 Lattice Boltzmann Method

### 4.1 Discretization & Parameters

* **Lattice:** D3Q19 (19 discrete velocities $\mathbf{c}_q$, weights $w_0 = 1/3$, $w_{1..6} = 1/18$, $w_{7..18} = 1/36$).
* **Physical-to-Lattice Mapping:**

  $$
  \text{Re} = \frac{U_{\text{phys}} L_{\text{char}}}{\nu_{\text{phys}}}, \quad \nu_{\text{lb}} = \frac{u_{\text{lb}} (L_{\text{char}} / \Delta x)}{\text{Re}}, \quad \tau_0 = \max(0.506, 3\nu_{\text{lb}} + 0.5)
  $$
* **Smagorinsky LES (Optional, default ON):**
  * Computes local non-equilibrium momentum flux tensor $Q_{\alpha\beta} = \sum_q c_{q\alpha} c_{q\beta} f_q^{\text{neq}}$ with $C_s = 0.14$.
  * Effective relaxation time:

    $$
    \tau_{\text{eff}} = \max\left(0.506,\ \frac{1}{2}\left(\tau_0 + \sqrt{\tau_0^2 + \frac{18\sqrt{2} C_s^2 |Q|}{\rho}}\right)\right)
    $$

### 4.2 Sparse Fluid-Only Execution

* Only active (non-solid) cells are allocated in ping-pong distribution buffers (`fA`, `fB` as `Float32Array(nActive * 19)`).
* Halfway bounce-back handles solid neighbors and accumulates momentum exchange for drag force computation.
* Velocity magnitude is clamped at $u_{\text{lb}} \le 0.25$ for numerical stability.

### 4.3 Boundary Conditions & Convergence

* **Velocity Inlet (`2`):** Equilibrium distribution stamped at $\rho = 1.0$, $\mathbf{u} = \mathbf{u}_{\text{in}}$.
* **Pressure Outlet (`3`):** Fixed $\rho = 1.0$ with zero-gradient velocity.
* **Free-Slip Wall (`4`):** Zeroes the velocity component normal to outer domain walls.
* **Convergence Check:** Evaluated every 20 steps via relative velocity magnitude change $\sum | |\mathbf{u}_t| - |\mathbf{u}_{t-20}| | / \sum |\mathbf{u}_t|$. Stops early if step $\ge 80$ and residual $< \text{tol}$.

### 4.4 Derived Physical Outputs

* Velocity vector $\mathbf{u}$ ($\text{m/s}$), Pressure $p = (\rho - 1) \frac{\rho_{\text{phys}} s_u^2}{3}$ ($\text{Pa}$), and Vorticity magnitude $|\nabla \times \mathbf{u}|$ ($\text{s}^{-1}$) via central differences.
* **External Mode:** Drag coefficient $C_d$ from momentum-exchange force divided by $\frac{1}{2} u_{\text{lb}}^2 A_{\text{proj}}$.
* **Internal Mode:** Pressure drop $\Delta P = \bar{p}_{\text{inlet}} - \bar{p}_{\text{outlet}}$.

---

## 5. Post-Processing & Visualization

* **Slice Plane:** Extracts a 2D RGBA `DataTexture` (`LinearFilter`) along `X`, `Y`, or `Z` normalized to global fluid min/max bounds.
* **Streamlines:** 2nd-order Runge-Kutta (RK2) integration over a trilinearly interpolated velocity field, rendered as a single batched `THREE.LineSegments` draw call.
  * **Around Model Focus (External):** 78% of seeds placed on a frontal rake and near-wake (bidirectional integration) + 22% freestream.
  * **Full Domain / Internal:** Uniformly sampled across inlet voxels with interior fluid fallback seeds.
* **Animated Tracer Beads:** 2 `THREE.Points` particles per streamline using a radial canvas sprite texture, advancing proportionally to path length.

---

## 6. Export Formats

### 6.1 CSV (`.csv`)

Fluid cells only (`is_solid == 0`) with columns: `i,j,k,x_mm,y_mm,z_mm,is_solid,ux_ms,uy_ms,uz_ms,umag_ms,p_pa,vort_1s`

### 6.2 ParaView VTK (`.vtk`)

ASCII `DATASET STRUCTURED_POINTS` containing `POINT_DATA` arrays for `VECTORS Velocity_ms`, `SCALARS Pressure_Pa`, `SCALARS Vorticity_1s`, and `SCALARS SolidMask`.

### 6.3 Baked Interactive HTML Snapshot (`.html`)

Replaces static image export with a fully interactive, self-contained HTML clone of the application:

1. Captures the pristine initial DOM (`PRISTINE_DOC_HTML`) at startup to avoid serializing runtime-mutated state.
2. Strips any prior snapshot tags, dynamically loaded WASM scripts (`pyodide`, `occt-import-js`), and runtime-injected Tailwind `<style>` tags.
3. Packs 4-byte-aligned typed arrays (`rawTriangles`, `cellType`, `surfacePos`, `ux`, `uy`, `uz`, `p`, `vort`) into a single binary buffer.
4. Compresses the buffer with `CompressionStream('gzip')` (fallback: `'raw'`) and Base64-encodes it into `<script id="pycfd-snapshot-bin" type="text/plain">`.
5. Serializes all metadata, manifest offsets, boundary sets, camera pose (`position`, `target`, `near`, `far`), UI control states, theme, and the last 200 log lines into `<script id="pycfd-snapshot-meta" type="application/json">`.
6. On load, `loadBakedSnapshot()` hydrates the full 3D scene and UI immediately without re-running the voxelizer or solver.