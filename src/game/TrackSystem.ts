import * as THREE from 'three';
import { Tree, TreePreset } from '@dgreenheck/ez-tree';
import type { MapId, WeatherType } from '../types/game';
import { getMapSpec } from '../data/catalog';
import {
  buildRealSpectatorPrototypes,
  getDecimatedCliffGeometry,
  getExternalAssetsSync,
  onExternalAssetsLoaded,
  type ExternalAssetsBundle,
} from './ExternalAssets';

function hash2D(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise2D(x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

function ridged2D(x: number, z: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let weight = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    let signal = 1 - Math.abs(smoothNoise2D(x * freq, z * freq) * 2 - 1);
    signal = signal * signal * weight;
    weight = THREE.MathUtils.clamp(signal * 1.85, 0.15, 1);
    sum += signal * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.12;
  }
  return sum / norm;
}

export interface TrackSample {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  nx: number;
  nz: number;
  pitch: number;
  bank: number;
  curvature: number;
  t: number;
  distance: number;
  isBump: boolean;
}

export interface TrackQueryResult {
  sampleIndex: number;
  trackX: number;
  trackY: number;
  trackZ: number;
  tx: number;
  ty: number;
  tz: number;
  nx: number;
  nz: number;
  lateralOffset: number;
  surfaceY: number;
  pitch: number;
  bank: number;
  t: number;
  onRoad: boolean;
  onShoulder: boolean;
  outOfBounds: boolean;
  isBump: boolean;
  onShortcut: boolean;
  onPenaltyZone: boolean;
}

export interface ObstacleCollider {
  x: number;
  z: number;
  y: number;
  radius: number;
  kind: 'tree' | 'rock' | 'barrier';
}

export interface MapAtmosphereConfig {
  fogColor: number;
  fogDensity: number;
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  skyEmber: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
}

interface GentleBump {
  tCenter: number;
  halfSpan: number;
  height: number;
}

interface ShortcutZone {
  tStart: number;
  tEnd: number;
  latCenter: number;
  halfWidth: number;
}

interface PenaltyZone {
  tStart: number;
  tEnd: number;
  latCenter: number;
  halfWidth: number;
}

export function getMapAtmosphere(mapId: MapId): MapAtmosphereConfig {
  if (mapId === 'map_canyon') {
    return {
      fogColor: 0xa66e53,
      fogDensity: 0.0031,
      skyTop: 0x22324d,
      skyMid: 0x7a5042,
      skyHorizon: 0xa66e53,
      skyEmber: 0xe07a3c,
      sunColor: 0xffcda3,
      sunIntensity: 2.45,
      hemiSky: 0xf0be97,
      hemiGround: 0x3b2217,
      hemiIntensity: 0.85,
    };
  }
  if (mapId === 'map_midnight') {
    return {
      fogColor: 0x141d2b,
      fogDensity: 0.0046,
      skyTop: 0x050912,
      skyMid: 0x0e1726,
      skyHorizon: 0x141d2b,
      skyEmber: 0x4b2a3b,
      sunColor: 0xa8c5eb,
      sunIntensity: 1.2,
      hemiSky: 0x3d5170,
      hemiGround: 0x0e131a,
      hemiIntensity: 0.7,
    };
  }
  if (mapId === 'map_monsoon_rain') {
    return {
      fogColor: 0x334155,
      fogDensity: 0.0052,
      skyTop: 0x0f172a,
      skyMid: 0x243447,
      skyHorizon: 0x3f5166,
      skyEmber: 0x38bdf8,
      sunColor: 0xbae6fd,
      sunIntensity: 1.45,
      hemiSky: 0x64748b,
      hemiGround: 0x1e293b,
      hemiIntensity: 0.82,
    };
  }
  if (mapId === 'map_blizzard_ice') {
    return {
      fogColor: 0xcbd5e1,
      fogDensity: 0.0056,
      skyTop: 0x475569,
      skyMid: 0x94a3b8,
      skyHorizon: 0xcbd5e1,
      skyEmber: 0xe2e8f0,
      sunColor: 0xf8fafc,
      sunIntensity: 1.85,
      hemiSky: 0xe2e8f0,
      hemiGround: 0x64748b,
      hemiIntensity: 1.05,
    };
  }
  if (mapId === 'map_skyline_shortcuts') {
    return {
      fogColor: 0x6b7c93,
      fogDensity: 0.0028,
      skyTop: 0x1e293b,
      skyMid: 0x475569,
      skyHorizon: 0x6b7c93,
      skyEmber: 0xf59e0b,
      sunColor: 0xfde68a,
      sunIntensity: 2.35,
      hemiSky: 0x93c5fd,
      hemiGround: 0x1e293b,
      hemiIntensity: 0.9,
    };
  }
  if (mapId === 'map_volcano_pro') {
    return {
      fogColor: 0x2a181b,
      fogDensity: 0.0048,
      skyTop: 0x09060a,
      skyMid: 0x2a1419,
      skyHorizon: 0x4b1d1d,
      skyEmber: 0xef4444,
      sunColor: 0xfca5a5,
      sunIntensity: 1.75,
      hemiSky: 0x7f1d1d,
      hemiGround: 0x18181b,
      hemiIntensity: 0.78,
    };
  }
  // map_alpine: Realistic Golden-Hour Alpine Daylight / Sunset
  return {
    fogColor: 0x7a8ca3,
    fogDensity: 0.0029,
    skyTop: 0x1d3557,
    skyMid: 0x527396,
    skyHorizon: 0x7a8ca3,
    skyEmber: 0xd98a54,
    sunColor: 0xffe4c4,
    sunIntensity: 2.35,
    hemiSky: 0xa6c1de,
    hemiGround: 0x262c24,
    hemiIntensity: 0.92,
  };
}

export class TrackSystem {
  public readonly mapId: MapId;
  public readonly penaltyLevel: number;
  public readonly hasShortcuts: boolean;
  public readonly hasHighJumps: boolean;
  public readonly group = new THREE.Group();
  public readonly roadHalfWidth: number;
  public readonly shoulderWidth: number;
  public readonly maxSafeOffset: number;
  public readonly totalLength: number;
  public readonly samples: TrackSample[] = [];
  public readonly colliders: ObstacleCollider[] = [];

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly sampleCount = 760;
  private readonly gridSize = 18;
  private readonly spatialGrid = new Map<string, number[]>();
  private readonly colliderGrid = new Map<string, number[]>();
  private readonly _curve: THREE.CatmullRomCurve3;
  private readonly bumps: GentleBump[];
  private readonly shortcuts: ShortcutZone[] = [];
  private readonly penaltyZones: PenaltyZone[] = [];
  private terrainMat: THREE.MeshStandardMaterial | null = null;
  private roadMat: THREE.MeshStandardMaterial | null = null;
  private mountainMat: THREE.MeshStandardMaterial | null = null;
  private rockMat: THREE.MeshStandardMaterial | null = null;
  private readonly treeBarkMats: THREE.MeshStandardMaterial[] = [];
  private externalCliffsMounted = false;
  private realSpectatorsMounted = false;
  private unsubAssets: (() => void) | null = null;
  private disposed = false;

  private readonly crowdZones: Array<{ x: number; z: number }> = [];
  private readonly flagTimeUniform = { value: 0 };

  constructor(maxAnisotropy: number, mapId: MapId = 'map_alpine') {
    this.mapId = mapId;
    const spec = getMapSpec(mapId);
    this.penaltyLevel = spec.penaltyLevel;
    this.hasShortcuts = spec.hasShortcuts;
    this.hasHighJumps = spec.hasHighJumps;

    if (mapId === 'map_canyon') {
      this.roadHalfWidth = 5.5;
      this.shoulderWidth = 3.5;
      this.bumps = [
        { tCenter: 0.16, halfSpan: 0.015, height: 1.55 },
        { tCenter: 0.42, halfSpan: 0.016, height: 1.9 },
        { tCenter: 0.68, halfSpan: 0.015, height: 1.55 },
        { tCenter: 0.88, halfSpan: 0.014, height: 1.25 },
      ];
      const controlPoints = [
        new THREE.Vector3(0, 4.4, 130),
        new THREE.Vector3(0, 4.4, 45),
        new THREE.Vector3(4, 6.2, -52),
        new THREE.Vector3(42, 11.5, -135),
        new THREE.Vector3(105, 16.0, -172),
        new THREE.Vector3(165, 9.5, -138),
        new THREE.Vector3(145, 7.8, -72),
        new THREE.Vector3(198, 12.2, -18),
        new THREE.Vector3(186, 15.0, 52),
        new THREE.Vector3(122, 10.5, 82),
        new THREE.Vector3(148, 7.5, 155),
        new THREE.Vector3(112, 10.0, 224),
        new THREE.Vector3(44, 6.0, 218),
        new THREE.Vector3(10, 4.6, 182),
      ];
      this._curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
    } else if (mapId === 'map_midnight') {
      this.roadHalfWidth = 5.0;
      this.shoulderWidth = 3.2;
      this.bumps = [
        { tCenter: 0.19, halfSpan: 0.014, height: 1.3 },
        { tCenter: 0.47, halfSpan: 0.015, height: 1.65 },
        { tCenter: 0.74, halfSpan: 0.014, height: 1.4 },
      ];
      this.shortcuts.push(
        { tStart: 0.27, tEnd: 0.34, latCenter: -3.2, halfWidth: 1.5 },
        { tStart: 0.61, tEnd: 0.68, latCenter: 3.1, halfWidth: 1.5 }
      );
      this.penaltyZones.push(
        { tStart: 0.15, tEnd: 0.19, latCenter: 2.6, halfWidth: 1.6 },
        { tStart: 0.52, tEnd: 0.57, latCenter: -2.4, halfWidth: 1.7 }
      );
      const controlPoints = [
        new THREE.Vector3(0, 4.4, 130),
        new THREE.Vector3(0, 4.4, 45),
        new THREE.Vector3(-8, 6.0, -48),
        new THREE.Vector3(30, 12.0, -128),
        new THREE.Vector3(96, 17.5, -176),
        new THREE.Vector3(168, 13.0, -152),
        new THREE.Vector3(205, 8.5, -86),
        new THREE.Vector3(156, 11.5, -36),
        new THREE.Vector3(194, 14.5, 28),
        new THREE.Vector3(146, 10.0, 92),
        new THREE.Vector3(96, 13.5, 125),
        new THREE.Vector3(148, 8.0, 188),
        new THREE.Vector3(95, 7.0, 236),
        new THREE.Vector3(32, 5.5, 215),
        new THREE.Vector3(8, 4.5, 180),
      ];
      this._curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
    } else if (mapId === 'map_monsoon_rain') {
      this.roadHalfWidth = 5.6;
      this.shoulderWidth = 3.4;
      this.bumps = [
        { tCenter: 0.17, halfSpan: 0.015, height: 2.2 },
        { tCenter: 0.44, halfSpan: 0.016, height: 2.6 },
        { tCenter: 0.72, halfSpan: 0.015, height: 2.3 },
      ];
      this.shortcuts.push(
        { tStart: 0.24, tEnd: 0.32, latCenter: -3.6, halfWidth: 1.6 },
        { tStart: 0.58, tEnd: 0.66, latCenter: 3.6, halfWidth: 1.6 }
      );
      this.penaltyZones.push(
        { tStart: 0.38, tEnd: 0.42, latCenter: -2.2, halfWidth: 1.8 },
        { tStart: 0.81, tEnd: 0.85, latCenter: 2.4, halfWidth: 1.8 }
      );
      const controlPoints = [
        new THREE.Vector3(0, 4.4, 130),
        new THREE.Vector3(0, 4.4, 45),
        new THREE.Vector3(14, 7.2, -55),
        new THREE.Vector3(58, 12.8, -142),
        new THREE.Vector3(128, 15.5, -172),
        new THREE.Vector3(192, 10.2, -118),
        new THREE.Vector3(172, 8.5, -45),
        new THREE.Vector3(208, 14.0, 25),
        new THREE.Vector3(156, 11.0, 96),
        new THREE.Vector3(120, 7.2, 162),
        new THREE.Vector3(82, 9.8, 224),
        new THREE.Vector3(26, 5.8, 206),
        new THREE.Vector3(8, 4.6, 174),
      ];
      this._curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
    } else if (mapId === 'map_blizzard_ice') {
      this.roadHalfWidth = 5.2;
      this.shoulderWidth = 3.2;
      this.bumps = [
        { tCenter: 0.18, halfSpan: 0.016, height: 2.4 },
        { tCenter: 0.48, halfSpan: 0.016, height: 2.9 },
        { tCenter: 0.77, halfSpan: 0.015, height: 2.3 },
      ];
      this.shortcuts.push(
        { tStart: 0.31, tEnd: 0.39, latCenter: 3.3, halfWidth: 1.55 },
        { tStart: 0.66, tEnd: 0.73, latCenter: -3.3, halfWidth: 1.55 }
      );
      this.penaltyZones.push(
        { tStart: 0.12, tEnd: 0.16, latCenter: -2.0, halfWidth: 1.8 },
        { tStart: 0.41, tEnd: 0.46, latCenter: 2.2, halfWidth: 1.9 },
        { tStart: 0.84, tEnd: 0.89, latCenter: -2.1, halfWidth: 1.8 }
      );
      const controlPoints = [
        new THREE.Vector3(0, 4.4, 130),
        new THREE.Vector3(0, 4.4, 45),
        new THREE.Vector3(-12, 8.0, -52),
        new THREE.Vector3(26, 15.0, -142),
        new THREE.Vector3(98, 20.5, -182),
        new THREE.Vector3(174, 14.5, -144),
        new THREE.Vector3(198, 11.0, -68),
        new THREE.Vector3(148, 16.0, 12),
        new THREE.Vector3(188, 12.0, 88),
        new THREE.Vector3(126, 8.8, 148),
        new THREE.Vector3(78, 11.2, 222),
        new THREE.Vector3(22, 6.4, 205),
        new THREE.Vector3(8, 4.6, 175),
      ];
      this._curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
    } else if (mapId === 'map_skyline_shortcuts') {
      this.roadHalfWidth = 5.8;
      this.shoulderWidth = 3.6;
      // Mega high-altitude ramps ideal for 360/720 flips!
      this.bumps = [
        { tCenter: 0.14, halfSpan: 0.017, height: 3.4 },
        { tCenter: 0.36, halfSpan: 0.018, height: 4.1 },
        { tCenter: 0.59, halfSpan: 0.017, height: 3.8 },
        { tCenter: 0.82, halfSpan: 0.016, height: 3.2 },
      ];
      this.shortcuts.push(
        { tStart: 0.21, tEnd: 0.29, latCenter: -3.9, halfWidth: 1.7 },
        { tStart: 0.45, tEnd: 0.53, latCenter: 3.9, halfWidth: 1.7 },
        { tStart: 0.68, tEnd: 0.76, latCenter: -3.8, halfWidth: 1.7 }
      );
      this.penaltyZones.push(
        { tStart: 0.31, tEnd: 0.34, latCenter: 2.4, halfWidth: 1.8 },
        { tStart: 0.62, tEnd: 0.65, latCenter: -2.4, halfWidth: 1.8 },
        { tStart: 0.87, tEnd: 0.91, latCenter: 2.2, halfWidth: 1.8 }
      );
      const controlPoints = [
        new THREE.Vector3(0, 4.4, 130),
        new THREE.Vector3(0, 4.4, 45),
        new THREE.Vector3(6, 9.5, -52),
        new THREE.Vector3(46, 17.5, -138),
        new THREE.Vector3(114, 21.0, -172),
        new THREE.Vector3(186, 13.5, -132),
        new THREE.Vector3(198, 17.0, -45),
        new THREE.Vector3(150, 19.5, 32),
        new THREE.Vector3(182, 11.0, 115),
        new THREE.Vector3(122, 13.5, 192),
        new THREE.Vector3(56, 8.0, 224),
        new THREE.Vector3(12, 5.2, 182),
      ];
      this._curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
    } else if (mapId === 'map_volcano_pro') {
      this.roadHalfWidth = 4.9;
      this.shoulderWidth = 3.0;
      this.bumps = [
        { tCenter: 0.16, halfSpan: 0.017, height: 3.6 },
        { tCenter: 0.42, halfSpan: 0.018, height: 4.3 },
        { tCenter: 0.68, halfSpan: 0.017, height: 3.8 },
        { tCenter: 0.88, halfSpan: 0.016, height: 3.1 },
      ];
      this.shortcuts.push(
        { tStart: 0.25, tEnd: 0.33, latCenter: 3.2, halfWidth: 1.55 },
        { tStart: 0.53, tEnd: 0.61, latCenter: -3.2, halfWidth: 1.55 },
        { tStart: 0.74, tEnd: 0.81, latCenter: 3.2, halfWidth: 1.55 }
      );
      this.penaltyZones.push(
        { tStart: 0.11, tEnd: 0.15, latCenter: 2.0, halfWidth: 1.8 },
        { tStart: 0.35, tEnd: 0.4, latCenter: -2.1, halfWidth: 1.9 },
        { tStart: 0.63, tEnd: 0.67, latCenter: 2.1, halfWidth: 1.9 },
        { tStart: 0.83, tEnd: 0.87, latCenter: -2.0, halfWidth: 1.9 }
      );
      const controlPoints = [
        new THREE.Vector3(0, 4.4, 130),
        new THREE.Vector3(0, 4.4, 45),
        new THREE.Vector3(-10, 8.5, -52),
        new THREE.Vector3(34, 16.5, -138),
        new THREE.Vector3(106, 22.0, -176),
        new THREE.Vector3(180, 14.0, -142),
        new THREE.Vector3(148, 10.5, -72),
        new THREE.Vector3(204, 16.5, -4),
        new THREE.Vector3(172, 19.0, 74),
        new THREE.Vector3(114, 12.5, 130),
        new THREE.Vector3(145, 9.0, 196),
        new THREE.Vector3(82, 11.0, 236),
        new THREE.Vector3(24, 6.0, 212),
        new THREE.Vector3(8, 4.6, 178),
      ];
      this._curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
    } else {
      this.roadHalfWidth = 6.2;
      this.shoulderWidth = 3.8;
      this.bumps = [
        { tCenter: 0.14, halfSpan: 0.014, height: 0.85 },
        { tCenter: 0.36, halfSpan: 0.016, height: 1.15 },
        { tCenter: 0.62, halfSpan: 0.015, height: 0.95 },
        { tCenter: 0.84, halfSpan: 0.014, height: 0.8 },
      ];
      const controlPoints = [
        new THREE.Vector3(0, 4.4, 130),
        new THREE.Vector3(0, 4.4, 45),
        new THREE.Vector3(0, 5.4, -45),
        new THREE.Vector3(24, 9.8, -130),
        new THREE.Vector3(82, 13.8, -175),
        new THREE.Vector3(148, 11.4, -162),
        new THREE.Vector3(192, 9.2, -104),
        new THREE.Vector3(196, 11.8, -30),
        new THREE.Vector3(154, 14.2, 32),
        new THREE.Vector3(114, 12.0, 78),
        new THREE.Vector3(132, 9.2, 140),
        new THREE.Vector3(165, 7.6, 198),
        new THREE.Vector3(115, 9.6, 238),
        new THREE.Vector3(48, 6.2, 224),
        new THREE.Vector3(12, 4.8, 185),
      ];
      this._curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
    }

    this.maxSafeOffset = this.roadHalfWidth + this.shoulderWidth;
    this.totalLength = this._curve.getLength();

    this.buildSamples();
    this.buildSpatialGrid();
    this.buildTerrainMesh(maxAnisotropy);
    if (mapId === 'map_alpine') {
      this.buildAlpineLake();
    }
    this.buildDistantMountainRanges();
    this.buildRoadMesh(maxAnisotropy);
    this.buildShortcutAndPenaltyStrips();
    this.buildStartGate(maxAnisotropy);
    this.buildStartGrandstands();
    this.buildTracksideFlags(maxAnisotropy);
    this.buildRealisticTrees(maxAnisotropy);
    this.buildCraggyRocks(maxAnisotropy);
    this.buildChicaneJerseyBarriers();
    this.buildTrackGuardrails();
    this.buildTireBarriers();
    this.buildTracksideRacingBoards(maxAnisotropy);
    this.buildTrackFloodlights();
    this.buildCliffGuardrailsAndBeacons(maxAnisotropy);

    const cached = getExternalAssetsSync();
    if (cached) {
      this.applyExternalNatureAssets(cached);
    } else {
      this.unsubAssets = onExternalAssetsLoaded(() => {
        if (this.disposed) return;
        const bundle = getExternalAssetsSync();
        if (bundle) {
          this.applyExternalNatureAssets(bundle);
        }
      });
    }
  }

  private bumpHeightAtT(t: number): { dy: number; active: boolean } {
    let dy = 0;
    let active = false;
    for (let i = 0; i < this.bumps.length; i++) {
      const b = this.bumps[i];
      let dt = Math.abs(t - b.tCenter);
      if (dt > 0.5) dt = 1 - dt;
      if (dt < b.halfSpan) {
        const phase = 1 - dt / b.halfSpan;
        dy += b.height * 0.5 * (1 - Math.cos(phase * Math.PI));
        active = true;
      }
    }
    return { dy, active };
  }

  private buildSamples(): void {
    const N = this.sampleCount;
    const rawPts: THREE.Vector3[] = [];
    const rawTangents: THREE.Vector3[] = [];

    for (let i = 0; i < N; i++) {
      const t = i / N;
      const pt = this._curve.getPointAt(t);
      const bump = this.bumpHeightAtT(t);
      pt.y += bump.dy;
      rawPts.push(pt);
    }

    for (let i = 0; i < N; i++) {
      const prev = rawPts[(i - 1 + N) % N];
      const next = rawPts[(i + 1) % N];
      rawTangents.push(new THREE.Vector3().subVectors(next, prev).normalize());
    }

    for (let i = 0; i < N; i++) {
      const t = i / N;
      const prev = rawTangents[(i - 1 + N) % N];
      const curr = rawTangents[i];
      const next = rawTangents[(i + 1) % N];

      const horizLen = Math.hypot(curr.x, curr.z) || 1;
      const tx = curr.x / horizLen;
      const tz = curr.z / horizLen;
      const nx = -tz;
      const nz = tx;

      const dtx = next.x - prev.x;
      const dtz = next.z - prev.z;
      const curvature = (dtx * nx + dtz * nz) * 8.0;

      const bank = THREE.MathUtils.clamp(-curvature * 0.2, -0.14, 0.14);
      const pitch = Math.asin(THREE.MathUtils.clamp(curr.y, -0.75, 0.75));
      const bump = this.bumpHeightAtT(t);
      const p = rawPts[i];

      this.samples.push({
        x: p.x,
        y: p.y,
        z: p.z,
        tx: curr.x,
        ty: curr.y,
        tz: curr.z,
        nx,
        nz,
        pitch,
        bank,
        curvature,
        t,
        distance: t * this.totalLength,
        isBump: bump.active,
      });
    }
  }

  private cellKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private buildSpatialGrid(): void {
    const g = this.gridSize;
    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i];
      const cx = Math.floor(s.x / g);
      const cz = Math.floor(s.z / g);
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          const key = this.cellKey(cx + dx, cz + dz);
          let arr = this.spatialGrid.get(key);
          if (!arr) {
            arr = [];
            this.spatialGrid.set(key, arr);
          }
          arr.push(i);
        }
      }
    }
  }

  private addCollider(collider: ObstacleCollider): void {
    const idx = this.colliders.length;
    this.colliders.push(collider);
    const g = this.gridSize;
    const cx = Math.floor(collider.x / g);
    const cz = Math.floor(collider.z / g);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const key = this.cellKey(cx + dx, cz + dz);
        let arr = this.colliderGrid.get(key);
        if (!arr) {
          arr = [];
          this.colliderGrid.set(key, arr);
        }
        arr.push(idx);
      }
    }
  }

  public checkObstacleCollision(
    x: number,
    z: number,
    bikeRadius = 0.68
  ): ObstacleCollider | null {
    const cx = Math.floor(x / this.gridSize);
    const cz = Math.floor(z / this.gridSize);
    const list = this.colliderGrid.get(this.cellKey(cx, cz));
    if (!list) return null;

    for (let i = 0; i < list.length; i++) {
      const c = this.colliders[list[i]];
      const dx = x - c.x;
      const dz = z - c.z;
      const r = c.radius + bikeRadius;
      if (dx * dx + dz * dz < r * r) {
        return c;
      }
    }
    return null;
  }

  public getTrackInfoAt(x: number, z: number, hintIndex = -1): TrackQueryResult {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    const N = this.samples.length;

    if (hintIndex >= 0 && hintIndex < N) {
      for (let offset = -30; offset <= 30; offset++) {
        const idx = (hintIndex + offset + N) % N;
        const s = this.samples[idx];
        const dx = x - s.x;
        const dz = z - s.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestDistSq > 400) {
      const cx = Math.floor(x / this.gridSize);
      const cz = Math.floor(z / this.gridSize);
      const candidates = this.spatialGrid.get(this.cellKey(cx, cz));
      if (candidates && candidates.length > 0) {
        for (let i = 0; i < candidates.length; i++) {
          const idx = candidates[i];
          const s = this.samples[idx];
          const dx = x - s.x;
          const dz = z - s.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
      } else {
        for (let idx = 0; idx < N; idx++) {
          const s = this.samples[idx];
          const dx = x - s.x;
          const dz = z - s.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
      }
    }

    const sCurr = this.samples[bestIdx];
    const sNext = this.samples[(bestIdx + 1) % N];
    const segX = sNext.x - sCurr.x;
    const segZ = sNext.z - sCurr.z;
    const segLenSq = segX * segX + segZ * segZ || 1;
    const proj = THREE.MathUtils.clamp(
      ((x - sCurr.x) * segX + (z - sCurr.z) * segZ) / segLenSq,
      0,
      1
    );

    const trackX = THREE.MathUtils.lerp(sCurr.x, sNext.x, proj);
    const trackY = THREE.MathUtils.lerp(sCurr.y, sNext.y, proj);
    const trackZ = THREE.MathUtils.lerp(sCurr.z, sNext.z, proj);
    const tx = THREE.MathUtils.lerp(sCurr.tx, sNext.tx, proj);
    const ty = THREE.MathUtils.lerp(sCurr.ty, sNext.ty, proj);
    const tz = THREE.MathUtils.lerp(sCurr.tz, sNext.tz, proj);
    const nx = THREE.MathUtils.lerp(sCurr.nx, sNext.nx, proj);
    const nz = THREE.MathUtils.lerp(sCurr.nz, sNext.nz, proj);
    const pitch = THREE.MathUtils.lerp(sCurr.pitch, sNext.pitch, proj);
    const bank = THREE.MathUtils.lerp(sCurr.bank, sNext.bank, proj);

    const lateralOffset = (x - trackX) * nx + (z - trackZ) * nz;
    const absLat = Math.abs(lateralOffset);
    const tVal = THREE.MathUtils.lerp(sCurr.t, sNext.t, proj);
    const surfaceY = this.computeGroundHeightWithTrack(
      x,
      z,
      trackY,
      bank,
      lateralOffset
    );

    let onShortcut = false;
    for (let i = 0; i < this.shortcuts.length; i++) {
      const sc = this.shortcuts[i];
      if (tVal >= sc.tStart && tVal <= sc.tEnd && Math.abs(lateralOffset - sc.latCenter) <= sc.halfWidth) {
        onShortcut = true;
        break;
      }
    }

    let onPenaltyZone = false;
    for (let i = 0; i < this.penaltyZones.length; i++) {
      const pz = this.penaltyZones[i];
      if (tVal >= pz.tStart && tVal <= pz.tEnd && Math.abs(lateralOffset - pz.latCenter) <= pz.halfWidth) {
        onPenaltyZone = true;
        break;
      }
    }

    return {
      sampleIndex: bestIdx,
      trackX,
      trackY,
      trackZ,
      tx,
      ty,
      tz,
      nx,
      nz,
      lateralOffset,
      surfaceY,
      pitch,
      bank,
      t: tVal,
      onRoad: absLat <= this.roadHalfWidth,
      onShoulder: absLat > this.roadHalfWidth && absLat <= this.maxSafeOffset,
      outOfBounds: absLat > this.maxSafeOffset,
      isBump: sCurr.isBump || sNext.isBump,
      onShortcut,
      onPenaltyZone,
    };
  }

  private ambientTerrainHeight(x: number, z: number): number {
    const cx = x - 88;
    const cz = z - 28;
    const distFromCenter = Math.hypot(cx, cz);

    const wx = x * 0.0055;
    const wz = z * 0.0055;
    const warpX = fbm2D(wx + 2.1, wz + 7.4, 3) * 1.35;
    const warpZ = fbm2D(wx + 9.3, wz + 1.8, 3) * 1.35;
    const ridge = ridged2D(wx + warpX, wz + warpZ, 5);
    const foothill = fbm2D(x * 0.014 + 4.1, z * 0.014 + 3.2, 4);

    const valleyUndulation =
      (fbm2D(x * 0.022 + 11, z * 0.022 + 19, 3) - 0.45) * 11.5;

    const outerEnv = THREE.MathUtils.smoothstep(distFromCenter, 125, 390);
    const mountains =
      outerEnv *
      (this.mapId === 'map_canyon'
        ? 26 + Math.pow(ridge, 1.1) * 135 + foothill * 24
        : 20 + Math.pow(ridge, 1.15) * 128 + foothill * 18);

    const innerDist = Math.hypot(x - 102, z + 38);
    const innerCrag =
      Math.max(0, 1 - innerDist / 58) * (15 + ridge * 20);

    const lakeDip =
      this.mapId === 'map_alpine'
        ? THREE.MathUtils.smoothstep(Math.hypot(x + 68, z - 62), 48, 12) * -6.5
        : 0;

    return 3.4 + valleyUndulation + mountains + innerCrag + lakeDip;
  }

  private computeGroundHeightWithTrack(
    x: number,
    z: number,
    trackY: number,
    bank: number,
    lateralOffset: number
  ): number {
    const absLat = Math.abs(lateralOffset);
    const roadSurface =
      trackY +
      Math.tan(bank) *
        THREE.MathUtils.clamp(
          lateralOffset,
          -this.roadHalfWidth - 2.2,
          this.roadHalfWidth + 2.2
        );

    if (absLat <= this.roadHalfWidth + 1.4) {
      return roadSurface;
    }

    const blendDist = 22.0;
    const alpha = THREE.MathUtils.smoothstep(
      absLat,
      this.roadHalfWidth + 1.4,
      this.roadHalfWidth + 1.4 + blendDist
    );
    const natY = this.ambientTerrainHeight(x, z);
    const bermDip = Math.sin(alpha * Math.PI) * -0.35;
    return THREE.MathUtils.lerp(roadSurface, natY, alpha) + bermDip;
  }

  public groundHeightAt(x: number, z: number): number {
    return this.getTrackInfoAt(x, z).surfaceY;
  }

  private createRoadTexture(maxAnisotropy: number): {
    map: THREE.CanvasTexture;
    bump: THREE.CanvasTexture;
  } {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 512;
    bumpCanvas.height = 512;
    const bctx = bumpCanvas.getContext('2d')!;

    const isCanyon = this.mapId === 'map_canyon';
    const isMidnight = this.mapId === 'map_midnight';

    ctx.fillStyle = isCanyon ? '#221e1c' : isMidnight ? '#12151b' : '#171a20';
    ctx.fillRect(0, 0, 512, 512);

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 512);

    // Multi-scale realistic dark asphalt mineral aggregate & grit
    for (let i = 0; i < 34000; i++) {
      const rx = Math.random() * 512;
      const ry = Math.random() * 512;
      const sz = Math.random() > 0.84 ? 2 : 1;
      const v = isCanyon
        ? 26 + Math.floor(Math.random() * 34)
        : 16 + Math.floor(Math.random() * 30);
      ctx.fillStyle = isCanyon
        ? `rgb(${v + 8},${v + 2},${v - 2})`
        : `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(rx, ry, sz, sz);

      const bv = 90 + Math.floor(Math.random() * 85);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(rx, ry, sz, sz);
    }

    // Subtle longitudinal weathered tire rubber racing grooves
    for (const cx of [158, 354]) {
      const g = ctx.createLinearGradient(cx - 52, 0, cx + 52, 0);
      g.addColorStop(0, 'rgba(6,8,11,0)');
      g.addColorStop(0.5, 'rgba(6,8,11,0.48)');
      g.addColorStop(1, 'rgba(6,8,11,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 52, 0, 104, 512);
    }

    // Subtle weathered asphalt shoulder edge darkening
    for (const edgeX of [0, 488]) {
      ctx.fillStyle = 'rgba(8, 10, 13, 0.45)';
      ctx.fillRect(edgeX, 0, 24, 512);
    }

    // Crisp continuous road edge boundary lines
    ctx.fillStyle = isCanyon
      ? 'rgba(226, 214, 198, 0.88)'
      : 'rgba(232, 238, 245, 0.9)';
    ctx.fillRect(16, 0, 10, 512);
    ctx.fillRect(486, 0, 10, 512);

    // Inner thin shoulder border line for sharp definition
    ctx.fillStyle = 'rgba(15, 20, 28, 0.6)';
    ctx.fillRect(26, 0, 3, 512);
    ctx.fillRect(483, 0, 3, 512);

    // Clear dashed centerline
    ctx.fillStyle = isCanyon
      ? 'rgba(217, 119, 6, 0.88)'
      : 'rgba(226, 232, 240, 0.78)';
    for (let y = 16; y < 512; y += 128) {
      ctx.fillRect(251, y, 10, 72);
    }

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = maxAnisotropy;

    const bump = new THREE.CanvasTexture(bumpCanvas);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.anisotropy = maxAnisotropy;

    this.disposables.push(map, bump);
    return { map, bump };
  }

  private createTerrainTexture(maxAnisotropy: number): {
    map: THREE.CanvasTexture;
    bump: THREE.CanvasTexture;
  } {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = this.mapId === 'map_canyon' ? '#a17d67' : '#8b8f84';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 24000; i++) {
      const shade = 95 + Math.floor(Math.random() * 75);
      ctx.fillStyle =
        this.mapId === 'map_canyon'
          ? `rgb(${shade + 22},${shade - 2},${shade - 18})`
          : `rgb(${shade},${shade + 4},${shade - 6})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(56, 56);
    map.anisotropy = maxAnisotropy;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 256;
    bumpCanvas.height = 256;
    const bctx = bumpCanvas.getContext('2d')!;
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 14000; i++) {
      const v = 70 + Math.floor(Math.random() * 120);
      bctx.fillStyle = `rgb(${v},${v},${v})`;
      bctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
    }
    const bump = new THREE.CanvasTexture(bumpCanvas);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(56, 56);

    this.disposables.push(map, bump);
    return { map, bump };
  }

  private createBarkTexture(maxAnisotropy: number): {
    map: THREE.CanvasTexture;
    bump: THREE.CanvasTexture;
  } {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = this.mapId === 'map_canyon' ? '#5e4332' : '#472f20';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 220; i++) {
      const x = Math.random() * 256;
      const w = 2 + Math.random() * 4;
      const dark = Math.random() > 0.4;
      ctx.fillStyle = dark ? 'rgba(24, 14, 8, 0.65)' : 'rgba(110, 82, 60, 0.42)';
      ctx.fillRect(x, 0, w, 256);
    }

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = maxAnisotropy;

    const bump = new THREE.CanvasTexture(canvas);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;

    this.disposables.push(map, bump);
    return { map, bump };
  }

  private createPineFoliageTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);

    ctx.strokeStyle = '#3b2618';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(256, 500);
    ctx.lineTo(256, 36);
    ctx.stroke();

    for (let b = 0; b < 24; b++) {
      const y = 460 - b * 17;
      const span = 210 * (1 - b / 28) + 28;
      for (const side of [-1, 1]) {
        const endX = 256 + side * span;
        const endY = y - 34 - Math.random() * 16;

        ctx.strokeStyle = '#472f20';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(256, y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        const steps = 26;
        for (let s = 0; s < steps; s++) {
          const f = s / steps;
          const bx = THREE.MathUtils.lerp(256, endX, f);
          const by = THREE.MathUtils.lerp(y, endY, f);
          for (let n = 0; n < 5; n++) {
            const ang =
              Math.atan2(endY - y, endX - 256) + (Math.random() - 0.5) * 1.45;
            const len = 18 + Math.random() * 22;
            const g = 75 + Math.floor(Math.random() * 58);
            const r = Math.floor(g * 0.56);
            const bl = Math.floor(g * 0.52);
            ctx.strokeStyle = `rgb(${r},${g},${bl})`;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len);
            ctx.stroke();
          }
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    this.disposables.push(tex);
    return tex;
  }

  private createLeafClusterTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);

    ctx.strokeStyle = '#422c1c';
    ctx.lineWidth = 5;
    for (let i = 0; i < 7; i++) {
      const ang = -Math.PI / 2 + (i - 3) * 0.38;
      ctx.beginPath();
      ctx.moveTo(256, 480);
      ctx.lineTo(256 + Math.cos(ang) * 260, 480 + Math.sin(ang) * 320);
      ctx.stroke();
    }

    for (let i = 0; i < 420; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.pow(Math.random(), 0.6) * 210;
      const lx = 256 + Math.cos(ang) * rad;
      const ly = 248 + Math.sin(ang) * rad;
      const rot = Math.random() * Math.PI * 2;
      const w = 10 + Math.random() * 14;
      const h = 18 + Math.random() * 18;

      const g = 88 + Math.floor(Math.random() * 68);
      const r =
        this.mapId === 'map_canyon'
          ? Math.floor(g * 0.95)
          : Math.floor(g * (0.65 + Math.random() * 0.25));
      const b = Math.floor(g * 0.45);

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    this.disposables.push(tex);
    return tex;
  }

  private createRockTexture(maxAnisotropy: number): {
    map: THREE.CanvasTexture;
    bump: THREE.CanvasTexture;
  } {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = this.mapId === 'map_canyon' ? '#8c533e' : '#75787d';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 6500; i++) {
      const v = 78 + Math.floor(Math.random() * 88);
      ctx.fillStyle =
        this.mapId === 'map_canyon'
          ? `rgb(${v + 30},${v - 6},${v - 18})`
          : `rgb(${v},${v},${v + 3})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
    }

    ctx.strokeStyle = 'rgba(28, 30, 35, 0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 22; i++) {
      ctx.beginPath();
      let px = Math.random() * 256;
      let py = Math.random() * 256;
      ctx.moveTo(px, py);
      for (let s = 0; s < 4; s++) {
        px += (Math.random() - 0.5) * 65;
        py += (Math.random() - 0.5) * 32;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = maxAnisotropy;

    const bump = new THREE.CanvasTexture(canvas);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;

    this.disposables.push(map, bump);
    return { map, bump };
  }

  private createBannerTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 1024, 256);

    const sq = 32;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#e2e8f0' : '#090d16';
        ctx.fillRect(c * sq, r * sq, sq, sq);
        ctx.fillRect(1024 - (c + 1) * sq, r * sq, sq, sq);
      }
    }

    ctx.fillStyle =
      this.mapId === 'map_canyon'
        ? '#f59e0b'
        : this.mapId === 'map_midnight' || this.mapId === 'map_monsoon_rain'
          ? '#0ea5e9'
          : this.mapId === 'map_blizzard_ice'
            ? '#e2e8f0'
            : this.mapId === 'map_skyline_shortcuts'
              ? '#f59e0b'
              : '#dc2626';
    ctx.fillRect(128, 0, 768, 22);
    ctx.fillRect(128, 234, 768, 22);

    const title =
      this.mapId === 'map_canyon'
        ? 'SCORPION CANYON // START'
        : this.mapId === 'map_midnight'
          ? 'MIDNIGHT WOODS // START'
          : this.mapId === 'map_monsoon_rain'
            ? 'MONSOON STORM // START'
            : this.mapId === 'map_blizzard_ice'
              ? 'BLIZZARD PEAK // START'
              : this.mapId === 'map_skyline_shortcuts'
                ? 'SKYLINE JUMPS // START'
                : this.mapId === 'map_volcano_pro'
                  ? 'APEX LEGENDS PRO // START'
                  : 'DEVIL PASS // START';

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 62px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 512, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    this.disposables.push(tex);
    return tex;
  }

  private createChevronTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = this.mapId === 'map_midnight' ? '#ef4444' : '#d97706';
    ctx.fillRect(0, 0, 256, 128);

    ctx.fillStyle = '#0f172a';
    for (let x = 20; x < 240; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 16);
      ctx.lineTo(x + 42, 64);
      ctx.lineTo(x, 112);
      ctx.lineTo(x + 26, 112);
      ctx.lineTo(x + 68, 64);
      ctx.lineTo(x + 26, 16);
      ctx.closePath();
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    this.disposables.push(tex);
    return tex;
  }

  private buildTerrainMesh(maxAnisotropy: number): void {
    const size = 1040;
    const segs = 136;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    geo.translate(88, 0, 28);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const isCanyon = this.mapId === 'map_canyon';
    const isMidnight = this.mapId === 'map_midnight';
    const isSnowy = this.mapId === 'map_blizzard_ice';
    const isVolcano = this.mapId === 'map_volcano_pro';

    const cMeadow = new THREE.Color(
      isSnowy
        ? 0xdce6f2
        : isVolcano
          ? 0x261d1c
          : isCanyon
            ? 0x8f5638
            : isMidnight
              ? 0x202b1c
              : 0x3a4d2b
    );
    const cForestFloor = new THREE.Color(
      isSnowy
        ? 0xc8d6e6
        : isVolcano
          ? 0x1a1212
          : isCanyon
            ? 0x6b3a25
            : isMidnight
              ? 0x161f14
              : 0x283520
    );
    const cGravel = new THREE.Color(
      isSnowy
        ? 0x9fb0c4
        : isVolcano
          ? 0x3b2622
          : isCanyon
            ? 0x7c4e36
            : isMidnight
              ? 0x363a42
              : 0x52493d
    );
    const cSlate = new THREE.Color(
      isSnowy
        ? 0x748599
        : isVolcano
          ? 0x331c1a
          : isCanyon
            ? 0x783827
            : isMidnight
              ? 0x2c323d
              : 0x4a4e57
    );
    const cCliff = new THREE.Color(
      isSnowy
        ? 0x526173
        : isVolcano
          ? 0x220e0e
          : isCanyon
            ? 0x472117
            : isMidnight
              ? 0x1a1e26
              : 0x2f333b
    );
    const cPeak = new THREE.Color(
      isSnowy
        ? 0xf8fafc
        : isVolcano
          ? 0x991b1b
          : isCanyon
            ? 0xb87654
            : isMidnight
              ? 0x94a3b8
              : 0xdbe4ee
    );
    const tmp = new THREE.Color();

    const step = size / segs;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const info = this.getTrackInfoAt(vx, vz);
      const y = info.surfaceY;
      pos.setY(i, y);

      const hR = this.ambientTerrainHeight(vx + step, vz);
      const hL = this.ambientTerrainHeight(vx - step, vz);
      const hF = this.ambientTerrainHeight(vx, vz + step);
      const hB = this.ambientTerrainHeight(vx, vz - step);
      const slope = Math.hypot((hR - hL) / (2 * step), (hF - hB) / (2 * step));

      const absLat = Math.abs(info.lateralOffset);
      if (absLat < this.maxSafeOffset + 1.4) {
        tmp.copy(cGravel);
      } else if (slope > 0.44) {
        tmp.copy(cSlate).lerp(cCliff, THREE.MathUtils.clamp((slope - 0.44) * 2.2, 0, 1));
      } else if (y > 46) {
        const snowMix = THREE.MathUtils.clamp((y - 46) / 20, 0, 1) * (1 - slope * 1.4);
        tmp.copy(cSlate).lerp(cPeak, Math.max(0, snowMix));
      } else if (y > 20) {
        const rockMix = THREE.MathUtils.clamp((y - 20) / 22 + slope * 0.6, 0, 1);
        tmp.copy(cForestFloor).lerp(cSlate, rockMix);
      } else {
        const patch = 0.5 + 0.5 * Math.sin(vx * 0.045 + vz * 0.038);
        tmp.copy(cMeadow).lerp(cForestFloor, patch * 0.65);
        if (slope > 0.25) {
          tmp.lerp(cGravel, (slope - 0.25) * 2.0);
        }
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const { map, bump } = this.createTerrainTexture(maxAnisotropy);
    const mat = new THREE.MeshStandardMaterial({
      map,
      bumpMap: bump,
      bumpScale: 0.35,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.03,
    });
    this.terrainMat = mat;

    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.group.add(terrain);
    this.disposables.push(geo, mat);
  }

  private buildAlpineLake(): void {
    const lakeGeo = new THREE.CircleGeometry(46, 36);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f1c26,
      roughness: 0.09,
      metalness: 0.78,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    const lake = new THREE.Mesh(lakeGeo, lakeMat);
    lake.position.set(-68, 2.55, 62);
    lake.receiveShadow = true;
    this.group.add(lake);
    this.disposables.push(lakeGeo, lakeMat);
  }

  private buildDistantMountainRanges(): void {
    const { map: rockTex, bump: rockBump } = this.createRockTexture(4);
    rockTex.repeat.set(1, 1);
    rockBump.repeat.set(1, 1);

    const mountainMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      bumpMap: rockBump,
      bumpScale: 0.9,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
    });
    this.mountainMat = mountainMat;
    this.disposables.push(mountainMat);

    const isCanyon = this.mapId === 'map_canyon';
    const isMidnight = this.mapId === 'map_midnight';

    const cValley = new THREE.Color(
      isCanyon ? 0x703923 : isMidnight ? 0x162119 : 0x2a3b26
    );
    const cScree = new THREE.Color(
      isCanyon ? 0x995234 : isMidnight ? 0x262e3a : 0x52565e
    );
    const cCliff = new THREE.Color(
      isCanyon ? 0x592619 : isMidnight ? 0x181d26 : 0x2d323b
    );
    const cStrata = new THREE.Color(
      isCanyon ? 0xc26e44 : isMidnight ? 0x3b4554 : 0x626770
    );
    const cSnow = new THREE.Color(
      isCanyon ? 0xd99a6c : isMidnight ? 0x8ea0b5 : 0xeef4fa
    );

    const cx = 88;
    const cz = 28;

    const buildMassifRing = (
      innerR: number,
      outerR: number,
      angularSegs: number,
      radialSegs: number,
      maxHeight: number,
      seedOffset: number
    ) => {
      const geo = new THREE.BufferGeometry();
      const verts: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let r = 0; r <= radialSegs; r++) {
        const rv = r / radialSegs;
        // Asymmetric steep alpine ridge profile: broader foothills inside, steep spine, taper back
        const ridgeEnvelope = Math.pow(Math.sin(rv * Math.PI), 0.78);
        const baseRad = THREE.MathUtils.lerp(innerR, outerR, rv);

        for (let a = 0; a <= angularSegs; a++) {
          const av = a / angularSegs;
          const theta = av * Math.PI * 2;
          const radialPerturb =
            (fbm2D(
              Math.cos(theta) * 2.2 + seedOffset,
              Math.sin(theta) * 2.2 + seedOffset,
              3
            ) -
              0.5) *
            38;
          const rad = baseRad + radialPerturb * ridgeEnvelope;
          const px = cx + Math.cos(theta) * rad;
          const pz = cz + Math.sin(theta) * rad;

          // Domain-warped 5-octave ridged multifractal + glacial erosion gullies
          const wx = px * 0.0046 + seedOffset;
          const wz = pz * 0.0046 + seedOffset * 1.7;
          const qx = (fbm2D(wx + 1.7, wz + 9.2, 3) - 0.5) * 1.45;
          const qz = (fbm2D(wx + 8.3, wz + 2.8, 3) - 0.5) * 1.45;

          const primaryRidge = ridged2D(wx + qx, wz + qz, 5);
          const detailSpurs = ridged2D(px * 0.011 + seedOffset, pz * 0.011, 4);
          const couloirs = fbm2D(px * 0.024 + 5.1, pz * 0.024 + 3.4, 3);

          const combined =
            Math.pow(primaryRidge, 1.08) * 0.64 +
            detailSpurs * 0.28 +
            couloirs * 0.08;

          let h = ridgeEnvelope * (maxHeight * (0.18 + combined * 0.96)) - 6.0;

          // Realistic Canyon sandstone mesa plateaus & terraced strata
          if (isCanyon && h > maxHeight * 0.36) {
            const plateau = maxHeight * 0.52;
            const step = Math.floor(h / 18) * 18 + (h % 18) * 0.35;
            h = THREE.MathUtils.lerp(h, Math.min(plateau, step), 0.55);
          }

          verts.push(px, h, pz);
          // World-space UV projection avoids radial stretching and keeps rock texture crisp everywhere
          uvs.push(px * 0.022, pz * 0.022);
        }
      }

      const rowStride = angularSegs + 1;
      for (let r = 0; r < radialSegs; r++) {
        for (let a = 0; a < angularSegs; a++) {
          const i0 = r * rowStride + a;
          const i1 = i0 + 1;
          const i2 = i0 + rowStride;
          const i3 = i2 + 1;
          indices.push(i0, i2, i1, i1, i2, i3);
        }
      }

      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      // Compute physically-grounded vertex colors from true surface normals, elevation, slope & strata
      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;
      const cols = new Float32Array(posAttr.count * 3);
      const tmp = new THREE.Color();

      for (let i = 0; i < posAttr.count; i++) {
        const px = posAttr.getX(i);
        const h = posAttr.getY(i);
        const pz = posAttr.getZ(i);
        const ny = normAttr.getY(i);
        const slope = 1 - Math.max(0, ny); // 0 = flat ledge, 1 = vertical cliff

        const hNorm = THREE.MathUtils.clamp(h / maxHeight, 0, 1);
        const strataNoise = fbm2D(px * 0.018, pz * 0.018, 2);
        const strataBand =
          0.5 + 0.5 * Math.sin(h * 0.38 + strataNoise * 4.5);

        // Start with rocky scree vs alpine forest valley floor
        if (hNorm < 0.24) {
          tmp.copy(cValley).lerp(cScree, THREE.MathUtils.clamp(hNorm / 0.24 + slope * 0.8, 0, 1));
        } else {
          tmp.copy(cScree).lerp(cStrata, strataBand * 0.48);
        }

        // Steep vertical rock faces expose darker fractured granite / sandstone cliff walls
        if (slope > 0.22) {
          const cliffMix = THREE.MathUtils.clamp((slope - 0.22) * 2.1, 0, 0.92);
          tmp.lerp(cCliff, cliffMix);
          if (isCanyon) {
            tmp.lerp(cStrata, strataBand * 0.42);
          }
        }

        // Physical snow accumulation: snow clings to high ledges & gullies, sheds off steep sheer cliffs
        if (!isCanyon && hNorm > 0.44) {
          const snowHeightFactor = THREE.MathUtils.smoothstep(
            hNorm + (strataNoise - 0.5) * 0.14,
            0.44,
            0.72
          );
          const slopeShed = 1 - THREE.MathUtils.smoothstep(slope, 0.26, 0.52);
          const snowMix = THREE.MathUtils.clamp(snowHeightFactor * slopeShed, 0, 0.96);
          tmp.lerp(cSnow, snowMix);
        } else if (isCanyon && hNorm > 0.65 && slope < 0.28) {
          tmp.lerp(cSnow, 0.45);
        }

        // Subtle valley crevice occlusion
        const ao = THREE.MathUtils.clamp(0.76 + hNorm * 0.28, 0.72, 1.04);
        tmp.multiplyScalar(ao);

        cols[i * 3] = tmp.r;
        cols[i * 3 + 1] = tmp.g;
        cols[i * 3 + 2] = tmp.b;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

      const mesh = new THREE.Mesh(geo, mountainMat);
      mesh.receiveShadow = false;
      this.group.add(mesh);
      this.disposables.push(geo);
    };

    buildMassifRing(235, 370, 96, 12, isCanyon ? 118 : 114, 1.4);
    buildMassifRing(335, 515, 112, 14, isCanyon ? 168 : 174, 4.9);
    buildMassifRing(465, 690, 96, 12, isCanyon ? 215 : 232, 9.3);
  }

  private buildRoadMesh(maxAnisotropy: number): void {
    const N = this.sampleCount;
    const halfW = this.roadHalfWidth;
    const shoulderW = this.roadHalfWidth + 1.9;

    const roadVerts: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const curbVerts: number[] = [];
    const curbColors: number[] = [];
    const curbIndices: number[] = [];

    for (let i = 0; i <= N; i++) {
      const s = this.samples[i % N];
      const vCoord = (i / N) * (this.totalLength / 14);
      const bankTan = Math.tan(s.bank);
      const leftY = s.y - bankTan * halfW + 0.04;
      const rightY = s.y + bankTan * halfW + 0.04;

      roadVerts.push(
        s.x - s.nx * halfW,
        leftY,
        s.z - s.nz * halfW,
        s.x + s.nx * halfW,
        rightY,
        s.z + s.nz * halfW
      );
      roadUvs.push(0, vCoord, 1, vCoord);

      const sLeftY = s.y - bankTan * shoulderW + 0.02;
      const sRightY = s.y + bankTan * shoulderW + 0.02;
      curbVerts.push(
        s.x - s.nx * shoulderW,
        sLeftY,
        s.z - s.nz * shoulderW,
        s.x - s.nx * halfW,
        leftY - 0.005,
        s.z - s.nz * halfW,
        s.x + s.nx * halfW,
        rightY - 0.005,
        s.z + s.nz * halfW,
        s.x + s.nx * shoulderW,
        sRightY,
        s.z + s.nz * shoulderW
      );

      const isSharpCurve = Math.abs(s.curvature) > 0.22;
      const stripe = i % 2 === 0;
      const r = isSharpCurve ? (stripe ? 0.62 : 0.72) : s.isBump ? 0.68 : 0.22;
      const g = isSharpCurve ? (stripe ? 0.12 : 0.74) : s.isBump ? 0.44 : 0.23;
      const b = isSharpCurve ? (stripe ? 0.12 : 0.76) : s.isBump ? 0.12 : 0.25;
      for (let k = 0; k < 4; k++) {
        curbColors.push(r, g, b);
      }

      if (i < N) {
        const b0 = i * 2;
        roadIndices.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2);
        const c0 = i * 4;
        curbIndices.push(c0, c0 + 1, c0 + 4, c0 + 1, c0 + 5, c0 + 4);
        curbIndices.push(c0 + 2, c0 + 3, c0 + 6, c0 + 3, c0 + 7, c0 + 6);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();

    const { map: roadTex, bump: roadBump } = this.createRoadTexture(maxAnisotropy);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      bumpMap: roadBump,
      bumpScale: 0.045,
      roughness: this.mapId === 'map_canyon' ? 0.78 : this.mapId === 'map_blizzard_ice' ? 0.34 : 0.56,
      metalness: this.mapId === 'map_blizzard_ice' ? 0.25 : 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.roadMat = roadMat;

    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);
    this.disposables.push(roadGeo, roadMat);

    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbVerts, 3));
    curbGeo.setAttribute('color', new THREE.Float32BufferAttribute(curbColors, 3));
    curbGeo.setIndex(curbIndices);
    curbGeo.computeVertexNormals();

    const curbMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.receiveShadow = true;
    this.group.add(curbMesh);
    this.disposables.push(curbGeo, curbMat);
  }

  public setRoadWetness(weather: WeatherType): void {
    if (!this.roadMat) return;
    if (weather === 'rain') {
      this.roadMat.roughness = 0.2;
      this.roadMat.metalness = 0.42;
      this.roadMat.color.setHex(0xb8c4d4);
    } else if (weather === 'snow') {
      this.roadMat.roughness = 0.28;
      this.roadMat.metalness = 0.22;
      this.roadMat.color.setHex(0xe2ecf8);
    } else {
      this.roadMat.roughness = this.mapId === 'map_canyon' ? 0.78 : 0.56;
      this.roadMat.metalness = 0.1;
      this.roadMat.color.setHex(0xffffff);
    }
    this.roadMat.needsUpdate = true;
  }

  private buildShortcutAndPenaltyStrips(): void {
    const N = this.sampleCount;
    if (this.shortcuts.length > 0) {
      const scMat = new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.45,
        roughness: 0.25,
        metalness: 0.3,
        transparent: true,
        opacity: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      this.disposables.push(scMat);

      for (const sc of this.shortcuts) {
        const iStart = Math.floor(sc.tStart * N);
        const iEnd = Math.ceil(sc.tEnd * N);
        const verts: number[] = [];
        const indices: number[] = [];
        let row = 0;
        for (let i = iStart; i <= iEnd; i++) {
          const s = this.samples[i % N];
          const bankTan = Math.tan(s.bank);
          const l1 = sc.latCenter - sc.halfWidth;
          const l2 = sc.latCenter + sc.halfWidth;
          verts.push(
            s.x + s.nx * l1,
            s.y + bankTan * l1 + 0.08,
            s.z + s.nz * l1,
            s.x + s.nx * l2,
            s.y + bankTan * l2 + 0.08,
            s.z + s.nz * l2
          );
          if (i < iEnd) {
            const b = row * 2;
            indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
          row++;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, scMat);
        this.group.add(mesh);
        this.disposables.push(geo);
      }
    }

    if (this.penaltyZones.length > 0) {
      const pzMat = new THREE.MeshStandardMaterial({
        color: 0x7c2d12,
        emissive: 0xdc2626,
        emissiveIntensity: 0.48,
        roughness: 0.92,
        metalness: 0.05,
        transparent: true,
        opacity: 0.88,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      this.disposables.push(pzMat);

      for (const pz of this.penaltyZones) {
        const iStart = Math.floor(pz.tStart * N);
        const iEnd = Math.ceil(pz.tEnd * N);
        const verts: number[] = [];
        const indices: number[] = [];
        let row = 0;
        for (let i = iStart; i <= iEnd; i++) {
          const s = this.samples[i % N];
          const bankTan = Math.tan(s.bank);
          const l1 = pz.latCenter - pz.halfWidth;
          const l2 = pz.latCenter + pz.halfWidth;
          verts.push(
            s.x + s.nx * l1,
            s.y + bankTan * l1 + 0.07,
            s.z + s.nz * l1,
            s.x + s.nx * l2,
            s.y + bankTan * l2 + 0.07,
            s.z + s.nz * l2
          );
          if (i < iEnd) {
            const b = row * 2;
            indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
          row++;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, pzMat);
        this.group.add(mesh);
        this.disposables.push(geo);
      }
    }
  }

  private buildStartGate(maxAnisotropy: number): void {
    const s = this.samples[35];
    const gate = new THREE.Group();
    gate.position.set(s.x, s.y, s.z);
    gate.rotation.y = Math.atan2(s.tx, s.tz);

    const span = this.roadHalfWidth * 2 + 2.8;
    const pillarH = 6.4;

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.88,
      roughness: 0.28,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: this.mapId === 'map_canyon' ? 0xea580c : 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.5,
      metalness: 0.4,
      roughness: 0.35,
    });
    const bannerTex = this.createBannerTexture(maxAnisotropy);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.42,
      metalness: 0.15,
    });

    const pillarGeo = new THREE.CylinderGeometry(0.24, 0.34, pillarH, 10);
    const baseGeo = new THREE.BoxGeometry(0.95, 0.6, 0.95);
    const beamGeo = new THREE.BoxGeometry(span + 0.8, 0.45, 0.55);
    const bannerGeo = new THREE.BoxGeometry(span - 0.6, 1.65, 0.18);

    const leftBase = new THREE.Mesh(baseGeo, accentMat);
    leftBase.position.set(-span / 2, 0.3, 0);
    leftBase.castShadow = true;
    gate.add(leftBase);

    const rightBase = new THREE.Mesh(baseGeo, accentMat);
    rightBase.position.set(span / 2, 0.3, 0);
    rightBase.castShadow = true;
    gate.add(rightBase);

    const leftPillar = new THREE.Mesh(pillarGeo, steelMat);
    leftPillar.position.set(-span / 2, pillarH / 2, 0);
    leftPillar.castShadow = true;
    gate.add(leftPillar);

    const rightPillar = new THREE.Mesh(pillarGeo, steelMat);
    rightPillar.position.set(span / 2, pillarH / 2, 0);
    rightPillar.castShadow = true;
    gate.add(rightPillar);

    const topBeam = new THREE.Mesh(beamGeo, steelMat);
    topBeam.position.set(0, pillarH, 0);
    topBeam.castShadow = true;
    gate.add(topBeam);

    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, pillarH - 0.95, 0);
    banner.castShadow = true;
    gate.add(banner);

    const lampGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xff4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.5,
    });
    for (const lx of [-2.4, -0.8, 0.8, 2.4]) {
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(lx, pillarH - 1.85, 0.15);
      gate.add(lamp);
    }

    const lineGeo = new THREE.PlaneGeometry(this.roadHalfWidth * 2, 1.4);
    lineGeo.rotateX(-Math.PI / 2);
    const finishStrip = new THREE.Mesh(lineGeo, bannerMat);
    finishStrip.position.set(0, 0.06, 0);
    gate.add(finishStrip);

    this.group.add(gate);
    this.disposables.push(
      pillarGeo,
      baseGeo,
      beamGeo,
      bannerGeo,
      lampGeo,
      lineGeo,
      steelMat,
      accentMat,
      bannerMat,
      lampMat
    );
  }

  private buildEzTreePrototype(
    presetName: keyof typeof TreePreset,
    seed: number,
    targetHeight: number,
    barkFallbackMap: THREE.Texture,
    maxAnisotropy: number
  ): {
    branchesGeo: THREE.BufferGeometry;
    leavesGeo: THREE.BufferGeometry;
    barkMat: THREE.MeshStandardMaterial;
    leafMat: THREE.MeshStandardMaterial;
  } {
    const opts = structuredClone(TreePreset[presetName]);
    opts.seed = seed;
    // Optimize branch/leaf density for mobile WebGL instancing while keeping rich organic silhouettes
    if (opts.type === 'evergreen') {
      opts.branch.children['0'] = Math.min(opts.branch.children['0'], 24);
      opts.leaves.count = Math.min(opts.leaves.count, 8);
      opts.leaves.size *= 1.65;
    } else {
      opts.branch.children['0'] = Math.min(opts.branch.children['0'], 5);
      opts.branch.children['1'] = Math.min(opts.branch.children['1'], 2);
      opts.branch.children['2'] = Math.min(opts.branch.children['2'], 1);
      opts.leaves.count = Math.min(opts.leaves.count, 10);
      opts.leaves.size *= 1.65;
    }

    const ezTree = new Tree();
    ezTree.loadFromJson(opts as unknown as typeof ezTree.options);

    const branchesGeo = ezTree.branchesMesh.geometry.clone();
    const leavesGeo = ezTree.leavesMesh.geometry.clone();

    branchesGeo.computeBoundingBox();
    leavesGeo.computeBoundingBox();
    const box = new THREE.Box3();
    if (branchesGeo.boundingBox) box.union(branchesGeo.boundingBox);
    if (leavesGeo.boundingBox) box.union(leavesGeo.boundingBox);

    const rawHeight = Math.max(0.1, box.max.y - box.min.y);
    const scale = targetHeight / rawHeight;
    const yOffset = -box.min.y * scale;

    branchesGeo.scale(scale, scale, scale);
    branchesGeo.translate(0, yOffset, 0);
    branchesGeo.computeBoundingSphere();

    leavesGeo.scale(scale, scale, scale);
    leavesGeo.translate(0, yOffset, 0);
    leavesGeo.computeBoundingSphere();

    const origBranchMat = ezTree.branchesMesh.material as THREE.MeshPhongMaterial;
    const origLeafMat = ezTree.leavesMesh.material as THREE.MeshPhongMaterial;

    if (origBranchMat.map) {
      origBranchMat.map.colorSpace = THREE.SRGBColorSpace;
      origBranchMat.map.anisotropy = maxAnisotropy;
    }
    if (origLeafMat.map) {
      origLeafMat.map.colorSpace = THREE.SRGBColorSpace;
      origLeafMat.map.anisotropy = maxAnisotropy;
    }

    const barkMat = new THREE.MeshStandardMaterial({
      map: origBranchMat.map ?? barkFallbackMap,
      normalMap: origBranchMat.normalMap ?? null,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.02,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      map: origLeafMat.map,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.02,
      dithering: false,
    });

    ezTree.branchesMesh.geometry.dispose();
    origBranchMat.dispose();
    ezTree.leavesMesh.geometry.dispose();
    origLeafMat.dispose();

    this.treeBarkMats.push(barkMat);
    this.disposables.push(branchesGeo, leavesGeo, barkMat, leafMat);
    return { branchesGeo, leavesGeo, barkMat, leafMat };
  }

  private buildRealisticTrees(maxAnisotropy: number): void {
    let seed =
      this.mapId === 'map_canyon'
        ? 14223
        : this.mapId === 'map_midnight'
          ? 99214
          : 88421;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    type TreePlacement = {
      x: number;
      y: number;
      z: number;
      scale: number;
      rotY: number;
      tiltX: number;
      tint: THREE.Color;
      isCollider: boolean;
    };

    const groupATransforms: TreePlacement[] = [];
    const groupBTransforms: TreePlacement[] = [];

    const stride =
      this.mapId === 'map_midnight' ? 5 : this.mapId === 'map_canyon' ? 9 : 6;
    for (let i = 0; i < this.sampleCount; i += stride) {
      const s = this.samples[i];
      if (i > 22 && i < 50) continue;

      const side = i % 2 === 0 ? 1 : -1;
      const nearTrack = rand() < (this.mapId === 'map_midnight' ? 0.55 : 0.36);
      const dist = nearTrack
        ? this.roadHalfWidth + 2.3 + rand() * 2.0
        : this.roadHalfWidth + 6.4 + rand() * 42.0;
      const tx = s.x + s.nx * side * dist;
      const tz = s.z + s.nz * side * dist;
      const check = this.getTrackInfoAt(tx, tz);
      if (Math.abs(check.lateralOffset) < this.roadHalfWidth + 2.1) continue;
      if (this.mapId === 'map_alpine' && Math.hypot(tx + 68, tz - 62) < 47)
        continue;

      const entry: TreePlacement = {
        x: tx,
        y: check.surfaceY,
        z: tz,
        scale:
          this.mapId === 'map_midnight'
            ? 0.95 + rand() * 0.62
            : 0.8 + rand() * 0.52,
        rotY: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.06,
        tint: new THREE.Color(),
        isCollider: Math.abs(check.lateralOffset) <= this.maxSafeOffset + 2.8,
      };

      if (this.mapId === 'map_canyon') {
        entry.tint.setHSL(
          0.14 + rand() * 0.08,
          0.26 + rand() * 0.14,
          0.56 + rand() * 0.22
        );
        groupBTransforms.push(entry);
      } else if (this.mapId === 'map_midnight' || rand() < 0.72) {
        entry.tint.setHSL(
          0.31 + (rand() - 0.5) * 0.04,
          0.18 + rand() * 0.14,
          this.mapId === 'map_midnight'
            ? 0.45 + rand() * 0.22
            : 0.68 + rand() * 0.26
        );
        groupATransforms.push(entry);
      } else {
        entry.tint.setHSL(
          0.24 + (rand() - 0.5) * 0.07,
          0.26 + rand() * 0.14,
          0.66 + rand() * 0.26
        );
        groupBTransforms.push(entry);
      }
    }

    const bgCount =
      this.mapId === 'map_canyon'
        ? 40
        : this.mapId === 'map_midnight'
          ? 100
          : 75;
    for (let k = 0; k < bgCount; k++) {
      const rx = -110 + rand() * 410;
      const rz = -260 + rand() * 560;
      const check = this.getTrackInfoAt(rx, rz);
      if (Math.abs(check.lateralOffset) < this.maxSafeOffset + 5.2) continue;
      if (this.mapId === 'map_alpine' && Math.hypot(rx + 68, rz - 62) < 48)
        continue;
      if (check.surfaceY > 42) continue;

      const entry: TreePlacement = {
        x: rx,
        y: check.surfaceY,
        z: rz,
        scale: 0.88 + rand() * 0.68,
        rotY: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.07,
        tint: new THREE.Color(),
        isCollider: false,
      };

      if (this.mapId === 'map_canyon') {
        entry.tint.setHSL(
          0.14 + rand() * 0.08,
          0.24 + rand() * 0.14,
          0.54 + rand() * 0.22
        );
        groupBTransforms.push(entry);
      } else if (this.mapId === 'map_midnight' || rand() < 0.74) {
        entry.tint.setHSL(
          0.31 + (rand() - 0.5) * 0.04,
          0.18 + rand() * 0.14,
          this.mapId === 'map_midnight'
            ? 0.48 + rand() * 0.2
            : 0.65 + rand() * 0.24
        );
        groupATransforms.push(entry);
      } else {
        entry.tint.setHSL(
          0.24 + (rand() - 0.5) * 0.08,
          0.24 + rand() * 0.16,
          0.62 + rand() * 0.24
        );
        groupBTransforms.push(entry);
      }
    }

    const { map: barkFallback } = this.createBarkTexture(maxAnisotropy);
    const dummy = new THREE.Object3D();

    const spawnInstancedTreeBatch = (
      transforms: TreePlacement[],
      presetName: keyof typeof TreePreset,
      protoSeed: number,
      targetHeight: number,
      colliderRadius: number
    ) => {
      if (transforms.length === 0) return;
      const proto = this.buildEzTreePrototype(
        presetName,
        protoSeed,
        targetHeight,
        barkFallback,
        maxAnisotropy
      );

      const barkInst = new THREE.InstancedMesh(
        proto.branchesGeo,
        proto.barkMat,
        transforms.length
      );
      const leafInst = new THREE.InstancedMesh(
        proto.leavesGeo,
        proto.leafMat,
        transforms.length
      );
      barkInst.castShadow = false;
      barkInst.receiveShadow = true;
      leafInst.castShadow = false;

      for (let i = 0; i < transforms.length; i++) {
        const tr = transforms[i];
        dummy.position.set(tr.x, tr.y - 0.2, tr.z);
        dummy.rotation.set(tr.tiltX, tr.rotY, 0);
        dummy.scale.setScalar(tr.scale);
        dummy.updateMatrix();

        barkInst.setMatrixAt(i, dummy.matrix);
        leafInst.setMatrixAt(i, dummy.matrix);
        leafInst.setColorAt(i, tr.tint);

        if (tr.isCollider) {
          this.addCollider({
            x: tr.x,
            y: tr.y,
            z: tr.z,
            radius: colliderRadius * tr.scale,
            kind: 'tree',
          });
        }
      }

      barkInst.instanceMatrix.needsUpdate = true;
      leafInst.instanceMatrix.needsUpdate = true;
      if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
      barkInst.computeBoundingSphere();
      leafInst.computeBoundingSphere();
      this.group.add(barkInst, leafInst);
    };

    spawnInstancedTreeBatch(
      groupATransforms,
      'Pine Large',
      this.mapId === 'map_midnight' ? 77412 : 44166,
      11.2,
      0.62
    );
    spawnInstancedTreeBatch(
      groupBTransforms,
      this.mapId === 'map_canyon' ? 'Ash Medium' : 'Oak Medium',
      this.mapId === 'map_canyon' ? 36330 : 35729,
      9.4,
      0.64
    );
  }

  private buildCraggyRocks(maxAnisotropy: number): void {
    let seed = this.mapId === 'map_canyon' ? 55412 : 19283;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const rockGeo = new THREE.IcosahedronGeometry(1.0, 2);
    const rPos = rockGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const vx = rPos.getX(i);
      const vy = rPos.getY(i);
      const vz = rPos.getZ(i);
      const crag =
        0.74 +
        0.28 * Math.sin(vx * 3.9 + vz * 2.8) +
        0.18 * Math.cos(vy * 4.5 - vx * 2.3) +
        0.08 * Math.sin(vx * 8.2 + vy * 7.1);
      rPos.setXYZ(i, vx * crag, vy * crag * 0.72, vz * crag);
    }
    rockGeo.computeVertexNormals();

    const { map: rockMap, bump: rockBump } = this.createRockTexture(maxAnisotropy);
    const rockMat = new THREE.MeshStandardMaterial({
      map: rockMap,
      bumpMap: rockBump,
      bumpScale: 0.1,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.05,
    });
    this.rockMat = rockMat;

    const rockData: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rotY: number;
      rotX: number;
      tint: THREE.Color;
      isCollider: boolean;
    }> = [];

    const stride = this.mapId === 'map_canyon' ? 4 : 6;
    for (let i = 14; i < this.sampleCount; i += stride) {
      if (i > 22 && i < 48) continue;
      const s = this.samples[i];
      const side = i % 2 === 0 ? -1 : 1;
      const nearEdge = rand() < 0.46;
      const dist = nearEdge
        ? this.roadHalfWidth + 1.9 + rand() * 1.9
        : this.roadHalfWidth + 5.2 + rand() * 25.0;
      const rx = s.x + s.nx * side * dist;
      const rz = s.z + s.nz * side * dist;
      const check = this.getTrackInfoAt(rx, rz);
      if (Math.abs(check.lateralOffset) < this.roadHalfWidth + 1.8) continue;

      const baseScale = nearEdge ? 0.8 + rand() * 0.65 : 1.2 + rand() * 2.2;
      const tint = new THREE.Color().setHSL(
        this.mapId === 'map_canyon' ? 0.04 + rand() * 0.04 : 0.08 + rand() * 0.04,
        this.mapId === 'map_canyon' ? 0.35 + rand() * 0.15 : 0.05 + rand() * 0.06,
        0.38 + rand() * 0.2
      );
      rockData.push({
        x: rx,
        y: check.surfaceY,
        z: rz,
        sx: baseScale * (0.85 + rand() * 0.42),
        sy: baseScale * (0.7 + rand() * 0.55),
        sz: baseScale * (0.85 + rand() * 0.42),
        rotY: rand() * Math.PI * 2,
        rotX: (rand() - 0.5) * 0.35,
        tint,
        isCollider: Math.abs(check.lateralOffset) <= this.maxSafeOffset + 2.5,
      });
    }

    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockData.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockData.length; i++) {
      const rk = rockData[i];
      dummy.position.set(rk.x, rk.y + rk.sy * 0.26, rk.z);
      dummy.rotation.set(rk.rotX, rk.rotY, 0);
      dummy.scale.set(rk.sx, rk.sy, rk.sz);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
      rockInst.setColorAt(i, rk.tint);

      if (rk.isCollider) {
        this.addCollider({
          x: rk.x,
          y: rk.y,
          z: rk.z,
          radius: Math.max(rk.sx, rk.sz) * 0.7,
          kind: 'rock',
        });
      }
    }

    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();

    this.group.add(rockInst);
    this.disposables.push(rockGeo, rockMat);
  }

  private buildChicaneJerseyBarriers(): void {
    const placements: Array<{ sampleIdx: number; lateral: number }> =
      this.mapId === 'map_alpine'
        ? [
            { sampleIdx: 95, lateral: 4.1 },
            { sampleIdx: 180, lateral: -4.1 },
            { sampleIdx: 300, lateral: 4.0 },
            { sampleIdx: 420, lateral: -4.1 },
            { sampleIdx: 530, lateral: 4.0 },
            { sampleIdx: 650, lateral: -4.0 },
          ]
        : [
            { sampleIdx: 90, lateral: 3.4 },
            { sampleIdx: 150, lateral: -3.3 },
            { sampleIdx: 225, lateral: 3.5 },
            { sampleIdx: 310, lateral: -3.4 },
            { sampleIdx: 390, lateral: 3.3 },
            { sampleIdx: 475, lateral: -3.4 },
            { sampleIdx: 560, lateral: 3.5 },
            { sampleIdx: 645, lateral: -3.3 },
            { sampleIdx: 705, lateral: 3.2 },
          ];

    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x3b4048,
      roughness: 0.9,
      metalness: 0.06,
    });
    const hazardStripMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.48,
      metalness: 0.15,
    });
    const rubberTireMat = new THREE.MeshStandardMaterial({
      color: 0x16181d,
      roughness: 0.92,
      metalness: 0.04,
    });

    const baseGeo = new THREE.BoxGeometry(2.15, 0.34, 0.56);
    const upperWallGeo = new THREE.BoxGeometry(2.1, 0.42, 0.28);
    const stripGeo = new THREE.BoxGeometry(2.04, 0.1, 0.3);
    const tireGeo = new THREE.TorusGeometry(0.28, 0.11, 10, 16);
    tireGeo.rotateX(Math.PI / 2);

    this.disposables.push(
      concreteMat,
      hazardStripMat,
      rubberTireMat,
      baseGeo,
      upperWallGeo,
      stripGeo,
      tireGeo
    );

    for (const p of placements) {
      const s = this.samples[p.sampleIdx];
      const bx = s.x + s.nx * p.lateral;
      const bz = s.z + s.nz * p.lateral;
      const by = this.groundHeightAt(bx, bz);

      const barrier = new THREE.Group();
      barrier.position.set(bx, by, bz);
      barrier.rotation.y = Math.atan2(s.tx, s.tz);

      const base = new THREE.Mesh(baseGeo, concreteMat);
      base.position.y = 0.17;
      base.castShadow = true;
      base.receiveShadow = true;
      barrier.add(base);

      const upper = new THREE.Mesh(upperWallGeo, concreteMat);
      upper.position.y = 0.55;
      upper.castShadow = true;
      barrier.add(upper);

      const strip = new THREE.Mesh(stripGeo, hazardStripMat);
      strip.position.y = 0.62;
      barrier.add(strip);

      // Flanking black rubber end-cushion tires
      for (const side of [-1, 1]) {
        for (let row = 0; row < 2; row++) {
          const tire = new THREE.Mesh(tireGeo, rubberTireMat);
          tire.position.set(side * 1.24, 0.12 + row * 0.22, 0);
          tire.castShadow = true;
          barrier.add(tire);
        }
      }

      this.group.add(barrier);
      this.addCollider({
        x: bx,
        y: by,
        z: bz,
        radius: 0.94,
        kind: 'barrier',
      });
    }
  }

  /** Continuous galvanized steel Armco guardrails & I-beam posts along straights and outer curves */
  private buildTrackGuardrails(): void {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x7c8798,
      roughness: 0.34,
      metalness: 0.84,
      side: THREE.DoubleSide,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x333b48,
      roughness: 0.5,
      metalness: 0.78,
    });
    const postGeo = new THREE.BoxGeometry(0.11, 0.92, 0.13);
    this.disposables.push(railMat, postMat, postGeo);

    const postMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    const N = this.sampleCount;
    const guardOffset = this.roadHalfWidth + 2.05;

    // Build continuous steel rails along pit/start straight (samples 0..60 & 720..759)
    // and outer bend arcs where curvature is strong
    const buildRailStrip = (indices: number[], side: number) => {
      if (indices.length < 2) return;
      const verts: number[] = [];
      const norms: number[] = [];
      const uvs: number[] = [];
      const idxs: number[] = [];

      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k] % N;
        const s = this.samples[idx];
        const px = s.x + s.nx * side * guardOffset;
        const pz = s.z + s.nz * side * guardOffset;
        const py = this.groundHeightAt(px, pz);

        // Two vertical heights for W-beam profile ribbon (0.44m to 0.82m)
        verts.push(px, py + 0.44, pz);
        verts.push(px, py + 0.82, pz);
        norms.push(-s.nx * side, 0, -s.nz * side);
        norms.push(-s.nx * side, 0, -s.nz * side);
        uvs.push(k, 0, k, 1);

        if (k < indices.length - 1) {
          const b = k * 2;
          idxs.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }

        if (k % 2 === 0) {
          dummy.position.set(px, py + 0.45, pz);
          dummy.rotation.set(0, Math.atan2(s.tx, s.tz), 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          postMatrices.push(dummy.matrix.clone());
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idxs);
      const mesh = new THREE.Mesh(geo, railMat);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.disposables.push(geo);
    };

    // Start/Finish straight guardrails on both sides
    const straightIndices: number[] = [];
    for (let i = 720; i < N; i += 2) straightIndices.push(i);
    for (let i = 0; i <= 64; i += 2) straightIndices.push(i);
    buildRailStrip(straightIndices, 1);
    buildRailStrip(straightIndices, -1);

    // Outer curve guardrails detected automatically from curvature
    let currSide = 0;
    let currRun: number[] = [];
    for (let i = 66; i < 718; i += 2) {
      const s = this.samples[i];
      const sharp = Math.abs(s.curvature) > 0.18;
      const side = s.curvature > 0 ? -1 : 1;
      if (sharp && (currSide === 0 || currSide === side)) {
        currSide = side;
        currRun.push(i);
      } else {
        if (currRun.length >= 4) {
          buildRailStrip(currRun, currSide);
        }
        currRun = sharp ? [i] : [];
        currSide = sharp ? side : 0;
      }
    }
    if (currRun.length >= 4) {
      buildRailStrip(currRun, currSide);
    }

    if (postMatrices.length > 0) {
      const postInst = new THREE.InstancedMesh(
        postGeo,
        postMat,
        postMatrices.length
      );
      postInst.castShadow = false;
      postInst.receiveShadow = true;
      for (let i = 0; i < postMatrices.length; i++) {
        postInst.setMatrixAt(i, postMatrices[i]);
      }
      postInst.instanceMatrix.needsUpdate = true;
      postInst.computeBoundingSphere();
      this.group.add(postInst);
    }
  }

  /** Stacked vulcanized rubber tire barriers along high-speed outside corners */
  private buildTireBarriers(): void {
    const tireGeo = new THREE.TorusGeometry(0.36, 0.16, 10, 18);
    tireGeo.rotateX(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.04,
    });
    this.disposables.push(tireGeo, tireMat);

    const transforms: Array<{ matrix: THREE.Matrix4; color: number }> = [];
    const dummy = new THREE.Object3D();

    for (let i = 70; i < 710; i += 6) {
      const s = this.samples[i];
      if (Math.abs(s.curvature) < 0.25) continue;
      const outsideSide = s.curvature > 0 ? -1 : 1;
      const lat = outsideSide * (this.roadHalfWidth + 2.55);

      for (let stack = 0; stack < 2; stack++) {
        const sx = s.x + s.nx * lat + s.tx * (stack - 0.5) * 0.85;
        const sz = s.z + s.nz * lat + s.tz * (stack - 0.5) * 0.85;
        const sy = this.groundHeightAt(sx, sz);

        for (let row = 0; row < 3; row++) {
          dummy.position.set(sx, sy + 0.16 + row * 0.3, sz);
          dummy.rotation.set(0, stack * 0.6 + row * 0.4, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();

          // Mostly matte vulcanized black rubber with subtle dark red safety cap
          const col =
            row === 2 && (i + stack) % 4 === 0 ? 0x7f1d1d : 0x16181e;
          transforms.push({ matrix: dummy.matrix.clone(), color: col });
        }
      }
    }

    if (transforms.length === 0) return;

    const tireInst = new THREE.InstancedMesh(tireGeo, tireMat, transforms.length);
    tireInst.castShadow = false;
    tireInst.receiveShadow = true;
    const c = new THREE.Color();
    for (let i = 0; i < transforms.length; i++) {
      tireInst.setMatrixAt(i, transforms[i].matrix);
      c.setHex(transforms[i].color);
      tireInst.setColorAt(i, c);
    }
    tireInst.instanceMatrix.needsUpdate = true;
    if (tireInst.instanceColor) tireInst.instanceColor.needsUpdate = true;
    tireInst.computeBoundingSphere();
    this.group.add(tireInst);
  }

  private createRacingBoardTexture(
    label: string,
    accentHex: string,
    maxAnisotropy: number
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#0c0f15';
    ctx.fillRect(0, 0, 512, 128);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 14, 128);
    ctx.fillRect(498, 0, 14, 128);
    ctx.fillRect(0, 114, 512, 14);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 10, 472, 96);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 46px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 58);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    this.disposables.push(tex);
    return tex;
  }

  /** Dark professional trackside racing sponsor & sector boards */
  private buildTracksideRacingBoards(maxAnisotropy: number): void {
    const labels = [
      { text: 'APEX MOTORSPORT', accent: '#b91c1c' },
      { text: 'CARBON PRO SPEC', accent: '#475569' },
      { text: 'TRACK TELEMETRY', accent: '#d97706' },
      { text: 'BRAKE ZONE // GP', accent: '#dc2626' },
    ];

    const boardGeo = new THREE.BoxGeometry(5.2, 1.35, 0.14);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1e242d,
      roughness: 0.45,
      metalness: 0.78,
    });
    const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.8, 8);

    const faceMats = labels.map(
      (l) =>
        new THREE.MeshStandardMaterial({
          map: this.createRacingBoardTexture(l.text, l.accent, maxAnisotropy),
          roughness: 0.42,
          metalness: 0.16,
        })
    );

    this.disposables.push(boardGeo, frameMat, postGeo, ...faceMats);

    const boardSpots = [
      { idx: 48, side: 1 },
      { idx: 48, side: -1 },
      { idx: 120, side: 1 },
      { idx: 210, side: -1 },
      { idx: 330, side: 1 },
      { idx: 455, side: -1 },
      { idx: 585, side: 1 },
      { idx: 695, side: -1 },
    ];

    boardSpots.forEach((spot, i) => {
      const s = this.samples[spot.idx % this.sampleCount];
      const lat = spot.side * (this.roadHalfWidth + 3.4);
      const bx = s.x + s.nx * lat;
      const bz = s.z + s.nz * lat;
      const by = this.groundHeightAt(bx, bz);

      const boardGroup = new THREE.Group();
      boardGroup.position.set(bx, by, bz);
      boardGroup.rotation.y =
        Math.atan2(s.tx, s.tz) + (spot.side > 0 ? -Math.PI / 2 : Math.PI / 2);

      for (const px of [-1.9, 1.9]) {
        const post = new THREE.Mesh(postGeo, frameMat);
        post.position.set(px, 0.9, 0);
        post.castShadow = false;
        boardGroup.add(post);
      }

      const panel = new THREE.Mesh(boardGeo, faceMats[i % faceMats.length]);
      panel.position.y = 1.25;
      panel.castShadow = false;
      panel.receiveShadow = true;
      boardGroup.add(panel);

      this.group.add(boardGroup);
    });
  }

  /** Tall dark steel motorsport floodlight poles & LED arrays along start straight and sectors */
  private buildTrackFloodlights(): void {
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x252b34,
      roughness: 0.42,
      metalness: 0.85,
    });
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x11151c,
      roughness: 0.38,
      metalness: 0.8,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xdbeafe,
      emissiveIntensity: this.mapId === 'map_midnight' ? 3.2 : 1.4,
      roughness: 0.2,
    });

    const mastGeo = new THREE.CylinderGeometry(0.09, 0.14, 7.6, 10);
    const armGeo = new THREE.BoxGeometry(2.4, 0.12, 0.12);
    const headGeo = new THREE.BoxGeometry(0.95, 0.28, 0.45);
    const ledGeo = new THREE.PlaneGeometry(0.84, 0.36);
    ledGeo.rotateX(Math.PI / 2);

    this.disposables.push(
      poleMat,
      housingMat,
      ledMat,
      mastGeo,
      armGeo,
      headGeo,
      ledGeo
    );

    const lightSpots: Array<{ idx: number; side: number }> = [
      { idx: 12, side: 1 },
      { idx: 12, side: -1 },
      { idx: 56, side: 1 },
      { idx: 56, side: -1 },
    ];

    const step = this.mapId === 'map_midnight' ? 42 : 76;
    for (let i = 100; i < 710; i += step) {
      lightSpots.push({ idx: i, side: i % 2 === 0 ? 1 : -1 });
    }

    for (const spot of lightSpots) {
      const s = this.samples[spot.idx % this.sampleCount];
      const lat = spot.side * (this.roadHalfWidth + 3.2);
      const lx = s.x + s.nx * lat;
      const lz = s.z + s.nz * lat;
      const ly = this.groundHeightAt(lx, lz);

      const pole = new THREE.Group();
      pole.position.set(lx, ly, lz);
      // Point arm toward track centerline
      pole.rotation.y = Math.atan2(-s.nx * spot.side, -s.nz * spot.side) - Math.PI / 2;

      const mast = new THREE.Mesh(mastGeo, poleMat);
      mast.position.y = 3.8;
      mast.castShadow = false;
      pole.add(mast);

      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(1.1, 7.5, 0);
      arm.rotation.z = 0.12;
      arm.castShadow = false;
      pole.add(arm);

      const head = new THREE.Mesh(headGeo, housingMat);
      head.position.set(2.15, 7.62, 0);
      head.rotation.z = -0.35;
      pole.add(head);

      const led = new THREE.Mesh(ledGeo, ledMat);
      led.position.set(2.1, 7.47, 0);
      led.rotation.z = -0.35;
      pole.add(led);

      this.group.add(pole);
    }
  }

  private buildCliffGuardrailsAndBeacons(maxAnisotropy: number): void {
    const chevronTex = this.createChevronTexture(maxAnisotropy);
    const signGeo = new THREE.BoxGeometry(2.2, 0.95, 0.1);
    const postGeo = new THREE.CylinderGeometry(0.055, 0.055, 2.1, 8);

    const signMat = new THREE.MeshStandardMaterial({
      map: chevronTex,
      roughness: 0.42,
      metalness: 0.15,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x333b48,
      roughness: 0.45,
      metalness: 0.8,
    });

    const step = this.mapId === 'map_midnight' ? 18 : 24;
    for (let i = 0; i < this.sampleCount; i += step) {
      const s = this.samples[i];
      if (this.mapId !== 'map_midnight' && Math.abs(s.curvature) < 0.22) continue;
      const outsideSide = s.curvature > 0 ? -1 : 1;
      const sx = s.x + s.nx * outsideSide * (this.roadHalfWidth + 2.6);
      const sz = s.z + s.nz * outsideSide * (this.roadHalfWidth + 2.6);
      const sy = this.groundHeightAt(sx, sz);

      const signGroup = new THREE.Group();
      signGroup.position.set(sx, sy, sz);
      signGroup.rotation.y = Math.atan2(-s.tx, -s.tz);

      const post = new THREE.Mesh(postGeo, postMat);
      post.position.y = 1.05;
      post.castShadow = false;
      const board = new THREE.Mesh(signGeo, signMat);
      board.position.y = 1.95;
      board.castShadow = false;

      signGroup.add(post, board);
      this.group.add(signGroup);
    }

    this.disposables.push(signGeo, postGeo, signMat, postMat);
  }

  /** Architectural covered motorsport grandstands flanking the Start/Finish straight */
  private buildStartGrandstands(): void {
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x262b34,
      roughness: 0.88,
      metalness: 0.08,
    });
    const tierDeckMat = new THREE.MeshStandardMaterial({
      color: 0x171b22,
      roughness: 0.72,
      metalness: 0.15,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x11151d,
      roughness: 0.35,
      metalness: 0.85,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x1e2430,
      roughness: 0.48,
      metalness: 0.42,
    });
    const trimAccentMat = new THREE.MeshStandardMaterial({
      color: this.mapId === 'map_canyon' ? 0xd97706 : this.mapId === 'map_midnight' ? 0x0ea5e9 : 0xb91c1c,
      roughness: 0.4,
      metalness: 0.35,
    });
    const lightStripMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: this.mapId === 'map_midnight' ? 0xbae6fd : 0xfde68a,
      emissiveIntensity: this.mapId === 'map_midnight' ? 2.4 : 1.0,
      roughness: 0.2,
    });

    const standLength = 26;
    const baseWallGeo = new THREE.BoxGeometry(1.1, 1.4, standLength);
    const tierGeo = new THREE.BoxGeometry(1.25, 0.55, standLength - 0.6);
    const endWallGeo = new THREE.BoxGeometry(6.8, 4.4, 0.45);
    const backPillarGeo = new THREE.BoxGeometry(0.32, 6.4, 0.32);
    const roofGeo = new THREE.BoxGeometry(7.8, 0.26, standLength + 1.2);
    const fasciaGeo = new THREE.BoxGeometry(0.18, 0.52, standLength + 1.2);
    const lightStripGeo = new THREE.BoxGeometry(0.14, 0.1, standLength);

    this.disposables.push(
      concreteMat,
      tierDeckMat,
      steelMat,
      canopyMat,
      trimAccentMat,
      lightStripMat,
      baseWallGeo,
      tierGeo,
      endWallGeo,
      backPillarGeo,
      roofGeo,
      fasciaGeo,
      lightStripGeo
    );

    // Place grandstands along the Start/Finish straight (centered near sample 35)
    for (const side of [-1, 1]) {
      const s = this.samples[35];
      const lat = side * (this.roadHalfWidth + 8.6);
      const gx = s.x + s.nx * lat;
      const gz = s.z + s.nz * lat;
      const gy = this.groundHeightAt(gx, gz);

      const stand = new THREE.Group();
      stand.position.set(gx, gy - 0.25, gz);
      // Local +X points away from road; local -X faces the track
      stand.rotation.y = Math.atan2(s.tx, s.tz) + (side > 0 ? 0 : Math.PI);

      // Front retaining plinth
      const plinth = new THREE.Mesh(baseWallGeo, concreteMat);
      plinth.position.set(-2.5, 0.7, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      stand.add(plinth);

      // 5 tiered seating decks rising away from track
      for (let t = 0; t < 5; t++) {
        const tier = new THREE.Mesh(tierGeo, t % 2 === 0 ? tierDeckMat : concreteMat);
        tier.position.set(-1.5 + t * 1.12, 1.15 + t * 0.62, 0);
        tier.castShadow = true;
        tier.receiveShadow = true;
        stand.add(tier);
      }

      // Retaining side walls
      for (const zEnd of [-standLength / 2, standLength / 2]) {
        const wall = new THREE.Mesh(endWallGeo, concreteMat);
        wall.position.set(0.7, 2.2, zEnd);
        wall.castShadow = true;
        wall.receiveShadow = true;
        stand.add(wall);
      }

      // Rear steel structural columns
      for (let p = -2; p <= 2; p++) {
        const pillar = new THREE.Mesh(backPillarGeo, steelMat);
        pillar.position.set(3.45, 3.2, p * (standLength / 4.4));
        pillar.castShadow = true;
        stand.add(pillar);
      }

      // Cantilevered stadium canopy roof
      const roof = new THREE.Mesh(roofGeo, canopyMat);
      roof.position.set(0.35, 6.45, 0);
      roof.rotation.z = 0.14;
      roof.castShadow = true;
      roof.receiveShadow = true;
      stand.add(roof);

      // Front fascia accent & architectural under-canopy light strip
      const fascia = new THREE.Mesh(fasciaGeo, trimAccentMat);
      fascia.position.set(-3.45, 5.95, 0);
      stand.add(fascia);

      const strip = new THREE.Mesh(lightStripGeo, lightStripMat);
      strip.position.set(-3.2, 5.82, 0);
      stand.add(strip);

      this.group.add(stand);
      this.crowdZones.push({ x: gx, z: gz });
    }
  }

  private createRacingFlagTexture(
    kind: 'checkered' | 'red' | 'blue' | 'emerald',
    maxAnisotropy: number
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 160;
    const ctx = c.getContext('2d')!;

    if (kind === 'checkered') {
      const sq = 32;
      for (let y = 0; y < 160; y += sq) {
        for (let x = 0; x < 256; x += sq) {
          ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#f8fafc' : '#0f172a';
          ctx.fillRect(x, y, sq, sq);
        }
      }
    } else {
      const bg =
        kind === 'red' ? '#dc2626' : kind === 'blue' ? '#0284c7' : '#16a34a';
      const stripe = kind === 'blue' ? '#facc15' : '#f8fafc';
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 160);
      ctx.fillStyle = stripe;
      ctx.fillRect(0, 56, 256, 48);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 74, 256, 12);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    this.disposables.push(tex);
    return tex;
  }

  private buildTracksideFlags(maxAnisotropy: number): void {
    const poleGeo = new THREE.CylinderGeometry(0.025, 0.032, 3.0, 8);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      metalness: 0.88,
      roughness: 0.22,
    });
    const flagGeo = new THREE.PlaneGeometry(1.35, 0.85, 10, 4);
    flagGeo.translate(0.675, 0, 0);

    const kinds: Array<'checkered' | 'red' | 'blue' | 'emerald'> = [
      'checkered',
      'red',
      'blue',
      'emerald',
    ];
    const flagMats = kinds.map((k, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        map: this.createRacingFlagTexture(k, maxAnisotropy),
        side: THREE.DoubleSide,
        roughness: 0.62,
        metalness: 0.05,
      });
      const phaseOffset = idx * 1.45;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uFlagTime = this.flagTimeUniform;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>\nuniform float uFlagTime;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float flutterWeight = clamp(position.x / 1.35, 0.0, 1.0);
            transformed.z += sin(position.x * 5.2 - uFlagTime * 6.8 + ${phaseOffset.toFixed(2)}) * flutterWeight * 0.22;
            transformed.y += cos(position.x * 3.4 - uFlagTime * 5.1 + ${phaseOffset.toFixed(2)}) * flutterWeight * 0.05;`
          );
      };
      return mat;
    });

    this.disposables.push(poleGeo, poleMat, flagGeo, ...flagMats);

    const flagSpots: Array<{ idx: number; side: number; kind: number }> = [
      { idx: 33, side: 1, kind: 0 },
      { idx: 33, side: -1, kind: 0 },
      { idx: 37, side: 1, kind: 1 },
      { idx: 37, side: -1, kind: 2 },
      { idx: 120, side: 1, kind: 3 },
      { idx: 205, side: -1, kind: 1 },
      { idx: 325, side: 1, kind: 2 },
      { idx: 455, side: -1, kind: 3 },
      { idx: 585, side: 1, kind: 1 },
      { idx: 685, side: -1, kind: 0 },
    ];

    for (const spot of flagSpots) {
      const s = this.samples[spot.idx % this.sampleCount];
      const lat = spot.side * (this.roadHalfWidth + 3.1);
      const fx = s.x + s.nx * lat;
      const fz = s.z + s.nz * lat;
      const fy = this.groundHeightAt(fx, fz);

      const g = new THREE.Group();
      g.position.set(fx, fy, fz);
      g.rotation.y = Math.atan2(s.tx, s.tz) + (spot.side > 0 ? 0.35 : -0.35);

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 1.5;
      pole.castShadow = false;
      g.add(pole);

      const cloth = new THREE.Mesh(flagGeo, flagMats[spot.kind % flagMats.length]);
      cloth.position.y = 2.52;
      cloth.castShadow = false;
      g.add(cloth);

      this.group.add(g);
      this.crowdZones.push({ x: fx, z: fz });
    }
  }

  private mountRealSpectatorCrowds(bundle: ExternalAssetsBundle): void {
    const protos = buildRealSpectatorPrototypes(bundle, this.flagTimeUniform);
    const available = [
      { proto: protos.cheerWoman, hasFlag: false },
      { proto: protos.cheerMan, hasFlag: false },
      { proto: protos.flagWoman, hasFlag: true },
    ].filter((e): e is { proto: NonNullable<typeof e.proto>; hasFlag: boolean } =>
      Boolean(e.proto)
    );
    if (available.length === 0) return;

    let seed = this.mapId === 'map_canyon' ? 31337 : 80421;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const jacketPalette = [
      0xdc2626, 0x0284c7, 0x16a34a, 0xf59e0b, 0xf8fafc, 0xea580c,
      0x2563eb, 0xfacc15, 0x0d9488, 0xe11d48, 0x475569, 0x7c3aed,
    ];

    type CrowdSlot = {
      batchIdx: number;
      x: number;
      y: number;
      z: number;
      yaw: number;
      scale: number;
      colorHex: number;
      hasFlag: boolean;
    };

    const slots: CrowdSlot[] = [];

    // 1. Spectators filling the Start/Finish Grandstands (balanced density for 60fps mobile)
    for (const side of [-1, 1]) {
      const s = this.samples[35];
      for (let tier = 0; tier < 4; tier++) {
        const lat = side * (this.roadHalfWidth + 6.9 + tier * 1.12);
        const tierWorldY =
          this.groundHeightAt(s.x + s.nx * (side * (this.roadHalfWidth + 8.6)), s.z + s.nz * (side * (this.roadHalfWidth + 8.6))) +
          1.15 +
          tier * 0.62;
        for (let along = -10.5; along <= 10.5; along += 2.55) {
          if (rand() < 0.18) continue;
          const sx = s.x + s.nx * lat + s.tx * (along + (rand() - 0.5) * 0.45);
          const sz = s.z + s.nz * lat + s.tz * (along + (rand() - 0.5) * 0.45);
          const batchIdx = Math.floor(rand() * available.length);
          slots.push({
            batchIdx,
            x: sx,
            y: tierWorldY,
            z: sz,
            yaw: Math.atan2(s.x - sx, s.z - sz) + (rand() - 0.5) * 0.28,
            scale: 0.94 + rand() * 0.14,
            colorHex: jacketPalette[Math.floor(rand() * jacketPalette.length)],
            hasFlag: available[batchIdx].hasFlag && tier >= 2 && rand() < 0.4,
          });
        }
      }
    }

    // 2. Trackside Fan Clusters & Flag Marshals behind safety barriers at scenic corners
    const fanSampleSpots = [62, 122, 206, 326, 456, 586, 686];
    for (const sampleIdx of fanSampleSpots) {
      const s = this.samples[sampleIdx % this.sampleCount];
      const side = sampleIdx % 2 === 0 ? 1 : -1;
      for (let k = 0; k < 3; k++) {
        const lat = side * (this.roadHalfWidth + 2.85 + rand() * 1.4);
        const along = (k - 1) * 1.9 + (rand() - 0.5) * 0.45;
        const sx = s.x + s.nx * lat + s.tx * along;
        const sz = s.z + s.nz * lat + s.tz * along;
        const sy = this.groundHeightAt(sx, sz);
        const batchIdx = k === 1 ? available.length - 1 : Math.floor(rand() * available.length);
        slots.push({
          batchIdx,
          x: sx,
          y: sy,
          z: sz,
          yaw: Math.atan2(s.x - sx, s.z - sz) + (rand() - 0.5) * 0.3,
          scale: 0.96 + rand() * 0.12,
          colorHex: jacketPalette[Math.floor(rand() * jacketPalette.length)],
          hasFlag: available[batchIdx].hasFlag,
        });
      }
    }

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    // Handheld fluttering spectator flags for flag-waving spectators
    const handheldFlagSlots = slots.filter((sl) => sl.hasFlag);
    let handheldPoleInst: THREE.InstancedMesh | null = null;
    let handheldClothInst: THREE.InstancedMesh | null = null;
    if (handheldFlagSlots.length > 0) {
      const hpGeo = new THREE.CylinderGeometry(0.015, 0.018, 1.45, 6);
      hpGeo.translate(0, 0.72, 0);
      const hpMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.75,
        roughness: 0.25,
      });
      const hcGeo = new THREE.PlaneGeometry(0.78, 0.52, 6, 2);
      hcGeo.translate(0.39, 1.18, 0);
      const hcMat = new THREE.MeshStandardMaterial({
        map: this.createRacingFlagTexture('checkered', 4),
        side: THREE.DoubleSide,
        roughness: 0.65,
      });
      hcMat.onBeforeCompile = (shader) => {
        shader.uniforms.uFlagTime = this.flagTimeUniform;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>\nuniform float uFlagTime;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float w = clamp(position.x / 0.78, 0.0, 1.0);
            transformed.z += sin(position.x * 7.0 - uFlagTime * 8.0) * w * 0.15;`
          );
      };
      handheldPoleInst = new THREE.InstancedMesh(hpGeo, hpMat, handheldFlagSlots.length);
      handheldClothInst = new THREE.InstancedMesh(hcGeo, hcMat, handheldFlagSlots.length);
      handheldPoleInst.castShadow = false;
      handheldClothInst.castShadow = false;
      for (let i = 0; i < handheldFlagSlots.length; i++) {
        const hs = handheldFlagSlots[i];
        dummy.position.set(
          hs.x - Math.cos(hs.yaw) * 0.24,
          hs.y + 1.25,
          hs.z + Math.sin(hs.yaw) * 0.24
        );
        dummy.rotation.set(0.18, hs.yaw + 0.4, -0.15);
        dummy.scale.setScalar(hs.scale);
        dummy.updateMatrix();
        handheldPoleInst.setMatrixAt(i, dummy.matrix);
        handheldClothInst.setMatrixAt(i, dummy.matrix);
        tmpCol.setHex(hs.colorHex);
        handheldClothInst.setColorAt(i, tmpCol);
      }
      handheldPoleInst.instanceMatrix.needsUpdate = true;
      handheldClothInst.instanceMatrix.needsUpdate = true;
      if (handheldClothInst.instanceColor) handheldClothInst.instanceColor.needsUpdate = true;
      handheldPoleInst.computeBoundingSphere();
      handheldClothInst.computeBoundingSphere();
      this.group.add(handheldPoleInst, handheldClothInst);
      this.disposables.push(hpGeo, hpMat, hcGeo, hcMat);
    }

    available.forEach((entry, bIdx) => {
      const batchSlots = slots.filter((sl) => sl.batchIdx === bIdx);
      if (batchSlots.length === 0) return;

      const inst = new THREE.InstancedMesh(
        entry.proto.geometry,
        entry.proto.material,
        batchSlots.length
      );
      inst.castShadow = false;
      inst.receiveShadow = false;

      for (let i = 0; i < batchSlots.length; i++) {
        const sl = batchSlots[i];
        dummy.position.set(sl.x, sl.y, sl.z);
        dummy.rotation.set(0, sl.yaw, 0);
        dummy.scale.setScalar(sl.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        tmpCol.setHex(sl.colorHex);
        inst.setColorAt(i, tmpCol);
      }

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      this.group.add(inst);
      // Geometry is shared across map switches via spectatorGeoCache; only dispose cloned material
      this.disposables.push(entry.proto.material);
    });
  }

  public update(elapsedSec: number): void {
    this.flagTimeUniform.value = elapsedSec;
  }

  public getCrowdCheerIntensityAt(x: number, z: number): number {
    let best = 0;
    for (let i = 0; i < this.crowdZones.length; i++) {
      const cz = this.crowdZones[i];
      const dist = Math.hypot(x - cz.x, z - cz.z);
      if (dist < 42) {
        const strength = 1 - dist / 42;
        if (strength > best) best = strength;
      }
    }
    return best;
  }

  private applyExternalNatureAssets(bundle: ExternalAssetsBundle): void {
    const isCanyon = this.mapId === 'map_canyon';
    const tex = bundle.textures;

    const rockDiff = isCanyon ? (tex.sandDiff ?? tex.cliffDiff) : tex.cliffDiff;
    const rockNor = isCanyon ? (tex.sandNor ?? tex.cliffNor) : tex.cliffNor;

    const withRepeat = (
      src: THREE.Texture | null,
      rx: number,
      ry: number
    ): THREE.Texture | null => {
      if (!src) return null;
      const cloned = src.clone();
      cloned.repeat.set(rx, ry);
      cloned.needsUpdate = true;
      this.disposables.push(cloned);
      return cloned;
    };

    if (this.terrainMat && rockDiff) {
      this.terrainMat.map = rockDiff;
      if (rockNor) {
        this.terrainMat.normalMap = rockNor;
        this.terrainMat.normalScale.set(0.85, 0.85);
      }
      this.terrainMat.bumpMap = null;
      this.terrainMat.needsUpdate = true;
    }

    if (this.mountainMat && rockDiff) {
      this.mountainMat.map = withRepeat(rockDiff, 1, 1);
      this.mountainMat.normalMap = null;
      this.mountainMat.roughnessMap = null;
      this.mountainMat.bumpMap = null;
      this.mountainMat.needsUpdate = true;
    }

    if (this.rockMat && rockDiff) {
      this.rockMat.map = withRepeat(rockDiff, 2, 2);
      if (rockNor) {
        this.rockMat.normalMap = withRepeat(rockNor, 2, 2);
      }
      this.rockMat.bumpMap = null;
      this.rockMat.needsUpdate = true;
    }

    if (tex.barkDiff) {
      for (const bm of this.treeBarkMats) {
        bm.map = tex.barkDiff;
        if (tex.barkNor) {
          bm.normalMap = tex.barkNor;
        }
        bm.needsUpdate = true;
      }
    }

    if (!this.externalCliffsMounted) {
      this.externalCliffsMounted = true;
      this.mountPhotoscannedCliffs(bundle.cliff01Template, bundle.cliff02Template);
    }

    if (!this.realSpectatorsMounted) {
      this.realSpectatorsMounted = true;
      this.mountRealSpectatorCrowds(bundle);
    }
  }

  private mountPhotoscannedCliffs(
    cliff01: THREE.Group | null,
    cliff02: THREE.Group | null
  ): void {
    const templates = [cliff01, cliff02].filter((t): t is THREE.Group => Boolean(t));
    if (templates.length === 0) return;

    let seed = this.mapId === 'map_canyon' ? 77121 : 41902;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const placements: Array<{
      tplIdx: number;
      x: number;
      y: number;
      z: number;
      scale: number;
      rotY: number;
    }> = [];

    const cliffCount = 32;
    for (let i = 0; i < cliffCount; i++) {
      const s = this.samples[Math.floor((i / cliffCount) * this.sampleCount) % this.sampleCount];
      const side = i % 2 === 0 ? 1 : -1;
      const dist = this.maxSafeOffset + 12 + rand() * 68;
      const px = s.x + s.nx * side * dist;
      const pz = s.z + s.nz * side * dist;
      const check = this.getTrackInfoAt(px, pz);
      if (Math.abs(check.lateralOffset) < this.maxSafeOffset + 8.5) continue;
      if (this.mapId === 'map_alpine' && Math.hypot(px + 68, pz - 62) < 52) continue;

      placements.push({
        tplIdx: i % templates.length,
        x: px,
        y: check.surfaceY - 0.8,
        z: pz,
        scale: (this.mapId === 'map_canyon' ? 4.8 : 3.6) + rand() * 5.2,
        rotY: rand() * Math.PI * 2,
      });
    }

    const dummy = new THREE.Object3D();
    templates.forEach((tpl, tplIdx) => {
      const list = placements.filter((p) => p.tplIdx === tplIdx);
      if (list.length === 0) return;

      const decimated = getDecimatedCliffGeometry(tpl);
      if (!decimated) return;

      const geo = decimated.geometry;
      const mat = decimated.material.clone();
      if (this.mapId === 'map_canyon') {
        mat.color.setHex(0xb86f4c);
      } else if (this.mapId === 'map_midnight') {
        mat.color.setHex(0x6e7b8b);
      } else {
        mat.color.setHex(0x9aa2ab);
      }
      mat.roughness = 0.92;
      mat.metalness = 0.04;

      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      inst.castShadow = false;
      inst.receiveShadow = false;

      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.group.add(inst);
      // Cliff geometry is cached globally via decimatedCliffCache; only dispose cloned material
      this.disposables.push(mat);
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.unsubAssets) {
      this.unsubAssets();
      this.unsubAssets = null;
    }
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
