    // =========================================================================
    // PHASE 4: TRANSLUCENT SKIN & INVESTING DEEP FASCIA ENVELOPE
    // - Investing Deep Fascia: anatomically conforming collagen sheath wrapped
    //   2.5 mm over the real BodyParts3D/Z-Anatomy superficial musculature
    //   (thoracolumbar fascia, fascia lata, pectoral & brachial fascia) with
    //   512x512 criss-cross fibrous collagen PBR normal & roughness maps.
    // - Outer Skin Envelope: streams HuBMAP HRA Male Skin GLB (CC BY 4.0) or
    //   local ./assets/organs/skin.glb, with automatic conforming dermal-hull
    //   fallback inflated 5.5 mm over the live ecorche anatomy so limb/torso
    //   proportions match to the millimetre.
    // =========================================================================

    const _integumentTexCache = {};

    function createIntegumentTextures(kind) {
      if (_integumentTexCache[kind]) return _integumentTexCache[kind];
      const W = 512, H = 512;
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

      const hf = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        const v = y / H;
        for (let x = 0; x < W; x++) {
          const u = x / W;
          const idx = y * W + x;
          const p = idx * 4;
          const n1 = sn(u, v, 8, 8, 31);
          const n2 = sn(u, v, 24, 24, 67);
          const n3 = sn(u, v, 64, 64, 109);

          let r = 216, g = 180, b = 158, rough = 0.62, h = 0.5;
          if (kind === 'fascia') {
            // Criss-cross pearlescent collagen aponeurosis / investing fascia weave
            const d1 = sn((u + v) % 1.0, (v - u + 2.0) % 1.0, 56, 8, 311);
            const d2 = sn((u - v + 2.0) % 1.0, (u + v) % 1.0, 56, 8, 337);
            const weave = d1 * 0.52 + d2 * 0.48;
            r = 224 + weave * 22 - (1 - n1) * 14;
            g = 222 + weave * 20 - (1 - n1) * 12;
            b = 228 + weave * 18 - (1 - n1) * 10;
            rough = 0.48 + (1 - weave) * 0.24;
            h = 0.42 + weave * 0.42 + (n2 - 0.5) * 0.12;
          } else {
            // Natural matte human dermis/epidermis with subtle micro-pore texture & warm tone variation
            const pores = sn(u, v, 96, 96, 401);
            const langers = sn(u, v, 36, 12, 419);
            r = 214 + n1 * 18 + n2 * 8 - (1 - pores) * 8;
            g = 172 + n1 * 15 + n2 * 6 - (1 - pores) * 8;
            b = 148 + n1 * 12 + n2 * 5 - (1 - pores) * 7;
            rough = 0.58 + (1 - n2) * 0.16 + (1 - pores) * 0.08;
            h = 0.50 + (pores - 0.5) * 0.26 + (langers - 0.5) * 0.16 + (n3 - 0.5) * 0.10;
          }

          hf[idx] = h;
          aImg.data[p]     = Math.max(0, Math.min(255, Math.round(r)));
          aImg.data[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
          aImg.data[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
          aImg.data[p + 3] = 255;

          const rv = Math.max(120, Math.min(242, Math.round(rough * 255)));
          rImg.data[p] = rImg.data[p + 1] = rImg.data[p + 2] = rv;
          rImg.data[p + 3] = 255;
        }
      }

      const nStr = kind === 'fascia' ? 1.8 : 1.3;
      for (let y = 0; y < H; y++) {
        const ym = (y - 1 + H) % H, yp = (y + 1) % H;
        for (let x = 0; x < W; x++) {
          const xm = (x - 1 + W) % W, xp = (x + 1) % W;
          const dx = (hf[y * W + xp] - hf[y * W + xm]) * nStr;
          const dy = (hf[yp * W + x] - hf[ym * W + x]) * nStr;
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
        t.repeat.set(4, 4);
        t.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.needsUpdate = true;
        return t;
      };
      const res = { map: mkTex(aCan, true), roughnessMap: mkTex(rCan, false), normalMap: mkTex(nCan, false) };
      _integumentTexCache[kind] = res;
      return res;
    }

    function createIntegumentMaterial(kind, opacityVal) {
      const tex = createIntegumentTextures(kind);
      const isTrans = opacityVal < 0.98;
      if (kind === 'fascia') {
        return new THREE.MeshPhysicalMaterial({
          color: 0xf4f6fb,
          map: tex.map,
          roughnessMap: tex.roughnessMap,
          normalMap: tex.normalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.72,
          metalness: 0.0,
          sheen: 0.55,
          sheenRoughness: 0.45,
          sheenColor: new THREE.Color(0xdbeafe),
          clearcoat: 0.14,
          clearcoatRoughness: 0.55,
          transparent: true,
          opacity: Math.min(0.85, opacityVal * 0.82),
          depthWrite: false,
          side: THREE.FrontSide
        });
      }
      return new THREE.MeshPhysicalMaterial({
        color: 0xf7e4d6,
        map: tex.map,
        roughnessMap: tex.roughnessMap,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughness: 0.82,
        metalness: 0.0,
        sheen: 0.42,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(0xffd7c2),
        clearcoat: 0.06,
        clearcoatRoughness: 0.75,
        transparent: isTrans,
        opacity: opacityVal,
        depthWrite: !isTrans,
        side: THREE.FrontSide
      });
    }

    // Build an anatomically conforming shell by inflating source meshes smoothly along vertex normals
    function buildInflatedConformingShell(sourceMeshes, inflateMeters, mat, targetGroup, targetList, label) {
      sourceMeshes.forEach((srcMesh) => {
        if (!srcMesh.geometry || !srcMesh.geometry.attributes.position) return;
        const g = srcMesh.geometry.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        const pos = g.attributes.position;
        const nrm = g.attributes.normal;

        // Convert world-space inflateMeters into source mesh's local space
        srcMesh.updateMatrixWorld(true);
        const worldScale = new THREE.Vector3();
        srcMesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), worldScale);
        const avgS = Math.max(0.00005, (Math.abs(worldScale.x) + Math.abs(worldScale.y) + Math.abs(worldScale.z)) / 3);
        const localInflate = inflateMeters / avgS;

        for (let i = 0; i < pos.count; i++) {
          pos.setXYZ(
            i,
            pos.getX(i) + nrm.getX(i) * localInflate,
            pos.getY(i) + nrm.getY(i) * localInflate,
            pos.getZ(i) + nrm.getZ(i) * localInflate
          );
        }
        pos.needsUpdate = true;

        const m = new THREE.Mesh(g, mat);
        m.applyMatrix4(srcMesh.matrixWorld);
        m.castShadow = false;
        m.receiveShadow = true;
        m.userData = {
          name: `${label} (${srcMesh.userData.name || srcMesh.name})`,
          layer: label.toLowerCase(),
          isIntegument: true
        };
        targetGroup.add(m);
        targetList.push(m);
      });
    }

    let _phase4Built = false;
    function resetPhase4SkinAndFascia() {
      _phase4Built = false;
      fasciaGroup.clear();
      skinGroup.clear();
      fasciaMeshes.length = 0;
      skinMeshes.length = 0;
    }
    function ensurePhase4SkinAndFascia() {
      if (_phase4Built) return;
      _phase4Built = true;
      buildPhase4SkinAndFascia();
    }
    function buildPhase4SkinAndFascia() {
      fasciaGroup.clear();
      skinGroup.clear();
      fasciaMeshes.length = 0;
      skinMeshes.length = 0;

      // 1. Investing Deep Fascia: wraps 2.5 mm over all real BodyParts3D/Z-Anatomy superficial muscles
      const fasciaMat = createIntegumentMaterial('fascia', state.skinOpacity);
      if (supMuscleMeshes.length > 0) {
        buildInflatedConformingShell(supMuscleMeshes, 0.0025, fasciaMat, fasciaGroup, fasciaMeshes, 'Deep Fascia');
      }

      // 2. Outer Skin Envelope: try real HuBMAP HRA Male Skin GLB (or local ./assets/organs/skin.glb) first,
      //    falling back seamlessly to an anatomically conforming 5.5 mm dermal hull over the live ecorche body.
      const skinMat = createIntegumentMaterial('skin', state.skinOpacity);
      const bodyBox = new THREE.Box3();
      boneMeshes.forEach(m => bodyBox.expandByObject(m));
      const bodySize = bodyBox.getSize(new THREE.Vector3());
      const bodyCenter = bodyBox.getCenter(new THREE.Vector3());

      const skinUrls = [
        ...(window.location.protocol.startsWith('http') && window.location.search.includes('local=1') ? ['./assets/organs/skin.glb'] : []),
        'https://cdn.humanatlas.io/hra-releases/v1.2/models/VH_M_Skin.glb',
        'https://cdn.humanatlas.io/digital-objects/ref-organ/skin-male/v1.1/assets/3d-vh-m-skin.glb'
      ];

      const skinLoader = new GLTFLoader();
      skinLoader.setMeshoptDecoder(MeshoptDecoder);
      skinLoader.setKTX2Loader(ktx2Loader);

      loadOrganGLBWithFallback(skinLoader, skinUrls)
        .then(({ gltf }) => {
          const root = gltf.scene;
          root.updateMatrixWorld(true);
          const sBox = new THREE.Box3().setFromObject(root);
          const sSize = sBox.getSize(new THREE.Vector3());
          const sCenter = sBox.getCenter(new THREE.Vector3());
          const targetH = Math.max(1.55, bodySize.y * 1.018);
          const scale = targetH / Math.max(sSize.y, 0.001);

          const wrap = new THREE.Group();
          wrap.position.set(bodyCenter.x, bodyBox.min.y + targetH * 0.5, bodyCenter.z + 0.005);
          root.scale.setScalar(scale);
          root.position.set(-sCenter.x * scale, -sCenter.y * scale, -sCenter.z * scale);
          wrap.add(root);

          root.traverse((obj) => {
            if (!obj.isMesh) return;
            if (!obj.geometry.attributes.normal) obj.geometry.computeVertexNormals();
            ensureTriplanarUVs(obj.geometry);
            const hasPBR = Boolean(obj.material && obj.material.map);
            if (hasPBR) {
              const cm = obj.material.clone();
              cm.transparent = state.skinOpacity < 0.98;
              cm.opacity = state.skinOpacity;
              cm.depthWrite = state.skinOpacity >= 0.98;
              obj.material = cm;
            } else {
              obj.material = skinMat;
            }
            obj.userData = { name: 'Skin Envelope (HuBMAP VHM)', layer: 'skin', isIntegument: true };
            skinMeshes.push(obj);
          });
          skinGroup.add(wrap);
        })
        .catch(() => {
          // Seamless anatomical conforming skin hull wrapped 5.5 mm around superficial muscles + cranium/extremities
          const hullSources = [
            ...supMuscleMeshes,
            ...boneMeshes.filter(m => {
              const rk = m.userData && m.userData.regionKey;
              return rk === 'skull' || rk === 'hand' || rk === 'foot';
            })
          ];
          buildInflatedConformingShell(hullSources, 0.0055, skinMat, skinGroup, skinMeshes, 'Skin Envelope');
        });
    }
