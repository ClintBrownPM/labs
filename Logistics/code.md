# SPEC.md — DatumTrace: Pre-Acceptance Cargo Diagnostics

## 1. Overview & Architectural Constraints

* **Application:** DatumTrace — Pre-Acceptance Cargo Diagnostics (Aerospace & Semiconductor Freight Telemetry).
* **Distribution:** Single-file, zero-build static `index.html` hosted on GitHub Pages.
* **API Key Policy:** Strictly keyless. No proprietary map keys, authentication backends, or paid APIs.
* **External Dependencies:**
  * Leaflet `1.9.4` CSS & JS loaded via `cdnjs` **without** SRI `integrity` attributes.
  * All Leaflet invocations must be guarded with `typeof L !== 'undefined'`.
  * Standard OpenStreetMap tile server: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`.
  * Public OSRM routing endpoint (progressive enhancement only; must never block rendering).
* **Brand Assets:** 100% self-contained inline SVGs (favicon, header wordmark/emblem, map truck marker). No external image URLs.

---

## 2. Design System & Visual Tokens

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--bg-color` | `#f4f5f7` | App shell canvas background |
| `--card-bg` | `#ffffff` | Panels, cards, tables |
| `--text-main` | `#202124` | Primary typography |
| `--text-muted` | `#5f6368` | Secondary labels, metadata |
| `--border-color` | `#e0e0e0` | Dividers, card borders |
| `--success` | `#188038` | Pass / Accept status, reliable highlight |
| `--danger` | `#d93025` | Quarantine / Fail status, risk highlight |
| `--map-route` | `#1a73e8` | Primary navigation polyline |
| Header Background | `#000000` | Top navigation bar (`#ffffff` text) |

* **Basemap Filter Isolation:** Apply CSS greyscale/lightness filter strictly to `#map-container .leaflet-tile-pane` so basemap tiles render in muted greyscale while polylines, turn dots, and truck SVG markers retain full color.

---

## 3. Data Layer & Deterministic Dataset Specification

* **PRNG:** Mulberry32 seeded with `20260314` so identical datasets generate deterministically across reloads.
* **Volume:** `2,500` shipment records generated client-side on initialization into `window.appDataset`.
* **Entity Pools:**
  * **Transports (10):** `DT-101` through `DT-110`. Weighted fault outliers: `DT-104`, `DT-109`.
  * **Drivers (10):** Fixed pool of 10 operator names. Weighted fault outliers: `D. Okafor`, `T. Brooks`.
  * **Routes (5):** London cleanroom delivery corridors originating from hub `{ lat: 51.5195, lng: -0.1437 }`. Weighted fault outlier: `Fab Site C`.
  * **Payloads (5):** Aerospace and semiconductor cleanroom freight types.
* **Record Schema:**
  ```json
  {
    "date": "YYYY-MM-DD",
    "truckId": "DT-101..DT-110",
    "driver": "string",
    "routeId": "string",
    "payload": "string",
    "shockG": "number",
    "tiltDeg": "number",
    "vibrationHz": "number",
    "humidityPct": "number",
    "status": "Pass | Quarantine",
    "failureReason": "string | null"
  }
