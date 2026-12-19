# PELAGIC · World Shipping Simulator (Three.js) — English Edition

> **From one bill of lading to delivery across the ocean.** A real-time container-shipping simulation game built with Three.js: book cargo → quay-crane loading → tug unberthing → pilotage out of harbor → ocean passage in storms → arrival & berthing → discharge → voyage settlement. Every model, texture, sky, ocean, port, skyline and sound is generated procedurally at runtime — no external 3D models, image textures or audio files.

### 🎮 Play online: [guoyunfeifeifei.github.io/pelagic-shipping-en](https://guoyunfeifeifei.github.io/pelagic-shipping-en/)

[![Play Online](https://img.shields.io/badge/GitHub%20Pages-Play%20Now-ffb347?style=for-the-badge&logo=github)](https://guoyunfeifeifei.github.io/pelagic-shipping-en/)
[![中文版](https://img.shields.io/badge/%E4%B8%AD%E6%96%87%E7%89%88-Chinese%20Edition-4fd1e0?style=for-the-badge)](https://guoyunfeifeifei.github.io/pelagic-shipping/)

![Title](screenshots/01-title.jpg)

## ✨ Highlights

- **Complete shipping loop** — six playable stages: *Book Cargo · Load Cargo · Depart & Pilot · Ocean Passage · Arrive & Berth · Discharge & Settle*.
- **Eight world hub ports** — Shanghai (Yangshan), Singapore, Rotterdam, Los Angeles (Long Beach), Jebel Ali (Dubai), Sydney (Port Botany), Busan and Hamburg. Each has its own **iconic skyline and landmarks**, crane livery, time-of-day mood, weather, yard layout and bunker price.
- **Photoreal-leaning presentation**
  - Procedural atmosphere shader: sun, moon, stars, five-octave FBM clouds with rim lighting, golden-hour/blue-hour palettes and lightning; cube-map + PMREM environment capture drives PBR reflections and the ocean.
  - Multi-wave Gerstner ocean with tileable detail normals, Fresnel environment reflection, sun glitter, storm whitecaps and an **analytic Kelvin wake / bow wave / prop-wash foam system**.
  - 186 m Panamax container vessel *MV PELAGIC HORIZON*: watertight double-sided lofted hull (antifouling, boot-top stripe, navy topsides), bulbous bow, keel plate, full-beam textured steel deck & hatch covers, deck fittings, accommodation block with procedural lit windows, bridge & wings, funnel with logo, lifeboats & davits, railings, lashing bridges, anchors, windlasses, hull-name and draft-mark decals that hug the hull surface, and a fluttering ensign. On-deck containers are physically bound to the ship and roll, pitch and heave with it in storms.
  - Container terminal: four animated ship-to-shore gantry cranes (trolley, spreader, cables, cabin, machinery house, A-frame, livery & signage), an instanced yard of 1,000+ containers with atlas UV tiles of five fictional carriers, shuttle trucks, RTGs, warehouses, control tower, tank farm, gate complex, lamp masts with light pools, rubble-mound breakwaters, rotating lighthouse beams and bobbing, blinking lateral buoys.
- **A real management game** — dynamic freight market with weather risk forecast, port dues, fuel cost, on-time bonus, hull damage & repair, four upgrade lines (propulsion, hull capacity, eco drive, smart navigation), XP and seven ranks, autosave to `localStorage`.
- **Hands-on or assisted** — manual telegraph / rudder / bow-thruster helm with collisions; one-key pilot autopilot for outbound and inbound channels; tugboat unberthing and berthing cutscenes; three speed levels × four time-warp levels at sea; nine branching voyage incidents.
- **Five cameras** — orbit chase (drag / wheel zoom), bridge first-person view, automatic cinematic director, harbor panorama and a clean photo mode (`H`).

![Storm passage](screenshots/17-voyage-storm.jpg)

## 🚀 Quick start

Requirements: Node.js ≥ 20, a modern desktop browser with WebGL 2.

```bash
npm install
npm run dev        # dev server → http://localhost:5174
npm run build      # outputs the static site to docs/
npm run preview    # production preview → http://localhost:4174
```

Optional automation scripts:

```bash
npm run capture    # plays a complete voyage and writes the full screenshot set to screenshots/ (JPG)
npm run e2e        # headless end-to-end smoke test
npm run test:input # controls, shipyard & save/load test
npm run tour       # quick 3-view screenshot batch (scripts/tour.json)
```

`scripts/capture.js` starts `vite preview` on port 4174 by itself when nothing is listening there, so run `npm run build` first. It drives Microsoft Edge headless with the local GPU (`--use-angle=d3d11`); set `CHROME_PATH` to use another Chromium-based browser.

## 🎮 Controls

| Key | Action |
| --- | --- |
| `W` / `S` | Telegraph up / down (Reverse · Stop · Slow · Half · Full); at sea cycles Eco / Standard / Full |
| `A` / `D` | Port / starboard rudder (self-centering) |
| `Q` / `E` | Bow thruster left / right (effective at low speed) |
| `Space` | Engine stop (telegraph → stop) |
| `P` | Hand over to pilot autopilot / take the manual helm |
| `R` | Sound the horn |
| `1` `2` `3` `4` | Orbit · Bridge · Cinema · Panorama camera |
| `C` | Cycle cameras |
| `H` | Toggle photo mode (hides the HUD) |
| `B` `U` `L` `F1` | Cargo market · Shipyard & supplies · Voyage log · Help |
| `Esc` | Close panel / leave photo mode |
| Drag / wheel | Rotate orbit view / zoom |
| `1`–`3`, `Enter` | Pick an incident option, confirm / continue in dialogs |

## 🧭 The voyage loop

| Stage | Player action | Simulation |
| --- | --- | --- |
| ① Book Cargo | Open the cargo market, compare freight, estimated net profit, distance, deadline and weather risk, sign a contract | 5 generated offers, 8 cargo types, 3 risk tiers |
| ② Load Cargo | Top up fuel or upgrade if needed, press **Start Loading** | 4 cranes run full pick-and-place cycles with spreader, trolley & cables; trucks stage boxes on the apron; the ship settles as boxes land on deck |
| ③ Depart & Pilot | Press **Request Pilotage & Depart** (pays port dues) | Two tugs pull the ship off the berth; the pilot autopilot follows the buoyed channel to the sea gate; take over with WASD at any time; hitting the quay or breakwater damages the hull |
| ④ Ocean Passage | Pick engine level and time warp, resolve incidents | Weather sequence drives sky, sea state, rain, lightning and ship motion; incidents pause the passage until you choose an option |
| ⑤ Arrive & Berth | Watch the arrival banner and inbound pilotage | The destination port is generated with its own skyline, landmarks and lighting; tugs push the ship alongside |
| ⑥ Discharge & Settle | Press **Start Discharge** | Cranes unload onto shuttles that drive to yard slots; a settlement sheet lists freight, on-time bonus, incident cash flows, port dues, bunker cost, net profit and XP/rank-up; new offers refresh for the next leg |

![Voyage event](screenshots/13-event-modal.jpg)

## 🌍 Ports

| Port | Code | Landmarks | Mood | Fuel ($/t) |
| --- | --- | --- | --- | --- |
| Port of Shanghai · Yangshan | CNSHA | Oriental Pearl Tower, twisting Shanghai Tower, SWFC “bottle opener”, Jin Mao | Golden hour | 575 |
| Port of Singapore · Tuas / Pasir Panjang | SGSIN | Marina Bay Sands & SkyPark, ArtScience Museum, Singapore Flyer | Equatorial sunset | 505 |
| Port of Rotterdam · Maasvlakte II | NLRTM | Erasmus Bridge, Euromast, cube houses | Fresh morning | 560 |
| Port of Los Angeles · Long Beach | USLAX | Downtown tower cluster, palm-lined promenade, San Gabriel hills | Golden afternoon | 610 |
| Jebel Ali (Dubai) | AEDXB | Burj Khalifa, Burj Al Arab, Museum of the Future torus | Warm desert haze | 490 |
| Port of Sydney · Port Botany | AUSYD | Sydney Opera House shells, Harbour Bridge steel arch | Southern dawn | 625 |
| Port of Busan · New Port | KRPUS | Gwangan suspension bridge with colored lights, Haeundae towers | Blue hour | 565 |
| Port of Hamburg · Altenwerder | DEHAM | Elbphilharmonie, Köhlbrand cable-stayed bridge, St. Michaelis, Speicherstadt | Elbe morning mist | 590 |

## ⚙️ Systems

- **Ship**: 200 TEU / 100 slots base (Hull Capacity +40 TEU per tier, max 360 TEU), 420 t fuel tank, 11.5 t/day at 17.5 kn scaled with speed³; speeds 14.5 / 17.5 / 21.0 kn (+0.6 kn per propulsion tier); Eco Drive −8 % fuel per tier; Smart Navigation +5 % revenue per tier and softer incident losses.
- **Economy**: port dues = 2,200 + 5.2 × TEU + 0.42 × nm; on-time bonus +5 %; cancellation fee $2,500; running out of fuel triggers a $45,000 emergency bunkering and a 10-hour delay.
- **Incidents**: Tropical Storm Warning, Engine Cooling Water, Piracy Warning Area, Loose Container Lashings, Reefer Temperature Alarm, Fuel Filter Pressure, Distress Call at Sea, Favourable Current, Destination Berth Congestion — each with real consequences.
- **Progression**: 7 ranks from Third Officer to Shipping Legend; higher ranks unlock larger contracts.
- **Saving**: autosaves every 8 s while in port, in channels or at sea to `localStorage` (`pelagic-save-v2`); the title screen offers Continue Voyage.

## 🛠 Technology

| Area | File | Notes |
| --- | --- | --- |
| Sky & lighting | `src/world/sky.js` | Custom sky shader, cloud lighting, sun/moon/stars, lightning, cube camera → PMREM, sun/moon key light + fill + hemisphere, dynamic fog & exposure |
| Ocean | `src/world/ocean.js` | Radial exponential mesh, Gerstner vertex displacement, analytic normals, tileable noise detail gradients, Fresnel + cube reflections, sun specular, whitecaps, analytic wake & foam, manual fog |
| Vessel | `src/world/ship.js` | Double-sided lofted hull with three paint zones, bulbous bow, keel plate, procedural non-slip deck, deck fittings, superstructure, funnel, lifeboats, masts, radars, lights, propeller/rudder, curved hull decals, flag |
| Containers | `src/world/containers.js` | Single `InstancedMesh` pool (1700), atlas UV tiles injected via `onBeforeCompile`, per-instance tint |
| Cranes & cargo ops | `src/world/cranes.js` | Four STS cranes with timed load/unload cycles, shuttle trucks, RTGs, glows |
| Port & cities | `src/world/port.js`, `src/world/city.js` | Quay, yard, warehouses, tank farm, gate, roads, masts & light pools; breakwaters, lighthouses, buoys; eight handcrafted landmark sets plus merged procedural skylines, hills and city lights |
| FX | `src/world/effects.js`, `src/world/tugs.js` | Funnel smoke, bow spray (GPU particles), rain lines, seagulls, tugboats |
| Game | `src/game/game.js`, `src/game/data.js` | State machine, pilot controller, collision hull samples, deterministic RNG stored in state, economy, voyages, incidents, save/load |
| Audio | `src/core/audio.js` | Procedural WebAudio engine, sea/wind beds, horn, alarms, UI sounds |
| Post-processing | `src/main.js` | N8AO + UnrealBloom + OutputPass + SMAA + cinematic grade pass |
| UI | `index.html`, `src/styles.css`, `src/ui/ui.js` | Glass HUD, pipeline, gauges, canvas compass & radar, contextual action card, drawers, modals, toasts, radio subtitles |

**Quality presets** (`?q=0..3` or Settings): Low (no AO/bloom, 1024 shadows) · Medium (bloom, 2048 shadows, DPR ≤ 1.25) · High (half-res N8AO + bloom + SMAA, 2048 shadows, DPR ≤ 1.6 — default) · Ultra (full-res N8AO High + bloom + SMAA + 4096 shadows, DPR up to 2).

## 🔗 URL parameters & automation

| Param | Values | Effect |
| --- | --- | --- |
| `q` | `0`–`3` / `low…ultra` | Graphics preset |
| `autostart=1` | — | Skip title and start a new career |
| `fresh=1` | — | Clear the saved game |
| `nosave=1` | — | Disable saving |
| `cam` | `orbit` / `bridge` / `cinema` / `pano` | Initial camera |
| `photo=1` | — | Start in photo mode |
| `direct=1` | — | Bypass the post-processing composer (debug) |

`window.__app` exposes `game`, `rig`, `ui`, `audio`, `renderer`, e.g. `__app.rig.setMode('pano')`, `__app.game.acceptOffer(id)`, `__app.setPhotoMode(true)`.

## 📁 Project layout

```
├─ index.html · vite.config.js · package.json
├─ scripts/  capture.js · e2e.js · ports-tour.js · test-input.js · tour.js
├─ docs/         GitHub Pages site (built by `npm run build`, relative base + .nojekyll)
├─ public/og.jpg  social share cover
├─ screenshots/  (generated: 01–30 + ports/ postcards, JPG)
└─ src/
   ├─ main.js · styles.css
   ├─ core/    utils.js · audio.js
   ├─ textures/textures.js
   ├─ world/   sky · ocean · ship · containers · cranes · port · city · effects · tugs
   ├─ game/    data.js · game.js
   └─ ui/      ui.js
```

## 📌 Notes

- Carrier names (PELAGIC, ORIENT STAR, NORDSEE, MERIDIAN, HANSA), shippers, brands and billboards are fictional. Landmarks are stylised procedural interpretations, not survey-grade replicas.
- Fonts are bundled offline through `@fontsource` (Rajdhani, Barlow Condensed, JetBrains Mono, Inter — SIL OFL).
- This is the all-English edition. The original Chinese edition lives at [guoyunfeifeifei/pelagic-shipping](https://github.com/guoyunfeifeifei/pelagic-shipping) · [play online](https://guoyunfeifeifei.github.io/pelagic-shipping/).
- No external 3D models, image textures or audio files are used; all screenshots are real frames captured by `scripts/capture.js`.
