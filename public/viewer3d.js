import {EXTRA_NETWORKS,TRAIT_LISTS} from '/wallet.js';
// Interactive Three.js 3D Stage for Discord Yappers 2026 (Tripo GLB Rig + 3D Rare Traits + PBR Base Colors)
const THREE_CDN = 'https://esm.sh/three@0.170.0';
const CONTROLS_CDN = 'https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js';
const GLTF_CDN = 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
const MESHOPT_CDN = 'https://esm.sh/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';

const BASE_MAT_OVERRIDES = {
  iridescent: null,
  chrome:     { color: 0xdbeafe, metalness: 0.92, roughness: 0.14, emissive: 0x0f172a },
  cobalt:     { color: 0x6366f1, metalness: 0.25, roughness: 0.35, emissive: 0x1e1b4b },
  crimson:    { color: 0xdc2626, metalness: 0.25, roughness: 0.38, emissive: 0x450a0a },
  forest:     { color: 0x65a30d, metalness: 0.15, roughness: 0.45, emissive: 0x1a2e05 },
  galactic:   { color: 0x4338ca, metalness: 0.55, roughness: 0.24, emissive: 0x312e81 },
  glacier:    { color: 0xcbd5e1, metalness: 0.35, roughness: 0.22, emissive: 0x1e293b },
  icy:        { color: 0x67e8f9, metalness: 0.30, roughness: 0.18, emissive: 0x083344 },
  liquid:     { color: 0x38bdf8, metalness: 0.65, roughness: 0.10, emissive: 0x0c4a6e },
  midnight:   { color: 0x1e1b4b, metalness: 0.40, roughness: 0.35, emissive: 0x0f172a },
  orange:     { color: 0xf97316, metalness: 0.20, roughness: 0.42, emissive: 0x431407 },
  purple:     { color: 0xa855f7, metalness: 0.25, roughness: 0.38, emissive: 0x3b0764 },
  red:        { color: 0xef4444, metalness: 0.20, roughness: 0.40, emissive: 0x450a0a },
  butter:     { color: 0xfde68a, metalness: 0.15, roughness: 0.42, emissive: 0x422006 },
  xray:       { color: 0x34d399, metalness: 0.15, roughness: 0.25, emissive: 0x065f46, wireframe: true }
};

const NETWORK_COLORS = {
  'lab-chamber': 0x22d3ee,
  'opensea-dark': 0x2081e2,
  ethereum: 0x627eea,
  base: 0x0052ff,
  polygon: 0x8247e5,
  bnb: 0xf0b90b,
  arbitrum: 0x28a0f0,
  optimism: 0xff0420,
  avalanche: 0xe84142,
  scroll: 0xe5b57b,
  abstract: 0x00de73,
  apechain: 0xf59e0b,
  zora: 0xa855f7,
  omnichain: 0xec4899,
  'opensea-whale': 0x2081e2
};

const AURA_COLORS = {
  blaze: 0xf97316, blossom: 0xf472b6, prism: 0x38bdf8, shock: 0xfde047,
  fated: 0xc084fc, luster: 0x67e8f9, bubbles: 0x38bdf8, spooky: 0xa855f7,
  cursed: 0xf43f5e, magnetic: 0x818cf8, radioactive: 0x4ade80, elemental: 0x22d3ee,
  shimmer: 0xf472b6, witchy: 0x9333ea, superchain: 0xff0420, openseapulse: 0x2081e2,
  whalevault: 0xfacc15, hyperdrive: 0xec4899, godlightning: 0xa855f7
};

let modsPromise = null;
async function loadThreeModules() {
  if (!modsPromise) {
    modsPromise = Promise.all([import(THREE_CDN), import(CONTROLS_CDN), import(GLTF_CDN), import(MESHOPT_CDN)])
      .then(([THREE, ctrl, gltf, meshopt]) => ({
        THREE,
        OrbitControls: ctrl.OrbitControls,
        GLTFLoader: gltf.GLTFLoader,
        MeshoptDecoder: meshopt.MeshoptDecoder || meshopt.default || meshopt
      }));
  }
  return modsPromise;
}

export class Yapper3DStage {
  constructor(container) {
    this.container = container;
    this.disposed = false;
    this.THREE = null;
    this.loader = null;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.mixer = null;
    this.clips = [];
    this.activeAction = null;
    this.animMode = 'idle';
    this.baseRoot = null;
    this.headAnchor = null;
    this.backAnchor = null;
    this.leftHandAnchor = null;
    this.rightHandAnchor = null;
    this.propCache = new Map();
    this.attachedHead = null;
    this.attachedBack = null;
    this.attachedLeftHand = null;
    this.attachedRightHand = null;
    this.auraGroup = null;
    this.floorRing = null;
    this.rimLight = null;
    this.clock = null;
    this.equipped = {};
    this.assets3d = {};
    this._raf = 0;
    this._ro = null;
  }

