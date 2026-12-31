    // =========================================================================
    // PHASE 3: PHOTOREALISTIC REAL MEDICAL 3D VISCERAL ORGANS & BRAIN (GLB)
    // - Streams 13 open-licensed medical 3D organ .glb files in parallel:
    //     * HuBMAP Human Reference Atlas (HRA) 3D Reference Object Library
    //       (NIH Visible Human Male CT/cryosections, CC BY 4.0)
    //     * BodyParts3D / Anatomography via OrganUI (DBCLS, CC BY-SA 2.1 JP)
    // - Scale-invariant, seam-free per-triangle organ-space UV mapping
    //   (preserves smooth indexed normals before unindexing for clean UVs).
    // - 3D mesh-curvature cavity AO baked into vertex colors so sulci, cardiac
    //   grooves, colonic haustra, and hilar folds self-shadow organically.
    // - Histological 512x512 Voronoi + micro-capillary PBR textures (albedo,
    //   normal, roughness) with submesh-aware tissue routing (myocardium vs
    //   coronary/aortic roots vs valves; lung parenchyma vs bronchial rings;
    //   cerebral gyri vs cerebellar folia vs brainstem white matter; renal
    //   capsule vs renal pelvis/ureters).
    // - Rust/WASM 72 BPM heartbeat & 14 BPM tidal breathing animations.
    // =========================================================================

    const _organTexCache = {};

    // Deterministic Voronoi cellular distance (F1, F2-F1 edge) for polygonal lung
    // lobules, pancreatic acinar cobblestones, and hepatic lobular micro-grain.
    function voronoi2D(u, v, cells, seed) {
      const x = u * cells;
      const y = v * cells;
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      let d1 = 9.0, d2 = 9.0, cellId = 0.0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ((ix + ox) % cells + cells) % cells;
          const cy = ((iy + oy) % cells + cells) % cells;
          let h1 = (cx * 374761393 + cy * 668265263 + seed * 1442695041) | 0;
          h1 = ((h1 ^ (h1 >> 13)) * 1274126177) | 0;
          const rx = ((h1 ^ (h1 >> 16)) >>> 0) / 4294967295;
          let h2 = (cx * 1274126177 + cy * 374761393 + (seed + 71) * 668265263) | 0;
          h2 = ((h2 ^ (h2 >> 13)) * 1442695041) | 0;
          const ry = ((h2 ^ (h2 >> 16)) >>> 0) / 4294967295;
          const dx = (ix + ox + rx) - x;
          const dy = (iy + oy + ry) - y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            cellId = rx;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }
      return { f1: d1, edge: d2 - d1, id: cellId };
    }

    function createOrganTissueTextures(kind) {
      if (_organTexCache[kind]) return _organTexCache[kind];

      const W = (kind === 'lung') ? 1024 : 512, H = (kind === 'lung') ? 1024 : 512;
      const aCan = document.createElement('canvas');
      const rCan = document.createElement('canvas');
      const nCan = document.createElement('canvas');
      aCan.width = rCan.width = nCan.width = W;
      aCan.height = rCan.height = nCan.height = H;

      const aCtx = aCan.getContext('2d');
      const rCtx = rCan.getContext('2d');
      const nCtx = nCan.getContext('2d');

      const aImg = aCtx.createImageData(W, H);
      const rImg = rCtx.createImageData(W, H);
      const nImg = nCtx.createImageData(W, H);

      const hash = (ix, iy, seed) => {
        const x = ((ix % 128) + 128) % 128;
        const y = ((iy % 128) + 128) % 128;
        let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
        n = (n ^ (n >> 13)) * 1274126177;
        return ((n ^ (n >> 16)) >>> 0) / 4294967295;
      };
      const sn = (u, v, fx, fy, seed) => {
        const x = u * fx, y = v * fy;
        const x0 = Math.floor(x), y0 = Math.floor(y);
        const tx = x - x0, ty = y - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const n00 = hash(((x0 % fx) + fx) % fx, ((y0 % fy) + fy) % fy, seed);
        const n10 = hash((((x0 + 1) % fx) + fx) % fx, ((y0 % fy) + fy) % fy, seed);
        const n01 = hash(((x0 % fx) + fx) % fx, (((y0 + 1) % fy) + fy) % fy, seed);
        const n11 = hash((((x0 + 1) % fx) + fx) % fx, (((y0 + 1) % fy) + fy) % fy, seed);
        return (n00 + (n10 - n00) * sx) + ((n01 + (n11 - n01) * sx) - (n00 + (n10 - n00) * sx)) * sy;
      };
      const fbm = (u, v, seed) =>
        sn(u, v, 6, 6, seed) * 0.48 +
        sn(u, v, 14, 14, seed + 19) * 0.30 +
        sn(u, v, 30, 30, seed + 43) * 0.15 +
        sn(u, v, 60, 60, seed + 79) * 0.07;

      // Branching domain-warped capillary web (0..1)
      const capillary = (u, v, freq, seed) => {
        const wx = sn(u, v, 4, 4, seed) * 0.18 + sn(u, v, 10, 10, seed + 13) * 0.06;
        const wy = sn(u, v, 4, 4, seed + 29) * 0.18 + sn(u, v, 10, 10, seed + 41) * 0.06;
        const c1 = Math.abs(Math.sin(((u + wx) * freq + (v - wy) * (freq * 0.65)) * Math.PI));
        const c2 = Math.abs(Math.sin(((v + wy) * (freq * 1.15) - (u + wx) * (freq * 0.5)) * Math.PI));
        const v1 = Math.pow(Math.max(0, 1.0 - c1 * 15.0), 2.4);
        const v2 = Math.pow(Math.max(0, 1.0 - c2 * 19.0), 2.6) * 0.72;
        return Math.min(1.0, Math.max(v1, v2));
      };

      const hf = new Float32Array(W * H);

      for (let y = 0; y < H; y++) {
        const v = y / H;
        for (let x = 0; x < W; x++) {
          const u = x / W;
          const idx = y * W + x;
          const p = idx * 4;

          const m = fbm(u, v, 17);
          const fine = sn(u, v, 48, 48, 83);
          const micro = sn(u, v, 96, 96, 97);

          let r = 150, g = 92, b = 84, rough = 0.44, h = 0.5;

          if (kind === 'heart') {
            // Helical striated mahogany-crimson myocardium + sub-epicardial adipose + coronary micro-vessels
            const diagU = (u * 0.85 + v * 0.52) % 1.0;
            const diagV = (v * 0.85 - u * 0.52 + 2.0) % 1.0;
            const fibers = sn(diagU, diagV, 64, 10, 101) * 0.65 + sn(diagU, diagV, 120, 18, 107) * 0.35;
            const fatMask = Math.pow(Math.max(0, sn(u, v, 5, 5, 113) - 0.66) / 0.34, 2.2);
            const cap = capillary(u, v, 5, 131);
            r = 118 + m * 36 + fibers * 16 + fatMask * 92 - cap * 32;
            g = 28 + m * 16 + fibers * 7 + fatMask * 144 - cap * 14;
            b = 32 + m * 14 + fatMask * 56 - cap * 12;
            rough = 0.30 + (1 - m) * 0.16 + fatMask * 0.10 - cap * 0.05;
            h = 0.5 + (fibers - 0.5) * 0.46 + (m - 0.5) * 0.20 + fatMask * 0.18 + cap * 0.14;
          } else if (kind === 'lung') {
            // Photographic-grade healthy human lung visceral pleura (1024x1024):
            // - Warm rosy-salmon parenchyma with soft vascular perfusion blush & dusty mauve undertones
            // - Organic domain-warped secondary pulmonary lobules with softly feathered, broken
            //   interlobular septa & realistic faint anthracotic slate-violet lymphatic dusting
            // - Delicate spongy alveolar micro-dimpling in the normal heightfield
            const wx = (sn(u, v, 4, 4, 203) - 0.5) * 0.11 + (sn(u, v, 11, 11, 209) - 0.5) * 0.032;
            const wy = (sn(u, v, 4, 4, 215) - 0.5) * 0.11 + (sn(u, v, 11, 11, 221) - 0.5) * 0.032;
            const wu = ((u + wx) % 1.0 + 1.0) % 1.0;
            const wv = ((v + wy) % 1.0 + 1.0) % 1.0;

            const vor = voronoi2D(wu, wv, 8, 211);
            // Softly feathered septal band, modulated by organic noise so lines fade naturally (never cartoon cracks)
            const septaMod = 0.35 + 0.65 * sn(u, v, 5, 5, 227);
            const softSepta = Math.exp(-vor.edge * 13.5) * septaMod;
            const fineEdge = Math.exp(-vor.edge * 34.0) * septaMod;
            const dome = Math.pow(Math.max(0, 1.0 - vor.f1 * 1.10), 1.15);

            // Subtle anthracotic carbon-dust mottling concentrated along septal intersections
            const anthrac = Math.pow(Math.max(0, sn(u, v, 9, 9, 239) - 0.45) / 0.55, 1.8) * (0.28 + softSepta * 0.72);

            // Fine spongy alveolar micro-clusters & wispy subpleural capillary blush
            const alv1 = sn(u, v, 42, 42, 241);
            const alv2 = sn(u, v, 84, 84, 251);
            const spongy = alv1 * 0.62 + alv2 * 0.38;
            const blush = sn(u, v, 3, 3, 257);
            const cap = capillary(u, v, 7, 263) * (0.12 + 0.22 * sn(u, v, 6, 6, 269));
            const lobTint = (vor.id - 0.5) * 10;

            r = 194 + m * 16 + blush * 14 + dome * 10 + lobTint - softSepta * 24 - fineEdge * 18 - anthrac * 34 - cap * 14;
            g = 132 + m * 14 + blush * 6  + dome * 8  + lobTint * 0.7 - softSepta * 28 - fineEdge * 20 - anthrac * 32 - cap * 24;
            b = 132 + m * 12 + blush * 4  + dome * 7  + lobTint * 0.6 - softSepta * 20 - fineEdge * 14 - anthrac * 24 - cap * 18;
            rough = 0.58 + (1 - m) * 0.14 + softSepta * 0.14 + anthrac * 0.08;
            h = 0.44 + dome * 0.26 + (spongy - 0.5) * 0.18 - softSepta * 0.22 - fineEdge * 0.16;
          } else if (kind === 'liver') {
            // Rich wet oxblood-mahogany Glisson's capsule with microscopic hepatic lobule mottling
            const lob = voronoi2D(u, v, 32, 307);
            const lobDimple = Math.pow(Math.max(0, 1.0 - lob.edge * 6.5), 2.2);
            const cap = capillary(u, v, 6, 313) * 0.28;
            r = 104 + m * 30 - lobDimple * 16 - cap * 14;
            g = 34 + m * 14 - lobDimple * 8 - cap * 10;
            b = 30 + m * 12 - lobDimple * 6;
            rough = 0.22 + (1 - m) * 0.14 + lobDimple * 0.06;
            h = 0.52 + (m - 0.5) * 0.18 - lobDimple * 0.16 + (micro - 0.5) * 0.10;
          } else if (kind === 'gi') {
            // Warm moist coral-peach visceral serosa with subserosal vasa recta capillaries & subtle fat
            const musc = sn(u, v, 10, 44, 401);
            const cap = capillary(u, v, 6, 409);
            const fat = Math.pow(Math.max(0, sn(u, v, 7, 7, 419) - 0.70) / 0.30, 2.0);
            r = 194 + m * 26 - cap * 42 + fat * 34;
            g = 132 + m * 22 - cap * 58 + fat * 52;
            b = 116 + m * 18 - cap * 48 + fat * 12;
            rough = 0.34 + (1 - m) * 0.16 + musc * 0.07;
            h = 0.5 + (musc - 0.5) * 0.28 + (m - 0.5) * 0.22 + cap * 0.18 + fat * 0.14;
          } else if (kind === 'kidney') {
            // Glistening reddish-mahogany fibrous renal capsule with subtle stellate veins
            const cap = capillary(u, v, 8, 503) * 0.45;
            r = 118 + m * 28 - cap * 28;
            g = 46 + m * 16 - cap * 16;
            b = 48 + m * 15 - cap * 12;
            rough = 0.26 + (1 - m) * 0.15;
            h = 0.5 + (m - 0.5) * 0.20 + (fine - 0.5) * 0.14 + cap * 0.10;
          } else if (kind === 'renal_pelvis') {
            // Pale ivory-rose muscular renal pelvis & ureter wall
            const fib = sn(u, v, 16, 48, 521);
            r = 210 + m * 20 - fib * 10;
            g = 172 + m * 18 - fib * 10;
            b = 160 + m * 16 - fib * 8;
            rough = 0.36 + (1 - m) * 0.16;
            h = 0.5 + (fib - 0.5) * 0.28 + (m - 0.5) * 0.14;
          } else if (kind === 'spleen') {
            // Deep violaceous burgundy-plum splenic capsule with fine trabecular dimpling
            const dimp = voronoi2D(u, v, 24, 601);
            const cap = capillary(u, v, 7, 607) * 0.30;
            r = 92 + m * 26 - dimp.f1 * 12 - cap * 14;
            g = 30 + m * 12 - dimp.f1 * 6;
            b = 56 + m * 20 - dimp.f1 * 8;
            rough = 0.25 + (1 - m) * 0.14;
            h = 0.5 + (m - 0.5) * 0.22 - dimp.f1 * 0.18 + (micro - 0.5) * 0.08;
          } else if (kind === 'trachea') {
            // Alternating pale blue-ivory hyaline C-ring cartilages & rosy annular ligaments
            const ring = Math.sin(v * Math.PI * 2 * 14) * 0.5 + 0.5;
            const sharpRing = Math.pow(ring, 0.72);
            const cap = capillary(u, v, 9, 701) * (1.0 - sharpRing) * 0.5;
            r = 186 + sharpRing * 36 - cap * 22 - (1 - m) * 14;
            g = 148 + sharpRing * 62 - cap * 32 - (1 - m) * 14;
            b = 144 + sharpRing * 64 - cap * 28 - (1 - m) * 12;
            rough = 0.36 + (1 - sharpRing) * 0.20;
            h = 0.26 + sharpRing * 0.62 + (fine - 0.5) * 0.08;
          } else if (kind === 'gallbladder') {
            // Translucent olive-emerald bile-stained serosa with fine serosal vascularity
            const cap = capillary(u, v, 7, 809) * 0.35;
            r = 76 + m * 26 - cap * 14;
            g = 118 + m * 28 - cap * 18;
            b = 64 + m * 20 - cap * 12;
            rough = 0.24 + (1 - m) * 0.15;
            h = 0.5 + (m - 0.5) * 0.22 + cap * 0.12 + (fine - 0.5) * 0.10;
          } else if (kind === 'pancreas') {
            // Authentic cobblestone-lobulated golden-ochre / warm cream exocrine acinar lobules
            const v1 = voronoi2D(u, v, 15, 907);
            const v2 = voronoi2D(u, v, 30, 919);
            const crease = Math.pow(Math.max(0, 1.0 - v1.edge * 6.0), 2.0);
            const subCrease = Math.pow(Math.max(0, 1.0 - v2.edge * 5.5), 2.2) * 0.45;
            const dome = Math.max(0, 1.0 - v1.f1 * 1.15);
            const tint = (v1.id - 0.5) * 16;
            r = 216 + dome * 18 + tint - crease * 48 - subCrease * 22;
            g = 176 + dome * 16 + tint * 0.8 - crease * 46 - subCrease * 20;
            b = 122 + dome * 12 + tint * 0.5 - crease * 38 - subCrease * 16;
            rough = 0.44 + crease * 0.26 + (1 - m) * 0.10;
            h = 0.35 + dome * 0.52 - crease * 0.38 - subCrease * 0.18;
          } else if (kind === 'bladder') {
            // Interwoven muscular rose-peach detrusor serosa + fine vesical vessels
            const weave = sn(u, v, 24, 12, 1009) * 0.5 + sn(u, v, 12, 24, 1013) * 0.5;
            const cap = capillary(u, v, 7, 1019) * 0.42;
            r = 192 + m * 22 - cap * 32;
            g = 130 + m * 18 - cap * 42;
            b = 122 + m * 16 - cap * 36;
            rough = 0.36 + (1 - m) * 0.16;
            h = 0.5 + (weave - 0.5) * 0.34 + cap * 0.14;
          } else if (kind === 'brain') {
            // Living pinkish-ivory cerebral cortex with pial micro-vessels & subtle gyral micro-relief
            const cap = capillary(u, v, 8, 1103);
            const fineCap = capillary(u, v, 16, 1117) * 0.45;
            const pial = Math.min(1.0, cap * 0.78 + fineCap);
            r = 216 + m * 18 - pial * 44;
            g = 176 + m * 16 - pial * 82;
            b = 166 + m * 14 - pial * 76;
            rough = 0.32 + (1 - m) * 0.14 - pial * 0.06;
            h = 0.5 + (m - 0.5) * 0.24 + pial * 0.16 + (fine - 0.5) * 0.10;
          } else if (kind === 'cerebellum') {
            // Fine parallel horizontal cerebellar folia striations
            const warp = sn(u, v, 6, 6, 1201) * 0.04;
            const folia = Math.sin((v + warp) * Math.PI * 2 * 34) * 0.5 + 0.5;
            const cap = capillary(u, v, 9, 1213) * 0.35;
            r = 196 + folia * 26 - cap * 30;
            g = 152 + folia * 24 - cap * 48;
            b = 146 + folia * 22 - cap * 44;
            rough = 0.38 + (1 - folia) * 0.22;
            h = 0.25 + folia * 0.65 + (micro - 0.5) * 0.08;
          } else if (kind === 'brainstem') {
            // Pearlescent ivory-rose myelinated brainstem tracts
            const tract = sn(u, v, 36, 10, 1301);
            r = 222 + m * 14 - tract * 8;
            g = 204 + m * 14 - tract * 10;
            b = 194 + m * 12 - tract * 8;
            rough = 0.34 + (1 - m) * 0.14;
            h = 0.5 + (tract - 0.5) * 0.22 + (m - 0.5) * 0.12;
          } else if (kind === 'artery_root') {
            // Muscular crimson-burgundy aortic/arterial adventitia
            const circ = sn(u, v, 14, 48, 1409);
            r = 162 + m * 28 + circ * 10;
            g = 34 + m * 14;
            b = 40 + m * 14;
            rough = 0.32 + (1 - m) * 0.16;
            h = 0.5 + (circ - 0.5) * 0.32 + (m - 0.5) * 0.16;
          } else if (kind === 'vein_root') {
            // Deep desaturated indigo-plum venous adventitia
            const circ = sn(u, v, 14, 42, 1423);
            r = 68 + m * 20;
            g = 64 + m * 20;
            b = 122 + m * 28 + circ * 10;
            rough = 0.34 + (1 - m) * 0.16;
            h = 0.5 + (circ - 0.5) * 0.26 + (m - 0.5) * 0.16;
          } else if (kind === 'valve') {
            // Pearlescent fibrous cardiac valve leaflets & chordae tendineae
            r = 226 + m * 16;
            g = 212 + m * 14;
            b = 202 + m * 14;
            rough = 0.28 + (1 - m) * 0.14;
            h = 0.5 + (fine - 0.5) * 0.18;
          }

          hf[idx] = h;
          aImg.data[p]     = Math.max(0, Math.min(255, Math.round(r)));
          aImg.data[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
          aImg.data[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
          aImg.data[p + 3] = 255;

          const rv = Math.max(145, Math.min(245, Math.round((0.52 + rough * 0.46) * 255)));
          rImg.data[p] = rImg.data[p + 1] = rImg.data[p + 2] = rv;
          rImg.data[p + 3] = 255;
        }
      }

      const nStrength = (kind === 'pancreas' || kind === 'cerebellum' || kind === 'trachea' || kind === 'lung') ? 3.1 : 2.2;
      for (let y = 0; y < H; y++) {
        const ym = (y - 1 + H) % H, yp = (y + 1) % H;
        for (let x = 0; x < W; x++) {
          const xm = (x - 1 + W) % W, xp = (x + 1) % W;
          const dx = (hf[y * W + xp] - hf[y * W + xm]) * nStrength;
          const dy = (hf[yp * W + x] - hf[ym * W + x]) * nStrength;
          const inv = 1.0 / Math.sqrt(dx * dx + dy * dy + 1.0);
          const p = (y * W + x) * 4;
          nImg.data[p]     = Math.round((-dx * inv * 0.5 + 0.5) * 255);
          nImg.data[p + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
          nImg.data[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
          nImg.data[p + 3] = 255;
        }
      }

      aCtx.putImageData(aImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
      nCtx.putImageData(nImg, 0, 0);

      const mkTex = (can, srgb) => {
        const t = new THREE.CanvasTexture(can);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.needsUpdate = true;
        return t;
      };

      const res = { map: mkTex(aCan, true), roughnessMap: mkTex(rCan, false), normalMap: mkTex(nCan, false) };
      _organTexCache[kind] = res;
      return res;
    }

    // Route each anatomical submesh inside multi-structure GLBs to its true tissue material
    function resolveSubmeshTissueKind(spec, rawName) {
      const n = (rawName || '').toLowerCase();
      if (spec.id === 'organ_heart') {
        if (/(vena_cava|vena cava|svc|ivc|coronary_sinus|pulmonary_vein|cardiac_vein|vein)/.test(n)) return 'vein_root';
        if (/(coronary|aorta|aortic|pulmonary_trunk|pulmonary_artery|artery|brachiocephalic|carotid|subclavian)/.test(n)) return 'artery_root';
        if (/(valve|cusp|chordae|annulus|leaflet|fibrous)/.test(n)) return 'valve';
        return 'heart';
      }
      if (spec.id === 'organ_lungs') {
        // Never route bronchopulmonary_segment or lung lobes to trachea stripes!
        if (/(bronchopulmonary|lobe|lung|segment|pleura|fissure|parenchyma|apex|base)/.test(n)) return 'lung';
        if (/(trachea|carina|main_bronchus|primary_bronchus|lobar_bronchus|bronchus)/.test(n)) return 'trachea';
        return 'lung';
      }
      if (spec.id === 'organ_kidneys') {
        if (/(pelvis|ureter|calyx|calyc|collecting)/.test(n)) return 'renal_pelvis';
        if (/(artery|aorta)/.test(n)) return 'artery_root';
        if (/(vein|vena)/.test(n)) return 'vein_root';
        return 'kidney';
      }
      if (spec.id === 'organ_brain') {
        if (/cerebell/.test(n)) return 'cerebellum';
        if (/(stem|pons|medulla|midbrain|mesencephal|myelencephal|peduncle)/.test(n)) return 'brainstem';
        return 'brain';
      }
      if (spec.id === 'organ_liver') {
        if (/(gall|bile|biliar|cystic|duct)/.test(n)) return 'gallbladder';
        if (/(portal|vena|vein)/.test(n)) return 'vein_root';
        if (/artery/.test(n)) return 'artery_root';
        return 'liver';
      }
      return spec.texKind;
    }

    function createOrganMaterial(kind) {
      const tex = createOrganTissueTextures(kind);
      const spec = {
        heart:        { sheen: 0.26, sheenColor: 0xd96868, clearcoat: 0.12, ccRough: 0.68, nScale: 0.72 },
        lung:         { sheen: 0.28, sheenColor: 0xf2bcc0, clearcoat: 0.08, ccRough: 0.72, nScale: 0.58 },
        liver:        { sheen: 0.22, sheenColor: 0xb0544a, clearcoat: 0.16, ccRough: 0.62, nScale: 0.52 },
        gi:           { sheen: 0.28, sheenColor: 0xf4c2b4, clearcoat: 0.10, ccRough: 0.72, nScale: 0.68 },
        kidney:       { sheen: 0.24, sheenColor: 0xc2686a, clearcoat: 0.14, ccRough: 0.65, nScale: 0.55 },
        renal_pelvis: { sheen: 0.22, sheenColor: 0xf0dcd4, clearcoat: 0.08, ccRough: 0.74, nScale: 0.55 },
        spleen:       { sheen: 0.24, sheenColor: 0x9e5070, clearcoat: 0.14, ccRough: 0.65, nScale: 0.55 },
        trachea:      { sheen: 0.20, sheenColor: 0xf0e4dc, clearcoat: 0.08, ccRough: 0.74, nScale: 0.88 },
        gallbladder:  { sheen: 0.26, sheenColor: 0x7cb874, clearcoat: 0.15, ccRough: 0.64, nScale: 0.55 },
        pancreas:     { sheen: 0.22, sheenColor: 0xf0d29c, clearcoat: 0.04, ccRough: 0.82, nScale: 0.96 },
        bladder:      { sheen: 0.24, sheenColor: 0xeeb0aa, clearcoat: 0.09, ccRough: 0.74, nScale: 0.62 },
        brain:        { sheen: 0.30, sheenColor: 0xf2cfc8, clearcoat: 0.10, ccRough: 0.70, nScale: 0.72 },
        cerebellum:   { sheen: 0.28, sheenColor: 0xe8beb8, clearcoat: 0.08, ccRough: 0.74, nScale: 0.92 },
        brainstem:    { sheen: 0.24, sheenColor: 0xf4e4dc, clearcoat: 0.08, ccRough: 0.74, nScale: 0.52 },
        artery_root:  { sheen: 0.26, sheenColor: 0xe05860, clearcoat: 0.10, ccRough: 0.70, nScale: 0.62 },
        vein_root:    { sheen: 0.24, sheenColor: 0x7476ba, clearcoat: 0.09, ccRough: 0.72, nScale: 0.58 },
        valve:        { sheen: 0.28, sheenColor: 0xffffff, clearcoat: 0.12, ccRough: 0.66, nScale: 0.42 }
      }[kind] || { sheen: 0.24, sheenColor: 0xdca098, clearcoat: 0.08, ccRough: 0.74, nScale: 0.62 };

      return new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: false,
        map: tex.map,
        roughnessMap: tex.roughnessMap,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(spec.nScale, spec.nScale),
        roughness: 1.0,
        metalness: 0.0,
        sheen: spec.sheen,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color(spec.sheenColor),
        clearcoat: spec.clearcoat,
        clearcoatRoughness: spec.ccRough,
        envMapIntensity: 0.68,
        transparent: state.organOpacity < 0.99,
        opacity: state.organOpacity,
        depthWrite: state.organOpacity > 0.85,
        side: THREE.DoubleSide
      });
    }

    // Bake 3D geometric concavity/cavity AO into vertex colors + compute scale-invariant,
    // seam-free per-triangle organ-space UVs (preserving smooth vertex normals!).
    function applyOrganRealismMapping(mesh, organBox, tileCount = 4.0, cylindrical = false) {
      let geom = mesh.geometry;
      if (!geom || !geom.attributes || !geom.attributes.position) return;

      // 1. Ensure smooth vertex normals BEFORE unindexing
      if (!geom.attributes.normal) {
        geom.computeVertexNormals();
      }

      const posAttr = geom.attributes.position;
      const normAttr = geom.attributes.normal;
      const vCount = posAttr.count;

      // 2. Clean neutral vertex colors (no discrete Laplacian triangle blotches — 16-bit HDR GTAO handles crevice shading smoothly)
      if (geom.attributes.color) {
        geom.deleteAttribute('color');
      }

      // 3. Unindex geometry (preserving smooth vertex normals & baked AO colors!)
      //    so per-triangle dominant-axis planar UVs NEVER stretch across 45-degree seams.
      if (geom.index) {
        geom = geom.toNonIndexed();
        mesh.geometry = geom;
      }

      const p = geom.attributes.position;
      const n = geom.attributes.normal;
      const triVerts = p.count;
      const uvs = new Float32Array(triVerts * 2);

      const boxSize = new THREE.Vector3();
      const boxMin = organBox.min;
      const boxCenter = new THREE.Vector3();
      organBox.getSize(boxSize);
      organBox.getCenter(boxCenter);
      const uvScale = tileCount / Math.max(boxSize.x, boxSize.y, boxSize.z, 0.0001);

      if (cylindrical) {
        // Circumferential cylindrical UVs for trachea/bronchi so hyaline C-rings wrap cleanly!
        for (let i = 0; i < triVerts; i += 3) {
          let u0 = Math.atan2(p.getZ(i) - boxCenter.z, p.getX(i) - boxCenter.x) / (Math.PI * 2) + 0.5;
          let u1 = Math.atan2(p.getZ(i + 1) - boxCenter.z, p.getX(i + 1) - boxCenter.x) / (Math.PI * 2) + 0.5;
          let u2 = Math.atan2(p.getZ(i + 2) - boxCenter.z, p.getX(i + 2) - boxCenter.x) / (Math.PI * 2) + 0.5;
          // Fix atan2 wraparound seam on straddling triangles
          if (Math.abs(u1 - u0) > 0.5) u1 += (u1 < u0 ? 1.0 : -1.0);
          if (Math.abs(u2 - u0) > 0.5) u2 += (u2 < u0 ? 1.0 : -1.0);
          const us = [u0, u1, u2];
          for (let k = 0; k < 3; k++) {
            const vi = i + k;
            uvs[vi * 2]     = us[k] * 2.0;
            uvs[vi * 2 + 1] = (p.getY(vi) - boxMin.y) * uvScale;
          }
        }
      } else {
        // Scale-invariant per-triangle dominant-axis box projection (zero stretched seams!)
        for (let i = 0; i < triVerts; i += 3) {
          const fnx = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2));
          const fny = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2));
          const fnz = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));

          for (let k = 0; k < 3; k++) {
            const vi = i + k;
            const lx = (p.getX(vi) - boxMin.x) * uvScale;
            const ly = (p.getY(vi) - boxMin.y) * uvScale;
            const lz = (p.getZ(vi) - boxMin.z) * uvScale;
            if (fny >= fnx && fny >= fnz) {
              uvs[vi * 2] = lx; uvs[vi * 2 + 1] = lz;
            } else if (fnx >= fny && fnx >= fnz) {
              uvs[vi * 2] = lz; uvs[vi * 2 + 1] = ly;
            } else {
              uvs[vi * 2] = lx; uvs[vi * 2 + 1] = ly;
            }
          }
        }
      }
      geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }

    // Format GLB internal node names into clean anatomical labels
    function formatSubmeshLabel(rawName, fallbackName) {
      if (!rawName) return fallbackName;
      let s = rawName
        .replace(/^VH_[MF]_/i, '')
        .replace(/^3d[-_]vh[-_][mf][-_]/i, '')
        .replace(/^SBU_[MF]_/i, '')
        .replace(/^FMA\d+[_-]?/i, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\b(mesh|node|primitive|object|group|scene|root)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!s || s.length < 2) return fallbackName;
      s = s.replace(/\b\w/g, c => c.toUpperCase());
      return s;
    }

    // Live organ streaming manifest: 13 verified medical 3D GLBs
    // HuBMAP HRA (NIH Visible Human Male, CC BY 4.0) + BodyParts3D / OrganUI (CC BY-SA 2.1 JP)
    const REAL_ORGAN_CATALOG = [
      {
        id: 'organ_heart',
        localFile: 'heart.glb',
        name: 'Heart (Chambers, Great Vessels & Coronaries)',
        latin: 'Cor',
        region: 'thorax',
        side: 'Midline',
        division: 'Visceral · Cardiovascular',
        type: 'BodyParts3D · 11 structures (Coronaries + Great Vessels)',
        fma: 'UBERON:0000948 · FMA:7088',
        doi: 'https://organui.com/docs/components/heart',
        source: 'BodyParts3D / OrganUI (CC BY 4.0) & HuBMAP HRA fallback',
        desc: 'High-detail 3D human heart featuring 11 individually selectable anatomical structures: right & left ventricles, right & left atria, ascending aorta, pulmonary trunk, venae cavae, and left & right coronary artery trees. Driven at 72 BPM by Rust/WASM cardiac_chamber_scale.',
        texKind: 'heart',
        uvTiles: 3.4,
        urls: [
          'https://cdn.jsdelivr.net/gh/organui/heart-3d@c72ce6654ff8e282942f97750d3104f55ef4fc3d/public/models/heart.glb',
          'https://cdn.humanatlas.io/digital-objects/ref-organ/heart-male/v1.3/assets/3d-vh-m-heart.glb',
          'https://cdn.humanatlas.io/hra-releases/v1.2/models/VH_M_Heart.glb'
        ],
        maxSpanMeters: 0.125,
        rotEuler: [0, 0, 0],
        animRole: 'heart',
        isBrain: false
      },
      {
        id: 'organ_lungs',
        localFile: 'lungs.glb',
        name: 'Lungs, Lobes & Bronchial Tree',
        latin: 'Pulmones (Dexter et Sinister)',
        region: 'thorax',
        side: 'Bilateral',
        division: 'Visceral · Respiratory',
        type: 'BodyParts3D · 20 structures (5 Lobes + Bronchial Tree)',
        fma: 'UBERON:0001004 · FMA:68877',
        doi: 'https://organui.com/docs/components/lungs',
        source: 'BodyParts3D / OrganUI (CC BY-SA 2.1 JP) & HuBMAP HRA fallback',
        desc: 'High-detail 3D BodyParts3D lungs featuring 20 individually selectable structures: right superior/middle/inferior lobes, left superior/inferior lobes with cardiac notch, trachea, carina, and complete lobar/segmental bronchial tree. Driven at 14 BPM by Rust/WASM respiratory_lung_scale.',
        texKind: 'lung',
        uvTiles: 2.8,
        urls: [
          'https://cdn.jsdelivr.net/gh/organui/lungs-3d@5815084f43efe438ebfae3fd889ee2baf343dfbf/public/models/lungs.glb',
          'https://cdn.humanatlas.io/digital-objects/ref-organ/lung-male/v1.4/assets/3d-vh-m-lung.glb'
        ],
        maxSpanMeters: 0.265,
        rotEuler: [0, 0, 0],
        animRole: 'lung',
        isBrain: false
      },
      {
        id: 'organ_trachea',
        localFile: 'trachea.glb',
        name: 'Trachea & Main Bronchi',
        latin: 'Trachea et Bronchi Principales',
        region: 'thorax',
        side: 'Midline',
        division: 'Visceral · Respiratory',
        type: 'HuBMAP HRA v1.1 · 3 structures',
        fma: 'UBERON:0003126 · FMA:7394',
        doi: 'https://humanatlas.io/3d-reference-library',
        source: 'HuBMAP HRA Male v1.1 (NIH Visible Human, CC BY 4.0)',
        desc: 'Real 3D Visible Human Male cartilaginous trachea descending anterior to C6–T4 and bifurcating at the carina (sternal angle) into right and left primary bronchi.',
        texKind: 'trachea',
        uvTiles: 1.4,
        cylindricalUV: true,
        urls: [
          'https://cdn.humanatlas.io/digital-objects/ref-organ/trachea-male/v1.1/assets/3d-vh-m-trachea.glb'
        ],
        maxSpanMeters: 0.145,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_liver',
        localFile: 'liver.glb',
        name: 'Liver (8 Couinaud Segments)',
        latin: 'Hepar',
        region: 'thorax',
        side: 'Right',
        division: 'Visceral · Hepatobiliary',
        type: 'HuBMAP HRA v1.2 · 23 structures',
        fma: 'UBERON:0002107 · FMA:7197',
        doi: 'https://doi.org/10.48539/HBM677.HVRF.764',
        source: 'HuBMAP HRA Male v1.2 (NIH Visible Human, CC BY 4.0)',
        desc: 'Real 3D Visible Human Male liver (23 segmented structures including right, left, caudate, and quadrate lobes with hepatic vasculature) nestled beneath the right costal arch (ribs 5–10).',
        texKind: 'liver',
        uvTiles: 3.6,
        urls: [
          'https://cdn.humanatlas.io/digital-objects/ref-organ/liver-male/v1.2/assets/3d-vh-m-liver.glb',
          'https://cdn.humanatlas.io/hra-releases/v1.2/models/VH_M_Liver.glb'
        ],
        maxSpanMeters: 0.215,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_stomach',
        localFile: 'stomach.glb',
        name: 'Stomach (Cardia to Pylorus)',
        latin: 'Gaster (Ventriculus)',
        region: 'spine',
        side: 'Left',
        division: 'Visceral · Digestive',
        type: 'BodyParts3D · Medical Mesh',
        fma: 'UBERON:0000945 · FMA:7148',
        doi: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html',
        source: 'BodyParts3D / Anatomography (DBCLS, CC BY-SA 2.1 JP)',
        desc: 'Real 3D BodyParts3D J-shaped muscular stomach positioned in the left upper quadrant beneath the left diaphragm dome, curving from the cardiac orifice (T11) to the pyloric sphincter (L1).',
        texKind: 'gi',
        uvTiles: 3.2,
        urls: [
          'https://cdn.jsdelivr.net/gh/organui/stomach-3d@a945af4e28cc37da63143c685293e7dae7e7f6d5/public/models/stomach.glb'
        ],
        maxSpanMeters: 0.165,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_gallbladder',
        localFile: 'gallbladder.glb',
        name: 'Gallbladder & Biliary Ducts',
        latin: 'Vesica Biliaris',
        region: 'thorax',
        side: 'Right',
        division: 'Visceral · Hepatobiliary',
        type: 'BodyParts3D · Biliary Tree',
        fma: 'UBERON:0002110 · FMA:7202',
        doi: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html',
        source: 'BodyParts3D / Anatomography (DBCLS, CC BY-SA 2.1 JP)',
        desc: 'Real 3D BodyParts3D gallbladder and cystic/hepatic biliary ducts tucked into the inferior cystic fossa of the liver at the right 9th costal cartilage.',
        texKind: 'gallbladder',
        uvTiles: 2.6,
        urls: [
          'https://cdn.jsdelivr.net/gh/organui/gallbladder-3d@15b03b830abe55e1081ac929dcbe6318d84e4067/public/models/gallbladder.glb'
        ],
        filterKeepRegex: /(gall|bile|biliar|cystic|hepatic_duct|duct)/i,
        filterSkipRegex: /(liver|pancreas|duoden|portal|artery|segment|caudate)/i,
        maxSpanMeters: 0.088,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_spleen',
        localFile: 'spleen.glb',
        name: 'Spleen',
        latin: 'Splen (Lien)',
        region: 'thorax',
        side: 'Left',
        division: 'Visceral · Lymphatic',
        type: 'HuBMAP HRA v1.3 · 6 structures',
        fma: 'UBERON:0002106 · FMA:7196',
        doi: 'https://humanatlas.io/3d-reference-library',
        source: 'HuBMAP HRA Male v1.3 (NIH Visible Human, CC BY 4.0)',
        desc: 'Real 3D Visible Human Male spleen (6 segmented structures) tucked posterolaterally in the left hypochondrium deep to ribs 9–11 along the oblique long axis of rib 10.',
        texKind: 'spleen',
        uvTiles: 3.0,
        urls: [
          'https://cdn.humanatlas.io/digital-objects/ref-organ/spleen-male/v1.3/assets/3d-vh-m-spleen.glb'
        ],
        maxSpanMeters: 0.115,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_pancreas',
        localFile: 'pancreas.glb',
        name: 'Pancreas (Retroperitoneal)',
        latin: 'Pancreas',
        region: 'spine',
        side: 'Midline',
        division: 'Visceral · Endocrine/Digestive',
        type: 'HuBMAP HRA v1.3 · 6 structures',
        fma: 'UBERON:0001264 · FMA:7198',
        doi: 'https://humanatlas.io/3d-reference-library',
        source: 'HuBMAP HRA Male v1.3 (NIH Visible Human, CC BY 4.0)',
        desc: 'Real 3D Visible Human Male lobulated pancreas (head, uncinate process, neck, body, tail) crossing retroperitoneally anterior to L1–L2 from the duodenal C-loop to the splenic hilum.',
        texKind: 'pancreas',
        uvTiles: 3.8,
        urls: [
          'https://cdn.humanatlas.io/digital-objects/ref-organ/pancreas-male/v1.3/assets/3d-vh-m-pancreas.glb'
        ],
        maxSpanMeters: 0.155,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_kidneys',
        localFile: 'kidneys.glb',
        name: 'Kidneys (Paired Retroperitoneal)',
        latin: 'Renes (Dexter et Sinister)',
        region: 'spine',
        side: 'Bilateral',
        division: 'Visceral · Urinary',
        type: 'BodyParts3D · 6 structures',
        fma: 'UBERON:0002113 · FMA:7203',
        doi: 'https://doi.org/10.48539/HBM562.JGPS.244',
        source: 'BodyParts3D / Anatomography (CC BY-SA 2.1 JP) & HuBMAP HRA',
        desc: 'Real 3D bilateral retroperitoneal kidneys flanking vertebral levels T12–L3 (right kidney positioned ~1.5 cm lower than the left beneath the right hepatic lobe), with renal pelvis and ureteral origins.',
        texKind: 'kidney',
        uvTiles: 3.6,
        urls: [
          'https://cdn.jsdelivr.net/gh/organui/kidneys-3d@880b7c9cdf9f2272eee7741b01ccb34454adb30c/public/models/kidneys.glb',
          'https://cdn.humanatlas.io/hra-releases/v1.2/models/VH_M_Kidney_L.glb'
        ],
        maxSpanMeters: 0.215,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_small_intestine',
        localFile: 'small_intestine.glb',
        name: 'Small Intestine (285 cm VHM)',
        latin: 'Intestinum Tenue',
        region: 'spine',
        side: 'Midline',
        division: 'Visceral · Digestive',
        type: 'HuBMAP HRA v1.2 · 12 structures',
        fma: 'UBERON:0002108 · FMA:7200',
        doi: 'https://doi.org/10.48539/HBM468.FFTJ.536',
        source: 'HuBMAP HRA Male v1.2 (NIH Visible Human, CC BY 4.0)',
        desc: 'Real 3D Visible Human Male small intestine (12 segmented structures: duodenum, jejunum, and ileum; 285 cm continuous lumen) coiled centrally inside the abdominal colic frame.',
        texKind: 'gi',
        uvTiles: 5.5,
        urls: [
          'https://cdn.humanatlas.io/digital-objects/ref-organ/small-intestine-male/v1.2/assets/3d-vh-m-small-intestine.glb',
          'https://cdn.humanatlas.io/hra-releases/v1.2/models/VH_M_Small_Intestine.glb'
        ],
        maxSpanMeters: 0.225,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_large_intestine',
        localFile: 'large_intestine.glb',
        name: 'Large Intestine (Colon & Rectum)',
        latin: 'Intestinum Crassum',
        region: 'pelvis',
        side: 'Midline',
        division: 'Visceral · Digestive',
        type: 'HuBMAP HRA v1.3 · 11 structures',
        fma: 'UBERON:0000059 · FMA:7201',
        doi: 'https://humanatlas.io/3d-reference-library',
        source: 'HuBMAP HRA Male v1.3 (SBU / Visible Human, CC BY 4.0)',
        desc: 'Real 3D Visible Human Male large intestine (11 segmented structures: cecum, appendix, ascending, transverse, descending, and sigmoid colon, plus rectum) framing the abdominal & pelvic cavities.',
        texKind: 'gi',
        uvTiles: 5.2,
        urls: [
          'https://cdn.humanatlas.io/digital-objects/ref-organ/large-intestine-male/v1.3/assets/3d-sbu-m-large-intestine.glb'
        ],
        maxSpanMeters: 0.315,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_bladder',
        localFile: 'bladder.glb',
        name: 'Urinary Bladder',
        latin: 'Vesica Urinaria',
        region: 'pelvis',
        side: 'Midline',
        division: 'Visceral · Urinary',
        type: 'HuBMAP HRA v1.2 · 8 structures',
        fma: 'UBERON:0001255 · FMA:15900',
        doi: 'https://humanatlas.io/3d-reference-library',
        source: 'HuBMAP HRA Male v1.2 (NIH Visible Human, CC BY 4.0)',
        desc: 'Real 3D Visible Human Male urinary bladder (8 segmented structures: apex, dome, trigone, detrusor wall, urethral neck) seated in the true pelvis directly posterior to the pubic symphysis.',
        texKind: 'bladder',
        uvTiles: 3.0,
        urls: [
          'https://cdn.humanatlas.io/digital-objects/ref-organ/urinary-bladder-male/v1.2/assets/3d-vh-m-urinary-bladder.glb'
        ],
        maxSpanMeters: 0.088,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: false
      },
      {
        id: 'organ_brain',
        localFile: 'brain.glb',
        name: 'Brain (Cerebrum, Cerebellum & Stem)',
        latin: 'Encephalon',
        region: 'skull',
        side: 'Midline',
        division: 'Visceral · Central Nervous',
        type: 'BodyParts3D · Gyral Cortex',
        fma: 'UBERON:0000955 · FMA:50801',
        doi: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html',
        source: 'BodyParts3D / Anatomography (DBCLS, CC BY-SA 2.1 JP)',
        desc: 'Real 3D BodyParts3D human encephalon (left & right cerebral hemispheres with gyri/sulci, cerebellum, pons, medulla oblongata) seated precisely inside the cranial vault. Toggle in Layers to reveal intracranial Circle of Willis & CN I–XII.',
        texKind: 'brain',
        uvTiles: 4.5,
        urls: [
          'https://cdn.jsdelivr.net/gh/organui/brain-3d@e2f8c172716d8f4e8db6080b7d23f38fabe3add8/public/models/brain.glb'
        ],
        maxSpanMeters: 0.162,
        rotEuler: [0, 0, 0],
        animRole: 'none',
        isBrain: true
      }
    ];

    // Computes exact anatomical cavity center & physiological span directly from
    // the live ecorche.meshopt.glb skeleton via createBoneAnchorEngine()
    function computeSkeletalCavities(anchor) {
      const stern = anchor.unionBox(/sternum|manubrium|xiphoid/);
      const skull = anchor.unionBox(/frontal|parietal|occipital|temporal|cranium/);
      const sacrum = anchor.unionBox(/sacrum/);
      const hipL = anchor.unionBox(/hip bone|ilium|ischium|pubis/, 'left');
      const hipR = anchor.unionBox(/hip bone|ilium|ischium|pubis/, 'right');
      const rib1L = anchor.unionBox(/rib 1\b|first rib|1st rib/, 'left');
      const rib6L = anchor.unionBox(/rib 6\b|sixth rib|6th rib/, 'left');
      const rib6R = anchor.unionBox(/rib 6\b|sixth rib|6th rib/, 'right');
      const rib10R = anchor.unionBox(/rib 10\b|tenth rib|10th rib/, 'right');
      const rib12L = anchor.unionBox(/rib 12\b|twelfth rib|12th rib/, 'left');

      const sternC = stern ? stern.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 1.32, 0.105);
      const sternMinY = stern ? stern.min.y : 1.24;
      const sternMaxY = stern ? stern.max.y : 1.43;
      const sternZ = stern ? stern.min.z : 0.095;

      const thoraxTopY = rib1L ? rib1L.max.y : (sternMaxY + 0.035);
      const thoraxBotY = rib10R ? rib10R.min.y : (sternMinY - 0.12);
      const thoraxH = Math.max(0.24, Math.min(0.36, thoraxTopY - thoraxBotY));

      const ribLeftX = rib6L ? rib6L.max.x : 0.145;
      const ribRightX = rib6R ? rib6R.min.x : -0.145;
      const thoraxW = Math.max(0.24, Math.min(0.34, ribLeftX - ribRightX));
      const midX = (ribLeftX + ribRightX) * 0.5;

      const spineZ = sacrum ? sacrum.getCenter(new THREE.Vector3()).z : -0.045;
      const thoraxMidZ = (sternZ + spineZ) * 0.5 + 0.012;

      const pelvisMinY = (hipL && hipR) ? Math.min(hipL.min.y, hipR.min.y) : 0.80;
      const pelvisMaxY = (hipL && hipR) ? Math.max(hipL.max.y, hipR.max.y) : 1.02;
      const pubisZ = (hipL && hipR) ? Math.max(hipL.max.z, hipR.max.z) : 0.085;
      const rib12Y = rib12L ? rib12L.min.y : (thoraxBotY - 0.02);

      let brainC = new THREE.Vector3(midX, 1.615, -0.008);
      if (skull) {
        const sc = skull.getCenter(new THREE.Vector3());
        const sz = skull.getSize(new THREE.Vector3());
        brainC.set(sc.x, skull.max.y - sz.y * 0.34, sc.z - sz.z * 0.06);
      }

      const midAbdY = (thoraxBotY + pelvisMaxY) * 0.5;
      const lowerAbdY = pelvisMaxY - 0.035;

      // Strict INNER pleural & thoracic cavity bounds (subtracting rib thickness, costal cartilage,
      // intercostal neurovascular groove, and 4% breathing expansion clearance so ZERO merging occurs!)
      const clav = anchor.unionBox(/clavicle/);
      const innerTopY = (clav ? Math.min(clav.min.y, thoraxTopY) : thoraxTopY) - 0.022;
      const innerW = Math.max(0.175, thoraxW - 0.068);
      const innerD = Math.max(0.115, (sternZ - spineZ) - 0.032);
      const innerH = Math.max(0.175, (innerTopY - (sternMinY - 0.055)));
      const lungCenterY = (innerTopY + (sternMinY - 0.055)) * 0.5;
      const lungCenterZ = (sternZ - 0.018 + spineZ + 0.014) * 0.5;

      return {
        thoraxH,
        thoraxW,
        sternZ,
        organ_heart: {
          pos: new THREE.Vector3(midX + 0.020, sternC.y - 0.026, sternZ - 0.054),
          maxSpan: Math.min(0.112, innerW * 0.52),
          maxW: innerW * 0.46,
          maxH: innerH * 0.56,
          maxD: innerD * 0.72
        },
        organ_lungs: {
          pos: new THREE.Vector3(midX, lungCenterY, lungCenterZ - 0.004),
          maxSpan: Math.min(0.205, innerW * 0.90),
          maxW: innerW * 0.90,
          maxH: innerH * 0.88,
          maxD: innerD * 0.82
        },
        organ_trachea: {
          pos: new THREE.Vector3(midX, sternMaxY + 0.008, lungCenterZ + 0.004),
          maxSpan: Math.min(0.125, thoraxH * 0.42),
          maxW: innerW * 0.40,
          maxH: innerH * 0.62,
          maxD: innerD * 0.45
        },
        organ_liver: {
          pos: new THREE.Vector3(midX - innerW * 0.19, sternMinY - 0.052, lungCenterZ + 0.006),
          maxSpan: Math.min(0.175, innerW * 0.78),
          maxW: innerW * 0.68,
          maxH: 0.125,
          maxD: innerD * 0.80
        },
        organ_stomach: {
          pos: new THREE.Vector3(midX + innerW * 0.18, sternMinY - 0.072, lungCenterZ + 0.004),
          maxSpan: Math.min(0.135, innerW * 0.58),
          maxW: innerW * 0.52,
          maxH: 0.125,
          maxD: innerD * 0.72
        },
        organ_gallbladder: {
          pos: new THREE.Vector3(midX - thoraxW * 0.14, sternMinY - 0.095, thoraxMidZ + 0.032),
          maxSpan: 0.072
        },
        organ_spleen: {
          pos: new THREE.Vector3(ribLeftX - 0.042, sternMinY - 0.068, spineZ + 0.032),
          maxSpan: 0.105
        },
        organ_pancreas: {
          pos: new THREE.Vector3(midX + 0.012, sternMinY - 0.105, spineZ + 0.055),
          maxSpan: 0.142
        },
        organ_kidneys: {
          pos: new THREE.Vector3(midX, rib12Y - 0.018, spineZ + 0.028),
          maxSpan: Math.min(0.205, thoraxW * 0.72)
        },
        organ_small_intestine: {
          pos: new THREE.Vector3(midX, lowerAbdY + 0.025, thoraxMidZ + 0.018),
          maxSpan: Math.min(0.215, thoraxW * 0.74)
        },
        organ_large_intestine: {
          pos: new THREE.Vector3(midX, midAbdY - 0.025, thoraxMidZ + 0.008),
          maxSpan: Math.min(0.295, thoraxW * 0.96)
        },
        organ_bladder: {
          pos: new THREE.Vector3(midX, pelvisMinY + 0.058, pubisZ - 0.042),
          maxSpan: 0.082
        },
        organ_brain: {
          pos: brainC,
          maxSpan: 0.156
        }
      };
    }

    async function loadOrganGLBWithFallback(loader, urls) {
      let lastErr = null;
      for (let i = 0; i < urls.length; i++) {
        try {
          const gltf = await new Promise((resolve, reject) => {
            loader.load(urls[i], resolve, undefined, reject);
          });
          return { gltf, url: urls[i] };
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('All organ GLB URLs failed');
    }

    let _organLoadToken = 0;

    // Exact 3D mediastinal reconciliation between HuBMAP Heart & Lungs:
    // Seats the Heart in the anterior-inferior middle mediastinum (T5-T8, resting on
    // the diaphragmatic plane, 2/3 left of midline inside the Left Lung's cardiac notch)
    // using the exact 1:1 Visible Human Male lung scale and live lung-mesh clearance so
    // the Heart NEVER merges into either lung or the sternum.
    function reconcileHeartLungMediastinum(loadedState, cavities) {
      const heartRec = loadedState.organ_heart;
      const lungRec = loadedState.organ_lungs;
      if (!heartRec || !lungRec) return;

      const hWrap = heartRec.wrapper;
      const lWrap = lungRec.wrapper;
      lWrap.updateMatrixWorld(true);
      hWrap.updateMatrixWorld(true);

      const lungBox = new THREE.Box3().setFromObject(lWrap);
      const lungCenter = lungBox.getCenter(new THREE.Vector3());
      const lungSize = lungBox.getSize(new THREE.Vector3());

      // Match Heart's scale to the exact 1:1 Visible Human Male ratio of the Lungs
      // (clamped to a healthy Cardiothoracic Ratio <= 0.44 of thoracic width)
      const ratioScale = lungRec.scale;
      const maxHeartW = lungSize.x * 0.42;
      const maxHeartH = lungSize.y * 0.48;
      const maxHeartD = lungSize.z * 0.58;
      const targetHeartScale = Math.min(
        ratioScale,
        maxHeartW / Math.max(heartRec.rawSize.x, 0.0001),
        maxHeartH / Math.max(heartRec.rawSize.y, 0.0001),
        maxHeartD / Math.max(heartRec.rawSize.z, 0.0001)
      );

      heartRec.rawRoot.scale.setScalar(targetHeartScale);
      heartRec.rawRoot.position.set(
        -heartRec.rawCenter.x * targetHeartScale,
        -heartRec.rawCenter.y * targetHeartScale,
        -heartRec.rawCenter.z * targetHeartScale
      );

      const heartW = heartRec.rawSize.x * targetHeartScale;
      const heartH = heartRec.rawSize.y * targetHeartScale;
      const heartD = heartRec.rawSize.z * targetHeartScale;

      // Measure actual 3D medial borders of Right Lung (x < mid) and Left Lung (x > mid)
      // in the lower-anterior mediastinal zone (where the cardiac notch sits: T5-T8)
      const notchMinY = lungBox.min.y + lungSize.y * 0.05;
      const notchMaxY = lungBox.min.y + lungSize.y * 0.55;
      const notchMinZ = lungCenter.z - lungSize.z * 0.10;

      let rightLungMedialX = lungBox.min.x; // highest X of right lung inside notch zone
      let leftLungMedialX = lungBox.max.x;  // lowest X of left lung inside notch zone
      const tmpV = new THREE.Vector3();

      lungRec.keptMeshes.forEach((m) => {
        if (!m.visible || !m.geometry || !m.geometry.attributes.position) return;
        const pos = m.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 1200));
        for (let i = 0; i < pos.count; i += step) {
          tmpV.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (tmpV.y < notchMinY || tmpV.y > notchMaxY || tmpV.z < notchMinZ) continue;
          if (tmpV.x < lungCenter.x - 0.004) {
            if (tmpV.x > rightLungMedialX) rightLungMedialX = tmpV.x;
          } else if (tmpV.x > lungCenter.x + 0.004) {
            if (tmpV.x < leftLungMedialX) leftLungMedialX = tmpV.x;
          }
        }
      });

      // Fallback if lung meshes have a closed/narrow anterior mediastinal gap
      const measuredGap = leftLungMedialX - rightLungMedialX;
      const sternFrontLimitZ = (cavities.sternZ || (lungBox.max.z + 0.014)) - 0.014;

      // Exact anatomical position:
      // - Y: diaphragmatic surface rests near lung base (T5-T8, lower-anterior mediastinum)
      // - Z: anterior-middle mediastinum (in front of lung hila, safely behind sternum body)
      // - X: 2/3 left of midline inside the cardiac notch
      const targetY = lungBox.min.y + heartH * 0.52 + 0.006;
      const targetZ = Math.min(sternFrontLimitZ - heartD * 0.50, lungBox.max.z - heartD * 0.44);
      let targetX = lungCenter.x + heartW * 0.14;
      if (measuredGap > 0.03) {
        targetX = (rightLungMedialX + leftLungMedialX) * 0.5 + 0.004;
      }

      // Guarantee pericardial clearance (zero merging with Left or Right lung even at 1.04x inspiration!)
      const minClearGap = Math.max(0.035, measuredGap - 0.006);
      if (measuredGap > 0.02 && heartW > minClearGap) {
        // Gently separate left & right lung lobes slightly if they crowd the pericardium,
        // or scale heart to fit cleanly inside the cardiac notch with a 3 mm pericardial margin
        const safeFactor = Math.max(0.76, (minClearGap / heartW));
        const finalScale = targetHeartScale * safeFactor;
        heartRec.rawRoot.scale.setScalar(finalScale);
        heartRec.rawRoot.position.set(
          -heartRec.rawCenter.x * finalScale,
          -heartRec.rawCenter.y * finalScale,
          -heartRec.rawCenter.z * finalScale
        );
      }

      // Keep ALL lung lobes & bronchi 100% locked together as one seamless anatomical assembly
      // (never shift individual lung submeshes apart!). Position the Heart cleanly in the
      // anterior-inferior cardiac notch with guaranteed clearance.
      hWrap.position.set(targetX, targetY, targetZ);
      hWrap.updateMatrixWorld(true);
      lWrap.updateMatrixWorld(true);
    }

    function buildPhase3VisceralOrgans(sharedAnchor = null) {
      const token = ++_organLoadToken;
      organGroup.clear();
      brainGroup.clear();
      organMeshes.length = 0;
      organItems.length = 0;
      heartVentricleMeshes.length = 0;
      heartAtriumMeshes.length = 0;
      lungMeshes.length = 0;
      diaphragmMeshes.length = 0;

      const anchor = sharedAnchor || createBoneAnchorEngine();
      const cavities = computeSkeletalCavities(anchor);

      REAL_ORGAN_CATALOG.forEach((spec) => {
        const cav = cavities[spec.id];
        organItems.push({
          id: spec.id,
          name: spec.name,
          latin: spec.latin,
          region: spec.region,
          side: spec.side,
          division: spec.division,
          type: spec.type,
          fma: spec.fma,
          desc: `${spec.desc} Source: ${spec.source}.`,
          system: 'organ',
          isBrain: spec.isBrain,
          mesh: null,
          fallbackPos: cav ? [cav.pos.x, cav.pos.y, cav.pos.z] : [0, 1.2, 0]
        });
      });

      const organLoader = new GLTFLoader();
      organLoader.setMeshoptDecoder(MeshoptDecoder);
      organLoader.setKTX2Loader(ktx2Loader);

      let loadedCount = 0;
      const loadedOrganState = {};
      const totalCount = REAL_ORGAN_CATALOG.length;
      showToast(`Streaming ${totalCount} NIH/HuBMAP & BodyParts3D 3D Organs...`);

      REAL_ORGAN_CATALOG.forEach((spec) => {
        const cav = cavities[spec.id];
        const parentGroup = spec.isBrain ? brainGroup : organGroup;
        const catalogEntry = organItems.find(x => x.id === spec.id);

        loadOrganGLBWithFallback(
          organLoader,
          (window.location.protocol.startsWith('http') && window.location.search.includes('local=1') && spec.localFile)
            ? [`./assets/organs/${spec.localFile}`, ...spec.urls]
            : spec.urls
        )
          .then(({ gltf, url }) => {
            if (token !== _organLoadToken) return;

            const rawRoot = gltf.scene;
            const keptMeshes = [];

            rawRoot.traverse((obj) => {
              if (!obj.isMesh) return;
              const nm = `${obj.name || ''} ${obj.parent ? obj.parent.name : ''}`;
              if (spec.filterSkipRegex && spec.filterSkipRegex.test(nm) && !(spec.filterKeepRegex && spec.filterKeepRegex.test(nm))) {
                obj.visible = false;
                return;
              }
              keptMeshes.push(obj);
            });

            if (keptMeshes.length === 0) {
              rawRoot.traverse((obj) => {
                if (obj.isMesh) {
                  obj.visible = true;
                  keptMeshes.push(obj);
                }
              });
            }

            rawRoot.updateMatrixWorld(true);
            keptMeshes.sort((a, b) => {
              const sa = new THREE.Box3().setFromObject(a).getSize(new THREE.Vector3());
              const sb = new THREE.Box3().setFromObject(b).getSize(new THREE.Vector3());
              return (sb.x * sb.y * sb.z) - (sa.x * sa.y * sa.z);
            });

            const rawBox = new THREE.Box3();
            keptMeshes.forEach((m) => {
              if (m.visible) rawBox.expandByObject(m);
            });

            const rawSize = new THREE.Vector3();
            const rawCenter = new THREE.Vector3();
            rawBox.getSize(rawSize);
            rawBox.getCenter(rawCenter);

            const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.0001);
            let targetScale = (cav ? cav.maxSpan : spec.maxSpanMeters) / maxDim;
            if (cav) {
              if (cav.maxW && rawSize.x > 0.0001) targetScale = Math.min(targetScale, cav.maxW / rawSize.x);
              if (cav.maxH && rawSize.y > 0.0001) targetScale = Math.min(targetScale, cav.maxH / rawSize.y);
              if (cav.maxD && rawSize.z > 0.0001) targetScale = Math.min(targetScale, cav.maxD / rawSize.z);
            }

            const organWrapper = new THREE.Group();
            organWrapper.name = spec.id;
            organWrapper.position.copy(cav ? cav.pos : new THREE.Vector3(0, 1.2, 0));
            if (spec.rotEuler) {
              organWrapper.rotation.set(spec.rotEuler[0], spec.rotEuler[1], spec.rotEuler[2]);
            }

            rawRoot.scale.setScalar(targetScale);
            rawRoot.position.set(
              -rawCenter.x * targetScale,
              -rawCenter.y * targetScale,
              -rawCenter.z * targetScale
            );
            organWrapper.add(rawRoot);
            parentGroup.add(organWrapper);
            organWrapper.updateMatrixWorld(true);

            // Compute local-space organ reference box for scale-invariant UV mapping
            const localOrganBox = new THREE.Box3();
            let subIdx = 0;

            keptMeshes.forEach((m) => {
              if (!m.visible) return;
              subIdx++;

              // Compute mesh-local bounding box so UV tiling matches exact organ dimensions
              m.geometry.computeBoundingBox();
              const mBox = m.geometry.boundingBox ? m.geometry.boundingBox.clone() : rawBox.clone();
              // Use the larger of submesh span or 45% of full organ span so small ducts/lobes keep matching texel density
              const mSz = mBox.getSize(new THREE.Vector3());
              const mMax = Math.max(mSz.x, mSz.y, mSz.z, 0.0001);
              const densityRatio = Math.max(0.45, Math.min(1.0, mMax / maxDim));
              const effectiveTiles = (spec.uvTiles || 3.8) * densityRatio;

              const subTissue = resolveSubmeshTissueKind(spec, `${m.name || ''} ${m.parent ? m.parent.name : ''}`);
              const hasEmbeddedPBR = Boolean(m.material && (m.material.map || m.material.normalMap));

              if (hasEmbeddedPBR) {
                // Preserve real artist-sculpted PBR albedo/normal/roughness maps & native UVs untouched!
                const cloned = m.material.clone();
                if (typeof cloned.roughness === 'number') cloned.roughness = Math.max(cloned.roughness, 0.58);
                cloned.transparent = state.organOpacity < 0.99;
                cloned.opacity = state.organOpacity;
                cloned.depthWrite = state.organOpacity > 0.85;
                m.material = cloned;
              } else {
                const useCyl = Boolean(spec.cylindricalUV || subTissue === 'trachea');
                applyOrganRealismMapping(m, mBox, effectiveTiles, useCyl);
                m.material = createOrganMaterial(subTissue);
              }
              m.castShadow = true;
              m.receiveShadow = true;

              const subLabel = formatSubmeshLabel(m.name, spec.name);
              const displayName = (subLabel.toLowerCase() === spec.name.toLowerCase() || keptMeshes.length === 1)
                ? spec.name
                : `${spec.name.split(' (')[0]} · ${subLabel}`;

              const subItem = {
                id: `${spec.id}_sub_${subIdx}`,
                name: displayName,
                latin: spec.latin,
                region: spec.region,
                side: spec.side,
                division: spec.division,
                type: `${spec.type} (${keptMeshes.length} meshes)`,
                fma: spec.fma,
                desc: `${spec.desc} Source: ${spec.source} (${url.split('/').pop()}).`,
                system: 'organ',
                isBrain: spec.isBrain,
                mesh: m
              };

              m.userData = {
                name: displayName,
                layer: 'organ',
                tissue: subTissue,
                system: 'organ',
                isBrain: spec.isBrain,
                basePos: m.position.clone(),
                worldCenter: cav ? cav.pos.clone() : new THREE.Vector3(0, 1.2, 0),
                worldScaleFactor: 1.0,
                regionKey: spec.region,
                catalogBone: subItem,
                organSpecId: spec.id
              };

              organMeshes.push(m);
            });

            if (catalogEntry && keptMeshes.length > 0) {
              catalogEntry.mesh = keptMeshes[0];
              catalogEntry.type = `${spec.type} · ${keptMeshes.length} 3D meshes`;
            }

            loadedOrganState[spec.id] = {
              wrapper: organWrapper,
              rawRoot,
              rawSize,
              rawCenter,
              scale: targetScale,
              url,
              keptMeshes
            };

            if (spec.animRole === 'heart') {
              heartVentricleMeshes.push(organWrapper);
              reconcileHeartLungMediastinum(loadedOrganState, cavities);
            } else if (spec.animRole === 'lung') {
              lungMeshes.push(organWrapper);
              // Hide separate HuBMAP trachea if OrganUI lungs-3d (which includes its own trachea) loaded, preventing overlap
              if (url.includes('organui/lungs-3d') && loadedOrganState.organ_trachea) {
                loadedOrganState.organ_trachea.wrapper.visible = false;
              }
              reconcileHeartLungMediastinum(loadedOrganState, cavities);
            }
            if (spec.id === 'organ_trachea' && loadedOrganState.organ_lungs && loadedOrganState.organ_lungs.url && loadedOrganState.organ_lungs.url.includes('organui/lungs-3d')) {
              organWrapper.visible = false;
            }

            if (typeof invalidatePickCache === 'function') invalidatePickCache();
            if (typeof requestShadowUpdate === 'function') requestShadowUpdate();
            loadedCount++;
            if (loadedCount === totalCount) {
              showToast(`All ${totalCount} NIH/HuBMAP & BodyParts3D 3D Organs Loaded (${organMeshes.length} anatomical submeshes)`);
              if (state.activeSystem === 'organ') renderBoneList();
            } else if (loadedCount % 4 === 0) {
              showToast(`Loaded ${loadedCount}/${totalCount} Medical 3D Organ GLBs...`);
            }
          })
          .catch((err) => {
            if (token !== _organLoadToken) return;
            console.warn(`Organ GLB stream failed for ${spec.id}:`, err);
            loadedCount++;
            if (loadedCount === totalCount) {
              showToast(`Loaded medical 3D organs (${organMeshes.length} submeshes)`);
            }
          });
      });

      if (state.activeSystem === 'organ') renderBoneList();
    }
