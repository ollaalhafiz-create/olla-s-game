import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

THREE.Cache.enabled = true;

export const EXTERNAL_BIKE_GLB_URL =
  'https://cdn.jsdelivr.net/gh/SantiMarin07/garaje-3d@main/modelos/Gixxer150_piezas.glb';

export const EXTERNAL_RIDER_GLB_URL =
  'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/models/gltf/Soldier.glb';

export const EXTERNAL_SPECTATOR_GLB_URL =
  'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/models/gltf/Michelle.glb';

export const EXTERNAL_CLIFF_URLS = {
  rockFace01:
    'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/rock_face_01/rock_face_01_1k.gltf',
  rockFace02:
    'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/rock_face_02/rock_face_02_1k.gltf',
} as const;

export const EXTERNAL_PBR_TEXTURES = {
  cliffDiff:
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cliff_side/cliff_side_diff_1k.jpg',
  cliffNor:
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cliff_side/cliff_side_nor_gl_1k.jpg',
  cliffRough:
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cliff_side/cliff_side_rough_1k.jpg',
  sandDiff:
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/old_sandstone_02/old_sandstone_02_diff_1k.jpg',
  sandNor:
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/old_sandstone_02/old_sandstone_02_nor_gl_1k.jpg',
  barkDiff:
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/knotted_pine_bark/knotted_pine_bark_diff_1k.jpg',
  barkNor:
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/knotted_pine_bark/knotted_pine_bark_nor_gl_1k.jpg',
} as const;

export interface NatureTexturesBundle {
  cliffDiff: THREE.Texture | null;
  cliffNor: THREE.Texture | null;
  cliffRough: THREE.Texture | null;
  sandDiff: THREE.Texture | null;
  sandNor: THREE.Texture | null;
  barkDiff: THREE.Texture | null;
  barkNor: THREE.Texture | null;
}

export interface ExternalAssetsBundle {
  bikeTemplate: THREE.Group | null;
  riderTemplate: THREE.Group | null;
  spectatorTemplate: THREE.Group | null;
  cliff01Template: THREE.Group | null;
  cliff02Template: THREE.Group | null;
  textures: NatureTexturesBundle;
}

export interface RealBikeRig {
  group: THREE.Group;
  steerPivot: THREE.Group;
  frontWheel: THREE.Object3D | null;
  rearWheel: THREE.Object3D | null;
  primaryMats: THREE.MeshStandardMaterial[];
  secondaryMats: THREE.MeshStandardMaterial[];
  rimMats: THREE.MeshStandardMaterial[];
  forkMats: THREE.MeshStandardMaterial[];
  brakeLightMats: THREE.MeshStandardMaterial[];
  shadowMeshes: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

export interface RealRiderRig {
  group: THREE.Group;
  rigRoot: THREE.Group;
  baseRigPos: THREE.Vector3;
  spineBones: THREE.Bone[];
  neckBone: THREE.Bone | null;
  headBone: THREE.Bone | null;
  leftUpLeg: THREE.Bone | null;
  rightUpLeg: THREE.Bone | null;
  leftUpLegBaseQ: THREE.Quaternion;
  rightUpLegBaseQ: THREE.Quaternion;
  suitMats: THREE.MeshStandardMaterial[];
  trimMats: THREE.MeshStandardMaterial[];
  helmetAccentMats: THREE.MeshStandardMaterial[];
  stripeUniforms: Array<{ uStripeColor: { value: THREE.Color } }>;
  helmetShellMats: THREE.MeshStandardMaterial[];
  visorMats: THREE.MeshStandardMaterial[];
  shadowMeshes: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

export interface SpectatorPrototypeMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

let cachedBundle: ExternalAssetsBundle | null = null;
let loadPromise: Promise<ExternalAssetsBundle> | null = null;
const listeners = new Set<() => void>();

let sharedRaceSuitTex: THREE.CanvasTexture | null = null;
let sharedCarbonTex: THREE.CanvasTexture | null = null;

function getRaceSuitTexture(): THREE.CanvasTexture {
  if (sharedRaceSuitTex) return sharedRaceSuitTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Crisp neutral leather racing suit base so livery color tint stays bright & true
  ctx.fillStyle = '#eceff4';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle leather grain + perforated breathability texture
  for (let i = 0; i < 6000; i++) {
    const v = 218 + Math.floor(Math.random() * 32);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Subtle armor seam & racing stitch lines
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.22)';
  ctx.lineWidth = 3;
  for (let y = 36; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  for (let x = 32; x < 512; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 8;
  sharedRaceSuitTex = tex;
  return tex;
}

function getSharedCarbonTexture(): THREE.CanvasTexture {
  if (sharedCarbonTex) return sharedCarbonTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#28303e';
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      if ((x / 8 + y / 8) % 2 === 0) ctx.fillRect(x, y, 4, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  sharedCarbonTex = tex;
  return tex;
}

function loadGLTF(url: string): Promise<THREE.Group | null> {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((requestedUrl) => {
    const phMatch = requestedUrl.match(
      /^(https:\/\/dl\.polyhaven\.org\/file\/ph-assets\/Models)\/gltf\/\d+k\/([^/]+)\/textures\/([^/?#]+)$/
    );
    if (phMatch) {
      return `${phMatch[1]}/jpg/1k/${phMatch[2]}/${phMatch[3]}`;
    }
    const relMatch = requestedUrl.match(
      /^textures\/(rock_face_\d+)_([^/?#]+)$/
    );
    if (relMatch) {
      return `https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/${relMatch[1]}/${relMatch[1]}_${relMatch[2]}`;
    }
    return requestedUrl;
  });
  const loader = new GLTFLoader(manager);
  loader.setCrossOrigin('anonymous');
  return new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => resolve(gltf.scene),
      undefined,
      () => resolve(null)
    );
  });
}

function loadTex(
  url: string,
  srgb: boolean,
  repeatX = 1,
  repeatY = 1
): Promise<THREE.Texture | null> {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  return new Promise((resolve) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
}

export function getExternalAssetsSync(): ExternalAssetsBundle | null {
  return cachedBundle;
}

export function onExternalAssetsLoaded(cb: () => void): () => void {
  if (cachedBundle) {
    cb();
    return () => {};
  }
  listeners.add(cb);
  preloadExternalAssets();
  return () => {
    listeners.delete(cb);
  };
}

export function preloadExternalAssets(): Promise<ExternalAssetsBundle> {
  if (cachedBundle) return Promise.resolve(cachedBundle);
  if (loadPromise) return loadPromise;

  loadPromise = Promise.all([
    loadGLTF(EXTERNAL_BIKE_GLB_URL),
    loadGLTF(EXTERNAL_RIDER_GLB_URL),
    loadGLTF(EXTERNAL_SPECTATOR_GLB_URL),
    loadGLTF(EXTERNAL_CLIFF_URLS.rockFace01),
    loadGLTF(EXTERNAL_CLIFF_URLS.rockFace02),
    loadTex(EXTERNAL_PBR_TEXTURES.cliffDiff, true, 40, 40),
    loadTex(EXTERNAL_PBR_TEXTURES.cliffNor, false, 40, 40),
    loadTex(EXTERNAL_PBR_TEXTURES.cliffRough, false, 40, 40),
    loadTex(EXTERNAL_PBR_TEXTURES.sandDiff, true, 40, 40),
    loadTex(EXTERNAL_PBR_TEXTURES.sandNor, false, 40, 40),
    loadTex(EXTERNAL_PBR_TEXTURES.barkDiff, true, 1, 2),
    loadTex(EXTERNAL_PBR_TEXTURES.barkNor, false, 1, 2),
  ]).then(
    async ([
      bikeTemplate,
      riderTemplate,
      spectatorTemplate,
      cliff01Template,
      cliff02Template,
      cliffDiff,
      cliffNor,
      cliffRough,
      sandDiff,
      sandNor,
      barkDiff,
      barkNor,
    ]) => {
      cachedBundle = {
        bikeTemplate,
        riderTemplate,
        spectatorTemplate,
        cliff01Template,
        cliff02Template,
        textures: {
          cliffDiff,
          cliffNor,
          cliffRough,
          sandDiff,
          sandNor,
          barkDiff,
          barkNor,
        },
      };
      // Stagger heavy one-time CPU geometry baking across frames to eliminate main-thread freeze
      const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 16));
      if (bikeTemplate) {
        getOrBakeBikeTemplate(bikeTemplate);
        await yieldFrame();
      }
      if (cliff01Template) {
        getDecimatedCliffGeometry(cliff01Template);
        await yieldFrame();
      }
      if (cliff02Template) {
        getDecimatedCliffGeometry(cliff02Template);
        await yieldFrame();
      }
      if (spectatorTemplate || riderTemplate) {
        prewarmSpectatorCache(cachedBundle);
        await yieldFrame();
      }
      for (const cb of listeners) {
        cb();
      }
      listeners.clear();
      return cachedBundle;
    }
  );

  return loadPromise;
}

type BikeBucket =
  | 'mirrorGlass'
  | 'mirrorBody'
  | 'grip'
  | 'handlebar'
  | 'rim'
  | 'primary'
  | 'secondary'
  | 'fork'
  | 'tail'
  | 'headlight'
  | 'base';

type BikeRigidFrame = 'chassis' | 'steering' | 'frontWheel' | 'rearWheel';

interface BakedBikeChunk {
  frame: BikeRigidFrame;
  bucket: BikeBucket;
  geometry: THREE.BufferGeometry;
  baseColorHex: number;
  roughness: number;
  metalness: number;
  castShadow: boolean;
}

interface BakedBikeTemplate {
  chunks: BakedBikeChunk[];
  groundOffsetY: number;
  frontWheelPos: THREE.Vector3;
  rearWheelPos: THREE.Vector3;
}

const bakedBikeCache = new WeakMap<THREE.Group, BakedBikeTemplate>();

const STEER_PART_NAMES = new Set([
  'horquilla',
  'tija_superior',
  'manubrio_stock',
  'faro_stock',
  'guardabarro_delantero',
  'freno_delantero',
  'tablero_digital',
  'rueda_delantera',
]);

function isDescendantOf(obj: THREE.Object3D, ancestorName: string): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.name === ancestorName) return true;
    curr = curr.parent;
  }
  return false;
}

/**
 * Spatial + UV-aware vertex cluster decimator. Collapses dense high-poly meshes
 * (e.g., 50k-tri seats or 28k-tri spectators) into crisp low-poly buffers once at load.
 */
export function decimateGeometry(
  src: THREE.BufferGeometry,
  cellSize: number,
  minTrisThreshold = 1800
): THREE.BufferGeometry {
  const posAttr = src.attributes.position;
  if (!posAttr) return src;
  const triCount = src.index ? src.index.count / 3 : posAttr.count / 3;
  if (triCount <= minTrisThreshold) {
    return src;
  }

  const normAttr = src.attributes.normal;
  const uvAttr = src.attributes.uv;
  const indexAttr = src.index;

  const clusterMap = new Map<string, number>();
  const vertRemap = new Int32Array(posAttr.count);
  const sumX: number[] = [];
  const sumY: number[] = [];
  const sumZ: number[] = [];
  const sumNx: number[] = [];
  const sumNy: number[] = [];
  const sumNz: number[] = [];
  const sumU: number[] = [];
  const sumV: number[] = [];
  const counts: number[] = [];

  const invCell = 1 / cellSize;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const u = uvAttr ? uvAttr.getX(i) : 0;
    const v = uvAttr ? uvAttr.getY(i) : 0;

    const qx = Math.round(x * invCell);
    const qy = Math.round(y * invCell);
    const qz = Math.round(z * invCell);
    const qu = uvAttr ? Math.round(u * 12) : 0;
    const qv = uvAttr ? Math.round(v * 12) : 0;
    const key = `${qx},${qy},${qz},${qu},${qv}`;

    let id = clusterMap.get(key);
    if (id === undefined) {
      id = counts.length;
      clusterMap.set(key, id);
      sumX.push(0);
      sumY.push(0);
      sumZ.push(0);
      sumNx.push(0);
      sumNy.push(0);
      sumNz.push(0);
      sumU.push(0);
      sumV.push(0);
      counts.push(0);
    }
    vertRemap[i] = id;
    sumX[id] += x;
    sumY[id] += y;
    sumZ[id] += z;
    if (normAttr) {
      sumNx[id] += normAttr.getX(i);
      sumNy[id] += normAttr.getY(i);
      sumNz[id] += normAttr.getZ(i);
    }
    if (uvAttr) {
      sumU[id] += u;
      sumV[id] += v;
    }
    counts[id] += 1;
  }

