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

      const addStructure = ({ system, name, latin, region, side, rStart, rEnd, points, origin, desc, segs = 28, radial = 11 }) => {
        if (!points || points.length < 2) return null;
        const geom = createTaperedTubeGeometry(points, rStart, rEnd, segs, radial, system);
        const mat = createVesselMaterial(system);
        const mesh = new THREE.Mesh(geom, mat);
        // Major vessels & nerves cast subtle micro-shadows onto underlying bones
        mesh.castShadow = rStart >= 0.0017;
        mesh.receiveShadow = true;

        const mid = points[Math.floor(points.length / 2)];
        const worldCenter = new THREE.Vector3(mid[0], mid[1], mid[2]);
        const distFromHeart = worldCenter.distanceTo(HEART_POS);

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
        const geom = new THREE.SphereGeometry(r, 12, 10);
        geom.scale(1.15, 0.85, 1.0);
        const mat = createVesselMaterial('nerve');
        const m = new THREE.Mesh(geom, mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        m.userData = {
          name,
          layer: 'nerve',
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
      // A. ARTERIAL SYSTEM (BONE-ANCHORED TO ACTUAL GLB SKELETON)
      // =======================================================================
      // 1. Aorta & Thoracic Core (hugging anterior-left vertebral bodies)
      const aoArchTop = [0.008, spineMidT[1] + 0.112, sternCenter[2] - 0.008];
      const aoDescTop = [0.014, spineMidT[1] + 0.068, spineMidT[2] + 0.020];
      const aoT12     = [0.005, spineT12[1], spineT12[2] + 0.018];
      const aoBifurc  = [0.001, spineL4[1], spineL4[2] + 0.006];

      addStructure({
        system: 'artery', name: 'Ascending Aorta & Aortic Arch', latin: 'Arcus aortae',
        region: 'thorax', side: 'Midline', rStart: 0.0110, rEnd: 0.0098, segs: 34, radial: 14,
        points: [
          [HEART_POS.x, HEART_POS.y - 0.01, HEART_POS.z + 0.005],
          [0.002, HEART_POS.y + 0.036, HEART_POS.z + 0.008],
          aoArchTop,
          [0.017, aoArchTop[1] + 0.002, aoDescTop[2] + 0.014],
          aoDescTop
        ],
        origin: 'Left Ventricle', desc: 'Primary systemic arterial trunk emerging from the left ventricle, arching over the left bronchus and descending along the left anterolateral thoracic spine.'
      });
      addStructure({
        system: 'artery', name: 'Descending Thoracic Aorta', latin: 'Aorta thoracica',
        region: 'thorax', side: 'Midline', rStart: 0.0098, rEnd: 0.0085, segs: 28, radial: 12,
        points: [aoDescTop, [0.011, (aoDescTop[1] + aoT12[1]) * 0.5, spineMidT[2] + 0.020], aoT12],
        origin: 'Aortic Arch (T4)', desc: 'Hugs the anterior-left aspect of thoracic vertebral bodies T4–T12, giving rise to 12 pairs of posterior intercostal arteries.'
      });
      addStructure({
        system: 'artery', name: 'Abdominal Aorta', latin: 'Aorta abdominalis',
        region: 'spine', side: 'Midline', rStart: 0.0085, rEnd: 0.0072, segs: 24, radial: 12,
        points: [aoT12, [0.003, (aoT12[1] + aoBifurc[1]) * 0.5, (aoT12[2] + aoBifurc[2]) * 0.5 + 0.002], aoBifurc],
        origin: 'Aortic Hiatus (T12)', desc: 'Descends directly anterior to the lumbar vertebral bodies L1–L4 before bifurcating into the common iliac arteries.'
      });
      addStructure({
        system: 'artery', name: 'Brachiocephalic Trunk', latin: 'Truncus brachiocephalicus',
        region: 'thorax', side: 'Right', rStart: 0.0052, rEnd: 0.0046,
        points: [
          [0.002, aoArchTop[1] - 0.002, aoArchTop[2] + 0.004],
          [-0.014, aoArchTop[1] + 0.016, aoArchTop[2] + 0.002],
          B.ptOnBone(/clavicle/, 'Right', 0.08, 0.40, 0.20, [0.004, -0.004, -0.012], [-0.026, 1.425, 0.008])
        ],
        origin: 'Aortic Arch', desc: 'First branch of the aortic arch; divides directly behind the right sternoclavicular joint into the right common carotid and right subclavian arteries.'
      });
      addStructure({
        system: 'artery', name: 'Pulmonary Trunk & Bifurcation', latin: 'Truncus pulmonalis',
        region: 'thorax', side: 'Midline', rStart: 0.0090, rEnd: 0.0068,
        points: [[HEART_POS.x - 0.006, HEART_POS.y - 0.018, HEART_POS.z + 0.020], [0.018, HEART_POS.y + 0.024, HEART_POS.z + 0.014], [0.024, HEART_POS.y + 0.042, HEART_POS.z - 0.002]],
        origin: 'Right Ventricle', desc: 'Carries deoxygenated blood from the right ventricle to the left and right pulmonary arteries.'
      });
      addBilateral({
        system: 'artery', name: 'Pulmonary Artery', latin: 'Arteria pulmonalis',
        region: 'thorax', rStart: 0.0062, rEnd: 0.0040,
        pointsFn: (side, s) => [[0.018 * s, HEART_POS.y + 0.038, HEART_POS.z - 0.004], [0.055 * s, HEART_POS.y + 0.034, HEART_POS.z - 0.010], [0.086 * s, HEART_POS.y + 0.020, HEART_POS.z - 0.014]],
        origin: 'Pulmonary Trunk', desc: 'Enters the pulmonary hilum alongside the main bronchus.'
      });
      addStructure({
        system: 'artery', name: 'Left Coronary Artery (LAD & Circumflex)', latin: 'Arteria coronaria sinistra',
        region: 'thorax', side: 'Left', rStart: 0.0024, rEnd: 0.0012,
        points: [[HEART_POS.x + 0.002, HEART_POS.y - 0.006, HEART_POS.z + 0.014], [HEART_POS.x + 0.022, HEART_POS.y - 0.014, HEART_POS.z + 0.026], [HEART_POS.x + 0.032, HEART_POS.y - 0.045, HEART_POS.z + 0.034], [HEART_POS.x + 0.034, HEART_POS.y - 0.072, HEART_POS.z + 0.028]],
        origin: 'Left Aortic Sinus', desc: 'Supplies the anterior interventricular septum, left ventricular wall, and cardiac apex.'
      });
      addStructure({
        system: 'artery', name: 'Right Coronary Artery (RCA)', latin: 'Arteria coronaria dextra',
        region: 'thorax', side: 'Right', rStart: 0.0022, rEnd: 0.0012,
        points: [[HEART_POS.x - 0.006, HEART_POS.y - 0.008, HEART_POS.z + 0.016], [HEART_POS.x - 0.026, HEART_POS.y - 0.020, HEART_POS.z + 0.026], [HEART_POS.x - 0.030, HEART_POS.y - 0.050, HEART_POS.z + 0.022], [HEART_POS.x - 0.010, HEART_POS.y - 0.068, HEART_POS.z + 0.010]],
        origin: 'Right Aortic Sinus', desc: 'Courses in the right atrioventricular sulcus to supply the SA/AV nodes and right ventricle.'
      });
      addBilateral({
        system: 'artery', name: 'Internal Thoracic (Mammary) Artery', latin: 'Arteria thoracica interna',
        region: 'thorax', rStart: 0.0022, rEnd: 0.0014,
        pointsFn: (side, s) => [
          B.ptOnBone(/clavicle/, side, 0.22, 0.35, 0.25, [0, -0.008, -0.008], [0.045, 1.40, 0.015]),
          B.ptOnBone(/sternum|manubrium/, null, 0.5, 0.80, 0.10, [0.028 * s, 0, -0.006], [0.032, 1.35, 0.082]),
          B.ptOnBone(/sternum/, null, 0.5, 0.40, 0.10, [0.026 * s, 0, -0.006], [0.029, 1.26, 0.090]),
          B.ptOnBone(/sternum|xiphoid/, null, 0.5, 0.05, 0.10, [0.026 * s, -0.03, -0.006], [0.027, 1.17, 0.082])
        ],
        origin: 'Subclavian Artery', desc: 'Descends directly posterior to the costal cartilages 1–6 just lateral to the sternal border.'
      });

      // 12 Pairs of Posterior Intercostal Arteries — TRACED DIRECTLY ON ACTUAL GLB RIB SUBCOSTAL GROOVES!
      for (let r = 1; r <= 12; r++) {
        addBilateral({
          system: 'artery', name: `Posterior Intercostal Artery ${r}`, latin: `Arteria intercostalis posterior ${r}`,
          region: 'thorax', rStart: 0.0015, rEnd: 0.00095, segs: 18, radial: 7,
          pointsFn: (side) => B.traceRibGroove(r, side, -0.0005, 0),
          origin: 'Thoracic Aorta', desc: `Hugs the exact inferior subcostal groove of Rib ${r} between the intercostal vein above and intercostal nerve below (V-A-N bundle).`
        });
      }

      // 2. Head & Neck Arteries + Complete Circle of Willis (Anchored to Sphenoid Sella & Mandible)
      addBilateral({
        system: 'artery', name: 'Common Carotid Artery', latin: 'Arteria carotis communis',
        region: 'cranium', rStart: 0.0042, rEnd: 0.0036,
        pointsFn: (side, s) => [
          B.ptOnBone(/clavicle/, side, 0.08, 0.35, 0.25, [0.002, -0.015, -0.010], [0.022, 1.40, 0.008]),
          [0.030 * s, (spineTop[1] + aoArchTop[1]) * 0.49, spineTop[2] + 0.034],
          [0.033 * s, spineTop[1] - 0.030, spineTop[2] + 0.034]
        ],
        origin: 'Aortic Arch (L) / Brachiocephalic (R)', desc: 'Ascends within the carotid sheath anterolateral to the cervical transverse processes, bifurcating at C4.'
      });
      addBilateral({
        system: 'artery', name: 'Internal Carotid Artery', latin: 'Arteria carotis interna',
        region: 'cranium', rStart: 0.0033, rEnd: 0.0022,
        pointsFn: (side, s) => [
          [0.033 * s, spineTop[1] - 0.030, spineTop[2] + 0.034],
          [0.034 * s, sella[1] - 0.044, sella[2] - 0.014],
          [0.022 * s, sella[1] - 0.014, sella[2] - 0.006],
          [0.014 * s, sella[1] - 0.001, sella[2]]
        ],
        origin: 'Common Carotid Bifurcation', desc: 'Enters the skull through the carotid canal of the petrous temporal bone and curves through the cavernous sinus into the Circle of Willis.'
      });
      addBilateral({
        system: 'artery', name: 'External Carotid & Superficial Temporal Artery', latin: 'Arteria carotis externa',
        region: 'facial', rStart: 0.0030, rEnd: 0.0013,
        pointsFn: (side, s) => [
          [0.033 * s, spineTop[1] - 0.030, spineTop[2] + 0.034],
          B.ptOnBone(/mandible/, side, 0.92, 0.55, 0.18, [0.004, 0, -0.006], [0.044, 1.565, 0.014]),
          B.ptOnBone(/temporal/, side, 0.95, 0.65, 0.55, [0.005, 0.008, 0.008], [0.062, 1.615, 0.012]),
          B.ptOnBone(/parietal|temporal/, side, 0.92, 0.52, 0.55, [0.004, 0.012, 0.002], [0.058, 1.675, 0.002])
        ],
        origin: 'Common Carotid Bifurcation', desc: 'Courses posterior to the mandibular ramus and ascends over the zygomatic arch onto the temporal fossa.'
      });
      addBilateral({
        system: 'artery', name: 'Facial Artery', latin: 'Arteria facialis',
        region: 'facial', rStart: 0.0019, rEnd: 0.0010,
        pointsFn: (side, s) => [
          B.ptOnBone(/mandible/, side, 0.85, 0.35, 0.28, [0.003, -0.006, 0], [0.042, 1.545, 0.014]),
          B.ptOnBone(/mandible/, side, 0.88, 0.12, 0.55, [0.005, -0.002, 0.006], [0.044, 1.535, 0.052]),
          B.ptOnBone(/maxilla/, side, 0.82, 0.35, 0.88, [0.004, 0, 0.006], [0.030, 1.565, 0.084]),
          B.ptOnBone(/maxilla|nasal/, side, 0.35, 0.88, 0.92, [0.003, 0, 0.005], [0.016, 1.605, 0.090])
        ],
        origin: 'External Carotid Artery', desc: 'Notches the inferior border of the mandible and winds obliquely across the maxilla toward the medial canthus.'
      });
      addBilateral({
        system: 'artery', name: 'Vertebral Artery', latin: 'Arteria vertebralis',
        region: 'spine', rStart: 0.0024, rEnd: 0.0019,
        pointsFn: (side, s) => [
          B.ptOnBone(/clavicle/, side, 0.22, 0.42, 0.20, [0, 0.002, -0.014], [0.038, 1.408, -0.006]),
          [0.022 * s, (aoArchTop[1] + spineTop[1]) * 0.48, spineTop[2] - 0.002],
          [0.021 * s, spineTop[1] - 0.036, spineTop[2] - 0.004],
          [0.019 * s, spineTop[1] + 0.005, spineTop[2] - 0.002],
          [0.007 * s, clivus[1] - 0.004, clivus[2] - 0.004]
        ],
        origin: 'Subclavian Artery', desc: 'Threads directly through the transverse foramina of C6–C1 and enters the foramen magnum to form the basilar artery.'
      });
      addStructure({
        system: 'artery', name: 'Basilar Artery', latin: 'Arteria basilaris',
        region: 'cranium', side: 'Midline', rStart: 0.0024, rEnd: 0.0020,
        points: [[0.0, clivus[1] - 0.004, clivus[2] - 0.004], [0.0, clivus[1] + 0.010, clivus[2] + 0.006], [0.0, sella[1] + 0.002, sella[2] - 0.010]],
        origin: 'Union of Vertebral Arteries', desc: 'Ascends along the clivus and anterior pons to bifurcate into the posterior cerebral arteries.'
      });
      addStructure({
        system: 'artery', name: 'Anterior Communicating Artery (AComA)', latin: 'Arteria communicans anterior',
        region: 'cranium', side: 'Midline', rStart: 0.0012, rEnd: 0.0012, segs: 16, radial: 8,
        points: [[0.006, sella[1] + 0.005, sella[2] + 0.013], [0.0, sella[1] + 0.006, sella[2] + 0.014], [-0.006, sella[1] + 0.005, sella[2] + 0.013]],
        origin: 'Circle of Willis (Anterior Bridge)', desc: 'Short transverse anastomosis uniting the left and right A1 anterior cerebral arteries.'
      });
      addBilateral({
        system: 'artery', name: 'Anterior Cerebral Artery (A1/A2 Pericallosal)', latin: 'Arteria cerebri anterior',
        region: 'cranium', rStart: 0.0016, rEnd: 0.00095, segs: 32, radial: 9,
        pointsFn: (side, s) => [
          [0.014 * s, sella[1] - 0.001, sella[2]],
          [0.006 * s, sella[1] + 0.005, sella[2] + 0.013],
          [0.004 * s, sella[1] + 0.028, sella[2] + 0.028],
          [0.004 * s, sella[1] + 0.056, sella[2] + 0.016],
          [0.005 * s, sella[1] + 0.066, sella[2] - 0.022]
        ],
        origin: 'Internal Carotid / Circle of Willis', desc: 'A1 enters the Circle of Willis; A2 arches over the corpus callosum supplying medial frontal and parietal cortex.'
      });
      addBilateral({
        system: 'artery', name: 'Posterior Communicating Artery (PComA)', latin: 'Arteria communicans posterior',
        region: 'cranium', rStart: 0.0012, rEnd: 0.0011, segs: 18, radial: 8,
        pointsFn: (side, s) => [
          [0.014 * s, sella[1] - 0.001, sella[2]],
          [0.013 * s, sella[1], sella[2] - 0.009],
          [0.009 * s, sella[1] + 0.002, sella[2] - 0.017]
        ],
        origin: 'Internal Carotid → PCA Anastomosis', desc: 'Completes the lateral wall of the Circle of Willis between the carotid and vertebrobasilar systems.'
      });
      addBilateral({
        system: 'artery', name: 'Middle Cerebral Artery (M1/M2 Superior Trunk)', latin: 'Arteria cerebri media',
        region: 'cranium', rStart: 0.0020, rEnd: 0.0010, segs: 32, radial: 10,
        pointsFn: (side, s) => [
          [0.014 * s, sella[1] - 0.001, sella[2]],
          [0.034 * s, sella[1] + 0.004, sella[2] + 0.004],
          [0.052 * s, sella[1] + 0.022, sella[2] - 0.002],
          [0.056 * s, sella[1] + 0.048, sella[2] - 0.022]
        ],
        origin: 'Internal Carotid / Circle of Willis', desc: 'Largest terminal carotid branch coursing along the lesser sphenoid wing into the Sylvian fissure.'
      });
      addBilateral({
        system: 'artery', name: 'Middle Cerebral Artery (M2 Inferior Temporal Trunk)', latin: 'Arteria cerebri media (ramus inferior)',
        region: 'cranium', rStart: 0.0014, rEnd: 0.00085, segs: 24, radial: 8,
        pointsFn: (side, s) => [
          [0.034 * s, sella[1] + 0.004, sella[2] + 0.004],
          [0.050 * s, sella[1] + 0.006, sella[2] - 0.012],
          [0.054 * s, sella[1] + 0.016, sella[2] - 0.042],
          [0.046 * s, sella[1] + 0.026, sella[2] - 0.066]
        ],
        origin: 'MCA Bifurcation (Sylvian Fissure)', desc: 'Inferior cortical division perfusing the lateral temporal lobe.'
      });
      addBilateral({
        system: 'artery', name: 'Posterior Cerebral Artery (P1/P2 Circle of Willis)', latin: 'Arteria cerebri posterior',
        region: 'cranium', rStart: 0.0017, rEnd: 0.00095, segs: 30, radial: 9,
        pointsFn: (side, s) => [
          [0.002 * s, sella[1] + 0.002, sella[2] - 0.010],
          [0.009 * s, sella[1] + 0.002, sella[2] - 0.017],
          [0.022 * s, sella[1] + 0.004, sella[2] - 0.032],
          [0.028 * s, sella[1] + 0.012, sella[2] - 0.062],
          [0.018 * s, sella[1] + 0.022, sella[2] - 0.086]
        ],
        origin: 'Basilar Bifurcation', desc: 'Wraps around the midbrain to perfuse the occipital visual cortex and inferior temporal lobe.'
      });
      addBilateral({
        system: 'artery', name: 'Ophthalmic Artery', latin: 'Arteria ophthalmica',
        region: 'cranium', rStart: 0.0012, rEnd: 0.00075, segs: 20, radial: 8,
        pointsFn: (side, s) => [
          [0.015 * s, sella[1] - 0.003, sella[2]],
          [0.019 * s, sella[1] - 0.003, sella[2] + 0.024],
          [0.028 * s, sella[1] - 0.004, sella[2] + 0.054]
        ],
        origin: 'Internal Carotid Siphon', desc: 'Enters the optic canal directly inferior to CN II to perfuse the retina and orbit.'
      });
      addBilateral({
        system: 'artery', name: 'Superior Cerebellar Artery (SCA)', latin: 'Arteria superior cerebelli',
        region: 'cranium', rStart: 0.0012, rEnd: 0.00075, segs: 22, radial: 7,
        pointsFn: (side, s) => [
          [0.002 * s, sella[1] - 0.001, sella[2] - 0.013],
          [0.018 * s, sella[1] - 0.004, sella[2] - 0.024],
          [0.032 * s, sella[1] - 0.008, sella[2] - 0.046],
          [0.026 * s, sella[1] - 0.010, sella[2] - 0.070]
        ],
        origin: 'Distal Basilar Artery', desc: 'Emerges just inferior to PCA (with CN III passing cleanly between them) to supply the superior cerebellum.'
      });
      addBilateral({
        system: 'artery', name: 'Anterior Inferior Cerebellar Artery (AICA)', latin: 'Arteria inferior anterior cerebelli',
        region: 'cranium', rStart: 0.0010, rEnd: 0.00065, segs: 20, radial: 7,
        pointsFn: (side, s) => [
          [0.002 * s, clivus[1] + 0.004, clivus[2] + 0.002],
          [0.018 * s, clivus[1], clivus[2] - 0.004],
          [0.036 * s, clivus[1] - 0.002, clivus[2] - 0.016]
        ],
        origin: 'Proximal Basilar Artery', desc: 'Supplies the anteroinferior cerebellum and inner ear via the labyrinthine artery.'
      });
      addBilateral({
        system: 'artery', name: 'Posterior Inferior Cerebellar Artery (PICA)', latin: 'Arteria inferior posterior cerebelli',
        region: 'cranium', rStart: 0.0011, rEnd: 0.00075, segs: 22, radial: 7,
        pointsFn: (side, s) => [
          [0.008 * s, clivus[1] - 0.008, clivus[2] - 0.007],
          [0.022 * s, clivus[1] - 0.012, clivus[2] - 0.018],
          [0.026 * s, clivus[1] - 0.008, clivus[2] - 0.038],
          [0.014 * s, clivus[1] - 0.010, clivus[2] - 0.052]
        ],
        origin: 'Intracranial Vertebral Artery', desc: 'Loops around the lateral medulla to perfuse the posteroinferior cerebellum.'
      });

      // 3. Abdominal Visceral Arteries (Anchored directly to Abdominal Aorta)
      addStructure({
        system: 'artery', name: 'Celiac Trunk (Hepatic, Splenic, Gastric)', latin: 'Truncus coeliacus',
        region: 'thorax', side: 'Midline', rStart: 0.0042, rEnd: 0.0024,
        points: [[aoT12[0], aoT12[1] - 0.004, aoT12[2]], [aoT12[0], aoT12[1] - 0.008, aoT12[2] + 0.026], [0.042, aoT12[1] + 0.004, aoT12[2] + 0.032], [0.072, aoT12[1] + 0.006, aoT12[2] + 0.010]],
        origin: 'Abdominal Aorta (T12)', desc: 'Primary foregut arterial trunk dividing into the left gastric, splenic, and common hepatic arteries.'
      });
      addStructure({
        system: 'artery', name: 'Common Hepatic Artery', latin: 'Arteria hepatica communis',
        region: 'thorax', side: 'Right', rStart: 0.0028, rEnd: 0.0019,
        points: [[aoT12[0], aoT12[1] - 0.008, aoT12[2] + 0.026], [-0.032, aoT12[1] + 0.006, aoT12[2] + 0.040], [-0.064, aoT12[1] + 0.028, aoT12[2] + 0.038]],
        origin: 'Celiac Trunk', desc: 'Delivers oxygenated blood to the liver, gallbladder, stomach, and duodenum.'
      });
      addStructure({
        system: 'artery', name: 'Superior Mesenteric Artery (SMA)', latin: 'Arteria mesenterica superior',
        region: 'spine', side: 'Midline', rStart: 0.0040, rEnd: 0.0019,
        points: [[aoT12[0], aoT12[1] - 0.028, aoT12[2] + 0.002], [0.005, aoT12[1] - 0.052, aoT12[2] + 0.034], [0.002, aoT12[1] - 0.105, aoT12[2] + 0.056], [-0.022, aoBifurc[1] - 0.010, aoBifurc[2] + 0.056]],
        origin: 'Abdominal Aorta (L1)', desc: 'Supplies the entire midgut: distal duodenum, jejunum, ileum, cecum, and proximal colon.'
      });
      addBilateral({
        system: 'artery', name: 'Renal Artery', latin: 'Arteria renalis',
        region: 'spine', rStart: 0.0034, rEnd: 0.0024,
        pointsFn: (side, s) => [[aoT12[0], aoT12[1] - 0.048, aoT12[2]], [0.032 * s, aoT12[1] - 0.052, aoT12[2] - 0.004], [0.064 * s, aoT12[1] - 0.050, aoT12[2] - 0.006]],
        origin: 'Abdominal Aorta (L1–L2)', desc: 'Carries ~20% of total cardiac output directly to the kidney hilum.'
      });
      addStructure({
        system: 'artery', name: 'Inferior Mesenteric Artery (IMA)', latin: 'Arteria mesenterica inferior',
        region: 'spine', side: 'Left', rStart: 0.0026, rEnd: 0.0015,
        points: [[aoBifurc[0] + 0.002, aoBifurc[1] + 0.038, aoBifurc[2]], [0.018, aoBifurc[1] + 0.008, aoBifurc[2] + 0.024], [0.038, aoBifurc[1] - 0.040, aoBifurc[2] + 0.030]],
        origin: 'Abdominal Aorta (L3)', desc: 'Supplies the hindgut: descending colon, sigmoid colon, and upper rectum.'
      });

      // 4. Upper Limb Arteries — SAMPLED DIRECTLY ON CLAVICLE, HUMERUS, RADIUS, ULNA & HAND BONES!
      addBilateral({
        system: 'artery', name: 'Subclavian & Axillary Artery', latin: 'Arteria subclavia et axillaris',
        region: 'pectoral', rStart: 0.0046, rEnd: 0.0036,
        pointsFn: (side, s) => [
          B.ptOnBone(/clavicle/, side, 0.08, 0.35, 0.25, [0.004, -0.008, -0.012], [0.024, 1.395, 0.005]),
          B.ptOnBone(/clavicle/, side, 0.50, 0.25, 0.15, [0, -0.008, -0.012], [0.078, 1.412, -0.004]),
          B.ptOnBone(/clavicle/, side, 0.90, 0.15, 0.25, [0.005, -0.025, -0.004], [0.145, 1.385, 0.002]),
          B.sampleBoneSlice(/humerus/, side, 0.86, -1.0, 0.2, 0.006, [0.192, 1.335, 0.002])
        ],
        origin: 'Aortic Arch (L) / Brachiocephalic (R)', desc: 'Arches directly over the first rib behind the clavicle and enters the axilla medial to the humeral head.'
      });
      addBilateral({
        system: 'artery', name: 'Brachial Artery', latin: 'Arteria brachialis',
        region: 'upperLimb', rStart: 0.0036, rEnd: 0.0028,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.86, -1.0, 0.2, 0.006, [0.192, 1.335, 0.002]),
          B.sampleBoneSlice(/humerus/, side, 0.58, -1.0, 0.35, 0.005, [0.205, 1.245, 0.006]),
          B.sampleBoneSlice(/humerus/, side, 0.28, -0.6, 0.85, 0.005, [0.218, 1.155, 0.012]),
          B.sampleBoneSlice(/humerus/, side, 0.04, -0.1, 1.0, 0.006, [0.232, 1.078, 0.016])
        ],
        origin: 'Axillary Artery', desc: 'Hugs the medial border of the humerus and swings anteriorly into the cubital fossa.'
      });
      addBilateral({
        system: 'artery', name: 'Profunda Brachii (Deep Brachial) Artery', latin: 'Arteria profunda brachii',
        region: 'upperLimb', rStart: 0.0021, rEnd: 0.0013,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.72, -0.9, 0.1, 0.005, [0.202, 1.275, 0.002]),
          B.sampleBoneSlice(/humerus/, side, 0.52, 0.3, -1.0, 0.004, [0.222, 1.225, -0.018]),
          B.sampleBoneSlice(/humerus/, side, 0.28, 1.0, -0.4, 0.004, [0.238, 1.155, -0.010]),
          B.sampleBoneSlice(/humerus/, side, 0.08, 0.9, 0.4, 0.004, [0.242, 1.092, 0.006])
        ],
        origin: 'Brachial Artery', desc: 'Accompanies the radial nerve directly inside the posterior spiral groove of the humerus.'
      });
      addBilateral({
        system: 'artery', name: 'Radial Artery', latin: 'Arteria radialis',
        region: 'upperLimb', rStart: 0.0022, rEnd: 0.0016,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.04, -0.1, 1.0, 0.006, [0.232, 1.078, 0.016]),
          B.sampleBoneSlice(/radius/, side, 0.72, 0.35, 1.0, 0.005, [0.258, 0.995, 0.022]),
          B.sampleBoneSlice(/radius/, side, 0.36, 0.45, 1.0, 0.004, [0.278, 0.905, 0.025]),
          B.sampleBoneSlice(/radius/, side, 0.05, 0.35, 1.0, 0.004, [0.288, 0.825, 0.028])
        ],
        origin: 'Brachial Bifurcation', desc: 'Descends directly along the anterior surface of the radius to the clinical radial pulse site at the wrist.'
      });
      addBilateral({
        system: 'artery', name: 'Ulnar Artery', latin: 'Arteria ulnaris',
        region: 'upperLimb', rStart: 0.0023, rEnd: 0.0017,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.04, -0.1, 1.0, 0.006, [0.232, 1.078, 0.016]),
          B.sampleBoneSlice(/ulna/, side, 0.70, -0.3, 1.0, 0.005, [0.238, 0.995, 0.008]),
          B.sampleBoneSlice(/ulna/, side, 0.35, -0.35, 1.0, 0.004, [0.252, 0.905, 0.012]),
          B.sampleBoneSlice(/ulna/, side, 0.05, -0.25, 1.0, 0.004, [0.264, 0.825, 0.020])
        ],
        origin: 'Brachial Bifurcation', desc: 'Courses along the anterior-medial ulna through Guyon canal into the superficial palmar arch.'
      });

      // Hand Micro-Vasculature Anchored Directly to Loaded Carpal/Metacarpal/Phalanx Bounds!
      addBilateral({
        system: 'artery', name: 'Superficial Palmar Arterial Arch', latin: 'Arcus palmaris superficialis',
        region: 'upperLimb', rStart: 0.0015, rEnd: 0.0011, segs: 28, radial: 9,
        pointsFn: (side) => [
          B.sampleBoneSlice(/ulna/, side, 0.05, -0.25, 1.0, 0.004, [0.264, 0.825, 0.020]),
          B.ptOnBone(/metacarpal/, side, 0.12, 0.55, 0.95, [0, 0, 0.005], [0.268, 0.790, 0.029]),
          B.ptOnBone(/metacarpal/, side, 0.50, 0.30, 0.98, [0, 0, 0.006], [0.279, 0.774, 0.035]),
          B.ptOnBone(/metacarpal/, side, 0.85, 0.45, 0.95, [0, 0, 0.005], [0.292, 0.782, 0.036]),
          B.sampleBoneSlice(/radius/, side, 0.05, 0.35, 1.0, 0.004, [0.288, 0.825, 0.028])
        ],
        origin: 'Ulnar Artery + Superficial Radial Branch', desc: 'Distal palmar arterial arcade hugging the palmar surface of the metacarpals.'
      });
      addBilateral({
        system: 'artery', name: 'Deep Palmar Arterial Arch', latin: 'Arcus palmaris profundus',
        region: 'upperLimb', rStart: 0.0013, rEnd: 0.0010, segs: 24, radial: 8,
        pointsFn: (side) => [
          B.sampleBoneSlice(/radius/, side, 0.05, 0.35, 1.0, 0.004, [0.288, 0.825, 0.028]),
          B.ptOnBone(/metacarpal/, side, 0.82, 0.78, 0.82, [0, 0, 0.002], [0.290, 0.802, 0.025]),
          B.ptOnBone(/metacarpal/, side, 0.48, 0.72, 0.82, [0, 0, 0.002], [0.280, 0.792, 0.024]),
          B.ptOnBone(/metacarpal/, side, 0.16, 0.75, 0.82, [0, 0, 0.002], [0.268, 0.796, 0.022])
        ],
        origin: 'Radial Artery + Deep Ulnar Branch', desc: 'Proximal palmar arterial arcade resting directly across the anterior metacarpal bases.'
      });
      addBilateral({
        system: 'artery', name: 'Princeps Pollicis Artery (Thumb)', latin: 'Arteria princeps pollicis',
        region: 'upperLimb', rStart: 0.0011, rEnd: 0.00065, segs: 18, radial: 7,
        pointsFn: (side) => [
          B.ptOnBone(/metacarpal/, side, 0.82, 0.78, 0.82, [0, 0, 0.002], [0.290, 0.802, 0.025]),
          B.ptOnBone(/metacarpal 1|thumb|metacarpal/, side, 0.94, 0.50, 0.95, [0.003, 0, 0.004], [0.304, 0.784, 0.038]),
          B.ptOnBone(/phalanx.*hand|metacarpal/, side, 0.98, 0.52, 0.98, [0.004, -0.015, 0.005], [0.312, 0.758, 0.046])
        ],
        origin: 'Radial Artery (Deep Palmar Arch)', desc: 'Primary arterial trunk hugging the palmar aspect of the 1st metacarpal and thumb phalanges.'
      });
      [
        { d: 'Index (Digit II)', fx: 0.76, yEnd: 0.18 },
        { d: 'Middle (Digit III)', fx: 0.56, yEnd: 0.05 },
        { d: 'Ring (Digit IV)', fx: 0.36, yEnd: 0.14 },
        { d: 'Little (Digit V)', fx: 0.14, yEnd: 0.32 }
      ].forEach((dig) => {
        addBilateral({
          system: 'artery', name: `Palmar Digital Artery — ${dig.d}`, latin: 'Arteria digitalis palmaris propria',
          region: 'upperLimb', rStart: 0.00095, rEnd: 0.00055, segs: 18, radial: 6,
          pointsFn: (side) => [
            B.ptOnBone(/metacarpal/, side, dig.fx, 0.35, 0.96, [0, 0, 0.005], [0.28, 0.775, 0.035]),
            B.ptOnBone(/phalanx.*hand|metacarpal/, side, dig.fx, 0.55, 0.96, [0, 0, 0.004], [0.285, 0.745, 0.038]),
            B.ptOnBone(/phalanx.*hand|metacarpal/, side, dig.fx, dig.yEnd, 0.96, [0, 0, 0.003], [0.288, 0.710, 0.039])
          ],
          origin: 'Superficial Palmar Arch', desc: `Common and proper palmar digital vessels running directly along the palmar phalanges of ${dig.d}.`
        });
      });

      // 5. Pelvis & Lower Limb Arteries — SAMPLED DIRECTLY ON PELVIS, FEMUR, TIBIA, FIBULA & FOOT BONES!
      addBilateral({
        system: 'artery', name: 'Common & External Iliac Artery', latin: 'Arteria iliaca communis et externa',
        region: 'pelvis', rStart: 0.0066, rEnd: 0.0050,
        pointsFn: (side) => [
          aoBifurc,
          B.ptOnBone(/sacrum|hip bone|ilium/, side, 0.32, 0.72, 0.48, [0, 0, 0.006], [0.045, 0.942, -0.008]),
          B.ptOnBone(/hip bone|ilium|pubis/, side, 0.52, 0.48, 0.68, [0, 0, 0.008], [0.082, 0.895, 0.014]),
          B.sampleBoneSlice(/femur/, side, 0.92, -0.45, 1.0, 0.008, [0.098, 0.848, 0.036])
        ],
        origin: 'Aortic Bifurcation (L4)', desc: 'Courses along the pelvic brim and passes beneath the inguinal ligament anterior to the femoral head.'
      });
      addBilateral({
        system: 'artery', name: 'Internal Iliac Artery', latin: 'Arteria iliaca interna',
        region: 'pelvis', rStart: 0.0042, rEnd: 0.0022,
        pointsFn: (side) => [
          B.ptOnBone(/sacrum|hip bone|ilium/, side, 0.32, 0.72, 0.48, [0, 0, 0.006], [0.045, 0.942, -0.008]),
          B.ptOnBone(/hip bone|ischium/, side, 0.36, 0.45, 0.32, [0, 0, 0], [0.056, 0.895, -0.026]),
          B.ptOnBone(/hip bone|ischium/, side, 0.40, 0.22, 0.35, [0, 0, 0], [0.064, 0.848, -0.028])
        ],
        origin: 'Common Iliac Bifurcation', desc: 'Descends into the true pelvis anterior to the sacroiliac joint.'
      });
      addBilateral({
        system: 'artery', name: 'Femoral Artery', latin: 'Arteria femoralis',
        region: 'lowerLimb', rStart: 0.0050, rEnd: 0.0040,
        pointsFn: (side) => [
          B.sampleBoneSlice(/femur/, side, 0.92, -0.45, 1.0, 0.008, [0.098, 0.848, 0.036]),
          B.sampleBoneSlice(/femur/, side, 0.68, -0.65, 0.80, 0.007, [0.096, 0.745, 0.032]),
          B.sampleBoneSlice(/femur/, side, 0.42, -0.95, 0.25, 0.006, [0.092, 0.635, 0.016]),
          B.sampleBoneSlice(/femur/, side, 0.18, -0.55, -0.85, 0.006, [0.094, 0.525, -0.008])
        ],
        origin: 'External Iliac Artery', desc: 'Spirals from the anterior femoral triangle down the medial shaft through the adductor hiatus to the posterior knee.'
      });
      addBilateral({
        system: 'artery', name: 'Profunda Femoris (Deep Femoral) Artery', latin: 'Arteria profunda femoris',
        region: 'lowerLimb', rStart: 0.0034, rEnd: 0.0017,
        pointsFn: (side) => [
          B.sampleBoneSlice(/femur/, side, 0.84, -0.45, 0.95, 0.007, [0.098, 0.810, 0.034]),
          B.sampleBoneSlice(/femur/, side, 0.64, -0.35, -0.75, 0.006, [0.106, 0.725, 0.004]),
          B.sampleBoneSlice(/femur/, side, 0.44, -0.20, -1.0, 0.005, [0.104, 0.645, -0.012]),
          B.sampleBoneSlice(/femur/, side, 0.26, -0.15, -1.0, 0.005, [0.100, 0.565, -0.014])
        ],
        origin: 'Femoral Artery', desc: 'Hugs the posterior linea aspera of the femur, giving off perforating nutrient branches.'
      });
      addBilateral({
        system: 'artery', name: 'Popliteal Artery', latin: 'Arteria poplitea',
        region: 'lowerLimb', rStart: 0.0040, rEnd: 0.0034,
        pointsFn: (side) => [
          B.sampleBoneSlice(/femur/, side, 0.18, -0.55, -0.85, 0.006, [0.094, 0.525, -0.008]),
          B.sampleBoneSlice(/femur/, side, 0.03, 0.0, -1.0, 0.007, [0.096, 0.455, -0.024]),
          B.sampleBoneSlice(/tibia/, side, 0.84, 0.15, -1.0, 0.007, [0.098, 0.395, -0.018])
        ],
        origin: 'Adductor Hiatus', desc: 'Deepest structure on the posterior surface of the knee joint capsule and popliteal surface of femur.'
      });
      addBilateral({
        system: 'artery', name: 'Anterior Tibial & Dorsalis Pedis Artery', latin: 'Arteria tibialis anterior et dorsalis pedis',
        region: 'lowerLimb', rStart: 0.0026, rEnd: 0.0014, segs: 34, radial: 9,
        pointsFn: (side) => [
          B.sampleBoneSlice(/tibia/, side, 0.84, 0.15, -1.0, 0.007, [0.098, 0.395, -0.018]),
          B.sampleBoneSlice(/tibia/, side, 0.72, 0.85, 0.65, 0.005, [0.108, 0.335, 0.014]),
          B.sampleBoneSlice(/tibia/, side, 0.40, 0.60, 0.85, 0.005, [0.104, 0.215, 0.018]),
          B.sampleBoneSlice(/tibia/, side, 0.08, 0.25, 1.0, 0.005, [0.098, 0.088, 0.026]),
          B.ptOnBone(/talus|tarsal|metatarsal/, side, 0.35, 0.88, 0.50, [0, 0.004, 0], [0.096, 0.044, 0.092]),
          B.ptOnBone(/metatarsal/, side, 0.24, 0.92, 0.72, [0, 0.004, 0], [0.090, 0.028, 0.134])
        ],
        origin: 'Popliteal Bifurcation', desc: 'Pierces the interosseous membrane between tibia and fibula and glides onto the dorsal tarsals as dorsalis pedis.'
      });
      addBilateral({
        system: 'artery', name: 'Arcuate Artery of Foot (Dorsal Arch)', latin: 'Arteria arcuata pedis',
        region: 'lowerLimb', rStart: 0.0012, rEnd: 0.00085, segs: 24, radial: 8,
        pointsFn: (side) => [
          B.ptOnBone(/metatarsal/, side, 0.22, 0.94, 0.38, [0, 0.004, 0], [0.092, 0.038, 0.106]),
          B.ptOnBone(/metatarsal/, side, 0.48, 0.92, 0.35, [0, 0.004, 0], [0.105, 0.035, 0.104]),
          B.ptOnBone(/metatarsal/, side, 0.74, 0.88, 0.28, [0, 0.004, 0], [0.118, 0.031, 0.096]),
          B.ptOnBone(/metatarsal/, side, 0.94, 0.82, 0.20, [0, 0.004, 0], [0.126, 0.027, 0.086])
        ],
        origin: 'Dorsalis Pedis Artery', desc: 'Hugs the dorsal bases of metatarsals II–V, feeding the dorsal metatarsal and digital arteries.'
      });
      addBilateral({
        system: 'artery', name: 'Posterior Tibial Artery', latin: 'Arteria tibialis posterior',
        region: 'lowerLimb', rStart: 0.0028, rEnd: 0.0017, segs: 30, radial: 9,
        pointsFn: (side) => [
          B.sampleBoneSlice(/tibia/, side, 0.84, 0.15, -1.0, 0.007, [0.098, 0.395, -0.018]),
          B.sampleBoneSlice(/tibia/, side, 0.52, -0.35, -1.0, 0.006, [0.094, 0.275, -0.024]),
          B.sampleBoneSlice(/tibia/, side, 0.18, -0.65, -0.80, 0.005, [0.086, 0.125, -0.018]),
          B.sampleBoneSlice(/tibia/, side, 0.03, -0.85, -0.65, 0.005, [0.081, 0.052, -0.004]),
          B.ptOnBone(/calcaneus|talus/, side, 0.10, 0.25, 0.65, [-0.003, -0.003, 0], [0.084, 0.026, 0.030])
        ],
        origin: 'Popliteal Bifurcation', desc: 'Descends directly behind the tibia and medial malleolus through the tarsal tunnel.'
      });
      addBilateral({
        system: 'artery', name: 'Medial Plantar Artery', latin: 'Arteria plantaris medialis',
        region: 'lowerLimb', rStart: 0.0012, rEnd: 0.00075, segs: 22, radial: 7,
        pointsFn: (side) => [
          B.ptOnBone(/calcaneus|talus/, side, 0.10, 0.25, 0.65, [-0.003, -0.003, 0], [0.084, 0.026, 0.030]),
          B.ptOnBone(/metatarsal/, side, 0.14, 0.08, 0.25, [0, -0.004, 0], [0.082, 0.020, 0.082]),
          B.ptOnBone(/metatarsal/, side, 0.14, 0.05, 0.88, [0, -0.004, 0], [0.082, 0.018, 0.145]),
          B.ptOnBone(/phalanx.*foot|metatarsal/, side, 0.14, 0.08, 0.96, [0, -0.003, 0], [0.081, 0.017, 0.172])
        ],
        origin: 'Posterior Tibial Bifurcation', desc: 'Courses directly beneath the medial longitudinal arch to the great toe.'
      });
      addBilateral({
        system: 'artery', name: 'Lateral Plantar Artery & Deep Plantar Arch', latin: 'Arcus plantaris profundus',
        region: 'lowerLimb', rStart: 0.0015, rEnd: 0.0010, segs: 32, radial: 8,
        pointsFn: (side) => [
          B.ptOnBone(/calcaneus|talus/, side, 0.10, 0.25, 0.65, [-0.003, -0.003, 0], [0.084, 0.026, 0.030]),
          B.ptOnBone(/metatarsal/, side, 0.62, 0.08, 0.12, [0, -0.005, 0], [0.106, 0.019, 0.068]),
          B.ptOnBone(/metatarsal/, side, 0.90, 0.06, 0.42, [0, -0.005, 0], [0.122, 0.018, 0.102]),
          B.ptOnBone(/metatarsal/, side, 0.56, 0.06, 0.58, [0, -0.005, 0], [0.108, 0.019, 0.118]),
          B.ptOnBone(/metatarsal/, side, 0.22, 0.12, 0.66, [0, -0.003, 0], [0.090, 0.022, 0.126])
        ],
        origin: 'Posterior Tibial → Dorsalis Pedis Anastomosis', desc: 'Hugs the plantar surface of the metatarsal bases to complete the Deep Plantar Arch.'
      });
      [
        { t: 'Hallux (Toe I)', fx: 0.16, zEnd: 0.98 },
        { t: 'Toe II', fx: 0.36, zEnd: 0.96 },
        { t: 'Toe III', fx: 0.56, zEnd: 0.90 },
        { t: 'Toe IV', fx: 0.76, zEnd: 0.80 },
        { t: 'Toe V', fx: 0.94, zEnd: 0.68 }
      ].forEach((toe) => {
        addBilateral({
          system: 'artery', name: `Dorsal & Plantar Metatarsal Artery — ${toe.t}`, latin: 'Arteria metatarsalis dorsalis et plantaris',
          region: 'lowerLimb', rStart: 0.00085, rEnd: 0.0005, segs: 16, radial: 6,
          pointsFn: (side) => [
            B.ptOnBone(/metatarsal/, side, toe.fx, 0.90, 0.34, [0, 0.003, 0], [0.10, 0.032, 0.105]),
            B.ptOnBone(/metatarsal/, side, toe.fx, 0.78, 0.86, [0, 0.003, 0], [0.10, 0.024, 0.138]),
            B.ptOnBone(/phalanx.*foot|metatarsal/, side, toe.fx, 0.55, toe.zEnd, [0, 0.002, 0], [0.10, 0.019, 0.168])
          ],
          origin: 'Arcuate & Deep Plantar Arches', desc: `Dorsal and plantar metatarsal/digital vessels running directly along ${toe.t}.`
        });
      });
      addBilateral({
        system: 'artery', name: 'Fibular (Peroneal) Artery', latin: 'Arteria fibularis',
        region: 'lowerLimb', rStart: 0.0020, rEnd: 0.0012,
        pointsFn: (side) => [
          B.sampleBoneSlice(/tibia/, side, 0.78, 0.35, -1.0, 0.006, [0.096, 0.365, -0.020]),
          B.sampleBoneSlice(/fibula/, side, 0.66, -0.85, -0.60, 0.004, [0.116, 0.285, -0.022]),
          B.sampleBoneSlice(/fibula/, side, 0.34, -0.85, -0.60, 0.004, [0.118, 0.175, -0.018]),
          B.sampleBoneSlice(/fibula/, side, 0.06, -0.75, -0.60, 0.004, [0.114, 0.082, -0.012])
        ],
        origin: 'Posterior Tibial Artery', desc: 'Hugs the posterior-medial crest of the fibula down to the lateral malleolus.'
      });

      // =======================================================================
      // B. VENOUS SYSTEM (BONE-ANCHORED, REALISTIC DARK VENOUS INDIGO-PLUM)
      // =======================================================================
      const ivcBottom = [-0.016, aoBifurc[1] - 0.008, aoBifurc[2] - 0.002];
      addStructure({
        system: 'vein', name: 'Superior Vena Cava (SVC)', latin: 'Vena cava superior',
        region: 'thorax', side: 'Right', rStart: 0.0102, rEnd: 0.0110, segs: 20, radial: 12,
        points: [[-0.024, aoArchTop[1] + 0.008, HEART_POS.z - 0.004], [-0.022, HEART_POS.y + 0.042, HEART_POS.z + 0.002], [-0.018, HEART_POS.y, HEART_POS.z + 0.004]],
        origin: 'Brachiocephalic Confluence', desc: 'Drains venous blood from the head, neck, and upper limbs into the right atrium.'
      });
      addStructure({
        system: 'vein', name: 'Inferior Vena Cava (IVC)', latin: 'Vena cava inferior',
        region: 'spine', side: 'Right', rStart: 0.0092, rEnd: 0.0116, segs: 30, radial: 12,
        points: [ivcBottom, [-0.019, (ivcBottom[1] + aoT12[1]) * 0.5, aoBifurc[2]], [-0.021, aoT12[1] + 0.005, aoT12[2] + 0.006], [-0.018, HEART_POS.y - 0.040, HEART_POS.z - 0.004]],
        origin: 'Common Iliac Confluence (L5)', desc: 'Ascends directly along the right anterolateral lumbar spine beside the abdominal aorta.'
      });
      addBilateral({
        system: 'vein', name: 'Brachiocephalic Vein', latin: 'Vena brachiocephalica',
        region: 'thorax', rStart: 0.0058, rEnd: 0.0064,
        pointsFn: (side, s) => [
          B.ptOnBone(/clavicle/, side, 0.16, 0.35, 0.35, [0, -0.006, -0.006], [0.044, 1.415, 0.014]),
          [0.008 * s, aoArchTop[1] + 0.014, HEART_POS.z - 0.002],
          [-0.024, aoArchTop[1] + 0.008, HEART_POS.z - 0.004]
        ],
        origin: 'Internal Jugular + Subclavian', desc: 'Formed behind the sternoclavicular joint; left brachiocephalic crosses anterior to the aortic arch branches.'
      });
      addStructure({
        system: 'vein', name: 'Azygos Vein', latin: 'Vena azygos',
        region: 'thorax', side: 'Right', rStart: 0.0030, rEnd: 0.0038,
        points: [[-0.020, aoT12[1], aoT12[2] - 0.008], [-0.022, spineMidT[1], spineMidT[2] + 0.014], [-0.022, aoDescTop[1] + 0.012, aoDescTop[2] + 0.004], [-0.022, aoArchTop[1] - 0.014, HEART_POS.z - 0.006]],
        origin: 'Right Ascending Lumbar Vein', desc: 'Hugs the right anterolateral thoracic vertebral bodies before arching into the SVC.'
      });
      addStructure({
        system: 'vein', name: 'Hepatic Portal Vein (Splenic + SMV)', latin: 'Vena portae hepatis',
        region: 'spine', side: 'Midline', rStart: 0.0046, rEnd: 0.0056,
        points: [[0.052, aoT12[1] - 0.004, aoT12[2] + 0.016], [0.006, aoT12[1] - 0.022, aoT12[2] + 0.028], [-0.022, aoT12[1] + 0.004, aoT12[2] + 0.034], [-0.052, aoT12[1] + 0.032, aoT12[2] + 0.034]],
        origin: 'Splenic + Superior Mesenteric Veins', desc: 'Transports nutrient-rich venous blood from the GI tract and spleen to the liver sinusoids.'
      });
      addBilateral({
        system: 'vein', name: 'Renal Vein', latin: 'Vena renalis',
        region: 'spine', rStart: 0.0040, rEnd: 0.0046,
        pointsFn: (side, s) => [[0.064 * s, aoT12[1] - 0.044, aoT12[2] + 0.004], [0.022 * s, aoT12[1] - 0.046, aoT12[2] + 0.012], [-0.018, aoT12[1] - 0.048, aoT12[2] + 0.008]],
        origin: 'Kidney Hilum', desc: 'Drains filtered venous blood from the kidney into the IVC.'
      });

      // Head & Neck Veins (Dural Sinuses + Jugulars anchored to Skull/Sella)
      addStructure({
        system: 'vein', name: 'Superior Sagittal Sinus', latin: 'Sinus sagittalis superior',
        region: 'cranium', side: 'Midline', rStart: 0.0022, rEnd: 0.0040,
        points: [
          [0.0, sella[1] + 0.036, sella[2] + 0.058],
          [0.0, sella[1] + 0.086, sella[2] + 0.010],
          [0.0, sella[1] + 0.088, sella[2] - 0.050],
          [0.0, sella[1] + 0.026, sella[2] - 0.096]
        ],
        origin: 'Dural Venous Sinus', desc: 'Midline dural venous channel directly beneath the sagittal suture.'
      });
      addBilateral({
        system: 'vein', name: 'Transverse & Sigmoid Sinus', latin: 'Sinus transversus et sigmoideus',
        region: 'cranium', rStart: 0.0035, rEnd: 0.0041,
        pointsFn: (side, s) => [
          [0.0, sella[1] + 0.026, sella[2] - 0.096],
          [0.044 * s, sella[1] + 0.020, sella[2] - 0.078],
          [0.054 * s, sella[1] - 0.004, sella[2] - 0.040],
          [0.040 * s, sella[1] - 0.034, sella[2] - 0.022]
        ],
        origin: 'Confluence of Sinuses', desc: 'Grooves the inner occipital and temporal bones, exiting through the jugular foramen.'
      });
      addStructure({
        system: 'vein', name: 'Straight Sinus & Great Vein of Galen', latin: 'Sinus rectus et vena cerebri magna',
        region: 'cranium', side: 'Midline', rStart: 0.0019, rEnd: 0.0030, segs: 20, radial: 8,
        points: [[0.0, sella[1] + 0.026, sella[2] - 0.030], [0.0, sella[1] + 0.030, sella[2] - 0.062], [0.0, sella[1] + 0.026, sella[2] - 0.096]],
        origin: 'Deep Cerebral Veins', desc: 'Drains deep cerebral structures along the tentorium cerebelli to the confluence of sinuses.'
      });
      addBilateral({
        system: 'vein', name: 'Cavernous Sinus', latin: 'Sinus cavernosus',
        region: 'cranium', rStart: 0.0026, rEnd: 0.0022, segs: 16, radial: 8,
        pointsFn: (side, s) => [
          [0.015 * s, sella[1] - 0.005, sella[2] + 0.008],
          [0.016 * s, sella[1] - 0.007, sella[2] - 0.006],
          [0.024 * s, sella[1] - 0.014, sella[2] - 0.022]
        ],
        origin: 'Superior Ophthalmic Vein', desc: 'Paired dural venous sinus flanking the sella turcica; encloses the internal carotid artery and CN III, IV, V1, V2, VI.'
      });
      addBilateral({
        system: 'vein', name: 'Internal Jugular Vein', latin: 'Vena jugularis interna',
        region: 'cranium', rStart: 0.0046, rEnd: 0.0054,
        pointsFn: (side, s) => [
          [0.040 * s, sella[1] - 0.034, sella[2] - 0.022],
          [0.039 * s, spineTop[1] - 0.040, spineTop[2] + 0.030],
          [0.038 * s, aoArchTop[1] + 0.048, spineTop[2] + 0.038],
          B.ptOnBone(/clavicle/, side, 0.16, 0.35, 0.35, [0, -0.006, -0.006], [0.038, 1.414, 0.014])
        ],
        origin: 'Jugular Foramen', desc: 'Descends lateral to the common carotid artery inside the carotid sheath.'
      });
      addBilateral({
        system: 'vein', name: 'External Jugular Vein', latin: 'Vena jugularis externa',
        region: 'facial', rStart: 0.0020, rEnd: 0.0024,
        pointsFn: (side, s) => [
          B.ptOnBone(/mandible/, side, 0.95, 0.30, 0.15, [0.008, -0.004, -0.004], [0.054, 1.545, 0.002]),
          [0.055 * s, (spineTop[1] + aoArchTop[1]) * 0.49, spineTop[2] + 0.036],
          B.ptOnBone(/clavicle/, side, 0.32, 0.55, 0.45, [0, 0.004, 0.002], [0.054, 1.428, 0.012])
        ],
        origin: 'Retromandibular + Posterior Auricular', desc: 'Superficial neck vein emptying into the subclavian vein just above the clavicle.'
      });

      // Upper Limb Veins — SAMPLED ON ACTUAL BONE SURFACES!
      addBilateral({
        system: 'vein', name: 'Subclavian & Axillary Vein', latin: 'Vena subclavia et axillaris',
        region: 'pectoral', rStart: 0.0044, rEnd: 0.0056,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.86, -1.0, 0.6, 0.008, [0.194, 1.332, 0.014]),
          B.ptOnBone(/clavicle/, side, 0.86, 0.15, 0.55, [0, -0.022, 0.004], [0.142, 1.384, 0.016]),
          B.ptOnBone(/clavicle/, side, 0.48, 0.25, 0.45, [0, -0.010, 0.002], [0.082, 1.412, 0.014]),
          B.ptOnBone(/clavicle/, side, 0.16, 0.35, 0.35, [0, -0.006, -0.006], [0.042, 1.414, 0.014])
        ],
        origin: 'Basilic + Brachial Confluence', desc: 'Courses anterior to the subclavian artery directly beneath the clavicle.'
      });
      addBilateral({
        system: 'vein', name: 'Cephalic Vein (Superficial Lateral)', latin: 'Vena cephalica',
        region: 'upperLimb', rStart: 0.0017, rEnd: 0.0025,
        pointsFn: (side) => [
          B.ptOnBone(/metacarpal/, side, 0.92, 0.68, 0.12, [0.004, 0, -0.003], [0.294, 0.805, 0.024]),
          B.sampleBoneSlice(/radius/, side, 0.48, 1.0, 0.55, 0.007, [0.278, 0.935, 0.026]),
          B.sampleBoneSlice(/humerus/, side, 0.04, 0.85, 0.85, 0.008, [0.254, 1.078, 0.028]),
          B.sampleBoneSlice(/humerus/, side, 0.52, 0.95, 0.65, 0.008, [0.236, 1.225, 0.022]),
          B.ptOnBone(/clavicle/, side, 0.86, 0.15, 0.55, [0, -0.022, 0.004], [0.142, 1.384, 0.016])
        ],
        origin: 'Lateral Dorsal Venous Arch of Hand', desc: 'Ascends along the lateral forearm and deltopectoral groove into the axillary vein.'
      });
      addBilateral({
        system: 'vein', name: 'Basilic Vein (Superficial Medial)', latin: 'Vena basilica',
        region: 'upperLimb', rStart: 0.0017, rEnd: 0.0030,
        pointsFn: (side) => [
          B.ptOnBone(/metacarpal/, side, 0.08, 0.72, 0.12, [-0.004, 0, -0.003], [0.258, 0.810, 0.008]),
          B.sampleBoneSlice(/ulna/, side, 0.48, -1.0, 0.25, 0.007, [0.238, 0.945, 0.002]),
          B.sampleBoneSlice(/humerus/, side, 0.04, -0.95, 0.45, 0.007, [0.222, 1.075, 0.006]),
          B.sampleBoneSlice(/humerus/, side, 0.50, -1.0, 0.40, 0.008, [0.204, 1.215, 0.006]),
          B.sampleBoneSlice(/humerus/, side, 0.86, -1.0, 0.6, 0.008, [0.194, 1.332, 0.014])
        ],
        origin: 'Medial Dorsal Venous Arch of Hand', desc: 'Ascends medially along the ulna and humerus to form the axillary vein.'
      });
      addBilateral({
        system: 'vein', name: 'Median Cubital Vein', latin: 'Vena mediana cubiti',
        region: 'upperLimb', rStart: 0.0018, rEnd: 0.0020,
        pointsFn: (side) => [
          B.sampleBoneSlice(/humerus/, side, 0.02, 0.80, 0.88, 0.008, [0.254, 1.068, 0.028]),
          B.sampleBoneSlice(/humerus/, side, 0.05, 0.0, 1.0, 0.009, [0.238, 1.078, 0.026]),
          B.sampleBoneSlice(/humerus/, side, 0.08, -0.90, 0.55, 0.008, [0.222, 1.088, 0.012])
        ],
        origin: 'Cephalic-to-Basilic Anastomosis', desc: 'Oblique superficial vein crossing the anterior cubital fossa.'
      });
      addBilateral({
        system: 'vein', name: 'Dorsal Venous Arch of Hand', latin: 'Rete venosum dorsale manus',
        region: 'upperLimb', rStart: 0.0014, rEnd: 0.0013, segs: 24, radial: 8,
        pointsFn: (side) => [
          B.ptOnBone(/metacarpal/, side, 0.92, 0.68, 0.12, [0.004, 0, -0.003], [0.294, 0.805, 0.024]),
          B.ptOnBone(/metacarpal/, side, 0.78, 0.34, 0.06, [0, 0, -0.004], [0.290, 0.774, 0.020]),
          B.ptOnBone(/metacarpal/, side, 0.48, 0.28, 0.05, [0, 0, -0.004], [0.278, 0.768, 0.018]),
          B.ptOnBone(/metacarpal/, side, 0.20, 0.40, 0.06, [0, 0, -0.004], [0.264, 0.782, 0.014]),
          B.ptOnBone(/metacarpal/, side, 0.08, 0.72, 0.12, [-0.004, 0, -0.003], [0.258, 0.810, 0.008])
        ],
        origin: 'Dorsal Metacarpal Veins', desc: 'Hugs the dorsal metacarpals, draining laterally to the cephalic vein and medially to the basilic vein.'
      });

      // Lower Limb Veins — SAMPLED ON ACTUAL BONE SURFACES!
      addBilateral({
        system: 'vein', name: 'Common & External Iliac Vein', latin: 'Vena iliaca communis et externa',
        region: 'pelvis', rStart: 0.0054, rEnd: 0.0070,
        pointsFn: (side) => [
          B.sampleBoneSlice(/femur/, side, 0.92, -0.75, 0.92, 0.008, [0.088, 0.848, 0.032]),
          B.ptOnBone(/hip bone|ilium|pubis/, side, 0.44, 0.48, 0.60, [0, 0, 0.004], [0.072, 0.896, 0.008]),
          B.ptOnBone(/sacrum|hip bone/, side, 0.24, 0.70, 0.44, [0, 0, 0.002], [0.034, 0.942, -0.012]),
          ivcBottom
        ],
        origin: 'Femoral Vein (Inguinal Ligament)', desc: 'Runs medial and posterior to the iliac arteries, uniting at L5 to form the IVC.'
      });
      addBilateral({
        system: 'vein', name: 'Femoral & Popliteal Vein', latin: 'Vena femoralis et poplitea',
        region: 'lowerLimb', rStart: 0.0036, rEnd: 0.0054,
        pointsFn: (side) => [
          B.sampleBoneSlice(/tibia/, side, 0.84, -0.10, -1.0, 0.008, [0.092, 0.395, -0.014]),
          B.sampleBoneSlice(/femur/, side, 0.04, -0.15, -1.0, 0.009, [0.088, 0.460, -0.018]),
          B.sampleBoneSlice(/femur/, side, 0.32, -0.95, -0.25, 0.007, [0.086, 0.565, 0.004]),
          B.sampleBoneSlice(/femur/, side, 0.66, -0.85, 0.60, 0.007, [0.086, 0.725, 0.028]),
          B.sampleBoneSlice(/femur/, side, 0.92, -0.75, 0.92, 0.008, [0.088, 0.848, 0.032])
        ],
        origin: 'Tibial Venous Confluence', desc: 'Deep venous return ascending directly medial to the femoral artery.'
      });
      addBilateral({
        system: 'vein', name: 'Great Saphenous Vein', latin: 'Vena saphena magna',
        region: 'lowerLimb', rStart: 0.0017, rEnd: 0.0030,
        pointsFn: (side) => [
          B.ptOnBone(/metatarsal|talus/, side, 0.08, 0.80, 0.25, [-0.004, 0.004, 0], [0.078, 0.048, 0.055]),
          B.sampleBoneSlice(/tibia/, side, 0.14, -1.0, 0.45, 0.006, [0.074, 0.145, 0.014]),
          B.sampleBoneSlice(/tibia/, side, 0.58, -1.0, 0.25, 0.007, [0.074, 0.315, 0.006]),
          B.sampleBoneSlice(/femur/, side, 0.06, -1.0, -0.25, 0.008, [0.068, 0.465, -0.008]),
          B.sampleBoneSlice(/femur/, side, 0.50, -1.0, 0.35, 0.009, [0.068, 0.645, 0.014]),
          B.sampleBoneSlice(/femur/, side, 0.88, -0.78, 0.95, 0.009, [0.086, 0.822, 0.036])
        ],
        origin: 'Medial Dorsal Venous Arch of Foot', desc: 'Longest vein in the body; ascends anterior to the medial malleolus and along the medial tibia and femur.'
      });
      addBilateral({
        system: 'vein', name: 'Small Saphenous Vein', latin: 'Vena saphena parva',
        region: 'lowerLimb', rStart: 0.0015, rEnd: 0.0022,
        pointsFn: (side) => [
          B.sampleBoneSlice(/fibula/, side, 0.03, 0.65, -0.85, 0.006, [0.118, 0.052, -0.005]),
          B.sampleBoneSlice(/fibula/, side, 0.42, 0.20, -1.0, 0.012, [0.112, 0.185, -0.038]),
          B.sampleBoneSlice(/tibia/, side, 0.78, 0.30, -1.0, 0.014, [0.102, 0.345, -0.042]),
          B.sampleBoneSlice(/femur/, side, 0.04, -0.05, -1.0, 0.010, [0.092, 0.455, -0.020])
        ],
        origin: 'Lateral Dorsal Venous Arch of Foot', desc: 'Ascends behind the lateral malleolus up the posterior calf into the popliteal vein.'
      });
      addBilateral({
        system: 'vein', name: 'Dorsal Venous Arch of Foot', latin: 'Arcus venosus dorsalis pedis',
        region: 'lowerLimb', rStart: 0.0014, rEnd: 0.0014, segs: 26, radial: 8,
        pointsFn: (side) => [
          B.ptOnBone(/metatarsal|talus/, side, 0.08, 0.80, 0.25, [-0.004, 0.004, 0], [0.078, 0.048, 0.055]),
          B.ptOnBone(/metatarsal/, side, 0.18, 0.96, 0.60, [0, 0.006, 0], [0.084, 0.040, 0.116]),
          B.ptOnBone(/metatarsal/, side, 0.52, 0.94, 0.58, [0, 0.006, 0], [0.104, 0.037, 0.118]),
          B.ptOnBone(/metatarsal/, side, 0.88, 0.86, 0.40, [0, 0.005, 0], [0.122, 0.032, 0.095]),
          B.sampleBoneSlice(/fibula/, side, 0.03, 0.65, -0.85, 0.006, [0.118, 0.052, -0.005])
        ],
        origin: 'Dorsal Digital & Metatarsal Veins', desc: 'Hugs the dorsal metatarsals, feeding the great saphenous vein medially and small saphenous vein laterally.'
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
      for (let r = 1; r <= 12; r++) {
        addBilateral({
          system: 'nerve', name: `Intercostal Nerve T${r}`, latin: `Nervus intercostalis ${r}`,
          region: 'thorax', rStart: 0.0014, rEnd: 0.0009, segs: 18, radial: 6,
          pointsFn: (side) => B.traceRibGroove(r, side, -0.0032, 0),
          origin: `Spinal Nerve T${r}`, desc: `Inferior-most member of the Rib ${r} V-A-N bundle hugging the exact subcostal groove.`
        });
      }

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
    }