  async init(assets3d = {}, equipped = {}) {
    this.assets3d = assets3d || {};
    this.equipped = { ...equipped };
    const { THREE, OrbitControls, GLTFLoader, MeshoptDecoder } = await loadThreeModules();
    if (this.disposed) return;

    this.THREE = THREE;
    this._handSyncQuaternion = new THREE.Quaternion();
    this._handSyncScale = new THREE.Vector3();
    this.loader = new GLTFLoader();
    if (MeshoptDecoder && typeof this.loader.setMeshoptDecoder === 'function') {
      this.loader.setMeshoptDecoder(MeshoptDecoder);
    }
    this.clock = new THREE.Clock();

    const w = Math.max(260, this.container.clientWidth || 420);
    const h = Math.max(260, this.container.clientHeight || 420);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
    this.camera.position.set(0, 1.05, 3.45);

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);
    this._bindResizeObserver(this.container);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.78, 0);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.1;
    this.controls.maxDistance = 5.4;
    this.controls.minPolarAngle = Math.PI * 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.45;
    this.controls.update();

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.15);
    const key = new THREE.DirectionalLight(0xffffff, 1.85);
    key.position.set(2.5, 4.2, 3.4);
    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.65);
    this.rimLight.position.set(-2.6, 2.2, -2.5);
    const fill = new THREE.DirectionalLight(0xc084fc, 0.95);
    fill.position.set(2.0, -0.3, 1.8);
    this.scene.add(hemi, key, this.rimLight, fill);

    // Holographic glowing pedestal disc
    const ringGeo = new THREE.TorusGeometry(0.68, 0.022, 16, 64);
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.4, metalness: 0.7, roughness: 0.2 });
    this.floorRing = new THREE.Mesh(ringGeo, ringMat);
    this.floorRing.rotation.x = Math.PI / 2;
    this.floorRing.position.y = 0.02;
    this.scene.add(this.floorRing);

    this.auraGroup = new THREE.Group();
    this.auraGroup.position.set(0, 0.85, 0);
    this.scene.add(this.auraGroup);

    const baseGlbUrl = this.assets3d?.baseModel || '/assets/3d/yapper_base.glb';
    await this.loadBase(baseGlbUrl);
    await this.applyEquipped(this.equipped);

    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      if (this.mixer) this.mixer.update(dt);
      this._syncHandAnchors();
      if (this.auraGroup) {
        this.auraGroup.rotation.y += dt * 0.85;
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this._raf = requestAnimationFrame(tick);
    };
    tick();
  }

  async loadBase(url) {
    const THREE = this.THREE;
    try {
      const gltf = await this.loader.loadAsync(url);
      if (this.disposed) return;
      const root = gltf.scene;
      // Normalize scale cleanly to ~1.55m height resting on y=0
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const scale = 1.55 / Math.max(0.001, size.y);
      root.scale.setScalar(scale);
      root.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(root);
      const center = scaledBox.getCenter(new THREE.Vector3());
      root.position.set(-center.x, -scaledBox.min.y, -center.z);

      root.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          obj.userData.origMat = obj.material.clone();
        }
      });

      // Locate skeleton anchors for Headwear & Back Wings/Props
      let headBone = null;
      let spineBone = null;
      let leftHandBone = null;
      let rightHandBone = null;
      root.traverse((obj) => {
        if (obj.isBone) {
          const n = obj.name.toLowerCase();
          const compact = n.replace(/[^a-z0-9]/g, '');
          if (!headBone && (n.includes('head') && !n.includes('end'))) headBone = obj;
          if (!spineBone && (n.includes('spine2') || n.includes('chest') || n.includes('upperchest') || n === 'spine')) spineBone = obj;
          if (!leftHandBone && (compact === 'lhand' || compact === 'lefthand' || compact.endsWith('lefthand'))) leftHandBone = obj;
          if (!rightHandBone && (compact === 'rhand' || compact === 'righthand' || compact.endsWith('righthand'))) rightHandBone = obj;
        }
      });

      this.headAnchor = new THREE.Group();
      this.backAnchor = new THREE.Group();
      // Tripo assets face +X (left/right along ±Z, up along +Y). Normalize mounts in root T-pose space, then orient rigGroup -90deg around Y to face +Z camera.
      const headTopWorld = new THREE.Vector3(0, scaledBox.max.y - 0.055, 0);
      const backWorld = new THREE.Vector3(scaledBox.min.x + 0.02, 0.84, 0);
      if (headBone) {
        headBone.updateWorldMatrix(true, false);
        const ws = new THREE.Vector3();
        headBone.getWorldScale(ws);
        this.headAnchor.position.copy(headBone.worldToLocal(headTopWorld));
        this.headAnchor.scale.set(1 / (Math.abs(ws.x) || 1), 1 / (Math.abs(ws.y) || 1), 1 / (Math.abs(ws.z) || 1));
        headBone.add(this.headAnchor);
      } else {
        this.headAnchor.position.copy(root.worldToLocal(headTopWorld));
        this.headAnchor.scale.setScalar(1 / scale);
        root.add(this.headAnchor);
      }
      if (spineBone) {
        spineBone.updateWorldMatrix(true, false);
        const ws = new THREE.Vector3();
        spineBone.getWorldScale(ws);
        this.backAnchor.position.copy(spineBone.worldToLocal(backWorld));
        this.backAnchor.scale.set(1 / (Math.abs(ws.x) || 1), 1 / (Math.abs(ws.y) || 1), 1 / (Math.abs(ws.z) || 1));
        spineBone.add(this.backAnchor);
      } else {
        this.backAnchor.position.copy(root.worldToLocal(backWorld));
        this.backAnchor.scale.setScalar(1 / scale);
        root.add(this.backAnchor);
      }

      const rigPivot = new THREE.Group();
      rigPivot.rotation.y = -Math.PI / 2;
      rigPivot.add(root);
      this.baseRoot = root;
      this.scene.add(rigPivot);

      this.clips = gltf.animations || [];
      if (this.clips.length) {
        this.mixer = new THREE.AnimationMixer(root);
        // Sample the starting pose before taking the inverse hand rotations. This keeps
        // each prop's local axes stable while the hand bones animate around that pose.
        this.activeAction = this.mixer.clipAction(this.clips[0]);
        this.activeAction.play();
        this.mixer.update(0.05);
        root.updateWorldMatrix(true, true);
      }
      const makeHandAnchor = (bone) => {
        if (!bone) return null;
        bone.updateWorldMatrix(true, false);
        const worldQ = new THREE.Quaternion();
        const worldS = new THREE.Vector3();
        bone.getWorldQuaternion(worldQ);
        bone.getWorldScale(worldS);
        const anchor = new THREE.Group();
        anchor.quaternion.copy(worldQ).invert();
        anchor.scale.set(
          1 / (Math.abs(worldS.x) || 1),
          1 / (Math.abs(worldS.y) || 1),
          1 / (Math.abs(worldS.z) || 1)
        );
        
        bone.add(anchor);
        return anchor;
      };
      // L_Hand is screen-right after rigPivot's -90 degree turn; R_Hand is screen-left.
      this.leftHandAnchor = makeHandAnchor(leftHandBone);
      this.rightHandAnchor = makeHandAnchor(rightHandBone);
    } catch (err) {
      console.warn('Base GLB load warning:', err);
    }
  }

  _syncHandAnchors() {
    if (!this.THREE) return;
    const q = this._handSyncQuaternion;
    const s = this._handSyncScale;
    for (const anchor of [this.leftHandAnchor, this.rightHandAnchor]) {
      const bone = anchor?.parent;
      if (!bone) continue;
      bone.updateWorldMatrix(true, false);
      bone.getWorldQuaternion(q);
      bone.getWorldScale(s);
      // Keep the prop upright in stage space while the palm position follows
      // the animated hand. Victory's curled wrist must not swing the weapon
      // through the character's face.
      anchor.quaternion.copy(q).invert();
      anchor.scale.set(
        1 / (Math.abs(s.x) || 1),
        1 / (Math.abs(s.y) || 1),
        1 / (Math.abs(s.z) || 1)
      );
    }
  }

  playClip(indexOrName = 0) {
    if (!this.mixer || !this.clips.length) return;
    let clip = typeof indexOrName === 'number'
      ? (this.clips[indexOrName] || this.clips[0])
      : this.clips.find(c => c.name.toLowerCase().includes(String(indexOrName).toLowerCase())) || this.clips[0];
    if (!clip) return;
    const next = this.mixer.clipAction(clip);
    if (this.activeAction && this.activeAction !== next) {
      this.activeAction.fadeOut(0.35);
    }
    next.reset().fadeIn(0.35).play();
    this.activeAction = next;
  }

  async loadPropGlb(url) {
    if (this.propCache.has(url)) return this.propCache.get(url).clone();
    const gltf = await this.loader.loadAsync(url);
    this.propCache.set(url, gltf.scene);
    return gltf.scene.clone();
  }

  async applyEquipped(equipped = {}) {
    this.equipped = { ...equipped };
    if (!this.THREE || !this.scene) return;
    const THREE = this.THREE;

    // 1. Network Rim Color & Floor Ring
    const extra=EXTRA_NETWORKS.find(([id])=>id===equipped.bg);
    const netHex=extra?parseInt(extra[2],16):NETWORK_COLORS[equipped.bg]||0x38bdf8;
    if(this.renderer && TRAIT_LISTS.bg.includes(equipped.bg)){
      this.renderer.domElement.style.background='center / cover url("'+(extra?'/networks/':'/assets/bg/')+equipped.bg+'.png")';
    }
    if (this.rimLight) this.rimLight.color.setHex(netHex);
    if (this.floorRing?.material) {
      this.floorRing.material.color.setHex(netHex);
      this.floorRing.material.emissive.setHex(netHex);
    }

    // 2. Dynamic Base Material / Tint across all 15 Bases (preserve original on iridescent)
    if (this.baseRoot) {
      const matCfg = BASE_MAT_OVERRIDES[equipped.base] || null;
      this.baseRoot.traverse((obj) => {
        if (!obj.isMesh || !obj.userData.origMat) return;
        const m = obj.userData.origMat.clone();
        if (matCfg) {
          const isNeutralTint = equipped.base === 'chrome' || equipped.base === 'glacier' || equipped.base === 'xray';
          m.color.lerp(new THREE.Color(matCfg.color), isNeutralTint ? 0.55 : 0.74);
          m.metalness = matCfg.metalness ?? m.metalness;
          m.roughness = matCfg.roughness ?? m.roughness;
          m.emissive = new THREE.Color(matCfg.emissive || 0x000000);
          m.emissiveIntensity = equipped.base === 'xray' ? 0.45 : 0.12;
          m.wireframe = Boolean(matCfg.wireframe);
        }
        obj.material = m;
      });
    }

    // 3. Rare 3D Headwear (Tripo GLB + procedural Halo/Laser fallback)
    if (this.attachedHead && this.headAnchor) {
      this.headAnchor.remove(this.attachedHead);
      this.attachedHead = null;
    }
    const headId = equipped.headwear;
    const headUrl = this.assets3d?.headwear?.[headId];
    if (headUrl && this.headAnchor) {
      try {
        const obj = await this.loadPropGlb(headUrl);
        const box = new THREE.Box3().setFromObject(obj);
        const sz = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(0.01, sz.x, sz.y, sz.z);
        const targetS = (headId === 'crown' ? 0.46 : 0.52) / maxDim;
        obj.scale.setScalar(targetS);
        obj.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(obj);
        const c2 = b2.getCenter(new THREE.Vector3());
        obj.position.set(-c2.x, -b2.min.y - 0.035, -c2.z);
        this.headAnchor.add(obj);
        this.attachedHead = obj;
      } catch {}
    } else if ((headId === 'halo' || headId === 'diamondhalo') && this.headAnchor) {
      const col = headId === 'diamondhalo' ? 0x38bdf8 : 0xfacc15;
      const g = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.03, 16, 48),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, metalness: 0.85, roughness: 0.15 })
      );
      g.rotation.x = Math.PI / 2;
      g.position.set(0, 0.15, 0);
      this.headAnchor.add(g);
      this.attachedHead = g;
    }

    // 4. Rare 3D Wearables / Wings (back) and handheld weapons (hand bones)
    if (this.attachedBack && this.backAnchor) {
      this.backAnchor.remove(this.attachedBack);
      this.attachedBack = null;
    }
    if (this.attachedLeftHand && this.leftHandAnchor) {
      this.leftHandAnchor.remove(this.attachedLeftHand);
      this.attachedLeftHand = null;
    }
    if (this.attachedRightHand && this.rightHandAnchor) {
      this.rightHandAnchor.remove(this.attachedRightHand);
      this.attachedRightHand = null;
    }
    const wearId = equipped.wearable;
    const wearUrl = this.assets3d?.wearable?.[wearId];
    const handAnchor = wearId === 'trident'
      ? this.leftHandAnchor
      : wearId === 'sword'
        ? this.rightHandAnchor
        : null;
    const targetAnchor = handAnchor || this.backAnchor;
    if (wearUrl && targetAnchor) {
      try {
        const obj = await this.loadPropGlb(wearUrl);
        const box = new THREE.Box3().setFromObject(obj);
        const sz = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(0.01, sz.x, sz.y, sz.z);
        const targetLength = wearId === 'trident' ? 1.2 : wearId === 'sword' ? 0.95 : 1.62;
        const targetS = targetLength / maxDim;
        obj.scale.setScalar(targetS);
        if (wearId === 'trident') obj.rotation.set(0, -Math.PI / 2, -0.10);
        else if (wearId === 'sword') obj.rotation.set(0, Math.PI / 2, 0);
        obj.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(obj);
        const c2 = b2.getCenter(new THREE.Vector3());
        if (wearId === 'trident' && handAnchor) {
          // The hand meets the shaft about 26% up from the butt. Bring the GLB
          // forward so its head and shaft stay visible in front of the character.
          obj.position.set(-c2.x + 0.16, -(targetLength * 0.26), -c2.z + 0.03);
          handAnchor.add(obj);
          this.attachedLeftHand = obj;
        } else if (wearId === 'sword' && handAnchor) {
          // Turn the GLB's depth axis upright and bring the hilt to the palm.
          obj.position.set(-0.29, -0.08, 0.03);
          handAnchor.add(obj);
          this.attachedRightHand = obj;
        } else {
          const yOff = 0.02;
          const zOff = 0;
          obj.position.set(-c2.x - 0.06, -c2.y + yOff, -c2.z + zOff);
          this.backAnchor.add(obj);
          this.attachedBack = obj;
        }
      } catch {}
    }

    if (this.auraGroup) {
      this.auraGroup.clear();
      const auraId = equipped.aura;
      if (auraId && auraId !== 'none') {
        const aCol = AURA_COLORS[auraId] || 0xa855f7;
        for (let i = 0; i < 2; i++) {
          const r = new THREE.Mesh(
            new THREE.TorusGeometry(0.68 + i * 0.14, 0.011, 12, 64),
            new THREE.MeshBasicMaterial({ color: aCol, transparent: true, opacity: 0.78 })
          );
          r.rotation.set(Math.PI / 2 + (i === 0 ? 0.16 : -0.18), 0, i * 0.35);
          r.position.y = -0.52 + i * 0.14;
          this.auraGroup.add(r);
        }
      }
    }
  }

  _bindResizeObserver(el) {
    if (this._ro) this._ro.disconnect();
    if (typeof ResizeObserver !== 'undefined' && el) {
      this._ro = new ResizeObserver(() => {
        if (!this.renderer || !this.camera || !this.container) return;
        const w = Math.max(240, this.container.clientWidth || 420);
        const h = Math.max(240, this.container.clientHeight || 420);
        this._updateCameraForSize(w, h);
        this.renderer.setSize(w, h);
      });
      this._ro.observe(el);
    }
  }

  attachToContainer(newContainer) {
    if (!newContainer || !this.renderer) return;
    this.container = newContainer;
    const w = Math.max(240, newContainer.clientWidth || 420);
    const h = Math.max(240, newContainer.clientHeight || 420);
    this._updateCameraForSize(w, h);
    this.renderer.setSize(w, h);
    if (this.renderer.domElement.parentElement !== newContainer) {
      newContainer.innerHTML = '';
      newContainer.appendChild(this.renderer.domElement);
    }
    this._bindResizeObserver(newContainer);
  }

  _updateCameraForSize(w, h) {
    if (!this.camera) return;
    this.camera.aspect = w / h;
    // Preserve the same horizontal view on portrait screens so hand props do
    // not get cropped by the narrower canvas.
    const baseFov = 34 * Math.PI / 180;
    const portraitMargin = this.camera.aspect < 1 ? 4 : 0;
    this.camera.fov = Math.min(62, 2 * Math.atan(Math.tan(baseFov / 2) / Math.min(1,this.camera.aspect)) * 180 / Math.PI + portraitMargin);
    this.camera.updateProjectionMatrix();
  }

  captureDataUrl() {
    if (!this.renderer || !this.scene || !this.camera) return '';
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this._raf);
    this._ro?.disconnect();
    this._ro = null;
    this.controls?.dispose();
    this.renderer?.dispose();
    if (this.container) this.container.innerHTML = '';
  }
}