  const outCount = counts.length;
  const newPos = new Float32Array(outCount * 3);
  const newNorm = normAttr ? new Float32Array(outCount * 3) : null;
  const newUv = uvAttr ? new Float32Array(outCount * 2) : null;

  for (let i = 0; i < outCount; i++) {
    const inv = 1 / counts[i];
    newPos[i * 3] = sumX[i] * inv;
    newPos[i * 3 + 1] = sumY[i] * inv;
    newPos[i * 3 + 2] = sumZ[i] * inv;
    if (newNorm) {
      const nx = sumNx[i];
      const ny = sumNy[i];
      const nz = sumNz[i];
      const len = Math.hypot(nx, ny, nz) || 1;
      newNorm[i * 3] = nx / len;
      newNorm[i * 3 + 1] = ny / len;
      newNorm[i * 3 + 2] = nz / len;
    }
    if (newUv) {
      newUv[i * 2] = sumU[i] * inv;
      newUv[i * 2 + 1] = sumV[i] * inv;
    }
  }

  const newIndices: number[] = [];
  const srcTris = indexAttr ? indexAttr.count : posAttr.count;
  for (let t = 0; t < srcTris; t += 3) {
    const ia = indexAttr ? indexAttr.getX(t) : t;
    const ib = indexAttr ? indexAttr.getX(t + 1) : t + 1;
    const ic = indexAttr ? indexAttr.getX(t + 2) : t + 2;
    const a = vertRemap[ia];
    const b = vertRemap[ib];
    const c = vertRemap[ic];
    if (a !== b && b !== c && c !== a) {
      newIndices.push(a, b, c);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
  if (newNorm) {
    out.setAttribute('normal', new THREE.BufferAttribute(newNorm, 3));
  } else {
    out.computeVertexNormals();
  }
  if (newUv) {
    out.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
  }
  out.setIndex(newIndices);
  if (!normAttr) out.computeVertexNormals();
  return out;
}

function getOrBakeBikeTemplate(template: THREE.Group): BakedBikeTemplate {
  const existing = bakedBikeCache.get(template);
  if (existing) return existing;

  const clone = template.clone(true);
  const gixxerRoot = clone.getObjectByName('Gixxer150') ?? clone;
  gixxerRoot.position.y = 0;
  clone.updateMatrixWorld(true);

  const steerPivot = new THREE.Group();
  steerPivot.name = '__steerPivot__';
  steerPivot.position.set(0.45, 0.9, 0);
  gixxerRoot.add(steerPivot);
  clone.updateMatrixWorld(true);

  const steerTargets: THREE.Object3D[] = [];
  clone.traverse((o) => {
    if (STEER_PART_NAMES.has(o.name)) {
      steerTargets.push(o);
    }
  });
  for (const part of steerTargets) {
    steerPivot.attach(part);
  }
  clone.updateMatrixWorld(true);

  const frontWheel = clone.getObjectByName('rueda_delantera') ?? null;
  const rearWheel = clone.getObjectByName('rueda_trasera') ?? null;

  // Measure ground alignment in raw gixxerRoot space (before -90deg Y rotation & 1.18 scale)
  const wheelBox = new THREE.Box3();
  if (rearWheel) {
    wheelBox.expandByObject(rearWheel);
  } else {
    wheelBox.setFromObject(clone);
  }
  const bikeScale = 1.18;
  const groundOffsetY = Number.isFinite(wheelBox.min.y)
    ? -wheelBox.min.y * bikeScale
    : 0;

  const invRoot = gixxerRoot.matrixWorld.clone().invert();
  const invSteer = steerPivot.matrixWorld.clone().invert();
  const invFront = frontWheel
    ? frontWheel.matrixWorld.clone().invert()
    : invSteer;
  const invRear = rearWheel ? rearWheel.matrixWorld.clone().invert() : invRoot;

  const frontWheelPos = frontWheel
    ? new THREE.Vector3()
        .setFromMatrixPosition(frontWheel.matrixWorld)
        .applyMatrix4(invSteer)
    : new THREE.Vector3(0.24, -0.54, 0);
  const rearWheelPos = rearWheel
    ? new THREE.Vector3()
        .setFromMatrixPosition(rearWheel.matrixWorld)
        .applyMatrix4(invRoot)
    : new THREE.Vector3(-0.62, 0.36, 0);

  type GroupEntry = {
    frame: BikeRigidFrame;
    bucket: BikeBucket;
    geos: THREE.BufferGeometry[];
    baseColorHex: number;
    roughness: number;
    metalness: number;
  };
  const grouped = new Map<string, GroupEntry>();
  const matVec = new THREE.Matrix4();

  const extractSubGeo = (
    srcGeo: THREE.BufferGeometry,
    group: { start: number; count: number } | null
  ): THREE.BufferGeometry => {
    let g = srcGeo;
    if (group && srcGeo.index) {
      const sliced = new THREE.BufferGeometry();
      for (const attrName of ['position', 'normal', 'uv'] as const) {
        const attr = srcGeo.attributes[attrName];
        if (attr) sliced.setAttribute(attrName, attr);
      }
      const subIdx = srcGeo.index.array.slice(
        group.start,
        group.start + group.count
      );
      sliced.setIndex(new THREE.BufferAttribute(subIdx, 1));
      g = sliced;
    }
    const dec = decimateGeometry(g, 0.024, 900);
    const nonIdx = dec.index ? dec.toNonIndexed() : dec.clone();
    // Strip unused attributes (uv1, tangent, color, etc.) so mergeGeometries succeeds uniformly
    for (const key of Object.keys(nonIdx.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        nonIdx.deleteAttribute(key);
      }
    }
    if (!nonIdx.attributes.normal) {
      nonIdx.computeVertexNormals();
    }
    if (!nonIdx.attributes.uv) {
      const count = nonIdx.attributes.position.count;
      nonIdx.setAttribute(
        'uv',
        new THREE.BufferAttribute(new Float32Array(count * 2), 2)
      );
    }
    return nonIdx;
  };

  clone.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const onRim = isDescendantOf(mesh, 'rin_aro');
    const onHeadlight = isDescendantOf(mesh, 'faro_stock');
    const onMirror =
      isDescendantOf(mesh, 'espejo_izq') || isDescendantOf(mesh, 'espejo_der');
    const onGrip =
      isDescendantOf(mesh, 'puno_izq') || isDescendantOf(mesh, 'puno_der');
    const onHandlebar = isDescendantOf(mesh, 'manubrio_stock');
    const onBodyPanel =
      isDescendantOf(mesh, 'tanque') ||
      isDescendantOf(mesh, 'flancos_tanque') ||
      isDescendantOf(mesh, 'cola_stock') ||
      isDescendantOf(mesh, 'guardabarro_delantero');
    const onSideTrim = isDescendantOf(mesh, 'tapas_laterales');

    const frame: BikeRigidFrame =
      frontWheel && isDescendantOf(mesh, 'rueda_delantera')
        ? 'frontWheel'
        : rearWheel && isDescendantOf(mesh, 'rueda_trasera')
          ? 'rearWheel'
          : isDescendantOf(mesh, '__steerPivot__') ||
              STEER_PART_NAMES.has(mesh.name) ||
              Array.from(STEER_PART_NAMES).some((n) => isDescendantOf(mesh, n))
            ? 'steering'
            : 'chassis';

    const invFrame =
      frame === 'frontWheel'
        ? invFront
        : frame === 'rearWheel'
          ? invRear
          : frame === 'steering'
            ? invSteer
            : invRoot;

    matVec.multiplyMatrices(invFrame, mesh.matrixWorld);

    const origMats: THREE.Material[] = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];

    const groups =
      Array.isArray(mesh.material) && mesh.geometry.groups.length > 0
        ? mesh.geometry.groups
        : [{ start: 0, count: mesh.geometry.index?.count ?? 0, materialIndex: 0 }];

    for (const grp of groups) {
      const m = origMats[grp.materialIndex ?? 0] ?? origMats[0];
      const std = m as THREE.MeshStandardMaterial;
      const mName = m?.name || '';
      const bucket: BikeBucket =
        onMirror &&
        (mesh.name === 'espejo_luna' ||
          mName === 'mat_10' ||
          mName === 'mat_11')
          ? 'mirrorGlass'
          : onMirror
            ? 'mirrorBody'
            : onGrip
              ? 'grip'
              : onHandlebar
                ? 'handlebar'
                : onRim
                  ? 'rim'
                  : mName === 'paint' ||
                      mName === 'mat_09' ||
                      mName === 'camo' ||
                      (onBodyPanel && (mName === 'gloss' || mName === 'cover'))
                    ? 'primary'
                    : mName === 'accent' ||
                        mName === 'decal' ||
                        mName === 'green' ||
                        mName === 'redRing' ||
                        (onSideTrim && mName === 'cover')
                      ? 'secondary'
                      : mName === 'gold'
                        ? 'fork'
                        : mName === 'tail'
                          ? 'tail'
                          : onHeadlight &&
                              (mName === 'lensStock' || mName === 'glassC')
                            ? 'headlight'
                            : 'base';

      const key = `${frame}:${bucket}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          frame,
          bucket,
          geos: [],
          baseColorHex: std?.color ? std.color.getHex() : 0x22262f,
          roughness: typeof std?.roughness === 'number' ? std.roughness : 0.48,
          metalness: typeof std?.metalness === 'number' ? std.metalness : 0.3,
        };
        grouped.set(key, entry);
      }

      const subGeo = extractSubGeo(
        mesh.geometry,
        Array.isArray(mesh.material) ? grp : null
      );
      subGeo.applyMatrix4(matVec);
      entry.geos.push(subGeo);
    }
  });

  const chunks: BakedBikeChunk[] = [];
  for (const entry of grouped.values()) {
    if (entry.geos.length === 0) continue;
    const merged = mergeGeometries(entry.geos, false);
    for (const g of entry.geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const castShadow =
      entry.bucket === 'primary' ||
      entry.bucket === 'base' ||
      entry.bucket === 'rim';
    chunks.push({
      frame: entry.frame,
      bucket: entry.bucket,
      geometry: merged,
      baseColorHex: entry.baseColorHex,
      roughness: entry.roughness,
      metalness: entry.metalness,
      castShadow,
    });
  }

  const baked: BakedBikeTemplate = {
    chunks,
    groundOffsetY,
    frontWheelPos,
    rearWheelPos,
  };
  bakedBikeCache.set(template, baked);
  return baked;
}

const decimatedCliffCache = new WeakMap<
  THREE.Group,
  { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }
>();

export function getDecimatedCliffGeometry(
  tpl: THREE.Group
): { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial } | null {
  const existing = decimatedCliffCache.get(tpl);
  if (existing) return existing;

  let sourceMesh: THREE.Mesh | null = null;
  tpl.traverse((o) => {
    if (!sourceMesh && (o as THREE.Mesh).isMesh) {
      sourceMesh = o as THREE.Mesh;
    }
  });
  if (!sourceMesh) return null;

  const meshObj = sourceMesh as THREE.Mesh;
  const decimated = decimateGeometry(meshObj.geometry, 0.14, 500);
  const geometry = decimated === meshObj.geometry ? decimated.clone() : decimated;
  geometry.computeBoundingSphere();
  const material = meshObj.material as THREE.MeshStandardMaterial;
  const entry = { geometry, material };
  decimatedCliffCache.set(tpl, entry);
  return entry;
}

let sharedWheelDetailGeos: {
  stripeGeo: THREE.BufferGeometry;
  frontRotorGeo: THREE.BufferGeometry;
  rearRotorGeo: THREE.BufferGeometry;
} | null = null;

function getSharedWheelDetailGeos() {
  if (sharedWheelDetailGeos) return sharedWheelDetailGeos;

  const normalizeGeo = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const out = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(out.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        out.deleteAttribute(k);
      }
    }
    if (!out.attributes.normal) out.computeVertexNormals();
    if (!out.attributes.uv) {
      out.setAttribute(
        'uv',
        new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2)
      );
    }
    return out;
  };

  const arcParts: THREE.BufferGeometry[] = [];
  const baseArc = new THREE.TorusGeometry(0.182, 0.0085, 4, 8, Math.PI * 0.42);
  for (const sideZ of [-0.048, 0.048]) {
    for (const ang of [0, Math.PI]) {
      const g = baseArc.clone();
      g.rotateZ(ang);
      g.translate(0, 0, sideZ);
      arcParts.push(normalizeGeo(g));
    }
  }
  baseArc.dispose();
  const stripeGeo = mergeGeometries(arcParts, false) ?? new THREE.BufferGeometry();
  for (const p of arcParts) p.dispose();
  stripeGeo.computeBoundingSphere();

  const makeRotorGeo = (sideZ: number): THREE.BufferGeometry => {
    const disc = new THREE.CylinderGeometry(0.125, 0.125, 0.01, 14);
    disc.rotateX(Math.PI / 2);
    disc.translate(0, 0, sideZ);
    const out = normalizeGeo(disc);
    out.computeBoundingSphere();
    return out;
  };

  sharedWheelDetailGeos = {
    stripeGeo,
    frontRotorGeo: makeRotorGeo(0.068),
    rearRotorGeo: makeRotorGeo(-0.064),
  };
  return sharedWheelDetailGeos;
}

export function buildRealBikeAssembly(
  template: THREE.Group,
  isSoftwareGl: boolean,
  isHero = true
): RealBikeRig {
  const baked = getOrBakeBikeTemplate(template);
  const mount = new THREE.Group();
  const scaleGroup = new THREE.Group();

  // Gixxer150 faces +X; rotate -90deg around Y so +X -> +Z (game forward)
  scaleGroup.rotation.y = -Math.PI / 2;
  scaleGroup.scale.setScalar(1.18);
  scaleGroup.position.y = baked.groundOffsetY;

  const gixxerRoot = new THREE.Group();
  const steerPivot = new THREE.Group();
  steerPivot.position.set(0.45, 0.9, 0);
  const frontWheel = new THREE.Group();
  frontWheel.position.copy(baked.frontWheelPos);
  const rearWheel = new THREE.Group();
  rearWheel.position.copy(baked.rearWheelPos);

  steerPivot.add(frontWheel);
  gixxerRoot.add(steerPivot, rearWheel);
  scaleGroup.add(gixxerRoot);
  mount.add(scaleGroup);

  const primaryMats: THREE.MeshStandardMaterial[] = [];
  const secondaryMats: THREE.MeshStandardMaterial[] = [];
  const rimMats: THREE.MeshStandardMaterial[] = [];
  const forkMats: THREE.MeshStandardMaterial[] = [];
  const brakeLightMats: THREE.MeshStandardMaterial[] = [];
  const shadowMeshes: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const matByBucket = new Map<BikeBucket, THREE.MeshStandardMaterial>();
  const getMat = (chunk: BakedBikeChunk): THREE.MeshStandardMaterial => {
    const existing = matByBucket.get(chunk.bucket);
    if (existing) return existing;

    let mat: THREE.MeshStandardMaterial;
    const usePhysical = isHero && !isSoftwareGl;
    if (chunk.bucket === 'primary' || chunk.bucket === 'secondary') {
      mat = usePhysical
        ? new THREE.MeshPhysicalMaterial({
            color: chunk.baseColorHex,
            metalness: chunk.bucket === 'primary' ? 0.35 : 0.25,
            roughness: chunk.bucket === 'primary' ? 0.16 : 0.2,
            clearcoat: 1.0,
            clearcoatRoughness: 0.06,
            envMapIntensity: 1.25,
          })
        : new THREE.MeshStandardMaterial({
            color: chunk.baseColorHex,
            metalness: chunk.bucket === 'primary' ? 0.38 : 0.28,
            roughness: chunk.bucket === 'primary' ? 0.18 : 0.22,
            envMapIntensity: isSoftwareGl ? 0.78 : 1.15,
          });
      if (chunk.bucket === 'primary') primaryMats.push(mat);
      else secondaryMats.push(mat);
    } else if (chunk.bucket === 'mirrorGlass') {
      mat = new THREE.MeshStandardMaterial({
        color: 0x0b0f16,
        metalness: 0.98,
        roughness: 0.04,
        envMapIntensity: isSoftwareGl ? 0.95 : 1.45,
      });
    } else if (chunk.bucket === 'mirrorBody') {
      mat = new THREE.MeshStandardMaterial({
        color: 0x090b0f,
        roughness: 0.34,
        metalness: 0.28,
      });
    } else if (chunk.bucket === 'grip') {
      mat = new THREE.MeshStandardMaterial({
        color: 0x08090c,
        roughness: 0.9,
        metalness: 0.04,
      });
    } else if (chunk.bucket === 'handlebar') {
      mat = new THREE.MeshStandardMaterial({
        color: 0x0c0e14,
        roughness: 0.36,
        metalness: 0.45,
      });
    } else if (chunk.bucket === 'rim') {
      mat = new THREE.MeshStandardMaterial({
        color: chunk.baseColorHex,
        metalness: 0.84,
        roughness: 0.22,
      });
      rimMats.push(mat);
    } else if (chunk.bucket === 'fork') {
      mat = new THREE.MeshStandardMaterial({
        color: chunk.baseColorHex,
        metalness: 0.9,
        roughness: 0.18,
      });
      forkMats.push(mat);
    } else if (chunk.bucket === 'tail') {
      mat = new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: 0xef4444,
        emissiveIntensity: 1.05,
        roughness: 0.2,
      });
      brakeLightMats.push(mat);
    } else if (chunk.bucket === 'headlight') {
      mat = new THREE.MeshStandardMaterial({
        color: 0xf0f9ff,
        emissive: 0xbae6fd,
        emissiveIntensity: 2.0,
        roughness: 0.12,
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: chunk.baseColorHex,
        roughness: chunk.roughness,
        metalness: chunk.metalness,
        envMapIntensity: isSoftwareGl ? 0.72 : 1.1,
      });
    }

    matByBucket.set(chunk.bucket, mat);
    disposables.push(mat);
    return mat;
  };

  for (const chunk of baked.chunks) {
    const mesh = new THREE.Mesh(chunk.geometry, getMat(chunk));
    const shouldCast =
      !isSoftwareGl &&
      (isHero
        ? chunk.castShadow
        : chunk.bucket === 'primary' || chunk.bucket === 'base');
    mesh.castShadow = shouldCast;
    mesh.receiveShadow = true;
    if (shouldCast) shadowMeshes.push(mesh);

    if (chunk.frame === 'frontWheel') frontWheel.add(mesh);
    else if (chunk.frame === 'rearWheel') rearWheel.add(mesh);
    else if (chunk.frame === 'steering') steerPivot.add(mesh);
    else gixxerRoot.add(mesh);
  }

  const rotorSteelMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    metalness: 0.9,
    roughness: 0.22,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.45,
    roughness: 0.22,
  });
  secondaryMats.push(stripeMat);

  const carbonMat = new THREE.MeshStandardMaterial({
    map: getSharedCarbonTexture(),
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.28,
  });

  // Build merged shared wheel accent geometries once to minimize draw calls per bike
  const wheelDetails = getSharedWheelDetailGeos();
  const frontStripeMesh = new THREE.Mesh(wheelDetails.stripeGeo, stripeMat);
  const frontRotorMesh = new THREE.Mesh(wheelDetails.frontRotorGeo, rotorSteelMat);
  frontWheel.add(frontStripeMesh, frontRotorMesh);

  const rearStripeMesh = new THREE.Mesh(wheelDetails.stripeGeo, stripeMat);
  const rearRotorMesh = new THREE.Mesh(wheelDetails.rearRotorGeo, rotorSteelMat);
  rearWheel.add(rearStripeMesh, rearRotorMesh);

  disposables.push(rotorSteelMat, stripeMat, carbonMat);

  if (isHero) {
    const exhaustTipMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      metalness: 0.92,
      roughness: 0.18,
    });
    const windscreenMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.74,
    });

    const screenGeo = new THREE.CylinderGeometry(0.145, 0.165, 0.24, 10, 1, true, -0.9, 1.8);
    screenGeo.rotateZ(-Math.PI / 2);
    const screenMesh = new THREE.Mesh(screenGeo, windscreenMat);
    screenMesh.position.set(0.18, 0.18, 0);
    screenMesh.rotation.z = 0.72;
    steerPivot.add(screenMesh);

    const wingletGeo = new THREE.BoxGeometry(0.16, 0.018, 0.14);
    for (const sideZ of [-0.21, 0.21]) {
      const w = new THREE.Mesh(wingletGeo, carbonMat);
      w.position.set(0.36, 0.66, sideZ);
      w.rotation.x = sideZ > 0 ? -0.18 : 0.18;
      w.rotation.y = sideZ > 0 ? 0.22 : -0.22;
      gixxerRoot.add(w);
    }

    const tipGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.11, 10);
    tipGeo.rotateZ(Math.PI / 2);
    const tip = new THREE.Mesh(tipGeo, exhaustTipMat);
    tip.position.set(-0.74, 0.44, 0.17);
    tip.rotation.z = 0.34;
    gixxerRoot.add(tip);

    disposables.push(
      exhaustTipMat,
      windscreenMat,
      screenGeo,
      wingletGeo,
      tipGeo
    );
  }

  return {
    group: mount,
    steerPivot,
    frontWheel,
    rearWheel,
    primaryMats,
    secondaryMats,
    rimMats,
    forkMats,
    brakeLightMats,
    shadowMeshes,
    disposables,
  };
}

function aimBoneToward(
  bone: THREE.Bone | undefined,
  child: THREE.Bone | undefined,
  desiredWorldDir: THREE.Vector3
): void {
  if (!bone || !child || !bone.parent) return;
  bone.updateMatrixWorld(true);
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  bone.getWorldPosition(pA);
  child.getWorldPosition(pB);
  const curDir = pB.sub(pA);
  if (curDir.lengthSq() < 1e-6) return;
  curDir.normalize();

  const tgtDir = desiredWorldDir.clone().normalize();
  const deltaWorld = new THREE.Quaternion().setFromUnitVectors(curDir, tgtDir);
  const parentWorldQ = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentWorldQ);
  const boneWorldQ = new THREE.Quaternion();
  bone.getWorldQuaternion(boneWorldQ);
  boneWorldQ.premultiply(deltaWorld);
  bone.quaternion.copy(parentWorldQ.invert().multiply(boneWorldQ));
  bone.updateMatrixWorld(true);
}

interface SharedHelmetGeos {
  shellGeo: THREE.BufferGeometry;
  visorGeo: THREE.BufferGeometry;
  gasketGeo: THREE.BufferGeometry;
  collarGeo: THREE.BufferGeometry;
  podOuterGeo: THREE.BufferGeometry;
  podInnerGeo: THREE.BufferGeometry;
  spoilerWingGeo: THREE.BufferGeometry;
  spoilerFinLeftGeo: THREE.BufferGeometry;
  spoilerFinRightGeo: THREE.BufferGeometry;
  crownScoopGeo: THREE.BufferGeometry;
  chinIntakeGeo: THREE.BufferGeometry;
  visorLatchGeo: THREE.BufferGeometry;
  crownAccentGeo: THREE.BufferGeometry;
}

let sharedHelmetGeos: SharedHelmetGeos | null = null;

function getSharedHelmetGeos(): SharedHelmetGeos {
  if (sharedHelmetGeos) return sharedHelmetGeos;

  // 1. High-definition sculpted modern MotoGP aerodynamic carbon shell
  const shellGeo = new THREE.SphereGeometry(0.136, 32, 22);
  const pos = shellGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * 0.9;
    let y = pos.getY(i) * 1.02;
    let z = pos.getZ(i);

    // Taper lower jaw/cheek profile for aggressive slim racing silhouette
    if (y < -0.008) {
      const tJaw = Math.min(1, (-y - 0.008) / 0.125);
      x *= 1 - tJaw * 0.16;
    }

    // Cleanly trim bottom neck opening angled forward
    const baseFloor = -0.098 + Math.max(0, z) * 0.04;
    if (y < baseFloor) {
      y = baseFloor + (y - baseFloor) * 0.18;
    }

    // Aggressive forward V-nose MotoGP chin bar sweep
    if (z > 0 && y < 0.025) {
      const latFade = Math.max(0, 1 - Math.abs(x) / 0.122);
      const yFactor = Math.min(1, (0.025 - y) / 0.115);
      const centerKeel = Math.max(0, 1 - Math.abs(x) / 0.045) * 0.012;
      z += (0.054 * latFade + centerKeel) * yFactor;
    }

    // Twin subtle aerodynamic crown ridges running front-to-back
    if (y > 0.055 && Math.abs(x) < 0.085) {
      const channel = Math.exp(-Math.pow((Math.abs(x) - 0.036) / 0.016, 2));
      const foreAftFade = Math.max(0, 1 - Math.abs(z + 0.01) / 0.12);
      y -= channel * foreAftFade * 0.0045;
    }

    // Stretched rear MotoGP Kamm-tail aero extension
    if (z < 0 && y > -0.05) {
      const crestFade = Math.exp(-Math.pow((y - 0.024) / 0.082, 2));
      const latFade = Math.max(0, 1 - Math.abs(x) / 0.122);
      z -= 0.064 * crestFade * latFade;
    }

    // Crisp recessed eyeport pocket so panoramic visor sits flush inside gasket
    if (z > 0.038 && y > -0.026 && y < 0.068 && Math.abs(x) < 0.114) {
      const edgeX = Math.max(0, 1 - Math.pow(Math.abs(x) / 0.114, 3));
      const edgeY = Math.max(0, 1 - Math.pow((y - 0.021) / 0.047, 3));
      z -= 0.011 * edgeX * edgeY;
    }

    pos.setXYZ(i, x, y, z);
  }
  shellGeo.computeVertexNormals();

  // 2. Curved panoramic race visor tucked inside recessed eyeport
  const visorGeo = new THREE.SphereGeometry(
    0.138,
    24,
    10,
    Math.PI / 2 - 1.06,
    2.12,
    1.1,
    0.53
  );
  const vPos = visorGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    vPos.setX(i, vPos.getX(i) * 0.9);
    vPos.setY(i, vPos.getY(i) * 1.02);
    vPos.setZ(i, vPos.getZ(i) + 0.006);
  }
  visorGeo.computeVertexNormals();

  // 3. Molded matte rubber eyeport weather-seal gasket tracing visor perimeter
  const gasketCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.11, 0.024, 0.066),
      new THREE.Vector3(-0.075, 0.062, 0.106),
      new THREE.Vector3(0, 0.072, 0.124),
      new THREE.Vector3(0.075, 0.062, 0.106),
      new THREE.Vector3(0.11, 0.024, 0.066),
      new THREE.Vector3(0.085, -0.014, 0.112),
      new THREE.Vector3(0, -0.022, 0.138),
      new THREE.Vector3(-0.085, -0.014, 0.112),
    ],
    true
  );
  const gasketGeo = new THREE.TubeGeometry(gasketCurve, 32, 0.0055, 6, true);

  // 4. Ergonomic base neck-roll collar
  const collarGeo = new THREE.TorusGeometry(0.098, 0.014, 7, 18);
  collarGeo.rotateX(Math.PI / 2);
  collarGeo.scale(0.9, 1.0, 1.15);

  // 5. Machined quick-release side visor pivot plates
  const podOuterGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.008, 14);
  podOuterGeo.rotateZ(Math.PI / 2);
  const podInnerGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.011, 10);
  podInnerGeo.rotateZ(Math.PI / 2);

  // 6. Contemporary Bi-Plane MotoGP Rear Aero Spoiler Wing (AGV Pista GP RR / Supertech R10 silhouette)
  const wingProfile = new THREE.Shape();
  wingProfile.moveTo(0.018, 0.024);
  wingProfile.quadraticCurveTo(-0.055, 0.042, -0.145, 0.012);
  wingProfile.lineTo(-0.155, -0.004);
  wingProfile.quadraticCurveTo(-0.072, 0.016, -0.008, -0.008);
  wingProfile.closePath();

  const spoilerWingGeo = new THREE.ExtrudeGeometry(wingProfile, {
    depth: 0.148,
    curveSegments: 8,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  spoilerWingGeo.rotateY(-Math.PI / 2);
  spoilerWingGeo.translate(0.074, 0.074, -0.095);

  const makeSpoilerSideFin = (side: number): THREE.BufferGeometry => {
    const fin = new THREE.Shape();
    fin.moveTo(0.01, 0.016);
    fin.quadraticCurveTo(-0.06, 0.028, -0.145, 0.014);
    fin.lineTo(-0.132, -0.056);
    fin.quadraticCurveTo(-0.045, -0.042, 0.005, -0.012);
    fin.closePath();
    const g = new THREE.ExtrudeGeometry(fin, {
      depth: 0.012,
      curveSegments: 6,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
    });
    g.rotateY(-Math.PI / 2);
    g.rotateZ(side * -0.14);
    g.translate(side * 0.078, 0.068, -0.092);
    return g;
  };
  const spoilerFinLeftGeo = makeSpoilerSideFin(-1);
  const spoilerFinRightGeo = makeSpoilerSideFin(1);

  // 7. Flush top crown intake scoop & V-nose chin diffuser
  const scoopShape = new THREE.Shape();
  scoopShape.moveTo(0, 0);
  scoopShape.lineTo(-0.048, 0.014);
  scoopShape.lineTo(-0.052, 0.003);
  scoopShape.lineTo(0, -0.006);
  scoopShape.closePath();
  const crownScoopGeo = new THREE.ExtrudeGeometry(scoopShape, {
    depth: 0.024,
    curveSegments: 4,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 1,
  });
  crownScoopGeo.rotateY(-Math.PI / 2);
  crownScoopGeo.translate(0.012, 0, 0);

  const chinIntakeGeo = new THREE.CylinderGeometry(0.014, 0.022, 0.016, 6);
  chinIntakeGeo.scale(1.35, 0.8, 0.55);

  const visorLatchGeo = new THREE.BoxGeometry(0.022, 0.011, 0.009);

  // 8. Sleek racing accent fin stripe running down rear spoiler spine
  const accentCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.132, 0.02),
    new THREE.Vector3(0, 0.125, -0.065),
    new THREE.Vector3(0, 0.095, -0.185),
  ]);
  const crownAccentGeo = new THREE.TubeGeometry(accentCurve, 14, 0.0045, 5, false);

  shellGeo.computeBoundingSphere();
  visorGeo.computeBoundingSphere();
  gasketGeo.computeBoundingSphere();
  collarGeo.computeBoundingSphere();
  podOuterGeo.computeBoundingSphere();
  podInnerGeo.computeBoundingSphere();
  spoilerWingGeo.computeBoundingSphere();
  spoilerFinLeftGeo.computeBoundingSphere();
  spoilerFinRightGeo.computeBoundingSphere();
  crownScoopGeo.computeBoundingSphere();
  chinIntakeGeo.computeBoundingSphere();
  visorLatchGeo.computeBoundingSphere();
  crownAccentGeo.computeBoundingSphere();

  sharedHelmetGeos = {
    shellGeo,
    visorGeo,
    gasketGeo,
    collarGeo,
    podOuterGeo,
    podInnerGeo,
    spoilerWingGeo,
    spoilerFinLeftGeo,
    spoilerFinRightGeo,
    crownScoopGeo,
    chinIntakeGeo,
    visorLatchGeo,
    crownAccentGeo,
  };
  return sharedHelmetGeos;
}

export function buildMotoGPHelmetGroup(
  shellMat: THREE.Material,
  visorMat: THREE.Material,
  rubberMat: THREE.Material,
  accentMat: THREE.Material,
  castShadow: boolean,
  shadowMeshes: THREE.Mesh[],
  disposables?: Array<{ dispose: () => void }>,
  spoilerMat?: THREE.Material
): THREE.Group {
  const geos = getSharedHelmetGeos();
  const helmetGroup = new THREE.Group();

  let resolvedSpoilerMat = spoilerMat;
  if (!resolvedSpoilerMat) {
    resolvedSpoilerMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b0e14,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
    });
    disposables?.push(resolvedSpoilerMat);
  }

  // 1. Sculpted Carbon-Black Shell
  const shell = new THREE.Mesh(geos.shellGeo, shellMat);
  shell.castShadow = castShadow;
  shadowMeshes.push(shell);
  helmetGroup.add(shell);

  // 2. Flush Curved Smoked/Iridium Race Visor + Center Lock Latch
  const visor = new THREE.Mesh(geos.visorGeo, visorMat);
  helmetGroup.add(visor);

  const latch = new THREE.Mesh(geos.visorLatchGeo, rubberMat);
  latch.position.set(0, -0.017, 0.146);
  latch.rotation.x = 0.25;
  helmetGroup.add(latch);

  // 3. Molded Rubber Eyeport Seal Gasket & Neck-Roll Collar
  const gasket = new THREE.Mesh(geos.gasketGeo, rubberMat);
  helmetGroup.add(gasket);

  const collar = new THREE.Mesh(geos.collarGeo, rubberMat);
  collar.position.set(0, -0.095, -0.01);
  collar.rotation.x = 0.14;
  helmetGroup.add(collar);

  // 4. Machined Visor Pivot Plates + Rider-Color Center Caps
  for (const sx of [-0.119, 0.119]) {
    const podOuter = new THREE.Mesh(geos.podOuterGeo, rubberMat);
    podOuter.position.set(sx, 0.02, 0.032);
    helmetGroup.add(podOuter);

    const podInner = new THREE.Mesh(geos.podInnerGeo, accentMat);
    podInner.position.set(sx + Math.sign(sx) * 0.002, 0.02, 0.032);
    helmetGroup.add(podInner);
  }

  // 5. Bi-Plane Smoked Aero Rear Race Spoiler + Side Stabilizer Fins
  const spoilerWing = new THREE.Mesh(geos.spoilerWingGeo, resolvedSpoilerMat);
  const finL = new THREE.Mesh(geos.spoilerFinLeftGeo, resolvedSpoilerMat);
  const finR = new THREE.Mesh(geos.spoilerFinRightGeo, resolvedSpoilerMat);
  helmetGroup.add(spoilerWing, finL, finR);

  // 6. Twin Crown Brow Air-Intake Scoops
  for (const sx of [-0.038, 0.038]) {
    const scoop = new THREE.Mesh(geos.crownScoopGeo, rubberMat);
    scoop.position.set(sx, 0.112, 0.072);
    scoop.rotation.x = 0.36;
    scoop.rotation.y = sx > 0 ? -0.08 : 0.08;
    helmetGroup.add(scoop);
  }

  // 7. Contoured V-Nose Chin Aero Intake Bezel
  const chinIntake = new THREE.Mesh(geos.chinIntakeGeo, rubberMat);
  chinIntake.position.set(0, -0.056, 0.166);
  chinIntake.rotation.x = 0.65;
  helmetGroup.add(chinIntake);

  // 8. Sleek Center Racing Accent Trim Pinstripe
  const crownAccent = new THREE.Mesh(geos.crownAccentGeo, accentMat);
  helmetGroup.add(crownAccent);

  return helmetGroup;
}

export function buildRealRiderAssembly(
  template: THREE.Group,
  isSoftwareGl: boolean,
  isHero = true
): RealRiderRig {
  const cloned = SkeletonUtils.clone(template) as THREE.Group;
  const mount = new THREE.Group();

  // Soldier.glb faces -Z; rotate PI around Y so rider faces +Z
  cloned.rotation.y = Math.PI;
  cloned.scale.setScalar(0.96);
  mount.add(cloned);
  mount.updateMatrixWorld(true);

  const bones: Record<string, THREE.Bone> = {};
  const suitMats: THREE.MeshStandardMaterial[] = [];
  const trimMats: THREE.MeshStandardMaterial[] = [];
  const helmetAccentMats: THREE.MeshStandardMaterial[] = [];
  const stripeUniforms: Array<{ uStripeColor: { value: THREE.Color } }> = [];
  const helmetShellMats: THREE.MeshStandardMaterial[] = [];
  const visorMats: THREE.MeshStandardMaterial[] = [];
  const shadowMeshes: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const suitLeatherTex = getRaceSuitTexture();
  const carbonTex = getSharedCarbonTexture();

  cloned.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      bones[obj.name] = obj as THREE.Bone;
    }
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const orig = mesh.material as THREE.MeshStandardMaterial;

      // Hide Soldier's sci-fi visor slit; we mount an authentic full-face MotoGP helmet on mixamorigHead
      if (orig.name.toLowerCase().includes('visor') || mesh.name.toLowerCase().includes('visor')) {
        mesh.visible = false;
        return;
      }

      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      shadowMeshes.push(mesh);

      const stripeUniform = { uStripeColor: { value: new THREE.Color(0xdc2626) } };
      stripeUniforms.push(stripeUniform);

      // Clean white MotoGP leather suit with minimal, refined racing stripes
      const suitMat = new THREE.MeshStandardMaterial({
        map: suitLeatherTex,
        normalMap: isHero ? (orig.normalMap ?? null) : null,
        color: 0xf8fafc,
        roughness: 0.42,
        metalness: 0.1,
        envMapIntensity: isSoftwareGl ? 0.72 : 1.05,
      });
      suitMat.customProgramCacheKey = () => 'motogp-suit-stripes-v4';
      suitMat.onBeforeCompile = (shader) => {
        shader.uniforms.uStripeColor = stripeUniform.uStripeColor;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vSuitPos;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
vSuitPos = position;
// Preserve entire neck (150..161.5 cm) and tuck Soldier's upper head/helmet inside the MotoGP helmet
float headCollapse = smoothstep(161.5, 166.0, position.z);
transformed.xy *= mix(1.0, 0.22, headCollapse);
transformed.z = mix(position.z, 162.5, headCollapse);`
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vSuitPos;
uniform vec3 uStripeColor;`
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
float ax = abs(vSuitPos.x);
float zH = vSuitPos.z;
// Clean minimal stripes: outer torso side stripe + outer thigh stripe + upper sleeve accent
float inTorso = step(98.0, zH) * (1.0 - step(148.0, zH));
float sideFlank = inTorso * smoothstep(15.2, 16.0, ax) * (1.0 - smoothstep(19.2, 20.0, ax));
float inArm = step(24.0, ax) * step(126.0, zH) * (1.0 - step(160.0, zH));
float sleeveAccent = inArm * smoothstep(32.0, 33.0, ax) * (1.0 - smoothstep(41.0, 42.0, ax)) * (1.0 - smoothstep(3.5, 4.5, abs(vSuitPos.y + 1.5)));
float inLeg = step(46.0, zH) * (1.0 - step(92.0, zH));
float legStripe = inLeg * smoothstep(14.5, 15.2, ax) * (1.0 - smoothstep(18.2, 19.0, ax));
float stripeMask = clamp(max(sideFlank, max(sleeveAccent, legStripe)), 0.0, 1.0);
float darkBoot = 1.0 - smoothstep(20.0, 22.0, zH);
float darkGlove = step(74.0, ax) * inArm;
float darkNeck = smoothstep(153.0, 155.0, zH);
float darkParts = clamp(max(darkBoot, max(darkGlove, darkNeck)), 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, uStripeColor, stripeMask);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.05, 0.065), darkParts);`
          );
      };
      mesh.material = suitMat;
      disposables.push(suitMat);
      suitMats.push(suitMat);
    }
  });

  // Pose spine into an aerodynamic forward sportbike crouch
  if (bones.mixamorigSpine) bones.mixamorigSpine.rotation.x = 0.28;
  if (bones.mixamorigSpine1) bones.mixamorigSpine1.rotation.x = 0.26;
  if (bones.mixamorigSpine2) bones.mixamorigSpine2.rotation.x = 0.24;
  if (bones.mixamorigNeck) bones.mixamorigNeck.rotation.x = -0.28;
  if (bones.mixamorigHead) bones.mixamorigHead.rotation.x = -0.38;
  mount.updateMatrixWorld(true);

  // Align pelvis directly onto Gixxer150 saddle (0, 0.89, -0.24)
  if (bones.mixamorigHips) {
    const hipsPos = new THREE.Vector3();
    bones.mixamorigHips.getWorldPosition(hipsPos);
    cloned.position.set(0, 0.89 - hipsPos.y, -0.24 - hipsPos.z);
    mount.updateMatrixWorld(true);
  }
  const baseRigPos = cloned.position.clone();

  // Thighs hug the tank forward & outward; shins tuck back to footpegs
  aimBoneToward(
    bones.mixamorigLeftUpLeg,
    bones.mixamorigLeftLeg,
    new THREE.Vector3(0.28, -0.22, 0.92)
  );
  aimBoneToward(
    bones.mixamorigRightUpLeg,
    bones.mixamorigRightLeg,
    new THREE.Vector3(-0.28, -0.22, 0.92)
  );

  aimBoneToward(
    bones.mixamorigLeftLeg,
    bones.mixamorigLeftFoot,
    new THREE.Vector3(-0.08, -0.82, -0.56)
  );
  aimBoneToward(
    bones.mixamorigRightLeg,
    bones.mixamorigRightFoot,
    new THREE.Vector3(0.08, -0.82, -0.56)
  );

  aimBoneToward(
    bones.mixamorigLeftFoot,
    bones.mixamorigLeftToeBase,
    new THREE.Vector3(0.04, -0.24, 0.96)
  );
  aimBoneToward(
    bones.mixamorigRightFoot,
    bones.mixamorigRightToeBase,
    new THREE.Vector3(-0.04, -0.24, 0.96)
  );

  // Upper arms forward & out; forearms aim directly at handlebar grips (x=±0.40, y=1.14, z=0.38)
  aimBoneToward(
    bones.mixamorigLeftArm,
    bones.mixamorigLeftForeArm,
    new THREE.Vector3(0.32, -0.45, 0.82)
  );
  aimBoneToward(
    bones.mixamorigRightArm,
    bones.mixamorigRightForeArm,
    new THREE.Vector3(-0.32, -0.45, 0.82)
  );

  if (bones.mixamorigLeftForeArm && bones.mixamorigLeftHand) {
    const p = new THREE.Vector3();
    bones.mixamorigLeftForeArm.getWorldPosition(p);
    aimBoneToward(
      bones.mixamorigLeftForeArm,
      bones.mixamorigLeftHand,
      new THREE.Vector3(0.4 - p.x, 1.14 - p.y, 0.38 - p.z)
    );
  }
  if (bones.mixamorigRightForeArm && bones.mixamorigRightHand) {
    const p = new THREE.Vector3();
    bones.mixamorigRightForeArm.getWorldPosition(p);
    aimBoneToward(
      bones.mixamorigRightForeArm,
      bones.mixamorigRightHand,
      new THREE.Vector3(-0.4 - p.x, 1.14 - p.y, 0.38 - p.z)
    );
  }

  // Materials for authentic Carbon-Black MotoGP Helmet, Iridescent Smoked Visor, Bi-Plane Spoiler, Sliders & Boots
  const usePhysicalHelmet = isHero && !isSoftwareGl;
  const helmetShellMat: THREE.MeshStandardMaterial = usePhysicalHelmet
    ? new THREE.MeshPhysicalMaterial({
        map: carbonTex,
        color: 0xd0d6e0,
        roughness: 0.08,
        metalness: 0.34,
        clearcoat: 1.0,
        clearcoatRoughness: 0.035,
        envMapIntensity: 1.45,
      })
    : new THREE.MeshStandardMaterial({
        map: carbonTex,
        color: 0xd0d6e0,
        roughness: 0.12,
        metalness: 0.38,
        envMapIntensity: isSoftwareGl ? 0.85 : 1.25,
      });
  const helmetVisorMat: THREE.MeshStandardMaterial = usePhysicalHelmet
    ? new THREE.MeshPhysicalMaterial({
        color: 0x070a10,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.025,
        metalness: 0.9,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        iridescence: 0.72,
        iridescenceIOR: 1.35,
        envMapIntensity: 1.55,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x070a10,
        roughness: 0.05,
        metalness: 0.94,
        envMapIntensity: isSoftwareGl ? 0.9 : 1.3,
      });
  const spoilerMat: THREE.MeshStandardMaterial = usePhysicalHelmet
    ? new THREE.MeshPhysicalMaterial({
        color: 0x0b0e14,
        roughness: 0.07,
        metalness: 0.25,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.86,
        envMapIntensity: 1.35,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x0d1017,
        roughness: 0.16,
        metalness: 0.3,
      });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.28,
    metalness: 0.26,
  });
  const helmetAccentMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xdc2626,
    emissiveIntensity: 0.7,
    roughness: 0.22,
    metalness: 0.3,
  });
  const whiteLeatherMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.4,
    metalness: 0.1,
  });
  const darkArmorMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    color: 0xe2e8f0,
    roughness: 0.5,
    metalness: 0.22,
  });

  helmetShellMats.push(helmetShellMat);
  visorMats.push(helmetVisorMat);
  trimMats.push(trimMat);
  helmetAccentMats.push(helmetAccentMat);
  suitMats.push(whiteLeatherMat);
  disposables.push(
    helmetShellMat,
    helmetVisorMat,
    spoilerMat,
    trimMat,
    helmetAccentMat,
    whiteLeatherMat,
    darkArmorMat
  );

  // 1. Sculpted Aerodynamic Carbon-Black Full-Face MotoGP Helmet mounted onto mixamorigHead
  // Note: Soldier's Character root has scale=0.01 (cm), so bone children must be scaled by ~100
  if (bones.mixamorigHead) {
    const helmetGroup = buildMotoGPHelmetGroup(
      helmetShellMat,
      helmetVisorMat,
      darkArmorMat,
      helmetAccentMat,
      isHero && !isSoftwareGl,
      shadowMeshes,
      disposables,
      spoilerMat
    );
    helmetGroup.position.set(0, 12.2, 1.5);
    helmetGroup.scale.setScalar(106);
    bones.mixamorigHead.add(helmetGroup);
  }

  // 2. Clean White MotoGP Back Speed Hump with one thin center stripe (scaled 100x for cm bone space)
  if (bones.mixamorigSpine2) {
    const humpGeo = new THREE.CapsuleGeometry(0.085, 0.16, 4, 8);
    const hump = new THREE.Mesh(humpGeo, whiteLeatherMat);
    hump.position.set(0, 7.0, -15.5);
    hump.scale.set(92, 110, 72);
    hump.rotation.x = -0.16;
    hump.castShadow = false;
    bones.mixamorigSpine2.add(hump);

    const humpStripeGeo = new THREE.BoxGeometry(0.032, 0.19, 0.025);
    const humpStripe = new THREE.Mesh(humpStripeGeo, trimMat);
    humpStripe.position.set(0, 7.5, -21.5);
    humpStripe.scale.setScalar(100);
    humpStripe.rotation.x = -0.16;
    bones.mixamorigSpine2.add(humpStripe);

    disposables.push(humpGeo, humpStripeGeo);
  }

  // 3. Pro MotoGP Knee Sliders on Knees (scaled 100x for cm bone space)
  const sliderGeo = new THREE.BoxGeometry(0.042, 0.09, 0.075);
  if (bones.mixamorigLeftLeg) {
    const sl = new THREE.Mesh(sliderGeo, trimMat);
    sl.position.set(6.5, 4.0, -4.5);
    sl.scale.setScalar(100);
    bones.mixamorigLeftLeg.add(sl);
  }
  if (bones.mixamorigRightLeg) {
    const sr = new THREE.Mesh(sliderGeo, trimMat);
    sr.position.set(-6.5, 4.0, -4.5);
    sr.scale.setScalar(100);
    bones.mixamorigRightLeg.add(sr);
  }
  disposables.push(sliderGeo);

  mount.updateMatrixWorld(true);

  const spineBones = [
    bones.mixamorigSpine,
    bones.mixamorigSpine1,
    bones.mixamorigSpine2,
  ].filter((b): b is THREE.Bone => Boolean(b));

  const leftUpLeg = bones.mixamorigLeftUpLeg ?? null;
  const rightUpLeg = bones.mixamorigRightUpLeg ?? null;

  return {
    group: mount,
    rigRoot: cloned,
    baseRigPos,
    spineBones,
    neckBone: bones.mixamorigNeck ?? null,
    headBone: bones.mixamorigHead ?? null,
    leftUpLeg,
    rightUpLeg,
    leftUpLegBaseQ: leftUpLeg ? leftUpLeg.quaternion.clone() : new THREE.Quaternion(),
    rightUpLegBaseQ: rightUpLeg ? rightUpLeg.quaternion.clone() : new THREE.Quaternion(),
    suitMats,
    trimMats,
    helmetAccentMats,
    stripeUniforms,
    helmetShellMats,
    visorMats,
    shadowMeshes,
    disposables,
  };
}

