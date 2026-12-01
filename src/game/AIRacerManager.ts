import * as THREE from 'three';
import { BIKE_CATALOG, RIDER_CATALOG } from '../data/catalog';
import type { BikeId, RiderId } from '../types/game';
import { BikeModel } from './BikeModel';
import { TrackSystem } from './TrackSystem';

interface AIRacerState {
  model: BikeModel;
  sampleFloat: number;
  lap: number;
  lateralOffset: number;
  targetLane: number;
  laneTimer: number;
  speed: number;
  paceRatio: number;
  yaw: number;
  pitch: number;
  roll: number;
  steerAngle: number;
  braking: boolean;
  wheelRotation: number;
  x: number;
  y: number;
  z: number;
  totalProgress: number;
}

export class AIRacerManager {
  public readonly group = new THREE.Group();
  private readonly racers: AIRacerState[] = [];
  private readonly finishSampleIdx = 35;

  constructor(maxAnisotropy: number, isSoftwareGl: boolean) {
    // Pace ratios relative to player vehicle top speed so supercars vs mountain bikes stay exciting
    const paceRatios = [0.82, 0.89, 0.95];
    const bikeIndices = [1, 3, 6];
    const riderIndices = [0, 6, 1]; // ملاز، آمين، ميسم

    for (let i = 0; i < 3; i++) {
      const model = new BikeModel(maxAnisotropy, isSoftwareGl, false);
      model.applyLivery(
        BIKE_CATALOG[bikeIndices[i % BIKE_CATALOG.length]],
        RIDER_CATALOG[riderIndices[i % RIDER_CATALOG.length]]
      );
      this.group.add(model.root);

      this.racers.push({
        model,
        sampleFloat: 22,
        lap: 1,
        lateralOffset: i === 0 ? -2.2 : i === 1 ? 2.2 : -2.2,
        targetLane: i === 0 ? -2.0 : i === 1 ? 2.0 : -1.5,
        laneTimer: 1.5 + i * 0.9,
        speed: 0,
        paceRatio: paceRatios[i],
        yaw: 0,
        pitch: 0,
        roll: 0,
        steerAngle: 0,
        braking: false,
        wheelRotation: 0,
        x: 0,
        y: 4,
        z: 0,
        totalProgress: 0,
      });
    }
  }

  public syncPlayerLoadout(playerBikeId: BikeId, playerRiderId: RiderId): void {
    const playerBike = BIKE_CATALOG.find((b) => b.id === playerBikeId) ?? BIKE_CATALOG[0];
    // Pick AI vehicles from similar speed class (supercars race supercars/hypers; bikes race bikes)
    const sameTier = BIKE_CATALOG.filter(
      (b) =>
        b.id !== playerBikeId &&
        (playerBike.category === 'supercar'
          ? b.category === 'supercar' || b.id === 'bike_hyper_r1'
          : b.category !== 'supercar' || playerBike.topSpeedMs > 62)
    );
    const otherBikes =
      sameTier.length >= 3
        ? sameTier
        : BIKE_CATALOG.filter((b) => b.id !== playerBikeId);

    // Feature a varied mix of female & male named racers (ملاز، ميسم، غفران، وتين، آمين، مصطفى، منيب، عمر)
    const namedRiders = RIDER_CATALOG.filter(
      (r) => r.id !== playerRiderId && r.gender !== 'pro'
    );
    const otherRiders =
      namedRiders.length >= 3
        ? namedRiders
        : RIDER_CATALOG.filter((r) => r.id !== playerRiderId);

    for (let i = 0; i < this.racers.length; i++) {
      const bike =
        otherBikes[(i * 2) % otherBikes.length] ??
        BIKE_CATALOG[i % BIKE_CATALOG.length];
      const rider =
        otherRiders[(i * 3) % otherRiders.length] ??
        RIDER_CATALOG[i % RIDER_CATALOG.length];
      this.racers[i].model.applyLivery(bike, rider);
    }
  }

  public setShadowCasting(enabled: boolean): void {
    for (const r of this.racers) {
      r.model.setShadowCasting(enabled);
    }
  }

