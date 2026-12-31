# 3D-Anatomy — Rust/WASM Interactive Human Anatomy Atlas

An ultra-detailed, layered 3D human anatomy web application built with a **Rust + WebAssembly (`wasm32-unknown-unknown`)** core engine and **Three.js WebGL2** PBR rendering.

## Phased Build Roadmap
- **Phase 1 (Live):** Complete **206-bone adult human skeletal system** (80 axial + 126 appendicular), including 198 named anatomical bone meshes from BodyParts3D + Z-Anatomy, 6 Rust-generated middle-ear auditory ossicles (left/right malleus, incus, stapes), 42 cartilages & intervertebral discs, and 28 teeth.
- **Phase 2 (Blueprint Overlay Active):** **Nervous & Vascular Systems** — arterial, venous, and peripheral/central nerve pathways layered over the skeleton.
- **Phase 3 (Planned):** **Visceral Organs** — cardiopulmonary, digestive, renal, and endocrine organ systems.
- **Phase 4 (Muscular Preview Live / Skin Planned):** **Muscular System** (159 deep + 203 superficial muscles toggleable with X-ray opacity peel) and final **Integumentary (Skin & Fascia)** envelope.

## Rust/WASM Architecture (`src/lib.rs`)
- `#![no_std]` zero-dependency Rust crate compiled to a **~10 KB** `anatomy_core.wasm` binary.
- **Procedural Cortical Bone PBR Textures:** Computes seamless 256×256 tangent-space normal maps (Haversian osteon striations + nutrient foramina micro-pitting) and periosteal roughness maps directly in WASM linear memory.
- **Exploded-View Kinematics Solver:** Computes 3D anatomical separation vectors per region and side at 60 FPS in WebAssembly.

## Build & Run Locally
```bash
# 1. Install wasm32 target (once)
rustup target add wasm32-unknown-unknown

# 2. Compile Rust -> WASM and build standalone HTML
./scripts/build.sh

# 3. Serve locally
python3 -m http.server 8080 -d dist
```

## Push to Your GitHub Repository
```bash
unzip 3D-Anatomy-Rust.zip -d 3D-Anatomy
cd 3D-Anatomy
git init
git add .
git commit -m "Phase 1: Rust/WASM 206-bone 3D human skeletal atlas"
git branch -M main
git remote add origin https://github.com/owaiskhan-ash/3D-Anatomy.git
git push -u origin main
```

## Attribution & Licensing
- **Application & Rust/WASM Code:** MIT License.
- **3D Anatomical Meshes:** Écorché (`github.com/Charleeh/ecorche`), CC BY-SA 4.0. Based on **BodyParts3D**, © The Database Center for Life Science (DBCLS), CC BY 4.0, and **Z-Anatomy** by Gauthier Kervyn, CC BY-SA 4.0.

## Phase 3: Real Medical 3D Organ Datasets (GLB Streaming)

All 13 visceral organ and brain models stream directly as medically validated open-licensed `.glb` meshes and auto-register into the live `ecorche.meshopt.glb` skeletal cavities via `createBoneAnchorEngine()` (`Box3` normalization + physiological scaling):

- **HuBMAP Human Reference Atlas (HRA) 3D Reference Object Library** (NIH Visible Human Male, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://humanatlas.io/3d-reference-library):
  - Heart (`3d-vh-m-heart.glb`, `UBERON:0000948`, DOI: `10.48539/HBM373.VSTV.568`, 17 structures)
  - Lungs & Bronchi (`3d-vh-m-lung.glb`, `UBERON:0001004`, DOI: `10.48539/HBM737.FFBT.876`, 71 structures)
  - Trachea (`3d-vh-m-trachea.glb`, `UBERON:0003126`, 3 structures)
  - Liver (`3d-vh-m-liver.glb`, `UBERON:0002107`, DOI: `10.48539/HBM677.HVRF.764`, 23 structures)
  - Spleen (`3d-vh-m-spleen.glb`, `UBERON:0002106`, 6 structures)
  - Pancreas (`3d-vh-m-pancreas.glb`, `UBERON:0001264`, 6 structures)
  - Small Intestine (`3d-vh-m-small-intestine.glb`, `UBERON:0002108`, DOI: `10.48539/HBM468.FFTJ.536`, 12 structures)
  - Large Intestine (`3d-sbu-m-large-intestine.glb`, `UBERON:0000059`, 11 structures)
  - Urinary Bladder (`3d-vh-m-urinary-bladder.glb`, `UBERON:0001255`, 8 structures)
- **BodyParts3D / Anatomography** (DBCLS, [CC BY-SA 2.1 JP](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), commit-pinned GLBs via OrganUI):
  - Stomach (`stomach.glb`, `UBERON:0000945` / `FMA:7148`)
  - Gallbladder & Biliary Ducts (`gallbladder.glb`, `UBERON:0002110` / `FMA:7202`)
  - Paired Kidneys (`kidneys.glb`, `UBERON:0002113` / `FMA:7203`, fallback HuBMAP `VH_M_Kidney_L.glb`)
  - Brain — Cerebrum, Cerebellum & Brainstem (`brain.glb`, `UBERON:0000955` / `FMA:50801`)