function bakeSkinnedMeshGeometry(
  root: THREE.Object3D,
  targetHeight: number
): { geometry: THREE.BufferGeometry; map: THREE.Texture | null } | null {
  root.updateMatrixWorld(true);
  let skinned: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    if (!skinned && (o as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = o as THREE.SkinnedMesh;
      if (!sm.name.toLowerCase().includes('visor')) {
        skinned = sm;
      }
    }
  });
  if (!skinned) return null;

  const sm = skinned as THREE.SkinnedMesh;
  sm.skeleton.update();
  const srcGeo = sm.geometry;
  const posAttr = srcGeo.attributes.position;
  const normAttr = srcGeo.attributes.normal;
  const uvAttr = srcGeo.attributes.uv;
  if (!posAttr) return null;

  const bakedPos = new Float32Array(posAttr.count * 3);
  const v = new THREE.Vector3();
  sm.updateMatrixWorld(true);

  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    sm.applyBoneTransform(i, v);
    v.applyMatrix4(sm.matrixWorld);
    bakedPos[i * 3] = v.x;
    bakedPos[i * 3 + 1] = v.y;
    bakedPos[i * 3 + 2] = v.z;
  }

  const rawGeo = new THREE.BufferGeometry();
  rawGeo.setAttribute('position', new THREE.BufferAttribute(bakedPos, 3));
  if (uvAttr) rawGeo.setAttribute('uv', uvAttr.clone());
  if (srcGeo.index) rawGeo.setIndex(srcGeo.index.clone());
  if (normAttr) {
    rawGeo.setAttribute('normal', normAttr.clone());
  }

  rawGeo.computeBoundingBox();
  if (rawGeo.boundingBox) {
    const minY = rawGeo.boundingBox.min.y;
    const rawH = Math.max(0.1, rawGeo.boundingBox.max.y - minY);
    const scale = targetHeight / rawH;
    rawGeo.translate(0, -minY, 0);
    rawGeo.scale(scale, scale, scale);
  }

  // Decimate 28k-tri human meshes cleanly to ~1.7k tris for smooth 60fps InstancedMesh rendering
  const outGeo = decimateGeometry(rawGeo, 0.048, 1200);
  if (outGeo !== rawGeo) rawGeo.dispose();
  outGeo.computeVertexNormals();
  outGeo.computeBoundingSphere();

  const srcMat = Array.isArray(sm.material) ? sm.material[0] : sm.material;
  const map = (srcMat as THREE.MeshStandardMaterial | undefined)?.map ?? null;
  return { geometry: outGeo, map };
}

