import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BASE_MAT_OVERRIDES = {
  iridescent: null,
  chrome: { color: 0xdbeafe, metalness: 0.92, roughness: 0.14, emissive: 0x0f172a },
  cobalt: { color: 0x6366f1, metalness: 0.25, roughness: 0.35, emissive: 0x1e1b4b },
  crimson: { color: 0xdc2626, metalness: 0.25, roughness: 0.38, emissive: 0x450a0a },
  forest: { color: 0x65a30d, metalness: 0.15, roughness: 0.45, emissive: 0x1a2e05 },
  galactic: { color: 0x4338ca, metalness: 0.55, roughness: 0.24, emissive: 0x312e81 },
  glacier: { color: 0xcbd5e1, metalness: 0.35, roughness: 0.22, emissive: 0x1e293b },
  icy: { color: 0x67e8f9, metalness: 0.30, roughness: 0.18, emissive: 0x083344 },
  liquid: { color: 0x38bdf8, metalness: 0.65, roughness: 0.10, emissive: 0x0c4a6e },
  midnight: { color: 0x1e1b4b, metalness: 0.40, roughness: 0.35, emissive: 0x0f172a },
  orange: { color: 0xf97316, metalness: 0.20, roughness: 0.42, emissive: 0x431407 },
  purple: { color: 0xa855f7, metalness: 0.25, roughness: 0.38, emissive: 0x3b0764 },
  red: { color: 0xef4444, metalness: 0.20, roughness: 0.40, emissive: 0x450a0a },
  butter: { color: 0xfde68a, metalness: 0.15, roughness: 0.42, emissive: 0x422006 },
  xray: { color: 0x34d399, metalness: 0.15, roughness: 0.25, emissive: 0x065f46, wireframe: true }
};

const NETWORK_COLORS = {
  'lab-chamber': 0x22d3ee, 'opensea-dark': 0x2081e2, ethereum: 0x627eea, base: 0x0052ff,
  polygon: 0x8247e5, bnb: 0xf0b90b, arbitrum: 0x28a0f0, optimism: 0xff0420, avalanche: 0xe84142,
  scroll: 0xe5b57b, abstract: 0x00de73, apechain: 0xf59e0b, zora: 0xa855f7, omnichain: 0xec4899,
  'opensea-whale': 0x2081e2
};

const AURA_COLORS = {
  blaze: 0xf97316, blossom: 0xf472b6, prism: 0x38bdf8, shock: 0xfde047, fated: 0xc084fc,
  luster: 0x67e8f9, bubbles: 0x38bdf8, spooky: 0xa855f7, cursed: 0xf43f5e, magnetic: 0x818cf8,
  radioactive: 0x4ade80, elemental: 0x22d3ee, shimmer: 0xf472b6, witchy: 0x9333ea,
  superchain: 0xff0420, openseapulse: 0x2081e2, whalevault: 0xfacc15, hyperdrive: 0xec4899,
  godlightning: 0xa855f7
};

