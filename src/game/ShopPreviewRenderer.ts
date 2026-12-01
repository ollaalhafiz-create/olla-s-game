import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BIKE_CATALOG, RIDER_CATALOG } from '../data/catalog';
import type { BikeId, BikeSpec, RiderId, RiderSpec } from '../types/game';
import { BikeModel } from './BikeModel';

export interface ShopStudioSnapshots {
  bikes: Record<BikeId, string>;
  riders: Record<RiderId, string>;
  hero: string;
}

const snapshotCache = new Map<string, string>();

export function invalidateShopSnapshots(): void {
  snapshotCache.clear();
}

/**
 * Renders studio-lit 3D thumbnails directly from the exact BikeModel geometry
 * and materials used on the track, guaranteeing 1:1 visual parity with zero
 * persistent extra WebGL contexts.
 */
export function generateShopStudioSnapshots(
  equippedBike: BikeSpec,
  equippedRider: RiderSpec
): ShopStudioSnapshots {
  const riderDisplayBike =
    equippedBike.category === 'supercar' ? BIKE_CATALOG[0] : equippedBike;

  const missingBike = BIKE_CATALOG.some(
    (b) => !snapshotCache.has(`bike:${b.id}:${equippedRider.id}`)
  );
  const missingRider = RIDER_CATALOG.some(
    (r) => !snapshotCache.has(`rider:${r.id}:${riderDisplayBike.id}`)
  );
  const heroKey = `hero:${equippedBike.id}:${equippedRider.id}`;
  const missingHero = !snapshotCache.has(heroKey);

  if (missingBike || missingRider || missingHero) {
    renderBatch(equippedBike, equippedRider, riderDisplayBike);
  }

  const bikes = {} as Record<BikeId, string>;
  for (const b of BIKE_CATALOG) {
    bikes[b.id] = snapshotCache.get(`bike:${b.id}:${equippedRider.id}`) ?? '';
  }

  const riders = {} as Record<RiderId, string>;
  for (const r of RIDER_CATALOG) {
    riders[r.id] =
      snapshotCache.get(`rider:${r.id}:${riderDisplayBike.id}`) ?? '';
  }

  return {
    bikes,
    riders,
    hero: snapshotCache.get(heroKey) ?? '',
  };
}

function renderBatch(
  equippedBike: BikeSpec,
  equippedRider: RiderSpec,
  riderDisplayBike: BikeSpec
): void {
  const width = 360;
  const height = 214;

  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f17);
    scene.fog = new THREE.FogExp2(0x0b0f17, 0.065);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.85;
    pmrem.dispose();

    const floorGeo = new THREE.CircleGeometry(7, 40);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x111722,
      roughness: 0.35,
      metalness: 0.55,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    scene.add(floor);

    const ringGeo = new THREE.RingGeometry(1.55, 1.62, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x475569,
      transparent: true,
      opacity: 0.55,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.005;
    scene.add(ring);

    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 0.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff3e0, 2.4);
    keyLight.position.set(3.4, 4.5, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.6);
    rimLight.position.set(-3.2, 2.8, -3.4);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xe2e8f0, 4.5, 12);
    fillLight.position.set(-2.6, 1.6, 2.4);
    scene.add(fillLight);

    const model = new BikeModel(4, false, false, true);
    model.updateVisuals({
      leanAngle: -0.08,
      pitchAngle: 0,
      steerAngle: 0.16,
      wheelRotation: 0,
      speedKmh: 0,
      braking: false,
      airborne: false,
      heightAboveGround: 0,
      crashed: false,
    });
    scene.add(model.root);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);

    // 1. Render all Vehicles
    for (const bike of BIKE_CATALOG) {
      const key = `bike:${bike.id}:${equippedRider.id}`;
      if (snapshotCache.has(key)) continue;
      if (bike.category === 'supercar') {
        camera.position.set(3.15, 1.45, 3.1);
        camera.lookAt(0, 0.56, 0.05);
      } else {
        camera.position.set(2.35, 1.18, 2.25);
        camera.lookAt(0, 0.68, 0.02);
      }
      model.applyLivery(bike, equippedRider);
      renderer.render(scene, camera);
      snapshotCache.set(key, renderer.domElement.toDataURL('image/jpeg', 0.88));
    }

    // 2. Render Hero Equipped Combination
    const heroKey = `hero:${equippedBike.id}:${equippedRider.id}`;
    if (!snapshotCache.has(heroKey)) {
      model.applyLivery(equippedBike, equippedRider);
      if (equippedBike.category === 'supercar') {
        camera.position.set(2.9, 1.32, 2.85);
        camera.lookAt(0, 0.55, 0.08);
      } else {
        camera.position.set(2.1, 1.05, 2.0);
        camera.lookAt(0, 0.66, 0.08);
      }
      renderer.render(scene, camera);
      snapshotCache.set(heroKey, renderer.domElement.toDataURL('image/jpeg', 0.88));
    }

    // 3. Render all Riders (always mounted on a motorcycle so helmet & suit show clearly)
    camera.position.set(1.06, 1.48, 1.08);
    camera.lookAt(0, 1.24, 0.05);

    for (const rider of RIDER_CATALOG) {
      const key = `rider:${rider.id}:${riderDisplayBike.id}`;
      if (snapshotCache.has(key)) continue;
      model.applyLivery(riderDisplayBike, rider);
      renderer.render(scene, camera);
      snapshotCache.set(key, renderer.domElement.toDataURL('image/jpeg', 0.88));
    }

    model.dispose();
    floorGeo.dispose();
    floorMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    envRT.dispose();
  } catch {
    // Fallback gracefully if offscreen WebGL unavailable
  } finally {
    renderer?.dispose();
  }
}
