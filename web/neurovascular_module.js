    // =========================================================================
    // PHASE 2: HYPER-REALISTIC, BONE-ANCHORED NEUROVASCULAR SYSTEM
    // - Dedicated 512x512 organic tissue PBR maps (albedo, normal, roughness)
    //   for arterial tunica adventitia, dark venous plum-indigo walls, and
    //   pearlescent ivory-ochre nerve epineurium with Bands of Fontana.
    // - Live Bone-Surface Anchoring Engine: reads actual world-space vertices
    //   and Box3 landmarks of the loaded ecorche.meshopt.glb skeleton so every
    //   vessel and nerve hugs its true anatomical groove, canal, or bone surface.
    // =========================================================================

    const _tissueTextureCache = {};

    function createOrganicTissueTextures(system) {
      if (_tissueTextureCache[system]) return _tissueTextureCache[system];

      const W = 512, H = 512;
      const albedoCanvas = document.createElement('canvas');
      const roughCanvas = document.createElement('canvas');
      const normalCanvas = document.createElement('canvas');
      albedoCanvas.width = roughCanvas.width = normalCanvas.width = W;
      albedoCanvas.height = roughCanvas.height = normalCanvas.height = H;

      const aCtx = albedoCanvas.getContext('2d');
      const rCtx = roughCanvas.getContext('2d');
      const nCtx = normalCanvas.getContext('2d');

      const aImg = aCtx.createImageData(W, H);
      const rImg = rCtx.createImageData(W, H);
      const nImg = nCtx.createImageData(W, H);

      // Fast deterministic tileable 2D value noise
      const hash = (ix, iy, seed) => {
        const x = ((ix % 64) + 64) % 64;
        const y = ((iy % 64) + 64) % 64;
        let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
        n = (n ^ (n >> 13)) * 1274126177;
        return ((n ^ (n >> 16)) >>> 0) / 4294967295;
      };
      const smoothNoise = (u, v, freqX, freqY, seed) => {
        const fx = u * freqX;
        const fy = v * freqY;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const n00 = hash(x0 % freqX, y0 % freqY, seed);
        const n10 = hash((x0 + 1) % freqX, y0 % freqY, seed);
        const n01 = hash(x0 % freqX, (y0 + 1) % freqY, seed);
        const n11 = hash((x0 + 1) % freqX, (y0 + 1) % freqY, seed);
        const nx0 = n00 + (n10 - n00) * sx;
        const nx1 = n01 + (n11 - n01) * sx;
        return nx0 + (nx1 - nx0) * sy;
      };

      const heightField = new Float32Array(W * H);

      for (let y = 0; y < H; y++) {
        const v = y / H; // along vessel/nerve length
        for (let x = 0; x < W; x++) {
          const u = x / W; // around circumference
          const idx = y * W + x;
          const p = idx * 4;

          const nCoarse = smoothNoise(u, v, 8, 8, 11);
          const nMed = smoothNoise(u, v, 16, 16, 29);
          const nFine = smoothNoise(u, v, 32, 32, 47);

          let r = 128, g = 128, b = 128, rough = 0.55, h = 0.5;

          if (system === 'artery') {
            // Tunica adventitia + circular smooth muscle striations + vasa vasorum micro-vessels
            const circMuscle = Math.sin(v * Math.PI * 2 * 24 + nCoarse * 3.0) * 0.5 + 0.5;
            const longFiber = smoothNoise(u, v, 32, 6, 71);
            const vasa = Math.pow(Math.max(0, 1.0 - Math.abs(Math.sin((u * 6 + v * 10 + nCoarse * 2.2) * Math.PI)) * 9.0), 2.0);
            const mottle = nCoarse * 0.55 + nMed * 0.30 + nFine * 0.15;

            // Deep living arterial crimson-burgundy (never neon/plastic red)
            r = 104 + mottle * 36 + longFiber * 16 - vasa * 24;
            g = 20 + mottle * 14 + longFiber * 8 - vasa * 8;
            b = 26 + mottle * 15 + longFiber * 6 - vasa * 6;
            rough = 0.44 + (1.0 - mottle) * 0.18 + longFiber * 0.08;
            h = 0.5 + (circMuscle - 0.5) * 0.24 + (longFiber - 0.5) * 0.32 + (nFine - 0.5) * 0.18 + vasa * 0.22;
          } else if (system === 'vein') {
            // Thin translucent venous wall: desaturated indigo-plum-slate with pale collagen adventitia
            const longStrands = smoothNoise(u, v, 28, 6, 83);
            const mottle = nCoarse * 0.60 + nMed * 0.25 + nFine * 0.15;
            const plumShift = smoothNoise(u, v, 6, 12, 97);

            r = 38 + plumShift * 24 + longStrands * 14 + mottle * 10;
            g = 46 + mottle * 18 + longStrands * 12;
            b = 76 + (1.0 - plumShift * 0.4) * 26 + longStrands * 14 + mottle * 14;
            rough = 0.48 + (1.0 - mottle) * 0.18 + longStrands * 0.08;
            h = 0.5 + (longStrands - 0.5) * 0.34 + (nMed - 0.5) * 0.24 + (nFine - 0.5) * 0.15;
          } else {
            // Nerve epineurium: pearlescent warm ivory-champagne + longitudinal fascicles + Bands of Fontana
            const fascicles = Math.sin(u * Math.PI * 2 * 10 + nCoarse * 1.4) * 0.5 + 0.5;
            const microFasc = smoothNoise(u, v, 48, 6, 109);
            const fontana = Math.sin(v * Math.PI * 2 * 36 + Math.sin(u * Math.PI * 2 * 4) * 0.6) * 0.5 + 0.5;
            const mottle = nCoarse * 0.5 + nMed * 0.3 + nFine * 0.2;

            // Realistic cadaveric/surgical nerve cream-champagne (never bright plastic yellow)
            r = 186 + mottle * 28 + fascicles * 14 + (fontana - 0.5) * 14;
            g = 166 + mottle * 24 + fascicles * 12 + (fontana - 0.5) * 12;
            b = 118 + mottle * 22 + fascicles * 10 + (fontana - 0.5) * 8;
            rough = 0.54 + (1.0 - fascicles) * 0.14 + (1.0 - fontana) * 0.08 + (1.0 - mottle) * 0.08;
            h = 0.5 + (fascicles - 0.5) * 0.46 + (microFasc - 0.5) * 0.22 + (fontana - 0.5) * 0.14;
          }

          heightField[idx] = h;
          aImg.data[p]     = Math.max(0, Math.min(255, Math.round(r)));
          aImg.data[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
          aImg.data[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
          aImg.data[p + 3] = 255;

          const rv = Math.max(0, Math.min(255, Math.round(rough * 255)));
          rImg.data[p] = rImg.data[p + 1] = rImg.data[p + 2] = rv;
          rImg.data[p + 3] = 255;
        }
      }

      // Compute tangent-space normal map from heightField
      const strength = system === 'nerve' ? 3.2 : 2.4;
      for (let y = 0; y < H; y++) {
        const ym = (y - 1 + H) % H;
        const yp = (y + 1) % H;
        for (let x = 0; x < W; x++) {
          const xm = (x - 1 + W) % W;
          const xp = (x + 1) % W;
          const dx = (heightField[y * W + xp] - heightField[y * W + xm]) * strength;
          const dy = (heightField[yp * W + x] - heightField[ym * W + x]) * strength;
          let nx = -dx, ny = -dy, nz = 1.0;
          const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
          nx *= invLen; ny *= invLen; nz *= invLen;
          const p = (y * W + x) * 4;
          nImg.data[p]     = Math.round((nx * 0.5 + 0.5) * 255);
          nImg.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
          nImg.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
          nImg.data[p + 3] = 255;
        }
      }

      aCtx.putImageData(aImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
      nCtx.putImageData(nImg, 0, 0);

      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const makeTex = (canvas, isColor) => {
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = maxAniso;
        if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        return tex;
      };

      const pack = {
        map: makeTex(albedoCanvas, true),
        roughnessMap: makeTex(roughCanvas, false),
        normalMap: makeTex(normalCanvas, false)
      };
      _tissueTextureCache[system] = pack;
      return pack;
    }

    function createVesselMaterial(system) {
      const tex = createOrganicTissueTextures(system);
      if (system === 'artery') {
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(0xffffff),
          map: tex.map,
          roughnessMap: tex.roughnessMap,
          normalMap: tex.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughness: 1.0,
          metalness: 0.0,
          clearcoat: 0.22,
          clearcoatRoughness: 0.44,
          sheen: 0.42,
          sheenRoughness: 0.65,
          sheenColor: new THREE.Color(0xc44854)
        });
      }
      if (system === 'vein') {
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(0xffffff),
          map: tex.map,
          roughnessMap: tex.roughnessMap,
          normalMap: tex.normalMap,
          normalScale: new THREE.Vector2(0.75, 0.75),
          roughness: 1.0,
          metalness: 0.0,
          clearcoat: 0.16,
          clearcoatRoughness: 0.48,
          sheen: 0.35,
          sheenRoughness: 0.72,
          sheenColor: new THREE.Color(0x6f7ea8)
        });
      }
      // Nerve: organic satin-fibrous pearlescent ivory-ochre epineurium
      return new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xffffff),
        map: tex.map,
        roughnessMap: tex.roughnessMap,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughness: 1.0,
        metalness: 0.0,
        clearcoat: 0.07,
        clearcoatRoughness: 0.58,
        sheen: 0.48,
        sheenRoughness: 0.60,
        sheenColor: new THREE.Color(0xf3e8cb)
      });
    }

    function createTaperedTubeGeometry(points, rStart, rEnd, tubularSegs = 28, radialSegs = 12, system = 'artery') {
      const vecPts = points.map(p => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(vecPts, false, 'centripetal', 0.5);
      const frames = curve.computeFrenetFrames(tubularSegs, false);
      const totalLen = Math.max(0.02, curve.getLength());
      const vRepeat = Math.max(1.5, totalLen / Math.max(0.012, (rStart + rEnd) * 3.5));

      const positions = [];
      const normals = [];
      const uvs = [];
      const indices = [];

      const P = new THREE.Vector3();
      const N = new THREE.Vector3();
      const v = new THREE.Vector3();

      for (let i = 0; i <= tubularSegs; i++) {
        const u = i / tubularSegs;
        curve.getPointAt(u, P);
        let rBase = rStart + (rEnd - rStart) * u;

        // Organic biological profile modulation (subtle venous valve bulges / arterial taper / nerve fascicle fullness)
        if (system === 'vein') {
          const valve = Math.pow(Math.max(0, Math.sin(u * Math.PI * 5.0)), 6.0) * 0.11;
          rBase *= (1.0 + valve + Math.sin(u * 13.0) * 0.03);
        } else if (system === 'artery') {
          rBase *= (1.0 + Math.sin(u * 11.0) * 0.022);
        } else {
          rBase *= (1.0 + Math.sin(u * 9.0) * 0.025);
        }

        const normal = frames.normals[i];
        const binormal = frames.binormals[i];

        for (let j = 0; j <= radialSegs; j++) {
          const theta = (j / radialSegs) * Math.PI * 2;
          const sin = Math.sin(theta);
          const cos = -Math.cos(theta);

          // Subtle organic cross-section: veins slightly elliptical, nerves gently multi-fascicular
          let rLocal = rBase;
          if (system === 'vein') {
            rLocal *= (1.0 + 0.08 * Math.cos(theta * 2.0));
          } else if (system === 'nerve' && rBase >= 0.0020) {
            rLocal *= (1.0 + 0.065 * Math.cos(theta * 3.0 + u * 4.0));
          }

          N.x = cos * normal.x + sin * binormal.x;
          N.y = cos * normal.y + sin * binormal.y;
          N.z = cos * normal.z + sin * binormal.z;
          N.normalize();

          v.x = P.x + rLocal * N.x;
          v.y = P.y + rLocal * N.y;
          v.z = P.z + rLocal * N.z;

          positions.push(v.x, v.y, v.z);
          normals.push(N.x, N.y, N.z);
          uvs.push(j / radialSegs, u * vRepeat);
        }
      }

      const stride = radialSegs + 1;
      for (let i = 0; i < tubularSegs; i++) {
        for (let j = 0; j < radialSegs; j++) {
          const a = i * stride + j;
          const b = (i + 1) * stride + j;
          const c = (i + 1) * stride + (j + 1);
          const d = i * stride + (j + 1);
          indices.push(a, b, d);
          indices.push(b, c, d);
        }
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geom.setIndex(indices);
      geom.computeVertexNormals();
      return geom;
    }

    // =========================================================================
    // LIVE BONE-SURFACE ANCHORING ENGINE (Reads actual GLB skeleton vertices)
    // =========================================================================
    function createBoneAnchorEngine() {
      anatomyRoot.updateMatrixWorld(true);
      const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

      const entries = boneMeshes.map((mesh) => {
        const box = new THREE.Box3().setFromObject(mesh);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);
        return {
          mesh,
          name: norm(mesh.userData.name || mesh.name),
          side: (mesh.userData.side || '').toLowerCase(),
          box,
          center,
          size
        };
      });

      const findMatches = (regex, sideLabel) => {
        const sLower = sideLabel ? sideLabel.toLowerCase() : null;
        return entries.filter((e) => {
          if (!regex.test(e.name)) return false;
          if (!sLower) return true;
          if (e.side === sLower) return true;
          if (sLower === 'left' && (e.name.startsWith('left ') || e.center.x > 0.01)) return true;
          if (sLower === 'right' && (e.name.startsWith('right ') || e.center.x < -0.01)) return true;
          return false;
        });
      };

      const unionBox = (regex, sideLabel) => {
        const list = findMatches(regex, sideLabel);
        if (!list.length) return null;
        const b = new THREE.Box3();
        list.forEach((e) => b.union(e.box));
        return b;
      };

      // Returns exact world-space point interpolated in a bone's actual Box3 + millimeter offset
      // For bilateral bones: fx is anatomical lateral fraction (0 = medial edge, 1 = lateral edge)
      const ptOnBone = (regex, sideLabel, fx, fy, fz, offset = [0, 0, 0], fallback = [0, 1, 0]) => {
        const b = unionBox(regex, sideLabel);
        const s = sideLabel === 'Right' ? -1 : 1;
        if (!b) return [fallback[0] * s, fallback[1], fallback[2]];
        const xMed = s > 0 ? b.min.x : b.max.x;
        const xLat = s > 0 ? b.max.x : b.min.x;
        const x = xMed + (xLat - xMed) * fx + offset[0] * s;
        const y = b.min.y + (b.max.y - b.min.y) * fy + offset[1];
        const z = b.min.z + (b.max.z - b.min.z) * fz + offset[2];
        return [x, y, z];
      };

      // Samples actual cortical vertices of a long bone at normalized height fy,
      // picking the extreme surface vertex in anatomical direction (dirLat, dirAnt) + clearance in meters!
      const sampleBoneSlice = (regex, sideLabel, fy, dirLat = 0, dirAnt = 0, clearance = 0.004, fallback = [0, 1, 0]) => {
        const list = findMatches(regex, sideLabel);
        const s = sideLabel === 'Right' ? -1 : 1;
        if (!list.length) return [fallback[0] * s, fallback[1], fallback[2]];

        const b = new THREE.Box3();
        list.forEach((e) => b.union(e.box));
        const targetY = b.min.y + (b.max.y - b.min.y) * fy;
        const band = Math.max(0.014, (b.max.y - b.min.y) * 0.065);

        const tmp = new THREE.Vector3();
        let bestPt = null;
        let bestScore = -1e9;
        let sumX = 0, sumY = 0, sumZ = 0, count = 0;

        for (const e of list) {
          const posAttr = e.mesh.geometry && e.mesh.geometry.attributes && e.mesh.geometry.attributes.position;
          if (!posAttr) continue;
          const step = Math.max(1, Math.floor(posAttr.count / 1400));
          for (let i = 0; i < posAttr.count; i += step) {
            tmp.fromBufferAttribute(posAttr, i).applyMatrix4(e.mesh.matrixWorld);
            if (Math.abs(tmp.y - targetY) <= band) {
              sumX += tmp.x; sumY += tmp.y; sumZ += tmp.z; count++;
              const score = (tmp.x * s) * dirLat + tmp.z * dirAnt;
              if (score > bestScore) {
                bestScore = score;
                bestPt = tmp.clone();
              }
            }
          }
        }

        if (!bestPt || count === 0) {
          return ptOnBone(regex, sideLabel, 0.5 + dirLat * 0.4, fy, 0.5 + dirAnt * 0.4, [dirLat * clearance, 0, dirAnt * clearance], fallback);
        }

        // Normalize offset direction so clearance is exact in meters
        const dLen = Math.hypot(dirLat, dirAnt) || 1.0;
        return [
          bestPt.x + (dirLat / dLen) * clearance * s,
          bestPt.y,
          bestPt.z + (dirAnt / dLen) * clearance
        ];
      };

      // Traces the exact subcostal groove (inferior-inner border) of real Rib N vertices!
      const traceRibGroove = (ribNum, sideLabel, yShift = 0, zShift = 0) => {
        const s = sideLabel === 'Right' ? -1 : 1;
        const rx = new RegExp(`(^| )rib ${ribNum}($| )`);
        const list = findMatches(rx, sideLabel);
        if (!list.length) {
          const yBase = 1.395 - (ribNum - 1) * 0.0235 + yShift;
          const radX = 0.085 + Math.sin((ribNum / 12) * Math.PI) * 0.058;
          const zFront = ribNum <= 7 ? 0.072 : ribNum <= 10 ? 0.045 : -0.01;
          return [
            [0.014 * s, yBase, -0.036],
            [radX * 0.65 * s, yBase - 0.006, -0.058],
            [radX * s, yBase - 0.015, -0.005],
            [radX * 0.68 * s, yBase - 0.020, zFront]
          ];
        }

        const tmp = new THREE.Vector3();
        const buckets = Array.from({ length: 7 }, () => null);
        // Thoracic axis around (0, y, -0.015)
        for (const e of list) {
          const posAttr = e.mesh.geometry && e.mesh.geometry.attributes && e.mesh.geometry.attributes.position;
          if (!posAttr) continue;
          const step = Math.max(1, Math.floor(posAttr.count / 900));
          for (let i = 0; i < posAttr.count; i += step) {
            tmp.fromBufferAttribute(posAttr, i).applyMatrix4(e.mesh.matrixWorld);
            // Angle from posterior (-Z) around lateral (+X*s) to anterior (+Z)
            const ang = Math.atan2(tmp.x * s, -tmp.z - 0.012); // 0 at back, PI/2 lateral, PI front
            const t = Math.max(0, Math.min(0.999, ang / Math.PI));
            const bi = Math.floor(t * buckets.length);
            // Subcostal groove is the INFERIOR-INNER edge of each rib slice
            const score = -tmp.y * 1.4 - (tmp.x * s) * 0.25;
            if (!buckets[bi] || score > buckets[bi].score) {
              buckets[bi] = { score, pt: tmp.clone() };
            }
          }
        }
        const pts = buckets.filter(Boolean).map((b) => [
          b.pt.x - 0.002 * s,
          b.pt.y - 0.0018 + yShift,
          b.pt.z + zShift
        ]);
        return pts.length >= 3 ? pts : null;
      };

      return { unionBox, ptOnBone, sampleBoneSlice, traceRibGroove, entries };
    }

    function buildPhase2NeurovascularSystem() {
      arteryGroup.clear();
      veinGroup.clear();
      nerveGroup.clear();
      neuroItems.length = 0;
      arteryMeshes.length = 0;
      veinMeshes.length = 0;
      nerveMeshes.length = 0;

      const B = createBoneAnchorEngine();

      // Anchor dynamic camera presets to actual loaded skull, hand & foot bones
      const skullBox = B.unionBox(/skull|cranium|sphenoid|frontal|parietal|temporal/, null);
      const handBoxL = B.unionBox(/metacarpal|phalanx.*hand|carpal/, 'Left');
      const footBoxL = B.unionBox(/metatarsal|calcaneus|talus|tarsal/, 'Left');
      if (skullBox) {
        const sc = new THREE.Vector3();
        skullBox.getCenter(sc);
        CAM_PRESETS.willis = { pos: [sc.x + 0.14, sc.y + 0.02, sc.z + 0.22], target: [sc.x, sc.y - 0.022, sc.z + 0.008] };
      }
      if (handBoxL) {
        const hc = new THREE.Vector3();
        handBoxL.getCenter(hc);
        CAM_PRESETS.hand = { pos: [hc.x + 0.13, hc.y + 0.02, hc.z + 0.20], target: [hc.x, hc.y, hc.z] };
      }
      if (footBoxL) {
        const fc = new THREE.Vector3();
        footBoxL.getCenter(fc);
        CAM_PRESETS.foot = { pos: [fc.x + 0.17, fc.y + 0.11, fc.z + 0.22], target: [fc.x, fc.y, fc.z + 0.02] };
      }

      // Anchor core landmarks from actual loaded skeleton
      const sternCenter = B.ptOnBone(/sternum|manubrium/, null, 0.5, 0.55, 0.15, [0, 0, -0.055], [0.012, 1.32, 0.02]);
      const HEART_POS = new THREE.Vector3(sternCenter[0] + 0.012, sternCenter[1], sternCenter[2]);

      const spineTop  = B.ptOnBone(/atlas|\bc1\b|cervical/, null, 0.5, 0.92, 0.45, [0, 0, 0], [0, 1.56, -0.032]);
      const spineMidT = B.ptOnBone(/\bt6\b|\bt7\b|thoracic/, null, 0.5, 0.50, 0.42, [0, 0, 0], [0, 1.28, -0.052]);
      const spineT12  = B.ptOnBone(/\bt12\b|thoracic/, null, 0.5, 0.05, 0.42, [0, 0, 0], [0, 1.13, -0.038]);
      const spineL4   = B.ptOnBone(/\bl4\b|lumbar/, null, 0.5, 0.22, 0.55, [0, 0, 0.014], [0, 0.985, -0.016]);
      const sacrumMid = B.ptOnBone(/sacrum/, null, 0.5, 0.55, 0.45, [0, 0, 0], [0, 0.89, -0.052]);

      // Cranial base (Sella turcica / Clivus / Foramen magnum) anchored directly to Sphenoid/Skull
      const sella = B.ptOnBone(/sphenoid/, null, 0.5, 0.52, 0.52, [0, 0.004, 0.004], [0.0, 1.616, 0.014]);
      const clivus = [sella[0], sella[1] - 0.018, sella[2] - 0.024];

      let nvId = 1;

      // Shared material pools: 1 vein mat, 1 nerve mat, and 8 phase-bucketed arterial mats
      // Cuts ~160 separate MeshPhysicalMaterial uniform binds down to 10 & reduces WASM pulse calls by ~88%
      const sharedVeinMat = createVesselMaterial('vein');
      const sharedNerveMat = createVesselMaterial('nerve');
      const PULSE_BUCKET_DISTS = [0.06, 0.16, 0.28, 0.42, 0.58, 0.76, 0.96, 1.18];
      const arteryPulseBuckets = PULSE_BUCKET_DISTS.map((dist) => ({
        dist,
        mat: createVesselMaterial('artery')
      }));
      window.__arteryPulseBuckets = arteryPulseBuckets;
      const pickArteryBucketMat = (dist) => {
        let bestIdx = 0;
        let bestDiff = Infinity;
        for (let i = 0; i < PULSE_BUCKET_DISTS.length; i++) {
          const d = Math.abs(dist - PULSE_BUCKET_DISTS[i]);
          if (d < bestDiff) { bestDiff = d; bestIdx = i; }
        }
        return arteryPulseBuckets[bestIdx].mat;
      };

      const addStructure = ({ system, name, latin, region, side, rStart, rEnd, points, origin, desc, segs = 28, radial = 11 }) => {
        if (!points || points.length < 2) return null;
        const mid = points[Math.floor(points.length / 2)];
        const worldCenter = new THREE.Vector3(mid[0], mid[1], mid[2]);
        const distFromHeart = worldCenter.distanceTo(HEART_POS);

        const geom = createTaperedTubeGeometry(points, rStart, rEnd, segs, radial, system);
        const mat = system === 'artery'
          ? pickArteryBucketMat(distFromHeart)
          : (system === 'vein' ? sharedVeinMat : sharedNerveMat);
        const mesh = new THREE.Mesh(geom, mat);
        // Only major great vessels cast shadows (huge shadow-pass speedup, zero loss of depth)
        mesh.castShadow = rStart >= 0.0045;
        mesh.receiveShadow = true;

        const item = {
          id: `nv_${nvId++}`,
          system,
          name,
          latin,
          region,
          division: system === 'artery' ? 'Arterial' : system === 'vein' ? 'Venous' : 'Nervous',
          side,
          type: origin,
          fma: system === 'artery' ? 'Oxygenated Vessel' : system === 'vein' ? 'Venous Return' : 'Neural Tract',
          desc,
          mesh,
          distFromHeart
        };

        mesh.userData = {
          name,
          layer: system,
          side: side.toLowerCase(),
          regionKey: region,
          catalogItem: item,
          baseMaterial: mat,
          basePos: new THREE.Vector3(0, 0, 0),
          worldCenter,
          worldScaleFactor: 1.0,
          distFromHeart
        };

        if (system === 'artery') {
          arteryGroup.add(mesh);
          arteryMeshes.push(mesh);
        } else if (system === 'vein') {
          veinGroup.add(mesh);
          veinMeshes.push(mesh);
        } else {
          nerveGroup.add(mesh);
          nerveMeshes.push(mesh);
        }
        neuroItems.push(item);
        return item;
      };

      // Bilateral helper supporting either a per-side point builder fn(sideLabel, s) OR static points
      const addBilateral = (spec) => {
        ['Left', 'Right'].forEach((sideLabel) => {
          const s = sideLabel === 'Left' ? 1 : -1;
          const pts = typeof spec.pointsFn === 'function'
            ? spec.pointsFn(sideLabel, s)
            : spec.points.map(([x, y, z]) => [x * s, y, z]);
          addStructure({
            ...spec,
            name: `${sideLabel} ${spec.name}`,
            latin: `${spec.latin} (${sideLabel === 'Left' ? 'sinister' : 'dexter'})`,
            side: sideLabel,
            points: pts
          });
        });
      };

      const addGanglion = (x, y, z, r, name, desc) => {
        const geom = new THREE.SphereGeometry(r, 10, 8);
        geom.scale(1.15, 0.85, 1.0);
        const m = new THREE.Mesh(geom, sharedNerveMat);
        m.position.set(x, y, z);
        m.castShadow = false;
        m.receiveShadow = true;
        m.userData = {
          name,
          layer: 'nerve',
          baseMaterial: sharedNerveMat,
          side: x > 0.005 ? 'left' : x < -0.005 ? 'right' : 'midline',
          regionKey: 'spine',
          basePos: new THREE.Vector3(x, y, z),
          worldCenter: new THREE.Vector3(x, y, z),
          worldScaleFactor: 1.0,
          catalogItem: {
            id: `nv_${nvId++}`,
            system: 'nerve',
            name,
            latin: 'Ganglion',
            region: 'spine',
            division: 'Nervous',
            side: x > 0.005 ? 'Left' : x < -0.005 ? 'Right' : 'Midline',
            type: 'Autonomic / Sensory Ganglion',
            fma: 'Neural Node',
            desc,
            mesh: m
          }
        };
        nerveGroup.add(m);
        nerveMeshes.push(m);
        neuroItems.push(m.userData.catalogItem);
      };

      // =======================================================================
      // A & B. REAL MEDICAL 3D BLOOD VASCULATURE (HuBMAP HRA VCCF · NIH VHM)
      // - Streams the medically segmented NIH Visible Human Male full-body
      //   blood vasculature GLB (CC BY 4.0 · doi:10.1038/s41597-023-02018-0).
      // - Auto-registers cleanly to the live ecorche.meshopt.glb skeleton.
      // - Splits arterial vs. venous submeshes into independent arteryGroup /
      //   veinGroup with shared matte-satin organic PBR & 8-bucket 72 BPM pulse.
      // - Auto-corrects the verified HuBMAP v1.3 left/right renal artery swap.
      // =======================================================================
      const aoArchTop = [0.008, spineMidT[1] + 0.112, sternCenter[2] - 0.008];
      const aoDescTop = [0.014, spineMidT[1] + 0.068, spineMidT[2] + 0.020];
      const aoT12     = [0.005, spineT12[1], spineT12[2] + 0.018];
      const aoBifurc  = [0.001, spineL4[1], spineL4[2] + 0.006];

      // Supplemental bone-anchored Intracranial Circle of Willis (for Willis camera preset)
      addStructure({
        system: 'artery', name: 'Basilar Artery', latin: 'Arteria basilaris',
        region: 'cranium', side: 'Midline', rStart: 0.0018, rEnd: 0.0015, segs: 16, radial: 8,
        points: [
          [sella[0], clivus[1] - 0.012, clivus[2] - 0.004],
          [sella[0], clivus[1] + 0.002, clivus[2] + 0.002],
          [sella[0], sella[1] - 0.002, sella[2] - 0.012]
        ],
        origin: 'Vertebral Artery Confluence', desc: 'Ascends along the clivus to supply the brainstem, cerebellum, and posterior Circle of Willis.'
      });
      addStructure({
        system: 'artery', name: 'Anterior Communicating Artery (ACom)', latin: 'Arteria communicans anterior',
        region: 'cranium', side: 'Midline', rStart: 0.0009, rEnd: 0.0009, segs: 10, radial: 7,
        points: [
          [sella[0] + 0.005, sella[1] + 0.006, sella[2] + 0.010],
          [sella[0],         sella[1] + 0.006, sella[2] + 0.011],
          [sella[0] - 0.005, sella[1] + 0.006, sella[2] + 0.010]
        ],
        origin: 'Circle of Willis', desc: 'Bridges left and right anterior cerebral arteries above the optic chiasm.'
      });
      addBilateral({
        system: 'artery', name: 'Middle Cerebral Artery (MCA · M1–M2)', latin: 'Arteria cerebri media',
        region: 'cranium', rStart: 0.0015, rEnd: 0.0009, segs: 18, radial: 8,
        pointsFn: (side, s) => [
          [sella[0] + 0.009 * s, sella[1] + 0.002, sella[2] + 0.002],
          [sella[0] + 0.024 * s, sella[1] + 0.006, sella[2] + 0.004],
          [sella[0] + 0.042 * s, sella[1] + 0.016, sella[2] - 0.002]
        ],
        origin: 'Internal Carotid Bifurcation (Circle of Willis)', desc: 'Courses laterally into the Sylvian fissure supplying the lateral cerebral cortex.'
      });
      addBilateral({
        system: 'artery', name: 'Anterior Cerebral Artery (ACA · A1–A2)', latin: 'Arteria cerebri anterior',
        region: 'cranium', rStart: 0.0012, rEnd: 0.0008, segs: 18, radial: 8,
        pointsFn: (side, s) => [
          [sella[0] + 0.009 * s, sella[1] + 0.002, sella[2] + 0.002],
          [sella[0] + 0.005 * s, sella[1] + 0.006, sella[2] + 0.010],
          [sella[0] + 0.003 * s, sella[1] + 0.026, sella[2] + 0.022]
        ],
        origin: 'Internal Carotid Bifurcation (Circle of Willis)', desc: 'Arches anteriorly over the corpus callosum supplying the medial frontal and parietal lobes.'
      });
      addBilateral({
        system: 'artery', name: 'Posterior Cerebral & Communicating Artery (PCA / PCom)', latin: 'Arteria cerebri posterior',
        region: 'cranium', rStart: 0.0012, rEnd: 0.0008, segs: 18, radial: 8,
        pointsFn: (side, s) => [
          [sella[0] + 0.009 * s, sella[1] + 0.002, sella[2] + 0.002],
          [sella[0] + 0.006 * s, sella[1] - 0.001, sella[2] - 0.008],
          [sella[0] + 0.016 * s, sella[1] - 0.003, sella[2] - 0.022],
          [sella[0] + 0.022 * s, sella[1] + 0.004, sella[2] - 0.040]
        ],
        origin: 'Basilar Bifurcation (Circle of Willis)', desc: 'Completes the posterior arterial ring around the midbrain to supply the occipital cortex.'
      });

      // Helper: scale-invariant smooth-normal UVs for real medical GLB vessel meshes
      const applyVascularScaleInvariantUVs = (geom) => {
        if (!geom || !geom.attributes || !geom.attributes.position) return geom;
        if (!geom.attributes.normal) geom.computeVertexNormals();
        if (geom.attributes.uv) return geom; // Preserve native UVs if already present
        geom.computeBoundingBox();
        const sz = new THREE.Vector3();
        geom.boundingBox.getSize(sz);
        const span = Math.max(0.015, Math.max(sz.x, sz.y, sz.z));
        const tileScale = 2.4 / span;
        const pos = geom.attributes.position;
        const nrm = geom.attributes.normal;
        const uvArr = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
          if (nx >= ny && nx >= nz) {
            uvArr[i * 2]     = z * tileScale;
            uvArr[i * 2 + 1] = y * tileScale;
          } else if (ny >= nx && ny >= nz) {
            uvArr[i * 2]     = x * tileScale;
            uvArr[i * 2 + 1] = z * tileScale;
          } else {
            uvArr[i * 2]     = x * tileScale;
            uvArr[i * 2 + 1] = y * tileScale;
          }
        }
        geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        return geom;
      };

      const prettifyVesselName = (raw) => {
        let s = (raw || 'Blood Vessel')
          .replace(/^VH_M_/i, '')
          .replace(/^FMA_?\d+_?/i, '')
          .replace(/^UBERON_?\d+_?/i, '')
          .replace(/[_-]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!s) s = 'Blood Vessel';
        return s.replace(/\b([a-z])/g, (_, c) => c.toUpperCase());
      };

      const inferVesselRegion = (nameLower, worldCenter, bodyBox) => {
        const yFrac = (worldCenter.y - bodyBox.min.y) / Math.max(0.1, bodyBox.max.y - bodyBox.min.y);
        if (/cerebral|carotid|jugular|cranial|sinus|facial|temporal|vertebral|basilar|ophthalmic|maxillary|occipital|meningeal/i.test(nameLower) || yFrac > 0.84) return 'cranium';
        if (/brachial|radial|ulnar|axillary|cephalic|basilic|palmar|subclavian|cubital|digital.*hand/i.test(nameLower) || Math.abs(worldCenter.x) > 0.165) return 'upperLimb';
        if (/femoral|popliteal|tibial|fibular|peroneal|saphenous|plantar|dorsalis|genicular|profunda femoris/i.test(nameLower) || yFrac < 0.47) return 'lowerLimb';
        if (/iliac|pelvic|gluteal|pudendal|vesical|rectal|gonadal|testicular|ovarian|obturator/i.test(nameLower) || yFrac < 0.56) return 'pelvis';
        if (/aorta.*thoracic|ascending aorta|aortic arch|pulmonary|coronary|superior vena cava|brachiocephalic|azygos|hemiazygos|intercostal|internal thoracic|mammary|pericard/i.test(nameLower) || yFrac > 0.69) return 'thorax';
        return 'spine';
      };

      const VEIN_NAME_RX = /\b(vein|veins|vena|venous|jugular|saphenous|azygos|hemiazygos|portal|sinus|cephalic|basilic|cava|venule)\b|_v\b|vein|vena/i;
      const ARTERY_NAME_RX = /\b(artery|arteries|arterial|aorta|aortic|carotid|subclavian|pulmonary trunk|celiac|mesenteric|trunk)\b|_a\b|artery|aorta/i;

      // Clean minimal bone-anchored fallback ONLY if offline / CDN unreachable
      const buildOfflineMinimalVessels = () => {
        addStructure({
          system: 'artery', name: 'Ascending Aorta, Arch & Descending Aorta (Fallback)', latin: 'Aorta',
          region: 'thorax', side: 'Midline', rStart: 0.0105, rEnd: 0.0072, segs: 36, radial: 12,
          points: [
            [HEART_POS.x, HEART_POS.y - 0.01, HEART_POS.z + 0.005],
            aoArchTop, aoDescTop, aoT12, aoBifurc
          ],
          origin: 'Left Ventricle', desc: 'Offline fallback systemic arterial trunk (connect online for full NIH/HuBMAP 3D Blood Vasculature).'
        });
        addStructure({
          system: 'vein', name: 'Superior & Inferior Vena Cava (Fallback)', latin: 'Vena cava',
          region: 'thorax', side: 'Right', rStart: 0.0095, rEnd: 0.0085, segs: 30, radial: 12,
          points: [
            [-0.022, aoArchTop[1] + 0.018, HEART_POS.z - 0.004],
            [-0.022, HEART_POS.y - 0.010, HEART_POS.z - 0.006],
            [-0.018, aoT12[1], aoT12[2] + 0.006],
            [-0.014, aoBifurc[1] - 0.012, aoBifurc[2]]
          ],
          origin: 'Systemic Venous Return', desc: 'Offline fallback caval trunk (connect online for full NIH/HuBMAP 3D Blood Vasculature).'
        });
      };

      // Stream Real HuBMAP HRA Blood Vasculature Male v1.3 GLB asynchronously
      const bodyBox = new THREE.Box3();
      boneMeshes.forEach(m => bodyBox.expandByObject(m));
      if (bodyBox.isEmpty()) {
        bodyBox.set(new THREE.Vector3(-0.35, 0.0, -0.14), new THREE.Vector3(0.35, 1.74, 0.14));
      }
      const bodySize = bodyBox.getSize(new THREE.Vector3());
      const bodyCenter = bodyBox.getCenter(new THREE.Vector3());

      const vascToken = (window.__vascLoadToken = (window.__vascLoadToken || 0) + 1);
      const vascUrls = [
        ...(window.location.protocol.startsWith('http') && window.location.search.includes('local=1')
          ? ['./assets/organs/vasculature.glb']
          : []),
        'https://cdn.humanatlas.io/digital-objects/ref-organ/blood-vasculature-male/v1.3/assets/3d-vh-m-blood-vasculature.glb'
      ];

      const vascLoader = new GLTFLoader();
      vascLoader.setMeshoptDecoder(MeshoptDecoder);
      vascLoader.setKTX2Loader(ktx2Loader);

      const loadVascGLB = async (urls) => {
        let lastErr = null;
        for (let i = 0; i < urls.length; i++) {
          try {
            const gltf = await new Promise((resolve, reject) => vascLoader.load(urls[i], resolve, undefined, reject));
            return { gltf, url: urls[i] };
          } catch (e) {
            lastErr = e;
          }
        }
        throw lastErr || new Error('Vasculature GLB unavailable');
      };

      loadVascGLB(vascUrls)
        .then(({ gltf }) => {
          if (vascToken !== window.__vascLoadToken) return;
          const rawRoot = gltf.scene;
          rawRoot.updateMatrixWorld(true);

          const vBox = new THREE.Box3().setFromObject(rawRoot);
          const vSize = vBox.getSize(new THREE.Vector3());
          const vCenter = vBox.getCenter(new THREE.Vector3());

          // Register full-body HuBMAP vasculature to live ecorche skeleton:
          // Align height to ~89.5% of skeleton height (vertex cranial sinuses to ankle/foot arches),
          // X centered on live vertebral midline, Z anchored to anterior thoracic/lumbar spine.
          const targetH = Math.max(1.35, bodySize.y * 0.895);
          const scale = targetH / Math.max(vSize.y, 0.001);
          const targetMinY = bodyBox.min.y + bodySize.y * 0.032;
          const targetZ = (spineT12[2] + sternCenter[2]) * 0.5 - 0.004;

          const regGroup = new THREE.Group();
          regGroup.position.set(
            spineMidT[0],
            targetMinY + targetH * 0.5,
            targetZ
          );
          rawRoot.scale.setScalar(scale);
          rawRoot.position.set(-vCenter.x * scale, -vCenter.y * scale, -vCenter.z * scale);
          regGroup.add(rawRoot);
          regGroup.updateMatrixWorld(true);

          let arteryCount = 0;
          let veinCount = 0;

          rawRoot.traverse((obj) => {
            if (!obj.isMesh || !obj.geometry) return;

            // Bake registered world transform into geometry so arteries & veins live cleanly in separate groups
            const geom = obj.geometry.clone();
            geom.applyMatrix4(obj.matrixWorld);
            applyVascularScaleInvariantUVs(geom);
            geom.computeBoundingBox();
            geom.computeBoundingSphere();

            const mBox = geom.boundingBox;
            const worldCenter = mBox.getCenter(new THREE.Vector3());
            const mSize = mBox.getSize(new THREE.Vector3());
            const maxDim = Math.max(mSize.x, mSize.y, mSize.z);
            const distFromHeart = worldCenter.distanceTo(HEART_POS);

            const rawName = obj.name || (obj.parent && obj.parent.name) || 'Blood Vessel';
            let cleanName = prettifyVesselName(rawName);
            const lowerName = cleanName.toLowerCase();

            // Auto-fix verified HuBMAP blood-vasculature-male v1.3 erratum:
            // Left and right renal artery node names are swapped in the source GLB!
            if (/renal\s+artery/i.test(cleanName)) {
              const trueSide = worldCenter.x >= spineMidT[0] ? 'Left' : 'Right';
              cleanName = `${trueSide} Renal Artery`;
            }

            // Classify Vein vs. Artery using anatomical name + original GLB base color tie-breaker
            let isVein = false;
            if (VEIN_NAME_RX.test(lowerName) && !/artery|aorta/i.test(lowerName)) {
              isVein = true;
            } else if (ARTERY_NAME_RX.test(lowerName)) {
              isVein = false;
            } else if (obj.material && obj.material.color) {
              const c = obj.material.color;
              isVein = c.b > c.r * 1.05;
            }

            const system = isVein ? 'vein' : 'artery';
            const mat = isVein ? sharedVeinMat : pickArteryBucketMat(distFromHeart);
            const side = worldCenter.x > spineMidT[0] + 0.015
              ? 'Left'
              : (worldCenter.x < spineMidT[0] - 0.015 ? 'Right' : 'Midline');
            const region = inferVesselRegion(lowerName, worldCenter, bodyBox);

            const mesh = new THREE.Mesh(geom, mat);
            mesh.castShadow = maxDim >= 0.09; // Major trunks cast shadows; tiny twigs skip shadow pass
            mesh.receiveShadow = true;

            const item = {
              id: `nv_${nvId++}`,
              system,
              name: cleanName,
              latin: isVein ? 'Vas venosum (HuBMAP VCCF)' : 'Vas arteriosum (HuBMAP VCCF)',
              region,
              division: isVein ? 'Venous' : 'Arterial',
              side,
              type: 'NIH Visible Human Male · HuBMAP HRA',
              fma: 'VCCF · CC BY 4.0',
              desc: `Medically segmented 3D ${isVein ? 'venous' : 'arterial'} vessel from the NIH Visible Human Male Blood Vasculature reference organ (HuBMAP HRA VCCF, Boppana et al., Scientific Data 2023, doi:10.1038/s41597-023-02018-0).`,
              mesh,
              distFromHeart
            };

            mesh.userData = {
              name: cleanName,
              layer: system,
              side: side.toLowerCase(),
              regionKey: region,
              catalogItem: item,
              baseMaterial: mat,
              basePos: new THREE.Vector3(0, 0, 0),
              worldCenter,
              worldScaleFactor: 1.0,
              distFromHeart
            };

            if (isVein) {
              veinGroup.add(mesh);
              veinMeshes.push(mesh);
              veinCount++;
            } else {
              arteryGroup.add(mesh);
              arteryMeshes.push(mesh);
              arteryCount++;
            }
            neuroItems.push(item);
          });

          if (typeof invalidatePickCache === 'function') invalidatePickCache();
          if (typeof requestShadowUpdate === 'function') requestShadowUpdate();
          if (typeof renderBoneList === 'function' && (state.activeSystem === 'artery' || state.activeSystem === 'vein')) {
            renderBoneList();
          }
          if (typeof showToast === 'function') {
            showToast(`Loaded NIH/HuBMAP 3D Vasculature (${arteryCount} arteries · ${veinCount} veins)`);
          }
        })
        .catch((err) => {
          console.warn('HuBMAP 3D Vasculature CDN fallback:', err);
          if (vascToken !== window.__vascLoadToken) return;
          buildOfflineMinimalVessels();
          if (typeof invalidatePickCache === 'function') invalidatePickCache();
          if (typeof requestShadowUpdate === 'function') requestShadowUpdate();
        });

      // =======================================================================
      // C. NERVOUS SYSTEM (BONE-ANCHORED, PEARLESCENT IVORY-OCHRE EPINEURIUM)
      // =======================================================================
      // 1. Central Nervous System: Brainstem, Spinal Cord & Cauda Equina (Inside Vertebral Canal!)
      const cordC1  = [0.0, spineTop[1], spineTop[2] - 0.006];
      const cordT6  = [0.0, spineMidT[1], spineMidT[2] - 0.012];
      const cordL1  = [0.0, spineT12[1] - 0.042, spineT12[2] - 0.010];
      addStructure({
        system: 'nerve', name: 'Brainstem & Spinal Cord (C1–L1)', latin: 'Medulla spinalis',
        region: 'spine', side: 'Midline', rStart: 0.0064, rEnd: 0.0044, segs: 36, radial: 12,
        points: [
          [0.0, sella[1] - 0.004, sella[2] - 0.022],
          [0.0, clivus[1] - 0.014, clivus[2] - 0.010],
          cordC1,
          [0.0, (cordC1[1] + cordT6[1]) * 0.5, (cordC1[2] + cordT6[2]) * 0.5 - 0.004],
          cordT6,
          [0.0, spineT12[1], spineT12[2] - 0.012],
          cordL1
        ],
        origin: 'Central Nervous System', desc: 'Courses cleanly inside the vertebral canal from the foramen magnum to the conus medullaris (L1/L2).'
      });
      [-0.0032, 0.0, 0.0032].forEach((ox, idx) => {
        addStructure({
          system: 'nerve', name: idx === 1 ? 'Cauda Equina & Filum Terminale' : `Cauda Equina Root Bundle ${idx === 0 ? 'Right' : 'Left'}`,
          latin: 'Cauda equina', region: 'spine', side: idx === 1 ? 'Midline' : idx === 0 ? 'Right' : 'Left',
          rStart: 0.0017, rEnd: 0.0010, segs: 20, radial: 7,
          points: [
            [ox * 0.6, cordL1[1], cordL1[2]],
            [ox, spineL4[1] + 0.015, spineL4[2] - 0.026],
            [ox * 1.3, sacrumMid[1] + 0.035, sacrumMid[2] - 0.002],
            [ox, sacrumMid[1] - 0.035, sacrumMid[2] - 0.004]
          ],
          origin: 'Conus Medullaris (L1/L2)', desc: 'Lumbosacral nerve roots descending inside the lumbar cistern and sacral canal.'
        });
      });

      // 2. Complete 12 Pairs of Cranial Nerves (CN I – CN XII) Anchored Directly to Sella / Skull Base!
      addBilateral({
        system: 'nerve', name: 'Olfactory Bulb & Tract (CN I)', latin: 'Bulbus et tractus olfactorius',
        region: 'cranium', rStart: 0.0013, rEnd: 0.0020, segs: 20, radial: 8,
        pointsFn: (side, s) => [[0.007 * s, sella[1] + 0.008, sella[2] + 0.010], [0.006 * s, sella[1] + 0.009, sella[2] + 0.030], [0.005 * s, sella[1] + 0.008, sella[2] + 0.048]],
        origin: 'Telencephalon (Cribriform Plate)', desc: 'Rests directly over the ethmoid cribriform plate conveying smell.'
      });
      addStructure({
        system: 'nerve', name: 'Optic Chiasm (CN II Decussation)', latin: 'Chiasma opticum',
        region: 'cranium', side: 'Midline', rStart: 0.0023, rEnd: 0.0023, segs: 16, radial: 8,
        points: [[0.007, sella[1], sella[2] + 0.002], [0.0, sella[1], sella[2] + 0.004], [-0.007, sella[1], sella[2] + 0.002]],
        origin: 'Diencephalon (Suprasellar)', desc: 'Rests directly above the sella turcica and flanked by the internal carotids.'
      });
      addBilateral({
        system: 'nerve', name: 'Optic Nerve (CN II)', latin: 'Nervus opticus',
        region: 'cranium', rStart: 0.0021, rEnd: 0.0018, segs: 22, radial: 9,
        pointsFn: (side, s) => [[0.006 * s, sella[1], sella[2] + 0.003], [0.018 * s, sella[1] - 0.002, sella[2] + 0.032], [0.030 * s, sella[1] - 0.003, sella[2] + 0.061]],
        origin: 'Optic Chiasm → Optic Canal', desc: 'Passes cleanly through the sphenoid optic canal into the orbit.'
      });
      addBilateral({
        system: 'nerve', name: 'Oculomotor Nerve (CN III)', latin: 'Nervus oculomotorius',
        region: 'cranium', rStart: 0.0013, rEnd: 0.00095, segs: 22, radial: 8,
        pointsFn: (side, s) => [[0.004 * s, sella[1], sella[2] - 0.016], [0.013 * s, sella[1] - 0.002, sella[2]], [0.022 * s, sella[1] - 0.003, sella[2] + 0.028], [0.029 * s, sella[1] - 0.001, sella[2] + 0.054]],
        origin: 'Midbrain (Interpeduncular Fossa)', desc: 'Passes cleanly between PCA and SCA through the superior orbital fissure.'
      });
      addBilateral({
        system: 'nerve', name: 'Trochlear Nerve (CN IV)', latin: 'Nervus trochlearis',
        region: 'cranium', rStart: 0.00085, rEnd: 0.00065, segs: 24, radial: 7,
        pointsFn: (side, s) => [[0.005 * s, sella[1] - 0.003, sella[2] - 0.028], [0.014 * s, sella[1] - 0.004, sella[2] - 0.016], [0.018 * s, sella[1] - 0.004, sella[2] + 0.008], [0.027 * s, sella[1] + 0.002, sella[2] + 0.050]],
        origin: 'Dorsal Midbrain', desc: 'Wraps anteriorly around the cerebral peduncle into the superior orbital fissure.'
      });
      addGanglion(0.024, sella[1] - 0.012, sella[2] - 0.006, 0.0036, 'Left Trigeminal (Gasserian) Ganglion', 'Sensory ganglion of CN V seated in Meckel cave on the petrous temporal apex.');
      addGanglion(-0.024, sella[1] - 0.012, sella[2] - 0.006, 0.0036, 'Right Trigeminal (Gasserian) Ganglion', 'Sensory ganglion of CN V seated in Meckel cave on the petrous temporal apex.');
      addBilateral({
        system: 'nerve', name: 'Trigeminal Nerve Root & V1 Ophthalmic (CN V1)', latin: 'Nervus ophthalmicus (V1)',
        region: 'facial', rStart: 0.0022, rEnd: 0.00095, segs: 26, radial: 8,
        pointsFn: (side, s) => [[0.011 * s, sella[1] - 0.009, sella[2] - 0.019], [0.024 * s, sella[1] - 0.012, sella[2] - 0.006], [0.026 * s, sella[1], sella[2] + 0.030], [0.026 * s, sella[1] + 0.018, sella[2] + 0.070]],
        origin: 'Pons → Trigeminal Ganglion → Superior Orbital Fissure', desc: 'First division of CN V carrying sensation from cornea, upper eyelid, and forehead.'
      });
      addBilateral({
        system: 'nerve', name: 'Trigeminal Nerve — V2 Maxillary (CN V2)', latin: 'Nervus maxillaris (V2)',
        region: 'facial', rStart: 0.0017, rEnd: 0.00095, segs: 24, radial: 8,
        pointsFn: (side, s) => [
          [0.024 * s, sella[1] - 0.012, sella[2] - 0.006],
          [0.032 * s, sella[1] - 0.022, sella[2] + 0.020],
          B.ptOnBone(/maxilla/, side, 0.72, 0.72, 0.90, [0.003, 0, 0.004], [0.032, 1.584, 0.072]),
          B.ptOnBone(/maxilla/, side, 0.42, 0.50, 0.96, [0.002, 0, 0.005], [0.020, 1.578, 0.092])
        ],
        origin: 'Trigeminal Ganglion → Foramen Rotundum', desc: 'Exits foramen rotundum and infraorbital foramen to innervate the cheek and maxillary teeth.'
      });
      addBilateral({
        system: 'nerve', name: 'Trigeminal Nerve — V3 Mandibular (CN V3)', latin: 'Nervus mandibularis (V3)',
        region: 'facial', rStart: 0.0019, rEnd: 0.00095, segs: 26, radial: 8,
        pointsFn: (side, s) => [
          [0.024 * s, sella[1] - 0.012, sella[2] - 0.006],
          B.ptOnBone(/mandible/, side, 0.80, 0.78, 0.30, [-0.003, 0, 0], [0.038, 1.582, 0.018]),
          B.ptOnBone(/mandible/, side, 0.78, 0.32, 0.55, [0.002, 0, 0.002], [0.042, 1.548, 0.044]),
          B.ptOnBone(/mandible/, side, 0.38, 0.22, 0.92, [0.002, 0, 0.005], [0.022, 1.530, 0.084])
        ],
        origin: 'Trigeminal Ganglion → Foramen Ovale', desc: 'Enters the mandibular foramen and runs through the mandibular canal to the mental foramen.'
      });
      addBilateral({
        system: 'nerve', name: 'Abducens Nerve (CN VI)', latin: 'Nervus abducens',
        region: 'cranium', rStart: 0.00095, rEnd: 0.00075, segs: 22, radial: 7,
        pointsFn: (side, s) => [[0.005 * s, clivus[1] + 0.001, clivus[2] + 0.002], [0.014 * s, sella[1] - 0.010, sella[2] - 0.006], [0.022 * s, sella[1] - 0.006, sella[2] + 0.024], [0.036 * s, sella[1] - 0.004, sella[2] + 0.054]],
        origin: 'Pontomedullary Junction → Cavernous Sinus', desc: 'Courses through Dorello canal and the cavernous sinus to the lateral rectus muscle.'
      });
      addBilateral({
        system: 'nerve', name: 'Facial Nerve (CN VII)', latin: 'Nervus facialis',
        region: 'facial', rStart: 0.0017, rEnd: 0.00095, segs: 28, radial: 8,
        pointsFn: (side, s) => [
          [0.013 * s, clivus[1], clivus[2]],
          B.ptOnBone(/temporal/, side, 0.65, 0.42, 0.42, [0, 0, 0], [0.045, 1.594, -0.008]),
          B.ptOnBone(/mandible/, side, 0.96, 0.62, 0.25, [0.006, 0, 0.004], [0.060, 1.568, 0.014]),
          B.ptOnBone(/zygomatic|maxilla/, side, 0.85, 0.40, 0.85, [0.005, -0.006, 0.006], [0.050, 1.568, 0.058])
        ],
        origin: 'Pontomedullary Junction → Stylomastoid Foramen', desc: 'Traverses the facial canal of the temporal bone to innervate the muscles of facial expression.'
      });
      addBilateral({
        system: 'nerve', name: 'Vestibulocochlear Nerve (CN VIII)', latin: 'Nervus vestibulocochlearis',
        region: 'ossicles', rStart: 0.0016, rEnd: 0.0012, segs: 20, radial: 8,
        pointsFn: (side, s) => [[0.015 * s, clivus[1], clivus[2] - 0.002], [0.035 * s, clivus[1] + 0.004, clivus[2] - 0.001], [0.050 * s, clivus[1] + 0.007, clivus[2] - 0.001]],
        origin: 'Pontomedullary Junction → Internal Acoustic Meatus', desc: 'Enters the internal acoustic meatus directly to the cochlea and vestibular apparatus.'
      });
      addBilateral({
        system: 'nerve', name: 'Glossopharyngeal Nerve (CN IX)', latin: 'Nervus glossopharyngeus',
        region: 'cranium', rStart: 0.0012, rEnd: 0.00085, segs: 22, radial: 7,
        pointsFn: (side, s) => [[0.012 * s, clivus[1] - 0.007, clivus[2] - 0.004], [0.034 * s, clivus[1] - 0.014, clivus[2] + 0.002], [0.034 * s, clivus[1] - 0.042, clivus[2] + 0.028], [0.016 * s, clivus[1] - 0.046, clivus[2] + 0.058]],
        origin: 'Lateral Medulla → Jugular Foramen', desc: 'Exits the jugular foramen to innervate the pharynx and posterior third of the tongue.'
      });
      addBilateral({
        system: 'nerve', name: 'Vagus Nerve (CN X)', latin: 'Nervus vagus',
        region: 'thorax', rStart: 0.0019, rEnd: 0.0013, segs: 32, radial: 8,
        pointsFn: (side, s) => [
          [0.014 * s, clivus[1] - 0.010, clivus[2] - 0.004],
          [0.034 * s, spineTop[1] - 0.040, spineTop[2] + 0.032],
          [0.031 * s, aoArchTop[1] + 0.022, aoArchTop[2] - 0.002],
          [0.021 * s, spineMidT[1] + 0.025, spineMidT[2] + 0.032],
          [0.014 * s, aoT12[1] + 0.022, aoT12[2] + 0.010]
        ],
        origin: 'Medulla Oblongata → Jugular Foramen', desc: 'Descends inside the carotid sheath between internal jugular vein and carotid artery into the thorax.'
      });
      addBilateral({
        system: 'nerve', name: 'Accessory Nerve (CN XI)', latin: 'Nervus accessorius',
        region: 'spine', rStart: 0.0013, rEnd: 0.00095, segs: 26, radial: 7,
        pointsFn: (side, s) => [
          [0.010 * s, spineTop[1] - 0.015, spineTop[2] - 0.002],
          [0.014 * s, clivus[1] - 0.014, clivus[2] - 0.008],
          [0.036 * s, clivus[1] - 0.020, clivus[2]],
          [0.056 * s, spineTop[1] - 0.045, spineTop[2] + 0.014],
          B.ptOnBone(/clavicle|scapula/, side, 0.58, 0.85, 0.15, [0, 0.006, -0.010], [0.088, 1.438, -0.034])
        ],
        origin: 'Spinal C1–C5 → Foramen Magnum → Jugular Foramen', desc: 'Ascends through the foramen magnum and exits the jugular foramen to power SCM and trapezius.'
      });
      addBilateral({
        system: 'nerve', name: 'Hypoglossal Nerve (CN XII)', latin: 'Nervus hypoglossus',
        region: 'cranium', rStart: 0.0012, rEnd: 0.00085, segs: 22, radial: 7,
        pointsFn: (side, s) => [[0.007 * s, clivus[1] - 0.016, clivus[2] - 0.004], [0.022 * s, clivus[1] - 0.024, clivus[2] + 0.004], [0.028 * s, clivus[1] - 0.046, clivus[2] + 0.030], [0.010 * s, clivus[1] - 0.050, clivus[2] + 0.066]],
        origin: 'Pre-olivary Medulla → Hypoglossal Canal', desc: 'Exits the hypoglossal canal to power all intrinsic and extrinsic tongue muscles.'
      });
      addBilateral({
        system: 'nerve', name: 'Phrenic Nerve (C3–C5)', latin: 'Nervus phrenicus',
        region: 'thorax', rStart: 0.0015, rEnd: 0.0011,
        pointsFn: (side, s) => [
          [0.026 * s, (spineTop[1] + aoArchTop[1]) * 0.52, spineTop[2] + 0.008],
          [0.042 * s, aoArchTop[1] + 0.022, HEART_POS.z - 0.012],
          [0.050 * s, HEART_POS.y - 0.012, HEART_POS.z + 0.002],
          [0.056 * s, aoT12[1] + 0.065, HEART_POS.z]
        ],
        origin: 'Cervical Plexus (C3, C4, C5)', desc: 'Descends over the anterior scalene and flanks the pericardium to innervate the diaphragm.'
      });

      // 3. Sympathetic Chain & 12 Pairs of Intercostal Nerves (Traced Directly on Rib Subcostal Grooves!)
      addBilateral({
        system: 'nerve', name: 'Sympathetic Chain (Paravertebral Trunk)', latin: 'Truncus sympathicus',
        region: 'spine', rStart: 0.0015, rEnd: 0.0013,
        pointsFn: (side, s) => [
          [0.021 * s, (spineTop[1] + aoArchTop[1]) * 0.52, spineTop[2] + 0.002],
          [0.025 * s, aoDescTop[1], spineMidT[2] + 0.006],
          [0.025 * s, spineMidT[1] - 0.045, spineMidT[2] + 0.002],
          [0.021 * s, aoT12[1] - 0.065, aoBifurc[2] - 0.012],
          [0.017 * s, sacrumMid[1] + 0.025, sacrumMid[2] + 0.010]
        ],
        origin: 'Autonomic Nervous System', desc: 'Paired ganglionated sympathetic trunks hugging the anterolateral vertebral bodies.'
      });
      for (let g = 0; g < 10; g++) {
        const t = g / 9;
        const gy = (aoArchTop[1] + 0.045) * (1 - t) + (aoBifurc[1] - 0.01) * t;
        const gz = spineMidT[2] + 0.010 - Math.sin(t * Math.PI) * 0.010;
        addGanglion(0.024, gy, gz, 0.0029, `Left Sympathetic Ganglion ${g + 1}`, 'Paravertebral sympathetic ganglion relay node.');
        addGanglion(-0.024, gy, gz, 0.0029, `Right Sympathetic Ganglion ${g + 1}`, 'Paravertebral sympathetic ganglion relay node.');
      }
      // (Removed floating intercostal nerve bars — keeping clean paravertebral sympathetic chain & ganglia)

      // 4. Brachial Plexus & Upper Limb Nerves — SAMPLED DIRECTLY ON HUMERUS, RADIUS, ULNA & HAND!
      addBilateral({
        system: 'nerve', name: 'Brachial Plexus (C5–T1 Roots & Cords)', latin: 'Plexus brachialis',
        region: 'pectoral', rStart: 0.0034, rEnd: 0.0030,
        pointsFn: (side, s) => [
          [0.018 * s, (spineTop[1] + aoArchTop[1]) * 0.44, spineTop[2] - 0.002],
          B.ptOnBone(/clavicle/, side, 0.42, 0.45, 0.10, [0, 0.002, -0.014], [0.068, 1.428, -0.018]),
          B.ptOnBone(/clavicle/, side, 0.84, 0.20, 0.12, [0, -0.018, -0.010], [0.132, 1.396, -0.008]),
          B.sampleBoneSlice(/humerus/, side, 0.88, -1.0, -0.15, 0.007, [0.188, 1.345, -0.004])
        ],
        origin: 'Ventral Rami C5–T1', desc: 'Courses directly behind the clavicle alongside the subclavian artery into the axilla.'
      });
      addBilateral({
        system: 'nerve', name: 'Axillary Nerve (C5–C6)', latin: 'Nervus axillaris',
        region: 'pectoral', rStart: 0.0020, rEnd: 0.0013,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.88, -1.0, -0.15, 0.007, [0.182, 1.352, -0.006]),
          B.sampleBoneSlice(/humerus/, side, 0.86, 0.25, -1.0, 0.005, [0.206, 1.345, -0.024]),
          B.sampleBoneSlice(/humerus/, side, 0.84, 1.0, 0.20, 0.005, [0.222, 1.335, 0.004])
        ],
        origin: 'Posterior Cord (Brachial Plexus)', desc: 'Wraps tightly around the surgical neck of the humerus.'
      });
      addBilateral({
        system: 'nerve', name: 'Musculocutaneous Nerve (C5–C7)', latin: 'Nervus musculocutaneus',
        region: 'upperLimb', rStart: 0.0020, rEnd: 0.0012,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.86, -0.85, 0.45, 0.007, [0.188, 1.342, 0.002]),
          B.sampleBoneSlice(/humerus/, side, 0.54, 0.10, 1.0, 0.009, [0.212, 1.245, 0.018]),
          B.sampleBoneSlice(/humerus/, side, 0.18, 0.55, 1.0, 0.009, [0.236, 1.125, 0.024]),
          B.sampleBoneSlice(/radius/, side, 0.56, 0.85, 0.75, 0.007, [0.264, 0.965, 0.026])
        ],
        origin: 'Lateral Cord (Brachial Plexus)', desc: 'Descends anterior to the humerus to innervate the biceps and brachialis.'
      });
      addBilateral({
        system: 'nerve', name: 'Radial Nerve (C5–T1)', latin: 'Nervus radialis',
        region: 'upperLimb', rStart: 0.0026, rEnd: 0.0013,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.86, -0.95, -0.45, 0.006, [0.188, 1.342, -0.008]),
          B.sampleBoneSlice(/humerus/, side, 0.54, 0.25, -1.0, 0.004, [0.214, 1.235, -0.024]),
          B.sampleBoneSlice(/humerus/, side, 0.22, 1.0, -0.20, 0.004, [0.238, 1.135, -0.008]),
          B.sampleBoneSlice(/radius/, side, 0.68, 0.85, 0.45, 0.005, [0.262, 1.015, 0.012]),
          B.sampleBoneSlice(/radius/, side, 0.14, 0.95, 0.15, 0.004, [0.286, 0.855, 0.016])
        ],
        origin: 'Posterior Cord (Brachial Plexus)', desc: 'Hugs the exact posterior radial spiral groove of the humerus before curving over the lateral epicondyle.'
      });
      addBilateral({
        system: 'nerve', name: 'Median Nerve (C6–T1)', latin: 'Nervus medianus',
        region: 'upperLimb', rStart: 0.0026, rEnd: 0.0015,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.86, -0.95, 0.35, 0.007, [0.188, 1.342, 0.004]),
          B.sampleBoneSlice(/humerus/, side, 0.48, -0.80, 0.60, 0.006, [0.208, 1.225, 0.010]),
          B.sampleBoneSlice(/humerus/, side, 0.04, -0.25, 1.0, 0.007, [0.234, 1.080, 0.018]),
          B.sampleBoneSlice(/radius/, side, 0.48, -0.20, 1.0, 0.006, [0.256, 0.955, 0.020]),
          B.ptOnBone(/carpal|metacarpal/, side, 0.54, 0.95, 0.96, [0, 0, 0.004], [0.276, 0.822, 0.026]),
          B.ptOnBone(/metacarpal/, side, 0.58, 0.35, 0.98, [0, 0, 0.006], [0.286, 0.770, 0.036])
        ],
        origin: 'Lateral & Medial Cords', desc: 'Courses down the anterior forearm directly through the carpal tunnel into the palm.'
      });
      addBilateral({
        system: 'nerve', name: 'Ulnar Nerve (C8–T1)', latin: 'Nervus ulnaris',
        region: 'upperLimb', rStart: 0.0024, rEnd: 0.0014,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.86, -1.0, -0.25, 0.006, [0.186, 1.340, -0.004]),
          B.sampleBoneSlice(/humerus/, side, 0.44, -1.0, -0.45, 0.005, [0.198, 1.215, -0.008]),
          B.sampleBoneSlice(/humerus/, side, 0.04, -1.0, -0.85, 0.004, [0.214, 1.082, -0.018]),
          B.sampleBoneSlice(/ulna/, side, 0.52, -0.75, 0.65, 0.004, [0.236, 0.965, 0.004]),
          B.sampleBoneSlice(/ulna/, side, 0.04, -0.45, 0.92, 0.004, [0.260, 0.822, 0.018]),
          B.ptOnBone(/metacarpal/, side, 0.16, 0.42, 0.95, [0, 0, 0.004], [0.268, 0.775, 0.028])
        ],
        origin: 'Medial Cord (Brachial Plexus)', desc: 'Hugs the exact posterior groove of the medial humeral epicondyle (cubital tunnel) and ulna.'
      });
      addBilateral({
        system: 'nerve', name: 'Median Palmar Digital & Recurrent Thenar Nerves', latin: 'Nervi digitales palmares communes (n. mediani)',
        region: 'upperLimb', rStart: 0.0011, rEnd: 0.0006, segs: 20, radial: 6,
        pointsFn: (side) => [
          B.ptOnBone(/carpal|metacarpal/, side, 0.54, 0.95, 0.96, [0, 0, 0.004], [0.278, 0.812, 0.028]),
          B.ptOnBone(/metacarpal/, side, 0.72, 0.40, 0.98, [0, 0, 0.005], [0.288, 0.774, 0.036]),
          B.ptOnBone(/phalanx.*hand|metacarpal/, side, 0.76, 0.25, 0.98, [0, 0, 0.004], [0.296, 0.720, 0.040])
        ],
        origin: 'Median Nerve (Carpal Tunnel Exit)', desc: 'Innervates the thenar muscles and palmar sensory aspect of the lateral 3.5 digits.'
      });
      addBilateral({
        system: 'nerve', name: 'Ulnar Deep Motor Arch of Hand', latin: 'Ramus profundus nervi ulnaris',
        region: 'upperLimb', rStart: 0.0010, rEnd: 0.00065, segs: 20, radial: 6,
        pointsFn: (side) => [
          B.sampleBoneSlice(/ulna/, side, 0.04, -0.45, 0.92, 0.004, [0.262, 0.812, 0.020]),
          B.ptOnBone(/metacarpal/, side, 0.20, 0.68, 0.84, [0, 0, 0.003], [0.268, 0.788, 0.024]),
          B.ptOnBone(/metacarpal/, side, 0.54, 0.66, 0.84, [0, 0, 0.003], [0.282, 0.786, 0.026]),
          B.ptOnBone(/metacarpal/, side, 0.84, 0.70, 0.84, [0, 0, 0.003], [0.294, 0.790, 0.028])
        ],
        origin: 'Ulnar Nerve (Guyon Canal)', desc: 'Accompanies the deep palmar arterial arch across the metacarpal bases.'
      });

      // 5. Lumbar & Sacral Plexuses + Lower Limb Nerves — SAMPLED DIRECTLY ON FEMUR, TIBIA, FIBULA & FOOT!
      addBilateral({
        system: 'nerve', name: 'Femoral Nerve (L2–L4)', latin: 'Nervus femoralis',
        region: 'lowerLimb', rStart: 0.0034, rEnd: 0.0017,
        pointsFn: (side, s) => [
          [0.022 * s, aoBifurc[1] + 0.036, aoBifurc[2] - 0.018],
          B.ptOnBone(/hip bone|ilium/, side, 0.58, 0.58, 0.55, [0, 0, 0.008], [0.068, 0.935, -0.002]),
          B.sampleBoneSlice(/femur/, side, 0.92, 0.10, 1.0, 0.009, [0.106, 0.848, 0.038]),
          B.sampleBoneSlice(/femur/, side, 0.64, 0.25, 1.0, 0.008, [0.112, 0.725, 0.036]),
          B.sampleBoneSlice(/femur/, side, 0.34, 0.10, 1.0, 0.007, [0.106, 0.585, 0.028])
        ],
        origin: 'Lumbar Plexus (L2–L4)', desc: 'Passes lateral to the femoral artery over the anterior hip joint to power the quadriceps.'
      });
      addBilateral({
        system: 'nerve', name: 'Saphenous Nerve', latin: 'Nervus saphenus',
        region: 'lowerLimb', rStart: 0.0015, rEnd: 0.0009,
        pointsFn: (side) => [
          B.sampleBoneSlice(/femur/, side, 0.50, -0.45, 0.92, 0.008, [0.106, 0.655, 0.028]),
          B.sampleBoneSlice(/femur/, side, 0.08, -1.0, 0.15, 0.007, [0.082, 0.485, 0.010]),
          B.sampleBoneSlice(/tibia/, side, 0.52, -1.0, 0.35, 0.006, [0.076, 0.285, 0.012]),
          B.sampleBoneSlice(/tibia/, side, 0.08, -0.95, 0.55, 0.005, [0.078, 0.085, 0.024])
        ],
        origin: 'Femoral Nerve', desc: 'Accompanies the great saphenous vein along the medial tibia to the medial malleolus.'
      });
      addBilateral({
        system: 'nerve', name: 'Obturator Nerve (L2–L4)', latin: 'Nervus obturatorius',
        region: 'pelvis', rStart: 0.0022, rEnd: 0.0013,
        pointsFn: (side, s) => [
          [0.022 * s, aoBifurc[1] + 0.028, aoBifurc[2] - 0.016],
          B.ptOnBone(/hip bone|pubis/, side, 0.38, 0.45, 0.48, [0, 0, 0], [0.052, 0.905, -0.008]),
          B.ptOnBone(/hip bone|pubis|ischium/, side, 0.44, 0.18, 0.65, [0, 0, 0.004], [0.062, 0.818, 0.014]),
          B.sampleBoneSlice(/femur/, side, 0.64, -1.0, 0.15, 0.014, [0.068, 0.725, 0.012])
        ],
        origin: 'Lumbar Plexus (L2–L4)', desc: 'Threads through the obturator canal of the pelvis into the medial thigh.'
      });
      addBilateral({
        system: 'nerve', name: 'Sciatic Nerve (L4–S3)', latin: 'Nervus ischiadicus',
        region: 'lowerLimb', rStart: 0.0052, rEnd: 0.0043, segs: 28, radial: 12,
        pointsFn: (side, s) => [
          [0.024 * s, sacrumMid[1] + 0.032, sacrumMid[2] + 0.004],
          B.ptOnBone(/hip bone|ischium/, side, 0.56, 0.30, 0.16, [0, 0, -0.008], [0.074, 0.858, -0.056]),
          B.sampleBoneSlice(/femur/, side, 0.72, 0.10, -1.0, 0.009, [0.102, 0.765, -0.042]),
          B.sampleBoneSlice(/femur/, side, 0.44, 0.05, -1.0, 0.008, [0.104, 0.625, -0.032]),
          B.sampleBoneSlice(/femur/, side, 0.18, 0.0, -1.0, 0.009, [0.100, 0.515, -0.028])
        ],
        origin: 'Lumbosacral Plexus (L4–S3)', desc: 'Exits the greater sciatic notch and descends directly posterior to the femur before bifurcating above the knee.'
      });
      addBilateral({
        system: 'nerve', name: 'Tibial Nerve', latin: 'Nervus tibialis',
        region: 'lowerLimb', rStart: 0.0034, rEnd: 0.0017,
        pointsFn: (side) => [
          B.sampleBoneSlice(/femur/, side, 0.18, 0.0, -1.0, 0.009, [0.100, 0.515, -0.028]),
          B.sampleBoneSlice(/femur/, side, 0.02, 0.0, -1.0, 0.011, [0.098, 0.435, -0.030]),
          B.sampleBoneSlice(/tibia/, side, 0.52, -0.15, -1.0, 0.009, [0.094, 0.275, -0.028]),
          B.sampleBoneSlice(/tibia/, side, 0.16, -0.75, -0.82, 0.006, [0.084, 0.115, -0.020]),
          B.ptOnBone(/calcaneus|talus/, side, 0.10, 0.28, 0.60, [-0.004, 0, 0], [0.084, 0.036, 0.014])
        ],
        origin: 'Sciatic Bifurcation', desc: 'Descends posteriorly behind the tibia and medial malleolus into the tarsal tunnel.'
      });
      addBilateral({
        system: 'nerve', name: 'Medial Plantar Nerve', latin: 'Nervus plantaris medialis',
        region: 'lowerLimb', rStart: 0.0013, rEnd: 0.00075, segs: 20, radial: 6,
        pointsFn: (side) => [
          B.ptOnBone(/calcaneus|talus/, side, 0.10, 0.28, 0.60, [-0.004, 0, 0], [0.084, 0.036, 0.014]),
          B.ptOnBone(/metatarsal/, side, 0.18, 0.08, 0.26, [0, -0.005, 0], [0.083, 0.021, 0.078]),
          B.ptOnBone(/phalanx.*foot|metatarsal/, side, 0.22, 0.08, 0.88, [0, -0.004, 0], [0.086, 0.018, 0.158])
        ],
        origin: 'Tibial Nerve (Tarsal Tunnel)', desc: 'Hugs the medial plantar arch to innervate the medial 3.5 toes.'
      });
      addBilateral({
        system: 'nerve', name: 'Lateral Plantar Nerve', latin: 'Nervus plantaris lateralis',
        region: 'lowerLimb', rStart: 0.0013, rEnd: 0.00075, segs: 22, radial: 6,
        pointsFn: (side) => [
          B.ptOnBone(/calcaneus|talus/, side, 0.10, 0.28, 0.60, [-0.004, 0, 0], [0.084, 0.036, 0.014]),
          B.ptOnBone(/metatarsal/, side, 0.64, 0.06, 0.18, [0, -0.006, 0], [0.104, 0.020, 0.068]),
          B.ptOnBone(/metatarsal/, side, 0.88, 0.06, 0.50, [0, -0.006, 0], [0.120, 0.018, 0.112]),
          B.ptOnBone(/metatarsal/, side, 0.48, 0.08, 0.62, [0, -0.005, 0], [0.100, 0.020, 0.124])
        ],
        origin: 'Tibial Nerve (Tarsal Tunnel)', desc: 'Accompanies the lateral plantar artery and deep plantar arch across the sole.'
      });
      addBilateral({
        system: 'nerve', name: 'Common Fibular (Peroneal) & Deep Fibular Nerve', latin: 'Nervus fibularis communis',
        region: 'lowerLimb', rStart: 0.0028, rEnd: 0.0013,
        pointsFn: (side) => [
          B.sampleBoneSlice(/femur/, side, 0.18, 0.0, -1.0, 0.009, [0.100, 0.515, -0.028]),
          B.sampleBoneSlice(/fibula/, side, 0.96, 0.60, -0.80, 0.005, [0.118, 0.445, -0.020]),
          B.sampleBoneSlice(/fibula/, side, 0.86, 1.0, 0.25, 0.004, [0.130, 0.375, -0.004]),
          B.sampleBoneSlice(/tibia/, side, 0.54, 0.80, 0.75, 0.005, [0.116, 0.265, 0.016]),
          B.sampleBoneSlice(/tibia/, side, 0.12, 0.35, 1.0, 0.005, [0.104, 0.105, 0.024]),
          B.ptOnBone(/metatarsal/, side, 0.28, 0.94, 0.74, [0, 0.005, 0], [0.096, 0.034, 0.128])
        ],
        origin: 'Sciatic Bifurcation', desc: 'Wraps tightly around the exact neck of the fibula before descending beside the anterior tibial artery to the 1st toe webspace.'
      });
      addBilateral({
        system: 'nerve', name: 'Sural Nerve', latin: 'Nervus suralis',
        region: 'lowerLimb', rStart: 0.0015, rEnd: 0.0009,
        pointsFn: (side) => [
          B.sampleBoneSlice(/femur/, side, 0.02, 0.20, -1.0, 0.013, [0.102, 0.425, -0.032]),
          B.sampleBoneSlice(/fibula/, side, 0.62, 0.10, -1.0, 0.014, [0.112, 0.265, -0.042]),
          B.sampleBoneSlice(/fibula/, side, 0.12, 0.55, -0.88, 0.007, [0.118, 0.105, -0.024]),
          B.ptOnBone(/metatarsal/, side, 0.98, 0.45, 0.25, [0.005, 0, 0], [0.122, 0.035, 0.058])
        ],
        origin: 'Tibial + Common Fibular', desc: 'Descends behind the lateral malleolus alongside the small saphenous vein to the lateral foot.'
      });
      addBilateral({
        system: 'nerve', name: 'Pudendal Nerve (S2–S4)', latin: 'Nervus pudendus',
        region: 'pelvis', rStart: 0.0019, rEnd: 0.0011,
        pointsFn: (side, s) => [
          [0.022 * s, sacrumMid[1] - 0.012, sacrumMid[2] + 0.002],
          B.ptOnBone(/hip bone|ischium/, side, 0.45, 0.20, 0.20, [0, 0, -0.005], [0.058, 0.835, -0.048]),
          B.ptOnBone(/hip bone|ischium/, side, 0.40, 0.08, 0.45, [0, 0, 0], [0.054, 0.805, -0.018]),
          [0.024 * s, sacrumMid[1] - 0.088, sacrumMid[2] + 0.068]
        ],
        origin: 'Sacral Plexus (S2–S4)', desc: 'Loops around the ischial spine through the pudendal canal to the pelvic floor.'
      });
      return B;
    }
