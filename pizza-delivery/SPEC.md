# SPEC.md — Pizza Delivery Speed Probability Engine

**Version:** 1.0.0  
**Architecture:** Single-file, zero-dependency, keyless client-side HTML/CSS/JS  
**Target Environments:** Standalone local browser (`file://`), GitHub Pages (static hosting)

---

## 1. Project Scope & Deliverables

The project consists of three self-contained HTML artifacts:

| Artifact | Purpose | Visual System |
| :--- | :--- | :--- |
| `pizza_delivery_prob.html` | Primary production application | Pure dark mode (`#000000` / `#111318`, `#fcd032` & `#22c55e` accents, Roboto) |
| `pizza_delivery_prob_nannina.html` | Functional clone with editorial styling | Nannina.de editorial (`#faf8f5` alabaster, `#141414` ink, `#a61c52` burgundy, Cormorant Garamond + DM Sans) |
| `pizza_delivery_explainer.html` | 5-chapter interactive product explainer (~37.5s) | Nannina editorial palette with Apple Keynote motion & frosted-glass transport controls |

---

## 2. Hard Constraints & Non-Functional Requirements

* **Zero API Keys:** All external APIs and map tile providers MUST operate without authentication tokens or billing accounts.
* **Zero Backend / Zero Build:** Each deliverable MUST be a single `.html` file runnable directly in a browser or on static hosting without bundlers, Node.js, or local proxies.
* **Resilience & Timeouts:** Every external `fetch()` call MUST enforce a 5-second `AbortController` timeout. If any upstream API fails or rate-limits, the app MUST degrade gracefully to deterministic fallback data (10 London pizza locations, synthetic routes, and synthetic turn-by-turn steps) without blocking UI rendering.
* **Units:** All user-facing distances MUST be displayed in **miles** (`mi`) for distances $\ge 0.1\text{ mi}$ and **yards** (`yd`) for distances $< 0.1\text{ mi}$. Search radius slider MUST operate in miles (`1–6 mi`, default `3 mi`).

---

## 3. External Data Sources & API Contracts