interface BakedSpectatorGeoEntry {
  geometry: THREE.BufferGeometry;
  map: THREE.Texture | null;
}

interface BakedSpectatorBundleCache {
  cheerWoman: BakedSpectatorGeoEntry | null;
  flagWoman: BakedSpectatorGeoEntry | null;
  cheerMan: BakedSpectatorGeoEntry | null;
}

const spectatorGeoCache = new WeakMap<ExternalAssetsBundle, BakedSpectatorBundleCache>();

function prewarmSpectatorCache(bundle: ExternalAssetsBundle): BakedSpectatorBundleCache {
  const existing = spectatorGeoCache.get(bundle);
  if (existing) return existing;

  const poseAndBakeGeo = (
    template: THREE.Group | null,
    height: number,
    repose: (bones: Record<string, THREE.Bone>, root: THREE.Group) => void
  ): BakedSpectatorGeoEntry | null => {
    if (!template) return null;
    const cloned = SkeletonUtils.clone(template) as THREE.Group;
    const bones: Record<string, THREE.Bone> = {};
    cloned.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        bones[o.name] = o as THREE.Bone;
      }
      if ((o as THREE.Mesh).isMesh && o.name.toLowerCase().includes('visor')) {
        o.visible = false;
      }
    });
    cloned.rotation.y = Math.PI;
    cloned.updateMatrixWorld(true);
    repose(bones, cloned);
    const baked = bakeSkinnedMeshGeometry(cloned, height);
    if (baked?.map) {
      baked.map.colorSpace = THREE.SRGBColorSpace;
    }
    return baked;
  };

  const result: BakedSpectatorBundleCache = {
    cheerWoman: poseAndBakeGeo(bundle.spectatorTemplate, 1.72, (bones) => {
      if (bones.mixamorigSpine1) bones.mixamorigSpine1.rotation.x = -0.06;
      aimBoneToward(bones.mixamorigLeftArm, bones.mixamorigLeftForeArm, new THREE.Vector3(0.45, 0.85, 0.22));
      aimBoneToward(bones.mixamorigLeftForeArm, bones.mixamorigLeftHand, new THREE.Vector3(0.15, 0.96, 0.18));
      aimBoneToward(bones.mixamorigRightArm, bones.mixamorigRightForeArm, new THREE.Vector3(-0.45, 0.85, 0.22));
      aimBoneToward(bones.mixamorigRightForeArm, bones.mixamorigRightHand, new THREE.Vector3(-0.15, 0.96, 0.18));
    }),
    flagWoman: poseAndBakeGeo(bundle.spectatorTemplate, 1.72, (bones) => {
      aimBoneToward(bones.mixamorigRightArm, bones.mixamorigRightForeArm, new THREE.Vector3(-0.35, 0.75, 0.55));
      aimBoneToward(bones.mixamorigRightForeArm, bones.mixamorigRightHand, new THREE.Vector3(-0.1, 0.95, 0.28));
      aimBoneToward(bones.mixamorigLeftArm, bones.mixamorigLeftForeArm, new THREE.Vector3(0.42, 0.55, 0.35));
      aimBoneToward(bones.mixamorigLeftForeArm, bones.mixamorigLeftHand, new THREE.Vector3(0.25, 0.9, 0.25));
    }),
    cheerMan: poseAndBakeGeo(bundle.riderTemplate, 1.78, (bones) => {
      if (bones.mixamorigSpine1) bones.mixamorigSpine1.rotation.x = -0.05;
      aimBoneToward(bones.mixamorigLeftArm, bones.mixamorigLeftForeArm, new THREE.Vector3(0.42, 0.82, 0.28));
      aimBoneToward(bones.mixamorigLeftForeArm, bones.mixamorigLeftHand, new THREE.Vector3(0.12, 0.96, 0.18));
      aimBoneToward(bones.mixamorigRightArm, bones.mixamorigRightForeArm, new THREE.Vector3(-0.42, 0.82, 0.28));
      aimBoneToward(bones.mixamorigRightForeArm, bones.mixamorigRightHand, new THREE.Vector3(-0.12, 0.96, 0.18));
    }),
  };
  spectatorGeoCache.set(bundle, result);
  return result;
}