  public reset(track: TrackSystem, isMultiplayer = false): void {
    const startPositions = isMultiplayer
      ? [
          { sample: 26, lane: 2.2 },
          { sample: 26, lane: -2.2 },
          { sample: 30, lane: 2.2 },
        ]
      : [
          { sample: 22, lane: -2.2 },
          { sample: 26, lane: 2.2 },
          { sample: 26, lane: -2.2 },
        ];
    const N = track.samples.length;

    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const sp = startPositions[i];
      const s = track.samples[sp.sample % N];
      r.sampleFloat = sp.sample;
      r.lap = 1;
      r.lateralOffset = sp.lane;
      r.targetLane = sp.lane;
      r.laneTimer = 1.2 + i * 0.8;
      r.speed = 0;
      r.yaw = Math.atan2(s.tx, s.tz);
      r.pitch = s.pitch;
      r.roll = 0;
      r.wheelRotation = 0;
      r.x = s.x + s.nx * r.lateralOffset;
      r.z = s.z + s.nz * r.lateralOffset;
      r.y = track.groundHeightAt(r.x, r.z);
      r.totalProgress = this.computeProgress(r.sampleFloat, r.lap, N);
      this.syncModel(r);
    }
  }

  private computeProgress(
    sampleFloat: number,
    lap: number,
    sampleCount: number
  ): number {
    const rel = ((sampleFloat - this.finishSampleIdx + sampleCount) % sampleCount) / sampleCount;
    const adjustedRel = sampleFloat < this.finishSampleIdx && lap === 1 ? rel - 1 : rel;
    return (lap - 1) + adjustedRel;
  }

  public step(
    dt: number,
    track: TrackSystem,
    playerTotalProgress: number,
    playerX: number,
    playerZ: number,
    playerY: number,
    playerTopSpeedMs = 48
  ): { bumpDx: number; bumpDz: number } {
    const N = track.samples.length;
    const stepLen = track.totalLength / N;
    let bumpDx = 0;
    let bumpDz = 0;

    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const idx = Math.floor(r.sampleFloat) % N;
      const sAhead = track.samples[(idx + 12) % N];

      r.laneTimer -= dt;
      if (r.laneTimer <= 0) {
        r.laneTimer = 2.0 + Math.random() * 2.2;
        const maxLane = Math.max(1.8, track.roadHalfWidth - 2.3);
        r.targetLane = (Math.random() - 0.5) * 2 * maxLane;
      }

      const lookX = sAhead.x + sAhead.nx * r.lateralOffset;
      const lookZ = sAhead.z + sAhead.nz * r.lateralOffset;
      if (track.checkObstacleCollision(lookX, lookZ, 1.45)) {
        r.targetLane = r.lateralOffset > 0 ? -2.2 : 2.2;
      }

      r.lateralOffset = THREE.MathUtils.damp(r.lateralOffset, r.targetLane, 2.2, dt);

      const curveMag = Math.abs(sAhead.curvature);
      const curveSlow = 1 - Math.min(0.32, curveMag * 0.45);
      const basePace = Math.max(38, playerTopSpeedMs * r.paceRatio);
      const progressGap = playerTotalProgress - r.totalProgress;
      const rubberBand = THREE.MathUtils.clamp(progressGap * 18, -4.5, 6.5);
      const targetSpeed = (basePace + rubberBand) * curveSlow;

      r.braking = targetSpeed < r.speed - 2.5 || curveMag > 0.34;
      r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, 2.8, dt);

      const prevSample = r.sampleFloat;
      r.sampleFloat = (r.sampleFloat + (r.speed * dt) / stepLen) % N;

      if (prevSample < this.finishSampleIdx && r.sampleFloat >= this.finishSampleIdx) {
        if (r.totalProgress > 0.4) {
          r.lap += 1;
        }
      }

      const currIdx = Math.floor(r.sampleFloat) % N;
      const frac = r.sampleFloat - Math.floor(r.sampleFloat);
      const s0 = track.samples[currIdx];
      const s1 = track.samples[(currIdx + 1) % N];

      const cx = THREE.MathUtils.lerp(s0.x, s1.x, frac);
      const cz = THREE.MathUtils.lerp(s0.z, s1.z, frac);
      const nx = THREE.MathUtils.lerp(s0.nx, s1.nx, frac);
      const nz = THREE.MathUtils.lerp(s0.nz, s1.nz, frac);
      const tx = THREE.MathUtils.lerp(s0.tx, s1.tx, frac);
      const tz = THREE.MathUtils.lerp(s0.tz, s1.tz, frac);
      const pitch = THREE.MathUtils.lerp(s0.pitch, s1.pitch, frac);
      const curvature = THREE.MathUtils.lerp(s0.curvature, s1.curvature, frac);

      r.x = cx + nx * r.lateralOffset;
      r.z = cz + nz * r.lateralOffset;
      r.y = track.getTrackInfoAt(r.x, r.z, currIdx).surfaceY;

      const targetYaw = Math.atan2(tx, tz);
      let dYaw = targetYaw - r.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      r.yaw += dYaw * Math.min(1, dt * 8);

      r.pitch = THREE.MathUtils.damp(r.pitch, pitch, 10, dt);
      const targetRoll = THREE.MathUtils.clamp(
        curvature * 0.85 * (r.speed / 34),
        -0.58,
        0.58
      );
      r.roll = THREE.MathUtils.damp(r.roll, targetRoll, 7.5, dt);
      r.steerAngle = THREE.MathUtils.damp(r.steerAngle, -r.roll * 0.28, 10, dt);
      r.wheelRotation += (r.speed / 0.36) * dt;
      r.totalProgress = this.computeProgress(r.sampleFloat, r.lap, N);

      const dx = playerX - r.x;
      const dz = playerZ - r.z;
      const dy = Math.abs(playerY - r.y);
      const distSq = dx * dx + dz * dz;
      if (dy < 1.5 && distSq < 1.44 && distSq > 0.001) {
        const dist = Math.sqrt(distSq);
        const push = (1.2 - dist) * 5.5 * dt;
        bumpDx += (dx / dist) * push;
        bumpDz += (dz / dist) * push;
      }

      this.syncModel(r);
    }

    return { bumpDx, bumpDz };
  }

  private syncModel(r: AIRacerState): void {
    r.model.root.position.set(r.x, r.y, r.z);
    r.model.root.rotation.y = r.yaw;
    r.model.updateVisuals({
      leanAngle: r.roll,
      pitchAngle: r.pitch,
      steerAngle: r.steerAngle,
      wheelRotation: r.wheelRotation,
      speedKmh: r.speed * 3.6,
      braking: r.braking,
      airborne: false,
      heightAboveGround: 0,
      crashed: false,
    });
  }

  public getPlayerRank(playerTotalProgress: number): number {
    let rank = 1;
    for (let i = 0; i < this.racers.length; i++) {
      if (this.racers[i].totalProgress > playerTotalProgress) {
        rank += 1;
      }
    }
    return rank;
  }

  public getTotalRacers(): number {
    return this.racers.length + 1;
  }

  public dispose(): void {
    for (const r of this.racers) {
      r.model.dispose();
    }
  }
}