| Capability | Provider / Endpoint | Fallback Behavior |
| :--- | :--- | :--- |
| **UK Postcode Geocoding** | [Postcodes.io](https://postcodes.io/) (`GET /postcodes/{pc}`) | Default to `SW1A 1AA` (`51.5014, -0.1419`) or surface validation error |
| **POI Discovery (Top 10)** | [OpenStreetMap Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) (`overpass-api.de/api/interpreter`, mirror: `overpass.kumi.systems`) querying `cuisine~"pizza"` and `name~"pizza"` within radius | Deterministic 10-shop London dataset |
| **Routing & Turn-by-Turn** | [OSRM Public API](https://project-osrm.org/docs/v5.24.0/api/) (`GET /route/v1/driving/{lon1},{lat1};{lon2},{lat2}?overview=full&geometries=geojson&steps=true`) | Straight-line Haversine $\times 1.25$ at $25\text{ km/h}$ + synthetic step list |
| **Live Weather** | [Open-Meteo API](https://open-meteo.com/en/docs) (current precipitation, temperature, wind speed at postcode coordinates) | Neutral weather multiplier (`1.0x`) |
| **Live London Road Traffic** | [TfL Unified API](https://api.tfl.gov.uk/) (`GET /Road/all/Disruption`, `GET /Road`) | Zero disruption delay (`+0.0 min`) |
| **Live Transit Disruptions** | [TfL Line Status API](https://api.tfl.gov.uk/Line/Mode/tube,elizabeth-line,overground/Status) | Neutral transit multiplier (`1.0x`) |
| **Mapping Engine** | [Leaflet 1.9.4](https://leafletjs.com/) with keyless tiles: [Esri Gray Canvas](https://www.arcgis.com/home/item.html?id=ed712cb1db3e4bae9e85329040fb9a49) (default), OSM Dark (CSS-filtered `.leaflet-tile-pane.dark-tiles`), [OpenStreetMap](https://www.openstreetmap.org/copyright), [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9), [OpenTopoMap](https://opentopomap.org/) | N/A |

---

## 4. Core Algorithms & Probability Model

### 4.1 Demand Schedule (7-Day × 24-Hour Curve)
* Base busyness ($B \in [0, 100]$) is derived from a 7-day × 24-hour UK takeaway demand curve (quiet mornings, lunch bump 12:00–14:00, afternoon lull, weekday vs. Fri/Sat/Sun evening peaks 18:00–21:00).
* Deterministic shop-type offsets differentiate major chains from independents.
* Users can override the active day/hour via **Advanced → Schedule Time**; otherwise, local system time is used.

### 4.2 Spatial Route Matching & Live Overlays
* **TfL Road Disruptions:** Active disruptions within the search radius are spatially matched against each shop's OSRM route geometry using a **350 m** proximity buffer.
* **Severity Delay Weights:**
  * `Severe` / `Serious`: `+5.0 min`
  * `Moderate`: `+2.5 min`
  * `Minimal`: `+1.0 min`
* **Environmental & Transit Multipliers:** Live Open-Meteo precipitation/wind and TfL Tube/Overground/Elizabeth Line delays scale transit and demand friction.

### 4.3 Monte Carlo Simulation (`N = 5,000` trials)
For each trial $t \in [1, 5000]$ and each shop $i \in [1, 10]$:
1. **Prep Time:**
   $$\mu_{\text{prep}, i} = T_{\text{base\_prep}} \times \left(0.7 + 1.3 \times \frac{B_i}{100}\right)$$
   $$T_{\text{prep}, i}^{(t)} = \max\left(4,\; \mathcal{N}(\mu_{\text{prep}, i},\; 0.22\,\mu_{\text{prep}, i})\right)$$
2. **Transit Time:**
   $$\mu_{\text{transit}, i} = T_{\text{OSRM}, i} \times M_{\text{traffic}} \times M_{\text{weather}} + \Delta_{\text{TfL}, i}$$
   $$T_{\text{transit}, i}^{(t)} = \max\left(2,\; \mathcal{N}(\mu_{\text{transit}, i},\; 0.18\,\mu_{\text{transit}, i})\right)$$
3. **Total ETA & Outputs:**
   $$T_{\text{total}, i}^{(t)} = T_{\text{prep}, i}^{(t)} + T_{\text{transit}, i}^{(t)}$$
   * **Mean ETA:** $\bar{T}_i$
   * **P90 ETA:** 90th percentile of sorted $T_{\text{total}, i}$
   * **Target Probability:** $P(T_{\text{total}, i} \le T_{\text{target}})$
   * **Win Probability:** $P\left(T_{\text{total}, i} = \min_j T_{\text{total}, j}\right)$ — cards are sorted descending by Win Probability.

---

## 5. UI/UX & Component Specifications

### 5.1 Header, Status Bar & Collapsible Controls
* **Input:** UK Postcode text field (default `SW1A 1AA`) + `Analyze` trigger (auto-runs on initial page load).
* **Live Status Bar:** Always-visible green status strip summarizing active postcode, Open-Meteo weather, TfL road disruptions, and TfL transit status.
* **Advanced Controls (`<details>`):** Collapsed by default. Contains:
  * Traffic Multiplier (`0.8x–2.5x`)
  * Base Prep Time (`6–30 min`)
  * Target ETA (`15–60 min`)
  * Search Radius (`1–6 mi`)
  * Schedule Time override (Live vs. preset day/hour)

### 5.2 Top 10 Pizza Joint Cards
* Responsive 2-column grid (1-column on mobile).
* **Card Contents:**
  * Rank badge (`#1` highlighted in green) & Win Probability badge (`XX.X% Fastest`).
  * 40×40 rounded logo (mapped from UK chain lookup / OSM `website` tag, with monogram fallback).
  * Discrete external link pill: `Website ↗` (OSM `website` / `contact:website` / `url` or UK chain lookup) or `Find Site ↗` (web search fallback). No Google Maps links; no ratings; no manual per-shop busyness sliders.
  * Metrics grid: Mean ETA, $P(\le T_{\text{target}})$, Road Distance (`mi`) / P90 ETA.
  * **24h Demand Curve Panel:** Labeled header (`24h Demand Curve` + active hour & %), 24 vertical bars with highlighted active hour, `00:00` / `12:00` / `23:00` axis labels, and native hover tooltips.
  * Full-width toggle button: **Show Live Conditions** / **Hide Live Conditions**.

### 5.3 Single-Active Inline Drawer (`#live-drawer`)
* **Constraint:** Only **one** drawer may be open at a time, rendered directly beneath the active card (`grid-column: 1 / -1`).
* **DOM Preservation Rule:** Before `renderResults()` clears `#results`, `#live-drawer` MUST be moved back into a hidden `#drawer-parking` container so Leaflet's DOM instance is never destroyed.
* **Lazy Map Initialization:** Leaflet initializes on first drawer open and calls `map.invalidateSize(true)` after DOM insertion.
* **Map Features:**
  * Default tile layer: **Esri Gray Canvas**.
  * Toolbar: Tile style selector, `All Routes` toggle, `Radius` toggle, `TfL Live Traffic` toggle, and `Heatmap` toggle.
  * **Native Disruption Heatmap:** Rendered via multi-ring translucent Leaflet `L.circle` radial glows (yellow → orange → red, scaled by TfL severity) with zero external heatmap plugins.
* **Turn-by-Turn Panel:** Positioned directly below the map inside the drawer. Displays active TfL disruptions affecting the route, total distance (`mi`), base drive time (`min`), and ordered OSRM maneuver steps (`mi` / `yd`).

### 5.4 Explainer Animation (`pizza_delivery_explainer.html`)
* **Chapters (5):** `01 / Geocoding` → `02 / Live Overlays` → `03 / Demand Rhythm` → `04 / Monte Carlo` → `05 / Turn-by-Turn`.
* **Controls:** Auto-play loop, Play/Pause (`Space`), Replay (`R`), scrubber bar, and chapter jump pills (`Left` / `Right` arrow keys).

---

## 6. Acceptance Criteria

1. Opening any HTML file directly in a browser loads and renders `SW1A 1AA` with 10 ranked pizza joints within 6 seconds, even if Overpass, OSRM, or TfL fail.
2. No API key prompts, ratings, or manual per-shop busyness sliders appear anywhere in the UI.
3. Clicking **Show Live Conditions** opens the Esri Gray Canvas map and Turn-by-Turn panel directly below that card; clicking another card's button closes the first and moves the drawer cleanly without blank map tiles.
4. All distances render in `mi` / `yd`, and all external shop links open the shop's website (or web search) in a new tab without triggering card selection.
5. Adjusting any slider under **Advanced** recalculates the 5,000-trial Monte Carlo simulation and re-sorts the cards in real time without destroying the open drawer.