export function buildRealSpectatorPrototypes(
  bundle: ExternalAssetsBundle,
  crowdTimeUniform?: { value: number }
): {
  cheerWoman: SpectatorPrototypeMesh | null;
  flagWoman: SpectatorPrototypeMesh | null;
  cheerMan: SpectatorPrototypeMesh | null;
} {
  const cached = prewarmSpectatorCache(bundle);
  const makeProto = (
    entry: BakedSpectatorGeoEntry | null,
    useNeutralTex: boolean
  ): SpectatorPrototypeMesh | null => {
    if (!entry) return null;
    const mat = new THREE.MeshStandardMaterial({
      map: useNeutralTex ? getRaceSuitTexture() : entry.map,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.05,
    });
    if (crowdTimeUniform) {
      mat.customProgramCacheKey = () => 'crowd-gpu-cheer-v1';
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uCrowdTime = crowdTimeUniform;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uCrowdTime;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
float instPhase = 0.0;
#ifdef USE_INSTANCING
instPhase = instanceMatrix[3][0] * 1.73 + instanceMatrix[3][2] * 2.19;
#endif
float hop = abs(sin(uCrowdTime * 5.2 + instPhase)) * 0.13;
float sway = sin(uCrowdTime * 2.6 + instPhase) * 0.045 * clamp(position.y / 1.7, 0.0, 1.0);
transformed.y += hop;
transformed.x += sway;`
          );
      };
    }
    return { geometry: entry.geometry, material: mat };
  };

  return {
    cheerWoman: makeProto(cached.cheerWoman, false),
    flagWoman: makeProto(cached.flagWoman, false),
    cheerMan: makeProto(cached.cheerMan, true),
  };
}
