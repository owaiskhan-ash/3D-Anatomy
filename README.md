# 3D-Anatomy — Pure 206-Bone Human Skeletal Atlas (Rust/WASM + Three.js)

A focused, studio-grade interactive **206-Bone Human Skeleton** web application powered by **Rust (WebAssembly)** and **Three.js 0.169.0**.

## Features
- **Complete 206 Adult Human Bones** (80 Axial + 126 Appendicular, including all 6 middle-ear auditory ossicles) from BodyParts3D / Z-Anatomy (`Charleeh/ecorche`, CC BY-SA 4.0) — all non-bone tissues removed.
- **Rust/WASM Core (`src/lib.rs`)**: Procedural 512×512 cortical bone normal & roughness maps (Haversian osteon grain + nutrient foramina) and real-time exploded-view kinematics.
- **Studio HDR PBR + Speed Optimizations**: ACES Filmic tone mapping, Adaptive GTAO, Contrast-Adaptive Sharpening (CAS), on-demand static shadows, drag-gated 18 Hz raycasting, and `Fast` / `Balanced` / `Ultra` graphics modes.
- **Exclusive Focus / Isolate & Full Viewport Panning**: Isolate any single bone (`Esc` / `Show All` to restore), pan freely (`Pan` button, Right-drag, Hold Space, Arrow keys), and switch between `Studio PBR`, `X-Ray`, `Regions`, and `Wireframe` modes.

## Build
```bash
bash scripts/build.sh
```