function dataUriToBuffer(uri) {
  const comma = uri.indexOf(',');
  const binary = atob(uri.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function boot() {
  const payload = window.YAPPER || {};
  const traits = payload.traits || {};
  const models = payload.models || {};
  const host = document.getElementById('stage') || document.body;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 1.05, 3.45);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  host.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.78, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 2.1;
  controls.maxDistance = 5.4;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.45;

  const netHex = NETWORK_COLORS[traits.bg] || 0x38bdf8;
  scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.85);
  key.position.set(2.5, 4.2, 3.4);
  const rim = new THREE.DirectionalLight(netHex, 1.65);
  rim.position.set(-2.6, 2.2, -2.5);
  const fill = new THREE.DirectionalLight(0xc084fc, 0.95);
  fill.position.set(2.0, -0.3, 1.8);
  scene.add(key, rim, fill);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.022, 16, 64),
    new THREE.MeshStandardMaterial({ color: netHex, emissive: netHex, emissiveIntensity: 1.4, metalness: 0.7, roughness: 0.2 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);

  const auraGroup = new THREE.Group();
  auraGroup.position.set(0, 0.85, 0);
  scene.add(auraGroup);
  if (traits.aura && traits.aura !== 'none') {
    const aCol = AURA_COLORS[traits.aura] || 0xa855f7;
    for (let i = 0; i < 2; i++) {
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(0.68 + i * 0.14, 0.011, 12, 64),
        new THREE.MeshBasicMaterial({ color: aCol, transparent: true, opacity: 0.78 })
      );
      torus.rotation.set(Math.PI / 2 + (i === 0 ? 0.16 : -0.18), 0, i * 0.35);
      torus.position.y = -0.52 + i * 0.14;
      auraGroup.add(torus);
    }
  }

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const loadModel = (uri) => new Promise((resolve, reject) => {
    loader.parse(dataUriToBuffer(uri), '', resolve, reject);
  });

  let mixer = null;
  let leftHandAnchor = null;
  let rightHandAnchor = null;
  const handQ = new THREE.Quaternion();
  const handS = new THREE.Vector3();

  if (models.base) {
    const gltf = await loadModel(models.base);
    const root = gltf.scene;
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const scale = 1.55 / Math.max(0.001, size.y);
    root.scale.setScalar(scale);
    root.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(root);
    const center = scaledBox.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -scaledBox.min.y, -center.z);

    const matCfg = BASE_MAT_OVERRIDES[traits.base] || null;
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const m = obj.material.clone();
      if (matCfg) {
        const isNeutralTint = traits.base === 'chrome' || traits.base === 'glacier' || traits.base === 'xray';
        m.color.lerp(new THREE.Color(matCfg.color), isNeutralTint ? 0.55 : 0.74);
        m.metalness = matCfg.metalness ?? m.metalness;
        m.roughness = matCfg.roughness ?? m.roughness;
        m.emissive = new THREE.Color(matCfg.emissive || 0x000000);
        m.emissiveIntensity = traits.base === 'xray' ? 0.45 : 0.12;
        m.wireframe = Boolean(matCfg.wireframe);
      }
      obj.material = m;
    });

    let headBone = null;
    let spineBone = null;
    let leftHandBone = null;
    let rightHandBone = null;
    root.traverse((obj) => {
      if (!obj.isBone) return;
      const n = obj.name.toLowerCase();
      const compact = n.replace(/[^a-z0-9]/g, '');
      if (!headBone && n.includes('head') && !n.includes('end')) headBone = obj;
      if (!spineBone && (n.includes('spine2') || n.includes('chest') || n.includes('upperchest') || n === 'spine')) spineBone = obj;
      if (!leftHandBone && (compact === 'lhand' || compact === 'lefthand' || compact.endsWith('lefthand'))) leftHandBone = obj;
      if (!rightHandBone && (compact === 'rhand' || compact === 'righthand' || compact.endsWith('righthand'))) rightHandBone = obj;
    });

    const headAnchor = new THREE.Group();
    const backAnchor = new THREE.Group();
    const headTopWorld = new THREE.Vector3(0, scaledBox.max.y - 0.055, 0);
    const backWorld = new THREE.Vector3(scaledBox.min.x + 0.02, 0.84, 0);
    if (headBone) {
      headBone.updateWorldMatrix(true, false);
      const ws = new THREE.Vector3();
      headBone.getWorldScale(ws);
      headAnchor.position.copy(headBone.worldToLocal(headTopWorld));
      headAnchor.scale.set(1 / (Math.abs(ws.x) || 1), 1 / (Math.abs(ws.y) || 1), 1 / (Math.abs(ws.z) || 1));
      headBone.add(headAnchor);
    } else {
      headAnchor.position.copy(root.worldToLocal(headTopWorld));
      headAnchor.scale.setScalar(1 / scale);
      root.add(headAnchor);
    }
    if (spineBone) {
      spineBone.updateWorldMatrix(true, false);
      const ws = new THREE.Vector3();
      spineBone.getWorldScale(ws);
      backAnchor.position.copy(spineBone.worldToLocal(backWorld));
      backAnchor.scale.set(1 / (Math.abs(ws.x) || 1), 1 / (Math.abs(ws.y) || 1), 1 / (Math.abs(ws.z) || 1));
      spineBone.add(backAnchor);
    } else {
      backAnchor.position.copy(root.worldToLocal(backWorld));
      backAnchor.scale.setScalar(1 / scale);
      root.add(backAnchor);
    }

    const rigPivot = new THREE.Group();
    rigPivot.rotation.y = -Math.PI / 2;
    rigPivot.add(root);
    scene.add(rigPivot);

    if (gltf.animations && gltf.animations.length) {
      mixer = new THREE.AnimationMixer(root);
      mixer.clipAction(gltf.animations[0]).play();
      mixer.update(0.05);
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
      anchor.scale.set(1 / (Math.abs(worldS.x) || 1), 1 / (Math.abs(worldS.y) || 1), 1 / (Math.abs(worldS.z) || 1));
      bone.add(anchor);
      return anchor;
    };
    leftHandAnchor = makeHandAnchor(leftHandBone);
    rightHandAnchor = makeHandAnchor(rightHandBone);

    if (models.head) {
      const headGltf = await loadModel(models.head);
      const obj = headGltf.scene;
      const pbox = new THREE.Box3().setFromObject(obj);
      const psz = pbox.getSize(new THREE.Vector3());
      const targetS = (traits.headwear === 'crown' ? 0.46 : 0.52) / Math.max(0.01, psz.x, psz.y, psz.z);
      obj.scale.setScalar(targetS);
      obj.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(obj);
      const c2 = b2.getCenter(new THREE.Vector3());
      obj.position.set(-c2.x, -b2.min.y - 0.035, -c2.z);
      headAnchor.add(obj);
    } else if (traits.headwear === 'halo' || traits.headwear === 'diamondhalo') {
      const col = traits.headwear === 'diamondhalo' ? 0x38bdf8 : 0xfacc15;
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.03, 16, 48),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, metalness: 0.85, roughness: 0.15 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, 0.15, 0);
      headAnchor.add(halo);
    }

    if (models.wearable) {
      const wearGltf = await loadModel(models.wearable);
      const obj = wearGltf.scene;
      const pbox = new THREE.Box3().setFromObject(obj);
      const psz = pbox.getSize(new THREE.Vector3());
      const wearId = traits.wearable;
      const targetLength = wearId === 'trident' ? 1.2 : wearId === 'sword' ? 0.95 : 1.62;
      obj.scale.setScalar(targetLength / Math.max(0.01, psz.x, psz.y, psz.z));
      if (wearId === 'trident') obj.rotation.set(0, -Math.PI / 2, -0.10);
      else if (wearId === 'sword') obj.rotation.set(0, Math.PI / 2, 0);
      obj.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(obj);
      const c2 = b2.getCenter(new THREE.Vector3());
      if (wearId === 'trident' && leftHandAnchor) {
        obj.position.set(-c2.x + 0.16, -(targetLength * 0.26), -c2.z + 0.03);
        leftHandAnchor.add(obj);
      } else if (wearId === 'sword' && rightHandAnchor) {
        obj.position.set(-0.29, -0.08, 0.03);
        rightHandAnchor.add(obj);
      } else {
        obj.position.set(-c2.x - 0.06, -c2.y + 0.02, -c2.z);
        backAnchor.add(obj);
      }
    }
  }

  const resize = () => {
    const w = Math.max(240, host.clientWidth || window.innerWidth || 420);
    const h = Math.max(240, host.clientHeight || window.innerHeight || 420);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  resize();
  window.addEventListener('resize', resize);

  const clock = new THREE.Clock();
  const tick = () => {
    const dt = Math.min(0.05, clock.getDelta());
    if (mixer) mixer.update(dt);
    for (const anchor of [leftHandAnchor, rightHandAnchor]) {
      const bone = anchor?.parent;
      if (!bone) continue;
      bone.updateWorldMatrix(true, false);
      bone.getWorldQuaternion(handQ);
      bone.getWorldScale(handS);
      anchor.quaternion.copy(handQ).invert();
      anchor.scale.set(1 / (Math.abs(handS.x) || 1), 1 / (Math.abs(handS.y) || 1), 1 / (Math.abs(handS.z) || 1));
    }
    auraGroup.rotation.y += dt * 0.85;
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  tick();
}

boot().catch((err) => {
  const host = document.getElementById('stage') || document.body;
  host.textContent = '3D viewer error';
  console.error(err);
});
